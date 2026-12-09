"""Rebuild Hakonundrum's art from the sheets into the game's assets.js.

    python3 tools/build_hakonundrum.py

Sheets 120-127: passengers, hats, the ship, the lake and pier, the seat, the guest stars, the
captains and the cover. Sprites are stored at 4x the game's 160x240 world, the canvas's real
resolution, and drawn at world size.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, inked, sheet_backdrop, sheet_of, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/hakonundrum/assets.js"
SCALE = 4


def load(name: str) -> Image.Image:
    return Image.open(SHEETS / name).convert("RGB")


def hard(image: Image.Image, out: tuple[int, int]) -> Image.Image:
    """Scaled to `out` with hard-edged alpha and an ink outline, like sprites.frame()."""
    cut = image.resize(out, Image.Resampling.LANCZOS)
    pixels = np.asarray(cut).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 140, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return inked(Image.fromarray(pixels, "RGBA"))


def without(image: Image.Image, test) -> Image.Image:
    """`image` with the opaque pixels that `test(rgb)` picks, and are connected to the border
    through such pixels or transparency, made transparent: a chair back behind a figure."""
    from sprites import reached

    pixels = np.asarray(image).copy()
    rgb = pixels[..., :3].astype(int)
    clear = pixels[..., 3] == 0
    pick = test(rgb) & ~clear
    seed = np.zeros_like(clear)
    seed[0], seed[-1], seed[:, 0], seed[:, -1] = clear[0], clear[-1], clear[:, 0], clear[:, -1]
    gone = reached(seed, clear | pick) & pick
    pixels[gone] = 0
    return Image.fromarray(pixels, "RGBA")


# ---- passengers: 4 kinds x 3 faces (happy, waiting, grumpy) on a 4 x 3 grid of 680x510 cells.
# Every cell is cut with the same box, so the kid stays smaller than the adults.
PERSON = (18, 20)  # world px
CELL_W, CELL_H = 680, 510
BOX_W, BOX_H = 400, 444


def person(
    sheet: Image.Image, col: int, row: int, colours: np.ndarray, chair: bool = False, tolerance: int = 18
) -> Image.Image:
    cx = col * CELL_W + CELL_W // 2
    bottom = (row + 1) * CELL_H - 8
    box = (cx - BOX_W // 2, bottom - BOX_H, cx + BOX_W // 2, bottom)
    cut = despeckled(cutout(sheet, box, tolerance, colours))
    if chair:
        # the guest sheet sat everyone in a grey-blue chair; ours have their own red seats
        def slate(rgb: np.ndarray) -> np.ndarray:
            r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
            balanced = np.abs(g - (r + b) / 2) < 10
            return (b > r + 8) & balanced & (r > 35) & (r < 190) & (b - r < 36)

        cut = despeckled(without(cut, slate))
    return hard(cut, (PERSON[0] * SCALE, PERSON[1] * SCALE))


passengers = load("120-hakonundrum-passengers.jpg")
backdrop = sheet_backdrop(passengers, 30)
# frames in the order main.ts reads them: kind by kind, each happy / waiting / grumpy
KINDS = ["tourist", "local", "kid", "granny"]
# the granny's silver hair is nearly the backdrop's grey: cut her with a tighter tolerance
person_frames = [
    person(passengers, col, row, backdrop, tolerance=6 if col == 3 else 18) for col in range(4) for row in range(3)
]

guests = load("125-hakonundrum-guests.jpg")
GUESTS = ["him", "her", "rabbi", "hiro"]
guest_frames = [
    # the rabbi's white shirt runs off the bottom of the cut: a tighter tolerance keeps it solid
    person(guests, col, row, sheet_backdrop(guests, 30), chair=True, tolerance=6 if col == 2 else 18)
    for col in range(4)
    for row in range(3)
]


def head(frame: Image.Image) -> list[float]:
    """Where a hat sits on this passenger, in world px of the sprite: [centre x, top, width]."""
    solid = np.asarray(frame)[..., 3] > 0
    rows = np.nonzero(solid.any(axis=1))[0]
    widths = solid.sum(axis=1)
    top = int(rows[0])
    # the head's widest row in its top third (shoulders come lower)
    span = widths[top : top + solid.shape[0] // 3]
    widest = int(span.max())
    # the hat sits where the head reaches 70% of that width: below a bun or a cowlick
    crown = top + int(np.argmax(span >= widest * 0.7))
    row = int(np.argmax(span)) + top
    xs = np.nonzero(solid[row])[0]
    return [round(float(xs[0] + xs[-1] + 1) / 2 / SCALE, 2), round(crown / SCALE, 2), round(widest / SCALE, 2)]


hat_anchors = {kind: head(person_frames[i * 3 + 1]) for i, kind in enumerate(KINDS)}

# ---- hats: a row of bucket hats and a row of caps, red / blue / yellow, on 3 x 2 cells.
hats_sheet = load("121-hakonundrum-hats.jpg")
HAT = (14, 10)
hat_frames = []
for row in range(2):
    for col in range(3):
        w, h = hats_sheet.width // 3, hats_sheet.height // 2
        box = (col * w + 20, row * h + 20, (col + 1) * w - 20, (row + 1) * h - 20)
        cut = despeckled(cutout(hats_sheet, box, 18, sheet_backdrop(hats_sheet, 30)))
        cut = cut.crop(cut.getbbox())
        hat_frames.append(hard(cut, (HAT[0] * SCALE, HAT[1] * SCALE)))

# ---- seats: plain, green, red and gold glow, on the middle row of a 4 x 3 grid.
seat_sheet = load("124-hakonundrum-seat.jpg")
SEAT = (24, 28)  # world px, with room for the glow
seat_frames = []
seat_backdrop = sheet_backdrop(seat_sheet, 30)
for col in range(4):
    w = seat_sheet.width // 4
    box = (col * w + 30, 400, (col + 1) * w - 30, 1130)
    cut = despeckled(cutout(seat_sheet, box, 14, seat_backdrop))
    seat_frames.append(cut)
# one crop for all four so they line up
left = min(f.getbbox()[0] for f in seat_frames)
top = min(f.getbbox()[1] for f in seat_frames)
right = max(f.getbbox()[2] for f in seat_frames)
bottom = max(f.getbbox()[3] for f in seat_frames)
seat_frames = [f.crop((left, top, right, bottom)) for f in seat_frames]
seat_frames = [
    f.resize((SEAT[0] * SCALE, SEAT[1] * SCALE), Image.Resampling.LANCZOS) for f in seat_frames
]
# the glow is soft on purpose: keep its alpha, but give the chair itself hard edges
seat_sheet_out = sheet_of(seat_frames, 64)

# ---- the ship, seen from above, bow up. 140 world px wide.
ship_sheet = load("122-hakonundrum-ship.jpg")
ship = despeckled(cutout(ship_sheet, (0, 0, ship_sheet.width, ship_sheet.height), 16, sheet_backdrop(ship_sheet, 30)))
bbox = ship.getbbox()
ship = ship.crop(bbox)
SHIP_W = 140
ship_h = round(ship.height * SHIP_W / ship.width)
ship = hard(ship, (SHIP_W * SCALE, ship_h * SCALE))
ship_q = sheet_of([ship], 64)
# where the deck is, for the seat layout: the sheet row of the deck's first full-width plank
deck_top_sheet = 1000
ship_layout = {
    "w": SHIP_W,
    "h": ship_h,
    # world y of that row, measured from the bow tip
    "deckTop": round((deck_top_sheet - bbox[1]) * SHIP_W / (bbox[2] - bbox[0]), 2),
}

# ---- the lake and the pier: the pier's top edge moved to world y 157, where the game has it.
lake = load("123-hakonundrum-lake.jpg")
PIER_SHEET = 1785  # sheet row of the pier's top edge
PIER_WORLD = 157
water = lake.crop((0, 0, lake.width, PIER_SHEET)).resize((160 * SCALE, PIER_WORLD * SCALE), Image.Resampling.LANCZOS)
pier = lake.crop((0, PIER_SHEET, lake.width, lake.height)).resize(
    (160 * SCALE, (240 - PIER_WORLD) * SCALE), Image.Resampling.LANCZOS
)
background = Image.new("RGB", (160 * SCALE, 240 * SCALE))
background.paste(water, (0, 0))
background.paste(pier, (0, PIER_WORLD * SCALE))

# ---- the captains (the two of you, in pirate gear): cheering and glum, for the voyage report.
captains = load("126-hakonundrum-captains.jpg")
CAPTAINS = (44, 34)
captain_frames = []
for col in range(2):
    w, h = captains.width // 4, captains.height // 2
    box = (col * w + 30, h + 40, (col + 1) * w - 30, captains.height - 40)
    cut = despeckled(cutout(captains, box, 16, sheet_backdrop(captains, 30)))
    cut = cut.crop(cut.getbbox())
    # keep the aspect: fit inside CAPTAINS
    k = min(CAPTAINS[0] / cut.width, CAPTAINS[1] / cut.height) * SCALE
    fitted = hard(cut, (round(cut.width * k), round(cut.height * k)))
    canvas = Image.new("RGBA", (CAPTAINS[0] * SCALE, CAPTAINS[1] * SCALE))
    canvas.paste(fitted, ((canvas.width - fitted.width) // 2, canvas.height - fitted.height))
    captain_frames.append(canvas)

# ---- cover
cover = load("127-hakonundrum-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
cover.save(ROOT / "public/covers/hakonundrum.png", optimize=True)

people = sheet_of(person_frames, 64)
guest_sheet = sheet_of(guest_frames, 64)
hats = sheet_of(hat_frames, 32)
captain_sheet = sheet_of(captain_frames, 64)

size = write_assets(
    ASSETS,
    {
        "PEOPLE_IMG": data_uri(people),
        "GUESTS_IMG": data_uri(guest_sheet),
        "HATS_IMG": data_uri(hats),
        "SEATS_IMG": data_uri(seat_sheet_out),
        "SHIP_IMG": data_uri(ship_q),
        "LAKE_IMG": data_uri(background, "JPEG", 82),
        "CAPTAINS_IMG": data_uri(captain_sheet),
        "HAT_ANCHORS": hat_anchors,
        "SHIP_LAYOUT": ship_layout,
    },
    "tools/build_hakonundrum.py",
)

preview = ROOT / "art/preview"
preview.mkdir(exist_ok=True)
people.save(preview / "hakonundrum-people.png")
guest_sheet.save(preview / "hakonundrum-guests.png")
hats.save(preview / "hakonundrum-hats.png")
seat_sheet_out.save(preview / "hakonundrum-seats.png")
captain_sheet.save(preview / "hakonundrum-captains.png")
print("anchors", hat_anchors, "ship", ship_layout, "assets", size // 1024, "KB")
