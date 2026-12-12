/**
 * Onsensei: walk a first-time visitor between the pools of a mountain onsen and keep him relaxed.
 * Built into one inline script by tools/build-games.mjs.
 *
 * Layout of this module:
 *   config        the world, the places, the twists' tuning, the difficulty levels
 *   page          canvas, page elements, images, small helpers
 *   state         everything one game changes
 *   sound         sound effects and the background tune
 *   rules         the simulation: heat, prune, zen, the totonou cycle, events and twists, update()
 *   page HUD      the score line and the game-over panel (DOM)
 *   render        draw(): the scene, the characters, in-scene status, the panel under the scene
 *   input         taps and keys
 * The rules never draw; drawing only reads state.
 */
import {
  BG_IMG,
  WALK_IMG,
  HEAD_IMG,
  PORTRAIT_IMG,
  GUEST_IMG,
  PROP_IMG,
  CHEER_IMG,
} from './assets.js';
// The whole module too, for the optional cutscene art that the art pipeline may not have produced yet.
import * as assets from './assets.js';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { t } from './i18n';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import {
  img,
  orDefault,
  pixelPainter,
  textPainter,
  clamp,
  prefersReducedMotion,
} from '../engine/draw';
import { startLoop } from '../engine/loop';

/* ===== config ===== */

/** A point in world pixels: [x, y]. */
type Point = readonly [number, number];
type PoolId = 'hot' | 'warm' | 'cold';
/** Where he can be: one of the pools, or the deck. */
type PlaceId = PoolId | 'deck';

// A 160x240 pixel world drawn at 4x: the scene on top, the status panel below it.
const WORLD_WIDTH = 160;
const WORLD_HEIGHT = 240;
const PIXEL_SCALE = 4;
const SCENE_HEIGHT = 172;
// Images, masks and tint caches are kept at the canvas's real resolution: 4x the scene.
const SCENE_PX_WIDTH = WORLD_WIDTH * PIXEL_SCALE;
const SCENE_PX_HEIGHT = SCENE_HEIGHT * PIXEL_SCALE;

// Heat runs 0..100. The green ZEN band starts at 38..62 and narrows as the game gets harder.
const BAND_LO = 38;
const BAND_HI = 62;
const BAND_NARROWING = 3.5; // band points lost per unit of difficulty above 1
const FREEZING = 20; // below this he freezes (and, in the afterglow, the band's floor drops here)
const SCALDING = 80; // above this he overheats
const PRUNY_AT = 70; // prune at which he stops enjoying any heat
const MAX_TOWELS = 3;
const MAX_MULTIPLIER = 5;
const MAX_SCORE = 200000;
const GOAL = 5; // GOAL totonou cycles win the game
const PAR = 240; // each second under PAR is a speed bonus

/* ---------- the onsen ---------- */
/** A place he can be, with the heat it pulls him toward. */
interface Place {
  id: PlaceId;
  name: string;
  /** where his head sits in the water (the waterline), or where he stands on the deck */
  x: number;
  y: number;
  /** the heat he is pulled toward, and how fast (heat per second) */
  targetHeat: number;
  heatRate: number;
  /** prune gained per second (negative: he un-prunes) */
  prunePerSecond: number;
  /** points factor */
  pointsFactor: number;
}
/** A pool: a place with water. */
interface Pool extends Place {
  id: PoolId;
  /** the water: an ellipse centred on waterX, waterY */
  waterX: number;
  waterY: number;
  waterRadiusX: number;
  waterRadiusY: number;
  /** the (generous) tap area round the water's centre */
  tapRadiusX: number;
  tapRadiusY: number;
  /** where he climbs in and out */
  rim: Point;
  /** where bus tour guests sit, relative to x, y */
  guestSeats: readonly Point[];
}

const PLACES: { hot: Pool; warm: Pool; cold: Pool; deck: Place } = {
  hot: {
    id: 'hot',
    name: t('HOT'),
    x: 112,
    y: 58,
    waterX: 111,
    waterY: 61,
    waterRadiusX: 20,
    waterRadiusY: 10,
    tapRadiusX: 27,
    tapRadiusY: 16,
    rim: [104, 77],
    targetHeat: 100,
    heatRate: 7,
    prunePerSecond: 4.2,
    pointsFactor: 3,
    guestSeats: [
      [-11, 3],
      [11, 2],
      [1, -5],
    ],
  },
  warm: {
    id: 'warm',
    name: t('WARM'),
    x: 30,
    y: 116,
    waterX: 26,
    waterY: 116,
    waterRadiusX: 31,
    waterRadiusY: 26,
    tapRadiusX: 38,
    tapRadiusY: 32,
    rim: [70, 112],
    targetHeat: 72,
    heatRate: 2.2,
    prunePerSecond: 1.7,
    pointsFactor: 2,
    guestSeats: [
      [-14, -9],
      [13, -13],
      [-5, 13],
    ],
  },
  cold: {
    id: 'cold',
    name: t('COLD'),
    x: 132,
    y: 128,
    waterX: 132,
    waterY: 124,
    waterRadiusX: 29,
    waterRadiusY: 36,
    tapRadiusX: 34,
    tapRadiusY: 42,
    rim: [93, 114],
    targetHeat: 0,
    heatRate: 8,
    prunePerSecond: 0,
    pointsFactor: 1,
    guestSeats: [
      [-14, -17],
      [10, -21],
      [6, 17],
    ],
  },
  deck: {
    id: 'deck',
    name: t('DECK'),
    x: 64,
    y: 74,
    targetHeat: 32,
    heatRate: 1.5,
    prunePerSecond: -3.5,
    pointsFactor: 0.5,
  },
};
const POOLS: readonly PoolId[] = ['hot', 'warm', 'cold'];
const WAYPOINT: Point = [82, 100]; // the stone path's bend, which every walk between the low places passes

// Where things stand in the scene (world pixels; y is the ground line).
const BUCKET: Point = [47, 75];
const MILK_CRATE: Point = [85, 75];
const TOWEL_SHELF: Point = [69, 45];
const MONKEY_ENTRY: Point = [168, 80]; // off screen, in the bamboo
const ATTENDANT_DOOR: Point = [44, 42];
const ATTENDANT_POST: Point = [29, 67];
const ICE_RADIUS = 12; // how far round the waypoint snow glazes the stones
/** What the snow monkey is after: his towels, or a bath in one of the pools. */
type MonkeyGoal = PoolId | 'towel';
const MONKEY_SPOT: Record<PoolId, Point> = { hot: [124, 59], warm: [43, 103], cold: [142, 107] };
const MONKEY_VIA: Record<MonkeyGoal, readonly Point[]> = {
  hot: [[136, 78]],
  warm: [[128, 82], WAYPOINT, [62, 100]],
  cold: [[152, 90]],
  towel: [
    [128, 82],
    [96, 80],
    [88, 62],
  ],
};

/** One step of the totonou cycle. */
interface CycleStep {
  place: PlaceId;
  label: string;
  colour: string;
  /** seconds he must stay there */
  need: number;
  /** where its "go here next" tag floats while he is elsewhere */
  tag: Point;
}
// The totonou cycle: HOT, then COLD, then REST, each for `need` seconds.
const CYCLE_STEPS: readonly CycleStep[] = [
  { place: 'hot', label: t('1 HOT'), colour: '#ff8a3a', need: 3, tag: [111, 47] },
  { place: 'cold', label: t('2 COLD'), colour: '#5aa8ff', need: 2, tag: [124, 86] },
  { place: 'deck', label: t('3 REST'), colour: '#8fd14f', need: 3, tag: [46, 55] },
];
const REST_STEP = 2; // the index of the last step, REST

/** A difficulty level: its name (n), the multiplier on the final score (m) and its head start on the difficulty ramp. */
interface Difficulty {
  n: string;
  m: number;
  headStart: number;
}
type LevelIndex = 0 | 1 | 2;
const LEVELS: readonly [Difficulty, Difficulty, Difficulty] = [
  { n: t('WARM'), m: 1, headStart: 0 },
  { n: t('STEAMY'), m: 1.5, headStart: 0.35 },
  { n: t('SCALDING'), m: 2, headStart: 0.7 },
];

/* ---------- twists: a snow monkey, the bath attendant, cold milk, sakura and icy stones ----------
   every one of them shows itself IN the scene (a sprite, a speech bubble, a blinking target), so eyes can stay on the onsen.
   Each entry is indexed by level: [WARM, STEAMY, SCALDING]. They also scale with the difficulty ramp. */
type ByLevel = readonly [warm: number, steamy: number, scalding: number];
interface TwistTuning {
  /** seconds until the first monkey */
  monkeyFirst: ByLevel;
  /** seconds the monkey takes to reach his goal */
  monkeyRunTime: ByLevel;
  /** seconds until the attendant first comes out */
  attendantFirst: ByLevel;
  /** zen lost for getting in unrinsed while she watches */
  attendantPenalty: ByLevel;
  /** seconds the milk stays cold */
  milkLife: ByLevel;
  /** walking speed on ice */
  iceSpeed: ByLevel;
  /** seconds he stops when he first slips */
  slipPause: ByLevel;
}
const TWIST_TUNING: TwistTuning = {
  monkeyFirst: [45, 32, 24],
  monkeyRunTime: [6.5, 5, 4.2],
  attendantFirst: [60, 42, 32],
  attendantPenalty: [6, 10, 14],
  milkLife: [14, 11, 9],
  iceSpeed: [0.65, 0.55, 0.5],
  slipPause: [0, 0.5, 0.8],
};

/* ===== page: canvas, elements, images and helpers ===== */
function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Onsensei: missing ${what}`);
  return value;
}
function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}
function context2d(canvasElement: HTMLCanvasElement): CanvasRenderingContext2D {
  return need(canvasElement.getContext('2d'), '2d context');
}
const gameElement = byId('game');
if (!(gameElement instanceof HTMLCanvasElement)) throw new Error('Onsensei: #game is not a canvas');
const canvas = gameElement;
const ctx = context2d(canvas);
ctx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // sprites are stored at 4x so they keep their detail
const stage = byId('stage');
const elScore = byId('score');
const elSoak = byId('soak');
const elTitle = byId('title');
const elOver = byId('over');
const reduceMotion = prefersReducedMotion();
const px = pixelPainter(ctx);
const txt = textPainter(ctx);
function pick<T>(items: readonly T[]): T {
  return need(items[Math.floor(Math.random() * items.length)], 'item to pick');
}
function randomBetween(low: number, high: number): number {
  return low + Math.random() * (high - low);
}
function inEllipse(
  x: number,
  y: number,
  centreX: number,
  centreY: number,
  radiusX: number,
  radiusY: number,
): boolean {
  const normalX = (x - centreX) / radiusX;
  const normalY = (y - centreY) / radiusY;
  return normalX * normalX + normalY * normalY <= 1;
}

/* ---------- sprites ----------
   All sheets are stored at 4x (the canvas's real resolution) and built by tools/build_onsensei.py from art/sheets/.
   bg 160x172 scene;  walk 18x26: right, bucket, wave, back, front+towel;  head 16x14 (cut at the waterline):
   relaxed, towel, chilly, frozen, hot, overheated;  portrait 56x56: relaxed, towel, bucket, pruny, sake, chilly,
   cold, frozen, hot, overheated;  guest 12x12 heads;  prop 16x12: bucket, tray, sake, towel, ladle;  cheer 40x40 */
// An image the art pipeline did not produce is a 1x1 placeholder: draw a fallback shape instead.
function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}
const bgImg = img(BG_IMG);
const walkImg = img(WALK_IMG);
const headImg = img(HEAD_IMG);
const portraitImg = img(PORTRAIT_IMG);
const guestImg = img(GUEST_IMG);
const propImg = img(PROP_IMG);
const cheerImg = img(CHEER_IMG);

/* ===== state ===== */
type GameState = 'title' | 'play' | 'over';
type EventType = 'snow' | 'sun' | 'surge' | 'bus';

/** Something that follows a path of waypoints (see follow()). */
interface PathWalker {
  path: readonly Point[];
  /** the index of the waypoint it last passed */
  segment: number;
  x: number;
  y: number;
  /** which way it faces: the x part of its direction */
  dirX: number;
}
/** His walk between two places. */
interface Walk {
  path: readonly Point[];
  segment: number;
  x: number;
  y: number;
  destination: PlaceId;
  speed: number;
  /** seconds he has been walking (it carries over a change of mind) */
  time: number;
  /** the direction he is walking in */
  dirX: number;
  dirY: number;
  /** seconds he stands still after slipping */
  pauseTime: number;
  /** he has slipped on the ice already this walk */
  slipped: boolean;
}
/** An event announced in the forecast. */
interface PlannedEvent {
  type: EventType;
  /** the pool a surge or a bus tour picks */
  pool: PoolId;
  startAt: number;
  duration: number;
}
/** The event happening now. */
interface ActiveEvent extends PlannedEvent {
  endAt: number;
}
/** A bus tour guest in a pool. */
interface Guest {
  x: number;
  y: number;
  /** which face from the guest sheet */
  face: number;
  /** offset of the bobbing animation */
  phase: number;
}
/** The tray of sake drifting across his pool. */
interface Tray {
  pool: PoolId;
  x: number;
  /** where it leaves the water */
  endX: number;
  y: number;
  /** 1: drifts right, -1: drifts left */
  direction: number;
  speed: number;
  /** fade: 0..1 in, then counts on to 1.6 out */
  fade: number;
  /** he tapped it */
  taken: boolean;
  /** he climbed out and left it behind */
  lost: boolean;
}
type MonkeyMode = 'go' | 'sit' | 'run' | 'flee';
interface Monkey extends PathWalker {
  goal: MonkeyGoal;
  mode: MonkeyMode;
  /** seconds since he appeared */
  age: number;
  /** carrying a stolen towel */
  holdingTowel: boolean;
  /** seconds of bath left */
  bathTimeLeft: number;
  speed: number;
}
type AttendantMode = 'in' | 'watch' | 'out';
interface Attendant extends PathWalker {
  mode: AttendantMode;
  /** her fade in and out */
  alpha: number;
  /** seconds left of her bow (he rinsed) or her scolding (he did not) */
  bowTime: number;
  madTime: number;
  /** when she stops watching */
  watchUntil: number;
}
interface Milk {
  /** seconds it stays cold for */
  timeLeft: number;
  lifetime: number;
}
interface Sakura {
  endAt: number;
}
/** The TOTONOU! banner. */
interface Banner {
  age: number;
  points: number;
  /** the multiplier the points were earned at */
  multiplier: number;
  win: boolean;
}
/** Floating text. */
interface Popup {
  x: number;
  y: number;
  text: string;
  colour: string;
  life: number;
  maxLife: number;
  size: number;
}
interface SteamPuff {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  phase: number;
  width: number;
}
interface Snowflake {
  x: number;
  y: number;
  speed: number;
  phase: number;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  colour: string;
}
interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  colour: string;
}
/** The little effects on him: frosty breath, sweat drops, steam off his head, zen sparkles. */
type EffectKind = 'breath' | 'sweat' | 'steam' | 'sparkle';
interface BodyEffect {
  kind: EffectKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity?: number;
  life: number;
  maxLife: number;
  phase?: number;
}

/** The cooked-dumpling ending: where he was when he boiled over, and how long ago (see COOK_POOF). */
interface Cooked {
  x: number; // the waterline (in a pool) or his feet (on foot), world pixels
  y: number;
  inPool: boolean;
  time: number; // seconds since the game ended
}
/** The secret massage cutscene: which panel (see MASSAGE_PANELS) and how long it has shown. */
interface Massage {
  panel: number;
  /** seconds into this panel */
  elapsed: number;
  /** seconds since the cutscene began */
  total: number;
  /** the points the bonus is worth (fixed when it starts) */
  bonus: number;
  /** seconds since the last kneading pat sound */
  patTime: number;
}

let state: GameState = 'title';
let curLevel: Difficulty = LEVELS[0];
let levelIndex: LevelIndex = 0;
let now = 0; // seconds since the page opened (animation clock, runs on the title screen too)
let playTime = 0; // seconds of this game
let won = false;
let points = 0; // the running score, fractional
let score = 0; // what is shown: points capped, then the final score
const bestStore = bestScore('onsensei.best');
let best = bestStore.read();
// him
let heat = 50;
let prune = 0;
let zen = 100; // the "health" bar: the game ends at 0
let bandLo = BAND_LO;
let bandHi = BAND_HI;
let multiplier = 1;
let lowArmed = true; // the multiplier drops once each time zen falls below 25
let towels = 2;
let towelTime = 0; // a cold towel is on his head
let spot: PlaceId = 'warm'; // where he is (or last was, while walking): a pool or 'deck'
let walk: Walk | null = null; // the walk in progress
let cycleStep = 0; // the index of the next CYCLE_STEPS step
let cycleTime = 0; // seconds spent on the current step
let totonouCount = 0;
let sipTime = 0; // drinking the sake
let happyTime = 0; // grinning after a totonou
// events: snow, sun, a hot surge in one pool, a bus tour filling one pool
let curEvent: ActiveEvent | null = null;
let nextEvent: PlannedEvent | null = null;
let lastType: EventType | '' = '';
let guests: Guest[] = []; // the bus tour
let tray: Tray | null = null; // the floating sake tray
let trayCooldown = 14;
// twists
let monkey: Monkey | null = null;
let monkeyAt = 0;
let attendant: Attendant | null = null;
let attendantAt = 0;
let milk: Milk | null = null;
let milkAt = 0;
let sakura: Sakura | null = null;
let sakuraAt = 0;
let iceAlpha = 0; // how glazed the stone path is, 0..1
let rinsed = false; // rinsed at the bucket since his last dip
let rinseTime = 0;
let rinseQueued = false; // rinse once the walk to the deck ends
let milkQueued = false; // drink once the walk to the deck ends
let drinkTime = 0;
// effects and feedback
let banner: Banner | null = null; // the TOTONOU! banner
let popups: Popup[] = []; // floating text
let steam: SteamPuff[] = [];
let snow: Snowflake[] = [];
let particles: Particle[] = [];
let petals: Petal[] = [];
let bodyEffects: BodyEffect[] = []; // little effects on him: breath, sweat, steam and zen sparkles
let secondTime = 0; // points are shown once a second...
let secondPoints = 0; // ...totted up here
let warnTime = 0;
let overTime = 0; // delay before the game-over panel shows
let lastScaldAt = -99; // playTime when he was last above SCALDING
let cooked: Cooked | null = null; // lost by overheating: he turns into a dumpling before the results
let dumpleTime = -1; // seconds since he began to boil over into a dumpling in play (see DUMPLE_POOF); -1: himself
let dumpledOnce = false; // the first time each game he says DUMPLING!
let undumpleTime = 99; // seconds since he popped back out of the dumpling
let tapHintTime = 0;
// the secret
let massage: Massage | null = null; // the massage cutscene while it plays (the onsen waits)
let secretFound = false; // once a game
let norenTaps: number[] = []; // when he last tapped the noren from the deck (now, in seconds)
let norenSway = 0; // seconds left of the noren's little sway

/* ===== sound ===== */
const sfx = {
  step(): void {
    beep(520, 0.03, 'triangle', 0.03, 80);
  },
  splash(): void {
    beep(900, 0.12, 'triangle', 0.05, -600);
    beep(1400, 0.08, 'sine', 0.03, -900, 0.04);
  },
  out(): void {
    beep(500, 0.08, 'triangle', 0.04, 400);
  },
  towel(): void {
    beep(1320, 0.06, 'sine', 0.05);
    beep(1760, 0.1, 'sine', 0.05, 0, 0.07);
  },
  sake(): void {
    for (const [index, frequency] of [1047, 1319, 1568].entries())
      beep(frequency, 0.09, 'triangle', 0.06, 0, index * 0.06);
  },
  pip(): void {
    beep(880, 0.07, 'square', 0.04);
    beep(1175, 0.09, 'square', 0.04, 0, 0.07);
  },
  toto(): void {
    for (const [index, frequency] of [587, 740, 880, 1175, 880, 1175, 1480].entries())
      beep(frequency, 0.12, 'square', 0.05, 0, index * 0.08);
  },
  warn(): void {
    beep(330, 0.08, 'square', 0.035, -60);
  },
  nope(): void {
    beep(140, 0.1, 'square', 0.05, -30);
  },
  news(): void {
    beep(988, 0.08, 'triangle', 0.05);
    beep(740, 0.12, 'triangle', 0.05, 0, 0.1);
  },
  drop(): void {
    beep(392, 0.15, 'triangle', 0.05, -120);
    beep(294, 0.2, 'triangle', 0.05, -80, 0.12);
  },
  monkey(): void {
    beep(1500, 0.06, 'square', 0.04, 500);
    beep(1700, 0.07, 'square', 0.04, 500, 0.09);
  },
  shoo(): void {
    beep(700, 0.12, 'triangle', 0.06, -450);
    beep(1200, 0.06, 'square', 0.03, 300, 0.05);
  },
  bell(): void {
    beep(1568, 0.3, 'sine', 0.05);
    beep(2093, 0.35, 'sine', 0.03, 0, 0.12);
  },
  slip(): void {
    beep(420, 0.18, 'sawtooth', 0.03, -260);
  },
  chime(): void {
    for (const [index, frequency] of [880, 988, 1175, 1319, 1568].entries())
      beep(frequency, 0.16, 'sine', 0.04, 0, index * 0.07);
  },
  over(): void {
    for (const [index, frequency] of [784, 659, 587, 440, 392].entries())
      beep(frequency, 0.28, 'triangle', 0.07, 0, index * 0.2);
  },
  sizzle(): void {
    for (let index = 0; index < 8; index++)
      beep(1500 + (index % 3) * 260, 0.06, 'sawtooth', 0.018, -700, index * 0.11);
  },
  poof(): void {
    beep(180, 0.16, 'triangle', 0.08, 520);
    beep(1250, 0.1, 'sine', 0.04, -700, 0.04);
    sfx.ding(0.32);
  },
  // the steamer's timer
  ding(delay = 0): void {
    beep(1568, 0.45, 'sine', 0.05, 0, delay);
    beep(2093, 0.5, 'sine', 0.03, 0, delay + 0.04);
  },
  unpoof(): void {
    beep(520, 0.08, 'triangle', 0.06, -300);
    beep(660, 0.12, 'square', 0.03, 400, 0.06);
  },
};
/* a calm koto-ish loop on the D major pentatonic */
const PENTATONIC = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880];
const TUNE = [
  5, -1, 4, 3, -1, -1, 4, -1, 5, 7, -1, 5, 4, -1, 3, -1, 2, -1, 3, 4, -1, -1, 3, -1, 2, 1, -1, 0,
  -1, -1, -1, -1,
];
const TUNE_STEP = 0.3; // seconds per note; -1 in TUNE is a rest
let tuneStep = 0;
let tuneTime = 0;
function music(deltaSeconds: number): void {
  tuneTime -= deltaSeconds;
  if (tuneTime > 0) return;
  tuneTime += TUNE_STEP;
  const note = TUNE[tuneStep % TUNE.length] ?? -1;
  const pitch = note >= 0 ? PENTATONIC[note] : undefined;
  if (pitch !== undefined) {
    beep(pitch, 0.5, 'triangle', 0.035);
    beep(pitch * 2, 0.18, 'sine', 0.008);
  }
  // a soft bass on beats 1 and 3 of each bar, alternating chords every two bars
  if (tuneStep % 8 === 0) beep(tuneStep % 32 < 16 ? 73.4 : 110, 0.9, 'sine', 0.05);
  if (tuneStep % 8 === 4) beep(tuneStep % 32 < 16 ? 110 : 98, 0.6, 'sine', 0.03);
  tuneStep++;
}

/* ===== rules: derived state ===== */
// The difficulty ramp: 1 at the start of WARM, up to 2.2, plus the level's head start.
function difficulty(): number {
  return Math.min(2.2, 1 + playTime / 90 + curLevel.headStart);
}
// Where he is for temperature: walking counts as the deck.
function place(): PlaceId {
  return walk ? 'deck' : spot;
}
// The afterglow: on the REST step, out of the water, being cool is bliss rather than a chill.
function glow(): boolean {
  return cycleStep === REST_STEP && (walk !== null || spot === 'deck');
}
// The bottom of the green band right now (it drops to FREEZING in the afterglow).
function bandFloor(): number {
  return glow() ? FREEZING : bandLo;
}
function inBand(): boolean {
  return heat >= bandFloor() && heat <= bandHi;
}
// Sharing his pool with a bus tour or the monkey: no points.
function crowded(): boolean {
  return !walk && (busy(spot) || monkeyIn(spot));
}
// A bus tour has taken this pool.
function busy(placeId: PlaceId): boolean {
  return curEvent?.type === 'bus' && curEvent.pool === placeId;
}
function monkeyIn(placeId: PlaceId): boolean {
  return monkey?.mode === 'sit' && monkey.goal === placeId;
}
/** The pull of a place right now. */
interface Pull {
  targetHeat: number;
  /** heat per second */
  heatRate: number;
  prunePerSecond: number;
}
// The pull of each place right now, with the weather: its target heat, how fast he heads there
// (heat per second) and the prune per second.
function placePull(placeId: PlaceId): Pull {
  const pulling = PLACES[placeId];
  let targetHeat = pulling.targetHeat;
  let heatRate = pulling.heatRate;
  const prunePerSecond = pulling.prunePerSecond;
  if (curEvent) {
    if (curEvent.type === 'snow') {
      if (placeId === 'deck') {
        targetHeat = 5;
        heatRate = 4;
      } else if (placeId === 'cold') heatRate = 10;
      else if (placeId === 'warm') targetHeat = 64;
    } else if (curEvent.type === 'sun') {
      targetHeat = Math.min(100, targetHeat + 14);
      if (placeId === 'cold') heatRate = 7;
      else if (placeId === 'warm') heatRate = 2.6;
    } else if (curEvent.type === 'surge' && curEvent.pool === placeId) {
      if (placeId === 'hot') heatRate = 12;
      else if (placeId === 'warm') {
        targetHeat = 92;
        heatRate = 4.5;
      } else {
        targetHeat = 40;
        heatRate = 5;
      }
    }
  }
  return { targetHeat, heatRate, prunePerSecond };
}

/* ===== rules: effects spawned by the rules ===== */
// Floating text, kept inside the screen.
function pop(
  x: number,
  y: number,
  text: string,
  colour: string,
  life: number,
  size?: number,
): void {
  const fontSize = orDefault(size, 6);
  popups.push({
    x: clamp(x, 2 + (text.length * fontSize) / 2, WORLD_WIDTH - 2 - (text.length * fontSize) / 2),
    y,
    text,
    colour,
    life,
    maxLife: life,
    size: fontSize,
  });
}
function splash(x: number, y: number, count: number): void {
  for (let index = 0; index < (reduceMotion ? 3 : count); index++)
    particles.push({
      x: x + randomBetween(-5, 5),
      y,
      vx: randomBetween(-20, 20),
      vy: -randomBetween(15, 40),
      life: randomBetween(0.3, 0.55),
      colour: index % 2 ? '#e8fbff' : '#9fd8ff',
    });
}
function sparkle(x: number, y: number, count: number): void {
  for (let index = 0; index < (reduceMotion ? 4 : count); index++)
    particles.push({
      x,
      y,
      vx: randomBetween(-45, 45),
      vy: -randomBetween(20, 70),
      life: randomBetween(0.5, 0.9),
      colour: pick(['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}

/* ===== rules: paths ===== */
// Things that walk a path (see PathWalker) between waypoints.
function pathLength(path: readonly Point[]): number {
  let length = 0;
  for (let index = 1; index < path.length; index++) {
    const [fromX, fromY] = need(path[index - 1], 'path point');
    const [toX, toY] = need(path[index], 'path point');
    length += Math.hypot(toX - fromX, toY - fromY);
  }
  return length;
}
// Moves `walker` along its path by speed * deltaSeconds; returns true at the end of it.
function follow(walker: PathWalker, speed: number, deltaSeconds: number): boolean {
  let distanceLeft = speed * deltaSeconds;
  while (distanceLeft > 0 && walker.segment < walker.path.length - 1) {
    const [nextX, nextY] = need(walker.path[walker.segment + 1], 'next waypoint');
    const deltaX = nextX - walker.x;
    const deltaY = nextY - walker.y;
    const distance = Math.hypot(deltaX, deltaY);
    if (distance > 0.01) walker.dirX = deltaX / distance;
    if (distance <= distanceLeft) {
      walker.x = nextX;
      walker.y = nextY;
      walker.segment++;
      distanceLeft -= distance;
    } else {
      walker.x += (deltaX / distance) * distanceLeft;
      walker.y += (deltaY / distance) * distanceLeft;
      distanceLeft = 0;
    }
  }
  return walker.segment >= walker.path.length - 1;
}

/* ===== rules: game flow ===== */
function startGame(): void {
  unlockAudio();
  state = 'play';
  won = false;
  playTime = 0;
  bandLo = BAND_LO;
  bandHi = BAND_HI;
  score = 0;
  points = 0;
  heat = 50;
  prune = 0;
  zen = 100;
  multiplier = 1;
  towels = 2;
  towelTime = 0;
  lowArmed = true;
  totonouCount = 0;
  spot = 'warm';
  walk = null;
  cycleStep = 0;
  cycleTime = 0;
  curEvent = null;
  lastType = '';
  guests = [];
  tray = null;
  trayCooldown = randomBetween(12, 18);
  sipTime = 0;
  happyTime = 0;
  banner = null;
  popups = [];
  particles = [];
  snow = [];
  bodyEffects = [];
  secondTime = 0;
  secondPoints = 0;
  warnTime = 0;
  overTime = 0;
  lastScaldAt = -99;
  cooked = null;
  dumpleTime = -1;
  dumpledOnce = false;
  undumpleTime = 99;
  tuneStep = 0;
  tuneTime = 0;
  tapHintTime = 5;
  massage = null;
  secretFound = false;
  norenTaps = [];
  norenSway = 0;
  nextEvent = plan(16);
  resetTwists();
  elTitle.hidden = true;
  elOver.hidden = true;
  hud();
}
/* ---------- events: one at a time, never the same kind twice in a row, announced in the forecast ---------- */
const EVENT_TYPES: readonly EventType[] = ['snow', 'sun', 'surge', 'bus'];
function plan(when: number): PlannedEvent {
  const types = EVENT_TYPES.filter((type) => type !== lastType);
  const type = pick(types);
  return { type, pool: pick(POOLS), startAt: when, duration: randomBetween(10, 14) };
}
const EVENT_NAME: Record<EventType, string> = {
  snow: t('SNOW'),
  sun: t('SUN'),
  surge: t('SURGE'),
  bus: t('BUS TOUR'),
};
function startEvent(planned: PlannedEvent): void {
  const event: ActiveEvent = { ...planned, endAt: playTime + planned.duration };
  curEvent = event;
  nextEvent = null;
  lastType = event.type;
  sfx.news();
  const pool = PLACES[event.pool];
  if (event.type === 'bus') {
    const count = Math.random() < 0.5 ? 2 : 3;
    guests = [];
    for (const [offsetX, offsetY] of pool.guestSeats.slice(0, count)) {
      guests.push({
        x: pool.x + offsetX,
        y: pool.y + offsetY,
        face: Math.floor(Math.random() * 6),
        phase: Math.random() * 6,
      });
      splash(pool.x + offsetX, pool.y + offsetY, 5);
    }
    pop(pool.x, pool.y - 26, t('BUS TOUR!'), '#ffd84a', 1.6);
  } else if (event.type === 'surge') pop(pool.x, pool.y - 26, t('SURGE!'), '#ff7a45', 1.6);
  else
    pop(
      80,
      40,
      event.type === 'snow' ? t('SNOW!') : t('SUNNY!'),
      event.type === 'snow' ? '#e8fbff' : '#ffd84a',
      1.6,
      8,
    );
}
function endEvent(event: ActiveEvent): void {
  if (event.type === 'bus')
    for (const guest of guests) {
      splash(guest.x, guest.y, 4);
    }
  guests = [];
  const ramp = difficulty();
  const gap = Math.max(9, randomBetween(14, 22) / Math.sqrt(ramp));
  nextEvent = plan(playTime + gap);
  curEvent = null;
}
function gameOver(): void {
  state = 'over';
  overTime = won ? 2.4 : 1.1;
  // Cooked: he lost while above SCALDING, or within COOKED_GRACE seconds of it (the heat lags as
  // he climbs out). Then he boils over into a dumpling and the panel waits for it.
  // A dumpling already (or on the way) skips the build-up it has had.
  if (!won && (dumpleTime >= 0 || playTime - lastScaldAt <= COOKED_GRACE)) {
    const at = himPosition();
    const poof = cookPoof();
    const already = dumpled();
    const time = already ? poof + 1 : dumpleTime >= 0 ? (dumpleTime / DUMPLE_POOF) * poof : 0;
    cooked = { x: at.x, y: at.y, inPool: !at.onFoot, time };
    walk = null; // he stops where he is
    bodyEffects = []; // no sweat on a dumpling
    overTime = reduceMotion ? COOKED_PANEL_REDUCED : COOKED_PANEL - Math.min(time, poof);
    if (already) sfx.ding();
    else if (reduceMotion) sfx.poof();
    else if (dumpleTime < 0) sfx.sizzle(); // a dumpling on the way is sizzling already
    dumpleTime = -1;
  } else if (!won) sfx.over();
  let base = Math.floor(points);
  let bonus = '';
  if (won) {
    // reaching totonou: a win bonus, plus more for doing it fast and staying calm
    const speed = Math.max(0, Math.round((PAR - playTime) * 40));
    const calm = Math.round(zen * 20);
    base += 5000 + speed + calm;
    bonus = t('TOTONOU +5000<br>SPEED +{speed} &middot; CALM +{calm}', { speed, calm });
  }
  score = Math.min(MAX_SCORE, Math.round(base * curLevel.m));
  reportScore(score);
  if (score > best) {
    best = score;
    bestStore.save(best);
  }
  showResults(base, bonus);
}

/* ---------- the cooked-dumpling ending: red, steam, POOF, a steamed dumpling (drawn in "render: cooked") ---------- */
const COOKED_GRACE = 2; // seconds after he was last scalding that a loss still counts as overheating
const COOK_POOF = 1.4; // seconds of reddening and billowing steam before the poof
const COOKED_PANEL = 3.3; // seconds before the results panel shows
const COOKED_PANEL_REDUCED = 1.4; // with reduced motion there is no build-up: he is a dumpling at once
// The poof comes at once with reduced motion.
function cookPoof(): number {
  return reduceMotion ? 0 : COOK_POOF;
}
function updateCooked(cooking: Cooked, deltaSeconds: number): void {
  const before = cooking.time;
  cooking.time += deltaSeconds;
  const poof = cookPoof();
  if (poof > 0 && before < poof && cooking.time >= poof) {
    sfx.poof();
    const top = cooking.y - (cooking.inPool ? 6 : 10);
    poofCloud(cooking.x, top, 22, 1);
    pop(cooking.x, top - 14, t('POOF!'), '#fff6e6', 1.1, 8);
  }
}
// A ring of sparks bursting out from (x, y); `speed` scales how far they fly.
function poofCloud(x: number, y: number, count: number, speed: number): void {
  for (let index = 0; index < count; index++) {
    const angle = (index / count) * Math.PI * 2;
    const velocity = randomBetween(30, 60) * speed;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * velocity,
      vy: Math.sin(angle) * velocity * 0.7 - 10,
      life: randomBetween(0.35, 0.6) * speed,
      colour: pick(['#ffffff', '#fff6e6', '#ff9ab8', '#ffd84a']),
    });
  }
}

/* ---------- a dumpling while scalding: above SCALDING in play he boils over into the dumpling ---------- */
/* It is only a look: the overheating penalties are the downside. He stays a dumpling (sitting in
   the pool, hopping along the path, sitting on the deck, all steaming) until he cools below
   UNDUMPLE_AT, then pops back. Losing as one plays the cooked ending without its build-up. */
const UNDUMPLE_AT = 70; // below this heat he is himself again (well under SCALDING, so it doesn't flicker)
const DUMPLE_POOF = 0.75; // seconds of the quick build-up before the poof
const UNPOOF_TIME = 0.35; // seconds of the little cloud as he pops back
const HOP_TIME = 0.5; // seconds per hop along the path
// The poof comes at once with reduced motion.
function dumplePoof(): number {
  return reduceMotion ? 0 : DUMPLE_POOF;
}
// He is the dumpling now (past the build-up).
function dumpled(): boolean {
  return dumpleTime >= dumplePoof(); // -1 while he is himself
}
function updateDumpled(deltaSeconds: number): void {
  undumpleTime += deltaSeconds;
  if (dumpleTime < 0) {
    if (heat <= SCALDING) return;
    dumpleTime = 0;
    if (dumplePoof() > 0) sfx.sizzle();
    else dumplePoofIn();
    return;
  }
  const before = dumpleTime;
  dumpleTime += deltaSeconds;
  const poof = dumplePoof();
  if (before < poof && dumpleTime >= poof) dumplePoofIn();
  if (heat < UNDUMPLE_AT) {
    if (dumpled()) dumplePoofOut();
    dumpleTime = -1;
  }
}
function dumplePoofIn(): void {
  const { x, y, onFoot } = himPosition();
  const top = y - (onFoot ? 10 : 6);
  sfx.poof();
  poofCloud(x, top, 16, 0.8);
  pop(x, top - 16, dumpledOnce ? t('POOF!') : t('DUMPLING!'), '#ffd84a', 1.3, dumpledOnce ? 6 : 8);
  dumpledOnce = true;
  bodyEffects = bodyEffects.filter((effect) => effect.kind !== 'sweat');
}
function dumplePoofOut(): void {
  const { x, y, onFoot } = himPosition();
  const top = y - (onFoot ? 12 : 7);
  sfx.unpoof();
  poofCloud(x, top, 10, 0.6);
  pop(x, top - 16, t('UN-DUMPLED!'), '#bfe8ff', 1.3);
  undumpleTime = 0;
}
// How high the dumpling is off the path (0..1 of a hop) while hopping along it.
function hopHeight(current: Walk | null): number {
  if (!current || current.pauseTime > 0 || reduceMotion) return 0;
  return Math.sin(((current.time / HOP_TIME) % 1) * Math.PI);
}

/* ---------- walking: out of the water at the rim, along the stone path, in at the next rim ---------- */
const WALK_SPEED = 40; // world pixels per second
const SHORTEST_WALK = 0.7; // seconds: a fresh short walk still reads as a walk

function goTo(destination: PlaceId): void {
  if (state !== 'play') return;
  if (walk ? walk.destination === destination : spot === destination) return;
  if (destination !== 'deck' && busy(destination)) {
    pop(PLACES[destination].x, PLACES[destination].y - 20, t('FULL!'), '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  if (destination !== 'deck' && monkey && monkeyIn(destination)) {
    pop(monkey.x, monkey.y - 30, t('SHOO IT FIRST'), '#ffb7c9', 1.2);
    sfx.nope();
    return;
  }
  rinseQueued = false;
  milkQueued = false;
  rinseTime = 0;
  let startX: number;
  let startY: number;
  const fresh = !walk;
  if (walk) {
    startX = walk.x;
    startY = walk.y;
  } else if (spot === 'deck') {
    startX = PLACES.deck.x;
    startY = PLACES.deck.y;
  } else {
    const leaving = PLACES[spot];
    startX = leaving.rim[0];
    startY = leaving.rim[1];
    splash(leaving.x, leaving.y, 6);
    sfx.out();
    if (tray?.pool === spot) tray.lost = true;
  }
  const end: Point =
    destination === 'deck' ? [PLACES.deck.x, PLACES.deck.y] : PLACES[destination].rim;
  const path: Point[] = [[startX, startY]];
  // the upper places (the hot pool's rim and the deck) are joined directly; anything lower goes via the waypoint
  if (
    !(startY < 92 && end[1] < 92) &&
    Math.abs(startX - WAYPOINT[0]) + Math.abs(startY - WAYPOINT[1]) > 3
  )
    path.push(WAYPOINT);
  path.push(end);
  walk = {
    path,
    segment: 0,
    x: startX,
    y: startY,
    destination,
    // a fresh short walk takes at least SHORTEST_WALK; a change of mind mid-walk goes at full speed
    speed: fresh ? Math.min(WALK_SPEED, pathLength(path) / SHORTEST_WALK) : WALK_SPEED,
    time: walk ? walk.time : 0,
    dirX: 1,
    dirY: 0,
    pauseTime: 0,
    slipped: walk ? walk.slipped : false,
  };
}
function arrive(finished: Walk): void {
  const destination = finished.destination;
  const rinseOnTheWay = rinseQueued && destination === 'deck';
  walk = null;
  spot = destination;
  if (destination !== 'deck') {
    splash(PLACES[destination].x, PLACES[destination].y, 10);
    sfx.splash();
    etiquette(destination);
  } else {
    sfx.step();
    if (milkQueued && milk) drinkMilk();
    if (rinseQueued) startRinse();
  }
  milkQueued = false;
  rinseQueued = false;
  // the totonou order: HOT, then COLD, then REST. Going back to the same step is fine, anything else starts over.
  // A quick rinse at the bucket on the way to COLD is allowed.
  if (cycleStep === 1 && destination !== 'cold' && destination !== 'hot' && !rinseOnTheWay)
    cycleStep = 0;
  else if (cycleStep === REST_STEP && destination !== 'deck' && destination !== 'cold')
    cycleStep = 0;
  cycleTime = 0;
}
// A cold towel on his head: for 6 s his heat cannot rise.
function useTowel(): void {
  if (state !== 'play') return;
  if (walk || spot === 'deck') {
    pop(PLACES.deck.x, PLACES.deck.y - 34, t('SOAK FIRST'), '#bfe8ff', 1);
    sfx.nope();
    return;
  }
  if (towelTime > 0) return;
  if (towels <= 0) {
    pop(PLACES[spot].x, PLACES[spot].y - 22, t('NO TOWELS'), '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  towels--;
  towelTime = 6;
  sfx.towel();
  pop(PLACES[spot].x, PLACES[spot].y - 22, 'AAAH...', '#bfe8ff', 1.2);
}
// The cycle is complete: points, a bigger multiplier, a towel back, and maybe the win.
function totonou(): void {
  const earned = 200 * multiplier;
  points += earned;
  totonouCount++;
  const shown: Banner = { age: 0, points: earned, multiplier, win: false };
  banner = shown;
  multiplier = Math.min(MAX_MULTIPLIER, multiplier + 1);
  towels = Math.min(MAX_TOWELS, towels + 1);
  cycleStep = 0;
  cycleTime = 0;
  happyTime = 3;
  sfx.toto();
  sparkle(PLACES.deck.x, PLACES.deck.y - 20, 24);
  if (totonouCount >= GOAL) {
    won = true;
    shown.win = true;
    gameOver();
  }
}

/* ===== rules: twists ===== */
function resetTwists(): void {
  monkey = null;
  attendant = null;
  milk = null;
  sakura = null;
  iceAlpha = 0;
  rinsed = false;
  rinseTime = 0;
  rinseQueued = false;
  milkQueued = false;
  drinkTime = 0;
  petals = [];
  monkeyAt = TWIST_TUNING.monkeyFirst[levelIndex];
  attendantAt = TWIST_TUNING.attendantFirst[levelIndex];
  milkAt = randomBetween(26, 32);
  sakuraAt = randomBetween(38, 48);
}
/* the snow monkey: sneaks in from the bamboo, either for his towels or for a hot bath in the pool he wants next.
   mode: 'go' (on his way) -> 'sit' (bathing) -> 'run' (leaving); 'flee' when shooed. holdingTowel: carrying a stolen towel. */
function spawnMonkey(): void {
  const nextPool: PoolId | null = cycleStep === 0 ? 'hot' : cycleStep === 1 ? 'cold' : null;
  const candidates = POOLS.filter(
    (pool) => pool !== spot && !busy(pool) && !(walk?.destination === pool),
  );
  let goal: MonkeyGoal;
  if (towels > 0 && (Math.random() < 0.45 || !candidates.length)) goal = 'towel';
  else if (candidates.length)
    goal =
      nextPool !== null && candidates.includes(nextPool) && Math.random() < 0.7
        ? nextPool
        : pick(candidates);
  else {
    monkeyAt = playTime + 6;
    return;
  }
  const target: Point =
    goal === 'towel' ? [TOWEL_SHELF[0] + 7, TOWEL_SHELF[1] + 3] : MONKEY_SPOT[goal];
  const path: Point[] = [MONKEY_ENTRY, ...MONKEY_VIA[goal], target];
  monkey = {
    path,
    segment: 0,
    x: MONKEY_ENTRY[0],
    y: MONKEY_ENTRY[1],
    dirX: -1,
    goal,
    mode: 'go',
    age: 0,
    holdingTowel: false,
    bathTimeLeft: 0,
    speed:
      pathLength(path) /
      (TWIST_TUNING.monkeyRunTime[levelIndex] / Math.min(1.3, 1 + (difficulty() - 1) * 0.25)),
  };
  sfx.monkey();
  pop(146, 62, t('MONKEY!'), '#ffb7c9', 1.4);
}
// Sends him back the way he came.
function monkeyLeave(leaving: Monkey, speed: number, mode: MonkeyMode = 'run'): void {
  const back: Point[] = [[leaving.x, leaving.y]];
  for (let index = leaving.segment; index >= 0; index--)
    back.push(need(leaving.path[index], 'monkey waypoint'));
  leaving.path = back;
  leaving.segment = 0;
  leaving.speed = speed;
  leaving.mode = mode;
}
function updateMonkey(deltaSeconds: number): void {
  if (!monkey) {
    if (playTime >= monkeyAt) {
      if (attendant) monkeyAt = playTime + 5;
      else spawnMonkey();
    }
    return;
  }
  monkey.age += deltaSeconds;
  if (monkey.mode === 'go') {
    if (follow(monkey, monkey.speed, deltaSeconds)) {
      if (monkey.goal === 'towel') {
        if (towels > 0) {
          towels--;
          monkey.holdingTowel = true;
          pop(TOWEL_SHELF[0] + 8, TOWEL_SHELF[1] + 12, t('TOWEL STOLEN!'), '#ff7a8a', 1.4);
          sfx.drop();
        }
        monkeyLeave(monkey, 22);
      } else if (busy(monkey.goal))
        monkeyLeave(monkey, 26); // the bus tour got there first
      else {
        monkey.mode = 'sit';
        monkey.bathTimeLeft = 12;
        splash(monkey.x, monkey.y, 8);
        sfx.splash();
        pop(monkey.x, monkey.y - 18, t('MONKEY BATH!'), '#ffb7c9', 1.4);
      }
    }
  } else if (monkey.mode === 'sit') {
    monkey.bathTimeLeft -= deltaSeconds;
    if (monkey.bathTimeLeft <= 0) {
      splash(monkey.x, monkey.y, 6);
      monkeyLeave(monkey, 26);
    }
  } else if (follow(monkey, monkey.speed, deltaSeconds)) {
    monkey = null;
    monkeyAt = playTime + randomBetween(28, 40) / Math.sqrt(difficulty());
  }
}
// He can be shooed on his way in, in the bath, or while he runs off with a towel.
function shooable(): boolean {
  return monkey !== null && (monkey.mode === 'go' || monkey.mode === 'sit' || monkey.holdingTowel);
}
function monkeyHit(x: number, y: number): boolean {
  return shooable() && monkey !== null && Math.hypot(x - monkey.x, y - (monkey.y - 4)) < 13;
}
function shoo(): void {
  if (!monkey) return;
  if (monkey.holdingTowel) {
    towels = Math.min(MAX_TOWELS, towels + 1);
    monkey.holdingTowel = false;
    pop(monkey.x, monkey.y - 18, t('GOT IT BACK!'), '#bfe8ff', 1.3);
    sfx.towel();
  } else {
    const earned = 50 * multiplier;
    points += earned;
    pop(monkey.x, monkey.y - 18, t('SHOO! +{n}', { n: earned }), '#ffd84a', 1.2);
    sfx.shoo();
  }
  if (monkey.mode === 'sit') splash(monkey.x, monkey.y, 8);
  monkeyLeave(monkey, 70, 'flee');
}

/* the bath attendant: comes out of the house and watches. While she watches, rinse at the bucket before every dip.
   mode: 'in' (walking to her post) -> 'watch' (for 14 s) -> 'out'. alpha: her fade in/out; bowTime/madTime: seconds of her reaction. */
function updateAttendant(deltaSeconds: number): void {
  if (!attendant) {
    if (playTime >= attendantAt) {
      if (monkey && monkey.mode !== 'flee' && monkey.mode !== 'run') attendantAt = playTime + 4;
      else {
        attendant = {
          path: [ATTENDANT_DOOR, ATTENDANT_POST],
          segment: 0,
          x: ATTENDANT_DOOR[0],
          y: ATTENDANT_DOOR[1],
          dirX: -1,
          mode: 'in',
          alpha: 0,
          bowTime: 0,
          madTime: 0,
          watchUntil: 0,
        };
        sfx.bell();
      }
    }
    return;
  }
  attendant.bowTime = Math.max(0, attendant.bowTime - deltaSeconds);
  attendant.madTime = Math.max(0, attendant.madTime - deltaSeconds);
  if (attendant.mode === 'in') {
    attendant.alpha = Math.min(1, attendant.alpha + deltaSeconds * 2);
    if (follow(attendant, 12, deltaSeconds)) {
      attendant.mode = 'watch';
      attendant.watchUntil = playTime + 14;
    }
  } else if (attendant.mode === 'watch') {
    if (playTime >= attendant.watchUntil) {
      attendant.mode = 'out';
      attendant.path = [[attendant.x, attendant.y], ATTENDANT_DOOR];
      attendant.segment = 0;
    }
  } else if (follow(attendant, 12, deltaSeconds)) {
    attendant.alpha -= deltaSeconds * 2.5;
    if (attendant.alpha <= 0) {
      attendant = null;
      attendantAt = playTime + randomBetween(40, 55) / Math.sqrt(difficulty());
    }
  }
}
// The attendant, if she is out watching (else null).
function watchingAttendant(): Attendant | null {
  return attendant?.mode === 'watch' ? attendant : null;
}
function bucketHit(x: number, y: number): boolean {
  return Math.abs(x - BUCKET[0]) <= 9 && y >= BUCKET[1] - 14 && y <= BUCKET[1] + 4;
}
function startRinse(): void {
  rinseQueued = false;
  rinseTime = 0.9;
  rinsed = true;
  heat = Math.max(0, heat - 6);
  sfx.splash();
  splash(PLACES.deck.x, PLACES.deck.y - 22, 9);
  pop(PLACES.deck.x, PLACES.deck.y - 36, 'RINSED', '#bfe8ff', 1);
}
function useBucket(): void {
  if (state !== 'play' || rinseTime > 0) return;
  if (!walk && spot === 'deck') {
    startRinse();
    return;
  }
  goTo('deck');
  if (walk?.destination === 'deck') rinseQueued = true; // walk up to the bucket first
}
// He just got into this pool: bows or scolding if she is watching. Either way he needs a fresh rinse.
function etiquette(pool: PoolId): void {
  const watcher = watchingAttendant();
  if (watcher) {
    if (rinsed) {
      const earned = 100 * multiplier;
      points += earned;
      watcher.bowTime = 1.4;
      pop(PLACES[pool].x, PLACES[pool].y - 24, t('MANNERS +{n}', { n: earned }), '#8fd14f', 1.4);
      sfx.pip();
    } else {
      zen = Math.max(4, zen - TWIST_TUNING.attendantPenalty[levelIndex]);
      watcher.madTime = 1.6;
      pop(PLACES[pool].x, PLACES[pool].y - 24, t('RINSE FIRST!'), '#ff7a8a', 1.4);
      sfx.nope();
    }
  }
  rinsed = false;
}

/* a bottle of cold milk on the deck, the classic after-bath treat: cools a fever, calms, un-prunes */
function updateMilk(deltaSeconds: number): void {
  if (!milk) {
    if (playTime >= milkAt) {
      milk = {
        timeLeft: TWIST_TUNING.milkLife[levelIndex],
        lifetime: TWIST_TUNING.milkLife[levelIndex],
      };
      sfx.news();
      pop(MILK_CRATE[0], MILK_CRATE[1] - 18, t('COLD MILK!'), '#fff6e6', 1.4);
    }
    return;
  }
  milk.timeLeft -= deltaSeconds;
  if (milk.timeLeft <= 0) {
    milk = null;
    milkQueued = false;
    milkAt = playTime + randomBetween(36, 48);
  }
}
function milkHit(x: number, y: number): boolean {
  return (
    milk !== null &&
    Math.abs(x - MILK_CRATE[0]) <= 9 &&
    y >= MILK_CRATE[1] - 16 &&
    y <= MILK_CRATE[1] + 4
  );
}
function drinkMilk(): void {
  const earned = 80 * multiplier;
  points += earned;
  zen = Math.min(100, zen + 30);
  prune = Math.max(0, prune - 30);
  heat += (50 - heat) * 0.5;
  drinkTime = 1.6;
  milk = null;
  milkQueued = false;
  milkAt = playTime + randomBetween(36, 48);
  pop(PLACES.deck.x, PLACES.deck.y - 36, t('GULP! +{n}', { n: earned }), '#fff6e6', 1.4);
  sfx.sake();
  sparkle(PLACES.deck.x, PLACES.deck.y - 24, 10);
}
function useMilk(): void {
  if (state !== 'play') return;
  if (!walk && spot === 'deck') {
    drinkMilk();
    return;
  }
  goTo('deck');
  if (walk?.destination === 'deck') milkQueued = true;
}

/* sakura: petals fall for a while, and every point he earns in the green counts double */
function updateSakura(deltaSeconds: number): void {
  if (!sakura) {
    if (playTime >= sakuraAt) {
      if (curEvent?.type === 'snow') sakuraAt = playTime + 4;
      else {
        sakura = { endAt: playTime + 10 };
        sfx.chime();
        pop(80, 34, t('SAKURA! x2'), '#ffb7c9', 1.8, 8);
      }
    }
  } else if (playTime >= sakura.endAt) {
    sakura = null;
    sakuraAt = playTime + randomBetween(50, 70);
  }
  if (sakura && petals.length < (reduceMotion ? 10 : 36) && Math.random() < deltaSeconds * 14)
    petals.push({
      x: randomBetween(-20, WORLD_WIDTH - 20),
      y: -3,
      vx: randomBetween(5, 12),
      vy: randomBetween(9, 15),
      phase: Math.random() * 6,
      colour: pick(['#ffb7c9', '#ff9ab8', '#fff0f4']),
    });
}
function updatePetals(deltaSeconds: number): void {
  for (const petal of petals) {
    petal.x += (petal.vx + Math.sin(now * 2 + petal.phase) * 6) * deltaSeconds;
    petal.y += petal.vy * deltaSeconds;
  }
  petals = petals.filter((petal) => petal.y < SCENE_HEIGHT && petal.x < WORLD_WIDTH + 4);
}
// Twists that tick while playing; icy stones follow the snow.
function updateTwists(deltaSeconds: number): void {
  updateMonkey(deltaSeconds);
  updateAttendant(deltaSeconds);
  updateMilk(deltaSeconds);
  updateSakura(deltaSeconds);
  // snow glazes the stone path with ice a couple of seconds in; it melts slowly afterwards
  const glaze =
    curEvent !== null &&
    curEvent.type === 'snow' &&
    playTime - (curEvent.endAt - curEvent.duration) > 2;
  const wasIcy = iceAlpha > 0.5;
  iceAlpha = clamp(iceAlpha + (glaze ? 0.6 : -0.3) * deltaSeconds, 0, 1);
  if (!wasIcy && iceAlpha > 0.5) pop(WAYPOINT[0], WAYPOINT[1] - 14, t('ICY PATH!'), '#e8fbff', 1.6);
  rinseTime = Math.max(0, rinseTime - deltaSeconds);
  drinkTime = Math.max(0, drinkTime - deltaSeconds);
}
function onIce(x: number, y: number): boolean {
  return iceAlpha > 0.5 && Math.hypot(x - WAYPOINT[0], (y - WAYPOINT[1]) * 1.2) < ICE_RADIUS;
}

/* ===== rules: the secret ===== */
/* Standing on the deck, tap the noren (the curtain in the house's doorway) three times quickly and
   two kindly old massage ladies come calling: a short cutscene, then he is totally refreshed.
   Once a game; the onsen waits while it plays. Drawn in "render: the secret massage". */
const NOREN = { x: 30, y: 9, width: 34, height: 22 }; // the curtain in the scene, world pixels
const NOREN_TAPS = 3;
const NOREN_WINDOW = 2.5; // seconds the taps must fall within
/** The cutscene's panels: what each shows (for the code that draws it), how long it lasts, and its caption. */
interface MassagePanel {
  shot: 'door' | 'bed' | 'massage' | 'card';
  seconds: number;
  caption: string;
}
const MASSAGE_PANELS: readonly MassagePanel[] = [
  { shot: 'door', seconds: 3.6, caption: t('KNOCK KNOCK...') },
  { shot: 'bed', seconds: 4.8, caption: t('LOST IN TRANSLATION') },
  { shot: 'massage', seconds: 4.4, caption: t('MOMI MOMI... BLISS') },
  { shot: 'card', seconds: 3.2, caption: t('BACK TO THE ONSEN!') },
];
const MASSAGE_BONUS = 1000; // times the multiplier
function massagePanel(index: number): MassagePanel {
  return need(MASSAGE_PANELS[index], `massage panel ${String(index)}`);
}
function norenHit(x: number, y: number): boolean {
  return x >= NOREN.x && x <= NOREN.x + NOREN.width && y >= NOREN.y && y <= NOREN.y + NOREN.height;
}
// A tap on the noren: it sways (a hint that it is special). From the deck it counts toward the
// secret; returns false when the tap should walk him (toward the deck) as usual.
function tapNoren(): boolean {
  norenSway = 0.6;
  sparkle(NOREN.x + NOREN.width / 2, NOREN.y + 14, 5);
  beep(1760 + norenTaps.length * 220, 0.05, 'sine', 0.03);
  if (walk || spot !== 'deck') return false;
  if (secretFound) return true;
  norenTaps = norenTaps.filter((time) => now - time < NOREN_WINDOW);
  norenTaps.push(now);
  if (norenTaps.length >= NOREN_TAPS) startMassage();
  return true;
}
function startMassage(): void {
  secretFound = true;
  norenTaps = [];
  norenSway = 0;
  massage = { panel: 0, elapsed: 0, total: 0, bonus: MASSAGE_BONUS * multiplier, patTime: 0 };
  sfx.chime();
}
function updateMassage(playing: Massage, deltaSeconds: number): void {
  playing.elapsed += deltaSeconds;
  playing.total += deltaSeconds;
  music(deltaSeconds);
  const shot = massagePanel(playing.panel).shot;
  // a soft knock on the door, then the pats of the massage
  if (shot === 'door' && playing.elapsed - deltaSeconds < 0.15 && playing.elapsed >= 0.15) {
    beep(180, 0.06, 'square', 0.05);
    beep(180, 0.06, 'square', 0.05, 0, 0.18);
  }
  if (shot === 'massage') {
    playing.patTime += deltaSeconds;
    if (playing.patTime >= 0.35) {
      playing.patTime -= 0.35;
      beep(240 + Math.floor(playing.elapsed * 3) * 20, 0.05, 'triangle', 0.04, -60);
    }
  }
  if (playing.elapsed >= massagePanel(playing.panel).seconds) nextMassagePanel(playing, true);
}
// On to the next panel (a tap, a key, or the panel's time running out); after the last, back to the onsen.
function nextMassagePanel(playing: Massage, timedOut = false): void {
  if (!timedOut && playing.elapsed < 0.5) return; // a stray double tap doesn't skip a panel
  if (playing.panel >= MASSAGE_PANELS.length - 1) {
    finishMassage();
    return;
  }
  playing.panel++;
  playing.elapsed = 0;
  beep(880, 0.06, 'triangle', 0.04);
}
// The payoff: totally refreshed, and back to the onsen with a pop.
function finishMassage(): void {
  const finished = massage;
  if (!finished) return;
  massage = null;
  zen = 100;
  prune = 0;
  heat = 50;
  lowArmed = true;
  points += finished.bonus;
  score = Math.min(MAX_SCORE, points);
  hud();
  sfx.toto();
  pop(100, 50, t('REFRESHED!'), '#8fd14f', 1.6, 8);
  pop(100, 60, '+' + String(finished.bonus), '#ffd84a', 1.6);
  sparkle(PLACES.deck.x, PLACES.deck.y - 16, 28);
}
// A tap during the cutscene: SKIP (bottom right) ends it, anywhere else moves on a panel.
function massageTap(playing: Massage, x: number, y: number): void {
  if (y >= MASSAGE_SKIP.y - 3 && x >= MASSAGE_SKIP.x - 6) finishMassage();
  else nextMassagePanel(playing);
}

/* ===== rules: the frame update ===== */
function update(deltaSeconds: number): void {
  now += deltaSeconds;
  if (massage) {
    // the onsen holds its breath: no heat, prune, zen, events or walking until the cutscene ends
    updateMassage(massage, deltaSeconds);
    return;
  }
  norenSway = Math.max(0, norenSway - deltaSeconds);
  const playing = state === 'play';
  updateAmbient(deltaSeconds); // the title screen keeps the onsen alive
  if (walk) updateWalk(walk, deltaSeconds);
  if (playing) updatePlay(deltaSeconds);
  if (cooked) updateCooked(cooked, deltaSeconds);
  if (state === 'over' && overTime > 0) {
    overTime -= deltaSeconds;
    if (overTime <= 0) elOver.hidden = false;
  }
  updateFeedback(deltaSeconds);
  sakuraSparkle(deltaSeconds);
  updateBodyEffects(deltaSeconds);
}

// One frame of play. Order matters: totonou() (in updateCycle) may end the game with a win, and
// then the rest of the frame's play logic is skipped so the game ends only once.
function updatePlay(deltaSeconds: number): void {
  playTime += deltaSeconds;
  music(deltaSeconds);
  updateBody(deltaSeconds);
  updateDumpled(deltaSeconds);
  // points are totted up and shown once a second
  secondTime += deltaSeconds;
  if (secondTime >= 1) {
    secondTime -= 1;
    const shownPoints = Math.round(secondPoints);
    secondPoints = 0;
    if (shownPoints > 0) {
      const headX = walk ? walk.x : PLACES[spot].x;
      const headY = walk ? walk.y - 22 : PLACES[spot].y - 12;
      pop(
        headX + 14,
        headY,
        '+' + String(shownPoints),
        sakura ? '#ffb7c9' : multiplier > 1 ? '#ffd84a' : '#fff6e6',
        0.9,
      );
    }
  }
  score = Math.min(MAX_SCORE, points);
  hud();
  elSoak.textContent = t('SOAK {time}', { time: clock(playTime) });
  updateCycle(deltaSeconds);
  if (state !== 'play') return; // totonou() may have ended the game
  if (!curEvent && nextEvent && playTime >= nextEvent.startAt) startEvent(nextEvent);
  if (curEvent && playTime >= curEvent.endAt) endEvent(curEvent);
  updateTwists(deltaSeconds);
  updateTray(deltaSeconds);
  towelTime = Math.max(0, towelTime - deltaSeconds);
  sipTime = Math.max(0, sipTime - deltaSeconds);
  happyTime = Math.max(0, happyTime - deltaSeconds);
  tapHintTime = Math.max(0, tapHintTime - deltaSeconds);
  // a soft warning bleep when he is losing it
  warnTime -= deltaSeconds;
  if (zen < 30 && warnTime <= 0) {
    sfx.warn();
    warnTime = 1.2;
  }
  if (zen <= 0) gameOver();
}

// Heat, prune and zen, and the points he earns for being comfortable.
function updateBody(deltaSeconds: number): void {
  const ramp = difficulty();
  const here = place();
  const heatSpeedUp = 1 + (ramp - 1) * (here === 'hot' || here === 'cold' ? 0.5 : 0.9); // the extremes speed up less
  const harmSpeedUp = 0.75 + (ramp - 1) * 0.55; // pruning and zen loss speed up with difficulty
  const pull = placePull(here);
  // the band narrows to 42..58 by ~2 min of WARM, then creeps on
  const narrow = Math.min(7, (ramp - 1) * BAND_NARROWING + Math.max(0, playTime - 108) / 100);
  bandLo = BAND_LO + narrow;
  bandHi = BAND_HI - narrow;
  // heat: pulled toward the place's target; a cold towel stops it rising
  const gap = pull.targetHeat - heat;
  let heatStep = pull.heatRate * heatSpeedUp * deltaSeconds;
  if (gap > 0 && towelTime > 0) heatStep = 0;
  heat = clamp(heat + (gap > 0 ? Math.min(gap, heatStep) : -Math.min(-gap, heatStep)), 0, 100);
  prune = clamp(
    prune +
      (pull.prunePerSecond > 0 ? pull.prunePerSecond * harmSpeedUp : pull.prunePerSecond) *
        deltaSeconds,
    0,
    100,
  );
  if (heat > SCALDING) lastScaldAt = playTime;
  const comfy = inBand();
  const pruny = prune >= PRUNY_AT;
  if (comfy && !pruny) zen += 4 * deltaSeconds;
  if (!comfy) zen -= (heat < FREEZING || heat > SCALDING ? 12 : 6) * harmSpeedUp * deltaSeconds;
  if (pruny) zen -= 5 * harmSpeedUp * deltaSeconds;
  zen = clamp(zen, 0, 100);
  if (zen < 25 && lowArmed) {
    lowArmed = false;
    if (multiplier > 1) {
      multiplier--;
      pop(80, 150, t('MULTIPLIER DOWN'), '#ff7a8a', 1.4);
      sfx.drop();
    }
  }
  if (zen > 40) lowArmed = true;
  if (comfy && !pruny && !crowded()) {
    const gain = 10 * PLACES[here].pointsFactor * multiplier * (sakura ? 2 : 1) * deltaSeconds;
    points += gain;
    secondPoints += gain;
  }
}

// The step of the totonou cycle at this index.
function cycleStepAt(index: number): CycleStep {
  return need(CYCLE_STEPS[index], `cycle step ${String(index)}`);
}
// The totonou cycle: stay CYCLE_STEPS[step].need seconds in the right place to move on.
function updateCycle(deltaSeconds: number): void {
  if (walk) return;
  const step = cycleStepAt(cycleStep);
  if (spot !== step.place) return;
  cycleTime += deltaSeconds;
  if (cycleTime < step.need) return;
  if (cycleStep === REST_STEP) {
    totonou();
    return;
  }
  cycleStep++;
  cycleTime = 0;
  sfx.pip();
  if (cycleStep === 1) pop(PLACES.hot.x, PLACES.hot.y - 22, t('NOW COLD!'), '#7fc8ff', 1.2);
  else pop(PLACES.cold.x, PLACES.cold.y - 22, t('NOW REST!'), '#ffd84a', 1.2);
}

// Walking: along the path, slowed (and once tripped up) by icy stones.
function updateWalk(current: Walk, deltaSeconds: number): void {
  const [nextX, nextY] = need(current.path[current.segment + 1], 'next waypoint');
  const deltaX = nextX - current.x;
  const deltaY = nextY - current.y;
  const distance = Math.hypot(deltaX, deltaY);
  let stepLength = current.speed * deltaSeconds;
  current.time += deltaSeconds;
  if (distance > 0.01) {
    current.dirX = deltaX / distance;
    current.dirY = deltaY / distance;
  }
  if (onIce(current.x, current.y)) {
    stepLength *= TWIST_TUNING.iceSpeed[levelIndex];
    if (!current.slipped) {
      current.slipped = true;
      if (TWIST_TUNING.slipPause[levelIndex] > 0) {
        current.pauseTime = TWIST_TUNING.slipPause[levelIndex];
        pop(current.x, current.y - 34, t('SLIP!'), '#e8fbff', 1);
        sfx.slip();
      }
    }
  }
  if (current.pauseTime > 0) {
    current.pauseTime -= deltaSeconds;
    stepLength = 0;
  }
  let arrived = false;
  if (stepLength > 0) {
    if (distance <= stepLength) {
      current.x = nextX;
      current.y = nextY;
      current.segment++;
      if (current.segment >= current.path.length - 1) {
        arrived = true;
        arrive(current);
      }
    } else {
      current.x += (deltaX / distance) * stepLength;
      current.y += (deltaY / distance) * stepLength;
    }
  }
  // a footstep every other walk frame (8 frames a second); a hopping dumpling only lands every HOP_TIME
  if (
    !arrived &&
    Math.floor(current.time * 8) !== Math.floor((current.time - deltaSeconds) * 8) &&
    Math.floor(current.time * 8) % (dumpled() ? HOP_TIME * 8 : 2) === 0
  )
    sfx.step();
}

/* ---------- a tray of sake drifts across his pool now and then: tap it for points ---------- */
// Past its far side, taken, or left behind when he climbed out: it fades away.
function trayLeaving(floating: Tray): boolean {
  return floating.taken || floating.lost || (floating.x - floating.endX) * floating.direction > 0;
}
function updateTray(deltaSeconds: number): void {
  if (!tray && !walk && spot !== 'deck') {
    trayCooldown -= deltaSeconds;
    if (trayCooldown <= 0) {
      const pool = PLACES[spot];
      const trayY = pool.y + 5;
      // half the pool's width at the tray's line
      const half =
        pool.waterRadiusX *
        Math.sqrt(Math.max(0.2, 1 - Math.pow((trayY - pool.waterY) / pool.waterRadiusY, 2)));
      const direction = Math.random() < 0.5 ? 1 : -1;
      tray = {
        pool: spot,
        x: pool.waterX - direction * (half - 2),
        endX: pool.waterX + direction * (half - 2),
        y: trayY,
        direction,
        speed: (2 * half - 4) / 6.5, // crosses in 6.5 s
        fade: 0, // fade: 0..1 in, then counts on to 1.6 out
        taken: false,
        lost: false,
      };
      trayCooldown = randomBetween(14, 22);
    }
  }
  if (tray) {
    tray.x += tray.direction * tray.speed * deltaSeconds;
    if (trayLeaving(tray)) tray.fade += deltaSeconds * 2.5;
    else tray.fade = Math.min(1, tray.fade + deltaSeconds * 3);
    if (trayLeaving(tray) && tray.fade >= 1.6) tray = null;
  }
}

/* ---------- ambient effects: steam, snow, particles, popups (they never touch the rules) ---------- */
function spawnSteam(deltaSeconds: number): void {
  const snowing = curEvent !== null && curEvent.type === 'snow';
  for (const poolId of POOLS) {
    const pool = PLACES[poolId];
    let rate = poolId === 'hot' ? 7 : poolId === 'warm' ? 2.2 : 0;
    if (snowing) rate = rate * 2 + (poolId === 'cold' ? 1.2 : 0);
    if (curEvent?.type === 'surge' && curEvent.pool === poolId) rate += 9;
    if (curEvent?.type === 'sun') rate *= 0.7;
    if (reduceMotion) rate *= 0.4;
    if (Math.random() < rate * deltaSeconds) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.sqrt(Math.random()) * 0.75;
      steam.push({
        x: pool.waterX + Math.cos(angle) * radius * pool.waterRadiusX,
        y: pool.waterY + Math.sin(angle) * radius * pool.waterRadiusY,
        life: 0,
        maxLife: randomBetween(1.6, 2.8),
        phase: Math.random() * 6,
        width: Math.random() < 0.4 ? 2 : 1,
      });
    }
  }
}
function updateAmbient(deltaSeconds: number): void {
  spawnSteam(deltaSeconds);
  for (const puff of steam) {
    puff.life += deltaSeconds;
    puff.y -= (reduceMotion ? 3 : 6) * deltaSeconds;
  }
  steam = steam.filter((puff) => puff.life < puff.maxLife);
  const snowing = curEvent !== null && curEvent.type === 'snow';
  if (snowing || snow.length) {
    if (snowing && snow.length < (reduceMotion ? 18 : 55) && Math.random() < deltaSeconds * 30)
      snow.push({
        x: randomBetween(0, WORLD_WIDTH),
        y: -2,
        speed: randomBetween(8, 16),
        phase: Math.random() * 6,
      });
    for (const flake of snow) {
      flake.y += flake.speed * deltaSeconds;
      flake.x += Math.sin(now * 1.5 + flake.phase) * 4 * deltaSeconds;
    }
    snow = snow.filter((flake) => flake.y < SCENE_HEIGHT);
  }
}
// Moves and spawns the little effects on him; they never touch the rules.
function updateBodyEffects(deltaSeconds: number): void {
  for (const effect of bodyEffects) {
    effect.life -= deltaSeconds;
    effect.x += effect.vx * deltaSeconds;
    effect.y += effect.vy * deltaSeconds;
    effect.vy += orDefault(effect.gravity, 0) * deltaSeconds;
  }
  bodyEffects = bodyEffects.filter((effect) => effect.life > 0);
  if (state !== 'play' || deltaSeconds <= 0) return;
  const { x, y, onFoot } = himPosition();
  const headY = onFoot ? y - 20 : y - 8;
  const facingLeft = walk !== null && walk.dirX < 0;
  const mouthX = onFoot ? x + (facingLeft ? -2 : 2) : x + 2;
  const chillLevel = chill();
  const hotLevel = hotness();
  const motion = reduceMotion ? 0.4 : 1;
  if (chillLevel && Math.random() < deltaSeconds * (chillLevel > 1 ? 2.6 : 1.6) * motion)
    bodyEffects.push({
      kind: 'breath',
      x: mouthX,
      y: onFoot ? y - 19 : y - 6,
      vx: randomBetween(2, 6) * (walk && walk.dirX < 0 ? -1 : 1),
      vy: -randomBetween(2, 5),
      life: 1.1,
      maxLife: 1.1,
    });
  const dumpling = dumpleTime >= 0; // it steams by itself, and doesn't sweat
  if (hotLevel && !dumpling && Math.random() < deltaSeconds * (hotLevel > 1 ? 5 : 2.5) * motion) {
    const side = Math.random() < 0.5 ? -1 : 1;
    bodyEffects.push({
      kind: 'sweat',
      x: x + side * randomBetween(4, 6),
      y: headY - randomBetween(2, 4),
      vx: side * randomBetween(1, 3),
      vy: -4,
      gravity: 40,
      life: 0.7,
      maxLife: 0.7,
    });
  }
  if (hotLevel && !dumpling && Math.random() < deltaSeconds * (hotLevel > 1 ? 6 : 3) * motion)
    bodyEffects.push({
      kind: 'steam',
      x: x + randomBetween(-5, 5),
      y: onFoot ? y - 26 : y - 14,
      vx: 0,
      vy: -randomBetween(5, 9),
      life: 1,
      maxLife: 1,
      phase: Math.random() * 6,
    });
  if (zoneOK() && !crowded() && Math.random() < deltaSeconds * (zen >= 70 ? 1.4 : 0.6) * motion)
    bodyEffects.push({
      kind: 'sparkle',
      x: x + randomBetween(-11, 11),
      y: onFoot ? y - randomBetween(12, 28) : y - randomBetween(4, 16),
      vx: 0,
      vy: -2,
      life: 0.8,
      maxLife: 0.8,
    });
}
// Pink sparkles off him while sakura doubles his points (15 a second on average).
function sakuraSparkle(deltaSeconds: number): void {
  if (
    state === 'play' &&
    sakura &&
    !walk &&
    spot !== 'deck' &&
    hint() === null &&
    !reduceMotion &&
    Math.random() < deltaSeconds * 15
  )
    particles.push({
      x: PLACES[spot].x + randomBetween(-8, 8),
      y: PLACES[spot].y - randomBetween(4, 14),
      vx: randomBetween(-8, 8),
      vy: -randomBetween(5, 15),
      life: 0.4,
      colour: '#ff9ab8',
    });
}
function updateFeedback(deltaSeconds: number): void {
  if (banner) {
    banner.age += deltaSeconds;
    if (banner.age > 2.4) banner = null;
  }
  for (const particle of particles) {
    particle.vy += 120 * deltaSeconds;
    particle.x += particle.vx * deltaSeconds;
    particle.y += particle.vy * deltaSeconds;
    particle.life -= deltaSeconds;
  }
  particles = particles.filter((particle) => particle.life > 0);
  updatePetals(deltaSeconds);
  for (const popup of popups) {
    popup.y -= 12 * deltaSeconds;
    popup.life -= deltaSeconds;
  }
  popups = popups.filter((popup) => popup.life > 0);
}

/* ===== page HUD ===== */
// The six-digit score over the scene.
function hud(): void {
  let digits = String(Math.floor(score));
  while (digits.length < 6) digits = '0' + digits;
  elScore.textContent = digits;
}
// Onsen time: the soak clock runs ten times faster than real time, shown as m:ss.
function clock(seconds: number): string {
  let onsenSeconds = Math.floor(seconds * 10);
  const minutes = Math.floor(onsenSeconds / 60);
  onsenSeconds %= 60;
  return (
    (minutes < 10 ? '0' : '') +
    String(minutes) +
    ':' +
    (onsenSeconds < 10 ? '0' : '') +
    String(onsenSeconds)
  );
}
function rankName(): string {
  if (won) return playTime < 150 ? t('TOTONOU MASTER') : t('ONSEN SENSEI');
  if (cooked) return t('STEAMED TO PERFECTION');
  if (totonouCount >= 3) return t('ALMOST ZEN');
  if (totonouCount >= 1) return t('REGULAR');
  return score < 1000 ? t('TOURIST') : t('SOAKER');
}
// Fills in the game-over panel (it shows once overTime runs out). `base` is the score before the level multiplier.
function showResults(base: number, bonus: string): void {
  byId('bonus').innerHTML = bonus;
  byId('verdict').innerHTML = won
    ? t('TOTONOU!')
    : cooked
      ? t('YOU&#39;RE<br>COOKED,<br>DUMPLING!')
      : t('NOT<br>RELAXED!');
  byId('mode').textContent = levelLabel(curLevel, base);
  byId('final').textContent = String(score);
  byId('rank').textContent = rankName();
  byId('soaked').textContent = clock(playTime);
  byId('toto').textContent = String(totonouCount);
  byId('best').textContent = String(best);
  byId('secret').hidden = !secretFound;
  const picture = byId('dumpling');
  picture.hidden = !cooked;
  if (cooked && picture instanceof HTMLImageElement) picture.src = dumplingPicture();
  hud();
}

/* ===== render: cached images ===== */
// An offscreen canvas the size of the stored scene (4x), with its context.
function sceneCanvas(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const offscreen = document.createElement('canvas');
  offscreen.width = SCENE_PX_WIDTH;
  offscreen.height = SCENE_PX_HEIGHT;
  return [offscreen, context2d(offscreen)];
}

/* water masks, one per pool, at the stored 4x resolution: read from the scene's own pixels when the art is there,
   plain ellipses otherwise. Tinted copies make the cold pool bluer and a surging pool glow; outlines (rims) make the
   "go here next" glow. Both caches are rebuilt with the masks. */
type Masks = Record<PoolId | 'ice', HTMLCanvasElement>;
let masks: Masks | null = null;
let maskSource = -1; // the bg image width the masks were built from: they are rebuilt once the art has loaded
let tintCache = new Map<string, HTMLCanvasElement>();
let rimCache = new Map<string, HTMLCanvasElement>();
// The scene's pixels, or null without the art (or if the canvas refuses to read them).
function scenePixels(): Uint8ClampedArray | null {
  if (!loaded(bgImg)) return null;
  try {
    const [, offscreenContext] = sceneCanvas();
    offscreenContext.drawImage(bgImg, 0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
    return offscreenContext.getImageData(0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT).data;
  } catch {
    return null;
  }
}
// A pool's water: the pale teal pixels within its ellipse (plus a margin).
function waterMask(poolId: PoolId, pixels: Uint8ClampedArray | null): HTMLCanvasElement {
  const pool = PLACES[poolId];
  const [maskCanvas, maskContext] = sceneCanvas();
  if (!pixels) {
    maskContext.fillStyle = '#fff';
    maskContext.beginPath();
    maskContext.ellipse(
      pool.waterX * 4,
      pool.waterY * 4,
      pool.waterRadiusX * 4,
      pool.waterRadiusY * 4,
      0,
      0,
      Math.PI * 2,
    );
    maskContext.fill();
    return maskCanvas;
  }
  const maskImage = maskContext.createImageData(SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  const maskData = maskImage.data;
  const left = Math.max(0, Math.floor((pool.waterX - pool.waterRadiusX - 6) * 4));
  const right = Math.min(SCENE_PX_WIDTH, Math.ceil((pool.waterX + pool.waterRadiusX + 6) * 4));
  const top = Math.max(0, Math.floor((pool.waterY - pool.waterRadiusY - 6) * 4));
  const bottom = Math.min(SCENE_PX_HEIGHT, Math.ceil((pool.waterY + pool.waterRadiusY + 6) * 4));
  for (let pixelY = top; pixelY < bottom; pixelY++)
    for (let pixelX = left; pixelX < right; pixelX++) {
      if (
        !inEllipse(
          pixelX / 4,
          pixelY / 4,
          pool.waterX,
          pool.waterY,
          pool.waterRadiusX + 6,
          pool.waterRadiusY + 6,
        )
      )
        continue;
      const offset = (pixelY * SCENE_PX_WIDTH + pixelX) * 4;
      const red = pixels[offset] ?? 0;
      const green = pixels[offset + 1] ?? 0;
      const blue = pixels[offset + 2] ?? 0;
      if (green > 150 && blue > 140 && blue - red > 8 && green - red > 12) {
        maskData[offset] = 255;
        maskData[offset + 1] = 255;
        maskData[offset + 2] = 255;
        maskData[offset + 3] = 255;
      }
    }
  maskContext.putImageData(maskImage, 0, 0);
  return maskCanvas;
}
// The stones of the path around the waypoint, glazed pale blue, for when snow ices them over.
function iceMask(pixels: Uint8ClampedArray | null): HTMLCanvasElement {
  const [maskCanvas, maskContext] = sceneCanvas();
  const maskImage = maskContext.createImageData(SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  const maskData = maskImage.data;
  const radius = ICE_RADIUS + 3;
  for (
    let pixelY = Math.floor((WAYPOINT[1] - radius) * 4);
    pixelY < Math.ceil((WAYPOINT[1] + radius) * 4);
    pixelY++
  )
    for (
      let pixelX = Math.floor((WAYPOINT[0] - radius) * 4);
      pixelX < Math.ceil((WAYPOINT[0] + radius) * 4);
      pixelX++
    ) {
      const distance = Math.hypot(pixelX / 4 - WAYPOINT[0], (pixelY / 4 - WAYPOINT[1]) * 1.2);
      if (distance > radius) continue;
      const offset = (pixelY * SCENE_PX_WIDTH + pixelX) * 4;
      const red = pixels ? (pixels[offset] ?? 0) : 0;
      const green = pixels ? (pixels[offset + 1] ?? 0) : 0;
      // stone is grey-brown, not grass; without the art everything near the waypoint counts
      const stone = pixels ? green <= red + 6 && red > 64 : true;
      // a solid glaze inside, a dithered edge
      if (stone && (distance < radius - 2 || (pixelX + pixelY) % 3)) {
        const bright = pixels !== null && red + green > 260;
        maskData[offset] = bright ? 236 : 186;
        maskData[offset + 1] = bright ? 248 : 218;
        maskData[offset + 2] = 255;
        maskData[offset + 3] = 255;
      }
    }
  maskContext.putImageData(maskImage, 0, 0);
  return maskCanvas;
}
function buildMasks(): void {
  tintCache = new Map();
  rimCache = new Map();
  maskSource = bgImg.naturalWidth;
  const pixels = scenePixels();
  masks = {
    hot: waterMask('hot', pixels),
    warm: waterMask('warm', pixels),
    cold: waterMask('cold', pixels),
    ice: iceMask(pixels),
  };
}
// The masks (drawScene() builds them before anything uses them).
function builtMasks(): Masks {
  return need(masks, 'water masks');
}
// A pool's mask filled with this colour.
function tinted(poolId: PoolId, colour: string): HTMLCanvasElement {
  const key = poolId + colour;
  const cached = tintCache.get(key);
  if (cached) return cached;
  const [tintCanvas, tintContext] = sceneCanvas();
  tintContext.drawImage(builtMasks()[poolId], 0, 0);
  tintContext.globalCompositeOperation = 'source-in';
  tintContext.fillStyle = colour;
  tintContext.fillRect(0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  tintCache.set(key, tintCanvas);
  return tintCanvas;
}
// The outline of a pool's water, from its mask, for the "go here next" glow.
function rimGlow(poolId: PoolId, colour: string): HTMLCanvasElement {
  const key = poolId + colour;
  const cached = rimCache.get(key);
  if (cached) return cached;
  const mask = builtMasks()[poolId];
  const [outlineCanvas, outlineContext] = sceneCanvas();
  // the mask smeared 7 px (stored) all round, minus the mask itself
  for (let direction = 0; direction < 16; direction++)
    outlineContext.drawImage(
      mask,
      Math.round(Math.cos((direction / 8) * Math.PI) * 7),
      Math.round(Math.sin((direction / 8) * Math.PI) * 7),
    );
  outlineContext.globalCompositeOperation = 'destination-out';
  outlineContext.drawImage(mask, 0, 0);
  outlineContext.globalCompositeOperation = 'source-in';
  outlineContext.fillStyle = colour;
  outlineContext.fillRect(0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT);
  rimCache.set(key, outlineCanvas);
  return outlineCanvas;
}

// A solid colour copy of one frame of a sprite sheet (frames frameWidth x frameHeight, stored
// size), laid over a character at low alpha to tint him. One cache per sheet, keyed by frame and colour.
function frameTint(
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
const headTints = new Map<string, HTMLCanvasElement>();
const walkTints = new Map<string, HTMLCanvasElement>();

/* small procedural sprites: solid fills, and the dark ink outline is added all round automatically.
   Each character of a row is a palette key; '.' is empty. `open`: no ink under the bottom row (the waterline). */
function makeSprite(
  rows: readonly string[],
  palette: Record<string, string>,
  open = false,
): HTMLCanvasElement {
  const height = rows.length;
  const width = need(rows[0], 'sprite row').length;
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = (width + 2) * 4;
  spriteCanvas.height = (height + 2) * 4;
  const spriteContext = context2d(spriteCanvas);
  function cellAt(column: number, row: number): string | undefined {
    return row >= 0 && row < height && column >= 0 && column < width
      ? rows[row]?.[column]
      : undefined;
  }
  function filled(column: number, row: number): boolean {
    const cell = cellAt(column, row);
    return cell !== undefined && cell !== '.';
  }
  for (let row = -1; row <= height; row++)
    for (let column = -1; column <= width; column++) {
      let colour: string | undefined;
      const cell = cellAt(column, row);
      if (cell !== undefined && cell !== '.') colour = palette[cell];
      else if (
        (filled(column - 1, row) ||
          filled(column + 1, row) ||
          filled(column, row - 1) ||
          filled(column, row + 1)) &&
        !(open && row >= height)
      )
        colour = '#1a1020'; // open: no ink under the waterline
      if (colour !== undefined) {
        spriteContext.fillStyle = colour;
        spriteContext.fillRect((column + 1) * 4, (row + 1) * 4, 4, 4);
      }
    }
  return spriteCanvas;
}
const MONKEY_PALETTE = {
  f: '#a8927c',
  F: '#6e5a4a',
  r: '#f0607a',
  R: '#b03048',
  k: '#1a1020',
  w: '#fff6e6',
};
const ATTENDANT_PALETTE = {
  h: '#2a1a22',
  W: '#fff6e6',
  s: '#f2c8a0',
  k: '#1a1020',
  m: '#d06070',
  b: '#3a4ea8',
  w: '#fff6e6',
  r: '#e03a3a',
  d: '#2a2440',
  t: '#a06a34',
};
const ATTENDANT_ROWS = [
  '...hhhh...',
  '..hhhhhh..',
  '.WWWWWWWW.',
  '.hssssssh.',
  '.hskssksh.',
  '.hssssssh.',
  '..ssmmss..',
  '...ssss...',
  '..wbbbbw..',
  '.bbwbbwbb.',
  'bbbbwwbbbb',
  'bbbbbbbbbb',
  'sbbrrrrbbs',
  'sbbrrrrbbs',
  '.bbbbbbbb.',
  '.bbbbbbbb.',
  '.bbbbbbbb.',
  '..dd..dd..',
  '..dd..dd..',
  '.ttt..ttt.',
];
const MONKEY_BODY = [
  '..ffffff......',
  '.ffffffff.....',
  'ffFrrrrFff....',
  'ffrkrrkrff....',
  'ffrrrrrrff....',
  '.ffrRRrff...f.',
  '..ffffff....f.',
  '.ffffffffffff.',
  'ffffffffffff..',
  'fFffffffffF...',
];
const SPRITES = {
  monkeySit: makeSprite(
    [
      '...ffffff...',
      '..ffffffff..',
      '.ffFrrrrFff.',
      '.ffrkrrkrff.',
      'fffrrrrrrfff',
      'fffrrRRrrfff',
      '.fffrrrrfff.',
      '..ffffffff..',
      '.ffffffffff.',
    ],
    MONKEY_PALETTE,
    true,
  ),
  monkeyStepA: makeSprite(MONKEY_BODY.concat(['.ff.....ff....', '.FF.....FF....']), MONKEY_PALETTE),
  monkeyStepB: makeSprite(MONKEY_BODY.concat(['..ff...ff.....', '..FF...FF.....']), MONKEY_PALETTE),
  attendant: makeSprite(ATTENDANT_ROWS, ATTENDANT_PALETTE),
  attendantHappy: makeSprite(
    ATTENDANT_ROWS.slice(0, 4).concat(['.hkksskkh.'], ATTENDANT_ROWS.slice(5)),
    ATTENDANT_PALETTE,
  ),
  milk: makeSprite(['.bbb.', '.www.', '.www.', 'wwwww', 'wpppw', 'wpppw', 'wwwww', 'wwwww'], {
    b: '#4aa3ff',
    w: '#f4f8ff',
    p: '#ff9ab8',
  }),
  crate: makeSprite(['ooooooooooo', 'oOOOOOOOOOo', 'ooooooooooo'], { o: '#b07a44', O: '#7a4a20' }),
  towel: makeSprite(['wwwwwwwwww', 'llllllllll', 'wwwwwwwwww'], { w: '#fff6e6', l: '#7fc8ff' }),
  bucket: makeSprite(
    ['ooooooooo', 'OOOOOOOOO', 'ooooooooo', '.ooooooo.', '.OOOOOOO.', '.ooooooo.'],
    {
      o: '#b07a44',
      O: '#7a4a20',
    },
  ),
};
// Draws a procedural sprite. centreX: its centre, bottom: the bottom row of the fill (feet / waterline).
function drawSprite(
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

/* ===== render: scene ===== */
function fillEllipse(colour: string, x: number, y: number, radiusX: number, radiusY: number): void {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
  ctx.fill();
}
// The soft shadow under someone standing at (x, y).
function shadow(x: number, y: number, radiusX: number, radiusY: number): void {
  fillEllipse('rgba(20,30,20,.35)', x, y, radiusX, radiusY);
}
// A whole-scene layer stored at 4x (the background, a mask or one of its tints).
function drawLayer(layer: CanvasImageSource): void {
  ctx.drawImage(layer, 0, 0, SCENE_PX_WIDTH, SCENE_PX_HEIGHT, 0, 0, WORLD_WIDTH, SCENE_HEIGHT);
}
function fallbackBg(): void {
  px('#4f7a3a', 0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  px('#3d6a2e', 0, 0, WORLD_WIDTH, 40);
  px('#2a2836', 0, 0, 96, 18);
  px('#7a5232', 4, 18, 88, 30);
  px('#e8dcc0', 12, 22, 18, 22);
  px('#e8dcc0', 62, 22, 18, 22);
  px('#1e2b4a', 34, 18, 24, 16);
  px('#9a6a3a', 20, 46, 70, 14);
  px('#8a5a2e', 44, 60, 40, 14);
  px('#b07a44', 20, 46, 70, 1);
  ctx.fillStyle = '#a8906a';
  ctx.beginPath();
  ctx.moveTo(68, 74);
  ctx.lineTo(94, 74);
  ctx.lineTo(96, 172);
  ctx.lineTo(60, 172);
  ctx.closePath();
  ctx.fill();
  for (const poolId of POOLS) {
    const pool = PLACES[poolId];
    fillEllipse('#4a4a52', pool.waterX, pool.waterY, pool.waterRadiusX + 4, pool.waterRadiusY + 4);
    fillEllipse('#90c6ae', pool.waterX, pool.waterY, pool.waterRadiusX, pool.waterRadiusY);
  }
}
function drawScene(): void {
  if (maskSource !== bgImg.naturalWidth) buildMasks();
  if (loaded(bgImg)) drawLayer(bgImg);
  else fallbackBg();
  const snowing = curEvent !== null && curEvent.type === 'snow';
  drawLayer(tinted('cold', snowing ? 'rgba(70,120,255,.45)' : 'rgba(60,110,255,.3)'));
  drawLayer(tinted('hot', 'rgba(255,150,90,.14)'));
  if (curEvent?.type === 'surge') {
    const surging = PLACES[curEvent.pool];
    ctx.globalAlpha = reduceMotion ? 0.8 : 0.6 + 0.4 * Math.sin(now * 5);
    drawLayer(tinted(curEvent.pool, 'rgba(255,90,30,.42)'));
    ctx.globalAlpha = 1;
    // the source bubbling up
    for (let bubbleIndex = 0; bubbleIndex < 6; bubbleIndex++) {
      const rise = (now * 0.9 + bubbleIndex * 0.37) % 1;
      const bubbleX = surging.waterX + Math.sin(bubbleIndex * 2.7) * surging.waterRadiusX * 0.5;
      const bubbleY =
        surging.waterY + Math.cos(bubbleIndex * 1.9) * surging.waterRadiusY * 0.4 - rise * 3;
      px(
        'rgba(255,250,230,' + (0.9 * (1 - rise)).toFixed(2) + ')',
        Math.round(bubbleX * 2) / 2,
        Math.round(bubbleY * 2) / 2,
        1,
        1,
      );
      px(
        'rgba(255,250,230,' + (0.6 * (1 - rise)).toFixed(2) + ')',
        Math.round(bubbleX * 2) / 2 + 1,
        Math.round(bubbleY * 2) / 2 + 1,
        0.5,
        0.5,
      );
    }
  }
  // shimmering highlights on the water
  if (!reduceMotion)
    for (const [poolIndex, poolId] of POOLS.entries()) {
      const pool = PLACES[poolId];
      for (let glint = 0; glint < 4; glint++) {
        const shimmer = (now * 0.4 + glint * 0.25 + poolIndex * 0.13) % 1;
        const glintX = pool.waterX + Math.sin(glint * 2.1 + poolIndex) * pool.waterRadiusX * 0.6;
        const glintY =
          pool.waterY + Math.cos(glint * 1.7 + poolIndex * 2) * pool.waterRadiusY * 0.55;
        ctx.globalAlpha = Math.sin(shimmer * Math.PI) * 0.5;
        px('#f4ffff', Math.round(glintX + shimmer * 4), Math.round(glintY), 3, 0.5);
      }
    }
  ctx.globalAlpha = 1;
  drawIce();
}
function drawSteam(): void {
  for (const puff of steam) {
    const progress = puff.life / puff.maxLife;
    const alpha = Math.sin(progress * Math.PI) * 0.75;
    ctx.fillStyle = 'rgba(255,255,255,' + alpha.toFixed(2) + ')';
    const x = puff.x + Math.sin(puff.life * 2.2 + puff.phase) * 1.6;
    ctx.fillRect(Math.round(x * 2) / 2, Math.round(puff.y * 2) / 2, puff.width, 1);
  }
}
// Rings spreading on the water round (x, y): the back half, or the front half drawn over him.
function ripple(x: number, y: number, radiusX: number, front: boolean): void {
  const radiusY = radiusX * 0.28;
  const phase = reduceMotion ? 0 : (now * 0.8) % 1;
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
// head frames: relaxed, towel, chilly, frozen, hot, overheated
function headFrame(): number {
  if (towelTime > 0) return 1;
  if (heat < FREEZING) return 3;
  if (heat < bandLo && !glow()) return 2;
  if (heat > SCALDING) return 5;
  return heat > bandHi ? 4 : 0;
}
// His head and shoulders in a pool, (headX, headY) on the waterline.
function drawHead(headX: number, headY: number, frame: number): void {
  const x = Math.round((headX + jitter()) * 4) / 4;
  const y = Math.round(headY * 4) / 4;
  ripple(x, y, 9, false);
  if (loaded(headImg)) {
    ctx.drawImage(headImg, frame * 64, 0, 64, 56, x - 8, y - 14, 16, 14);
    if (state === 'play' && prune >= PRUNY_AT) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(now * 6);
      ctx.drawImage(frameTint(headImg, headTints, frame, 64, 56, '#b050ff'), x - 8, y - 14, 16, 14);
      ctx.globalAlpha = 1;
    }
  } else {
    const skin =
      frame === 2
        ? '#d8a8e0'
        : frame === 3
          ? '#9fc8ff'
          : frame === 4
            ? '#ff9a8a'
            : frame === 5
              ? '#ff6a5a'
              : '#ffd2b0';
    px('#2f6a3a', x - 7, y - 4, 14, 4);
    px(skin, x - 5, y - 12, 10, 9);
    px('#f0d060', x - 6, y - 14, 12, 4);
    px('#1a1020', x - 4, y - 14, 8, 1);
    px('#7a4a20', x - 3, y - 6, 6, 1);
    px('#1a1020', x - 3, y - 9, 2, 1);
    px('#1a1020', x + 1, y - 9, 2, 1);
    if (frame === 1) {
      px('#fff6e6', x - 6, y - 16, 12, 3);
      px('#d9cdb8', x - 6, y - 14, 12, 1);
    }
  }
  px('rgba(150,210,195,.55)', x - 7, y - 1, 14, 1); // the waterline across his chest
  ripple(x, y, 9, true); // the ring passes in front of him
}
const GUEST_HAIR = ['#1a1420', '#3a2418', '#6a6a70', '#1a1420', '#5a3a20', '#2a1a22'];
function drawGuest(guest: Guest): void {
  const bob = reduceMotion ? 0 : Math.round(Math.sin(now * 1.6 + guest.phase) * 0.5 * 2) / 2;
  const x = Math.round(guest.x);
  const y = guest.y + bob;
  ripple(x, y, 7, false);
  const faceCount = loaded(guestImg) ? Math.floor(guestImg.naturalWidth / 48) : 0;
  if (faceCount > 0)
    ctx.drawImage(guestImg, (guest.face % faceCount) * 48, 0, 48, 48, x - 6, y - 12, 12, 12);
  else {
    const hair = GUEST_HAIR[guest.face % 6] ?? '#1a1420';
    px('#ffd8b8', x - 4, y - 9, 8, 8);
    px(hair, x - 5, y - 11, 10, 4);
    px('#1a1020', x - 2, y - 6, 1, 1);
    px('#1a1020', x + 1, y - 6, 1, 1);
    px('#e8a090', x - 4, y - 2, 8, 2);
  }
  px('rgba(150,210,195,.55)', x - 5, y - 1, 10, 1);
  ripple(x, y, 7, true);
}
// Him on foot: walking, or standing on the deck.
function drawWalker(): void {
  const current = walk;
  let x = current ? current.x : PLACES.deck.x;
  let y = current ? current.y : PLACES.deck.y;
  const stepPhase = current ? Math.floor(current.time * 8) % 2 : 0;
  const bob = current && !reduceMotion ? stepPhase : 0;
  let frame = current ? (current.dirY < -0.75 ? 3 : 0) : 4;
  const flip = current !== null && frame === 0 && current.dirX < 0;
  const step = current && !reduceMotion ? (stepPhase ? 0.5 : -0.5) * (flip ? -1 : 1) : 0;
  x = Math.round((x + step + jitter()) * 4) / 4;
  y = Math.round(y * 4) / 4;
  shadow(x, y, 6, 1.8);
  // walk frames: right, bucket, wave, back, front+towel
  if (state === 'over' && !current) frame = 2;
  if (!current && rinseTime > 0) frame = 1;
  else if (!current && drinkTime > 0) frame = 2;
  const tilt = current !== null && current.pauseTime > 0 && !reduceMotion;
  if (tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(now * 18) * 0.25);
    ctx.translate(-x, -y);
  }
  if (loaded(walkImg)) {
    const tintColour = chill() ? '#4a8aff' : hotness() ? '#ff3a2a' : null;
    const tintAlpha = chill() > 1 || hotness() > 1 ? 0.34 : 0.22;
    const tint = tintColour
      ? frameTint(walkImg, walkTints, flip ? 0 : frame, 72, 104, tintColour)
      : null;
    if (flip) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(walkImg, 0, 0, 72, 104, -9, y - 26 - bob, 18, 26);
      if (tint) {
        ctx.globalAlpha = tintAlpha;
        ctx.drawImage(tint, -9, y - 26 - bob, 18, 26);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    } else {
      ctx.drawImage(walkImg, frame * 72, 0, 72, 104, x - 9, y - 26 - bob, 18, 26);
      if (tint) {
        ctx.globalAlpha = tintAlpha;
        ctx.drawImage(tint, x - 9, y - 26 - bob, 18, 26);
        ctx.globalAlpha = 1;
      }
    }
  } else {
    const bobbedY = y - bob;
    px('#2f8a4a', x - 5, bobbedY - 17, 10, 14);
    px('#1e5a30', x - 5, bobbedY - 9, 10, 1);
    px('#ffd2b0', x - 4, bobbedY - 25, 8, 8);
    px('#f0d060', x - 5, bobbedY - 26, 10, 3);
    px('#1a1020', x - 3, bobbedY - 4, 2, 4);
    px('#1a1020', x + 1, bobbedY - 4, 2, 4);
    if (frame !== 3) {
      px('#1a1020', x - 2, bobbedY - 21, 1, 1);
      px('#1a1020', x + 1, bobbedY - 21, 1, 1);
      px('#7a4a20', x - 2, bobbedY - 19, 4, 1);
    }
  }
  if (!current && drinkTime > 0) drawSprite(SPRITES.milk, x + 7, y - 17);
  if (tilt) ctx.restore();
}
function drawTray(floating: Tray): void {
  const alpha = trayLeaving(floating)
    ? Math.max(0, 1 - (floating.fade - 0.2) / 1.4)
    : floating.fade;
  const x = Math.round(floating.x * 4) / 4;
  const y = floating.y + (reduceMotion ? 0 : Math.round(Math.sin(now * 3) * 2) / 4);
  if (alpha <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ripple(x, y + 1, 8, false);
  if (loaded(propImg)) {
    ctx.drawImage(propImg, 64, 0, 64, 48, x - 8, y - 10, 16, 12);
    ctx.drawImage(propImg, 128, 0, 64, 48, x - 8, y - 15, 16, 12);
  } else {
    px('#6a3a1a', x - 8, y - 3, 16, 3);
    px('#9a6030', x - 7, y - 4, 14, 1);
    px('#fff6e6', x - 4, y - 11, 4, 7);
    px('#4aa3ff', x - 4, y - 8, 4, 1);
    px('#fff6e6', x + 2, y - 6, 3, 2);
  }
  ripple(x, y + 1, 8, true);
  // a gentle marker so little players notice it
  if (!floating.taken && !floating.lost && Math.floor(now * 3) % 2)
    px('#ffd84a', x - 1, y - 19, 2, 2);
  ctx.globalAlpha = 1;
}
function drawWeather(): void {
  if (curEvent?.type === 'sun') {
    const strength = Math.min(
      1,
      (playTime - (curEvent.endAt - curEvent.duration)) / 1.5,
      (curEvent.endAt - playTime) / 1.5,
    );
    ctx.fillStyle = 'rgba(255,170,60,' + (0.16 * strength).toFixed(3) + ')';
    ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
    ctx.fillStyle = 'rgba(255,240,160,' + (0.25 * strength).toFixed(3) + ')';
    for (let ray = 0; ray < 3; ray++) {
      ctx.beginPath();
      ctx.moveTo(WORLD_WIDTH, 0);
      ctx.lineTo(WORLD_WIDTH - 60 - ray * 30, SCENE_HEIGHT);
      ctx.lineTo(WORLD_WIDTH - 48 - ray * 30, SCENE_HEIGHT);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (curEvent?.type === 'snow') {
    ctx.fillStyle = 'rgba(200,220,255,.12)';
    ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  }
  for (const flake of snow)
    px('#ffffff', Math.round(flake.x * 2) / 2, Math.round(flake.y * 2) / 2, 1, 1);
}
/** A warning written over his head. */
interface Hint {
  text: string;
  colour: string;
}
const HINTS = {
  scalding: { text: t('TOO HOT!'), colour: '#ff5a4a' },
  freezing: { text: t('FREEZING!'), colour: '#9fd8ff' },
  pruny: { text: t('PRUNY!'), colour: '#e0a0ff' },
  hot: { text: t('HOT!'), colour: '#ff9a5a' },
  afterglow: { text: t('AFTERGLOW'), colour: '#8fd14f' },
  chilly: { text: t('BRRR'), colour: '#bfe8ff' },
  monkey: { text: t('TAP MONKEY'), colour: '#ffb7c9' },
  crowded: { text: t('CROWDED'), colour: '#ffb7c9' },
  wrinkly: { text: t('WRINKLY...'), colour: '#e0a0ff' },
} satisfies Record<string, Hint>;
// The most urgent danger, written over his head, or null.
function hint(): Hint | null {
  if (state !== 'play') return null;
  if (heat > SCALDING) return HINTS.scalding;
  if (heat < FREEZING) return HINTS.freezing;
  if (prune >= PRUNY_AT) return HINTS.pruny;
  if (heat > bandHi) return HINTS.hot;
  if (heat < bandLo) return glow() ? HINTS.afterglow : HINTS.chilly;
  if (crowded()) return monkeyIn(spot) ? HINTS.monkey : HINTS.crowded;
  if (prune >= 55 && place() !== 'deck') return HINTS.wrinkly;
  return null;
}

/* ===== render: status ===== */
/* ---------- in-scene status: his state is readable from him and the scene, so eyes can stay on the onsen ----------
   a little thermometer (+ prune bar) that follows him; his head shivers / sweats / wrinkles / sparkles;
   the zen level as a reddening vignette; the next totonou step glowing on its pool; goal lanterns and the forecast up top. */
let thermoSide = -1; // which side of him the thermometer stands: -1 left, 1 right
// Too hot with a towel to hand: tell the player to tap him.
function towelCue(): boolean {
  return (
    state === 'play' && heat > bandHi && towels > 0 && towelTime <= 0 && !walk && spot !== 'deck'
  );
}
// 0 fine, 1 chilly, 2 freezing (a towel or the afterglow keeps him from feeling it)
function chill(): number {
  return state === 'play' && heat < bandLo && !glow() && towelTime <= 0
    ? heat < FREEZING
      ? 2
      : 1
    : 0;
}
// 0 fine, 1 hot, 2 overheating
function hotness(): number {
  return state === 'play' && heat > bandHi ? (heat > SCALDING ? 2 : 1) : 0;
}
function zoneOK(): boolean {
  return state === 'play' && inBand() && prune < PRUNY_AT;
}
// He shivers sideways when he is cold.
function jitter(): number {
  const chillLevel = chill();
  return chillLevel && !reduceMotion
    ? (Math.floor(now * (chillLevel > 1 ? 24 : 16)) % 2 ? 1 : -1) * (chillLevel > 1 ? 0.75 : 0.5)
    : 0;
}
/** Where he is: x, y of the waterline (in a pool) or of his feet (on foot). */
interface HimPosition {
  x: number;
  y: number;
  onFoot: boolean;
}
function himPosition(): HimPosition {
  if (walk) return { x: walk.x, y: walk.y, onFoot: true };
  if (spot === 'deck') return { x: PLACES.deck.x, y: PLACES.deck.y, onFoot: true };
  return { x: PLACES[spot].x, y: PLACES[spot].y, onFoot: false };
}
const HEAT_OK_COLOUR = '#8fd14f';
function heatColour(): string {
  if (heat > SCALDING) return '#ff3a3a';
  if (heat > bandHi) return '#ff8a3a';
  if (heat < FREEZING) return '#9fd8ff';
  if (heat < bandFloor()) return '#5aa8ff';
  return HEAT_OK_COLOUR;
}
function drawBodyEffects(): void {
  for (const effect of bodyEffects) {
    const progress = 1 - effect.life / effect.maxLife;
    const x = Math.round(effect.x * 2) / 2;
    const y = Math.round(effect.y * 2) / 2;
    if (effect.kind === 'breath') {
      const radius = 0.5 + progress * 1.6;
      ctx.globalAlpha = 0.85 * (1 - progress);
      fillEllipse('#ffffff', x, y, radius + 0.5, radius);
      fillEllipse('#ffffff', x + radius, y - radius * 0.6, radius * 0.7, radius * 0.6);
    } else if (effect.kind === 'sweat') {
      ctx.globalAlpha = 1;
      px('#1a5a9a', x - 0.5, y - 0.5, 2, 2.5);
      px('#bfe8ff', x, y, 1, 1.5);
    } else if (effect.kind === 'steam') {
      ctx.globalAlpha = Math.sin((1 - progress) * Math.PI) * 0.8;
      px(
        '#ffffff',
        Math.round((effect.x + Math.sin(effect.life * 6 + (effect.phase ?? 0)) * 1.2) * 2) / 2,
        y,
        1,
        1.5,
      );
    } else {
      const twinkle = Math.sin(progress * Math.PI);
      ctx.globalAlpha = 1;
      px('#ffd84a', x - 0.5, y - 1.5 * twinkle, 1, 3 * twinkle);
      px('#ffd84a', x - 1.5 * twinkle, y - 0.5, 3 * twinkle, 1);
      px('#fff6e6', x - 0.5, y - 0.5, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  if (state === 'play') drawWrinkles();
}
// Wavy purple lines beside his head as the prune builds (on the side away from the thermometer).
function drawWrinkles(): void {
  const position = himPosition();
  const x = position.x + jitter();
  const y = position.y;
  const onFoot = position.onFoot;
  if (prune >= 50 && !towelCue()) {
    const lineCount = prune >= PRUNY_AT ? 2 : 1;
    const wavePhase = reduceMotion ? 0 : Math.floor(now * 4) % 2;
    const colour = prune >= PRUNY_AT ? '#e080ff' : '#c0a0f0';
    const side = -thermoSide;
    if (prune < PRUNY_AT || reduceMotion || Math.floor(now * 3) % 3)
      for (let line = 0; line < lineCount; line++) {
        const lineX = Math.round(x + side * 12 - (side < 0 ? 5 : 0));
        const lineY = Math.round(onFoot ? y - 24 : y - 13) + line * 4;
        for (let column = 0; column < 5; column++) {
          const up = (column + wavePhase) % 2 ? 0 : 1;
          px('#2a1030', lineX + column + 0.5, lineY + up + 0.5, 1, 1);
          px(colour, lineX + column, lineY + up, 1, 1);
        }
      }
  }
}
/* ---------- the next totonou step: its place glows, and a tag on it fills while he dwells there ---------- */
function stepNow(): CycleStep | null {
  return state === 'play' ? cycleStepAt(cycleStep) : null;
}
// He is where the next step wants him.
function dwelling(): boolean {
  const step = stepNow();
  return !!step && !walk && spot === step.place;
}
// A real danger outranks the step tag over his head.
function tagYieldsTo(): boolean {
  return heat > SCALDING || heat < FREEZING || prune >= PRUNY_AT || crowded();
}
// The 4px label font (no shadow).
function smallFont(align: CanvasTextAlign): void {
  ctx.font = '4px "Press Start 2P",monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
}
// Under the characters: the next place's rim pulses.
function drawStepGlow(): void {
  const step = stepNow();
  if (!step) return;
  const here = !walk && spot === step.place;
  const pulse = reduceMotion ? 0.7 : 0.55 + 0.45 * Math.sin(now * 4);
  const alpha = (cycleStep === 0 ? 0.55 : 0.85) * (here ? 0.6 : pulse);
  ctx.globalAlpha = alpha;
  if (step.place === 'deck') {
    ctx.lineWidth = 1;
    ctx.strokeStyle = step.colour;
    ctx.beginPath();
    ctx.ellipse(PLACES.deck.x, PLACES.deck.y, 9, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else drawLayer(rimGlow(step.place, step.colour));
  ctx.globalAlpha = 1;
}
// Over everything: a little tag on that place, which fills while he dwells there.
function drawStepTag(): void {
  const step = stepNow();
  if (!step) return;
  const here = !walk && spot === step.place;
  const filledShare = here ? Math.min(1, cycleTime / step.need) : 0;
  const bob = reduceMotion || here ? 0 : Math.floor(now * 2.5) % 2;
  const anchorX = here
    ? step.place === 'deck'
      ? PLACES.deck.x + 2
      : PLACES[step.place].x - thermoSide * 5
    : step.tag[0];
  const anchorY = here
    ? step.place === 'deck'
      ? PLACES.deck.y + 12
      : PLACES[step.place].y - 17
    : step.tag[1];
  const tail = !(here && step.place === 'deck'); // on the deck it sits at his feet, clear of the towels and the points
  if (here && tagYieldsTo()) return;
  const width = step.label.length * 4 + 5;
  const x = clamp(Math.round(anchorX - width / 2), 1, WORLD_WIDTH - width - 1);
  const y = anchorY - 9 - bob;
  const tailX = clamp(here ? PLACES[step.place].x : anchorX, x + 3, x + width - 3);
  if (cycleStep === 0 && !here && !reduceMotion && Math.floor(now * 1.25) % 3 === 2) return; // the very first step only nudges now and then
  const shut = !here && step.place !== 'deck' && (busy(step.place) || monkeyIn(step.place));
  const tagColour = shut ? '#7a7096' : step.colour; // greyed while a bus tour or the monkey has that pool
  px('#1a1020', x - 1, y - 1, width + 2, 9);
  px('#2a2244', x, y, width, 7);
  px(tagColour, x, y, Math.round(width * (here ? filledShare : 1)), 7);
  if (tail) {
    px('#1a1020', tailX - 2, y + 8, 5, 1);
    px('#1a1020', tailX - 1, y + 9, 3, 1);
    px(here && filledShare < 1 ? '#2a2244' : tagColour, tailX - 1, y + 7, 3, 1.5);
    px(here && filledShare < 1 ? '#2a2244' : tagColour, tailX - 0.5, y + 8, 1, 1);
  }
  smallFont('left');
  const filledWidth = Math.round(width * (here ? filledShare : 1));
  if (filledWidth < width) {
    ctx.fillStyle = '#fff6e6';
    ctx.fillText(step.label, x + 3, y + 1.5);
  }
  if (filledWidth > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, filledWidth, 7);
    ctx.clip();
    ctx.fillStyle = '#1a1020';
    ctx.fillText(step.label, x + 3, y + 1.5);
    ctx.restore();
  }
}
// A thermometer at x (its top at `top`) would not cover a bus tour guest or the monkey.
function thermoClear(x: number, top: number): boolean {
  if (x < 2 || x > WORLD_WIDTH - 7) return false;
  for (const guest of guests)
    if (Math.abs(guest.x - x - 2) < 9 && guest.y > top - 2 && guest.y - 12 < top + 26) return false;
  if (monkey && Math.abs(monkey.x - x - 2) < 10 && monkey.y > top && monkey.y - 12 < top + 26)
    return false;
  return true;
}
// The thermometer beside him: his heat against the green band, and his prune once it matters.
function drawThermo(): void {
  if (state !== 'play') return;
  const position = himPosition();
  const himX = position.x;
  const himY = position.y;
  const top = position.onFoot ? himY - 26 : himY - 18;
  let side = -1;
  const wide = dumpleTime >= 0 ? 2 : 0; // the dumpling is wider than he is
  // stand on whichever side of him is clear of other guests and the monkey (left by default)
  let x = Math.round(himX - 15 - wide + jitter());
  if (!thermoClear(x, top)) {
    const rightX = Math.round(himX + 11 + wide);
    if (thermoClear(rightX, top)) {
      x = rightX;
      side = 1;
    }
  }
  x = clamp(x, 2, WORLD_WIDTH - 7);
  thermoSide = side;
  const TUBE_HEIGHT = 20;
  const floor = bandFloor();
  const colour = heatColour();
  const outOfBand = colour !== HEAT_OK_COLOUR;
  const bulbBlink = outOfBand && !reduceMotion && Math.floor(now * 4) % 2 === 1;
  const tubeBottom = top + TUBE_HEIGHT;
  const level = Math.round((heat / 100) * TUBE_HEIGHT * 2) / 2;
  const bandLowY = tubeBottom - Math.round((floor / 100) * TUBE_HEIGHT * 2) / 2;
  const bandHighY = tubeBottom - Math.round((bandHi / 100) * TUBE_HEIGHT * 2) / 2;
  // the tube: dark ink, a dim scale with the green band, filled to his heat
  px('#1a1020', x, top - 1, 5, TUBE_HEIGHT + 2);
  px('#1a1020', x - 1, top, 7, TUBE_HEIGHT);
  px('#2a2244', x + 1, top, 3, TUBE_HEIGHT);
  px('#1f4a2a', x + 1, bandHighY, 3, bandLowY - bandHighY);
  px(colour, x + 1, tubeBottom - level, 3, level);
  px('rgba(255,255,255,.55)', x + 1, tubeBottom - level, 1, level);
  px('#8fd14f', x - 1, bandHighY, 1, bandLowY - bandHighY);
  px('#8fd14f', x + 5, bandHighY, 1, bandLowY - bandHighY); // the green band, bracketed outside the tube
  px('#fff6e6', x, tubeBottom - level - 0.5, 5, 1); // the level line
  // the bulb
  fillEllipse('#1a1020', x + 2.5, tubeBottom + 3, 4, 4);
  fillEllipse(bulbBlink ? '#fff6e6' : colour, x + 2.5, tubeBottom + 3, 3, 3);
  px('rgba(255,255,255,.7)', x + 1.5, tubeBottom + 1.5, 1, 1);
  // prune: a thin purple bar on the outside, once it starts to matter, with the PRUNY line at 70
  if (prune >= 20) {
    const barX = side < 0 ? x - 4 : x + 7;
    const pruneLevel = Math.round((prune / 100) * TUBE_HEIGHT * 2) / 2;
    const pruneColour =
      prune >= PRUNY_AT
        ? reduceMotion || Math.floor(now * 4) % 2
          ? '#e080ff'
          : '#8a40b0'
        : '#b090e0';
    px('#1a1020', barX - 0.5, top - 0.5, 3, TUBE_HEIGHT + 1);
    px('#2a2244', barX, top, 2, TUBE_HEIGHT);
    px(pruneColour, barX, tubeBottom - pruneLevel, 2, pruneLevel);
    px('#ff7a8a', barX - 0.5, tubeBottom - Math.round((PRUNY_AT / 100) * TUBE_HEIGHT), 3, 0.5);
  }
  // too hot with a towel in hand: a blinking towel says "tap him"
  if (towelCue() && (reduceMotion || Math.floor(now * 3) % 2)) {
    const towelX = side < 0 ? himX + 16 : himX - 16;
    drawSprite(SPRITES.towel, towelX, himY - 5);
    smallFont('center');
    ctx.fillStyle = '#1a1020';
    ctx.fillText(t('TAP'), towelX + 0.5, himY - 14.5);
    ctx.fillStyle = '#bfe8ff';
    ctx.fillText(t('TAP'), towelX, himY - 15);
  }
}
// Five paper lanterns on a string up top; the next one fills a third per totonou step.
function drawGoal(): void {
  if (state !== 'play') return;
  px('#1a1020', 63, 2, 42, 1);
  px('#6a5040', 63, 1.5, 42, 0.5);
  for (let lantern = 0; lantern < GOAL; lantern++) {
    const x = 65 + lantern * 8;
    const y = 3;
    const lit = lantern < totonouCount;
    const isNext = lantern === totonouCount;
    if (lit) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.3 + 0.1 * Math.sin(now * 3 + lantern);
      fillEllipse('#ffd84a', x + 3, y + 5, 6, 6);
      ctx.globalAlpha = 1;
    }
    px('#1a1020', x + 1, y, 4, 1);
    px('#1a1020', x, y + 1, 6, 8);
    px('#1a1020', x + 1, y + 9, 4, 1);
    px(lit ? '#ffb43a' : '#7a3444', x + 1, y + 2, 4, 6);
    if (isNext && cycleStep > 0)
      px(cycleStepAt(cycleStep - 1).colour, x + 1, y + 8 - cycleStep * 2, 4, cycleStep * 2);
    if (lit) {
      px('#fff0b0', x + 2, y + 3, 2, 3);
      px('#e05a2a', x + 1, y + 4, 4, 0.5);
      px('#e05a2a', x + 1, y + 6.5, 4, 0.5);
    } else {
      px('#4a1a28', x + 1, y + 4, 4, 0.5);
      px('#4a1a28', x + 1, y + 6.5, 4, 0.5);
    }
    px('#a07040', x + 2, y + 1, 2, 1);
    px('#a07040', x + 2, y + 8, 2, 1);
  }
}
// The event to come (or now) as a chip under the lanterns, with a countdown or the time left.
function drawForecast(): void {
  if (state !== 'play') return;
  const event = curEvent ?? nextEvent;
  const soon = nextEvent && !curEvent ? nextEvent.startAt - playTime : 0;
  if (!event || (!curEvent && soon > 8)) return;
  const label =
    event.type === 'surge'
      ? t('SURGE {pool}', { pool: PLACES[event.pool].name })
      : event.type === 'bus'
        ? t('BUS {pool}', { pool: PLACES[event.pool].name })
        : EVENT_NAME[event.type];
  const colour =
    event.type === 'snow'
      ? '#e8fbff'
      : event.type === 'sun'
        ? '#ffd84a'
        : event.type === 'surge'
          ? '#ff9a5a'
          : '#ffb7c9';
  const width = 12 + label.length * 4 + (curEvent ? 2 : 10);
  const x = Math.round(91 - width / 2);
  const y = 14;
  px('#1a1020', x - 1, y - 1, width + 2, 13);
  px('#221a40', x, y, width, 11);
  if (curEvent || soon > 3 || reduceMotion || Math.floor(now * 3) % 2)
    eventIcon(event.type, x + 1, y + 1);
  smallFont('left');
  ctx.fillStyle = curEvent ? colour : '#bfb8d8';
  ctx.fillText(label, x + 11, y + 3.5);
  if (curEvent)
    px(
      colour,
      x,
      y + 10,
      Math.round((width * Math.max(0, curEvent.endAt - playTime)) / curEvent.duration),
      1,
    );
  else
    txt(
      String(Math.ceil(soon)),
      x + width - 1,
      y + 2.5,
      soon <= 3 ? '#ff7a8a' : '#ffd84a',
      6,
      'right',
    );
}
// Zen drains as the edges of the world go dark red; a heartbeat when it's critical.
function drawVignette(): void {
  if (state !== 'play' && state !== 'over') return;
  const shownZen = state === 'over' && !won ? 0 : zen;
  if (shownZen >= 55) return;
  const strength = (55 - shownZen) / 55;
  let beat = 0;
  if (shownZen < 25 && !reduceMotion) {
    const phase = (now * 1.25) % 1;
    beat =
      Math.max(0, Math.sin((phase * Math.PI * 2) / 0.25)) * (phase < 0.25 ? 1 : 0) +
      Math.max(0, Math.sin(((phase - 0.3) * Math.PI * 2) / 0.25)) *
        (phase > 0.3 && phase < 0.55 ? 0.6 : 0);
  }
  const alpha = Math.min(0.95, 0.3 + 0.55 * strength + 0.25 * beat);
  const gradient = ctx.createRadialGradient(
    WORLD_WIDTH / 2,
    SCENE_HEIGHT * 0.5,
    SCENE_HEIGHT * (0.36 - 0.14 * strength - 0.04 * beat),
    WORLD_WIDTH / 2,
    SCENE_HEIGHT * 0.5,
    SCENE_HEIGHT * 0.62,
  );
  gradient.addColorStop(0, 'rgba(140,0,30,0)');
  gradient.addColorStop(0.55, 'rgba(140,0,30,' + (alpha * 0.45).toFixed(3) + ')');
  gradient.addColorStop(1, 'rgba(110,0,25,' + alpha.toFixed(3) + ')');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
}
// What draw() sorts back to front by y, where it meets the ground or water.
type Entity =
  | { y: number; kind: 'guest'; guest: Guest }
  | { y: number; kind: 'walker' }
  | { y: number; kind: 'tray'; tray: Tray }
  | { y: number; kind: 'head' }
  | { y: number; kind: 'drawn'; draw: () => void }; // a twist's draw function
function draw(): void {
  if (massage) {
    drawMassage(massage);
    return;
  }
  ctx.save();
  drawScene();
  drawNoren();
  drawStepGlow();
  // everyone sorted back to front by where they meet the ground or the water
  const entities: Entity[] = [];
  let himX: number;
  let himY: number;
  for (const guest of guests) entities.push({ y: guest.y, kind: 'guest', guest });
  if (tray) entities.push({ y: tray.y, kind: 'tray', tray });
  twistEntities(entities);
  const cooking = cooked;
  if (cooking) {
    himX = cooking.x;
    himY = cooking.y;
    entities.push({
      y: himY + 0.1,
      kind: 'drawn',
      draw: () => {
        drawCooked(cooking);
      },
    });
  } else if (dumpleTime >= 0) {
    const at = himPosition();
    himX = at.x;
    himY = at.y;
    entities.push({ y: himY + 0.1, kind: 'drawn', draw: drawDumpled });
  } else if (walk || spot === 'deck') {
    himX = walk ? walk.x : PLACES.deck.x;
    himY = walk ? walk.y : PLACES.deck.y;
    entities.push({ y: himY + 0.1, kind: 'walker' });
  } else {
    himX = PLACES[spot].x;
    himY = PLACES[spot].y;
    entities.push({ y: himY + 0.1, kind: 'head' });
  }
  entities.sort((left, right) => left.y - right.y);
  for (const entity of entities) {
    switch (entity.kind) {
      case 'guest':
        drawGuest(entity.guest);
        break;
      case 'walker':
        drawWalker();
        break;
      case 'tray':
        drawTray(entity.tray);
        break;
      case 'drawn':
        entity.draw();
        break;
      case 'head':
        drawHead(himX, himY, headFrame());
        break;
    }
  }
  drawSteam();
  if (cooking) drawCookedSteam(cooking, cookPoof());
  else if (dumpleTime >= 0) drawCookedSteam(dumpledHim(), dumplePoof());
  else if (undumpleTime < UNPOOF_TIME) drawUnpoof(undumpleTime / UNPOOF_TIME);
  drawWeather();
  drawPetals();
  drawTwistMarks();
  for (const particle of particles)
    px(particle.colour, Math.round(particle.x * 2) / 2, Math.round(particle.y * 2) / 2, 1, 1);
  drawBodyEffects();
  drawVignette();
  drawStepTag();
  drawThermo();
  drawGoal();
  drawForecast();
  // the danger hint
  let danger = hint();
  const top = walk || spot === 'deck' ? himY - 34 : himY - 25;
  if (danger && dwelling() && !tagYieldsTo()) danger = null;
  if (danger && (reduceMotion || Math.floor(now * 3) % 3))
    txt(
      danger.text,
      clamp(himX, danger.text.length * 3 + 2, WORLD_WIDTH - danger.text.length * 3 - 2),
      top,
      danger.colour,
      6,
      'center',
    );
  if (state === 'play' && tapHintTime > 0 && !walk && spot === 'warm' && playTime < 5)
    txt(t('TAP A POOL'), 80, 150, '#fff6e6', 6, 'center');
  for (const popup of popups) {
    ctx.globalAlpha = Math.min(1, (popup.life / popup.maxLife) * 2.5);
    txt(popup.text, popup.x, popup.y, popup.colour, popup.size, 'center');
  }
  ctx.globalAlpha = 1;
  if (banner) drawBanner(banner);
  ctx.restore();
  drawPanel();
}
// The TOTONOU! banner, sliding in from above.
function drawBanner(shown: Banner): void {
  const slideIn = Math.min(1, shown.age / 0.25);
  const y = Math.round(72 + (1 - slideIn) * -30);
  const alpha = shown.age > 2 ? 1 - (shown.age - 2) / 0.4 : 1;
  ctx.globalAlpha = clamp(alpha, 0, 1);
  px('rgba(13,10,26,.88)', 8, y, 144, 70);
  px('#ffd84a', 8, y, 144, 1);
  px('#ffd84a', 8, y + 69, 144, 1);
  if (loaded(cheerImg)) ctx.drawImage(cheerImg, 0, 0, 160, 160, 12, y + 15, 40, 40);
  else {
    px('#2f8a4a', 24, y + 32, 14, 20);
    px('#ffd2b0', 25, y + 22, 12, 10);
    px('#f0d060', 24, y + 20, 14, 3);
    px('#ffd2b0', 20, y + 24, 3, 8);
    px('#ffd2b0', 39, y + 24, 3, 8);
  }
  const wobble = reduceMotion ? 0 : Math.round(Math.sin(shown.age * 10) * 1);
  txt(t('TOTONOU!'), 100, y + 12 + wobble, '#ffd84a', 8, 'center');
  txt('+' + String(shown.points), 100, y + 30, '#fff6e6', 6, 'center');
  if (shown.win) {
    txt(t('PERFECT'), 100, y + 42, '#8fd14f', 6, 'center');
    txt(t('RELAXATION'), 100, y + 54, '#8fd14f', 6, 'center');
  } else {
    txt(
      t('{done}/{goal} NOW x{m}', {
        done: totonouCount,
        goal: GOAL,
        m: Math.min(MAX_MULTIPLIER, shown.multiplier + 1),
      }),
      100,
      y + 42,
      '#8fd14f',
      6,
      'center',
    );
    txt(t('+1 TOWEL'), 100, y + 54, '#bfe8ff', 6, 'center');
  }
  ctx.globalAlpha = 1;
}

/* ===== render: twists ===== */
// Twinkling glints on the ice, relative to the waypoint.
const ICE_GLINTS: readonly Point[] = [
  [-7, -3],
  [-2, 4],
  [4, -5],
  [7, 2],
  [0, -1],
  [-5, 6],
  [3, 7],
];
// The blossoms on the sakura branch: [x, y below the branch].
const BLOSSOMS: readonly Point[] = [
  [100, 1],
  [105, 3],
  [111, 7],
  [116, 2],
  [119, 5],
  [123, 1],
  [108, 0],
];
function drawIce(): void {
  if (iceAlpha <= 0) return;
  ctx.globalAlpha = Math.min(1, iceAlpha) * 0.8;
  drawLayer(builtMasks().ice);
  for (const [index, [glintX, glintY]] of ICE_GLINTS.entries()) {
    const twinkle = reduceMotion ? 1 : 0.5 + 0.5 * Math.sin(now * 3 + index * 1.7);
    ctx.globalAlpha = Math.min(1, iceAlpha) * twinkle;
    px('#ffffff', WAYPOINT[0] + glintX, WAYPOINT[1] + glintY, 2, 0.5);
    px('#ffffff', WAYPOINT[0] + glintX + 0.5, WAYPOINT[1] + glintY - 0.5, 0.5, 1.5);
  }
  ctx.globalAlpha = 1;
}
function drawMonkey(shown: Monkey): void {
  if (shown.mode === 'sit') {
    const bob = reduceMotion ? 0 : Math.round(Math.sin(now * 2) * 0.5 * 2) / 2;
    ripple(shown.x, shown.y, 7, false);
    drawSprite(SPRITES.monkeySit, shown.x, shown.y + bob);
    px('rgba(150,210,195,.6)', shown.x - 6, shown.y, 12, 1);
    ripple(shown.x, shown.y, 7, true);
    return;
  }
  const stepFrame = Math.floor(shown.age * 8) % 2;
  const flip = shown.dirX > 0;
  shadow(shown.x, shown.y, 6, 1.5);
  const hop = reduceMotion ? 0 : stepFrame * 0.5;
  drawSprite(stepFrame ? SPRITES.monkeyStepB : SPRITES.monkeyStepA, shown.x, shown.y - hop, flip);
  if (shown.holdingTowel) {
    const towelX = shown.x + (flip ? 6 : -6);
    px('#1a1020', towelX - 3.5, shown.y - 6.5 - hop, 7, 4);
    px('#fff6e6', towelX - 3, shown.y - 6 - hop, 6, 3);
    px('#7fc8ff', towelX - 3, shown.y - 5 - hop, 6, 1);
  }
}
function drawAttendant(shown: Attendant): void {
  ctx.globalAlpha = clamp(shown.alpha, 0, 1);
  shadow(shown.x, shown.y, 5, 1.5);
  const bowDip = shown.bowTime > 0 ? 1 : 0;
  drawSprite(
    shown.bowTime > 0 ? SPRITES.attendantHappy : SPRITES.attendant,
    shown.x,
    shown.y + bowDip,
  );
  ctx.globalAlpha = 1;
}
function drawBucket(): void {
  if (rinseTime > 0) return; // he is using it
  if (loaded(propImg))
    ctx.drawImage(propImg, 0, 0, 64, 48, BUCKET[0] - 7, BUCKET[1] - 10, 14, 10.5);
  else drawSprite(SPRITES.bucket, BUCKET[0], BUCKET[1]);
}
function drawTowels(): void {
  for (let index = 0; index < towels; index++)
    drawSprite(SPRITES.towel, TOWEL_SHELF[0], TOWEL_SHELF[1] - index * 3);
}
function drawMilk(): void {
  drawSprite(SPRITES.crate, MILK_CRATE[0], MILK_CRATE[1]);
  if (milk) {
    // it blinks in its last 3 seconds
    const hidden = milk.timeLeft < 3 && !reduceMotion && Math.floor(now * 6) % 2 === 1;
    if (!hidden) drawSprite(SPRITES.milk, MILK_CRATE[0], MILK_CRATE[1] - 4);
  }
}
// A speech bubble whose tail points down at (x, y), with an optional icon before the text.
function bubble(
  x: number,
  y: number,
  width: number,
  text: string,
  colour: string,
  drawIcon?: (iconX: number, iconY: number) => void,
): void {
  const bubbleX = clamp(Math.round(x - width / 2), 1, WORLD_WIDTH - width - 1);
  const bubbleY = y - 13;
  px('#1a1020', bubbleX - 1, bubbleY - 1, width + 2, 12);
  px('#fff6e6', bubbleX, bubbleY, width, 10);
  px('#1a1020', x - 2, bubbleY + 10, 5, 2);
  px('#fff6e6', x - 1, bubbleY + 10, 3, 1.5);
  px('#1a1020', x - 0.5, bubbleY + 12, 2, 1);
  if (drawIcon) drawIcon(bubbleX + 1, bubbleY + 1);
  smallFont('left');
  ctx.fillStyle = colour;
  ctx.fillText(text, bubbleX + (drawIcon ? 10 : 2), bubbleY + 3);
}
// The little wash pail icon in the attendant's bubble.
function drawPail(x: number, y: number): void {
  if (loaded(propImg)) ctx.drawImage(propImg, 0, 0, 64, 48, x - 1, y - 1, 10, 7.5);
  else drawSprite(SPRITES.bucket, x + 4, y + 6);
}
// A bobbing arrow pointing down at (x, y).
function arrow(x: number, y: number, colour: string): void {
  const bob = reduceMotion ? 0 : Math.floor(now * 4) % 2;
  px('#1a1020', x - 3, y - 6 + bob, 7, 4);
  px('#1a1020', x - 2, y - 2 + bob, 5, 2);
  px('#1a1020', x - 1, y + bob, 3, 1);
  px(colour, x - 2, y - 5 + bob, 5, 2);
  px(colour, x - 1, y - 3 + bob, 3, 2);
  px(colour, x - 0.5, y - 1 + bob, 1, 1);
}
// The twists' in-scene cues: speech bubbles, arrows at targets, TAP prompts, the milk's timer.
function drawTwistMarks(): void {
  if (state !== 'play') return;
  const blink = reduceMotion || Math.floor(now * 3) % 2 === 1;
  if (attendant && attendant.mode !== 'out') {
    if (attendant.madTime > 0)
      bubble(attendant.x, attendant.y - 22, 36, t('RINSE!'), '#e03a3a', drawPail);
    else if (attendant.bowTime > 0)
      bubble(attendant.x, attendant.y - 22, 26, t('ARIGATO'), '#2f7a3a');
    else
      bubble(
        attendant.x,
        attendant.y - 22,
        36,
        rinsed ? t('GOOD!') : t('RINSE!'),
        rinsed ? '#2f7a3a' : '#3a4ea8',
        drawPail,
      );
    if (!rinsed && blink) arrow(BUCKET[0], BUCKET[1] - 12, '#7fc8ff');
  }
  if (monkey?.mode === 'go') {
    const [targetX, targetY] =
      monkey.goal === 'towel'
        ? [TOWEL_SHELF[0], TOWEL_SHELF[1] - towels * 3 - 2]
        : [MONKEY_SPOT[monkey.goal][0], MONKEY_SPOT[monkey.goal][1] - 4];
    if (blink) arrow(targetX, targetY, '#ff7a8a');
    if (monkey.age < 1.6 || blink) txt('!', monkey.x, monkey.y - 18, '#ffd84a', 6, 'center');
  } else if (monkey?.mode === 'sit' && blink)
    txt(t('TAP'), monkey.x, monkey.y - 19, '#ffb7c9', 4, 'center');
  else if (monkey && monkey.holdingTowel && blink)
    txt(t('TAP'), monkey.x, monkey.y - 15, '#bfe8ff', 4, 'center');
  if (milk) {
    px('#1a1020', MILK_CRATE[0] - 6, MILK_CRATE[1] + 2, 12, 2);
    px(
      '#fff6e6',
      MILK_CRATE[0] - 5.5,
      MILK_CRATE[1] + 2.5,
      (11 * milk.timeLeft) / milk.lifetime,
      1,
    ); // how long it stays cold
    if (milk.timeLeft > milk.lifetime - 2 || blink) {
      px('#ffffff', MILK_CRATE[0] + 3, MILK_CRATE[1] - 15, 1, 3);
      px('#ffffff', MILK_CRATE[0] + 2, MILK_CRATE[1] - 14, 3, 1);
    }
  }
}
function drawPetals(): void {
  if (sakura) {
    const strength = Math.min(1, (sakura.endAt - playTime) / 1.5);
    ctx.fillStyle = 'rgba(255,170,200,' + (0.1 * strength).toFixed(3) + ')';
    ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  }
  for (const petal of petals) {
    const x = Math.round(petal.x * 2) / 2;
    const y = Math.round(petal.y * 2) / 2;
    const flutter = Math.sin(now * 4 + petal.phase) > 0;
    px('#c0406a', x - 0.5, y - 0.5, flutter ? 3 : 2, 2);
    px(petal.colour, x, y, flutter ? 2 : 1, 1);
  }
  if (sakura && state === 'play') {
    // a blossom branch dips in from the top while it lasts, and he glows x2 while he's in the green
    const dip =
      Math.min(1, (playTime - (sakura.endAt - 10)) / 1, (sakura.endAt - playTime) / 1) * 8 - 8;
    ctx.fillStyle = '#4a2a20';
    ctx.fillRect(100, dip, 22, 1.5);
    ctx.fillRect(110, dip + 1, 1.5, 6);
    ctx.fillRect(118, dip + 1, 1.5, 4);
    for (const [blossomX, below] of BLOSSOMS) {
      const blossomY = below + dip;
      px('#c0406a', blossomX - 1.5, blossomY - 1.5, 4, 4);
      px('#ffb7c9', blossomX - 1, blossomY - 1, 3, 3);
      px('#fff0f4', blossomX, blossomY, 1, 1);
    }
    if (hint() === null) {
      const labelX = walk ? walk.x : spot === 'deck' ? PLACES.deck.x : PLACES[spot].x;
      const labelY = walk
        ? walk.y - 30
        : spot === 'deck'
          ? PLACES.deck.y - 30
          : PLACES[spot].y - 20;
      if (reduceMotion || Math.floor(now * 2) % 2)
        txt('x2', labelX - 12, labelY, '#ffb7c9', 6, 'center');
    }
  }
}
// The twists' props and characters, for draw()'s back-to-front sort.
function twistEntities(entities: Entity[]): void {
  entities.push({ y: TOWEL_SHELF[1], kind: 'drawn', draw: drawTowels });
  entities.push({ y: BUCKET[1], kind: 'drawn', draw: drawBucket });
  entities.push({ y: MILK_CRATE[1], kind: 'drawn', draw: drawMilk });
  const shownMonkey = monkey;
  if (shownMonkey)
    entities.push({
      y: shownMonkey.y + (shownMonkey.mode === 'sit' ? 0.05 : 0),
      kind: 'drawn',
      draw: () => {
        drawMonkey(shownMonkey);
      },
    });
  const shownAttendant = attendant;
  if (shownAttendant)
    entities.push({
      y: shownAttendant.y,
      kind: 'drawn',
      draw: () => {
        drawAttendant(shownAttendant);
      },
    });
}

/* ===== render: the secret massage ===== */
/* Staged like Sumimasprint's candle-lighting cutscene: letterbox bars, each shot opening from black,
   a caption typed into the bottom bar. Four shots (see MASSAGE_PANELS): the hotel room door opening
   on two kindly old ladies in white; the couple face-down on their hotel bed in navy samue, lost in
   translation; the massage; the payoff card.

   There is no art for it yet, so everything is drawn here as stand-ins. Real art can be dropped in
   later through these optional exports of assets.js (made by tools/build_onsensei.py; any that is
   missing falls back to the stand-in). All are stored at 4x, like the other sheets:
     MASSAGE_PANELS_IMG  2560x688: four finished 160x172 panels side by side (door, bed, massage,
                         card backdrop). When present it replaces the room, the bed and the people;
                         the speech bubbles, effects, card and captions are still drawn over it.
     MASSAGE_ROOM_IMG    640x688: the empty hotel room for the bed and massage shots (160x172), with
                         the bed's mattress at x 38..122, y 58..150 and its pillows at the top.
     LADIES_IMG          a strip of 96x160 frames (24x40 world, feet at the bottom centre):
                         0 lady A standing, 1 A bowing, 2 A kneading (hands up), 3 A kneading
                         (hands down), 4 lady B standing, 5 B bowing, 6 B kneading up,
                         7 B kneading down, 8 B laughing. A stands left of the bed facing right,
                         B right of it facing left.
     COUPLE_SAMUE_IMG    a strip of 320x320 frames (80x80 world, drawn at x 40, y 56 of the panel):
                         the two of them face-down on the bed in samue, heads at the top, him on the
                         left: 0 heads up and confused, 1 blissful, 2 blissful and squashed. */
const OPTIONAL_ART = new Map<string, unknown>(Object.entries(assets));
// An image from an optional export of assets.js, or null when the art pipeline didn't make it.
function optionalImage(name: string): HTMLImageElement | null {
  const source = OPTIONAL_ART.get(name);
  return typeof source === 'string' ? img(source) : null;
}
const massagePanelsImg = optionalImage('MASSAGE_PANELS_IMG');
const massageRoomImg = optionalImage('MASSAGE_ROOM_IMG');
const ladiesImg = optionalImage('LADIES_IMG');
const coupleImg = optionalImage('COUPLE_SAMUE_IMG');
function ready(image: HTMLImageElement | null): image is HTMLImageElement {
  return image !== null && loaded(image);
}
const MASSAGE_BAR = 26; // letterbox bar height
const SHOT_TOP = 34; // the 160x172 shot sits between the bars
const MASSAGE_SKIP = { x: 121, y: 228, width: 36, height: 10 };
// Where the couple lie on the bed (world pixels of the shot): his and her centre lines, their pillow.
const HIM_X = 61;
const HER_X = 99;
const PILLOW_Y = 64;
const LADY_FEET = 128;
const LADY_A_X = 28;
const LADY_B_X = 132;

/* the two massage ladies as stand-in sprites: 12x22, A with a grey bun, B with a white cap and
   glasses; both in white uniforms with a pale blue apron tie */
type LadyPose = 'stand' | 'bow' | 'knead' | 'laugh';
const LADY_PALETTE = {
  g: '#cfcbd6',
  G: '#a8a2b4',
  C: '#ffffff',
  s: '#f2c8a0',
  k: '#1a1020',
  r: '#f49a9a',
  m: '#b04050',
  W: '#fbf8f2',
  w: '#d6dbe6',
  c: '#a8c8e8',
  b: '#6a5a50',
  o: '#5a4a6a',
};
const LADY_BODY = [
  '..WWWWWWWW..',
  '.WWWwWWwWWW.',
  'WWWWWwwWWWWW',
  'WWWWWWWWWWWW',
  'sWWWWWWWWWWs',
  'sWWccccccWWs',
  '.WWWWWWWWWW.',
  '.WWWwWWwWWW.',
  '.WWWWWWWWWW.',
  '..ss....ss..',
  '..bb....bb..',
];
function ladyRows(capped: boolean, pose: LadyPose): string[] {
  const hairTop = capped
    ? ['............', '...CCCCCC...', '..CCCCCCCC..', '.CCCCCCCCCC.']
    : ['....gggg....', '...gGGGGg...', '..gggggggg..', '.gggggggggg.'];
  const eyes = capped ? '.gokossokog.' : '.gskksskksg.';
  if (pose === 'bow')
    return [
      '............',
      '............',
      '............',
      ...hairTop.slice(capped ? 1 : 0, 4),
      ...(capped ? ['.gggggggggg.'] : []),
      '.gggggggggg.',
      '.gggggggggg.',
      eyes,
      '.WWssmmssWW.',
      'WWWWWWWWWWWW',
      'WWWWWwwWWWWW',
      'WWWWWWWWWWWW',
      'WWWccccccWWW',
      '.WWWWssWWWW.',
      '.WWWWssWWWW.',
      '.WWWWWWWWWW.',
      '.WWWwWWwWWW.',
      '.WWWWWWWWWW.',
      '..ss....ss..',
      '..bb....bb..',
    ];
  const laughing = pose === 'laugh';
  const body = LADY_BODY.map((row, index) =>
    pose === 'knead' && (index === 4 || index === 5) ? '.' + row.slice(1, 11) + '.' : row,
  );
  return [
    ...hairTop,
    '.ggssssssgg.',
    '.gssssssssg.',
    laughing && !capped ? '.gsk.ss.ksg.' : eyes,
    '.gsrssssrsg.',
    laughing ? '..ssmmmmss..' : '..ssmssmss..',
    laughing ? '...smmmms...' : '...ssmmss...',
    '....ssss....',
    ...body,
  ];
}
const LADY_SPRITES = {
  a: {
    stand: makeSprite(ladyRows(false, 'stand'), LADY_PALETTE),
    bow: makeSprite(ladyRows(false, 'bow'), LADY_PALETTE),
    knead: makeSprite(ladyRows(false, 'knead'), LADY_PALETTE),
    laugh: makeSprite(ladyRows(false, 'laugh'), LADY_PALETTE),
  },
  b: {
    stand: makeSprite(ladyRows(true, 'stand'), LADY_PALETTE),
    bow: makeSprite(ladyRows(true, 'bow'), LADY_PALETTE),
    knead: makeSprite(ladyRows(true, 'knead'), LADY_PALETTE),
    laugh: makeSprite(ladyRows(true, 'laugh'), LADY_PALETTE),
  },
} satisfies Record<'a' | 'b', Record<LadyPose, HTMLCanvasElement>>;
// LADIES_IMG frame for a lady and pose (see the comment at the top of this section).
function ladyFrame(lady: 'a' | 'b', pose: LadyPose, handsDown: boolean): number {
  const base = lady === 'a' ? 0 : 4;
  if (pose === 'laugh') return lady === 'a' ? 0 : 8;
  if (pose === 'bow') return base + 1;
  if (pose === 'knead') return base + (handsDown ? 3 : 2);
  return base;
}
// A procedural sprite `scale` world pixels per cell, its fill's bottom row on `bottom`.
function drawSpriteScaled(
  sprite: HTMLCanvasElement,
  centreX: number,
  bottom: number,
  scale: number,
): void {
  const width = (sprite.width / 4) * scale;
  const height = (sprite.height / 4) * scale;
  ctx.drawImage(sprite, Math.round(centreX - width / 2), bottom - height + scale, width, height);
}
// A lady, feet at (x, feetY), `scale` 2 for the bed shots (24x44 world).
function drawLady(
  lady: 'a' | 'b',
  pose: LadyPose,
  x: number,
  feetY: number,
  scale: number,
  handsDown = false,
): void {
  shadow(x, feetY + scale, 6 * scale, 1.2 * scale);
  if (ready(ladiesImg)) {
    const width = 12 * scale;
    const height = 20 * scale;
    ctx.drawImage(
      ladiesImg,
      ladyFrame(lady, pose, handsDown) * 96,
      0,
      96,
      160,
      x - width / 2,
      feetY + scale - height,
      width,
      height,
    );
    return;
  }
  drawSpriteScaled(LADY_SPRITES[lady][pose], x, feetY, scale);
}
/** A rectangle: colour, x, y, width, height. */
type Block = readonly [colour: string, x: number, y: number, width: number, height: number];
// Blocks with the dark ink outline round the whole shape (all the ink first, then the fills).
function inkedBlocks(blocks: readonly Block[]): void {
  for (const [, x, y, width, height] of blocks) px('#1a1020', x - 1, y - 1, width + 2, height + 2);
  for (const [colour, x, y, width, height] of blocks) px(colour, x, y, width, height);
}
// A chunky arm (white sleeve, a hand at the end) from (fromX, fromY) to (toX, toY).
function ladyArm(fromX: number, fromY: number, toX: number, toY: number): void {
  const steps = Math.ceil(Math.hypot(toX - fromX, toY - fromY));
  for (const [colour, size] of [
    ['#1a1020', 5],
    ['#fbf8f2', 3],
  ] as const)
    for (let step = 0; step <= steps; step++) {
      const share = step / Math.max(1, steps);
      px(
        colour,
        Math.round(fromX + (toX - fromX) * share - size / 2),
        Math.round(fromY + (toY - fromY) * share - size / 2),
        size,
        size,
      );
    }
  inkedBlocks([['#f2c8a0', Math.round(toX - 2), Math.round(toY - 2), 4, 4]]);
}
// The hotel room, from the foot of the bed: the wall with its night window, the carpet, the bed.
function drawRoom(): void {
  if (ready(massageRoomImg)) {
    drawLayer(massageRoomImg);
    return;
  }
  px('#e6d6b8', 0, 0, WORLD_WIDTH, 54);
  for (let stripe = 4; stripe < WORLD_WIDTH; stripe += 10) px('#dccaa8', stripe, 0, 2, 54);
  px('#8c6e5c', 0, 54, WORLD_WIDTH, SCENE_HEIGHT - 54);
  for (let row = 0; row < 6; row++)
    for (let column = 0; column < 12; column++)
      px('#7c5e4e', column * 14 + (row % 2) * 7 + 3, 60 + row * 19, 2, 2);
  px('#5a3a2c', 0, 54, WORLD_WIDTH, 1);
  // the window: the city at night, with curtains
  inkedBlocks([['#5a3a24', 52, 4, 56, 38]]);
  px('#1c2350', 55, 7, 50, 32);
  px('#2a3266', 55, 27, 50, 12);
  for (const [lightX, lightY] of [
    [58, 30],
    [63, 33],
    [68, 29],
    [74, 34],
    [80, 31],
    [86, 28],
    [91, 33],
    [97, 30],
    [101, 35],
    [61, 36],
    [84, 36],
  ] as const)
    px('#ffd84a', lightX, lightY, 1, 1);
  px('#2a3266', 62, 22, 6, 17);
  px('#2a3266', 88, 18, 7, 21);
  px('#fff6c0', 96, 10, 4, 4); // the moon
  px('#1c2350', 98, 10, 2, 2);
  px('#5a3a24', 79, 7, 2, 32);
  inkedBlocks([
    ['#a83a4a', 44, 3, 10, 42],
    ['#a83a4a', 106, 3, 10, 42],
  ]);
  px('#c8505e', 46, 3, 2, 42);
  px('#c8505e', 108, 3, 2, 42);
  // a lamp on a bedside table
  inkedBlocks([
    ['#7a4a28', 124, 44, 18, 12],
    ['#fff0b0', 128, 30, 10, 8],
    ['#b08a50', 132, 38, 2, 6],
  ]);
  ctx.globalAlpha = 0.25;
  fillEllipse('#fff0b0', 133, 34, 12, 9);
  ctx.globalAlpha = 1;
  // the bed
  inkedBlocks([
    ['#6a4228', 38, 48, 84, 12],
    ['#f4f0e8', 38, 58, 84, 92],
  ]);
  px('#7a5234', 40, 50, 80, 2);
  px('#e0dacd', 38, 146, 84, 4);
  px('#d8e0f0', 38, 134, 84, 12); // the duvet folded at the foot
  px('#b8c4dc', 38, 134, 84, 1);
  inkedBlocks([
    ['#ffffff', 44, 60, 32, 11],
    ['#ffffff', 84, 60, 32, 11],
  ]);
  px('#e4e8f0', 44, 69, 32, 2);
  px('#e4e8f0', 84, 69, 32, 2);
}
type Mood = 'confused' | 'bliss';
// One of them face-down on the bed in navy samue, head resting on folded arms and turned to us;
// the duvet (see drawCouple) covers the legs. `pressed`: a lady is leaning on that back right now.
function drawLyingPerson(centreX: number, who: 'him' | 'her', mood: Mood, pressed: boolean): void {
  const top = PILLOW_Y;
  const squash = pressed ? 1 : 0;
  px('rgba(60,60,100,.2)', centreX + 12, top + 8, 3, 34); // its shadow on the sheet
  inkedBlocks([
    ['#2a3566', centreX - 13, top + 1, 26, 6], // the folded forearms under the head
    ['#2a3566', centreX - 15, top + 3, 5, 10], // the upper arms
    ['#2a3566', centreX + 10, top + 3, 5, 10],
    ['#2a3566', centreX - 11 - squash, top + 8 + squash, 22 + squash * 2, 40 - squash],
  ]);
  px('#f2c8a0', centreX - 13, top + 2, 2, 4); // fingers peeking out
  px('#f2c8a0', centreX + 11, top + 2, 2, 4);
  px('#3d4c8a', centreX - 13, top + 1, 26, 1);
  px('#3d4c8a', centreX - 10 - squash, top + 9 + squash, 1, 30); // light along the shoulder
  px('#1e2850', centreX - 0.5, top + 12, 1, 18); // the back seam
  px('#1a2244', centreX - 11 - squash, top + 29, 22 + squash * 2, 2); // the waist tie
  px('#3d4c8a', centreX + 4, top + 28, 3, 4);
  if (pressed) {
    // squash lines
    px('#6a7ab8', centreX - 7, top + 18, 4, 1);
    px('#6a7ab8', centreX + 3, top + 22, 4, 1);
  }
  if (who === 'him') drawHisHead(centreX, top, mood);
  else drawHerHead(centreX, top, mood);
}
// The duvet over both of them from the waist down, their feet poking out at the end.
function drawDuvet(): void {
  const top = PILLOW_Y + 46;
  inkedBlocks([['#d8e0f0', 38, top, 84, 146 - top]]);
  px('#eef2fa', 38, top, 84, 3); // the turned-down edge
  px('#b8c4dc', 38, top + 3, 84, 1);
  for (const centreX of [HIM_X, HER_X]) {
    px('#c4cfe4', centreX - 9, top + 10, 18, 1); // the shape of the legs underneath
    px('#c4cfe4', centreX - 0.5, top + 12, 1, 18);
    inkedBlocks([
      ['#f2c8a0', centreX - 8, 145, 6, 3],
      ['#f2c8a0', centreX + 2, 145, 6, 3],
    ]);
  }
}
function drawHisHead(centreX: number, top: number, mood: Mood): void {
  if (loaded(headImg))
    // the relaxed head from the soak strip, a little bigger for the close shot
    ctx.drawImage(headImg, 0, 0, 64, 42, centreX - 12, top - 11, 24, 15.75);
  else {
    inkedBlocks([
      ['#ffd2b0', centreX - 5, top - 4, 10, 9],
      ['#c89a40', centreX - 6, top - 6, 12, 3],
    ]);
    px('#1a1020', centreX - 4, top - 6, 8, 1);
    px('#7a4a20', centreX - 3, top + 2, 6, 1);
    px('#1a1020', centreX - 3, top - 1, 2, 1);
    px('#1a1020', centreX + 1, top - 1, 2, 1);
  }
  if (mood === 'bliss') {
    px('#f49a9a', centreX - 6, top, 2, 1);
    px('#f49a9a', centreX + 3, top, 2, 1);
  }
  inkedBlocks([['#2a3566', centreX - 7, top + 5, 14, 4]]); // the samue's collar
  px('#4a5a98', centreX - 2, top + 5, 4, 2);
}
function drawHerHead(centreX: number, top: number, mood: Mood): void {
  inkedBlocks([
    ['#2a1a22', centreX - 3, top - 9, 6, 4], // the bun
    ['#2a1a22', centreX - 6, top - 5, 12, 6],
    ['#f2c8a0', centreX - 5, top, 10, 5],
  ]);
  px('#4a2a36', centreX - 2, top - 8, 2, 1);
  px('#2a1a22', centreX - 5, top, 2, 2);
  px('#2a1a22', centreX + 3, top, 2, 2);
  if (mood === 'bliss') {
    px('#1a1020', centreX - 3, top + 2, 2, 0.5);
    px('#1a1020', centreX + 1, top + 2, 2, 0.5);
    px('#f49a9a', centreX - 4, top + 3, 1, 1);
    px('#f49a9a', centreX + 3, top + 3, 1, 1);
  } else {
    px('#1a1020', centreX - 3, top + 1.5, 1, 1.5);
    px('#1a1020', centreX + 2, top + 1.5, 1, 1.5);
    px('#b04050', centreX - 0.5, top + 3.5, 1.5, 1); // a little "o"
  }
  inkedBlocks([['#2a3566', centreX - 7, top + 6, 14, 4]]);
  px('#4a5a98', centreX - 2, top + 6, 4, 2);
}
function drawCouple(mood: Mood, himPressed: boolean, herPressed: boolean): void {
  if (ready(coupleImg)) {
    const frame = mood === 'confused' ? 0 : himPressed || herPressed ? 2 : 1;
    ctx.drawImage(coupleImg, frame * 320, 0, 320, 320, 40, 56, 80, 80);
    return;
  }
  drawLyingPerson(HIM_X, 'him', mood, himPressed);
  drawLyingPerson(HER_X, 'her', mood, herPressed);
  drawDuvet();
}
// How much of `text` has been typed `elapsed` seconds after it appeared.
function typed(text: string, elapsed: number, rate = 22): string {
  return text.slice(0, Math.max(0, Math.floor(elapsed * rate)));
}
// A comic speech bubble, centred on centreX with its top at `top`, its tail pointing at (tailX, tailY).
// `since`: seconds since it appeared (it types its lines in); nothing shows before 0.
function speech(
  lines: readonly string[],
  centreX: number,
  top: number,
  tailX: number,
  tailY: number,
  colour: string,
  since: number,
  size = 6,
): void {
  if (since < 0) return;
  const longest = Math.max(...lines.map((line) => line.length));
  const width = longest * size + 6;
  const height = lines.length * (size + 2) + 4;
  const x = clamp(Math.round(centreX - width / 2), 2, WORLD_WIDTH - width - 2);
  const bottom = top + height;
  const baseX = clamp(tailX, x + 5, x + width - 5);
  const below = tailY > bottom;
  const tailPath = (): void => {
    ctx.beginPath();
    ctx.moveTo(baseX - 3, below ? bottom - 1 : top + 1);
    ctx.lineTo(baseX + 3, below ? bottom - 1 : top + 1);
    ctx.lineTo(tailX, tailY);
    ctx.closePath();
  };
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1a1020';
  tailPath();
  ctx.stroke();
  px('#1a1020', x - 1, top - 1, width + 2, height + 2);
  px('#fff6e6', x, top, width, height);
  ctx.fillStyle = '#fff6e6';
  tailPath();
  ctx.fill();
  let typedSoFar = since * 22;
  ctx.font = `${String(size)}px "Press Start 2P",monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colour;
  for (const [index, line] of lines.entries()) {
    const shown = line.slice(0, Math.max(0, Math.floor(typedSoFar)));
    typedSoFar -= line.length;
    const lineX = x + 3 + ((longest - line.length) * size) / 2;
    ctx.fillText(shown, lineX, top + 3 + index * (size + 2));
  }
}
// A pixel heart, its top-left at (x, y).
function heart(x: number, y: number): void {
  px('#1a1020', x - 1, y - 1, 7, 6);
  px('#ff6a8a', x, y, 2, 2);
  px('#ff6a8a', x + 3, y, 2, 2);
  px('#ff6a8a', x, y + 1, 5, 2);
  px('#ff6a8a', x + 1, y + 3, 3, 1);
  px('#ffc0d0', x, y, 1, 1);
}
// A four-point twinkle at (x, y), `size` 0..1.
function twinkle(x: number, y: number, size: number, colour: string): void {
  const arm = Math.round(size * 3);
  px(colour, x - 0.5, y - arm, 1, arm * 2 + 1);
  px(colour, x - arm, y - 0.5, arm * 2 + 1, 1);
  px('#ffffff', x - 0.5, y - 0.5, 1, 1);
}

/* the shots: `art` is true when MASSAGE_PANELS_IMG has drawn the panel already */
function drawDoorShot(elapsed: number, art: boolean): void {
  const open = ease(elapsed / 0.9 - 0.25);
  const bowing = elapsed > 1.2 && elapsed < 2.6;
  if (!art) {
    px('#e6d6b8', 0, 0, WORLD_WIDTH, 142);
    for (let stripe = 4; stripe < WORLD_WIDTH; stripe += 10) px('#dccaa8', stripe, 0, 2, 142);
    px('#7a5444', 0, 142, WORLD_WIDTH, SCENE_HEIGHT - 142);
    px('#5a3a2c', 0, 142, WORLD_WIDTH, 1);
    // the door frame and the lit corridor behind it
    inkedBlocks([['#5a3a24', 34, 14, 92, 129]]);
    px('#fff0c8', 38, 18, 84, 124);
    px('#e8d8a8', 38, 18, 84, 2);
    px('#c8a070', 38, 116, 84, 26);
    px('#b08858', 38, 116, 84, 1);
    // the room number beside the door
    inkedBlocks([['#c8a050', 134, 56, 20, 10]]);
    flatText('802', 144, 59, '#3a2410', 4);
    if (open > 0.2) {
      const pose: LadyPose = bowing ? 'bow' : 'stand';
      drawLady('a', pose, 62, 139, 3);
      drawLady('b', pose, 98, 139, 3);
    }
    // the door swings open toward us on its left hinge
    const leaf = Math.round(84 * (1 - open));
    if (leaf > 2) {
      inkedBlocks([['#8a5a34', 38, 18, leaf, 124]]);
      if (leaf > 10) {
        px('#7a4a28', 42, 24, leaf - 8, 50);
        px('#7a4a28', 42, 80, leaf - 8, 56);
        px('#f0c050', 38 + leaf - 7, 80, 3, 3); // the handle
      }
    }
  }
  if (elapsed < 1)
    txt(t('KON KON!'), 80 + (Math.floor(elapsed * 8) % 2), 40, '#e23b4e', 8, 'center');
  speech([t('MASSAAJI?')], 80, 44, 80, 70, '#3a4ea8', elapsed - 1.4);
  if (bowing && !reduceMotion) {
    twinkle(44, 84, 0.5 + 0.5 * Math.sin(now * 6), '#ffd84a');
    twinkle(118, 90, 0.5 + 0.5 * Math.cos(now * 6), '#ffd84a');
  }
}
function drawBedShot(elapsed: number, art: boolean): void {
  const laughing = elapsed > 2.6 && elapsed < 4.2;
  if (!art) {
    drawRoom();
    drawCouple('confused', false, false);
    drawLady('a', 'stand', LADY_A_X, LADY_FEET, 2);
    const jiggle = laughing && !reduceMotion ? Math.floor(now * 10) % 2 : 0;
    drawLady('b', laughing ? 'laugh' : 'stand', LADY_B_X, LADY_FEET - jiggle, 2);
  }
  speech([t('ITAI'), t('DESU KA?')], 26, 64, LADY_A_X + 2, 82, '#3a4ea8', elapsed - 0.3);
  speech(
    [t('...YES? NO?'), t('ARIGATO?')],
    54,
    12,
    HIM_X - 2,
    PILLOW_Y - 13,
    '#1b1530',
    elapsed - 1.5,
  );
  speech([t('HOHOHO')], 134, 66, LADY_B_X - 2, 82, '#e23b4e', elapsed - 2.7);
  if (elapsed > 3.5) {
    speech(['?!'], 118, 26, HER_X + 4, PILLOW_Y - 12, '#e23b4e', elapsed - 3.5, 8);
    px('#7fc8ff', HER_X + 8, PILLOW_Y - 8, 2, 3); // a sweat drop
  }
  // question marks hop over them
  if (elapsed > 1.5 && (reduceMotion || Math.floor(now * 3) % 2))
    txt('?', HIM_X + 11, PILLOW_Y - 14, '#ffd84a', 6, 'center');
  if (elapsed > 3.6 && (reduceMotion || Math.floor(now * 3 + 1) % 2))
    txt('?', HER_X - 12, PILLOW_Y - 12, '#ffd84a', 6, 'center');
}
function drawMassageShot(elapsed: number, art: boolean): void {
  const beat = reduceMotion ? 0 : Math.sin(elapsed * 9);
  const handsDown = beat > 0;
  const otherDown = beat < 0;
  if (!art) {
    drawRoom();
    drawCouple('bliss', handsDown, otherDown);
    drawLady('a', 'knead', LADY_A_X, LADY_FEET, 2, handsDown);
    drawLady('b', 'knead', LADY_B_X, LADY_FEET, 2, otherDown);
    if (!ready(ladiesImg)) {
      // their arms reach over to the backs and knead, turn about
      const pushA = handsDown ? 2 : 0;
      const pushB = otherDown ? 2 : 0;
      ladyArm(LADY_A_X + 9, LADY_FEET - 20, HIM_X - 7, PILLOW_Y + 16 + pushA);
      ladyArm(LADY_A_X + 9, LADY_FEET - 17, HIM_X - 4, PILLOW_Y + 25 + pushA);
      ladyArm(LADY_B_X - 9, LADY_FEET - 20, HER_X + 7, PILLOW_Y + 16 + pushB);
      ladyArm(LADY_B_X - 9, LADY_FEET - 17, HER_X + 4, PILLOW_Y + 25 + pushB);
    }
  }
  // steam off them, they are so relaxed
  for (let wisp = 0; wisp < 10; wisp++) {
    const rise = (now * 0.45 + wisp / 10) % 1;
    const wispX =
      (wisp % 2 ? HER_X : HIM_X) + Math.sin(wisp * 1.7) * 9 + Math.sin(now * 2 + wisp) * 1.5;
    ctx.globalAlpha = Math.sin(rise * Math.PI) * 0.75;
    px('#ffffff', Math.round(wispX * 2) / 2, Math.round((PILLOW_Y + 26 - rise * 34) * 2) / 2, 1, 2);
  }
  ctx.globalAlpha = 1;
  // relaxation lines beside his head, and twinkles
  const wave = reduceMotion ? 0 : Math.floor(now * 4) % 2;
  for (let line = 0; line < 3; line++)
    for (let column = 0; column < 6; column++)
      px('#8fd14f', HIM_X - 24 + column, PILLOW_Y - 10 + line * 4 + ((column + wave) % 2), 1, 1);
  for (let star = 0; star < 4; star++) {
    const phase = (now * 1.2 + star * 0.25) % 1;
    twinkle(
      HIM_X - 10 + star * 14,
      PILLOW_Y - 12 - (star % 2) * 6,
      Math.sin(phase * Math.PI),
      '#ffd84a',
    );
  }
  if (elapsed > 1.2) heart(HER_X + 8, PILLOW_Y - 16 - (reduceMotion ? 0 : Math.floor(now * 2) % 2));
  speech([t('MOMI'), t('MOMI')], 20, 62, LADY_A_X + 2, 82, '#3a4ea8', elapsed - 0.3);
  speech([t('AAAAH...')], 52, 22, HIM_X - 4, PILLOW_Y - 13, '#2f7a3a', elapsed - 0.9);
  speech([t('HOHO')], 140, 68, LADY_B_X - 2, 82, '#e23b4e', elapsed - 2.2);
  // his close-up: pure bliss
  if (elapsed > 1.6) {
    inkedBlocks([['#fff6e6', 110, 3, 48, 44]]);
    if (loaded(portraitImg)) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(111, 4, 46, 34);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(portraitImg, 30, 4, 160, 118, 111, 4, 46, 34);
      ctx.imageSmoothingEnabled = false;
      ctx.restore();
    } else {
      px('#ffd2b0', 124, 10, 22, 22);
      px('#c89a40', 122, 7, 26, 6);
      px('#1a1020', 128, 19, 5, 1);
      px('#1a1020', 137, 19, 5, 1);
      px('#7a4a20', 130, 25, 10, 2);
    }
    flatText(t('BLISS'), 134, 40, '#e23b4e', 4);
  }
}
function drawCardShot(elapsed: number, art: boolean, bonus: number): void {
  if (!art) drawMassageShot(1.9, false);
  ctx.fillStyle = 'rgba(13,10,26,.72)';
  ctx.fillRect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  const slide = ease(elapsed / 0.45);
  const top = Math.round(22 + (1 - slide) * 170);
  inkedBlocks([['#fff6e6', 16, top, 128, 128]]);
  px('#ffd84a', 18, top + 2, 124, 1);
  px('#ffd84a', 18, top + 125, 124, 1);
  flatText(t('SECRET:'), 80, top + 9, '#e23b4e', 6);
  flatText(t('TOTALLY'), 80, top + 21, '#1b1530', 8);
  flatText(t('REFRESHED'), 80, top + 33, '#1b1530', 8);
  px('#d8cdb8', 28, top + 47, 104, 1);
  const rows: readonly (readonly [string, string, number])[] = [
    [t('ZEN 100'), '#2f8a4a', 0.5],
    [t('PRUNE 0'), '#8a40b0', 0.8],
    [t('HEAT 50'), '#d06020', 1.1],
  ];
  for (const [index, [label, colour, at]] of rows.entries())
    if (elapsed > at) flatText(label, 80, top + 54 + index * 12, colour, 6);
  if (elapsed > 1.4) {
    flatText('+' + String(bonus), 80, top + 94, '#b07800', 8);
    flatText(t('POINTS'), 80, top + 106, '#b07800', 4);
  }
  if (!reduceMotion)
    for (let star = 0; star < 4; star++)
      twinkle(
        star % 2 ? 136 : 24,
        top + (star < 2 ? 10 : 118),
        Math.abs(Math.sin(now * 3 + star)),
        '#ffd84a',
      );
}
function drawMassage(playing: Massage): void {
  const panel = massagePanel(playing.panel);
  const elapsed = playing.elapsed;
  ctx.save();
  px('#000', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // the shot, between the bars
  ctx.save();
  ctx.translate(0, SHOT_TOP);
  ctx.beginPath();
  ctx.rect(0, 0, WORLD_WIDTH, SCENE_HEIGHT);
  ctx.clip();
  const art = ready(massagePanelsImg);
  if (art)
    ctx.drawImage(
      massagePanelsImg,
      playing.panel * SCENE_PX_WIDTH,
      0,
      SCENE_PX_WIDTH,
      SCENE_PX_HEIGHT,
      0,
      0,
      WORLD_WIDTH,
      SCENE_HEIGHT,
    );
  if (panel.shot === 'door') drawDoorShot(elapsed, art);
  else if (panel.shot === 'bed') drawBedShot(elapsed, art);
  else if (panel.shot === 'massage') drawMassageShot(elapsed, art);
  else drawCardShot(elapsed, art, playing.bonus);
  ctx.restore();
  // every shot opens from black; the letterbox bars slide in
  if (elapsed < 0.25) {
    ctx.fillStyle = `rgba(0,0,0,${(1 - elapsed / 0.25).toFixed(2)})`;
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  }
  const bars = Math.min(1, playing.total / 0.3) * MASSAGE_BAR;
  px('#000', 0, 0, WORLD_WIDTH, bars);
  px('#000', 0, WORLD_HEIGHT - bars, WORLD_WIDTH, bars);
  // the caption in the bottom bar, then the panel dots, TAP and SKIP
  txt(
    typed(panel.caption, elapsed - 0.2),
    80,
    WORLD_HEIGHT - 23,
    panel.shot === 'card' ? '#ffd84a' : '#fff6e6',
    6,
    'center',
  );
  for (let dot = 0; dot < MASSAGE_PANELS.length; dot++)
    px(dot === playing.panel ? '#ffd84a' : '#4a4266', 4 + dot * 6, MASSAGE_SKIP.y + 3, 4, 4);
  txt(t('TAP: NEXT'), 30, MASSAGE_SKIP.y + 3, 'rgba(255,246,230,.6)', 4);
  const skip = MASSAGE_SKIP;
  px('#fff6e6', skip.x - 1, skip.y - 1, skip.width + 2, skip.height + 2);
  px('#2a2244', skip.x, skip.y, skip.width, skip.height);
  flatText(t('SKIP >>'), skip.x + skip.width / 2, skip.y + 3, '#fff6e6', 4);
  ctx.restore();
}
// Ease in and out, 0..1.
function ease(progress: number): number {
  const clamped = clamp(progress, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
}
// The noren sways a little when tapped (its lower part swings more), from the scene's own pixels.
function drawNoren(): void {
  if (norenSway <= 0 || reduceMotion || !loaded(bgImg)) return;
  const swing = Math.sin((0.6 - norenSway) * 20) * (norenSway / 0.6) * 1.5;
  const bands = 6;
  const bandHeight = (NOREN.height * 4) / bands; // stored pixels
  for (let band = 1; band < bands; band++) {
    const sourceY = NOREN.y * 4 + band * bandHeight;
    const offset = Math.round(swing * (band / bands) * 4) / 4;
    ctx.drawImage(
      bgImg,
      NOREN.x * 4,
      sourceY,
      NOREN.width * 4,
      bandHeight,
      NOREN.x + offset,
      sourceY / 4,
      NOREN.width,
      bandHeight / 4,
    );
  }
}

/* ===== render: cooked ===== */
/* Lost by overheating (see "the cooked-dumpling ending"): he reddens and swells as steam billows
   round him, POOF, and a plump steamed dumpling sits where he was, his sunglasses perched on its
   twist and his moustache under its blush, steaming and bouncing. The panel then says
   YOU'RE COOKED, DUMPLING!
   The same dumpling shows in play while he is scalding (see "a dumpling while scalding"), after a
   quicker build-up (DUMPLE_POOF): it sits in the pool or on the deck and hops along the path.

   The dumpling is a procedural stand-in. Real art can drop in later through an optional export of
   assets.js (made by tools/build_onsensei.py; while it is missing, the stand-in shows):
     DUMPLING_IMG  a strip of 96x96 frames (24x24 world, stored at 4x like the other sheets), each
                   standing on the bottom centre of its frame:
                   0 him boiling red, 1 him swelling round, 2 a ball of steam hiding him, 3 the
                   poof, 4 the dumpling, 5 the dumpling breathing out steam (4 and 5 alternate),
                   6 (optional) the dumpling mid-hop, eyes wide, for the top of each hop on the
                   path (without it, frame 4 hops). The squash and stretch is applied in code.
                   Frames 0-3 play in turn across COOK_POOF (or DUMPLE_POOF); the steam clouds and
                   wisps are still drawn over them. In a pool each frame sinks DUMPLING_SINK px and
                   whatever falls below the waterline is hidden, so draw them whole. */
const dumplingImg = optionalImage('DUMPLING_IMG');
const DUMPLING_FRAME = 96;
const DUMPLING_SINK = 3; // in a pool, the bottom DUMPLING_SINK world px are under the water
const HOP_LIFT = 4; // world px at the top of a hop along the path
const DUMPLING_PALETTE = {
  W: '#fff6e6', // the dough
  w: '#ecdcc0', // its shaded underside
  p: '#d8c29c', // the pleats
  k: '#1a1020', // eyes and mouth
  r: '#ff9aa8', // blush
  m: '#6a3a1c', // his moustache
  g: '#2a2440', // his sunglasses
  G: '#8a8ab8', // their shine
};
const DUMPLING_TOP = [
  '..........W..........',
  '.........WpW.........',
  '.......WWpWpWW.......',
  '....WWgGgggggGgWW....',
  '...WWWgggWpWgggWWW...',
  '..WWWWpWWWpWWWpWWWW..',
  '.WWWWWWWWWWWWWWWWWWW.',
];
const DUMPLING_BOTTOM = [
  'WWWrrWWmmmWmmmWWrrWWW',
  'WWWrrWmmWWWWWmmWrrWWW',
  'wWWWWWWWWWkWWWWWWWWWw',
  'wwWWWWWWWWWWWWWWWWWww',
  '.wwwWWWWWWWWWWWWWwww.',
  '..wwwwwwwwwwwwwwwww..',
];
const DUMPLING = {
  // eyes shut in bliss (^ ^)
  happy: makeSprite(
    DUMPLING_TOP.concat(['.WWWWWkWWWWWWWkWWWWW.', '.WWWWkWkWWWWWkWkWWWW.'], DUMPLING_BOTTOM),
    DUMPLING_PALETTE,
  ),
  // just after the poof: dazed (- -)
  dazed: makeSprite(
    DUMPLING_TOP.concat(['.WWWWWWWWWWWWWWWWWWW.', '.WWWWkkkWWWWWkkkWWWW.'], DUMPLING_BOTTOM),
    DUMPLING_PALETTE,
  ),
  // in the air: eyes wide (o o)
  hop: makeSprite(
    DUMPLING_TOP.concat(['.WWWWWkWWWWWWWkWWWWW.', '.WWWWWkWWWWWWWkWWWWW.'], DUMPLING_BOTTOM),
    DUMPLING_PALETTE,
  ),
};
// Draws an image (all of it, or a frame of a strip) centred on centreX with its bottom at `bottom`,
// scaled about that point; in a pool only what is above the waterline shows.
function drawCookedImage(
  image: CanvasImageSource,
  frameX: number,
  frameWidth: number,
  frameHeight: number,
  cooking: Cooked,
  bottom: number,
  scaleX: number,
  scaleY: number,
): void {
  const width = (frameWidth / 4) * scaleX;
  const height = (frameHeight / 4) * scaleY;
  ctx.save();
  if (cooking.inPool) {
    ctx.beginPath();
    ctx.rect(0, 0, WORLD_WIDTH, cooking.y);
    ctx.clip();
  }
  const x = Math.round((cooking.x - width / 2) * 4) / 4;
  const y = Math.round((bottom - height) * 4) / 4;
  ctx.drawImage(image, frameX, 0, frameWidth, frameHeight, x, y, width, height);
  ctx.restore();
}
// Him before the poof: boiling red, shaking and swelling (progress 0..1).
function drawBoiling(cooking: Cooked, progress: number): void {
  const shake = Math.round(Math.sin(now * 45) * 0.6 * progress * 4) / 4;
  const swell = 1 + 0.18 * progress * progress;
  const redness = 0.25 + 0.55 * progress;
  const { x, y } = cooking;
  if (cooking.inPool) ripple(x, y, 9, false);
  if (ready(dumplingImg)) {
    const frame = Math.min(3, Math.floor(progress * 4));
    const bottom = y + (cooking.inPool ? DUMPLING_SINK : 2);
    const moved = { ...cooking, x: x + shake };
    drawCookedImage(
      dumplingImg,
      frame * DUMPLING_FRAME,
      DUMPLING_FRAME,
      DUMPLING_FRAME,
      moved,
      bottom,
      1,
      1,
    );
    return;
  }
  ctx.save();
  // swell about where he meets the water or the ground
  ctx.translate(x + shake, y);
  ctx.scale(swell, swell);
  ctx.translate(-x, -y);
  if (cooking.inPool) {
    if (loaded(headImg)) {
      ctx.drawImage(headImg, 5 * 64, 0, 64, 56, x - 8, y - 14, 16, 14);
      ctx.globalAlpha = redness;
      ctx.drawImage(frameTint(headImg, headTints, 5, 64, 56, '#ff3a2a'), x - 8, y - 14, 16, 14);
      ctx.globalAlpha = 1;
    } else {
      px('#ff5a4a', x - 5, y - 12, 10, 9);
      px('#7a4a20', x - 3, y - 6, 6, 1);
    }
  } else {
    shadow(x, y, 6, 1.8);
    if (loaded(walkImg)) {
      ctx.drawImage(walkImg, 4 * 72, 0, 72, 104, x - 9, y - 26, 18, 26);
      ctx.globalAlpha = redness;
      ctx.drawImage(frameTint(walkImg, walkTints, 4, 72, 104, '#ff3a2a'), x - 9, y - 26, 18, 26);
      ctx.globalAlpha = 1;
    } else {
      px('#ff5a4a', x - 5, y - 25, 10, 22);
    }
  }
  ctx.restore();
  if (cooking.inPool) {
    px('rgba(150,210,195,.55)', x - 7, y - 1, 14, 1);
    ripple(x, y, 9, true);
  }
}
// The dumpling, `since` seconds after the poof: it pops in with a wobble, then hops (on foot) or
// bobs (in a pool) now and then. Walking (`hopping`), it hops along with a squash and stretch.
function drawDumpling(cooking: Cooked, since: number, hopping: Walk | null = null): void {
  let scaleX = 1;
  let scaleY = 1;
  let lift = 0;
  let inAir = false;
  const air = hopHeight(hopping);
  if (hopping && !reduceMotion) {
    const grow = Math.min(1, 0.4 + since / 0.15);
    lift = Math.round(air * HOP_LIFT * 2) / 2;
    // squashed flat where it lands and takes off, stretched tall at the top
    scaleY = grow * (0.84 + 0.26 * air);
    scaleX = grow * (1.14 - 0.2 * air);
    inAir = air > 0.55;
  } else if (!reduceMotion) {
    const grow = Math.min(1, 0.4 + since / 0.15);
    const wobble = Math.sin(since * 16) * Math.exp(-since * 4.5) * 0.3;
    scaleX = grow * (1 - wobble * 0.6);
    scaleY = grow * (1 + wobble);
    const beat = (since + 0.6) % 1.5;
    if (since > 0.9 && beat < 0.36) {
      const hop = Math.sin((beat / 0.36) * Math.PI);
      lift = Math.round(hop * (cooking.inPool ? 1 : 3) * 2) / 2;
      // squash a touch as it lands and takes off
      scaleY *= 1 - 0.06 * (1 - hop);
      scaleX *= 1 + 0.06 * (1 - hop);
    }
  }
  const bottom = cooking.y + (cooking.inPool ? DUMPLING_SINK : 2) - lift;
  if (cooking.inPool) ripple(cooking.x, cooking.y, 12, false);
  else shadow(cooking.x, cooking.y, 9 - lift, 2);
  if (ready(dumplingImg)) {
    const hopFrame = inAir && dumplingImg.naturalWidth >= 7 * DUMPLING_FRAME;
    const frame = hopFrame ? 6 : 4 + (Math.floor(since / 0.5) % 2);
    drawCookedImage(
      dumplingImg,
      frame * DUMPLING_FRAME,
      DUMPLING_FRAME,
      DUMPLING_FRAME,
      cooking,
      bottom,
      scaleX,
      scaleY,
    );
  } else {
    const sprite = inAir
      ? DUMPLING.hop
      : since < 0.8 && !reduceMotion
        ? DUMPLING.dazed
        : DUMPLING.happy;
    // makeSprite adds a cell of ink all round: the fill's bottom row sits one cell above the canvas edge
    drawCookedImage(sprite, 0, sprite.width, sprite.height, cooking, bottom + 1, scaleX, scaleY);
  }
  if (cooking.inPool) ripple(cooking.x, cooking.y, 12, true);
}
// The dumpling as a picture for the results panel (a data URI), which covers the scene.
function dumplingPicture(): string {
  if (!ready(dumplingImg)) return DUMPLING.happy.toDataURL();
  const picture = document.createElement('canvas');
  picture.width = DUMPLING_FRAME;
  picture.height = DUMPLING_FRAME;
  context2d(picture).drawImage(
    dumplingImg,
    4 * DUMPLING_FRAME,
    0,
    DUMPLING_FRAME,
    DUMPLING_FRAME,
    0,
    0,
    DUMPLING_FRAME,
    DUMPLING_FRAME,
  );
  return picture.toDataURL();
}
function drawCooked(cooking: Cooked): void {
  const poof = cookPoof();
  if (cooking.time < poof) drawBoiling(cooking, cooking.time / poof);
  else drawDumpling(cooking, cooking.time - poof);
}
// Him as a dumpling in play, where he is now (time: dumpleTime).
function dumpledHim(): Cooked {
  const { x, y, onFoot } = himPosition();
  return { x, y, inPool: !onFoot, time: dumpleTime };
}
function drawDumpled(): void {
  const him = dumpledHim();
  const poof = dumplePoof();
  if (him.time < poof) {
    drawBoiling(him, him.time / poof);
    return;
  }
  drawDumpling(him, him.time - poof, walk);
  const { x, y } = him;
  if (towelTime > 0 && him.inPool) {
    // the cold towel folded over its twist
    const top = y - 13;
    px('#1a1020', x - 6, top - 1, 12, 5);
    px('#fff6e6', x - 5, top, 10, 3);
    px('#7fc8ff', x - 5, top + 1, 10, 1);
  }
  if (!walk && spot === 'deck' && drinkTime > 0) drawSprite(SPRITES.milk, x + 13, y);
}
// The little cloud as he pops back out of the dumpling (progress 0..1).
function drawUnpoof(progress: number): void {
  if (reduceMotion) return;
  const { x, y, onFoot } = himPosition();
  const middle = y - (onFoot ? 13 : 7);
  for (let index = 0; index < 6; index++) {
    const angle = (index / 6) * Math.PI * 2;
    const reach = 5 + progress * 9;
    steamPuff(
      x + Math.cos(angle) * reach,
      middle + Math.sin(angle) * reach * 0.6,
      3 - progress * 1.5,
      0.9 * (1 - progress),
    );
  }
  steamPuff(x, middle, 6 * (1 - progress), 0.9 * (1 - progress));
}
// A soft round puff of steam, alpha 0..1.
function steamPuff(x: number, y: number, radius: number, alpha: number): void {
  if (alpha <= 0 || radius <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  fillEllipse('#ffffff', Math.round(x * 2) / 2, Math.round(y * 2) / 2, radius, radius * 0.85);
  ctx.globalAlpha = 1;
}
// Over everything: the steam billowing up round him, the poof cloud, then the dumpling's wisps.
// `poof`: when the poof comes (COOK_POOF, or DUMPLE_POOF in play).
function drawCookedSteam(cooking: Cooked, poof: number): void {
  const { x, y, time } = cooking;
  const middle = y - (cooking.inPool ? 6 : 12);
  if (time < poof) {
    const progress = time / poof;
    // puffs rise from him faster and faster, then gather into a cloud that hides him
    const count = 10;
    for (let index = 0; index < count; index++) {
      const cycle = (time * (0.9 + progress * 1.6) + index / count) % 1;
      const side = index % 2 ? 1 : -1;
      const puffX = x + side * (2 + (index % 4) * 1.5) + Math.sin(time * 5 + index) * 2;
      const puffY = middle - cycle * 22;
      steamPuff(
        puffX,
        puffY,
        1.2 + cycle * 3 + progress * 1.5,
        (1 - cycle) * (0.35 + 0.5 * progress),
      );
    }
    const gather = Math.max(0, (progress - 0.55) / 0.45);
    for (let index = 0; index < 7; index++) {
      const angle = (index / 7) * Math.PI * 2 + time * 3;
      const reach = 7 * (1 - gather * 0.4);
      steamPuff(
        x + Math.cos(angle) * reach,
        middle + Math.sin(angle) * reach * 0.6,
        2 + gather * 4.5,
        gather * 0.95,
      );
    }
    steamPuff(x, middle, gather * 8, gather * 0.9);
    return;
  }
  const since = time - poof;
  if (!reduceMotion && since < 0.45) {
    // the poof: the cloud bursts outward and thins away
    const burst = since / 0.45;
    for (let index = 0; index < 8; index++) {
      const angle = (index / 8) * Math.PI * 2;
      const reach = 6 + burst * 14;
      steamPuff(
        x + Math.cos(angle) * reach,
        middle + Math.sin(angle) * reach * 0.6,
        4.5 - burst * 2,
        1 - burst,
      );
    }
    steamPuff(x, middle, 9 * (1 - burst), 1 - burst);
  }
  // wisps of steam curl up off the dumpling's top
  const top = cooking.y - (cooking.inPool ? 15 : 16) - hopHeight(cooked ? null : walk) * HOP_LIFT;
  for (let index = 0; index < 3; index++) {
    const cycle = reduceMotion ? 0.35 + index * 0.2 : (since * 0.7 + index / 3) % 1;
    const wispX = x + (index - 1) * 5 + Math.sin(cycle * 6 + index * 2) * 1.5;
    const wispY = top - cycle * 14;
    ctx.globalAlpha = Math.sin(cycle * Math.PI) * 0.8;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(wispX * 2) / 2, Math.round(wispY * 2) / 2, 1, 2.5);
    ctx.fillRect(
      Math.round((wispX + Math.sin(cycle * 6 + 1.5)) * 2) / 2,
      Math.round((wispY - 2.5) * 2) / 2,
      1,
      2,
    );
  }
  ctx.globalAlpha = 1;
}

/* ===== render: panel ===== */
/* The status panel under the scene. Top: his close-up, ZEN, the totonou pips, towels, the multiplier
   and the goal. Bottom: four big buttons, one per place, that walk him there (the heat and prune
   meters live on the thermometer beside him in the scene). */
/** One of the destination buttons along the bottom of the panel. */
interface PlaceButton {
  place: PlaceId;
  name: string;
  /** the second, smaller line */
  sub: string;
  colour: string;
  x: number;
}
const BUTTON_Y = 211;
const BUTTON_WIDTH = 36;
const BUTTON_HEIGHT = 25;
const PLACE_BUTTONS: readonly PlaceButton[] = [
  { place: 'hot', name: t('HOT'), sub: '44°', colour: '#ff8a3a', x: 2 },
  { place: 'warm', name: t('WARM'), sub: '40°', colour: '#ffd84a', x: 42 },
  { place: 'cold', name: t('COLD'), sub: '17°', colour: '#5aa8ff', x: 82 },
  { place: 'deck', name: t('DECK'), sub: t('REST'), colour: '#8fd14f', x: 122 },
];
// The button under world (x, y), if any.
function buttonAt(x: number, y: number): PlaceButton | undefined {
  if (y < BUTTON_Y - 1 || y > BUTTON_Y + BUTTON_HEIGHT + 2) return undefined;
  return PLACE_BUTTONS.find((button) => x >= button.x - 2 && x <= button.x + BUTTON_WIDTH + 2);
}
/** The totonou pips in the panel, one per cycle step. */
const PIPS = [
  { label: t('HOT'), colour: '#ff7a45', width: 30 },
  { label: t('COLD'), colour: '#4aa3ff', width: 38 },
  { label: t('REST'), colour: '#8fd14f', width: 38 },
];
const PANEL_LEFT = 41; // where the status rows start, right of the close-up
const TOWEL_ROW_Y = 199;
const ZEN_BAR_X = 62;
const ZEN_BAR_WIDTH = 95;

// portrait frames: relaxed, towel, bucket, pruny, sake, chilly, cold, frozen, hot, overheated
function portraitFrame(): number {
  if (state === 'title') return 0;
  if (sipTime > 0 || drinkTime > 0) return 4;
  if (rinseTime > 0) return 2;
  if (towelTime > 0) return 1;
  if (heat < FREEZING) return 7;
  if (heat > SCALDING) return 9;
  if (prune >= PRUNY_AT) return 3;
  if (glow() && heat < bandLo) return 0;
  if (heat < 30) return 6;
  if (heat < bandLo) return 5;
  if (heat > bandHi) return 8;
  if (happyTime > 0 || multiplier >= 3) return 2;
  return 0;
}
// The forecast chip's 9x9 icon for an event type.
function eventIcon(type: EventType, x: number, y: number): void {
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
function flatText(text: string, x: number, y: number, colour: string, size: number): void {
  ctx.font = `${String(size)}px "Press Start 2P",monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}
// Why a place can't be walked to right now, or null.
function blockedReason(placeId: PlaceId): string | null {
  if (placeId === 'deck') return null;
  if (busy(placeId)) return t('FULL');
  if (monkeyIn(placeId)) return t('MONKEY');
  return null;
}
function drawPlaceButton(button: PlaceButton): void {
  const { x, colour } = button;
  const y = BUTTON_Y;
  const playing = state === 'play';
  const here = playing && !walk && spot === button.place;
  const heading = playing && walk?.destination === button.place;
  const blocked = playing ? blockedReason(button.place) : null;
  const step = stepNow();
  const next =
    step !== null && step.place === button.place && !here && !heading && blocked === null;
  // the place the next totonou step wants glows round its edge
  if (next) {
    const pulse = reduceMotion ? 0.8 : 0.45 + 0.45 * Math.sin(now * 5);
    ctx.globalAlpha = pulse;
    px(colour, x - 2, y - 2, BUTTON_WIDTH + 4, BUTTON_HEIGHT + 4);
    ctx.globalAlpha = 1;
  }
  px('#000', x - 1, y - 1, BUTTON_WIDTH + 2, BUTTON_HEIGHT + 2);
  let face = '#241c40';
  let ink = colour;
  if (blocked !== null) {
    face = '#3a3356';
    ink = '#8a82a8';
  } else if (here) {
    face = colour;
    ink = '#1b1530';
  }
  px(face, x, y, BUTTON_WIDTH, BUTTON_HEIGHT);
  if (heading) {
    // on his way: the button fills in as he walks
    ctx.globalAlpha = reduceMotion ? 0.6 : 0.45 + 0.2 * Math.sin(now * 8);
    px(colour, x, y, BUTTON_WIDTH, BUTTON_HEIGHT);
    ctx.globalAlpha = 1;
    ink = '#fff6e6';
  }
  if (here) px('rgba(255,255,255,.55)', x, y, BUTTON_WIDTH, 1);
  else if (blocked === null) {
    px(colour, x, y, BUTTON_WIDTH, 1);
    px(colour, x, y + BUTTON_HEIGHT - 2, BUTTON_WIDTH, 2);
  }
  const centreX = x + BUTTON_WIDTH / 2;
  const shadowed = !here && !heading;
  if (shadowed) txt(button.name, centreX, y + 5, ink, 6, 'center');
  else flatText(button.name, centreX, y + 5, ink, 6);
  const sub = blocked ?? (next ? t('NEXT') : here ? t('HERE') : button.sub);
  const subColour =
    blocked !== null
      ? '#ff9aa8'
      : next
        ? reduceMotion || Math.floor(now * 2.5) % 2
          ? '#fff6e6'
          : colour
        : ink;
  flatText(sub, centreX, y + 14, subColour, 4);
  if (blocked !== null) {
    // a strike through a blocked place
    px('#ff7a8a', x + 3, y + BUTTON_HEIGHT - 4, BUTTON_WIDTH - 6, 1);
  }
}
function drawPanel(): void {
  px('#171030', 0, SCENE_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT - SCENE_HEIGHT);
  px('#fff6e6', 0, SCENE_HEIGHT, WORLD_WIDTH, 1);
  px('#000', 0, SCENE_HEIGHT + 1, WORLD_WIDTH, 1);
  // the close-up of him, small
  px('#fff6e6', 3, 175, 34, 34);
  if (loaded(portraitImg)) {
    ctx.imageSmoothingEnabled = true; // a 7x reduction reads better smoothed
    ctx.drawImage(portraitImg, portraitFrame() * 224, 0, 224, 224, 4, 176, 32, 32);
    ctx.imageSmoothingEnabled = false;
  } else {
    const frame = portraitFrame();
    const skin =
      frame >= 5 && frame <= 7
        ? '#c8b8f0'
        : frame >= 8
          ? '#ff9a8a'
          : frame === 3
            ? '#e8c0e0'
            : '#ffd2b0';
    px('#5a8aa0', 4, 176, 32, 32);
    px(skin, 12, 182, 16, 15);
    px('#f0d060', 11, 179, 18, 5);
    px('#7a4a20', 15, 193, 10, 1);
    px('#1a1020', 14, 187, 3, 1);
    px('#1a1020', 23, 187, 3, 1);
    px(skin, 8, 198, 24, 10);
    if (frame === 1) px('#fff6e6', 11, 177, 18, 4);
  }
  // ZEN, his "health"
  txt(t('ZEN'), PANEL_LEFT, 177, zen < 30 && Math.floor(now * 4) % 2 ? '#ff7a8a' : '#b0a8d0', 6);
  px('#000', ZEN_BAR_X - 1, 176, ZEN_BAR_WIDTH + 2, 8);
  px('#2a2244', ZEN_BAR_X, 177, ZEN_BAR_WIDTH, 6);
  const zenColour =
    zen < 25 ? (Math.floor(now * 4) % 2 ? '#ff4a5e' : '#a02536') : zen < 50 ? '#ffd84a' : '#8fd14f';
  px(zenColour, ZEN_BAR_X, 177, Math.round((ZEN_BAR_WIDTH * zen) / 100), 6);
  px('rgba(255,255,255,.35)', ZEN_BAR_X, 177, Math.round((ZEN_BAR_WIDTH * zen) / 100), 1);
  drawCyclePips();
  // cold towels (tap them, or him, to use one) and the multiplier
  for (let index = 0; index < MAX_TOWELS; index++) {
    const towelX = PANEL_LEFT + index * 11;
    const have = index < towels;
    px('#000', towelX - 1, TOWEL_ROW_Y - 1, 11, 9);
    px(have ? '#fff6e6' : '#3a3356', towelX, TOWEL_ROW_Y, 9, 7);
    px(have ? '#bfe8ff' : '#2a2244', towelX, TOWEL_ROW_Y + 3, 9, 1);
    if (have && towelTime > 0 && index === towels - 1) px('#bfe8ff', towelX, TOWEL_ROW_Y, 9, 7);
  }
  if (towelTime > 0)
    px('#bfe8ff', PANEL_LEFT, TOWEL_ROW_Y + 8, Math.round((31 * towelTime) / 6), 1);
  txt('x' + String(multiplier), 80, TOWEL_ROW_Y, multiplier > 1 ? '#ffd84a' : '#7a7096', 6);
  // the goal: five totonou (or, blinking, the towel hint)
  if (towelCue() && Math.floor(now * 3) % 2)
    txt(t('TAP HIM'), 157, TOWEL_ROW_Y, '#bfe8ff', 6, 'right');
  else
    for (let index = 0; index < GOAL; index++) {
      const goalX = 113 + index * 9;
      const got = index < totonouCount;
      px('#000', goalX, TOWEL_ROW_Y - 1, 8, 8);
      px(got ? '#ffd84a' : '#2a2244', goalX + 1, TOWEL_ROW_Y, 6, 6);
      if (got) px('#fff6e6', goalX + 2, TOWEL_ROW_Y + 1, 2, 2);
    }
  for (const button of PLACE_BUTTONS) drawPlaceButton(button);
}
// The totonou pips: HOT, COLD, REST. Done steps are solid; the current one fills while he dwells.
function drawCyclePips(): void {
  let x = PANEL_LEFT;
  const y = 187;
  for (const [index, pip] of PIPS.entries()) {
    const width = pip.width;
    const step = cycleStepAt(index);
    const done = cycleStep > index;
    const active = cycleStep === index && !walk && spot === step.place;
    px(done ? pip.colour : '#000', x, y, width, 9);
    if (!done) {
      px('#2a2244', x + 1, y + 1, width - 2, 7);
      if (active)
        px(
          pip.colour,
          x + 1,
          y + 1,
          Math.round((width - 2) * Math.min(1, cycleTime / step.need)),
          7,
        );
    }
    const labelColour = done ? '#1b1530' : cycleStep === index ? '#fff6e6' : '#7a7096';
    txt(pip.label, x + width / 2, y + 1.5, labelColour, 6, 'center');
    x += width + (index < 2 ? 4 : 0);
  }
}

/* ===== input ===== */
function himHit(x: number, y: number): boolean {
  if (walk || spot === 'deck') return false;
  const pool = PLACES[spot];
  return Math.abs(x - pool.x) <= (dumpled() ? 12 : 10) && y >= pool.y - 17 && y <= pool.y + 4;
}
/** Where a scene tap pulls toward each place: a centre and how far its pull reaches (x and y). */
const TAP_PULL: Record<PlaceId, readonly [x: number, y: number, reachX: number, reachY: number]> = {
  hot: [PLACES.hot.waterX, PLACES.hot.waterY, 30, 22],
  warm: [PLACES.warm.waterX, PLACES.warm.waterY, PLACES.warm.tapRadiusX, PLACES.warm.tapRadiusY],
  cold: [PLACES.cold.waterX, PLACES.cold.waterY, PLACES.cold.tapRadiusX, PLACES.cold.tapRadiusY],
  deck: [52, 58, 34, 22], // the wooden deck in front of the house
};
const PLACE_IDS: readonly PlaceId[] = ['hot', 'warm', 'cold', 'deck'];
// The place nearest a scene tap, each distance scaled by how far that place's pull reaches.
function nearestPlace(x: number, y: number): PlaceId {
  let nearest: PlaceId = 'deck';
  let nearestDistance = Infinity;
  for (const placeId of PLACE_IDS) {
    const [centreX, centreY, reachX, reachY] = TAP_PULL[placeId];
    const distance = Math.hypot((x - centreX) / reachX, (y - centreY) / reachY);
    if (distance < nearestDistance) {
      nearest = placeId;
      nearestDistance = distance;
    }
  }
  return nearest;
}
// A tap at world (x, y): the sake tray first, then the twists, him, the noren, the nearest place;
// in the panel, the place buttons and the towels.
function tap(x: number, y: number): void {
  if (state !== 'play') return;
  if (massage) {
    massageTap(massage, x, y);
    return;
  }
  if (tray && !tray.lost && !tray.taken && Math.hypot(x - tray.x, y - (tray.y - 4)) < 11) {
    tray.taken = true;
    const earned = 150 * multiplier;
    points += earned;
    zen = Math.min(100, zen + 10);
    heat = Math.min(100, heat + 12);
    sipTime = 2.2;
    pop(tray.x, tray.y - 16, t('+{n} KANPAI!', { n: earned }), '#ffd84a', 1.4);
    sfx.sake();
    sparkle(tray.x, tray.y - 6, 10);
    return;
  }
  if (y < SCENE_HEIGHT) {
    if (monkeyHit(x, y)) {
      shoo();
      return;
    }
    if (milkHit(x, y)) {
      useMilk();
      return;
    }
    if (bucketHit(x, y)) {
      useBucket();
      return;
    }
    if (himHit(x, y)) {
      useTowel();
      return;
    }
    if (norenHit(x, y) && tapNoren()) return;
    goTo(nearestPlace(x, y));
    return;
  }
  const button = buttonAt(x, y);
  if (button) goTo(button.place);
  else if (
    x >= PANEL_LEFT - 2 &&
    x <= PANEL_LEFT + 33 &&
    y >= TOWEL_ROW_Y - 3 &&
    y <= TOWEL_ROW_Y + 9
  )
    useTowel(); // the towel icons in the panel work too
}
stage.addEventListener('pointerdown', (event) => {
  const bounds = canvas.getBoundingClientRect();
  tap(
    ((event.clientX - bounds.left) / bounds.width) * WORLD_WIDTH,
    ((event.clientY - bounds.top) / bounds.height) * WORLD_HEIGHT,
  );
});
window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (massage) {
    if (key === 'm' || key === 'M') toggleMute();
    else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) nextMassagePanel(massage);
    } else if (key === 'Escape') finishMassage();
    return;
  }
  if (key === ' ' || key === 'Enter') {
    event.preventDefault();
    if (event.repeat) return;
    if (state === 'title' || (state === 'over' && overTime <= 0)) startGame();
    else useTowel();
  } else if (key === 'm' || key === 'M') toggleMute();
  else if (key === '1' || key === 'h' || key === 'H') goTo('hot');
  else if (key === '2' || key === 'w' || key === 'W') goTo('warm');
  else if (key === '3' || key === 'c' || key === 'C') goTo('cold');
  else if (key === '4' || key === 'd' || key === 'D') goTo('deck');
  else if (key === 't' || key === 'T') useTowel();
  else if (key === 'r' || key === 'R') useBucket();
  else if (key === 'g' || key === 'G') {
    if (milk) useMilk();
  } else if (key === 's' || key === 'S') {
    if (shooable()) shoo();
  }
});
const toggleMute = muteButton(byId('mute'));
onLevelPick(LEVELS, (level) => {
  curLevel = level;
  const index = LEVELS.indexOf(level);
  levelIndex = index === 1 ? 1 : index === 2 ? 2 : 0;
  startGame();
});
byId('levels').addEventListener('click', () => {
  state = 'title';
  cooked = null; // he is himself again behind the title
  dumpleTime = -1;
  elOver.hidden = true;
  elTitle.hidden = false;
});
byId('again').addEventListener('click', startGame);

/* ===== start ===== */
hud();
startLoop(update, draw);
