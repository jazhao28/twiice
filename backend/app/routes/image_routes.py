"""
Image routes: /upload, /compare, /list-files, /item/<id>, /closet, /delete

Every route is @require_auth.
Every response is clean JSON on success or { "error": "..." } on failure.
All pipeline operations go through backend.pipeline.process_image.
All S3 operations go through backend.storage.aws_s3.
"""

from flask import Blueprint, request, jsonify
import base64
import logging
import uuid
import os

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

    save_to_closet = request.form.get('save_to_closet', 'true').lower() != 'false'
    category = request.form.get('category', 'Clothing')
    name = request.form.get('name') or None
    description = request.form.get('description') or None

    try:
        from backend.storage.aws_s3 import upload_image, download_image
        from backend.pipeline.process_image import add_to_index
        
        image_id = uuid.uuid4().hex
        s3_key = upload_image(file, user_id, image_id, save_to_closet=save_to_closet, category=category, name=name, description=description)
        
        if not s3_key:
            return jsonify({"error": "S3 upload failed"}), 500

        try:
            img_bytes = download_image(s3_key)
            add_to_index(user_id=user_id, s3_key=s3_key, image_bytes=img_bytes)
        except Exception as index_err:
            logger.warning("FAISS indexing failed for %s (non-fatal): %s", s3_key, index_err)

        return jsonify({
            "user_id": user_id,
            "image_id": image_id,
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
    Expects JSON: { "image_id": "..." } or { "s3_key": "..." }
    """
    user_id = current_user["user_id"]

    data = request.get_json(silent=True) or {}
    image_id = data.get("image_id", "").strip()
    s3_key = data.get("s3_key", "").strip()

    if not image_id and not s3_key:
        return jsonify({"error": "Missing image_id or s3_key"}), 400

    try:
        from backend.pipeline.process_image import remove_from_index
        from backend.storage.aws_s3 import delete_image
        from backend.database.supabase_client import supabase

        if image_id:
            res = supabase.table("closet_items") \
                .select("image_id, s3_key") \
                .eq("image_id", image_id) \
                .eq("user_id", user_id) \
                .single() \
                .execute()
        else:
            res = supabase.table("closet_items") \
                .select("image_id, s3_key") \
                .eq("s3_key", s3_key) \
                .eq("user_id", user_id) \
                .single() \
                .execute()

        if not res.data:
            return jsonify({"error": "Item not found or unauthorized"}), 404

        image_id = res.data["image_id"]
        s3_key = res.data["s3_key"]

        remove_from_index(user_id=user_id, s3_key=s3_key)

        if not delete_image(user_id, image_id):
            return jsonify({"error": "Delete failed"}), 500

        return jsonify({"deleted": image_id}), 200

    except Exception as e:
        logger.exception("Delete failed for user %s, image_id %s", user_id, image_id)
        return jsonify({"error": f"Delete failed: {str(e)}"}), 500


# --------------------------------------------------------------------------
# PATCH /item/<id> (Metadata Update)
# --------------------------------------------------------------------------

@image_bp.route("/item/<image_id>", methods=["PATCH"])
@require_auth
def update_item(current_user, image_id):
    """
    Update metadata (e.g., category, notes) in Supabase.
    Expects JSON payload.
    """
    user_id = current_user["user_id"]
    data = request.get_json(silent=True) or {}
    
    if not data:
        return jsonify({"error": "No update data provided"}), 400

    try:
        from backend.database.supabase_client import supabase
        
        response = supabase.table("closet_items") \
            .update(data) \
            .eq("image_id", image_id) \
            .eq("user_id", user_id) \
            .execute()

        if not response.data:
            return jsonify({"error": "Item not found or unauthorized"}), 404

        return jsonify({"message": "Metadata updated successfully"}), 200
    except Exception as e:
        logger.error(f"Update failed for item {image_id}: {str(e)}")
        return jsonify({"error": "Update failed"}), 500
    

# --------------------------------------------------------------------------
# GET /closet (Pagination)
# --------------------------------------------------------------------------

@image_bp.route("/closet", methods=["GET"])
@require_auth
def list_closet_paginated(current_user):
    """
    List clothing images for the user with support for pagination.
    Query Params: ?page=1&page_size=20
    """
    user_id = current_user["user_id"]
    try:
        page = int(request.args.get("page", 1))
        page_size = int(request.args.get("page_size", 20))
        
        if page < 1 or page_size < 1:
            return jsonify({"error": "page and page_size must be >= 1"}), 400
            
        from backend.storage.aws_s3 import list_user_images
        items = list_user_images(user_id, page=page, page_size=page_size)

        return jsonify({
            "user_id": user_id,
            "page": page,
            "page_size": page_size,
            "items": items,
        }), 200

    except Exception as e:
        logger.exception("Paginated list failed for user %s", user_id)
        return jsonify({"error": f"Failed to list closet: {str(e)}"}), 500
