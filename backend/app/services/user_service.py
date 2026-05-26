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
    Find existing Google user or create new one.
    The internal user_id is the Google sub directly (unchanged for backward compatibility).
    """
    users = _load_users()
    
    if google_id in users:
        user = users[google_id]
        user["email"] = email
        user["name"] = name
        user["picture"] = picture
        user["last_login"] = datetime.utcnow().isoformat()
        _save_users(users)
        print(f"✅ Existing Google user logged in: {email}")
        return user
    
    new_user = {
        "id": google_id,
        "provider": "google",
        "email": email,
        "name": name,
        "picture": picture,
        "created_at": datetime.utcnow().isoformat(),
        "last_login": datetime.utcnow().isoformat()
    }
    
    users[google_id] = new_user
    _save_users(users)
    print(f"✅ New Google user created: {email}")
    return new_user


def find_or_create_user_apple(apple_sub: str, email: Optional[str], name: str) -> Dict:
    """
    Find existing Apple user or create new one.
    Internal user_id is prefixed with 'apple_' to avoid collisions with Google subs.
    Apple only provides email and name on the very first sign-in; subsequent logins
    only supply the sub, so we preserve whatever was stored.
    """
    users = _load_users()
    user_id = f"apple_{apple_sub}"

    if user_id in users:
        user = users[user_id]
        # Only overwrite stored values when Apple actually provides them
        if email:
            user["email"] = email
        if name and name != "Apple User":
            user["name"] = name
        user["last_login"] = datetime.utcnow().isoformat()
        _save_users(users)
        print(f"✅ Existing Apple user logged in: {user.get('email', user_id)}")
        return user

    new_user = {
        "id": user_id,
        "provider": "apple",
        "email": email or "",
        "name": name,
        "picture": None,
        "created_at": datetime.utcnow().isoformat(),
        "last_login": datetime.utcnow().isoformat()
    }

    users[user_id] = new_user
    _save_users(users)
    print(f"✅ New Apple user created: {email or user_id}")
    return new_user


def get_user_by_id(user_id: str) -> Optional[Dict]:
    """Get user by ID"""
    users = _load_users()
    return users.get(user_id)


def delete_user(user_id: str) -> bool:
    """Remove a user record. Returns True if found and deleted, False if not found."""
    users = _load_users()
    if user_id not in users:
        return False
    del users[user_id]
    _save_users(users)
    print(f"✅ User deleted: {user_id}")
    return True

