// shikattacku: the cutscenes' pictures and pages: the walk out of Nara Station, Ariel's way with
// deer, the senbei vendor and his broom, and the two endings (purified at the shrine, or munched at
// the roadside).
//
// There is no painted art for these, so each picture is composed in code the first time its page
// shows: flat pixel shapes (2px blocks with dark outlines) plus the game's own deer and couple
// sprites, on an offscreen canvas, saved as a JPEG data URI. Coordinates here are "fine" units of
// 2 canvas px, which is half a world pixel: the sprites are stored at 4x the world, so drawing them
// at 4 canvas px per world px keeps every pixel of them. Pictures are wider than tall and keep the
// action below the top third, where the cutscene's words sit.
import type { CutscenePage } from '../engine/cutscene';
import { context2d } from '../engine/dom';
import { t } from './i18n';
import {
  DEER_FRAMES,
  PERSON_FRAMES,
  SCENERY_H,
  SCENERY_W,
  loaded,
  scenery,
  spriteArtist,
} from './sprites';

/** Canvas px per fine unit. */
const FINE = 2;
/** Picture height in fine units (576 canvas px). */
const HEIGHT = 288;
const FONT = '"Press Start 2P",monospace';
const INK = '#1a1210';

/** A coloured block of a code-drawn figure: colour, x, y, width, height, and `true` for a detail
    drawn over the figure without its own outline (eyes, a bib's number). */
type Part = readonly [colour: string, x: number, y: number, w: number, h: number, detail?: boolean];

/** One picture's drawing tools, all in fine units. */
interface Painter {
  ctx: CanvasRenderingContext2D;
  width: number;
  rect: (colour: string, x: number, y: number, w: number, h: number) => void;
  /** A rectangle with a one-unit dark outline. */
  box: (colour: string, x: number, y: number, w: number, h: number) => void;
  /** A pixel disc, row by row. */
  blob: (colour: string, cx: number, cy: number, r: number) => void;
  /** A code-drawn figure, feet at (x, y), facing right unless flipped. */
  figure: (parts: readonly Part[], x: number, y: number, flip: boolean) => void;
  deer: (frame: number, x: number, y: number, flip: boolean) => void;
  person: (frame: number, x: number, y: number, flip: boolean, rotation?: number) => void;
  shadow: (x: number, y: number, halfWidth: number) => void;
  text: (
    words: string,
    x: number,
    y: number,
    colour: string,
    size: number,
    align?: CanvasTextAlign,
  ) => void;
  /** A speech bubble whose tail ends at (tailX, tailY); the box is centred on centreX. */
  bubble: (
    words: string,
    size: number,
    centreX: number,
    tailX: number,
    tailY: number,
    maxWidth: number,
  ) => void;
  /** A little pseudo-random sequence, the same every time. */
  random: () => number;
  /** The figures, painted back to front by their feet line. */
  layer: (feetY: number, draw: () => void) => void;
  flush: () => void;
}

function painter(width: number): { canvas: HTMLCanvasElement; p: Painter } {
  const canvas = document.createElement('canvas');
  canvas.width = width * FINE;
  canvas.height = HEIGHT * FINE;
  const ctx = context2d(canvas);
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(FINE, 0, 0, FINE, 0, 0);
  const sprites = spriteArtist(ctx);
  let seed = 7;
  const layers: { y: number; order: number; draw: () => void }[] = [];

  const rect = (colour: string, x: number, y: number, w: number, h: number): void => {
    ctx.fillStyle = colour;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };
  const box = (colour: string, x: number, y: number, w: number, h: number): void => {
    rect(INK, x - 1, y - 1, w + 2, h + 2);
    rect(colour, x, y, w, h);
  };
  const blob = (colour: string, cx: number, cy: number, r: number): void => {
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
      rect(colour, cx - half, cy + dy, half * 2, 1);
    }
  };
  const figure = (parts: readonly Part[], x: number, y: number, flip: boolean): void => {
    const place = (part: Part, grow: number): void => {
      const [colour, px, py, w, h] = part;
      const left = flip ? -px - w : px;
      rect(colour, x + left - grow, y + py - grow, w + grow * 2, h + grow * 2);
    };
    for (const part of parts)
      if (part[5] !== true) place([INK, part[1], part[2], part[3], part[4]], 1);
    for (const part of parts) place(part, 0);
  };
  /** Runs `draw` with the context in world px (4 canvas px each), origin at fine (x, y). */
  const inWorld = (x: number, y: number, flip: boolean, draw: () => void): void => {
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(flip ? -2 : 2, 2);
    draw();
    ctx.restore();
  };
  const deer = (frame: number, x: number, y: number, flip: boolean): void => {
    inWorld(x, y, flip, () => {
      sprites.drawDeer(frame, 0, 0, false);
    });
  };
  const person = (frame: number, x: number, y: number, flip: boolean, rotation = 0): void => {
    inWorld(x, y, flip, () => {
      sprites.drawPerson(frame, 0, 0, rotation);
    });
  };
  const shadow = (x: number, y: number, halfWidth: number): void => {
    ctx.fillStyle = 'rgba(10,16,6,.38)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), y + 1, halfWidth, halfWidth * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const text = (
    words: string,
    x: number,
    y: number,
    colour: string,
    size: number,
    align: CanvasTextAlign = 'left',
  ): void => {
    ctx.font = `${String(size)}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.fillStyle = colour;
    ctx.fillText(words, x, y);
  };
  const bubble = (
    words: string,
    size: number,
    centreX: number,
    tailX: number,
    tailY: number,
    maxWidth: number,
  ): void => {
    ctx.font = `${String(size)}px ${FONT}`;
    // Japanese and Korean copy comes with narrow spaces (see engine/i18n.ts)
    const gap = words.includes(' ') ? ' ' : ' ';
    const lines: string[] = [];
    let line = '';
    for (const word of words.split(gap)) {
      const longer = line === '' ? word : line + gap + word;
      if (line !== '' && ctx.measureText(longer).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    if (line !== '') lines.push(line);
    const widest = Math.max(...lines.map((each) => ctx.measureText(each).width));
    const pad = Math.max(4, Math.round(size / 2)),
      lineHeight = Math.round(size * 1.35),
      w = Math.ceil(widest) + pad * 2,
      h = lines.length * lineHeight - (lineHeight - size) + pad * 2,
      left = Math.round(Math.min(Math.max(centreX - w / 2, 4), width - w - 4)),
      top = Math.round(tailY - 10 - h);
    rect(INK, left - 2, top - 2, w + 4, h + 4);
    rect('#fffaf0', left, top, w, h);
    // the tail, a stepped wedge down to (tailX, tailY)
    const tipX = Math.round(Math.min(Math.max(tailX, left + 8), left + w - 8));
    for (let step = 0; step < 5; step++) {
      const half = 5 - step;
      rect(INK, tipX - half - 2, top + h + step * 2, half * 2 + 4, 2);
      rect('#fffaf0', tipX - half, top + h + step * 2 - 2, half * 2, 4);
    }
    rect(INK, tipX - 2, top + h + 10, 4, 2);
    lines.forEach((each, index) => {
      text(each, left + pad, top + pad + index * lineHeight, INK, size);
    });
  };
  const random = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const layer = (feetY: number, draw: () => void): void => {
    layers.push({ y: feetY, order: layers.length, draw });
  };
  const flush = (): void => {
    layers.sort((a, b) => a.y - b.y || a.order - b.order);
    for (const each of layers) each.draw();
    layers.length = 0;
  };
  return {
    canvas,
    p: {
      ctx,
      width,
      rect,
      box,
      blob,
      figure,
      deer,
      person,
      shadow,
      text,
      bubble,
      random,
      layer,
      flush,
    },
  };
}

function finish(canvas: HTMLCanvasElement): string {
  return canvas.toDataURL('image/jpeg', 0.88);
}

// ---- code-drawn people ---------------------------------------------------------------------

interface Look {
  skin: string;
  hair: string;
  top: string;
  bottom: string;
  shoe: string;
  /** Shorts and bare legs, or long trousers. */
  shorts: boolean;
  band?: string;
  bib?: string;
  hat?: string;
  bag?: string;
  /** Holding a senbei up high, mouth open. */
  senbei?: boolean;
}

/** A runner in mid-stride, about 80 fine units tall, facing right. */
function runnerParts(look: Look, stride: boolean): Part[] {
  const legs = look.shorts ? look.skin : look.bottom;
  const parts: Part[] = [];
  // the far arm, behind the body
  if (look.senbei === true) parts.push([look.skin, -13, -58, 5, 7], [look.skin, -17, -53, 5, 6]);
  else parts.push([look.skin, -11, -57, 5, 8], [look.skin, -16, -51, 6, 5]);
  if (look.bag !== undefined) parts.push([look.bag, -15, -61, 8, 19]);
  // legs
  if (stride)
    parts.push(
      [legs, -6, -30, 6, 9],
      [legs, -10, -23, 6, 8],
      [legs, -15, -17, 6, 8],
      [look.shoe, -23, -13, 10, 5],
      [legs, 1, -30, 6, 9],
      [legs, 4, -23, 6, 9],
      [legs, 7, -15, 6, 10],
      [look.shoe, 6, -5, 12, 5],
    );
  else
    parts.push(
      [legs, -3, -30, 6, 25],
      [look.shoe, -4, -5, 12, 5],
      [legs, 2, -32, 6, 7],
      [legs, 6, -29, 7, 6],
      [legs, 9, -25, 6, 10],
      [look.shoe, 8, -17, 11, 5],
    );
  parts.push(
    [look.bottom, -8, -40, 16, look.shorts ? 12 : 14],
    [look.top, -8, -62, 16, 24],
    [look.skin, -2, -65, 5, 4],
    [look.skin, -6, -79, 14, 15],
    [look.hair, -7, -81, 15, 5],
    [look.hair, -7, -78, 4, 9],
    [INK, 4, -74, 2, 3, true],
  );
  if (look.band !== undefined) parts.push([look.band, -7, -77, 15, 2, true]);
  if (look.hat !== undefined) parts.push([look.hat, -11, -82, 23, 3], [look.hat, -6, -88, 13, 7]);
  if (look.bib !== undefined)
    parts.push(
      ['#fbfbf4', -5, -56, 11, 9, true],
      [look.bib, -3, -54, 2, 5, true],
      [look.bib, 1, -54, 3, 5, true],
    );
  // the near arm
  if (look.senbei === true)
    parts.push(
      [look.top, 3, -62, 6, 6],
      [look.skin, 6, -68, 4, 8],
      [look.skin, 9, -75, 4, 8],
      [look.skin, 12, -82, 4, 8],
      [look.skin, 13, -87, 6, 6],
      ['#d99a52', 14, -100, 14, 13],
      ['#8a5a2a', 17, -96, 2, 2, true],
      ['#8a5a2a', 23, -92, 2, 2, true],
      ['#6a1c1c', 4, -69, 4, 3, true],
    );
  else parts.push([look.skin, 4, -59, 5, 9], [look.skin, 7, -52, 9, 5]);
  return parts;
}

/** The senbei vendor, standing, both hands forward on his broom; about 84 units tall. */
function vendorParts(): Part[] {
  const skin = '#e0a47a';
  return [
    ['#3a3a44', -8, -32, 7, 28],
    ['#3a3a44', 2, -32, 7, 28],
    ['#2a2220', -9, -5, 10, 5],
    ['#2a2220', 2, -5, 11, 5],
    ['#4a6fa5', -10, -62, 21, 32],
    ['#efe7d2', -7, -58, 16, 34],
    ['#c8322f', -7, -48, 16, 3, true],
    ['#4a6fa5', 7, -60, 7, 10],
    [skin, 10, -52, 6, 6],
    [skin, -3, -65, 7, 4],
    [skin, -6, -80, 15, 16],
    ['#d8d8d8', -7, -76, 4, 8],
    ['#d8d8d8', 4, -70, 6, 3, true],
    [INK, 5, -75, 2, 2, true],
    ['#2a4a8a', -7, -86, 16, 7],
    ['#2a4a8a', 6, -81, 8, 3],
    ['#fbfbf4', -3, -84, 7, 3, true],
  ];
}

/** Clouseau, Ariel's family's little black-and-white Havanese, barking, facing right; about 30 units long. */
function dogParts(): Part[] {
  const coat = '#f4f1ea';
  return [
    [coat, -16, -22, 3, 7],
    [coat, -13, -17, 22, 9],
    [coat, -12, -9, 4, 9],
    [coat, -6, -9, 4, 9],
    [coat, 2, -9, 4, 9],
    [coat, 7, -9, 4, 9],
    [coat, 6, -26, 12, 11],
    [coat, 16, -22, 7, 6],
    ['#2a2a2e', 6, -29, 5, 9],
    ['#2a2a2e', -10, -17, 9, 6],
    ['#2a2a2e', 13, -26, 5, 4],
    [INK, 21, -22, 2, 2, true],
    [INK, 13, -23, 2, 2, true],
    ['#8a1c1c', 17, -17, 5, 2, true],
    ['#fbfbf4', 9, -15, 7, 2, true],
  ];
}

// ---- props --------------------------------------------------------------------------------

function cone(p: Painter, x: number, y: number): void {
  p.shadow(x, y, 9);
  p.box('#f07a24', x - 3, y - 18, 6, 14);
  p.rect('#f07a24', x - 5, y - 8, 10, 4);
  p.rect('#fbfbf4', x - 3, y - 13, 6, 3);
  p.box('#f07a24', x - 8, y - 4, 16, 4);
}

/** Barrier tape on posts from x1 to x2, its top at y. */
function tape(p: Painter, x1: number, x2: number, y: number, feetY: number): void {
  for (let x = x1; x <= x2; x += 60) p.box('#8a8a90', x - 1, y - 2, 3, feetY - y + 2);
  for (let x = x1, red = true; x < x2; x += 8, red = !red)
    p.rect(red ? '#e33a2a' : '#fbfbf4', x, y + 2, 8, 3);
}

function puff(p: Painter, x: number, y: number, r: number, alpha: number): void {
  p.ctx.globalAlpha = alpha;
  p.blob('#efe9dc', x, y, r);
  p.ctx.globalAlpha = 1;
}

function heart(p: Painter, x: number, y: number): void {
  p.rect(INK, x - 1, y, 9, 4);
  p.rect(INK, x, y - 1, 3, 2);
  p.rect(INK, x + 4, y - 1, 3, 2);
  p.rect(INK, x, y + 4, 7, 2);
  p.rect(INK, x + 2, y + 6, 3, 2);
  p.rect('#f0506a', x, y, 3, 4);
  p.rect('#f0506a', x + 4, y, 3, 4);
  p.rect('#f0506a', x + 1, y + 3, 5, 2);
  p.rect('#f0506a', x + 2, y + 5, 3, 1);
}

function sparkle(p: Painter, x: number, y: number, colour: string): void {
  p.rect(colour, x - 1, y - 4, 2, 9);
  p.rect(colour, x - 4, y - 1, 9, 2);
}

/** Lines streaming behind something moving, to the left of x. */
function speedLines(p: Painter, x: number, y: number): void {
  for (let i = 0; i < 3; i++) p.rect('rgba(255,255,255,.75)', x - 20 - i * 4, y + i * 7, 14, 2);
}

function senbeiPile(p: Painter, x: number, y: number): void {
  for (let i = 0; i < 4; i++) {
    p.box('#d99a52', x, y - 3 - i * 3, 10, 2);
  }
}

function lantern(p: Painter, x: number, y: number): void {
  p.shadow(x, y, 14);
  p.box('#9a978a', x - 8, y - 8, 16, 8);
  p.box('#a8a597', x - 3, y - 28, 6, 20);
  p.box('#a8a597', x - 8, y - 40, 16, 12);
  p.rect('#e8c870', x - 4, y - 37, 8, 6);
  p.box('#8a877a', x - 12, y - 46, 24, 6);
  p.box('#8a877a', x - 3, y - 51, 6, 5);
}

function tree(p: Painter, x: number, y: number, size: number): void {
  p.box('#5a3a22', x - 4, y - size * 1.2, 8, size * 1.2);
  p.blob('#1f3a1a', x, y - size * 1.5, size + 1);
  p.blob('#2f5a26', x - size * 0.4, y - size * 1.6, size * 0.7);
  p.blob('#3f7030', x + size * 0.3, y - size * 1.8, size * 0.6);
  p.blob('#2f5a26', x + size * 0.5, y - size * 1.3, size * 0.55);
}

/** Nara Park: sky, a line of trees, grass, and a gravel path from y 200 down. */
function park(p: Painter): void {
  p.rect('#a8d8ec', 0, 0, p.width, HEIGHT);
  p.rect('#c8e8f4', 0, 60, p.width, 40);
  for (let x = -10; x < p.width + 20; x += 26) p.blob('#2f5428', x, 140 - (x % 3) * 6, 26);
  for (let x = 6; x < p.width; x += 34) p.blob('#3c6a30', x, 160 - (x % 4) * 4, 22);
  p.rect('#6fa04a', 0, 160, p.width, 50);
  for (let x = 30; x < p.width; x += 140) tree(p, x + (x % 3) * 12, 196, 22);
  p.rect('#c9b48a', 0, 205, p.width, HEIGHT - 205);
  p.rect('#b39c72', 0, 205, p.width, 2);
  for (let i = 0; i < p.width * 0.5; i++)
    p.rect(i % 2 ? '#b8a27a' : '#dcc89c', p.random() * p.width, 208 + p.random() * 80, 2, 1);
  for (let i = 0; i < p.width * 0.15; i++)
    p.rect('#4f7f34', p.random() * p.width, 165 + p.random() * 38, 2, 2);
}

/** The marathon runners' kit, in turn. */
const RUNNERS: readonly [Look, ...Look[]] = [
  {
    skin: '#e8b48a',
    hair: '#2a1a12',
    top: '#2a7ad0',
    bottom: '#1a1a22',
    shoe: '#f0f0f0',
    shorts: true,
    band: '#fbfbf4',
    bib: '#c33',
  },
  {
    skin: '#b57a50',
    hair: '#1a1210',
    top: '#f0c020',
    bottom: '#2a2a40',
    shoe: '#e33a2a',
    shorts: true,
    bib: '#26a',
  },
  {
    skin: '#f0c49a',
    hair: '#8a5a2a',
    top: '#e0407a',
    bottom: '#1a1a22',
    shoe: '#f0f0f0',
    shorts: true,
    band: '#2a7ad0',
    bib: '#c33',
  },
  {
    skin: '#d8a070',
    hair: '#3a2a1a',
    top: '#30a060',
    bottom: '#1a1a22',
    shoe: '#2a7ad0',
    shorts: true,
    bib: '#222',
  },
];
const runnerLook = (index: number): Look => RUNNERS[index % RUNNERS.length] ?? RUNNERS[0];

// ---- the pictures ---------------------------------------------------------------------------

const { buck, doe, fawn } = DEER_FRAMES;
const { him, her } = PERSON_FRAMES;
/** Which of two frames, so a run of figures doesn't all move in step. */
const pick = (list: readonly number[], index: number): number => list[index % list.length] ?? 0;

function stationPicture(): string {
  const { canvas, p } = painter(800);
  const W = p.width;
  // sky, the hills behind the town
  p.rect('#a8d8ec', 0, 0, W, HEIGHT);
  p.blob('#7aa86a', 120, 210, 120);
  p.blob('#6a9a5c', 420, 230, 150);
  p.blob('#7aa86a', 700, 220, 130);
  // the station
  p.box('#d8d0c0', 250, 82, 300, 120);
  p.rect('#c4baa6', 250, 82, 300, 6);
  p.box('#5a5a66', 240, 72, 320, 10);
  p.box('#1f3f7a', 300, 104, 200, 22);
  p.text(t('NARA STATION'), 400, 111, '#fbfbf4', 8, 'center');
  p.box('#7fb0c8', 290, 140, 220, 62);
  for (let x = 290; x < 510; x += 44) p.rect('#3a5a6a', x, 140, 2, 62);
  p.rect('#a8d0e0', 296, 144, 30, 4);
  p.rect('#a8d0e0', 384, 144, 30, 4);
  // ground: the marathon's road on the left, the station square, the park's grass on the right
  p.rect('#bdb6a8', 0, 202, W, HEIGHT - 202);
  for (let x = 0; x < W; x += 24) p.rect('#a8a294', x, 202, 1, HEIGHT - 202);
  for (let y = 214; y < HEIGHT; y += 14) p.rect('#a8a294', 0, y, W, 1);
  p.rect('#55555c', 0, 208, 250, HEIGHT - 208);
  for (let x = 6; x < 250; x += 40) p.rect('#e8e4d8', x, 250, 20, 3);
  p.rect('#6fa04a', 560, 214, W - 560, HEIGHT - 214);
  p.rect('#5a8a3c', 560, 214, W - 560, 2);
  for (let i = 0; i < 90; i++)
    p.rect('#4f7f34', 562 + p.random() * (W - 564), 218 + p.random() * 68, 2, 3);
  // the marathon's banner and tape
  p.box('#6a6a72', 24, 112, 4, 98);
  p.box('#6a6a72', 214, 112, 4, 98);
  p.box('#e33a2a', 28, 116, 186, 20);
  p.text(t('NARA MARATHON'), 121, 122, '#fbfbf4', 8, 'center');
  tape(p, 10, 240, 196, 210);
  // runners, heading left
  const runners: [number, number][] = [
    [50, 238],
    [120, 262],
    [190, 236],
    [215, 282],
  ];
  runners.forEach(([x, y], index) => {
    p.layer(y, () => {
      p.shadow(x, y, 13);
      p.figure(runnerParts(runnerLook(index), index % 2 === 0), x, y, true);
    });
  });
  p.layer(230, () => {
    cone(p, 250, 230);
  });
  p.layer(268, () => {
    cone(p, 246, 268);
  });
  // Ariel and Arielle at the station door, one looking each way
  p.layer(232, () => {
    p.shadow(376, 232, 15);
    p.person(him.stand, 376, 232, true);
  });
  p.layer(236, () => {
    p.shadow(424, 236, 14);
    p.person(her.stand, 424, 236, false);
  });
  // tourists with senbei held high, running right, and the deer after them
  const tourists: [number, number, Look][] = [
    [
      668,
      250,
      {
        skin: '#f0c49a',
        hair: '#c89a50',
        top: '#f07a24',
        bottom: '#3a5a8a',
        shoe: '#fbfbf4',
        shorts: false,
        hat: '#f0e0a0',
        bag: '#6a8a3a',
        senbei: true,
      },
    ],
    [
      748,
      272,
      {
        skin: '#e0a47a',
        hair: '#1a1210',
        top: '#60c0d0',
        bottom: '#e8e0c8',
        shoe: '#e33a2a',
        shorts: true,
        bag: '#c8322f',
        senbei: true,
      },
    ],
  ];
  tourists.forEach(([x, y, look], index) => {
    p.layer(y, () => {
      p.shadow(x, y, 13);
      p.figure(runnerParts(look, index === 0), x, y, false);
      speedLines(p, x - 14, y - 60);
      p.rect('#8ad0f0', x - 12, y - 86, 3, 5);
      p.rect('#8ad0f0', x - 15, y - 78, 3, 5);
    });
  });
  const chasers: [number, number, number][] = [
    [592, 240, pick(doe.charge, 0)],
    [652, 288, pick(buck.charge, 1)],
    [700, 226, pick(fawn.charge, 0)],
    [548, 272, pick(doe.charge, 1)],
  ];
  chasers.forEach(([x, y, frame], index) => {
    p.layer(y, () => {
      p.shadow(x - 4, y, 24);
      p.deer(frame, x, y, false);
      heart(p, x + 22, y - 98 + (index % 2) * 6);
      if (index % 2 === 0) heart(p, x + 6, y - 108);
      puff(p, x - 46, y - 6, 6, 0.8);
      puff(p, x - 56, y - 10, 4, 0.6);
    });
  });
  p.flush();
  return finish(canvas);
}

function barkPicture(): string {
  const { canvas, p } = painter(576);
  park(p);
  lantern(p, 44, 226);
  // the startled deer, rearing away
  p.layer(258, () => {
    p.shadow(400, 258, 24);
    p.deer(doe.rear, 400, 258, true);
    exclaim(p, 448, 150);
  });
  p.layer(244, () => {
    p.shadow(482, 244, 18);
    p.deer(fawn.look, 482, 244, true);
    p.text('?', 482, 172, '#fbfbf4', 16, 'center');
  });
  // Ariel barking, Arielle beside him
  p.layer(250, () => {
    p.shadow(148, 250, 15);
    p.person(her.stand, 148, 250, false);
  });
  p.layer(266, () => {
    p.shadow(262, 266, 16);
    p.person(him.stand, 262, 266, false);
    // the bark, in arcs from his mouth
    for (let arc = 0; arc < 3; arc++) {
      const x = 290 + arc * 8,
        half = 3 + arc * 3;
      p.rect(INK, x, 198 - half, 2, half * 2);
      p.rect(INK, x - 2, 198 - half - 2, 2, 2);
      p.rect(INK, x - 2, 198 + half, 2, 2);
    }
  });
  p.flush();
  p.bubble(t('WOOF!'), 24, 360, 312, 182, 260);
  // what he is channelling: Clouseau the Havanese (a silly joke, not literal barking)
  p.blob(INK, 240, 170, 3);
  p.blob('#fffaf0', 240, 170, 2);
  p.blob(INK, 228, 158, 5);
  p.blob('#fffaf0', 228, 158, 4);
  p.blob(INK, 196, 130, 23);
  p.blob('#fffaf0', 196, 130, 22);
  p.figure(dogParts(), 190, 144, false);
  for (let arc = 0; arc < 2; arc++) {
    p.rect(INK, 218 + arc * 5, 116 - arc * 2, 2, 6 + arc * 4);
  }
  return finish(canvas);
}

/** A big pixel "!" with its top at (x, y). */
function exclaim(p: Painter, x: number, y: number): void {
  p.box('#ffd257', x - 3, y, 7, 18);
  p.box('#ffd257', x - 3, y + 22, 7, 6);
  p.rect('#e33a2a', x + 2, y + 1, 2, 16);
}

function vendorPicture(): string {
  const { canvas, p } = painter(640);
  park(p);
  // the stall
  const left = 30,
    top = 138;
  p.shadow(100, 230, 80);
  p.box('#7a4a28', left, top + 34, 140, 58);
  p.box('#9a6234', left - 4, top + 34, 148, 8);
  p.box('#5a3418', left + 4, top, 6, 34);
  p.box('#5a3418', left + 130, top, 6, 34);
  for (let stripe = 0; stripe < 8; stripe++)
    p.rect(stripe % 2 ? '#fff3dc' : '#c8322f', left - 10 + stripe * 20, top - 18, 20, 20);
  p.rect(INK, left - 11, top + 2, 162, 2);
  p.rect(INK, left - 11, top - 20, 162, 2);
  for (let stack = 0; stack < 5; stack++) senbeiPile(p, left + 10 + stack * 26, top + 33);
  p.box('#2a1a10', left + 30, top + 52, 80, 18);
  p.text(t('SENBEI'), left + 70, top + 57, '#ffd257', 8, 'center');
  // the vendor behind the two bucks, sweeping them apart
  const gap = 400,
    feet = 282,
    vendorX = gap + 30,
    vendorFeet = 248;
  p.layer(vendorFeet, () => {
    p.shadow(vendorX, vendorFeet, 16);
    p.figure(vendorParts(), vendorX, vendorFeet, true);
  });
  p.layer(feet, () => {
    p.shadow(gap - 50, feet, 26);
    p.deer(pick(buck.charge, 0), gap - 40, feet, false);
    p.shadow(gap + 52, feet + 2, 26);
    p.deer(pick(buck.charge, 1), gap + 40, feet + 2, true);
    // the broom, from his hands down between their antlers
    const fromX = vendorX - 14,
      fromY = vendorFeet - 50,
      toX = gap - 1,
      toY = feet - 24,
      steps = 30;
    for (const colour of [INK, '#a07040'])
      for (let i = 0; i <= steps; i++) {
        const x = fromX + ((toX - fromX) * i) / steps,
          y = fromY + ((toY - fromY) * i) / steps,
          grow = colour === INK ? 1 : 0;
        p.rect(colour, x - 1 - grow, y - 1 - grow, 3 + grow * 2, 3 + grow * 2);
      }
    p.box('#e0a47a', fromX - 3, fromY - 2, 7, 6);
    p.box('#e0a47a', fromX - 8, fromY + 24, 7, 6);
    // the bristles, splayed on the ground
    p.rect(INK, toX - 9, toY - 1, 18, 5);
    for (let i = 0; i < 9; i++) {
      const x = toX - 11 + i * 2.6;
      p.rect(INK, x - 1, toY + 3, 4, 20);
      p.rect(i % 2 ? '#d8b048' : '#c89a38', x, toY + 3, 2, 19);
    }
    p.rect('#c8322f', toX - 8, toY, 16, 3);
    // swept dust, and the bucks steaming
    puff(p, toX - 16, feet - 2, 5, 0.8);
    puff(p, toX + 16, feet - 4, 4, 0.7);
    puff(p, gap - 6, feet - 56, 4, 0.75);
    puff(p, gap - 12, feet - 64, 3, 0.6);
    anger(p, gap - 44, feet - 66);
    anger(p, gap + 66, feet - 62);
  });
  // the couple, watching from a safe distance
  p.layer(250, () => {
    p.shadow(560, 250, 15);
    p.person(her.stand, 560, 250, true);
  });
  p.layer(262, () => {
    p.shadow(606, 262, 15);
    p.person(him.stand, 606, 262, true);
    senbeiPile(p, 580, 228);
  });
  p.flush();
  p.bubble(
    t("THEY'VE BEEN GETTING SPICY LATELY."),
    8,
    vendorX + 20,
    vendorX + 4,
    vendorFeet - 92,
    112,
  );
  return finish(canvas);
}

/** The red cross-veins of a cartoon temper, centred on (x, y): four corners pointing in. */
function anger(p: Painter, x: number, y: number): void {
  for (const colour of [INK, '#e33a2a'])
    for (const dx of [-1, 1])
      for (const dy of [-1, 1]) {
        const grow = colour === INK ? 1 : 0,
          cornerX = x + dx * 3,
          cornerY = y + dy * 3;
        p.rect(
          colour,
          Math.min(cornerX, cornerX + dx * 4) - grow,
          cornerY - 1 - grow,
          5 + grow * 2,
          2 + grow * 2,
        );
        p.rect(
          colour,
          cornerX - 1 - grow,
          Math.min(cornerY, cornerY + dy * 4) - grow,
          2 + grow * 2,
          5 + grow * 2,
        );
        // the corner itself is bent inwards, so the mark reads as veins, not a cross
        p.rect(colour, cornerX - dx - grow, cornerY - dy - grow, 1 + grow * 2, 1 + grow * 2);
      }
}

/** The shrine's bronze incense burner, a roofed cauldron on legs, feet at (x, y). */
function jokoro(p: Painter, x: number, y: number): void {
  const bronze = '#6e5530',
    dark = '#3e2e18',
    light = '#a8844a',
    patina = '#5f8068';
  p.shadow(x, y, 54);
  // the stone plinth and the legs
  p.box('#8a877a', x - 50, y - 8, 100, 8);
  p.box(dark, x - 40, y - 26, 10, 18);
  p.box(dark, x + 30, y - 26, 10, 18);
  p.box(bronze, x - 5, y - 24, 10, 16);
  // the bowl, round-bottomed
  for (let row = 0; row < 32; row += 2) {
    const half = 46 - Math.round((row * row) / 34);
    p.rect(INK, x - half - 1, y - 58 + row, half * 2 + 2, 3);
  }
  for (let row = 0; row < 30; row += 2) {
    const half = 45 - Math.round((row * row) / 34);
    p.rect(bronze, x - half, y - 57 + row, half * 2, 2);
    p.rect(dark, x + half - 8, y - 57 + row, 8, 2);
    p.rect(light, x - half, y - 57 + row, 5, 2);
  }
  p.rect(patina, x - 30, y - 46, 60, 3);
  p.rect(dark, x - 30, y - 43, 60, 1);
  for (let i = -2; i <= 2; i++) p.box(light, x + i * 14 - 2, y - 40, 4, 4);
  p.box(light, x - 52, y - 64, 104, 6);
  // the ash and the incense sticks
  p.rect('#bdb6a8', x - 46, y - 66, 92, 2);
  for (let i = 0; i < 9; i++) {
    const stickX = x - 30 + i * 7 + (i % 3);
    p.rect('#5a3a22', stickX, y - 78 + (i % 2) * 3, 2, 12 - (i % 2) * 3);
    p.rect('#ff7a2a', stickX, y - 80 + (i % 2) * 3, 2, 2);
  }
  // the roof on its four posts
  p.box(dark, x - 40, y - 108, 5, 42);
  p.box(dark, x + 35, y - 108, 5, 42);
  p.box(bronze, x - 48, y - 116, 96, 8);
  p.rect(light, x - 48, y - 116, 96, 2);
  p.box(bronze, x - 36, y - 124, 72, 8);
  p.box(patina, x - 22, y - 130, 44, 6);
  p.box(bronze, x - 58, y - 120, 10, 4);
  p.box(bronze, x + 48, y - 120, 10, 4);
  p.box(light, x - 4, y - 140, 8, 10);
  p.box(light, x - 2, y - 146, 4, 6);
}

/** A curl of smoke rising from (x, y). */
function smoke(p: Painter, x: number, y: number, phase: number, puffs: number): void {
  for (let i = 0; i < puffs; i++) {
    const sway = Math.sin(i * 0.3 + phase) * (2 + i * 0.25) + i * 0.4;
    puff(p, x + sway, y - i * 6, 3 + Math.floor(i / 4) + (i % 2), Math.max(0.12, 0.6 - i * 0.022));
  }
}

/** A wisp of smoke drifting out sideways from (x, y), `way` -1 left or 1 right, to a face. */
function wisp(p: Painter, x: number, y: number, way: number): void {
  for (let i = 0; i < 12; i++) {
    const out = i * 4.5,
      lift = Math.sin(i * 0.5) * 6 - i * 0.6;
    puff(p, x + way * out, y - lift, 3 + (i % 3), 0.5 - i * 0.02);
  }
}

function winPicture(): string {
  const { canvas, p } = painter(576);
  if (loaded(scenery)) {
    // the scenery is at 4 canvas px per world px, the same as the sprites: crop it unscaled
    const sourceLeft = 90,
      sourceTop = 160;
    p.ctx.save();
    p.ctx.setTransform(1, 0, 0, 1, 0, 0);
    p.ctx.drawImage(
      scenery,
      sourceLeft,
      sourceTop,
      Math.min(canvas.width, SCENERY_W - sourceLeft),
      Math.min(canvas.height, SCENERY_H - sourceTop),
      0,
      0,
      canvas.width,
      canvas.height,
    );
    p.ctx.restore();
  } else {
    p.rect('#24361a', 0, 0, p.width, HEIGHT);
    p.rect('#5a4a30', 0, 220, p.width, HEIGHT - 220);
    p.box('#c8322f', 150, 60, 120, 8);
    p.box('#c8322f', 164, 60, 8, 150);
    p.box('#c8322f', 248, 60, 8, 150);
  }
  // a warm light over the path
  p.ctx.fillStyle = 'rgba(255,220,150,.14)';
  p.ctx.fillRect(0, 0, p.width, HEIGHT);
  const x = 300,
    y = 266;
  p.layer(y, () => {
    jokoro(p, x, y);
  });
  // a deer resting on the path, nothing left to want
  p.layer(258, () => {
    p.shadow(96, 258, 22);
    p.deer(doe.rest, 96, 258, false);
  });
  // the two of us, bowing into the smoke and wafting it over ourselves
  p.layer(y + 6, () => {
    p.shadow(x - 84, y + 6, 15);
    p.person(him.stand, x - 84, y + 6, false, 0.14);
  });
  p.layer(y + 8, () => {
    p.shadow(x + 86, y + 8, 14);
    p.person(her.stand, x + 86, y + 8, true, 0.14);
  });
  p.flush();
  smoke(p, x - 2, y - 82, 0, 24);
  // wisps drifting out to each of us, and our hands wafting them in
  wisp(p, x - 36, y - 76, -1);
  wisp(p, x + 36, y - 76, 1);
  for (const way of [-1, 1]) {
    const handX = x + way * 62;
    for (let arc = 0; arc < 3; arc++)
      p.rect('#fbfbf4', handX - way * arc * 5, y - 46 - arc * 3, 2, 6);
  }
  for (const [sx, sy] of [
    [x - 118, y - 104],
    [x - 64, y - 118],
    [x + 120, y - 98],
    [x + 66, y - 120],
    [x - 104, y - 38],
    [x + 108, y - 40],
  ] as const)
    sparkle(p, sx, sy, '#fff2b0');
  return finish(canvas);
}

/** A black T-shirt hanging from its collar at (x, y). */
function tshirt(p: Painter, x: number, y: number): void {
  p.figure(
    [
      ['#222228', -8, 0, 16, 20],
      ['#222228', -14, 1, 7, 8],
      ['#222228', 7, 1, 7, 8],
      ['#3a3a44', -6, 4, 12, 2, true],
      ['#e0a47a', -3, 0, 6, 2, true],
    ],
    x,
    y,
    false,
  );
}

/** A sock: white with red stripes, its top at (x, y), the foot pointing `way` (1 right, -1 left). */
function sock(p: Painter, x: number, y: number, way: number): void {
  p.box('#f4f0e6', x, y, 6, 12);
  p.box('#f4f0e6', way > 0 ? x : x - 6, y + 10, 12, 6);
  p.rect('#e33a2a', x, y + 2, 6, 2);
  p.rect('#e33a2a', x, y + 6, 6, 1);
}

function scrap(p: Painter, colour: string, x: number, y: number, w: number, h: number): void {
  p.box(colour, x, y, w, h);
  p.rect(colour, x + w, y + 1, 2, Math.max(1, h - 3));
  p.rect(colour, x - 2, y + 2, 2, Math.max(1, h - 4));
}

function losePicture(): string {
  const { canvas, p } = painter(608);
  const W = p.width;
  p.rect('#a8d8ec', 0, 0, W, HEIGHT);
  p.blob('#6a9a5c', 140, 190, 120);
  p.blob('#5f8f4a', 480, 200, 150);
  for (let x = 20; x < W; x += 110) tree(p, x, 136, 18);
  p.rect('#55555c', 0, 136, W, 50);
  for (let x = 10; x < W; x += 40) p.rect('#e8e4d8', x, 160, 20, 2);
  p.rect('#bdb6a8', 0, 186, W, 6);
  p.rect('#6fa04a', 0, 192, W, HEIGHT - 192);
  for (let i = 0; i < 160; i++) p.rect('#4f7f34', p.random() * W, 196 + p.random() * 90, 2, 3);
  // runners going by, behind the tape
  [90, 300, 470].forEach((x, index) => {
    const y = 174 + (index % 2) * 6;
    p.shadow(x, y, 12);
    p.figure(runnerParts(runnerLook(index), index % 2 === 1), x, y, true);
  });
  tape(p, 4, W, 178, 192);
  cone(p, 40, 200);
  cone(p, 560, 202);
  // the two of us, flat out, and the deer at our clothes
  p.layer(250, () => {
    p.shadow(232, 250, 30);
    p.person(him.down, 232, 250, false);
  });
  p.layer(270, () => {
    p.shadow(370, 270, 30);
    p.person(her.down, 370, 270, false);
  });
  // a buck pulling his T-shirt off by the sleeve
  p.layer(246, () => {
    p.shadow(140, 246, 24);
    p.deer(pick(buck.eat, 0), 146, 246, false);
    tshirt(p, 174, 230);
  });
  // a doe at her top, a fawn at her sock
  p.layer(262, () => {
    p.shadow(310, 262, 22);
    p.deer(pick(doe.eat, 1), 316, 262, false);
    p.box('#24305a', 340, 250, 22, 5);
    p.box('#24305a', 336, 248, 10, 12);
  });
  p.layer(284, () => {
    p.shadow(456, 284, 16);
    p.deer(pick(fawn.eat, 0), 452, 284, true);
    p.box('#f4f0e6', 404, 268, 28, 4);
    sock(p, 428, 268, -1);
  });
  p.layer(226, () => {
    p.shadow(420, 226, 20);
    p.deer(pick(doe.eat, 0), 420, 226, false);
    scrap(p, '#24305a', 446, 214, 14, 9);
  });
  p.flush();
  // bits of clothes everywhere
  scrap(p, '#222228', 272, 274, 10, 6);
  scrap(p, '#24305a', 520, 252, 12, 7);
  scrap(p, '#222228', 90, 270, 9, 6);
  sock(p, 196, 268, 1);
  // dazed stars over our heads
  for (const [sx, sy] of [
    [204, 214],
    [222, 206],
    [348, 236],
    [366, 228],
  ] as const)
    sparkle(p, sx, sy, '#ffd257');
  return finish(canvas);
}

export const INTRO_PAGES: readonly CutscenePage[] = [
  {
    place: t('NARA STATION'),
    name: t('TWO RACES'),
    story: t(
      'Out of Nara Station, two races are on. On one side, the Nara Marathon. On the other, a sprint between tourists holding senbei and the deer chasing them, very, very excited.',
    ),
    picture: stationPicture,
    pan: [0, 100],
  },
  {
    place: t('NARA'),
    name: t("ARIEL'S APPROACH"),
    story: t(
      "Ariel's opinion of deer remains unchanged. He has taken the approach of Clouseau, his family's little Havanese: deer are to be barked at, not engaged with.",
    ),
    picture: barkPicture,
    pan: [25, 70],
    leaves: 3,
  },
  {
    place: t('THE SENBEI STALL'),
    name: t('THE VENDOR'),
    story: t(
      "The senbei vendor sweeps two bucks apart with his broom. 'They've been getting spicy lately,' he says, and sells us a stack of senbei anyway. Get rid of them fast, and get to Todaiji.",
    ),
    picture: vendorPicture,
    pan: [90, 78],
    leaves: 3,
  },
];

export const WIN_PAGE: CutscenePage = {
  place: t('TODAIJI'),
  name: t('PURIFIED'),
  story: t(
    'We made it to the Daibutsuden. At the great incense burner we waft the smoke over ourselves and come out purified, and the deer have nothing left to want from us.',
  ),
  picture: winPicture,
  pan: [40, 62],
  leaves: 5,
};

export const LOSE_PAGE: CutscenePage = {
  place: t('THE ROADSIDE'),
  name: t('MUNCHED'),
  story: t('We were found at the side of the road, with the deer eating our clothes.'),
  picture: losePicture,
  pan: [30, 65],
};
