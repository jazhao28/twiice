import faiss
import numpy as np
import os


class ANNIndex:
    def __init__(self, index_path: str, dimension: int, M: int = 32, ef_construction: int = 128):
        """        
        Args:
            index_path: Path where the FAISS index will be saved/loaded
            dimension: Dimension of the embedding vectors
            M: Number of connections per node in HNSW graph (higher M -> more memory)
            ef_construction: Size of dynamic candidate list during construction 
               
        """
        self.index_path = index_path
        self.dimension = dimension
        
        # Use HNSW with Inner Product metric for cosine similarity
        # When vectors are L2-normalized, inner product equals cosine similarity
        base_index = faiss.IndexHNSWFlat(dimension, M, faiss.METRIC_INNER_PRODUCT)
        
        # ef_construction controls build quality (only affects adding, not searching)
        base_index.hnsw.efConstruction = ef_construction
        # candidates to consider during search
        base_index.hnsw.efSearch = 32
        
        # Wrap with IndexIDMap to support custom integer IDs
        self.index = faiss.IndexIDMap(base_index)
        
    
    def _normalize(self, vector: np.ndarray) -> np.ndarray:
        """Normalize vector to unit length for cosine similarity."""
        vector = vector.astype(np.float32)
        if vector.ndim == 1:
            vector = vector.reshape(1, -1)
        faiss.normalize_L2(vector)
        return vector
    
    def add_embeddings(self, id: int, vector: np.ndarray):
        """
        Add a single embedding to the index.
        Args:
            id: embedding id
            vector: embedding vector
        """
        vector = self._normalize(vector)
        # FAISS expects ids to be a numpy array of int64
        ids = np.array([id], dtype=np.int64)
        self.index.add_with_ids(vector, ids)
    
    def add_embeddings_batch(self, ids: np.ndarray, vectors: np.ndarray):
        """
        Add multiple embeddings to the index at once.
        """
        vectors = vectors.astype(np.float32)
        if vectors.ndim == 1:
            vectors = vectors.reshape(1, -1)
        faiss.normalize_L2(vectors)
        ids = np.array(ids, dtype=np.int64)
        self.index.add_with_ids(vectors, ids)
    
    def save_index(self):
        """Save the FAISS index to disk."""
        # Ensure directory exists
        os.makedirs(os.path.dirname(self.index_path), exist_ok=True)
        faiss.write_index(self.index, self.index_path)
    
    def load_index(self):
        """Load the FAISS index from disk."""
        if os.path.exists(self.index_path):
            self.index = faiss.read_index(self.index_path)
        else:
            raise FileNotFoundError(f"No index found at {self.index_path}")
    
 
    
    def query(self, vector: np.ndarray, k: int = 5):
        """
        Query the index for k most similar items.
        """
        vector = self._normalize(vector)
        
        # Ensure k doesn't exceed number of indexed items
        k = min(k, self.index.ntotal)
        
        if k == 0:
            return np.array([], dtype=np.int64), np.array([], dtype=np.float32)
        
        similarities, ids = self.index.search(vector, k)
        
        # return 1d list of similarities w/ k neighbors in descending order along with their corresponding ids

        return ids[0], similarities[0]
    
    @property
    def size(self) -> int:
        """Return the number of embeddings in the index."""
        return self.index.ntotal