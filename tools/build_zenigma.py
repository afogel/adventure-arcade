"""Rebuild Zenigma's pictures and embed them in the game.

    python3 tools/build_zenigma.py            # every view
    python3 tools/build_zenigma.py --fresh    # work the depth pictures out again too

Zenigma is the small world that shows what the engine's exploring games can do
(src/games/engine/explore.ts): a walk round Kyoto gardens at dusk, made from the trip's own
photographs in art/sheets/zenigma/. For each view this script shrinks the photograph, grades it
from an overcast afternoon to dusk (darker, bluer, the sky brought down furthest), works out how
far away each part of it is (tools/walk_depth.py; kept in art/depth/zenigma/ and only worked out
again when the photograph has changed), and writes both, as data URIs, to
src/games/zenigma/assets.js. Where the views are in the world, what lights them and what can be
touched in them is in src/games/zenigma/world.ts.

Needs: pip install pillow numpy onnxruntime
"""
import base64
import hashlib
import io
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from PIL.PngImagePlugin import PngInfo

from sprites import write_assets
from walk_depth import depth_of

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets/zenigma"
DEPTHS = ROOT / "art/depth/zenigma"
PREVIEW = ROOT / "art/preview"
ASSETS = ROOT / "src/games/zenigma/assets.js"
# The picture's height in the game: a phone held upright shows a picture's whole height.
HIGH = 720
# view id -> photograph, and for a view over water how far down the picture (0..1) the far
# shore is. Still water mirrors the sky, which the depth model takes for sky: below the shore
# the water is laid flat instead, running from the shore's distance to the camera's feet.
VIEWS = {
    "path": ("heian-pond-path.jpg", None),
    "pond": ("heian-pond-hall.jpg", 0.6),
    "bridge": ("heian-covered-bridge.jpg", 0.52),
    "moss": ("ginkakuji-moss.jpg", None),
    "garden": ("garden-wide.jpg", None),
    "tower": ("bell-house.jpg", None),
    "bell": ("bell-and-log.jpg", None),
}


def flat_water(depth: Image.Image, shore: float) -> Image.Image:
    """The depth picture with everything below the far shore at least as near as flat water."""
    near = np.asarray(depth).astype(np.float32) / 255
    high, wide = near.shape
    row = int(shore * high)
    at_shore = float(np.median(near[max(0, row - 2) : row + 1]))
    ramp = np.linspace(at_shore, 1.0, high - row, dtype=np.float32)[:, None]
    near[row:] = np.maximum(near[row:], ramp)
    return Image.fromarray((near * 255).astype(np.uint8))


def webp_uri(image: Image.Image, quality: int) -> str:
    """The image as a data: URI of WebP."""
    buffer = io.BytesIO()
    image.save(buffer, "WEBP", quality=quality, method=6)
    return "data:image/webp;base64," + base64.b64encode(buffer.getvalue()).decode()


def dusk(picture: Image.Image) -> Image.Image:
    """The photograph as it would be at dusk: darker and bluer, bright sky brought down most."""
    rgb = np.asarray(picture.convert("RGB")).astype(np.float32) / 255
    light = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    # the brighter a part is, the more of it is taken away: a white sky ends a deep evening blue
    keep = (0.8 - 0.36 * light**2)[..., None]
    tint = np.array([0.8, 0.92, 1.22], dtype=np.float32)
    graded = rgb**1.12 * keep * tint
    # a little of the colour taken out, as the eye loses it in low light
    grey = (graded @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None]
    graded = grey + (graded - grey) * 0.82
    # the corners fall away
    high, wide = light.shape
    y, x = np.mgrid[0:high, 0:wide].astype(np.float32)
    away = np.hypot((x / wide - 0.5) * 1.1, y / high - 0.5)
    graded *= (1 - 0.5 * np.clip(away - 0.25, 0, 1) ** 1.5)[..., None]
    return Image.fromarray((np.clip(graded, 0, 1) * 255).astype(np.uint8))


def depth_for(name: str, sheet: Image.Image, fresh: bool) -> Image.Image:
    """The photograph's depth picture: the kept one if it hasn't changed since, else a new one."""
    kept = DEPTHS / (Path(name).stem + ".png")
    mark = hashlib.sha256((SHEETS / name).read_bytes()).hexdigest()[:16]
    if kept.exists() and not fresh:
        image = Image.open(kept)
        if image.info.get("sheet") == mark:
            return image.convert("L")
    image = depth_of(sheet)
    note = PngInfo()
    note.add_text("sheet", mark)
    DEPTHS.mkdir(parents=True, exist_ok=True)
    image.save(kept, pnginfo=note)
    print(f"  worked out the depth of {name}")
    return image


def main() -> None:
    fresh = "--fresh" in sys.argv
    pictures, depths, shapes, strip = {}, {}, {}, []
    for view, (name, shore) in VIEWS.items():
        sheet = Image.open(SHEETS / name).convert("RGB")
        size = (round(sheet.width * HIGH / sheet.height), HIGH)
        picture = dusk(sheet.resize(size, Image.Resampling.LANCZOS))
        depth = depth_for(name, sheet, fresh)
        if shore is not None:
            depth = flat_water(depth, shore)
        pictures[view] = webp_uri(picture, 82)
        depths[view] = webp_uri(depth, 90)
        shapes[view] = round(size[0] / size[1], 4)
        picture.save(PREVIEW / f"zenigma-{view}.jpg", quality=70) if "--views" in sys.argv else None
        side = picture.resize((picture.width * 200 // picture.height, 200))
        strip += [side, depth.convert("RGB").resize(side.size)]
    preview = Image.new("RGB", (sum(image.width for image in strip), 200))
    x = 0
    for image in strip:
        preview.paste(image, (x, 0))
        x += image.width
    PREVIEW.mkdir(parents=True, exist_ok=True)
    preview.save(PREVIEW / "zenigma-views.jpg", quality=80)
    size = write_assets(
        ASSETS,
        {"PICTURES": pictures, "DEPTHS": depths, "SHAPES": shapes},
        "tools/build_zenigma.py",
    )
    print(f"{len(VIEWS)} views, {size / 1024:.0f} KB -> {ASSETS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
