from flask import Blueprint, request, jsonify
from ..utils.helpers import allowed_file
from ..services.storage_service import save_upload, list_uploaded
from ..services.similarity_service import compute_similarity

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
        file_path = save_upload(file)
    except ValueError as e:
        return jsonify({"error": str(e)}), 400

    return jsonify({"message": "File uploaded successfully", "file_path": file_path}), 201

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
