import os
from flask import Flask
from .routes.image_routes import image_bp


def create_app() -> Flask:

    app = Flask(__name__)
    
    # Base Directory
    base_dir = os.path.dirname(os.path.abspath(__file__))

    # Folder for uploads
    upload_folder = os.path.join(base_dir, "..", "uploads")
    upload_folder = os.path.abspath(upload_folder)

    app.config["UPLOAD_FOLDER"] = upload_folder

    # Blueprints
    app.register_blueprint(image_bp)

    return app
