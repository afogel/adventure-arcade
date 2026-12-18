"""Rebuild Kirieizan's SNES pixel-art images from art/sheets and embed them in the game.

    python3 tools/build_kirieizan.py

Sheets 800-810:
- 800..806: Seven seamless 16:9 Mount Hiei chapters (480x270 JPEG).
- 807-kirieizan-hikers.jpg: 2x6 Ariel & Arielle sprite sheet on chroma-green #00ff00.
- 808-kirieizan-wildlife.jpg: 2x4 wild deer + foreground prop sheet on #00ff00.
- 809-kirieizan-cover.jpg: square cartridge cover (320x320 PNG + 280x280 JPEG for title).
- 810-kirieizan-keepsake.jpg: finale kiss vignette (480x270 JPEG).

Writes previews to art/preview/kirieizan-*.png, cover to public/covers/kirieizan.png,
and data URIs to src/games/kirieizan/assets.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import data_uri, despeckled, grown, reached, write_assets

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/sheets"
ASSETS = ROOT / "src/games/kirieizan/assets.js"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/kirieizan.png"

WORLD = (480, 270)


def load(name: str) -> Image.Image:
    return Image.open(SHEETS / name).convert("RGB")


def chroma_key_cell(cell: Image.Image) -> Image.Image:
    """Removes bright neon chroma-green (#00ff00) backdrop by edge flood-fill + green despill.

    Because Ariel wears an olive parka and props have moss/cedar foliage, only connected
    bright neon green reachable from the cell border (plus large enclosed bright-green loops)
    is removed; olive & moss interiors stay completely intact.
    """
    rgb = np.asarray(cell.convert("RGB")).astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]

    # Neon chroma green: bright green well above both red and blue
    bg = (g > 148) & (g > r + 48) & (g > b + 48)
    seed = np.zeros_like(bg)
    seed[0, :], seed[-1, :], seed[:, 0], seed[:, -1] = bg[0, :], bg[-1, :], bg[:, 0], bg[:, -1]
    outside = reached(seed, bg)

    # Also catch bright neon-green enclosed gaps (e.g. between raised arm / under legs)
    very_bright_bg = (g > 175) & (g > r + 75) & (g > b + 75)
    outside |= very_bright_bg

    # Peel 1px soft neon-green halo only where strongly green-dominant
    halo = (g > 130) & (g > r + 34) & (g > b + 34)
    outside |= grown(outside) & halo

    # Despill any faint remaining green tint on the immediate 1px boundary of solid sprites
    edge = grown(outside) & ~outside
    despill = edge & (g > r + 14) & (g > b + 14)
    out_rgb = rgb.copy()
    out_rgb[despill, 1] = np.maximum(out_rgb[despill, 0], out_rgb[despill, 2])

    rgba = np.dstack([out_rgb.astype(np.uint8), np.where(outside, 0, 255).astype(np.uint8)])
    rgba[outside] = 0
    return despeckled(Image.fromarray(rgba, "RGBA"), smallest=45)


def active_spans(mask_1d: np.ndarray, min_gap: int = 8, min_len: int = 16) -> list[tuple[int, int]]:
    """Splits a 1D boolean mask of sprite occupancy into clean (start, end) spans."""
    spans: list[tuple[int, int]] = []
    start: int | None = None
    gap = 0
    for i, val in enumerate(mask_1d):
        if val:
            if start is None:
                start = i
            gap = 0
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                end = i - gap + 1
                if end - start >= min_len:
                    spans.append((start, end))
                start = None
                gap = 0
    if start is not None:
        end = len(mask_1d)
        if end - start >= min_len:
            spans.append((start, end))
    return spans


def extract_grid(sheet: Image.Image, expect_rows: int, expect_cols: int) -> list[list[Image.Image]]:
    """Detects rows and columns of sprites on a chroma-green sheet and keys each cleanly."""
    rgb = np.asarray(sheet).astype(int)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    fg = ~((g > 150) & (g > r + 50) & (g > b + 50))

    row_spans = active_spans(fg.sum(axis=1) > 12, min_gap=10, min_len=24)
    assert len(row_spans) == expect_rows, f"expected {expect_rows} rows, got {len(row_spans)}: {row_spans}"

    grid: list[list[Image.Image]] = []
    for y0, y1 in row_spans:
        pad_y0 = max(0, y0 - 6)
        pad_y1 = min(sheet.height, y1 + 6)
        col_spans = active_spans(fg[pad_y0:pad_y1].sum(axis=0) > 6, min_gap=10, min_len=16)
        assert len(col_spans) == expect_cols, f"row ({y0},{y1}) expected {expect_cols} cols, got {len(col_spans)}: {col_spans}"
        row_imgs: list[Image.Image] = []
        for x0, x1 in col_spans:
            pad_x0 = max(0, x0 - 6)
            pad_x1 = min(sheet.width, x1 + 6)
            cropped = sheet.crop((pad_x0, pad_y0, pad_x1, pad_y1))
            keyed = chroma_key_cell(cropped)
            bbox = keyed.getchannel("A").getbbox()
            if bbox:
                keyed = keyed.crop(bbox)
            row_imgs.append(keyed)
        grid.append(row_imgs)
    return grid


def build_atlas(
    cells: list[list[Image.Image]],
    scale: float,
    colours: int = 96,
) -> tuple[Image.Image, list[int]]:
    """Resizes a 2D list of trimmed sprites by a shared `scale`, bottom-centered in uniform cells."""
    scaled_rows: list[list[Image.Image]] = []
    max_w, max_h = 1, 1
    for row in cells:
        srow: list[Image.Image] = []
        for cell in row:
            nw = max(1, round(cell.width * scale))
            nh = max(1, round(cell.height * scale))
            resized = cell.resize((nw, nh), Image.Resampling.LANCZOS)
            px = np.asarray(resized).copy()
            px[..., 3] = np.where(px[..., 3] > 120, 255, 0)
            px[px[..., 3] == 0] = 0
            srow.append(Image.fromarray(px, "RGBA"))
            max_w = max(max_w, nw)
            max_h = max(max_h, nh)
        scaled_rows.append(srow)

    cell_w = max_w + 2
    cell_h = max_h + 2
    cols = len(scaled_rows[0])
    rows = len(scaled_rows)
    atlas = Image.new("RGBA", (cell_w * cols, cell_h * rows), (0, 0, 0, 0))
    for r_idx, srow in enumerate(scaled_rows):
        for c_idx, sprite in enumerate(srow):
            px = c_idx * cell_w + (cell_w - sprite.width) // 2
            py = r_idx * cell_h + (cell_h - sprite.height)
            atlas.alpha_composite(sprite, (px, py))

    # Quantize RGB while keeping crisp hard alpha
    alpha = atlas.getchannel("A")
    quant = atlas.convert("RGB").quantize(colours, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    out = quant.convert("RGBA")
    out.putalpha(alpha)
    return out, [cell_w, cell_h]


def main() -> None:
    PREVIEW.mkdir(parents=True, exist_ok=True)
    assets: dict = {}

    bg_names = [
        ("BG_0", "800-kirieizan-bg-ridge.jpg"),
        ("BG_1", "801-kirieizan-bg-stele.jpg"),
        ("BG_2", "802-kirieizan-bg-gorinto.jpg"),
        ("BG_3", "803-kirieizan-bg-cathedral.jpg"),
        ("BG_4", "804-kirieizan-bg-enryakuji.jpg"),
        ("BG_5", "805-kirieizan-bg-monk.jpg"),
        ("BG_6", "806-kirieizan-bg-terrace.jpg"),
    ]
    panorama = Image.new("RGB", (WORLD[0] * len(bg_names), WORLD[1]))
    for idx, (key, fname) in enumerate(bg_names):
        im = load(fname).resize(WORLD, Image.Resampling.BOX)
        assets[key] = data_uri(im, "JPEG", 84)
        panorama.paste(im, (idx * WORLD[0], 0))
    panorama.save(PREVIEW / "kirieizan-panorama.png")

    # 807: Ariel & Arielle (2 rows x 6 cols). Scale Ariel standing/walking height to ~52px.
    hiker_grid = extract_grid(load("807-kirieizan-hikers.jpg"), 2, 6)
    ariel_tall = max(c.height for c in hiker_grid[0])
    hiker_scale = 52.0 / ariel_tall
    hikers_atlas, hikers_cell = build_atlas(hiker_grid, hiker_scale, colours=128)
    hikers_atlas.save(PREVIEW / "kirieizan-hikers.png")
    assets["HIKERS"] = data_uri(hikers_atlas)
    assets["HIKERS_CELL"] = hikers_cell
    print("HIKERS", hikers_cell, "size", hikers_atlas.size)

    # 808: Wildlife & Foreground Props (2 rows x 4 cols)
    wild_grid = extract_grid(load("808-kirieizan-wildlife.jpg"), 2, 4)
    doe_tall = max(wild_grid[0][0].height, wild_grid[0][1].height)
    deer_scale = 44.0 / doe_tall
    deer_atlas, deer_cell = build_atlas([wild_grid[0]], deer_scale, colours=64)
    deer_atlas.save(PREVIEW / "kirieizan-deer.png")
    assets["DEER"] = data_uri(deer_atlas)
    assets["DEER_CELL"] = deer_cell
    print("DEER", deer_cell, "size", deer_atlas.size)

    prop_tall = max(c.height for c in wild_grid[1])
    prop_scale = 46.0 / prop_tall
    props_atlas, props_cell = build_atlas([wild_grid[1]], prop_scale, colours=96)
    props_atlas.save(PREVIEW / "kirieizan-props.png")
    assets["PROPS"] = data_uri(props_atlas)
    assets["PROPS_CELL"] = props_cell
    print("PROPS", props_cell, "size", props_atlas.size)

    # 809: Cover + Title art
    cover_src = load("809-kirieizan-cover.jpg")
    cover_src.resize((320, 320), Image.Resampling.LANCZOS).save(COVER, optimize=True)
    title_im = cover_src.resize((320, 320), Image.Resampling.LANCZOS)
    assets["TITLE_IMG"] = data_uri(title_im, "JPEG", 88)

    # 810: Keepsake kiss vignette
    keepsake_im = load("810-kirieizan-keepsake.jpg").resize(WORLD, Image.Resampling.LANCZOS)
    assets["KEEPSAKE_IMG"] = data_uri(keepsake_im, "JPEG", 88)

    size = write_assets(ASSETS, assets, "tools/build_kirieizan.py")
    print(f"wrote {ASSETS.relative_to(ROOT)} ({size // 1024} KB)")


if __name__ == "__main__":
    main()
