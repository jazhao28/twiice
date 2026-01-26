import json
import os
from typing import Optional, Dict
from datetime import datetime

# Simple JSON file database
USERS_DB_FILE = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "data", "users.json")

def _ensure_db_exists():
    """Create the users database file if it doesn't exist"""
    os.makedirs(os.path.dirname(USERS_DB_FILE), exist_ok=True)
    if not os.path.exists(USERS_DB_FILE):
        with open(USERS_DB_FILE, 'w') as f:
            json.dump({}, f)


def _load_users() -> Dict:
    """Load users from database"""
    _ensure_db_exists()
    with open(USERS_DB_FILE, 'r') as f:
        return json.load(f)


def _save_users(users: Dict):
    """Save users to database"""
    _ensure_db_exists()
    with open(USERS_DB_FILE, 'w') as f:
        json.dump(users, f, indent=2)


def find_or_create_user(google_id: str, email: str, name: str, picture: Optional[str] = None) -> Dict:
    """
    Find existing user or create new one
    
    Args:
        google_id: Google user ID (sub)
        email: User email
        name: User name
        picture: User profile picture URL
    
    Returns:
        User dict with id, email, name, picture, created_at
    """
    users = _load_users()
    
    # Check if user exists
    if google_id in users:
        user = users[google_id]
        # Update user info in case it changed
        user["email"] = email
        user["name"] = name
        user["picture"] = picture
        user["last_login"] = datetime.utcnow().isoformat()
        _save_users(users)
        print(f"✅ Existing user logged in: {email}")
        return user
    
    # Create new user
    new_user = {
        "id": google_id,
        "email": email,
        "name": name,
        "picture": picture,
        "created_at": datetime.utcnow().isoformat(),
        "last_login": datetime.utcnow().isoformat()
    }
    
    users[google_id] = new_user
    _save_users(users)
    print(f"✅ New user created: {email}")
    
    return new_user


def get_user_by_id(user_id: str) -> Optional[Dict]:
    """Get user by ID"""
    users = _load_users()
    return users.get(user_id)

