from flask import Blueprint, request, jsonify
from ..utils.helpers import allowed_file
from ..services.storage_service import save_upload, list_uploaded
from ..services.similarity_service import compute_similarity
from ..utils.auth import require_auth
from storage.aws_s3 import upload_image, list_user_images, delete_image
import uuid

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
    GET /list-files
    Returns JSON list of filenames from AWS S3
    """
    user_id = current_user["user_id"]
    
    try:
        files = list_user_images(user_id) 
        
        return jsonify({
            "user_id": user_id,
            "images": files
        }), 200
        
    except Exception as e:
        return jsonify({"error": f"Failed to list files: {str(e)}"}), 500


@image_bp.route("/closet", methods=["GET"])
@require_auth
def get_closet(current_user):
    """
    GET /closet
    Returns the authenticated user's closet items in the shape the frontend expects:
    { "items": [...], "count": N }
    Each item: { s3_key, filename, uploaded_at, url }
    """
    user_id = current_user["user_id"]

    try:
        images = list_user_images(user_id)

        return jsonify({
            "items": images,
            "count": len(images)
        }), 200

    except Exception as e:
        return jsonify({"error": f"Failed to load closet: {str(e)}"}), 500


@image_bp.route("/closet/<path:s3_key>", methods=["DELETE"])
@require_auth
def delete_closet_item(current_user, s3_key):
    """
    DELETE /closet/<s3_key>
    Deletes an image from S3. Enforces ownership — the key must belong to the
    authenticated user's prefix.
    """
    user_id = current_user["user_id"]
    user_prefix = f"users/{user_id}/images/"

    if not s3_key.startswith(user_prefix):
        return jsonify({"error": "Access denied. You can only delete your own images."}), 403

    try:
        delete_image(s3_key)
        return jsonify({"message": "Item deleted", "s3_key": s3_key}), 200

    except Exception as e:
        return jsonify({"error": f"Failed to delete item: {str(e)}"}), 500
