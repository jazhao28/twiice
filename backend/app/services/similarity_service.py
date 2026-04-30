import logging
from typing import Optional, Tuple, List

import numpy as np

from embeddings.extractor import (
    get_image_embedding,
    get_text_embedding,
    combine_embeddings,
)

from ann.ann_index import PerUserIndexManager

logger = logging.getLogger(__name__)

# Initialize ANN manager (local FAISS storage path)
ann_manager = PerUserIndexManager(base_path="data/ann_indices")


def remove_from_ann_index(image_id: int, user_id: int):
    """
    Remove embedding from ANN index (soft delete via tombstone).
    Keeps ANN + storage in sync.
    """
    logger.info(f"Removing embedding {image_id} for user {user_id} from ANN index.")
    ann_manager.delete_embedding(image_id, user_id)
    return True


def find_similar_items(
    user_id: int,
    image_bytes: Optional[bytes] = None,
    text: Optional[str] = None,
    k: int = 5,
    alpha: float = 0.5,
    min_score: float = 0.20,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Core similarity function.

    Supports:
    - image-only search
    - text-only search
    - multimodal (image + text)

    Fetches extra candidates from FAISS so that after min_score filtering
    we still return up to k results. Items with cosine similarity below
    min_score are excluded — they are genuinely dissimilar.
    """

    if image_bytes is None and text is None:
        raise ValueError("At least one of image_bytes or text must be provided.")

    image_emb = None
    text_emb = None

    # Compute embeddings
    if image_bytes is not None:
        image_emb = get_image_embedding(image_bytes)

    if text is not None:
        text_emb = get_text_embedding(text)

    # Combine if both exist
    query_vector = combine_embeddings(image_emb, text_emb, alpha=alpha)

    # Over-fetch so filtering doesn't shrink results below k
    k_fetch = k * 2
    ids, scores = ann_manager.query(query_vector, user_id=user_id, k=k_fetch)

    # Drop items below the similarity floor
    if min_score > 0 and len(scores) > 0:
        mask = scores >= min_score
        ids, scores = ids[mask], scores[mask]

    return ids[:k], scores[:k]


def add_item_embedding(
    user_id: int,
    embedding_id: int,
    image_bytes: bytes,
):
    """
    Add a new clothing item embedding to ANN index.
    """
    embedding = get_image_embedding(image_bytes)
    ann_manager.add_embedding(
        embedding_id=embedding_id,
        user_id=user_id,
        vector=embedding,
    )


def add_item_embeddings_batch(
    user_id: int,
    embedding_ids: List[int],
    vectors: np.ndarray,
):
    """
    Batch insert (used for rebuilds or bulk uploads).
    """
    ann_manager.add_embeddings_batch(
        embedding_ids=embedding_ids,
        user_id=user_id,
        vectors=vectors,
    )