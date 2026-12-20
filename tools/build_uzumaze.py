"""Rebuild Uzumaze!'s 16-bit SNES images from the Flow art sheets and embed them in the game.

    python3 tools/build_uzumaze.py

Sheets 910-913:
- 910-uzumaze-strait.jpg: Naruto Strait, Onaruto Bridge, Shikoku dock & Awaji pier backdrop
  (resized/cropped to 640x960 JPEG matching the 320x480 world at SCALE=2).
- 911-uzumaze-boats.jpg: 2x4 sprite sheet on flat #D4D4D4:
  - row 0: 4 top-down boats (red, gold, mint, vip) -> 256x64 RGBA PNG (BOATS_IMG)
  - row 1: 4 chunky icons (whirlpool, onion, hat, cam) -> 256x64 RGBA PNG (ICONS_IMG)
- 912-uzumaze-couple.jpg: 1x4 portrait sheet (idle, cheer, gasp, kiss) -> 384x96 RGBA PNG (COUPLE_IMG)
- 913-uzumaze-cover.jpg: square cover resized to 320x320 PNG (public/covers/uzumaze.png)

Writes previews to art/preview/, cover to public/covers/uzumaze.png, and embedded data URIs
to src/games/uzumaze/assets.js.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/uzumaze/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/uzumaze.png"

STRAIT_SIZE = (640, 960)
BOAT_CELL = 64
ICON_CELL = 64
COUPLE_CELL = 96

BOAT_IDS = ["red", "gold", "mint", "vip"]
ICON_IDS = ["whirlpool", "onion", "hat", "cam"]
COUPLE_IDS = ["idle", "cheer", "gasp", "kiss"]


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
    tol: int = 20,
    pad: int = 20,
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
    nw = max(1, round(sprite.width * scale))
    nh = max(1, round(sprite.height * scale))
    resized = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", (cell, cell), (0, 0, 0, 0))
    px = (cell - nw) // 2
    py = cell - nh - pad if anchor == "bottom" else (cell - nh) // 2
    frame.alpha_composite(resized, (px, py))
    return frame


def build_strait() -> Image.Image:
    raw = load("910-uzumaze-strait.jpg")
    # Center-crop horizontally if aspect differs from 2:3 (640x960)
    target_ratio = STRAIT_SIZE[0] / STRAIT_SIZE[1]
    raw_ratio = raw.width / raw.height
    if raw_ratio > target_ratio:
        crop_w = round(raw.height * target_ratio)
        left = (raw.width - crop_w) // 2
        cropped = raw.crop((left, 0, left + crop_w, raw.height))
    else:
        crop_h = round(raw.width / target_ratio)
        top = (raw.height - crop_h) // 2
        cropped = raw.crop((0, top, raw.width, top + crop_h))
    return cropped.resize(STRAIT_SIZE, Image.Resampling.LANCZOS)


def cut_strip(
    sheet: Image.Image,
    boxes: list[tuple[int, int, int, int]],
    backdrop: np.ndarray,
    ids: list[str],
    cell: int,
    solid_flags: list[bool],
    tols: list[int],
    anchor: str = "middle",
    pad: int = 2,
    colours: int = 192,
) -> Image.Image:
    strip = Image.new("RGBA", (cell * len(ids), cell), (0, 0, 0, 0))
    for i, (item_id, box, solid, tol) in enumerate(zip(ids, boxes, solid_flags, tols)):
        cut = cutout(sheet, box, tolerance=tol, colours=backdrop, lines=0)
        if solid:
            cut = filled(cut)
        cut = despeckled(cut, 50)
        bbox = cut.getbbox()
        if bbox:
            cut = cut.crop(bbox)
        tile = fit_cell(cut, cell, pad=pad, anchor=anchor)
        strip.alpha_composite(tile, (i * cell, 0))
        alpha = np.asarray(tile)[..., 3] > 110
        print(f"  [{i}] {item_id:<10s} size={cut.size} opaque={alpha.mean() * 100:5.1f}%")
    return hard(strip, colours)


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    ASSETS.parent.mkdir(parents=True, exist_ok=True)

    strait = build_strait()

    print("Cutting 911-uzumaze-boats.jpg...")
    boats_sheet = load("911-uzumaze-boats.jpg")
    bg_boats = sheet_backdrop(boats_sheet)
    grid_boats = row_cells(boats_sheet, bg_boats, expected_rows=2, expected_cols=4, tol=18)
    boats = cut_strip(
        boats_sheet,
        grid_boats[0],
        bg_boats,
        BOAT_IDS,
        BOAT_CELL,
        solid_flags=[True, True, True, True],
        tols=[14, 14, 14, 14],
        anchor="middle",
        pad=2,
        colours=192,
    )
    icons = cut_strip(
        boats_sheet,
        grid_boats[1],
        bg_boats,
        ICON_IDS,
        ICON_CELL,
        # Whirlpool has wispy white-foam outer arms — keep open interior gaps transparent!
        solid_flags=[False, True, True, True],
        tols=[18, 14, 14, 14],
        anchor="middle",
        pad=2,
        colours=192,
    )

    print("Cutting 912-uzumaze-couple.jpg...")
    couple_sheet = load("912-uzumaze-couple.jpg")
    bg_couple = sheet_backdrop(couple_sheet)
    grid_couple = row_cells(couple_sheet, bg_couple, expected_rows=1, expected_cols=4, tol=18)
    couple = cut_strip(
        couple_sheet,
        grid_couple[0],
        bg_couple,
        COUPLE_IDS,
        COUPLE_CELL,
        solid_flags=[False, False, False, False],
        tols=[16, 16, 16, 16],
        anchor="bottom",
        pad=1,
        colours=192,
    )

    strait.save(PREVIEW / "uzumaze-strait.png")
    boats.save(PREVIEW / "uzumaze-boats.png")
    icons.save(PREVIEW / "uzumaze-icons.png")
    couple.save(PREVIEW / "uzumaze-couple.png")

    cover = load("913-uzumaze-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)

    size = write_assets(
        ASSETS,
        {
            "STRAIT_IMG": data_uri(strait, "JPEG", 82),
            "BOATS_IMG": data_uri(boats),
            "ICONS_IMG": data_uri(icons),
            "COUPLE_IMG": data_uri(couple),
        },
        "tools/build_uzumaze.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
