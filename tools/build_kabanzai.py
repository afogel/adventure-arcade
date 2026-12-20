"""Rebuild Kabanzai!'s 16-bit SNES images from the Flow art sheets and embed them in the game.

    python3 tools/build_kabanzai.py

Sheets 900-903:
- 900-kabanzai-room.jpg: ryokan shoji wall & tatami floor backdrop (cropped from top & resized
  to 640x616 JPEG, exact 1:1 native canvas resolution for 160x154 world px at SCALE=4).
- 901-kabanzai-clothes.jpg: 10 clothes (2x5 grid: 5 clean on row 0, 5 dirty on row 1).
- 902-kabanzai-souvenirs.jpg: 10 souvenirs (2x5 grid matching KINDS order in rules.ts).
  Combined into a 480x96 RGBA atlas (10 cols x 2 rows of 48x48 cells).
- 903-kabanzai-cover.jpg: square cover resized to 320x320 PNG.

Writes previews to art/preview/, cover to public/covers/kabanzai.png, and embedded data URIs
to src/games/kabanzai/assets.js.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/kabanzai/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/kabanzai.png"

ROOM_SIZE = (640, 616)
ICON_CELL = 48
ICON_COLS = 10

# Item IDs in exact atlas order (matches KINDS in src/games/kabanzai/rules.ts).
ITEM_IDS = [
    # Row 0: 901-kabanzai-clothes.jpg
    "socks", "tee", "jeans", "yukata", "heattech",
    "dsock", "dundies", "dtee", "dtowel", "dhoodie",
    # Row 1: 902-kabanzai-souvenirs.jpg
    "gacha", "kitkat", "neko", "cups", "sake",
    "tower", "umbrella", "bowl", "daruma", "torii",
]

# Open-frame items whose interior gaps between struts/beams must stay transparent.
HOLLOW_IDS = {"tower", "torii"}

# Per-item tolerance overrides for pale sprites whose outline is soft against the backdrop.
ITEM_TOL = {"heattech": 8}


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
            pad_x0 = max(0, x0 - 16)
            pad_y0 = max(0, y0 - 16)
            pad_x1 = min(sheet.width, x1 + 16)
            pad_y1 = min(sheet.height, y1 + 16)
            row_boxes.append((pad_x0, pad_y0, pad_x1, pad_y1))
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


def hard(image: Image.Image, colours: int = 256) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 110, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA").quantize(colours, Image.Quantize.FASTOCTREE).convert("RGBA")


def trim_cutout(
    sheet: Image.Image,
    box: tuple[int, int, int, int],
    backdrop: np.ndarray,
    solid: bool,
    tol: int = 13,
    speckle: int = 60,
) -> Image.Image:
    cut = cutout(sheet, box, tolerance=tol, colours=backdrop, lines=0)
    if solid:
        cut = filled(cut)
    cut = despeckled(cut, speckle)
    bbox = cut.getbbox()
    return cut.crop(bbox) if bbox else cut


def fit_cell(sprite: Image.Image, cell: int, pad: int = 2) -> Image.Image:
    max_dim = cell - pad * 2
    scale = min(max_dim / max(1, sprite.width), max_dim / max(1, sprite.height))
    nw = max(1, round(sprite.width * scale))
    nh = max(1, round(sprite.height * scale))
    resized = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", (cell, cell), (0, 0, 0, 0))
    px = (cell - nw) // 2
    py = (cell - nh) // 2
    frame.alpha_composite(resized, (px, py))
    return frame


def build_room() -> Image.Image:
    raw = load("900-kabanzai-room.jpg")
    # Keep the shoji wall along the top intact; trim only the small bottom strip to hit 640x616.
    target_h = round(raw.width * ROOM_SIZE[1] / ROOM_SIZE[0])
    cropped = raw.crop((0, 0, raw.width, min(raw.height, target_h)))
    return cropped.resize(ROOM_SIZE, Image.Resampling.LANCZOS)


def extract_sheet_items(
    filename: str,
    ids: list[str],
    expected_rows: int = 2,
    expected_cols: int = 5,
) -> list[tuple[str, Image.Image]]:
    sheet = load(filename)
    bg = sheet_backdrop(sheet)
    grid = row_cells(sheet, bg, expected_rows, expected_cols)
    boxes = grid[0] + grid[1]
    assert len(boxes) == len(ids), f"{filename}: expected {len(ids)} boxes, got {len(boxes)}"
    out: list[tuple[str, Image.Image]] = []
    for item_id, box in zip(ids, boxes):
        solid = item_id not in HOLLOW_IDS
        tol = ITEM_TOL.get(item_id, 13)
        speckle = 250 if item_id == "dtowel" else 60
        cut = trim_cutout(sheet, box, bg, solid=solid, tol=tol, speckle=speckle)
        tile = fit_cell(cut, ICON_CELL, pad=2)
        out.append((item_id, tile))
    return out


def build_items() -> Image.Image:
    clothes = extract_sheet_items("901-kabanzai-clothes.jpg", ITEM_IDS[:10])
    souvenirs = extract_sheet_items("902-kabanzai-souvenirs.jpg", ITEM_IDS[10:])
    all_items = clothes + souvenirs

    atlas = Image.new("RGBA", (ICON_CELL * ICON_COLS, ICON_CELL * 2), (0, 0, 0, 0))
    for idx, (item_id, tile) in enumerate(all_items):
        col = idx % ICON_COLS
        row = idx // ICON_COLS
        atlas.alpha_composite(tile, (col * ICON_CELL, row * ICON_CELL))
        alpha = np.asarray(tile)[..., 3] > 110
        print(f"  [{idx:02d}] {item_id:<10s} opaque={alpha.mean() * 100:5.1f}%")
    return hard(atlas, 256)


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    room = build_room()
    items = build_items()

    room.save(PREVIEW / "kabanzai-room.png")
    items.save(PREVIEW / "kabanzai-items.png")

    cover = load("903-kabanzai-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)

    size = write_assets(
        ASSETS,
        {
            "ROOM_IMG": data_uri(room, "JPEG", 82),
            "ITEMS_IMG": data_uri(items),
        },
        "tools/build_kabanzai.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
