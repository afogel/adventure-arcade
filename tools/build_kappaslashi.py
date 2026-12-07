"""Rebuild Kappaslashi's images from the art sheets and embed them in the game.

    python3 tools/build_kappaslashi.py

Sheets 60-69. The things you cut are cut out of the objects sheet, and each one's outline is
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
    ("whole", (30, 95, 545, 290), 236),
    ("log", (640, 120, 965, 265), 212),
    ("round", (1095, 100, 1300, 295), 132),
    ("block", (95, 460, 425, 685), 152),
    ("cylinder", (610, 490, 970, 660), 206),
    ("ell", (1070, 445, 1320, 705), 164),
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
    object_assets[shape] = {"src": data_uri(big), "w": world_w, "h": world_h, "poly": poly}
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

# --- places --------------------------------------------------------------------------------
street = portrait(load("62-kappaslashi-street.jpg"), 690)
shop = portrait(load("64-kappaslashi-shop.jpg"), 690)
board = portrait(load("66-kappaslashi-board.jpg"), 688)

# --- shopkeepers: neutral (top row) and presenting a knife (bottom row) ------------------------
keeper_sheet = load("65-kappaslashi-keepers.jpg")
KEEPER_ORDER = ["tsubaya", "seisuke", "kamaasa", "kamata", "union"]
COLUMNS = [(25, 300), (300, 560), (560, 815), (815, 1105), (1105, 1365)]
ROWS = [(30, 386), (400, 768)]
KEEPER_W = 250  # canvas px: the width of the shop's keeper in the 640-wide shop view
keeper_assets = {}
for name, (x0, x1) in zip(KEEPER_ORDER, COLUMNS):
    poses = []
    for y0, y1 in ROWS:
        sprite = cut(keeper_sheet, (x0, y0, x1, y1), 0.3)
        h = round(KEEPER_W * sprite.height / sprite.width)
        poses.append(hard(sprite.resize((KEEPER_W, h), Image.Resampling.LANCZOS)))
    keeper_assets[name] = [data_uri(p) for p in poses]
    previews.extend(poses)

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
    if name in ("map", "watch", "gift", "shutter")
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
        "KNIFE_ART": knife_assets,
        "KEEPER_ART": keeper_assets,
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
for name, info in object_assets.items():
    print(f"{name:8} {info['w']}x{info['h']} {len(info['poly'])} points")
print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")
