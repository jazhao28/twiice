"""
Tests for PerUserIndexManager and UserIndex.
Tests basic functionality, persistence, user isolation, mixed queries,
index versioning, rebuild atomicity, and performance sanity checks.

Run: python -m pytest test_per_user_ann_index.py -v
"""

import json
import pytest
import numpy as np
import os
import shutil
import tempfile
import time

from ann_index import UserIndex, PerUserIndexManager, _meta_path_for

# CLIP ViT-B/32 output dimension
DIM = 512


@pytest.fixture
def temp_dir():
    """Create a temporary directory for test indexes."""
    dir_path = tempfile.mkdtemp()
    yield dir_path
    shutil.rmtree(dir_path, ignore_errors=True)


@pytest.fixture
def manager(temp_dir):
    """Create a fresh PerUserIndexManager for testing."""
    mgr = PerUserIndexManager(base_path=temp_dir, dimension=DIM)
    yield mgr
    mgr.close()


@pytest.fixture
def user_index(temp_dir):
    """Create a single UserIndex for testing."""
    idx = UserIndex(
        user_id=1,
        index_path=os.path.join(temp_dir, "user_1.index"),
        dimension=DIM,
    )
    yield idx
    idx.close()


def random_vector(dim=DIM):
    """Generate a random normalized vector."""
    return np.random.randn(dim).astype(np.float32)


def random_vectors(n, dim=DIM):
    """Generate n random vectors."""
    return np.random.randn(n, dim).astype(np.float32)


class TestUserIndexBasic:
    """Tests for single UserIndex functionality."""

    def test_add_single_embedding(self, user_index):
        user_index.add_embedding(embedding_id=1, vector=random_vector())
        assert user_index.size == 1

    def test_add_embeddings_batch(self, user_index):
        vectors = random_vectors(100)
        embedding_ids = list(range(100))
        user_index.add_embeddings_batch(embedding_ids, vectors)
        assert user_index.size == 100

    def test_query_returns_correct_neighbors(self, user_index):
        known_vector = np.ones(DIM, dtype=np.float32)
        user_index.add_embedding(embedding_id=1, vector=known_vector)

        for i in range(2, 11):
            user_index.add_embedding(embedding_id=i, vector=random_vector())

        ids, scores = user_index.query(vector=known_vector, k=5)

        assert len(ids) == 5
        assert ids[0] == 1  # Most similar should be itself
        assert scores[0] >= scores[1]  # Descending order

    def test_query_with_fewer_items_than_k(self, user_index):
        user_index.add_embedding(embedding_id=1, vector=random_vector())
        user_index.add_embedding(embedding_id=2, vector=random_vector())

        ids, scores = user_index.query(vector=random_vector(), k=10)
        assert len(ids) == 2

    def test_query_empty_index(self, user_index):
        ids, scores = user_index.query(vector=random_vector(), k=5)
        assert len(ids) == 0
        assert len(scores) == 0


class TestUserIndexPersistence:
    """Tests for UserIndex save/load functionality."""

    def test_index_persists_after_reload(self, temp_dir):
        index_path = os.path.join(temp_dir, "persist.index")

        index1 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        for i in range(10):
            index1.add_embedding(embedding_id=i, vector=random_vector())
        index1.close()

        index2 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        assert index2.size == 10
        index2.close()

    def test_query_works_after_reload(self, temp_dir):
        index_path = os.path.join(temp_dir, "query.index")
        known_vector = np.ones(DIM, dtype=np.float32)

        index1 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        index1.add_embedding(embedding_id=42, vector=known_vector)
        index1.close()

        index2 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        ids, scores = index2.query(vector=known_vector, k=1)

        assert ids[0] == 42
        assert scores[0] > 0.99
        index2.close()


class TestPerUserIndexManager:
    """Tests for PerUserIndexManager multi-user functionality."""

    def test_add_embedding_creates_user_index(self, manager):
        manager.add_embedding(embedding_id=1, user_id=100, vector=random_vector())
        assert manager.get_user_embedding_count(100) == 1

    def test_multiple_users_separate_indexes(self, manager):
        manager.add_embedding(embedding_id=1, user_id=100, vector=random_vector())
        manager.add_embedding(embedding_id=2, user_id=100, vector=random_vector())
        manager.add_embedding(embedding_id=3, user_id=200, vector=random_vector())

        assert manager.get_user_embedding_count(100) == 2
        assert manager.get_user_embedding_count(200) == 1

    def test_batch_add_for_user(self, manager):
        vectors = random_vectors(50)
        embedding_ids = list(range(50))
        manager.add_embeddings_batch(embedding_ids, user_id=100, vectors=vectors)
        assert manager.get_user_embedding_count(100) == 50

    def test_query_only_returns_user_embeddings(self, manager):
        user1_vector = np.ones(DIM, dtype=np.float32)
        user2_vector = np.ones(DIM, dtype=np.float32) * -1

        manager.add_embedding(embedding_id=1001, user_id=1, vector=user1_vector)
        manager.add_embedding(embedding_id=2001, user_id=2, vector=user2_vector)

        ids, scores = manager.query(vector=user1_vector, user_id=1, k=10)

        assert len(ids) == 1
        assert ids[0] == 1001
        assert 2001 not in ids

    def test_nonexistent_user_returns_empty(self, manager):
        manager.add_embedding(embedding_id=1, user_id=100, vector=random_vector())
        ids, scores = manager.query(vector=random_vector(), user_id=99999, k=10)
        assert len(ids) == 0
        assert len(scores) == 0


class TestUserIsolation:
    """Tests specifically for user data isolation."""

    def test_identical_vectors_different_users(self, manager):
        shared_vector = random_vector()

        manager.add_embedding(embedding_id=1, user_id=1, vector=shared_vector)
        manager.add_embedding(embedding_id=2, user_id=2, vector=shared_vector.copy())

        ids1, _ = manager.query(vector=shared_vector, user_id=1, k=10)
        assert len(ids1) == 1
        assert ids1[0] == 1

        ids2, _ = manager.query(vector=shared_vector, user_id=2, k=10)
        assert len(ids2) == 1
        assert ids2[0] == 2

    def test_no_cross_user_leakage_at_scale(self, manager):
        num_users = 10
        per_user = 20

        embedding_id = 0
        for user_id in range(num_users):
            vectors = random_vectors(per_user)
            ids = list(range(embedding_id, embedding_id + per_user))
            manager.add_embeddings_batch(ids, user_id=user_id, vectors=vectors)
            embedding_id += per_user

        for user_id in range(num_users):
            ids, _ = manager.query(vector=random_vector(), user_id=user_id, k=100)
            assert len(ids) == per_user

            expected_start = user_id * per_user
            for id in ids:
                assert expected_start <= id < expected_start + per_user


class TestMixedQueries:
    """
    Tests for mixed image + text embedding queries.

    CLIP maps images and text to the same 512-dim space, so both
    modalities can coexist in a single FAISS index and cross-query.
    """

    def test_image_and_text_embeddings_coexist(self, user_index):
        """Image and text embeddings can both be added to the same index."""
        image_emb = random_vector()
        text_emb = random_vector()

        user_index.add_embedding(embedding_id=1, vector=image_emb)
        user_index.add_embedding(embedding_id=2, vector=text_emb)

        assert user_index.size == 2

    def test_text_query_finds_similar_image(self, user_index):
        """A text embedding can retrieve similar image embeddings."""
        # Simulate: image of a "red dress" and text query "red dress"
        # In real CLIP these would be close; we simulate with similar vectors
        base = np.random.randn(DIM).astype(np.float32)
        image_emb = base + np.random.randn(DIM).astype(np.float32) * 0.05
        text_emb = base + np.random.randn(DIM).astype(np.float32) * 0.05

        user_index.add_embedding(embedding_id=100, vector=image_emb)

        # Add dissimilar distractors
        for i in range(10):
            user_index.add_embedding(embedding_id=200 + i, vector=random_vector())

        ids, scores = user_index.query(vector=text_emb, k=1)
        assert ids[0] == 100  # Text query should find the similar image

    def test_image_query_finds_similar_text(self, user_index):
        """An image embedding can retrieve similar text embeddings."""
        base = np.random.randn(DIM).astype(np.float32)
        text_emb = base + np.random.randn(DIM).astype(np.float32) * 0.05
        image_emb = base + np.random.randn(DIM).astype(np.float32) * 0.05

        user_index.add_embedding(embedding_id=100, vector=text_emb)

        for i in range(10):
            user_index.add_embedding(embedding_id=200 + i, vector=random_vector())

        ids, scores = user_index.query(vector=image_emb, k=1)
        assert ids[0] == 100

    def test_mixed_batch_add_and_query(self, user_index):
        """Batch-add a mix of image and text embeddings, query across both."""
        np.random.seed(42)

        # 5 "image" embeddings, 5 "text" embeddings (all 512-dim)
        image_vectors = random_vectors(5)
        text_vectors = random_vectors(5)
        all_vectors = np.vstack([image_vectors, text_vectors])
        all_ids = list(range(10))

        user_index.add_embeddings_batch(all_ids, all_vectors)
        assert user_index.size == 10

        # Query with the first image vector — should find itself
        ids, scores = user_index.query(vector=image_vectors[0], k=3)
        assert ids[0] == 0


class TestIndexVersioning:
    """Tests for index version tracking and metadata."""

    def test_new_index_starts_at_version_1(self, user_index):
        assert user_index.version == 1

    def test_metadata_file_created_on_save(self, user_index):
        user_index.add_embedding(embedding_id=1, vector=random_vector())
        meta_path = _meta_path_for(user_index.index_path)
        assert os.path.exists(meta_path)

        with open(meta_path) as f:
            meta = json.load(f)
        assert meta["version"] == 1
        assert meta["dimension"] == DIM
        assert meta["model_id"] == "clip_vit_b32_openai"
        assert meta["embedding_count"] == 1
        assert "created_at" in meta
        assert "updated_at" in meta

    def test_rebuild_increments_version(self, user_index):
        user_index.add_embedding(embedding_id=1, vector=random_vector())
        assert user_index.version == 1

        new_vectors = random_vectors(5)
        user_index.rebuild_index(list(range(5)), new_vectors)
        assert user_index.version == 2

    def test_version_persists_after_reload(self, temp_dir):
        index_path = os.path.join(temp_dir, "v.index")

        idx1 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        idx1.add_embedding(embedding_id=1, vector=random_vector())
        idx1.rebuild_index([10, 20], random_vectors(2))
        assert idx1.version == 2
        idx1.close()

        idx2 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        assert idx2.version == 2
        idx2.close()

    def test_dimension_mismatch_triggers_fresh_index(self, temp_dir):
        """If dimension changes (model upgrade), old index is discarded."""
        index_path = os.path.join(temp_dir, "dim.index")

        idx1 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        idx1.add_embedding(embedding_id=1, vector=random_vector())
        assert idx1.size == 1
        idx1.close()

        # Reopen with different dimension — should start fresh
        idx2 = UserIndex(user_id=1, index_path=index_path, dimension=256)
        assert idx2.size == 0
        assert idx2.version == 1
        idx2.close()

    def test_model_id_mismatch_triggers_fresh_index(self, temp_dir):
        """If model changes, old index is discarded."""
        index_path = os.path.join(temp_dir, "model.index")

        idx1 = UserIndex(
            user_id=1, index_path=index_path, dimension=DIM,
            model_id="clip_vit_b32_openai",
        )
        idx1.add_embedding(embedding_id=1, vector=random_vector())
        idx1.close()

        idx2 = UserIndex(
            user_id=1, index_path=index_path, dimension=DIM,
            model_id="clip_vit_l14_openai",
        )
        assert idx2.size == 0
        assert idx2.version == 1
        idx2.close()

    def test_manager_version_tracking(self, manager):
        manager.add_embedding(embedding_id=1, user_id=1, vector=random_vector())
        assert manager.get_user_index_version(1) == 1

        manager.rebuild_user_index(1, [10, 20], random_vectors(2))
        assert manager.get_user_index_version(1) == 2


class TestRebuildAtomicity:
    """Tests for rebuild correctness — old data replaced, no corruption."""

    def test_rebuild_replaces_all_data(self, user_index):
        # Add initial data
        user_index.add_embeddings_batch(list(range(10)), random_vectors(10))
        assert user_index.size == 10

        # Rebuild with completely different data
        new_vectors = random_vectors(3)
        user_index.rebuild_index([100, 101, 102], new_vectors)

        assert user_index.size == 3

        # Old IDs should not be found
        ids, _ = user_index.query(vector=random_vector(), k=100)
        for id in ids:
            assert id in [100, 101, 102]

    def test_rebuild_data_queryable(self, user_index):
        known = np.ones(DIM, dtype=np.float32)

        user_index.rebuild_index([42], known.reshape(1, -1))

        ids, scores = user_index.query(vector=known, k=1)
        assert ids[0] == 42
        assert scores[0] > 0.99

    def test_rebuild_survives_reload(self, temp_dir):
        index_path = os.path.join(temp_dir, "rebuild.index")

        idx = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        idx.rebuild_index([1, 2, 3], random_vectors(3))
        idx.close()

        idx2 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        assert idx2.size == 3
        assert idx2.version == 2
        idx2.close()

    def test_manager_rebuild(self, manager):
        manager.add_embeddings_batch(list(range(20)), user_id=1, vectors=random_vectors(20))
        assert manager.get_user_embedding_count(1) == 20

        manager.rebuild_user_index(1, [100, 101], random_vectors(2))
        assert manager.get_user_embedding_count(1) == 2


class TestPerformanceSanity:
    """
    Performance sanity checks.

    These aren't strict benchmarks — just smoke tests to confirm query
    time stays reasonable as the index grows to ~1k items.
    """

    def test_query_time_at_1k_items(self, temp_dir):
        """Query time should stay under 10ms at 1,000 items (512-dim)."""
        index = UserIndex(
            user_id=1,
            index_path=os.path.join(temp_dir, "perf.index"),
            dimension=DIM,
        )

        # Bulk-add 1,000 embeddings
        vectors = random_vectors(1000)
        index.add_embeddings_batch(list(range(1000)), vectors)
        assert index.size == 1000

        # Warm up
        for _ in range(10):
            index.query(vector=random_vector(), k=10)

        # Benchmark 100 queries
        start = time.time()
        num_queries = 100
        for _ in range(num_queries):
            ids, scores = index.query(vector=random_vector(), k=10)
            assert len(ids) == 10
        elapsed_ms = (time.time() - start) / num_queries * 1000

        print(f"\n  [BENCHMARK] 1k items, 512-dim, k=10: {elapsed_ms:.2f}ms/query")
        assert elapsed_ms < 10, f"Query too slow: {elapsed_ms:.2f}ms (limit 10ms)"

        index.close()

    def test_scaling_embeddings(self, temp_dir):
        """Query performance with growing index size."""
        index = UserIndex(
            user_id=1,
            index_path=os.path.join(temp_dir, "scale.index"),
            dimension=DIM,
        )

        sizes = [100, 500, 1000, 5000]
        embedding_id = 0

        print()  # newline for readable output
        for target_size in sizes:
            count = target_size - embedding_id
            vectors = random_vectors(count)
            new_ids = list(range(embedding_id, embedding_id + count))
            index.add_embeddings_batch(new_ids, vectors)
            embedding_id += count

            start = time.time()
            for _ in range(100):
                index.query(vector=random_vector(), k=10)
            elapsed = (time.time() - start) / 100 * 1000

            print(f"  [BENCHMARK] Size: {target_size:,} | 512-dim | Query: {elapsed:.2f}ms")

        assert index.size == 5000
        ids, _ = index.query(vector=random_vector(), k=10)
        assert len(ids) == 10
        index.close()

    def test_scaling_users(self, temp_dir):
        """Test with many users to ensure isolation and performance."""
        manager = PerUserIndexManager(base_path=temp_dir, dimension=DIM)
        num_users, per_user = 100, 50

        embedding_id = 0
        for user_id in range(num_users):
            vectors = random_vectors(per_user)
            ids = list(range(embedding_id, embedding_id + per_user))
            manager.add_embeddings_batch(ids, user_id=user_id, vectors=vectors)
            embedding_id += per_user

        for user_id in [0, 50, 99]:
            assert manager.get_user_embedding_count(user_id) == per_user

        for user_id in [0, 50, 99]:
            ids, _ = manager.query(vector=random_vector(), user_id=user_id, k=100)
            assert len(ids) == per_user, f"User {user_id}: expected {per_user}, got {len(ids)}"

            expected_start = user_id * per_user
            for id in ids:
                assert expected_start <= id < expected_start + per_user

        manager.close()


class TestDeletion:
    """Tests for hard delete behaviour on UserIndex and PerUserIndexManager."""

    def test_deleted_embedding_absent_from_query(self, user_index):
        """Deleted item must not appear in query results."""
        known = np.ones(DIM, dtype=np.float32)
        user_index.add_embedding(embedding_id=1, vector=known)
        for i in range(2, 11):
            user_index.add_embedding(embedding_id=i, vector=random_vector())

        user_index.delete_embedding(1)

        ids, _ = user_index.query(vector=known, k=10)
        assert 1 not in ids

    def test_size_decreases_after_delete(self, user_index):
        """size property reflects only active (non-deleted) embeddings."""
        user_index.add_embeddings_batch(list(range(10)), random_vectors(10))
        assert user_index.size == 10

        user_index.delete_embedding(0)
        assert user_index.size == 9

        user_index.delete_embedding(1)
        assert user_index.size == 8

    def test_deleted_count_is_zero_after_hard_delete(self, user_index):
        """deleted_count is always 0 with hard deletes (no tombstones)."""
        user_index.add_embeddings_batch(list(range(5)), random_vectors(5))
        assert user_index.deleted_count == 0

        user_index.delete_embedding(0)
        user_index.delete_embedding(2)
        assert user_index.deleted_count == 0

    def test_delete_persists_after_reload(self, temp_dir):
        """Hard delete survives a save-and-reload cycle."""
        index_path = os.path.join(temp_dir, "del_persist.index")

        idx1 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        idx1.add_embeddings_batch(list(range(5)), random_vectors(5))
        idx1.delete_embedding(2)
        idx1.close()

        idx2 = UserIndex(user_id=1, index_path=index_path, dimension=DIM)
        assert idx2.size == 4           # 5 added, 1 deleted
        assert idx2.deleted_count == 0  # no tombstones with hard delete
        ids, _ = idx2.query(vector=random_vector(), k=10)
        assert 2 not in ids
        idx2.close()

    def test_delete_nonexistent_id_no_error(self, user_index):
        """Deleting an ID that was never added should not raise."""
        user_index.add_embedding(embedding_id=1, vector=random_vector())
        user_index.delete_embedding(9999)  # never added — should be fine
        assert user_index.size == 1

    def test_delete_all_embeddings_returns_empty(self, user_index):
        """Deleting every item causes query to return empty results."""
        user_index.add_embeddings_batch(list(range(3)), random_vectors(3))
        for i in range(3):
            user_index.delete_embedding(i)

        ids, scores = user_index.query(vector=random_vector(), k=10)
        assert len(ids) == 0
        assert len(scores) == 0

    def test_metadata_reflects_hard_delete(self, user_index):
        """Metadata embedding_count reflects hard deletes, no deleted_ids field."""
        user_index.add_embeddings_batch(list(range(5)), random_vectors(5))
        user_index.delete_embedding(1)
        user_index.delete_embedding(3)

        with open(user_index._meta_path) as f:
            meta = json.load(f)

        assert "deleted_ids" not in meta
        assert meta["embedding_count"] == 3            # 5 - 2
        assert meta["index_type"] == "flat_ip"

    def test_delete_then_add(self, user_index):
        """After a delete, newly added embeddings still appear in results."""
        user_index.add_embeddings_batch(list(range(5)), random_vectors(5))
        user_index.delete_embedding(0)

        new_vec = np.ones(DIM, dtype=np.float32)
        user_index.add_embedding(embedding_id=99, vector=new_vec)

        ids, _ = user_index.query(vector=new_vec, k=10)
        assert 99 in ids
        assert 0 not in ids

    def test_rebuild_after_deletes(self, user_index):
        """After rebuild, size reflects only the new data."""
        user_index.add_embeddings_batch(list(range(10)), random_vectors(10))
        user_index.delete_embedding(0)
        user_index.delete_embedding(1)
        assert user_index.size == 8  # hard deleted

        user_index.rebuild_index([10, 11, 12], random_vectors(3))

        assert user_index.deleted_count == 0
        assert user_index.size == 3

    # ── Manager-level deletion tests ─────────────────────────────

    def test_manager_delete_embedding(self, manager):
        """Manager routes delete_embedding to the correct user's index."""
        manager.add_embeddings_batch(list(range(5)), user_id=1, vectors=random_vectors(5))
        manager.add_embeddings_batch(list(range(5, 10)), user_id=2, vectors=random_vectors(5))

        manager.delete_embedding(embedding_id=2, user_id=1)

        assert manager.get_user_embedding_count(1) == 4  # user 1 lost one
        assert manager.get_user_embedding_count(2) == 5  # user 2 unaffected

    def test_manager_delete_user_index(self, temp_dir):
        """delete_user_index removes files from disk and evicts from cache."""
        manager = PerUserIndexManager(base_path=temp_dir, dimension=DIM)
        manager.add_embedding(embedding_id=1, user_id=42, vector=random_vector())

        index_path = os.path.join(temp_dir, "user_42.index")
        meta_path = os.path.join(temp_dir, "user_42.meta.json")
        assert os.path.exists(index_path)
        assert os.path.exists(meta_path)

        manager.delete_user_index(user_id=42)

        assert not os.path.exists(index_path)
        assert not os.path.exists(meta_path)
        assert 42 not in manager._indexes  # evicted from cache
        manager.close()

    def test_delete_user_index_query_returns_empty(self, temp_dir):
        """Querying a user after their index is deleted returns empty results."""
        manager = PerUserIndexManager(base_path=temp_dir, dimension=DIM)
        manager.add_embeddings_batch(list(range(10)), user_id=5, vectors=random_vectors(10))

        manager.delete_user_index(user_id=5)

        ids, scores = manager.query(vector=random_vector(), user_id=5, k=10)
        assert len(ids) == 0
        assert len(scores) == 0
        manager.close()


if __name__ == "__main__":
    pytest.main([__file__, "-v","-s","--tb=short"])
