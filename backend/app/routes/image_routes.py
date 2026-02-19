from flask import Blueprint, request, jsonify
from ..utils.helpers import allowed_file
from ..services.storage_service import save_upload, list_uploaded
from ..services.similarity_service import compute_similarity
from ..utils.auth import require_auth
import uuid
import logging

# Lazy import aws_s3 - don't import at module load time to avoid boto3 slow startup
# from storage.aws_s3 import upload_image, list_user_images, get_presigned_url

logger = logging.getLogger(__name__)

# Create blueprint for image routes to main app
image_bp = Blueprint("images", __name__)

# Create upload route
@image_bp.route("/upload", methods=["POST"])
@require_auth
def upload(current_user):
    """
    POST /upload
    Expects: Multi-part form data with 'file'
    """
    
    # Get the authenticated user_id
    user_id = current_user["user_id"]

    # Make sure request has file
    if "file" not in request.files:
        return jsonify({"error": "No file part"}), 400

    file = request.files["file"]
    # Make sure file was selected
    if file.filename == "":
        return jsonify({"error": "No selected file"}), 400
    
    # Make validate extension type with our helper
    if not allowed_file(file.filename):
        return jsonify({"error": "File type not allowed"}), 400

    # Save file
    try:
        from backend.storage.aws_s3 import upload_image
        # Generate a unique image_id
        image_id = uuid.uuid4().hex
        
        # 3. Pass user_id and image_id to your S3 service
        s3_key = upload_image(file, user_id, image_id)

        if not s3_key:
            return jsonify({"error": "S3 upload failed. Check server logs."}), 500
        
        return jsonify({
            "image_id": image_id,
            "user_id": user_id,
            "s3_key": s3_key
        }), 201

    except ValueError as e:
        return jsonify({"error": str(e)}), 400


# Create compare route
@image_bp.route("/compare", methods=["POST"])
@require_auth
def compare(current_user):
    """
    POST /compare
    Expected JSON: { "s3_key_1": "...", "s3_key_2": "..." }
    """

    user_id = current_user["user_id"]
    data = request.get_json(silent=True) or {}

    s3_key_1 = data.get("s3_key_1")
    s3_key_2 = data.get("s3_key_2")

    if not s3_key_1 or not s3_key_2:
        return jsonify({"error": "Both s3_key_1 and s3_key_2 are required"}), 400

    # Ownership Check: Ensure no cross-user access
    # Both keys MUST start with users/<user_id>/images/
    user_prefix = f"users/{user_id}/images/"
    if not s3_key_1.startswith(user_prefix) or not s3_key_2.startswith(user_prefix):
        return jsonify({
            "error": "Access denied. You can only compare your own images."
        }), 403
    try:
        similarity = compute_similarity(s3_key_1, s3_key_2)

        return jsonify(
            {
                "s3_key_1": s3_key_1,
                "s3_key_2": s3_key_2,
                "similarity": similarity,
                "message": "Comparison successful"
            }
        ), 200
    except Exception as e:
        return jsonify({"error": f"Comparison failed: {str(e)}"}), 500

# Get list of uploaded files (mainly for testing server)
@image_bp.route("/files", methods=["GET"])
def files():
    """
    GET /files
    """
    files = list_uploaded()
    return jsonify({"files": files})

@image_bp.route("/list-files", methods=["GET"])
@require_auth
def list_files(current_user):
    """
    GET /list-files?user_id=1
    Returns JSON list of filenames from AWS S3
    """
    user_id = current_user["user_id"]
    
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400
    
    try:
        from backend.storage.aws_s3 import list_user_images
        files = list_user_images(user_id) 
        
        return jsonify({
            "user_id": user_id,
            "images": files # formatted [{s3_key: ..., filename: ... , url: ...}, ...]
        }), 200
        
    except Exception as e:
        return jsonify({"error": f"Failed to list files: {str(e)}"}), 500

@image_bp.route("/delete/<image_id>", methods=["DELETE"])
@require_auth
def delete(current_user, image_id):
    """
    DELETE /delete/<image_id>
    Ensures user can only delete their own data.
    """
    user_id = current_user["user_id"]
    
    try:
        from backend.storage.aws_s3 import delete_image
        from ..services.similarity_service import remove_from_ann_index
        
        # 1. Delete from S3 and Metadata.json
        success = delete_image(user_id, image_id)
        
        if success:
            # 2. Sync with AI Index (remove embedding)
            remove_from_ann_index(image_id)
            
            logger.info(f"User {user_id} successfully deleted image {image_id}")
            return jsonify({"message": "Successfully deleted image and updated index"}), 200
        else:
            return jsonify({"error": "Delete failed"}), 500
            
    except Exception as e:
        logger.error(f"Error in delete route: {str(e)}")
        return jsonify({"error": str(e)}), 500