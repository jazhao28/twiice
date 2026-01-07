import os
import requests

# HOW TO USE:
# 1. Add your AWS keys to the .env file (Ask Wing for keys)
# 2. From root directory, run python3 -m backend.app.main
# 3. In seperate terminal, run this file

# --- Configuration ---
BASE_URL = "http://127.0.0.1:8765"
UPLOAD_URL = f"{BASE_URL}/upload"      
LIST_URL = f"{BASE_URL}/list-files"     
SAMPLE_IMAGES_DIR = "../uploads"       # Can add more images here
USER_ID = "test_user"                  # Keep this consistent

def run_full_test():
    # --- PHASE 1: UPLOAD ---
    print(f"--- 1. Starting Bulk Upload to {UPLOAD_URL} ---")
    if not os.path.exists(SAMPLE_IMAGES_DIR):
        print(f"Error: Folder '{SAMPLE_IMAGES_DIR}' not found.")
        return

    for filename in os.listdir(SAMPLE_IMAGES_DIR):
        if filename.lower().endswith(('.png', '.jpg', '.jpeg')):
            file_path = os.path.join(SAMPLE_IMAGES_DIR, filename)
            with open(file_path, 'rb') as f:
                files = {'file': (filename, f)}
                try:
                    response = requests.post(UPLOAD_URL, files=files)
                    if response.status_code == 201:
                        print(f"✅ Uploaded: {filename}")
                    else:
                        print(f"❌ Failed {filename}: {response.text}")
                except Exception as e:
                    print(f"❗ Connection Error: {e}")
                    return

    # --- PHASE 2: LIST ---
    print(f"\n--- 2. Fetching File List for '{USER_ID}' ---")
    try:
        response = requests.get(LIST_URL, params={"user_id": USER_ID})
        
        if response.status_code == 200:
            data = response.json()
            # Extract the 'images' list from the new JSON structure
            image_records = data.get("images", [])
            
            print(f"📊 Found {len(image_records)} image records in S3:")
            
            for idx, record in enumerate(image_records, 1):
                # Extract specific fields from the dictionary
                name = record.get("filename", "Unknown Filename")
                s3_key = record.get("s3_key", "No Key")
                image_url = record.get("url", "No URL")
                
                print(f"   {idx}. 🖼️  {name}")
                print(f"      Key: {s3_key}")
                print(f"      URL: {image_url}\n")
        else:
            print(f"❌ Failed to list files: {response.status_code} - {response.text}")

    except Exception as e:
        print(f"❗ Request failed: {e}")

if __name__ == "__main__":
    run_full_test()