// narumble: the eight people, cut from their sprite sheets by tools/build_narumble.py.
//
// One atlas per fighter, all laid out alike: 6 columns by 7 rows of CELL_W x CELL_H cells, the
// figure facing right with its feet FOOT px above the bottom of its cell and the middle of its
// feet on the cell's centre line.
//   row 1  ready (0, 1), walking (2, 3), jumping (4), guarding (5)
//   row 2  winding up (6), the quick hit (7), the hit in the air (8), flinching (9), flat on
//          the back (10), dizzy (11)
//   row 3  the special (12 on), then the things it makes
//   row 4  the finishing move (18 on), winning (21, 22), a portrait (23)
//   rows 5 to 7  the combo moves (24 on), named in FRAME below
import { img } from '../engine/draw';
import {
  BIB42_IMG,
  BOB_IMG,
  JUNIOR_IMG,
  MONK_IMG,
  OJI_IMG,
  RINGSIDE_IMG,
  ISABELLE_IMG,
  SENBEIMARU_IMG,
  SVETLANA_IMG,
} from './assets.js';

export type SheetId =
  'oji' | 'bib42' | 'junior' | 'bob' | 'svetlana' | 'senbeimaru' | 'monk' | 'isabelle';

const ATLAS: Record<SheetId, HTMLImageElement> = {
  oji: img(OJI_IMG),
  bib42: img(BIB42_IMG),
  junior: img(JUNIOR_IMG),
  bob: img(BOB_IMG),
  svetlana: img(SVETLANA_IMG),
  senbeimaru: img(SENBEIMARU_IMG),
  monk: img(MONK_IMG),
  isabelle: img(ISABELLE_IMG),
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
  /** Rows 5 to 7, from the combo sheets: the second and third hits, the perfect guard, the
   *  counter; the dash (3), the slide, the launcher (2); the guard breaker (3), the dive (2). */
  hit2: 24,
  hit3: 25,
  perfect: 27,
  counter: 28,
  dash: 30,
  slide: 33,
  launch: 34,
  shove: 36,
  dive: 39,
  popped: 41,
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
  /** On Isabelle's sheet: the burst of her ring light. */
  glare: 17,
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

/* ---------- Ariel and Arielle at ringside ---------- */

// Their own atlas: 6 columns by 3 rows of RING_W x RING_H cells, each figure standing on the
// bottom of its cell. Rows 1 and 2 are Ariel and Arielle from the waist up, in the same six
// moods: watching, cheering, wincing, woofing (she laughs), clapping, amazed.
const RINGSIDE = img(RINGSIDE_IMG);
const RING_W = 176,
  RING_H = 156;
/** World pixels per atlas pixel: a little bigger than the fighters, they are the stars. */
const RING_WORLD = 0.34;

export const WATCHING = { watch: 0, cheer: 1, wince: 2, woof: 3, clap: 4, amazed: 5 } as const;

/** One of the two at ringside: `who` 0 is Ariel, 1 Arielle; `bottom` is where the waist sits. */
export function drawWatching(
  ctx: CanvasRenderingContext2D,
  who: 0 | 1,
  mood: number,
  x: number,
  bottom: number,
): void {
  const w = RING_W * RING_WORLD,
    h = RING_H * RING_WORLD;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    RINGSIDE,
    mood * RING_W,
    who * RING_H,
    RING_W,
    RING_H,
    Math.round(x - w / 2),
    Math.round(bottom - h),
    w,
    h,
  );
  ctx.restore();
}
