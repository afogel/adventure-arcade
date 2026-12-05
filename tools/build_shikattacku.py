"""Rebuild Shikattacku!'s images from the art sheets and embed them in the game.

    python3 tools/build_shikattacku.py

The deer (sheets 40-42) and the couple (sheets 42-43) are cut from sheets that sit on a fake
transparency checkerboard of two beiges, with a darker beige drop shadow under every figure. Each
figure is flood-filled from the edges of its box through checkerboard and shadow colours; the
dark outline stops the fill. The JPEG blur between outline and backdrop is peeled off, patches
of plain checkerboard the outline closes in (between the legs, under an arm) are cut out, and
every other closed-in patch (a white rump, a face) stays solid. The game draws its own shadows.

The sheets are not drawn at one scale (the idle row's deer are a good deal smaller than the
attack sheet's), so every group of frames has a factor that brings it to the attack sheet's
scale, and then everything is scaled by SCALE. Frames are packed into two atlases of equal
cells, each figure centred on its body with its feet (or, lying down, its lowest point) FOOT px
above the bottom of its cell. All deer face right.

Writes previews to art/preview/shikattacku-*.png and the cover to public/covers/shikattacku.png,
and, if src/games/shikattacku/index.html exists, replaces each `NAME=img('...')` in it.
"""
import base64
import io
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

from sprites import grown, opened, reached, regions

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src/games/shikattacku/index.html"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/shikattacku.png"


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


SHEETS = {
    40: load("40-deer-idle-bow-walk-rest.jpg"),
    41: load("41-deer-eating-hands.jpg"),
    42: load("42-deer-attacks-couple.jpg"),
    43: load("43-couple-damage.jpg"),
}
forest = load("44-nara-forest-path.jpg")

# --- scale -----------------------------------------------------------------------------------
# Source px -> atlas px for the attack sheet (42); a standing buck comes out about 130 px tall.
SCALE = 0.85
# What brings each group of frames to the attack sheet's scale, measured on matching poses (a
# standing doe is 84 px long in the idle row and 114 px on the attack sheet).
GROUPS = {
    "idle": 1.35,  # sheets 40/41, rows IDLE/STANDING and BOWING
    "walk": 1.12,  # sheet 40, row WALKING
    "rest": 1.12,  # sheet 40, row RESTING & EATING
    "eat": 1.12,  # sheet 41, bottom row: eating crackers and eating from hands
    "attack": 1.0,  # sheet 42
    "hurt": 0.88,  # sheet 43: the couple is drawn a little bigger than on sheet 42
}
FOOT = 4  # empty rows under the lowest point of every figure

# --- frames ----------------------------------------------------------------------------------
# (name, sheet, group, box x0, y0, x1, y1 in sheet px, options). Options:
#   flip:   mirror (deer that face left; people turned to read right)
#   keep:   polygon (sheet px) outside which everything goes: neighbours, a stray hand
#   erase:  polygons (sheet px) whose contents go: crackers on the ground
#   sleeve: polygons (sheet px) where only the navy sleeve stays, not the deer it lies across
#   share:  islands smaller than this share of the biggest go (default 0.08); effects that
#           float free of the figure (a burst, swirls, crumbs, a hand) need it low
#   tiny:   islands at least this many px stay whatever their share (crumbs)
#   holes:  points (sheet px) in closed-in patches of checkerboard that are gaps, not artwork
#   move:   (polygon, dx, dy): what lies in the polygon is moved, e.g. a cracker into a mouth
#   fx:     polygons (sheet px) holding effects without a dark outline (burst, swirls, stars),
#           which are taken by colour: whatever there is not checkerboard, shadow or blur
#   ring:   ellipse box (sheet px) of a dizzy ring to redraw clean (too thin to cut)
#   plain:  polygons (sheet px) where no ink is drawn round the edge: effects without outline
#   zoom:   extra scale for a frame drawn smaller than the rest of its kind (the running fawn)
#   cx:     body centre x (sheet px) where the automatic one is thrown off
DEER = [
    ("buck_idle", 40, "idle", 300, 112, 398, 238, {"flip": True}),
    ("buck_idle2", 40, "idle", 415, 112, 515, 238, {"holes": [(432, 219)]}),
    ("buck_bow", 41, "eat", 54, 600, 216, 698, {"holes": [(176, 625)], "erase": [[(190, 676), (216, 676), (216, 698), (190, 698)]]}),
    ("buck_walk1", 42, "attack", 995, 112, 1153, 242, {"holes": [(1114, 134)]}),
    ("buck_walk2", 42, "attack", 553, 116, 717, 238, {"holes": [(640, 210)]}),
    ("buck_eat1", 41, "eat", 54, 600, 216, 698, {"holes": [(176, 625)], "share": 0.01}),
    ("buck_eat2", 41, "eat", 54, 600, 216, 698, {"holes": [(176, 625)], "share": 0.01,
                                                  "move": ([(190, 676), (216, 676), (216, 698), (190, 698)], -14, -14)}),
    ("buck_rear", 42, "attack", 425, 380, 536, 560, {"holes": [(506, 471), (516, 488)]}),
    ("buck_charge1", 42, "attack", 58, 262, 240, 388, {"holes": [(206, 292), (187, 363)]}),
    ("buck_charge2", 42, "attack", 271, 272, 455, 386, {"holes": [(408, 284), (418, 288), (404, 366)]}),
    ("doe_idle", 40, "idle", 970, 134, 1064, 238, {"flip": True}),
    ("doe_look", 40, "idle", 870, 134, 952, 240, {"flip": True}),
    ("doe_bow1", 40, "idle", 447, 290, 550, 382, {"holes": [(477, 340)], "flip": True}),
    ("doe_bow2", 40, "idle", 711, 290, 820, 382, {"holes": [(768, 354)]}),
    ("doe_walk1", 40, "walk", 547, 436, 675, 556, {}),
    ("doe_walk2", 40, "walk", 702, 436, 829, 556, {"flip": True}),
    ("doe_walk3", 40, "walk", 1030, 438, 1162, 557, {}),
    ("doe_walk4", 40, "walk", 1194, 438, 1324, 556, {}),
    ("doe_eat1", 41, "eat", 233, 600, 374, 698, {"share": 0.01}),
    ("doe_eat2", 41, "eat", 233, 600, 374, 698, {"share": 0.01,
                                                  "move": ([(344, 674), (374, 674), (374, 698), (344, 698)], -8, -10)}),
    ("doe_rear", 42, "attack", 271, 398, 381, 560, {"holes": [(366, 487)]}),
    ("doe_charge1", 42, "attack", 185, 605, 355, 699, {}),
    ("doe_charge2", 42, "attack", 476, 588, 621, 702, {"holes": [(527, 666), (557, 668)]}),
    ("doe_rest", 40, "rest", 527, 626, 677, 696, {"flip": True}),
    ("fawn_idle", 40, "idle", 1076, 149, 1151, 238, {"flip": True}),
    ("fawn_idle2", 40, "idle", 1239, 150, 1309, 238, {"flip": True}),
    ("fawn_bow", 41, "eat", 386, 627, 485, 700, {"erase": [[(458, 674), (485, 674), (485, 700), (458, 700)]]}),
    ("fawn_eat1", 41, "eat", 386, 627, 485, 700, {"share": 0.01}),
    ("fawn_eat2", 41, "eat", 386, 627, 485, 700, {"share": 0.01,
                                                   "move": ([(458, 674), (485, 674), (485, 700), (458, 700)], -6, -8)}),
    ("fawn_run", 42, "attack", 79, 616, 176, 698, {"zoom": 1.2}),
    ("fawn_rest", 40, "rest", 209, 624, 319, 698, {"flip": True}),
    ("buck_hand", 41, "eat", 497, 562, 645, 699, {"share": 0.01,
                                                  "keep": [(497, 562), (645, 562), (645, 612), (626, 612), (626, 699),
                                                           (497, 699)]}),
    ("doe_hand", 41, "eat", 620, 578, 774, 699, {"share": 0.002, "tiny": 6,
                                                 "keep": [(622, 622), (642, 622), (642, 578), (774, 578), (774, 632),
                                                          (745, 632), (745, 699), (622, 699)]}),
    ("fawn_hand", 41, "eat", 740, 612, 866, 699, {"share": 0.01,
                                                  "keep": [(740, 646), (748, 646), (770, 632), (770, 612), (840, 612),
                                                           (840, 626), (856, 626), (856, 664), (846, 664), (846, 699),
                                                           (740, 699)],
                                                  "sleeve": [[(842, 612), (866, 612), (866, 699), (842, 699)]]}),
]

PEOPLE = [
    ("him_stand", 42, "attack", 868, 98, 950, 242, {"flip": True}),
    ("him_run", 42, "attack", 1222, 562, 1320, 708, {}),
    ("him_hit", 43, "hurt", 440, 96, 552, 240, {"share": 0.01, "fx": [[(490, 112), (552, 112), (552, 196), (490, 196)]],
                                              "plain": [[(500, 112), (552, 112), (552, 196), (500, 196)]]}),
    ("him_knock", 43, "hurt", 326, 262, 470, 386, {"share": 0.02}),
    ("him_tumble", 43, "hurt", 296, 424, 446, 532, {"keep": [(304, 424), (446, 424), (446, 532), (304, 532)]}),
    ("him_dizzy1", 43, "hurt", 312, 538, 426, 712, {"share": 0.01,
                                                 "keep": [(312, 538), (426, 538), (426, 712), (342, 712), (342, 698), (312, 698)],
                                                 "holes": [(371, 678)],
                                                 "fx": [[(316, 538), (412, 538), (412, 590), (316, 590)]],
                                                 "ring": (327, 541, 404, 561),
                                                 "plain": [[(316, 538), (412, 538), (412, 566), (316, 566)]]}),
    ("him_dizzy2", 43, "hurt", 574, 566, 662, 710, {}),
    ("him_down", 43, "hurt", 431, 652, 570, 710, {}),
    ("her_stand", 42, "attack", 1178, 112, 1260, 240, {}),
    ("her_run", 42, "attack", 1140, 578, 1230, 706, {"keep": [(1160, 578), (1230, 578), (1230, 706), (1140, 706), (1140, 662), (1160, 662)]}),
    ("her_hit", 43, "hurt", 1016, 96, 1128, 240, {"share": 0.01, "fx": [[(1066, 98), (1128, 98), (1128, 160), (1066, 160)]],
                                                "plain": [[(1072, 98), (1128, 98), (1128, 160), (1072, 160)]]}),
    ("her_knock", 43, "hurt", 809, 262, 954, 360, {}),
    ("her_tumble", 43, "hurt", 1036, 440, 1184, 536, {"flip": True, "holes": [(1090, 490)]}),
    ("her_dizzy1", 43, "hurt", 765, 538, 868, 712, {"share": 0.01, "fx": [[(765, 540), (868, 540), (868, 588), (765, 588)]],
                                                 "plain": [[(765, 540), (868, 540), (868, 588), (765, 588)]]}),
    ("her_dizzy2", 43, "hurt", 905, 562, 988, 712, {}),
    ("her_down", 43, "hurt", 1004, 646, 1161, 710, {"flip": True}),
]

DEER_CELL = (192, 160)
PEOPLE_CELL = (224, 176)
COLUMNS = 8
COLOURS = 96

# --- cutting ---------------------------------------------------------------------------------


def checker_colours(sheet: Image.Image) -> np.ndarray:
    """The checkerboard's two beiges: the two commonest colours inside the sheet's panel."""
    panel = np.asarray(sheet)[100:720, 40:1330].reshape(-1, 3).astype(int)
    keys, counts = np.unique(panel // 8, axis=0, return_counts=True)
    order = np.argsort(-counts)
    light = keys[order[0]] * 8 + 4
    for index in order[1:]:
        if np.abs(keys[index] * 8 + 4 - light).max() > 16:
            return np.array([light, keys[index] * 8 + 4])
    raise ValueError("no second checker colour")


CHECKERS = {number: checker_colours(sheet) for number, sheet in SHEETS.items()}


def classes(rgb: np.ndarray, checkers: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Checkerboard, shadow, and the blur around the outline.

    The shadow darkens the checkerboard and cools it: a beige with green at 0.74-0.93 and blue at
    0.62-0.86 of red, darker than the dark checker. A deer's coat is far redder (green ~0.66 of
    red) and its outline far darker; its white rump keeps the hue but is lighter than the shadow;
    his blond hair is as dark as the shadow but yellower (blue ~0.55 of red). The blur is
    anything between the outline and the backdrop in that hue.
    """
    pixels = rgb.astype(int)
    r, g, b = (np.maximum(pixels[..., i], 1) for i in range(3))
    lightness = pixels.mean(axis=-1)
    green, blue = g / r, b / r
    hue = (green > 0.74) & (green < 0.93) & (blue < 0.86)
    flat = (np.abs(pixels[:, :, None] - checkers[None, None]).max(axis=-1) < 22).any(axis=-1)
    dark_checker = checkers.mean(axis=-1).min()
    shadow = hue & (blue > 0.62) & (lightness >= 100) & (lightness < dark_checker - 4)
    blur = hue & (blue > 0.58) & (lightness >= 92)
    return flat, shadow, flat | shadow | blur


def polygon_mask(points, origin, shape) -> np.ndarray:
    x0, y0 = origin
    image = Image.new("1", (shape[1], shape[0]))
    ImageDraw.Draw(image).polygon([(x - x0, y - y0) for x, y in points], fill=1)
    return np.asarray(image)


def figure_mask(sheet_number: int, box, options) -> np.ndarray:
    """Which pixels of the box are the figure."""
    x0, y0, x1, y1 = box
    rgb = np.asarray(SHEETS[sheet_number])[y0:y1, x0:x1]
    flat, shadow, fringe = classes(rgb, CHECKERS[sheet_number])
    backdrop = flat | shadow
    outline = grown(rgb.astype(int).mean(axis=-1) < 95)
    border = np.zeros_like(flat)
    border[0] = border[-1] = True
    border[:, 0] = border[:, -1] = True
    outside = reached(border & backdrop, backdrop & ~outline)
    # The blur the grown outline kept the fill from, and the pale edge of the outline itself.
    for _ in range(3):
        outside |= grown(outside) & fringe
    solid = ~outside
    if "keep" in options:
        solid &= polygon_mask(options["keep"], (x0, y0), solid.shape)
    for points in options.get("erase", []):
        solid &= ~polygon_mask(points, (x0, y0), solid.shape)
    for points in options.get("sleeve", []):
        pixels = rgb.astype(int)
        navy = (pixels[..., 2] > pixels[..., 0] + 4) | (pixels.max(axis=-1) - pixels.min(axis=-1) < 24)
        solid &= ~polygon_mask(points, (x0, y0), solid.shape) | navy
    solid = opened(solid, 1)
    labels, sizes = regions(solid)
    sizes[0] = 0
    wanted = (sizes >= sizes.max() * options.get("share", 0.08)) | (sizes >= options.get("tiny", 1 << 30))
    wanted[0] = False
    solid = np.isin(labels, np.nonzero(wanted)[0])
    # Everything the outline closes in is artwork (rump, face, hand) ...
    solid |= ~reached(border & ~solid, ~solid)
    # Effects drawn without a dark outline (a burst, swirls, stars) are taken by colour instead,
    # and kept out of the openings, which would break a thin swirl.
    effects = np.zeros_like(solid)
    for points in options.get("fx", []):
        zone = polygon_mask(points, (x0, y0), solid.shape)
        # Close to the checker, but not as close as the checkerboard's own JPEG noise: a burst's
        # pale yellow core is only ~20 off the light checker.
        near = (np.abs(rgb.astype(int)[:, :, None] - CHECKERS[sheet_number][None, None]).max(axis=-1) < 12).any(axis=-1)
        effect = zone & ~near & ~shadow
        labels, sizes = regions(effect)
        sizes[0] = 0
        effect = np.isin(labels, np.nonzero(sizes >= 8)[0])
        # The JPEG halo round a thin swirl: beiges a little off the checker, on its edge.
        halo = (np.abs(rgb.astype(int)[:, :, None] - CHECKERS[sheet_number][None, None]).max(axis=-1) < 34).any(axis=-1)
        for _ in range(2):
            effect &= ~(grown(~effect) & halo)
        effects |= effect
    # ... except the gaps named in `holes` (between legs, under an arm): skin and a white rump
    # match the light checker too closely to tell them apart by colour.
    labels, _ = regions(solid & backdrop)
    for x, y in options.get("holes", []):
        label = labels[y - y0, x - x0]
        if not label:
            print(f"warning: hole ({x}, {y}) is not backdrop")
            continue
        patch = labels == label
        for _ in range(3):
            patch |= grown(patch) & fringe & solid
        solid &= ~patch
    return opened(solid, 1) | effects


def figure(sheet_number: int, box, options) -> tuple[np.ndarray, np.ndarray]:
    """RGBA pixels of the figure (box-sized) and a mask of where no ink is to be drawn."""
    x0, y0, x1, y1 = box
    rgb = np.asarray(SHEETS[sheet_number])[y0:y1, x0:x1]
    solid = figure_mask(sheet_number, box, options)
    pixels = np.dstack([rgb, np.where(solid, 255, 0).astype(np.uint8)])
    if "move" in options:
        points, dx, dy = options["move"]
        part = polygon_mask(points, (x0, y0), solid.shape) & solid
        moved = np.zeros_like(pixels)
        ys, xs = np.nonzero(part)
        moved[ys + dy, xs + dx] = pixels[ys, xs]
        pixels[part] = 0
        pixels[moved[..., 3] > 0] = moved[moved[..., 3] > 0]
    if "ring" in options:
        pixels = ringed(pixels, options["ring"], (x0, y0))
    pixels[pixels[..., 3] == 0] = 0
    plain = np.zeros(solid.shape, bool)
    for points in options.get("plain", []):
        plain |= polygon_mask(points, (x0, y0), solid.shape)
    return pixels, plain


def ringed(pixels: np.ndarray, ring, origin) -> np.ndarray:
    """Redraws a dizzy ring (ellipse box, sheet px) that is too thin to survive the JPEG and
    the scaling: the old ring goes, the stars around it stay, a clean purple ellipse goes on."""
    rx0, ry0, rx1, ry1 = (v - o for v, o in zip(ring, origin * 2))
    pixels = pixels.copy()
    area = pixels[max(0, ry0 - 4) : ry1 - 4, max(0, rx0 - 4) : rx1 + 4]
    rgb = area[..., :3].astype(int)
    star = (rgb[..., 0] > 190) & (rgb[..., 1] > 170) & (rgb[..., 0] - rgb[..., 2] > 90)
    area[~star] = 0
    image = Image.fromarray(pixels, "RGBA")
    draw = ImageDraw.Draw(image)
    draw.ellipse([rx0, ry0, rx1, ry1], outline=(96, 50, 86, 255), width=3)
    draw.ellipse([rx0 + 2, ry0 + 2, rx1 - 2, ry1 - 2], outline=(206, 160, 200, 255), width=1)
    return np.asarray(image).copy()


def body_centre(solid: np.ndarray) -> float:
    """Centre x of the biggest island's lower half: the body and legs, not antlers or a burst."""
    labels, sizes = regions(solid)
    sizes[0] = 0
    body = labels == sizes.argmax()
    ys, xs = np.nonzero(body)
    lower = ys >= (ys.min() + ys.max()) / 2
    return float(xs[lower].mean()), int(ys.max())


def ink_colour(pixels: np.ndarray) -> tuple[int, int, int]:
    rgb = pixels[..., :3].astype(int)
    dark = (pixels[..., 3] > 0) & (rgb.mean(axis=-1) < 70)
    return tuple(int(v) for v in np.median(rgb[dark], axis=0)) if dark.any() else (40, 20, 20)


def finished(pixels: np.ndarray, plain: np.ndarray, factor: float, centre: float | None = None
             ) -> tuple[Image.Image, float, int]:
    """Scaled, with a hard alpha edge; edge pixels paler than an outline are inked.

    Returns the image (cropped to the figure) with its body centre x and its lowest body row.
    `centre` (unscaled px) overrides the body centre found by body_centre().
    """
    ink = ink_colour(pixels)
    size = (max(1, round(pixels.shape[1] * factor)), max(1, round(pixels.shape[0] * factor)))
    image = Image.fromarray(pixels, "RGBA").resize(size, Image.Resampling.LANCZOS)
    plain = np.asarray(Image.fromarray(plain).resize(size, Image.Resampling.NEAREST))
    hard = np.asarray(image).copy()
    hard[..., 3] = np.where(hard[..., 3] > 128, 255, 0)
    hard[hard[..., 3] == 0] = 0
    solid = hard[..., 3] > 0
    edge = solid & grown(~solid)
    pale = hard[..., :3].astype(int).mean(axis=-1) > 85
    hard[edge & pale & ~plain, :3] = ink
    solid = hard[..., 3] > 0
    ys, xs = np.nonzero(solid)
    top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    found, lowest = body_centre(solid)
    centre = found if centre is None else centre * factor
    return Image.fromarray(hard[top:bottom, left:right], "RGBA"), centre - left, lowest - top


def frame_of(spec) -> tuple[Image.Image, float, int]:
    name, sheet_number, group, x0, y0, x1, y1, options = spec
    pixels, plain = figure(sheet_number, (x0, y0, x1, y1), options)
    if options.get("flip"):
        pixels, plain = pixels[:, ::-1].copy(), plain[:, ::-1].copy()
    factor = SCALE * GROUPS[group] * options.get("zoom", 1)
    centre = None
    if "cx" in options:
        centre = x1 - options["cx"] if options.get("flip") else options["cx"] - x0
    return finished(pixels, plain, factor, centre)


def cells(specs, cell) -> tuple[list[Image.Image], tuple[int, int]]:
    """Every frame placed in a cell; cells grow (to a multiple of 16) when a frame needs it."""
    cut = [frame_of(spec) for spec in specs]
    width, height = cell
    for (image, centre, lowest), spec in zip(cut, specs):
        half = max(centre, image.width - centre) + 1
        if int(2 * half) > cell[0] or lowest + 1 + FOOT > cell[1]:
            print(f"note: {spec[0]} needs {2 * half:.0f}x{lowest + 1 + FOOT}, more than {cell[0]}x{cell[1]}")
        width = max(width, -(-int(2 * half) // 16) * 16)
        height = max(height, -(-(lowest + 1 + FOOT) // 16) * 16)
    frames = []
    for (image, centre, lowest), spec in zip(cut, specs):
        canvas = Image.new("RGBA", (width, height))
        left = round(width / 2 - centre)
        top = height - FOOT - 1 - lowest
        if top < 0 or left < 0 or left + image.width > width:
            print(f"note: {spec[0]} spills over its cell")
        canvas.alpha_composite(image, (max(0, left), max(0, top)))
        frames.append(canvas)
    return frames, (width, height)


def refined_palette(rgb: Image.Image, solid: np.ndarray, colours: int, rounds: int = 12) -> Image.Image:
    """A median-cut palette nudged by a few k-means rounds weighed by the square root of each
    colour's count, so small areas (a navy sleeve, a cracker) keep their own entries."""
    keys, counts = np.unique(np.asarray(rgb)[solid], axis=0, return_counts=True)
    keys, weights = keys.astype(float), np.sqrt(counts)
    seed = rgb.quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    centres = np.array(seed.getpalette()[: colours * 3], float).reshape(-1, 3)
    for _ in range(rounds):
        nearest = ((keys[:, None] - centres[None]) ** 2).sum(axis=-1).argmin(axis=1)
        for index in range(len(centres)):
            members = nearest == index
            if members.any():
                centres[index] = (keys[members] * weights[members, None]).sum(axis=0) / weights[members].sum()
    palette = Image.new("P", (1, 1))
    flat = [int(value) for value in centres.round().astype(int).flatten()]
    palette.putpalette(flat + [0] * (768 - len(flat)))
    return palette


def grid_of(frames: list[Image.Image], columns: int, colours: int) -> Image.Image:
    width, height = frames[0].size
    rows = -(-len(frames) // columns)
    atlas = Image.new("RGBA", (width * columns, height * rows))
    for index, image in enumerate(frames):
        atlas.paste(image, (index % columns * width, index // columns * height))
    alpha = atlas.getchannel("A")
    rgb = atlas.convert("RGB")
    palette = refined_palette(rgb, np.asarray(alpha) > 0, colours)
    result = rgb.quantize(palette=palette, dither=Image.Dither.NONE).convert("RGBA")
    result.putalpha(alpha)
    return result


def preview_of(atlas: Image.Image, cell: tuple[int, int], specs) -> Image.Image:
    """The atlas on mid-green, cells outlined and named, so stray pixels and halos show."""
    board = Image.new("RGBA", atlas.size, (92, 140, 84, 255))
    board.alpha_composite(atlas)
    draw = ImageDraw.Draw(board)
    for index, spec in enumerate(specs):
        x, y = index % COLUMNS * cell[0], index // COLUMNS * cell[1]
        draw.rectangle([x, y, x + cell[0] - 1, y + cell[1] - 1], outline=(70, 110, 64))
        draw.line([(x, y + cell[1] - 1 - FOOT), (x + cell[0] - 1, y + cell[1] - 1 - FOOT)], fill=(110, 160, 100))
        draw.text((x + 3, y + 2), f"{index} {spec[0]}", fill=(230, 240, 220))
    return board.convert("RGB")


# --- background and cover --------------------------------------------------------------------


def jpeg_uri(image: Image.Image, quality: int = 85) -> str:
    buffer = io.BytesIO()
    image.save(buffer, "JPEG", quality=quality, optimize=True)
    return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()


def png_uri(image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


# The cover: a square of the path up to the torii, scaled to 320 px; the couple flee up the path to
# the right with a charging buck right behind them, nearest the viewer. (frame, left x, feet y on
# the 320x320 cover, zoom of the atlas frame.)
COVER_BOX = (250, 200, 850, 800 - 32)
COVER_SPRITES = [("her_run", 212, 248, 0.75), ("him_run", 258, 262, 0.75), ("buck_charge1", 4, 314, 1.15)]
COVER_TAIL = (122, 216)  # where the speech bubble's tail points: the buck's head


def sprite_only(frame: Image.Image) -> Image.Image:
    return frame.crop(frame.getbbox())


def cover_of(deer: dict[str, Image.Image], people: dict[str, Image.Image]) -> Image.Image:
    x0, y0, x1, y1 = COVER_BOX
    side = min(x1 - x0, y1 - y0)
    cover = forest.crop((x0, y0, x0 + side, y0 + side)).resize((320, 320), Image.Resampling.LANCZOS).convert("RGBA")
    frames = {**deer, **people}
    placed = []
    for name, left, feet, zoom in COVER_SPRITES:
        sprite = sprite_only(frames[name])
        sprite = sprite.resize((round(sprite.width * zoom), round(sprite.height * zoom)), Image.Resampling.NEAREST)
        placed.append((feet, left, sprite))
    shadows = Image.new("RGBA", cover.size)
    draw = ImageDraw.Draw(shadows)
    for feet, left, sprite in placed:
        inset = sprite.width * 0.14
        draw.ellipse([left + inset, feet - 5, left + sprite.width - inset, feet + 4], fill=(16, 20, 10, 150))
    cover.alpha_composite(shadows)
    # Back to front: whoever stands higher up the path is further away.
    for feet, left, sprite in sorted(placed, key=lambda item: item[0]):
        cover.alpha_composite(sprite, (left, feet - sprite.height + 1))
    bubble(cover, COVER_TAIL, "attacku!")
    return cover.convert("RGB")


def bubble(cover: Image.Image, tail: tuple[int, int], text: str) -> None:
    """A pixel speech bubble whose tail points down-left at `tail`."""
    small = Image.new("RGBA", (160, 160))
    draw = ImageDraw.Draw(small)
    font = ImageFont.load_default()
    tx, ty = tail[0] // 2, tail[1] // 2
    width = int(draw.textlength(text, font=font))
    left, top = tx - 6, ty - 22
    box = [left, top, left + width + 9, top + 14]
    draw.rectangle(box, fill=(255, 250, 236, 255), outline=(26, 16, 32, 255))
    draw.polygon([(tx, ty), (left + 6, box[3]), (left + 13, box[3])], fill=(255, 250, 236, 255),
                 outline=(26, 16, 32, 255))
    draw.line([(left + 7, box[3]), (left + 12, box[3])], fill=(255, 250, 236, 255))
    draw.text((left + 5, top + 2), text, fill=(196, 30, 40, 255), font=font)
    cover.alpha_composite(small.resize((320, 320), Image.Resampling.NEAREST))


# --- output ----------------------------------------------------------------------------------


def report_heights(name, frames, names, wanted):
    for key in wanted:
        box = frames[names.index(key)].getbbox()
        print(f"  {name} {key:12} {box[3] - box[1]:3} px tall, {box[2] - box[0]:3} px wide")


def main() -> None:
    deer_frames, deer_cell = cells(DEER, DEER_CELL)
    people_frames, people_cell = cells(PEOPLE, PEOPLE_CELL)
    images = {
        "deerImg": grid_of(deer_frames, COLUMNS, COLOURS),
        "pplImg": grid_of(people_frames, COLUMNS, COLOURS),
    }
    PREVIEW.mkdir(parents=True, exist_ok=True)
    preview_of(images["deerImg"], deer_cell, DEER).save(PREVIEW / "shikattacku-deer.png", optimize=True)
    preview_of(images["pplImg"], people_cell, PEOPLE).save(PREVIEW / "shikattacku-people.png", optimize=True)

    deer_names, people_names = [s[0] for s in DEER], [s[0] for s in PEOPLE]
    cover = cover_of(dict(zip(deer_names, deer_frames)), dict(zip(people_names, people_frames)))
    COVER.parent.mkdir(parents=True, exist_ok=True)
    cover.save(COVER, optimize=True)

    uris = {name: png_uri(image) for name, image in images.items()}
    uris["bgImg"] = jpeg_uri(forest)
    for name, uri in uris.items():
        print(f"{name:12} {len(uri) // 1024:5} KB data URI")
    print(f"{'total':12} {sum(len(u) for u in uris.values()) // 1024:5} KB")
    print(f"deer atlas:   {COLUMNS} columns, cells {deer_cell[0]}x{deer_cell[1]}, {len(DEER)} frames")
    print(f"people atlas: {COLUMNS} columns, cells {people_cell[0]}x{people_cell[1]}, {len(PEOPLE)} frames")
    report_heights("deer", deer_frames, deer_names, ["buck_idle", "doe_idle", "fawn_idle"])
    report_heights("people", people_frames, people_names, ["him_stand", "her_stand"])

    if GAME.exists():
        html = GAME.read_text()
        for name, uri in uris.items():
            pattern = re.compile(rf"\b{name}=img\('[^']*'\)")
            if not pattern.search(html):
                print(f"warning: {name}=img('...') not found in {GAME.relative_to(ROOT)}")
                continue
            html = pattern.sub(lambda _: f"{name}=img('{uri}')", html)
        GAME.write_text(html)
        print("game", len(html) // 1024, "KB")
    else:
        print(f"warning: {GAME.relative_to(ROOT)} does not exist yet: previews and cover only")


if __name__ == "__main__":
    main()
