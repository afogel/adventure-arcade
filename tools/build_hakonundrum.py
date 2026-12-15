"""Rebuild Hakonundrum's art from the sheets into the game's assets.js.

    python3 tools/build_hakonundrum.py

Sheets 120 (passengers), 121 (hats), 122 (the shinkansen car), 123 (the station), 124 (the seat),
125 (guest stars), 126 (the conductors) and 127 (the cover). Sprites are stored at 4x the game's
160x240 world, the canvas's real resolution, and drawn at world size.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, inked, reached, sheet_backdrop, sheet_of, write_assets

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
    pixels = np.asarray(image).copy()
    rgb = pixels[..., :3].astype(int)
    clear = pixels[..., 3] == 0
    pick = test(rgb) & ~clear
    seed = np.zeros_like(clear)
    seed[0], seed[-1], seed[:, 0], seed[:, -1] = clear[0], clear[-1], clear[:, 0], clear[:, -1]
    gone = reached(seed, clear | pick) & pick
    pixels[gone] = 0
    return Image.fromarray(pixels, "RGBA")


def flooded(sheet: Image.Image, box: tuple[int, int, int, int], tolerance: int, colours: np.ndarray) -> Image.Image:
    """Like cutout(), but only the backdrop that touches the box's border goes: a white headrest
    or a pale floor, enclosed by the artwork's outline, stays."""
    rgb = np.asarray(sheet.crop(box)).astype(int)
    near = np.abs(rgb[:, :, None, :] - np.asarray(colours, int)[None, None]).max(axis=-1).min(axis=-1) < tolerance
    edge = np.zeros_like(near)
    edge[0], edge[-1], edge[:, 0], edge[:, -1] = True, True, True, True
    outside = reached(edge & near, near)
    return Image.fromarray(np.dstack([rgb, np.where(outside, 0, 255)]).astype("uint8"), "RGBA")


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
        # the guest sheet sat everyone in a grey-blue chair; ours sit in the game's own seats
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

# ---- seats: plain, green, red and gold glow, in a row of four.
seat_sheet = load("124-hakonundrum-seat.jpg")
SEAT = (24, 28)  # world px, with room for the glow
seat_backdrop = sheet_backdrop(seat_sheet, 30)
seat_cuts = []
for col in range(4):
    w = seat_sheet.width // 4
    box = (col * w + 30, 380, (col + 1) * w - 30, 1150)
    seat_cuts.append(despeckled(flooded(seat_sheet, box, 22, seat_backdrop)))
# one crop for all four, the size of the widest glow, so they line up
boxes = [cut.getbbox() for cut in seat_cuts]
crop = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
seat_frames = [
    cut.crop(crop).resize((SEAT[0] * SCALE, SEAT[1] * SCALE), Image.Resampling.LANCZOS) for cut in seat_cuts
]

# ---- the lead car from above, roof off, nose up. The sheet's car is far longer than the screen:
# the nose and the bulkhead behind it are squashed, and the cabin keeps only its back end.
car_sheet = load("122-hakonundrum-car.jpg")
# only the backdrop that touches the sheet's border goes: the cabin floor is nearly the same grey
backdrop_grey = np.median(np.asarray(car_sheet)[:100, :100].reshape(-1, 3), axis=0)[None]
car = flooded(car_sheet, (0, 0, car_sheet.width, car_sheet.height), 14, backdrop_grey)
left, top, right, bottom = car.getbbox()
CAR_W = 136  # world px
per_world = (right - left) / CAR_W  # sheet px per world px
BULKHEAD = 716  # sheet row of the wall between the nose and the cabin
LEDGE = 2212  # sheet row where the cabin floor ends at the back wall
FLOOR = 884  # sheet row where the bulkhead's panel and door end and the open floor starts
NOSE_H, BULKHEAD_H, FLOOR_H, END_H = 32, 14, 108, 7  # world px: nose and bulkhead are squashed
floor_rows = round(FLOOR_H * per_world)


def stretch(piece: Image.Image, world_h: int) -> Image.Image:
    return piece.resize((CAR_W * SCALE, world_h * SCALE), Image.Resampling.LANCZOS)


car_out = Image.new("RGBA", (CAR_W * SCALE, (NOSE_H + BULKHEAD_H + FLOOR_H + END_H) * SCALE))
car_out.paste(stretch(car.crop((left, top, right, BULKHEAD)), NOSE_H), (0, 0))
car_out.paste(stretch(car.crop((left, BULKHEAD, right, FLOOR)), BULKHEAD_H), (0, NOSE_H * SCALE))
car_out.paste(stretch(car.crop((left, LEDGE - floor_rows, right, LEDGE)), FLOOR_H), (0, (NOSE_H + BULKHEAD_H) * SCALE))
car_out.paste(
    stretch(car.crop((left, LEDGE, right, LEDGE + round(END_H * per_world))), END_H),
    (0, (NOSE_H + BULKHEAD_H + FLOOR_H) * SCALE),
)
pixels = np.asarray(car_out).copy()
pixels[..., 3] = np.where(pixels[..., 3] > 140, 255, 0)
pixels[pixels[..., 3] == 0] = 0
car_out = Image.fromarray(pixels, "RGBA")
car_layout = {"w": CAR_W, "h": NOSE_H + BULKHEAD_H + FLOOR_H + END_H, "floorTop": NOSE_H + BULKHEAD_H}

# ---- the station: the platform's edge moved to world y 157, where the game has it.
station = load("123-hakonundrum-station.jpg")
EDGE_SHEET = 1670  # sheet row of the platform's edge
EDGE_WORLD = 157
track = station.crop((0, 0, station.width, EDGE_SHEET)).resize(
    (160 * SCALE, EDGE_WORLD * SCALE), Image.Resampling.LANCZOS
)
platform = station.crop((0, EDGE_SHEET, station.width, station.height)).resize(
    (160 * SCALE, (240 - EDGE_WORLD) * SCALE), Image.Resampling.LANCZOS
)
background = Image.new("RGB", (160 * SCALE, 240 * SCALE))
background.paste(track, (0, 0))
background.paste(platform, (0, EDGE_WORLD * SCALE))

# ---- the conductors (the two of you, in uniform): cheering and glum, for the departure report.
conductors = load("126-hakonundrum-conductors.jpg")
CONDUCTORS = (52, 40)
conductor_frames = []
for col in range(2):
    w = conductors.width // 2
    box = (col * w + 100, 340, (col + 1) * w - 100, 1240)
    cut = despeckled(cutout(conductors, box, 16, sheet_backdrop(conductors, 30)))
    cut = cut.crop(cut.getbbox())
    # keep the aspect: fit inside CONDUCTORS, feet on the bottom edge
    k = min(CONDUCTORS[0] / cut.width, CONDUCTORS[1] / cut.height) * SCALE
    fitted = hard(cut, (round(cut.width * k), round(cut.height * k)))
    canvas = Image.new("RGBA", (CONDUCTORS[0] * SCALE, CONDUCTORS[1] * SCALE))
    canvas.paste(fitted, ((canvas.width - fitted.width) // 2, canvas.height - fitted.height))
    conductor_frames.append(canvas)

# ---- cover
cover = load("127-hakonundrum-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
cover.save(ROOT / "public/covers/hakonundrum.png", optimize=True)

people = sheet_of(person_frames, 64)
guest_sheet = sheet_of(guest_frames, 64)
hats = sheet_of(hat_frames, 32)
seats = sheet_of(seat_frames, 64)
car_sprite = sheet_of([car_out], 64)
conductor_sheet = sheet_of(conductor_frames, 64)

size = write_assets(
    ASSETS,
    {
        "PEOPLE_IMG": data_uri(people),
        "GUESTS_IMG": data_uri(guest_sheet),
        "HATS_IMG": data_uri(hats),
        "SEATS_IMG": data_uri(seats),
        "CAR_IMG": data_uri(car_sprite),
        "STATION_IMG": data_uri(background, "JPEG", 82),
        "CONDUCTORS_IMG": data_uri(conductor_sheet),
        "HAT_ANCHORS": hat_anchors,
        "CAR_LAYOUT": car_layout,
    },
    "tools/build_hakonundrum.py",
)

preview = ROOT / "art/preview"
preview.mkdir(exist_ok=True)
people.save(preview / "hakonundrum-people.png")
guest_sheet.save(preview / "hakonundrum-guests.png")
hats.save(preview / "hakonundrum-hats.png")
seats.save(preview / "hakonundrum-seats.png")
car_out.save(preview / "hakonundrum-car.png")
conductor_sheet.save(preview / "hakonundrum-conductors.png")
print("anchors", hat_anchors, "car", car_layout, "assets", size // 1024, "KB")
