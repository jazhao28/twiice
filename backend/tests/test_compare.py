
from pathlib import Path
import os, jwt, requests
from datetime import datetime, timedelta
from dotenv import load_dotenv

load_dotenv()

TEST_DIR = Path(__file__).resolve().parent
IMAGE_PATH = TEST_DIR.parent / "uploads" / "blue-jeans.jpg"
token = jwt.encode(
    {"user_id": "google_user_one_111", "email": "user1@example.com",
    "exp": datetime.utcnow() + timedelta(hours=1)},
    os.getenv("JWT_SECRET_KEY", "dev-secret-key-change-in-production"),
    algorithm="HS256",
)
with open(IMAGE_PATH, "rb") as f:
    r = requests.post("http://127.0.0.1:8765/compare?k=5&min_score=0",
                    headers={"Authorization": f"Bearer {token}"},
                    files={"file": f})
print(r.status_code, r.json())