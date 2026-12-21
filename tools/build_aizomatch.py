"""Rebuild Aizomatch!'s 16-bit SNES images from the Flow art sheets and embed them in the game.

    python3 tools/build_aizomatch.py

Sheets 930-933:
- 930-aizomatch-workshop.jpg: Bando Shoten Tokushima indigo workshop backdrop
  (cropped/resized to 640x960 JPEG matching the 320x480 world at SCALE=2).
- 931-aizomatch-tools.jpg: 2x4 sprite sheet on flat #D4D4D4:
  - row 0: 4 shibori binding tools (tube, ribbon, band, string) -> 256x64 RGBA PNG (TOOLS_IMG)
  - row 1: 4 workshop icons (flat, pleat, diagonal, vat) -> 256x64 RGBA PNG (ICONS_IMG)
- 932-aizomatch-cast.jpg: 1x4 portrait sheet (teach, nod, hmm, couple) -> 384x96 RGBA PNG (CAST_IMG)
- 933-aizomatch-cover.jpg: square cover resized to 320x320 PNG (public/covers/aizomatch.png)

Writes previews to art/preview/, cover to public/covers/aizomatch.png, and embedded data URIs
to src/games/aizomatch/assets.js.
"""
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/aizomatch/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/aizomatch.png"

WORKSHOP_SIZE = (640, 960)
TOOL_CELL = 64
ICON_CELL = 64
CAST_CELL = 96

TOOL_IDS = ["tube", "ribbon", "band", "string"]
ICON_IDS = ["flat", "pleat", "diagonal", "vat"]
CAST_IDS = ["teach", "nod", "hmm", "couple"]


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


def build_workshop() -> Image.Image:
    raw = load("930-aizomatch-workshop.jpg")
    target_ratio = WORKSHOP_SIZE[0] / WORKSHOP_SIZE[1]
    raw_ratio = raw.width / raw.height
    if raw_ratio > target_ratio:
        crop_w = round(raw.height * target_ratio)
        left = (raw.width - crop_w) // 2
        cropped = raw.crop((left, 0, left + crop_w, raw.height))
    else:
        crop_h = round(raw.width / target_ratio)
        top = (raw.height - crop_h) // 2
        cropped = raw.crop((0, top, raw.width, top + crop_h))
    return cropped.resize(WORKSHOP_SIZE, Image.Resampling.LANCZOS)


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

    workshop = build_workshop()

    print("Cutting 931-aizomatch-tools.jpg...")
    tools_sheet = load("931-aizomatch-tools.jpg")
    bg_tools = sheet_backdrop(tools_sheet)
    grid_tools = row_cells(tools_sheet, bg_tools, expected_rows=2, expected_cols=4, tol=16)
    tools = cut_strip(
        tools_sheet,
        grid_tools[0],
        bg_tools,
        TOOL_IDS,
        TOOL_CELL,
        # Keep the open loops inside the rubber bands & spool center transparent if reachable,
        # while keeping film canisters filled solid inside their dark outlines.
        solid_flags=[True, True, False, True],
        tols=[12, 14, 15, 13],
        anchor="middle",
        pad=2,
        colours=192,
    )
    icons = cut_strip(
        tools_sheet,
        grid_tools[1],
        bg_tools,
        ICON_IDS,
        ICON_CELL,
        solid_flags=[True, True, True, True],
        tols=[11, 11, 11, 14],
        anchor="middle",
        pad=2,
        colours=192,
    )

    print("Cutting 932-aizomatch-cast.jpg...")
    cast_sheet = load("932-aizomatch-cast.jpg")
    bg_cast = sheet_backdrop(cast_sheet)
    grid_cast = row_cells(cast_sheet, bg_cast, expected_rows=1, expected_cols=4, tol=16)
    cast = cut_strip(
        cast_sheet,
        grid_cast[0],
        bg_cast,
        CAST_IDS,
        CAST_CELL,
        solid_flags=[False, False, False, False],
        tols=[14, 14, 14, 14],
        anchor="bottom",
        pad=1,
        colours=192,
    )

    workshop.save(PREVIEW / "aizomatch-workshop.png")
    tools.save(PREVIEW / "aizomatch-tools.png")
    icons.save(PREVIEW / "aizomatch-icons.png")
    cast.save(PREVIEW / "aizomatch-cast.png")

    cover = load("933-aizomatch-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)

    size = write_assets(
        ASSETS,
        {
            "WORKSHOP_IMG": data_uri(workshop, "JPEG", 82),
            "TOOLS_IMG": data_uri(tools),
            "ICONS_IMG": data_uri(icons),
            "CAST_IMG": data_uri(cast),
        },
        "tools/build_aizomatch.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
