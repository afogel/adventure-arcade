/**
 * Image loader and sprite drawing helpers for Shokkenki!
 * All pictures come from tools/build_shokkenki.py -> assets.js (zero network requests).
 */
import { img } from '../engine/draw';
import { BANNER_IMG, CABINET_IMG, CAST_IMG, SYMBOLS_IMG } from './assets.js';
import { CAST_INDEX, SYMBOL_MAP, type CastId, type SymbolId } from './config';

export { BANNER_IMG };

const CAST_CELL = 96;
const SYMBOL_CELL = 64;

const cabinetImg = img(CABINET_IMG);
const castImg = img(CAST_IMG);
const symbolsImg = img(SYMBOLS_IMG);

function ready(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 0;
}

export function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  if (ready(cabinetImg)) {
    ctx.drawImage(cabinetImg, 0, 0, w, h);
  } else {
    ctx.fillStyle = '#18101c';
    ctx.fillRect(0, 0, w, h);
  }
}

export function drawCast(
  ctx: CanvasRenderingContext2D,
  id: CastId,
  x: number,
  y: number,
  size: number,
): void {
  if (!ready(castImg)) return;
  const idx = CAST_INDEX[id];
  ctx.drawImage(castImg, idx * CAST_CELL, 0, CAST_CELL, CAST_CELL, x, y, size, size);
}

export function drawSymbol(
  ctx: CanvasRenderingContext2D,
  id: SymbolId,
  x: number,
  y: number,
  size: number,
): void {
  if (!ready(symbolsImg)) return;
  const idx = SYMBOL_MAP[id].spriteIndex;
  ctx.drawImage(symbolsImg, idx * SYMBOL_CELL, 0, SYMBOL_CELL, SYMBOL_CELL, x, y, size, size);
}
