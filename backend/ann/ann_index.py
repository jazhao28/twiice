"""
Per-user ANN index using FAISS HNSW for clothing similarity search.

Supports mixed queries: both CLIP image embeddings and CLIP text embeddings
live in the same 512-dimensional vector space, so they can be added and
queried interchangeably. A text query like "red dress" will find visually
similar image embeddings, and vice versa.
"""

import faiss
import json
import numpy as np
import os
import threading
import time
from typing import Dict, List, Optional, Tuple


# Default CLIP ViT-B/32 output dimension
DEFAULT_DIMENSION = 512
DEFAULT_MODEL_ID = "clip_vit_b32_openai"


class UserIndex:
    """
    HNSW index that each user has.

    Stores both image and text embeddings in the same FAISS index
    (CLIP maps both modalities to the same vector space).

    Each index has a companion .meta.json file tracking version,
    model info, and timestamps for safe rebuilds.
    """

    def __init__(
        self,
        user_id: int,
        index_path: str,
        dimension: int = DEFAULT_DIMENSION,
        model_id: str = DEFAULT_MODEL_ID,
        M: int = 32,
        ef_construction: int = 128,
        ef_search: int = 64,
    ):
        self.user_id = user_id
        self.index_path = index_path
        self._meta_path = _meta_path_for(index_path)
        self.dimension = dimension
        self.model_id = model_id

        self.M = M
        self.ef_construction = ef_construction
        self.ef_search = ef_search

        self._lock = threading.RLock()
        self._version = 0
        self._deleted_ids: set = set()

        if not self._load_index():
            self._init_index()
            self._version = 1

    # ── Index lifecycle ──────────────────────────────────────────

    def _init_index(self):
        """Initialize a fresh HNSW index with inner-product metric."""
        base_index = faiss.IndexHNSWFlat(
            self.dimension,
            self.M,
            faiss.METRIC_INNER_PRODUCT,
        )
        base_index.hnsw.efConstruction = self.ef_construction
        base_index.hnsw.efSearch = self.ef_search
        self.index = faiss.IndexIDMap(base_index)

    def _load_index(self) -> bool:
        """Load index + metadata from disk. Returns False if missing or incompatible."""
        if not os.path.exists(self.index_path):
            return False

        meta = self._read_meta()
        if meta is not None:
            # Reject if dimension or model changed (caller should rebuild)
            if meta.get("dimension") != self.dimension:
                return False
            if meta.get("model_id") != self.model_id:
                return False
            self._version = meta.get("version", 1)
            self._deleted_ids = set(meta.get("deleted_ids", []))

        self.index = faiss.read_index(self.index_path)
        return True

    def save_index(self):
        """Persist index and metadata to disk."""
        os.makedirs(os.path.dirname(self.index_path) or ".", exist_ok=True)
        faiss.write_index(self.index, self.index_path)
        self._write_meta()

    def rebuild_index(self, new_ids: List[int], new_vectors: np.ndarray):
        """
        Atomically replace the index contents.

        Builds a new index in memory, writes to a temp file, then renames
        over the old file so readers never see a half-written index.
        Clears all tombstones since the rebuild already excludes deleted items.
        """
        with self._lock:
            # Build new index in memory
            self._init_index()
            vectors = self._normalize(new_vectors)
            ids = np.array(new_ids, dtype=np.int64)
            self.index.add_with_ids(vectors, ids)

            # Atomic swap: write to .tmp then rename
            tmp_path = self.index_path + ".tmp"
            os.makedirs(os.path.dirname(self.index_path) or ".", exist_ok=True)
            faiss.write_index(self.index, tmp_path)
            os.replace(tmp_path, self.index_path)

            # Tombstones are now baked out — the rebuilt index has no deleted items
            self._deleted_ids = set()

            self._version += 1
            self._write_meta()

    # ── Metadata ─────────────────────────────────────────────────

    def _read_meta(self) -> Optional[dict]:
        if not os.path.exists(self._meta_path):
            return None
        with open(self._meta_path, "r") as f:
            return json.load(f)

    def _write_meta(self):
        meta = {
            "version": self._version,
            "dimension": self.dimension,
            "model_id": self.model_id,
            "embedding_count": self.size,  # active count (excludes tombstones)
            "deleted_ids": sorted(self._deleted_ids),
            "updated_at": time.time(),
        }
        # Read created_at from existing meta if present
        existing = self._read_meta()
        if existing and "created_at" in existing:
            meta["created_at"] = existing["created_at"]
        else:
            meta["created_at"] = meta["updated_at"]

        with open(self._meta_path, "w") as f:
            json.dump(meta, f, indent=2)

    @property
    def version(self) -> int:
        return self._version

    # ── Core operations ──────────────────────────────────────────

    def _normalize(self, vectors: np.ndarray) -> np.ndarray:
        """L2-normalize vectors for cosine similarity via inner product."""
        vectors = np.ascontiguousarray(vectors, dtype=np.float32)
        if vectors.ndim == 1:
            vectors = vectors.reshape(1, -1)
        faiss.normalize_L2(vectors)
        return vectors

    def add_embedding(self, embedding_id: int, vector: np.ndarray):
        """Add a single embedding (image or text) to the index."""
        with self._lock:
            vector = self._normalize(vector)
            ids = np.array([embedding_id], dtype=np.int64)
            self.index.add_with_ids(vector, ids)
            self.save_index()

    def add_embeddings_batch(
        self,
        embedding_ids: List[int],
        vectors: np.ndarray,
    ):
        """Add multiple embeddings at once (more efficient than one-by-one)."""
        with self._lock:
            vectors = self._normalize(vectors)
            ids = np.array(embedding_ids, dtype=np.int64)
            self.index.add_with_ids(vectors, ids)
            self.save_index()

    def query(self, vector: np.ndarray, k: int = 5) -> Tuple[np.ndarray, np.ndarray]:
        """
        Find k most similar items in this user's closet.

        Works for both image and text query vectors — CLIP places them in
        the same space, so a text query finds similar images and vice versa.

        Tombstoned IDs are silently excluded. We over-fetch from FAISS to
        compensate so the caller still gets up to k results.

        Returns:
            (embedding_ids, similarity_scores) — most similar first.
        """
        with self._lock:
            vector = self._normalize(vector)
            k = min(k, self.size)  # size excludes tombstones

            if k == 0:
                return np.array([], dtype=np.int64), np.array([], dtype=np.float32)

            # Over-fetch to account for tombstoned IDs that will be filtered out
            fetch_k = min(self.index.ntotal, k + len(self._deleted_ids))
            similarities, ids = self.index.search(vector, fetch_k)

            # Walk results in similarity order, skip tombstones and -1 slots
            result_ids, result_scores = [], []
            for id_, score in zip(ids[0], similarities[0]):
                if id_ != -1 and id_ not in self._deleted_ids:
                    result_ids.append(id_)
                    result_scores.append(score)
                    if len(result_ids) >= k:
                        break

            return np.array(result_ids, dtype=np.int64), np.array(result_scores, dtype=np.float32)

    def delete_embedding(self, embedding_id: int):
        """
        Soft delete an embedding by tombstoning it.

        The vector stays in the HNSW graph (removing it would corrupt graph
        edges) but is excluded from all future query results. The tombstone
        is persisted to the metadata file so it survives restarts.

        No-op if the embedding_id was never added to this index.
        """
        with self._lock:
            # IndexIDMap.id_map holds every custom ID stored in the index.
            # Only tombstone IDs that actually exist to keep size accurate.
            known_ids = set(faiss.vector_to_array(self.index.id_map).tolist())
            if embedding_id not in known_ids:
                return
            self._deleted_ids.add(embedding_id)
            self._write_meta()

    @property
    def size(self) -> int:
        """Number of active (non-deleted) embeddings."""
        return self.index.ntotal - len(self._deleted_ids)

    @property
    def deleted_count(self) -> int:
        """Number of tombstoned embeddings still physically in the HNSW graph."""
        return len(self._deleted_ids)

    def close(self):
        pass


class PerUserIndexManager:
    """
    Manages multiple per-user FAISS indexes.

    Handles lazy loading, caching, and routing of add/query/rebuild
    operations to the correct user's index.
    """

    def __init__(
        self,
        base_path: str,
        dimension: int = DEFAULT_DIMENSION,
        model_id: str = DEFAULT_MODEL_ID,
        M: int = 32,
        ef_construction: int = 128,
        ef_search: int = 64,
    ):
        self.base_path = base_path
        self.dimension = dimension
        self.model_id = model_id
        self.M = M
        self.ef_construction = ef_construction
        self.ef_search = ef_search
        # Cache of loaded UserIndex instances, keyed by user_id
        self._indexes: Dict[int, UserIndex] = {}
        # Lock to protect access to the _indexes cache
        self._lock = threading.RLock()

    def _get_index_path(self, user_id: int) -> str:
        return os.path.join(self.base_path, f"user_{user_id}.index")

    def _get_or_create_index(self, user_id: int) -> UserIndex:
        with self._lock:
            if user_id not in self._indexes:
                self._indexes[user_id] = UserIndex(
                    user_id=user_id,
                    index_path=self._get_index_path(user_id),
                    dimension=self.dimension,
                    model_id=self.model_id,
                    M=self.M,
                    ef_construction=self.ef_construction,
                    ef_search=self.ef_search,
                )
            return self._indexes[user_id]

    def add_embedding(
        self,
        embedding_id: int,
        user_id: int,
        vector: np.ndarray,
    ):
        """Add embedding to a specific user's index."""
        user_index = self._get_or_create_index(user_id)
        user_index.add_embedding(embedding_id, vector)

    def add_embeddings_batch(
        self,
        embedding_ids: List[int],
        user_id: int,
        vectors: np.ndarray,
    ):
        """Add multiple embeddings to a user's index."""
        user_index = self._get_or_create_index(user_id)
        user_index.add_embeddings_batch(embedding_ids, vectors)

    def query(
        self,
        vector: np.ndarray,
        user_id: int,
        k: int = 5,
    ) -> Tuple[np.ndarray, np.ndarray]:
        """Query a user's closet. Returns (embedding_ids, scores)."""
        user_index = self._get_or_create_index(user_id)
        return user_index.query(vector, k)

    def delete_embedding(self, embedding_id: int, user_id: int):
        """Soft delete an embedding from a specific user's index."""
        user_index = self._get_or_create_index(user_id)
        user_index.delete_embedding(embedding_id)

    def delete_user_index(self, user_id: int):
        """
        Permanently delete a user's index and metadata files, and evict
        from the in-memory cache. Used when a user deletes their account
        or all their closet items.
        """
        with self._lock:
            index_path = self._get_index_path(user_id)
            meta_path = _meta_path_for(index_path)

            # Evict from cache before touching files
            self._indexes.pop(user_id, None)

            for path in [index_path, meta_path]:
                if os.path.exists(path):
                    os.remove(path)

    # Rebuild is needed if model or dimension changes, to avoid incompatible indexes.
    # Called by caller after they generate new embeddings with the updated model.
    def rebuild_user_index(
        self,
        user_id: int,
        embedding_ids: List[int],
        vectors: np.ndarray,
    ):
        """Rebuild a user's index from scratch (e.g. after model change)."""
        user_index = self._get_or_create_index(user_id)
        user_index.rebuild_index(embedding_ids, vectors)

    # ── Helpers ───────────────────────────────────────────────────

    def get_user_embedding_count(self, user_id: int) -> int:
        index_path = self._get_index_path(user_id)
        if user_id in self._indexes:
            return self._indexes[user_id].size
        elif os.path.exists(index_path):
            user_index = self._get_or_create_index(user_id)
            return user_index.size
        else:
            return 0

    def get_user_index_version(self, user_id: int) -> int:
        """Get the current version of a user's index."""
        user_index = self._get_or_create_index(user_id)
        return user_index.version

    @property
    def user_count(self) -> int:
        return len(self._indexes)

    def close(self):
        with self._lock:
            for user_index in self._indexes.values():
                user_index.close()
            self._indexes.clear()


def _meta_path_for(index_path: str) -> str:
    """Derive metadata JSON path from index path."""
    base, _ = os.path.splitext(index_path)
    return base + ".meta.json"
