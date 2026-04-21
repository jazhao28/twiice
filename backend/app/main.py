import os
from dotenv import load_dotenv

# Stabilize OpenMP behavior before importing ML stack.
os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
os.environ.setdefault("KMP_INIT_AT_FORK", "FALSE")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
os.environ.setdefault("NUMEXPR_NUM_THREADS", "1")

from . import create_app

# Load environment variables from .env file
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), '.env'))

# Initiate app --> build flask app
app = create_app()

if __name__ == "__main__":
    # use_reloader=False prevents Werkzeug's fork-based reloader from conflicting
    # with PyTorch's multiprocessing semaphores when the CLIP model loads
    # threaded=False avoids concurrent OpenMP initialization crashes on macOS.
    app.run(debug=True, host="0.0.0.0", port=8765, use_reloader=False, threaded=False)
