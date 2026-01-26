"""
Tests for PerUserIndexManager and UserIndex.
Tests basic functionality, persistence, user isolation, and stress tests.
"""

import pytest
import numpy as np
import os
import shutil
import tempfile
import time

from ann_index import UserIndex, PerUserIndexManager


@pytest.fixture
def temp_dir():
    """Create a temporary directory for test indexes."""
    dir_path = tempfile.mkdtemp()
    yield dir_path
    shutil.rmtree(dir_path, ignore_errors=True)


@pytest.fixture
def manager(temp_dir):
    """Create a fresh PerUserIndexManager for testing."""
    mgr = PerUserIndexManager(base_path=temp_dir, dimension=128)
    yield mgr
    mgr.close()


@pytest.fixture
def user_index(temp_dir):
    """Create a single UserIndex for testing."""
    idx = UserIndex(
        user_id=1,
        index_path=os.path.join(temp_dir, "user_1.index"),
        dimension=128
    )
    yield idx
    idx.close()


def random_vector(dim=128):
    """Generate a random normalized vector."""
    return np.random.randn(dim).astype(np.float32)


def random_vectors(n, dim=128):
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
        # Add a known vector
        known_vector = np.ones(128, dtype=np.float32)
        user_index.add_embedding(embedding_id=1, vector=known_vector)

        # Add random vectors
        for i in range(2, 11):
            user_index.add_embedding(embedding_id=i, vector=random_vector())

        # Query with the known vector
        ids, scores = user_index.query(vector=known_vector, k=5)

        assert len(ids) == 5
        assert ids[0] == 1  # Most similar should be itself
        assert scores[0] >= scores[1]  # Descending order

    def test_query_with_fewer_items_than_k(self, user_index):
        user_index.add_embedding(embedding_id=1, vector=random_vector())
        user_index.add_embedding(embedding_id=2, vector=random_vector())

        ids, scores = user_index.query(vector=random_vector(), k=10)

        assert len(ids) == 2  # Only 2 items exist

    def test_query_empty_index(self, user_index):
        ids, scores = user_index.query(vector=random_vector(), k=5)

        assert len(ids) == 0
        assert len(scores) == 0


class TestUserIndexPersistence:
    """Tests for UserIndex save/load functionality."""

    def test_index_persists_after_reload(self, temp_dir):
        index_path = os.path.join(temp_dir, "persist.index")

        # Create and populate index
        index1 = UserIndex(user_id=1, index_path=index_path, dimension=128)
        for i in range(10):
            index1.add_embedding(embedding_id=i, vector=random_vector())
        index1.close()

        # Reload and verify
        index2 = UserIndex(user_id=1, index_path=index_path, dimension=128)
        assert index2.size == 10
        index2.close()

    def test_query_works_after_reload(self, temp_dir):
        index_path = os.path.join(temp_dir, "query.index")
        known_vector = np.ones(128, dtype=np.float32)

        # Create index with known vector
        index1 = UserIndex(user_id=1, index_path=index_path, dimension=128)
        index1.add_embedding(embedding_id=42, vector=known_vector)
        index1.close()

        # Reload and query
        index2 = UserIndex(user_id=1, index_path=index_path, dimension=128)
        ids, scores = index2.query(vector=known_vector, k=1)

        assert ids[0] == 42
        assert scores[0] > 0.99  # Should be very similar to itself
        index2.close()


class TestPerUserIndexManager:
    """Tests for PerUserIndexManager multi-user functionality."""

    def test_add_embedding_creates_user_index(self, manager):
        manager.add_embedding(embedding_id=1, user_id=100, vector=random_vector())

        assert manager.get_user_embedding_count(100) == 1

    def test_multiple_users_separate_indexes(self, manager):
        # Add embeddings for two users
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
        # Add embeddings for two users with known vectors
        user1_vector = np.ones(128, dtype=np.float32)
        user2_vector = np.ones(128, dtype=np.float32) * -1

        manager.add_embedding(embedding_id=1001, user_id=1, vector=user1_vector)
        manager.add_embedding(embedding_id=2001, user_id=2, vector=user2_vector)

        # Query user 1 with user 1's vector
        ids, scores = manager.query(vector=user1_vector, user_id=1, k=10)

        assert len(ids) == 1
        assert ids[0] == 1001  # Only user 1's embedding
        assert 2001 not in ids  # User 2's embedding NOT present

    def test_nonexistent_user_returns_empty(self, manager):
        manager.add_embedding(embedding_id=1, user_id=100, vector=random_vector())

        ids, scores = manager.query(vector=random_vector(), user_id=99999, k=10)

        assert len(ids) == 0
        assert len(scores) == 0


class TestUserIsolation:
    """Tests specifically for user data isolation."""

    def test_identical_vectors_different_users(self, manager):
        """Each user should only see their own embeddings."""
        shared_vector = random_vector()

        manager.add_embedding(embedding_id=1, user_id=1, vector=shared_vector)
        manager.add_embedding(embedding_id=2, user_id=2, vector=shared_vector.copy())

        # User 1 queries
        ids1, _ = manager.query(vector=shared_vector, user_id=1, k=10)
        assert len(ids1) == 1
        assert ids1[0] == 1

        # User 2 queries
        ids2, _ = manager.query(vector=shared_vector, user_id=2, k=10)
        assert len(ids2) == 1
        assert ids2[0] == 2

    def test_no_cross_user_leakage_at_scale(self, manager):
        """With many users, ensure complete isolation."""
        num_users = 10
        per_user = 20

        # Add embeddings for each user
        embedding_id = 0
        for user_id in range(num_users):
            vectors = random_vectors(per_user)
            ids = list(range(embedding_id, embedding_id + per_user))
            manager.add_embeddings_batch(ids, user_id=user_id, vectors=vectors)
            embedding_id += per_user

        # Verify each user only sees their own embeddings
        for user_id in range(num_users):
            ids, _ = manager.query(vector=random_vector(), user_id=user_id, k=100)

            assert len(ids) == per_user  # Should get ALL of user's embeddings

            expected_start = user_id * per_user
            for id in ids:
                assert expected_start <= id < expected_start + per_user


class TestStress:
    """Performance and stress tests."""

    def test_scaling_embeddings(self, temp_dir):
        """Test query performance with growing index size."""
        index = UserIndex(
            user_id=1,
            index_path=os.path.join(temp_dir, "scale.index"),
            dimension=128
        )

        sizes = [100, 500, 1000, 5000]
        embedding_id = 0

        for target_size in sizes:
            # Add vectors to reach target size
            count = target_size - embedding_id
            vectors = random_vectors(count)
            new_ids = list(range(embedding_id, embedding_id + count))
            index.add_embeddings_batch(new_ids, vectors)
            embedding_id += count

            # Benchmark queries
            start = time.time()
            for _ in range(100):
                index.query(vector=random_vector(), k=10)
            elapsed = (time.time() - start) / 100 * 1000

            print(f"Size: {target_size:,} | Query: {elapsed:.2f}ms")

        assert index.size == 5000
        ids, _ = index.query(vector=random_vector(), k=10)
        assert len(ids) == 10
        index.close()

    def test_scaling_users(self, temp_dir):
        """Test with many users to ensure isolation and performance."""
        manager = PerUserIndexManager(base_path=temp_dir, dimension=128)
        num_users, per_user = 100, 50

        # Add embeddings for each user
        embedding_id = 0
        for user_id in range(num_users):
            vectors = random_vectors(per_user)
            ids = list(range(embedding_id, embedding_id + per_user))
            manager.add_embeddings_batch(ids, user_id=user_id, vectors=vectors)
            embedding_id += per_user

        # Verify counts
        for user_id in [0, 50, 99]:
            assert manager.get_user_embedding_count(user_id) == per_user

        # Query each test user - should get ALL their embeddings
        for user_id in [0, 50, 99]:
            ids, _ = manager.query(vector=random_vector(), user_id=user_id, k=100)

            assert len(ids) == per_user, f"User {user_id}: expected {per_user}, got {len(ids)}"

            expected_start = user_id * per_user
            for id in ids:
                assert expected_start <= id < expected_start + per_user

        manager.close()

    

if __name__ == "__main__":
    pytest.main([__file__, "-v", "--tb=short"])
