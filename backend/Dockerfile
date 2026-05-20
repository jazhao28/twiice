# Cloud Run container for the Twiice backend.
#
# Build (from repo root):
#   gcloud builds submit backend \
#     --tag <region>-docker.pkg.dev/<project>/<repo>/twiice-backend
#
# Deploy:
#   gcloud run deploy twiice-backend \
#     --image <region>-docker.pkg.dev/<project>/<repo>/twiice-backend \
#     --region <region> --memory 2Gi --cpu 2 --cpu-boost \
#     --min-instances 1 --max-instances 5 --timeout 120 \
#     --set-secrets=DATABASE_URL=DATABASE_URL:latest,...
#
# Cloud Run sends requests to $PORT (default 8080). gunicorn binds there.

FROM python:3.12-slim AS base

# System deps:
#  - libpq-dev: psycopg compile-time headers (binary wheel still needs the .so)
#  - libgl1 + libglib2.0-0: opencv / Pillow image decoding fallbacks
#  - build-essential: needed for some wheels (rembg, etc.) that lack arm64 wheels
RUN apt-get update && apt-get install -y --no-install-recommends \
        build-essential \
        libpq-dev \
        libgl1 \
        libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    # Keep ML stack single-threaded so Cloud Run's CPU quota isn't oversubscribed
    OMP_NUM_THREADS=1 \
    MKL_NUM_THREADS=1 \
    OPENBLAS_NUM_THREADS=1 \
    TOKENIZERS_PARALLELISM=false \
    # Cache HuggingFace / open_clip weights inside the image
    HF_HOME=/opt/model-cache \
    TORCH_HOME=/opt/model-cache/torch

WORKDIR /app

# Install CPU-only torch first — the default torch wheel pulls 2+ GB of CUDA
# libraries we don't need. Pin versions to match local dev for reproducibility.
RUN pip install --index-url https://download.pytorch.org/whl/cpu \
        torch==2.5.1 torchvision==0.20.1

# Then everything else. torch is already satisfied so this won't redownload.
COPY requirements.txt .
RUN pip install -r requirements.txt

# Pre-download CLIP weights during build so cold starts don't pay for it.
# Without this, the first /upload or /compare request takes ~30s extra.
RUN python -c "import open_clip; open_clip.create_model_and_transforms('ViT-B-32', pretrained='openai')"

# App code last — code changes don't bust the heavy dependency layer above.
COPY . .

# Drop pytest configuration / test data that shouldn't ship to prod.
RUN rm -rf tests data/ann_indices uploads scripts/backfill_embeddings.py

# Cloud Run sets $PORT; default to 8080 for local docker run.
ENV PORT=8080

# Single worker because the CLIP model is ~600MB resident — multiple workers
# would multiply memory. Crank `--threads` to handle concurrency instead.
# Timeout 120s for the slow first inference after a cold start.
CMD ["sh", "-c", "exec gunicorn -b 0.0.0.0:${PORT} -w 1 --threads 4 --timeout 120 app.main:app"]
