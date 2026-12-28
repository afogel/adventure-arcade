"""Rebuild Hanoitori!'s 16-bit SNES images from the Flow art sheets and embed them in the game.

    python3 tools/build_hanoitori.py

Sheets 951-955:
- 955-hanoitori-counter.jpg: 16:9 widescreen Omoide Yokocho yakitori counter night backdrop
  (resized to 1280x720 JPEG matching the 640x360 widescreen world at SCALE=2).
- 951-hanoitori-sprites.jpg: 2x4 sprite sheet on flat #D4D4D4:
  - row 0: momo, tsukune, negi, shishito
  - row 1: tare brush, bamboo uchiwa fan, yuzu, golden egg dip
- 954-hanoitori-cuts.jpg: 1x4 sprite sheet on flat #D4D4D4:
  - row 2: kawa (crispy skin), hatsu (heart), tebasaki (wing), ceramic tare glaze pot
  -> combined into 288x216 RGBA PNG (SPRITES_IMG, 4x3 grid of 72x72 cells).
- 952-hanoitori-cast.jpg: 1x4 portrait sheet on flat #D4D4D4:
  - ariel, arielle, couple cheering, yakitori master chef
  -> packed into 384x96 RGBA PNG (CAST_IMG, 96x96 cells).
- 953-hanoitori-cover.jpg: square cover resized to 320x320 PNG (public/covers/hanoitori.png)
  and embedded as COVER_IMG JPEG for the title banner.

Writes previews to art/preview/, cover to public/covers/hanoitori.png, and embedded data URIs
to src/games/hanoitori/assets.js.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/hanoitori/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/hanoitori.png"

BACKDROP_SIZE = (1280, 720)
SPRITE_CELL = 72
CAST_CELL = 96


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
    tol: int = 18,
    pad: int = 18,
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
            row_boxes.append(
                (
                    max(0, x0 - pad),
                    max(0, y0 - pad),
                    min(sheet.width, x1 + pad),
                    min(sheet.height, y1 + pad),
                )
            )
        grid.append(row_boxes)
    return grid


def filled(image: Image.Image) -> Image.Image:
    """Restores opaque alpha for pixels enclosed inside a sprite's dark outline."""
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


def hard(image: Image.Image, colours: int = 192) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 110, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA").quantize(colours, Image.Quantize.FASTOCTREE).convert("RGBA")


def fit_cell(sprite: Image.Image, cell: int, pad: int = 2, anchor: str = "middle") -> Image.Image:
    max_dim = cell - pad * 2
    scale = min(max_dim / max(1, sprite.width), max_dim / max(1, sprite.height))
    size = (max(1, round(sprite.width * scale)), max(1, round(sprite.height * scale)))
    small = hard(sprite.resize(size, Image.Resampling.LANCZOS))
    out = Image.new("RGBA", (cell, cell), (0, 0, 0, 0))
    dx = (cell - size[0]) // 2
    dy = (cell - size[1] - pad) if anchor == "bottom" else (cell - size[1]) // 2
    out.paste(small, (dx, dy))
    return out


def cover_crop(image: Image.Image, size: tuple[int, int]) -> Image.Image:
    tw, th = size
    sw, sh = image.size
    target_ratio = tw / th
    src_ratio = sw / sh
    if src_ratio > target_ratio:
        nw = round(sh * target_ratio)
        left = (sw - nw) // 2
        box = (left, 0, left + nw, sh)
    else:
        nh = round(sw / target_ratio)
        top = (sh - nh) // 2
        box = (0, top, sw, top + nh)
    return image.crop(box).resize((tw, th), Image.Resampling.LANCZOS)


def cut_sprite(sheet: Image.Image, box: tuple[int, int, int, int], backdrop: np.ndarray) -> Image.Image:
    cut = cutout(sheet, box, 18, backdrop)
    cut = filled(cut)
    cut = despeckled(cut, 80)
    bbox = cut.getbbox()
    assert bbox is not None, f"empty cutout for box {box}"
    return cut.crop(bbox)


def build_sprites() -> Image.Image:
    sheet1 = load("951-hanoitori-sprites.jpg")
    bg1 = sheet_backdrop(sheet1)
    grid1 = row_cells(sheet1, bg1, 2, 4)

    sheet2 = load("954-hanoitori-cuts.jpg")
    bg2 = sheet_backdrop(sheet2)
    grid2 = row_cells(sheet2, bg2, 1, 4)

    atlas = Image.new("RGBA", (SPRITE_CELL * 4, SPRITE_CELL * 3), (0, 0, 0, 0))
    for r in range(2):
        for c in range(4):
            sprite = cut_sprite(sheet1, grid1[r][c], bg1)
            cell = fit_cell(sprite, SPRITE_CELL, pad=3, anchor="middle")
            atlas.paste(cell, (c * SPRITE_CELL, r * SPRITE_CELL))
    for c in range(4):
        sprite = cut_sprite(sheet2, grid2[0][c], bg2)
        cell = fit_cell(sprite, SPRITE_CELL, pad=3, anchor="middle")
        atlas.paste(cell, (c * SPRITE_CELL, 2 * SPRITE_CELL))
    return atlas


def build_cast() -> Image.Image:
    sheet = load("952-hanoitori-cast.jpg")
    backdrop = sheet_backdrop(sheet)
    grid = row_cells(sheet, backdrop, 1, 4)
    strip = Image.new("RGBA", (CAST_CELL * 4, CAST_CELL), (0, 0, 0, 0))
    for c in range(4):
        portrait = cut_sprite(sheet, grid[0][c], backdrop)
        cell = fit_cell(portrait, CAST_CELL, pad=2, anchor="bottom")
        strip.paste(cell, (c * CAST_CELL, 0))
    return strip


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    COVER.parent.mkdir(parents=True, exist_ok=True)

    backdrop = cover_crop(load("955-hanoitori-counter.jpg"), BACKDROP_SIZE)
    sprites = build_sprites()
    cast = build_cast()
    cover_raw = load("953-hanoitori-cover.jpg")
    cover_sq = cover_crop(cover_raw, (320, 320))
    cover_banner = cover_crop(cover_raw, (480, 480))

    backdrop.save(PREVIEW / "hanoitori-grill.png")
    sprites.save(PREVIEW / "hanoitori-sprites.png")
    cast.save(PREVIEW / "hanoitori-cast.png")
    cover_sq.save(COVER, optimize=True)

    size = write_assets(
        ASSETS,
        {
            "BACKDROP_IMG": data_uri(backdrop, "JPEG", quality=80),
            "SPRITES_IMG": data_uri(sprites, "PNG"),
            "CAST_IMG": data_uri(cast, "PNG"),
            "COVER_IMG": data_uri(cover_banner, "JPEG", quality=82),
        },
        "tools/build_hanoitori.py",
    )
    print(f"Wrote {ASSETS} ({size // 1024} KB), {COVER}, and previews in {PREVIEW}")


if __name__ == "__main__":
    main()
