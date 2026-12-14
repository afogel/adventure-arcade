// narumble: the seven people, cut from their sprite sheets by tools/build_narumble.py.
//
// One atlas per fighter, all laid out alike: 6 columns by 4 rows of CELL_W x CELL_H cells, the
// figure facing right with its feet FOOT px above the bottom of its cell and the middle of its
// feet on the cell's centre line.
//   row 1  ready (0, 1), walking (2, 3), jumping (4), guarding (5)
//   row 2  winding up (6), the quick hit (7), the hit in the air (8), flinching (9), flat on
//          the back (10), dizzy (11)
//   row 3  the special (12 on), then the things it makes
//   row 4  the finishing move (18 on), winning (21, 22), a portrait (23)
import { img } from '../engine/draw';
import {
  BIB42_IMG,
  BOB_IMG,
  JUNIOR_IMG,
  MONK_IMG,
  OJI_IMG,
  SENBEIMARU_IMG,
  SVETLANA_IMG,
} from './assets.js';

export type SheetId = 'oji' | 'bib42' | 'junior' | 'bob' | 'svetlana' | 'senbeimaru' | 'monk';

const ATLAS: Record<SheetId, HTMLImageElement> = {
  oji: img(OJI_IMG),
  bib42: img(BIB42_IMG),
  junior: img(JUNIOR_IMG),
  bob: img(BOB_IMG),
  svetlana: img(SVETLANA_IMG),
  senbeimaru: img(SENBEIMARU_IMG),
  monk: img(MONK_IMG),
};

const COLUMNS = 6;
export const CELL_W = 208,
  CELL_H = 232,
  FOOT = 4;

/** A fighter's whole sheet, for anything that wants to cut its own frames. */
export function atlasOf(sheet: SheetId): HTMLImageElement {
  return ATLAS[sheet];
}
/** World pixels per atlas pixel: a grown-up stands about 47 world pixels tall. */
const WORLD = 0.3;

/** Frame numbers with names. */
export const FRAME = {
  ready: 0,
  walk: 2,
  jump: 4,
  guard: 5,
  windup: 6,
  hit: 7,
  airHit: 8,
  hurt: 9,
  down: 10,
  dizzy: 11,
  special: 12,
  /** On Svetlana's sheet: her husband walking in, and his big bop. */
  borisWalk: 16,
  borisBop: 17,
  finish: 18,
  win: 21,
  portrait: 23,
} as const;

/**
 * Draws one frame with the figure's feet at (x, y) in world pixels, `size` times its usual
 * size, facing left when `face` is -1.
 */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  sheet: SheetId,
  frame: number,
  x: number,
  y: number,
  face: 1 | -1,
  size: number,
): void {
  const atlas = ATLAS[sheet];
  if (!atlas.complete || atlas.naturalWidth < 2) return;
  const wide = CELL_W * WORLD * size,
    tall = CELL_H * WORLD * size;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (face < 0) ctx.scale(-1, 1);
  // the sheets are painted, not blocky: they are drawn smoothed, unlike the pixel-art deer
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    atlas,
    (frame % COLUMNS) * CELL_W,
    Math.floor(frame / COLUMNS) * CELL_H,
    CELL_W,
    CELL_H,
    -wide / 2,
    -tall + FOOT * WORLD * size,
    wide,
    tall,
  );
  ctx.restore();
}

/** How tall a figure of this size stands, in world pixels. */
export function standing(size: number): number {
  return 48 * size;
}
