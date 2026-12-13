/** Drawing helpers the render modules share: sprites, tints, ellipses, ripples, small text. */
import { context2d } from '../engine/dom';
import { clamp } from '../engine/draw';
import { SCENE_PX_WIDTH, SCENE_PX_HEIGHT, WORLD_WIDTH, SCENE_HEIGHT } from './data';
import type { EventType } from './data';
import { ctx, reduceMotion, px } from './page';
import { game } from './state';

// A solid colour copy of one frame of a sprite sheet (frames frameWidth x frameHeight, stored
// size), laid over a character at low alpha to tint him. One cache per sheet, keyed by frame and colour.
export function frameTint(
  sheet: HTMLImageElement,
  cache: Map<string, HTMLCanvasElement>,
  frame: number,
  frameWidth: number,
  frameHeight: number,
  colour: string,
): HTMLCanvasElement {
  const key = String(frame) + colour;
  const cached = cache.get(key);
  if (cached) return cached;
  const tintCanvas = document.createElement('canvas');
  tintCanvas.width = frameWidth;
  tintCanvas.height = frameHeight;
  const tintContext = context2d(tintCanvas);
  tintContext.drawImage(
    sheet,
    frame * frameWidth,
    0,
    frameWidth,
    frameHeight,
    0,
    0,
    frameWidth,
    frameHeight,
  );
  tintContext.globalCompositeOperation = 'source-atop';
  tintContext.fillStyle = colour;
  tintContext.fillRect(0, 0, frameWidth, frameHeight);
  cache.set(key, tintCanvas);
  return tintCanvas;
}
export const headTints = new Map<string, HTMLCanvasElement>();
export const walkTints = new Map<string, HTMLCanvasElement>();
// Draws a procedural sprite. centreX: its centre, bottom: the bottom row of the fill (feet / waterline).
export function drawSprite(
  sprite: HTMLCanvasElement,
  centreX: number,
  bottom: number,
  flip = false,
): void {
  const width = sprite.width / 4;
  const height = sprite.height / 4;
  const x = Math.round(centreX * 4) / 4;
  const y = Math.round(bottom * 4) / 4;
  if (flip) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(sprite, -width / 2, y - height + 2, width, height);
    ctx.restore();
  } else ctx.drawImage(sprite, x - width / 2, y - height + 2, width, height);
}

export function fillEllipse(
  colour: string,
  x: number,
  y: number,
  radiusX: number,
  radiusY: number,
): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
}
// The soft shadow under someone standing at (x, y).
export function shadow(x: number, y: number, radiusX: number, radiusY: number): void {
  fillEllipse('rgba(20,30,20,.35)', x, y, radiusX, radiusY);
}
// A whole-scene layer stored at 4x (the background, a mask or one of its tints).
export function drawLayer(layer: CanvasImageSource): void {
  ctx.drawImage(layer, 0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT, 0, 0, WORLD_WIDTH, SCENE_HEIGHT);
}
// Rings spreading on the water round (x, y): the back half, or the front half drawn over him.
export function ripple(x: number, y: number, radiusX: number, front: boolean): void {
  const radiusY = radiusX * 0.28;
  const phase = reduceMotion ? 0 : (game.now * 0.8) % 1;
  ctx.lineWidth = 0.5;
  for (let ring = 0; ring < 2; ring++) {
    const spread = (phase + ring * 0.5) % 1;
    const ringRadius = radiusX + spread * 4;
    ctx.strokeStyle = 'rgba(240,255,255,' + (0.75 * (1 - spread)).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      ringRadius,
      ringRadius * 0.3,
      0,
      front ? 0 : Math.PI,
      front ? Math.PI : Math.PI * 2,
    );
    ctx.stroke();
  }
  if (front) {
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX - 1.5, radiusY, 0, 0, Math.PI);
    ctx.stroke();
  }
}
// The 4px label font (no shadow).
export function smallFont(align: CanvasTextAlign): void {
  ctx.font = '4px "Press Start 2P",monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
}
// A procedural sprite `scale` world pixels per cell, its fill's bottom row on `bottom`.
export function drawSpriteScaled(
  sprite: HTMLCanvasElement,
  centreX: number,
  bottom: number,
  scale: number,
): void {
  const width = (sprite.width / 4) * scale;
  const height = (sprite.height / 4) * scale;
  ctx.drawImage(sprite, Math.round(centreX - width / 2), bottom - height + scale, width, height);
}
// Ease in and out, 0..1.
export function ease(progress: number): number {
  const clamped = clamp(progress, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
}
// The forecast chip's 9x9 icon for an event type.
export function eventIcon(type: EventType, x: number, y: number): void {
  if (type === 'snow') {
    px('#fff', x + 4, y, 1, 9);
    px('#fff', x, y + 4, 9, 1);
    px('#fff', x + 1, y + 1, 1, 1);
    px('#fff', x + 7, y + 1, 1, 1);
    px('#fff', x + 1, y + 7, 1, 1);
    px('#fff', x + 7, y + 7, 1, 1);
    px('#fff', x + 2, y + 2, 1, 1);
    px('#fff', x + 6, y + 2, 1, 1);
    px('#fff', x + 2, y + 6, 1, 1);
    px('#fff', x + 6, y + 6, 1, 1);
  } else if (type === 'sun') {
    px('#ffd84a', x + 2, y + 2, 5, 5);
    px('#ffd84a', x + 3, y + 1, 3, 7);
    px('#ffd84a', x + 1, y + 3, 7, 3);
    px('#ff9a2a', x + 4, y, 1, 1);
    px('#ff9a2a', x + 4, y + 8, 1, 1);
    px('#ff9a2a', x, y + 4, 1, 1);
    px('#ff9a2a', x + 8, y + 4, 1, 1);
  } else if (type === 'surge') {
    px('#ff5a2a', x + 2, y + 3, 5, 6);
    px('#ff5a2a', x + 3, y + 1, 3, 2);
    px('#ffd84a', x + 3, y + 5, 3, 4);
    px('#ff9a2a', x + 1, y + 5, 1, 3);
    px('#ff9a2a', x + 7, y + 5, 1, 3);
    px('#ff5a2a', x + 5, y, 1, 1);
  } else {
    px('#ffd84a', x, y + 1, 9, 6);
    px('#9fd8ff', x + 1, y + 2, 2, 2);
    px('#9fd8ff', x + 4, y + 2, 2, 2);
    px('#9fd8ff', x + 7, y + 2, 1, 2);
    px('#1a1020', x + 1, y + 7, 2, 2);
    px('#1a1020', x + 6, y + 7, 2, 2);
  }
}
// Text with no shadow, for coloured fills.
export function flatText(text: string, x: number, y: number, colour: string, size: number): void {
  ctx.font = `${String(size)}px "Press Start 2P",monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
