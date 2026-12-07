"""Rebuild Sumimasprint's street tiles, her and the crowd from the art sheets into assets.js.

    python3 tools/build_sumimasprint.py

Each level's tile sheet (19, 32, 33) holds eight full-width street strips in two columns of four, each boxed on the
grey grid. Each strip is cut from its box and scaled to 640 pixels wide (the canvas's real width,
4x the 160-pixel world), then the eight are stacked into one tall JPEG, top to bottom in sheet
order: plain, tactile & manhole, drain & leaves, curb down, crossing, curb up, side alley, finish.

Her running sheet (20), his (26) and the crowd sheets (27-29) are cut into 4x frames like the other games'
sprites; the icons, street props and Chabad mobile go into one atlas. Taxis still come from Shibuya Scramble.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import data_uri, frame, opened, sheet_backdrop, sheet_of, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/sumimasprint/assets.js"
COVER = ROOT / "public/covers/sumimasprint.png"
PREVIEW = ROOT / "art/preview"

STRIP = (640, 148)  # 160x37 world pixels

# Each level's sheet: the boxes of its eight strips, in reading order down each column.
LEVEL_SHEETS = [
    (
        "19-sumimasprint-tiles-1.png",
        [
            (23, 31, 666, 181),
            (22, 215, 666, 365),
            (22, 400, 666, 548),
            (23, 587, 666, 731),
            (710, 31, 1354, 181),
            (710, 215, 1354, 364),
            (710, 400, 1354, 548),
            (710, 587, 1354, 731),
        ],
    ),
    # Harajuku: the side alley (7) is drawn short, and the finish (8) is the scramble, two strips tall.
    (
        "32-sumimasprint-tiles-2.png",
        [
            (63, 26, 625, 169),
            (63, 204, 625, 358),
            (63, 388, 625, 553),
            (69, 582, 619, 742),
            (751, 26, 1313, 169),
            (751, 204, 1313, 358),
            (751, 388, 1313, 473),
            (757, 507, 1307, 742),
        ],
    ),
    # Shinjuku in the rain.
    (
        "33-sumimasprint-tiles-3.png",
        [
            (63, 26, 625, 169),
            (63, 204, 625, 358),
            (63, 388, 625, 553),
            (69, 582, 619, 742),
            (751, 26, 1313, 169),
            (751, 204, 1313, 358),
            (751, 388, 1313, 553),
            (757, 582, 1307, 742),
        ],
    ),
]


def strips(name: str, boxes: list) -> Image.Image:
    """The level's strips stacked into one tall image, in sheet order, 640x148 each.

    A box much shorter than the rest (Harajuku's side alley) keeps its shape and is topped up with
    the plain strip's top; one twice the height (the scramble) becomes two strips, its lower half
    appended as a ninth.
    """
    sheet = Image.open(ROOT / "art/sheets" / name).convert("RGB")
    cuts = []
    for left, top, right, bottom in boxes:
        # One pixel in from the box edge keeps the grid line out of the strip.
        cuts.append(sheet.crop((left + 1, top + 1, right - 1, bottom - 1)))
    normal = sorted(c.height / c.width for c in cuts)[len(cuts) // 2]
    out, extra = [], []
    for cut in cuts:
        ratio = cut.height / cut.width
        if ratio > normal * 1.4:
            both = cut.resize((STRIP[0], STRIP[1] * 2), Image.Resampling.LANCZOS)
            out.append(both.crop((0, 0, STRIP[0], STRIP[1])))
            extra.append(both.crop((0, STRIP[1], STRIP[0], STRIP[1] * 2)))
        elif ratio < normal * 0.75:
            height = round(STRIP[0] * ratio)
            short = cut.resize((STRIP[0], height), Image.Resampling.LANCZOS)
            strip = out[0].copy() if out else Image.new("RGB", STRIP)
            strip.paste(short, (0, STRIP[1] - height))
            out.append(strip)
        else:
            out.append(cut.resize(STRIP, Image.Resampling.LANCZOS))
    out += extra
    tall = Image.new("RGB", (STRIP[0], STRIP[1] * len(out)))
    for index, strip in enumerate(out):
        tall.paste(strip, (0, index * STRIP[1]))
    return tall


def shinjuku(tall: Image.Image) -> Image.Image:
    """Shinjuku's strips made to join up.

    Drawn one at a time, each strip had its own buildings down the sides, its own patches of neon
    glow cut off at its edges, and buildings either side of the crossing. Here every pavement strip
    gets the same run of buildings (the plain strip's, rolled half a strip so it tiles), the glow
    fades out before the strip's edges, the edges of every strip blend into the same rows of
    pavement or road, and the crossing runs across the whole street like a road should.
    """
    w, h = STRIP
    rows = np.asarray(tall, dtype=float).reshape(-1, h, w, 3).copy()
    plain = rows[0]
    rolled = np.roll(plain, h // 2, axis=0)  # its edges are the plain strip's middle: it tiles
    middle = np.clip(1 - np.abs(np.arange(h) - h / 2) / (h * 0.32), 0, 1)[:, None, None] ** 0.7
    pave = rolled * (1 - middle) + plain * middle  # ...and its own seam, mid-strip, blended away
    # the road: the kerb strip's lower rows and their mirror image, so it tiles and joins that strip
    kerb = rows[3]
    road = np.concatenate([kerb[h // 2 :][::-1], kerb[h // 2 :]])
    left, right = 112, 524  # the buildings' edges
    zebra = (165, 476)
    edge = 24  # rows blended at each end

    def blend(strip, target, top, bottom, x0=0, x1=w):
        y = np.arange(h)
        k = np.zeros(h)
        if top:
            k = np.maximum(k, 1 - y / edge)
        if bottom:
            k = np.maximum(k, 1 - (h - 1 - y) / edge)
        k = np.clip(k, 0, 1)[:, None, None]
        strip[:, x0:x1] = strip[:, x0:x1] * (1 - k) + target[:, x0:x1] * k

    sides = (slice(0, left), slice(right, w))
    rows[0] = pave
    rows[0][:, : left] = rolled[:, : left]
    rows[0][:, right:] = rolled[:, right:]
    for kind in (1, 2, 6):  # tactile, puddle, side alley (its alley stays on the right)
        blend(rows[kind], pave, True, True, left, right)
        for side in sides[:1] if kind == 6 else sides:
            rows[kind][:, side] = rolled[:, side]
    # curb down: pavement in the top rows, then the kerb, then road the whole way across
    blend(rows[3], pave, True, False, left, right)
    for side in sides:
        rows[3][:36, side] = rolled[:36, side]
    # the crossing: road either side of the zebra, blended into the road above and below
    for side in (slice(0, zebra[0]), slice(zebra[1], w)):
        rows[4][:, side] = road[:, side]
    blend(rows[4], road, True, True)
    # curb up: road, the kerb (carried out to the edges), then pavement and buildings
    up = rows[5]
    blend(up, road, True, False)
    for side in sides:
        up[:60, side] = road[:60, side]
        up[78:, side] = rolled[78:, side]
    span = up[60:78, 200:312]
    up[60:78, :left] = np.tile(span, (1, 2, 1))[:, :left]
    up[60:78, right:] = np.tile(span, (1, 2, 1))[:, : w - right]
    blend(up, pave, False, True, left, right)
    blend(rows[7], pave, False, True, left, right)  # the gate's bottom edge
    out = np.clip(rows, 0, 255).astype(np.uint8).reshape(-1, w, 3)
    return Image.fromarray(out, "RGB")


# The candle-lighting cutscene: four panels per runner (wide shot, passing the candle, the wick
# catching, together behind the lit menorah), each about 665x367 in a 2x2 grid.
PANEL_SIZE = (640, 352)
CUTSCENES = {
    "her": ("30-sumimasprint-cutscene-her.png", [(12, 9, 677, 375), (700, 9, 1364, 375), (12, 393, 677, 765), (700, 393, 1364, 765)]),
    "him": ("31-sumimasprint-cutscene-him.png", [(11, 8, 677, 376), (699, 8, 1365, 376), (11, 392, 677, 766), (699, 392, 1365, 766)]),
}


# The two runners together behind the lit menorah: the last panel of Ariel's sheet where he stands
# in for the rabbi, used as the "together" beat after MAZAL TOV whoever is running.
TOGETHER = ("34-sumimasprint-cutscene-together.png", (697, 390, 1379, 771))


def panels(name: str, boxes: list) -> list:
    sheet = Image.open(ROOT / "art/sheets" / name).convert("RGB")
    return [sheet.crop((l + 3, t + 3, r - 3, b - 3)).resize(PANEL_SIZE, Image.Resampling.LANCZOS) for l, t, r, b in boxes]


def cover(tiles: Image.Image, her: Image.Image) -> Image.Image:
    """The crossing with the station at its far end and her heading for it, square, for the shelf."""
    order = [7, 3, 4, 4, 5, 0]
    column = Image.new("RGB", (STRIP[0], STRIP[1] * len(order)))
    for row, index in enumerate(order):
        column.paste(tiles.crop((0, index * STRIP[1], STRIP[0], (index + 1) * STRIP[1])), (0, row * STRIP[1]))
    side = min(column.size)
    square = column.crop(((column.width - side) // 2, 0, (column.width + side) // 2, side))
    square = square.resize((320, 320), Image.Resampling.LANCZOS).convert("RGBA")
    w, h = HER_SIZE[0] * SCALE, HER_SIZE[1] * SCALE
    runner = her.crop((w, 0, 2 * w, h)).resize((w * 2, h * 2), Image.Resampling.NEAREST)
    square.alpha_composite(runner, ((320 - runner.width) // 2, 320 - runner.height - 8))
    return square.convert("RGB")


SCALE = 4


# The grid lines on the sheets are about this many pixels wide: thicker runs of their grey are
# clothes (a blouse, a grandma's hair, a stroller's hood), not backdrop.
LINES = 3


def cutter(name: str):
    """Cuts frames from art/sheets/<name> against its own backdrop (see sheet_backdrop)."""
    sheet = Image.open(ROOT / "art/sheets" / name).convert("RGB")
    colours = sheet_backdrop(sheet)

    def cut(centre, box, world, solo=0.1):
        return frame(sheet, centre, box, (world[0] * SCALE, world[1] * SCALE), solo, 15, colours, LINES)

    return cut


# Her from behind (20x28). Sheet order: running x4, standing x2 / tapping her foot x2, stumbling,
# squeezing between two people (drawn with the people, so unused), dashing, bowing.
HER_SIZE = (20, 28)
HER_X = [140, 361, 573, 790, 1015, 1238]
# Kept frames, in the game's order: run x4, stand, tap x2, stumble, dash, bow.
HER_KEEP = [0, 1, 2, 3, 4, 6, 7, 8, 10, 11]


# Him from behind (sheet 26), laid out like hers: running x4, standing, cheering / tapping his foot
# x2, stumbling, dashing, bowing, waving. Kept in her ten slots.
def him_sheet() -> Image.Image:
    cut = cutter("26-sumimasprint-him.png")
    frames = [cut((x, y), (230, 326), HER_SIZE, 0.05) for y in (200, 578) for x in HER_X]
    # his second row has no squeeze: tap x2, stumble, dash, bow
    return sheet_of([anchored(frames[i]) for i in [0, 1, 2, 3, 4, 6, 7, 8, 9, 10]])


def anchored(image: Image.Image) -> Image.Image:
    """The frame shifted so the feet sit on its bottom row and the body (the band from shoulders
    to hips) is centred, so the frames of a walk don't hop about as they alternate."""
    alpha = np.asarray(image)[..., 3] > 0
    ys, xs = np.nonzero(alpha)
    if not len(ys):
        return image
    top, bottom = ys.min(), ys.max()
    band = (ys >= top + (bottom - top) * 0.2) & (ys <= top + (bottom - top) * 0.55)
    dx = round(image.width / 2 - xs[band].mean())
    dy = image.height - 1 - bottom
    out = Image.new("RGBA", image.size)
    out.paste(image, (dx, dy))
    return out


def her_sheet() -> Image.Image:
    cut = cutter("20-sumimasprint-her.png")
    frames = [cut((x, y), (218, 306), HER_SIZE, 0.05) for y in (218, 582) for x in HER_X]
    return sheet_of([anchored(frames[i]) for i in HER_KEEP])


# The crowd (24x24 cells, feet on the bottom row): sheets 27-29, four people each, one per row.
# Columns: walking away x2, walking towards x2, standing (each their own idle), bumped.
PED_SIZE = (24, 24)
PED_X = [140, 358, 588, 788, 1015, 1245]
CROWD_SHEETS = [
    # salaryman, office worker, grandma with her cart, headphones teen on his phone
    ("27-sumimasprint-crowd-d.png", [103, 292, 482, 665]),
    # schoolgirl, schoolboy, tourist with suitcase (idle: the map), tour guide with her flag
    ("28-sumimasprint-crowd-e.png", [117, 297, 487, 670]),
    # umbrella commuter, mum with a stroller, businessman running late, old man with a cane
    ("29-sumimasprint-crowd-f.png", [105, 295, 478, 665]),
]


# Which column each kind's six frames (away x2, towards x2, idle, bumped) come from. The artist
# drew a few rows in another order; a negative column is that column mirrored.
KIND_COLUMNS = [
    [0, 1, 2, 3, 4, 5],  # salaryman
    [0, 1, 2, 3, 4, 5],  # office worker
    [0, 1, 2, 3, 4, 5],  # grandma
    [0, 1, 2, 3, 4, 5],  # teen on his phone
    [1, -1, 2, 3, 4, 0],  # schoolgirl: front, back, towards x2, waving, back
    [1, -1, 2, 3, 4, 0],  # schoolboy
    [1, -1, 2, 3, 0, 5],  # tourist: the map first
    [1, 5, 2, 3, 4, 0],  # tour guide
    [0, 1, 2, 3, 4, 5],  # umbrella
    [0, 1, 2, 3, 4, 5],  # mum with a stroller
    [0, 1, 2, 3, 4, 5],  # running late
    [0, 1, 2, 3, 4, 5],  # old man with a cane
]


def unlined(image: Image.Image) -> Image.Image:
    """Drops hairlines a drawn pixel can't make, such as a sliver of grid line left on an edge."""
    pixels = np.asarray(image).copy()
    pixels[~opened(pixels[..., 3] > 0, 1)] = 0
    return Image.fromarray(pixels, "RGBA")


def crowd_sheet() -> Image.Image:
    rows = []
    for name, ys in CROWD_SHEETS:
        cut = cutter(name)
        for y in ys:
            rows.append([cut((x, y), (184, 184), PED_SIZE, 0.2) for x in PED_X])
    frames = []
    for row, columns in zip(rows, KIND_COLUMNS):
        for c in columns:
            frames.append(row[c] if c >= 0 else row[-c].transpose(Image.Transpose.FLIP_LEFT_RIGHT))
    return sheet_of([anchored(unlined(f)) for f in frames], 96)


# Everything else, packed into one atlas: name -> (sheet, box on the sheet, world size, options).
# Icons (23), street props (24) and the Chabad mobile (25). The van's frames 1 and 2 (lit sign
# glowing) and the lit menorah are unused: the side view has the table of candles, and the game
# draws its own menorah so it can light it candle by candle. The close-up of him is used when he's
# the runner; "together" gave way to the cutscene panels (30, 31).
ATLAS = {
    "coin": ("23-sumimasprint-icons.png", (96, 140, 228, 288), (10, 11)),
    "onigiri": ("23-sumimasprint-icons.png", (340, 136, 500, 296), (12, 12)),
    "card": ("23-sumimasprint-icons.png", (588, 140, 788, 292), (14, 11)),
    "clock": ("23-sumimasprint-icons.png", (892, 140, 1020, 284), (11, 12)),
    "umbrella": ("23-sumimasprint-icons.png", (1120, 108, 1320, 304), (14, 14)),
    "x2": ("23-sumimasprint-icons.png", (88, 500, 244, 664), (12, 13)),
    "x3": ("23-sumimasprint-icons.png", (352, 500, 508, 664), (12, 13)),
    "x4": ("23-sumimasprint-icons.png", (612, 500, 768, 664), (12, 13)),
    "x5": ("23-sumimasprint-icons.png", (880, 500, 1036, 664), (12, 13)),
    "signal_red": ("24-sumimasprint-props.png", (54, 56, 226, 376), (15, 28)),
    "signal_green": ("24-sumimasprint-props.png", (354, 56, 526, 376), (15, 28)),
    "signal_flash": ("24-sumimasprint-props.png", (710, 56, 882, 376), (15, 28), 0),
    "pole1": ("24-sumimasprint-props.png", (938, 12, 1098, 376), (14, 32)),
    "pole2": ("24-sumimasprint-props.png", (1142, 12, 1310, 376), (15, 32)),
    "vending": ("24-sumimasprint-props.png", (40, 412, 256, 752), (19, 30)),
    "bikes": ("24-sumimasprint-props.png", (272, 492, 696, 752), (38, 23)),
    "works": ("24-sumimasprint-props.png", (696, 500, 1064, 752), (33, 23)),
    "koban": ("24-sumimasprint-props.png", (1064, 396, 1372, 756), (28, 33)),
    "van": ("25-sumimasprint-chabad.png", (900, 20, 1310, 262), (52, 31)),
    "rabbi_wave": ("25-sumimasprint-chabad.png", (80, 300, 280, 500), (24, 24)),
    "rabbi_ask": ("25-sumimasprint-chabad.png", (340, 300, 540, 500), (24, 24)),
    "rabbi_light": ("25-sumimasprint-chabad.png", (600, 300, 800, 500), (24, 24)),
    "rabbi_cheer": ("25-sumimasprint-chabad.png", (855, 290, 1055, 500), (24, 25)),
    "rabbi_sad": ("25-sumimasprint-chabad.png", (1110, 300, 1310, 500), (24, 24)),
    "rabbi_face": ("25-sumimasprint-chabad.png", (76, 536, 224, 740), (36, 50)),
    "his_face": ("25-sumimasprint-chabad.png", (404, 538, 544, 740), (34, 50)),
}


def atlas() -> tuple[Image.Image, dict]:
    """The ATLAS sprites side by side, and where each one is: name -> [x, y, w, h] in its pixels."""
    sheets: dict = {}
    images = {}
    for name, (sheet_name, box, world, *options) in ATLAS.items():
        if sheet_name not in sheets:
            sheet = Image.open(ROOT / "art/sheets" / sheet_name).convert("RGB")
            sheets[sheet_name] = (sheet, sheet_backdrop(sheet))
        sheet, colours = sheets[sheet_name]
        solo = options[0] if options else 0.05
        tolerance = options[1] if len(options) > 1 else 15
        left, top, right, bottom = box
        centre, size = ((left + right) // 2, (top + bottom) // 2), (right - left, bottom - top)
        out = (world[0] * SCALE, world[1] * SCALE)
        images[name] = frame(sheet, centre, size, out, solo, tolerance, colours)
    width = sum(image.width + 4 for image in images.values())
    height = max(image.height for image in images.values())
    packed = Image.new("RGBA", (width, height))
    where = {}
    x = 0
    for name, image in images.items():
        packed.paste(image, (x, 0))
        where[name] = [x, 0, image.width, image.height]
        x += image.width + 4
    alpha = packed.getchannel("A")
    packed = packed.convert("RGB").quantize(128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    packed = packed.convert("RGBA")
    packed.putalpha(alpha)
    return packed, where


def main() -> None:
    levels = [strips(name, boxes) for name, boxes in LEVEL_SHEETS]
    levels[2] = shinjuku(levels[2])
    assets = {f"TILES{index + 1}_IMG": data_uri(image, "JPEG", 82) for index, image in enumerate(levels)}
    her, crowd = her_sheet(), crowd_sheet()
    assets["HER_IMG"] = data_uri(her)
    him = him_sheet()
    assets["HIM_IMG"] = data_uri(him)
    assets["CROWD_IMG"] = data_uri(crowd)
    things, where = atlas()
    assets["ATLAS_IMG"] = data_uri(things)
    assets["ATLAS"] = where
    for who, (name, boxes) in CUTSCENES.items():
        for index, panel in enumerate(panels(name, boxes)):
            assets[f"SCENE_{who.upper()}{index + 1}_IMG"] = data_uri(panel, "JPEG", 80)
    assets["SCENE_TOGETHER_IMG"] = data_uri(panels(TOGETHER[0], [TOGETHER[1]])[0], "JPEG", 80)
    size = write_assets(ASSETS, assets, "tools/build_sumimasprint.py")
    PREVIEW.mkdir(exist_ok=True)
    for index, tiles in enumerate(levels):
        tiles.resize((320, tiles.height // 2), Image.Resampling.LANCZOS).save(PREVIEW / f"sumimasprint-tiles-{index + 1}.png")
    her.save(PREVIEW / "sumimasprint-her.png")
    him.save(PREVIEW / "sumimasprint-him.png")
    crowd.save(PREVIEW / "sumimasprint-crowd.png")
    things.save(PREVIEW / "sumimasprint-atlas.png")
    cover(levels[0], her).save(COVER, optimize=True)
    print("assets", size // 1024, "KB")


if __name__ == "__main__":
    main()
