"""Rebuild Neoki Cafe's images from the art sheets and embed them in the game.

    python3 tools/build_yoshis_cafe.py

Sheets 140-148. The two face sheets (8 characters by 5 moods: calm, sipping, overjoyed, unsure,
cross) are cut into one atlas of 128x148 cells, one row per character, one column per mood. The
cups sheet (7 drinks by hot small, hot large, iced) is cut into an atlas of 56x56 cells. The bar
is cropped to the strip behind the counter. The street, counter and menu pictures are the
cutscene, and the picture of Yoshi and Ariel is the cover. Sheet 148 is a photo of the real menu's
cover: the orange ネオキ logo is lifted off it by colour (the menu text behind it is grey).
Writes previews to art/preview/, the cover to public/covers/yoshis-cafe.png and the images, as
data URIs, to src/games/yoshis-cafe/assets.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/yoshis-cafe/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/yoshis-cafe.png"

FACE_W, FACE_H = 128, 148  # one face cell: 32 x 37 world pixels at 4x
FACE_BOX_W, FACE_BOX_H = 270, 312  # the box cut round each face on the sheet, before shrinking
CUP = 56  # one cup cell: 14 x 14 world pixels at 4x
CUP_BOX = 250

# The game's characters, in order: sheet, column. Yoshi first, then Ariel and Arielle, the kid,
# then everyone else.
CHARACTERS = [
    (140, 0),  # Yoshi
    (141, 0),  # Ariel
    (141, 1),  # Arielle
    (140, 7),  # the kid in the yellow raincoat
    (140, 1),
    (140, 2),
    (140, 3),
    (140, 4),
    (140, 5),
    (140, 6),
    (141, 2),
    (141, 3),
    (141, 4),
    (141, 5),
    (141, 6),
    (141, 7),  # the shy one, with headphones
]


def load(number: int) -> Image.Image:
    path = next(SHEETS.glob(f"{number}-yoshis-cafe-*"))  # other games share the numbers
    return Image.open(path).convert("RGB")


def runs(profile: np.ndarray, least: int, longest_gap: int = 0) -> list[tuple[int, int]]:
    """Stretches where `profile` is above `least`: the columns or rows that hold something."""
    out: list[tuple[int, int]] = []
    start = None
    for i, value in enumerate(profile):
        if value > least and start is None:
            start = i
        elif value <= least and start is not None:
            if i - start >= 40:
                out.append((start, i))
            start = None
    if start is not None:
        out.append((start, len(profile)))
    return out


def layout(sheet: Image.Image) -> tuple[list[tuple[int, int]], list[tuple[int, int]]]:
    """Where the columns and rows of drawings are: anything coloured or dark counts as ink."""
    pixels = np.asarray(sheet).astype(int)
    ink = ((pixels.max(axis=-1) - pixels.min(axis=-1)) > 25) | (pixels.mean(axis=-1) < 150)
    return runs(ink.sum(axis=0), 8), runs(ink.sum(axis=1), 8)


def boxed(
    sheet: Image.Image, cx: int, top: int, width: int, height: int, lines: int, tolerance: int = 20
) -> Image.Image:
    box = (cx - width // 2, top, cx + width // 2, top + height)
    cut = cutout(sheet, box, tolerance, sheet_backdrop(sheet), lines=lines)
    return despeckled(cut, 200)


def faces() -> Image.Image:
    atlas = Image.new("RGBA", (FACE_W * 5, FACE_H * len(CHARACTERS)))
    sheets = {n: load(n) for n in (140, 141)}
    grids = {n: layout(s) for n, s in sheets.items()}
    for row, (number, column) in enumerate(CHARACTERS):
        sheet = sheets[number]
        columns, rows = grids[number]
        left, right = columns[column]
        for mood, (top, _bottom) in enumerate(rows):
            # the grandmother's grey curls are nearly the grid's grey: cut her out more tightly
            tolerance = 6 if (number, column) == (141, 3) else 20
            lines = 4 if number == 141 else 0
            cut = boxed(sheet, (left + right) // 2, top - 6, FACE_BOX_W, FACE_BOX_H, lines, tolerance)
            atlas.alpha_composite(cut.resize((FACE_W, FACE_H), Image.LANCZOS), (mood * FACE_W, row * FACE_H))
    return hard(atlas)


def cups() -> Image.Image:
    sheet = load(143)
    columns, rows = layout(sheet)
    atlas = Image.new("RGBA", (CUP * len(columns), CUP * len(rows)))
    for r, (top, bottom) in enumerate(rows):
        for c, (left, right) in enumerate(columns):
            cx, cy = (left + right) // 2, (top + bottom) // 2
            # bottom-aligned, so every cup stands on the same line
            cut = boxed(sheet, cx, bottom + 8 - CUP_BOX, CUP_BOX, CUP_BOX, 0, 10)
            del cy
            atlas.alpha_composite(cut.resize((CUP, CUP), Image.LANCZOS), (c * CUP, r * CUP))
    return hard(atlas)


def hard(image: Image.Image) -> Image.Image:
    """Hard edges (a sprite pixel is either there or it isn't) and 255 colours, to keep the
    embedded PNG small."""
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 110, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA").quantize(256, Image.Quantize.FASTOCTREE).convert("RGBA")


def bar() -> Image.Image:
    """The strip of the cafe behind the counter: 160 x 76 world pixels at 4x, with the top of the
    counter at world y 64."""
    sheet = load(142)
    scale = sheet.width / 2720
    box = (int(1000 * scale), int(244 * scale), int(2660 * scale), int(1033 * scale))
    return sheet.crop(box).resize((640, 304), Image.LANCZOS)


LOGO_W = 240
LOGO_RGB = (230, 85, 45)  # Neoki's vermilion, a little brighter than the photo under cafe light


def logo() -> Image.Image:
    """The orange ネオキ logo, alone on a clear background, in one flat colour."""
    from PIL import ImageFilter

    photo = np.asarray(load(148)).astype(float)
    redness = photo[..., 0] - photo[..., 1]  # the paper and the grey type are low, the ink high
    alpha = Image.fromarray((np.clip((redness - 62) / 30, 0, 1) * 255).astype("uint8"))
    # drop specks: keep only what sits next to solid ink
    core = alpha.point(lambda v: 255 if v > 200 else 0)
    core = core.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(9))
    alpha = Image.fromarray(np.minimum(np.asarray(alpha), np.asarray(core)))
    alpha = alpha.crop(alpha.getbbox())
    alpha = alpha.resize((LOGO_W, round(alpha.height * LOGO_W / alpha.width)), Image.LANCZOS)
    mark = Image.new("RGBA", alpha.size, (*LOGO_RGB, 255))
    mark.putalpha(alpha)
    return mark


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    face_atlas = faces()
    cup_atlas = cups()
    backdrop = bar()
    face_atlas.save(PREVIEW / "yoshis-cafe-faces.png")
    cup_atlas.save(PREVIEW / "yoshis-cafe-cups.png")
    backdrop.save(PREVIEW / "yoshis-cafe-bar.png")
    mark = logo()
    mark.save(PREVIEW / "yoshis-cafe-logo.png")
    story = [load(n).resize((640, 960), Image.LANCZOS) for n in (144, 145, 146)]
    load(147).resize((320, 320), Image.LANCZOS).save(COVER, optimize=True)
    size = write_assets(
        ASSETS,
        {
            "FACES_IMG": data_uri(face_atlas),
            "CUPS_IMG": data_uri(cup_atlas),
            "BAR_IMG": data_uri(backdrop, "JPEG", 82),
            "LOGO_IMG": data_uri(mark),
            "STORY_IMGS": [data_uri(picture, "JPEG", 76) for picture in story],
        },
        "tools/build_yoshis_cafe.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
