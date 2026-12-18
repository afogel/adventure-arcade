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


POST_WIDE = 14
POST_WOOD = [(58, 40, 30), (86, 60, 42), (98, 70, 49), (90, 63, 44), (76, 53, 38), (44, 30, 23)]


def post(strip: Image.Image, at: int) -> None:
    """Draws a wooden post down a ring's strip, centred on column `at` (it wraps at the ends)."""
    for i in range(POST_WIDE):
        x = (at - POST_WIDE // 2 + i) % strip.width
        # a dark edge each side, lit towards the left, with a little grain down its length
        if i in (0, POST_WIDE - 1):
            band = 0
        elif i == 1:
            band = 5
        else:
            band = 1 + min(3, (i - 2) * 4 // (POST_WIDE - 3))
        for y in range(strip.height):
            grain = (x * 7 + (y // 9) * 13 + (y // 23) * 5) % 11 == 0
            strip.putpixel((x, y), POST_WOOD[min(4, band + 1) if grain and 0 < band < 5 else band])


def _crop_part(image: Image.Image, start: float, end: float) -> Image.Image:
    return image.crop((round(image.width * start), 0, round(image.width * end), image.height))


def _stitch_pictures(pictures: list[Image.Image]) -> Image.Image:
    wide = sum(p.width for p in pictures)
    strip = Image.new("RGB", (wide, HIGH))
    x = 0
    for p in pictures:
        strip.paste(p, (x, 0))
        x += p.width
    # halves are drawn apart and never quite agree where they meet: a house post stands over
    # each join, as one stands at every corner of these rooms, and the walls end at it
    x = 0
    for p in pictures:
        post(strip, x)
        x += p.width
    return strip.quantize(COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def stitch_picture(names: list) -> Image.Image:
    """Stitch panoramic sheets (full or [name, from, to]) into one palette picture without depth."""
    parts = [(n, 0.0, 1.0) if isinstance(n, str) else (n[0], n[1], n[2]) for n in names]
    pictures = [
        _crop_part(picture_of(Image.open(SHEETS / name)).convert("RGB"), a, b)
        for name, a, b in parts
    ]
    return _stitch_pictures(pictures)


def ring_of(names: list, fresh: bool) -> tuple[Image.Image, Image.Image]:
    """A ring's picture and depth: its halves side by side, the first half's middle straight ahead.

    Each half's depth is worked out on its own, so where two halves meet their depths disagree.
    Near each join both are eased to a middle grey, which leaves no step for the room to tear at.
    """
    # a half may be given as [name, from, to] to use only part of its width (0..1): the part of
    # a second half that draws again what the first half already shows is left out
    parts = [(n, 0.0, 1.0) if isinstance(n, str) else (n[0], n[1], n[2]) for n in names]
    halves = [Image.open(SHEETS / name) for name, _, _ in parts]
    pictures = [
        _crop_part(picture_of(half).convert("RGB"), a, b) for half, (_, a, b) in zip(halves, parts)
    ]
    depths = [
        _crop_part(depth_for(name, half, fresh), a, b) for half, (name, a, b) in zip(halves, parts)
    ]
    picture = _stitch_pictures(pictures)
    deep = Image.new("L", (sum(d.width for d in depths), depths[0].height))
    x = 0
    for d in depths:
        ramp = Image.new("L", d.size)
        edge = max(1, d.width // 6)
        ramp.putdata(
            [
                round(255 * min(1.0, min(col, d.width - 1 - col) / edge))
                for _ in range(d.height)
                for col in range(d.width)
            ]
        )
        deep.paste(Image.composite(d, Image.new("L", d.size, 128), ramp), (x, 0))
        x += d.width
    return picture, deep


def main() -> None:
    from concurrent.futures import ThreadPoolExecutor

    fresh = "--fresh" in sys.argv
    stops = json.loads(STOPS.read_text())["stops"]
    raw_items: list[tuple[str, Image.Image, Image.Image]] = []
    opened_imgs: dict[str, Image.Image] = {}
    listed = []
    strip = []
    for stop in stops:
        if "sheets" in stop:
            picture, depth = ring_of(stop.pop("sheets"), fresh)
        else:
            name = stop.pop("sheet")
            sheet = Image.open(SHEETS / name)
            picture = picture_of(sheet)
            depth = depth_for(name, sheet, fresh)
        raw_items.append((stop["id"], picture, depth))
        for part in stop.get("parts", []):
            # the same view with this door, drawer or lid open
            opened_sheets = part.pop("opened_sheets", None)
            if part["sheet"] not in opened_imgs:
                opened_imgs[part["sheet"]] = (
                    stitch_picture(opened_sheets)
                    if opened_sheets is not None
                    else picture_of(Image.open(SHEETS / part["sheet"]))
                )
        listed.append(stop)
        side = picture.convert("RGB").resize((picture.width * 160 // picture.height, 160))
        strip += [side, depth.convert("RGB").resize(side.size)]

    with ThreadPoolExecutor() as pool:
        pic_uris = pool.map(webp_uri, [p for _, p, _ in raw_items])
        dep_uris = pool.map(webp_uri, [d for _, _, d in raw_items])
        open_uris = pool.map(webp_uri, list(opened_imgs.values()))
        pictures = {sid: uri for (sid, _, _), uri in zip(raw_items, pic_uris)}
        depths = {sid: uri for (sid, _, _), uri in zip(raw_items, dep_uris)}
        opened = {key: uri for key, uri in zip(opened_imgs.keys(), open_uris)}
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
        {"STOPS": listed, "PICTURES": pictures, "DEPTHS": depths, "OPENED": opened},
        "tools/build_tatamystery.py",
    )
    print(f"{len(listed)} stops, {size / 1024:.0f} KB -> {ASSETS.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
