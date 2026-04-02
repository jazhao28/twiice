import boto3
from botocore.config import Config
from PIL import Image
from io import BytesIO
import os
import logging
from botocore.exceptions import ClientError
from ..database.supabase_client import supabase  # Import your initialized client

IMAGE_RESOLUTION = (1024, 1024)
THUMB_RESOLUTION = (256, 256) # Task #5 Requirement

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

BUCKET_NAME = os.getenv('AWS_BUCKET_NAME', 'overconsumption-app-dev')
REGION = os.getenv('AWS_REGION', 'us-west-1')

s3 = boto3.client(
    's3',
    region_name=REGION,
    aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
    aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
    config=Config(connect_timeout=5, read_timeout=10, retries={'max_attempts': 1})
)

def get_presigned_url(s3_key, expires_in=3600):
    try:
        return s3.generate_presigned_url(
            'get_object',
            Params={'Bucket': BUCKET_NAME, 'Key': s3_key},
            ExpiresIn=expires_in
        )
    except Exception as e:
        logger.error(f"Error during image URL retrieval: {e}")
        return None

def upload_image(image_file, user_id, image_id, category="uncategorized"):
    """
    1. Resizes main image and generates thumbnail.
    2. Uploads both to S3.
    3. Saves record to Supabase (Replacing metadata.json).
    """
    try:
        # --- 1. Process Main Image ---
        img = Image.open(image_file)
        img.verify()
        image_file.seek(0)
        img = Image.open(image_file)
        
        main_img = img.copy().resize(IMAGE_RESOLUTION)
        thumb_img = img.copy().resize(THUMB_RESOLUTION)

        # Keys
        s3_key = f"users/{user_id}/images/{image_id}.jpg"
        thumb_key = f"users/{user_id}/thumbs/{image_id}.jpg"

        # --- 2. Upload Main Image ---
        buffer = BytesIO()
        main_img.save(buffer, format='JPEG', quality=85)
        buffer.seek(0)
        s3.upload_fileobj(buffer, BUCKET_NAME, s3_key, ExtraArgs={'ContentType': 'image/jpeg'})

        # --- 3. Upload Thumbnail (Task #5) ---
        thumb_buffer = BytesIO()
        thumb_img.save(thumb_buffer, format='JPEG', quality=70)
        thumb_buffer.seek(0)
        s3.upload_fileobj(thumb_buffer, BUCKET_NAME, thumb_key, ExtraArgs={'ContentType': 'image/jpeg'})

        # --- 4. Write to Supabase (Task #1) ---
        data = {
            "image_id": image_id,
            "user_id": user_id,
            "s3_key": s3_key,
            "thumbnail_key": thumb_key,
            "category": category,
        }
        
        response = supabase.table("closet_items").insert(data).execute()
        logger.info(f"Database record created for {image_id}")

        return s3_key
    except Exception as e:
        logger.error(f"Error during S3/DB upload: {e}")
        return None

def list_user_images(user_id, page=1, page_size=20):
    """List images from Supabase with Pagination (Task #4)."""
    try:
        start = (page - 1) * page_size
        end = start + page_size - 1

        # Query Supabase instead of metadata.json
        response = supabase.table("closet_items") \
            .select("*") \
            .eq("user_id", user_id) \
            .order("created_at", desc=True) \
            .range(start, end) \
            .execute()

        items = response.data
        
        for item in items:
            item['url'] = get_presigned_url(item['s3_key'])
            item['thumb_url'] = get_presigned_url(item['thumbnail_key'])
            
        return items
    except Exception as e:
        logger.error(f"Failed to list images from DB: {e}")
        return []

def delete_image(user_id, image_id):
    """Harden Delete: S3 + DB """
    try:
        # 1. Fetch metadata first to get keys
        res = supabase.table("closet_items").select("*").eq("image_id", image_id).single().execute()
        if not res.data:
            return False
        
        item = res.data

        # 2. Delete from S3
        s3.delete_object(Bucket=BUCKET_NAME, Key=item['s3_key'])
        s3.delete_object(Bucket=BUCKET_NAME, Key=item['thumbnail_key'])
        
        # 3. Delete from DB
        supabase.table("closet_items").delete().eq("image_id", image_id).execute()

        logger.info(f"Hard delete successful for {image_id}")
        return True
    except Exception as e:
        logger.error(f"Hard delete failed for {image_id}: {str(e)}")
        return False

def download_image(s3_key):
    """
    Download image bytes from S3. 
    Used by the pipeline to fetch the image for embedding generation.
    """
    try:
        response = s3.get_object(Bucket=BUCKET_NAME, Key=s3_key)
        return response['Body'].read()
    except ClientError as e:
        logger.error(f"Failed to download image from S3: {e}")
        return None