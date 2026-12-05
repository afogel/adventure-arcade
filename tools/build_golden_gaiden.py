"""Rebuild Golden Gaiden's images and embed them in the game.

    python3 tools/build_golden_gaiden.py

Hiro, who runs the bar, is drawn by the game itself (as are the board and the customers). His
two favourite guests, Ariel and Arielle, are the same cut-outs Shikattacku! uses (art/sheets/42-43,
cut by tools/build_shikattacku.py): standing, and holding their heads when trouble walks in. Each
frame is cropped to a 96x124 cell with the feet 4 px above its bottom and packed into one atlas,
him then her.

The cover is a little night alley of bar fronts drawn here: Hiro in front, holding his head, with
the two guests beside him.

Writes art/preview/golden-gaiden-people.png, public/covers/golden-gaiden.png and
src/games/golden-gaiden/assets.js (PPL_IMG).
"""
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

from build_shikattacku import PEOPLE, PEOPLE_CELL, cells, grid_of
from sprites import data_uri, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/golden-gaiden/assets.js"
PREVIEW = ROOT / "art/preview/golden-gaiden-people.png"
COVER = ROOT / "public/covers/golden-gaiden.png"

# Atlas order: him_stand, him_dizzy2, her_stand, her_dizzy2 (the game indexes these).
FRAMES = ["him_stand", "him_dizzy2", "her_stand", "her_dizzy2"]
CROP = (64, 52, 160, 176)  # the part of Shikattacku's 224x176 cell a standing figure fills
COLOURS = 64


def frames() -> list[Image.Image]:
    specs = [next(s for s in PEOPLE if s[0] == name) for name in FRAMES]
    cut, cell = cells(specs, PEOPLE_CELL)
    assert cell == PEOPLE_CELL, cell
    return [image.crop(CROP) for image in cut]


def preview(atlas: Image.Image) -> Image.Image:
    board = Image.new("RGBA", atlas.size, (92, 140, 84, 255))
    board.alpha_composite(atlas)
    draw = ImageDraw.Draw(board)
    w = CROP[2] - CROP[0]
    for index, name in enumerate(FRAMES):
        draw.text((index * w + 3, 2), f"{index} {name}", fill=(230, 240, 220))
    return board.convert("RGB")


# --- cover -------------------------------------------------------------------------------------

FRONTS = [(52, 34, 28), (40, 46, 60), (62, 44, 38), (42, 40, 54), (58, 40, 60), (46, 38, 32)]
NEON = [(255, 79, 154), (255, 210, 87), (90, 209, 255), (143, 255, 143), (255, 140, 60)]


def alley() -> Image.Image:
    """A 160x160 night alley: a row of narrow two-storey bar fronts, lanterns, wires, wet street."""
    rnd = random.Random(7)
    image = Image.new("RGBA", (160, 160), (20, 16, 40, 255))
    draw = ImageDraw.Draw(image)
    for _ in range(14):
        draw.point((rnd.randrange(160), rnd.randrange(22)), fill=(255, 243, 220, 255))
    x = -6
    i = 0
    while x < 160:
        w = rnd.choice([24, 26, 28, 30])
        top = rnd.randrange(14, 30)
        wall = FRONTS[i % len(FRONTS)]
        draw.rectangle([x, top, x + w - 1, 118], fill=wall + (255,))
        draw.line([x, top, x + w - 1, top], fill=tuple(min(255, c + 30) for c in wall) + (255,))
        draw.line([x + w - 1, top, x + w - 1, 118], fill=(16, 12, 22, 255))
        # upstairs window, lit
        lit = rnd.choice([(255, 210, 120), (255, 160, 90), (120, 200, 255)])
        draw.rectangle([x + 5, top + 8, x + w - 7, top + 22], fill=(18, 14, 24, 255))
        draw.rectangle([x + 6, top + 9, x + w - 8, top + 21], fill=lit + (255,))
        draw.line([x + w // 2 - 1, top + 9, x + w // 2 - 1, top + 21], fill=(30, 22, 30, 255))
        # door with a noren curtain
        dx = x + 4
        draw.rectangle([dx, 88, dx + 12, 118], fill=(24, 18, 22, 255))
        draw.rectangle([dx, 88, dx + 12, 98], fill=rnd.choice([(40, 60, 140), (150, 40, 50), (230, 220, 200)]) + (255,))
        draw.line([dx + 6, 88, dx + 6, 98], fill=(20, 14, 20, 255))
        draw.rectangle([dx + 1, 99, dx + 11, 118], fill=(255, 200, 120, 255))
        # vertical neon sign
        neon = NEON[(i * 2 + 1) % len(NEON)]
        sx = x + w - 9
        draw.rectangle([sx - 1, top + 26, sx + 5, top + 58], fill=(10, 8, 14, 255))
        draw.rectangle([sx, top + 27, sx + 4, top + 57], fill=neon + (255,))
        for k in range(4):
            draw.rectangle([sx + 1, top + 30 + k * 7, sx + 3, top + 33 + k * 7], fill=(40, 20, 30, 255))
        # red lantern by the door
        lx = dx + 17
        draw.line([lx + 2, 80, lx + 2, 82], fill=(20, 14, 20, 255))
        draw.ellipse([lx - 1, 82, lx + 5, 93], fill=(220, 40, 40, 255), outline=(60, 10, 14, 255))
        draw.line([lx, 87, lx + 4, 87], fill=(255, 120, 90, 255))
        x += w
        i += 1
    # wires
    for k, (y0, y1) in enumerate([(10, 18), (16, 12), (6, 24)]):
        draw.line([0, y0, 80, y0 + 6, 160, y1], fill=(10, 8, 12, 255))
    # wet street with neon reflections
    draw.rectangle([0, 119, 159, 159], fill=(28, 24, 34, 255))
    for _ in range(40):
        rx, ry = rnd.randrange(160), rnd.randrange(122, 160)
        c = rnd.choice(NEON + [(255, 200, 120)])
        draw.line([rx, ry, rx + rnd.randrange(2, 6), ry], fill=tuple(v // 3 for v in c) + (255,))
    return image


def bubble(cover: Image.Image, tail: tuple[int, int], text: str) -> None:
    """A pixel speech bubble whose tail points down-left at `tail` (cover px)."""
    small = Image.new("RGBA", (160, 160))
    draw = ImageDraw.Draw(small)
    font = ImageFont.load_default()
    tx, ty = tail[0] // 2, tail[1] // 2
    width = int(draw.textlength(text, font=font))
    left, top = tx - 6, ty - 22
    box = [left, top, left + width + 9, top + 14]
    draw.rectangle(box, fill=(255, 250, 236, 255), outline=(26, 16, 32, 255))
    draw.polygon([(tx, ty), (left + 6, box[3]), (left + 13, box[3])], fill=(255, 250, 236, 255),
                 outline=(26, 16, 32, 255))
    draw.line([(left + 7, box[3]), (left + 12, box[3])], fill=(255, 250, 236, 255))
    draw.text((left + 5, top + 2), text, fill=(196, 30, 40, 255), font=font)
    cover.alpha_composite(small.resize((320, 320), Image.Resampling.NEAREST))


def hiro(draw: ImageDraw.ImageDraw, x: int, y: int) -> None:
    """Hiro holding his head, as the game's drawFigure draws him (feet at x, y, 160 px space)."""
    skin, top, bottom, hair = (238, 188, 144), (42, 58, 106), (42, 42, 58), (26, 20, 16)

    def px(c, a, b, w=1, h=1):
        draw.rectangle([x + a, y + b, x + a + w - 1, y + b + h - 1], fill=c + (255,))

    k = (0, 0, 0)
    px((0, 0, 0), -10, -1, 21, 3)
    px(k, -7, -20, 15, 20)
    px(bottom, -6, -19, 6, 17)
    px(bottom, 1, -19, 6, 17)
    px((26, 16, 24), -7, -3, 7, 3)
    px((26, 16, 24), 1, -3, 7, 3)
    px(k, -11, -40, 23, 22)
    px(top, -10, -39, 21, 20)
    px(k, -8, -56, 17, 17)
    px(skin, -7, -55, 15, 15)
    px((26, 16, 24), -4, -49, 2, 2)
    px((26, 16, 24), 3, -49, 2, 2)
    px((138, 74, 58), -1, -44, 4, 1)
    px(hair, -7, -57, 15, 4)
    px((255, 243, 220), -8, -54, 17, 3)
    px((200, 50, 47), -1, -54, 3, 3)
    px((255, 243, 220), 9, -55, 3, 2)
    px((255, 243, 220), 10, -53, 3, 2)
    px(k, -14, -56, 5, 18)
    px(k, 10, -56, 5, 18)
    px(top, -13, -50, 3, 12)
    px(top, 11, -50, 3, 12)
    px(skin, -13, -55, 4, 5)
    px(skin, 10, -55, 4, 5)
    px((159, 216, 255), 6, -60, 2, 3)


def cover_of(people: dict[str, Image.Image]) -> Image.Image:
    small = alley()
    hiro(ImageDraw.Draw(small), 62, 154)
    cover = small.resize((320, 320), Image.Resampling.NEAREST)
    shadows = Image.new("RGBA", cover.size)
    draw = ImageDraw.Draw(shadows)
    placed = []
    for name, left, feet in [("her_dizzy2", 170, 300), ("him_dizzy2", 226, 306)]:
        sprite = people[name]
        sprite = sprite.crop(sprite.getbbox())
        placed.append((feet, left, sprite))
        draw.ellipse([left + 8, feet - 5, left + sprite.width - 8, feet + 4], fill=(8, 6, 12, 160))
    cover.alpha_composite(shadows)
    for feet, left, sprite in placed:
        cover.alpha_composite(sprite, (left, feet - sprite.height + 1))
    bubble(cover, (150, 176), "RENT UP?!")
    return cover.convert("RGB")


def main() -> None:
    cut = frames()
    atlas = grid_of(cut, len(cut), COLOURS)
    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    preview(atlas).save(PREVIEW, optimize=True)
    cover_of(dict(zip(FRAMES, cut))).save(COVER, optimize=True)
    uri = data_uri(atlas)
    size = write_assets(ASSETS, {"PPL_IMG": uri}, "tools/build_golden_gaiden.py")
    print(f"people atlas: {len(cut)} frames of {cut[0].width}x{cut[0].height}, assets.js {size // 1024} KB")


if __name__ == "__main__":
    main()
