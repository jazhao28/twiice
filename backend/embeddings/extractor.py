from __future__ import annotations
from io import BytesIO
import numpy as np
from PIL import Image

# Embedding model details (CLIP ViT-B/32)
MODEL_ID = "clip_vit_b32_openai"
MODEL_NAME = "ViT-B-32"
PRETRAINED = "openai"
EMBED_DIM = 512

_model = None
_preprocess = None
_device = None
_tokenizer = None

def _init() -> None:
    global _model, _preprocess, _device, _tokenizer
    if _model is not None:
        return

    import os as _os
    # Prevent OpenMP / libomp conflicts on macOS (segfault under Werkzeug reloader)
    _os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
    _os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")

    import torch
    import open_clip

    if torch.cuda.is_available():
        _device = torch.device("cuda")
    elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        _device = torch.device("mps")
    else:
        _device = torch.device("cpu")

    torch.set_num_threads(1)

    model, _, preprocess = open_clip.create_model_and_transforms(
        MODEL_NAME, pretrained=PRETRAINED
    )
    model.eval().to(_device)

    # tokenizer for text embeddings
    _tokenizer = open_clip.get_tokenizer(MODEL_NAME)

    # Just in case to check if the output dim is what we expect
    try:
        dim = int(model.visual.output_dim)  # open_clip built in attribute for # of dimensions
        global EMBED_DIM
        EMBED_DIM = dim
    except Exception:
        pass

    _model = model
    _preprocess = preprocess


def get_embedding(image_bytes: bytes) -> np.ndarray:
    """
    Takes raw image bytes and returns a 1D CLIP image embedding vector (float32)
    - Model-only, not user dependent
    - Fixed dimensionality
    - L2-normalized to unit length
    """
    if not isinstance(image_bytes, (bytes, bytearray)):
        raise TypeError("image_bytes must be bytes or bytearray")

    _init()

    try:
        img = Image.open(BytesIO(image_bytes)).convert("RGB") # Converts raw bytes to PIL Image
    except Exception as e:
        raise ValueError(f"Could not decode image bytes: {e}") from e

    import torch
    x = _preprocess(img).unsqueeze(0).to(_device) # Prepares image for CLIP

    with torch.no_grad(): # No gradient calculation needed. Only inference, not training.
        feats = _model.encode_image(x).squeeze(0)

    emb = feats.detach().cpu().float().numpy().astype(np.float32)
    emb = emb / (np.linalg.norm(emb) + 1e-12)  # L2 normalize to unit length
    return emb

def get_text_embedding(text: str) -> np.ndarray:
    import torch

    if not isinstance(text, str):
        raise TypeError("Text must be a string.")
    text = text.strip()
    if not text:
        raise ValueError("Text cannot be empty.")

    _init()

    # Tokenize the input for CLIP, moves to CPU/GPU
    tokens = _tokenizer([text]).to(_device)

    # Disable Gradient, inference only
    with torch.no_grad():
        feats = _model.encode_text(tokens).squeeze(0)

    # Convert numpy float32 and L2 normalize
    emb = feats.detach().cpu().float().numpy().astype(np.float32)
    emb = emb / (np.linalg.norm(emb) + 1e-12)
    return emb
