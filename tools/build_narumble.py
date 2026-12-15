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

Sheets 620 on are the places: whole 16:9 pictures. Each is fitted to the game's 16:9 picture about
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

Sheets 610, 612 and 660 are small things drawn over a fight (hit stars, dust, the senbei round
a dizzy head, what circles a cracked-up deer, its aura, coins, a rosette); the ones used go in
one atlas (effects.ts). Sheet 632 is blank ribbons for the words on screen.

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
    "isabelle": "677-narumble-isabelle.png",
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
# The size a place is embedded at: 16:9, as the game's canvas.
STAGE_W, STAGE_H = 1280, 720
# Whole-screen pictures behind the menus: the tournament board and the versus rays.
SCREENS = {
    "board": "630-narumble-board.png",
    "versus": "631-narumble-versus.png",
}
# The cover is cut square from its middle for the library.
COVER = "633-narumble-cover.png"
# Sheets 670-676: each person's combo moves, 6 columns by 3 rows under a written header, which
# become rows 5 to 7 of that person's atlas.
COMBOS = {
    "oji": "670-narumble-oji-combos.png",
    "bib42": "671-narumble-bib42-combos.png",
    "junior": "672-narumble-junior-combos.png",
    "bob": "673-narumble-bob-combos.png",
    "svetlana": "674-narumble-svetlana-combos.png",
    "senbeimaru": "675-narumble-senbeimaru-combos.png",
    "monk": "676-narumble-monk-combos.png",
    "isabelle": "678-narumble-isabelle-combos.png",
}
COMBO_ROWS = 3
# The cell measured to match the two sheets' scales: the perfect guard, a plain standing pose.
COMBO_MEASURED = 3
# Combo frames centred on the whole figure: the slide, the dive, popped into the air.
COMBO_WHOLE = {9, 15, 17}
# The cutscene pictures: wide 8:3 panels, kept whole.
# Story pictures, by name: wide 7:3 panels, kept whole. Each shows something that really
# happened, and nothing that did not.
SCENES: dict[str, str] = {
    "races": "642-narumble-two-races.png",
    "bark": "643-narumble-barking.png",
    "vendor": "644-narumble-vendor.jpg",
    "crowded": "645-narumble-not-teasing.png",
    "incense": "641-narumble-incense.png",
}
SCENE_W, SCENE_H = 1344, 576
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
# Small things drawn over a fight, from three sheets, all put in one atlas of FX_CELL squares
# in this order (keep in step with src/games/narumble/effects.ts). Each sheet is described by
# where its rows are (as shares of its height), how many columns it has across which share of
# its width, and how much of a cell's top and bottom is writing rather than picture.
FX_SHEETS = {
    "612": ("612-narumble-effects.png", [(0.224, 0.378), (0.429, 0.584), (0.635, 0.791)], 8, (0, 1), 0, 0),
    "660": ("660-narumble-effects.png", [(0.159, 0.364), (0.364, 0.569), (0.569, 0.774), (0.774, 0.978)], 6, (0.018, 0.984), 0.2, 0),
    "610": ("610-narumble-helpers.png", [(0.179, 0.455), (0.458, 0.734), (0.737, 1.0)], 6, (0, 1), 0, 0.36),
    "614": ("614-narumble-pale-effects.png", [(0.352, 0.563), (0.563, 0.775), (0.775, 0.998)], 6, (0.001, 0.998), 0.04, 0.04),
}
# (sheet, row, column), in atlas order
FX = (
    [("612", 0, c) for c in range(7)]  # 0-2 stars, 3-5 puffs (too pale to cut), 6 the shield
    + [("612", 1, c) for c in range(6)]  # 7-10 senbei circling, 11 a senbei, 12 a bitten one
    + [("612", 2, 2), ("612", 2, 3)]  # 13, 14 a hoof coin won and not yet won
    + [("660", 1, c) for c in range(6)]  # 15-20 what circles a cracked-up head
    + [("660", 2, c) for c in range(6)]  # 21-23 the crackling aura, 24-26 the golden one
    + [("660", 3, c) for c in range(6)]  # 27 lock, 28 open lock, 29 burst, 30 rosette, 31 bell, 32 halo
    + [("660", 0, 2), ("660", 0, 4)]  # 33 the golden senbei, 34 crumbs
    + [("610", 2, 3), ("610", 2, 4)]  # 35 a cloud of fur, 36 hearts
    + [("614", 0, c) for c in range(6)]  # 37-39 dust, 40 a landing ring, 41 steam, 42 a poof
    + [("614", 2, c) for c in range(6)]  # 43 slash, 44 two, 45 rising, 46 diving, 47 shockwave, 48 flash
)
FX_CELL, FX_COLUMNS = 96, 8
# Sheet 632: six blank ribbons, 2 across and 3 down. The red and the gold are used.
RIBBONS = "632-narumble-ribbons.png"
RIBBON_CELLS = [(0, 0), (0, 1)]
RIBBON_W, RIBBON_H = 400, 120
DEER_ROWS = 5
# World pixels per atlas pixel, as in people.ts.
WORLD = 0.3
# Deer frames centred on the whole figure: flat on the back, the comedown.
DEER_WHOLE = {10, 23}
# The deer measured for its height is the first frame's, unless that one is lying down or
# crouched much lower than the deer walks.
DEER_MEASURED = {"dokanai": 2, "boroboro": 2}
# a cell that does not cut cleanly (the gang's second ready stance fills its cell edge to edge,
# with backdrop closed in between the three of them), and the cell drawn in its place
DEER_INSTEAD = {("gang", 1): 0}
# the gang's sheet has a backdrop that pales toward the middle of a cell, so the gaps closed in
# between its three deer are further from the backdrop's colour than on the other sheets
DEER_PLAIN = {"gang": 18}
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


def cut(rgb: np.ndarray, share: float, pockets: bool = True, plain_within: int = 6) -> np.ndarray:
    """One cell as RGBA with its backdrop, grid, shadow and floating marks gone."""
    pixels = rgb.astype(int)
    height, width, _ = pixels.shape
    border = np.concatenate([pixels[0], pixels[-1], pixels[:, 0], pixels[:, -1]])
    pale = border[border.sum(axis=1) > 600]
    # (sheet 614 is on a dark backdrop, so that its white things can be told from it)
    backdrop = np.median(pale if len(pale) > len(border) // 2 else border, axis=0)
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
    plain = (np.abs(pixels - backdrop).max(axis=-1) < plain_within) & solid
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


def combo_grid(rgb: np.ndarray) -> tuple[list[int], list[int]]:
    """Where a combo sheet's three rows and six columns begin and end."""
    height, width, _ = rgb.shape
    ys = [y for y in found_lines(rgb, 0) if y < height - 40][-COMBO_ROWS:]
    if len(ys) == COMBO_ROWS - 1:
        ys = [max(0, ys[0] - (ys[1] - ys[0]))] + ys
    lines = found_lines(rgb[ys[0] :], 1)
    inner = [x for x in lines if width * 0.05 < x < width * 0.95]
    if len(inner) != COLUMNS - 1 or len(ys) != COMBO_ROWS:
        raise SystemExit(f"combo grid not found ({lines}, {ys})")
    left = max([x for x in lines if x <= width * 0.05], default=0)
    right = min([x for x in lines if x >= width * 0.95], default=width)
    return [left] + inner + [right], ys + [height]


def combos(name: str, sheet: Image.Image) -> None:
    """Pastes a person's combo frames into rows 5 to 7 of their atlas, at the atlas's scale."""
    rgb = np.asarray(Image.open(SHEETS / COMBOS[name]).convert("RGB"))
    xs, ys = combo_grid(rgb)
    cells = {}
    for frame in range(COMBO_ROWS * COLUMNS):
        row, column = divmod(frame, COLUMNS)
        box = rgb[ys[row] + 8 : ys[row + 1] - 7, xs[column] + 8 : xs[column + 1] - 7]
        cells[frame] = cut(box, 0.12)
    # as tall as the same person standing ready on their first sheet
    ready = np.asarray(sheet.crop((0, 0, CELL_W, CELL_H)))[..., 3] > 0
    measured = np.nonzero((cells[COMBO_MEASURED][..., 3] > 0).any(axis=1))[0]
    scale = np.nonzero(ready.any(axis=1))[0].size / (measured.max() + 1 - measured.min())
    for frame, cell in cells.items():
        alpha = cell[..., 3] > 0
        if not alpha.any():
            continue
        rows, columns = np.nonzero(alpha)
        top, bottom, left, right = rows.min(), rows.max() + 1, columns.min(), columns.max() + 1
        if frame in COMBO_WHOLE:
            centre = (left + right) / 2
        else:
            feet = np.nonzero(alpha[bottom - max(6, (bottom - top) // 8) : bottom].any(axis=0))[0]
            centre = (feet.min() + feet.max() + 1) / 2
        figure = Image.fromarray(cell, "RGBA").crop((left, top, right, bottom))
        # a frame too wide or tall for the cell is shrunk to fit it
        # a frame too wide for the cell about its feet is centred on the whole of itself instead,
        # and one still too big is shrunk to fit
        if max(centre - left, right - centre) * scale > CELL_W / 2 - 1:
            centre = (left + right) / 2
        reach = max(centre - left, right - centre)
        fit = min(scale, (CELL_W / 2 - 1) / reach, (CELL_H - FOOT - 1) / (bottom - top))
        size = (max(1, round(figure.width * fit)), max(1, round(figure.height * fit)))
        row, column = divmod(frame, COLUMNS)
        sheet.paste(
            figure.resize(size, Image.LANCZOS),
            (
                column * CELL_W + round(CELL_W / 2 - (centre - left) * fit),
                (ROWS + row + 1) * CELL_H - FOOT - size[1],
            ),
        )
    print(f"  {name} combos at {scale:.2f}")


def atlas(name: str, file: str) -> Image.Image:
    rgb = np.asarray(Image.open(SHEETS / file).convert("RGB"))
    # a sheet whose grid is drawn as a frame, with empty backdrop round it: keep only the frame
    across = found_lines(rgb, 0)
    if len(across) == ROWS + 1 and across[0] > 40:
        down = found_lines(rgb[across[0] : across[-1]], 1)
        if len(down) == COLUMNS + 1:
            rgb = rgb[across[0] : across[-1], down[0] : down[-1]]
    xs = grid_lines(rgb, 1, COLUMNS)
    ys = grid_lines(rgb, 0, ROWS)
    sheet = Image.new("RGBA", (CELL_W * COLUMNS, CELL_H * (ROWS + COMBO_ROWS)))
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


def inside(rgb: np.ndarray) -> np.ndarray:
    """A cell without the frame some sheets draw round it: a white gutter, or a tinted band
    with the row's name on it. Lines are taken off each side until one is the cell's own colour.
    """
    own = np.median(rgb.reshape(-1, 3), axis=0)

    def framed(line: np.ndarray) -> bool:
        return bool(np.abs(np.median(line, axis=0) - own).max() > 8)

    top, bottom, left, right = 0, rgb.shape[0], 0, rgb.shape[1]
    for _ in range(40):
        if framed(rgb[top, left:right]):
            top += 1
        if framed(rgb[bottom - 1, left:right]):
            bottom -= 1
        if framed(rgb[top:bottom, left]):
            left += 1
        if framed(rgb[top:bottom, right - 1]):
            right -= 1
    return rgb[top:bottom, left:right]


def unlettered(rgb: np.ndarray) -> np.ndarray:
    """A cell with the writing in it painted over: a row's name at the top, a caption below.

    Letters are small dark marks standing on bare backdrop; a figure's own dark marks touch
    its colours, or something brighter than the backdrop.
    """
    pixels = rgb.astype(int)
    total = pixels.sum(axis=-1)
    backdrop = np.median(pixels.reshape(-1, 3), axis=0)
    spread = pixels.max(axis=-1) - pixels.min(axis=-1)
    dark = (total < 400) & (spread < 60)
    figure = ((spread > 50) & ~dark) | (total > backdrop.sum() + 20)
    near = figure
    for _ in range(4):
        near = grown(near)
    labels, sizes = regions(dark)
    sizes = np.asarray(sizes)
    touching = np.bincount(labels[near & dark], minlength=len(sizes))
    rows = np.nonzero(dark.any(axis=1))[0]
    tall = np.zeros(len(sizes), int)
    if len(rows):
        first = np.full(len(sizes), rgb.shape[0])
        last = np.zeros(len(sizes), int)
        at_row = np.repeat(np.arange(rgb.shape[0])[:, None], rgb.shape[1], axis=1)
        np.minimum.at(first, labels[dark], at_row[dark])
        np.maximum.at(last, labels[dark], at_row[dark])
        tall = last - first + 1
    letter = (sizes < 1500) & (tall < 48) & (touching * 20 < np.maximum(sizes, 1))
    letter[0] = False
    writing = np.isin(labels, np.nonzero(letter)[0]) & dark
    for _ in range(3):
        writing = grown(writing)
    out = rgb.copy()
    out[writing & ~figure] = backdrop.astype(np.uint8)
    return out


def deer_atlas(name: str) -> tuple[Image.Image, list[int]]:
    """A deer's atlas and the size of its cells."""
    file, tall, special = DEER[name]
    rgb = np.asarray(Image.open(SHEETS / file).convert("RGB"))
    height, width, _ = rgb.shape
    ys = found_lines(rgb, 0)
    # the line under the header is not always drawn: the first row is as tall as the second
    if len(ys) == DEER_ROWS - 1:
        ys = [max(0, ys[0] - (ys[1] - ys[0]))] + ys
    xs = found_lines(rgb[ys[0] :], 1)
    # the cells either share their lines and run to the edges of the sheet, or are boxes of
    # their own with a row's name written between one row of boxes and the next
    if len(xs) != COLUMNS + 1:
        xs = [0] + xs + [width]
    ys = ys + [height]
    bands = list(zip(ys, ys[1:]))
    tallest = max(bottom - top for top, bottom in bands)
    bands = [(top, bottom) for top, bottom in bands if bottom - top > 0.6 * tallest]
    if len(xs) != COLUMNS + 1 or len(bands) != DEER_ROWS:
        raise SystemExit(f"{name}: grid not found ({xs}, {ys})")
    used = set(range(12)) | set(range(12, 12 + special)) | set(range(18, 29))
    figures = {}
    for frame in sorted(used):
        row, column = divmod(frame, COLUMNS)
        row, column = divmod(DEER_INSTEAD.get((name, frame), frame), COLUMNS)
        top, bottom = bands[row]
        box = unlettered(inside(rgb[top + 8 : bottom - 7, xs[column] + 8 : xs[column + 1] - 7]))
        cell = cut(box, DIZZY_SHARE if frame == DIZZY else 0.12, plain_within=DEER_PLAIN.get(name, 6))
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


def piece(
    rgb: np.ndarray, box: tuple[int, int, int, int], pockets: bool = False
) -> Image.Image | None:
    """Whatever is drawn in `box` (left, top, right, bottom), every scrap of it, cut out."""
    left, top, right, bottom = box
    cell = cut(rgb[top:bottom, left:right], 0, pockets=pockets)
    alpha = cell[..., 3] > 0
    if not alpha.any():
        return None
    rows, columns = np.nonzero(alpha)
    return Image.fromarray(cell, "RGBA").crop(
        (columns.min(), rows.min(), columns.max() + 1, rows.max() + 1)
    )


def fitted(figure: Image.Image, wide: int, tall: int) -> Image.Image:
    """`figure` shrunk to fit a wide x tall cell and centred in it."""
    scale = min((wide - 4) / figure.width, (tall - 4) / figure.height, 1)
    size = (max(1, round(figure.width * scale)), max(1, round(figure.height * scale)))
    out = Image.new("RGBA", (wide, tall))
    out.paste(figure.resize(size, Image.LANCZOS), ((wide - size[0]) // 2, (tall - size[1]) // 2))
    return out


def effects() -> Image.Image:
    sheets = {}
    for key, (file, *_) in FX_SHEETS.items():
        sheets[key] = np.asarray(Image.open(SHEETS / file).convert("RGB"))
    atlas_rows = -(-len(FX) // FX_COLUMNS)
    sheet = Image.new("RGBA", (FX_CELL * FX_COLUMNS, FX_CELL * atlas_rows))
    for at, (key, row, column) in enumerate(FX):
        _, rows, columns, (start, end), above, below = FX_SHEETS[key]
        rgb = sheets[key]
        height, width, _ = rgb.shape
        top, bottom = rows[row][0] * height, rows[row][1] * height
        wide = (end - start) * width / columns
        left = start * width + column * wide
        figure = piece(
            rgb,
            (
                round(left) + (24 if key == "614" else 10),
                round(top + (bottom - top) * above) + 10,
                round(left + wide) - (24 if key == "614" else 10),
                round(bottom - (bottom - top) * below) - 10,
            ),
            pockets=True,
        )
        if figure is None:
            print(f"  effect {at} is empty")
            continue
        sheet.paste(
            fitted(figure, FX_CELL, FX_CELL),
            ((at % FX_COLUMNS) * FX_CELL, (at // FX_COLUMNS) * FX_CELL),
        )
    return sheet


def ribbons() -> Image.Image:
    rgb = np.asarray(Image.open(SHEETS / RIBBONS).convert("RGB"))
    height, width, _ = rgb.shape
    sheet = Image.new("RGBA", (RIBBON_W, RIBBON_H * len(RIBBON_CELLS)))
    for at, (row, column) in enumerate(RIBBON_CELLS):
        figure = piece(
            rgb,
            (
                column * width // 2 + 10,
                row * height // 3 + 10,
                (column + 1) * width // 2 - 10,
                (row + 1) * height // 3 - 10,
            ),
        )
        if figure is not None:
            sheet.paste(fitted(figure, RIBBON_W, RIBBON_H), (0, at * RIBBON_H))
    return sheet


def uri(image: Image.Image) -> str:
    """A PNG of at most 255 colours, alpha kept: a quarter the size of the full-colour one."""
    reduced = image.quantize(255, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    buffer = io.BytesIO()
    reduced.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def stage(file: str) -> str:
    """A place's picture cut to 16:9 about its middle, as a JPEG data: URI."""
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
        combos(name, sheet)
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
    for name, file in SCENES.items():
        picture = Image.open(SHEETS / file).convert("RGB")
        assets[f"{name.upper()}_BG"] = data_uri(
            picture.resize((SCENE_W, SCENE_H), Image.Resampling.LANCZOS), "JPEG", 80
        )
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
    for name, made in (("fx", effects()), ("ribbons", ribbons())):
        backed = Image.new("RGBA", made.size, (60, 90, 70, 255))
        backed.alpha_composite(made)
        backed.convert("RGB").save(PREVIEW / f"narumble-{name}.png")
        assets[f"{name.upper()}_IMG"] = uri(made)
        print(f"{name}: {len(assets[f'{name.upper()}_IMG']) // 1024} KB")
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
