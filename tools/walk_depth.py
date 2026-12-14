"""How far away each part of a picture is, for the walkthrough view (src/games/engine/walk.ts).

    from walk_depth import depth_of
    depth = depth_of(Image.open("room.jpg"))     # grey, white nearest

A walkthrough stop is a picture and a depth picture. The depth is estimated from the picture
alone by MiDaS (Intel ISL, MIT licence), run with onnxruntime:

    pip install pillow numpy onnxruntime

The model (about 400 MB) is not kept in the repository. It is downloaded once from the MiDaS
releases on GitHub into ~/.cache/adventure-arcade/. Each game's build script keeps the depth
pictures it makes in art/depth/<game>/, so rebuilding a game only needs the model for pictures
that are new or have changed.

MiDaS gives 1/distance up to an unknown scale and shift. The depth picture keeps that: its
values are even steps of 1/distance, and the stop says in metres what its whitest and blackest
stand for (`near` and `far`), which a person sets by eye.
"""
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
from PIL import Image, ImageFilter

MODEL_URL = "https://github.com/isl-org/MiDaS/releases/download/v2_1/model-f6b98070.onnx"
CACHE = Path.home() / ".cache/adventure-arcade"
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
SPREAD = np.array([0.229, 0.224, 0.225], np.float32)

_session = None


def _model():
    global _session
    if _session is None:
        import onnxruntime

        path = CACHE / MODEL_URL.rsplit("/", 1)[1]
        if not path.exists():
            CACHE.mkdir(parents=True, exist_ok=True)
            print(f"downloading the depth model to {path} (once)")
            part = path.with_suffix(".part")
            urlretrieve(MODEL_URL, part)
            part.rename(path)
        _session = onnxruntime.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    return _session


def _nearness(picture: Image.Image) -> np.ndarray:
    """MiDaS's answer for a picture: bigger is nearer, in the model's own size."""
    session = _model()
    feed = session.get_inputs()[0]
    side = int(feed.shape[2])
    pixels = np.asarray(picture.convert("RGB").resize((side, side), Image.Resampling.BICUBIC), np.float32) / 255
    batch = ((pixels - MEAN) / SPREAD).transpose(2, 0, 1)[None]
    return session.run(None, {feed.name: batch})[0][0]


def depth_of(picture: Image.Image, long_side: int = 256) -> Image.Image:
    """The picture's depth as a grey image, white nearest, `long_side` pixels along its longer side.

    The model is asked twice, once with the picture mirrored, and the answers averaged: its
    mistakes are not symmetrical, so this steadies flat walls and floors. The nearest and
    farthest hundredth are clipped, so one glint or one dark corner can't use up the range.
    """
    near = _nearness(picture)
    near = (near + _nearness(picture.transpose(Image.Transpose.FLIP_LEFT_RIGHT))[:, ::-1]) / 2
    low, high = np.percentile(near, [1, 99])
    grey = np.clip((near - low) / max(high - low, 1e-6), 0, 1)
    width, height = picture.size
    scale = long_side / max(width, height)
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    image = Image.fromarray((grey * 255).astype(np.uint8)).resize(size, Image.Resampling.BICUBIC)
    # the sheet the game hangs the picture on has no finer detail than this; a touch of blur
    # takes the model's grain off the walls without softening where a post ends
    return image.filter(ImageFilter.MedianFilter(3))
