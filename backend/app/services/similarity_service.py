import logging
import time
from typing import List, Optional, Sequence, Tuple

import numpy as np

from ann.ann_index import PgVectorIndex
from embeddings.extractor import (
    combine_embeddings,
    get_image_embedding,
    get_text_embedding,
)

logger = logging.getLogger(__name__)

index = PgVectorIndex()


def remove_from_ann_index(image_id: str, user_id: str) -> bool:
    """Clear the embedding column for a given closet item."""
    logger.info("Clearing embedding for user=%s image_id=%s", user_id, image_id)
    index.delete(user_id=user_id, image_id=image_id)
    return True


def find_similar_items(
    user_id: str,
    image_bytes: Optional[bytes] = None,
    text: Optional[str] = None,
    k: int = 5,
    alpha: float = 0.5,
    min_score: float = 0.20,
) -> Tuple[List[str], np.ndarray]:
    """
    Core similarity function.

    Supports:
    - image-only search
    - text-only search
    - multimodal (image + text)

    Over-fetches from pgvector so that after min_score filtering we still
    return up to k results. Returns (image_ids, similarity_scores).
    """
    if image_bytes is None and text is None:
        raise ValueError("At least one of image_bytes or text must be provided.")

    if image_bytes is not None:
        _t0 = time.time()
        image_emb = get_image_embedding(image_bytes)
        print(f"CLIP inference: {time.time() - _t0:.2f}s")
    else:
        image_emb = None
    text_emb = get_text_embedding(text) if text is not None else None
    query_vector = combine_embeddings(image_emb, text_emb, alpha=alpha)

    k_fetch = k * 2
    ids, scores = index.query(user_id=user_id, vector=query_vector, k=k_fetch)

    if min_score > 0 and len(scores) > 0:
        mask = scores >= min_score
        ids = [i for i, keep in zip(ids, mask) if keep]
        scores = scores[mask]

    return ids[:k], scores[:k]


def add_item_embedding(
    user_id: str,
    image_id: str,
    image_bytes: bytes,
) -> None:
    """Compute CLIP embedding for an uploaded image and write it onto the row."""
    embedding = get_image_embedding(image_bytes)
    index.add(user_id=user_id, image_id=image_id, vector=embedding)


def add_item_embeddings_batch(
    user_id: str,
    items: Sequence[Tuple[str, np.ndarray]],
) -> None:
    """Batch write embeddings (used by backfill scripts)."""
    index.add_batch(user_id=user_id, items=items)
