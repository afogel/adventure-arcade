// shikattacku: the things drawn in code rather than cut from the sheets: the landmarks along the
// route, the marathon runners, the incense burner, the clothes, a senbei, the arrow and the
// speech bubbles.
import { clamp } from '../engine/draw';
import { SWEAR, W } from './data';
import type { BubbleBox } from './data';
import { t } from './i18n';
import { ctx, drawText, paint } from './screen';

/** Nara Station's front at screen x, its base on y. */
export function drawStation(x: number, y: number): void {
  const left = Math.round(x) - 40;
  paint('#000', left - 1, y - 37, 82, 38);
  paint('#d8d0c0', left, y - 36, 80, 36);
  paint('#8a8478', left - 3, y - 40, 86, 5); // roof
  paint('#3a5a6a', left + 6, y - 24, 68, 14); // glass front
  for (let pane = 0; pane < 7; pane++) paint('#8ab8cc', left + 8 + pane * 10, y - 22, 6, 4);
  paint('#2a3a44', left + 34, y - 10, 12, 10); // doors
  drawText(t('NARA STATION'), x, y - 33, '#fff3dc', 4, 'center');
}

/** The great south gate, Nandaimon, its foot at (x, y): two tiled roofs on red-brown posts. */
export function drawNandaimon(x: number, y: number): void {
  const centre = Math.round(x);
  for (const post of [-26, -9, 7, 24]) {
    paint('#000', centre + post - 1, y - 24, 5, 30);
    paint('#8a3a22', centre + post, y - 24, 3, 30);
  }
  paint('#000', centre - 30, y - 26, 61, 4);
  paint('#a8502e', centre - 29, y - 25, 59, 2);
  // the lower roof, then the upper one
  paint('#000', centre - 40, y - 31, 81, 6);
  paint('#3a3a40', centre - 39, y - 30, 79, 4);
  paint('#000', centre - 30, y - 36, 61, 6);
  paint('#5a3a2a', centre - 29, y - 35, 59, 4);
  paint('#000', centre - 38, y - 42, 77, 7);
  paint('#3a3a40', centre - 37, y - 41, 75, 5);
  paint('#4a4a52', centre - 33, y - 45, 67, 3);
  drawText(t('NANDAIMON'), x, y - 21, '#fff3dc', 4, 'center');
}

/** Todaiji's Daibutsuden, the great hall, centred on x with its base on y. */
export function drawDaibutsuden(x: number, y: number): void {
  const centre = Math.round(x);
  paint('#000', centre - 52, y - 18, 105, 18);
  paint('#e8dcc4', centre - 51, y - 17, 103, 17);
  for (let post = -48; post <= 48; post += 12) paint('#8a3a22', centre + post, y - 17, 2, 17);
  paint('#2a2a30', centre - 10, y - 12, 20, 12); // the great door
  paint('#e8c060', centre - 4, y - 16, 8, 3); // the window the Buddha looks out of
  // lower roof
  paint('#000', centre - 60, y - 24, 121, 7);
  paint('#3a3a40', centre - 59, y - 23, 119, 5);
  paint('#e8dcc4', centre - 44, y - 30, 89, 6);
  // upper roof, with its golden shibi at the ends
  paint('#000', centre - 54, y - 37, 109, 8);
  paint('#3a3a40', centre - 53, y - 36, 107, 6);
  paint('#4a4a52', centre - 46, y - 40, 93, 4);
  paint('#000', centre - 47, y - 45, 5, 6);
  paint('#e8b830', centre - 46, y - 44, 3, 4);
  paint('#000', centre + 43, y - 45, 5, 6);
  paint('#e8b830', centre + 44, y - 44, 3, 4);
  drawText(t('TODAIJI'), x, y - 29, '#8a3a22', 4, 'center');
}

/** The big bronze incense burner in front of the hall, its foot at (x, y). */
export function drawBurner(x: number, y: number): void {
  const centre = Math.round(x);
  paint('#000', centre - 9, y - 4, 19, 5);
  paint('#4a5a4a', centre - 8, y - 3, 17, 3); // stone base
  paint('#000', centre - 7, y - 15, 15, 12);
  paint('#5a6a52', centre - 6, y - 14, 13, 10); // the bowl
  paint('#7a8a6a', centre - 6, y - 14, 13, 2);
  paint('#000', centre - 5, y - 22, 11, 8);
  paint('#5a6a52', centre - 4, y - 21, 9, 6); // the little roof
  paint('#000', centre - 1, y - 25, 3, 4);
  paint('#e8b830', centre, y - 24, 1, 2);
}

/** Incense smoke over the burner at (x, y): soft puffs rising and drifting, `clock` in seconds. */
export function drawSmoke(x: number, y: number, clock: number, strength: number): void {
  for (let puff = 0; puff < 6; puff++) {
    const age = (clock * 0.5 + puff / 6) % 1;
    const px = x + Math.sin(age * 5 + puff) * 4 + age * 6,
      py = y - 26 - age * 34;
    ctx.globalAlpha = (1 - age) * 0.55 * strength;
    paint('#e8e4dc', Math.round(px - 2 - age * 3), Math.round(py - 2), 4 + age * 6, 4 + age * 4);
  }
  ctx.globalAlpha = 1;
}

/** A tree in the park behind, its trunk's foot at (x, y). */
export function drawTree(x: number, y: number, size: number, shade: number): void {
  const left = Math.round(x);
  paint('#4a3020', left - 1, y - size, 3, size);
  const greens = ['#1f3a1a', '#2f5426', '#3c6a30'];
  const dark = greens[shade % 3] ?? '#2f5426';
  paint(dark, left - size + 2, y - size * 2, size * 2 - 3, size);
  paint(dark, left - size + 4, y - size * 2 - 3, size * 2 - 7, 3);
  paint('#4f8038', left - size + 4, y - size * 2, 4, 3);
}

/** A stone lantern, its foot at (x, y). */
export function drawLantern(x: number, y: number): void {
  const left = Math.round(x);
  paint('#000', left - 3, y - 15, 7, 15);
  paint('#a8a597', left - 1, y - 9, 3, 9);
  paint('#a8a597', left - 2, y - 13, 5, 4);
  paint('#e8c870', left - 1, y - 12, 3, 2);
  paint('#8a877a', left - 4, y - 16, 9, 3);
}

const RUNNER_KIT: readonly (readonly [shirt: string, shorts: string, skin: string])[] = [
  ['#2a7ad0', '#1a1a22', '#e8b48a'],
  ['#f0c020', '#2a2a40', '#b57a50'],
  ['#e0407a', '#1a1a22', '#f0c49a'],
  ['#30a060', '#1a1a22', '#d8a070'],
];

/** A marathon runner, feet at (x, y), running left, with bib number `bib`; `stride` swaps the legs. */
export function drawRunner(x: number, y: number, kit: number, bib: number, stride: boolean): void {
  const [shirt, shorts, skin] = RUNNER_KIT[kit % RUNNER_KIT.length] ?? [
    '#2a7ad0',
    '#111',
    '#e8b48a',
  ];
  const left = Math.round(x),
    top = Math.round(y) - 25;
  // legs
  if (stride) {
    paint('#000', left - 5, top + 16, 4, 9);
    paint(skin, left - 4, top + 16, 2, 8);
    paint('#000', left + 1, top + 16, 6, 4);
    paint(skin, left + 2, top + 17, 4, 2);
    paint('#000', left + 5, top + 19, 3, 5);
    paint(skin, left + 6, top + 19, 1, 4);
  } else {
    paint('#000', left - 2, top + 16, 5, 9);
    paint(skin, left - 1, top + 16, 3, 8);
  }
  paint('#fff', left - 6, y - 1, 4, 1);
  // body: shorts, shirt and bib
  paint('#000', left - 4, top + 6, 9, 12);
  paint(shorts, left - 3, top + 14, 7, 3);
  paint(shirt, left - 3, top + 7, 7, 7);
  paint('#fbfbf4', left - 3, top + 8, 6, 5);
  ctx.font = '3px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#c33';
  ctx.fillText(String(bib % 100), left, top + 9);
  // arm swinging, head facing left
  paint('#000', stride ? left - 7 : left + 3, top + 8, 4, 3);
  paint(skin, stride ? left - 6 : left + 4, top + 9, 2, 1);
  paint('#000', left - 3, top, 7, 7);
  paint(skin, left - 2, top + 1, 5, 5);
  paint('#2a1a12', left - 2, top, 5, 2);
  paint('#2a1a12', left + 2, top + 1, 1, 3);
  paint('#000', left - 1, top + 3, 1, 1);
}

/** One piece of clothing for the row up top, its top left at (x, y); a taken one is a dark outline. */
export function drawClothing(piece: string, x: number, y: number, worn: boolean): void {
  const colour = (c: string): string => (worn ? c : '#3a3028');
  paint('#000', x - 1, y - 1, 10, 9);
  paint(worn ? '#1a2414' : '#120c08', x, y, 8, 7);
  if (piece === 'HAT') {
    paint(colour('#c8322f'), x + 1, y + 2, 6, 4);
    paint(colour('#fff3dc'), x + 1, y + 5, 6, 1);
    paint(colour('#fff3dc'), x + 3, y + 1, 2, 1);
  } else if (piece === 'SCARF') {
    paint(colour('#e8b830'), x + 1, y + 1, 6, 2);
    paint(colour('#c8322f'), x + 2, y + 1, 1, 2);
    paint(colour('#e8b830'), x + 4, y + 3, 2, 4);
  } else if (piece === 'JACKET') {
    paint(colour('#2a4a8a'), x + 1, y + 1, 6, 6);
    paint(colour('#fff3dc'), x + 4, y + 1, 1, 6);
  } else if (piece === 'SWEATER') {
    paint(colour('#3c7a3a'), x, y + 1, 8, 3);
    paint(colour('#3c7a3a'), x + 2, y + 1, 4, 6);
    paint(colour('#8fd14f'), x + 2, y + 4, 4, 1);
  } else if (piece === 'SHOE') {
    paint(colour('#7a4a28'), x + 1, y + 2, 3, 3);
    paint(colour('#7a4a28'), x + 1, y + 4, 6, 2);
    paint(colour('#fff3dc'), x + 1, y + 6, 6, 1);
  } else {
    paint(colour('#fbfbf4'), x + 3, y, 3, 5);
    paint(colour('#fbfbf4'), x + 1, y + 4, 5, 3);
    paint(colour('#c8322f'), x + 3, y + 1, 3, 1);
  }
  if (!worn) {
    // a bite out of it
    paint('#ff7a6a', x + 1, y + 3, 6, 1);
  }
}

/** Where a bubble with `text` goes: its lines and its box, centred over x with its tail ending at y. */
export function bubbleBox(text: string, x: number, y: number): BubbleBox {
  const angry = text === SWEAR,
    size = 4,
    maxChars = angry ? 12 : 14,
    lines: string[] = [],
    words = t(text),
    // Japanese and Korean copy comes with narrow spaces (see engine/i18n.ts)
    gap = words.includes(' ') ? ' ' : ' ';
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
/** The bouncing yellow arrow over the deer the coach is talking about, tip at (x, y);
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
