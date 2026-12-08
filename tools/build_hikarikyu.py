"""Rebuild Hikarikyu's images from the art sheets and embed them in the game.

    python3 tools/build_hikarikyu.py

Sheets 80-90. The six painted backgrounds are shrunk to the game's 320x480 world. The six
uplit trees become maps of how much light each part takes, which the game colours. The big eggs
are cut out along their dark outline and kept white, because the game tints them; the glass
eggs the same way, with the glass made see-through. The flowers
are lifted off their dark sheet in three stages each: bud, half open, in bloom. The old tree's
shape is traced from its background (it is the pale thing in a dark wood) and packed into a
bitmask, so the game knows where flowers can grow. Two story panels become the pictures on the
title and goodnight cards, and a third the cover.
Writes previews to art/preview/hikarikyu-*.png, the cover to public/covers/hikarikyu.png and the
images, as data URIs, to src/games/hikarikyu/assets.js.
"""
import base64
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from sprites import data_uri, grown, reached, regions, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/hikarikyu/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/hikarikyu.png"
WORLD = (320, 480)


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


def reduced(image: Image.Image, colours: int) -> Image.Image:
    """The image in a small palette, so its PNG stays small. Alpha is kept as it is."""
    flat = image.convert("RGB").quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    if image.mode != "RGBA":
        return flat
    result = flat.convert("RGBA")
    result.putalpha(image.getchannel("A"))
    return result


def background(name: str, colours: int = 56) -> Image.Image:
    """A portrait sheet cropped to 2:3 about its middle and shrunk to the world."""
    sheet = load(name)
    width, height = sheet.size
    want = round(height * WORLD[0] / WORLD[1])
    left = (width - want) // 2
    return reduced(sheet.crop((left, 0, left + want, height)).resize(WORLD, Image.Resampling.BOX), colours)


def edges(mask: np.ndarray) -> np.ndarray:
    seed = np.zeros_like(mask)
    seed[0], seed[-1], seed[:, 0], seed[:, -1] = mask[0], mask[-1], mask[:, 0], mask[:, -1]
    return seed


def biggest(solid: np.ndarray) -> np.ndarray:
    labels, sizes = regions(solid)
    sizes = np.asarray(sizes)
    sizes[0] = 0
    return labels == int(np.argmax(sizes))


def filled(solid: np.ndarray) -> np.ndarray:
    """`solid` with every hole in it filled."""
    return ~reached(edges(~solid), ~solid)


def trimmed(image: Image.Image) -> Image.Image:
    return image.crop(image.getchannel("A").getbbox())


def with_alpha(rgb: np.ndarray, keep: np.ndarray) -> Image.Image:
    pixels = np.dstack([rgb, np.where(keep, 255, 0).astype(np.uint8)])
    pixels[~keep] = 0
    return Image.fromarray(pixels, "RGBA")


def egg(sheet: Image.Image, cell: int, height: int = 132) -> Image.Image:
    """One lit egg from the top row: whatever its dark outline encloses."""
    width = sheet.width // 4
    rgb = np.asarray(sheet.crop((cell * width + 8, 8, (cell + 1) * width - 8, sheet.height // 2 - 8)))
    ink = rgb.max(axis=-1) < 90
    keep = filled(biggest(grown(grown(ink))))  # grown, to close the hairline gaps in the outline
    for _ in range(2):  # then peel off the rim of backdrop the growing took in
        keep &= ~(grown(~keep) & ~ink)
    cut = trimmed(with_alpha(rgb, keep))
    return cut.resize((round(cut.width * height / cut.height), height), Image.Resampling.BOX)


def glass_egg(sheet: Image.Image, column: int, row: int, height: int = 96) -> Image.Image:
    """One glass egg on its plinth: whatever the dark outline and the black plinth enclose.

    The glass itself is made see-through (less so where the sparks and highlights are), so the
    forest floor shows through it and the game's colour reads as light inside.
    """
    width, tall = sheet.width // 4, sheet.height // 2
    rgb = np.asarray(sheet.crop((column * width, row * tall, (column + 1) * width, (row + 1) * tall)))
    ink = rgb.max(axis=-1) < 62
    keep = filled(biggest(grown(ink)))
    keep &= ~(grown(~keep) & ~ink)
    light = rgb.astype(float).mean(axis=-1) / 255
    alpha = np.where(ink, 255, np.clip(70 + (light - 0.4) * 420, 70, 255))
    pixels = np.dstack([rgb, np.where(keep, alpha, 0).astype(np.uint8)])
    pixels[~keep] = 0
    cut = trimmed(Image.fromarray(pixels, "RGBA"))
    return cut.resize((round(cut.width * height / cut.height), height), Image.Resampling.BOX)


def in_a_row(images: list[Image.Image]) -> tuple[Image.Image, int]:
    """The images side by side in equal cells, each standing on the bottom middle of its cell."""
    width, height = max(image.width for image in images), max(image.height for image in images)
    row = Image.new("RGBA", (width * len(images), height))
    for index, image in enumerate(images):
        row.paste(image, (index * width + (width - image.width) // 2, height - image.height))
    return row, width


def flower(sheet: Image.Image, column: int, row: int, size: int) -> Image.Image:
    """One flower, centred in a `size` square. The sheet is near-black, the flowers are not."""
    width, height = sheet.width // 6, sheet.height // 3
    rgb = np.asarray(sheet.crop((column * width, row * height, (column + 1) * width, (row + 1) * height)))
    bright = (rgb.max(axis=-1) > 96) & (rgb.max(axis=-1).astype(int) - rgb.min(axis=-1) > 40)
    bright |= rgb.min(axis=-1) > 170  # the white daisy
    keep = filled(grown(biggest(grown(bright))))
    cut = trimmed(with_alpha(rgb, keep))
    scale = size / (sheet.height // 3 * 0.86)
    cut = cut.resize((max(1, round(cut.width * scale)), max(1, round(cut.height * scale))), Image.Resampling.BOX)
    alpha = np.asarray(cut).copy()
    alpha[..., 3] = np.where(alpha[..., 3] > 120, 255, 0)
    cut = Image.fromarray(alpha, "RGBA")
    square = Image.new("RGBA", (size, size))
    square.paste(cut, ((size - cut.width) // 2, (size - cut.height) // 2))
    return square


def tree_mask(image: Image.Image) -> np.ndarray:
    """Where the old tree and its mound are, at half the world's size.

    The tree is only a little paler than the wood behind it, so the picture is blurred first and
    the biggest pale patch taken: trunk, main branches and roots, and nothing beyond them.
    """
    soft = image.convert("L").filter(ImageFilter.GaussianBlur(3))
    small = np.asarray(soft.resize((WORLD[0] // 2, WORLD[1] // 2), Image.Resampling.BOX)).astype(int)
    pale = biggest(small > 26)
    core = pale
    for _ in range(3):  # a pale patch of far wood hangs off the trunk by a thread: cut the thread
        core = ~grown(~core)
    core = biggest(core)
    for _ in range(4):
        core = grown(core)
    keep = filled(pale & core)  # no wider than the bark itself: the light must not spill past it
    keep[112:128, 34:52] = False  # the pale gate behind the trunk is not the tree
    keep = ~grown(~keep)  # and a little inside its edge, so nothing glows on the air beside it
    # the traced roots are only a guide: of them, keep what is as pale as a root in the painting
    crisp = np.asarray(image.convert("L").resize((WORLD[0] // 2, WORLD[1] // 2), Image.Resampling.BOX)).astype(int)
    return keep | (roots() & (crisp > ROOT_PALE))


# The old tree's roots, traced over the painting in world pixels: [x, y] points and the width at
# each end. They are as dark as the ground they run over, so no threshold can find them.
ROOT_PALE = 15
ROOTS = [
    ([(78, 334), (52, 322), (28, 318), (2, 328)], 9, 4),
    ([(82, 350), (56, 354), (28, 358), (2, 370)], 10, 4),
    ([(88, 362), (66, 380), (46, 392), (24, 394)], 9, 3),
    ([(116, 362), (118, 384), (124, 402), (136, 420)], 9, 3),
    ([(124, 366), (116, 392), (106, 412), (96, 430)], 7, 3),
    ([(134, 358), (148, 382), (164, 404), (190, 428)], 9, 3),
    ([(148, 348), (176, 368), (206, 388), (240, 396)], 9, 3),
    ([(124, 296), (126, 330), (128, 362)], 24, 14),
]


def roots() -> np.ndarray:
    """The roots as a mask at half the world's size, each tapering to its tip."""
    image = Image.new("L", (WORLD[0] // 2, WORLD[1] // 2))
    draw = ImageDraw.Draw(image)
    for points, thick, thin in ROOTS:
        steps = 40
        for step in range(steps + 1):
            along = step / steps * (len(points) - 1)
            index = min(int(along), len(points) - 2)
            part = along - index
            x = points[index][0] + (points[index + 1][0] - points[index][0]) * part
            y = points[index][1] + (points[index + 1][1] - points[index][1]) * part
            r = (thick + (thin - thick) * step / steps) / 4
            draw.ellipse((x / 2 - r, y / 2 - r, x / 2 + r, y / 2 + r), fill=255)
    return np.asarray(image) > 0


def tree(sheet: Image.Image, column: int, row: int, cell: int) -> Image.Image:
    """One uplit tree as a map of how much light each part of it takes, standing on the bottom
    middle of a `cell` square.

    The backdrop is flat grey and the spotlight's halo on it is smooth and colourless, so the tree
    is whatever is darker than the backdrop, tinted, or busy with drawn pixels.
    """
    width, height = sheet.width // 3, sheet.height // 2
    rgb = np.asarray(sheet.crop((column * width + 6, row * height + 6, (column + 1) * width - 6, (row + 1) * height - 6)))
    value = rgb.astype(int)
    grey = value.mean(axis=-1)
    backdrop = np.median(grey)
    tint = value.max(axis=-1) - value.min(axis=-1)
    busy = np.zeros(grey.shape, bool)
    busy[1:-1, 1:-1] = (
        np.abs(grey[1:-1, 1:-1] - grey[:-2, 1:-1]) + np.abs(grey[1:-1, 1:-1] - grey[1:-1, :-2])
        + np.abs(grey[1:-1, 1:-1] - grey[2:, 1:-1]) + np.abs(grey[1:-1, 1:-1] - grey[1:-1, 2:])
    ) > 60
    solid = (grey < backdrop - 40) | ((tint > 18) & (grey < backdrop + 30)) | busy
    core = ~grown(~solid)  # rain streaks and specks are thinner than anything on the tree
    keep = grown(biggest(core)) & (solid | grown(core))
    # close the small gaps (pale bark, highlights) but not the big ones, where the halo shows through
    labels, sizes = regions(filled(keep) & ~keep)
    sizes = np.asarray(sizes)
    keep |= (labels > 0) & (sizes[labels] < 500)
    cut = trimmed(with_alpha(rgb, keep))
    scale = cell / max(cut.width, cut.height)
    cut = cut.resize((max(1, round(cut.width * scale)), max(1, round(cut.height * scale))), Image.Resampling.BOX)
    pixels = np.asarray(cut).astype(float)
    light = pixels[..., :3].mean(axis=-1) / 255
    light = np.clip((light - 0.06) / 0.7, 0, 1) ** 0.75  # stretch it: bark and leaf undersides go to white
    shade = (40 + light * 215).astype(np.uint8)
    out = np.dstack([shade, shade, shade, np.where(pixels[..., 3] > 120, 255, 0).astype(np.uint8)])
    square = Image.new("RGBA", (cell, cell))
    square.paste(Image.fromarray(out, "RGBA"), ((cell - cut.width) // 2, cell - cut.height))
    return square


def panel(sheet: Image.Image, index: int) -> Image.Image:
    """One of the four story panels: the dark picture inside its pale margin."""
    half_w, half_h = sheet.width // 2, sheet.height // 2
    left, top = (index % 2) * half_w, (index // 2) * half_h
    rgb = np.asarray(sheet.crop((left, top, left + half_w, top + half_h)))
    dark = biggest(rgb.max(axis=-1) < 150)
    rows, columns = np.nonzero(dark.sum(axis=1) > half_w * 0.4)[0], np.nonzero(dark.sum(axis=0) > half_h * 0.4)[0]
    return Image.fromarray(rgb[rows[0] + 3 : rows[-1] - 2, columns[0] + 3 : columns[-1] - 2])


def keyed(image: Image.Image) -> Image.Image:
    """A green-screen sheet with the green (bright, shadowed or hazy) made clear."""
    rgb = np.asarray(image.convert("RGB")).astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    green = (g > r + 40) & (g > b + 40)
    keep = ~grown(green)  # a pixel in from the edge, so no green fringe is left
    return with_alpha(rgb.astype(np.uint8), keep)


def main_shape(image: Image.Image) -> Image.Image:
    """Only the biggest solid shape of a keyed cell: drops stray rain and specks around it."""
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(biggest(pixels[..., 3] > 0), 255, 0)
    return Image.fromarray(pixels, "RGBA")


def people(cells: list[Image.Image], height: int, colours: int = 40) -> tuple[Image.Image, list[int]]:
    """Keyed cells trimmed to one shared box (so frames line up), shrunk to `height`, in a row."""
    boxes = [cell.getchannel("A").getbbox() or (0, 0, 1, 1) for cell in cells]
    top = min(box[1] for box in boxes)
    bottom = max(box[3] for box in boxes)
    half = max(max(cell.width / 2 - box[0], box[2] - cell.width / 2) for cell, box in zip(cells, boxes))
    scale = height / (bottom - top)
    width = max(2, round(half * 2 * scale))
    row = Image.new("RGBA", (width * len(cells), height))
    for index, cell in enumerate(cells):
        middle = cell.width / 2
        cut = cell.crop((round(middle - half), top, round(middle + half), bottom))
        small = cut.resize((width, height), Image.Resampling.BOX)
        pixels = np.asarray(small).copy()
        pixels[..., 3] = np.where(pixels[..., 3] > 110, 255, 0)
        row.paste(Image.fromarray(pixels, "RGBA"), (index * width, 0))
    return reduced(row, colours), [width, height]


def grid_cells(sheet: Image.Image, top: int, bottom: int, columns: list[int]) -> list[Image.Image]:
    """Six-across sheets: the cells of one row, by column number."""
    return [keyed(sheet.crop((20 + column * 224, top, 20 + (column + 1) * 224, bottom))) for column in columns]


def wide_background(name: str, colours: int = 64) -> Image.Image:
    """A landscape sheet shrunk to the world's height, kept wide: the cutscene pans across it."""
    sheet = load(name)
    width = round(sheet.width * WORLD[1] / sheet.height)
    return reduced(sheet.resize((width, WORLD[1]), Image.Resampling.BOX), colours)


def visitor_cells(sheet: Image.Image) -> list[Image.Image]:
    """The groups of visitors along the bottom of their sheet, split at the gaps between them."""
    cut = keyed(sheet.crop((0, 370, sheet.width, sheet.height)))
    filled_columns = (np.asarray(cut)[..., 3] > 0).sum(axis=0) > 2
    cells, start = [], None
    for x, on in enumerate(list(filled_columns) + [False]):
        if on and start is None:
            start = x
        elif not on and start is not None:
            if x - start > 60:
                cells.append(cut.crop((start - 4, 0, x + 4, cut.height)))
            start = None
    return cells


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    assets: dict = {}
    backgrounds = {
        "BG_EGGS": "82-hikarikyu-egg-field.jpg",
        "BG_FOREST": "83-hikarikyu-forest.jpg",
        "BG_GLASS": "84-hikarikyu-glass-grove.jpg",
        "BG_NET": "85-hikarikyu-net-clearing.jpg",
        "BG_TREE": "86-hikarikyu-old-tree.jpg",
        "BG_WIND": "87-hikarikyu-wind-lawn.jpg",
    }
    strip = Image.new("RGB", (WORLD[0] * len(backgrounds), WORLD[1]))
    for index, (key, name) in enumerate(backgrounds.items()):
        image = background(name)
        assets[key] = data_uri(image)
        strip.paste(image.convert("RGB"), (index * WORLD[0], 0))
        if key == "BG_TREE":
            mask = tree_mask(image)
            assets["TREE_MASK"] = base64.b64encode(np.packbits(mask).tobytes()).decode()
            Image.fromarray(np.where(mask, 255, 0).astype(np.uint8)).save(PREVIEW / "hikarikyu-tree-mask.png")
    strip.save(PREVIEW / "hikarikyu-backgrounds.png")

    sheet = load("80-hikarikyu-eggs.jpg")
    # the fourth is the short round one
    row, width = in_a_row([egg(sheet, cell, 132 if cell < 3 else 98) for cell in range(4)])
    row = reduced(row, 40)
    row.save(PREVIEW / "hikarikyu-eggs.png")
    assets["EGGS"] = data_uri(row)
    assets["EGG_CELL"] = [width, row.height]

    sheet = load("81-hikarikyu-glass-eggs.jpg")
    row, width = in_a_row([glass_egg(sheet, index % 4, index // 4) for index in range(8)])
    alpha = row.getchannel("A")
    row = reduced(row, 24)
    row.putalpha(alpha)
    row.save(PREVIEW / "hikarikyu-glass-eggs.png")
    assets["GLASS_EGGS"] = data_uri(row)
    assets["GLASS_CELL"] = [width, row.height]

    sheet = load("89-hikarikyu-flowers.jpg")
    size = 28
    grid = Image.new("RGBA", (size * 6, size * 3))
    for column in range(6):
        for stage in range(3):  # bud, half open, in bloom: the sheet has them the other way up
            grid.paste(flower(sheet, column, 2 - stage, size), (column * size, stage * size))
    grid = reduced(grid, 48)
    grid.save(PREVIEW / "hikarikyu-flowers.png")
    assets["FLOWERS"] = data_uri(grid)
    assets["FLOWER_CELL"] = size

    sheet = load("88-hikarikyu-trees.jpg")
    cell = 128
    row = Image.new("RGBA", (cell * 6, cell))
    for index in range(6):
        row.paste(tree(sheet, index % 3, index // 3, cell), (index * cell, 0))
    row = reduced(row, 16)
    row.save(PREVIEW / "hikarikyu-trees.png")
    assets["TREES"] = data_uri(row)
    assets["TREE_CELL"] = cell

    sheet = load("90-hikarikyu-story.jpg")
    arrive, hug, ribbons = panel(sheet, 0), panel(sheet, 1), panel(sheet, 3)
    for key, image in (("STORY_ARRIVE", arrive), ("STORY_RIBBONS", ribbons)):
        small = image.resize((288, round(image.height * 288 / image.width)), Image.Resampling.BOX)
        small.save(PREVIEW / f"hikarikyu-{key.lower().replace('_', '-')}.png")
        assets[key] = data_uri(reduced(small, 64))
    side = hug.height
    left = (hug.width - side) // 2
    hug.crop((left, 0, left + side, side)).resize((320, 320), Image.Resampling.BOX).save(COVER, optimize=True)

    # round 2: the pond, the lantern path, the two of them, and everyone else
    pond = background("91-hikarikyu-pond.png")
    assets["BG_POND"] = data_uri(pond)
    pond.convert("RGB").save(PREVIEW / "hikarikyu-pond.png")
    path = wide_background("92-hikarikyu-path.png")
    assets["BG_PATH"] = data_uri(path)
    assets["PATH_W"] = path.width
    walking = load("96-hikarikyu-couple-walking.png")
    watching = load("95-hikarikyu-couple-watching.png")
    hugging = load("93-hikarikyu-couple-hug.png")
    crowd = load("94-hikarikyu-visitors.png")
    sprites = {
        "COUPLE_WALK": people(grid_cells(walking, 30, 378, [0, 1, 2, 3, 4, 5]), 96),
        "COUPLE_BACK": people(grid_cells(watching, 30, 378, [0, 2, 4, 5]), 52),
        "COUPLE_HUG": people(
            [main_shape(keyed(hugging.crop((left, 40, left + 384, 374)))) for left in (48, 496, 942)], 78, 56
        ),
        "VISITORS": people(visitor_cells(crowd), 56, 48),
    }
    for key, (row, cell) in sprites.items():
        assets[key] = data_uri(row)
        assets[f"{key}_CELL"] = cell
        row.save(PREVIEW / f"hikarikyu-{key.lower().replace('_', '-')}.png")
        print(key, cell, row.width // cell[0], "frames")

    # round 3: a painted panel for each cutscene (the view pans across it), and the way out
    panels = []
    for index in range(7):
        sheet = load(f"10{index}-hikarikyu-cut-{index}.png")
        wide = round(sheet.width * WORLD[1] / sheet.height)
        panels.append(data_uri(sheet.resize((wide, WORLD[1]), Image.Resampling.LANCZOS), "JPEG", 82))
        assets["CUT_W"] = wide
    assets["CUTS"] = panels
    gate = load("107-hikarikyu-cut-goodnight.png")
    assets["STORY_GATE"] = data_uri(gate.resize((576, round(gate.height * 576 / gate.width)), Image.Resampling.LANCZOS), "JPEG", 82)

    size = write_assets(ASSETS, assets, "tools/build_hikarikyu.py")
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
