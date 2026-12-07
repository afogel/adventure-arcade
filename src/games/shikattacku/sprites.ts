// shikattacku: the sprite atlases and the scenery, and how to draw a frame of each.
//
// Built by tools/build_shikattacku.py from art/sheets/40-44 and stored at 4x the world's pixels.
//   deer atlas: 8 columns of 192x160 cells, all facing right, feet 4px above the cell bottom.
//   people atlas: 8 columns of 224x176 cells, him 0-7 then her 8-15.
//   scenery: the forest path, 1376x768.
import { img } from '../engine/draw';
import { DEER_IMG, PPL_IMG, BG_IMG } from './assets.js';

const ATLAS_COLUMNS = 8;
const DEER_CELL_W = 192,
  DEER_CELL_H = 160;
const PERSON_CELL_W = 224,
  PERSON_CELL_H = 176;
export const SCENERY_W = 1376,
  SCENERY_H = 768;

const deerAtlas = img(DEER_IMG);
const peopleAtlas = img(PPL_IMG);
export const scenery = img(BG_IMG);

/** True once an image has decoded (a failed one stays false, so nothing is drawn). */
export function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}

/** Atlas frame numbers for one deer type's poses; walk, eat and charge cycle through a list. */
export interface DeerFrames {
  idle: number;
  idle2: number;
  look: number;
  bow: number;
  bow2?: number;
  walk: number[];
  eat: number[];
  rear: number;
  charge: number[];
  rest: number;
  hand: number;
}

export const DEER_FRAMES: Record<'buck' | 'doe' | 'fawn', DeerFrames> = {
  buck: {
    idle: 0,
    idle2: 1,
    bow: 2,
    walk: [3, 4],
    eat: [5, 6],
    rear: 7,
    charge: [8, 9],
    look: 1,
    rest: 0,
    hand: 31,
  },
  doe: {
    idle: 10,
    idle2: 10,
    look: 11,
    bow: 12,
    bow2: 13,
    walk: [14, 15, 16, 17],
    eat: [18, 19],
    rear: 20,
    charge: [21, 22],
    rest: 23,
    hand: 32,
  },
  fawn: {
    idle: 24,
    idle2: 25,
    look: 25,
    bow: 26,
    walk: [29, 24],
    eat: [27, 28],
    rear: 29,
    charge: [29, 24],
    rest: 30,
    hand: 33,
  },
};

/** Atlas frame numbers for the couple's poses. */
export const PERSON_FRAMES = {
  him: { stand: 0, run: 1, hit: 2, knock: 3, tumble: 4, dizzy: 5, dazed: 6, down: 7 },
  her: { stand: 8, run: 9, hit: 10, knock: 11, tumble: 12, dizzy: 13, dazed: 14, down: 15 },
};

/** Drawing functions bound to `ctx` (in world pixels): figures stand with their feet at (x, y). */
export function spriteArtist(ctx: CanvasRenderingContext2D): {
  drawDeer: (frame: number, x: number, y: number, flip: boolean) => void;
  drawPerson: (frame: number, x: number, y: number, rotation: number) => void;
  drawShadow: (x: number, y: number, halfWidth: number) => void;
} {
  /** A deer frame, 60x50 world px; `flip` turns it to face left. */
  function drawDeer(frame: number, x: number, y: number, flip: boolean): void {
    if (!loaded(deerAtlas)) return;
    const sourceX = (frame % ATLAS_COLUMNS) * DEER_CELL_W,
      sourceY = Math.floor(frame / ATLAS_COLUMNS) * DEER_CELL_H;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (flip) ctx.scale(-1, 1);
    ctx.drawImage(deerAtlas, sourceX, sourceY, DEER_CELL_W, DEER_CELL_H, -30, -49, 60, 50);
    ctx.restore();
  }

  /** A person frame, 70x55 world px, tipped forward by `rotation` radians (a bow). */
  function drawPerson(frame: number, x: number, y: number, rotation: number): void {
    if (!loaded(peopleAtlas)) return;
    const sourceX = (frame % ATLAS_COLUMNS) * PERSON_CELL_W,
      sourceY = Math.floor(frame / ATLAS_COLUMNS) * PERSON_CELL_H;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (rotation !== 0) ctx.rotate(rotation);
    ctx.drawImage(peopleAtlas, sourceX, sourceY, PERSON_CELL_W, PERSON_CELL_H, -35, -54, 70, 55);
    ctx.restore();
  }

  /** The soft ellipse under a figure, `halfWidth` px wide on each side. */
  function drawShadow(x: number, y: number, halfWidth: number): void {
    ctx.fillStyle = 'rgba(10,16,6,.38)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), y + 0.5, halfWidth, halfWidth * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  return { drawDeer, drawPerson, drawShadow };
}
