# Set allowed extensions for uploaded images
img_extensions = {"jpg", "jpeg", "png", "gif"}

def allowed_file(filename: str) -> bool:
    """
    Check if upload is allowed (file extension)
    """
    return "." in filename and filename.rsplit(".", 1)[1].lower() in img_extensions




