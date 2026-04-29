import logging

from database.supabase_client import supabase


logger = logging.getLogger(__name__)


def save_image_embedding(user_id: str, image_id: str, embedding_id: int) -> dict | None:
    """
    Persist the FAISS embedding id onto the existing closet_items row.
    """
    response = (
        supabase.table("closet_items")
        .update({"embedding_id": embedding_id})
        .eq("user_id", user_id)
        .eq("image_id", image_id)
        .execute()
    )

    if not response.data:
        logger.warning(
            "No closet_items row found while saving embedding_id=%s for user=%s image_id=%s",
            embedding_id,
            user_id,
            image_id,
        )
        return None

    logger.info(
        "Saved embedding_id=%s for user=%s image_id=%s",
        embedding_id,
        user_id,
        image_id,
    )
    return response.data[0]


def delete_image_embedding(user_id: str, image_id: str) -> dict | None:
    """
    Clear the FAISS embedding id from the existing closet_items row.
    """
    response = (
        supabase.table("closet_items")
        .update({"embedding_id": None})
        .eq("user_id", user_id)
        .eq("image_id", image_id)
        .execute()
    )

    if not response.data:
        logger.warning(
            "No closet_items row found while clearing embedding for user=%s image_id=%s",
            user_id,
            image_id,
        )
        return None

    logger.info("Cleared embedding_id for user=%s image_id=%s", user_id, image_id)
    return response.data[0]
