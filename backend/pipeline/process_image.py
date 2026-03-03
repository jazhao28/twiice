"""
backend.pipeline.process_image

Single entrypoint for all image-pipeline operations used by the routes:
  - add_to_index      : upload flow  → embed + store in per-user FAISS index
  - remove_from_index : delete flow  → soft-delete from FAISS + remove mapping
  - process_image     : compare flow → embed query image → ANN search → results

Routes should ONLY import from this module, never from ann/ or embeddings/
directly.  This keeps branching minimal and errors predictable.
"""

import os
import json
import logging
from typing import Any, Dict, List

from backend.embeddings.extractor import get_embedding
from backend.ann.ann_index import PerUserIndexManager

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Index + mapping storage
# ---------------------------------------------------------------------------

_BASE_DIR = os.path.dirname(os.path.dirname(__file__))
_ANN_DIR = os.path.join(_BASE_DIR, "data", "ann_indices")
os.makedirs(_ANN_DIR, exist_ok=True)

_index_manager = PerUserIndexManager(base_path=_ANN_DIR)


# ---------------------------------------------------------------------------
# ID mapping helpers  (FAISS int id  ↔  external id, i.e. s3_key)
# ---------------------------------------------------------------------------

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


# ---------------------------------------------------------------------------
# Public API — routes should only call these three functions
# ---------------------------------------------------------------------------

def add_to_index(user_id: str, s3_key: str, image_bytes: bytes) -> int:
    """
    Called after a successful S3 upload.
    Embeds the image, adds the vector to the user's FAISS index,
    and records the FAISS-int-id → s3_key mapping.

    Returns the internal integer id assigned to this embedding.
    """
    embedding = get_embedding(image_bytes)

    mapping = _load_mapping(user_id)
    next_id = max((int(k) for k in mapping), default=-1) + 1

    # PerUserIndexManager.add_embedding(embedding_id, user_id, vector)
    _index_manager.add_embedding(
        embedding_id=next_id,
        user_id=user_id,
        vector=embedding,
    )

    mapping[str(next_id)] = s3_key
    _save_mapping(user_id, mapping)

    logger.info("Indexed image %s for user %s (internal_id=%d)", s3_key, user_id, next_id)
    return next_id


def remove_from_index(user_id: str, s3_key: str) -> bool:
    """
    Called when a user deletes an image.
    Looks up the internal FAISS id from the mapping, soft-deletes
    the vector, and removes the mapping entry.

    Returns True if found and deleted, False if s3_key wasn't indexed.
    """
    mapping = _load_mapping(user_id)

    # Reverse lookup: find the internal int id for this s3_key
    internal_id = None
    for int_id, ext_id in mapping.items():
        if ext_id == s3_key:
            internal_id = int_id
            break

    if internal_id is None:
        logger.warning("s3_key %s not found in mapping for user %s", s3_key, user_id)
        return False

    # PerUserIndexManager.delete_embedding(embedding_id, user_id)
    _index_manager.delete_embedding(
        embedding_id=int(internal_id),
        user_id=user_id,
    )

    del mapping[internal_id]
    _save_mapping(user_id, mapping)

    logger.info("Removed image %s from index for user %s", s3_key, user_id)
    return True


def process_image(user_id: str, image_bytes: bytes, k: int = 5) -> Dict[str, Any]:
    """
    Compare pipeline:  image bytes → CLIP embedding → per-user FAISS search → results.

    Returns:
        { "results": [ { "id": <s3_key>, "score": <float> }, ... ] }
    """
    if k <= 0:
        raise ValueError("k must be a positive integer")

    mapping = _load_mapping(user_id)
    if not mapping:
        return {"results": []}

    query_vec = get_embedding(image_bytes)

    # PerUserIndexManager.query(vector, user_id, k) → (ids, scores)
    ids, scores = _index_manager.query(
        vector=query_vec,
        user_id=user_id,
        k=k,
    )

    results: List[Dict[str, Any]] = []
    for eid, score in zip(ids, scores):
        ext = mapping.get(str(int(eid)))
        if ext is not None:
            results.append({"id": ext, "score": round(float(score), 4)})

    return {"results": results}