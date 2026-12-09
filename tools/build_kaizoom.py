"""Rebuild Kaizoom's sprites and backgrounds from art/sheets/100-108 into the game's assets.js.

    python3 tools/build_kaizoom.py

Everything is stored at 4x the game's 160x240 world (the canvas's real resolution), so a sprite
drawn at w x h world pixels is 4w x 4h image pixels.

Sheets: 100 passengers (8 hat colours: standing, seated, camera standing, camera seated),
101 the captains, 102 the ship from above, 103 deck pieces, 104 the pier and lake,
105 the race lake (tiles top to bottom), 106 race sprites, 107 the rabbi and the photobomber,
108 the cover.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import INK, cutout, data_uri, despeckled, largest, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/kaizoom/assets.js"
PREVIEW = ROOT / "art/preview"
X = 4  # image pixels per world pixel


def sheet(name: str) -> Image.Image:
    return Image.open(SHEETS / name).convert("RGB")


def hard(image: Image.Image) -> Image.Image:
    """Alpha is on or off, and the outermost pixel is redrawn in ink (see sprites.inked)."""
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 140, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    solid = pixels[..., 3] > 0
    inner = solid.copy()
    inner[1:] &= solid[:-1]
    inner[:-1] &= solid[1:]
    inner[:, 1:] &= solid[:, :-1]
    inner[:, :-1] &= solid[:, 1:]
    pixels[solid & ~inner] = (*INK, 255)
    return Image.fromarray(pixels, "RGBA")


def piece(
    source: Image.Image,
    box: tuple[int, int, int, int],
    cell: tuple[int, int],
    tolerance: int = 18,
    solo: float = 0.2,
    anchor: str = "bottom",
) -> Image.Image:
    """The artwork in `box`, its backdrop removed, fitted into a `cell` (world px) image.

    It keeps its proportions and sits centred, on the cell's bottom edge (`anchor` "bottom",
    for figures standing on a baseline) or in its middle ("middle").
    """
    cut = cutout(source, box, tolerance)
    cut = despeckled(cut)
    if solo:
        cut = largest(cut, solo)
    bbox = cut.getbbox()
    if bbox:
        cut = cut.crop(bbox)
    width, height = cell[0] * X, cell[1] * X
    scale = min(width / cut.width, height / cut.height)
    size = (max(1, round(cut.width * scale)), max(1, round(cut.height * scale)))
    cut = hard(cut.resize(size, Image.Resampling.LANCZOS))
    out = Image.new("RGBA", (width, height))
    top = height - size[1] if anchor == "bottom" else (height - size[1]) // 2
    out.paste(cut, ((width - size[0]) // 2, top))
    return out


def strip(frames: list[Image.Image], colours: int = 96) -> Image.Image:
    """Frames side by side, on a small palette so the PNG stays small."""
    width, height = frames[0].size
    out = Image.new("RGBA", (width * len(frames), height))
    for index, image in enumerate(frames):
        out.paste(image, (index * width, 0))
    alpha = out.getchannel("A")
    reduced = out.convert("RGB").quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    result = reduced.convert("RGBA")
    result.putalpha(alpha)
    return result


def grid_box(col: int, row: int, left: float, top: float, width: float, height: float, inset: int = 10):
    x0 = round(left + col * width) + inset
    y0 = round(top + row * height) + inset
    return (x0, y0, round(left + (col + 1) * width) - inset, round(top + (row + 1) * height) - inset)


# ---------- people: 12x14 standing, 13x13 seated ----------
PERSON = (12, 14)
SITTER = (13, 13)

passengers = sheet("100-kaizoom-passengers.jpg")
# an 8x4 grid: x 71..2649, rows at y 116, 442, 766, 1104, 1444
ROWS = [116, 442, 766, 1104, 1444]
COL_W = (2649 - 71) / 8


def passenger(col: int, row: int, cell: tuple[int, int]) -> Image.Image:
    box = (round(71 + col * COL_W) + 10, ROWS[row] + 10, round(71 + (col + 1) * COL_W) - 10, ROWS[row + 1] - 10)
    return piece(passengers, box, cell)


cameos = sheet("107-kaizoom-cameos.jpg")


def cameo(col: int, row: int, cell: tuple[int, int]) -> Image.Image:
    return piece(cameos, grid_box(col, row, 0, 0, 680, 765), cell)


# standing: 8 tourists, 8 camera tourists, the rabbi, the photobomber
standing = [passenger(c, 0, PERSON) for c in range(8)]
standing += [passenger(c, 2, PERSON) for c in range(8)]
standing += [cameo(0, 0, PERSON), cameo(0, 1, PERSON)]
# seated, seen from above on their bench: the same order
seated = [passenger(c, 1, SITTER) for c in range(8)]
seated += [passenger(c, 3, SITTER) for c in range(8)]
seated += [cameo(1, 0, SITTER), cameo(1, 1, SITTER)]
people = strip(standing)
sitters = strip(seated)

# ---------- the captains ----------
captains = sheet("101-kaizoom-captains.jpg")
PAIR = (40, 30)
pairs = strip(
    [
        piece(captains, grid_box(0, 1, 0, 0, 680, 765), PAIR),  # both cheering
        piece(captains, grid_box(1, 1, 0, 0, 680, 765), PAIR),  # both sad
    ]
)
CAPTAIN = (16, 18)
shouter = strip([piece(captains, grid_box(2, 1, 0, 0, 680, 765), CAPTAIN, solo=0.05)])

# ---------- the ship from above, and the deck pieces ----------
SHIP = (84, 132)
ship_sheet = sheet("102-kaizoom-ship.jpg")
# its deck planks cover enough of the sheet to be mistaken for backdrop: name the grey instead
ship_cut = despeckled(cutout(ship_sheet, (300, 60, 1364, 2440), 18, sheet_backdrop(ship_sheet)))
ship_cut = ship_cut.crop(ship_cut.getbbox())
ship = hard(ship_cut.resize((SHIP[0] * X, SHIP[1] * X), Image.Resampling.LANCZOS))

deck = sheet("103-kaizoom-deck-pieces.jpg")


def deck_piece(col: int, row: int, cell: tuple[int, int], anchor: str = "middle") -> Image.Image:
    return piece(deck, grid_box(col, row, 0, 238, 544, 540), cell, anchor=anchor, solo=0.05)


SEAT = (12, 10)
seats = strip([deck_piece(0, 0, SEAT), deck_piece(2, 0, SEAT), deck_piece(3, 0, (11, 11))])
BENCH = (24, 14)
benches = strip([deck_piece(2, 1, BENCH), deck_piece(3, 1, BENCH)])
PLANK = (12, 14)
plank = strip([deck_piece(0, 1, PLANK)])
RING = (12, 12)
ring = strip([deck_piece(4, 1, RING)])

# ---------- race sprites ----------
race = sheet("106-kaizoom-race.jpg")


def race_piece(col: int, row: int, cell: tuple[int, int], solo: float = 0.2) -> Image.Image:
    return piece(race, grid_box(col, row, 0, 0, 544, 765), cell, anchor="middle", solo=solo)


RACER = (24, 44)
racers = strip([race_piece(0, 0, RACER, 0.02), race_piece(1, 0, RACER, 0.02), race_piece(2, 0, RACER, 0.02)])
THING = (24, 20)
things = strip(
    [
        race_piece(3, 0, THING, 0.05),  # rock
        race_piece(4, 0, THING, 0.05),  # buoy
        race_piece(0, 1, THING, 0.05),  # swan facing left
        race_piece(1, 1, THING, 0.05),  # swan facing right
        race_piece(2, 1, THING, 0.02),  # gust
    ]
)
TORII = (32, 28)
torii = strip([race_piece(3, 1, TORII, 0.05)])
rope_cut = despeckled(cutout(race, (2176, 1100, 2720, 1260), 18))
rope_cut = rope_cut.crop(rope_cut.getbbox())
ROPE_W = 40
rope = hard(rope_cut.resize((ROPE_W * X, max(4, round(rope_cut.height * ROPE_W * X / rope_cut.width))), Image.Resampling.LANCZOS))

# ---------- backgrounds ----------
W, H = 160 * X, 240 * X
PIER_Y = 164  # world y of the pier's front edge in the game

pier_sheet = sheet("104-kaizoom-pier.jpg")
# The pier's front edge is at y 1290 of 2496 in the art. The game wants more lake and a shorter
# pier, so the lake (and the mountains) are stretched a little down to the game's pier line and
# the pier squeezed into the rest.
EDGE = 1290
lake_part = pier_sheet.crop((0, 0, pier_sheet.width, EDGE)).resize((W, PIER_Y * X), Image.Resampling.LANCZOS)
pier_part = pier_sheet.crop((0, EDGE - 70, pier_sheet.width, pier_sheet.height)).resize(
    (W, H - PIER_Y * X + 28), Image.Resampling.LANCZOS
)
board = Image.new("RGB", (W, H))
board.paste(lake_part, (0, 0))
board.paste(pier_part, (0, PIER_Y * X - 28))

lake = sheet("105-kaizoom-lake.jpg").resize((W, H), Image.Resampling.LANCZOS)
# make the bottom row run into the top one so it tiles without a seam
lake_px = np.asarray(lake).astype(float)
blend = 24
for i in range(blend):
    t = (i + 1) / (blend + 1)
    lake_px[H - blend + i] = lake_px[H - blend + i] * (1 - t) + lake_px[i] * t
lake = Image.fromarray(lake_px.astype(np.uint8), "RGB")


def water_edges(image: Image.Image) -> list[list[int]]:
    """For each world row of the lake picture, the left and right edge of its water (world px)."""
    pixels = np.asarray(image).astype(int)
    edges = []
    for y in range(240):
        row = pixels[y * X + X // 2]
        water = (row[:, 2] > row[:, 0] + 50) & (row[:, 2] > row[:, 1])
        best, start, run = (0, 0), None, (0, 0)
        for x, wet in enumerate(list(water) + [False]):
            if wet and start is None:
                start = x
            elif not wet and start is not None:
                if x - start > best[1] - best[0]:
                    best = (start, x)
                start = None
        edges.append([best[0] // X, best[1] // X])
    return edges


edges = water_edges(lake)

cover_sheet = sheet("108-kaizoom-cover.jpg")
cover = cover_sheet.resize((320, 320), Image.Resampling.LANCZOS)
cover.save(ROOT / "public/covers/kaizoom.png", optimize=True)
title = cover_sheet.resize((W, W), Image.Resampling.LANCZOS)

size = write_assets(
    ASSETS,
    {
        "PEOPLE_IMG": data_uri(people),
        "SITTERS_IMG": data_uri(sitters),
        "PAIRS_IMG": data_uri(pairs),
        "SHOUTER_IMG": data_uri(shouter),
        "SHIP_IMG": data_uri(strip([ship], 64)),
        "SEATS_IMG": data_uri(seats),
        "BENCHES_IMG": data_uri(benches),
        "PLANK_IMG": data_uri(plank),
        "RING_IMG": data_uri(ring),
        "RACERS_IMG": data_uri(racers),
        "THINGS_IMG": data_uri(things),
        "TORII_IMG": data_uri(torii),
        "ROPE_IMG": data_uri(strip([rope], 16)),
        "BOARD_IMG": data_uri(board, "JPEG", 82),
        "LAKE_IMG": data_uri(lake, "JPEG", 82),
        "TITLE_IMG": data_uri(title, "JPEG", 80),
        "LAKE_EDGES": edges,
    },
    "tools/build_kaizoom.py",
)

PREVIEW.mkdir(exist_ok=True)
for name, image in {
    "people": people,
    "sitters": sitters,
    "pairs": pairs,
    "seats": seats,
    "benches": benches,
    "racers": racers,
    "things": things,
    "ship": ship,
}.items():
    image.save(PREVIEW / f"kaizoom-{name}.png")
print("assets", size // 1024, "KB")
