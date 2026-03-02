"""
Image routes: /upload, /compare, /list-files, /delete

Every route is @require_auth.
Every response is clean JSON on success or { "error": "..." } on failure.
All pipeline operations go through backend.pipeline.process_image.
All S3 operations go through backend.storage.aws_s3.
"""

from flask import Blueprint, request, jsonify
import base64
import logging

from ..utils.helpers import allowed_file
from ..utils.auth import require_auth

logger = logging.getLogger(__name__)

image_bp = Blueprint("images", __name__)


# --------------------------------------------------------------------------
# POST /upload
# --------------------------------------------------------------------------

@image_bp.route("/upload", methods=["POST"])
@require_auth
def upload(current_user):
    """
    Upload a clothing image.
    Expects: multipart form-data with 'file'.
    Flow: validate → S3 upload → index into FAISS → return s3_key.
    """
    user_id = current_user["user_id"]

    if "file" not in request.files:
        return jsonify({"error": "No file part in request"}), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "File type not allowed. Use jpg, jpeg, png, or gif"}), 400

    try:
        from backend.storage.aws_s3 import upload_image, download_image
        from backend.pipeline.process_image import add_to_index

        # 1. Upload to S3 (aws_s3 returns None on failure)
        s3_key = upload_image(file, user_id)
        if not s3_key:
            return jsonify({"error": "S3 upload failed"}), 500

        # 2. Download back and index into the user's FAISS index
        img_bytes = download_image(s3_key)
        add_to_index(user_id=user_id, s3_key=s3_key, image_bytes=img_bytes)

        return jsonify({
            "user_id": user_id,
            "s3_key": s3_key,
        }), 201

    except Exception as e:
        logger.exception("Upload failed for user %s", user_id)
        return jsonify({"error": f"Upload failed: {str(e)}"}), 500


# --------------------------------------------------------------------------
# POST /compare
# --------------------------------------------------------------------------

@image_bp.route("/compare", methods=["POST"])
@require_auth
def compare(current_user):
    """
    Find similar items in the user's closet.
    Accepts: multipart 'file' OR JSON { "image_base64": "...", "filename": "x.jpg" }.
    Query param: ?k=5 (number of results).
    """
    user_id = current_user["user_id"]

    # ---- Parse k ----
    try:
        k = int(request.args.get("k", "5"))
        if k <= 0:
            return jsonify({"error": "k must be a positive integer"}), 400
    except ValueError:
        return jsonify({"error": "k must be an integer"}), 400

    # ---- Accept image: multipart OR base64 JSON ----
    img_bytes = None

    if "file" in request.files:
        f = request.files["file"]
        if not f or f.filename == "":
            return jsonify({"error": "No file selected"}), 400
        if not allowed_file(f.filename):
            return jsonify({"error": "File type not allowed"}), 400
        img_bytes = f.read()

    else:
        data = request.get_json(silent=True) or {}
        b64 = data.get("image_base64")
        filename = data.get("filename", "upload.jpg")

        if not b64:
            return jsonify({"error": "Send multipart 'file' or JSON 'image_base64'"}), 400
        if not allowed_file(filename):
            return jsonify({"error": "File type not allowed"}), 400

        # Strip optional data-URI prefix
        if "," in b64:
            b64 = b64.split(",", 1)[1]
        try:
            img_bytes = base64.b64decode(b64, validate=True)
        except Exception:
            return jsonify({"error": "Invalid base64 image data"}), 400

    if not img_bytes:
        return jsonify({"error": "Empty image"}), 400

    # ---- Run pipeline ----
    try:
        from backend.pipeline.process_image import process_image
        out = process_image(user_id=user_id, image_bytes=img_bytes, k=k)
        return jsonify({"results": out.get("results", [])}), 200

    except ValueError as e:
        return jsonify({"error": str(e)}), 400
    except Exception as e:
        logger.exception("Compare failed for user %s", user_id)
        return jsonify({"error": f"Compare failed: {str(e)}"}), 500


# --------------------------------------------------------------------------
# GET /list-files
# --------------------------------------------------------------------------

@image_bp.route("/list-files", methods=["GET"])
@require_auth
def list_files(current_user):
    """
    List all clothing images for the authenticated user.
    Returns: { "user_id": "...", "images": [ { "s3_key", "filename", "url" }, ... ] }
    """
    user_id = current_user["user_id"]

    try:
        from backend.storage.aws_s3 import list_user_images
        images = list_user_images(user_id)

        return jsonify({
            "user_id": user_id,
            "images": images,
        }), 200

    except Exception as e:
        logger.exception("List files failed for user %s", user_id)
        return jsonify({"error": f"Failed to list files: {str(e)}"}), 500


# --------------------------------------------------------------------------
# DELETE /delete
# --------------------------------------------------------------------------

@image_bp.route("/delete", methods=["DELETE"])
@require_auth
def delete(current_user):
    """
    Delete a clothing image from both S3 and the FAISS index.
    Expects JSON: { "s3_key": "users/.../clothing/..." }
    """
    user_id = current_user["user_id"]

    data = request.get_json(silent=True) or {}
    s3_key = data.get("s3_key", "").strip()

    if not s3_key:
        return jsonify({"error": "Missing s3_key"}), 400

    # Verify the key belongs to this user (prevent cross-user deletion)
    expected_prefix = f"users/{user_id}/clothing/"
    if not s3_key.startswith(expected_prefix):
        return jsonify({"error": "Unauthorized: s3_key does not belong to this user"}), 403

    try:
        from backend.pipeline.process_image import remove_from_index
        from backend.storage.aws_s3 import delete_image

        # 1. Remove from FAISS index (best-effort; image may not be indexed yet)
        remove_from_index(user_id=user_id, s3_key=s3_key)

        # 2. Delete from S3
        delete_image(s3_key)

        return jsonify({"deleted": s3_key}), 200

    except Exception as e:
        logger.exception("Delete failed for user %s, key %s", user_id, s3_key)
        return jsonify({"error": f"Delete failed: {str(e)}"}), 500