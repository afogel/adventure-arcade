"""Rebuild Onsensei's images from the art sheets and embed them in the game.

    python3 tools/build_onsensei.py

Sprites are stored at 4x the game's 160x240 world, which is the canvas's real resolution.
Writes previews to art/preview/onsensei-*.png, the cover to public/covers/onsensei.png and the
game's images, as data URIs, to src/games/onsensei/assets.js (imported by main.ts).
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from sprites import (
    cutout,
    data_uri,
    enclosed,
    grown,
    inked,
    opened,
    reached,
    regions,
    sheet_of,
    write_assets,
)

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/onsensei/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/onsensei.png"
SCALE = 4


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


empty = load("17-onsen-empty.jpg")
bathers = load("18-onsen-bathers.jpg")
relaxed = load("19-soak-relaxed.jpg")
cold_hot = load("20-soak-cold-hot.jpg")
milk = load("22-onsen-robe-milk.jpg")
robe = load("23-walk-onsen-robe.jpg")

# The soak sheets' backdrop is a flat grey, but their pool water covers enough of the sheet that
# backdrop_colours() takes it for backdrop too: name the greys explicitly.
SOAK_GREYS = np.array([[185, 185, 175], [185, 185, 185], [185, 195, 185], [195, 195, 185]])


# --- cutting -------------------------------------------------------------------------------


def cut(sheet, box, cell=None, colours=None, tolerance=15) -> np.ndarray:
    """RGBA pixels of `box` with the backdrop cut away; only what lies inside `cell` is kept.

    `cell` keeps the neighbouring frames out when `box` is wider than the gap between frames.
    """
    x0, y0, x1, y1 = box
    cx0, cy0, cx1, cy1 = cell or box
    cx0, cy0 = max(cx0, x0, 0), max(cy0, y0, 0)
    cx1, cy1 = min(cx1, x1, sheet.width), min(cy1, y1, sheet.height)
    pixels = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    part = np.asarray(cutout(sheet, (cx0, cy0, cx1, cy1), tolerance, colours))
    pixels[cy0 - y0 : cy1 - y0, cx0 - x0 : cx1 - x0] = part
    return pixels


def cleaned(
    pixels: np.ndarray,
    below: int = 0,
    rocks: bool = False,
    water: bool = False,
    shadow: bool = False,
    steam: int = 0,
    reach: int = 0,
    share: float = 1.0,
    holes: int = 400,
    keep: list[tuple[int, int]] | None = None,
    protect: tuple[int, int, int, int] | None = None,
    peel: int = 0,
) -> np.ndarray:
    """Drops scenery from a cutout and makes the figure solid.

    From row `below` down: `rocks` drops grey stones, `water` drops pool water and `shadow`
    drops the floor shadow, together with the outline that only belonged to them. `steam` drops
    pale wisps that touch the backdrop in the top `steam` rows. Then only patches at least
    `share` of the biggest one stay, and holes inside the figure (whites of the eyes, a towel's
    shading, a cream sake bottle) are filled back in with the artwork's own colours. `keep` is a
    polygon outside which everything goes; inside the box `protect` nothing counts as scenery.
    `peel` takes that many rings of pale, water-tinted pixels off the edge (JPEG blur of water).
    """
    pixels = pixels.copy()
    solid = pixels[..., 3] > 0
    if keep:
        shape = Image.new("1", (solid.shape[1], solid.shape[0]))
        ImageDraw.Draw(shape).polygon(keep, fill=1)
        solid &= np.asarray(shape)
    rgb = pixels[..., :3].astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    lightness = rgb.mean(axis=-1)
    saturation = rgb.max(axis=-1) - rgb.min(axis=-1)
    zone = np.zeros_like(solid)
    zone[below:] = True
    ink = lightness < 70
    scenery = np.zeros_like(solid)
    if rocks:
        scenery |= (saturation < 30) & (lightness >= 70) & (lightness < 180)
    if shadow:
        scenery |= (saturation < 30) & (lightness >= 60) & (lightness < 140)
    if water:
        scenery |= (g > r + 25) & (b > r + 15)
    scenery &= zone & solid
    if protect:
        px0, py0, px1, py1 = protect
        scenery[py0:py1, px0:px1] = False
    labels, sizes = regions(scenery)
    scenery = np.isin(labels, np.nonzero(sizes > 60)[0]) & scenery
    near = solid & ~scenery & ~ink
    for _ in range(5):
        near = grown(near)
    solid &= ~scenery & ~(ink & ~near & zone)
    if steam:
        pale = (saturation < 40) & (lightness >= 170)
        pale[steam:] = False
        solid &= ~(reached(~solid, pale) & pale)
    tinted = (g > r + 8) & (lightness > 110)
    for _ in range(peel):
        solid &= ~(grown(~solid) & tinted)
    if reach:
        solid = opened(solid, reach)
    labels, sizes = regions(solid)
    sizes[0] = 0
    solid = np.isin(labels, np.nonzero(sizes >= sizes.max() * share)[0])
    border = np.zeros_like(solid)
    border[0] = border[-1] = True
    border[:, 0] = border[:, -1] = True
    outside = reached(border & ~solid, ~solid)
    hole = ~solid & ~outside
    labels, sizes = regions(hole)
    # Grey of the backdrop: the cream sake bottle is only a shade off it, but warmer.
    backdrop = (saturation < 22) & (lightness > 150) & (lightness < 196) & ((r + g) / 2 - b < 10)
    for label in np.nonzero(sizes)[0]:
        patch = labels == label
        # Big holes are gaps (between an arm and the body) if they show the backdrop.
        if sizes[label] < holes or backdrop[patch].mean() < 0.5:
            solid |= patch
    pixels[~solid] = 0
    pixels[solid, 3] = 255
    return pixels


def finished(pixels: np.ndarray, out: tuple[int, int]) -> Image.Image:
    """Scale to `out`, harden the edge and outline it in ink (the bottom row is left as cut)."""
    image = Image.fromarray(pixels, "RGBA").resize(out, Image.Resampling.LANCZOS)
    hard = np.asarray(image).copy()
    hard[..., 3] = np.where(hard[..., 3] > 140, 255, 0)
    hard[hard[..., 3] == 0] = 0
    return inked(Image.fromarray(hard, "RGBA"))


def boxed(centre_x: int, top: int, size: tuple[int, int]) -> tuple[int, int, int, int]:
    return (centre_x - size[0] // 2, top, centre_x - size[0] // 2 + size[0], top + size[1])


# --- scene ---------------------------------------------------------------------------------

SCENE_BOX = (330, 0, 1044, 768)
BG_COLOURS = 96


def background() -> Image.Image:
    scene = empty.crop(SCENE_BOX).resize((160 * SCALE, 172 * SCALE), Image.Resampling.LANCZOS)
    return scene.quantize(BG_COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)

# --- walking in the robe: sheet 23, top row ------------------------------------------------
# Frames: walk right, carrying the bucket, waving, walking away, front with towel.
WALK_OUT = (18 * SCALE, 26 * SCALE)
WALK_BOX = (228, 330)  # 72x104 at 0.315
WALK_TOP = 44
WALK_CELLS = [(50, 236), (325, 494), (600, 810), (893, 1067), (1163, 1320)]
WALK_CENTRES = [150, 428, 697, 978, 1240]


def walker(index: int) -> Image.Image:
    box = boxed(WALK_CENTRES[index], WALK_TOP, WALK_BOX)
    x0, x1 = WALK_CELLS[index]
    pixels = cut(robe, box, (x0, WALK_TOP, x1, WALK_TOP + WALK_BOX[1]))
    return finished(cleaned(pixels, below=345 - WALK_TOP, shadow=True), WALK_OUT)


def walk_frames():
    return [walker(i) for i in range(5)]

# --- heads above the water: sheets 19 and 20 ---------------------------------------------
# Each window runs from about 70 above his eyes to 85 below them, where it is cut flat: the game
# sinks this edge into the pool. `keep` (window coordinates) traces him and leaves out the rocks
# behind his shoulders and arms that run out of the window; what is left of the rocks below
# `below`, the water and the steam is dropped by colour.
HEAD_OUT = (16 * SCALE, 14 * SCALE)
HEAD_BOX = (177, 155)
HEADS = [
    # relaxed, eyes closed
    (relaxed, 680, 15, [(0, 0), (177, 0), (177, 100), (165, 155), (0, 155), (0, 127), (30, 121), (60, 115),
                        (75, 108), (52, 98), (45, 80), (0, 80)], {"below": 90, "rocks": True, "water": True}),
    # towel on head, happy
    (relaxed, 128, 15, [(0, 0), (177, 0), (177, 80), (140, 80), (135, 95), (130, 108), (150, 118), (177, 121),
                        (177, 135), (150, 155), (0, 155), (0, 134), (30, 125), (60, 112), (65, 100), (55, 90), (0, 90)],
     {"below": 90, "rocks": True, "water": True}),
    # chilly, purple: his arms crossed end where the snowy rocks begin
    (cold_hot, 405, 25, [(0, 0), (177, 0), (177, 95), (153, 97), (153, 155), (37, 155), (37, 97), (0, 95)], {}),
    # frozen blue, with shiver marks around him that go too
    (cold_hot, 705, 27, [(31, 0), (137, 0), (137, 92), (145, 98), (145, 155), (32, 155), (32, 98), (36, 92),
                         (31, 60)], {"reach": 2}),
    # hot red, wiping his brow
    (cold_hot, 972, 22, [(25, 0), (177, 0), (177, 100), (150, 103), (135, 125), (133, 155), (25, 155), (25, 130),
                         (48, 97), (25, 92)], {"below": 90, "rocks": True, "water": True}),
    # overheated, dizzy, towel slipping
    (cold_hot, 1280, 26, [(0, 0), (150, 0), (150, 76), (136, 96), (131, 118), (143, 141), (143, 155), (0, 155),
                          (0, 118), (30, 112), (42, 98), (42, 84), (0, 80)], {"below": 80, "rocks": True, "water": True}),
]


def head(sheet, centre_x, top, keep, options) -> Image.Image:
    pixels = cut(sheet, boxed(centre_x, top, HEAD_BOX), colours=SOAK_GREYS)
    return finished(cleaned(pixels, steam=HEAD_BOX[1], keep=keep, **options), HEAD_OUT)


def head_frames():
    return [head(*spec) for spec in HEADS]

# --- portraits: whole soak frames with their rocks and water ------------------------------
PORTRAIT_OUT = (56 * SCALE, 56 * SCALE)
PORTRAIT_BOX = 306
PORTRAIT_TOP = 6
# (sheet, frame cell x0, x1) along the top rows.
CELLS = [(11, 286), (303, 544), (572, 836), (860, 1100), (1123, 1358)]
PORTRAITS = [
    (relaxed, 2), (relaxed, 0), (relaxed, 1), (relaxed, 3), (relaxed, 4),
    (cold_hot, 0), (cold_hot, 1), (cold_hot, 2), (cold_hot, 3), (cold_hot, 4),
]


def portrait(sheet, column) -> Image.Image:
    x0, x1 = CELLS[column]
    centre = (x0 + x1) // 2
    box = boxed(centre, PORTRAIT_TOP, (PORTRAIT_BOX, PORTRAIT_BOX))
    pixels = cut(sheet, box, (x0 - 6, PORTRAIT_TOP, x1 + 6, PORTRAIT_TOP + PORTRAIT_BOX), SOAK_GREYS)
    # The snowy rocks are as pale as steam: only the warm frames lose their wisps.
    steam = 130 if sheet is relaxed or column >= 3 else 0
    return finished(cleaned(pixels, steam=steam), PORTRAIT_OUT)


def portrait_frames():
    return [portrait(*spec) for spec in PORTRAITS]

# --- other bathers' heads: sheet 18 --------------------------------------------------------
# The scene's own bathers, small (an art pixel is three image pixels). Each window is cut flat
# at its bottom, just above the water; `keep` traces the head and shoulders and leaves out the
# rocks behind them; the water around them goes by colour (and their teal-dark outline with it,
# which inked() draws back).
GUEST_OUT = (12 * SCALE, 12 * SCALE)
GUEST_BOX = 57
GUESTS = [
    # centre x, top, keep
    (348, 415, [(10, 4), (48, 4), (50, 20), (49, 42), (50, 50), (50, 57), (8, 57), (10, 48), (7, 30), (8, 15)]),
    (433, 408, [(14, 6), (42, 6), (48, 14), (50, 30), (52, 45), (53, 57), (10, 57), (10, 45), (10, 30), (12, 14)]),
    (1037, 530, [(8, 8), (35, 3), (53, 5), (53, 20), (48, 35), (50, 48), (50, 57), (8, 57), (9, 45), (8, 20)]),
    (864, 615, [(10, 8), (50, 8), (55, 20), (55, 33), (50, 45), (50, 57), (18, 57), (18, 47), (8, 35)]),
    (870, 395, [(12, 8), (30, 3), (45, 8), (50, 20), (50, 45), (53, 57), (8, 57), (10, 45), (10, 20)]),
    (835, 207, [(16, 8), (45, 8), (46, 20), (44, 40), (50, 50), (50, 57), (8, 57), (12, 50), (15, 40), (14, 20)]),
]


def guest(centre_x, top, keep) -> Image.Image:
    pixels = cut(bathers, boxed(centre_x, top, (GUEST_BOX, GUEST_BOX)))
    return finished(cleaned(pixels, water=True, keep=keep, peel=2), GUEST_OUT)


def guest_frames():
    return [guest(*spec) for spec in GUESTS]

# --- props: sheet 19, bottom row ------------------------------------------------------------
PROP_OUT = (16 * SCALE, 12 * SCALE)
PROP_BOX = (128, 96)
PROP_CELLS = [(436, 531), (552, 657), (678, 755), (775, 858), (879, 967)]  # bucket, tray, sake, towel, ladle


def prop(x0, x1) -> Image.Image:
    centre = (x0 + x1) // 2
    box = boxed(centre, 662, PROP_BOX)
    box = (box[0], 758 - PROP_BOX[1] + 4, box[2], 762)
    pixels = cut(relaxed, box, (x0, box[1], x1, box[3]), SOAK_GREYS)
    return finished(cleaned(pixels), PROP_OUT)


def prop_frames():
    return [prop(*cell) for cell in PROP_CELLS]

# --- totonou cheer: sheet 22, top row, first frame ----------------------------------------
CHEER_OUT = (40 * SCALE, 40 * SCALE)
def cheer_frame():
    pixels = cut(milk, boxed(146, 22, (356, 356)), (8, 22, 292, 378))
    return finished(cleaned(pixels, below=345 - 22, shadow=True, share=0.012), CHEER_OUT)

# --- output


def main() -> None:
    portraits = portrait_frames()
    # Keyed by the preview's name; exported from assets.js as NAME_IMG.
    # TODO: art for the secret massage cutscene (main.ts draws stand-ins until these exist; sizes at 4x):
    #   "massage_panels" 2560x688 (four 640x688 panels), "massage_room" 640x688,
    #   "ladies" strip of 96x160 frames (9), "couple_samue" strip of 320x320 frames (3).
    #   See "render: the secret massage" in src/games/onsensei/main.ts for what each frame shows.
    # TODO: art for the dumpling he turns into while scalding (in play, and in the cooked ending
    #   when he loses overheated), exported as "dumpling" (DUMPLING_IMG): a strip of 96x96 frames
    #   (6, or 7): 0-3 him turning into a dumpling, 4-5 the steaming dumpling, 6 (optional) the
    #   dumpling mid-hop. See "render: cooked" in src/games/onsensei/main.ts for what each frame shows.
    images = {
        "bg": background(),
        "walk": sheet_of(walk_frames(), 64),
        "head": sheet_of(head_frames(), 64),
        "portrait": sheet_of(portraits, 64),
        "guest": sheet_of(guest_frames(), 48),
        "prop": sheet_of(prop_frames(), 64),
        "cheer": sheet_of([cheer_frame()], 64),
    }
    PREVIEW.mkdir(parents=True, exist_ok=True)
    for name, image in images.items():
        image.save(PREVIEW / f"onsensei-{name}.png", optimize=True)

    # Cover: the empty onsen with him relaxing in front of it.
    cover = empty.crop((330, 60, 1044, 774 - 6)).resize((320, 320), Image.Resampling.LANCZOS).convert("RGBA")
    hero = portraits[0].resize((240, 240), Image.Resampling.NEAREST)
    cover.alpha_composite(hero, (40, 84))
    COVER.parent.mkdir(parents=True, exist_ok=True)
    cover.convert("RGB").save(COVER, optimize=True)

    uris = {name: data_uri(image) for name, image in images.items()}
    for name, uri in uris.items():
        print(f"{name:12} {images[name].size[0]:4}x{images[name].size[1]:<4} {len(uri) // 1024:4} KB data URI")
    print(f"{'total':12} {sum(len(u) for u in uris.values()) // 1024:14} KB")

    exports = {f"{name.upper()}_IMG": uri for name, uri in uris.items()}
    size = write_assets(ASSETS, exports, "tools/build_onsensei.py")
    print(f"{ASSETS.relative_to(ROOT)} {size // 1024} KB")


if __name__ == "__main__":
    main()
