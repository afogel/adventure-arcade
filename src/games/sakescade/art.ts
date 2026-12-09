// sakescade: the pictures. The barrels, specials and blockers come from one atlas of square
// tiles, cut from the art sheets by tools/build_sakescade.py; the rack, the title banner and the
// cutscene are whole pictures. Nothing is drawn until its image has loaded.
import { img } from '../engine/draw';
import {
  ATLAS_IMG,
  ATLAS_NAMES,
  ATLAS_TILE,
  ATLAS_COLUMNS,
  RACK_IMG,
  BANNER_IMG,
  CUTSCENE_IMG,
  WATER_IMG,
  PROCESSION_IMG,
} from './assets.js';
import type { BlockKind, Special } from './rules';

/** A cell of the board, in world pixels. The atlas tiles are twice that, one per screen pixel. */
export const TILE = 36;

/** Label colours, for sparks: the main colour of each. */
export const LABELS: readonly string[] = [
  '#3f86e0', // water
  '#e8a81e', // rice
  '#d8352a', // crane
  '#3fa04a', // pine
  '#f07fb0', // sakura
  '#8a5ad8', // kiku
];

const atlas = img(ATLAS_IMG);
const rack = img(RACK_IMG);
const names: readonly string[] = ATLAS_NAMES;

function ready(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 0;
}

/** Calls `run` once the atlas can be drawn (at once if it already can). */
export function whenArtReady(run: () => void): void {
  if (ready(atlas)) run();
  else atlas.addEventListener('load', run, { once: true });
}

/** Stamps one tile of the atlas, by name, into a `size` square at x,y. */
export function stamp(
  ctx: CanvasRenderingContext2D,
  name: string,
  x: number,
  y: number,
  size = TILE,
): void {
  const index = names.indexOf(name);
  if (index < 0 || !ready(atlas)) return;
  ctx.drawImage(
    atlas,
    (index % ATLAS_COLUMNS) * ATLAS_TILE,
    Math.floor(index / ATLAS_COLUMNS) * ATLAS_TILE,
    ATLAS_TILE,
    ATLAS_TILE,
    x,
    y,
    size,
    size,
  );
}

/** A tile of the board: a labelled barrel, one of the specials, or the offering barrel. */
export function drawTile(
  ctx: CanvasRenderingContext2D,
  color: number,
  special: Special,
  offering: boolean,
  x: number,
  y: number,
  size = TILE,
): void {
  const c = String(Math.max(0, color));
  if (offering) stamp(ctx, 'offering', x, y, size);
  else if (special === 'mallet') stamp(ctx, 'mallet', x, y, size);
  else if (special === 'masu') stamp(ctx, `masu${c}`, x, y, size);
  else if (special === 'tokkuri') stamp(ctx, `tokkuri${c}`, x, y, size);
  else {
    stamp(ctx, `label${c}`, x, y, size);
    // the bamboo hoops lie the way they will clear
    if (special !== 'none') stamp(ctx, special, x, y, size);
  }
}

export function drawBlock(
  ctx: CanvasRenderingContext2D,
  kind: BlockKind,
  hp: number,
  frame: number,
  x: number,
  y: number,
  size = TILE,
): void {
  if (kind === 'straw') stamp(ctx, hp > 1 ? 'straw2' : 'straw1', x, y, size);
  else stamp(ctx, frame ? 'yeast1' : 'yeast0', x, y, size);
}

/** The floor of a cell with rice husk on it: dark husk over paler bran. */
export function drawHusk(
  ctx: CanvasRenderingContext2D,
  layers: number,
  x: number,
  y: number,
  size = TILE,
): void {
  stamp(ctx, layers > 1 ? 'husk2' : 'husk1', x, y, size);
}

/** The shelter the rack stands in, over the whole world. */
export function drawRackBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  if (!ready(rack)) return false;
  ctx.drawImage(rack, 0, 0, w, h);
  return true;
}

export const BANNER_SRC: string = BANNER_IMG;
/** Ariel and Arielle at the wall: the opening cutscene, and the ending. */
export const CUTSCENE_SRC: string = CUTSCENE_IMG;
/** The other cutscene pages: kids rinsing at the water basin, and the wedding procession. */
export const WATER_SRC: string = WATER_IMG;
export const PROCESSION_SRC: string = PROCESSION_IMG;
