from __future__ import annotations
from pathlib import Path
import numpy as np
from backend.embeddings.extractor import get_embedding, MODEL_ID, EMBED_DIM

EXTS = {".jpg", ".jpeg", ".png", ".webp"}

def cosine_sim(a: np.ndarray, b: np.ndarray) -> float:
    # We can use this since we L2-normalized the embeddings
    return float(np.dot(a, b))

def main() -> None:
    img_dir = Path("backend/uploads")
    files = [p for p in sorted(img_dir.iterdir()) if p.suffix.lower() in EXTS and p.is_file()]

    if len(files) < 10:
        print(f"Need at least 10 images in {img_dir}.")
        return

    print("MODEL_ID:", MODEL_ID)
    print("EMBED_DIM:", EMBED_DIM)
    print("Found images:", len(files))
    print()

    # Tested 4 images for similarity (A and B similar, C and D unrelated)
    A = img_dir / "white-sweatpants.jpg"
    B = img_dir / "gray-sweatpants.jpg"
    C = img_dir / "shirt1.jpeg"
    D = img_dir / "black-socks.jpg"

    eA = get_embedding(A.read_bytes())
    eB = get_embedding(B.read_bytes())
    eC = get_embedding(C.read_bytes())
    eD = get_embedding(D.read_bytes())

    print("A:", A.name)
    print("B:", B.name)
    print("C:", C.name)
    print("D:", D.name)
    print()

    # Calculate cosine similarities
    sAB = cosine_sim(eA, eB)
    sAC = cosine_sim(eA, eC)
    sAD = cosine_sim(eA, eD)

    print(f"If similar, cosine should be close to 1.0; if unrelated, closer to 0.0")
    print(f"cosine(A,B) = {sAB:.4f}")
    print(f"cosine(A,C) = {sAC:.4f}")
    print(f"cosine(A,D) = {sAD:.4f}")
    print()

if __name__ == "__main__":
    main()