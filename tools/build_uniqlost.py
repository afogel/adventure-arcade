"""Rebuild Uniqlost's images and maps from the art sheets and embed them in the game.

    python3 tools/build_uniqlost.py

The world is a 38x20 grid of 32px tiles (1216x640), laid over the floor tiles the store maps
already draw. Backgrounds are stored at that size; character sprites at 2x.
The walkable grids live in tools/uniqlost_maps.json (one per map, see the legend in the game).
Writes previews to art/preview/uniqlost-*.png and the cover to public/covers/uniqlost.png, and
replaces each `NAME=img('...')` and the MAPS block in src/games/uniqlost/index.html.
"""
import base64
import io
import json
import re
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

from sprites import frame, inked, regions, sheet_of

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src/games/uniqlost/index.html"
PREVIEW = ROOT / "art/preview"
COVER = ROOT / "public/covers/uniqlost.png"
MAPS = ROOT / "tools/uniqlost_maps.json"
TILE, COLS, ROWS = 32, 38, 20


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


# --- stage backgrounds ---------------------------------------------------------------------

# The floor's checker tiles are 34.4 x 35 px, starting at (34, 30.5): the grid sits on them.
FLOOR_BOX = (34, 30.5, 34 + 34.4 * COLS, 30.5 + 35 * ROWS)
STAGES = [
    "30-uniqlo-stage1.jpg",
    "31-uniqlo-stage2a.jpg",
    "32-uniqlo-stage2b.jpg",
    "33-uniqlo-stage3a.jpg",
    "34-uniqlo-stage3b.jpg",
    "35-uniqlo-street.jpg",
]


def background(name: str) -> Image.Image:
    sheet = load(name)
    # The maps came with a HUD drawn into the top corners: cover each box with the wall beside it.
    sheet.paste(sheet.crop((172, 0, 342, 86)), (0, 0))
    sheet.paste(sheet.crop((1036, 0, 1206, 88)), (1206, 0))
    box = tuple(round(v) for v in FLOOR_BOX)
    return sheet.crop(box).resize((COLS * TILE, ROWS * TILE), Image.Resampling.LANCZOS)


# --- him and her ---------------------------------------------------------------------------

walk = load("21-walk-yukata.jpg")
# Frames: facing us, mid-step, walking right, walking left, walking away, cheering.
COLUMNS = [140, 357, 585, 800, 1015, 1240]
WALKER_OUT = (30 * 2, 46 * 2)


def walker(centre_x: int, centre_y: int) -> Image.Image:
    return frame(walk, (centre_x, centre_y), (212, 326), WALKER_OUT, solo=0.03)


# --- the crowd -----------------------------------------------------------------------------

# Shoppers come from the Stage 3 map with people, cut out by comparing it with the same map
# without them. Boxes in that map: greeter, bargain hunter, cart guy, lost tourist.
crowded = load("36-uniqlo-shoppers.jpg")
empty = load("33-uniqlo-stage3a.jpg")
CROWD = [(375, 328, 409, 408), (1032, 169, 1066, 233), (417, 631, 484, 711), (829, 434, 867, 513)]
CROWD_CELL = (68, 80)


def shopper(box: tuple[int, int, int, int]) -> Image.Image:
    a = np.asarray(crowded.crop(box)).astype(int)
    b = np.asarray(empty.crop(box)).astype(int)
    solid = np.abs(a - b).max(axis=-1) > 38
    grown = np.asarray(
        Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(3)).filter(ImageFilter.MinFilter(3))
    )
    solid = grown > 0
    labels, sizes = regions(solid)
    solid = labels == 1 + int(np.argmax(sizes[1:]))
    # Fill holes that don't reach the box edge (gaps between arms and body stay open).
    holes, hole_sizes = regions(~solid)
    edge = set(holes[0]) | set(holes[-1]) | set(holes[:, 0]) | set(holes[:, -1])
    for label in range(1, len(hole_sizes)):
        if label not in edge and hole_sizes[label] < 40:
            solid[holes == label] = True
    # The floor shadow is the empty floor darkened evenly in every channel: drop it.
    ratio = (a + 1) / (b + 1)
    shadow = (ratio.max(axis=-1) - ratio.min(axis=-1) < 0.12) & (ratio.mean(axis=-1) > 0.45)
    shadow[: int(len(shadow) * 0.8)] = False
    solid &= ~shadow
    # JPEG leaves a pale fringe where the figure meets the floor: peel light pixels off the edge.
    lightness = a.mean(axis=-1)
    pale = (a.max(axis=-1) - a.min(axis=-1) < 40) & (lightness > 140)
    for _ in range(2):
        inner = solid.copy()
        inner[1:] &= solid[:-1]
        inner[:-1] &= solid[1:]
        inner[:, 1:] &= solid[:, :-1]
        inner[:, :-1] &= solid[:, 1:]
        solid &= ~((solid & ~inner) & pale)
    labels, sizes = regions(solid)
    solid = labels == 1 + int(np.argmax(sizes[1:]))
    # A touch more contrast: the people were drawn smaller and softer than the walk sheets.
    a = np.clip((a - 128) * 1.15 + 128 + 4, 0, 255)
    rgba = np.dstack([a, np.where(solid, 255, 0)]).astype(np.uint8)
    cut = inked(Image.fromarray(rgba, "RGBA"))
    cut = cut.crop(cut.getbbox())
    cell = Image.new("RGBA", CROWD_CELL)
    cell.paste(cut, ((CROWD_CELL[0] - cut.width) // 2, CROWD_CELL[1] - cut.height))
    return cell


# --- output --------------------------------------------------------------------------------


def data_uri(image: Image.Image, kind: str = "PNG") -> str:
    buffer = io.BytesIO()
    if kind == "JPEG":
        image.convert("RGB").save(buffer, "JPEG", quality=80, optimize=True, progressive=True)
        return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()
    image.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def main() -> None:
    backgrounds = [background(name) for name in STAGES]
    him = sheet_of([walker(x, 205) for x in COLUMNS])
    her = sheet_of([walker(x, 572) for x in COLUMNS])
    crowd = sheet_of([shopper(box) for box in CROWD])

    PREVIEW.mkdir(exist_ok=True)
    him.save(PREVIEW / "uniqlost-him.png")
    her.save(PREVIEW / "uniqlost-her.png")
    crowd.resize((crowd.width * 2, crowd.height * 2), Image.Resampling.NEAREST).save(PREVIEW / "uniqlost-crowd.png")
    backgrounds[0].resize((608, 320), Image.Resampling.LANCZOS).save(PREVIEW / "uniqlost-bg.png")

    # Cover: the Stage 1 floor around the exit, with him cheering in front.
    cover = backgrounds[0].crop((448, 224, 768, 544)).convert("RGBA")
    hero = him.crop((5 * WALKER_OUT[0], 0, 6 * WALKER_OUT[0], WALKER_OUT[1]))
    hero = hero.resize((hero.width * 2, hero.height * 2), Image.Resampling.NEAREST)
    cover.alpha_composite(hero, ((320 - hero.width) // 2, 320 - hero.height - 12))
    COVER.parent.mkdir(exist_ok=True)
    cover.convert("RGB").save(COVER, optimize=True)

    if not GAME.exists():
        print(f"warning: {GAME.relative_to(ROOT)} does not exist yet: previews and cover only")
        return
    html = GAME.read_text()
    images = {"manImg": data_uri(him), "herImg": data_uri(her), "crowdImg": data_uri(crowd)}
    for index, image in enumerate(backgrounds):
        images[f"bg{index}Img"] = data_uri(image, "JPEG")
    for name, uri in images.items():
        pattern = re.compile(rf"{name}=img\('[^']*'\)")
        if not pattern.search(html):
            print(f"warning: {name}=img('...') not found")
        html = pattern.sub(lambda _: f"{name}=img('{uri}')", html)
    maps = json.loads(MAPS.read_text())
    block = "var MAPS=" + json.dumps(maps, separators=(",", ":")) + ";"
    html = re.sub(r"/\*MAPS\*/.*?/\*END MAPS\*/", lambda _: f"/*MAPS*/{block}/*END MAPS*/", html, flags=re.S)
    GAME.write_text(html)
    print("game", len(html) // 1024, "KB")


if __name__ == "__main__":
    main()
