/** The page Onsensei runs on: its canvas, its elements and the art. */
import { canvasById, context2d, byId } from '../engine/dom';
import { PIXEL_SCALE } from './data';
import { prefersReducedMotion, pixelPainter, textPainter, img } from '../engine/draw';
import {
  BG_IMG,
  WALK_IMG,
  HEAD_IMG,
  PORTRAIT_IMG,
  GUEST_IMG,
  PROP_IMG,
  CHEER_IMG,
} from './assets.js';
import * as assets from './assets.js';

export const canvas = canvasById('game');
export const ctx = context2d(canvas);
ctx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // sprites are stored at 4x so they keep their detail
export const stage = byId('stage');
export const elScore = byId('score');
export const elSoak = byId('soak');
export const elTitle = byId('title');
export const elOver = byId('over');
export const reduceMotion = prefersReducedMotion();
export const px = pixelPainter(ctx);
export const txt = textPainter(ctx);

/* ---------- sprites ----------
   All sheets are stored at 4x (the canvas's real resolution) and built by tools/build_onsensei.py from art/sheets/.
   bg 160x172 scene;  walk 18x26: right, bucket, wave, back, front+towel;  head 16x14 (cut at the waterline):
   relaxed, towel, chilly, frozen, hot, overheated;  portrait 56x56: relaxed, towel, bucket, pruny, sake, chilly,
   cold, frozen, hot, overheated;  guest 12x12 heads;  prop 16x12: bucket, tray, sake, towel, ladle;  cheer 40x40 */
// An image the art pipeline did not produce is a 1x1 placeholder: draw a fallback shape instead.
export function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}
export const bgImg = img(BG_IMG);
export const walkImg = img(WALK_IMG);
export const headImg = img(HEAD_IMG);
export const portraitImg = img(PORTRAIT_IMG);
export const guestImg = img(GUEST_IMG);
export const propImg = img(PROP_IMG);
export const cheerImg = img(CHEER_IMG);

/* ---------- optional art: loaded if exported from assets.js ---------- */
const OPTIONAL_ART = new Map<string, unknown>(Object.entries(assets));
// An image from an optional export of assets.js, or null when the art pipeline didn't make it.
function optionalImage(name: string): HTMLImageElement | null {
  const source = OPTIONAL_ART.get(name);
  return typeof source === 'string' ? img(source) : null;
}
export function ready(image: HTMLImageElement | null): image is HTMLImageElement {
  return image !== null && loaded(image);
}

// Secret massage cutscene & steamed dumpling (generated in Flow)
export const massagePanelsImg = optionalImage('MASSAGE_PANELS_IMG');
export const massageRoomImg = optionalImage('MASSAGE_ROOM_IMG');
export const ladiesImg = optionalImage('LADIES_IMG');
export const coupleImg = optionalImage('COUPLE_SAMUE_IMG');
export const dumplingImg = optionalImage('DUMPLING_IMG');

// Her complete sprite set (extracted from existing repo sheets)
export const walkHerImg = optionalImage('WALK_HER_IMG');
export const headHerImg = optionalImage('HEAD_HER_IMG');
export const portraitHerImg = optionalImage('PORTRAIT_HER_IMG');
export const cheerHerImg = optionalImage('CHEER_HER_IMG');
export const milkHimImg = optionalImage('MILK_HIM_IMG');
export const milkHerImg = optionalImage('MILK_HER_IMG');

// Pixel-aligned time-of-day and weather backdrop variants
export const bgDuskImg = optionalImage('BG_DUSK_IMG');
export const bgNightImg = optionalImage('BG_NIGHT_IMG');
export const bgSnowImg = optionalImage('BG_SNOW_IMG');

// Cast & props (generated in Flow)
export const monkeyImg = optionalImage('MONKEY_IMG');
export const attendantImg = optionalImage('ATTENDANT_IMG');
export const sakuraBranchImg = optionalImage('SAKURA_BRANCH_IMG');
export const extrasImg = optionalImage('EXTRAS_IMG');
