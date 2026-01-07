from flask import Blueprint, request, jsonify
from ..utils.helpers import allowed_file
from ..services.storage_service import save_upload, list_uploaded
from ..services.similarity_service import compute_similarity
from backend.storage.aws_s3 import upload_image, list_user_images, get_presigned_url

# Create blueprint for image routes to main app
image_bp = Blueprint("images", __name__)

# Create upload route
@image_bp.route("/upload", methods=["POST"])
def upload():
    """
    POST /upload
    """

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
        s3_key = upload_image(file) # Change this later to upload_image(file,user_id)

        if not s3_key:
            return jsonify({"error": "S3 upload failed. Check server logs."}), 500

    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    return jsonify({"message": "File uploaded successfully", "s3_key": s3_key }), 201

# Create compare route
@image_bp.route("/compare", methods=["POST"])
def compare():
    """
    POST /compare
    """

    data = request.get_json(silent=True) or {}

    file1 = data.get("file1")
    file2 = data.get("file2")

    if not file1 or not file2:
        return jsonify({"error": "Both file1 and file2 are required"}), 400

    similarity = compute_similarity(file1, file2)

    return jsonify(
        {
            "file1": file1,
            "file2": file2,
            "similarity": similarity,
            "message": "Comparison successful",
            "note": "This is a placeholder"
        }
    ), 200

# Get list of uploaded files (mainly for testing server)
@image_bp.route("/files", methods=["GET"])
def files():
    """
    GET /files
    """
    files = list_uploaded()
    return jsonify({"files": files})

# Get filenames from AWS and return them as JSON
@image_bp.route("/list-files", methods=["GET"])
def list_files():
    """
    GET /list-files?user_id=1
    Returns JSON list of filenames from AWS S3
    """
    user_id = request.args.get("user_id", "test_id")
    
    if not user_id:
        return jsonify({"error": "user_id is required"}), 400
    
    try:
        files = list_user_images(user_id) 
        
        return jsonify({
            "user_id": user_id,
            "images": files # formatted [{s3_key: ..., filename: ... , url: ...}, ...]
        }), 200
        
    except Exception as e:
        return jsonify({"error": f"Failed to list files: {str(e)}"}), 500
