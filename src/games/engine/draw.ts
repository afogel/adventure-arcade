/** Canvas helpers shared by the games. */

/** `value || fallback` for an optional number: 0, NaN and undefined all mean "use the default". */
export function orDefault(value: number | undefined, fallback: number): number {
  return value === undefined || value === 0 || Number.isNaN(value) ? fallback : value;
}

/** An image from a data URI (see the game's generated assets.js). Draw it once `complete`. */
export function img(src: string): HTMLImageElement {
  const i = new Image();
  i.src = src;
  return i;
}

/** `px(colour, x, y, w = 1, h = 1)`: a solid rectangle in world pixels. */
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
 * anchored at its top.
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
