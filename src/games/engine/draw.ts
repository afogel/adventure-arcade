/** Canvas helpers shared by the games. */

/**
 * `value || fallback` for an optional number: 0, NaN and undefined all mean "use the default".
 *
 * Mind the 0: `orDefault(0, 6)` is 6. That is on purpose. The first games were written in
 * JavaScript with `size || 6` everywhere, and they lean on it (a length of 0 that must not be
 * divided by, a bar that is never thinner than a pixel), so this keeps that meaning. When 0 is a
 * real value that must stay 0, write `value ?? fallback` instead.
 */
export function orDefault(value: number | undefined, fallback: number): number {
  return value === undefined || value === 0 || Number.isNaN(value) ? fallback : value;
}

/** An image from a data URI (see the game's generated assets.js). Draw it once `complete`. */
export function img(src: string): HTMLImageElement {
  const i = new Image();
  i.src = src;
  return i;
}

/**
 * `px(colour, x, y, w = 1, h = 1)`: a solid rectangle in world pixels.
 *
 * A width or height of 0 also counts as 1 (see `orDefault`), so `px(c, x, y, 0, 3)` draws a
 * column one pixel wide rather than nothing. Games draw their meters and bars with widths they
 * work out, and what they look like when empty depends on this: changing it changes the pixels
 * of sakescade, kaiten-chomp and onsensei (their replay tests say so). To draw nothing for an
 * empty bar, don't call `px` for it.
 */
export function pixelPainter(
  ctx: CanvasRenderingContext2D,
): (c: string, x: number, y: number, w?: number, h?: number) => void {
  return (c, x, y, w, h) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, orDefault(w, 1), orDefault(h, 1));
  };
}

/**
 * `txt(text, x, y, colour, size = 6, align = 'left')`: Press Start 2P with a one-pixel shadow,
 * anchored at its top. A size of 0 also counts as 6 (see `orDefault`).
 */
export function textPainter(
  ctx: CanvasRenderingContext2D,
): (s: string, x: number, y: number, c: string, size?: number, align?: CanvasTextAlign) => void {
  return (s, x, y, c, size, align) => {
    ctx.font = `${String(orDefault(size, 6))}px "Press Start 2P",monospace`;
    ctx.textAlign = align ?? 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#000';
    ctx.fillText(s, x + 0.5, y + 0.5);
    ctx.fillStyle = c;
    ctx.fillText(s, x, y);
  };
}

export function clamp(v: number, a: number, b: number): number {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** True when the player asked the system for less motion. */
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion:reduce)').matches;
}
