/** The canvas helpers' arithmetic and defaults (engine/draw.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { clamp, lerp, orDefault, pixelPainter, textPainter } from '../../src/games/engine/draw';

await test('clamp keeps a value between its bounds', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-1, 0, 10), 0);
  assert.equal(clamp(11, 0, 10), 10);
  assert.equal(clamp(0, 0, 10), 0);
  assert.equal(clamp(10, 0, 10), 10);
  assert.equal(clamp(-0.5, -1, 1), -0.5);
});

await test('lerp goes from a to b, and past them outside 0..1', () => {
  assert.equal(lerp(10, 20, 0), 10);
  assert.equal(lerp(10, 20, 1), 20);
  assert.equal(lerp(10, 20, 0.25), 12.5);
  assert.equal(lerp(10, 20, 2), 30);
  assert.equal(lerp(10, 20, -1), 0);
  assert.equal(lerp(4, -4, 0.5), 0);
});

await test('orDefault falls back for undefined, 0 and NaN (like `value || fallback`)', () => {
  assert.equal(orDefault(undefined, 6), 6);
  assert.equal(orDefault(0, 6), 6);
  assert.equal(orDefault(Number.NaN, 6), 6);
  assert.equal(orDefault(3, 6), 3);
  assert.equal(orDefault(-2, 6), -2);
  assert.equal(orDefault(0.001, 6), 0.001);
});

/** A canvas context that writes down what was drawn on it. */
function recorder(): { ctx: CanvasRenderingContext2D; calls: string[]; fonts: string[] } {
  const calls: string[] = [];
  const fonts: string[] = [];
  const fake = {
    fillStyle: '',
    textAlign: '',
    textBaseline: '',
    set font(value: string) {
      fonts.push(value);
    },
    fillRect(x: number, y: number, w: number, h: number): void {
      calls.push(`rect ${this.fillStyle} ${String(x)},${String(y)} ${String(w)}x${String(h)}`);
    },
    fillText(text: string, x: number, y: number): void {
      calls.push(`text ${this.fillStyle} ${this.textAlign} "${text}" ${String(x)},${String(y)}`);
    },
  };
  return { ctx: fake as unknown as CanvasRenderingContext2D, calls, fonts };
}

await test('pixelPainter fills a rectangle, one pixel square unless told otherwise', () => {
  const { ctx, calls } = recorder();
  const px = pixelPainter(ctx);
  px('#f00', 3, 4);
  px('#0f0', 1, 2, 5, 6);
  assert.deepEqual(calls, ['rect #f00 3,4 1x1', 'rect #0f0 1,2 5x6']);
});

await test('pixelPainter draws a width or height of 0 as 1: the quirk the games grew up with', () => {
  const { ctx, calls } = recorder();
  const px = pixelPainter(ctx);
  px('#fff', 0, 0, 0, 3);
  px('#fff', 0, 0, 3, 0);
  assert.deepEqual(calls, ['rect #fff 0,0 1x3', 'rect #fff 0,0 3x1']);
});

await test('textPainter draws a black shadow half a pixel off, then the text', () => {
  const { ctx, calls, fonts } = recorder();
  const txt = textPainter(ctx);
  txt('HI', 10, 20, '#ff0');
  txt('YO', 1, 2, '#0ff', 12, 'center');
  assert.deepEqual(calls, [
    'text #000 left "HI" 10.5,20.5',
    'text #ff0 left "HI" 10,20',
    'text #000 center "YO" 1.5,2.5',
    'text #0ff center "YO" 1,2',
  ]);
  assert.deepEqual(fonts, ['6px "Press Start 2P",monospace', '12px "Press Start 2P",monospace']);
});

await test('textPainter takes a size of 0 as the default size', () => {
  const { ctx, fonts } = recorder();
  textPainter(ctx)('HI', 0, 0, '#fff', 0);
  assert.deepEqual(fonts, ['6px "Press Start 2P",monospace']);
});
