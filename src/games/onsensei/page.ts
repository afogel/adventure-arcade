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

/* ---------- optional art: the secret massage ----------
   There is no art for the massage cutscene yet, so massage-art.ts draws everything as stand-ins.
   Real art can be dropped in later through these optional exports of assets.js (made by
   tools/build_onsensei.py; any that is missing falls back to the stand-in). All are stored at 4x, like the other sheets:
     MASSAGE_PANELS_IMG  2560x688: four finished 160x172 panels side by side (door, bed, massage,
                         card backdrop). When present it replaces the room, the bed and the people;
                         the speech bubbles, effects, card and captions are still drawn over it.
     MASSAGE_ROOM_IMG    640x688: the empty hotel room for the bed and massage shots (160x172), with
                         the bed's mattress at x 38..122, y 58..150 and its pillows at the top.
     LADIES_IMG          a strip of 96x160 frames (24x40 world, feet at the bottom centre):
                         0 lady A standing, 1 A bowing, 2 A kneading (hands up), 3 A kneading
                         (hands down), 4 lady B standing, 5 B bowing, 6 B kneading up,
                         7 B kneading down, 8 B laughing. A stands left of the bed facing right,
                         B right of it facing left.
     COUPLE_SAMUE_IMG    a strip of 320x320 frames (80x80 world, drawn at x 40, y 56 of the panel):
                         the two of them face-down on the bed in samue, heads at the top, him on the
                         left: 0 heads up and confused, 1 blissful, 2 blissful and squashed. */
const OPTIONAL_ART = new Map<string, unknown>(Object.entries(assets));
// An image from an optional export of assets.js, or null when the art pipeline didn't make it.
function optionalImage(name: string): HTMLImageElement | null {
  const source = OPTIONAL_ART.get(name);
  return typeof source === 'string' ? img(source) : null;
}
export const massagePanelsImg = optionalImage('MASSAGE_PANELS_IMG');
export const massageRoomImg = optionalImage('MASSAGE_ROOM_IMG');
export const ladiesImg = optionalImage('LADIES_IMG');
export const coupleImg = optionalImage('COUPLE_SAMUE_IMG');
export function ready(image: HTMLImageElement | null): image is HTMLImageElement {
  return image !== null && loaded(image);
}

/* ---------- optional art: the dumpling ----------
   The dumpling (dumpling.ts) is a procedural stand-in. Real art can drop in later through an
   optional export of assets.js (made by tools/build_onsensei.py; while it is missing, the stand-in shows):
     DUMPLING_IMG  a strip of 96x96 frames (24x24 world, stored at 4x like the other sheets), each
                   standing on the bottom centre of its frame:
                   0 him boiling red, 1 him swelling round, 2 a ball of steam hiding him, 3 the
                   poof, 4 the dumpling, 5 the dumpling breathing out steam (4 and 5 alternate),
                   6 (optional) the dumpling mid-hop, eyes wide, for the top of each hop on the
                   path (without it, frame 4 hops). The squash and stretch is applied in code.
                   Frames 0-3 play in turn across COOK_POOF (or DUMPLE_POOF); the steam clouds and
                   wisps are still drawn over them. In a pool each frame sinks DUMPLING_SINK px and
                   whatever falls below the waterline is hidden, so draw them whole. */
export const dumplingImg = optionalImage('DUMPLING_IMG');
