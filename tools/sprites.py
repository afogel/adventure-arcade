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


def sheet_backdrop(sheet: Image.Image, strip: int = 24) -> np.ndarray:
    """The backdrop colours of a sheet, read from an empty strip along its top edge.

    For sheets where one colour of the artwork (a navy jumper drawn eleven times, a flock of
    crows) covers enough of the sheet for backdrop_colours() to mistake it for the backdrop.
    """
    return backdrop_colours(np.asarray(sheet.convert("RGB"))[:strip])


def cutout(
    sheet: Image.Image,
    box: tuple[int, int, int, int],
    tolerance: int = 15,
    colours: np.ndarray | None = None,
    lines: int = 0,
) -> Image.Image:
    """The region `box` of the sheet with its backdrop made transparent.

    `colours` overrides the backdrop colours found by backdrop_colours(), for sheets where a
    colour of the artwork itself (pool water) covers enough of the sheet to be mistaken for it.
    `lines` (the grid's line width, roughly) keeps clothes drawn in the grid lines' grey: only
    thin runs of the darker backdrop colours count as backdrop, so a grey blouse or a grey coat
    stays solid instead of turning see-through.
    """
    full = np.asarray(sheet.convert("RGB"))
    left, top, right, bottom = box
    rgb = full[top:bottom, left:right]
    colours = backdrop_colours(full) if colours is None else np.asarray(colours, int)
    distance = np.abs(rgb[:, :, None, :].astype(int) - colours[None, None]).max(axis=-1)
    candidate = distance.min(axis=-1) < tolerance
    if lines:
        light = colours.mean(axis=-1) > colours.mean()
        near_light = distance[..., light].min(axis=-1) < tolerance
        thick = opened(candidate & ~near_light, lines)
        candidate &= ~thick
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
    outside = ~opened(~outside)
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


def grown(mask: np.ndarray) -> np.ndarray:
    result = mask.copy()
    result[1:] |= mask[:-1]
    result[:-1] |= mask[1:]
    result[:, 1:] |= mask[:, :-1]
    result[:, :-1] |= mask[:, 1:]
    return result


def opened(solid: np.ndarray, reach: int = 2) -> np.ndarray:
    """Removes anything thinner than a drawn pixel, such as leftover grid lines.

    The art's own "pixels" are about five image pixels wide, so shrinking the figure by two and
    growing it back keeps every real detail and drops hairlines.
    """
    core = solid
    for _ in range(reach):
        core = ~grown(~core)
    for _ in range(reach):
        core = grown(core)
    return core & solid


def enclosed(mask: np.ndarray, smallest: int = 220) -> np.ndarray:
    """Patches of backdrop the edge fill can't reach, like the gap between two legs.

    Only big patches count: small pale areas inside a figure (the whites of the eyes, a shirt
    hem) are part of the drawing and must stay solid.
    """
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


def despeckled(image: Image.Image, smallest: int = 60) -> Image.Image:
    """Drops stray crumbs: opaque islands too small to be a deliberate part of the drawing."""
    pixels = np.asarray(image).copy()
    crumbs = (pixels[..., 3] > 0) & ~enclosed(pixels[..., 3] > 0, smallest)
    pixels[crumbs] = 0
    return Image.fromarray(pixels, "RGBA")


def largest(image: Image.Image, share: float) -> Image.Image:
    """Drops opaque islands smaller than `share` of the biggest one: marks floating by the figure."""
    pixels = np.asarray(image).copy()
    solid = pixels[..., 3] > 0
    low, high = 1, int(solid.sum()) + 1
    while high - low > 1:
        middle = (low + high) // 2
        low, high = (middle, high) if enclosed(solid, middle).any() else (low, middle)
    pixels[~enclosed(solid, max(1, int(low * share)))] = 0
    return Image.fromarray(pixels, "RGBA")


def frame(
    sheet: Image.Image,
    centre: tuple[int, int],
    size: tuple[int, int],
    out: tuple[int, int],
    solo: float = 0,
    tolerance: int = 15,
    colours: np.ndarray | None = None,
    lines: int = 0,
) -> Image.Image:
    """Cut a `size` box centred on `centre`, clean its edges and scale it to `out` pixels.

    `solo` drops detached marks (sparkles, "!") smaller than that share of the figure itself.
    `colours` and `lines` are passed on to cutout() (see sheet_backdrop()).
    """
    (cx, cy), (w, h) = centre, size
    box = (cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2)
    cut = despeckled(cutout(sheet, box, tolerance, colours, lines))
    if solo:
        cut = largest(cut, solo)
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


def regions(mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Labels the 4-connected patches of `mask` (1, 2, ...) and returns them with their sizes."""
    labels = np.zeros(mask.shape, int)
    sizes = [0]
    height, width = mask.shape
    for start in zip(*np.nonzero(mask)):
        if labels[start]:
            continue
        label = len(sizes)
        labels[start] = label
        queue, count = deque([start]), 0
        while queue:
            y, x = queue.popleft()
            count += 1
            for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= ny < height and 0 <= nx < width and mask[ny, nx] and not labels[ny, nx]:
                    labels[ny, nx] = label
                    queue.append((ny, nx))
        sizes.append(count)
    return labels, np.array(sizes)


def reached(seed: np.ndarray, through: np.ndarray) -> np.ndarray:
    """`seed` grown through every 4-connected pixel of `through` it can reach."""
    result = seed.copy()
    queue = deque(zip(*np.nonzero(seed)))
    height, width = seed.shape
    while queue:
        y, x = queue.popleft()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < height and 0 <= nx < width and through[ny, nx] and not result[ny, nx]:
                result[ny, nx] = True
                queue.append((ny, nx))
    return result


def data_uri(image: Image.Image, kind: str = "PNG", quality: int = 80) -> str:
    """The image as a data: URI, PNG (optimised) or JPEG (progressive, at `quality`)."""
    import base64
    import io

    buffer = io.BytesIO()
    if kind == "JPEG":
        image.convert("RGB").save(buffer, "JPEG", quality=quality, optimize=True, progressive=True)
        return "data:image/jpeg;base64," + base64.b64encode(buffer.getvalue()).decode()
    image.save(buffer, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def write_assets(path, assets: dict, script: str) -> int:
    """Writes a game's generated assets.js: one `export const NAME = '...';` per entry.

    Values are data: URI strings, or any JSON-serialisable value (written as JSON).
    `script` names the tool that made it, for the header. Returns the file's size in bytes.
    """
    import json
    from pathlib import Path

    lines = [f"// Generated by {script} from art/sheets. Do not edit by hand.\n"]
    for name, value in assets.items():
        literal = f"'{value}'" if isinstance(value, str) else json.dumps(value, separators=(",", ":"))
        lines.append(f"export const {name} =\n  {literal};\n")
    text = "".join(lines)
    Path(path).write_text(text)
    return len(text.encode())
