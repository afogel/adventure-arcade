"""Rebuild Sumimasprint's street tiles from the art sheets into the game's assets.js.

    python3 tools/build_sumimasprint.py

The tile sheet holds eight full-width street strips in two columns of four, each boxed on the
grey grid. Each strip is cut from its box and scaled to 640 pixels wide (the canvas's real width,
4x the 160-pixel world), then the eight are stacked into one tall JPEG, top to bottom in sheet
order: plain, tactile & manhole, drain & leaves, curb down, crossing, curb up, side alley, finish.

Until her running sheet and the crowd sheets arrive, the game borrows Shibuya Scramble's walkers.
"""
from pathlib import Path

from PIL import Image

from sprites import data_uri, write_assets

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


def cover(tiles: Image.Image) -> Image.Image:
    """The crossing with the station at its far end, square, for the library shelf."""
    order = [7, 3, 4, 4, 5, 0]
    column = Image.new("RGB", (STRIP[0], STRIP[1] * len(order)))
    for row, index in enumerate(order):
        column.paste(tiles.crop((0, index * STRIP[1], STRIP[0], (index + 1) * STRIP[1])), (0, row * STRIP[1]))
    side = min(column.size)
    square = column.crop(((column.width - side) // 2, 0, (column.width + side) // 2, side))
    return square.resize((320, 320), Image.Resampling.LANCZOS)


def main() -> None:
    levels = [strips(name) for name in LEVEL_SHEETS]
    assets = {f"TILES{index + 1}_IMG": data_uri(image, "JPEG", 82) for index, image in enumerate(levels)}
    size = write_assets(ASSETS, assets, "tools/build_sumimasprint.py")
    PREVIEW.mkdir(exist_ok=True)
    levels[0].resize((320, levels[0].height // 2), Image.Resampling.LANCZOS).save(PREVIEW / "sumimasprint-tiles-1.png")
    cover(levels[0]).save(COVER, optimize=True)
    print("assets", size // 1024, "KB")


if __name__ == "__main__":
    main()
