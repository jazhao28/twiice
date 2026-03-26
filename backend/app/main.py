from . import create_app
from dotenv import load_dotenv
import os

# Load environment variables from .env file
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env'))

# Initiate app --> build flask app
app = create_app()

if __name__ == "__main__":
    # use_reloader=False prevents Werkzeug's fork-based reloader from conflicting
    # with PyTorch's multiprocessing semaphores when the CLIP model loads
    app.run(debug=True, host="0.0.0.0", port=8765, use_reloader=False)
