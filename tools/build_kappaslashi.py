"""Rebuild Kappaslashi's images from the art sheets and embed them in the game.

    python3 tools/build_kappaslashi.py

Sheets 60-71. The things you cut are cut out of the objects sheet, and each one's outline is
traced from its silhouette, so the game cuts the picture exactly where its edge is. The knives
come off the knife sheet with where the blade starts (the heel) and where the edge runs, so the
game can lay the edge along your swipe. The street, the shop and the cutting board are cropped
to the game's 2:3 screen; the shopkeepers are cut out to stand behind the empty shop's counter.
Writes previews to art/preview/kappaslashi-*.png, the cover to public/covers/kappaslashi.png and
the images, as data URIs, to src/games/kappaslashi/assets.js (imported by the game's main.js).
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, largest, reached, regions, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/kappaslashi/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/kappaslashi.png"


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


def trimmed(image: Image.Image) -> Image.Image:
    return image.crop(image.getchannel("A").getbbox())


def hard(image: Image.Image) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 140, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA")


def cut(sheet: Image.Image, box, share: float = 0.2) -> Image.Image:
    return trimmed(largest(despeckled(cutout(sheet, box, tolerance=18)), share))


def inside_outline(sheet: Image.Image, box, dark: int = 140, grow: int = 2) -> Image.Image:
    """The region `box` with everything outside the artwork's dark outline made transparent.

    For pale artwork (steel blades, styrofoam) whose colours are too close to the grey grid for
    cutout(): the fill from the edges runs through anything lighter than `dark` and stops at the
    outline, so the inside stays whole whatever its colour.
    """
    rgb = np.asarray(sheet.crop(box))
    walls = rgb.max(axis=-1) <= dark
    ink = walls.copy()
    for _ in range(grow):  # close the hairline gaps JPEG leaves in the outline
        g = walls.copy()
        g[1:] |= walls[:-1]
        g[:-1] |= walls[1:]
        g[:, 1:] |= walls[:, :-1]
        g[:, :-1] |= walls[:, 1:]
        walls = g
    light = ~walls
    outside = reached(np.zeros_like(light) | edge_seed(light), light)
    solid = ~outside
    labels, sizes = regions(solid)
    sizes[0] = 0
    keep = labels == int(np.argmax(sizes))
    keep |= ~reached(edge_seed(~keep), ~keep)  # fill holes: whatever the outline encloses
    for _ in range(grow):  # peel the backdrop the closing step wrapped round the outline
        gone = ~keep
        rim = np.zeros_like(keep)
        rim[1:] |= gone[:-1]
        rim[:-1] |= gone[1:]
        rim[:, 1:] |= gone[:, :-1]
        rim[:, :-1] |= gone[:, 1:]
        keep &= ~(rim & ~ink)
    rgba = np.dstack([rgb, np.where(keep, 255, 0).astype(np.uint8)])
    return trimmed(Image.fromarray(rgba, "RGBA"))


def edge_seed(light: np.ndarray) -> np.ndarray:
    seed = np.zeros_like(light)
    seed[0], seed[-1], seed[:, 0], seed[:, -1] = light[0], light[-1], light[:, 0], light[:, -1]
    return seed


def palette(image: Image.Image, colours: int = 64) -> Image.Image:
    """The sprite reduced to a small palette (hard alpha kept), so its PNG stays small."""
    alpha = image.getchannel("A")
    reduced = image.convert("RGB").quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    result = reduced.convert("RGBA")
    result.putalpha(alpha)
    return result


def portrait(image: Image.Image, centre_x: int, out=(640, 960)) -> Image.Image:
    """A 2:3 slice of a 16:9 scene around `centre_x`, scaled to the canvas."""
    width = image.height * 2 // 3
    left = max(0, min(image.width - width, centre_x - width // 2))
    return image.crop((left, 0, left + width, image.height)).resize(out, Image.Resampling.LANCZOS)


# --- outlines ------------------------------------------------------------------------------


def outline(mask: np.ndarray) -> list[tuple[float, float]]:
    """The outer edge of the biggest blob in `mask`, as pixel-corner points (clockwise on screen)."""
    height, width = mask.shape
    padded = np.zeros((height + 2, width + 2), bool)
    padded[1:-1, 1:-1] = mask
    # directed edges with the solid pixel on the right (screen coordinates, y down)
    edges = {}
    for y, x in zip(*np.nonzero(padded)):
        if not padded[y - 1, x]:
            edges[(x, y)] = (x + 1, y)
        if not padded[y, x + 1]:
            edges[(x + 1, y)] = (x + 1, y + 1)
        if not padded[y + 1, x]:
            edges[(x + 1, y + 1)] = (x, y + 1)
        if not padded[y, x - 1]:
            edges[(x, y + 1)] = (x, y)
    best: list = []
    seen = set()
    for start in list(edges):
        if start in seen:
            continue
        loop, point = [], start
        while point not in seen and point in edges:
            seen.add(point)
            loop.append(point)
            point = edges[point]
        if len(loop) > len(best):
            best = loop
    return [(x - 1, y - 1) for x, y in best]


def simplified(points, epsilon: float):
    """Ramer-Douglas-Peucker on a closed loop."""

    def rdp(pts):
        if len(pts) < 3:
            return pts
        a, b = np.array(pts[0], float), np.array(pts[-1], float)
        ab = b - a
        norm = np.hypot(*ab) or 1.0
        dists = [abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / norm for p in pts[1:-1]]
        i = int(np.argmax(dists)) + 1
        if dists[i - 1] > epsilon:
            return rdp(pts[: i + 1])[:-1] + rdp(pts[i:])
        return [pts[0], pts[-1]]

    far = max(range(len(points)), key=lambda i: (points[i][0] - points[0][0]) ** 2 + (points[i][1] - points[0][1]) ** 2)
    first = rdp(points[: far + 1])
    second = rdp(points[far:] + [points[0]])
    return first[:-1] + second[:-1]


# --- the things you cut --------------------------------------------------------------------
objects_sheet = load("60-kappaslashi-objects.jpg")
# (shape, source box, width in world px). The sprite is stored at 2x world (the canvas scale).
OBJECTS = [
    ("log", (640, 120, 965, 265), 212),
]
object_assets = {}
previews = []
for shape, box, world_w in OBJECTS:
    sprite = cut(objects_sheet, box, 0.05) if shape == 'whole' else inside_outline(objects_sheet, box)
    world_h = round(world_w * sprite.height / sprite.width)
    big = hard(sprite.resize((world_w * 2, world_h * 2), Image.Resampling.LANCZOS))
    mask = np.asarray(big.getchannel("A")) > 0
    # trace at world scale
    small = np.asarray(big.getchannel("A").resize((world_w, world_h), Image.Resampling.BOX)) > 127
    poly = simplified(outline(small), 0.9)
    poly = [[round(x - world_w / 2, 1), round(y - world_h / 2, 1)] for x, y in poly]
    object_assets[shape] = {"src": data_uri(palette(big)), "w": world_w, "h": world_h, "poly": poly}
    previews.append(big)

# --- knives --------------------------------------------------------------------------------
knife_sheet = load("61-kappaslashi-knives.jpg")
KNIVES = [
    ("nakiri", (55, 60, 560, 175)),
    ("gyuto", (680, 60, 1310, 185)),
    ("bunka", (55, 245, 585, 360)),
    ("yanagi", (680, 245, 1345, 340)),
    ("usuba", (55, 425, 600, 545)),
    ("deba", (680, 400, 1225, 535)),
    ("petty", (55, 630, 510, 705)),
    ("chuka", (685, 575, 1245, 745)),
]
PLAYED = {"nakiri", "gyuto", "bunka"}  # the knives in the game (the sheets have all eight)
KNIFE_SCALE = 0.62  # source px -> stored px (the game scales the blade to the knife's reach)
knife_assets = {}
for name, box in KNIVES:
    sprite = inside_outline(knife_sheet, box)
    sprite = hard(sprite.resize((round(sprite.width * KNIFE_SCALE), round(sprite.height * KNIFE_SCALE)), Image.Resampling.LANCZOS))
    rgba = np.asarray(sprite).astype(int)
    solid = rgba[..., 3] > 0
    r, g, b = rgba[..., 0], rgba[..., 1], rgba[..., 2]
    wood = solid & (r > g + 18) & (r > b + 30)
    cols = wood.sum(axis=0)
    handle_cols = np.nonzero(cols > 2)[0]
    # the heel: the first column past the handle (and its dark ferrule) that is mostly steel
    heel = int(handle_cols.max()) + 1 if len(handle_cols) else sprite.width // 3
    steel = solid & ~wood
    while heel < sprite.width - 1 and steel[:, heel].sum() < steel[:, min(sprite.width - 1, heel + 6)].sum() * 0.8:
        heel += 1
    blade_rows = np.nonzero(steel[:, heel + 4 :].any(axis=1))[0]
    edge = int(blade_rows.max()) + 1
    hrows = np.nonzero(wood.any(axis=1))[0]
    grip = float(hrows.mean()) if len(hrows) else edge / 2
    knife_assets[name] = {
        "src": data_uri(sprite),
        "w": sprite.width,
        "h": sprite.height,
        "heel": heel,
        "edge": edge,
        "grip": round(grip, 1),
    }
    previews.append(sprite)

# --- your hand holding each knife ---------------------------------------------------------
hand_sheet = load("71-kappaslashi-hands.jpg")
CELL_X = [(0, 342), (342, 687), (687, 1032), (1032, 1376)]
CELL_Y = [(0, 383), (383, 768)]
HAND_SCALE = 0.75
hand_assets = {}
for index, name in enumerate(n for n, _ in KNIVES):
    (x0, x1), (y0, y1) = CELL_X[index % 4], CELL_Y[index // 4]
    box = (x0 + 6, y0 + 6, x1 - 6, y1 - 6)
    rgb = np.asarray(hand_sheet.crop(box))
    walls = rgb.max(axis=-1) <= 140
    ink = walls.copy()
    for _ in range(2):
        g = walls.copy()
        g[1:] |= walls[:-1]
        g[:-1] |= walls[1:]
        g[:, 1:] |= walls[:, :-1]
        g[:, :-1] |= walls[:, 1:]
        walls = g
    light = ~walls
    outside = reached(edge_seed(light), light)
    keep = ~outside
    labels, sizes = regions(keep)
    sizes[0] = 0
    keep = labels == int(np.argmax(sizes))
    keep |= ~reached(edge_seed(~keep), ~keep)
    for _ in range(2):
        gone = ~keep
        rim = np.zeros_like(keep)
        rim[1:] |= gone[:-1]
        rim[:-1] |= gone[1:]
        rim[:, 1:] |= gone[:, :-1]
        rim[:, :-1] |= gone[:, 1:]
        keep &= ~(rim & ~ink)
    pix = rgb.astype(int)
    sat = pix.max(axis=-1) - pix.min(axis=-1)
    # steel: pale, unsaturated, right of the hand
    steel = keep & (sat < 28) & (pix.mean(axis=-1) > 110)
    labels, sizes = regions(steel)
    sizes[0] = 0
    blade = labels == int(np.argmax(sizes))
    ys, xs = np.nonzero(blade)
    heel, tip, edge = int(xs.min()), int(xs.max()) + 1, int(ys.max()) + 1
    # where the sleeve leaves the picture: the solid pixels on the bottom row
    bottom = np.nonzero(keep[-1])[0]
    cuff_x = float(bottom.mean()) if len(bottom) else 0.0
    sprite = Image.fromarray(np.dstack([rgb, np.where(keep, 255, 0).astype(np.uint8)]), "RGBA")
    w, h = round(sprite.width * HAND_SCALE), round(sprite.height * HAND_SCALE)
    sprite = hard(sprite.resize((w, h), Image.Resampling.LANCZOS))
    k = HAND_SCALE
    hand_assets[name] = {
        "src": data_uri(palette(sprite)),
        "w": w,
        "h": h,
        "heel": round(heel * k, 1),
        "tip": round(tip * k, 1),
        "edge": round(edge * k, 1),
        "cuff": [round(cuff_x * k, 1), h],
    }
    previews.append(sprite)

# --- places --------------------------------------------------------------------------------
street = portrait(load("62-kappaslashi-street.jpg"), 690)
shop = portrait(load("64-kappaslashi-shop.jpg"), 690)
board = portrait(load("66-kappaslashi-board.jpg"), 688)

# --- shopkeepers: neutral, presenting a knife, unimpressed, showing you out ------------------
keeper_sheet = load("65-kappaslashi-keepers.jpg")
cross_sheet = load("70-kappaslashi-keepers-cross.jpg")  # unimpressed (top) and showing you out
SHOPS_IN_GAME = {"tsubaya", "seisuke", "kamaasa"}  # the sheets have all five
KEEPER_ORDER = ["tsubaya", "seisuke", "kamaasa", "kamata", "union"]
COLUMNS = [(25, 300), (300, 560), (560, 815), (815, 1105), (1105, 1365)]
ROWS = [(30, 386), (400, 768)]
KEEPER_W = 170  # stored px across (drawn 150 world px wide behind the counter)
keeper_assets = {}
for name, (x0, x1) in zip(KEEPER_ORDER, COLUMNS):
    poses = []
    for sheet, (y0, y1) in [(keeper_sheet, ROWS[0]), (keeper_sheet, ROWS[1]), (cross_sheet, ROWS[0]), (cross_sheet, ROWS[1])]:
        sprite = cut(sheet, (x0, y0, x1, y1), 0.3)
        h = round(KEEPER_W * sprite.height / sprite.width)
        poses.append(hard(sprite.resize((KEEPER_W, h), Image.Resampling.LANCZOS)))
    keeper_assets[name] = [data_uri(palette(p, 48)) for p in poses]
    previews.extend(poses)

def landscape(sprite: Image.Image) -> Image.Image:
    """The sprite turned so its long axis lies flat (the main axis of its solid pixels)."""
    ys, xs = np.nonzero(np.asarray(sprite.getchannel("A")) > 0)
    xs = xs - xs.mean()
    ys = ys - ys.mean()
    covariance = np.cov(np.vstack([xs, ys]))
    values, vectors = np.linalg.eigh(covariance)
    long_x, long_y = vectors[:, int(np.argmax(values))]
    degrees = float(np.degrees(np.arctan2(long_y, long_x)))
    # PIL turns anticlockwise; screen y points down, so this lays the long axis flat
    return trimmed(sprite.rotate(degrees, resample=Image.Resampling.NEAREST, expand=True))


# --- styrofoam packing peanuts ------------------------------------------------------------
peanut_sheet = Image.open(ROOT / "art/sheets/72-kappaslashi-peanuts.png").convert("RGB")
PEANUT_CELLS = [1, 4]  # the straight ones (the curly C and S shapes cut confusingly)
PEANUT_SIZE = 46  # world px along the longest side
PEANUT_EPSILON = 1.4  # outline smoothing in world px: no pixel stairs to snag a cut
peanut_assets = []
for cell in PEANUT_CELLS:
    (x0, x1), (y0, y1) = CELL_X[cell % 4], CELL_Y[cell // 4]
    sprite = inside_outline(peanut_sheet, (x0 + 6, y0 + 6, x1 - 6, y1 - 6))
    sprite = landscape(sprite)
    scale = PEANUT_SIZE / max(sprite.width, sprite.height)
    world_w, world_h = round(sprite.width * scale), round(sprite.height * scale)
    big = hard(sprite.resize((world_w * 2, world_h * 2), Image.Resampling.LANCZOS))
    small = np.asarray(big.getchannel("A").resize((world_w, world_h), Image.Resampling.BOX)) > 127
    poly = simplified(outline(small), PEANUT_EPSILON)
    poly = [[round(x - world_w / 2, 1), round(y - world_h / 2, 1)] for x, y in poly]
    peanut_assets.append({"src": data_uri(palette(big, 32)), "w": world_w, "h": world_h, "poly": poly})
    previews.append(big)

# --- story panels --------------------------------------------------------------------------
story_sheet = load("67-kappaslashi-story.jpg")
PANELS = {
    "map": (24, 22, 454, 374),
    "watch": (473, 22, 904, 374),
    "admire": (921, 22, 1353, 374),
    "gift": (24, 394, 454, 745),
    "wallet": (473, 394, 904, 745),
    "shutter": (921, 394, 1353, 745),
}
story_assets = {
    name: data_uri(story_sheet.crop(box).resize((360, 294), Image.Resampling.LANCZOS), "JPEG", 78)
    for name, box in PANELS.items()
    if name in ("map", "watch", "admire", "gift", "shutter")
}

# --- cover ---------------------------------------------------------------------------------
action = load("69-kappaslashi-action.jpg")
side = action.height
left = (action.width - side) // 2 + 40
action.crop((left, 0, left + side, side)).resize((320, 320), Image.Resampling.LANCZOS).save(COVER)

size = write_assets(
    ASSETS,
    {
        "OBJECT_ART": object_assets,
        "PEANUT_ART": peanut_assets,
        "KNIFE_ART": {name: info for name, info in knife_assets.items() if name in PLAYED},
        "KEEPER_ART": {name: poses for name, poses in keeper_assets.items() if name in SHOPS_IN_GAME},
        "HAND_ART": {name: info for name, info in hand_assets.items() if name in PLAYED},
        "STORY_ART": story_assets,
        "STREET_IMG": data_uri(street, "JPEG", 78),
        "SHOP_IMG": data_uri(shop, "JPEG", 78),
        "BOARD_IMG": data_uri(board, "JPEG", 78),
    },
    "tools/build_kappaslashi.py",
)

PREVIEW.mkdir(parents=True, exist_ok=True)
width = sum(p.width for p in previews[:6]) + 60
strip = Image.new("RGBA", (max(width, 1400), 900), (60, 60, 70, 255))
x = y = 10
row_h = 0
for p in previews:
    if x + p.width > strip.width:
        x, y = 10, y + row_h + 10
        row_h = 0
    strip.alpha_composite(p, (x, y))
    x += p.width + 10
    row_h = max(row_h, p.height)
strip.save(PREVIEW / "kappaslashi-sprites.png")
for name, info in knife_assets.items():
    print(f"{name:7} {info['w']}x{info['h']} heel {info['heel']} edge {info['edge']} grip {info['grip']}")
for name, info in hand_assets.items():
    print(f"hand {name:7} {info['w']}x{info['h']} heel {info['heel']} tip {info['tip']} edge {info['edge']} cuff {info['cuff']}")
for index, info in enumerate(peanut_assets):
    print(f"peanut {index} {info['w']}x{info['h']} {len(info['poly'])} points")
for name, info in object_assets.items():
    print(f"{name:8} {info['w']}x{info['h']} {len(info['poly'])} points")
print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")
