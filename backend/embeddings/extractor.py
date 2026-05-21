from __future__ import annotations
from io import BytesIO
import os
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

_CLOTHING_PROMPTS = [
    "a photo of clothing",
    "a garment or fashion item",
    "a shirt, pants, dress, jacket, or shoe",
    "a piece of clothing laid flat or worn on a person",
]
_clothing_text_embs = None


def _normalize_embedding(emb: np.ndarray) -> np.ndarray:
    # Ensures embedding is float32 and scaled to unit length
    emb = emb.astype(np.float32, copy=False)
    return emb / (np.linalg.norm(emb) + 1e-12)


def _init() -> None:
    global _model, _preprocess, _device, _tokenizer
    if _model is not None:
        return

    # Prevent OpenMP/libomp conflicts and excessive thread fanout.
    os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")
    os.environ.setdefault("KMP_INIT_AT_FORK", "FALSE")
    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
    os.environ.setdefault("OMP_NUM_THREADS", "1")
    os.environ.setdefault("MKL_NUM_THREADS", "1")
    os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
    os.environ.setdefault("VECLIB_MAXIMUM_THREADS", "1")
    os.environ.setdefault("NUMEXPR_NUM_THREADS", "1")

    import torch
    import open_clip

    if torch.cuda.is_available():
        _device = torch.device("cuda")
    elif hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        _device = torch.device("mps")
    else:
        _device = torch.device("cpu")

    torch.set_num_threads(1)
    try:
        torch.set_num_interop_threads(1)
    except Exception:
        pass

    model, _, preprocess = open_clip.create_model_and_transforms(
        MODEL_NAME, pretrained=PRETRAINED
    )
    model.eval().to(_device)

    # Tokenizer for text embeddings
    _tokenizer = open_clip.get_tokenizer(MODEL_NAME)

    # precompute clothing text embeddings
    # zero shot validation
    global _clothing_text_embs
    with torch.no_grad():
        toks = _tokenizer(_CLOTHING_PROMPTS).to(_device)
        raw = model.encode_text(toks).detach().cpu().float().numpy()
        _clothing_text_embs = np.stack([_normalize_embedding(r) for r in raw])

    # Just in case to check if the output dim is what we expect
    try:
        dim = int(model.visual.output_dim)  # open_clip built in attribute for # of dimensions
        global EMBED_DIM
        EMBED_DIM = dim
    except Exception:
        pass

    _model = model
    _preprocess = preprocess


def load_model() -> None:
    # Public wrapper so we can preload model later during app startup
    _init()


def get_image_embedding(image_bytes: bytes) -> np.ndarray:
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

    emb = feats.detach().cpu().float().numpy()
    return _normalize_embedding(emb)


def get_text_embedding(text: str) -> np.ndarray:
    """
    Takes a text query and returns a 1D CLIP text embedding vector (float32)
    - Fixed dimensionality
    - L2-normalized to unit length
    """
    import torch

    if not isinstance(text, str):
        raise TypeError("Text must be a string.")
    text = text.strip()
    if not text:
        raise ValueError("Text cannot be empty.")

    _init()

    # Tokenize the input for CLIP, moves to CPU/GPU
    tokens = _tokenizer([text]).to(_device)

    # Disable gradient, inference only
    with torch.no_grad():
        feats = _model.encode_text(tokens).squeeze(0)

    emb = feats.detach().cpu().float().numpy()
    return _normalize_embedding(emb)


def combine_embeddings(
    image_emb: np.ndarray | None,
    text_emb: np.ndarray | None,
    alpha: float = 0.5,
) -> np.ndarray:
    """
    Combines image and text embeddings using a weighted average,
    then L2-normalizes the result

    alpha = weight for image embedding
    (1 - alpha) = weight for text embedding
    """
    if image_emb is None and text_emb is None:
        raise ValueError("At least one embedding must be provided.")

    if not 0.0 <= alpha <= 1.0:
        raise ValueError("alpha must be between 0.0 and 1.0")

    if image_emb is None:
        return _normalize_embedding(text_emb)

    if text_emb is None:
        return _normalize_embedding(image_emb)

    image_emb = image_emb.astype(np.float32, copy=False)
    text_emb = text_emb.astype(np.float32, copy=False)

    if image_emb.shape != text_emb.shape:
        raise ValueError("image_emb and text_emb must have the same shape.")

    combined = alpha * image_emb + (1.0 - alpha) * text_emb
    return _normalize_embedding(combined)

def validate_clothing_in_frame(
    image_bytes: bytes,
    threshold: float = 0.25,
) -> tuple[bool, float]:
    _init()
    if _clothing_text_embs is None:
        return True, 1.0

    img_emb = get_image_embedding(image_bytes)
    confidence = float((_clothing_text_embs @ img_emb).max())
    return confidence >= threshold, confidence

def get_embedding(image_bytes: bytes) -> np.ndarray:
    """
    Backward-compatible alias for older code
    Keeps old imports from breaking while we refactor other files
    """
    return get_image_embedding(image_bytes)