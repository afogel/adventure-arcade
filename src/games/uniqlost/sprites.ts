// Uniqlost: the sprite sheets and floor pictures (in assets.js), and the frames on them.
import { context2d } from '../engine/dom';
import { img } from '../engine/draw';
import {
  MAN_IMG,
  HER_IMG,
  CROWD_IMG,
  BG0_IMG,
  BG1_IMG,
  BG2_IMG,
  BG3_IMG,
  BG4_IMG,
  BG5_IMG,
} from './assets.js';

/* sprites (built by tools/build_uniqlost.py from art/sheets/): man and her 60x92 frames at 2x: front, step, right,
   left, back, cheer;  crowd 68x80 at the map's own scale: greeter, bargain hunter, cart guy, lost tourist */
export const manImg = img(MAN_IMG);
export const herImg = img(HER_IMG);
export const crowdImg = img(CROWD_IMG);
// a frame of him or her
export const FRAME_WIDTH = 60;
export const FRAME_HEIGHT = 92;
export const FRAME_FRONT = 0;
export const FRAME_STEP = 1;
export const FRAME_RIGHT = 2;
export const FRAME_LEFT = 3;
export const FRAME_BACK = 4;
export const FRAME_CHEER = 5;
// a frame of a shopper
export const CROWD_FRAME_WIDTH = 68;
export const CROWD_FRAME_HEIGHT = 80;
// the store maps' floors, one per map in MAPS order
export const BACKGROUNDS = [BG0_IMG, BG1_IMG, BG2_IMG, BG3_IMG, BG4_IMG, BG5_IMG].map(img);
/* Whether an image is ready to draw (until then the game draws stand-ins). */
export function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}

/* A copy of a sprite sheet washed over with `colour` (deep blue while they can't get his attention), made
   once it has loaded and kept under `key`. */
const tintCache = new Map<string, HTMLCanvasElement>();
export function tinted(image: HTMLImageElement, key: string, colour: string): CanvasImageSource {
  const cached = tintCache.get(key);
  if (cached) return cached;
  if (!loaded(image)) return image;
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const context = context2d(canvas);
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = 'source-atop';
  context.fillStyle = colour;
  context.fillRect(0, 0, canvas.width, canvas.height);
  tintCache.set(key, canvas);
  return canvas;
}
