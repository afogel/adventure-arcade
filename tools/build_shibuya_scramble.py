"""Rebuild Shibuya Scramble's character sprites from the art sheets into the game's assets.js.

    python3 tools/build_shibuya_scramble.py

Sprites are stored at 4x the game's 160x240 world, which is the canvas's real resolution.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import data_uri, frame, sheet_backdrop, sheet_of, write_assets

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "src/games/shibuya-scramble/assets.js"
SCALE = 4

walk = Image.open(ROOT / "art/sheets/01-walk-casual.jpg")

# Her, head to toe with the shadow the sheet draws under her feet, from the bottom row.
# Frames: facing us, mid-step, walking away, cheering.
HER_SIZE = (26, 40)


def her(centre_x: int) -> Image.Image:
    return frame(walk, (centre_x, 572), (212, 326), (HER_SIZE[0] * SCALE, HER_SIZE[1] * SCALE), solo=0.03)


her_sheet = sheet_of([her(140), her(357), her(1015), her(1238)])

# Him, the photographer, head and shoulders from the top row. Frames: watching, thrilled.
HIM_SIZE = (34, 36)


def him(centre_x: int) -> Image.Image:
    size = (HIM_SIZE[0] * SCALE, HIM_SIZE[1] * SCALE)
    pixels = np.asarray(frame(walk, (centre_x, 146), (196, 208), size, solo=0.1, tolerance=10)).copy()
    # A grid line of the sheet runs just above his sunglasses: shave rows too narrow to be them.
    for row in pixels[: size[1] // 4]:
        if (row[:, 3] > 0).sum() > size[0] * 0.38:
            break
        row[:] = 0
    return Image.fromarray(pixels, "RGBA")


him_sheet = sheet_of([him(140), him(1241)])



def cutter(name: str):
    """Cuts frames from art/sheets/<name> against its own backdrop (see sheet_backdrop)."""
    sheet = Image.open(ROOT / "art/sheets" / name)
    colours = sheet_backdrop(sheet)

    def cut(centre, box, world, solo=0.1, tolerance=15):
        return frame(sheet, centre, box, (world[0] * SCALE, world[1] * SCALE), solo, tolerance, colours)

    return sheet, cut


# Her new poses (32x40, a little wider than her walk frames for the outflung arms). Frames: peace
# sign, stumbling (two), running, holding up the omamori, looking up at the crow, eyes shut.
_, her_cut = cutter("45-shibuya-her-poses.jpg")
HER2_SIZE = (32, 40)
her2_sheet = sheet_of(
    [
        her_cut((160, 205), (261, 326), HER2_SIZE, 0.05),
        her_cut((420, 205), (261, 326), HER2_SIZE, 0.05),
        her_cut((390, 565), (261, 326), HER2_SIZE, 0.05),
        her_cut((780, 205), (261, 326), HER2_SIZE, 0.05),
        her_cut((1010, 205), (240, 326), HER2_SIZE, 0.3),
        her_cut((1205, 205), (261, 326), HER2_SIZE, 0.3),
        her_cut((140, 565), (261, 326), HER2_SIZE, 0.05),
    ]
)

# Him with the camera, head and shoulders like his first sheet (34x36). Frames: watching with the
# camera at his chest, camera to his eye, checking the screen, "!?", annoyed.
_, him_cut = cutter("46-shibuya-him-camera.jpg")
him2_sheet = sheet_of(
    [
        him_cut((150, 160), (196, 208), HIM_SIZE, 0.1, 10),
        him_cut((590, 160), (196, 208), HIM_SIZE, 0.1, 10),
        him_cut((1020, 160), (196, 208), HIM_SIZE, 0.1, 10),
        him_cut((815, 520), (196, 208), HIM_SIZE, 0.1, 10),
        him_cut((1035, 520), (196, 208), HIM_SIZE, 0.1, 10),
    ]
)

# The crow (15x15), each box stopping above the shadow and below the labels. Frames: perched (2),
# cawing (2), taking off (2), wings up (2), wings down (2), gliding (2).
_, crow_cut = cutter("47-shibuya-crow.jpg")
CROW_SIZE = (15, 15)
crow_sheet = sheet_of(
    [
        crow_cut((x, bottom - 120), (240, 240), CROW_SIZE, 0.2)
        for x, bottom in (
            (130, 330), (300, 330), (545, 332), (755, 332), (1020, 330), (1240, 318),
            (140, 690), (355, 690), (585, 680), (790, 680), (1030, 650), (1250, 650),
        )
    ]
)

# The crowd (16x23), two walking frames each, facing right: salaryman, gyaru, tourist,
# high-schooler, two cosplayers, delivery rider. Boxes skip the labels above and the frame numbers.
_, ped_cut = cutter("48-shibuya-crowd.jpg")
PED_SIZE = (16, 23)
ped_sheet = sheet_of(
    [ped_cut((x, 217), (211, 300), PED_SIZE, 0.15) for x in (130, 295, 465, 625, 790, 955, 1115, 1265)]
    + [ped_cut((x, 585), (211, 300), PED_SIZE, 0.15) for x in (125, 340, 580, 790, 1015, 1220)],
    colours=128,
)

# Props: Hachiko (16x17: sitting, sitting, tail left, tail right, head tilts), the big screen's ads
# (36x24, kept whole), purikura stickers (10x10) and the taxis (44x18, facing right).
props, props_cut = cutter("49-shibuya-props.jpg")
DOG_SIZE = (16, 17)
dog_sheet = sheet_of([props_cut((x, 140), (150, 160), DOG_SIZE, 0.2) for x in (155, 355, 600, 800, 1010, 1205)])


def ad(box: tuple[int, int, int, int]) -> Image.Image:
    return props.crop(box).convert("RGBA").resize((36 * SCALE, 24 * SCALE), Image.Resampling.BOX)


ads_sheet = sheet_of(
    [ad((76, 278, 337, 441)), ad((403, 278, 652, 441)), ad((723, 278, 974, 441)), ad((1038, 278, 1301, 441))],
    colours=128,
)
STICKER_SIZE = (10, 10)
sticker_sheet = sheet_of(
    [props_cut((x, 545), (68, 68), STICKER_SIZE, 0.3) for x in (100, 168, 237, 305, 445, 720, 1068, 1205)]
)
TAXI_SIZE = (44, 18)
taxi_sheet = sheet_of([props_cut((x, 688), (350, 144), TAXI_SIZE, 0.2) for x in (275, 692, 1118)])

# The photobomber (17x12), rising behind her shoulder with a peace sign: three frames.
_, bomber_cut = cutter("50-shibuya-photobomber.jpg")
bomber_sheet = sheet_of([bomber_cut((x, 552), (170, 120), (17, 12), 0.2) for x in (800, 1005, 1215)])

# The omamori: lying in the road with a glint (10x12, six frames), and burning up when it's used
# (16x18: six frames of flames, then six of it crumbling to ash).
_, charm_cut = cutter("51-shibuya-omamori.jpg")
CHARM_X = (165, 375, 585, 795, 1005, 1210)
charm_sheet = sheet_of([charm_cut((x, 322), (110, 132), (10, 12), 0.05) for x in CHARM_X])


def ash(x: int) -> Image.Image:
    """A crumbling frame; its box reaches up into the flames above, so their tips are wiped."""
    pixels = np.asarray(charm_cut((x, 668), (176, 198), (16, 18), 0.3)).copy()
    pixels[:20] = 0
    return Image.fromarray(pixels, "RGBA")


burn_sheet = sheet_of([charm_cut((x, 530), (176, 198), (16, 18), 0.05) for x in CHARM_X] + [ash(x) for x in CHARM_X])

sheets = {
    "HER_IMG": her_sheet,
    "HIM_IMG": him_sheet,
    "HER2_IMG": her2_sheet,
    "HIM2_IMG": him2_sheet,
    "CROW_IMG": crow_sheet,
    "PED_IMG": ped_sheet,
    "DOG_IMG": dog_sheet,
    "ADS_IMG": ads_sheet,
    "STICKER_IMG": sticker_sheet,
    "TAXI_IMG": taxi_sheet,
    "BOMBER_IMG": bomber_sheet,
    "CHARM_IMG": charm_sheet,
    "BURN_IMG": burn_sheet,
}
size = write_assets(
    ASSETS,
    {name: data_uri(image) for name, image in sheets.items()},
    "tools/build_shibuya_scramble.py",
)

preview = ROOT / "art/preview"
preview.mkdir(exist_ok=True)
for name, image in sheets.items():
    image.save(preview / f"shibuya-scramble-{name[:-4].lower()}.png")
print({name: image.size for name, image in sheets.items()}, "assets", size // 1024, "KB")
