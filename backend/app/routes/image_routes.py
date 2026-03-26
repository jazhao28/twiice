"""
Image routes: /upload, /compare, /list-files, /delete

Every route is @require_auth.
Every response is clean JSON on success or { "error": "..." } on failure.
All pipeline operations go through backend.pipeline.process_image.
All S3 operations go through backend.storage.aws_s3.
"""

from flask import Blueprint, request, jsonify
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

    # Whether to permanently save to the user's closet (default: true)
    # Pass save_to_closet=false for temporary scan uploads (Home screen)
    save_to_closet = request.form.get('save_to_closet', 'true').lower() != 'false'
    category = request.form.get('category', 'Clothing')
    name = request.form.get('name') or None

    # Save file
    try:
        from storage.aws_s3 import upload_image
        # Generate a unique image_id
        image_id = uuid.uuid4().hex
        
        # Pass user_id and image_id to S3 service
        s3_key = upload_image(file, user_id, image_id, save_to_closet=save_to_closet, category=category, name=name)

        if not s3_key:
            return jsonify({"error": "S3 upload failed. Check server logs."}), 500
        
        return jsonify({
            "image_id": image_id,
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
    POST /compare
    Expects JSON: { "s3_key_1": "...", "s3_key_2": "..." }
    Downloads both images, computes CLIP cosine similarity, returns { similarity, message }.
    """
    user_id = current_user["user_id"]

    data = request.get_json(silent=True) or {}
    s3_key_1 = data.get("s3_key_1")
    s3_key_2 = data.get("s3_key_2")

    if not s3_key_1 or not s3_key_2:
        return jsonify({"error": "Both s3_key_1 and s3_key_2 are required"}), 400

    # Ownership check: both keys must belong to this user
    user_prefix = f"users/{user_id}/images/"
    if not s3_key_1.startswith(user_prefix) or not s3_key_2.startswith(user_prefix):
        return jsonify({"error": "Access denied. You can only compare your own images."}), 403

    try:
        from storage.aws_s3 import download_image
        from embeddings.extractor import get_embedding
        import numpy as np

        bytes1 = download_image(s3_key_1)
        bytes2 = download_image(s3_key_2)

        emb1 = get_embedding(bytes1)
        emb2 = get_embedding(bytes2)

        # Both embeddings are L2-normalised, so dot product == cosine similarity
        similarity = float(np.dot(emb1, emb2))

        return jsonify({
            "s3_key_1": s3_key_1,
            "s3_key_2": s3_key_2,
            "similarity": similarity,
            "message": "Comparison successful",
        }), 200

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
        from storage.aws_s3 import list_user_images
        images = list_user_images(user_id)

        return jsonify({
            "user_id": user_id,
            "images": images,
        }), 200

    except Exception as e:
        logger.exception("List files failed for user %s", user_id)
        return jsonify({"error": f"Failed to list files: {str(e)}"}), 500


@image_bp.route("/closet", methods=["GET"])
@require_auth
def get_closet(current_user):
    """
    GET /closet
    Returns the authenticated user's closet items in the format:
    { items: [{ s3_key, filename, uploaded_at, url }], count: N }
    """
    user_id = current_user["user_id"]

    try:
        from storage.aws_s3 import list_user_images
        images = list_user_images(user_id)

        return jsonify({
            "items": images,
            "count": len(images)
        }), 200

    except Exception as e:
        logger.error(f"Error fetching closet for user {user_id}: {str(e)}")
        return jsonify({"error": f"Failed to load closet: {str(e)}"}), 500


@image_bp.route("/closet/<path:s3_key>", methods=["DELETE"])
@require_auth
def delete_closet_item(current_user, s3_key):
    """
    DELETE /closet/<s3_key>
    Deletes a specific item from the user's closet by its S3 key.
    """
    user_id = current_user["user_id"]

    # Ownership check: key must belong to this user
    user_prefix = f"users/{user_id}/images/"
    if not s3_key.startswith(user_prefix):
        return jsonify({"error": "Access denied. You can only delete your own images."}), 403

    try:
        from storage.aws_s3 import delete_image
        from ..services.similarity_service import remove_from_ann_index

        import os as _os
        # Extract image_id: strip directory and extension (e.g. "users/.../images/abc123.jpg" -> "abc123")
        filename = s3_key.split("/")[-1]
        image_id = _os.path.splitext(filename)[0]

        success = delete_image(user_id, image_id)

        if success:
            remove_from_ann_index(image_id)
            logger.info(f"User {user_id} deleted closet item: {s3_key}")
            return jsonify({"message": "Item deleted successfully"}), 200
        else:
            return jsonify({"error": "Delete failed"}), 500

    except Exception as e:
        logger.error(f"Error deleting closet item {s3_key}: {str(e)}")
        return jsonify({"error": str(e)}), 500

@image_bp.route("/closet/<path:s3_key>", methods=["PATCH"])
@require_auth
def update_closet_item(current_user, s3_key):
    """
    PATCH /closet/<s3_key>
    Updates name and/or category for a closet item.
    Expects JSON: { "name": "...", "category": "..." }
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
        )
        return jsonify({"message": "Updated successfully"}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        logger.error(f"Error updating closet item {s3_key}: {str(e)}")
        return jsonify({"error": str(e)}), 500


@image_bp.route("/delete/<image_id>", methods=["DELETE"])
@require_auth
def delete(current_user, image_id):
    """
    DELETE /delete/<image_id>
    Ensures user can only delete their own data.
    """
    user_id = current_user["user_id"]
    
    try:
        from storage.aws_s3 import delete_image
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
        logger.error(f"Error deleting closet item {s3_key}: {str(e)}")
        return jsonify({"error": str(e)}), 500


@image_bp.route("/closet/<path:s3_key>", methods=["PATCH"])
@require_auth
def update_closet_item(current_user, s3_key):
    """
    PATCH /closet/<s3_key>
    Updates name and/or category for a closet item.
    Expects JSON: { "name": "...", "category": "..." }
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
        )
        return jsonify({"message": "Updated successfully"}), 200
    except ValueError as e:
        return jsonify({"error": str(e)}), 404
    except Exception as e:
        logger.error(f"Error updating closet item {s3_key}: {str(e)}")
        return jsonify({"error": str(e)}), 500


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
        from pipeline.process_image import remove_from_index
        from storage.aws_s3 import delete_image

        # 1. Remove from FAISS index (best-effort; image may not be indexed yet)
        remove_from_index(user_id=user_id, s3_key=s3_key)

        # 2. Delete from S3
        delete_image(s3_key)

        return jsonify({"deleted": s3_key}), 200

    except Exception as e:
        logger.exception("Delete failed for user %s, key %s", user_id, s3_key)
        return jsonify({"error": f"Delete failed: {str(e)}"}), 500
