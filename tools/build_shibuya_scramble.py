"""Rebuild Shibuya Scramble's character sprites from the art sheets and embed them in the game.

    python3 tools/build_shibuya_scramble.py

Sprites are stored at 4x the game's 160x240 world, which is the canvas's real resolution.
"""
import base64
import io
import re
from pathlib import Path

import numpy as np
from PIL import Image

from sprites import frame, sheet_of

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src/games/shibuya-scramble/index.html"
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


def data_uri(image: Image.Image) -> str:
    buffer = io.BytesIO()
    image.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


html = GAME.read_text()
html = re.sub(r"herImg=img\('[^']+'\)", f"herImg=img('{data_uri(her_sheet)}')", html)
html = re.sub(r"himImg=img\('[^']+'\)", f"himImg=img('{data_uri(him_sheet)}')", html)
GAME.write_text(html)

preview = ROOT / "art/preview"
preview.mkdir(exist_ok=True)
her_sheet.save(preview / "shibuya-scramble-her.png")
him_sheet.save(preview / "shibuya-scramble-him.png")
print("her", her_sheet.size, "him", him_sheet.size, "game", len(html) // 1024, "KB")
