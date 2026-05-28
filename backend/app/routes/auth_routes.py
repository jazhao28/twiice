from flask import Blueprint, request, jsonify
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import jwt
from jwt import PyJWKClient
import os
import uuid
from app.utils.auth import generate_jwt_token, require_auth
from app.services.user_service import find_or_create_user, find_or_create_user_apple, get_user_by_id, delete_user
from app.utils.auth import generate_jwt_token, require_auth, JWT_SECRET, JWT_ALGORITHM
from datetime import datetime, timedelta
import logging

auth_bp = Blueprint("auth", __name__)
logger = logging.getLogger(__name__)

GOOGLE_IOS_CLIENT_ID = os.getenv("GOOGLE_IOS_CLIENT_ID", "301135676819-ps70s016h6lrun5full1bch1ccrqdfhm.apps.googleusercontent.com")
APPLE_BUNDLE_ID = os.getenv("APPLE_BUNDLE_ID", "com.closetlens.app")
APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"

@auth_bp.route("/auth/guest", methods=["POST"])
def guest_login():
    guest_id = f"guest_{uuid.uuid4().hex}"
    access_token = generate_jwt_token(guest_id, "", expiration_hours=24)
    print(f"✅ Guest session created: {guest_id}")
    return jsonify({"accessToken": access_token}), 200


@auth_bp.route("/auth/google", methods=["POST"])
def verify_google_token():
    """
    Verify Google ID token from mobile app
    
    Expects JSON:
    {
        "id_token": "eyJhbGc..."
    }
    
    Returns user info if valid:
    {
        "user": {
            "id": "google_user_id",
            "email": "user@gmail.com",
            "name": "User Name",
            "picture": "https://..."
        },
        "accessToken": "your_generated_session_token"
    }
    """
    try:
        data = request.get_json()
        token = data.get("id_token")
        
        if not token:
            return jsonify({"error": "Missing id_token"}), 400
        
        # Verify the token with Google
        idinfo = id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            GOOGLE_IOS_CLIENT_ID
        )
        
        # Token is valid, extract user info
        google_id = idinfo["sub"]
        email = idinfo.get("email")
        name = idinfo.get("name")
        picture = idinfo.get("picture")
        
        # Save/update user in database
        user = find_or_create_user(google_id, email, name, picture)
        
        # Generate JWT token
        access_token = generate_jwt_token(user["id"], user["email"])
        
        print(f"✅ User authenticated: {email}")
        
        return jsonify({
            "user": {
                "id": user["id"],
                "email": user["email"],
                "name": user["name"],
                "picture": user.get("picture")
            },
            "accessToken": access_token
        }), 200
        
    except ValueError as e:
        # Invalid token
        print(f"❌ Token verification failed: {str(e)}")
        return jsonify({"error": "Invalid token"}), 401
    except Exception as e:
        print(f"❌ Authentication error: {str(e)}")
        return jsonify({"error": "Authentication failed"}), 500


@auth_bp.route("/auth/apple", methods=["POST"])
def verify_apple_token():
    """
    Verify Apple identity token from mobile app.

    Expects JSON:
    {
        "identity_token": "eyJhbGc...",
        "email": "user@example.com",   // only present on first sign-in
        "full_name": {"givenName": "...", "familyName": "..."}  // only on first sign-in
    }
    """
    try:
        data = request.get_json()
        identity_token = data.get("identity_token")

        if not identity_token:
            return jsonify({"error": "Missing identity_token"}), 400

        # Fetch Apple's public keys and verify the token
        jwks_client = PyJWKClient(APPLE_JWKS_URL)
        signing_key = jwks_client.get_signing_key_from_jwt(identity_token)

        decoded = jwt.decode(
            identity_token,
            signing_key.key,
            algorithms=["RS256"],
            audience=APPLE_BUNDLE_ID,
            issuer="https://appleid.apple.com",
        )

        apple_sub = decoded["sub"]
        # Apple provides email in the token on first sign-in; fall back to request body
        email = decoded.get("email") or data.get("email")

        # Build display name from optional full_name payload (first sign-in only)
        name = "Apple User"
        full_name = data.get("full_name")
        if full_name:
            given = (full_name.get("givenName") or "").strip()
            family = (full_name.get("familyName") or "").strip()
            composed = f"{given} {family}".strip()
            if composed:
                name = composed

        user = find_or_create_user_apple(apple_sub, email, name)
        access_token = generate_jwt_token(user["id"], user["email"])

        print(f"✅ Apple user authenticated: {user.get('email') or apple_sub}")

        return jsonify({
            "user": {
                "id": user["id"],
                "email": user["email"],
                "name": user["name"],
                "picture": user.get("picture")
            },
            "accessToken": access_token
        }), 200

    except jwt.ExpiredSignatureError:
        print("❌ Apple token expired")
        return jsonify({"error": "Token expired"}), 401
    except jwt.InvalidTokenError as e:
        print(f"❌ Apple token invalid: {e}")
        return jsonify({"error": "Invalid token"}), 401
    except Exception as e:
        print(f"❌ Apple authentication error: {e}")
        return jsonify({"error": "Authentication failed"}), 500


@auth_bp.route("/auth/account", methods=["DELETE"])
@require_auth
def delete_account(current_user):
    """
    Permanently delete the authenticated user's account and all their closet data.

    Deletes:
    - All closet items (S3 objects + ANN index entries + Supabase rows)
    - The user record from the local users store
    """
    user_id = current_user["user_id"]
    try:
        from database.supabase_client import supabase
        from storage.aws_s3 import delete_image, purge_user_closet

        # Fetch all image IDs for this user (no pagination — we want all of them)
        res = supabase.table("closet_items") \
            .select("image_id") \
            .eq("user_id", user_id) \
            .execute()

        if res.data:
            for item in res.data:
                try:
                    delete_image(user_id, item["image_id"])
                except Exception as exc:
                    logger.warning(
                        "Could not delete item %s during account deletion for user %s: %s",
                        item["image_id"], user_id, exc,
                    )

        # Ensure no rows remain if delete_image failed mid-pipeline (e.g. ANN/pgvector errors).
        purged = purge_user_closet(user_id)
        if purged:
            logger.warning(
                "Account deletion force-purged %d closet item(s) for user %s after partial failures",
                purged, user_id,
            )

        delete_user(user_id)
        print(f"✅ Account deleted: {user_id}")
        return jsonify({"status": "success", "message": "account deleted"}), 200

    except Exception as e:
        logger.exception("Account deletion failed for user %s", user_id)
        return jsonify({"error": f"Account deletion failed: {str(e)}"}), 500


@auth_bp.route("/auth/me", methods=["GET"])
@require_auth
def get_current_user(current_user):
    """
    Get current user from JWT token
    
    Expects Authorization header:
    Authorization: Bearer <jwt_token>
    """
    try:
        user = get_user_by_id(current_user["user_id"])
        
        if not user:
            return jsonify({"error": "User not found"}), 404
        
        return jsonify({
            "user": {
                "id": user["id"],
                "email": user["email"],
                "name": user["name"],
                "picture": user.get("picture")
            }
        }), 200
        
    except Exception as e:
        print(f"❌ Error getting current user: {str(e)}")
        return jsonify({"error": "Server error"}), 500


@auth_bp.route("/auth/guest", methods=["POST"])
def create_guest_session():
    """
    Issue a short-lived JWT for unauthenticated (guest) users.
    Required for Apple review — reviewers must be able to reach the
    compare screen without signing in. Guests have no closet so
    /compare always returns an empty results list.
    """
    import uuid
    from datetime import timedelta
    guest_id = f"guest_{uuid.uuid4().hex}"
    # Reuse generate_jwt_token but cap guest sessions at 24 h
    payload = {
        "user_id": guest_id,
        "email": "",
        "guest": True,
        "exp": __import__("datetime").datetime.utcnow() + timedelta(hours=24),
        "iat": __import__("datetime").datetime.utcnow(),
    }
    import jwt as _jwt
    token = _jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return jsonify({"accessToken": token, "guest": True}), 200

@auth_bp.route("/auth/guest", methods=["POST"])
def create_guest_session():
    """
    Issue a 24-hour guest JWT. No closet access — /compare returns []
    for guest users since they have no indexed items.
    Required so Apple reviewers can reach the compare flow without signing in.
    """
    import uuid
    import jwt as _jwt
    guest_id = f"guest_{uuid.uuid4().hex}"
    payload = {
        "user_id": guest_id,
        "email": "",
        "guest": True,
        "exp": datetime.utcnow() + timedelta(hours=24),
        "iat": datetime.utcnow(),
    }
    token = _jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return jsonify({"accessToken": token, "guest": True}), 200