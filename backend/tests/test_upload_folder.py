import os
import requests
import jwt
from datetime import datetime, timedelta
from dotenv import load_dotenv

# How to use:
# 1. Ensure you have the all the required .env variables (AWS key from Wing and JWT key from Gabe)
# 2. From root directory, run python3 -m backend.app.main
# 3. In seperate terminal, run this file

load_dotenv()

# --- Configuration ---
BASE_URL = "http://127.0.0.1:8765"
# SYNCED WITH YOUR AUTH.PY:
JWT_SECRET = os.getenv("JWT_SECRET_KEY", "dev-secret-key-change-in-production")
JWT_ALGORITHM = "HS256"
UPLOAD_FOLDER_PATH = "../uploads" 

# Two Distinct Users
USER_1 = {"id": "google_user_one_111", "email": "user1@example.com"}
USER_2 = {"id": "google_user_two_222", "email": "user2@example.com"}

def generate_token(user):
    payload = {
        "user_id": user["id"],
        "email": user["email"],
        "exp": datetime.utcnow() + timedelta(hours=1),
        "iat": datetime.utcnow()
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def get_image():
    if not os.path.exists(UPLOAD_FOLDER_PATH):
        return None
    for file in os.listdir(UPLOAD_FOLDER_PATH):
        if file.lower().endswith(('.png', '.jpg', '.jpeg')):
            return os.path.join(UPLOAD_FOLDER_PATH, file)
    return None

def print_bucket_state(user_label, headers):
    """Helper to snapshot current state for a user"""
    resp = requests.get(f"{BASE_URL}/closet", params={"page": 1, "page_size": 100}, headers=headers)
    if resp.status_code == 200:
        count = len(resp.json().get("items", []))
        print(f"🔍 [SNAPSHOT] {user_label} currently sees: {count} images.")
        return count
    else:
        print(f"❌ [SNAPSHOT] Could not list files for {user_label}: {resp.status_code}")
        return 0

def run_test():
    img_path = get_image()
    if not img_path:
        print(f"❌ Error: No image found in {UPLOAD_FOLDER_PATH}")
        return

    # 1. SETUP TOKENS
    token_1 = generate_token(USER_1)
    token_2 = generate_token(USER_2)
    headers_1 = {"Authorization": f"Bearer {token_1}"}
    headers_2 = {"Authorization": f"Bearer {token_2}"}

    print("--- STARTING ISOLATION VERIFICATION ---")

    # PHASE 1: USER 1 INITIAL UPLOADS
    print(f"\n🚀 PHASE 1: User 1 uploads 20 images.")
    for i in range(20):
        with open(img_path, 'rb') as f:
            requests.post(f"{BASE_URL}/upload", files={'file': f}, headers=headers_1)
    
    count_1_before = print_bucket_state("User 1", headers_1)

    # PHASE 2: CROSS-USER CHECK (User 1's view vs User 2's empty view)
    print(f"\n🚀 PHASE 2: User 2 logs in for the first time.")
    count_2_initial = print_bucket_state("User 2", headers_2)
    
    print(f"Action: User 2 uploads 1 image...")
    with open(img_path, 'rb') as f:
        requests.post(f"{BASE_URL}/upload", files={'file': f}, headers=headers_2)
    
    count_2_after = print_bucket_state("User 2", headers_2)

    # PHASE 3: THE ISOLATION PROOF
    print(f"\n🚀 PHASE 3: Logging back into User 1.")
    count_1_final = print_bucket_state("User 1", headers_1)

    print("\n" + "="*40)
    print("📊 FINAL ANALYSIS")
    print("="*40)
    print(f"User 1 Initial: {count_1_before}")
    print(f"User 2 Total:   {count_2_after}")
    print(f"User 1 Final:   {count_1_final}")
    
    if count_1_final == count_1_before and count_2_after == count_2_initial + 1:
        print("\n✅ SUCCESS: Multi-tenant isolation verified!")
        print("User 2's upload did not affect User 1's bucket view.")
    else:
        print("\n❌ FAILURE: Data leakage detected between users.")

if __name__ == "__main__":
    run_test()