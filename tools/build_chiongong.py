"""Rebuild Chiongong's images from the art sheets and embed them in the game.

    python3 tools/build_chiongong.py

Sheets 130-144. The twenty monks come from two sheets of ten (four faces each: calm, asleep,
cross, overjoyed), and the two travelling monks and the living buddha from a third; each face
becomes a 56x64 portrait on a night-blue card, packed into one strip of 23 columns by four rows.
The bodies on the rope (two poses of heaving, and the lead lying back) come from their own sheet. The bell house is the backdrop of the scene, the log and the
bad-luck spirits are cut out of their sheets, and the two pictures of Kyoto are the endings.
The five wide panels are the opening cutscene, and the square picture is the cover.
Writes a preview to art/preview/chiongong-atlas.png, the cover to public/covers/chiongong.png
and the images, as data URIs, to src/games/chiongong/assets.js.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from sprites import cutout, data_uri, despeckled, sheet_backdrop, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/chiongong/assets.js"
PREVIEW = ROOT / "art/preview/chiongong-atlas.png"
COVER = ROOT / "public/covers/chiongong.png"

FACE = (56, 64)  # one portrait: 14x16 world pixels at the canvas's 4x
NIGHT = (31, 42, 78)  # the card behind the monks of the first sheet, to match the second's sky
BODY = 64  # one body on the rope: 16 world pixels square
SPIRIT = 56  # one spirit frame: 14 world pixels square
LOG = (176, 24)  # the log: 44x6 world pixels
CUT_HEIGHT = 560  # the cutscene pictures fill the screen and pan
CUT_WIDEST = 1700


def load(name: str) -> Image.Image:
    return Image.open(ROOT / "art/sheets" / name).convert("RGB")


def hard(image: Image.Image) -> Image.Image:
    """Hard edges: a sprite pixel is either there or it isn't."""
    pixels = np.asarray(image).copy()
    pixels[..., 3] = np.where(pixels[..., 3] > 128, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return Image.fromarray(pixels, "RGBA")


def faces(sheet: Image.Image, cut: bool) -> list[list[Image.Image]]:
    """The ten monks of a sheet, each as four portraits (one per row of the sheet).

    `cut` lifts the monk off the sheet's grey backdrop and puts him on the night-blue card.
    """
    width, height = sheet.width / 10, sheet.height / 4
    colours = sheet_backdrop(sheet) if cut else None
    monks = []
    for column in range(10):
        moods = []
        for row in range(4):
            left, top = round(column * width), round(row * height + height * 0.26)
            box = (left, top, round(left + width), round(top + width * FACE[1] / FACE[0]))
            if cut:
                figure = cutout(sheet, box, 14, colours, lines=6)
                card = Image.new("RGBA", figure.size, (*NIGHT, 255))
                card.alpha_composite(figure)
                portrait = card.convert("RGB")
            else:
                portrait = sheet.crop(box)
            moods.append(portrait.resize(FACE, Image.Resampling.LANCZOS))
        monks.append(moods)
    return monks


def visitors(sheet: Image.Image) -> list[list[Image.Image]]:
    """The two travelling monks and the living buddha: three wide cells, four faces each."""
    height = sheet.height / 4
    colours = sheet_backdrop(sheet)
    width = round(sheet.width * 0.2)  # wide enough for a straw hat; the card is taller than a row
    tall = round(width * FACE[1] / FACE[0])
    rows = round(height) - 8
    people = []
    for centre in (0.162, 0.5, 0.833):
        moods = []
        for row in range(4):
            left = round(sheet.width * centre) - width // 2
            top = round(row * height + 6)
            figure = cutout(sheet, (left, top, left + width, top + rows), 14, colours, lines=6)
            card = Image.new("RGBA", (width, tall), (*NIGHT, 255))
            card.alpha_composite(figure, (0, tall - rows))
            moods.append(card.convert("RGB").resize(FACE, Image.Resampling.LANCZOS))
        people.append(moods)
    return people


def bodies(sheet: Image.Image) -> tuple[Image.Image, list[list[int]]]:
    """The three bodies on the rope, each standing on the bottom of a 64-pixel cell: heaving back,
    heaving forward, and the lead flat on his back (turned to face the bell)."""
    unit = sheet.width / 2576
    strip = Image.new("RGBA", (BODY * 3, BODY), (0, 0, 0, 0))
    heads = []
    for index, (left, right) in enumerate(((150, 640), (980, 1520), (1790, 2500))):
        box = tuple(round(v * unit) for v in (left, 380, right, 1080))
        cut = despeckled(cutout(sheet, box, 14), 200)
        cut = cut.crop(cut.getbbox())
        if index == 2:
            cut = cut.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        scale = (BODY - 4) / max(cut.size) if index == 2 else 60 / cut.height
        small = hard(cut.resize((round(cut.width * scale), round(cut.height * scale)), Image.Resampling.LANCZOS))
        at = ((BODY - small.width) // 2, BODY - small.height)
        strip.paste(small, (index * BODY + at[0], at[1]))
        # where the head is in the cell: the top of a standing figure, the left end of the lying one
        solid = np.asarray(small)[..., 3] > 0
        if index == 2:
            ys = np.nonzero(solid[:, : small.height // 2].any(axis=1))[0]
            heads.append([at[0] + small.height // 2, at[1] + int(ys.mean())])
        else:
            xs = np.nonzero(solid[: small.height // 4].any(axis=0))[0]
            heads.append([at[0] + int(xs.mean()), at[1] + small.height // 6])
    return strip, heads


def picture(sheet: Image.Image) -> Image.Image:
    """The picture inside a sheet's pale border (and its dark frame line)."""
    pixels = np.asarray(sheet).astype(int)
    corner = pixels[4:40, 4:40].reshape(-1, 3).mean(axis=0)
    drawn = np.abs(pixels - corner).max(axis=-1) > 28
    rows = np.nonzero(drawn.mean(axis=1) > 0.5)[0]
    columns = np.nonzero(drawn.mean(axis=0) > 0.5)[0]
    inset = 8
    return sheet.crop((columns[0] + inset, rows[0] + inset, columns[-1] - inset, rows[-1] - inset))


def panel(sheet: Image.Image) -> Image.Image:
    cut = picture(sheet)
    cut = cut.resize((round(CUT_HEIGHT * cut.width / cut.height), CUT_HEIGHT), Image.Resampling.LANCZOS)
    if cut.width > CUT_WIDEST:
        spare = (cut.width - CUT_WIDEST) // 2
        cut = cut.crop((spare, 0, spare + CUT_WIDEST, CUT_HEIGHT))
    return cut


# Where the water is in the cutscene pictures, as percentages across and down each picture: the
# outline of the pond or canal, and the rocks, stepping stones and people standing in it (each
# an ellipse: centre x, centre y, half width, half height). The game ripples only the water.
WATER = {
    "GINKAKUJI": (
        [(44, 82), (57, 80), (66, 70), (84, 66), (84, 80), (93, 84), (100, 82), (100, 100), (46, 100), (47, 90)],
        [(49, 97, 5, 6), (59, 76, 2.5, 4), (63, 73, 2, 4)],
    ),
    "PATH": ([(0, 80), (14, 79), (33, 78), (33, 85), (22, 92), (15, 100), (0, 100)], []),
    "HEIAN": (
        [(0, 52), (26, 51), (52, 50), (62, 57), (70, 61), (80, 63), (100, 65), (100, 100), (38, 100), (30, 88), (22, 84), (21, 62), (14, 60), (8, 56), (0, 57)],
        [
            (56.5, 60, 5, 23),  # Arielle
            (35, 87, 5, 5.5),
            (44.5, 85, 5, 5.5),
            (56, 84, 5.5, 6),
            (52, 75, 3.5, 5),
            (60, 71, 3, 4),
            (66, 67.5, 3.5, 3.5),
            (72, 64, 3.5, 3),
            (66, 93, 6.5, 8),
        ],
    ),
}


def water_mask(name: str, size: tuple[int, int]) -> Image.Image:
    outline, dry = WATER[name]
    width, height = size[0] // 4, size[1] // 4
    mask = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(mask)
    draw.polygon([(x * width / 100, y * height / 100) for x, y in outline], fill=255)
    for x, y, half_w, half_h in dry:
        draw.ellipse(
            [(x - half_w) * width / 100, (y - half_h) * height / 100, (x + half_w) * width / 100, (y + half_h) * height / 100],
            fill=0,
        )
    return mask.filter(ImageFilter.GaussianBlur(1.2))


def main() -> None:
    # the twenty monks, in the order of MONKS in rules.ts
    monks = faces(load("130-chiongong-monks-a.jpg"), True) + faces(load("131-chiongong-monks-b.jpg"), False)
    monks += visitors(load("144-chiongong-visitors.jpg"))
    crew, heads = bodies(load("143-chiongong-rope-crew.jpg"))
    strip = Image.new("RGB", (FACE[0] * len(monks), FACE[1] * 4))
    for column, moods in enumerate(monks):
        for row, portrait in enumerate(moods):
            strip.paste(portrait, (column * FACE[0], row * FACE[1]))

    # the bell house: the whole picture but for a sliver of sky, at the scene's 160x84
    house = load("132-chiongong-bell-house.jpg")
    unit = house.width / 900
    scene = house.crop(tuple(round(v * unit) for v in (40, 30, 882, 472))).resize((640, 336), Image.Resampling.LANCZOS)

    # the log (the first of the three things on its sheet)
    things = load("133-chiongong-log-ropes.jpg")
    unit = things.width / 900
    log = despeckled(cutout(things, tuple(round(v * unit) for v in (120, 55, 780, 160)), 16), 200)
    log = hard(log.crop(log.getbbox()).resize(LOG, Image.Resampling.LANCZOS))

    # the spirits: four frames of floating, then three of bursting into sparks
    spirits = load("134-chiongong-spirits.jpg")
    width, height = spirits.width / 4, spirits.height / 2
    side = round(width * 0.66)
    frames = Image.new("RGBA", (SPIRIT * 7, SPIRIT), (0, 0, 0, 0))
    for index in range(7):
        column, row = index % 4, index // 4
        left, top = round(column * width + (width - side) / 2), round(row * height + height * 0.19)
        cut = despeckled(cutout(spirits, (left, top, left + side, top + side), 14, lines=5), 30 if row else 200)
        frames.paste(hard(cut.resize((SPIRIT, SPIRIT), Image.Resampling.LANCZOS)), (index * SPIRIT, 0))

    blessed = load("135-chiongong-kyoto-blessed.jpg").resize((640, 960), Image.Resampling.LANCZOS)
    cursed = load("136-chiongong-kyoto-cursed.jpg").resize((640, 960), Image.Resampling.LANCZOS)

    panels = {
        "GINKAKUJI_IMG": "137-chiongong-ginkakuji.jpg",
        "PATH_IMG": "138-chiongong-path.jpg",
        "HEIAN_IMG": "139-chiongong-heian.jpg",
        "GATE_IMG": "140-chiongong-gate.jpg",
        "BELL_IMG": "141-chiongong-bell.jpg",
    }

    load("142-chiongong-cover.jpg").resize((320, 320), Image.Resampling.LANCZOS).quantize(
        128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    ).save(COVER, optimize=True)

    PREVIEW.parent.mkdir(parents=True, exist_ok=True)
    preview = Image.new("RGBA", (strip.width, strip.height + scene.height + SPIRIT + LOG[1] + 24), (60, 70, 100, 255))
    preview.paste(strip, (0, 0))
    preview.paste(scene, (0, strip.height + 8))
    preview.alpha_composite(frames, (scene.width + 16, strip.height + 8))
    preview.alpha_composite(log, (scene.width + 16, strip.height + SPIRIT + 16))
    preview.alpha_composite(crew, (scene.width + 16, strip.height + SPIRIT + LOG[1] + 24))
    preview.convert("RGB").save(PREVIEW, optimize=True)

    out: dict = {
        "FACES_IMG": data_uri(strip, "JPEG", 88),
        "FACE_W": FACE[0],
        "FACE_H": FACE[1],
        "SCENE_IMG": data_uri(scene, "JPEG", 84),
        "LOG_IMG": data_uri(log),
        "BODIES_IMG": data_uri(crew),
        "BODY_SIZE": BODY,
        "BODY_HEADS": heads,
        "SPIRITS_IMG": data_uri(frames),
        "SPIRIT_SIZE": SPIRIT,
        "BLESSED_IMG": data_uri(blessed, "JPEG", 80),
        "CURSED_IMG": data_uri(cursed, "JPEG", 80),
    }
    for name, sheet in panels.items():
        cut = panel(load(sheet))
        out[name] = data_uri(cut, "JPEG", 78)
        place = name.removesuffix("_IMG")
        if place in WATER:
            out[place + "_WATER"] = data_uri(water_mask(place, cut.size))
    size = write_assets(ASSETS, out, "tools/build_chiongong.py")
    print(f"{len(monks)} faces, assets.js {size // 1024} KB")


if __name__ == "__main__":
    main()
