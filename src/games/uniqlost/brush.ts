// Uniqlost: small things drawn on the floor in many places: a shadow, words, a speech bubble.
import { clamp } from '../engine/draw';
import { game } from './state';
import { ctx, FONT } from './page';

/* A soft shadow on the floor under someone, in world pixels. */
export function shadow(x: number, y: number, width: number): void {
  ctx.fillStyle = 'rgba(30,15,10,.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, width, width * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
}
/* Text on the floor, outlined in ink so it reads on any tile; centred on (x, y) unless `align` says. */
export function worldText(
  text: string,
  x: number,
  y: number,
  colour: string,
  size: number,
  align?: CanvasTextAlign,
): void {
  ctx.font = `${String(size)}px ${FONT}`;
  ctx.textAlign = align ?? 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(2.5, size * 0.4);
  ctx.strokeStyle = '#1a1020';
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
/* A speech bubble pointing down at (x, y), kept on screen sideways. */
export function bubble(text: string, x: number, y: number, colour?: string): void {
  ctx.font = `8px ${FONT}`;
  const width = ctx.measureText(text).width + 12;
  const left = clamp(
    x - width / 2,
    game.camX + 4,
    game.camX + game.viewWidth / game.scale - width - 4,
  );
  const top = y - 22;
  ctx.fillStyle = '#1a1020';
  ctx.fillRect(left - 2, top - 2, width + 4, 20);
  ctx.fillStyle = '#fff6e6';
  ctx.fillRect(left, top, width, 16);
  ctx.fillStyle = '#fff6e6';
  ctx.beginPath();
  ctx.moveTo(x - 4, top + 16);
  ctx.lineTo(x + 4, top + 16);
  ctx.lineTo(x, top + 22);
  ctx.fill();
  ctx.fillStyle = colour ?? '#1a1020';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 6, top + 8.5);
}
