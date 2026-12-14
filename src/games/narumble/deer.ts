// narumble: the ten deer, cut from their sprite sheets by tools/build_narumble.py.
//
// One atlas per deer, 6 columns by 5 rows, the deer facing right with its feet FOOT px above the
// bottom of its cell and the middle of its feet on the cell's centre line. Every deer has cells
// of its own size (DEER_CELLS), as a fawn needs far less room than the white stag.
//   rows 1, 2  as the people's (people.ts)
//   row 3      the special (12 on)
//   row 4      cracked up on senbei: gobbling (18), the moment it kicks in (19), the cracked-up
//              stance (20, 21), the cracked-up hit (22), the comedown (23)
//   row 5      the finishing move (24 to 26), winning (27, 28)
import { img } from '../engine/draw';
import * as assets from './assets.js';

export type DeerId =
  | 'kojika'
  | 'mogu'
  | 'twins'
  | 'boroboro'
  | 'kage'
  | 'dokanai'
  | 'gang'
  | 'oyabun'
  | 'karikari'
  | 'hakuroku';

const ATLAS: Record<DeerId, HTMLImageElement> = {
  kojika: img(assets.DEER_KOJIKA_IMG),
  mogu: img(assets.DEER_MOGU_IMG),
  twins: img(assets.DEER_TWINS_IMG),
  boroboro: img(assets.DEER_BOROBORO_IMG),
  kage: img(assets.DEER_KAGE_IMG),
  dokanai: img(assets.DEER_DOKANAI_IMG),
  gang: img(assets.DEER_GANG_IMG),
  oyabun: img(assets.DEER_OYABUN_IMG),
  karikari: img(assets.DEER_KARIKARI_IMG),
  hakuroku: img(assets.DEER_HAKUROKU_IMG),
};
const CELLS: Record<DeerId, readonly number[]> = assets.DEER_CELLS;

const COLUMNS = 6,
  FOOT = 4;
/** World pixels per atlas pixel, as for the people. */
const WORLD = 0.3;

/** How tall each deer stands, in world pixels: keep in step with tools/build_narumble.py. */
export const DEER_TALL: Record<DeerId, number> = {
  kojika: 30,
  mogu: 38,
  twins: 32,
  boroboro: 40,
  kage: 42,
  dokanai: 44,
  gang: 34,
  oyabun: 50,
  karikari: 38,
  hakuroku: 58,
};

export const DEER_FRAME = {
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
  gobble: 18,
  kick: 19,
  cracked: 20,
  crackedHit: 22,
  comedown: 23,
  finish: 24,
  win: 27,
} as const;

/** The frames of each deer's special, in order. The rest of that row is things it makes. */
export const DEER_SPECIAL: Record<DeerId, readonly number[]> = {
  kojika: [12, 13, 14, 15],
  mogu: [12, 13, 14, 15],
  twins: [12, 13, 14, 15],
  boroboro: [12, 13],
  kage: [12, 13, 14, 15],
  dokanai: [12, 13, 14, 15],
  gang: [12, 13, 14, 15],
  oyabun: [12, 13, 14, 15],
  karikari: [12, 13, 13, 15],
  hakuroku: [12, 13, 14],
};

export function isDeer(id: string): id is DeerId {
  return id in ATLAS;
}

/** Draws one frame with the feet at (x, y), facing `face`. */
export function drawDeerFrame(
  ctx: CanvasRenderingContext2D,
  id: DeerId,
  frame: number,
  x: number,
  y: number,
  face: 1 | -1,
): void {
  const [cellW = 0, cellH = 0] = CELLS[id];
  const w = cellW * WORLD,
    h = cellH * WORLD;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y + FOOT * WORLD));
  if (face < 0) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    ATLAS[id],
    (frame % COLUMNS) * cellW,
    Math.floor(frame / COLUMNS) * cellH,
    cellW,
    cellH,
    -w / 2,
    -h,
    w,
    h,
  );
  ctx.restore();
}
