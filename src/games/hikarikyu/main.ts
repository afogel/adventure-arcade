// Hikarikyu: one rainy evening at the light show in Hama-rikyu Gardens. Six corners of the
// garden, each full of tall eggs of light. Touch an egg with one of your three lights (red, green,
// blue) and the light ripples out: to the eggs it resonates with, and through any tree it reaches
// to the eggs under that tree. Light only adds, and colours mix (red + blue = peony). Light every
// egg the colour it wishes for. Each touch is five minutes, and the gates close at 21:15, so the
// fewer touches the better: hold an egg first to see exactly where its light will go.
//
// The gardens and colours are data in gardens.ts, the rules are puzzle.ts, the music music.ts.
// This module has, in order: the world, state, the garden (setting up, touching, undo, tide), the
// frame, input, drawing (which only reads the state) and the HTML overlays.
// Built into one inline script by tools/build-games.mjs.
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, lerp, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import {
  BLUE,
  CHANNELS,
  CLOSE,
  GARDENS,
  GREEN,
  LEVELS,
  MIX_NAME,
  MIX_RGB,
  OPEN,
  RED,
  TOUCH_MINUTES,
  WALK_MINUTES,
} from './gardens';
import type { Channel, GardenDef, Level, Mask, TreeDef } from './gardens';
import { buildGraph, makePuzzle, reach } from './puzzle';
import type { Graph, Tide } from './puzzle';
import { bloomTones, eggTone, startMusic, tickMusic } from './music';

/* ---------- the world ---------- */

/** The world is 320x480, drawn at 2x on the 640x960 canvas, with no smoothing: big pixels. */
const WORLD_W = 320;
const WORLD_H = 480;
const SCALE = 2;
/** The light is drawn at half the world's resolution, so glows come out in chunky 16-bit steps. */
const GLOW_DIV = 2;
/** Where the lawn starts (above it: sky, the city in the fog, the far trees). */
const HORIZON = 124;
/** The bottom of the low cloud: tower tops above it vanish into the haze. */
const CLOUD_BASE = 46;
/** How fast a ripple of light travels, world px per second. Slow on purpose. */
const WAVE_SPEED = 110;
/** How quickly colours ease toward what they should be (per second): slow, so they blend. */
const BLEND = 1.5;
/** Seconds the garden blooms before the walk on. */
const BLOOM_TIME = 4.2;
/** A press this close (world px) to an egg's middle picks it. */
const PICK_R = 36;
/** An egg's size (world px) at the middle of the lawn; nearer eggs are bigger. */
const EGG_W = 34;
const EGG_H = 44;
/** Trees no egg has lit yet still catch a little cool uplight, so the garden is never black. */
const TREE_AMBIENT: readonly [number, number, number] = [150, 160, 210];
const TREE_AMBIENT_LIGHT = 0.3;
/** Points: for each garden in bloom, for matching its fewest touches, for one over, for beating it. */
const GARDEN_POINTS = 600;
const PAR_POINTS = 600;
const NEAR_POINTS = 300;
const UNDER_POINTS = 200;
/** For blooming all six: a bonus, and points for every minute left before the gates close. */
const FINISH_POINTS = 1000;
const MINUTE_POINTS = 10;
const MAX_SCORE = 200000;
/** The unlit egg (white fabric in the dark), and the leaves of an unlit tree (three tones). */
const EGG_DARK: readonly [number, number, number] = [118, 112, 150];
const LEAF_DARK: readonly (readonly [number, number, number])[] = [
  [9, 14, 13],
  [16, 26, 22],
  [26, 40, 33],
];

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Hikarikyu: missing ${what}`);
  return value;
}

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

function buttonEl(id: string): HTMLButtonElement {
  const element = byId(id);
  if (!(element instanceof HTMLButtonElement)) throw new Error(`Hikarikyu: #${id} is not a button`);
  return element;
}

function canvasOf(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = need(c.getContext('2d'), '2d context');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

const canvasEl = byId('game');
if (!(canvasEl instanceof HTMLCanvasElement)) throw new Error('Hikarikyu: #game is not a canvas');
const screen = need(canvasEl.getContext('2d'), '2d context');
screen.imageSmoothingEnabled = false;
const stage = byId('stage');
/** Everything is drawn here first, at world size, then blown up 2x. */
const [worldCanvas, ctx] = canvasOf(WORLD_W, WORLD_H);
const [glowCanvas, glow] = canvasOf(WORLD_W / GLOW_DIV, WORLD_H / GLOW_DIV);
const [bgCanvas, bg] = canvasOf(WORLD_W, WORLD_H);
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();
const best = bestScore('hikarikyu.best');

/** A small seeded random, for scenery that should look the same every time (not gameplay). */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type RGB = [number, number, number];

function rgba(c: readonly number[], a = 1): string {
  const [r = 0, g = 0, b = 0] = c;
  return `rgba(${String(Math.round(r))},${String(Math.round(g))},${String(Math.round(b))},${String(Math.round(a * 1000) / 1000)})`;
}

function mixRgb(mask: Mask): readonly [number, number, number] {
  return MIX_RGB[mask & 7] ?? [0, 0, 0];
}

function has(mask: Mask, channel: number): boolean {
  return (mask & channel) !== 0;
}

function bitsOf(mask: number): number[] {
  const out: number[] = [];
  for (let i = 0; mask >> i !== 0; i++) if (((mask >> i) & 1) === 1) out.push(i);
  return out;
}

function hhmm(minutes: number): string {
  const m = Math.min(minutes, 24 * 60 - 1);
  return `${String(Math.floor(m / 60))}:${String(m % 60).padStart(2, '0')}`;
}

/* ---------- state ---------- */

type Mode = 'title' | 'play' | 'bloom' | 'walk' | 'over';

interface Egg {
  x: number;
  /** where it stands (the bottom of the egg) */
  y: number;
  w: number;
  h: number;
  float: boolean;
  /** the light it has (the rules), and the light it shows (the ripple may not have arrived yet) */
  mask: Mask;
  shown: Mask;
  wish: Mask;
  /** the colour it glows right now, easing toward its shown light */
  rgb: RGB;
  /** a bright flash when light arrives, and a shake when it's light it didn't want */
  flash: number;
  shake: number;
  /** 0..1, eases up while it has exactly what it wished for */
  happy: number;
  tone: number;
  /** how far it leans, radians */
  tilt: number;
}

interface Leaf {
  x: number;
  y: number;
  w: number;
  tone: 0 | 1 | 2;
}

interface Tree {
  def: TreeDef;
  mask: Mask;
  shown: Mask;
  rgb: RGB;
  flash: number;
  /** canopy centre */
  cx: number;
  cy: number;
  leaves: Leaf[];
  /** the solid dark heart of each clump of leaves: x, y, rx, ry */
  blobs: [number, number, number, number][];
  trunk: [number, number][];
}

interface Arrival {
  at: number;
  kind: 'egg' | 'tree';
  index: number;
  channel: Channel;
}

interface Ripple {
  x: number;
  y: number;
  born: number;
  rgb: readonly number[];
  reach: number;
}

interface Snapshot {
  eggs: Mask[];
  trees: Mask[];
  tide: Tide;
}

interface Drop {
  x: number;
  y: number;
  /** where it lands */
  floor: number;
  speed: number;
}

interface Splash {
  x: number;
  y: number;
  age: number;
  water: boolean;
}

interface Sparkle {
  x: number;
  y: number;
  vy: number;
  age: number;
  rgb: readonly number[];
}

interface Press {
  id: number;
  egg: number | null;
}

interface Game {
  mode: Mode;
  level: Level;
  gardenIndex: number;
  garden: GardenDef;
  graph: Graph;
  eggs: Egg[];
  trees: Tree[];
  tide: Tide;
  /** 0 (low) .. 1 (high), easing */
  tideLevel: number;
  channel: Channel;
  par: number;
  touches: number;
  minutes: number;
  score: number;
  bloomed: number;
  lotus: number;
  arrivals: Arrival[];
  ripples: Ripple[];
  history: Snapshot[];
  press: Press | null;
  /** seconds since the page opened */
  clock: number;
  /** seconds into this garden, and into the bloom */
  gardenTime: number;
  bloomTime: number;
  /** the gates closed on this touch: end once the light settles */
  closing: boolean;
  drops: Drop[];
  splashes: Splash[];
  sparkles: Sparkle[];
  /** what the player has learned, so the hints stop */
  pressed: boolean;
  touched: boolean;
  overlit: boolean;
  tideSeen: boolean;
  mixSeen: boolean;
  /** a short line in the middle of the screen, e.g. "TOO MUCH LIGHT" */
  note: { text: string; time: number } | null;
  best: number;
}

const firstGarden = need(GARDENS[0], 'a garden');
const firstLevel = need(LEVELS[0], 'a level');

const game: Game = {
  mode: 'title',
  level: firstLevel,
  gardenIndex: 0,
  garden: firstGarden,
  graph: buildGraph(firstGarden),
  eggs: [],
  trees: [],
  tide: 0,
  tideLevel: 0,
  channel: BLUE,
  par: 0,
  touches: 0,
  minutes: OPEN,
  score: 0,
  bloomed: 0,
  lotus: 0,
  arrivals: [],
  ripples: [],
  history: [],
  press: null,
  clock: 0,
  gardenTime: 0,
  bloomTime: 0,
  closing: false,
  drops: [],
  splashes: [],
  sparkles: [],
  pressed: false,
  touched: false,
  overlit: false,
  tideSeen: false,
  mixSeen: false,
  note: null,
  best: best.read(),
};

/* ---------- the garden ---------- */

function eggSize(y: number): number {
  return 0.72 + clamp((y - 150) / 250, 0, 1) * 0.5;
}

function makeTree(def: TreeDef, index: number): Tree {
  const rnd = seeded(97 + index * 131 + Math.round(def.x * 7 + def.y));
  const trunkH = def.kind === 'pine' ? def.size * 0.9 : def.size * 1.05;
  const cx = def.x + (def.kind === 'pine' ? def.size * 0.15 : 0);
  const cy = def.y - trunkH - def.size * 0.35;
  const leaves: Leaf[] = [];
  // blobs of leaves: pines in flat layered clouds, broadleaf trees in round heaps
  const blobs: [number, number, number, number][] = [];
  if (def.kind === 'pine') {
    const tiers = 4;
    for (let t = 0; t < tiers; t++) {
      const ty = cy - def.size * 0.55 + t * def.size * 0.42;
      const spread = def.size * (0.55 + t * 0.22);
      const side = t % 2 === 0 ? 1 : -1;
      blobs.push([cx + side * def.size * 0.18, ty, spread, def.size * 0.2]);
    }
  } else {
    const n = def.kind === 'old' ? 9 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd();
      const r = def.size * 0.45 * rnd();
      blobs.push([
        cx + Math.cos(a) * r * 1.3,
        cy + Math.sin(a) * r * 0.7,
        def.size * (0.45 + rnd() * 0.25),
        def.size * (0.35 + rnd() * 0.2),
      ]);
    }
  }
  for (const [bx, by, rx, ry] of blobs) {
    const count = Math.round((rx * ry) / 2.2);
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 1.12;
      const x = bx + Math.cos(a) * r * rx;
      const y = by + Math.sin(a) * r * ry;
      // lit from below: the underside of each blob catches the most light
      const under = (y - by) / ry;
      const roll = rnd() + under * 0.5;
      const tone: 0 | 1 | 2 = roll > 0.9 ? 2 : roll > 0.4 ? 1 : 0;
      leaves.push({ x: Math.round(x), y: Math.round(y), w: rnd() < 0.5 ? 2 : 3, tone });
    }
  }
  leaves.sort((a, b) => a.tone - b.tone);
  // the trunk leans and twists a little on its way up
  const trunk: [number, number][] = [];
  const lean = (rnd() - 0.5) * def.size * 0.5;
  for (let i = 0; i <= 5; i++) {
    const t = i / 5;
    trunk.push([def.x + lean * t * t + Math.sin(t * 5 + index) * 2, def.y - trunkH * t]);
  }
  return { def, mask: 0, shown: 0, rgb: [0, 0, 0], flash: 0, cx, cy, leaves, blobs, trunk };
}

function startVisit(level: Level): void {
  game.level = level;
  game.score = 0;
  game.bloomed = 0;
  game.lotus = 0;
  game.minutes = OPEN;
  game.closing = false;
  startMusic();
  // #garden=N in the address starts at that corner (for trying out a garden; it skips the others)
  const skip = /garden=(\d)/u.exec(location.hash);
  startGarden(clamp(Number(skip?.[1] ?? 1) - 1, 0, GARDENS.length - 1));
}

function startGarden(index: number): void {
  const garden = need(GARDENS[index], `garden ${String(index)}`);
  game.gardenIndex = index;
  game.garden = garden;
  game.graph = buildGraph(garden);
  const puzzle = makePuzzle(
    garden,
    game.graph,
    game.level.taps[index] ?? 3,
    game.level.colours[index] ?? 7,
    Math.random,
  );
  game.par = puzzle.par;
  game.eggs = garden.eggs.map((def, i) => {
    const s = eggSize(def.y);
    return {
      x: def.x,
      y: def.y,
      w: Math.round(EGG_W * s),
      h: Math.round(EGG_H * s),
      float: def.float === true,
      mask: 0,
      shown: 0,
      wish: puzzle.wish[i] ?? 0,
      rgb: [0, 0, 0],
      flash: 0,
      shake: 0,
      happy: 0,
      // notes run left to right across the garden, so a ripple plays a little phrase
      tone: Math.round((def.x / WORLD_W) * 7) + (def.y > 300 ? 0 : 2),
      tilt: Math.sin(def.x * 12.9898 + def.y * 78.233) * 0.12,
    };
  });
  game.trees = garden.trees.map(makeTree);
  game.tide = 0;
  game.tideLevel = 0;
  game.touches = 0;
  game.arrivals = [];
  game.ripples = [];
  game.history = [];
  game.press = null;
  game.gardenTime = 0;
  game.bloomTime = 0;
  game.sparkles = [];
  game.note = null;
  const allowed = game.level.colours[index] ?? 7;
  if (!has(allowed, game.channel)) game.channel = CHANNELS.find((c) => has(allowed, c)) ?? BLUE;
  paintBackground();
  game.mode = 'play';
  showOnly(null);
  syncBar();
}

function snapshot(): Snapshot {
  return {
    eggs: game.eggs.map((e) => e.mask),
    trees: game.trees.map((t) => t.mask),
    tide: game.tide,
  };
}

/** Spends one touch's worth of the evening. */
function spendTouch(): void {
  game.touches++;
  game.minutes += TOUCH_MINUTES;
  if (game.minutes >= CLOSE) game.closing = true;
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by);
}

/** Touch an egg with the current light. The rules change now; the ripple shows it over time. */
function touchEgg(index: number): void {
  const egg = game.eggs[index];
  if (!egg || game.mode !== 'play' || game.closing) return;
  game.history.push(snapshot());
  spendTouch();
  game.touched = true;
  const channel = game.channel;
  const graph = game.graph;
  const now = game.clock;
  // when the light gets to each egg: straight across the grass, or through a tree
  const arriveAt = new Map<number, number>();
  for (const i of bitsOf(
    (graph.near[index] ?? 0) | (game.tide === 1 ? (graph.water[index] ?? 0) : 0),
  )) {
    const other = game.eggs[i];
    if (other) arriveAt.set(i, dist(egg.x, egg.y, other.x, other.y) / WAVE_SPEED);
  }
  arriveAt.set(index, 0);
  for (const t of bitsOf(graph.treesOf[index] ?? 0)) {
    const tree = game.trees[t];
    if (!tree) continue;
    const toTree = dist(egg.x, egg.y, tree.def.x, tree.def.y) / WAVE_SPEED;
    tree.mask |= channel;
    game.arrivals.push({ at: now + toTree, kind: 'tree', index: t, channel });
    for (const i of bitsOf(graph.eggsOf[t] ?? 0)) {
      const other = game.eggs[i];
      if (!other) continue;
      const at = toTree + 0.25 + dist(tree.def.x, tree.def.y, other.x, other.y) / WAVE_SPEED;
      arriveAt.set(i, Math.min(arriveAt.get(i) ?? Infinity, at));
    }
  }
  for (const [i, delay] of arriveAt) {
    const other = game.eggs[i];
    if (!other) continue;
    other.mask |= channel;
    game.arrivals.push({ at: now + delay, kind: 'egg', index: i, channel });
  }
  let farthest = 0;
  for (const [i, delay] of arriveAt) if (game.eggs[i]) farthest = Math.max(farthest, delay);
  game.ripples.push({
    x: egg.x,
    y: egg.y - egg.h * 0.4,
    born: now,
    rgb: mixRgb(channel),
    reach: Math.max(40, Math.min(farthest, 1.2) * WAVE_SPEED + 16),
  });
  try {
    navigator.vibrate(8);
  } catch {
    /* no buzz */
  }
  syncBar();
}

function undo(): void {
  if (game.mode !== 'play') return;
  const last = game.history.pop();
  if (!last) return;
  game.arrivals = [];
  game.ripples = [];
  game.eggs.forEach((egg, i) => {
    egg.mask = last.eggs[i] ?? 0;
    egg.shown = egg.mask;
  });
  game.trees.forEach((tree, i) => {
    tree.mask = last.trees[i] ?? 0;
    tree.shown = tree.mask;
  });
  game.tide = last.tide;
  // the evening doesn't give the time back, but if the gates were about to close on that touch,
  // there's still the light you had
  beep(520, 0.25, 'triangle', 0.04, -200);
  syncBar();
}

function turnTide(): void {
  if (game.mode !== 'play' || !game.garden.tide || game.closing) return;
  game.history.push(snapshot());
  spendTouch();
  game.tide = game.tide === 1 ? 0 : 1;
  game.tideSeen = true;
  note(game.tide === 1 ? 'HIGH TIDE: THE POND SINGS' : 'LOW TIDE');
  beep(110, 1.2, 'triangle', 0.05, game.tide === 1 ? 60 : -40);
  beep(165, 1.4, 'sine', 0.04, game.tide === 1 ? 80 : -50, 0.15);
  syncBar();
}

function pickChannel(channel: Channel): void {
  const allowed = game.level.colours[game.gardenIndex] ?? 7;
  if (!has(allowed, channel) || game.mode !== 'play') return;
  if (channel !== game.channel) {
    game.channel = channel;
    eggTone(channel === RED ? 0 : channel === GREEN ? 2 : 4, 0, 0.5);
    game.mixSeen = true;
  }
  syncBar();
}

function note(text: string): void {
  game.note = { text, time: 2.6 };
}

function solved(): boolean {
  return game.eggs.every((egg) => egg.mask === egg.wish);
}

function lotusFor(touches: number, par: number): number {
  return touches <= par ? 3 : touches === par + 1 ? 2 : 1;
}

function gardenPoints(touches: number, par: number): number {
  const lotus = lotusFor(touches, par);
  return (
    GARDEN_POINTS +
    (lotus === 3 ? PAR_POINTS : lotus === 2 ? NEAR_POINTS : 0) +
    (touches < par ? UNDER_POINTS : 0)
  );
}

function startBloom(): void {
  game.mode = 'bloom';
  game.bloomTime = 0;
  game.press = null;
  const points = gardenPoints(game.touches, game.par);
  const lotus = lotusFor(game.touches, game.par);
  game.score += points;
  game.bloomed++;
  game.lotus += lotus;
  bloomTones();
  // every tree takes on the mix of the eggs around it
  game.trees.forEach((tree, t) => {
    let mix = 0;
    for (const i of bitsOf(game.graph.eggsOf[t] ?? 0)) mix |= game.eggs[i]?.wish ?? 0;
    tree.shown |= mix === 0 ? 7 : mix;
  });
  // every egg flares, from the middle of the garden out
  game.eggs.forEach((egg) => {
    for (let i = 0; i < 3; i++) {
      game.sparkles.push({
        x: egg.x + (Math.random() - 0.5) * egg.w,
        y: egg.y - Math.random() * egg.h,
        vy: -8 - Math.random() * 10,
        age: -dist(egg.x, egg.y, 160, 280) / 120,
        rgb: mixRgb(egg.wish === 0 ? 7 : egg.wish),
      });
    }
  });
  syncBar();
}

function showWalk(): void {
  game.mode = 'walk';
  const lotus = lotusFor(game.touches, game.par);
  const points = gardenPoints(game.touches, game.par);
  const last = game.gardenIndex >= GARDENS.length - 1;
  const late = game.closing || game.minutes + WALK_MINUTES >= CLOSE;
  byId('walkTitle').textContent = `${game.garden.name.toUpperCase()} IN BLOOM`;
  byId('walkLotus').innerHTML = [0, 1, 2]
    .map((i) => (i < lotus ? '<span>✿</span>' : '<span class="off">✿</span>'))
    .join('');
  const next = GARDENS[game.gardenIndex + 1];
  const par = `${String(game.touches)} touch${game.touches === 1 ? '' : 'es'} · fewest ${String(game.par)}`;
  const tail = last
    ? 'That was the last corner of the garden.'
    : late
      ? 'A bell rings: the gates are closing.'
      : `${hhmm(game.minutes)}. Next, along the wet path: ${next?.name ?? ''}.`;
  byId('walkLines').textContent = `${par}. ${tail}`;
  byId('walkPts').textContent = `+${String(points)}`;
  byId('walkOn').textContent = last || late ? 'GOODNIGHT' : 'WALK ON';
  showOnly('walk');
  syncBar();
}

function walkOn(): void {
  const last = game.gardenIndex >= GARDENS.length - 1;
  if (last || game.closing || game.minutes + WALK_MINUTES >= CLOSE) {
    endVisit();
    return;
  }
  game.minutes += WALK_MINUTES;
  startGarden(game.gardenIndex + 1);
}

function endVisit(): void {
  const all = game.bloomed === GARDENS.length;
  const left = Math.max(0, CLOSE - game.minutes);
  const bonus = all ? FINISH_POINTS + left * MINUTE_POINTS : 0;
  const base = game.score + bonus;
  const score = Math.min(MAX_SCORE, Math.round(base * game.level.m));
  game.mode = 'over';
  game.press = null;
  if (score > game.best) {
    game.best = score;
    best.save(score);
  }
  reportScore(score);
  byId('verdict').textContent = all ? 'GOODNIGHT' : 'GATES CLOSED';
  byId('story').textContent = all
    ? `Every corner of Hama-rikyu in bloom, with ${String(left)} minutes to spare. You walk out into the rain past the tall city lights, still glowing.`
    : `${String(game.bloomed)} of ${String(GARDENS.length)} corners in bloom when the bell rang. The eggs fade to white behind you as you walk out into the rain.`;
  byId('final').textContent = String(score);
  byId('stats').textContent =
    `GARDENS ${String(game.bloomed)}/${String(GARDENS.length)} · LOTUS ${String(game.lotus)}/${String(GARDENS.length * 3)}${all ? ` · TIME BONUS ${String(bonus)}` : ''} · BEST ${String(game.best)}`;
  byId('mode').textContent = levelLabel(game.level, base);
  showOnly('over');
  syncBar();
}

/* ---------- the frame ---------- */

function ease(value: number, target: number, rate: number, dt: number): number {
  return lerp(value, target, 1 - Math.exp(-rate * dt));
}

function easeRgb(rgb: RGB, mask: Mask, dt: number, rate = BLEND): void {
  const target = mixRgb(mask);
  rgb[0] = ease(rgb[0], target[0], rate, dt);
  rgb[1] = ease(rgb[1], target[1], rate, dt);
  rgb[2] = ease(rgb[2], target[2], rate, dt);
}

function arrive(a: Arrival): void {
  if (a.kind === 'tree') {
    const tree = game.trees[a.index];
    if (!tree) return;
    tree.shown |= a.channel;
    tree.flash = 1;
    let farthest = 0;
    for (const i of bitsOf(game.graph.eggsOf[a.index] ?? 0)) {
      const egg = game.eggs[i];
      if (egg) farthest = Math.max(farthest, dist(tree.def.x, tree.def.y, egg.x, egg.y));
    }
    game.ripples.push({
      x: tree.cx,
      y: tree.def.y - 6,
      born: game.clock,
      rgb: mixRgb(a.channel),
      reach: farthest + 16,
    });
    eggTone(1, 0, 0.5);
    return;
  }
  const egg = game.eggs[a.index];
  if (!egg) return;
  const before = egg.shown;
  egg.shown |= a.channel;
  if (egg.shown === before) return;
  egg.flash = 1;
  if (!has(egg.wish, a.channel)) {
    // light it didn't want: a shiver and a soft, sour note
    egg.shake = 1;
    beep(196, 0.5, 'triangle', 0.035, -30);
    if (!game.overlit) {
      game.overlit = true;
      note('TOO MUCH LIGHT? UNDO');
    }
  } else {
    eggTone(egg.tone, 0, egg.shown === egg.wish ? 1 : 0.6);
    if (egg.shown === egg.wish) {
      for (let i = 0; i < 5; i++) {
        game.sparkles.push({
          x: egg.x + (Math.random() - 0.5) * egg.w,
          y: egg.y - egg.h * (0.2 + Math.random() * 0.7),
          vy: -10 - Math.random() * 10,
          age: 0,
          rgb: mixRgb(egg.wish),
        });
      }
    }
  }
}

function updateRain(dt: number): void {
  const want = reduceMotion ? 40 : 110;
  while (game.drops.length < want) {
    game.drops.push({
      x: Math.random() * (WORLD_W + 60),
      y: -Math.random() * WORLD_H,
      floor: HORIZON + Math.random() * (WORLD_H - HORIZON),
      speed: 230 + Math.random() * 90,
    });
  }
  const pond = game.garden.pond;
  for (const d of game.drops) {
    d.y += d.speed * dt;
    d.x -= d.speed * 0.16 * dt;
    if (d.y >= d.floor) {
      const water =
        pond !== undefined &&
        ((d.x - pond.x) / pond.rx) ** 2 + ((d.y - pond.y) / pond.ry) ** 2 <= 1;
      if (game.splashes.length < 60) game.splashes.push({ x: d.x, y: d.y, age: 0, water });
      d.x = Math.random() * (WORLD_W + 60);
      d.y = -10 - Math.random() * 40;
      d.floor = HORIZON + Math.random() * (WORLD_H - HORIZON);
    }
  }
  for (const s of game.splashes) s.age += dt;
  game.splashes = game.splashes.filter((s) => s.age < (s.water ? 0.9 : 0.25));
}

function update(dt: number): void {
  game.clock += dt;
  tickMusic();
  updateRain(dt);
  if (game.note) {
    game.note.time -= dt;
    if (game.note.time <= 0) game.note = null;
  }
  for (const s of game.sparkles) {
    s.age += dt;
    if (s.age > 0) s.y += s.vy * dt;
  }
  game.sparkles = game.sparkles.filter((s) => s.age < 1.6);
  game.ripples = game.ripples.filter((r) => (game.clock - r.born) * WAVE_SPEED < r.reach + 30);
  game.tideLevel = ease(game.tideLevel, game.tide, 1.2, dt);

  if (game.mode === 'play' || game.mode === 'bloom') game.gardenTime += dt;
  const due = game.arrivals.filter((a) => a.at <= game.clock).sort((a, b) => a.at - b.at);
  if (due.length > 0) {
    game.arrivals = game.arrivals.filter((a) => a.at > game.clock);
    for (const a of due) arrive(a);
  }
  for (const egg of game.eggs) {
    easeRgb(egg.rgb, egg.shown, dt);
    egg.flash = Math.max(0, egg.flash - dt * 1.6);
    egg.shake = Math.max(0, egg.shake - dt * 2.2);
    egg.happy = ease(egg.happy, egg.shown === egg.wish && egg.mask === egg.wish ? 1 : 0, 3, dt);
  }
  for (const tree of game.trees) {
    easeRgb(tree.rgb, tree.shown, dt, BLEND * 0.8);
    tree.flash = Math.max(0, tree.flash - dt * 1.2);
  }

  if (game.mode === 'play' && game.arrivals.length === 0) {
    if (solved()) startBloom();
    else if (game.closing) endVisit();
  } else if (game.mode === 'bloom') {
    game.bloomTime += dt;
    if (game.bloomTime >= BLOOM_TIME) showWalk();
  }
  syncHud();
}

/* ---------- input ---------- */

function worldPoint(event: PointerEvent): { x: number; y: number } {
  const rect = canvasEl.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_W,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_H,
  };
}

/** The egg under (or nearest to) a point, if it's close enough. */
function eggAt(x: number, y: number): number | null {
  let bestIndex: number | null = null;
  let bestD = Infinity;
  game.eggs.forEach((egg, i) => {
    const d = dist(x, y, egg.x, egg.y - egg.h * 0.5);
    if (d < Math.max(PICK_R, egg.h * 0.75) && d < bestD) {
      bestD = d;
      bestIndex = i;
    }
  });
  return bestIndex;
}

function fromButton(event: Event): boolean {
  return event.target instanceof Element && event.target.closest('button') !== null;
}

stage.addEventListener('pointerdown', (event) => {
  unlockAudio();
  if (fromButton(event)) return;
  if (game.mode === 'bloom') {
    // seen it? a tap moves on
    if (game.bloomTime > 1.2) game.bloomTime = BLOOM_TIME;
    return;
  }
  if (game.mode !== 'play' || game.closing) return;
  const p = worldPoint(event);
  game.press = { id: event.pointerId, egg: eggAt(p.x, p.y) };
  if (game.press.egg !== null) {
    game.pressed = true;
    beep(880, 0.05, 'triangle', 0.02);
  }
  try {
    stage.setPointerCapture(event.pointerId);
  } catch {
    /* the pointer is already gone */
  }
});

stage.addEventListener('pointermove', (event) => {
  const press = game.press;
  if (game.mode !== 'play' || press?.id !== event.pointerId) return;
  const p = worldPoint(event);
  const egg = eggAt(p.x, p.y);
  if (egg !== press.egg && egg !== null) beep(880, 0.04, 'triangle', 0.015);
  press.egg = egg;
});

stage.addEventListener('pointerup', (event) => {
  const press = game.press;
  if (press?.id !== event.pointerId) return;
  game.press = null;
  if (game.mode !== 'play') return;
  const p = worldPoint(event);
  const egg = eggAt(p.x, p.y);
  if (egg !== null && egg === press.egg) touchEgg(egg);
});

stage.addEventListener('pointercancel', (event) => {
  if (game.press?.id === event.pointerId) game.press = null;
});

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const k = event.key.toLowerCase();
  if (k === 'm') toggleMute();
  else if (k === '1' || k === 'r') pickChannel(RED);
  else if (k === '2' || k === 'g') pickChannel(GREEN);
  else if (k === '3' || k === 'b') pickChannel(BLUE);
  else if (k === 'z' || k === 'u' || k === 'backspace') undo();
  else if (k === 't') turnTide();
});

for (const lantern of document.querySelectorAll<HTMLButtonElement>('.lan')) {
  lantern.addEventListener('click', () => {
    const ch = Number(lantern.dataset['ch']);
    if (ch === RED || ch === GREEN || ch === BLUE) pickChannel(ch);
    lantern.blur();
  });
}
buttonEl('undo').addEventListener('click', () => {
  undo();
});
buttonEl('tide').addEventListener('click', () => {
  turnTide();
});

/* ---------- drawing ---------- */

/** The egg's outline: rounder at the bottom, a little narrower at the top. */
function eggPath(
  g: CanvasRenderingContext2D,
  x: number,
  yb: number,
  w: number,
  h: number,
  tilt = 0,
): void {
  // an ellipse whose top half is pinched in a little, leaning by `tilt` radians
  const cy = yb - h / 2;
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  g.beginPath();
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const up = -Math.cos(a);
    const px = (w / 2) * Math.sin(a) * (up > 0 ? 1 - 0.2 * up : 1 + 0.04 * up);
    const py = (h / 2) * -up;
    const rx = x + px * cos - py * sin;
    const ry = cy + px * sin + py * cos;
    if (i === 0) g.moveTo(rx, ry);
    else g.lineTo(rx, ry);
  }
  g.closePath();
}

/** The sky, the city in the fog, the far trees, the lawn, paths, the pond bed and any building. */
function paintBackground(): void {
  const garden = game.garden;
  const rnd = seeded(1000 + game.gardenIndex * 77);
  const g = bg;
  g.clearRect(0, 0, WORLD_W, WORLD_H);
  // a low, rain-heavy cloud lit from below by the city: warm grey-brown, brightest near the ground
  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, '#5a524f');
  sky.addColorStop(0.5, '#6b625b');
  sky.addColorStop(0.85, '#574c55');
  sky.addColorStop(1, '#2a2434');
  g.fillStyle = sky;
  g.fillRect(0, 0, WORLD_W, HORIZON + 4);
  // towers beyond the garden: far ones paler (more haze between), near ones darker
  for (const layer of [0, 1]) {
    let x = -6 - layer * 9;
    while (x < WORLD_W) {
      const w = 12 + Math.floor(rnd() * 24);
      const h = (layer === 0 ? 40 : 24) + Math.floor(rnd() * (layer === 0 ? 70 : 50));
      const top = HORIZON - 8 - h;
      g.fillStyle = layer === 0 ? '#4a4248' : rnd() < 0.5 ? '#2c2632' : '#28232e';
      g.fillRect(x, top, w, h + 8);
      for (let wy = top + 3; wy < HORIZON - 10; wy += 3) {
        // windows higher up are lost in the cloud
        const seen = clamp((wy - CLOUD_BASE + 10) / 40, 0, 1) * (layer === 0 ? 0.35 : 0.6);
        for (let wx = x + 2; wx < x + w - 2; wx += 3) {
          if (rnd() < 0.45) {
            g.fillStyle =
              rnd() < 0.8
                ? `rgba(255,226,170,${String(seen)})`
                : `rgba(210,225,255,${String(seen)})`;
            g.fillRect(wx, wy, 1, 1);
          }
        }
      }
      x += w + Math.floor(rnd() * 12) - 3;
    }
    // haze between the layers
    g.fillStyle = 'rgba(104,94,88,0.35)';
    g.fillRect(0, 0, WORLD_W, HORIZON);
  }
  // the cloud base swallowing the tower tops, in 16-bit bands with dithered edges
  for (let y = 0; y < CLOUD_BASE + 14; y += 2) {
    const t = y / (CLOUD_BASE + 14);
    const a = clamp(1 - t * t, 0, 1) * 0.92;
    g.fillStyle = `rgba(110,100,94,${String(Math.round(a * 8) / 8)})`;
    g.fillRect(0, y, WORLD_W, 2);
  }
  for (let y = CLOUD_BASE - 8; y < CLOUD_BASE + 18; y++) {
    for (let x = (y % 2) * 1; x < WORLD_W; x += 2) {
      if (rnd() < 0.55 - (y - CLOUD_BASE) / 40) {
        g.fillStyle = 'rgba(120,110,102,0.5)';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  // the glow of the city, low down behind the trees
  const glowBand = g.createLinearGradient(0, HORIZON - 40, 0, HORIZON);
  glowBand.addColorStop(0, 'rgba(255,200,150,0)');
  glowBand.addColorStop(1, 'rgba(255,190,140,0.16)');
  g.fillStyle = glowBand;
  g.fillRect(0, HORIZON - 40, WORLD_W, 40);
  // the far tree line: dark, lumpy
  g.fillStyle = '#0c0b14';
  for (let tx = -10; tx < WORLD_W + 10; tx += 6) {
    const th = 10 + Math.sin(tx * 0.09) * 5 + rnd() * 7;
    g.fillRect(tx, HORIZON - th, 7, th + 4);
  }
  // the lawn, damp and dark, speckled
  const lawn = g.createLinearGradient(0, HORIZON, 0, WORLD_H);
  lawn.addColorStop(0, '#0d0f14');
  lawn.addColorStop(1, '#141a17');
  g.fillStyle = lawn;
  g.fillRect(0, HORIZON, WORLD_W, WORLD_H - HORIZON);
  for (let i = 0; i < 1400; i++) {
    const sx = Math.floor(rnd() * WORLD_W);
    const sy = HORIZON + Math.floor(rnd() * (WORLD_H - HORIZON));
    g.fillStyle = rnd() < 0.5 ? '#1b231e' : '#0a0c0d';
    g.fillRect(sx, sy, rnd() < 0.3 ? 2 : 1, 1);
  }
  // a wet stone path that will catch the light
  if (garden.path) {
    g.strokeStyle = '#25232f';
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.lineWidth = 16;
    g.beginPath();
    garden.path.forEach(([px, py], i) => {
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    });
    g.stroke();
    g.strokeStyle = '#2f2d3b';
    g.lineWidth = 10;
    g.stroke();
    for (let i = 0; i < 160; i++) {
      const seg = Math.floor(rnd() * (garden.path.length - 1));
      const a = garden.path[seg];
      const b = garden.path[seg + 1];
      if (!a || !b) continue;
      const t = rnd();
      g.fillStyle = rnd() < 0.5 ? '#3a3848' : '#1d1c26';
      g.fillRect(
        Math.round(lerp(a[0], b[0], t) + (rnd() - 0.5) * 10),
        Math.round(lerp(a[1], b[1], t) + (rnd() - 0.5) * 8),
        2,
        1,
      );
    }
  }
  // the pond's stone edge (the water itself moves with the tide, so it's drawn each frame)
  if (garden.pond) {
    const p = garden.pond;
    g.fillStyle = '#2a2833';
    g.beginPath();
    g.ellipse(p.x, p.y, p.rx + 7, p.ry + 6, 0, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      g.fillStyle = i % 2 === 0 ? '#3b3846' : '#1c1a23';
      g.fillRect(
        Math.round(p.x + Math.cos(a) * (p.rx + 5)) - 2,
        Math.round(p.y + Math.sin(a) * (p.ry + 4)) - 1,
        4,
        3,
      );
    }
    g.fillStyle = '#060912';
    g.beginPath();
    g.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (garden.hut) paintHut(g, garden.hut.x, garden.hut.y, garden.hut.kind);
}

function paintHut(g: CanvasRenderingContext2D, x: number, y: number, kind: 'tea' | 'blind'): void {
  if (kind === 'tea') {
    // the tea house on its island: a low hipped roof, warm paper screens
    g.fillStyle = '#1a1722';
    g.fillRect(x - 30, y - 4, 60, 8);
    g.fillStyle = '#3a2a22';
    g.fillRect(x - 24, y - 18, 48, 14);
    g.fillStyle = 'rgba(255,214,150,0.75)';
    for (let i = 0; i < 6; i++) g.fillRect(x - 21 + i * 7, y - 15, 5, 9);
    g.fillStyle = '#16131c';
    g.beginPath();
    g.moveTo(x - 34, y - 17);
    g.lineTo(x - 14, y - 30);
    g.lineTo(x + 14, y - 30);
    g.lineTo(x + 34, y - 17);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,214,150,0.18)';
    g.fillRect(x - 24, y + 4, 48, 6);
  } else {
    // the old duck-watching blind: an earth bank with a dark slit to peer through
    g.fillStyle = '#1b1a16';
    g.beginPath();
    g.ellipse(x, y, 34, 12, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#2b281f';
    g.fillRect(x - 26, y - 9, 52, 9);
    g.fillStyle = '#050505';
    g.fillRect(x - 6, y - 6, 12, 3);
  }
}

function drawPond(): void {
  const p = game.garden.pond;
  if (!p) return;
  const level = 0.92 + 0.08 * game.tideLevel;
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, p.rx * level, p.ry * level, 0, 0, Math.PI * 2);
  const water = ctx.createLinearGradient(0, p.y - p.ry, 0, p.y + p.ry);
  water.addColorStop(0, '#141a33');
  water.addColorStop(1, '#0a0f22');
  ctx.fillStyle = water;
  ctx.fill();
  ctx.clip();
  // reflections: each lit egg and tree streaks down into the water, broken up by the rain
  for (const egg of game.eggs) {
    const light = Math.max(...egg.rgb) / 255;
    const fill = eggFill(egg);
    const strength = 0.25 + light * 0.35;
    for (let i = 0; i < 9; i++) {
      const wob = Math.sin(game.clock * 2 + i * 1.7 + egg.x) * 1.5;
      ctx.fillStyle = rgba(fill, strength * (1 - i / 9));
      ctx.fillRect(
        Math.round(egg.x - egg.w * 0.3 + wob),
        Math.round(egg.y + 2 + i * 3),
        Math.round(egg.w * 0.6),
        2,
      );
    }
  }
  for (const tree of game.trees) {
    const light = Math.max(...tree.rgb) / 255;
    if (light < 0.05) continue;
    for (let i = 0; i < 10; i++) {
      const wob = Math.sin(game.clock * 1.6 + i * 2.1 + tree.cx) * 2;
      ctx.fillStyle = rgba(tree.rgb, light * 0.22 * (1 - i / 10));
      ctx.fillRect(
        Math.round(tree.cx - tree.def.size * 0.6 + wob),
        Math.round(tree.def.y + 4 + i * 3),
        Math.round(tree.def.size * 1.2),
        2,
      );
    }
  }
  // the city's lights, faint, on the far side of the water
  ctx.fillStyle = 'rgba(255,226,170,0.12)';
  for (let i = 0; i < 14; i++) {
    const rx = p.x - p.rx + ((i * 37) % (p.rx * 2));
    ctx.fillRect(
      Math.round(rx + Math.sin(game.clock + i) * 1.5),
      Math.round(p.y - p.ry * 0.7 + (i % 3) * 3),
      3,
      1,
    );
  }
  // raindrop rings
  for (const s of game.splashes) {
    if (!s.water) continue;
    const r = 1 + s.age * 7;
    ctx.strokeStyle = `rgba(190,200,255,${String(Math.round((1 - s.age / 0.9) * 40) / 100)})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(s.x, s.y, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** An egg's surface colour: the dark fabric, lit by its light, brighter while it flashes. */
/**
 * The slow colour tide, like the real field of eggs: soft violet, pink, peach and lavender washing
 * across the garden, egg after egg. Resting eggs and unlit trees take it on; it never touches a
 * wish or the rules.
 */
const DRIFT: readonly (readonly [number, number, number])[] = [
  [178, 140, 255],
  [255, 150, 214],
  [255, 196, 176],
  [160, 168, 255],
];

function drift(x: number, y: number): RGB {
  const phase = game.clock * 0.07 + x * 0.005 + y * 0.003;
  const f = ((phase % 1) + 1) % 1;
  const scaled = f * DRIFT.length;
  const i = Math.floor(scaled);
  const t = scaled - i;
  // smooth step between neighbouring colours, so it lingers on each and glides between
  const e = t * t * (3 - 2 * t);
  const a = DRIFT[i % DRIFT.length] ?? [255, 255, 255];
  const b = DRIFT[(i + 1) % DRIFT.length] ?? [255, 255, 255];
  return [lerp(a[0], b[0], e), lerp(a[1], b[1], e), lerp(a[2], b[2], e)];
}

/** Turns a colour around the colour wheel by `deg` degrees, keeping its brightness. */
function hueTurn(c: readonly number[], deg: number): RGB {
  const a = (deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const k = 1 / 3;
  const s3 = Math.sqrt(k);
  const m0 = cos + (1 - cos) * k;
  const m1 = k * (1 - cos) - s3 * sin;
  const m2 = k * (1 - cos) + s3 * sin;
  const [r = 0, g = 0, b = 0] = c;
  return [
    clamp(r * m0 + g * m1 + b * m2, 0, 255),
    clamp(r * m2 + g * m0 + b * m1, 0, 255),
    clamp(r * m1 + g * m2 + b * m0, 0, 255),
  ];
}

/** An egg's surface colour: resting fabric tinted by the colour tide, lit by its light, brighter while it flashes. */
function eggFill(egg: Egg): RGB {
  const breathe = 0.9 + 0.1 * Math.sin(game.clock * 0.9 + egg.x * 0.05);
  const bloom = game.mode === 'bloom' ? bloomFlash(egg) : 0;
  const lift = egg.flash * 0.45 + egg.happy * 0.08 + bloom;
  const lit = Math.max(...egg.rgb) / 255;
  // its light sways a little around its hue (more in full bloom), never enough to read as another colour
  const sway =
    Math.sin(game.clock * 0.5 + egg.x * 0.04 + egg.y * 0.03) * (game.mode === 'bloom' ? 26 : 9);
  const light = hueTurn(egg.rgb, sway);
  const tide = drift(egg.x, egg.y);
  return [0, 1, 2].map((k) => {
    const base = lerp(EGG_DARK[k] ?? 0, tide[k] ?? 0, 0.32 * (1 - lit));
    const c = Math.max(base, (light[k] ?? 0) * breathe);
    // lit fabric glows pastel: a little white mixed into the colour
    return Math.min(255, c + (255 - c) * (lift + lit * 0.32));
  }) as RGB;
}

function bloomFlash(egg: Egg): number {
  const t = game.bloomTime - dist(egg.x, egg.y, 160, 280) / 140;
  return t > 0 && t < 1.2 ? Math.sin((t / 1.2) * Math.PI) * 0.55 : 0;
}

function treeLight(tree: Tree): number {
  const bloom = game.mode === 'bloom' ? 0.25 : 0;
  return clamp(Math.max(...tree.rgb) / 255 + tree.flash * 0.3 + bloom, 0, 1.3);
}

/** The colour a tree shows and how brightly: its light, or the faint cool uplight. */
function treeShade(tree: Tree): [readonly number[], number] {
  const l = treeLight(tree);
  const lit = Math.max(...tree.rgb) / 255;
  const sway = Math.sin(game.clock * 0.4 + tree.cx * 0.03) * 10;
  if (lit >= TREE_AMBIENT_LIGHT)
    return [
      hueTurn(
        tree.rgb.map((v) => v / Math.max(lit, 0.01)),
        sway,
      ),
      l,
    ];
  // fade from the drifting uplight into the colour as it arrives
  const t = lit / TREE_AMBIENT_LIGHT;
  const ambient = drift(tree.cx, tree.cy).map((v, i) => lerp(TREE_AMBIENT[i] ?? 0, v, 0.6));
  return [
    ambient.map((v, i) => lerp(v, (tree.rgb[i] ?? 0) / Math.max(lit, 0.01), t)),
    Math.max(l, TREE_AMBIENT_LIGHT),
  ];
}

/** All the light, at half resolution, added onto the world: glows, pools on the ground, ripples. */
function drawGlow(): void {
  const g = glow;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, glowCanvas.width, glowCanvas.height);
  g.globalCompositeOperation = 'lighter';
  const d = GLOW_DIV;
  const blob = (
    x: number,
    y: number,
    r: number,
    c: readonly number[],
    a: number,
    squash = 1,
  ): void => {
    if (a <= 0.01 || r <= 0) return;
    g.save();
    g.translate(x / d, y / d);
    g.scale(1, squash);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, r / d);
    grad.addColorStop(0, rgba(c, a));
    grad.addColorStop(0.45, rgba(c, a * 0.45));
    grad.addColorStop(1, rgba(c, 0));
    g.fillStyle = grad;
    g.fillRect(-r / d, -r / d, (2 * r) / d, (2 * r) / d);
    g.restore();
  };
  for (const tree of game.trees) {
    const [c, l] = treeShade(tree);
    blob(tree.cx, tree.cy, tree.def.size * 1.5, c, 0.34 * l);
    // the uplighter's pool at the foot of the trunk
    blob(tree.def.x, tree.def.y, tree.def.size * 0.9, c, 0.4 * l, 0.4);
  }
  for (const egg of game.eggs) {
    // even resting, an egg glows a little
    const light = Math.max(0.22, Math.max(...egg.rgb) / 255 + egg.flash * 0.6);
    const c = eggFill(egg);
    blob(egg.x, egg.y - egg.h * 0.45, egg.w * 2.1, c, 0.6 * Math.min(1.2, light));
    blob(egg.x, egg.y, egg.w * 2, c, 0.75 * Math.min(1.2, light), 0.35);
  }
  // ripples of light rolling out across the grass
  for (const r of game.ripples) {
    const age = game.clock - r.born;
    const radius = age * WAVE_SPEED;
    if (radius > r.reach + 20) continue;
    const fade = 1 - clamp(radius / (r.reach + 20), 0, 1);
    g.strokeStyle = rgba(r.rgb, 0.55 * fade);
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(
      r.x / d,
      r.y / d + (radius * 0.18) / d,
      radius / d,
      (radius * 0.55) / d,
      0,
      0,
      Math.PI * 2,
    );
    g.stroke();
    g.strokeStyle = rgba(r.rgb, 0.2 * fade);
    g.lineWidth = 4;
    g.stroke();
  }
  g.globalCompositeOperation = 'source-over';
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(glowCanvas, 0, 0, WORLD_W, WORLD_H);
  ctx.restore();
}

function drawTree(tree: Tree): void {
  const [c, l] = treeShade(tree);
  const lit = (k: 0 | 1 | 2, mult: number): string => {
    const dark = LEAF_DARK[k] ?? [0, 0, 0];
    return rgba(
      [0, 1, 2].map((i) => {
        const base = dark[i] ?? 0;
        return Math.min(255, lerp(base, c[i] ?? 0, clamp(mult * l, 0, 1)));
      }),
    );
  };
  // the uplighter on the ground, with its little coloured LEDs
  ctx.fillStyle = '#0b0b10';
  ctx.fillRect(Math.round(tree.def.x - 8), Math.round(tree.def.y - 1), 7, 3);
  ctx.fillStyle = l > 0.05 ? rgba(c, 0.9) : '#3a3550';
  ctx.fillRect(Math.round(tree.def.x - 7), Math.round(tree.def.y - 1), 5, 1);
  // trunk: dark bark lit from below
  ctx.lineCap = 'round';
  const thick = tree.def.kind === 'old' ? 7 : tree.def.kind === 'pine' ? 5 : 4;
  ctx.strokeStyle = rgba(
    [0, 1, 2].map((i) => Math.min(255, [24, 18, 22][i] ?? 0) + (c[i] ?? 0) * 0.55 * l),
  );
  ctx.lineWidth = thick;
  ctx.beginPath();
  tree.trunk.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = Math.max(1, thick - 3);
  ctx.beginPath();
  tree.trunk.forEach(([x, y], i) => {
    if (i === 0) ctx.moveTo(x + 1.5, y);
    else ctx.lineTo(x + 1.5, y);
  });
  ctx.stroke();
  // leaves, in three tones, batched
  const sway = reduceMotion ? 0 : Math.sin(game.clock * 0.7 + tree.def.x) * 0.8;
  const tones: [0 | 1 | 2, number][] = [
    [0, 0.3],
    [1, 0.62],
    [2, 1],
  ];
  ctx.fillStyle = lit(0, 0.18);
  ctx.beginPath();
  for (const [bx, by, rx, ry] of tree.blobs) {
    ctx.moveTo(bx + sway * 0.5 + rx * 0.85, by);
    ctx.ellipse(bx + sway * 0.5, by, rx * 0.85, ry * 0.85, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  for (const [tone, mult] of tones) {
    ctx.fillStyle = lit(tone, mult);
    ctx.beginPath();
    for (const leaf of tree.leaves) {
      if (leaf.tone !== tone) continue;
      const s = sway * ((tree.def.y - leaf.y) / 80);
      ctx.rect(Math.round(leaf.x + s), leaf.y, leaf.w, 1);
    }
    ctx.fill();
  }
}

function drawEgg(egg: Egg, index: number): void {
  const fill = eggFill(egg);
  const shake = egg.shake > 0 ? Math.sin(game.clock * 60) * egg.shake * 1.5 : 0;
  const bob =
    egg.float && !reduceMotion ? Math.sin(game.clock * 1.3 + index) * (0.6 + game.tideLevel) : 0;
  const x = Math.round(egg.x + shake);
  const yb = Math.round(egg.y + bob);
  const { w, h } = egg;
  // a soft dark shadow so it sits on the grass
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(x + 2, yb, w * 0.52, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // three bands, like 16-bit shading: rim, body, bright core
  const tilt = egg.tilt;
  eggPath(ctx, x, yb, w, h, tilt);
  ctx.fillStyle = rgba(fill.map((v) => v * 0.8));
  ctx.fill();
  eggPath(ctx, x - w * 0.03, yb - h * 0.04, w * 0.88, h * 0.9, tilt);
  ctx.fillStyle = rgba(fill);
  ctx.fill();
  eggPath(ctx, x - w * 0.08, yb - h * 0.3, w * 0.5, h * 0.52, tilt);
  ctx.fillStyle = rgba(fill.map((v) => v + (255 - v) * 0.62));
  ctx.fill();
  // the seams of the fabric
  ctx.strokeStyle = rgba(
    fill.map((v) => v * 0.78),
    0.8,
  );
  ctx.lineWidth = 1;
  for (const k of [-0.22, 0.2]) {
    ctx.beginPath();
    ctx.moveTo(x, yb - h + 1);
    ctx.quadraticCurveTo(x + w * k * 1.6, yb - h * 0.5, x + w * k * 0.6, yb - 1);
    ctx.stroke();
  }
  // floating eggs sit in the water
  if (egg.float && game.garden.pond) {
    ctx.fillStyle = 'rgba(14,20,44,0.85)';
    ctx.fillRect(x - Math.ceil(w / 2), yb - 3, w + 1, 4);
    ctx.fillStyle = rgba(fill, 0.5);
    ctx.fillRect(x - Math.floor(w / 2) + 1, yb - 3, w - 2, 1);
  }
  // its wish, as a little heart of colour inside it, until it gets it
  if (egg.happy < 0.98 && game.mode === 'play') {
    const pulse = 0.55 + 0.45 * Math.sin(game.clock * 2.2 + index);
    const cy = yb - Math.round(h * 0.42);
    if (egg.wish === 0) {
      // it wants to stay dark: a little crescent moon
      ctx.fillStyle = `rgba(210,205,240,${String(Math.round(pulse * 70) / 100)})`;
      ctx.fillRect(x - 2, cy - 2, 2, 5);
      ctx.fillRect(x - 1, cy - 3, 3, 1);
      ctx.fillRect(x - 1, cy + 3, 3, 1);
    } else {
      const c = mixRgb(egg.wish);
      pixelHeart(x - 3, cy - 3, 'rgba(10,8,24,0.75)', 1);
      pixelHeart(x - 3, cy - 3, rgba(c, 0.65 + pulse * 0.35), 0);
    }
  }
}

const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];

/** A 7x6 pixel heart; `grow` 1 draws it a pixel fatter all round (its outline). */
function pixelHeart(x: number, y: number, colour: string, grow: number): void {
  ctx.fillStyle = colour;
  HEART.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] === '#') ctx.fillRect(x + i - grow, y + j - grow, 1 + grow * 2, 1 + grow * 2);
    }
  });
}

/** Under each egg: one pip per colour (red, green, blue, left to right) showing wish and light. */
function drawPips(egg: Egg): void {
  if (game.mode !== 'play') return;
  const y = Math.round(egg.y + 4);
  CHANNELS.forEach((ch, k) => {
    const x = Math.round(egg.x + (k - 1) * 6) - 1;
    const want = has(egg.wish, ch);
    const lit = has(egg.shown, ch);
    const c = mixRgb(ch);
    if (want && lit) {
      ctx.fillStyle = rgba(c);
      ctx.fillRect(x, y, 3, 3);
    } else if (want) {
      ctx.fillStyle = rgba(c, 0.9);
      ctx.fillRect(x, y, 3, 1);
      ctx.fillRect(x, y + 2, 3, 1);
      ctx.fillRect(x, y + 1, 1, 1);
      ctx.fillRect(x + 2, y + 1, 1, 1);
    } else if (lit) {
      // light it didn't want: a blinking x
      const on = Math.sin(game.clock * 8) > -0.3;
      ctx.fillStyle = on ? rgba(c) : 'rgba(255,255,255,0.5)';
      ctx.fillRect(x, y, 1, 1);
      ctx.fillRect(x + 2, y, 1, 1);
      ctx.fillRect(x + 1, y + 1, 1, 1);
      ctx.fillRect(x, y + 2, 1, 1);
      ctx.fillRect(x + 2, y + 2, 1, 1);
    } else {
      ctx.fillStyle = 'rgba(120,115,150,0.45)';
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  });
}

/** While a finger is on an egg: where its light would go, before you commit. */
function drawPreview(): void {
  const pick = game.press?.egg ?? null;
  if (game.mode !== 'play' || pick === null) return;
  const press = { egg: pick };
  const source = game.eggs[pick];
  if (!source) return;
  const r = reach(game.graph, press.egg, game.tide);
  const c = mixRgb(game.channel);
  const pulse = 0.6 + 0.4 * Math.sin(game.clock * 8);
  // lines from the source to each egg it reaches (through the tree, if that's the way)
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 2]);
  ctx.lineDashOffset = -game.clock * 12;
  const sx = source.x;
  const sy = source.y - source.h * 0.45;
  const viaTree = new Set<number>();
  for (const t of bitsOf(game.graph.treesOf[press.egg] ?? 0)) {
    const tree = game.trees[t];
    if (!tree) continue;
    ctx.strokeStyle = rgba(c, 0.7);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tree.cx, tree.cy + tree.def.size * 0.3);
    ctx.stroke();
    for (const i of bitsOf(game.graph.eggsOf[t] ?? 0)) {
      const egg = game.eggs[i];
      if (!egg || i === press.egg) continue;
      viaTree.add(i);
      ctx.strokeStyle = rgba(c, 0.45);
      ctx.beginPath();
      ctx.moveTo(tree.cx, tree.cy + tree.def.size * 0.3);
      ctx.lineTo(egg.x, egg.y - egg.h * 0.45);
      ctx.stroke();
    }
    // the tree it will light
    ctx.strokeStyle = rgba(c, pulse);
    ctx.beginPath();
    ctx.ellipse(tree.cx, tree.cy, tree.def.size * 0.9, tree.def.size * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const i of bitsOf(r)) {
    const egg = game.eggs[i];
    if (!egg || i === press.egg || viaTree.has(i)) continue;
    ctx.strokeStyle = rgba(c, 0.75);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(egg.x, egg.y - egg.h * 0.45);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (const i of bitsOf(r)) {
    const egg = game.eggs[i];
    if (!egg) continue;
    // would this egg end up with light it doesn't want?
    const wrong = !has(egg.wish, game.channel);
    ctx.strokeStyle = wrong ? `rgba(255,255,255,${String(pulse)})` : rgba(c, pulse);
    ctx.lineWidth = i === press.egg ? 2 : 1;
    if (wrong) ctx.setLineDash([2, 2]);
    eggPath(ctx, egg.x, egg.y + 3, egg.w + 6, egg.h + 6, egg.tilt);
    ctx.stroke();
    ctx.setLineDash([]);
    if (wrong) {
      // an X over the egg: this one doesn't want that light
      const top = Math.round(egg.y - egg.h - 9);
      ctx.fillStyle = `rgba(255,255,255,${String(pulse)})`;
      for (let k = 0; k < 5; k++) {
        ctx.fillRect(Math.round(egg.x) - 2 + k, top + k, 1, 1);
        ctx.fillRect(Math.round(egg.x) + 2 - k, top + k, 1, 1);
      }
    }
  }
}

function drawWaterLinks(): void {
  if (!game.garden.tide || game.tideLevel < 0.05) return;
  const seen = new Set<string>();
  ctx.lineWidth = 1;
  game.eggs.forEach((a, i) => {
    for (const j of bitsOf(game.graph.water[i] ?? 0)) {
      const key = i < j ? `${String(i)}-${String(j)}` : `${String(j)}-${String(i)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const b = game.eggs[j];
      if (!b) continue;
      const steps = Math.ceil(dist(a.x, a.y, b.x, b.y) / 5);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const shimmer = 0.5 + 0.5 * Math.sin(game.clock * 3 - s * 0.8);
        ctx.fillStyle = `rgba(170,210,255,${String(Math.round(game.tideLevel * shimmer * 45) / 100)})`;
        ctx.fillRect(Math.round(lerp(a.x, b.x, t)), Math.round(lerp(a.y, b.y, t)) - 1, 2, 1);
      }
    }
  });
}

function drawRain(): void {
  ctx.strokeStyle = 'rgba(200,205,255,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const d of game.drops) {
    ctx.moveTo(Math.round(d.x) + 0.5, Math.round(d.y));
    ctx.lineTo(Math.round(d.x + 1.3) + 0.5, Math.round(d.y - 7));
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(210,215,255,0.35)';
  for (const s of game.splashes) {
    if (s.water) continue;
    ctx.fillRect(Math.round(s.x - 1), Math.round(s.y), 1, 1);
    ctx.fillRect(Math.round(s.x + 1), Math.round(s.y - 1), 1, 1);
  }
}

/** Wisps of low cloud drifting slowly across the towers. */
const [cloudCanvas, cloudG] = canvasOf(WORLD_W * 2, 70);
{
  const rnd = seeded(4242);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * WORLD_W * 2;
    const y = 18 + rnd() * 34;
    const rx = 14 + rnd() * 40;
    const ry = 3 + rnd() * 6;
    // pixel ovals in two tones: a soft body and a brighter, city-lit underside
    for (let py = -ry; py <= ry; py++) {
      const half = rx * Math.sqrt(1 - (py / ry) ** 2);
      cloudG.fillStyle = py > ry * 0.3 ? 'rgba(150,134,124,0.22)' : 'rgba(122,112,108,0.2)';
      for (const wrap of [0, WORLD_W * 2, -WORLD_W * 2]) {
        cloudG.fillRect(Math.round(x - half + wrap), Math.round(y + py), Math.round(half * 2), 1);
      }
    }
  }
}

function drawHaze(): void {
  for (const [speed, y, alpha] of [
    [2.2, -6, 0.9],
    [3.6, 18, 0.6],
  ] as const) {
    const off = reduceMotion ? 0 : (game.clock * speed) % (WORLD_W * 2);
    ctx.globalAlpha = alpha;
    ctx.drawImage(cloudCanvas, -off, y);
    ctx.drawImage(cloudCanvas, WORLD_W * 2 - off, y);
  }
  ctx.globalAlpha = 1;
}

function drawMist(): void {
  for (let i = 0; i < 3; i++) {
    const x = ((game.clock * (4 + i * 2) + i * 140) % (WORLD_W + 240)) - 120;
    const y = HORIZON + 10 + i * 110;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, 120);
    grad.addColorStop(0, 'rgba(180,170,220,0.06)');
    grad.addColorStop(1, 'rgba(180,170,220,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x - 120, y - 40, 240, 80);
  }
}

function drawSparkles(): void {
  for (const s of game.sparkles) {
    if (s.age < 0) continue;
    const a = 1 - s.age / 1.6;
    ctx.fillStyle = rgba(s.rgb, a);
    ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    if (s.age < 0.5) {
      ctx.fillStyle = rgba([255, 255, 255], a * 0.8);
      ctx.fillRect(Math.round(s.x) - 1, Math.round(s.y), 3, 1);
      ctx.fillRect(Math.round(s.x), Math.round(s.y) - 1, 1, 3);
    }
  }
}

function centered(text: string, y: number, colour: string, size = 8): void {
  txt(text, WORLD_W / 2, y, colour, size, 'center');
}

/** The garden's name as you walk in, the hint of the moment, and the fewest-touches line. */
function drawWords(): void {
  if (game.mode !== 'play' && game.mode !== 'bloom') return;
  // the name fades in and out as you arrive
  const t = game.gardenTime;
  const nameA = t < 4 ? Math.min(1, t / 0.8, (4 - t) / 1) : 0.0;
  if (nameA > 0) {
    ctx.globalAlpha = nameA;
    centered(game.garden.name.toUpperCase(), 30, '#ffe6f6', 8);
    centered(game.garden.jp, 42, '#c9b8ff', 8);
    ctx.globalAlpha = 1;
  }
  if (game.mode === 'bloom') {
    const a = clamp(game.bloomTime / 0.6, 0, 1);
    ctx.globalAlpha = a;
    centered('IN BLOOM', 190, '#fff4fb', 16);
    ctx.globalAlpha = 1;
    return;
  }
  // under the garden: how you're doing
  const left = Math.max(0, Math.floor((CLOSE - game.minutes) / TOUCH_MINUTES));
  txt(
    `TOUCHES ${String(game.touches)}/${String(game.par)}`,
    8,
    398,
    game.touches > game.par ? '#ffb0b0' : '#e8dcff',
    8,
  );
  txt(`${String(left)} LEFT`, WORLD_W - 8, 398, left <= 3 ? '#ffb0b0' : '#c9b8ff', 8, 'right');
  // the hint of the moment
  let hint = '';
  if (game.note) hint = game.note.text;
  else if (game.press?.egg !== null && game.press !== null && !game.touched)
    hint = 'LET GO TO LIGHT IT';
  else if (!game.pressed) hint = 'HOLD AN EGG TO SEE ITS RIPPLE';
  else if (!game.touched) hint = "MATCH EACH EGG'S HEART";
  else if (game.garden.tide && !game.tideSeen && game.gardenTime > 3)
    hint = 'TIDE: FLOATING EGGS SING';
  else if (game.gardenIndex === 1 && !game.mixSeen && game.gardenTime > 2)
    hint = 'RED + BLUE = PEONY';
  else if (game.press && game.press.egg !== null) {
    const egg = game.eggs[game.press.egg];
    if (egg) hint = `WISHES ${MIX_NAME[egg.wish]?.toUpperCase() ?? ''}`;
  }
  if (hint !== '') {
    const w = hint.length * 8 + 14;
    ctx.fillStyle = 'rgba(10,8,22,0.7)';
    ctx.fillRect(Math.round(WORLD_W / 2 - w / 2), 376, w, 15);
    centered(hint, 380, game.note ? '#ffe6a8' : '#f4eefc', 8);
  }
}

function draw(): void {
  ctx.drawImage(bgCanvas, 0, 0);
  // the sky darkens slowly as the evening goes on
  const late = clamp((game.minutes - OPEN) / (CLOSE - OPEN), 0, 1);
  ctx.fillStyle = `rgba(6,4,18,${String(Math.round(late * 22) / 100)})`;
  ctx.fillRect(0, 0, WORLD_W, HORIZON);
  drawHaze();
  if (game.mode === 'title' && game.eggs.length === 0) startGardenScenery();
  drawPond();
  drawWaterLinks();
  drawGlow();
  // trees and eggs, back to front
  const things: { y: number; draw: () => void }[] = [];
  game.trees.forEach((tree) =>
    things.push({
      y: tree.def.y,
      draw: () => {
        drawTree(tree);
      },
    }),
  );
  game.eggs.forEach((egg, i) =>
    things.push({
      y: egg.y,
      draw: () => {
        drawEgg(egg, i);
        drawPips(egg);
      },
    }),
  );
  things.sort((a, b) => a.y - b.y);
  for (const t of things) t.draw();
  drawPreview();
  drawSparkles();
  drawRain();
  drawMist();
  drawWords();
  screen.imageSmoothingEnabled = false;
  screen.drawImage(worldCanvas, 0, 0, WORLD_W * SCALE, WORLD_H * SCALE);
}

/** Behind the title: the first lawn, its eggs softly glowing in every colour. */
function startGardenScenery(): void {
  const garden = firstGarden;
  game.garden = garden;
  game.graph = buildGraph(garden);
  game.eggs = garden.eggs.map((def, i) => {
    const s = eggSize(def.y);
    const mask = [5, 4, 6, 1, 3, 5, 4, 7][i % 8] ?? 4;
    return {
      x: def.x,
      y: def.y,
      w: Math.round(EGG_W * s),
      h: Math.round(EGG_H * s),
      float: false,
      mask,
      shown: mask,
      wish: mask,
      rgb: [...mixRgb(mask)] as RGB,
      flash: 0,
      shake: 0,
      happy: 1,
      tone: i,
      tilt: Math.sin(def.x * 12.9898 + def.y * 78.233) * 0.12,
    };
  });
  game.trees = garden.trees.map((def, i) => {
    const tree = makeTree(def, i);
    tree.shown = i === 0 ? 5 : 6;
    tree.rgb = [...mixRgb(tree.shown)] as RGB;
    return tree;
  });
  paintBackground();
}

/* ---------- the HTML around the canvas ---------- */

const OVERLAYS = ['title', 'walk', 'over'] as const;
type Overlay = (typeof OVERLAYS)[number];

function showOnly(which: Overlay | null): void {
  for (const id of OVERLAYS) byId(id).hidden = id !== which;
}

function syncBar(): void {
  const playing = game.mode === 'play' || game.mode === 'bloom';
  byId('bar').hidden = !playing;
  const allowed = game.level.colours[game.gardenIndex] ?? 7;
  for (const lantern of document.querySelectorAll<HTMLButtonElement>('.lan')) {
    const ch = Number(lantern.dataset['ch']);
    lantern.hidden = !has(allowed, ch);
    lantern.setAttribute('aria-pressed', String(ch === game.channel));
  }
  const tide = buttonEl('tide');
  tide.hidden = !game.garden.tide;
  tide.textContent = game.tide === 1 ? 'LOW TIDE' : 'HIGH TIDE';
  tide.disabled = game.mode !== 'play' || game.closing;
  buttonEl('undo').disabled = game.mode !== 'play' || game.history.length === 0;
}

let shownScore = -1;
let shownClock = '';
function syncHud(): void {
  if (game.score !== shownScore) {
    shownScore = game.score;
    byId('score').textContent = String(game.score).padStart(6, '0');
  }
  const clock =
    game.mode === 'title'
      ? 'HAMA-RIKYU'
      : `${hhmm(game.minutes)}${game.minutes >= CLOSE - 15 && game.mode === 'play' ? ' LAST' : ''}`;
  if (clock !== shownClock) {
    shownClock = clock;
    byId('clock').textContent = clock;
  }
}

onLevelPick(LEVELS, (level) => {
  startVisit(level);
});
byId('walkOn').addEventListener('click', () => {
  walkOn();
});
byId('again').addEventListener('click', () => {
  startVisit(game.level);
});
byId('levels').addEventListener('click', () => {
  game.mode = 'title';
  game.eggs = [];
  showOnly('title');
  syncBar();
});

syncBar();
startLoop(update, draw, { pauseWhenHidden: true });
