// narumble: how a fighter is drawn. The deer come from Shikattacku's sprite atlas; the people are
// drawn in code, block by block with a dark outline, until their sprite sheets arrive.
import { DEER_FRAMES, spriteArtist } from '../shikattacku/sprites';
import { SCALE, type FighterDef, type Look } from './data';
import type { Pose } from './fight';

/** A pose a fighter can be drawn in: the ones a fight has, plus two for the finishing moves. */
export type Stance = Pose | 'bow' | 'sit';

export interface View {
  def: FighterDef;
  x: number;
  /** Where the feet are, in world pixels down the screen. */
  y: number;
  face: 1 | -1;
  pose: Stance;
  /** Seconds in this pose. */
  t: number;
  /** Seconds since the game began, for anything that loops. */
  clock: number;
  /** The backpack is worn on the front. */
  front?: boolean;
}

const INK = '#1a1210';
/** People are drawn this much smaller than their blocks are laid out, to stand right by the deer. */
const PERSON = 0.85;

/** A block of a figure: colour, x, y, width, height, and true for a detail with no outline. */
type Part = readonly [colour: string, x: number, y: number, w: number, h: number, detail?: boolean];

const artists = new WeakMap<CanvasRenderingContext2D, ReturnType<typeof spriteArtist>>();
function artist(ctx: CanvasRenderingContext2D): ReturnType<typeof spriteArtist> {
  let made = artists.get(ctx);
  if (made === undefined) {
    made = spriteArtist(ctx);
    artists.set(ctx, made);
  }
  return made;
}

/* ---------- the deer ---------- */

function deerFrame(def: FighterDef, pose: Stance, t: number, clock: number): number {
  const frames = DEER_FRAMES[def.body === 'human' ? 'doe' : def.body];
  const beat = (list: readonly number[], rate: number): number =>
    list[Math.floor(clock * rate) % list.length] ?? frames.idle;
  switch (pose) {
    case 'idle':
    case 'getup':
      return Math.floor(clock * 2) % 2 === 0 ? frames.idle : frames.idle2;
    case 'walk':
      return beat(frames.walk, 8);
    case 'jump':
      return frames.charge[0] ?? frames.idle;
    case 'guard':
      return frames.bow;
    case 'hit':
      return t < 0.08 ? frames.look : (frames.bow2 ?? frames.bow);
    case 'hurt':
      return frames.look;
    case 'down':
    case 'dizzy':
    case 'sit':
      return frames.rest;
    case 'win':
      return Math.floor(clock * 4) % 2 === 0 ? frames.rear : frames.idle2;
    case 'bow':
      return frames.bow2 ?? frames.bow;
    case 'special':
      if (def.special.kind === 'dash')
        return t < def.special.startup ? frames.rear : beat(frames.charge, 12);
      return Math.floor(clock * 12) % 2 === 0 ? frames.look : frames.idle2;
  }
}

/** The mangy deer: the doe, drawn aside and then gone over with bald patches and dull fur. */
let scruff: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
const PATCHES: readonly (readonly [number, number, number])[] = [
  [20, 24, 4],
  [31, 30, 3],
  [38, 22, 3],
  [26, 36, 2],
  [43, 31, 2],
  [15, 31, 2],
];
function mangy(frame: number): HTMLCanvasElement | null {
  if (scruff === null) {
    const canvas = document.createElement('canvas');
    canvas.width = 60 * SCALE;
    canvas.height = 50 * SCALE;
    const made = canvas.getContext('2d');
    if (made === null) return null;
    made.imageSmoothingEnabled = false;
    made.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    scruff = { canvas, ctx: made };
  }
  const { canvas, ctx } = scruff;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, 60, 50);
  artist(ctx).drawDeer(frame, 30, 49, false);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(96,88,84,.42)';
  ctx.fillRect(0, 0, 60, 50);
  ctx.fillStyle = '#d9a39a';
  for (const [x, y, r] of PATCHES) ctx.fillRect(x - r, y - r + 1, r * 2, r * 2 - 2);
  ctx.fillStyle = '#6a5a4c';
  for (const [x, y] of PATCHES) ctx.fillRect(x + 3, y - 5, 1, 3);
  return canvas;
}

function drawDeer(ctx: CanvasRenderingContext2D, view: View): void {
  const { def, pose, t } = view;
  const frame = deerFrame(def, pose, t, view.clock);
  let x = view.x,
    y = view.y;
  if (pose === 'hit' && t >= 0.08 && t < 0.22) x += view.face * 5;
  if (pose === 'hurt') x += Math.floor(view.clock * 30) % 2 === 0 ? 1 : -1;
  if (pose === 'special' && def.special.kind !== 'dash')
    x += Math.floor(view.clock * 30) % 2 === 0 ? 1 : -1;
  if (pose === 'win') y -= Math.floor(view.clock * 4) % 2 === 0 ? 3 : 0;
  if (def.mangy === true) {
    const picture = mangy(frame);
    if (picture === null) return;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    if (view.face < 0) ctx.scale(-1, 1);
    ctx.drawImage(picture, -30, -49, 60, 50);
    ctx.restore();
  } else artist(ctx).drawDeer(frame, x, y, view.face < 0);
}

/* ---------- the people ---------- */

/** A pixel disc as rows of blocks. */
function disc(parts: Part[], colour: string, cx: number, cy: number, r: number): void {
  for (let dy = -r; dy <= r; dy++) {
    const halfWidth = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)));
    // two deep, so rows still meet when the figure is drawn smaller
    if (halfWidth > 0) parts.push([colour, cx - halfWidth, cy + dy, halfWidth * 2, dy < r ? 2 : 1]);
  }
}

const WOOD = '#b98a4a',
  STRAW = '#e6c45a',
  WHITE = '#f4f0e6',
  GOLD = '#ffd257';

function person(look: Look, view: View): Part[] {
  const { pose, t, clock } = view;
  const parts: Part[] = [];
  const add = (c: string, x: number, y: number, w: number, h: number, detail = false): void => {
    parts.push([c, x, y, w, h, detail]);
  };
  const extra = look.extra;
  const sitting = pose === 'dizzy' || pose === 'sit';
  const swinging = pose === 'hit' && t >= 0.08 && t < 0.24;
  const windup = pose === 'hit' && t < 0.08;
  const bowing = pose === 'bow';
  const stride = pose === 'walk' ? (Math.floor(clock * 8) % 2 === 0 ? 3 : -3) : 0;
  const bob = pose === 'idle' && Math.floor(clock * 3) % 2 === 0 ? 1 : 0;
  /** How far the body sits below where it stands, and leans forward. */
  const dy = sitting ? 9 : pose === 'guard' ? 2 : bowing ? 6 : -bob;
  const dx = swinging ? 2 : pose === 'hurt' ? -2 : bowing ? 5 : 0;
  const hand = extra === 'mascot' ? WHITE : look.skin;
  const robe = extra === 'monk';

  // things carried on the back go first
  if (extra === 'pack' && view.front !== true) {
    add('#c8643a', -20 + dx, -35 + dy, 12, 24);
    add('#7ab8e0', -20 + dx, -39 + dy, 12, 4);
  }
  if (extra === 'broom' && !swinging && pose !== 'idle' && pose !== 'walk' && pose !== 'guard') {
    add(WOOD, -12, -52 + dy, 2, 40);
    add(STRAW, -14, -16 + dy, 6, 8);
  }

  // legs
  if (sitting) {
    add(look.bottom, 0, -6, 13, 6);
    add(look.shoes, 13, -8, 3, 8);
  } else if (robe) {
    add(look.top, -8, -13, 16, 11);
    add(look.shoes, -7 + stride, -2, 6, 2);
    add(look.shoes, 2 - stride, -2, 6, 2);
  } else {
    const tall = pose === 'jump' ? 7 : 11;
    add(look.bottom, -6 - stride, -tall - 1, 5, tall);
    add(look.bottom, 1 + stride, -tall - 1, 5, tall);
    add(look.shoes, -6 - stride, -2, 6, 2);
    add(look.shoes, 1 + stride, -2, 6, 2);
  }

  // body
  add(look.top, -8 + dx, -30 + dy, 16, 19);
  if (extra === 'bag') {
    add(look.top, -8 + dx, -13 + dy, 16, sitting ? 4 : 7);
    add('#fff8ea', -9 + dx, -32 + dy, 18, 4);
  }
  if (extra === 'broom') add(look.bottom, -6 + dx, -26 + dy, 13, 15, true);
  if (extra === 'bib') {
    add(WHITE, -5 + dx, -27 + dy, 11, 9, true);
    add(INK, -1 + dx, -25 + dy, 4, 4, true);
  }
  if (extra === 'cap') {
    add(WHITE, -8 + dx, -25 + dy, 16, 2, true);
    add(WHITE, -8 + dx, -20 + dy, 16, 2, true);
  }
  if (extra === 'pack') add('#1c1c24', 1 + dx, -25 + dy, 5, 4, true);
  if (extra === 'monk') add('#d9a520', -8 + dx, -24 + dy, 16, 3, true);
  if (extra === 'boris') add(WHITE, -8 + dx, -30 + dy, 2, 19, true);
  if (extra === 'mascot') add(WHITE, -2 + dx, -30 + dy, 4, 19, true);

  // head
  const hx = dx + (bowing ? 4 : 0),
    hy = dy + (bowing ? 6 : 0);
  if (extra === 'mascot') {
    add('#8a5a2a', -7 + hx, -57 + hy, 3, 6);
    add('#8a5a2a', 4 + hx, -57 + hy, 3, 6);
    disc(parts, look.skin, hx, -41 + hy, 13);
    add(WHITE, -12 + hx, -49 + hy, 24, 3, true);
  } else {
    add(look.skin, -9 + hx, -47 + hy, 18, 17);
    add(look.hair, -9 + hx, -49 + hy, 18, 5);
    if (!robe) add(look.hair, -10 + hx, -47 + hy, 4, 11);
  }
  // face
  const shut = pose === 'hurt' || sitting || pose === 'down' || bowing;
  if (shut) {
    add(INK, hx, -39 + hy, 4, 1, true);
    add(INK, 5 + hx, -39 + hy, 4, 1, true);
  } else {
    add(INK, 1 + hx, -40 + hy, 2, 3, true);
    add(INK, 6 + hx, -40 + hy, 2, 3, true);
  }
  if (pose === 'win' || extra === 'mascot') add(INK, 2 + hx, -34 + hy, 6, 1, true);
  else if (swinging || pose === 'hurt') add(INK, 4 + hx, -35 + hy, 3, 2, true);
  else add(INK, 4 + hx, -34 + hy, 3, 1, true);
  // what is worn on the head
  if (extra === 'broom' || extra === 'boris') {
    add('#2a2a34', -9 + hx, -50 + hy, 18, 5);
    add('#2a2a34', 8 + hx, -46 + hy, 5, 2);
    if (extra === 'broom') add('#c8c8d0', 3 + hx, -36 + hy, 6, 2, true);
  }
  if (extra === 'bib') add(WHITE, -9 + hx, -45 + hy, 18, 2, true);
  if (extra === 'cap') {
    add('#3a6ad0', -10 + hx, -50 + hy, 19, 6);
    add('#3a6ad0', -14 + hx, -46 + hy, 5, 2);
    add('#8a5a2a', -4 + hx, -55 + hy, 2, 5);
    add('#8a5a2a', 3 + hx, -55 + hy, 2, 5);
  }
  if (extra === 'pack') {
    add('#e8d8a0', -8 + hx, -52 + hy, 16, 5);
    add('#e8d8a0', -13 + hx, -48 + hy, 26, 2);
  }
  if (extra === 'bag') add('#2a2a34', -2 + hx, -49 + hy, 11, 2, true);

  // arms, and what they hold
  const sleeve = look.top;
  if (windup) {
    add(sleeve, -13 + dx, -27 + dy, 7, 5);
  } else if (swinging) {
    add(sleeve, 4 + dx, -28 + dy, 11, 5);
    add(hand, 15 + dx, -29 + dy, 5, 6);
  } else if (pose === 'guard') {
    add(sleeve, 5 + dx, -34 + dy, 5, 12);
    add(hand, 5 + dx, -38 + dy, 5, 4);
  } else if (pose === 'hurt' || pose === 'down') {
    add(sleeve, -14 + dx, -35 + dy, 6, 5);
    add(sleeve, 8 + dx, -35 + dy, 6, 5);
  } else if (pose === 'win') {
    add(sleeve, -13 + dx, -43 + dy, 4, 14);
    add(sleeve, 9 + dx, -43 + dy, 4, 14);
    add(hand, -13 + dx, -47 + dy, 4, 4);
    add(hand, 9 + dx, -47 + dy, 4, 4);
  } else if (pose === 'special') {
    add(sleeve, 5 + dx, -34 + dy, 11, 5);
    add(hand, 16 + dx, -35 + dy, 4, 6);
    if (extra === 'broom') add(sleeve, -16 + dx, -34 + dy, 9, 5);
  } else {
    add(sleeve, dx, -28 + dy, 5, 10);
    add(hand, dx, -18 + dy, 5, 3);
  }

  if (extra === 'broom') {
    if (swinging) {
      add(WOOD, 8 + dx, -27 + dy, 24, 2);
      add(STRAW, 31 + dx, -30 + dy, 7, 8);
    } else if (pose === 'idle' || pose === 'walk' || pose === 'guard') {
      add(WOOD, 9 + dx, -50 + dy, 2, 42 - dy);
      add(STRAW, 7 + dx, -9, 6, 8);
    }
  }
  if (extra === 'pack' && view.front === true) {
    add('#c8643a', 6 + dx, -36 + dy, 13, 26);
    add('#7ab8e0', 6 + dx, -40 + dy, 13, 4);
    add('#a04a26', 9 + dx, -28 + dy, 7, 8, true);
  }
  if (extra === 'bag') {
    const bx = swinging ? 19 : pose === 'special' ? -12 : 5,
      by = swinging ? -31 : -16;
    add('#b8763a', bx + dx, by + dy, 10, 8);
    add(GOLD, bx + 4 + dx, by + 2 + dy, 3, 2, true);
    add('#d9a860', bx + 2 + dx, by - 2 + dy, 6, 2, true);
  }
  if (extra === 'monk') {
    const bell: readonly [number, number] =
      pose === 'special' ? [16, -43] : swinging ? [20, -30] : [0, -15];
    add(GOLD, bell[0] + dx, bell[1] + dy, 5, 6);
  }
  return parts;
}

function drawPerson(ctx: CanvasRenderingContext2D, look: Look, view: View): void {
  const parts = person(look, view);
  ctx.save();
  let y = view.y;
  if (view.pose === 'win') y -= Math.floor(view.clock * 4) % 2 === 0 ? 3 : 0;
  ctx.translate(Math.round(view.x), Math.round(y));
  ctx.scale(view.face * look.size * PERSON, look.size * PERSON);
  if (view.pose === 'down') {
    // flat on their back, head away from whoever knocked them over
    ctx.translate(8, -7);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.fillStyle = INK;
  for (const [, x, top, w, h, detail] of parts)
    if (detail !== true) ctx.fillRect(x - 1, top - 1, w + 2, h + 2);
  for (const [colour, x, top, w, h] of parts) {
    ctx.fillStyle = colour;
    ctx.fillRect(x, top, w, h);
  }
  ctx.restore();
}

/** Draws a fighter with their feet at (view.x, view.y). */
export function drawFighter(ctx: CanvasRenderingContext2D, view: View): void {
  if (view.def.look === undefined) drawDeer(ctx, view);
  else drawPerson(ctx, view.def.look, view);
}

/** Draws a person who isn't a fighter (the husband). */
export function drawLook(ctx: CanvasRenderingContext2D, look: Look, view: View): void {
  drawPerson(ctx, look, view);
}

/** How high a fighter's head is above their feet, for what floats over it. */
export function headHeight(def: FighterDef): number {
  if (def.look !== undefined) return 52 * def.look.size * PERSON;
  return def.body === 'fawn' ? 30 : 44;
}

/** One deer of a herd, galloping. */
export function drawRunningDeer(
  ctx: CanvasRenderingContext2D,
  kind: 'buck' | 'doe' | 'fawn',
  x: number,
  y: number,
  face: 1 | -1,
  clock: number,
): void {
  const frames = DEER_FRAMES[kind].charge;
  artist(ctx).drawDeer(frames[Math.floor(clock * 12) % frames.length] ?? 0, x, y, face < 0);
}

/** Ariel or Arielle at ringside, from Shikattacku's people. */
export function drawWatcher(
  ctx: CanvasRenderingContext2D,
  frame: number,
  x: number,
  y: number,
): void {
  artist(ctx).drawPerson(frame, x, y, 0);
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  artist(ctx).drawShadow(x, y, r);
}
