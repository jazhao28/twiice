import faiss
import numpy as np
import os
import threading
from typing import Dict, List, Tuple


class UserIndex:
    """
    HNSW index that each user has
    """
    def __init__(
        self,
        user_id: int,
        index_path: str,
        dimension: int,
        M: int = 32,
        ef_construction: int = 128,
        ef_search: int = 64
    ):
        self.user_id = user_id

        # Path where this user's index will be saved
        # e.g., "/data/indexes/user_100.index"
        self.index_path = index_path

        self.dimension = dimension

        self.M = M                           # connections per node in graph
        self.ef_construction = ef_construction  # candidate list size during index build
        self.ef_search = ef_search           # candidate list size search

        # Thread lock for safe concurrent access
        self._lock = threading.RLock()

        if not self.load_index():
            self._init_index()

    def _init_index(self):
        """Initialize HNSW index """

        # HNSW init with inner product (for cosine similarity after normalization)
        base_index = faiss.IndexHNSWFlat(
            self.dimension,            
            self.M,                   # Graph connectivity
            faiss.METRIC_INNER_PRODUCT
        )

        base_index.hnsw.efConstruction = self.ef_construction
        base_index.hnsw.efSearch = self.ef_search

        # Wrap with IndexIDMap to use custom embedding IDs
        self.index = faiss.IndexIDMap(base_index)

    def load_index(self) -> bool:
        """
        Load index from disk if it exists
        """
        if not os.path.exists(self.index_path):
            return False

        self.index = faiss.read_index(self.index_path)
        return True

    def save_index(self):
        """Persist index to disk."""

        # Create directory if it doesn't exist
        # os.path.dirname extracts "/data/indexes" from "/data/indexes/user_100.index"
        os.makedirs(os.path.dirname(self.index_path) or ".", exist_ok=True)

        # Write FAISS index to file
        faiss.write_index(self.index, self.index_path)

    def _normalize(self, vectors: np.ndarray) -> np.ndarray:
        """
        Normalize vectors to unit length for cosine similarity.
        """

        # Float32 required by FAISS
        vectors = np.ascontiguousarray(vectors, dtype=np.float32)

    
        if vectors.ndim == 1:
            vectors = vectors.reshape(1, -1)

        faiss.normalize_L2(vectors)

        return vectors

    def add_embedding(self, embedding_id: int, vector: np.ndarray):
        """
        Add single embedding to index
        """

        # Acquire lock to prevent concurrent modification
        with self._lock:
            vector = self._normalize(vector)

            # Convert embedding_id to numpy array (FAISS requirement)
            # dtype=int64 is required by FAISS
            ids = np.array([embedding_id], dtype=np.int64)


            self.index.add_with_ids(vector, ids)

            self.save_index()

    def add_embeddings_batch(
        self,
        embedding_ids: List[int],
        vectors: np.ndarray
    ):
        """
        Add multiple embeddings at once (more efficient than one-by-one).
        """

        with self._lock:
            vectors = self._normalize(vectors)

            ids = np.array(embedding_ids, dtype=np.int64)

            # HNSW builds graph connections for all vectors at once
            self.index.add_with_ids(vectors, ids)

            self.save_index()

    def query(self, vector: np.ndarray, k: int = 5) -> Tuple[np.ndarray, np.ndarray]:
        """
        Find k most similar items in this user's closet.

        Args:
            vector: Query embedding (e.g., from photo taken in store)
            k: Number of similar items to return

        Returns:
            Tuple of (embedding_ids, similarity_scores)
            - embedding_ids: IDs of similar items, most similar first
            - similarity_scores: Cosine similarity in descending order
        """

        with self._lock:
            vector = self._normalize(vector)

            k = min(k, self.index.ntotal)

            # Empty index case
            if k == 0:
                return np.array([], dtype=np.int64), np.array([], dtype=np.float32)

            # Search index
            similarities, ids = self.index.search(vector, k)

            # Filter out -1 entries (unfilled slots if fewer than k results)
            # ids[0] extracts first row since we have single query
            valid_mask = ids[0] != -1

            return ids[0][valid_mask], similarities[0][valid_mask]

    @property
    def size(self) -> int:
        """Number of embeddings in this user's index"""
        return self.index.ntotal

    def close(self):
        pass


class PerUserIndexManager:
    """
    Manages multiple per-user indexes & handles loading/caching of indexes to correct user

    """

    def __init__(
        self,
        base_path: str,
        dimension: int,
        M: int = 32,
        ef_construction: int = 128,
        ef_search: int = 64
    ):
        # Base directory for all user indexes
        # e.g., "/data/indexes" -> "/data/indexes/user_100.index"
        self.base_path = base_path

        self.dimension = dimension
        self.M = M
        self.ef_construction = ef_construction
        self.ef_search = ef_search

        # Cache of loaded user indexes
        # map user_id -> UserIndex
        self._indexes: Dict[int, UserIndex] = {}

        # Lock for thread-safe cache access
        self._lock = threading.RLock()

    def _get_index_path(self, user_id: int) -> str:
        """Get file path of the user index on disk"""
        return os.path.join(self.base_path, f"user_{user_id}.index")

    def _get_or_create_index(self, user_id: int) -> UserIndex:
        """
        Retrieve existing UserIndex or create a new one if not present.
        """

        with self._lock:
            # Check cache first
            if user_id not in self._indexes:
                self._indexes[user_id] = UserIndex(
                    user_id=user_id,
                    index_path=self._get_index_path(user_id),
                    dimension=self.dimension,
                    M=self.M,
                    ef_construction=self.ef_construction,
                    ef_search=self.ef_search
                )

            return self._indexes[user_id]

    def add_embedding(
        self,
        embedding_id: int,
        user_id: int,
        vector: np.ndarray
    ):
        """Add embedding to a specific user's index."""

        user_index = self._get_or_create_index(user_id)

        user_index.add_embedding(embedding_id, vector)

    def add_embeddings_batch(
        self,
        embedding_ids: List[int],
        user_id: int,
        vectors: np.ndarray
    ):
        """Add multiple embeddings to a user's index."""

        user_index = self._get_or_create_index(user_id)
        user_index.add_embeddings_batch(embedding_ids, vectors)

    def query(
        self,
        vector: np.ndarray,
        user_id: int,
        k: int = 5
    ) -> Tuple[np.ndarray, np.ndarray]:
        """
        Query the user's closet 

        Returns (embedding_ids, scores) 
        """

        user_index = self._get_or_create_index(user_id)
        
        return user_index.query(vector, k)



    # Helpers for testing & stats

    def get_user_embedding_count(self, user_id: int) -> int:
        """Get number of embeddings for a user."""

        # Check if user has an index (without creating one)
        index_path = self._get_index_path(user_id)

        if user_id in self._indexes:
            return self._indexes[user_id].size
        elif os.path.exists(index_path):
            # Load to get count
            user_index = self._get_or_create_index(user_id)
            return user_index.size
        else:
            return 0

    @property
    def user_count(self) -> int:
        """Count users with indexes (loaded in cache)."""
        return len(self._indexes)

    def close(self):
        """Close all user indexes."""
        with self._lock:
            for user_index in self._indexes.values():
                user_index.close()
            self._indexes.clear()
