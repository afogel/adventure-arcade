"""Rebuild Golden Gaiden's images from the art sheets and embed them in the game.

    python3 tools/build_golden_gaiden.py

Sheets (art/sheets/50-55, all 1376x768 on a light grid unless said otherwise):
  50  Hiro behind his counter, 12 poses. Each is cut off at the top of its counter, so the game
      can stand him behind the counter of the bar scene.
  51  Ariel (top row) and Arielle (bottom row) on bar stools, 6 poses each.
  52  The trouble-makers, 15 figures with a name under (or over) each: the names are left out.
  53  Icons in wooden frames on a dark board (not a grid): the squares and the upgrades. The inside
      of each frame is taken, without its label.
  54  The empty bar: a square from its middle is the scene inside the board.
  55  The cover: a square around Hiro and the couple in the alley.

Every figure is cut out (sprites.cutout), filtered down to the screen px the game draws it at
(see detailed and FACTOR), cropped to the art pixels native() keeps and packed into one paletted
atlas per sheet; the game draws one stored pixel per screen pixel.
The frame rectangles go into assets.js with the images, as [x, y, w, h] in atlas pixels; the
game anchors each figure at the middle of its bottom edge.

Writes art/preview/golden-gaiden-*.png, public/covers/golden-gaiden.png and
src/games/golden-gaiden/assets.js.
"""
import base64
import io
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

from sprites import cutout, data_uri, grown, largest, opened, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/golden-gaiden/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/golden-gaiden.png"


def load(name: str) -> Image.Image:
    return Image.open(SHEETS / name).convert("RGB")


# --- frames ------------------------------------------------------------------------------------
# (name, box x0, y0, x1, y1 in sheet px). Hiro's boxes end at the top of his counter.

HIRO_TOP = [(40, 287), (400, 642)]  # each row's top and counter line
HIRO_X = [[20, 255, 480, 705, 925, 1140, 1360], [20, 260, 475, 690, 920, 1125, 1360]]
HIRO_NAMES = [
    ["idle", "fan1", "fan2", "pour", "cheer", "panic"],
    ["idle2", "panic2", "shrug", "rules", "calm", "bow"],
]
HIRO = [
    (HIRO_NAMES[row][k], HIRO_X[row][k], HIRO_TOP[row][0], HIRO_X[row][k + 1], HIRO_TOP[row][1])
    for row in range(2)
    for k in range(6)
]

GUEST_X = [20, 245, 470, 690, 905, 1120, 1360]
GUESTS = [
    (f"{who}_{pose}", GUEST_X[k], y0, GUEST_X[k + 1], y1)
    for who, y0, y1 in [("him", 30, 372), ("her", 405, 740)]
    for k, pose in enumerate(["idle", "toast", "laugh", "giggle", "back", "shock"])
]

CAST = [
    ("salaryman", 45, 55, 255, 338),
    ("broke", 260, 55, 425, 338),
    ("studentA", 430, 55, 578, 338),
    ("studentB", 580, 55, 730, 338),
    ("studentC", 732, 55, 885, 338),
    ("landlord", 870, 55, 1065, 338),
    ("punk", 1060, 40, 1210, 338),
    ("mama", 1215, 45, 1350, 338),
    ("tourist", 55, 440, 250, 732),
    ("argueA", 270, 445, 478, 732),
    ("argueB", 480, 445, 668, 732),
    ("suitA", 690, 445, 815, 732),
    ("suitB", 825, 445, 960, 732),
    ("singer", 970, 440, 1170, 732),
    ("inspector", 1180, 440, 1335, 732),
]

# Icons: the inside of each wooden frame (x0, y0) with a common size, on sheet 53.
ICON_SIZE = 128
ICONS = [
    ("bar", 74, 94),
    ("reg", 300, 94),
    ("trb", 524, 94),
    ("shop", 747, 94),
    ("assoc", 74, 294),
    ("tab", 300, 294),
    ("luck", 524, 294),
    ("wild", 747, 294),
    ("karaoke", 1187, 294),
    ("stool", 74, 570),
    ("rules", 257, 570),
    ("bouncer", 440, 570),
    ("ledger", 624, 570),
    ("lease", 807, 570),
    ("shelf", 990, 570),
]

ICON_PX = 28  # world px (stored at twice that)


# The grid's light greys. Given explicitly: found automatically they would include the black of
# the outlines and labels, which cover a good part of these sheets.
BACKDROP = [[186, 195, 200], [190, 197, 207], [188, 201, 211]]


GRID = np.array([157, 172, 186])  # the grid lines' darker blue-grey


def grid_lines(sheet: Image.Image) -> np.ndarray:
    """Where the sheet's grid lines run: every row and column mostly in the grid lines' colour."""
    rgb = np.asarray(sheet).astype(int)
    near = np.abs(rgb - GRID).max(axis=-1) < 22
    cols = near.mean(axis=0) > 0.2
    rows = near.mean(axis=1) > 0.2
    on = rows[:, None] | cols[None, :]
    return on & (np.abs(rgb - GRID).max(axis=-1) < 30)


def figure(sheet: Image.Image, box, grid: np.ndarray, keep_share: float = 0.06) -> Image.Image:
    """The figure in `box`, without the backdrop or the grid lines that run up to it.

    cutout() takes the flat grey; the grid lines are a darker grey that some of the artwork shares
    (a silver suit), so they go only where they touch what is already gone, and only on a line.
    """
    x0, y0, x1, y1 = box
    pixels = np.asarray(cutout(sheet, box, tolerance=14, colours=BACKDROP)).copy()
    gridlike = grid[y0:y1, x0:x1]
    gone = pixels[..., 3] == 0
    while True:
        more = grown(gone) & gridlike & ~gone
        if not more.any():
            break
        gone |= more
    gone = ~opened(~gone)
    pixels[gone] = 0
    return largest(Image.fromarray(pixels, "RGBA"), keep_share)


# The sheets are pixel art blown up from 240x134: one art pixel is 1376 / 240 = 5.73 sheet px.
ART = 1376 / 240

# Screen px per art pixel each sheet's figures are stored at: the game draws Hiro and the
# trouble-makers at 2 world px per art pixel and the seated guests at 1.5, and a world px is two
# screen px.
FACTOR = {"HIRO": 4, "GUESTS": 3, "CAST": 4}


def native(sheet: Image.Image, cut: Image.Image, box) -> tuple[Image.Image, tuple[int, int]]:
    """`cut` (the figure in `box`, sheet px) back at one pixel per art pixel, cropped to it, and
    where its top-left corner is, in art pixels.

    Each art pixel takes the colour at the middle of its block (no blending with the backdrop),
    and is solid where most of its block is. Edge pixels left the colour of the backdrop (the
    grey a JPEG smears into the outline) are dropped, which is what made the pale fringe.
    """
    x0, y0, x1, y1 = box
    rgb = np.asarray(sheet).astype(int)
    alpha = np.zeros((rgb.shape[0], rgb.shape[1]), bool)
    alpha[y0:y1, x0:x1] = np.asarray(cut)[..., 3] > 0
    i0, i1 = int(x0 // ART), int(np.ceil(x1 / ART))
    j0, j1 = int(y0 // ART), int(np.ceil(y1 / ART))
    out = np.zeros((j1 - j0, i1 - i0, 4), np.uint8)
    offsets = [-1.6, 0.0, 1.6]
    for j in range(j0, j1):
        for i in range(i0, i1):
            cx, cy = (i + 0.5) * ART, (j + 0.5) * ART
            hits = [alpha[min(rgb.shape[0] - 1, int(cy + dy)), min(rgb.shape[1] - 1, int(cx + dx))] for dy in offsets for dx in offsets]
            if sum(hits) < 5:
                continue
            ys = [min(rgb.shape[0] - 1, int(cy + dy)) for dy in offsets]
            xs = [min(rgb.shape[1] - 1, int(cx + dx)) for dx in offsets]
            block = rgb[np.ix_(ys, xs)].reshape(-1, 3)
            out[j - j0, i - i0, :3] = np.median(block, axis=0)
            out[j - j0, i - i0, 3] = 255
    solid = out[..., 3] > 0
    px = out[..., :3].astype(int)
    pale = (px.mean(axis=-1) > 140) & (px.max(axis=-1) - px.min(axis=-1) < 36)
    for _ in range(2):
        edge = solid & grown(~solid)
        drop = edge & pale
        if not drop.any():
            break
        solid &= ~drop
    out[~solid] = 0
    image = Image.fromarray(out, "RGBA")
    bbox = image.getbbox()
    return image.crop(bbox), (i0 + bbox[0], j0 + bbox[1])


def detailed(sheet: Image.Image, cut: Image.Image, box, factor: int) -> Image.Image:
    """The figure at `factor` px per art pixel, filtered down from the sheet rather than
    collapsed to one colour per art pixel, so faces keep the sheet's detail.

    It covers exactly the art pixels native() keeps (so the game's layout doesn't move): their
    rectangle on the sheet is resized to `factor` times native()'s size. The cut-out's mask is
    shrunk by a sheet pixel first, and the resize is done on premultiplied colour, so no grey
    from the backdrop bleeds into the edge.
    """
    small, (ai, aj) = native(sheet, cut, box)
    x0, y0, x1, y1 = box
    rgb = np.asarray(sheet).astype(np.float32)
    mask = np.zeros(rgb.shape[:2], bool)
    mask[y0:y1, x0:x1] = np.asarray(cut)[..., 3] > 0
    mask = ~grown(~mask)
    # and only inside the art pixels native() keeps: that drops the bits of grid line and the
    # pale JPEG fringe its vote leaves out
    keep = np.asarray(small)[..., 3] > 0
    ys = np.clip((np.arange(rgb.shape[0]) // ART).astype(int) - aj, -1, small.height)
    xs = np.clip((np.arange(rgb.shape[1]) // ART).astype(int) - ai, -1, small.width)
    inside = (ys >= 0) & (ys < small.height)
    across = (xs >= 0) & (xs < small.width)
    blocks = np.zeros(rgb.shape[:2], bool)
    blocks[np.ix_(inside, across)] = keep[np.ix_(ys[inside], xs[across])]
    mask &= blocks
    alpha = mask.astype(np.float32)
    region = (ai * ART, aj * ART, (ai + small.width) * ART, (aj + small.height) * ART)
    size = (small.width * factor, small.height * factor)

    def resize(channel: np.ndarray) -> np.ndarray:
        image = Image.fromarray(channel, "F").resize(size, Image.Resampling.LANCZOS, box=region)
        return np.asarray(image)

    a = np.clip(resize(alpha), 0, 1)
    colour = np.dstack([resize(rgb[..., c] * alpha) for c in range(3)])
    colour = np.clip(colour / np.maximum(a, 1e-3)[..., None], 0, 255)
    a = np.where(a < 0.08, 0, a)
    out = np.dstack([colour, a * 255]).round().astype(np.uint8)
    out[out[..., 3] == 0] = 0
    return Image.fromarray(out, "RGBA")


def hard(image: Image.Image) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 128, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA")


def scaled(image: Image.Image, factor: float) -> Image.Image:
    size = (max(1, round(image.width * factor)), max(1, round(image.height * factor)))
    return hard(image.resize(size, Image.Resampling.LANCZOS))


def atlas(frames: list[Image.Image], width: int = 1024) -> tuple[Image.Image, list[list[int]]]:
    """Shelf-packs frames left to right, row by row; returns the atlas and [x, y, w, h] of each."""
    rects, x, y, row = [], 0, 0, 0
    for f in frames:
        if x + f.width > width:
            x, y, row = 0, y + row + 2, 0
        rects.append([x, y, f.width, f.height])
        x += f.width + 2
        row = max(row, f.height)
    sheet = Image.new("RGBA", (width, y + row))
    for f, (fx, fy, _, _) in zip(frames, rects):
        sheet.alpha_composite(f, (fx, fy))
    return sheet, rects


def quantised(image: Image.Image, colours: int = 128) -> Image.Image:
    alpha = image.getchannel("A")
    rgb = image.convert("RGB").quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    result = rgb.convert("RGBA")
    result.putalpha(alpha)
    return result


def paletted(image: Image.Image, colours: int = 256) -> Image.Image:
    """A palette of `colours` RGBA entries (soft edges included): a fifth of the full PNG's size,
    and next to no visible change on these figures."""
    return image.quantize(colours, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)


def preview(sheet: Image.Image, rects, names, path: Path, paletted: bool = False) -> None:
    board = Image.new("RGBA", sheet.size, (92, 140, 84, 255))
    board.alpha_composite(sheet)
    draw = ImageDraw.Draw(board)
    for (x, y, w, h), name in zip(rects, names):
        draw.rectangle([x, y, x + w - 1, y + h - 1], outline=(70, 110, 64))
        draw.text((x + 2, y + 1), name, fill=(255, 255, 200))
    board = board.convert("RGB")
    (board.quantize(256, dither=Image.Dither.NONE) if paletted else board).save(path, optimize=True)


def jpeg_uri(image: Image.Image, quality: int = 82) -> str:
    buffer = io.BytesIO()
    image.convert("RGB").save(buffer, "JPEG", quality=quality, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def group(sheet_name: str, specs, factor: int) -> list[Image.Image]:
    """Every figure of a sheet, cut out at `factor` px per art pixel: the screen px it is drawn
    at (world scale x 2), so the game draws one stored pixel per screen pixel."""
    sheet = load(sheet_name)
    grid = grid_lines(sheet)
    return [detailed(sheet, figure(sheet, spec[1:], grid), spec[1:], factor) for spec in specs]


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    out = {}
    for key, sheet_name, specs in [
        ("HIRO", "50-golden-gai-hiro.jpg", HIRO),
        ("GUESTS", "51-golden-gai-guests-seated.jpg", GUESTS),
        ("CAST", "52-golden-gai-troublemakers.jpg", CAST),
    ]:
        frames = group(sheet_name, specs, FACTOR[key])
        sheet, rects = atlas(frames, 1024)
        names = [s[0] for s in specs]
        preview(sheet, rects, names, PREVIEW / f"golden-gaiden-{key.lower()}.png", paletted=True)
        out[f"{key}_IMG"] = data_uri(paletted(sheet))
        out[f"{key}_FRAMES"] = dict(zip(names, rects))
    icons_sheet = load("53-golden-gai-icons.jpg")
    inset = 12  # the frame's own border
    icons = [
        icons_sheet.crop((x + inset, y + inset, x + ICON_SIZE - inset, y + ICON_SIZE - inset))
        .resize((ICON_PX * 2, ICON_PX * 2), Image.Resampling.LANCZOS)
        .convert("RGBA")
        for _, x, y in ICONS
    ]
    sheet, rects = atlas(icons, (ICON_PX * 2 + 2) * 8)
    preview(sheet, rects, [i[0] for i in ICONS], PREVIEW / "golden-gaiden-icons.png")
    out["ICONS_IMG"] = data_uri(quantised(sheet))
    out["ICONS_FRAMES"] = {name: rect for (name, _, _), rect in zip(ICONS, rects)}
    # the bar scene: a square from the middle of the empty bar, at 2x the 210 px inner square
    bar = load("54-golden-gai-bar.jpg")
    # darker and a little greyer than the original, so the characters stand out against it
    scene = bar.crop((300, 0, 1068, 768)).resize((420, 420), Image.Resampling.LANCZOS)
    scene = ImageEnhance.Brightness(ImageEnhance.Color(scene).enhance(0.75)).enhance(0.72)
    out["BAR_IMG"] = jpeg_uri(scene)
    # the cover
    alley = load("55-golden-gai-alley-cover.jpg")
    COVER.parent.mkdir(parents=True, exist_ok=True)
    alley.crop((300, 0, 1068, 768)).resize((320, 320), Image.Resampling.LANCZOS).save(COVER, optimize=True)
    size = write_assets(ASSETS, out, "tools/build_golden_gaiden.py")
    print(f"assets.js {size // 1024} KB")


if __name__ == "__main__":
    main()
