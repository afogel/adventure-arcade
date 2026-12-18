"""Rebuild Signsekai!'s SNES images from the Flow art sheets and embed them in the game.

    python3 tools/build_signsekai.py

Sheets 710-713:
- 710-signsekai-street.jpg: Osaka Shinsekai night street backdrop (cropped/framed to 640x432 JPEG).
- 711-signsekai-signs.jpg: 8 iconic 3D signs & rival facades (2x4 grid -> 1024x128 atlas of 128x128).
- 712-signsekai-cast.jpg: 6 characters (row 0 -> 384x64 atlas of 64x64) + 6 food icons
  (row 1 -> 288x48 atlas of 48x48).
- 713-signsekai-cover.jpg: square cover resized to 320x320 PNG.

Writes previews to art/preview/, cover to public/covers/signsekai.png, and embedded data URIs
to src/games/signsekai/assets.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/signsekai/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/signsekai.png"

STREET_SIZE = (640, 432)
SIGN_CELL = 128
CAST_CELL = 64
FOOD_CELL = 48


def load(name: str) -> Image.Image:
    return Image.open(SHEETS / name).convert("RGB")


def runs(profile: np.ndarray, least: int, min_span: int = 20) -> list[tuple[int, int]]:
    out: list[tuple[int, int]] = []
    start = None
    for i, value in enumerate(profile):
        if value > least and start is None:
            start = i
        elif value <= least and start is not None:
            if i - start >= min_span:
                out.append((start, i))
            start = None
    if start is not None and len(profile) - start >= min_span:
        out.append((start, len(profile)))
    return out


def row_cells(
    sheet: Image.Image,
    backdrop: np.ndarray,
    expected_rows: int,
    expected_cols: int,
    tol: int = 22,
) -> list[list[tuple[int, int, int, int]]]:
    arr = np.asarray(sheet).astype(int)
    diff = np.abs(arr[:, :, None, :] - backdrop[None, None]).max(axis=-1).min(axis=-1) > tol
    row_spans = runs(diff.sum(axis=1), 10, min_span=40)
    assert len(row_spans) == expected_rows, f"expected {expected_rows} rows, got {row_spans}"
    grid: list[list[tuple[int, int, int, int]]] = []
    for y0, y1 in row_spans:
        col_spans = runs(diff[y0:y1].sum(axis=0), 4, min_span=25)
        assert len(col_spans) == expected_cols, f"expected {expected_cols} cols, got {col_spans}"
        row_boxes: list[tuple[int, int, int, int]] = []
        for x0, x1 in col_spans:
            pad_x0 = max(0, x0 - 14)
            pad_y0 = max(0, y0 - 14)
            pad_x1 = min(sheet.width, x1 + 14)
            pad_y1 = min(sheet.height, y1 + 14)
            row_boxes.append((pad_x0, pad_y0, pad_x1, pad_y1))
        grid.append(row_boxes)
    return grid


def hard(image: Image.Image, colours: int = 256) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 110, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA").quantize(colours, Image.Quantize.FASTOCTREE).convert("RGBA")


def trim_cutout(
    sheet: Image.Image,
    box: tuple[int, int, int, int],
    backdrop: np.ndarray,
    tol: int = 14,
    speckle: int = 90,
) -> Image.Image:
    cut = cutout(sheet, box, tolerance=tol, colours=backdrop, lines=0)
    cut = despeckled(cut, speckle)
    bbox = cut.getbbox()
    return cut.crop(bbox) if bbox else cut


def fit_cell(
    sprite: Image.Image,
    cell: int,
    pad: int = 2,
    bottom_align: bool = True,
    scale: float | None = None,
) -> Image.Image:
    max_dim = cell - pad * 2
    if scale is None:
        scale = min(max_dim / max(1, sprite.width), max_dim / max(1, sprite.height))
    nw = max(1, round(sprite.width * scale))
    nh = max(1, round(sprite.height * scale))
    resized = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", (cell, cell), (0, 0, 0, 0))
    px = (cell - nw) // 2
    py = (cell - pad - nh) if bottom_align else (cell - nh) // 2
    frame.alpha_composite(resized, (px, py))
    return frame


def build_street() -> Image.Image:
    raw = load("710-signsekai-street.jpg")
    # Crop very slightly left/right to keep all 3 shops while targeting 640x432 (1.4815 aspect).
    cropped = raw.crop((110, 0, 2610, raw.height))  # 2500 x 1530
    target_h = round(cropped.width * STREET_SIZE[1] / STREET_SIZE[0])  # 1688
    extra_h = target_h - cropped.height  # 158
    top_pad = 118
    bot_pad = extra_h - top_pad  # 40
    arr = np.asarray(cropped)
    top_strip = arr[0:1].mean(axis=1).astype(np.uint8)  # 1x3 mean night sky color
    bot_strip = np.array([22, 22, 34], dtype=np.uint8)  # clean dark road curb base

    canvas = Image.new("RGB", (cropped.width, target_h))
    top_block = Image.fromarray(np.broadcast_to(top_strip, (top_pad, cropped.width, 3)).copy())
    bot_block = Image.fromarray(np.broadcast_to(bot_strip, (bot_pad, cropped.width, 3)).copy())
    canvas.paste(top_block, (0, 0))
    canvas.paste(cropped, (0, top_pad))
    canvas.paste(bot_block, (0, top_pad + cropped.height))
    return canvas.resize(STREET_SIZE, Image.Resampling.LANCZOS)


def build_signs() -> Image.Image:
    sheet = load("711-signsekai-signs.jpg")
    bg = sheet_backdrop(sheet)
    grid = row_cells(sheet, bg, 2, 4)
    ordered_boxes = grid[0] + grid[1]
    # Tighter tolerance (13) preserves light cream/stone internals inside outlines.
    cutouts = [trim_cutout(sheet, box, bg, tol=13, speckle=100) for box in ordered_boxes]
    atlas = Image.new("RGBA", (SIGN_CELL * 8, SIGN_CELL), (0, 0, 0, 0))
    for idx, cut in enumerate(cutouts):
        cell_img = fit_cell(cut, SIGN_CELL, pad=2, bottom_align=True)
        atlas.alpha_composite(cell_img, (idx * SIGN_CELL, 0))
    return hard(atlas, 256)


def build_cast_and_food() -> tuple[Image.Image, Image.Image]:
    sheet = load("712-signsekai-cast.jpg")
    bg = sheet_backdrop(sheet)
    grid = row_cells(sheet, bg, 2, 6)

    char_cuts = [trim_cutout(sheet, box, bg, tol=13, speckle=80) for box in grid[0]]
    max_char_h = max(c.height for c in char_cuts)
    max_char_w = max(c.width for c in char_cuts)
    char_scale = min((CAST_CELL - 4) / max_char_w, (CAST_CELL - 4) / max_char_h)
    cast_atlas = Image.new("RGBA", (CAST_CELL * 6, CAST_CELL), (0, 0, 0, 0))
    for idx, cut in enumerate(char_cuts):
        cell_img = fit_cell(cut, CAST_CELL, pad=2, bottom_align=True, scale=char_scale)
        cast_atlas.alpha_composite(cell_img, (idx * CAST_CELL, 0))

    food_cuts = [trim_cutout(sheet, box, bg, tol=12, speckle=60) for box in grid[1]]
    food_atlas = Image.new("RGBA", (FOOD_CELL * 6, FOOD_CELL), (0, 0, 0, 0))
    for idx, cut in enumerate(food_cuts):
        cell_img = fit_cell(cut, FOOD_CELL, pad=2, bottom_align=False)
        food_atlas.alpha_composite(cell_img, (idx * FOOD_CELL, 0))

    return hard(cast_atlas, 256), hard(food_atlas, 256)


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    street = build_street()
    signs = build_signs()
    cast, food = build_cast_and_food()

    street.save(PREVIEW / "signsekai-street.png")
    signs.save(PREVIEW / "signsekai-signs.png")
    cast.save(PREVIEW / "signsekai-cast.png")
    food.save(PREVIEW / "signsekai-food.png")

    cover = load("713-signsekai-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)

    size = write_assets(
        ASSETS,
        {
            "STREET_IMG": data_uri(street, "JPEG", 82),
            "SIGNS_IMG": data_uri(signs),
            "CAST_IMG": data_uri(cast),
            "FOOD_IMG": data_uri(food),
        },
        "tools/build_signsekai.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
