// narumble: how a fighter is drawn. The deer come from Shikattacku's sprite atlas, the people
// from their own sprite sheets (people.ts); this picks the frame for each pose.
import { DEER_FRAMES, spriteArtist } from '../shikattacku/sprites';
import { SCALE, type CrackKind, type FighterDef, type Sheet, type Special } from './data';
import { FRAME, drawFrame, standing } from './people';
import type { Pose } from './fight';

/** A pose a fighter can be drawn in: the ones a fight has, plus two for the finishing moves. */
export type Stance = Pose | 'bow' | 'sit' | 'finish';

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
  /** Hitting in the air. */
  air?: boolean;
  /** How far the feet are off the ground. */
  lift?: number;
  /** What a deer is cracked up on, if anything. */
  cracked?: CrackKind | null;
  /** The special being used, when it is not the fighter's first. */
  special?: Special;
}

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

function deerFrame(
  def: FighterDef,
  pose: Stance,
  t: number,
  clock: number,
  special: Special,
): number {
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
    case 'crash':
      return frames.rest;
    case 'munch':
      return Math.floor(clock * 10) % 2 === 0 ? frames.bow : frames.look;
    case 'win':
      return Math.floor(clock * 4) % 2 === 0 ? frames.rear : frames.idle2;
    case 'bow':
      return frames.bow2 ?? frames.bow;
    case 'finish':
      return Math.floor(clock * 12) % 2 === 0 ? frames.look : frames.idle2;
    case 'special':
      if (special.kind === 'dash')
        return t < special.startup ? frames.rear : beat(frames.charge, 12);
      return Math.floor(clock * 12) % 2 === 0 ? frames.look : frames.idle2;
  }
}

/**
 * A deer with a look of its own (mangy, dark, white, golden...): the plain deer is drawn aside,
 * washed over with its colour, and then put on the screen at its size.
 */
const PAD_W = 80,
  PAD_H = 70;
let scratch: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
const PATCHES: readonly (readonly [number, number, number])[] = [
  [20, 24, 4],
  [31, 30, 3],
  [38, 22, 3],
  [26, 36, 2],
  [43, 31, 2],
  [15, 31, 2],
];
function coated(frame: number, tint: string | undefined, mangy: boolean): HTMLCanvasElement | null {
  if (scratch === null) {
    const canvas = document.createElement('canvas');
    canvas.width = PAD_W * SCALE;
    canvas.height = PAD_H * SCALE;
    const made = canvas.getContext('2d');
    if (made === null) return null;
    made.imageSmoothingEnabled = false;
    made.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    scratch = { canvas, ctx: made };
  }
  const { canvas, ctx } = scratch;
  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, PAD_W, PAD_H);
  artist(ctx).drawDeer(frame, PAD_W / 2, PAD_H - 1, false);
  ctx.globalCompositeOperation = 'source-atop';
  if (mangy) {
    // bald patches and dull fur
    const left = PAD_W / 2 - 30,
      top = PAD_H - 50;
    ctx.fillStyle = 'rgba(96,88,84,.42)';
    ctx.fillRect(0, 0, PAD_W, PAD_H);
    ctx.fillStyle = '#d9a39a';
    for (const [x, y, r] of PATCHES) ctx.fillRect(left + x - r, top + y - r + 1, r * 2, r * 2 - 2);
    ctx.fillStyle = '#6a5a4c';
    for (const [x, y] of PATCHES) ctx.fillRect(left + x + 3, top + y - 5, 1, 3);
  }
  if (tint !== undefined) {
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, PAD_W, PAD_H);
  }
  return canvas;
}

/** What goes round a cracked-up deer's head: a different colour for each kind of cracked. */
const BUZZ: Record<CrackKind, string> = {
  zoomies: '#9fd8ff',
  munchies: '#ffb46a',
  giggles: '#ffb7c8',
  itchies: '#d0c4b0',
  bigeyes: '#c8a0ff',
  stubborn: '#ff7a6a',
  frenzy: '#ffd257',
  rage: '#ff5a4a',
  always: '#ffe24a',
  golden: '#fff2a0',
};
const GOLD = 'rgba(255,190,30,.55)';

/** How big a deer is drawn. */
export function deerSize(def: FighterDef): number {
  return def.coat?.size ?? 1;
}

function drawDeer(ctx: CanvasRenderingContext2D, view: View): void {
  const { def, pose, t } = view;
  const special = view.special ?? def.special;
  const frame = deerFrame(def, pose, t, view.clock, special);
  const cracked = view.cracked ?? null;
  const shake = Math.floor(view.clock * 30) % 2 === 0 ? 1 : -1;
  let x = view.x,
    y = view.y;
  if (pose === 'hit' && t >= 0.08 && t < 0.22) x += view.face * 5;
  if (pose === 'hurt') x += shake;
  if (pose === 'special' && special.kind !== 'dash') x += shake;
  if (pose === 'win') y -= Math.floor(view.clock * 4) % 2 === 0 ? 3 : 0;
  // cracked up: it cannot keep still
  if (cracked !== null && pose !== 'crash' && pose !== 'down') {
    x += shake;
    if (cracked === 'zoomies' || cracked === 'always' || cracked === 'giggles')
      y -= Math.floor(view.clock * 14) % 2;
    if (cracked === 'golden') y -= 2 + Math.round(Math.sin(view.clock * 5) * 1.5);
  }
  const size = deerSize(def);
  const tint = cracked === 'golden' ? GOLD : def.coat?.tint;
  if (def.mangy === true || tint !== undefined || size !== 1) {
    const picture = coated(frame, tint, def.mangy === true);
    if (picture === null) return;
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.scale(view.face < 0 ? -size : size, size);
    ctx.drawImage(picture, -PAD_W / 2, -(PAD_H - 1), PAD_W, PAD_H);
    ctx.restore();
  } else artist(ctx).drawDeer(frame, x, y, view.face < 0);
  if (cracked !== null && pose !== 'down') {
    const top = y - headHeight(def) + 4;
    ctx.fillStyle = BUZZ[cracked];
    if (pose === 'crash') {
      // the comedown: little puffs of sleep drifting up
      for (let puff = 0; puff < 3; puff++) {
        const rise = (view.clock * 14 + puff * 9) % 27;
        ctx.fillRect(Math.round(x + 8 + puff * 4), Math.round(y - 20 - rise), 3, 2);
      }
    } else
      for (let spark = 0; spark < 5; spark++) {
        const turn = view.clock * 9 + (spark * Math.PI * 2) / 5;
        ctx.fillRect(
          Math.round(x + view.face * 10 * size + Math.cos(turn) * 13),
          Math.round(top + Math.sin(turn) * 7),
          2,
          2,
        );
      }
  }
}

/* ---------- the people ---------- */

function personFrame(sheet: Sheet, def: FighterDef, view: View): number {
  const { pose, t, clock } = view;
  const step = Math.floor(clock * 8) % 2;
  switch (pose) {
    case 'idle':
    case 'getup':
      // behind the front pack while it still shrugs off hits
      if (view.front === true) return FRAME.special + 2;
      return FRAME.ready + (Math.floor(clock * 3) % 2);
    case 'walk':
      if (view.front === true) return FRAME.special + 2 + step;
      return FRAME.walk + step;
    case 'jump':
      return view.air === true ? FRAME.airHit : FRAME.jump;
    case 'guard':
    case 'bow':
      return FRAME.guard;
    case 'hit':
      return t < 0.08 ? FRAME.windup : t < 0.24 ? FRAME.hit : FRAME.ready;
    case 'hurt':
      return FRAME.hurt;
    case 'down':
      return FRAME.down;
    case 'dizzy':
    case 'sit':
    case 'crash':
      return FRAME.dizzy;
    case 'munch':
      return FRAME.ready;
    case 'win':
      return FRAME.win + (Math.floor(clock * 2) % 2);
    case 'finish':
      return FRAME.finish + Math.min(sheet.finish - 1, Math.floor(t / 0.9));
    case 'special': {
      const special = def.special;
      const last = sheet.special - 1;
      if (t < special.startup) return FRAME.special;
      switch (special.kind) {
        case 'dash':
          // the run, then the skid
          if (t >= special.startup + (special.seconds ?? 0.4)) return FRAME.special + last;
          return FRAME.special + 1 + (Math.floor(clock * 10) % Math.max(1, last - 1));
        case 'shield':
          return t < 0.75 ? FRAME.special + 2 + step : FRAME.special + 2;
        case 'bounce':
          // up, over, flat on the belly
          if ((view.lift ?? 0) <= 0 && t > 0.4) return FRAME.special + 2;
          return t < 0.5 ? FRAME.special : FRAME.special + 1;
        case 'cloud':
        case 'scatter':
        case 'summon':
        case 'wave':
          return FRAME.special + Math.min(last, 1 + Math.floor((t - special.startup) / 0.16));
      }
    }
  }
}

/** Draws a fighter with their feet at (view.x, view.y). */
export function drawFighter(ctx: CanvasRenderingContext2D, view: View): void {
  const sheet = view.def.sheet;
  if (sheet === undefined) drawDeer(ctx, view);
  else
    drawFrame(
      ctx,
      sheet.id,
      personFrame(sheet, view.def, view),
      view.x,
      view.y,
      view.face,
      sheet.size,
    );
}

/** A fighter's face for the fighter-select screen: the sheet's portrait, or the whole deer. */
export function drawPortrait(
  ctx: CanvasRenderingContext2D,
  def: FighterDef,
  x: number,
  y: number,
  clock: number,
): void {
  if (def.sheet === undefined) drawDeer(ctx, { def, x, y, face: 1, pose: 'idle', t: 0, clock });
  else drawFrame(ctx, def.sheet.id, FRAME.portrait, x, y, 1, 0.92);
}

/** Svetlana's husband, walking in and then delivering his big bop. */
export function drawBoris(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  face: 1 | -1,
  bopping: boolean,
): void {
  drawFrame(ctx, 'svetlana', bopping ? FRAME.borisBop : FRAME.borisWalk, x, y, face, 1);
}

/** How high a fighter's head is above their feet, for what floats over it. */
export function headHeight(def: FighterDef): number {
  if (def.sheet !== undefined) return standing(def.sheet.size);
  return (def.body === 'fawn' ? 30 : 44) * deerSize(def);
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
