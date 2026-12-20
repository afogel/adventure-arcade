"""Rebuild Geonbaha!'s SNES images from the art sheets and embed them in the game.

    python3 tools/build_geonbaha.py

Sources:
- 704-kanpaha-cast-v2.jpg: Ariel (col 0) and Arielle (col 1) reused for consistent likeness.
- 900-geonbaha-hosts-a.jpg: Minho (col 0), Imo Sunja (col 1), Master Jiwon (col 2),
  Hyung Dongwoo (col 3), 5 expressions each.
- 901-geonbaha-hosts-b.jpg: Sajangnim Bong (col 0), Ajumma Okhee (col 1), Director Yuna (col 2),
  5 expressions each.
  Merged into a 780x1332 atlas of 156x148 cells (9 rows x 5 expression columns).
- 902-geonbaha-drinks.jpg: 6 drinks (maekju, soju, mul, makgeolli, somaek, sikhye).
- 903-geonbaha-foods.jpg: 4 anju foods (mandu, nogari, pajeon, chimaek).
  Merged into a 560x56 atlas of 56x56 cells, bottom-aligned.
- 904..910-geonbaha-bar-*.jpg: 7 Seoul venue interiors cropped to 640x296 JPEG so their
  counter tops align along rows 256..296.
- 911-geonbaha-cover.jpg: square cover resized to 320x320 PNG.

Writes previews to art/preview/, cover to public/covers/geonbaha.png, and embedded data URIs
to src/games/geonbaha/assets.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/geonbaha/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/geonbaha.png"

FACE_W, FACE_H = 156, 148
BOX704_W, BOX704_H = 374, 355
BOX900_W, BOX900_H = 196, 174
BOX901_W, BOX901_H = 192, 177
CUP = 56
DRINK_BOX = 264
FOOD_BOX = 258
BAR_SIZE = (640, 296)


def load(name: str) -> Image.Image:
    return Image.open(SHEETS / name).convert("RGB")


def runs(profile: np.ndarray, least: int, min_span: int = 25) -> list[tuple[int, int]]:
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


def merge_close(spans: list[tuple[int, int]], max_gap: int = 16) -> list[tuple[int, int]]:
    if not spans:
        return []
    merged = [spans[0]]
    for start, end in spans[1:]:
        prev_start, prev_end = merged[-1]
        if start - prev_end <= max_gap:
            merged[-1] = (prev_start, end)
        else:
            merged.append((start, end))
    return merged


def layout(
    sheet: Image.Image,
    min_span: int = 25,
    max_gap: int = 16,
) -> tuple[list[tuple[int, int]], list[tuple[int, int]]]:
    pixels = np.asarray(sheet).astype(int)
    ink = ((pixels.max(axis=-1) - pixels.min(axis=-1)) > 25) | (pixels.mean(axis=-1) < 150)
    cols = merge_close(runs(ink.sum(axis=0), 8, min_span), max_gap)
    rows = merge_close(runs(ink.sum(axis=1), 8, min_span), 4)
    return cols, rows


def hard(image: Image.Image, colours: int = 256) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 110, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA").quantize(colours, Image.Quantize.FASTOCTREE).convert("RGBA")


def cut_portrait_row(
    sheet: Image.Image,
    cols: list[tuple[int, int]],
    rows: list[tuple[int, int]],
    backdrop: np.ndarray,
    col_idx: int,
    box_w: int,
    box_h: int,
    tol: int,
    lines: int = 4,
) -> list[Image.Image]:
    left, right = cols[col_idx]
    cx = (left + right) // 2
    prev_r = cols[col_idx - 1][1] if col_idx > 0 else 0
    next_l = cols[col_idx + 1][0] if col_idx + 1 < len(cols) else sheet.width
    cells: list[Image.Image] = []

    for top, bottom in rows[:5]:
        x0 = max((prev_r + left) // 2, cx - box_w // 2, 0)
        x1 = min((right + next_l) // 2, cx + box_w // 2, sheet.width)
        y1 = min(sheet.height, bottom)
        y0 = max(top - 8, y1 - box_h, 0)
        cut = cutout(sheet, (x0, y0, x1, y1), tolerance=tol, colours=backdrop, lines=lines)
        cut = despeckled(cut, 100)
        frame = Image.new("RGBA", (box_w, box_h), (0, 0, 0, 0))
        paste_x = (box_w - cut.width) // 2
        paste_y = box_h - cut.height
        frame.alpha_composite(cut, (paste_x, paste_y))
        cells.append(frame.resize((FACE_W, FACE_H), Image.Resampling.LANCZOS))
    return cells


def faces() -> Image.Image:
    s704 = load("704-kanpaha-cast-v2.jpg")
    c704, r704 = layout(s704, min_span=40, max_gap=4)
    assert len(c704) >= 4 and len(r704) >= 5, f"unexpected 704 grid {len(c704)}x{len(r704)}"
    b704 = sheet_backdrop(s704)

    s900 = load("900-geonbaha-hosts-a.jpg")
    c900, r900 = layout(s900)
    assert len(c900) >= 4 and len(r900) >= 5, f"unexpected 900 grid {len(c900)}x{len(r900)}"
    b900 = sheet_backdrop(s900)

    s901 = load("901-geonbaha-hosts-b.jpg")
    c901, r901 = layout(s901, min_span=25, max_gap=20)
    assert len(c901) >= 3 and len(r901) >= 5, f"unexpected 901 grid {len(c901)}x{len(r901)}"
    b901 = sheet_backdrop(s901)

    # Row order matches art.ts: ariel, arielle, minho, sunja, jiwon, dongwoo, bong, okhee, yuna
    sources = [
        (s704, c704, r704, b704, 0, BOX704_W, BOX704_H, 18, 4),  # ariel
        (s704, c704, r704, b704, 1, BOX704_W, BOX704_H, 18, 4),  # arielle
        (s900, c900, r900, b900, 0, BOX900_W, BOX900_H, 10, 0),  # minho (preserve white shirt)
        (s900, c900, r900, b900, 1, BOX900_W, BOX900_H, 12, 0),  # sunja
        (s900, c900, r900, b900, 2, BOX900_W, BOX900_H, 10, 0),  # jiwon (preserve white shirt)
        (s900, c900, r900, b900, 3, BOX900_W, BOX900_H, 14, 0),  # dongwoo
        (s901, c901, r901, b901, 0, BOX901_W, BOX901_H, 10, 0),  # bong (preserve white towel)
        (s901, c901, r901, b901, 1, BOX901_W, BOX901_H, 12, 0),  # okhee
        (s901, c901, r901, b901, 2, BOX901_W, BOX901_H, 14, 0),  # yuna
    ]

    atlas = Image.new("RGBA", (FACE_W * 5, FACE_H * len(sources)))
    for out_row, (sheet, cols, rows, bg, col_idx, bw, bh, tol, lines) in enumerate(sources):
        row_cells = cut_portrait_row(sheet, cols, rows, bg, col_idx, bw, bh, tol, lines)
        for mood, cell in enumerate(row_cells):
            atlas.alpha_composite(cell, (mood * FACE_W, out_row * FACE_H))

    return hard(atlas, 256)


def cut_row_items(
    filename: str,
    count: int,
    box_size: int,
    pad_y: int,
    tol: int,
) -> list[Image.Image]:
    sheet = load(filename)
    columns, rows = layout(sheet, min_span=30, max_gap=24)
    assert len(columns) >= count and len(rows) >= 1, (
        f"unexpected item grid in {filename}: {len(columns)}x{len(rows)}"
    )
    backdrop = sheet_backdrop(sheet)
    _top, bottom = rows[0]
    cells: list[Image.Image] = []
    cols = columns[:count]
    for idx, (left, right) in enumerate(cols):
        prev_r = cols[idx - 1][1] if idx > 0 else 0
        next_l = cols[idx + 1][0] if idx + 1 < len(cols) else sheet.width
        x0 = max((prev_r + left) // 2, left - 16)
        x1 = min((right + next_l) // 2, right + 16)
        y1 = min(sheet.height, bottom + pad_y)
        y0 = max(0, y1 - box_size)
        cut = cutout(sheet, (x0, y0, x1, y1), tolerance=tol, colours=backdrop, lines=0)
        cut = despeckled(cut, 60)
        frame = Image.new("RGBA", (box_size, box_size), (0, 0, 0, 0))
        paste_x = (box_size - cut.width) // 2
        paste_y = box_size - cut.height
        frame.alpha_composite(cut, (paste_x, paste_y))
        cells.append(frame.resize((CUP, CUP), Image.Resampling.LANCZOS))
    return cells


def drinks() -> Image.Image:
    drink_cells = cut_row_items("902-geonbaha-drinks.jpg", 6, DRINK_BOX, 10, 10)
    food_cells = cut_row_items("903-geonbaha-foods.jpg", 4, FOOD_BOX, 16, 10)
    all_cells = drink_cells + food_cells
    atlas = Image.new("RGBA", (CUP * len(all_cells), CUP))
    for idx, cell in enumerate(all_cells):
        atlas.alpha_composite(cell, (idx * CUP, 0))
    return hard(atlas, 256)


def crop_bar(filename: str, box: tuple[int, int, int, int]) -> Image.Image:
    return load(filename).crop(box).resize(BAR_SIZE, Image.Resampling.LANCZOS)


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    face_atlas = faces()
    drink_atlas = drinks()

    bar_gangnam = crop_bar("904-geonbaha-bar-gangnam.jpg", (0, 20, 1344, 642))
    bar_ikseon = crop_bar("905-geonbaha-bar-ikseon.jpg", (0, 58, 1344, 680))
    bar_seochon = crop_bar("906-geonbaha-bar-seochon.jpg", (0, 20, 1344, 642))
    bar_hongdae = crop_bar("907-geonbaha-bar-hongdae.jpg", (0, 58, 1344, 680))
    bar_euljiro = crop_bar("908-geonbaha-bar-euljiro.jpg", (0, 58, 1344, 680))
    bar_jjimjilbang = crop_bar("909-geonbaha-bar-jjimjilbang.jpg", (0, 58, 1344, 680))
    bar_seongsu = crop_bar("910-geonbaha-bar-seongsu.jpg", (0, 20, 1344, 642))

    face_atlas.save(PREVIEW / "geonbaha-faces.png")
    drink_atlas.save(PREVIEW / "geonbaha-drinks.png")
    bar_gangnam.save(PREVIEW / "geonbaha-bar-gangnam.png")
    bar_ikseon.save(PREVIEW / "geonbaha-bar-ikseon.png")
    bar_seochon.save(PREVIEW / "geonbaha-bar-seochon.png")
    bar_hongdae.save(PREVIEW / "geonbaha-bar-hongdae.png")
    bar_euljiro.save(PREVIEW / "geonbaha-bar-euljiro.png")
    bar_jjimjilbang.save(PREVIEW / "geonbaha-bar-jjimjilbang.png")
    bar_seongsu.save(PREVIEW / "geonbaha-bar-seongsu.png")

    cover = load("911-geonbaha-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)

    ASSETS.parent.mkdir(parents=True, exist_ok=True)
    size = write_assets(
        ASSETS,
        {
            "FACES_IMG": data_uri(face_atlas),
            "DRINKS_IMG": data_uri(drink_atlas),
            "BAR_GANGNAM_IMG": data_uri(bar_gangnam, "JPEG", 80),
            "BAR_IKSEON_IMG": data_uri(bar_ikseon, "JPEG", 80),
            "BAR_SEOCHON_IMG": data_uri(bar_seochon, "JPEG", 80),
            "BAR_HONGDAE_IMG": data_uri(bar_hongdae, "JPEG", 80),
            "BAR_EULJIRO_IMG": data_uri(bar_euljiro, "JPEG", 80),
            "BAR_JJIMJILBANG_IMG": data_uri(bar_jjimjilbang, "JPEG", 80),
            "BAR_SEONGSU_IMG": data_uri(bar_seongsu, "JPEG", 80),
        },
        "tools/build_geonbaha.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
