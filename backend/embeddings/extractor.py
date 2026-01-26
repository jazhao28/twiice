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


def _init() -> None:
    global _model, _preprocess, _device
    if _model is not None:
        return

    import torch
    import open_clip

    _device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    model, _, preprocess = open_clip.create_model_and_transforms(
        MODEL_NAME, pretrained=PRETRAINED
    )
    model.eval().to(_device)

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
