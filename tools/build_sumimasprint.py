"""Rebuild Sumimasprint's street tiles, her and the crowd from the art sheets into assets.js.

    python3 tools/build_sumimasprint.py

The tile sheet holds eight full-width street strips in two columns of four, each boxed on the
grey grid. Each strip is cut from its box and scaled to 640 pixels wide (the canvas's real width,
4x the 160-pixel world), then the eight are stacked into one tall JPEG, top to bottom in sheet
order: plain, tactile & manhole, drain & leaves, curb down, crossing, curb up, side alley, finish.

Her running sheet (20) and the crowd sheet (22) are cut into 4x frames like the other games'
sprites; the icons, street props and Chabad mobile go into one atlas. Taxis still come from Shibuya Scramble.
"""
from pathlib import Path

from PIL import Image

import numpy as np

from sprites import data_uri, frame, sheet_backdrop, sheet_of, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/sumimasprint/assets.js"
COVER = ROOT / "public/covers/sumimasprint.png"
PREVIEW = ROOT / "art/preview"

STRIP = (640, 148)  # 160x37 world pixels

# The boxes of the eight strips on each level's sheet, in reading order down each column.
BOXES = [
    (23, 31, 666, 181),
    (22, 215, 666, 365),
    (22, 400, 666, 548),
    (23, 587, 666, 731),
    (710, 31, 1354, 181),
    (710, 215, 1354, 364),
    (710, 400, 1354, 548),
    (710, 587, 1354, 731),
]
LEVEL_SHEETS = ["19-sumimasprint-tiles-1.png"]


def strips(name: str) -> Image.Image:
    sheet = Image.open(ROOT / "art/sheets" / name).convert("RGB")
    tall = Image.new("RGB", (STRIP[0], STRIP[1] * len(BOXES)))
    for index, (left, top, right, bottom) in enumerate(BOXES):
        # One pixel in from the box edge keeps the grid line out of the strip.
        cut = sheet.crop((left + 1, top + 1, right - 1, bottom - 1)).resize(STRIP, Image.Resampling.LANCZOS)
        tall.paste(cut, (0, index * STRIP[1]))
    return tall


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


def cutter(name: str):
    """Cuts frames from art/sheets/<name> against its own backdrop (see sheet_backdrop)."""
    sheet = Image.open(ROOT / "art/sheets" / name).convert("RGB")
    colours = sheet_backdrop(sheet)

    def cut(centre, box, world, solo=0.1):
        return frame(sheet, centre, box, (world[0] * SCALE, world[1] * SCALE), solo, 15, colours)

    return cut


# Her from behind (20x28). Sheet order: running x4, standing x2 / tapping her foot x2, stumbling,
# squeezing between two people (drawn with the people, so unused), dashing, bowing.
HER_SIZE = (20, 28)
HER_X = [140, 361, 573, 790, 1015, 1238]
# Kept frames, in the game's order: run x4, stand, tap x2, stumble, dash, bow.
HER_KEEP = [0, 1, 2, 3, 4, 6, 7, 8, 10, 11]


# Him from behind, until his own running sheet is drawn: his back view from the walk sheet (01),
# mirrored on alternate frames for a stride, in her ten slots.
def him_sheet() -> Image.Image:
    cut = cutter("01-walk-casual.jpg")
    back = cut((1015, 205), (218, 306), HER_SIZE, 0.05)
    step = back.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return sheet_of([back, step, back, step, back, back, step, back, step, back])


def her_sheet() -> Image.Image:
    cut = cutter("20-sumimasprint-her.png")
    frames = [cut((x, y), (218, 306), HER_SIZE, 0.05) for y in (218, 582) for x in HER_X]
    return sheet_of([frames[i] for i in HER_KEEP])


# The crowd (24x24 cells, feet on the bottom row). The crowd sheet has, per row: two walking away,
# one walking towards, then whoever the artist put in the last two columns. Each kind gets four
# frames: away x2, towards x2. (A stopped walker shows its first towards frame; a bumped one is
# shaken in the game, with a "!".)
PED_SIZE = (24, 24)
PED_X = [390, 602, 818, 1010, 1240]
PED_Y = [95, 290, 470, 652]


def crowd_sheet() -> Image.Image:
    cut = cutter("22-sumimasprint-crowd-b.png")
    b = [[cut((x, y), (176, 176), PED_SIZE, 0.2) for x in PED_X] for y in PED_Y]
    # The guide's flag pokes above the row: his front frame sits a little higher.
    b[3][2] = cut((PED_X[2], 642), (176, 176), PED_SIZE, 0.2)
    # The bottom row's boxes reach up into the labels of the row above: clear what isn't figure.
    for c, (cols, rows) in enumerate([(56, 10), (56, 10), (62, 14), (96, 10), (96, 10)]):
        b[3][c] = clear_top(b[3][c], cols, rows)

    def mirror(image: Image.Image) -> Image.Image:
        return image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

    kinds = [
        [b[0][0], b[0][1], b[0][2], b[0][4]],  # salaryman
        [b[1][0], b[1][1], b[1][2], b[1][4]],  # phone-zombie
        [b[2][0], b[2][1], b[2][2], mirror(b[2][2])],  # schoolkid
        # grandma with her cart, the tourist and the umbrella only ever walk towards her
        [b[0][3], mirror(b[0][3]), b[0][3], mirror(b[0][3])],
        [b[2][3], b[2][4], b[2][3], b[2][4]],
        [b[3][0], b[3][1], b[3][2], mirror(b[3][2])],  # tour guide with the flag
        [b[3][3], b[3][4], b[3][3], b[3][4]],
    ]
    return sheet_of([f for kind in kinds for f in kind], 64)


# Everything else, packed into one atlas: name -> (sheet, box on the sheet, world size, options).
# Icons (23), street props (24) and the Chabad mobile (25). The van's frames 1 and 2 (lit sign
# glowing) and the lit menorah are unused: the side view has the table of candles, and the game
# draws its own menorah so it can light it candle by candle. The close-up of him and "together"
# (him lighting with the rabbi) are used when he's the runner.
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
    "together": ("25-sumimasprint-chabad.png", (684, 534, 976, 740), (70, 50)),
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


def clear_top(image: Image.Image, columns: int, rows: int) -> Image.Image:
    """Clears the top `rows` of the leftmost `columns` pixels: label text the box caught."""
    pixels = np.asarray(image).copy()
    pixels[:rows, :columns] = 0
    return Image.fromarray(pixels, "RGBA")


def main() -> None:
    levels = [strips(name) for name in LEVEL_SHEETS]
    assets = {f"TILES{index + 1}_IMG": data_uri(image, "JPEG", 82) for index, image in enumerate(levels)}
    her, crowd = her_sheet(), crowd_sheet()
    assets["HER_IMG"] = data_uri(her)
    him = him_sheet()
    assets["HIM_IMG"] = data_uri(him)
    assets["CROWD_IMG"] = data_uri(crowd)
    things, where = atlas()
    assets["ATLAS_IMG"] = data_uri(things)
    assets["ATLAS"] = where
    size = write_assets(ASSETS, assets, "tools/build_sumimasprint.py")
    PREVIEW.mkdir(exist_ok=True)
    levels[0].resize((320, levels[0].height // 2), Image.Resampling.LANCZOS).save(PREVIEW / "sumimasprint-tiles-1.png")
    her.save(PREVIEW / "sumimasprint-her.png")
    him.save(PREVIEW / "sumimasprint-him.png")
    crowd.save(PREVIEW / "sumimasprint-crowd.png")
    things.save(PREVIEW / "sumimasprint-atlas.png")
    cover(levels[0], her).save(COVER, optimize=True)
    print("assets", size // 1024, "KB")


if __name__ == "__main__":
    main()
