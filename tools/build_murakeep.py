"""Rebuild Murakeep!'s 16-bit SNES images from the Flow art sheets and embed them in the game.

    python3 tools/build_murakeep.py

Sheets 940-943:
- 940-murakeep-chart.jpg: Geiyo Islands & Noshima Sea-Castle nautical backdrop
  (right-weighted crop to 736x540 JPEG matching the 368x270 world at SCALE=2).
- 941-murakeep-units.jpg: 2x4 sprite sheet on flat #D4D4D4:
  - row 0: 4 Murakami towers (yumi, horoku, kohaya, sekisho) -> 256x64 RGBA PNG (TOWERS_IMG)
  - row 1: 4 Sengoku vessels (kohaya, merchant, sekibune, tekkosen) -> 256x64 RGBA PNG (SHIPS_IMG)
- 942-murakeep-cast.jpg: 1x4 portrait sheet (takeyoshi, kyo, frois, couple) -> 384x96 RGBA PNG (CAST_IMG)
- 943-murakeep-cover.jpg: square cover resized to 320x320 PNG (public/covers/murakeep.png)

Writes previews to art/preview/, cover to public/covers/murakeep.png, and embedded data URIs
to src/games/murakeep/assets.js.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/murakeep/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/murakeep.png"

CHART_SIZE = (736, 540)
TOWER_CELL = 64
SHIP_CELL = 64
CAST_CELL = 96
CIV_CELL = 64
ICON_CELL = 64

TOWER_IDS = ["yumi", "horoku", "kohaya", "sekisho"]
SHIP_IDS = ["kohaya", "merchant", "sekibune", "tekkosen"]
CAST_IDS = ["takeyoshi", "kyo", "frois", "couple"]
CIV_IDS = ["keep", "entrepot", "sekibune", "carrack"]
DISTRICT_IDS = ["sekisho", "shipyard", "entrepot", "arsenal"]
DOCTRINE_IDS = ["horoku", "matchlock", "kashoki", "pilots"]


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
    nw = max(1, round(sprite.width * scale))
    nh = max(1, round(sprite.height * scale))
    resized = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
    frame = Image.new("RGBA", (cell, cell), (0, 0, 0, 0))
    px = (cell - nw) // 2
    py = cell - nh - pad if anchor == "bottom" else (cell - nh) // 2
    frame.alpha_composite(resized, (px, py))
    return frame


def build_chart() -> Image.Image:
    raw = load("940-murakeep-chart.jpg")
    # Crop 16:9 to 368:270 anchored toward the right so Noshima Sea-Castle sits intact on the east edge.
    target_ratio = CHART_SIZE[0] / CHART_SIZE[1]
    crop_w = round(raw.height * target_ratio)
    left = max(0, raw.width - crop_w)
    cropped = raw.crop((left, 0, left + crop_w, raw.height))
    return cropped.resize(CHART_SIZE, Image.Resampling.LANCZOS)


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
        sp = cutout(sheet, box, tolerance=tol, colours=backdrop, lines=0)
        if solid:
            sp = filled(sp)
        sp = despeckled(sp, 50)
        alpha_box = sp.getbbox()
        if alpha_box is not None:
            sp = sp.crop(alpha_box)
        frame = fit_cell(sp, cell, pad=pad, anchor=anchor)
        strip.alpha_composite(frame, (i * cell, 0))
        alpha = np.asarray(frame)[..., 3] > 110
        print(f"  [{i}] {item_id:<10s} size={sp.size} opaque={alpha.mean() * 100:5.1f}%")
    return hard(strip, colours=colours)


def build_units() -> tuple[Image.Image, Image.Image]:
    sheet = load("941-murakeep-units.jpg")
    bg = sheet_backdrop(sheet)
    grid = row_cells(sheet, bg, expected_rows=2, expected_cols=4, tol=18, pad=18)
    towers = cut_strip(
        sheet,
        grid[0],
        bg,
        TOWER_IDS,
        TOWER_CELL,
        solid_flags=[False, True, False, False],
        tols=[22, 22, 22, 22],
        anchor="bottom",
        pad=2,
    )
    ships = cut_strip(
        sheet,
        grid[1],
        bg,
        SHIP_IDS,
        SHIP_CELL,
        solid_flags=[True, True, True, True],
        tols=[22, 22, 22, 22],
        anchor="middle",
        pad=2,
    )
    return towers, ships


def build_cast() -> Image.Image:
    sheet = load("942-murakeep-cast.jpg")
    bg = sheet_backdrop(sheet)
    grid = row_cells(sheet, bg, expected_rows=1, expected_cols=4, tol=18, pad=18)
    return cut_strip(
        sheet,
        grid[0],
        bg,
        CAST_IDS,
        CAST_CELL,
        solid_flags=[True, True, True, True],
        tols=[22, 22, 22, 22],
        anchor="bottom",
        pad=2,
    )


def build_civ() -> Image.Image:
    sheet = load("944-murakeep-civ.jpg")
    bg = sheet_backdrop(sheet)
    grid = row_cells(sheet, bg, expected_rows=1, expected_cols=4, tol=18, pad=18)
    return cut_strip(
        sheet,
        grid[0],
        bg,
        CIV_IDS,
        CIV_CELL,
        solid_flags=[True, True, False, False],
        tols=[20, 20, 20, 20],
        anchor="bottom",
        pad=2,
    )


def build_icons() -> tuple[Image.Image, Image.Image]:
    sheet = load("946-murakeep-icons.jpg")
    bg = sheet_backdrop(sheet)
    grid = row_cells(sheet, bg, expected_rows=2, expected_cols=4, tol=18, pad=18)
    print("District icons:")
    districts = cut_strip(
        sheet,
        grid[0],
        bg,
        DISTRICT_IDS,
        ICON_CELL,
        solid_flags=[False, False, True, False],
        tols=[22, 22, 22, 22],
        anchor="bottom",
        pad=2,
    )
    print("Doctrine icons:")
    doctrines = cut_strip(
        sheet,
        grid[1],
        bg,
        DOCTRINE_IDS,
        ICON_CELL,
        solid_flags=[False, False, True, False],
        tols=[22, 22, 22, 22],
        anchor="middle",
        pad=2,
    )
    return districts, doctrines


def build_council() -> Image.Image:
    raw = load("945-murakeep-council.jpg")
    return raw.resize((768, 432), Image.Resampling.LANCZOS)


def build_cover() -> Image.Image:
    raw = load("943-murakeep-cover.jpg")
    side = min(raw.width, raw.height)
    left = (raw.width - side) // 2
    top = (raw.height - side) // 2
    sq = raw.crop((left, top, left + side, top + side))
    return sq.resize((320, 320), Image.Resampling.LANCZOS)


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    chart = build_chart()
    towers, ships = build_units()
    cast = build_cast()
    civ = build_civ()
    districts, doctrines = build_icons()
    council = build_council()
    cover = build_cover()

    chart.save(PREVIEW / "murakeep-chart.png")
    towers.save(PREVIEW / "murakeep-towers.png")
    ships.save(PREVIEW / "murakeep-ships.png")
    cast.save(PREVIEW / "murakeep-cast.png")
    civ.save(PREVIEW / "murakeep-civ.png")
    districts.save(PREVIEW / "murakeep-districts.png")
    doctrines.save(PREVIEW / "murakeep-doctrines.png")
    council.save(PREVIEW / "murakeep-council.png")
    cover.save(COVER, optimize=True)

    write_assets(
        ASSETS,
        {
            "CHART_IMG": data_uri(chart, "JPEG", quality=86),
            "TOWERS_IMG": data_uri(towers, "PNG"),
            "SHIPS_IMG": data_uri(ships, "PNG"),
            "CAST_IMG": data_uri(cast, "PNG"),
            "CIV_IMG": data_uri(civ, "PNG"),
            "DISTRICTS_IMG": data_uri(districts, "PNG"),
            "DOCTRINES_IMG": data_uri(doctrines, "PNG"),
            "COUNCIL_IMG": data_uri(council, "JPEG", quality=84),
        },
        "Murakeep! pixel-art images built by tools/build_murakeep.py from sheets 940-946.",
    )
    print(f"Wrote {ASSETS} ({ASSETS.stat().st_size:,} bytes)")
    print(f"Wrote {COVER} ({COVER.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
