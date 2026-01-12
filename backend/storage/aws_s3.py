import boto3
from PIL import Image
from io import BytesIO
import os
import uuid
import logging
from datetime import datetime

IMAGE_RESOLUTION = (512, 512) # Change this?

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# AWS S3 Configuration
# Bucket Directory Path is /users/{user_id}/clothing
BUCKET_NAME = os.getenv('AWS_BUCKET_NAME', 'overconsumption-app-dev')
REGION = os.getenv('AWS_REGION', 'us-west-1')
# For now, hardcoding test_user until auth is implemented
CURRENT_USER_ID = "test_user"

# Initialize S3 client
s3 = boto3.client(
    's3',
    region_name=REGION,
    aws_access_key_id=os.getenv('AWS_ACCESS_KEY_ID'),
    aws_secret_access_key=os.getenv('AWS_SECRET_ACCESS_KEY')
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

def upload_image(image_file, user_id = CURRENT_USER_ID):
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
        
        # Construct the full path: users/test_user/raw/image.jpg
        file_extension = 'jpg'
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        # The S3 Key will include the user_id for organization
        s3_key = f"users/{user_id}/clothing/{timestamp}_{uuid.uuid4().hex}.{file_extension}" 

        s3.upload_fileobj(
            buffer,
            BUCKET_NAME,
            s3_key,
            ExtraArgs={'ContentType': 'image/jpeg'}
        )
        
        # 3. Return the S3 key to be stored in the database
        return s3_key
    except Exception as e:
        print(f"Error during S3 upload: {e}")
        return None

def download_image(s3_key):
    """Download image from S3 and return bytes."""
    response = s3.get_object(Bucket=BUCKET_NAME, Key=s3_key)
    return response['Body'].read()

def list_user_images(user_id):
    """List all images for a user."""
    prefix = f"users/{user_id}/clothing/"
    response = s3.list_objects_v2(Bucket=BUCKET_NAME, Prefix=prefix)
    
    files = []
    if 'Contents' in response:
        for obj in response.get('Contents', []):
            if obj['Key'] != prefix:  # Skip the folder itself
                files.append({
                    's3_key': obj['Key'],
                    'filename': os.path.basename(obj['Key']),
                    'url': get_presigned_url(obj['Key'])
                })
    return files

def delete_image(s3_key):
    """Delete an image from S3."""
    s3.delete_object(Bucket=BUCKET_NAME, Key=s3_key)