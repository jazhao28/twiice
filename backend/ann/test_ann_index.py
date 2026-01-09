"""
Run tests using: python test_ann_index.py
"""

import numpy as np
import os
import tempfile
from ann_index import ANNIndex


def test_basic_add_and_query():
    """
    Test 1: Basic functionality - add items and query for similar ones.
    """
    print("\n=== Test 1: Basic Add and Query ===")
    
    # Create index with 8-dimensional vectors (small for testing)
    with tempfile.TemporaryDirectory() as tmpdir:
        index = ANNIndex(
            index_path=os.path.join(tmpdir, "test.index"),
            dimension=8
        )
        
        # Create 3 "clothing embeddings" - just random vectors for testing
        # In reality, these would come from your teammate's embedding model
        red_shirt = np.array([1.0, 0.0, 0.0, 0.5, 0.2, 0.1, 0.3, 0.4])
        blue_pants = np.array([0.0, 1.0, 0.0, 0.1, 0.8, 0.2, 0.1, 0.5])
        red_jacket = np.array([0.9, 0.1, 0.0, 0.6, 0.3, 0.1, 0.2, 0.3])  # Similar to red_shirt!
        
        # Add to index with IDs (could be database IDs)
        index.add_embeddings(id=101, vector=red_shirt)
        index.add_embeddings(id=102, vector=blue_pants)
        index.add_embeddings(id=103, vector=red_jacket)
        
        print(f"Added {index.size} items to index")
        
        # Query with red_shirt
        query_vector = np.array([1.0, 0.0, 0.0, 0.5, 0.2, 0.1, 0.3, 0.4])  
        
        ids, similarities = index.query(query_vector, k=3)
        
        print(f"Query results:")
        print(f"  IDs: {ids}")
        print(f"  Similarities: {similarities}")
        
        # red shirt similarity should be 1
        assert ids[0] == 101, f"Expected id 101, got {ids[0]}"
        
        # red_jacket (id=103) should be second most similar
        assert ids[1] == 103, f"Expected id 103 as second, got {ids[1]}"
        
        print("Add + Query passed!")
    

def test_batch_add():
    """
    Test 2: Test batch adding of multiple embeddings.
    """
    print("\n=== Test 2: Batch Add ===")
    
    with tempfile.TemporaryDirectory() as tmpdir:
        index = ANNIndex(
            index_path=os.path.join(tmpdir, "test.index"),
            dimension=4
        )
        
        # Create 5 random vectors
        np.random.seed(42)  
        vectors = np.random.rand(5, 4).astype(np.float32)
        ids = np.array([10, 20, 30, 40, 50])
        
        # Add batch
        index.add_embeddings_batch(ids, vectors)
        
        print(f"Batch added {index.size} items")
        assert index.size == 5, f"Expected 5 items, got {index.size}"
        
        result_ids, similarities = index.query(vectors[0], k=3)
        
        print(f"Query results: IDs={result_ids}, similarities={similarities}")
        
        print("Batch add passed!")


def test_save_and_load():
    """
    Test 3: Test saving index to disk and loading it back.
    """
    print("\n=== Test 3: Save and Load ===")
    
    with tempfile.TemporaryDirectory() as tmpdir:
        index_path = os.path.join(tmpdir, "saved.index")
        
        # Create and populate index
        index = ANNIndex(index_path=index_path, dimension=4)
        
        vec1 = np.array([1.0, 0.0, 0.0, 0.0])
        vec2 = np.array([0.0, 1.0, 0.0, 0.0])
        
        index.add_embeddings(id=100, vector=vec1)
        index.add_embeddings(id=200, vector=vec2)
        
        print(f"Created index with {index.size} items")
        
        # Save to disk
        index.save_index()
        print(f"Saved index to {index_path}")
        assert os.path.exists(index_path), "Index file not created"
        
        # Create a new index instance and load
        new_index = ANNIndex(index_path=index_path, dimension=4)
        new_index.load_index()
        
        print(f"Loaded index with {new_index.size} items")
        assert new_index.size == 2, f"Expected 2 items, got {new_index.size}"
        
        # Verify query still works
        ids, sims = new_index.query(vec1, k=2)
        assert ids[0] == 100, f"Expected id 100, got {ids[0]}"
        
        print("Save Load passed!")


def test_empty_index_query():
    """
    Test 4: Query on empty index should return empty results
    """
    print("\n=== Test 4: Empty Index Query ===")
    
    with tempfile.TemporaryDirectory() as tmpdir:
        index = ANNIndex(
            index_path=os.path.join(tmpdir, "test.index"),
            dimension=4
        )
        
        query = np.array([1.0, 0.0, 0.0, 0.0])
        ids, similarities = index.query(query, k=5)
        
        print(f"Query on empty index: ids={ids}, similarities={similarities}")
        
        assert len(ids) == 0, f"Expected empty, got {ids}"
        assert len(similarities) == 0, f"Expected empty, got {similarities}"
        
        print("Empty index query passed!")


if __name__ == "__main__":
    test_basic_add_and_query()
    test_batch_add()
    test_save_and_load()
    test_empty_index_query()
    
    
    print("\n" + "="*50)
    print("All tests passed! ✓")
    print("="*50)

