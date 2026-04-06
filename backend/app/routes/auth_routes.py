from flask import Blueprint, request, jsonify
from google.oauth2 import id_token
from google.auth.transport import requests as google_requests
import jwt
from jwt import PyJWKClient
import os
from app.utils.auth import generate_jwt_token, require_auth
from app.services.user_service import find_or_create_user, find_or_create_user_apple, get_user_by_id

auth_bp = Blueprint("auth", __name__)

GOOGLE_IOS_CLIENT_ID = os.getenv("GOOGLE_IOS_CLIENT_ID", "301135676819-ps70s016h6lrun5full1bch1ccrqdfhm.apps.googleusercontent.com")
APPLE_BUNDLE_ID = os.getenv("APPLE_BUNDLE_ID", "com.closetlens.app")
APPLE_JWKS_URL = "https://appleid.apple.com/auth/keys"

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

