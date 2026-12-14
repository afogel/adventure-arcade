"""Rebuild Tatamystery's pictures and embed them in the game.

    python3 tools/build_tatamystery.py            # every stop
    python3 tools/build_tatamystery.py --fresh    # work the depth pictures out again too

Tatamystery is a walk through old merchant houses, drawn by the walkthrough view
(src/games/engine/walk.ts). tools/tatamystery_stops.json lists its stops. For each one this
script shrinks the stop's picture from art/sheets/tatamystery/ to the game's pixels in a small
palette, works out how far away each part of it is (tools/walk_depth.py; the answer is kept in
art/depth/tatamystery/ and only worked out again when the picture has changed), and writes
both, as data URIs, with the stops themselves, to src/games/tatamystery/assets.js.

The pictures in art/sheets/tatamystery/ named photo-*.jpg are photographs standing in until the
painted pixel art for that stop arrives (see the art prompts in the project's machiya/ folder).
"""
import hashlib
import io
import json
import sys
from pathlib import Path

from PIL import Image

from sprites import data_uri, write_assets
from walk_depth import depth_of

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets/tatamystery"
DEPTHS = ROOT / "art/depth/tatamystery"
PREVIEW = ROOT / "art/preview"
ASSETS = ROOT / "src/games/tatamystery/assets.js"
STOPS = Path(__file__).with_name("tatamystery_stops.json")
# The picture's height in the game. A phone held upright shows a picture's whole height, so the
# height is what sets the grain: a 16-bit game's backgrounds, with a wide room's width to pan over.
HIGH = 336
COLOURS = 64


def webp_uri(image: Image.Image) -> str:
    """The image as a data: URI of lossless WebP, which packs flat pixel art tighter than PNG."""
    import base64
    import io

    buffer = io.BytesIO()
    image.convert("L" if image.mode == "L" else "RGB").save(
        buffer, "WEBP", lossless=True, quality=100, method=6
    )
    return "data:image/webp;base64," + base64.b64encode(buffer.getvalue()).decode()


def picture_of(sheet: Image.Image) -> Image.Image:
    """The sheet at the game's size, in a small palette so it packs small."""
    size = (round(sheet.width * HIGH / sheet.height), HIGH)
    small = sheet.convert("RGB").resize(size, Image.Resampling.BOX)
    return small.quantize(COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def depth_for(name: str, sheet: Image.Image, fresh: bool) -> Image.Image:
    """The sheet's depth picture: the kept one if the sheet hasn't changed since, else a new one."""
    kept = DEPTHS / (Path(name).stem + ".png")
    mark = hashlib.sha256((SHEETS / name).read_bytes()).hexdigest()[:16]
    if kept.exists() and not fresh:
        image = Image.open(kept)
        if image.info.get("sheet") == mark:
            return image.convert("L")
    from PIL.PngImagePlugin import PngInfo

    image = depth_of(sheet)
    note = PngInfo()
    note.add_text("sheet", mark)
    DEPTHS.mkdir(parents=True, exist_ok=True)
    image.save(kept, pnginfo=note)
    print(f"  worked out the depth of {name}")
    return image


def main() -> None:
    fresh = "--fresh" in sys.argv
    stops = json.loads(STOPS.read_text())["stops"]
    pictures, depths, listed = {}, {}, []
    strip = []
    for stop in stops:
        name = stop.pop("sheet")
        sheet = Image.open(SHEETS / name)
        picture = picture_of(sheet)
        depth = depth_for(name, sheet, fresh)
        pictures[stop["id"]] = webp_uri(picture)
        depths[stop["id"]] = webp_uri(depth)
        listed.append(stop)
        side = picture.convert("RGB").resize((picture.width * 160 // picture.height, 160))
        strip += [side, depth.convert("RGB").resize(side.size)]
    sheet_wide = sum(image.width for image in strip)
    preview = Image.new("RGB", (sheet_wide, 160))
    x = 0
    for image in strip:
        preview.paste(image, (x, 0))
        x += image.width
    PREVIEW.mkdir(parents=True, exist_ok=True)
    preview.save(PREVIEW / "tatamystery-stops.png")
    size = write_assets(
        ASSETS,
        {"STOPS": listed, "PICTURES": pictures, "DEPTHS": depths},
        "tools/build_tatamystery.py",
    )
    print(f"{len(listed)} stops, {size / 1024:.0f} KB -> {ASSETS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
