import boto3
from botocore.config import Config
from PIL import Image
from io import BytesIO
import os
import logging
import json
from pathlib import Path
from datetime import datetime, timezone
from botocore.exceptions import ClientError
from dotenv import load_dotenv

# Load .env from the backend root, regardless of where the process is started
load_dotenv(Path(__file__).parent.parent / '.env')

MAX_IMAGE_SIZE = (1600, 1600)  # max dimensions — aspect ratio is preserved
THUMBNAIL_SIZE = 300           # square thumbnail side length in pixels

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# AWS S3 Configuration
# Bucket Directory Path is /users/{user_id}/images
BUCKET_NAME = os.getenv('AWS_BUCKET_NAME', 'overconsumption-app-dev')
REGION = os.getenv('AWS_REGION', 'us-west-1')

# Lazy S3 client — created on first use so that load_dotenv() runs first
_s3_client = None

def get_s3_client():
    global _s3_client
    if _s3_client is None:
        _s3_client = boto3.client(
            's3',
            region_name=os.getenv('AWS_REGION', 'us-west-1'),
            aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
            aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
            config=Config(connect_timeout=5, read_timeout=10, retries={'max_attempts': 1})
        )
    return _s3_client


def get_presigned_url(s3_key, expires_in=3600):
    """Generate a temporary URL for an image."""
    try:
        return get_s3_client().generate_presigned_url(
            'get_object',
            Params={'Bucket': BUCKET_NAME, 'Key': s3_key},
            ExpiresIn=expires_in
        )
    except Exception as e:
        print(f"Error during image URL retrieval: {e}")
        return None

def update_user_metadata(user_id, image_id, category='Clothing', name=None, description=None):
    metadata_key = f"users/{user_id}/metadata.json"
    s3 = get_s3_client()

    try:
        response = s3.get_object(Bucket=BUCKET_NAME, Key=metadata_key)
        metadata = json.loads(response['Body'].read().decode('utf-8'))
    except ClientError as e:
        if e.response['Error']['Code'] == 'NoSuchKey':
            metadata = {"user_id": user_id, "images": []}
        else:
            raise e

    entry = {
        "image_id": image_id,
        "s3_key": f"users/{user_id}/images/{image_id}.jpg",
        "thumbnail_key": f"users/{user_id}/thumbnails/{image_id}.jpg",
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "category": category,
    }
    if name:
        entry["name"] = name
    if description:
        entry["description"] = description
    metadata["images"].append(entry)

    s3.put_object(
        Bucket=BUCKET_NAME,
        Key=metadata_key,
        Body=json.dumps(metadata),
        ContentType='application/json'
    )

def update_item_metadata(user_id, image_id, name=None, category=None, description=None):
    """Update name, category, and/or description for an existing image in metadata.json."""
    metadata_key = f"users/{user_id}/metadata.json"
    s3 = get_s3_client()

    try:
        response = s3.get_object(Bucket=BUCKET_NAME, Key=metadata_key)
        metadata = json.loads(response['Body'].read().decode('utf-8'))
    except ClientError as e:
        if e.response['Error']['Code'] == 'NoSuchKey':
            raise ValueError(f"No metadata found for user {user_id}")
        raise e

    found = False
    for img in metadata.get("images", []):
        if img.get("image_id") == image_id:
            if category is not None:
                img["category"] = category
            if name is not None:
                if name:
                    img["name"] = name
                else:
                    img.pop("name", None)
            if description is not None:
                if description:
                    img["description"] = description
                else:
                    img.pop("description", None)
            found = True
            break

    if not found:
        raise ValueError(f"Image {image_id} not found in metadata")

    s3.put_object(
        Bucket=BUCKET_NAME,
        Key=metadata_key,
        Body=json.dumps(metadata),
        ContentType='application/json'
    )


def upload_image(image_file, user_id=None, image_id=None, save_to_closet=True, category='Clothing', name=None, description=None):
    """
    1. Resizes the image to the standard resolution.
    2. Uploads the processed image to AWS S3.
    3. Optionally saves to the user's closet metadata (save_to_closet=True).
    4. Returns the S3 key (pointer).
    """
    try:
        # 1. Image Preprocessing (Resize)
        img = Image.open(image_file)
        img.verify()
        
        # Because verify() closes the handle, we seek(0) and open again
        image_file.seek(0)
        img = Image.open(image_file)
        img = img.convert('RGB')  # ensure no alpha channel issues with JPEG
        img.thumbnail(MAX_IMAGE_SIZE, Image.LANCZOS)  # preserves aspect ratio
        
        # Save processed image to a buffer
        buffer = BytesIO()
        img.save(buffer, format='JPEG', quality=92, optimize=True)
        buffer.seek(0)

        s3_key = f"users/{user_id}/images/{image_id}.jpg"
        get_s3_client().upload_fileobj(
            buffer, BUCKET_NAME, s3_key,
            ExtraArgs={'ContentType': 'image/jpeg'}
        )

        # Generate and upload square thumbnail
        thumb = img.copy()
        w, h = thumb.size
        min_dim = min(w, h)
        thumb = thumb.crop(((w - min_dim) // 2, (h - min_dim) // 2,
                            (w + min_dim) // 2, (h + min_dim) // 2))
        thumb = thumb.resize((THUMBNAIL_SIZE, THUMBNAIL_SIZE), Image.LANCZOS)
        thumb_buffer = BytesIO()
        thumb.save(thumb_buffer, format='JPEG', quality=80, optimize=True)
        thumb_buffer.seek(0)
        thumbnail_key = f"users/{user_id}/thumbnails/{image_id}.jpg"
        get_s3_client().upload_fileobj(
            thumb_buffer, BUCKET_NAME, thumbnail_key,
            ExtraArgs={'ContentType': 'image/jpeg'}
        )

        if save_to_closet:
            update_user_metadata(user_id, image_id, category=category, name=name, description=description)

        return s3_key
    except Exception as e:
        print(f"Error during S3 upload: {e}")
        return None

def download_image(s3_key):
    """Download image from S3 and return bytes."""
    response = get_s3_client().get_object(Bucket=BUCKET_NAME, Key=s3_key)
    return response['Body'].read()

def list_user_images(user_id):
    """List all images for a user by reading the metadata.json file."""
    metadata_key = f"users/{user_id}/metadata.json"
    s3 = get_s3_client()
    
    try:
        response = s3.get_object(Bucket=BUCKET_NAME, Key=metadata_key)
        metadata = json.loads(response['Body'].read().decode('utf-8'))
        
        images = metadata.get("images", [])

        # Add presigned URLs and ensure all fields are present
        for img in images:
            img['url'] = get_presigned_url(img['s3_key'])
            img['filename'] = os.path.basename(img['s3_key'])
            img.setdefault('category', 'Clothing')
            img.setdefault('uploaded_at', None)
            img.setdefault('name', None)
            img.setdefault('description', None)
            thumbnail_key = img.get('thumbnail_key')
            img['thumbnail_url'] = get_presigned_url(thumbnail_key) if thumbnail_key else None

        return images
        
    except ClientError as e:
        if e.response['Error']['Code'] == 'NoSuchKey':
            logger.info(f"No metadata file found for user {user_id}")
            return []
        raise e

def delete_image(user_id, image_id):
    """
    1. Removes the physical image from S3.
    2. Removes the image entry from the user's metadata.json.
    """
    s3_key = f"users/{user_id}/images/{image_id}.jpg"
    metadata_key = f"users/{user_id}/metadata.json"
    s3 = get_s3_client()

    try:
        # 1. Delete physical image
        s3.delete_object(Bucket=BUCKET_NAME, Key=s3_key)
        logger.info(f"Deleted S3 object: {s3_key}")

        # 2. Update metadata.json to prevent "orphaned" references
        try:
            response = s3.get_object(Bucket=BUCKET_NAME, Key=metadata_key)
            metadata = json.loads(response['Body'].read().decode('utf-8'))
            
            # Filter out the deleted image
            original_count = len(metadata["images"])
            metadata["images"] = [img for img in metadata["images"] if img["image_id"] != image_id]
            
            if len(metadata["images"]) < original_count:
                s3.put_object(
                    Bucket=BUCKET_NAME,
                    Key=metadata_key,
                    Body=json.dumps(metadata),
                    ContentType='application/json'
                )
                logger.info(f"Updated metadata for user {user_id} (removed {image_id})")
        except ClientError as e:
            if e.response['Error']['Code'] == 'NoSuchKey':
                logger.warning(f"Metadata file missing for user {user_id} during delete.")
            else:
                raise e

        return True
    except Exception as e:
        logger.error(f"Failed to delete image {image_id}: {str(e)}")
        return False
