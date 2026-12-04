"""Cut characters out of the art sheets in art/sheets/.

The sheets are JPEGs on a flat or gridded backdrop. cutout() removes it by
flood-filling from the edges of a region through anything close to the colours
found along those edges; the dark outline around each character stops the fill.
"""
from collections import deque

import numpy as np
from PIL import Image


def backdrop_colours(sheet: np.ndarray) -> np.ndarray:
    """The few colours that cover most of a sheet: its backdrop (and grid lines, if any)."""
    keys, counts = np.unique(sheet.reshape(-1, 3) // 10, axis=0, return_counts=True)
    return keys[counts > sheet.shape[0] * sheet.shape[1] * 0.03].astype(int) * 10 + 5


def cutout(sheet: Image.Image, box: tuple[int, int, int, int], tolerance: int = 24) -> Image.Image:
    """The region `box` of the sheet with its backdrop made transparent."""
    full = np.asarray(sheet.convert("RGB"))
    left, top, right, bottom = box
    rgb = full[top:bottom, left:right]
    colours = backdrop_colours(full)
    distance = np.abs(rgb[:, :, None, :].astype(int) - colours[None, None]).max(axis=-1)
    candidate = distance.min(axis=-1) < tolerance
    height, width = candidate.shape
    outside = np.zeros_like(candidate)
    queue: deque[tuple[int, int]] = deque()
    for x in range(width):
        queue.extend([(0, x), (height - 1, x)])
    for y in range(height):
        queue.extend([(y, 0), (y, width - 1)])
    while queue:
        y, x = queue.popleft()
        if not (0 <= y < height and 0 <= x < width) or outside[y, x] or not candidate[y, x]:
            continue
        outside[y, x] = True
        queue.extend([(y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)])
    outside |= enclosed(candidate & ~outside)
    # JPEG blends the backdrop into the outline, leaving a grey fringe: peel it off.
    pixels = rgb.astype(int)
    lightness = pixels.mean(axis=-1)
    grey = (pixels.max(axis=-1) - pixels.min(axis=-1) < 30) & (lightness > 95) & (lightness < colours.mean() + 12)
    for _ in range(2):
        beside = np.zeros_like(outside)
        beside[1:] |= outside[:-1]
        beside[:-1] |= outside[1:]
        beside[:, 1:] |= outside[:, :-1]
        beside[:, :-1] |= outside[:, 1:]
        outside |= beside & grey
    rgba = np.dstack([rgb, np.where(outside, 0, 255).astype(np.uint8)])
    return Image.fromarray(rgba, "RGBA")


def enclosed(mask: np.ndarray, smallest: int = 40) -> np.ndarray:
    """Patches of backdrop the edge fill can't reach, like the gap between two legs."""
    result = np.zeros_like(mask)
    seen = np.zeros_like(mask)
    height, width = mask.shape
    for start in zip(*np.nonzero(mask)):
        if seen[start]:
            continue
        patch, queue = [], deque([start])
        seen[start] = True
        while queue:
            y, x = queue.popleft()
            patch.append((y, x))
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < height and 0 <= nx < width and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    queue.append((ny, nx))
        if len(patch) >= smallest:
            ys, xs = zip(*patch)
            result[ys, xs] = True
    return result


def without_shadow(image: Image.Image, band: float = 0.16) -> Image.Image:
    """Removes the purple-grey ground shadow the sheets draw under standing characters."""
    pixels = np.asarray(image).copy()
    r, g, b = (pixels[..., i].astype(int) for i in range(3))
    shadow = (abs(r - 50) < 16) & (abs(g - 47) < 13) & (abs(b - 65) < 13) & (r >= g - 3)
    shadow[: int(pixels.shape[0] * (1 - band))] = False
    pixels[shadow] = 0
    return Image.fromarray(pixels, "RGBA")


def frame(
    sheet: Image.Image,
    centre: tuple[int, int],
    size: tuple[int, int],
    out: tuple[int, int],
    shadow: bool = False,
) -> Image.Image:
    """Cut a `size` box centred on `centre`, clean its edges and scale it to `out` pixels."""
    (cx, cy), (w, h) = centre, size
    cut = cutout(sheet, (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2))
    if shadow:
        cut = without_shadow(cut)
    cut = cut.resize(out, Image.Resampling.LANCZOS)
    pixels = np.asarray(cut).copy()
    # Hard edges: a sprite pixel is either there or it isn't.
    pixels[..., 3] = np.where(pixels[..., 3] > 140, 255, 0)
    pixels[pixels[..., 3] == 0] = 0
    return inked(Image.fromarray(pixels, "RGBA"))


INK = (26, 16, 32)


def inked(image: Image.Image) -> Image.Image:
    """Redraws the outermost pixel of the sprite in ink.

    Scaling a JPEG cutout leaves a pale, ragged edge; a clean dark line replaces it and matches
    the outline the artwork already has.
    """
    pixels = np.asarray(image).copy()
    solid = pixels[..., 3] > 0
    inner = solid.copy()
    inner[1:] &= solid[:-1]
    inner[:-1] &= solid[1:]
    inner[:, 1:] &= solid[:, :-1]
    inner[:, :-1] &= solid[:, 1:]
    inner[0] = inner[-1] = False
    inner[:, 0] = inner[:, -1] = False
    edge = solid & ~inner
    # Leave the frame's own border alone where the figure is deliberately cropped (waist, table).
    edge[-1] = False
    pixels[edge] = (*INK, 255)
    return Image.fromarray(pixels, "RGBA")


def sheet_of(frames: list[Image.Image], colours: int = 48) -> Image.Image:
    """Frames side by side, reduced to a small palette so the PNG stays tiny."""
    width, height = frames[0].size
    strip = Image.new("RGBA", (width * len(frames), height))
    for index, image in enumerate(frames):
        strip.paste(image, (index * width, 0))
    alpha = strip.getchannel("A")
    reduced = strip.convert("RGB").quantize(colours, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    result = reduced.convert("RGBA")
    result.putalpha(alpha)
    return result
