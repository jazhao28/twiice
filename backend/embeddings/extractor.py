from __future__ import annotations

from io import BytesIO
import numpy as np
from PIL import Image

_model = None
_preprocess = None
_device = None


def _init():
    global _model, _preprocess, _device
    if _model is not None:
        return

    import torch
    from torchvision import models

    _device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    # EfficientNet-B0
    weights = models.EfficientNet_B0_Weights.DEFAULT
    model = models.efficientnet_b0(weights=weights)

    # remove classifier so output is features (1280-d)
    model.classifier = torch.nn.Identity()
    model.eval().to(_device)

    _model = model
    _preprocess = weights.transforms()


def get_embedding(image_bytes: bytes) -> np.ndarray:
    """
    Takes raw image bytes and returns a 1D float32 numpy embedding vector.
    Output is L2-normalized.
    """
    if not isinstance(image_bytes, (bytes, bytearray)):
        raise TypeError("image_bytes must be bytes or bytearray")

    _init()

    img = Image.open(BytesIO(image_bytes)).convert("RGB")

    import torch
    x = _preprocess(img).unsqueeze(0).to(_device)

    with torch.no_grad():
        feats = _model(x).squeeze(0)

    emb = feats.detach().cpu().numpy().astype(np.float32)
    emb = emb / (np.linalg.norm(emb) + 1e-12)
    return emb
