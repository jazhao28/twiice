import os
from flask import current_app
from werkzeug.utils import secure_filename

def get_upload_folder() -> str:
    """
    Get the upload folder path. Or make it if does not exist.
    """
    upload_folder = current_app.config["UPLOAD_FOLDER"]
    os.makedirs(upload_folder, exist_ok=True)
    return upload_folder

def save_upload(file_storage) -> str:
    """
    Save uploaded image file (from request.files["file"])
    """

    if file_storage.filename == "":
        raise ValueError("No selected file")

    upload_folder = get_upload_folder()
    file_name = secure_filename(file_storage.filename)
    file_path = os.path.join(upload_folder, file_name)
    file_storage.save(file_path)

    return file_name

def list_uploaded() -> list[str]:
    """
    List all uploaded files
    """
    upload_folder = get_upload_folder()
    return sorted(os.listdir(upload_folder))

