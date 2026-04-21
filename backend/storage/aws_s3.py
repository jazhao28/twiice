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

def upload_image(image_file, user_id, image_id, save_to_closet=True, category='Clothing', name=None, description=None):
    try:
        img = Image.open(image_file)
        img.verify()
        image_file.seek(0)
        img = Image.open(image_file)
        img = img.convert('RGB')
        
        # 1. Main image
        main_img = img.copy()
        main_img.thumbnail(IMAGE_RESOLUTION, Image.LANCZOS)
        
        # 2. Thumbnail image (Crop perfectly square)
        thumb_img = img.copy()
        w, h = thumb_img.size
        min_dim = min(w, h)
        thumb_img = thumb_img.crop(((w - min_dim) // 2, (h - min_dim) // 2,
                                    (w + min_dim) // 2, (h + min_dim) // 2))
        thumb_img = thumb_img.resize(THUMB_RESOLUTION, Image.LANCZOS)

        s3_key = f"users/{user_id}/images/{image_id}.jpg"
        thumb_key = f"users/{user_id}/thumbs/{image_id}.jpg"
        
        s3 = get_s3_client()

        buffer = BytesIO()
        main_img.save(buffer, format='JPEG', quality=85, optimize=True)
        buffer.seek(0)
        s3.upload_fileobj(buffer, BUCKET_NAME, s3_key, ExtraArgs={'ContentType': 'image/jpeg'})

        thumb_buffer = BytesIO()
        thumb_img.save(thumb_buffer, format='JPEG', quality=80, optimize=True)
        thumb_buffer.seek(0)
        s3.upload_fileobj(thumb_buffer, BUCKET_NAME, thumb_key, ExtraArgs={'ContentType': 'image/jpeg'})

        if save_to_closet:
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
                
            supabase.table("closet_items").insert(data).execute()
            logger.info(f"Database record created for {image_id}")

        return s3_key
    except Exception as e:
        logger.error(f"Error during S3/DB upload: {e}")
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

def delete_image(user_id, image_id):
    try:
        res = supabase.table("closet_items").select("*").eq("image_id", image_id).single().execute()
        if not res.data:
            return False
        
        item = res.data
        s3 = get_s3_client()
        s3.delete_object(Bucket=BUCKET_NAME, Key=item['s3_key'])
        s3.delete_object(Bucket=BUCKET_NAME, Key=item['thumbnail_key'])
        
        supabase.table("closet_items").delete().eq("image_id", image_id).execute()

        logger.info(f"Hard delete successful for {image_id}")
        return True
    except Exception as e:
        logger.error(f"Hard delete failed for {image_id}: {str(e)}")
        return False

def download_image(s3_key):
    try:
        response = get_s3_client().get_object(Bucket=BUCKET_NAME, Key=s3_key)
        return response['Body'].read()
    except ClientError as e:
        logger.error(f"Failed to download image from S3: {e}")
        return None