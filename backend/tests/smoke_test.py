"""
End-to-end smoke test: one upload, one compare.

Run against any of:
    python smoke_test.py                              # local Flask (port 8765)
    python smoke_test.py http://127.0.0.1:8080       # local Docker container
    python smoke_test.py https://twiice-backend...   # Cloud Run

A passing run prints two `200`s and a similarity result with score near 0.88+.
"""

import os
import sys
from datetime import datetime, timedelta, timezone

import jwt
import requests
from dotenv import load_dotenv


load_dotenv()

BASE_URL = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
IMAGE_PATH = "../uploads/blue-jeans.jpg"
USER_ID = "smoketest_user"

token = jwt.encode(
    {
        "user_id": USER_ID,
        "email": "smoketest@example.com",
        "exp": datetime.now(timezone.utc) + timedelta(hours=1),
        "iat": datetime.now(timezone.utc),
    },
    os.getenv("JWT_SECRET_KEY", "dev-secret-key-change-in-production"),
    algorithm="HS256",
)
headers = {"Authorization": f"Bearer {token}"}

print(f"Target: {BASE_URL}")
print(f"Image:  {IMAGE_PATH}\n")

print("UPLOADING...")
with open(IMAGE_PATH, "rb") as f:
    r = requests.post(
        f"{BASE_URL}/upload",
        headers=headers,
        files={"file": f},
    )
print(r.status_code, r.json())

print("\nCOMPARING...")
with open(IMAGE_PATH, "rb") as f:
    r = requests.post(
        f"{BASE_URL}/compare?k=5&min_score=0",
        headers=headers,
        files={"file": f},
    )
print(r.status_code, r.json())

print(
    "\nDone. Clean up with:\n"
    f"  delete from closet_items where user_id = '{USER_ID}';"
)
