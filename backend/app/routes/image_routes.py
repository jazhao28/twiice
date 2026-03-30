"""
Image routes: /upload, /compare, /list-files, /closet, /delete

Every route is @require_auth.
Every response is clean JSON on success or { "error": "..." } on failure.
All pipeline operations go through pipeline.process_image.
All S3 operations go through storage.aws_s3.
"""

from flask import Blueprint, request, jsonify
import base64
import logging
import uuid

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
    Flow: validate → S3 upload → index into FAISS (best-effort) → return s3_key.
    """
    user_id = current_user["user_id"]

    if "file" not in request.files:
        return jsonify({"error": "No file part in request"}), 400

    file = request.files["file"]
    if file.filename == "":
        return jsonify({"error": "No file selected"}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "File type not allowed. Use jpg, jpeg, png, or gif"}), 400

    save_to_closet = request.form.get('save_to_closet', 'true').lower() != 'false'
    category = request.form.get('category', 'Clothing')
    name = request.form.get('name') or None
    description = request.form.get('description') or None

    try:
        from storage.aws_s3 import upload_image, download_image
        from pipeline.process_image import add_to_index

        image_id = uuid.uuid4().hex
        s3_key = upload_image(file, user_id, image_id, save_to_closet=save_to_closet, category=category, name=name, description=description)
        if not s3_key:
            return jsonify({"error": "S3 upload failed"}), 500

        try:
            img_bytes = download_image(s3_key)
            add_to_index(user_id=user_id, s3_key=s3_key, image_bytes=img_bytes)
        except Exception as index_err:
            # FAISS indexing is best-effort; the S3 upload already succeeded.
            logger.warning("FAISS indexing failed for %s (non-fatal): %s", s3_key, index_err)

        return jsonify({"image_id": image_id, "user_id": user_id, "s3_key": s3_key}), 201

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
    Returns: { "results": [ { "id": <s3_key>, "score": <float> }, ... ] }
    """
    user_id = current_user["user_id"]

    try:
        k = int(request.args.get("k", "5"))
        if k <= 0:
            return jsonify({"error": "k must be a positive integer"}), 400
    except ValueError:
        return jsonify({"error": "k must be an integer"}), 400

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

        if "," in b64:
            b64 = b64.split(",", 1)[1]
        try:
            img_bytes = base64.b64decode(b64, validate=True)
        except Exception:
            return jsonify({"error": "Invalid base64 image data"}), 400

    if not img_bytes:
        return jsonify({"error": "Empty image"}), 400

    try:
        from pipeline.process_image import process_image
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
    Returns: { "user_id": "...", "images": [ { s3_key, filename, url }, ... ] }
    """
    user_id = current_user["user_id"]

    try:
        from storage.aws_s3 import list_user_images
        images = list_user_images(user_id)
        return jsonify({"user_id": user_id, "images": images}), 200

    except Exception as e:
        logger.exception("List files failed for user %s", user_id)
        return jsonify({"error": f"Failed to list files: {str(e)}"}), 500


# --------------------------------------------------------------------------
# GET /closet
# --------------------------------------------------------------------------

@image_bp.route("/closet", methods=["GET"])
@require_auth
def get_closet(current_user):
    """
    GET /closet
    Returns: { items: [{ s3_key, filename, uploaded_at, url, thumbnail_url, ... }], count: N }
    """
    user_id = current_user["user_id"]

    try:
        from storage.aws_s3 import list_user_images
        images = list_user_images(user_id)
        return jsonify({"items": images, "count": len(images)}), 200

    except Exception as e:
        logger.error(f"Error fetching closet for user {user_id}: {str(e)}")
        return jsonify({"error": f"Failed to load closet: {str(e)}"}), 500


# --------------------------------------------------------------------------
# DELETE /closet/<s3_key>
# --------------------------------------------------------------------------

@image_bp.route("/closet/<path:s3_key>", methods=["DELETE"])
@require_auth
def delete_closet_item(current_user, s3_key):
    """
    DELETE /closet/<s3_key>
    Deletes a specific item from the user's closet by its S3 key.
    """
    user_id = current_user["user_id"]

    user_prefix = f"users/{user_id}/images/"
    if not s3_key.startswith(user_prefix):
        return jsonify({"error": "Access denied. You can only delete your own images."}), 403

    try:
        import os as _os
        from storage.aws_s3 import delete_image
        from pipeline.process_image import remove_from_index

        filename = s3_key.split("/")[-1]
        image_id = _os.path.splitext(filename)[0]

        success = delete_image(user_id, image_id)
        if success:
            remove_from_index(user_id=user_id, s3_key=s3_key)
            logger.info(f"User {user_id} deleted closet item: {s3_key}")
            return jsonify({"message": "Item deleted successfully"}), 200
        else:
            return jsonify({"error": "Delete failed"}), 500

    except Exception as e:
        logger.error(f"Error deleting closet item {s3_key}: {str(e)}")
        return jsonify({"error": str(e)}), 500


# --------------------------------------------------------------------------
# PATCH /closet/<s3_key>
# --------------------------------------------------------------------------

@image_bp.route("/closet/<path:s3_key>", methods=["PATCH"])
@require_auth
def update_closet_item(current_user, s3_key):
    """
    PATCH /closet/<s3_key>
    Updates name, category, and/or description for a closet item.
    Expects JSON: { "name": "...", "category": "...", "description": "..." }
    """
    user_id = current_user["user_id"]

    user_prefix = f"users/{user_id}/images/"
    if not s3_key.startswith(user_prefix):
        return jsonify({"error": "Access denied"}), 403

    data = request.get_json(silent=True) or {}

    import os as _os
    filename = s3_key.split("/")[-1]
    image_id = _os.path.splitext(filename)[0]

    try:
        from storage.aws_s3 import update_item_metadata
        update_item_metadata(
            user_id, image_id,
            name=data.get('name'),
            category=data.get('category'),
            description=data.get('description'),
        )
        return jsonify({"message": "Updated successfully"}), 200

    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        logger.error(f"Error updating closet item {s3_key}: {str(e)}")
        return jsonify({"error": str(e)}), 500
