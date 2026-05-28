import jwt
import os
from datetime import datetime, timedelta
from functools import wraps
from flask import request, jsonify

JWT_SECRET = os.getenv("JWT_SECRET_KEY", "dev-secret-key-change-in-production")
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_DAYS = 30

def generate_jwt_token(user_id: str, email: str, expiration_hours: int | None = None) -> str:
    """
    Generate a JWT token for a user
    
    Args:
        user_id: Unique user identifier (Google sub)
        email: User email
    
    Returns:
        JWT token string
    """
    exp = (
        datetime.utcnow() + timedelta(hours=expiration_hours)
        if expiration_hours is not None
        else datetime.utcnow() + timedelta(days=JWT_EXPIRATION_DAYS)
    )
    payload = {
        "user_id": user_id,
        "email": email,
        "exp": exp,
        "iat": datetime.utcnow()
    }
    token = jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return token


def verify_jwt_token(token: str) -> dict:
    """
    Verify and decode a JWT token
    
    Args:
        token: JWT token string
    
    Returns:
        Decoded token payload
    
    Raises:
        jwt.ExpiredSignatureError: If token is expired
        jwt.InvalidTokenError: If token is invalid
    """
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return payload
    except jwt.ExpiredSignatureError:
        raise ValueError("Token has expired")
    except jwt.InvalidTokenError:
        raise ValueError("Invalid token")


def require_auth(f):
    """
    Decorator to protect routes that require authentication
    
    Usage:
        @app.route('/protected')
        @require_auth
        def protected_route(current_user):
            return f"Hello {current_user['email']}"
    """
    @wraps(f)
    def decorated_function(*args, **kwargs):
        auth_header = request.headers.get("Authorization")
        
        if not auth_header or not auth_header.startswith("Bearer "):
            return jsonify({"error": "Missing or invalid authorization header"}), 401
        
        token = auth_header.split(" ")[1]
        
        try:
            current_user = verify_jwt_token(token)
            return f(current_user, *args, **kwargs)
        except ValueError as e:
            return jsonify({"error": str(e)}), 401
    
    return decorated_function

