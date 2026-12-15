// narumble: how a fighter is drawn. The deer come from their sprite sheets (deer.ts), the
// people from theirs (people.ts); this picks the frame for each pose.
import { spriteArtist } from '../shikattacku/sprites';
import { DEER_FRAME, DEER_SPECIAL, DEER_TALL, drawDeerFrame, isDeer, type DeerId } from './deer';
import type { CrackKind, FighterDef, Sheet, Special } from './data';
import { FRAME, drawFrame, standing } from './people';
import { AURA, FX, HEAD_RING, drawFx } from './effects';
import type { LinkName, Pose, Secret } from './fight';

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
  /** One frame of a deer's sheet to draw, whatever the pose. */
  look?: number;
  /** Which hit of a combo this is. */
  chain?: number;
  /** The secret move being done, if any. */
  move?: Secret | null;
  /** This swing is a counter. */
  riposte?: boolean;
  /** Which named hit of a string this is, if it is one. */
  link?: LinkName | null;
  /** Running, after forward was pressed twice. */
  dashing?: boolean;
  /** The guard has just stopped a blow dead. */
  perfect?: boolean;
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

/** The sheet a deer is drawn from: its own, or the plain fawn's for anything else. */
function deerId(def: FighterDef): DeerId {
  return isDeer(def.id) ? def.id : 'kojika';
}

function deerFrame(id: DeerId, view: View, special: Special): number {
  const { pose, t, clock } = view;
  const cracked = view.cracked ?? null;
  const step = Math.floor(clock * 8) % 2;
  // three of the gang share a sheet: where the others have flat-out and dizzy frames, it has
  // the tall one and the round one
  const flat = id === 'gang' ? DEER_FRAME.hurt : DEER_FRAME.down,
    dizzy = id === 'gang' ? DEER_FRAME.hurt : DEER_FRAME.dizzy;
  switch (pose) {
    case 'idle':
    case 'getup':
      if (cracked !== null) return DEER_FRAME.cracked + (Math.floor(clock * 6) % 2);
      return DEER_FRAME.ready + (Math.floor(clock * 3) % 2);
    case 'walk':
      return DEER_FRAME.walk + step;
    case 'jump':
      return view.air === true ? DEER_FRAME.airHit : DEER_FRAME.jump;
    case 'guard':
    case 'bow':
      return DEER_FRAME.guard;
    case 'hit':
      if (t < 0.08) return DEER_FRAME.windup;
      if (t >= 0.24) return DEER_FRAME.ready;
      // the last hit of a combo is the leaping one
      if (view.chain === 2) return DEER_FRAME.airHit;
      return cracked === null ? DEER_FRAME.hit : DEER_FRAME.crackedHit;
    case 'hurt':
      return DEER_FRAME.hurt;
    case 'down':
      return flat;
    case 'dizzy':
    case 'sit':
      return dizzy;
    case 'crash':
      return DEER_FRAME.comedown;
    case 'munch':
      return t < 0.5 ? DEER_FRAME.gobble : DEER_FRAME.kick;
    case 'win':
      return DEER_FRAME.win + (Math.floor(clock * 2) % 2);
    case 'finish':
      return DEER_FRAME.finish + Math.min(2, Math.floor(t / 0.9));
    case 'special': {
      const frames = DEER_SPECIAL[id];
      const last = frames.length - 1;
      let at = 0;
      if (t >= special.startup) {
        if (special.kind === 'dash') {
          // the golden charge has a frame of its own
          if (cracked === 'golden') return DEER_FRAME.crackedHit;
          at = Math.max(1, last - 1) + (Math.floor(clock * 10) % 2);
        } else at = 1 + Math.floor((t - special.startup) / 0.16);
      }
      return frames[Math.min(last, at)] ?? DEER_FRAME.ready;
    }
  }
}

/** How big a deer is next to a plain one, for its shadow and what goes round it. */
export function deerSize(def: FighterDef): number {
  return DEER_TALL[deerId(def)] / 40;
}

function drawDeer(ctx: CanvasRenderingContext2D, view: View): void {
  const { def, pose, t } = view;
  const id = deerId(def);
  const special = view.special ?? def.special;
  const frame = view.look ?? deerFrame(id, view, special);
  const cracked = view.cracked ?? null;
  const shake = Math.floor(view.clock * 30) % 2 === 0 ? 1 : -1;
  let x = view.x,
    y = view.y;
  if (pose === 'hit' && t >= 0.08 && t < 0.22) x += view.face * 5;
  if (pose === 'hurt') x += shake;
  if (pose === 'win') y -= Math.floor(view.clock * 4) % 2 === 0 ? 2 : 0;
  // cracked up: it cannot keep still
  if (cracked !== null && pose !== 'crash' && pose !== 'down' && pose !== 'munch') {
    x += shake;
    if (cracked === 'zoomies' || cracked === 'always' || cracked === 'giggles')
      y -= Math.floor(view.clock * 14) % 2;
    if (cracked === 'golden') y -= 2 + Math.round(Math.sin(view.clock * 5) * 1.5);
  }
  const tall = DEER_TALL[id];
  const shown = cracked !== null && pose !== 'down' && pose !== 'munch';
  // some crackle while they are cracked up
  const aura = cracked === null ? undefined : AURA[cracked];
  if (shown && aura !== undefined && pose !== 'crash')
    // the golden one is a solid glow, so it is kept small and faint behind the stag
    drawFx(
      ctx,
      aura + (Math.floor(view.clock * 10) % 3),
      x,
      y - tall * (cracked === 'golden' ? 0.45 : 0.55),
      tall * (cracked === 'golden' ? 1.15 : 1.6),
      cracked === 'golden' ? 0.5 : 0.85,
    );
  drawDeerFrame(ctx, id, frame, x, y, view.face);
  if (shown)
    drawFx(
      ctx,
      pose === 'crash' ? FX.sleep : HEAD_RING[cracked],
      x + (pose === 'crash' ? 0 : view.face * tall * 0.2),
      pose === 'crash' ? y - tall * 0.6 : y - tall + 2 + Math.sin(view.clock * 9),
      24,
    );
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
      if (view.dashing === true) return FRAME.dash + 1 + (Math.floor(clock * 12) % 2);
      return FRAME.walk + step;
    case 'jump':
      if (view.move === 'dive') return FRAME.dive;
      return view.air === true ? FRAME.airHit : FRAME.jump;
    case 'guard':
      return view.perfect === true ? FRAME.perfect : FRAME.guard;
    case 'bow':
      return FRAME.guard;
    case 'hit':
      if (view.move === 'break')
        return t < 0.22 ? FRAME.shove : t < 0.4 ? FRAME.shove + 1 : FRAME.shove + 2;
      if (view.move === 'slide') return t < 0.3 ? FRAME.slide : FRAME.launch;
      if (view.move === 'launch')
        return t < 0.08 ? FRAME.launch : t < 0.3 ? FRAME.launch + 1 : FRAME.ready;
      if (view.riposte === true)
        return t < 0.08 ? FRAME.counter : t < 0.28 ? FRAME.counter + 1 : FRAME.ready;
      switch (view.link) {
        case 'heavy':
          return t < 0.12 ? FRAME.shove : t < 0.3 ? FRAME.shove + 1 : FRAME.shove + 2;
        case 'upper':
          return t < 0.08 ? FRAME.launch : t < 0.3 ? FRAME.launch + 1 : FRAME.ready;
        case 'slam':
          return t < 0.12 ? FRAME.hit3 : t < 0.32 ? FRAME.hit3 + 1 : FRAME.ready;
        case 'sweep':
          return t < 0.26 ? FRAME.slide : FRAME.launch;
        case 'juggle':
          return t < 0.06 ? FRAME.launch : t < 0.26 ? FRAME.launch + 1 : FRAME.ready;
        case null:
        case undefined:
          break;
      }
      if (view.chain === 1) return t < 0.06 ? FRAME.windup : t < 0.24 ? FRAME.hit2 : FRAME.ready;
      if (view.chain === 2) return t < 0.08 ? FRAME.hit3 : t < 0.28 ? FRAME.hit3 + 1 : FRAME.ready;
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
        case 'dazzle':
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
  return DEER_TALL[deerId(def)];
}

/** One deer of a herd, galloping. */
const HERD: Record<'buck' | 'doe' | 'fawn', DeerId> = {
  buck: 'oyabun',
  doe: 'mogu',
  fawn: 'kojika',
};
export function drawRunningDeer(
  ctx: CanvasRenderingContext2D,
  kind: 'buck' | 'doe' | 'fawn' | DeerId,
  x: number,
  y: number,
  face: 1 | -1,
  clock: number,
): void {
  const id = kind === 'buck' || kind === 'doe' || kind === 'fawn' ? HERD[kind] : kind;
  drawDeerFrame(ctx, id, DEER_FRAME.walk + (Math.floor(clock * 12) % 2), x, y, face);
}

export function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  artist(ctx).drawShadow(x, y, r);
}
