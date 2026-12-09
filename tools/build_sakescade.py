"""Rebuild Sakescade's images from the art sheets and embed them in the game.

    python3 tools/build_sakescade.py

Sheets 110-116. The barrels, specials and blockers are cut out of their 4x2 sheets and packed
into one atlas of 72-pixel tiles (the game's cells are 36 world pixels, drawn at twice that).
The masu's sake and the tokkuri are drawn white on the sheet and tinted here in each label's
colour. The bamboo hoops are kept as an overlay, lying both ways. The picture of
Ariel and Arielle at the wall is the cutscene, the title banner (a strip of it) and the cover
(a square of it); it and the rack backdrop are shrunk to JPEGs.
Writes a preview to art/preview/sakescade-atlas.png, the cover to public/covers/sakescade.png
and the images, as data URIs, to src/games/sakescade/assets.js.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/sakescade/assets.js"
PREVIEW = ROOT / "art/preview/sakescade-atlas.png"
COVER = ROOT / "public/covers/sakescade.png"
SIZE = 72  # one tile of the atlas
COLUMNS = 8

# The label colours, in the game's order: water, rice, crane, pine, sakura, kiku.
TINTS = [(63, 134, 224), (232, 168, 30), (216, 53, 42), (63, 160, 74), (240, 127, 176), (138, 90, 216)]


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


def filled(image: Image.Image) -> Image.Image:
    """Makes solid again whatever cutout() removed that the backdrop cannot reach from outside:
    the pale straw of a barrel is close to the sheet's grey, but it is inside the rope."""
    pixels = np.asarray(image).copy()
    clear = pixels[..., 3] == 0
    height, width = clear.shape
    outside = np.zeros_like(clear)
    queue: deque[tuple[int, int]] = deque()
    for x in range(width):
        queue.extend([(0, x), (height - 1, x)])
    for y in range(height):
        queue.extend([(y, 0), (y, width - 1)])
    while queue:
        y, x = queue.popleft()
        if not (0 <= y < height and 0 <= x < width) or outside[y, x] or not clear[y, x]:
            continue
        outside[y, x] = True
        queue.extend([(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)])
    pixels[..., 3] = np.where(outside, 0, 255)
    return Image.fromarray(pixels, "RGBA")


def cell(sheet: Image.Image, column: int, row: int, colours=None, margin: int = 16, hollow: bool = False) -> Image.Image:
    """One cell of a 4x2 sheet with its backdrop removed, cropped to what is drawn in it.
    `hollow` keeps the see-through middle of a thing (the bamboo hoops)."""
    width, height = sheet.width // 4, sheet.height // 2
    box = (column * width + margin, row * height + margin, (column + 1) * width - margin, (row + 1) * height - margin)
    cut = cutout(sheet, box, 18, colours)
    if not hollow:
        cut = filled(cut)
    cut = despeckled(cut, 120)
    return cut.crop(cut.getbbox())


def vivid(image: Image.Image, least: int = 36) -> Image.Image:
    """Only the coloured parts of a cut-out: drops the soft grey glow painted round the hoops."""
    pixels = np.asarray(image).copy()
    rgb = pixels[..., :3].astype(int)
    pixels[(rgb.max(axis=-1) - rgb.min(axis=-1)) < least] = 0
    return Image.fromarray(pixels, "RGBA")


def hard(image: Image.Image) -> Image.Image:
    """Hard edges: a sprite pixel is either there or it isn't."""
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 128, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA")


def tile(image: Image.Image, fit: int = SIZE - 2, stretch: tuple[int, int] | None = None) -> Image.Image:
    """The cut-out scaled to fit a tile and centred in it (or stretched to `stretch`)."""
    if stretch:
        size = stretch
    else:
        scale = fit / max(image.size)
        size = (max(1, round(image.width * scale)), max(1, round(image.height * scale)))
    small = hard(image.resize(size, Image.Resampling.LANCZOS))
    out = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    out.paste(small, ((SIZE - size[0]) // 2, (SIZE - size[1]) // 2))
    return out


def floor(image: Image.Image) -> Image.Image:
    """The middle of a square of husk, as a whole opaque cell floor."""
    inset = round(image.width * 0.12)
    middle = image.crop((inset, inset, image.width - inset, image.height - inset)).convert("RGB")
    return middle.resize((SIZE, SIZE), Image.Resampling.LANCZOS).convert("RGBA")


def tinted(image: Image.Image, tint: tuple[int, int, int], only_pale: bool) -> Image.Image:
    """The image with its white parts in `tint`: all of it (the flask), or only the pale, grey
    parts in the middle (the sake in the masu, not the wood round it)."""
    pixels = np.asarray(image).astype(float)
    rgb = pixels[..., :3]
    colour = np.array(tint, float) * (1.0 if only_pale else 0.8) + 255 * (0.0 if only_pale else 0.2)
    result = rgb * colour / 255
    # keep the highlights bright
    light = rgb.mean(axis=-1, keepdims=True)
    result += (255 - result) * np.clip((light - 225) / 30, 0, 1) * 0.6
    if only_pale:
        spread = rgb.max(axis=-1) - rgb.min(axis=-1)
        pale = (spread < 26) & (rgb.mean(axis=-1) > 150)
        result = np.where(pale[..., None], result, rgb)
    out = np.dstack([np.clip(result, 0, 255), pixels[..., 3]]).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


# The cutscene pictures fill the screen and pan, so they are kept big: about 640 px tall.
CUT_WIDTH = 1600


def panel(sheet: Image.Image, box: tuple[int, int, int, int], width: int) -> Image.Image:
    cut = sheet.crop(box)
    return cut.resize((width, round(width * cut.height / cut.width)), Image.Resampling.LANCZOS)


def main() -> None:
    barrels, specials, blockers = load("110-sakescade-barrels.jpg"), load("111-sakescade-specials.jpg"), load("112-sakescade-blockers.jpg")
    grid = np.array([[128, 128, 128], [100, 100, 100]])  # the specials sheet: mid grey with a darker grid

    sprites: dict[str, Image.Image] = {}
    for index in range(6):
        sprites[f"label{index}"] = tile(cell(barrels, index % 4, index // 4))
    sprites["offering"] = tile(cell(barrels, 3, 1))
    rings = vivid(cell(specials, 0, 0, grid, hollow=True))
    rings = rings.crop(rings.getbbox())
    sprites["hoopH"] = tile(rings, stretch=(SIZE, 62))
    sprites["hoopV"] = sprites["hoopH"].transpose(Image.Transpose.ROTATE_90)
    masu, flask = cell(specials, 2, 0, grid), cell(specials, 3, 0, grid)
    for index, tint in enumerate(TINTS):
        sprites[f"masu{index}"] = tile(tinted(masu, tint, True))
        sprites[f"tokkuri{index}"] = tile(tinted(flask, tint, False))
    sprites["mallet"] = tile(cell(specials, 0, 1, grid))
    sprites["swing"] = tile(cell(specials, 1, 1, grid))
    sprites["splash"] = tile(cell(specials, 2, 1, grid))
    sprites["burst"] = tile(cell(specials, 3, 1, grid))
    sprites["straw1"] = tile(cell(blockers, 0, 0), SIZE)
    sprites["straw2"] = tile(cell(blockers, 1, 0), SIZE)
    sprites["yeast0"] = tile(cell(blockers, 2, 0), SIZE - 6)
    sprites["yeast1"] = tile(cell(blockers, 3, 0), SIZE - 2)
    sprites["husk2"] = floor(cell(blockers, 0, 1))
    sprites["husk1"] = floor(cell(blockers, 1, 1))
    sprites["rice"] = floor(cell(blockers, 2, 1))
    sprites["slats"] = tile(cell(blockers, 3, 1), SIZE)

    names = list(sprites)
    rows = -(-len(names) // COLUMNS)
    atlas = Image.new("RGBA", (COLUMNS * SIZE, rows * SIZE), (0, 0, 0, 0))
    for index, name in enumerate(names):
        atlas.paste(sprites[name], ((index % COLUMNS) * SIZE, (index // COLUMNS) * SIZE))
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    backing = Image.new("RGBA", atlas.size, (60, 70, 100, 255))
    backing.alpha_composite(atlas)
    backing.convert("RGB").save(PREVIEW, optimize=True)

    title = load("115-sakescade-title.jpg")
    picture = (292, 166, 2768, 1156)  # the picture inside its pale border
    cutscene = panel(title, picture, CUT_WIDTH)
    banner = panel(title, (picture[0], picture[1] + 150, picture[2], picture[3] - 60), 640)
    cover = title.crop((1480, picture[1], 1480 + 990, picture[3])).resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)
    # the other two cutscene pages share the title sheet's layout
    water = panel(load("113-sakescade-water.jpg"), picture, CUT_WIDTH)
    procession = panel(load("114-sakescade-procession.jpg"), picture, CUT_WIDTH)

    # the rack: zoomed so the plain wooden wall is as wide as the board, with the lanterns over it
    rack = load("116-sakescade-rack.jpg")
    unit = rack.width / 320  # sheet pixels per world pixel, unzoomed
    zoom, shift_x, shift_y = 1.35, 56, 140
    box = tuple(round(v * unit / zoom) for v in (shift_x, shift_y, shift_x + 320, shift_y + 480))
    backdrop = rack.crop(box).resize((640, 960), Image.Resampling.LANCZOS)

    out: dict = {
        "ATLAS_IMG": data_uri(atlas),
        "ATLAS_NAMES": names,
        "ATLAS_TILE": SIZE,
        "ATLAS_COLUMNS": COLUMNS,
        "RACK_IMG": data_uri(backdrop, "JPEG", 80),
        "BANNER_IMG": data_uri(banner, "JPEG", 82),
        "CUTSCENE_IMG": data_uri(cutscene, "JPEG", 80),
        "WATER_IMG": data_uri(water, "JPEG", 80),
        "PROCESSION_IMG": data_uri(procession, "JPEG", 80),
    }
    size = write_assets(ASSETS, out, "tools/build_sakescade.py")
    print(f"{len(names)} sprites, assets.js {size // 1024} KB")


if __name__ == "__main__":
    main()
