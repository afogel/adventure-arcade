// shikattacku: the canvas and the painters that draw on it.
import { canvasById, context2d } from '../engine/dom';
import { pixelPainter, textPainter } from '../engine/draw';
import { SCALE } from './data';
import { spriteArtist } from './sprites';

export const canvas = canvasById('game');
export const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x; sprites are stored at 4x
export const paint = pixelPainter(ctx);
export const drawText = textPainter(ctx);
export const { drawDeer, drawPerson, drawShadow } = spriteArtist(ctx);
