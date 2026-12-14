"""Rebuild Narumble!'s fighters from the art sheets and embed them in the game.

    python3 tools/build_narumble.py

Sheets 603-609 are the seven people, one sheet each, all laid out the same: 6 columns by 4 rows
on a pale blue-grey backdrop with a faint grid and a soft shadow under every figure.

    row 1  ready (2), walking (2), jumping, guarding
    row 2  winding up, the quick hit, the hit in the air, flinching, flat on the back, dizzy
    row 3  the special (up to 4), then the things it makes
    row 4  the finishing move (up to 3), winning (2), a portrait

The grid lines are found on each sheet (they are not quite where a ruler would put them). Each
cell is flood-filled from its edges through backdrop, grid and shadow colours; the dark outline
stops the fill. Pockets of plain backdrop the outline closes in (between the legs, under an arm)
are cut out, the pale fringe between outline and backdrop is peeled off, and marks that float
free of the figure (speed lines, stars, the senbei round a dizzy head, which the game draws
itself) are dropped. Every frame is then put in an equal cell with its feet FOOT px above the
bottom and the middle of its feet on the cell's centre line.

Sheets 620 on are the places: whole 16:9 pictures. Each is cut to the game's 3:2 picture about
its middle and saved as a JPEG; the fighters' feet land 89% of the way down it, so a picture
needs open floor there. Places without a sheet yet are drawn in code (stages.ts).

Writes src/games/narumble/assets.js (one atlas per fighter, one picture per place) and
art/preview/narumble-*.png.

Sheets 650-659 are the ten deer, one sheet each: 6 columns by 5 rows under a written header of
no fixed height, with a title in each row's first cell and often a caption under every figure.

    rows 1, 2  as the people's
    row 3      the special (4, the white stag 3), then the things it makes (not used)
    row 4      cracked up on senbei: gobbling, the moment it kicks in, the cracked-up stance (2),
               the cracked-up hit, the comedown
    row 5      the finishing move (3), winning (2), a portrait (not used)

Sheet 613 is the marathon: single runners and packs, one pose each, that jog past in the
foreground (runners.ts).

Their grid is found by looking for its lines. Titles and captions are small floating marks and
go the same way speed lines do. Each deer is scaled so its first frame stands DEER[name][1]
world pixels tall, and gets cells just big enough for its widest and tallest frame.
"""
import io
import base64
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import data_uri, grown, reached, regions, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/narumble/assets.js"
PREVIEW = ROOT / "art/preview"

FIGHTERS = {
    "oji": "603-narumble-oji.png",
    "bib42": "604-narumble-bib42.jpg",
    "junior": "605-narumble-junior.jpg",
    "bob": "606-narumble-bob.jpg",
    "svetlana": "607-narumble-svetlana.png",
    "senbeimaru": "608-narumble-senbeimaru.png",
    "monk": "609-narumble-monk.png",
}
# Place id (as in data.ts) -> its picture.
STAGES = {
    "station": "620-narumble-station.png",
    "arcade": "621-narumble-arcade.png",
    "lawn": "622-narumble-lawn.png",
    "pond": "623-narumble-pond.png",
    "maples": "624-narumble-maples.png",
    "roadside": "625-narumble-roadside.png",
    "stall": "626-narumble-stall.png",
    "gate": "627-narumble-gate.png",
    "street": "628-narumble-street.png",
    "hall": "629-narumble-hall.png",
}
# The size a place is embedded at: 3:2, as the game's canvas.
STAGE_W, STAGE_H = 1080, 720
# Whole-screen pictures behind the menus: the tournament board and the versus rays.
SCREENS = {
    "board": "630-narumble-board.png",
    "versus": "631-narumble-versus.png",
}
# The cover is cut square from its middle for the library.
COVER = "633-narumble-cover.png"
# name: (sheet, how tall its ready stance stands in world pixels, frames of the special)
DEER = {
    "kojika": ("650-narumble-kojika.png", 30, 4),
    "mogu": ("651-narumble-mogu.png", 38, 4),
    "twins": ("652-narumble-twins.png", 32, 4),
    "boroboro": ("653-narumble-boroboro.png", 40, 4),
    "kage": ("654-narumble-kage.png", 42, 4),
    "dokanai": ("655-narumble-dokanai.png", 44, 4),
    "gang": ("656-narumble-gang.png", 34, 4),
    "oyabun": ("657-narumble-oyabun.png", 50, 4),
    "karikari": ("658-narumble-karikari.png", 38, 4),
    "hakuroku": ("659-narumble-hakuroku.png", 58, 3),
}
# Sheet 613: the marathon. (row, column) of the cells that go past in the foreground: the six
# single runners, the sprinter, and three packs.
RUNNERS = "613-narumble-runners.png"
RUNNER_CELLS = [(0, 0), (0, 1), (0, 2), (0, 3), (0, 4), (0, 5), (1, 0), (2, 0), (2, 1), (2, 2)]
RUNNER_SCALE, RUNNER_W, RUNNER_H, RUNNER_COLUMNS = 0.6, 216, 190, 5
DEER_ROWS = 5
# World pixels per atlas pixel, as in people.ts.
WORLD = 0.3
# Deer frames centred on the whole figure: flat on the back, the comedown.
DEER_WHOLE = {10, 23}
# The deer measured for its height is the first frame's, unless that one is lying down.
DEER_MEASURED = {"dokanai": 2}
# Sheet 611, Ariel and Arielle at ringside: 6 columns by 3 rows under a band of writing, with a
# caption under every figure. Only the top of each cell, where the figure is, is cut out.
RINGSIDE = "611-narumble-ringside.png"
RING_TOP, RING_ROWS, RING_FIGURE = 0.175, 3, 0.69
RING_SCALE = 0.42
RING_W, RING_H = 176, 156
COLUMNS, ROWS = 6, 4
# Sheet px -> atlas px, and the atlas cell every frame sits in. Keep these in step with
# src/games/narumble/people.ts.
SCALE = 0.8
CELL_W, CELL_H = 208, 232
FOOT = 4
# Frames whose figure lies down or is only a head: centred on the whole of it, not on its feet.
WHOLE = {10, 23}
# Floating marks smaller than this share of the figure are dropped.
SHARE = 0.06
# The dizzy frame comes with senbei circling the head; the game draws its own, so they go.
DIZZY, DIZZY_SHARE = 11, 0.25
# (fighter, frame): a lower share, where something that matters lies apart from the figure.
SHARES = {("oji", 10): 0.03}


def grid_lines(rgb: np.ndarray, axis: int, count: int) -> list[int]:
    """Where the `count` cells along `axis` begin and end: the sheet's edges and its grid lines."""
    value = rgb.astype(int).sum(axis=-1)
    # a grid line is a row or column that is mostly darker than the backdrop
    backdrop = np.median(value)
    dark = (value < backdrop - 40).mean(axis=1 - axis)
    size = rgb.shape[axis]
    edges = [0]
    for line in range(1, count):
        guess = round(size * line / count)
        window = dark[guess - 14 : guess + 15]
        edges.append(guess - 14 + int(window.argmax()))
    return edges + [size]


def cut(rgb: np.ndarray, share: float, pockets: bool = True) -> np.ndarray:
    """One cell as RGBA with its backdrop, grid, shadow and floating marks gone."""
    pixels = rgb.astype(int)
    height, width, _ = pixels.shape
    border = np.concatenate([pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]])
    backdrop = np.median(border[border.sum(axis=1) > 600], axis=0)
    # backdrop, grid and shadow all lie along one line of colour, from the backdrop down to a
    # blue-grey about 60 darker; anything near that line is something the fill may pass through
    toward = np.array([-52.0, -48.0, -44.0])
    along = ((pixels - backdrop) @ toward) / (toward @ toward)
    along = np.clip(along, -0.2, 1.35)
    off_line = np.abs(pixels - backdrop - along[..., None] * toward).max(axis=-1)
    through = off_line < 13
    seed = np.zeros((height, width), bool)
    seed[0], seed[-1], seed[:, 0], seed[:, -1] = True, True, True, True
    outside = reached(seed & through, through)
    solid = ~outside
    # pockets of plain backdrop closed in by the outline
    plain = (np.abs(pixels - backdrop).max(axis=-1) < 6) & solid
    # (not where the figure has pale things of its own, like a runner's bib)
    if pockets:
        labels, sizes = regions(plain)
        solid &= ~np.isin(labels, np.nonzero(sizes >= 40)[0])
    # the pale fringe where outline meets backdrop
    for _ in range(2):
        edge = solid & grown(~solid)
        solid &= ~(edge & (pixels.sum(axis=-1) > 470) & (off_line < 34))
    # marks floating free of the figure
    labels, sizes = regions(solid)
    if len(sizes) > 1:
        solid &= np.isin(labels, np.nonzero(sizes >= sizes[1:].max() * share)[0])
    return np.dstack([rgb, np.where(solid, 255, 0).astype(np.uint8)])


def placed(cell: np.ndarray, whole: bool) -> tuple[Image.Image, bool]:
    """The figure scaled into an atlas cell, and whether any of it fell outside."""
    alpha = cell[..., 3] > 0
    if not alpha.any():
        return Image.new("RGBA", (CELL_W, CELL_H)), False
    ys, xs = np.nonzero(alpha)
    top, bottom, left, right = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    if whole:
        centre = (left + right) / 2
    else:
        feet = np.nonzero(alpha[bottom - max(6, (bottom - top) // 8) : bottom].any(axis=0))[0]
        centre = (feet.min() + feet.max() + 1) / 2
    figure = Image.fromarray(cell, "RGBA").crop((left, top, right, bottom))
    size = (max(1, round((right - left) * SCALE)), max(1, round((bottom - top) * SCALE)))
    figure = figure.resize(size, Image.LANCZOS)
    x = round(CELL_W / 2 - (centre - left) * SCALE)
    y = CELL_H - FOOT - size[1]
    out = Image.new("RGBA", (CELL_W, CELL_H))
    out.paste(figure, (x, y))
    return out, x < 0 or y < 0 or x + size[0] > CELL_W


def atlas(name: str, file: str) -> Image.Image:
    rgb = np.asarray(Image.open(SHEETS / file).convert("RGB"))
    xs = grid_lines(rgb, 1, COLUMNS)
    ys = grid_lines(rgb, 0, ROWS)
    sheet = Image.new("RGBA", (CELL_W * COLUMNS, CELL_H * ROWS))
    for row in range(ROWS):
        for column in range(COLUMNS):
            frame = row * COLUMNS + column
            # stay clear of the grid lines themselves
            box = rgb[ys[row] + 4 : ys[row + 1] - 3, xs[column] + 4 : xs[column + 1] - 3]
            share = DIZZY_SHARE if frame == DIZZY else SHARES.get((name, frame), SHARE)
            cell = cut(box, share)
            image, clipped = placed(cell, frame in WHOLE)
            if clipped:
                print(f"  {name} frame {frame} does not fit its cell")
            sheet.paste(image, (column * CELL_W, row * CELL_H))
    return sheet


def found_lines(rgb: np.ndarray, axis: int) -> list[int]:
    """The middles of the grid lines that cross the sheet along `axis`."""
    value = rgb.astype(int).sum(axis=-1)
    backdrop = np.median(value)
    line = ((value < backdrop - 25) & (value > backdrop - 200)).mean(axis=1 - axis) > 0.6
    middles, run = [], []
    for at in np.nonzero(line)[0]:
        if run and at - run[-1] > 3:
            middles.append((run[0] + run[-1]) // 2)
            run = []
        run.append(int(at))
    if run:
        middles.append((run[0] + run[-1]) // 2)
    return middles


def deer_atlas(name: str) -> tuple[Image.Image, list[int]]:
    """A deer's atlas and the size of its cells."""
    file, tall, special = DEER[name]
    rgb = np.asarray(Image.open(SHEETS / file).convert("RGB"))
    height, width, _ = rgb.shape
    ys = found_lines(rgb, 0)
    # the line under the header is not always drawn: the first row is as tall as the second
    if len(ys) == DEER_ROWS - 1:
        ys = [max(0, ys[0] - (ys[1] - ys[0]))] + ys
    xs = [0] + found_lines(rgb[ys[0] :], 1) + [width]
    ys = ys + [height]
    if len(xs) != COLUMNS + 1 or len(ys) != DEER_ROWS + 1:
        raise SystemExit(f"{name}: grid not found ({xs}, {ys})")
    used = set(range(12)) | set(range(12, 12 + special)) | set(range(18, 29))
    figures = {}
    for frame in sorted(used):
        row, column = divmod(frame, COLUMNS)
        box = rgb[ys[row] + 8 : ys[row + 1] - 7, xs[column] + 8 : xs[column + 1] - 7]
        cell = cut(box, DIZZY_SHARE if frame == DIZZY else 0.12)
        alpha = cell[..., 3] > 0
        if not alpha.any():
            continue
        rows, columns = np.nonzero(alpha)
        top, bottom, left, right = rows.min(), rows.max() + 1, columns.min(), columns.max() + 1
        if frame in DEER_WHOLE:
            centre = (left + right) / 2
        else:
            feet = np.nonzero(alpha[bottom - max(6, (bottom - top) // 8) : bottom].any(axis=0))[0]
            centre = (feet.min() + feet.max() + 1) / 2
        figures[frame] = (Image.fromarray(cell, "RGBA").crop((left, top, right, bottom)), centre - left)
    scale = tall / WORLD / figures[DEER_MEASURED.get(name, 0)][0].height
    half = max(max(centre, figure.width - centre) for figure, centre in figures.values()) * scale
    cell_w = 2 * (int(half) + 2)
    cell_h = int(max(figure.height for figure, _ in figures.values()) * scale) + FOOT + 2
    sheet = Image.new("RGBA", (cell_w * COLUMNS, cell_h * DEER_ROWS))
    for frame, (figure, centre) in figures.items():
        row, column = divmod(frame, COLUMNS)
        size = (max(1, round(figure.width * scale)), max(1, round(figure.height * scale)))
        sheet.paste(
            figure.resize(size, Image.LANCZOS),
            (
                column * cell_w + round(cell_w / 2 - centre * scale),
                (row + 1) * cell_h - FOOT - size[1],
            ),
        )
    return sheet, [cell_w, cell_h]


def runners() -> Image.Image:
    """The marathon's runners, each standing on the bottom of a cell and centred in it."""
    rgb = np.asarray(Image.open(SHEETS / RUNNERS).convert("RGB"))
    ys, xs = found_lines(rgb, 0), found_lines(rgb, 1)
    rows = -(-len(RUNNER_CELLS) // RUNNER_COLUMNS)
    sheet = Image.new("RGBA", (RUNNER_W * RUNNER_COLUMNS, RUNNER_H * rows))
    for at, (row, column) in enumerate(RUNNER_CELLS):
        # each row of the sheet is a box of its own, with a title between it and the next
        box = rgb[ys[row * 2] + 8 : ys[row * 2 + 1] - 7, xs[column] + 8 : xs[column + 1] - 7]
        cell = cut(box, 0.12, pockets=False)
        alpha = cell[..., 3] > 0
        filled_rows, filled_columns = np.nonzero(alpha)
        figure = Image.fromarray(cell, "RGBA").crop(
            (filled_columns.min(), filled_rows.min(), filled_columns.max() + 1, filled_rows.max() + 1)
        )
        size = (round(figure.width * RUNNER_SCALE), round(figure.height * RUNNER_SCALE))
        sheet.paste(
            figure.resize(size, Image.LANCZOS),
            (
                (at % RUNNER_COLUMNS) * RUNNER_W + (RUNNER_W - size[0]) // 2,
                (at // RUNNER_COLUMNS + 1) * RUNNER_H - 2 - size[1],
            ),
        )
    return sheet


def uri(image: Image.Image) -> str:
    """A PNG of at most 255 colours, alpha kept: a quarter the size of the full-colour one."""
    reduced = image.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    buffer = io.BytesIO()
    reduced.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def stage(file: str) -> str:
    """A place's picture cut to 3:2 about its middle, as a JPEG data: URI."""
    picture = Image.open(SHEETS / file).convert("RGB")
    wide = round(picture.height * STAGE_W / STAGE_H)
    left = (picture.width - wide) // 2
    cropped = picture.crop((left, 0, left + wide, picture.height))
    return data_uri(cropped.resize((STAGE_W, STAGE_H), Image.Resampling.LANCZOS), "JPEG", 80)


def ringside() -> Image.Image:
    """Ariel's six moods, Arielle's six, and her throw, each standing on the bottom of a cell."""
    rgb = np.asarray(Image.open(SHEETS / RINGSIDE).convert("RGB"))
    height, width, _ = rgb.shape
    top = height * RING_TOP
    tall = (height - top) / RING_ROWS
    wide = width / COLUMNS
    sheet = Image.new("RGBA", (RING_W * COLUMNS, RING_H * RING_ROWS))
    for row in range(RING_ROWS):
        for column in range(COLUMNS):
            cell = cut(
                rgb[
                    round(top + row * tall) + 8 : round(top + row * tall + tall * RING_FIGURE),
                    round(column * wide) + 8 : round((column + 1) * wide) - 8,
                ],
                0.2,
            )
            alpha = cell[..., 3] > 0
            if not alpha.any():
                continue
            ys, xs = np.nonzero(alpha)
            box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
            figure = Image.fromarray(cell, "RGBA").crop(box)
            size = (
                max(1, round(figure.width * RING_SCALE)),
                max(1, round(figure.height * RING_SCALE)),
            )
            figure = figure.resize(size, Image.LANCZOS)
            sheet.paste(
                figure,
                (column * RING_W + (RING_W - size[0]) // 2, (row + 1) * RING_H - 2 - size[1]),
            )
    return sheet


def main() -> None:
    assets = {}
    for name, file in FIGHTERS.items():
        sheet = atlas(name, file)
        backed = Image.new("RGBA", sheet.size, (60, 90, 70, 255))
        backed.alpha_composite(sheet)
        backed.convert("RGB").save(PREVIEW / f"narumble-{name}.png")
        assets[f"{name.upper()}_IMG"] = uri(sheet)
        print(f"{name}: {len(assets[f'{name.upper()}_IMG']) // 1024} KB")
    for name, file in STAGES.items():
        assets[f"{name.upper()}_BG"] = stage(file)
        print(f"{name}: {len(assets[f'{name.upper()}_BG']) // 1024} KB")
    for name, file in SCREENS.items():
        assets[f"{name.upper()}_BG"] = stage(file)
        print(f"{name}: {len(assets[f'{name.upper()}_BG']) // 1024} KB")
    cells = {}
    for name in DEER:
        sheet, cells[name] = deer_atlas(name)
        backed = Image.new("RGBA", sheet.size, (60, 90, 70, 255))
        backed.alpha_composite(sheet)
        backed.convert("RGB").save(PREVIEW / f"narumble-deer-{name}.png")
        assets[f"DEER_{name.upper()}_IMG"] = uri(sheet)
        print(f"{name}: {cells[name]} {len(assets[f'DEER_{name.upper()}_IMG']) // 1024} KB")
    assets["DEER_CELLS"] = cells
    marathon = runners()
    backed = Image.new("RGBA", marathon.size, (60, 90, 70, 255))
    backed.alpha_composite(marathon)
    backed.convert("RGB").save(PREVIEW / "narumble-runners.png")
    assets["RUNNERS_IMG"] = uri(marathon)
    watchers = ringside()
    backed = Image.new("RGBA", watchers.size, (60, 90, 70, 255))
    backed.alpha_composite(watchers)
    backed.convert("RGB").save(PREVIEW / "narumble-ringside.png")
    assets["RINGSIDE_IMG"] = uri(watchers)
    cover = Image.open(SHEETS / COVER).convert("RGB")
    side = min(cover.size)
    left, upper = (cover.width - side) // 2, (cover.height - side) // 2
    cover.crop((left, upper, left + side, upper + side)).resize((320, 320), Image.LANCZOS).save(
        ROOT / "public/covers/narumble.png"
    )
    size = write_assets(ASSETS, assets, "tools/build_narumble.py")
    print(f"assets.js: {size // 1024} KB")


if __name__ == "__main__":
    main()
