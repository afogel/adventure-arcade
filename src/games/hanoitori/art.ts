// hanoitori: 16-bit SNES sprite atlas, cast portraits, and widescreen counter backdrop helpers.
import { img } from '../engine/draw';
import { BACKDROP_IMG, CAST_IMG, COVER_IMG, SPRITES_IMG } from './assets.js';
import type { CutId } from './config';

export const SPRITE_CELL = 72; // 4x3 atlas => 288x216 (each cell is 72x72)
export const CAST_CELL = 96; // 4x1 atlas => 384x96 (each portrait is 96x96)

export const backdropImg = img(BACKDROP_IMG);
export const spritesImg = img(SPRITES_IMG);
export const castImg = img(CAST_IMG);
export const coverUri: string = COVER_IMG;

/**
 * Atlas layout (4 cols x 3 rows):
 * Row 0: 0=momo, 1=tsukune, 2=negi, 3=shishito
 * Row 1: 0=tare brush, 1=bamboo uchiwa fan, 2=yuzu, 3=vip egg
 * Row 2: 0=kawa (skin), 1=hatsu (heart), 2=tebasaki (wing), 3=ceramic tare pot
 */
export function cutAtlasPos(cut: CutId): readonly [number, number] {
  if (cut === 'momo') return [0, 0];
  if (cut === 'tsukune') return [1, 0];
  if (cut === 'shishito') return [3, 0];
  if (cut === 'kawa') return [0, 2];
  if (cut === 'hatsu') return [1, 2];
  return [2, 2]; // tebasaki
}

export const ICON_POS = {
  negi: [2, 0] as const,
  tareBrush: [0, 1] as const,
  fan: [1, 1] as const,
  yuzu: [2, 1] as const,
  egg: [3, 1] as const,
  tarePot: [3, 2] as const,
};

/** Draws sprite cell (col, row) centered at (cx, cy) with display dimensions (dw, dh). */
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

/** Draws a yakitori cut icon centered at (cx, cy). */
export function drawCut(
  ctx: CanvasRenderingContext2D,
  cut: CutId,
  cx: number,
  cy: number,
  dw: number,
  dh: number,
): void {
  const [col, row] = cutAtlasPos(cut);
  drawSprite(ctx, col, row, cx, cy, dw, dh);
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

/** Returns a PNG data URL of a single sprite cell (used for title screen legend icons). */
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
