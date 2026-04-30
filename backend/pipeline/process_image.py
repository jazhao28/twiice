# Single entrypoint for all image-pipeline operations
import os
import json
import logging
from typing import Any, Dict, List

from app.services.similarity_service import (
    find_similar_items,
    add_item_embedding,
    remove_from_ann_index,
)
from app.services.embedding_store import (
    save_image_embedding,
    delete_image_embedding,
)

logger = logging.getLogger(__name__)

# Index + mapping storage
_BASE_DIR = os.path.dirname(os.path.dirname(__file__))
_ANN_DIR = os.path.join(_BASE_DIR, "data", "ann_indices")
os.makedirs(_ANN_DIR, exist_ok=True)

# ID mapping helpers (FAISS int id ↔ image_id UUID)
def _mapping_path(user_id: str) -> str:
    return os.path.join(_ANN_DIR, f"user_{user_id}.mapping.json")

def _load_mapping(user_id: str) -> Dict[str, str]:
    path = _mapping_path(user_id)
    if not os.path.exists(path):
        return {}
    with open(path, "r") as f:
        return json.load(f)

def _save_mapping(user_id: str, mapping: Dict[str, str]) -> None:
    with open(_mapping_path(user_id), "w") as f:
        json.dump(mapping, f, indent=2)

# Public API — routes should only call these three functions
def add_to_index(user_id: str, image_id: str, image_bytes: bytes) -> int:
    """
    Called after a successful S3 upload.
    Embeds the image, adds the vector to the user's FAISS index,
    and records the FAISS-int-id → image_id mapping.

    Returns the internal integer id assigned to this embedding.
    """
    mapping = _load_mapping(user_id)
    next_id = max((int(k) for k in mapping), default=-1) + 1

    add_item_embedding(
        user_id=user_id,
        embedding_id=next_id,
        image_bytes=image_bytes,
    )
    try:
        save_result = save_image_embedding(
            user_id=user_id,
            image_id=image_id,
            embedding_id=next_id,
        )
        if save_result is None:
            raise RuntimeError(
                f"closet_items row missing while saving embedding metadata for image_id={image_id}"
            )
    except Exception:
        remove_from_ann_index(
            image_id=next_id,
            user_id=user_id,
        )
        raise

    mapping[str(next_id)] = image_id
    _save_mapping(user_id, mapping)

    logger.info("Indexed image %s for user %s (internal_id=%d)", image_id, user_id, next_id)
    return next_id

def remove_from_index(user_id: str, image_id: str, clear_db_embedding: bool = True) -> bool:
    """
    Called when a user deletes an image.
    Looks up the internal FAISS id from the mapping, soft-deletes
    the vector, and removes the mapping entry.

    Returns True if found and deleted, False if image_id wasn't indexed.
    """
    mapping = _load_mapping(user_id)

    # Reverse lookup: find the internal int id for this image_id
    internal_id = None
    for int_id, ext_id in mapping.items():
        if ext_id == image_id:
            internal_id = int_id
            break

    if internal_id is None:
        logger.warning("image_id %s not found in mapping for user %s", image_id, user_id)
        return False

    remove_from_ann_index(
        image_id=int(internal_id),
        user_id=user_id,
    )

    if clear_db_embedding:
        delete_image_embedding(user_id=user_id, image_id=image_id)

    del mapping[internal_id]
    _save_mapping(user_id, mapping)

    logger.info("Removed image %s from index for user %s", image_id, user_id)
    return True

def process_image(
    user_id: str,
    image_bytes: bytes,
    k: int = 5,
    min_score: float = 0.20,
) -> Dict[str, Any]:
    """
    Compare pipeline: image bytes → similarity service → per-user FAISS search → results

    Returns:
        { "results": [ { "id": <image_id>, "score": <float> }, ... ] }
    """
    if k <= 0:
        raise ValueError("k must be a positive integer")

    mapping = _load_mapping(user_id)
    if not mapping:
        return {"results": []}

    ids, scores = find_similar_items(
        user_id=user_id,
        image_bytes=image_bytes,
        text=None,
        k=k,
        min_score=min_score,
    )

    results: List[Dict[str, Any]] = []
    for eid, score in zip(ids, scores):
        ext = mapping.get(str(int(eid)))
        if ext is not None:
            results.append({"id": ext, "score": round(float(score), 4)})

    return {"results": results}
