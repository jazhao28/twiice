# Single entrypoint for all image-pipeline operations.
# All ANN state lives in Supabase Postgres (pgvector) — no local index files
# and no FAISS-int-id ↔ image_id mapping, because the embedding sits on the
# closet_items row itself.

import logging
from typing import Any, Dict, List

from app.services.similarity_service import (
    add_item_embedding,
    find_similar_items,
    remove_from_ann_index,
)

logger = logging.getLogger(__name__)


def add_to_index(user_id: str, image_id: str, image_bytes: bytes) -> str:
    """
    Called after a successful S3 upload + closet_items insert.
    Embeds the image and writes the vector onto the row.
    """
    add_item_embedding(
        user_id=user_id,
        image_id=image_id,
        image_bytes=image_bytes,
    )
    logger.info("Indexed image_id=%s for user=%s", image_id, user_id)
    return image_id


def remove_from_index(user_id: str, image_id: str) -> bool:
    """Clear the embedding column for an image being deleted."""
    remove_from_ann_index(image_id=image_id, user_id=user_id)
    logger.info("Cleared embedding for image_id=%s user=%s", image_id, user_id)
    return True


def process_image(
    user_id: str,
    image_bytes: bytes,
    k: int = 5,
    min_score: float = 0.20,
) -> Dict[str, Any]:
    """Compare pipeline: bytes → CLIP embedding → pgvector search → results."""
    if k <= 0:
        raise ValueError("k must be a positive integer")

    ids, scores = find_similar_items(
        user_id=user_id,
        image_bytes=image_bytes,
        text=None,
        k=k,
        min_score=min_score,
    )

    results: List[Dict[str, Any]] = [
        {"id": image_id, "score": round(float(score), 4)}
        for image_id, score in zip(ids, scores)
    ]
    return {"results": results}
