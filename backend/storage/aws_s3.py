import boto3
from botocore.config import Config
from PIL import Image
from io import BytesIO
import os
import logging
import json
from botocore.exceptions import ClientError

IMAGE_RESOLUTION = (1024, 1024)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# AWS S3 Configuration
# Bucket Directory Path is /users/{user_id}/images
BUCKET_NAME = os.getenv('AWS_BUCKET_NAME', 'overconsumption-app-dev')
REGION = os.getenv('AWS_REGION', 'us-west-1')

# Initialize S3 client
s3 = boto3.client(
    's3',
    region_name=REGION,
    aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
    aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY'),
    config=Config(connect_timeout=5, read_timeout=10, retries={'max_attempts': 1})
)


def get_presigned_url(s3_key, expires_in=3600):
    """Generate a temporary URL for an image."""
    try:
        return s3.generate_presigned_url(
            'get_object',
            Params={'Bucket': BUCKET_NAME, 'Key': s3_key},
            ExpiresIn=expires_in
        )
    except Exception as e:
        print(f"Error during image URL retrieval: {e}")
        return None

def update_user_metadata(user_id, image_id):
    print(f"DEBUG: Starting metadata update for {user_id}...") # Check if function starts
    metadata_key = f"users/{user_id}/metadata.json"
    
    try:
        response = s3.get_object(Bucket=BUCKET_NAME, Key=metadata_key)
        metadata = json.loads(response['Body'].read().decode('utf-8'))
        print("DEBUG: Existing metadata found and loaded.")
    except ClientError as e:
        if e.response['Error']['Code'] == 'NoSuchKey':
            print("DEBUG: No metadata found. Creating new dictionary.")
            metadata = {"user_id": user_id, "images": []}
        else:
            print(f"DEBUG: S3 ClientError: {e}")
            raise e

    metadata["images"].append({
        "image_id": image_id,
        "s3_key": f"users/{user_id}/images/{image_id}.jpg"
    })

    print(f"DEBUG: Attempting to upload JSON to {metadata_key}")
    s3.put_object(
        Bucket=BUCKET_NAME,
        Key=metadata_key,
        Body=json.dumps(metadata),
        ContentType='application/json'
    )
    print("DEBUG: Metadata upload complete!")

def upload_image(image_file, user_id = CURRENT_USER_ID, image_id = None):
    """
    1. Resizes the image to the standard resolution.
    2. Uploads the processed image to AWS S3.
    3. Returns the S3 key (pointer).
    """
    try:
        # 1. Image Preprocessing (Resize)
        img = Image.open(image_file)
        img.verify()
        
        # Because verify() closes the handle, we seek(0) and open again
        image_file.seek(0)
        img = Image.open(image_file)
        img = img.resize(IMAGE_RESOLUTION)
        
        # Save processed image to a buffer
        buffer = BytesIO()
        img.save(buffer, format='JPEG')
        buffer.seek(0)
        
        # 3. ENFORCE ASSIGNMENT PATH
        s3_key = f"users/{user_id}/images/{image_id}.jpg"

        s3.upload_fileobj(
            buffer,
            BUCKET_NAME,
            s3_key,
            ExtraArgs={'ContentType': 'image/jpeg'}
        )
        
        # 4. Update the User's Metadata JSON
        update_user_metadata(user_id, image_id)

        return s3_key
    except Exception as e:
        print(f"Error during S3 upload: {e}")
        return None

def download_image(s3_key):
    """Download image from S3 and return bytes."""
    response = s3.get_object(Bucket=BUCKET_NAME, Key=s3_key)
    return response['Body'].read()

def list_user_images(user_id):
    """List all images for a user by reading the metadata.json file."""
    metadata_key = f"users/{user_id}/metadata.json"
    
    try:
        response = s3.get_object(Bucket=BUCKET_NAME, Key=metadata_key)
        metadata = json.loads(response['Body'].read().decode('utf-8'))
        
        images = metadata.get("images", [])
        
        # Add the presigned URLs so the frontend can actually see the images
        for img in images:
            img['url'] = get_presigned_url(img['s3_key'])
            # Ensure filename is present if your UI expects it
            img['filename'] = os.path.basename(img['s3_key'])
            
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
