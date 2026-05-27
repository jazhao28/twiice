import boto3
from botocore.config import Config
from PIL import Image
from io import BytesIO
import os
import logging
from botocore.exceptions import ClientError
from pathlib import Path
from dotenv import load_dotenv

from database.supabase_client import supabase  

load_dotenv(Path(__file__).parent.parent / '.env')

IMAGE_RESOLUTION = (1024, 1024)
THUMB_RESOLUTION = (256, 256)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

BUCKET_NAME = os.getenv('AWS_BUCKET_NAME', 'overconsumption-app-dev')
REGION = os.getenv('AWS_REGION', 'us-west-1')

_s3_client = None


class StorageConsistencyError(RuntimeError):
    """Raised when the upload/delete pipeline cannot complete consistently."""

def get_s3_client():
    global _s3_client
    if _s3_client is None:
        _s3_client = boto3.client(
            's3',
            region_name=REGION,
            aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
            aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
            config=Config(connect_timeout=5, read_timeout=10, retries={'max_attempts': 1})
        )
    return _s3_client

def get_presigned_url(s3_key, expires_in=3600):
    try:
        return get_s3_client().generate_presigned_url(
            'get_object',
            Params={'Bucket': BUCKET_NAME, 'Key': s3_key},
            ExpiresIn=expires_in
        )
    except Exception as e:
        logger.error(f"Error during image URL retrieval: {e}")
        return None


def _prepare_image_variants(image_file):
    img = Image.open(image_file)
    img.verify()
    image_file.seek(0)

    img = Image.open(image_file).convert('RGB')

    main_img = img.copy()
    main_img.thumbnail(IMAGE_RESOLUTION, Image.LANCZOS)

    thumb_img = img.copy()
    w, h = thumb_img.size
    min_dim = min(w, h)
    thumb_img = thumb_img.crop(((w - min_dim) // 2, (h - min_dim) // 2,
                                (w + min_dim) // 2, (h + min_dim) // 2))
    thumb_img = thumb_img.resize(THUMB_RESOLUTION, Image.LANCZOS)

    main_buffer = BytesIO()
    main_img.save(main_buffer, format='JPEG', quality=85, optimize=True)
    main_bytes = main_buffer.getvalue()

    thumb_buffer = BytesIO()
    thumb_img.save(thumb_buffer, format='JPEG', quality=80, optimize=True)
    thumb_bytes = thumb_buffer.getvalue()

    return main_bytes, thumb_bytes


def _delete_s3_object(s3, s3_key, image_id, label):
    try:
        s3.delete_object(Bucket=BUCKET_NAME, Key=s3_key)
        logger.info("Deleted %s S3 object for image_id=%s key=%s", label, image_id, s3_key)
        return True
    except Exception as exc:
        logger.error(
            "Failed to delete %s S3 object for image_id=%s key=%s: %s",
            label,
            image_id,
            s3_key,
            exc,
        )
        return False


def _rollback_s3_uploads(s3, image_id, uploaded_keys):
    for label, s3_key in uploaded_keys:
        _delete_s3_object(s3, s3_key, image_id, f"rollback {label}")


def _delete_supabase_row(user_id, image_id):
    (
        supabase.table("closet_items")
        .delete()
        .eq("user_id", user_id)
        .eq("image_id", image_id)
        .execute()
    )
    logger.info("Deleted Supabase row during rollback for image_id=%s user_id=%s", image_id, user_id)
    return True

def upload_image(image_file, user_id, image_id, save_to_closet=True, category='Clothing', name=None, description=None):
    from pipeline.process_image import add_to_index, remove_from_index
    s3_key = f"users/{user_id}/images/{image_id}.jpg"
    thumb_key = f"users/{user_id}/thumbs/{image_id}.jpg"
    s3 = get_s3_client()
    uploaded_keys = []

    try:
        main_bytes, thumb_bytes = _prepare_image_variants(image_file)

        s3.upload_fileobj(BytesIO(main_bytes), BUCKET_NAME, s3_key, ExtraArgs={'ContentType': 'image/jpeg'})
        uploaded_keys.append(("main", s3_key))
        logger.info("Uploaded main image to S3 for image_id=%s key=%s", image_id, s3_key)

        s3.upload_fileobj(BytesIO(thumb_bytes), BUCKET_NAME, thumb_key, ExtraArgs={'ContentType': 'image/jpeg'})
        uploaded_keys.append(("thumbnail", thumb_key))
        logger.info("Uploaded thumbnail to S3 for image_id=%s key=%s", image_id, thumb_key)

        if not save_to_closet:
            return s3_key

        data = {
            "image_id": image_id,
            "user_id": user_id,
            "s3_key": s3_key,
            "thumbnail_key": thumb_key,
            "category": category,
        }
        if name:
            data["name"] = name
        if description:
            data["description"] = description

        try:
            response = supabase.table("closet_items").insert(data).execute()
            if not response.data:
                raise StorageConsistencyError(
                    f"Supabase insert returned no row for image_id={image_id}"
                )
            logger.info("Inserted Supabase metadata for image_id=%s", image_id)
        except Exception as exc:
            logger.error("Supabase insert failed for image_id=%s: %s", image_id, exc)
            _rollback_s3_uploads(s3, image_id, reversed(uploaded_keys))
            raise StorageConsistencyError(
                f"Upload rolled back after Supabase failure for image_id={image_id}"
            ) from exc

        try:
            add_to_index(user_id=user_id, image_id=image_id, image_bytes=main_bytes)
            logger.info("Added image_id=%s to ANN index", image_id)
        except Exception as exc:
            logger.critical("ANN index update failed for image_id=%s: %s", image_id, exc)

            try:
                removed_from_index = remove_from_index(
                    user_id=user_id,
                    image_id=image_id,
                )
                if removed_from_index:
                    logger.info("Removed partial ANN state for image_id=%s during rollback", image_id)
            except Exception as ann_rollback_exc:
                logger.critical(
                    "Failed to remove partial ANN state during rollback for image_id=%s: %s",
                    image_id,
                    ann_rollback_exc,
                )

            try:
                _delete_supabase_row(user_id, image_id)
            except Exception as db_rollback_exc:
                logger.critical(
                    "Failed to delete Supabase row during ANN rollback for image_id=%s: %s",
                    image_id,
                    db_rollback_exc,
                )

            _rollback_s3_uploads(s3, image_id, reversed(uploaded_keys))
            raise StorageConsistencyError(
                f"Upload rolled back after ANN failure for image_id={image_id}"
            ) from exc

        return s3_key
    except StorageConsistencyError:
        raise
    except Exception as exc:
        logger.error("Error during upload pipeline for image_id=%s: %s", image_id, exc)
        if uploaded_keys:
            _rollback_s3_uploads(s3, image_id, reversed(uploaded_keys))
        return None

def list_user_images(user_id, page=1, page_size=20):
    try:
        start = (page - 1) * page_size
        end = start + page_size - 1

        response = supabase.table("closet_items") \
            .select("*") \
            .eq("user_id", user_id) \
            .order("created_at", desc=True) \
            .range(start, end) \
            .execute()

        items = response.data
        
        for item in items:
            item['url'] = get_presigned_url(item['s3_key'])
            thumb = get_presigned_url(item['thumbnail_key'])
            item['thumb_url'] = thumb
            item['thumbnail_url'] = thumb
            
        return items
    except Exception as e:
        logger.error(f"Failed to list images from DB: {e}")
        return []

def purge_user_closet(user_id: str) -> int:
    """
    Remove any remaining closet_items rows for a user and best-effort S3 cleanup.
    Used after account deletion when per-item delete_image may fail (e.g. ANN/pgvector errors).
    """
    res = (
        supabase.table("closet_items")
        .select("image_id, s3_key, thumbnail_key")
        .eq("user_id", user_id)
        .execute()
    )
    remaining = res.data or []
    if not remaining:
        return 0

    s3 = get_s3_client()
    for item in remaining:
        image_id = item.get("image_id", "unknown")
        for label, key_name in (("main", "s3_key"), ("thumbnail", "thumbnail_key")):
            key_value = item.get(key_name)
            if key_value:
                _delete_s3_object(s3, key_value, image_id, label)

    (
        supabase.table("closet_items")
        .delete()
        .eq("user_id", user_id)
        .execute()
    )
    logger.info("Purged %d remaining closet_items for user_id=%s", len(remaining), user_id)
    return len(remaining)


def delete_image(user_id, image_id):
    from pipeline.process_image import remove_from_index
    ann_removed = False
    s3_deleted = []

    try:
        res = (
            supabase.table("closet_items")
            .select("*")
            .eq("user_id", user_id)
            .eq("image_id", image_id)
            .single()
            .execute()
        )
        if not res.data:
            logger.warning("Delete aborted: image_id=%s user_id=%s not found in Supabase", image_id, user_id)
            return False

        item = res.data
        s3 = get_s3_client()

        try:
            ann_removed = remove_from_index(
                user_id=user_id,
                image_id=image_id,
            )
            if not ann_removed:
                logger.warning("ANN index had no entry for image_id=%s user_id=%s", image_id, user_id)
            else:
                logger.info("Removed image_id=%s from ANN index", image_id)
        except Exception as exc:
            logger.error("Failed to remove image_id=%s from ANN index: %s", image_id, exc)
            raise StorageConsistencyError(
                f"Delete stopped before S3 removal because ANN removal failed for image_id={image_id}"
            ) from exc

        for label, key_name in (("main", "s3_key"), ("thumbnail", "thumbnail_key")):
            key_value = item.get(key_name)
            if not key_value:
                logger.warning("Missing %s key in Supabase row for image_id=%s", key_name, image_id)
                continue
            if not _delete_s3_object(s3, key_value, image_id, label):
                raise StorageConsistencyError(
                    f"Delete stopped before DB removal because S3 deletion failed for image_id={image_id} key={key_value}"
                )
            s3_deleted.append(key_value)

        (
            supabase.table("closet_items")
            .delete()
            .eq("user_id", user_id)
            .eq("image_id", image_id)
            .execute()
        )

        logger.info("Hard delete successful for image_id=%s", image_id)
        return True
    except Exception as exc:
        logger.error(
            "Hard delete failed for image_id=%s user_id=%s ann_removed=%s s3_deleted=%s: %s",
            image_id,
            user_id,
            ann_removed,
            s3_deleted,
            exc,
        )
        return False
    finally:
        logger.info(
            "Delete pipeline finished for image_id=%s user_id=%s ann_removed=%s s3_deleted_count=%d",
            image_id,
            user_id,
            ann_removed,
            len(s3_deleted),
        )

def download_image(s3_key):
    try:
        response = get_s3_client().get_object(Bucket=BUCKET_NAME, Key=s3_key)
        return response['Body'].read()
    except ClientError as e:
        logger.error(f"Failed to download image from S3: {e}")
        return None
