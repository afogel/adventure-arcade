// shikattacku: the things drawn in code rather than cut from the sheets: the stall, the torii, a
// cracker, a heart, the arrow and the speech bubbles.
import { clamp } from '../engine/draw';
import { GROUND_Y, SWEAR, W } from './data';
import type { BubbleBox } from './data';
import { t } from './i18n';
import { ctx, drawText, paint } from './screen';

/** The senbei stall beside its stone at screen x; its stacks are `soldOut` once used. */
export function drawStall(x: number, soldOut: boolean): void {
  const left = Math.round(x) + 6, // beside its stone, so the couple standing on it doesn't cover it
    top = GROUND_Y - 36;
  paint('#000', left - 1, top + 10, 30, 19);
  paint('#7a4a28', left, top + 11, 28, 17);
  paint('#9a6234', left, top + 11, 28, 3); // counter
  for (let stripe = 0; stripe < 7; stripe++)
    paint(stripe % 2 ? '#fff3dc' : '#c8322f', left - 2 + stripe * 4.6, top, 5, 7); // awning
  paint('#000', left - 2, top + 7, 32, 1);
  paint('#5a3418', left + 1, top + 7, 2, 4);
  paint('#5a3418', left + 25, top + 7, 2, 4);
  // senbei stacks, sold out once used
  for (let stack = 0; stack < 4; stack++) {
    paint('#000', left + 3 + stack * 6, top + 14, 5, 4);
    paint(soldOut ? '#7a5a3a' : '#e0a85a', left + 4 + stack * 6, top + 15, 3, 2);
  }
  drawText(t('SENBEI'), left + 14, top + 22, '#ffd257', 3, 'center');
}
/** The torii over the last stone, at screen x. */
export function drawGate(x: number): void {
  const centre = Math.round(x);
  paint('#000', centre - 17, GROUND_Y - 47, 34, 5);
  paint('#c8322f', centre - 16, GROUND_Y - 46, 32, 3);
  paint('#000', centre - 14, GROUND_Y - 40, 28, 3);
  paint('#c8322f', centre - 13, GROUND_Y - 39, 26, 1);
  paint('#000', centre - 12, GROUND_Y - 43, 4, 46);
  paint('#c8322f', centre - 11, GROUND_Y - 43, 2, 45);
  paint('#000', centre + 8, GROUND_Y - 43, 4, 46);
  paint('#c8322f', centre + 9, GROUND_Y - 43, 2, 45);
}
/** Where a bubble with `text` goes: its lines and its box, centred over x with its tail ending at y. */
export function bubbleBox(text: string, x: number, y: number): BubbleBox {
  const angry = text === SWEAR,
    size = 4,
    maxChars = angry ? 12 : 14,
    lines: string[] = [],
    words = t(text),
    // Japanese and Korean copy comes with narrow spaces (see engine/i18n.ts)
    gap = words.includes('\u2005') ? '\u2005' : ' ';
  // word-wrap to maxChars per line
  let currentLine = '';
  words.split(gap).forEach((word) => {
    if ((currentLine + gap + word).trim().length > maxChars) {
      lines.push(currentLine.trim());
      currentLine = word;
    } else currentLine = (currentLine + gap + word).trim();
  });
  if (currentLine) lines.push(currentLine);
  let widestLine = 0;
  lines.forEach((line) => {
    widestLine = Math.max(widestLine, line.length * size);
  });
  const width = widestLine + 6,
    height = lines.length * (size + 2) + 4;
  return {
    lines: lines,
    width: width,
    height: height,
    x: clamp(Math.round(x - width / 2), 2, W - width - 2),
    y: Math.round(y - height - 4),
    tail: y,
  };
}
/** Draws a bubble laid out by bubbleBox, its tail pointing down at x; `angry` ones are red. */
export function drawBubble(x: number, box: BubbleBox, angry: boolean): void {
  const size = 4,
    left = box.x,
    top = box.y,
    width = box.width,
    height = box.height;
  const fill = angry ? '#ffe2dc' : '#fffaf0',
    ink = angry ? '#b0201c' : '#2a1a10';
  paint('#000', left - 1, top - 1, width + 2, height + 2);
  paint(fill, left, top, width, height);
  // the tail (only when the bubble still sits over its deer)
  if (box.tail - (top + height) < 8) {
    const tailX = clamp(Math.round(x), left + 3, left + width - 4);
    paint('#000', tailX - 2, top + height, 5, 1);
    paint(fill, tailX - 1, top + height, 3, 1);
    paint('#000', tailX - 1, top + height + 1, 3, 1);
    paint(fill, tailX, top + height, 1, 2);
    paint('#000', tailX, top + height + 2, 1, 1);
  }
  // plain text, no shadow (so not drawText())
  ctx.font = String(size) + 'px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  box.lines.forEach((line, lineIndex) => {
    ctx.fillText(line, left + 3, top + 3 + lineIndex * (size + 2));
  });
}
/** The bouncing yellow arrow over the deer the coach is talking about (and FEED would feed), tip at (x, y);
    `clock` is the game's seconds since load. */
export function drawArrow(x: number, y: number, clock: number): void {
  const bob = Math.floor(clock * 4) % 2;
  paint('#000', x - 4, y - 6 - bob, 9, 4);
  paint('#000', x - 2, y - 2 - bob, 5, 2);
  paint('#ffd257', x - 3, y - 5 - bob, 7, 2);
  paint('#ffd257', x - 2, y - 3 - bob, 5, 1);
  paint('#ffd257', x - 1, y - 2 - bob, 3, 1);
  paint('#ffd257', x, y - 1 - bob, 1, 1);
}
/** One senbei, centred on (x, y). */
export function drawCracker(x: number, y: number): void {
  paint('#000', x - 2, y - 2, 5, 5);
  paint('#d99a52', x - 1, y - 1, 3, 3);
  paint('#8a5a2a', x, y, 1, 1);
}
/** A heart of the health row with its top left at (x, y); an empty one is dark. */
export function drawHeart(x: number, y: number, full: boolean): void {
  const color = full ? '#e8384a' : '#4a2a2a';
  paint('#000', x, y + 1, 7, 5);
  paint('#000', x + 1, y + 6, 5, 1);
  paint('#000', x + 2, y + 7, 3, 1);
  paint(color, x + 1, y + 1, 2, 2);
  paint(color, x + 4, y + 1, 2, 2);
  paint(color, x + 1, y + 3, 5, 2);
  paint(color, x + 2, y + 5, 3, 1);
}
