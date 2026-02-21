from __future__ import annotations
import numpy as np

NORMALIZED: bool = True
SIMILARITY: str = "cosine"

def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    a = a.astype(np.float32, copy=False)
    b = b.astype(np.float32, copy=False)

    if NORMALIZED:
        # cosine similarity
        return float(np.dot(a, b))

    # Fallback incase normalization assumption is violated
    denom = (np.linalg.norm(a) * np.linalg.norm(b)) + 1e-12
    return float(np.dot(a, b) / denom)