import boto3
from PIL import Image
from io import BytesIO
import os
import logging
import json
from botocore.exceptions import ClientError

IMAGE_RESOLUTION = (512, 512) # Change this?

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# AWS S3 Configuration
# Bucket Directory Path is /users/{user_id}/images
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
    """List all images for a user."""
    prefix = f"users/{user_id}/images/"
    response = s3.list_objects_v2(Bucket=BUCKET_NAME, Prefix=prefix)
    # We list objects starting with the user's specific prefix
    response = s3.list_objects_v2(Bucket=BUCKET_NAME, Prefix=prefix)
    files = []
    try:
        if 'Contents' in response:
            for obj in response.get('Contents', []):
                if obj['Key'] != prefix:  # Skip the folder itself
                    files.append({
                        's3_key': obj['Key'],
                        'filename': os.path.basename(obj['Key']),
                        'url': get_presigned_url(obj['Key'])
                    })
        return files
    except Exception as e:
        print(f"Error listing files: {e}")
        return []

def delete_image(s3_key):
    """Delete an image from S3."""
    s3.delete_object(Bucket=BUCKET_NAME, Key=s3_key)