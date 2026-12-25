"""Rebuild Omakasher's images from the art sheets and embed them in the game.

    python3 tools/build_omakasher.py

Dishes are cut from the four food sheets at one shared scale, so a cup stays smaller than a sushi
board, and packed into one atlas. The room comes from the kaiseki sheets: the empty room is the
background and the diner's own hands (with chopsticks) are what the seated view adds to it.
Writes previews to art/preview/omakasher-*.png, the cover to public/covers/omakasher.png and the
images, as data URIs, to src/games/omakasher/assets.js (imported by the game's main.ts).
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from sprites import data_uri, frame, grown, inked, opened, reached, regions, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/omakasher/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/omakasher.png"


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


SHEETS = {
    24: load("24-food-classics.jpg"),
    25: load("25-food-kaiseki.jpg"),
    26: load("26-food-kaiseki-b.jpg"),
    27: load("27-food-meat.jpg"),
}
room = load("28-kaiseki-room.jpg")
seated = load("29-kaiseki-room-seated.jpg")

# --- dishes --------------------------------------------------------------------------------
# One scale for every dish (source px -> atlas px), so their sizes compare as they do on the sheets.
DISH_SCALE = 0.5
CELL = (144, 128)
COLUMNS = 8
FOOT = 4  # every dish stands this far above the bottom of its cell
DISH_COLOURS = 64

# (id, sheet, source box x0, y0, x1, y1, options). The box holds the whole dish (and the little
# dishes that go with it) and nothing of its neighbours. Options:
#   keep: polygon (box coordinates) outside which everything goes, where a box can't separate
#         a dish from a neighbour or a stray item;
#   share: islands smaller than this share of the biggest go (default 0.04);
#   steam: how many rows from the top may hold steam wisps (999: all of them, for bowls whose
#          outline is closed all round);
#   gaps: smallest patch of backdrop enclosed by the artwork that is cut out as a gap (none by
#         default: bowls and plates have insides of much the backdrop's grey).
DISHES = [
    ("ramen_chashu", 27, 40, 24, 272, 244, {"steam": 999}),
    ("gyudon", 24, 332, 40, 536, 232, {}),
    ("miso", 24, 612, 4, 776, 220, {"steam": 999}),
    ("bento", 24, 832, 36, 1092, 228, {}),
    ("tempura_udon", 24, 1128, 16, 1336, 232, {"steam": 999}),
    ("sushi", 24, 20, 240, 284, 416, {}),
    ("sashimi_a", 24, 308, 236, 552, 424, {}),
    ("ebi_tempura", 24, 576, 224, 816, 424, {}),
    ("takoyaki", 24, 840, 232, 1084, 424, {}),
    ("gyoza", 24, 1116, 248, 1348, 412, {}),
    ("onigiri", 24, 44, 436, 260, 600, {}),
    ("yakitori", 24, 312, 448, 552, 608, {"gaps": 150}),
    ("dango", 24, 612, 444, 808, 590, {"gaps": 150}),
    ("taiyaki", 24, 880, 448, 1060, 596, {}),
    ("edamame", 24, 1156, 456, 1312, 596, {}),
    ("tamagoyaki", 24, 204, 632, 408, 768, {}),
    ("curry", 24, 452, 632, 636, 768, {}),
    ("green_tea", 24, 705, 600, 800, 768, {"steam": 999}),
    ("sake_bottle", 24, 876, 608, 1000, 768, {"gaps": 150}),
    ("tofu", 25, 60, 36, 236, 232, {}),
    ("hassun_shrimp", 25, 296, 24, 544, 220, {}),
    ("sashimi_b", 25, 575, 18, 845, 232, {"keep": [(0, 0), (270, 0), (270, 214), (170, 214), (170, 186), (0, 186)]}),
    ("suimono", 25, 872, 56, 1120, 214, {"steam": 999}),
    ("chawan_shrimp", 25, 1140, 32, 1348, 232, {}),
    ("nimono", 25, 44, 244, 252, 428, {}),
    ("ayu", 25, 280, 260, 568, 412, {}),
    ("nabe", 25, 605, 210, 795, 430, {"steam": 999}),
    ("tempura_mori", 25, 852, 222, 1112, 448, {}),
    ("sunomono_tako", 25, 1152, 260, 1320, 444, {}),
    ("beef_kabocha", 25, 44, 436, 252, 616, {}),
    ("takikomi", 25, 612, 440, 788, 616, {"steam": 999}),
    ("tsukemono", 25, 872, 452, 1074, 597, {}),
    ("akadashi", 25, 1152, 450, 1316, 600, {"steam": 999}),
    ("wagashi", 25, 44, 640, 208, 768, {}),
    ("melon", 25, 244, 632, 400, 766, {"keep": [(0, 0), (140, 0), (140, 52), (150, 70), (150, 134), (0, 134)]}),
    ("matcha", 25, 492, 620, 648, 768, {"steam": 999}),
    ("teapot", 25, 858, 593, 1072, 768, {"gaps": 150, "steam": 999}),
    ("sake_set", 25, 1126, 603, 1336, 768, {}),
    ("kakuni", 26, 60, 0, 244, 228, {"steam": 999}),
    ("tonjiru", 26, 336, 4, 512, 228, {"steam": 999}),
    ("buta_shabu", 26, 542, 80, 714, 214, {"keep": [(0, 0), (158, 0), (158, 12), (172, 14), (172, 134), (0, 134)]}),
    ("kushikatsu", 26, 864, 48, 1112, 220, {"gaps": 150}),
    ("chawan_chicken", 26, 1136, 28, 1350, 224, {}),
    ("shogayaki", 26, 40, 236, 264, 428, {}),
    ("steak", 26, 296, 252, 552, 412, {}),
    ("tonkatsu", 26, 864, 236, 1096, 428, {}),
    ("sashimi_tako", 26, 1138, 228, 1336, 420, {}),
    ("clam_soup", 26, 60, 436, 244, 616, {}),
    ("unagi", 26, 888, 444, 1076, 616, {}),
    ("sanma_hassun", 26, 48, 620, 252, 748, {"gaps": 20}),
    ("nimono_b", 26, 324, 616, 496, 768, {}),
    ("tsukemono_b", 26, 528, 644, 660, 756, {}),
    ("nerikiri", 26, 700, 644, 840, 756, {}),
    ("kaki_wine", 26, 1124, 608, 1332, 768, {"gaps": 150}),
    ("katsudon", 27, 316, 36, 536, 244, {}),
    ("katsu_curry", 27, 568, 48, 840, 228, {}),
    ("okonomiyaki", 27, 304, 248, 544, 432, {}),
    ("negima", 27, 572, 260, 832, 416, {"gaps": 150}),
    ("katsu_sando", 27, 44, 436, 264, 628, {}),
    ("nikuman", 27, 320, 444, 528, 636, {"steam": 999}),
    ("omurice", 27, 864, 456, 1096, 628, {}),
]


def backdrop(sheet: Image.Image) -> np.ndarray:
    """The sheet's flat grey: the median colour of its border."""
    full = np.asarray(sheet).astype(int)
    edge = np.concatenate([full[:4].reshape(-1, 3), full[-4:].reshape(-1, 3)])
    return np.median(edge, axis=0)


BACKDROPS = {number: backdrop(sheet) for number, sheet in SHEETS.items()}


def scenery(rgb: np.ndarray, grey: np.ndarray, steam_rows: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Pixels that may be backdrop, drop shadow or steam; those plus the JPEG blur around the
    outline; and those that are surely backdrop.

    The drop shadow is a cool blue-grey, lighter than the outline; steam is a pale, colourless
    wisp just lighter than the backdrop, only looked for in the top `steam_rows` rows, as pale
    plates and rice look just like it. The dark outline around every dish stops all of them.
    """
    pixels = rgb.astype(int)
    r, b = pixels[..., 0], pixels[..., 2]
    lightness = pixels.mean(axis=-1)
    saturation = pixels.max(axis=-1) - pixels.min(axis=-1)
    flat = np.abs(pixels - grey).max(axis=-1) < 9
    shadow = (saturation < 40) & (b >= r + 2) & (lightness >= 65) & (lightness < grey.mean() + 4)
    steam = (saturation < 30) & (lightness >= grey.mean() - 6) & (lightness < 240)
    steam[steam_rows:] = False
    # JPEG blur between the outline and the backdrop: greys between the two.
    blur = (saturation < 28) & (lightness >= 75) & (lightness < grey.mean() + 4)
    loose = flat | shadow | steam
    return loose, loose | blur, flat


def barrier(rgb: np.ndarray) -> np.ndarray:
    """The outline, grown by two pixels so the fill can't slip between two blocks touching at a corner."""
    return grown(grown(rgb.astype(int).mean(axis=-1) < 65))


def dish_mask(sheet_number, x0, y0, x1, y1, options) -> np.ndarray:
    """Which pixels of the box are the dish: backdrop, shadow and steam gone, holes solid."""
    rgb = np.asarray(SHEETS[sheet_number])[y0:y1, x0:x1]
    grey = BACKDROPS[sheet_number]
    loose, fringe, flat = scenery(rgb, grey, options.get("steam", 0))
    border = np.zeros_like(loose)
    border[0] = border[-1] = True
    border[:, 0] = border[:, -1] = True
    through = loose & ~barrier(rgb)
    outside = reached(border & loose, through)
    # The fringe the grown outline kept out: blur between the outline and the backdrop.
    for _ in range(2):
        outside |= grown(outside) & fringe
    solid = ~outside
    if options.get("keep"):
        shape = Image.new("1", (solid.shape[1], solid.shape[0]))
        ImageDraw.Draw(shape).polygon(options["keep"], fill=1)
        solid &= np.asarray(shape)
    solid = opened(solid, 2)
    labels, sizes = regions(solid)
    sizes[0] = 0
    solid = np.isin(labels, np.nonzero(sizes >= sizes.max() * options.get("share", 0.04))[0])
    # Everything the artwork closes in is artwork (white rice, pale plates, tofu) ...
    solid |= ~reached(border & ~solid, ~solid)
    # ... except big patches of plain backdrop: the gaps between skewers, inside a handle.
    labels, sizes = regions(solid & loose & ~barrier(rgb))
    for label in np.nonzero(sizes >= options.get("gaps", 1 << 30))[0]:
        patch = labels == label
        if flat[patch].mean() > 0.6:
            for _ in range(2):
                patch |= grown(patch) & fringe
            solid &= ~patch
    return solid


def dish(sheet_number, x0, y0, x1, y1, options) -> np.ndarray:
    """RGBA pixels of one dish, cut tight to it."""
    rgb = np.asarray(SHEETS[sheet_number])[y0:y1, x0:x1]
    solid = dish_mask(sheet_number, x0, y0, x1, y1, options)
    ys, xs = np.nonzero(solid)
    top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    pixels = np.dstack([rgb, np.where(solid, 255, 0).astype(np.uint8)])[top:bottom, left:right].copy()
    pixels[pixels[..., 3] == 0] = 0
    return pixels


def outlined(image: Image.Image) -> Image.Image:
    """Hard alpha edge and an ink line around all of it, the bottom row included."""
    hard = np.asarray(image).copy()
    hard[..., 3] = np.where(hard[..., 3] > 140, 255, 0)
    hard[hard[..., 3] == 0] = 0
    padded = np.pad(hard, ((1, 1), (1, 1), (0, 0)))
    return inked(Image.fromarray(padded, "RGBA"))


def dish_frame(spec) -> Image.Image:
    name, sheet_number, x0, y0, x1, y1, options = spec
    pixels = dish(sheet_number, x0, y0, x1, y1, options)
    height, width = pixels.shape[:2]
    # The ink line adds a pixel each side: the scaled dish must fit the cell with it.
    room_w, room_h = CELL[0] - 2, CELL[1] - FOOT - 2
    scale = min(DISH_SCALE, room_w / width, room_h / height)
    if scale < DISH_SCALE:
        print(f"note: {name} is {width}x{height} source px, too big for its cell at {DISH_SCALE}: "
              f"scaled {scale:.3f} instead")
    size = (max(1, round(width * scale)), max(1, round(height * scale)))
    image = outlined(Image.fromarray(pixels, "RGBA").resize(size, Image.Resampling.LANCZOS))
    cell = Image.new("RGBA", CELL)
    cell.paste(image, ((CELL[0] - image.width) // 2, CELL[1] - FOOT - image.height + 1))
    return cell


def refined_palette(rgb: Image.Image, solid: np.ndarray, colours: int, rounds: int = 12) -> Image.Image:
    """A median-cut palette nudged by a few k-means rounds, each colour weighed by the square root
    of how often it appears, so a dango's pink or a cup of green tea keeps its own entry instead
    of being swallowed by the big brown and cream areas."""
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
    """Frames in rows of `columns`, reduced to a small palette like sprites.sheet_of()."""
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


def dish_frames() -> list[Image.Image]:
    return [dish_frame(spec) for spec in DISHES]

# --- room --------------------------------------------------------------------------------

ROOM_BOX = (432, 0, 944, 768)
ROOM_OUT = (640, 960)
BG_COLOURS = 96


def background() -> Image.Image:
    scene = room.crop(ROOM_BOX).resize(ROOM_OUT, Image.Resampling.LANCZOS)
    return scene.quantize(BG_COLOURS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)

# --- the diner's hands: what the seated view adds to the room --------------------------------
# Crop coordinates (512x768, before scaling). The seated view adds a cup and a bowl, the
# chopsticks on their rest just below them, and the diner's hands and kimono sleeves along the
# bottom. The chopsticks lie in CHOPSTICKS; the bowl's foot dips into its top right corner, so
# BOWL_FOOT is left out of it. Everything from HANDS_TOP down (outside CHOPSTICKS) is hands.
HANDS_DIFF = 40
HANDS_COLOURS = 64
CHOPSTICKS = (165, 603, 346, 648)
BOWL_FOOT = (240, 603, 330, 609)
HANDS_TOP = 628


def spans(mask: np.ndarray, to_bottom: bool = False) -> np.ndarray:
    """Each column of `mask` filled from its first set pixel down to its last (or the bottom)."""
    filled = np.zeros_like(mask)
    for x in np.nonzero(mask.any(axis=0))[0]:
        ys = np.nonzero(mask[:, x])[0]
        filled[ys[0] : len(mask) if to_bottom else ys[-1] + 1, x] = True
    return filled


def hands_mask(added: np.ndarray, blue: np.ndarray) -> np.ndarray:
    """The hands, sleeves and chopsticks, solid, from the raw difference between the two views.

    The kimono is nearly as dark as the shadow under the table it covers, so the difference
    there is riddled with holes: what turned blue (`blue`) counts as added too, and every column is filled from the top of the hands or sleeves
    down to the bottom, after a small median smooths that top edge. The chopsticks run across
    the picture, so each of their columns is filled from top to bottom.
    """
    clean = opened(added, 1)
    x0, y0, x1, y1 = CHOPSTICKS
    sticks = np.zeros_like(clean)
    sticks[y0:y1, x0:x1] = clean[y0:y1, x0:x1]
    bx0, by0, bx1, by1 = BOWL_FOOT
    sticks[by0:by1, bx0:bx1] = False
    labels, sizes = regions(sticks)
    sizes[0] = 0
    sticks = spans(np.isin(labels, np.nonzero(sizes >= 40)[0]))

    body = opened(added | blue, 1)
    body[:HANDS_TOP] = False
    body[y0:y1, x0:x1] = False
    labels, sizes = regions(body)
    sizes[0] = 0
    body = np.isin(labels, np.nonzero(sizes >= 150)[0])
    height, width = body.shape
    top = np.where(body.any(axis=0), body.argmax(axis=0), height)
    padded = np.pad(top, 2, mode="edge")
    top = np.median(np.stack([padded[i : i + width] for i in range(5)]), axis=0).astype(int)
    rows = np.arange(height)[:, None]
    return sticks | (rows >= top[None, :])


def hands() -> tuple[Image.Image, int]:
    """The hands, sleeves and chopsticks (not the cup or bowl), cropped; and their top row."""
    before = np.asarray(room.crop(ROOM_BOX)).astype(int)
    after = np.asarray(seated.crop(ROOM_BOX)).astype(int)
    added = np.abs(after - before).max(axis=-1) > HANDS_DIFF
    tint, was = after[..., 2] - after[..., 0], before[..., 2] - before[..., 0]
    mask = hands_mask(added, (tint > 8) & (tint - was > 12))
    image = Image.fromarray(np.dstack([after.astype(np.uint8), mask * np.uint8(255)]), "RGBA")
    image = image.resize(ROOM_OUT, Image.Resampling.LANCZOS)
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 127, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    rows = np.nonzero(pixels[..., 3].any(axis=1))[0]
    top, bottom = rows.min(), rows.max() + 1
    cropped = Image.fromarray(pixels[top:bottom], "RGBA")
    alpha = cropped.getchannel("A")
    reduced = cropped.convert("RGB").quantize(HANDS_COLOURS, method=Image.Quantize.MEDIANCUT,
                                              dither=Image.Dither.NONE).convert("RGBA")
    reduced.putalpha(alpha)
    return reduced, int(top)


# --- the rabbi -------------------------------------------------------------------------------
# Sumimasprint's Chabad rabbi drops in on the meal (it's his kosher kitchen). Cut from that game's
# sheet at the size he stands at the far end of the table: waving, asking, cheering, side by side.
RABBI_SHEET = "25-sumimasprint-chabad.png"
RABBI_LEFTS = [80, 340, 855]  # wave, ask, cheer; every box is 200x210 from y 290
RABBI_CELL = (144, 152)  # 36x38 world px at 4x
RABBI_COLOURS = 32


def rabbi() -> Image.Image:
    sheet = Image.open(ROOT / "art/sheets" / RABBI_SHEET).convert("RGB")
    colours = sheet_backdrop(sheet)
    cells = [frame(sheet, (left + 100, 395), (200, 210), RABBI_CELL, 0.05, 15, colours) for left in RABBI_LEFTS]
    packed = Image.new("RGBA", (RABBI_CELL[0] * len(cells), RABBI_CELL[1]))
    for index, cell in enumerate(cells):
        packed.paste(cell, (index * RABBI_CELL[0], 0))
    alpha = packed.getchannel("A")
    reduced = packed.convert("RGB").quantize(RABBI_COLOURS, method=Image.Quantize.MEDIANCUT,
                                             dither=Image.Dither.NONE).convert("RGBA")
    reduced.putalpha(alpha)
    return reduced


# --- cutscene scenes -------------------------------------------------------------------------
# Generated in Google Flow (sheets 950-952): Yoyokaku ryokan exterior at dusk, walking into the
# genkan entrance, and the Chabad rabbi's "Yatzata Tzadik!" victory celebration in the kaiseki room.
CUT_HEIGHT = 560
CUT_QUALITY = 84
CUT_SCENES = {
    "RYOKAN_EXTERIOR_IMG": "950-omakasher-ryokan-exterior.jpg",
    "RYOKAN_ENTRANCE_IMG": "951-omakasher-ryokan-entrance.jpg",
    "WIN_RABBI_IMG": "952-omakasher-win-rabbi.jpg",
}


def cutscene_panel(name: str) -> Image.Image:
    sheet = load(name)
    width = round(CUT_HEIGHT * sheet.width / sheet.height)
    return sheet.resize((width, CUT_HEIGHT), Image.Resampling.LANCZOS)


# --- output ---------------------------------------------------------------------------------


# Cover: the seated view, with dishes on the table. (dish id, centre x, bottom y) on the 320x320
# cover, back row first so the near dishes overlap the far ones.
COVER_BOX = (304, 0, 1072, 768)
COVER_SCALE = 0.55
COVER_DISHES = [("sashimi_a", 128, 196), ("sushi", 206, 196), ("ebi_tempura", 98, 246), ("dango", 230, 236)]


def cover_of(frames: list[Image.Image]) -> Image.Image:
    cover = seated.crop(COVER_BOX).resize((320, 320), Image.Resampling.LANCZOS).convert("RGBA")
    ids = [spec[0] for spec in DISHES]
    for name, centre_x, bottom in COVER_DISHES:
        frame = frames[ids.index(name)]
        frame = frame.crop(frame.getbbox())
        size = (round(frame.width * COVER_SCALE), round(frame.height * COVER_SCALE))
        frame = frame.resize(size, Image.Resampling.NEAREST)
        cover.alpha_composite(frame, (centre_x - frame.width // 2, bottom - frame.height))
    return cover


def main() -> None:
    frames = dish_frames()
    hand_image, hands_top = hands()
    # export name in assets.js -> image; the preview is art/preview/omakasher-<dish|bg|hands|rabbi>.png
    images = {
        "DISH_IMG": grid_of(frames, COLUMNS, DISH_COLOURS),
        "BG_IMG": background(),
        "HANDS_IMG": hand_image,
        "RABBI_IMG": rabbi(),
    }
    cutscenes = {name: cutscene_panel(sheet) for name, sheet in CUT_SCENES.items()}
    PREVIEW.mkdir(parents=True, exist_ok=True)
    for name, image in images.items():
        image.save(PREVIEW / f"omakasher-{name.removesuffix('_IMG').lower()}.png", optimize=True)
    for name, image in cutscenes.items():
        image.save(PREVIEW / f"omakasher-{name.removesuffix('_IMG').lower().replace('_', '-')}.jpg", quality=CUT_QUALITY, optimize=True)

    cover = cover_of(frames)
    COVER.parent.mkdir(parents=True, exist_ok=True)
    cover.convert("RGB").save(COVER, optimize=True)

    uris = {name: data_uri(image) for name, image in images.items()}
    for name, image in cutscenes.items():
        uris[name] = data_uri(image, "JPEG", CUT_QUALITY)
    all_images = {**images, **cutscenes}
    for name, uri in uris.items():
        print(f"{name:22} {all_images[name].size[0]:4}x{all_images[name].size[1]:<4} {len(uri) // 1024:4} KB data URI")
    print(f"{'total':22} {sum(len(u) for u in uris.values()) // 1024:14} KB")
    print(f"dish atlas: {COLUMNS} columns x {-(-len(frames) // COLUMNS)} rows of {CELL[0]}x{CELL[1]}")
    print(f"hands top row = {hands_top} (in {ROOM_OUT[0]}x{ROOM_OUT[1]}): HANDS_Y in main.ts")

    size = write_assets(ASSETS, uris, "tools/build_omakasher.py")
    print(f"{ASSETS.relative_to(ROOT)} {size // 1024} KB")


if __name__ == "__main__":
    main()
