// Kappaslashi's canvas: the page's canvas and stage, and the painter that writes on it.
import { prefersReducedMotion, textPainter } from '../engine/draw';
import { byId, canvasById, context2d } from '../engine/dom';
import { SCALE } from './world';

export const canvas = canvasById('game');
export const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
export const stage = byId('stage');
export const txt = textPainter(ctx);
export const reduceMotion = prefersReducedMotion();
