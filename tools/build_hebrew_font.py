"""Rebuild the Hebrew part of src/games/engine/font.css from Handjet (SIL Open Font License 1.1).

    pip install fonttools brotli
    python3 tools/build_hebrew_font.py

The games' font, Press Start 2P, has no Hebrew. This embeds two pieces of Handjet Black (from
node_modules/@fontsource/handjet) under the same family name, so every game's font stack and
canvas finds them:

  - its Hebrew letters, as they are;
  - its comma, full stop and their like, moved to the "small form" characters U+FE50-FE5A.
    Press Start 2P's own are a full square wide, which leaves a gap before every one of them in
    a Hebrew sentence. engine/i18n.ts writes Hebrew copy with the small forms (MARKS there must
    match MARKS here), so English, Japanese and Korean keep Press Start 2P's punctuation.
"""
import base64
import io
import re
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
FILES = ROOT / "node_modules/@fontsource/handjet/files"
FONT_CSS = ROOT / "src/games/engine/font.css"
START, END = "/* hebrew:start (tools/build_hebrew_font.py) */", "/* hebrew:end */"
# Handjet is cut much smaller on its em than Press Start 2P.
SIZE_ADJUST = "165%"

# What a Hebrew sentence is written with -> where the games' font keeps Handjet's glyph for it.
MARKS = {",": 0xFE50, ".": 0xFE52, ";": 0xFE54, ":": 0xFE55, "?": 0xFE56, "!": 0xFE57, "(": 0xFE59, ")": 0xFE5A}


def data_uri(woff2: bytes) -> str:
    return "data:font/woff2;base64," + base64.b64encode(woff2).decode()


def marks_font() -> bytes:
    """Handjet's Latin punctuation alone, answering to the small-form characters."""
    font = TTFont(FILES / "handjet-latin-900-normal.woff2")
    options = subset.Options(flavor="woff2", layout_features=[], notdef_outline=True)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=[ord(mark) for mark in MARKS])
    subsetter.subset(font)
    for table in font["cmap"].tables:
        table.cmap = {MARKS[chr(code)]: glyph for code, glyph in table.cmap.items() if chr(code) in MARKS}
    out = io.BytesIO()
    font.flavor = "woff2"
    font.save(out)
    return out.getvalue()


def face(src: str, unicode_range: str) -> str:
    return (
        f'@font-face{{font-family:"Press Start 2P";src:url({src}) format("woff2");'
        f"unicode-range:{unicode_range};size-adjust:{SIZE_ADJUST};font-display:block}}"
    )


letters = (FILES / "handjet-hebrew-900-normal.woff2").read_bytes()
block = "\n".join(
    [
        START,
        face(data_uri(letters), "U+0590-05FF,U+FB1D-FB4F"),
        face(data_uri(marks_font()), "U+FE50-FE5A"),
        END,
    ]
)
css = FONT_CSS.read_text(encoding="utf8")
pattern = re.compile(re.escape(START) + r".*?" + re.escape(END), re.S)
if not pattern.search(css):
    raise SystemExit(f"{FONT_CSS} has no {START} ... {END} block")
FONT_CSS.write_text(pattern.sub(lambda _match: block, css), encoding="utf8")
print(f"font.css: Hebrew letters {len(letters)} bytes, {len(MARKS)} marks")
