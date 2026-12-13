// Sumimasprint: the canvas and the painters that draw on it.
import { canvasById, context2d } from '../engine/dom';
import { pixelPainter, textPainter } from '../engine/draw';
import { SCALE } from './config';

export const canvas = canvasById('game');
export const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
export const paintRect = pixelPainter(ctx);
export const paintText = textPainter(ctx);
