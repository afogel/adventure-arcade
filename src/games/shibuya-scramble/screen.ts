// Shibuya Scramble: the canvas, the painters that draw on it, and the sizes things are drawn at.
import { canvasById, context2d } from '../engine/dom';
import { pixelPainter } from '../engine/draw';
import { SCALE } from './config';
import { PED_FRAME_H, PED_FRAME_W } from './sprites';
import { game } from './state';

export const canvas = canvasById('game');
export const ctx = context2d(canvas);
// 160x240 pixel world at 4x; she draws at half size and the crowd at 3/4, still on whole device pixels
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
/** paint(colour, x, y, width = 1, height = 1): a filled rectangle in world pixels. */
export const paint = pixelPainter(ctx);

export const FONT = '8px "Press Start 2P",monospace';
export const HER_H = 40;
export const HIM_W = 34;
export const HIM_H = 36;
export const PED_W = PED_FRAME_W / SCALE; // a walker on screen, in world pixels
export const PED_H = PED_FRAME_H / SCALE;
export const SHADE = 'rgba(13,10,26,.45)'; // the dim outside the viewfinder

/** Text with a one-pixel drop shadow, on the alphabetic baseline (the HUD's txt is top-anchored). */
export function shadowText(text: string, x: number, y: number, color: string): void {
  ctx.fillStyle = '#000';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** On/off blinker: 1 for every other 1/rate of a second, else 0. */
export function blink(rate: number): number {
  return Math.floor(game.time * rate) % 2;
}

/** The blinker as a yes/no: true while blink(rate) is on. */
export function blinkOn(rate: number): boolean {
  return blink(rate) !== 0;
}
