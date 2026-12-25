// hanoitori: loads the pre-cut 16-bit SNES sprite atlases and helpers to paint cuts, specials, and portraits.
import { img } from '../engine/draw';
import { BACKDROP_IMG, CAST_IMG, COVER_IMG, SPRITES_IMG } from './assets.js';
import type { Special } from './rules';

export const SPRITE_CELL = 72; // 4x2 atlas => 288x144 (each cell is 72x72)
export const CAST_CELL = 96; // 4x1 atlas => 384x96 (each portrait is 96x96)

export const backdropImg = img(BACKDROP_IMG);
export const spritesImg = img(SPRITES_IMG);
export const castImg = img(CAST_IMG);
export const coverUri: string = COVER_IMG;

/**
 * Column/row in SPRITES_IMG (4 cols x 2 rows):
 * Row 0: 0=momo (size 4), 1=tsukune (size 3), 2=negi (size 2), 3=shishito (size 1)
 * Row 1: 0=tare, 1=fan, 2=yuzu, 3=vip
 */
export function cutAtlasCol(size: number): number {
  if (size === 4) return 0;
  if (size === 3) return 1;
  if (size === 2) return 2;
  return 3;
}

export function specialAtlasCol(special: Exclude<Special, 'none'>): number {
  if (special === 'tare') return 0;
  if (special === 'fan') return 1;
  if (special === 'yuzu') return 2;
  return 3;
}

/** Draw sprite cell (col, row) from SPRITES_IMG centered at (cx, cy) with display size (dw, dh). */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  col: number,
  row: number,
  cx: number,
  cy: number,
  dw: number,
  dh: number,
): void {
  if (!spritesImg.complete || spritesImg.naturalWidth === 0) return;
  ctx.drawImage(
    spritesImg,
    col * SPRITE_CELL,
    row * SPRITE_CELL,
    SPRITE_CELL,
    SPRITE_CELL,
    cx - dw / 2,
    cy - dh / 2,
    dw,
    dh,
  );
}

/** Portrait indices in CAST_IMG (4x1): 0=ariel, 1=arielle, 2=couple, 3=chef. */
export type CastKey = 'ariel' | 'arielle' | 'couple' | 'chef';

export function castIndex(who: CastKey): number {
  if (who === 'ariel') return 0;
  if (who === 'arielle') return 1;
  if (who === 'couple') return 2;
  return 3;
}

/** Draws a cast portrait into destination rectangle (x, y, w, h). */
export function drawCast(
  ctx: CanvasRenderingContext2D,
  who: CastKey,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (!castImg.complete || castImg.naturalWidth === 0) return;
  const col = castIndex(who);
  ctx.drawImage(castImg, col * CAST_CELL, 0, CAST_CELL, CAST_CELL, x, y, w, h);
}

/** Returns a PNG data URL of a single sprite cell (used for the title screen legend icons). */
export function spriteIconUri(col: number, row: number): string {
  if (!spritesImg.complete || spritesImg.naturalWidth === 0) return '';
  const c = document.createElement('canvas');
  c.width = SPRITE_CELL;
  c.height = SPRITE_CELL;
  const g = c.getContext('2d');
  if (!g) return '';
  g.drawImage(
    spritesImg,
    col * SPRITE_CELL,
    row * SPRITE_CELL,
    SPRITE_CELL,
    SPRITE_CELL,
    0,
    0,
    SPRITE_CELL,
    SPRITE_CELL,
  );
  return c.toDataURL('image/png');
}

/** Returns a PNG data URL of a single cast portrait (used in stage story cards). */
export function castIconUri(who: CastKey): string {
  if (!castImg.complete || castImg.naturalWidth === 0) return '';
  const c = document.createElement('canvas');
  c.width = CAST_CELL;
  c.height = CAST_CELL;
  const g = c.getContext('2d');
  if (!g) return '';
  const col = castIndex(who);
  g.drawImage(castImg, col * CAST_CELL, 0, CAST_CELL, CAST_CELL, 0, 0, CAST_CELL, CAST_CELL);
  return c.toDataURL('image/png');
}
