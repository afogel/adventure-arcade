"""Rebuild Kanpaha!'s SNES images from the Flow art sheets and embed them in the game.

    python3 tools/build_kanpaha.py

Sheets 700-707:
- 700-kanpaha-cast.jpg: Kenta (col 2), Mama Reiko (col 3), Taisho Daiki (col 5).
- 704-kanpaha-cast-v2.jpg: Ariel (col 0), Arielle (col 1), Master Kenjiro with double
  thumbs-up (col 2), Master Tetsu with topknot (col 3). Merged into a 780x1036 atlas
  of 156x148 cells (7 rows x 5 expression columns).
- 701-kanpaha-drinks.jpg: 6 drinks (beer, cocktail, water, highball, sake, chuhai), cut into a
  336x56 atlas of 56x56 cells, bottom-aligned.
- 702-kanpaha-bar.jpg / 705-kanpaha-bar-osaka.jpg / 706-kanpaha-bar-tokyo.jpg /
  707-kanpaha-bar-speakeasy.jpg: 4 regional bar interiors cropped so their counter tops
  align along rows 256..296 (640x296 JPEG).
- 703-kanpaha-cover.jpg: square cover resized to 320x320 PNG.

Writes previews to art/preview/, cover to public/covers/kanpaha.png, and embedded data URIs
to src/games/kanpaha/assets.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/kanpaha/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/kanpaha.png"

FACE_W, FACE_H = 156, 148
BOX700_W, BOX700_H = 320, 304
BOX704_W, BOX704_H = 374, 355
CUP = 56
CUP_BOX = 520
BAR_SIZE = (640, 296)


def load(name: str) -> Image.Image:
    return Image.open(SHEETS / name).convert("RGB")


def runs(profile: np.ndarray, least: int, min_span: int = 40) -> list[tuple[int, int]]:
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


def layout(sheet: Image.Image) -> tuple[list[tuple[int, int]], list[tuple[int, int]]]:
    pixels = np.asarray(sheet).astype(int)
    ink = ((pixels.max(axis=-1) - pixels.min(axis=-1)) > 25) | (pixels.mean(axis=-1) < 150)
    return runs(ink.sum(axis=0), 8), runs(ink.sum(axis=1), 8)


def hard(image: Image.Image, colours: int = 256) -> Image.Image:
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 110, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA").quantize(colours, Image.Quantize.FASTOCTREE).convert("RGBA")


def cut_portrait_row(
    sheet: Image.Image,
    cols: list[tuple[int, int]],
    rows: list[tuple[int, int]],
    backdrop: tuple[int, int, int],
    col_idx: int,
    box_w: int,
    box_h: int,
    tol: int,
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
        y0 = max(top - 12, y1 - box_h, 0)
        cut = cutout(sheet, (x0, y0, x1, y1), tolerance=tol, colours=backdrop, lines=4)
        cut = despeckled(cut, 160)
        frame = Image.new("RGBA", (box_w, box_h), (0, 0, 0, 0))
        paste_x = (box_w - cut.width) // 2
        paste_y = box_h - cut.height
        frame.alpha_composite(cut, (paste_x, paste_y))
        cells.append(frame.resize((FACE_W, FACE_H), Image.Resampling.LANCZOS))
    return cells


def faces() -> Image.Image:
    s700 = load("700-kanpaha-cast.jpg")
    c700, r700 = layout(s700)
    assert len(c700) >= 7 and len(r700) >= 5, f"unexpected 700 grid {len(c700)}x{len(r700)}"
    b700 = sheet_backdrop(s700)

    s704 = load("704-kanpaha-cast-v2.jpg")
    c704, r704 = layout(s704)
    assert len(c704) >= 4 and len(r704) >= 5, f"unexpected 704 grid {len(c704)}x{len(r704)}"
    b704 = sheet_backdrop(s704)

    # Row order matches art.ts: ariel, arielle, kenta, reiko, kenjiro, daiki, tetsu
    sources = [
        (s704, c704, r704, b704, 0, BOX704_W, BOX704_H, 18),  # ariel
        (s704, c704, r704, b704, 1, BOX704_W, BOX704_H, 18),  # arielle
        (s700, c700, r700, b700, 2, BOX700_W, BOX700_H, 15),  # kenta
        (s700, c700, r700, b700, 3, BOX700_W, BOX700_H, 18),  # reiko
        (s704, c704, r704, b704, 2, BOX704_W, BOX704_H, 12),  # kenjiro (double thumbs-up)
        (s700, c700, r700, b700, 5, BOX700_W, BOX700_H, 18),  # daiki
        (s704, c704, r704, b704, 3, BOX704_W, BOX704_H, 12),  # tetsu (topknot apron)
    ]

    atlas = Image.new("RGBA", (FACE_W * 5, FACE_H * len(sources)))
    for out_row, (sheet, cols, rows, bg, col_idx, bw, bh, tol) in enumerate(sources):
        row_cells = cut_portrait_row(sheet, cols, rows, bg, col_idx, bw, bh, tol)
        for mood, cell in enumerate(row_cells):
            atlas.alpha_composite(cell, (mood * FACE_W, out_row * FACE_H))

    return hard(atlas, 256)


def drinks() -> Image.Image:
    sheet = load("701-kanpaha-drinks.jpg")
    columns, rows = layout(sheet)
    assert len(columns) >= 6 and len(rows) >= 1, f"unexpected drink grid {len(columns)}x{len(rows)}"
    backdrop = sheet_backdrop(sheet)
    _top, bottom = rows[0]
    atlas = Image.new("RGBA", (CUP * 6, CUP))

    cols = columns[:6]
    for idx, (left, right) in enumerate(cols):
        prev_r = cols[idx - 1][1] if idx > 0 else 0
        next_l = cols[idx + 1][0] if idx + 1 < len(cols) else sheet.width
        x0 = max((prev_r + left) // 2, left - 24)
        x1 = min((right + next_l) // 2, right + 24)
        y1 = min(sheet.height, bottom + 14)
        y0 = max(0, y1 - CUP_BOX)
        # Keep pale ice / beer foam highlights crisp with tight tolerance
        cut = cutout(sheet, (x0, y0, x1, y1), tolerance=10, colours=backdrop, lines=0)
        cut = despeckled(cut, 80)
        frame = Image.new("RGBA", (CUP_BOX, CUP_BOX), (0, 0, 0, 0))
        paste_x = (CUP_BOX - cut.width) // 2
        paste_y = CUP_BOX - cut.height
        frame.alpha_composite(cut, (paste_x, paste_y))
        scaled = frame.resize((CUP, CUP), Image.Resampling.LANCZOS)
        atlas.alpha_composite(scaled, (idx * CUP, 0))

    return hard(atlas, 256)


def crop_bar(filename: str, box: tuple[int, int, int, int]) -> Image.Image:
    return load(filename).crop(box).resize(BAR_SIZE, Image.Resampling.LANCZOS)


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    face_atlas = faces()
    drink_atlas = drinks()
    bar_osaka = crop_bar("705-kanpaha-bar-osaka.jpg", (0, 152, 2720, 1410))
    bar_tokyo = crop_bar("706-kanpaha-bar-tokyo.jpg", (0, 168, 2720, 1426))
    bar_kyoto = crop_bar("702-kanpaha-bar.jpg", (320, 12, 2400, 974))
    bar_speakeasy = crop_bar("707-kanpaha-bar-speakeasy.jpg", (80, 180, 2640, 1364))

    face_atlas.save(PREVIEW / "kanpaha-faces.png")
    drink_atlas.save(PREVIEW / "kanpaha-drinks.png")
    bar_osaka.save(PREVIEW / "kanpaha-bar-osaka.png")
    bar_tokyo.save(PREVIEW / "kanpaha-bar-tokyo.png")
    bar_kyoto.save(PREVIEW / "kanpaha-bar.png")
    bar_speakeasy.save(PREVIEW / "kanpaha-bar-speakeasy.png")

    cover = load("703-kanpaha-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS)
    cover.save(COVER, optimize=True)

    size = write_assets(
        ASSETS,
        {
            "FACES_IMG": data_uri(face_atlas),
            "DRINKS_IMG": data_uri(drink_atlas),
            "BAR_OSAKA_IMG": data_uri(bar_osaka, "JPEG", 80),
            "BAR_TOKYO_IMG": data_uri(bar_tokyo, "JPEG", 80),
            "BAR_KYOTO_IMG": data_uri(bar_kyoto, "JPEG", 80),
            "BAR_SPEAKEASY_IMG": data_uri(bar_speakeasy, "JPEG", 80),
        },
        "tools/build_kanpaha.py",
    )
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()

