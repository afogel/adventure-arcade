"""Rebuild Shokkenki!'s arcade images from the Google Flow art sheets and embed them in the game.

    python3 tools/build_shokkenki.py

Sheets 950-954:
- 950-shokkenki-cast.jpg: 2x2 portrait sheet on flat #D4D4D4 (uses Ariel, Arielle, Chef)
- 954-shokkenki-mascot.jpg: 1x2 sheet on flat #D4D4D4:
  - left: Tokyo Lucky Cat yuru-chara mascot (Tama-chan) -> 4th slot of CAST_IMG
  - right: Glowing Golden Dashi Orb -> 10th slot of SYMBOLS_IMG
- 951-shokkenki-symbols.jpg: 3x4 ramen & slot icon sheet on flat #D4D4D4 (uses 11 non-orb icons)
  -> 768x64 RGBA PNG (SYMBOLS_IMG, 12x64x64 strip)
- 952-shokkenki-cabinet.jpg: Tokyo ramen alley night backdrop
  -> 640x960 JPEG (CABINET_IMG, matching 320x480 world at SCALE=2)
- 953-shokkenki-cover.jpg: square cartridge cover art with Ariel, Arielle, Chef & Tama-chan
  -> 320x320 PNG (public/covers/shokkenki.png) and 480x270 JPEG banner (BANNER_IMG)

Writes previews to art/preview/, cover to public/covers/shokkenki.png, and embedded data URIs
to src/games/shokkenki/assets.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/shokkenki/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/shokkenki.png"

CABINET_SIZE = (640, 960)
BANNER_SIZE = (480, 270)
SYMBOL_CELL = 64
CAST_CELL = 96

CAST_IDS = ["ariel", "arielle", "chef", "tama"]
SYMBOL_IDS = [
    "shoyu",
    "miso",
    "yuzu",
    "tantan",
    "egg",
    "nori",
    "menma",
    "gyoza",
    "ticket",
    "orb",
    "gem",
    "coin",
]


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
    tol: int = 16,
    pad: int = 18,
) -> list[list[tuple[int, int, int, int]]]:
    arr = np.asarray(sheet).astype(int)
    diff = np.abs(arr[:, :, None, :] - backdrop[None, None]).max(axis=-1).min(axis=-1) > tol
    row_spans = runs(diff.sum(axis=1), 10, min_span=40)
    if len(row_spans) != expected_rows:
        h = sheet.height / expected_rows
        w = sheet.width / expected_cols
        return [
            [
                (round(c * w), round(r * h), round((c + 1) * w), round((r + 1) * h))
                for c in range(expected_cols)
            ]
            for r in range(expected_rows)
        ]

    grid: list[list[tuple[int, int, int, int]]] = []
    for y0, y1 in row_spans:
        col_spans = runs(diff[y0:y1].sum(axis=0), 4, min_span=25)
        if len(col_spans) != expected_cols:
            w = sheet.width / expected_cols
            col_spans = [(round(c * w), round((c + 1) * w)) for c in range(expected_cols)]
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


def quantize_rgba(image: Image.Image, colours: int = 224) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 100, 255, 0)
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


def crop_cover(raw: Image.Image, size: tuple[int, int]) -> Image.Image:
    target_ratio = size[0] / size[1]
    raw_ratio = raw.width / raw.height
    if raw_ratio > target_ratio:
        crop_w = round(raw.height * target_ratio)
        left = (raw.width - crop_w) // 2
        cropped = raw.crop((left, 0, left + crop_w, raw.height))
    else:
        crop_h = round(raw.width / target_ratio)
        top = (raw.height - crop_h) // 2
        cropped = raw.crop((0, top, raw.width, top + crop_h))
    return cropped.resize(size, Image.Resampling.LANCZOS)


def cut_one(
    sheet: Image.Image,
    box: tuple[int, int, int, int],
    backdrop: np.ndarray,
    cell: int,
    tol: int = 16,
    anchor: str = "middle",
    pad: int = 2,
) -> tuple[Image.Image, tuple[int, int]]:
    cut = cutout(sheet, box, tolerance=tol, colours=backdrop, lines=0)
    cut = despeckled(cut, 35)
    bbox = cut.getbbox()
    if bbox:
        cut = cut.crop(bbox)
    return fit_cell(cut, cell, pad=pad, anchor=anchor), cut.size


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    ASSETS.parent.mkdir(parents=True, exist_ok=True)
    COVER.parent.mkdir(parents=True, exist_ok=True)

    print("Building 952-shokkenki-cabinet.jpg...")
    cabinet = crop_cover(load("952-shokkenki-cabinet.jpg"), CABINET_SIZE)

    print("Cutting 954-shokkenki-mascot.jpg (Tama-chan + Golden Dashi Orb)...")
    mascot_sheet = load("954-shokkenki-mascot.jpg")
    bg_mascot = sheet_backdrop(mascot_sheet)
    mascot_grid = row_cells(mascot_sheet, bg_mascot, expected_rows=1, expected_cols=2, tol=16)
    tama_tile, tama_sz = cut_one(
        mascot_sheet, mascot_grid[0][0], bg_mascot, CAST_CELL, tol=16, anchor="bottom", pad=1
    )
    orb_tile, orb_sz = cut_one(
        mascot_sheet, mascot_grid[0][1], bg_mascot, SYMBOL_CELL, tol=15, anchor="middle", pad=2
    )
    print(f"  [tama] size={tama_sz}")
    print(f"  [orb ] size={orb_sz}")

    print("Cutting 950-shokkenki-cast.jpg (Ariel, Arielle, Chef)...")
    cast_sheet = load("950-shokkenki-cast.jpg")
    bg_cast = sheet_backdrop(cast_sheet)
    cast_grid = row_cells(cast_sheet, bg_cast, expected_rows=2, expected_cols=2, tol=16)
    cast_boxes = [box for row in cast_grid for box in row]

    cast_strip = Image.new("RGBA", (CAST_CELL * len(CAST_IDS), CAST_CELL), (0, 0, 0, 0))
    for i in range(3):
        tile, sz = cut_one(
            cast_sheet, cast_boxes[i], bg_cast, CAST_CELL, tol=16, anchor="bottom", pad=1
        )
        cast_strip.alpha_composite(tile, (i * CAST_CELL, 0))
        print(f"  [{i}] {CAST_IDS[i]:<10s} size={sz}")
    cast_strip.alpha_composite(tama_tile, (3 * CAST_CELL, 0))
    cast = quantize_rgba(cast_strip, 224)

    print("Cutting 951-shokkenki-symbols.jpg (11 icons + Tama Dashi Orb)...")
    sym_sheet = load("951-shokkenki-symbols.jpg")
    bg_sym = sheet_backdrop(sym_sheet)
    sym_grid = row_cells(sym_sheet, bg_sym, expected_rows=3, expected_cols=4, tol=14)
    sym_boxes = [box for row in sym_grid for box in row]

    sym_strip = Image.new("RGBA", (SYMBOL_CELL * len(SYMBOL_IDS), SYMBOL_CELL), (0, 0, 0, 0))
    for i, sym_id in enumerate(SYMBOL_IDS):
        if sym_id == "orb":
            sym_strip.alpha_composite(orb_tile, (i * SYMBOL_CELL, 0))
            continue
        tile, sz = cut_one(
            sym_sheet, sym_boxes[i], bg_sym, SYMBOL_CELL, tol=15, anchor="middle", pad=2
        )
        sym_strip.alpha_composite(tile, (i * SYMBOL_CELL, 0))
        print(f"  [{i:2d}] {sym_id:<10s} size={sz}")
    symbols = quantize_rgba(sym_strip, 224)

    print("Building 953-shokkenki-cover.jpg...")
    raw_cover = load("953-shokkenki-cover.jpg")
    cover = raw_cover.resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)
    banner = crop_cover(raw_cover, BANNER_SIZE)

    cabinet.save(PREVIEW / "shokkenki-cabinet.png")
    cast.save(PREVIEW / "shokkenki-cast.png")
    symbols.save(PREVIEW / "shokkenki-symbols.png")
    banner.save(PREVIEW / "shokkenki-banner.png")

    size = write_assets(
        ASSETS,
        {
            "CABINET_IMG": data_uri(cabinet, "JPEG", 82),
            "BANNER_IMG": data_uri(banner, "JPEG", 84),
            "CAST_IMG": data_uri(cast),
            "SYMBOLS_IMG": data_uri(symbols),
        },
        "tools/build_shokkenki.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
