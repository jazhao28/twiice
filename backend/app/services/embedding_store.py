import logging

from backend.database.supabase_client import supabase


logger = logging.getLogger(__name__)


def save_image_embedding(user_id: str, s3_key: str, embedding_id: int) -> dict | None:
    """
    Persist the FAISS embedding id onto the existing closet_items row.
    """
    response = (
        supabase.table("closet_items")
        .update({"embedding_id": embedding_id})
        .eq("user_id", user_id)
        .eq("s3_key", s3_key)
        .execute()
    )

    if not response.data:
        logger.warning(
            "No closet_items row found while saving embedding_id=%s for user=%s s3_key=%s",
            embedding_id,
            user_id,
            s3_key,
        )
        return None

    logger.info(
        "Saved embedding_id=%s for user=%s s3_key=%s",
        embedding_id,
        user_id,
        s3_key,
    )
    return response.data[0]


def delete_image_embedding(user_id: str, s3_key: str) -> dict | None:
    """
    Clear the FAISS embedding id from the existing closet_items row.
    """
    response = (
        supabase.table("closet_items")
        .update({"embedding_id": None})
        .eq("user_id", user_id)
        .eq("s3_key", s3_key)
        .execute()
    )

    if not response.data:
        logger.warning(
            "No closet_items row found while clearing embedding for user=%s s3_key=%s",
            user_id,
            s3_key,
        )
        return None

    logger.info("Cleared embedding_id for user=%s s3_key=%s", user_id, s3_key)
    return response.data[0]
