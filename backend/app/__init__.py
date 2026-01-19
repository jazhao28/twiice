import os
from flask import Flask
from flask_cors import CORS
from .routes.image_routes import image_bp
from .routes.health_check import health_bp
from .routes.auth_routes import auth_bp

def create_app() -> Flask:

    app = Flask(__name__)
    
    # Enable CORS for mobile app
    CORS(app, resources={r"/*": {"origins": "*"}})
    
    # Base Directory
    base_dir = os.path.dirname(os.path.abspath(__file__))

    # Folder for uploads
    upload_folder = os.path.join(base_dir, "..", "uploads")
    upload_folder = os.path.abspath(upload_folder)

    app.config["UPLOAD_FOLDER"] = upload_folder
    app.config["MAX_CONTENT_LENGTH"] = 16 * 1024 * 1024  # 16MB max file size

    # Blueprints
    app.register_blueprint(image_bp)
    app.register_blueprint(health_bp)
    app.register_blueprint(auth_bp)

    return app
