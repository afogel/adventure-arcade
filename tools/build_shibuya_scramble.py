"""Rebuild Shibuya Scramble's character sprites from the art sheets and embed them in the game.

    python3 tools/build_shibuya_scramble.py

Sprites are stored at 4x the game's 160x240 world, which is the canvas's real resolution.
"""
import base64
import io
import re
from pathlib import Path

from PIL import Image

from sprites import frame, outlined, sheet_of

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / "src/games/shibuya-scramble/index.html"
SCALE = 4

walk = Image.open(ROOT / "art/sheets/01-walk-casual.jpg")

# Her, head to toe, from the bottom row. Frames: facing us, mid-step, walking away, cheering.
HER_SIZE = (26, 38)


def her(centre_x: int) -> Image.Image:
    size = (HER_SIZE[0] * SCALE, HER_SIZE[1] * SCALE)
    cut = frame(walk, (centre_x, 562), (212, 310), size, shadow=True)
    # She wears dark colours on dark asphalt: a pale rim keeps her findable in the crowd.
    return outlined(cut, (255, 246, 230), 2)


her_sheet = sheet_of([her(140), her(357), her(1015), her(1238)])

# Him, the photographer, head and shoulders from the top row. Frames: watching, thrilled.
HIM_SIZE = (27, 36)


def him(centre_x: int, centre_y: int) -> Image.Image:
    return frame(walk, (centre_x, centre_y), (156, 208), (HIM_SIZE[0] * SCALE, HIM_SIZE[1] * SCALE))


him_sheet = sheet_of([him(140, 152), him(1232, 152)])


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
