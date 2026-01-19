from flask import Blueprint, request, jsonify
from google.oauth2 import id_token
from google.auth.transport import requests
import os
from ..utils.auth import generate_jwt_token, require_auth
from ..services.user_service import find_or_create_user, get_user_by_id

auth_bp = Blueprint("auth", __name__)

# Your iOS Client ID from Google Cloud Console
GOOGLE_IOS_CLIENT_ID = os.getenv("GOOGLE_IOS_CLIENT_ID", "301135676819-ps70s016h6lrun5full1bch1ccrqdfhm.apps.googleusercontent.com")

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
            requests.Request(),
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

