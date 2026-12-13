// Kaizoom's canvas: the page's canvas and stage, and the painters that draw on it in world pixels.
import { pixelPainter, prefersReducedMotion, textPainter } from '../engine/draw';
import { byId, canvasById, context2d } from '../engine/dom';
import { SCALE } from './world';

export const canvas = canvasById('game');
export const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
export const stage = byId('stage');

export const reduceMotion = prefersReducedMotion();
export const paintRect = pixelPainter(ctx);
export const paintText = textPainter(ctx);
