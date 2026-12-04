"""Rebuild Kaiten Chomp's character sprites from the art sheets and embed them in the game.

    python3 tools/build_kaiten_chomp.py

Sprites are stored at 3x the game's 160x240 world, which is the canvas's real resolution.
"""
import base64
import io
import re
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import frame, sheet_of

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src/games/kaiten-chomp/index.html"
SCALE = 3

counter = Image.open(ROOT / "art/sheets/05-sushi-counter.jpg")

# Her: the bottom row of the sushi-counter sheet, cut off just above the table.
HER_SIZE = (52, 54)
HER_BOX = (240, 250)


def her(centre_x: int) -> Image.Image:
    return frame(counter, (centre_x, 530), HER_BOX, (HER_SIZE[0] * SCALE, HER_SIZE[1] * SCALE))


def flushed(image: Image.Image) -> Image.Image:
    """Wasabi! Push skin tones towards red."""
    pixels = np.asarray(image).astype(float)
    r, g, b = pixels[..., 0], pixels[..., 1], pixels[..., 2]
    skin = (r > 150) & (g > 90) & (b > 60) & (r > b + 30) & (pixels[..., 3] > 0)
    pixels[..., 0] = np.where(skin, np.minimum(255, r * 1.04), r)
    pixels[..., 1] = np.where(skin, g * 0.8, g)
    pixels[..., 2] = np.where(skin, b * 0.74, b)
    return Image.fromarray(pixels.astype(np.uint8), "RGBA")


def nudged(image: Image.Image) -> Image.Image:
    """The same pose one world-pixel lower, for a breathing idle."""
    moved = Image.new("RGBA", image.size)
    moved.paste(image, (0, SCALE))
    return moved


waiting, open_mouth, chewing, cheering = her(128), her(408), her(690), her(962)
# Frame order the game expects: idle, mouth open, chew, wasabi, idle 2, delighted.
her_sheet = sheet_of([waiting, open_mouth, chewing, flushed(waiting), nudged(waiting), cheering])

# The chef is Ariel in his navy yukata, serving a plate, from the top rows of the two yukata
# sheets (same pose, calm and laughing). Frames: at ease, laughing.
CHEF_SIZE = (36, 48)
CHEF_BOX = (150, 200)
calm = Image.open(ROOT / "art/sheets/16-sushi-yukata-calm.jpg")
happy = Image.open(ROOT / "art/sheets/14-sushi-yukata-happy.jpg")


def chef(sheet: Image.Image) -> Image.Image:
    return frame(sheet, (136, 128), CHEF_BOX, (CHEF_SIZE[0] * SCALE, CHEF_SIZE[1] * SCALE))


chef_sheet = sheet_of([chef(calm), chef(happy)])


def data_uri(image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


html = GAME.read_text()
html = re.sub(r"herImg=img\('[^']+'\)", f"herImg=img('{data_uri(her_sheet)}')", html)
html = re.sub(r"himImg=img\('[^']+'\)", f"himImg=img('{data_uri(chef_sheet)}')", html)
GAME.write_text(html)

preview = ROOT / "art/preview"
preview.mkdir(exist_ok=True)
her_sheet.save(preview / "kaiten-chomp-her.png")
chef_sheet.save(preview / "kaiten-chomp-chef.png")
print("her", her_sheet.size, "chef", chef_sheet.size, "game", len(html) // 1024, "KB")
