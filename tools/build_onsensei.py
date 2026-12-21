"""Rebuild Onsensei's images from the art sheets and embed them in the game.

    python3 tools/build_onsensei.py

Sprites are stored at 4x the game's 160x240 world, which is the canvas's real resolution.
Writes previews to art/preview/onsensei-*.png, the cover to public/covers/onsensei.png and the
game's images, as data URIs, to src/games/onsensei/assets.js (imported by page.ts).
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from sprites import (
    cutout,
    data_uri,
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

# Flow-generated sheets
flow_dumpling = load("930-onsensei-dumpling.jpg")
flow_cast = load("931-onsensei-cast.jpg")
flow_massage = load("932-onsensei-massage.jpg")
flow_extras = load("933-onsensei-extras.jpg")

# The soak sheets' backdrop is a flat grey, but their pool water covers enough of the sheet that
# backdrop_colours() takes it for backdrop too: name the greys explicitly.
SOAK_GREYS = np.array([[185, 185, 175], [185, 185, 185], [185, 195, 185], [195, 195, 185]])
FLOW_GREY = np.array([[214, 214, 214]])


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
    """Drops scenery from a cutout and makes the figure solid."""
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
    if rocks or water or shadow:
        near = solid & ~scenery & ~ink
        for _ in range(5):
            near = grown(near)
        solid &= ~scenery & ~(ink & ~near & zone)
    else:
        solid &= ~scenery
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
    if sizes.max() > 0:
        solid = np.isin(labels, np.nonzero(sizes >= sizes.max() * share)[0])
    border = np.zeros_like(solid)
    border[0] = border[-1] = True
    border[:, 0] = border[:, -1] = True
    outside = reached(border & ~solid, ~solid)
    hole = ~solid & ~outside
    labels, sizes = regions(hole)
    backdrop = (saturation < 22) & (lightness > 150) & (lightness < 196) & ((r + g) / 2 - b < 10)
    for label in np.nonzero(sizes)[0]:
        patch = labels == label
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


def cut_flow_cell(
    sheet: Image.Image,
    row: int,
    col: int,
    out: tuple[int, int],
    *,
    align_bottom: bool = False,
    tolerance: int = 20,
    keep_all: bool = False,
) -> Image.Image:
    """Cut one sprite from a 2x4 Flow sheet on #D4D4D4 grey and fit cleanly into `out`."""
    cw = sheet.width // 4
    ch = sheet.height // 2
    x0, y0 = col * cw, row * ch
    rgba = np.asarray(cutout(sheet, (x0, y0, x0 + cw, y0 + ch), tolerance, FLOW_GREY)).copy()
    solid = rgba[..., 3] > 0
    if not keep_all:
        # Keep significant patches (drops stray 1-px JPEG dust)
        labels, sizes = regions(solid)
        sizes[0] = 0
        if sizes.max() > 0:
            solid = np.isin(labels, np.nonzero(sizes >= max(25, int(sizes.max() * 0.015)))[0])
    rgba[~solid] = 0
    rgba[solid, 3] = 255
    ys, xs = np.nonzero(solid)
    if len(ys) == 0:
        return Image.new("RGBA", out, (0, 0, 0, 0))
    crop = Image.fromarray(rgba[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1], "RGBA")
    pad = 4
    avail_w = max(1, out[0] - pad * 2)
    avail_h = max(1, out[1] - pad * 2)
    scale = min(avail_w / crop.width, avail_h / crop.height)
    nw = max(1, round(crop.width * scale))
    nh = max(1, round(crop.height * scale))
    resized = crop.resize((nw, nh), Image.Resampling.LANCZOS)
    arr = np.asarray(resized).copy()
    arr[..., 3] = np.where(arr[..., 3] > 128, 255, 0)
    arr[arr[..., 3] == 0] = 0
    canvas = Image.new("RGBA", out, (0, 0, 0, 0))
    px = (out[0] - nw) // 2
    py = (out[1] - nh - pad // 2) if align_bottom else (out[1] - nh) // 2
    canvas.paste(Image.fromarray(arr, "RGBA"), (px, py))
    return canvas


def boxed(centre_x: int, top: int, size: tuple[int, int]) -> tuple[int, int, int, int]:
    return (centre_x - size[0] // 2, top, centre_x - size[0] // 2 + size[0], top + size[1])


# --- scene ---------------------------------------------------------------------------------

SCENE_BOX = (330, 0, 1044, 768)
BG_SIZE = (160 * SCALE, 172 * SCALE)
BG_COLOURS = 96


def background_rgb() -> Image.Image:
    return empty.crop(SCENE_BOX).resize(BG_SIZE, Image.Resampling.LANCZOS)


def background() -> Image.Image:
    return background_rgb().quantize(BG_COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def _shoji_glow_mask(w: int, h: int) -> np.ndarray:
    """Soft radial glow mask over the house's shoji panes and doorway."""
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    # Left shoji, doorway under noren, right shoji (in 160x172 world coords * SCALE)
    d.rectangle([10 * SCALE, 22 * SCALE, 27 * SCALE, 48 * SCALE], fill=210)
    d.rectangle([28 * SCALE, 22 * SCALE, 58 * SCALE, 42 * SCALE], fill=165)
    d.rectangle([60 * SCALE, 10 * SCALE, 80 * SCALE, 40 * SCALE], fill=210)
    # Subtle spill onto the wooden deck
    d.ellipse([20 * SCALE, 38 * SCALE, 78 * SCALE, 68 * SCALE], fill=110)
    mask = mask.filter(ImageFilter.GaussianBlur(radius=6 * SCALE))
    return np.asarray(mask, dtype=np.float32) / 255.0


def background_dusk(base: Image.Image) -> Image.Image:
    arr = np.asarray(base, dtype=np.float32)
    # Warm golden-amber sunset grade
    out = np.empty_like(arr)
    out[..., 0] = arr[..., 0] * 1.07 + 8
    out[..., 1] = arr[..., 1] * 0.90 + 2
    out[..., 2] = arr[..., 2] * 0.74
    # Warm shoji lantern glow
    glow = _shoji_glow_mask(base.width, base.height)[..., None]
    amber = np.array([255.0, 200.0, 110.0], dtype=np.float32)
    out = out * (1.0 - glow * 0.42) + amber * (glow * 0.42)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")
    return img.quantize(72, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def background_night(base: Image.Image) -> Image.Image:
    arr = np.asarray(base, dtype=np.float32)
    # Serene moonlit indigo grade
    out = np.empty_like(arr)
    out[..., 0] = arr[..., 0] * 0.44 + 4
    out[..., 1] = arr[..., 1] * 0.48 + 8
    out[..., 2] = arr[..., 2] * 0.76 + 18
    # Bright warm amber shoji glow & deck lantern pools
    glow = _shoji_glow_mask(base.width, base.height)[..., None]
    warm = np.array([255.0, 186.0, 88.0], dtype=np.float32)
    out = out * (1.0 - glow * 0.68) + warm * (glow * 0.68)
    # Soft lantern pool on the hanging stone lantern (left bottom) and deck post
    lamps = Image.new("L", (base.width, base.height), 0)
    ld = ImageDraw.Draw(lamps)
    ld.ellipse([2 * SCALE, 56 * SCALE, 18 * SCALE, 76 * SCALE], fill=170)
    ld.ellipse([22 * SCALE, 134 * SCALE, 44 * SCALE, 158 * SCALE], fill=160)
    lm = np.asarray(lamps.filter(ImageFilter.GaussianBlur(radius=5 * SCALE)), dtype=np.float32)[..., None] / 255.0
    out = out * (1.0 - lm * 0.5) + warm * (lm * 0.5)
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")
    return img.quantize(72, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def background_snow(base: Image.Image) -> Image.Image:
    arr = np.asarray(base, dtype=np.float32)
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    # Detect teal pool water so it stays crisp and free of snow paint
    is_water = (g > 150) & (b > 140) & ((b - r) > 8) & ((g - r) > 12)
    # Smooth cool winter grade (no scanlines, no checkerboard)
    out = np.empty_like(arr)
    out[..., 0] = r * 0.92 + 12
    out[..., 1] = g * 0.96 + 14
    out[..., 2] = b * 1.06 + 20
    lum = (r + g + b) / 3.0
    snow_col = np.array([235.0, 246.0, 255.0], dtype=np.float32)
    # Soft solid snow dusting on mossy greens (excluding water)
    is_moss = (g > r + 10) & (g > b + 6) & ~is_water
    moss_blend = is_moss[..., None].astype(np.float32) * 0.55
    out = out * (1.0 - moss_blend) + snow_col * moss_blend
    # Crisp thin frost highlights along upper edges of dark rock rims & roof tiles
    dark = (lum < 115) & ~is_water
    d_down = np.zeros_like(dark)
    d_down[2:] = dark[:-2]
    is_edge = ~dark & d_down & ~is_water & (lum < 165)
    edge_blend = is_edge[..., None].astype(np.float32) * 0.65
    out = out * (1.0 - edge_blend) + snow_col * edge_blend
    img = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8), "RGB")
    return img.quantize(72, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


# --- walking in the robe: sheet 23 ------------------------------------------------
WALK_OUT = (18 * SCALE, 26 * SCALE)
WALK_BOX = (228, 330)
WALK_TOP = 44
WALK_CELLS = [(50, 236), (325, 494), (600, 810), (893, 1067), (1163, 1320)]
WALK_CENTRES = [150, 428, 697, 978, 1240]

WALK_HER_TOP = 408
WALK_HER_CELLS = [(60, 216), (318, 514), (610, 792), (892, 1055), (1128, 1338)]
WALK_HER_CENTRES = [137, 416, 700, 973, 1232]


def walker(index: int, top: int, cells, centres) -> Image.Image:
    box = boxed(centres[index], top, WALK_BOX)
    x0, x1 = cells[index]
    pixels = cut(robe, box, (x0, top, x1, top + WALK_BOX[1]))
    return finished(cleaned(pixels, below=300, shadow=True), WALK_OUT)


def walk_frames():
    return [walker(i, WALK_TOP, WALK_CELLS, WALK_CENTRES) for i in range(5)]


def walk_her_frames():
    return [walker(i, WALK_HER_TOP, WALK_HER_CELLS, WALK_HER_CENTRES) for i in range(5)]


# --- heads above the water: sheets 19 and 20 ---------------------------------------------
HEAD_OUT = (16 * SCALE, 14 * SCALE)
HEAD_BOX = (177, 155)
HEADS = [
    (relaxed, 680, 15, [(0, 0), (177, 0), (177, 100), (165, 155), (0, 155), (0, 127), (30, 121), (60, 115),
                        (75, 108), (52, 98), (45, 80), (0, 80)], {"below": 90, "rocks": True, "water": True}),
    (relaxed, 128, 15, [(0, 0), (177, 0), (177, 80), (140, 80), (135, 95), (130, 108), (150, 118), (177, 121),
                        (177, 135), (150, 155), (0, 155), (0, 134), (30, 125), (60, 112), (65, 100), (55, 90), (0, 90)],
     {"below": 90, "rocks": True, "water": True}),
    (cold_hot, 405, 25, [(0, 0), (177, 0), (177, 95), (153, 97), (153, 155), (37, 155), (37, 97), (0, 95)], {}),
    (cold_hot, 705, 27, [(31, 0), (137, 0), (137, 92), (145, 98), (145, 155), (32, 155), (32, 98), (36, 92),
                         (31, 60)], {"reach": 2}),
    (cold_hot, 972, 22, [(25, 0), (177, 0), (177, 100), (150, 103), (135, 125), (133, 155), (25, 155), (25, 130),
                         (48, 97), (25, 92)], {"below": 90, "rocks": True, "water": True}),
    (cold_hot, 1280, 26, [(0, 0), (150, 0), (150, 76), (136, 96), (131, 118), (143, 141), (143, 155), (0, 155),
                          (0, 118), (30, 112), (42, 98), (42, 84), (0, 80)], {"below": 80, "rocks": True, "water": True}),
]

# Her heads: row 2 of sheets 19 & 20
HER_KEEP_STD = [(26, 0), (150, 0), (150, 92), (140, 155), (36, 155), (26, 92)]
HER_KEEP_WIDE = [(16, 0), (160, 0), (160, 95), (152, 155), (22, 155), (16, 95)]
HEADS_HER = [
    (relaxed, 702, 362, HER_KEEP_WIDE, {"below": 95, "rocks": True, "water": True, "protect": (36, 0, 140, 155)}),
    (relaxed, 148, 362, HER_KEEP_STD, {"below": 95, "rocks": True, "water": True, "protect": (44, 0, 132, 155)}),
    (cold_hot, 424, 362, HER_KEEP_STD, {"below": 95, "rocks": True, "water": True, "protect": (44, 0, 132, 155)}),
    (cold_hot, 705, 362, HER_KEEP_STD, {"below": 95, "rocks": True, "water": True, "protect": (44, 0, 132, 155)}),
    (cold_hot, 980, 360, HER_KEEP_WIDE, {"below": 95, "rocks": True, "water": True, "protect": (36, 0, 140, 155)}),
    (cold_hot, 1244, 358, HER_KEEP_WIDE, {"below": 95, "rocks": True, "water": True, "protect": (36, 0, 140, 155)}),
]


def head(sheet, centre_x, top, keep, options) -> Image.Image:
    pixels = cut(sheet, boxed(centre_x, top, HEAD_BOX), colours=SOAK_GREYS)
    return finished(cleaned(pixels, steam=HEAD_BOX[1], keep=keep, **options), HEAD_OUT)


def head_frames():
    return [head(*spec) for spec in HEADS]


def head_her_frames():
    return [head(*spec) for spec in HEADS_HER]


# --- portraits: whole soak frames with their rocks and water ------------------------------
PORTRAIT_OUT = (56 * SCALE, 56 * SCALE)
PORTRAIT_BOX = 306
PORTRAIT_TOP = 6
PORTRAIT_HER_TOP = 342
CELLS = [(11, 286), (303, 544), (572, 836), (860, 1100), (1123, 1358)]
PORTRAITS = [
    (relaxed, 2), (relaxed, 0), (relaxed, 1), (relaxed, 3), (relaxed, 4),
    (cold_hot, 0), (cold_hot, 1), (cold_hot, 2), (cold_hot, 3), (cold_hot, 4),
]


def portrait(sheet, column, top: int = PORTRAIT_TOP) -> Image.Image:
    x0, x1 = CELLS[column]
    centre = (x0 + x1) // 2
    box = boxed(centre, top, (PORTRAIT_BOX, PORTRAIT_BOX))
    pixels = cut(sheet, box, (x0 - 6, top, x1 + 6, top + PORTRAIT_BOX), SOAK_GREYS)
    steam = 130 if sheet is relaxed or column >= 3 else 0
    return finished(cleaned(pixels, steam=steam), PORTRAIT_OUT)


def portrait_frames():
    return [portrait(*spec) for spec in PORTRAITS]


def portrait_her_frames():
    return [portrait(*spec, top=PORTRAIT_HER_TOP) for spec in PORTRAITS]


# --- other bathers' heads: sheet 18 --------------------------------------------------------
GUEST_OUT = (12 * SCALE, 12 * SCALE)
GUEST_BOX = 57
GUESTS = [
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
PROP_CELLS = [(436, 531), (552, 657), (678, 755), (775, 858), (879, 967)]


def prop(x0, x1) -> Image.Image:
    centre = (x0 + x1) // 2
    box = boxed(centre, 662, PROP_BOX)
    box = (box[0], 758 - PROP_BOX[1] + 4, box[2], 762)
    pixels = cut(relaxed, box, (x0, box[1], x1, box[3]), SOAK_GREYS)
    return finished(cleaned(pixels), PROP_OUT)


def prop_frames():
    return [prop(*cell) for cell in PROP_CELLS]


# --- totonou cheer & seated milk poses: sheet 22 ----------------------------------------
CHEER_OUT = (40 * SCALE, 40 * SCALE)


def cheer_frame():
    pixels = cut(milk, boxed(146, 22, (356, 356)), (8, 22, 292, 378))
    return finished(cleaned(pixels, below=323, shadow=True, share=0.012), CHEER_OUT)


def cheer_her_frame():
    pixels = cut(milk, boxed(137, 392, (356, 356)), (6, 387, 272, 760))
    return finished(cleaned(pixels, below=315, shadow=True, share=0.012), CHEER_OUT)


def milk_vignette(box: tuple[int, int, int, int]) -> Image.Image:
    """Crisp framed pixel vignette of him/her sitting on the deck drinking cold milk."""
    crop = milk.crop(box).resize((100, 100), Image.Resampling.LANCZOS).convert("RGBA")
    out = Image.new("RGBA", (104, 104), (26, 16, 32, 255))
    out.paste(crop, (2, 2))
    return out


# --- Flow-generated sheets --------------------------------------------------------------
def dumpling_frames():
    # 0 boil, 1 swell, 2 steam ball, 3 poof, 4 happy dumpling, 5 steam dumpling, 6 mid-hop
    specs = [(0, 0), (0, 1), (0, 2), (0, 3), (1, 0), (1, 1), (1, 2)]
    return [cut_flow_cell(flow_dumpling, r, c, (96, 96), align_bottom=(r == 0 and c < 2 or r == 1)) for r, c in specs]


def massage_panels_sheet() -> Image.Image:
    boxes = [
        (30, 31, 1342, 748),
        (1377, 31, 2689, 748),
        (30, 782, 1342, 1499),
        (1377, 782, 2689, 1499),
    ]
    pw, ph = 640, 352  # 160x88 world (matches ~1.83 aspect with zero clipping!)
    strip = Image.new("RGB", (pw * 4, ph))
    for i, b in enumerate(boxes):
        panel = flow_massage.crop(b).resize((pw, ph), Image.Resampling.LANCZOS)
        strip.paste(panel, (i * pw, 0))
    return strip.quantize(80, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)


def monkey_frames():
    # 0 stepA, 1 stepB, 2 sit in water, 3 flee with towel
    return [cut_flow_cell(flow_cast, 0, c, (56, 56), align_bottom=True) for c in range(4)]


def attendant_frames():
    # 0 watch, 1 bow, 2 scold
    return [cut_flow_cell(flow_cast, 1, c, (56, 88), align_bottom=True) for c in range(3)]


def sakura_branch_image() -> Image.Image:
    return cut_flow_cell(flow_extras, 0, 1, (180, 120), align_bottom=False)


def extras_frames():
    # 0 capybara w/ yuzu, 1 yuzu cluster, 2 raw egg basket, 3 golden egg basket,
    # 4 overcooked egg basket, 5 milk crate, 6 bamboo spout
    return [
        cut_flow_cell(flow_extras, 0, 0, (64, 64), align_bottom=True),
        cut_flow_cell(flow_extras, 0, 2, (64, 64), align_bottom=False),
        cut_flow_cell(flow_dumpling, 1, 3, (64, 64), align_bottom=True),
        cut_flow_cell(flow_extras, 0, 3, (64, 64), align_bottom=True),
        cut_flow_cell(flow_extras, 1, 0, (64, 64), align_bottom=True),
        cut_flow_cell(flow_cast, 1, 3, (64, 64), align_bottom=True),
        cut_flow_cell(flow_extras, 1, 3, (64, 64), align_bottom=False),
    ]


# --- output -----------------------------------------------------------------------------


def main() -> None:
    base_bg = background_rgb()
    portraits = portrait_frames()
    images = {
        "bg": base_bg.quantize(BG_COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE),
        "bg_dusk": background_dusk(base_bg),
        "bg_night": background_night(base_bg),
        "bg_snow": background_snow(base_bg),
        "walk": sheet_of(walk_frames(), 64),
        "walk_her": sheet_of(walk_her_frames(), 64),
        "head": sheet_of(head_frames(), 64),
        "head_her": sheet_of(head_her_frames(), 64),
        "portrait": sheet_of(portraits, 64),
        "portrait_her": sheet_of(portrait_her_frames(), 64),
        "guest": sheet_of(guest_frames(), 48),
        "prop": sheet_of(prop_frames(), 64),
        "cheer": sheet_of([cheer_frame()], 64),
        "cheer_her": sheet_of([cheer_her_frame()], 64),
        "milk_him": milk_vignette((1104, 14, 1372, 366)),
        "milk_her": milk_vignette((1104, 390, 1372, 756)),
        "dumpling": sheet_of(dumpling_frames(), 64),
        "massage_panels": massage_panels_sheet(),
        "monkey": sheet_of(monkey_frames(), 64),
        "attendant": sheet_of(attendant_frames(), 64),
        "sakura_branch": sakura_branch_image().quantize(64, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE),
        "extras": sheet_of(extras_frames(), 64),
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
        print(f"{name:15} {images[name].size[0]:4}x{images[name].size[1]:<4} {len(uri) // 1024:4} KB data URI")
    print(f"{'total':15} {sum(len(u) for u in uris.values()) // 1024:14} KB")

    exports = {f"{name.upper()}_IMG": uri for name, uri in uris.items()}
    size = write_assets(ASSETS, exports, "tools/build_onsensei.py")
    print(f"{ASSETS.relative_to(ROOT)} {size // 1024} KB")


if __name__ == "__main__":
    main()
