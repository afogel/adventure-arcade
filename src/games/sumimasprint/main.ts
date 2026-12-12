// Sumimasprint. Built into one inline script by tools/build-games.mjs.
//
// A top-down street runner: she walks up the pavement on her own, and the player steers her
// through the crowd to the station before the train leaves. People walking towards her bump
// her (a quick bow keeps half the combo); slow walkers ahead hold her up until she gets round
// them; brushing past someone without touching builds the combo multiplier. At each crossing
// the walk signal decides: wait at the kerb with everyone else, or dash across through the
// taxis (unless the police box is watching). Reaching a crossing just as it turns green is a
// GREEN WAVE. Coins, onigiri (a full dash) and clocks (+5 s) lie about; parked bikes, poles,
// roadworks and vending machines (stop at one for a drink and maybe a free one) are in the way.
//
// The Easter egg: sometimes a Chabad mobile is parked by a side alley. Walk into the rabbi and
// the game pauses for him to ask whether you lit candles. Lighting costs 4 s of clock and pays
// 500 points and 15 s of GLOW, which doubles every point.
//
// The street is a column of 160x37 strips cut from the stage's tile sheet, and she and the crowd
// are cut from their own sheets (see tools/build_sumimasprint.py). The taxis are Shibuya
// Scramble's.
//
// Every position "along" the street is measured in world pixels up from the start line.
//
// Sections, in order: config, state (the one mutable `game` object), sprites, sound, rendering
// (reads `game`, never changes the rules), and rules, input and menus.
import {
  TILES1_IMG,
  TILES2_IMG,
  TILES3_IMG,
  HER_IMG,
  HIM_IMG,
  CROWD_IMG,
  ATLAS_IMG,
  ATLAS,
  SCENE_HER1_IMG,
  SCENE_HER2_IMG,
  SCENE_HER3_IMG,
  SCENE_HER4_IMG,
  SCENE_HIM1_IMG,
  SCENE_HIM2_IMG,
  SCENE_HIM3_IMG,
  SCENE_HIM4_IMG,
  SCENE_TOGETHER_IMG,
} from './assets.js';
import { TAXI_IMG } from '../shibuya-scramble/assets.js';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, orDefault, pixelPainter, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import type { Level } from '../engine/arcade';
import { t } from './i18n';

/* ================= config ================= */

const WORLD_WIDTH = 160; // the world is 160x240 pixels...
const WORLD_HEIGHT = 240;
const SCALE = 4; // ...drawn at 4x, the canvas's real resolution

const STRIP_HEIGHT = 37; // one street strip, in world pixels
/** Strip kinds, in the order they're stacked in the tile image. */
const STRIP = {
  PLAIN: 0,
  TACTILE: 1,
  DRAIN: 2,
  CURB_DOWN: 3,
  ZEBRA: 4,
  CURB_UP: 5,
  ALLEY: 6,
  FINISH: 7,
  SCRAMBLE: 8, // Harajuku's finish is the scramble, two strips tall: this is its lower half
};

const LEFT = 38; // the walkable pavement between the shopfronts (feet x)
const RIGHT = 134;
const HER_Y = 196; // her feet on screen; the street scrolls past her

const WALK = 40; // px/s: her pace
const DASH = 66; // px/s while dashing
const STEER = 80; // px/s sideways
const STAMINA = 1.6; // seconds of dash when full
const STAMINA_BACK = 0.45; // seconds of dash regained per second

const BUMP_STUN = 0.45; // seconds she staggers after walking into someone
const BUMP_BACK = 7; // px knocked back
const BOW_WINDOW = 0.8; // seconds after a bump in which a bow keeps half the combo
const SAFE = 0.9; // seconds she can't be bumped again
const CAR_STUN = 1.1;
const PASS_NEAR = 13; // px apart (feet centres) for a pass to count
const PASS_CLOSE = 10; // ...and this close is a CLOSE pass, worth more
const COMBO_STEP = 4; // passes per step of the multiplier
const MULT_MAX = 5;

const GREEN = 7; // seconds of walk signal
const FLASH = 2.5; // seconds of flashing green at its end
const RED = 8;
const WAVE_WINDOW = 1.5; // seconds after the light turns green that count as a green wave

const TAXI_WIDTH = 44;
const TAXI_HEIGHT = 18;
const TAXI_SPEED = 72;

const STOP_TO_BUY = 0.5; // seconds held at a vending machine before the drink drops
const ATARI = 0.25; // chance the vending machine pays out a second drink...
const FREE_DASH = 4; // ...which is this many seconds of dash that costs no stamina
const CLOCK_BONUS = 5; // seconds a clock pickup adds
const CHABAD_CHANCE = 0.7; // that the Chabad mobile is out on this run
const CANDLE_COST = 4; // seconds of clock lighting candles takes
const GLOW = 15; // seconds of doubled points afterwards

const DRAFT_GAP = 16; // px behind a tour guide that counts as drafting her flag
const DRAFT_SPEED = 27; // px/s: the guide's pace, which drafting holds her to
const HELP_TIME = 1.2; // seconds spent pointing a lost tourist the right way
const DEED_BONUS = 200; // per good deed at the station...
const MENSCH = 3; // ...doubled with this many deeds or more

const POINTS = {
  candles: 500,
  help: 150,
  pass: 10,
  close: 25,
  bow: 20,
  wave: 200,
  coin: 25,
  timeLeft: 30, // per second left when she makes the train
};

/** The kinds of crowd wave a stage can send (see spawnWave). */
type WaveType =
  | 'towards'
  | 'ahead'
  | 'slow'
  | 'zombie'
  | 'kids'
  | 'guide'
  | 'lost'
  | 'tour'
  | 'pair'
  | 'late'
  | 'umbrella';

/**
 * Stages: n name, m score multiplier (read by the engine's level helpers), time to make the
 * train, the street from start (first) to finish (last) as strip kinds, crowd gap between waves.
 */
/*
 * Each stage also has: its tile image; `up` and `down`, where the road starts in each strip that
 * leads onto a road and ends in each that leads off one (px from the strip's bottom); `finish`,
 * how far into the last strip the finish line is; `waves`, how likely each kind of crowd wave is
 * (see spawnWave); `rain`; and which side of the street its side alleys (and so the Chabad
 * mobile) are on.
 */
interface Stage extends Level {
  time: number;
  /** Smallest and largest gap between crowd waves, in px. */
  gap: readonly [number, number];
  street: string;
  tiles: number;
  /** Strip kind -> px from that strip's bottom where the road starts. */
  up: Readonly<Partial<Record<number, number>>>;
  /** Strip kind -> px from that strip's bottom where the road ends. */
  down: Readonly<Partial<Record<number, number>>>;
  finish: number;
  /** How likely each wave type is, as weights. */
  waves: Readonly<Partial<Record<WaveType, number>>>;
  rain: boolean;
  alley: 'left' | 'right';
}

const LEVELS: readonly Stage[] = [
  {
    n: t('YANAKA'),
    m: 1,
    time: 60,
    gap: [16, 30],
    street: '0010206010 5443 020016002010 54443 01060200 0010 7',
    tiles: 0,
    up: { 5: 21 },
    down: { 3: 18 },
    finish: 20,
    waves: {
      towards: 5,
      ahead: 4,
      slow: 3,
      zombie: 2,
      kids: 3,
      guide: 1,
      lost: 1,
      tour: 1,
      pair: 2,
    },
    rain: false,
    alley: 'left',
  },
  {
    // Harajuku in the afternoon: tour groups, schoolkids, and the scramble at the end
    n: t('HARAJUKU'),
    m: 1.5,
    time: 65,
    gap: [13, 26],
    street: '0010260100 5443 0201600201 54443 0102600201 0 0 87',
    tiles: 1,
    up: { 5: 21, 8: 17 },
    down: { 3: 18, 7: 20 },
    finish: 26,
    waves: {
      towards: 4,
      ahead: 3,
      slow: 2,
      zombie: 3,
      kids: 4,
      guide: 2,
      lost: 2,
      tour: 4,
      pair: 1,
    },
    rain: false,
    alley: 'left',
  },
  {
    // Shinjuku at rush hour, in the rain: umbrellas everywhere, salarymen running for trains
    n: t('SHINJUKU'),
    m: 2,
    time: 70,
    gap: [12, 24],
    street: '0010206010 5443 0201060102 544443 0106020100 5443 0201600 7',
    tiles: 2,
    up: { 5: 21 },
    down: { 3: 19 },
    finish: 20,
    waves: {
      towards: 5,
      ahead: 3,
      slow: 1,
      zombie: 2,
      kids: 1,
      guide: 1,
      lost: 1,
      tour: 1,
      pair: 4,
      late: 3,
      umbrella: 5,
    },
    rain: true,
    alley: 'right',
  },
];

const BEST_KEY = 'sumimasprint.best';

/** Throws if something the page must have is missing; otherwise hands it back. */
function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Sumimasprint: missing ${what}`);
  return value;
}

/** One road to cross: where it starts and ends along the street, and its lights and taxis. */
interface Crossing {
  from: number;
  to: number;
  /** Seconds the light's cycle is shifted by, so the lights aren't all in step. */
  offset: number;
  /** Seconds until the next taxi. */
  untilCar: number;
  /** How long the light had been green last frame (99 when it wasn't); unset before the first. */
  lastSince: number | undefined;
  /** The police box watches this one: no jaywalking. */
  koban: boolean;
}

interface Street {
  /** Strip kinds, bottom first. */
  kinds: number[];
  crossings: Crossing[];
  length: number;
  /** Where along the street the finish line is. */
  finish: number;
}

/** The stage's street as strip kinds, bottom first, with each crossing's road found. */
function layout(stageDef: Stage): Street {
  const kinds = stageDef.street
    .replace(/\s/gu, '')
    .split('')
    .map(function (character) {
      return Number(character);
    });
  const crossings: Crossing[] = [];
  kinds.forEach(function (kind, stripIndex) {
    const roadStart = stageDef.up[kind];
    if (roadStart === undefined) return;
    // the road runs on to the first strip that leads off it
    let endStrip = stripIndex + 1;
    while (endStrip < kinds.length && downOffset(stageDef, kinds[endStrip]) === undefined)
      endStrip++;
    crossings.push({
      from: stripIndex * STRIP_HEIGHT + roadStart,
      to: endStrip * STRIP_HEIGHT + (downOffset(stageDef, kinds[endStrip]) ?? NaN),
      offset: crossings.length * 5.5, // so the lights aren't all in step
      untilCar: 0,
      lastSince: undefined,
      koban: false,
    });
  });
  const finishStrip = kinds.length - 1;
  return {
    kinds,
    crossings,
    length: kinds.length * STRIP_HEIGHT,
    finish: finishStrip * STRIP_HEIGHT + stageDef.finish,
  };
}

/** Where the road ends in a strip of this kind, if it's one that leads off a road. */
function downOffset(stageDef: Stage, kind: number | undefined): number | undefined {
  return kind === undefined ? undefined : stageDef.down[kind];
}

/* ================= state ================= */

type Screen = 'title' | 'play' | 'over';
type Runner = 'her' | 'him';
type ItemType = 'coin' | 'onigiri' | 'clock' | 'card';
type PropType = 'pole1' | 'pole2' | 'vending' | 'bikes' | 'works' | 'koban' | 'van';
type ScenePhase =
  'arrive' | 'ask' | 'light' | 'cheer' | 'together' | 'shabbos' | 'card' | 'bless' | 'sad';
type Choice = 'light' | 'pass';

/*
 * A pedestrian: along and x of the feet, speed forward (positive walks up the street with her,
 * negative walks towards her), kind (the sprite), wide (how much pavement they take),
 * zigzag (a phone-zombie's drift), held (waiting at a red light), passed (already counted).
 */
interface Pedestrian {
  along: number;
  x: number;
  speed: number;
  kind: number;
  wide: number;
  zigzag: number;
  held: boolean;
  passed: boolean;
  touched: boolean;
  /** Seconds left of looking bumped. */
  bumped: number;
  /** Where in their walk cycle they start. */
  phase: number;
  /** A lost tourist with a map, waiting to be helped. */
  lost: boolean;
  /** A tour guide walking her way, whose flag she can draft. */
  guide: boolean;
}

interface Car {
  along: number;
  x: number;
  speed: number;
  /** Which of the three taxis. */
  kind: number;
}

/** A pickup lying in the street. */
interface Item {
  along: number;
  x: number;
  type: ItemType;
  taken?: boolean;
}

/** A thing on the pavement. Props stand still (speed 0), so walkers' hold-up rules cover them. */
interface Prop {
  along: number;
  x: number;
  type: PropType;
  wide: number;
  speed: number;
  flip?: boolean;
  /** Seconds she has been held at this vending machine. */
  hold?: number;
  /** This vending machine has sold its drink. */
  used?: boolean;
}

/** The Chabad mobile, when it's out. */
interface Chabad {
  along: number;
  rabbi: { along: number; x: number };
  met: 'lit' | 'passed' | null;
}

/** The candle-lighting cutscene while it plays. */
interface Scene {
  phase: ScenePhase;
  /** Seconds into this phase. */
  elapsed: number;
  /** Seconds since the cutscene began. */
  total: number;
  points: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number | undefined;
}

interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  color: string;
}

interface Game {
  screen: Screen;
  time: number;
  clock: number;
  timeLeft: number;
  score: number;
  combo: number;
  bestCombo: number;
  passes: number;
  bumps: number;
  bows: number;
  waves: number;
  coins: number;
  won: boolean;
  x: number;
  along: number;
  distance: number;
  stamina: number;
  dashing: boolean;
  stunned: number;
  safe: number;
  bowWindow: number;
  savedCombo: number;
  bowPose: number;
  waiting: boolean;
  waitedAt: number;
  wavedAt: number;
  steps: number;
  peds: Pedestrian[];
  cars: Car[];
  items: Item[];
  props: Prop[];
  chabad: Chabad | null;
  scene: Scene | null;
  glow: number;
  freeDash: number;
  candles: number;
  drinks: number;
  whistles: number;
  deeds: number;
  helping: number;
  drafting: boolean;
  card: boolean;
  spawnAlong: number;
  popups: Popup[];
  particles: Particle[];
  shake: number;
  overDelay: number;
}

let level: Stage = need(LEVELS[0], 'first stage');
let street = layout(level);

const game: Game = {
  screen: 'title',
  time: 0, // seconds since load: drives every blink and animation
  clock: 0, // seconds into this run
  timeLeft: 0, // until the train leaves
  score: 0,
  combo: 0,
  bestCombo: 0,
  passes: 0,
  bumps: 0,
  bows: 0,
  waves: 0,
  coins: 0,
  won: false,

  x: 86, // her feet
  along: 0, // how far up the street she is
  distance: 0, // how far she has walked this run
  stamina: STAMINA,
  dashing: false,
  stunned: 0,
  safe: 0,
  bowWindow: 0, // seconds left to bow after a bump
  savedCombo: 0, // half the combo a bow brings back
  bowPose: 0,
  waiting: false, // held at a red light
  waitedAt: -1, // the crossing she last waited at
  wavedAt: -1, // the crossing she last got a green wave at
  steps: 0, // for the step sound

  peds: [],
  cars: [],
  items: [], // pickups lying in the street
  props: [], // things on the pavement
  chabad: null, // the Chabad mobile, when it's out
  scene: null, // the candle-lighting cutscene while it plays
  glow: 0, // seconds left of doubled points
  freeDash: 0, // seconds left of dash that costs no stamina
  candles: 0, // 1 once she has lit candles this run
  drinks: 0,
  whistles: 0,
  deeds: 0, // good deeds: lost tourists helped, candles lit
  helping: 0, // seconds left pointing a tourist the right way
  drafting: false, // right behind a tour guide's flag: the crowd parts
  card: false, // carrying the transit card: the gates at the station double the time bonus
  spawnAlong: 0, // the next crowd wave appears here
  popups: [],
  particles: [],
  shake: 0,
  overDelay: 0,
};

type HeldKey = 'left' | 'right' | 'up';

/** The steering finger: where it is, where it went down, and whether it has dragged up to dash. */
interface Pointer {
  x: number;
  startY: number;
  start: number;
  dash: boolean;
  id: number;
}

/** Input, kept apart from the rules: held keys and the steering finger. */
const input: Record<HeldKey, boolean> & { pointer: Pointer | null } = {
  left: false,
  right: false,
  up: false,
  pointer: null,
};

/* ================= sprites ================= */

type FourPanels = readonly [HTMLImageElement, HTMLImageElement, HTMLImageElement, HTMLImageElement];

const tileImgs = [img(TILES1_IMG), img(TILES2_IMG), img(TILES3_IMG)];
/* The cutscene's four panels for each runner: the wide shot, passing the candle, the wick
   catching, and the two of them behind the lit menorah. */
const sceneImgs: Record<Runner, FourPanels> = {
  her: [img(SCENE_HER1_IMG), img(SCENE_HER2_IMG), img(SCENE_HER3_IMG), img(SCENE_HER4_IMG)],
  him: [img(SCENE_HIM1_IMG), img(SCENE_HIM2_IMG), img(SCENE_HIM3_IMG), img(SCENE_HIM4_IMG)],
};
const togetherImg = img(SCENE_TOGETHER_IMG);
/* HER_IMG: her from behind, 20x28 frames: running x4, standing, tapping her foot x2, stumbling,
   dashing, bowing. */
const herImg = img(HER_IMG);
/* HIM_IMG: him from behind, in the same ten slots (his back view from the walk sheet, until his
   own running sheet is drawn). */
const himImg = img(HIM_IMG);
/** Who's running: picked on the title card, kept on this device. */
const RUNNER_KEY = 'sumimasprint.runner';
let runner: Runner = 'her';
try {
  if (localStorage.getItem(RUNNER_KEY) === 'him') runner = 'him';
} catch {
  /* private mode: she runs */
}
function runnerImg(): HTMLImageElement {
  return runner === 'him' ? himImg : herImg;
}
const HER_WIDTH = 20;
const HER_HEIGHT = 28;
const HER_FRAME = { run: 0, stand: 4, tap: 5, stumble: 7, dash: 8, bow: 9 };
/* CROWD_IMG: twelve kinds of walker, six 24x24 frames each: walking away x2, walking towards x2,
   standing (each their own idle: the watch, the phone, the map...), bumped. */
const crowdImg = img(CROWD_IMG);
const PED_WIDTH = 24;
const PED_HEIGHT = 24;
/** Walker kinds, in the order they're stacked in the crowd sheet. */
const WALKER = {
  SALARYMAN: 0,
  OFFICE: 1,
  GRANDMA: 2,
  ZOMBIE: 3, // the teen on his phone
  SCHOOLGIRL: 4,
  SCHOOLBOY: 5,
  TOURIST: 6,
  GUIDE: 7,
  UMBRELLA: 8,
  STROLLER: 9,
  LATE: 10, // running for his train
  OLDMAN: 11,
};
const PED_FRAMES = 6;
/* ATLAS_IMG: icons, street props and the Chabad mobile; ATLAS says where each is (4x pixels):
   [x, y, width, height] in the sheet. */
const atlasImg = img(ATLAS_IMG);
const atlas: Readonly<Record<string, readonly number[]>> = ATLAS;

/** Draws atlas sprite `name` at world size with its bottom centre at (x, y). */
function drawSprite(
  name: string,
  x: number,
  y: number,
  flip: boolean,
  alpha?: number,
  scale?: number,
): void {
  const cell = atlas[name];
  if (cell === undefined || !ready(atlasImg)) return;
  const [sourceX = 0, sourceY = 0, sourceWidth = 0, sourceHeight = 0] = cell;
  const width = (sourceWidth / SCALE) * orDefault(scale, 1),
    height = (sourceHeight / SCALE) * orDefault(scale, 1);
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(
    atlasImg,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    -width / 2,
    -height,
    width,
    height,
  );
  ctx.restore();
}

/* TAXI_IMG: three 44x18 taxis facing right. */
const taxiImg = img(TAXI_IMG);

/** True once an image has loaded and can be drawn. */
function ready(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth !== 0;
}

/**
 * Draws frame `frame` of a strip of `frameWidth`x`frameHeight` frames (world size) with its feet
 * at (x, y), optionally drawn at `drawWidth`x`drawHeight` instead.
 */
function drawFrame(
  image: HTMLImageElement,
  frame: number,
  frameWidth: number,
  frameHeight: number,
  x: number,
  y: number,
  flip: boolean,
  drawWidth?: number,
  drawHeight?: number,
): void {
  if (!ready(image)) return;
  const outWidth = orDefault(drawWidth, frameWidth),
    outHeight = orDefault(drawHeight, frameHeight);
  ctx.save();
  ctx.translate(Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(
    image,
    frame * frameWidth * SCALE,
    0,
    frameWidth * SCALE,
    frameHeight * SCALE,
    -outWidth / 2,
    -outHeight,
    outWidth,
    outHeight,
  );
  ctx.restore();
}

/* ================= sound ================= */

const sfx = {
  step(stepIndex: number): void {
    beep(stepIndex % 2 !== 0 ? 300 : 260, 0.03, 'triangle', 0.025);
  },
  bump(): void {
    beep(160, 0.18, 'sawtooth', 0.08, -80);
    beep(110, 0.2, 'square', 0.05, -40, 0.04);
  },
  bow(): void {
    [880, 660].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'triangle', 0.06, 0, index * 0.08);
    });
  },
  pass(mult: number): void {
    beep(700 + mult * 120, 0.05, 'square', 0.04);
  },
  close(mult: number): void {
    beep(900 + mult * 120, 0.05, 'square', 0.05);
    beep(1350 + mult * 120, 0.06, 'square', 0.04, 0, 0.05);
  },
  coin(): void {
    beep(1320, 0.05, 'square', 0.05);
    beep(1760, 0.08, 'square', 0.05, 0, 0.05);
  },
  honk(): void {
    beep(330, 0.25, 'sawtooth', 0.08);
    beep(415, 0.25, 'sawtooth', 0.06);
  },
  wave(): void {
    [784, 988, 1175, 1568].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'square', 0.06, 0, index * 0.06);
    });
  },
  /** The crossing's "walk" chirp, as Japanese signals play it. */
  chirp(): void {
    beep(2200, 0.05, 'sine', 0.03, -400);
    beep(2200, 0.05, 'sine', 0.03, -400, 0.12);
  },
  tick(): void {
    beep(1200, 0.04, 'square', 0.04);
  },
  pickup(): void {
    [988, 1319, 1568].forEach(function (frequency, index) {
      beep(frequency, 0.06, 'square', 0.05, 0, index * 0.05);
    });
  },
  clunk(): void {
    beep(140, 0.08, 'square', 0.07, -40);
    beep(90, 0.1, 'square', 0.06, -20, 0.08);
  },
  atari(): void {
    [1047, 1319, 1568, 2093, 1568, 2093].forEach(function (frequency, index) {
      beep(frequency, 0.07, 'square', 0.05, 0, index * 0.07);
    });
  },
  whistle(): void {
    beep(2600, 0.12, 'sine', 0.06, 200);
    beep(2600, 0.3, 'sine', 0.06, -150, 0.16);
  },
  /** A little hora for the candles. */
  candles(): void {
    [587, 659, 698, 880, 698, 659, 587, 880].forEach(function (frequency, index) {
      beep(frequency, 0.11, 'triangle', 0.06, 0, index * 0.13);
    });
  },
  shrug(): void {
    beep(392, 0.12, 'triangle', 0.05, -60);
    beep(330, 0.16, 'triangle', 0.05, -60, 0.14);
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047].forEach(function (frequency, index) {
      beep(frequency, 0.14, 'square', 0.07, 0, index * 0.12);
    });
  },
  lose(): void {
    [392, 330, 262, 196].forEach(function (frequency, index) {
      beep(frequency, 0.2, 'square', 0.06, 0, index * 0.18);
    });
  },
};

/* ================= rendering ================= */

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error('Sumimasprint: #game is not a canvas');
const canvas = canvasElement;
const ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
const paintRect = pixelPainter(ctx);
const paintText = textPainter(ctx);

/** How far up the street the bottom of the screen is. */
function camera(): number {
  return clamp(game.along - (WORLD_HEIGHT - HER_Y), 0, Math.max(0, street.length - WORLD_HEIGHT));
}

/** Screen y of a point `along` up the street. */
function screenY(along: number): number {
  return WORLD_HEIGHT - (along - camera());
}

/** Flips between off and on `rate` times a second. */
function blink(rate: number): boolean {
  return Math.floor(game.time * rate) % 2 !== 0;
}

interface Light {
  state: 'green' | 'flash' | 'red';
  /** Seconds left of this state. */
  left: number;
  /** Seconds since this state began. */
  since: number;
}

/** The walk signal of a crossing: 'green', 'flash' or 'red', and seconds left of it. */
function lightOf(crossing: Crossing): Light {
  const cycleTime = (game.clock + crossing.offset) % (GREEN + RED);
  if (cycleTime < GREEN - FLASH)
    return { state: 'green', left: GREEN - cycleTime, since: cycleTime };
  if (cycleTime < GREEN) return { state: 'flash', left: GREEN - cycleTime, since: cycleTime };
  return { state: 'red', left: GREEN + RED - cycleTime, since: cycleTime - GREEN };
}

function drawStreet(): void {
  const tiles = tileImgs[level.tiles];
  if (tiles === undefined || !ready(tiles)) {
    paintRect('#55525e', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    return;
  }
  const cameraAlong = camera();
  const firstStrip = Math.max(0, Math.floor(cameraAlong / STRIP_HEIGHT));
  const lastStrip = Math.min(
    street.kinds.length - 1,
    Math.floor((cameraAlong + WORLD_HEIGHT) / STRIP_HEIGHT),
  );
  for (let stripIndex = firstStrip; stripIndex <= lastStrip; stripIndex++) {
    const y = Math.round(screenY((stripIndex + 1) * STRIP_HEIGHT) * SCALE) / SCALE;
    const kind = street.kinds[stripIndex];
    if (kind === undefined) continue;
    // a hair of overlap hides the seam between strips
    ctx.drawImage(
      tiles,
      0,
      kind * STRIP_HEIGHT * SCALE,
      WORLD_WIDTH * SCALE,
      STRIP_HEIGHT * SCALE,
      0,
      y,
      WORLD_WIDTH,
      STRIP_HEIGHT + 0.25,
    );
  }
}

/** A walk signal on a pole beside the kerb at street position `along`, facing her. */
function drawSignal(along: number, light: Light): void {
  const y = screenY(along);
  if (y < -10 || y > WORLD_HEIGHT + 40) return;
  // flashing green alternates between the plain green figure and the one with the flash rays
  let name = light.state === 'red' ? 'signal_red' : 'signal_green';
  if (light.state === 'flash' && blink(4)) name = 'signal_flash';
  drawSprite(name, 144, y, false);
}

/** Something drawn in depth order with the people: who or what it is, and its feet's screen y. */
type Drawable =
  | { y: number; what: 'ped'; ped: Pedestrian }
  | { y: number; what: 'her' }
  | { y: number; what: 'prop'; prop: Prop }
  | { y: number; what: 'rabbi'; chabad: Chabad };

/** Every pedestrian and her, nearest last, so feet further down the screen draw on top. */
function drawPeople(): void {
  const list: Drawable[] = game.peds.map(function (ped): Drawable {
    return { y: screenY(ped.along), what: 'ped', ped };
  });
  list.push({ y: screenY(game.along), what: 'her' });
  for (const prop of game.props) list.push({ y: screenY(prop.along), what: 'prop', prop });
  if (game.chabad)
    list.push({ y: screenY(game.chabad.rabbi.along), what: 'rabbi', chabad: game.chabad });
  list.sort(function (left, right) {
    return left.y - right.y;
  });
  for (const entry of list) {
    if (entry.y < -10 || entry.y > WORLD_HEIGHT + 30) continue;
    switch (entry.what) {
      case 'her':
        drawHer(entry.y);
        break;
      case 'prop':
        drawProp(entry.prop, entry.y);
        break;
      case 'rabbi':
        drawRabbi(entry.chabad, entry.y);
        break;
      case 'ped':
        drawPed(entry.ped, entry.y);
        break;
    }
  }
}

function drawProp(prop: Prop, y: number): void {
  drawSprite(prop.type, prop.x, y + 1, prop.flip === true);
  const hold = prop.hold ?? 0;
  if (prop.type === 'vending' && hold > 0) {
    // the progress bar while she buys a drink
    const share = hold / STOP_TO_BUY;
    paintRect('rgba(13,10,26,.7)', prop.x - 8, y - 34, 16, 3);
    paintRect('#5aff8a', prop.x - 7, y - 33, 14 * share, 1);
  }
}

function drawRabbi(chabad: Chabad, y: number): void {
  // waving her over, then asking; shrugging or cheering once she's met him
  let name = Math.floor(game.time * 1.5) % 2 !== 0 ? 'rabbi_wave' : 'rabbi_ask';
  if (chabad.met === 'lit') name = 'rabbi_cheer';
  else if (chabad.met === 'passed') name = 'rabbi_sad';
  drawSprite(name, chabad.rabbi.x, y + 1, false);
  if (chabad.met === null && blink(2))
    paintText('?', chabad.rabbi.x + 7, y - 27, '#ffd84a', 6, 'center');
}

/** Up half a pixel at the middle of each step, `steps` counting steps: the bounce of a walk. */
function stepBob(steps: number): number {
  return Math.sin((steps % 1) * Math.PI) * 0.5;
}

function drawPed(ped: Pedestrian, y: number): void {
  const moving = ped.speed !== 0 && !ped.held;
  const pace = Math.abs(ped.speed) < 10 ? 3 : Math.abs(ped.speed) > 30 ? 8 : 5;
  const step = Math.floor(game.time * pace + ped.phase) % 2;
  let frame = ped.speed < 0 ? 2 + step : step;
  if (!moving) frame = 4; // standing: waiting at a light, or lost
  if (ped.bumped > 0) frame = 5;
  // a two-frame walk reads as a walk with a little bounce on each step
  const bob = moving && ped.bumped <= 0 ? stepBob(game.time * pace + ped.phase) : 0;
  drawFrame(
    crowdImg,
    ped.kind * PED_FRAMES + frame,
    PED_WIDTH,
    PED_HEIGHT,
    ped.x,
    y + 1 - bob,
    false,
  );
  if (ped.lost) {
    // a lost tourist's question, in a little bubble
    paintRect('#fff6e6', ped.x + 3, y - PED_HEIGHT - 6, 7, 7);
    paintText('?', ped.x + 6.5, y - PED_HEIGHT - 5, '#1b1530', 5, 'center');
  }
}

function drawHer(y: number): void {
  let x = game.x;
  if (game.stunned > 0) x += Math.sin(game.time * 60) * 1.2;
  let frame = HER_FRAME.stand;
  if (game.bowPose > 0) frame = HER_FRAME.bow;
  else if (game.stunned > 0) frame = HER_FRAME.stumble;
  else if (game.screen === 'over') frame = HER_FRAME.stand;
  else if (game.waiting) frame = HER_FRAME.tap + (Math.floor(game.time * 3) % 2);
  else if (game.dashing)
    frame = Math.floor(game.time * 10) % 2 !== 0 ? HER_FRAME.dash : HER_FRAME.run + 1;
  // (the sheet's third and fourth running frames turn her side on, so the run is the first two)
  else if (game.screen === 'play') frame = HER_FRAME.run + (Math.floor(game.time * 8) % 2);
  let bob = 0;
  if (frame === HER_FRAME.run || frame === HER_FRAME.run + 1) bob = stepBob(game.time * 8);
  if (game.glow > 0) {
    // a warm glow round her while lit candles double her points
    ctx.fillStyle = `rgba(255,200,80,${String(0.18 + 0.08 * Math.sin(game.time * 6))})`;
    ctx.beginPath();
    ctx.ellipse(x, y - 12, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawFrame(runnerImg(), frame, HER_WIDTH, HER_HEIGHT, x, y + 1 - bob, false);
  if (game.drafting) paintText(t('DRAFT'), x, y - HER_HEIGHT - 2, '#4aa3ff', 5, 'center');
  if (game.card) drawSprite('card', x + 9, y - HER_HEIGHT + 6, false);
  if (game.bowWindow > 0 && blink(6))
    paintText(t('BOW!'), x, y - HER_HEIGHT - 9, '#ffd84a', 6, 'center');
}

function drawCars(): void {
  for (const car of game.cars) {
    const y = screenY(car.along);
    if (y < -10 || y > WORLD_HEIGHT + 20) continue;
    drawFrame(
      taxiImg,
      car.kind,
      TAXI_WIDTH,
      TAXI_HEIGHT,
      car.x,
      y + TAXI_HEIGHT / 2,
      car.speed < 0,
    );
  }
}

function drawItems(): void {
  for (const item of game.items) {
    const y = screenY(item.along);
    if (y < -6 || y > WORLD_HEIGHT + 14) continue;
    // (the icons have their own shadows)
    const bob = Math.sin(game.time * 4 + item.along) * 0.7;
    drawSprite(item.type, item.x, y + bob, false);
  }
}

function drawPopups(): void {
  for (const popup of game.popups)
    paintText(popup.text, popup.x, popup.y, popup.color, orDefault(popup.size, 6), 'center');
  for (const particle of game.particles)
    paintRect(particle.color, particle.x, particle.y, 1.5, 1.5);
}

function drawHud(): void {
  // the train clock
  const seconds = Math.max(0, Math.ceil(game.timeLeft));
  const clockText = `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
  const low = seconds <= 10;
  // (under the score, which the page draws in the top left corner)
  paintRect('rgba(13,10,26,.7)', 2, 15, 60, 10);
  paintText(
    t('TRAIN {clock}', { clock: clockText }),
    4,
    17,
    low && blink(4) ? '#ff4a4a' : '#fff6e6',
    6,
  );
  // the combo multiplier
  const mult = multiplier();
  if (mult > 1) drawSprite(`x${String(mult)}`, 10, 41, false);
  if (game.combo > 0)
    paintText(
      t('COMBO {n}', { n: game.combo }),
      mult > 1 ? 18 : 4,
      30,
      mult >= 3 ? '#ffd84a' : '#8fd14f',
      5,
    );
  if (game.glow > 0)
    paintText(
      t('GLOW x2 {n}', { n: Math.ceil(game.glow) }),
      4,
      mult > 1 ? 45 : 38,
      blink(3) ? '#ffd84a' : '#ffb84a',
      5,
    );
  if (game.freeDash > 0) paintText(t('FREE DASH!'), 4, WORLD_HEIGHT - 18, '#5aff8a', 5);
  // dash stamina
  paintRect('rgba(13,10,26,.7)', 3, WORLD_HEIGHT - 8, 34, 5);
  const full = game.freeDash > 0 ? 1 : game.stamina / STAMINA;
  paintRect(
    game.freeDash > 0 ? '#5aff8a' : game.dashing ? '#ffd84a' : '#4aa3ff',
    4,
    WORLD_HEIGHT - 7,
    32 * full,
    3,
  );
  paintText(t('DASH'), 40, WORLD_HEIGHT - 9, '#fff6e6', 5);
  // how far to the station
  const share = clamp(game.along / street.finish, 0, 1);
  paintRect('rgba(13,10,26,.7)', WORLD_WIDTH - 6, 30, 4, 150);
  paintRect('#ff7a8a', WORLD_WIDTH - 5, 31 + 148 * (1 - share), 2, 148 * share);
  paintRect('#ffd84a', WORLD_WIDTH - 7, 27, 6, 3);
  // the next light, while she's waiting at it
  const crossing = nextCrossing();
  if (crossing !== undefined && game.waiting) {
    const light = lightOf(crossing);
    paintText(t('WAIT {n}', { n: Math.ceil(light.left) }), 80, 34, '#ff4a4a', 6, 'center');
    paintText('or DASH', 80, 43, '#ffd84a', 5, 'center');
  }
}

function draw(): void {
  ctx.save();
  if (game.shake > 0)
    ctx.translate(Math.round((Math.random() - 0.5) * 3), Math.round((Math.random() - 0.5) * 3));
  drawStreet();
  for (const crossing of street.crossings) {
    const light = lightOf(crossing);
    drawSignal(crossing.from - 2, light);
    drawSignal(crossing.to + 6, light);
  }
  drawItems();
  drawPeople();
  drawCars();
  if (level.rain) drawRain();
  drawPopups();
  ctx.restore();
  if (game.screen === 'play') drawHud();
  if (game.scene) drawScene();
}

/** Shinjuku's rain: thin streaks slanting across, the same few dozen falling on a loop. */
function drawRain(): void {
  ctx.fillStyle = 'rgba(180,200,255,.35)';
  for (let streak = 0; streak < 46; streak++) {
    const x = ((streak * 37 + game.time * 40) % (WORLD_WIDTH + 20)) - 10;
    const y = ((streak * 53 + game.time * 260) % (WORLD_HEIGHT + 20)) - 10;
    ctx.fillRect(x, y, 0.5, 5);
  }
}

/* ---------- the candle-lighting cutscene ---------- */

/*
 * Staged like a film, between letterbox bars, from Ariel's cutscene panels: ARRIVE (the wide shot,
 * panning from the van to the runner), ASK (the two close-ups over it, and his question), then
 * LIGHT in three shots (the rabbi passing the lit shamash across, the wick catching, then the
 * menorah drawn in code lighting candle by candle) and CHEER (the two of them behind the lit
 * menorah). SAD if the runner keeps going.
 */
/** Seconds each phase lasts (ASK waits for an answer). */
const SCENE: Record<Exclude<ScenePhase, 'ask'>, number> = {
  arrive: 2.4,
  light: 6.2,
  cheer: 2.8,
  together: 3,
  shabbos: 3.2,
  card: 3.4,
  bless: 2.6,
  sad: 1.5,
};
/** The beats after the candles that lead straight on to another. */
type BeatPhase = 'cheer' | 'together' | 'shabbos' | 'card';
// after the candles, each beat follows the one before (a tap or a key skips ahead)
const AFTER: Record<BeatPhase, ScenePhase> = {
  cheer: 'together',
  together: 'shabbos',
  shabbos: 'card',
  card: 'bless',
};
function isBeat(phase: ScenePhase): phase is BeatPhase {
  return phase in AFTER;
}
const BAR = 26; // letterbox bar height
const PASS_SHOT = 1.7; // LIGHT: seconds on the candle being passed...
const WICK_SHOT = 3.1; // ...until this many on the wick catching, then the menorah
const CANDLE_X = [-16, -12, -8, -4, 4, 8, 12, 16]; // in menorah units, lit left to right
const CANDLE_AT = WICK_SHOT + 0.35; // seconds into LIGHT the first candle catches,
const CANDLE_GAP = 0.27; // and each next one after this long

/** The two answers, as world boxes under the close-ups. */
const CHOICES: readonly {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  pick: Choice;
}[] = [
  { x: 12, y: 184, width: 64, height: 18, label: t('LIGHT'), pick: 'light' },
  { x: 84, y: 184, width: 64, height: 18, label: t('KEEP GOING'), pick: 'pass' },
];

/** How many candles are lit `elapsed` seconds into LIGHT (-1 before the menorah shot). */
function candlesLit(elapsed: number): number {
  if (elapsed < WICK_SHOT) return -1;
  return clamp(Math.floor((elapsed - CANDLE_AT) / CANDLE_GAP) + 1, 0, CANDLE_X.length);
}

/**
 * Draws one of the cutscene panels filling the space between the bars, `pan` 0..1 across its
 * width and `zoom` times the bars' height. Returns where a point of the panel (0..1 across and
 * down) ends up on screen, for the glow laid over a flame.
 */
function drawPanel(
  image: HTMLImageElement,
  pan: number,
  zoom: number,
): (acrossShare: number, downShare: number) => [number, number] {
  const height = (WORLD_HEIGHT - 2 * BAR) * zoom,
    width = height * (640 / 352);
  const left = -(width - WORLD_WIDTH) * pan,
    top = BAR + (WORLD_HEIGHT - 2 * BAR - height) / 2;
  if (ready(image)) ctx.drawImage(image, left, top, width, height);
  else paintRect('#1b1530', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  return function (acrossShare, downShare) {
    return [left + acrossShare * width, top + downShare * height];
  };
}

/** A soft, flickering pool of candlelight at (x, y). */
function candleGlow(x: number, y: number, size: number): void {
  const radius = size * (1 + 0.08 * Math.sin(game.time * 19));
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, 'rgba(255,220,140,.55)');
  gradient.addColorStop(1, 'rgba(255,150,60,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** Ease in and out, 0..1. */
function ease(progress: number): number {
  const clamped = clamp(progress, 0, 1);
  return clamped * clamped * (3 - 2 * clamped);
}

/** One flame: a flickering teardrop of light, `unit` world pixels per menorah unit. */
function flame(x: number, y: number, unit: number, seed: number): void {
  const tall = 3 + (Math.sin(game.time * 17 + seed * 2.3) > 0.2 ? 1 : 0);
  const lean = Math.sin(game.time * 9 + seed) > 0.6 ? 0.5 : 0;
  ctx.fillStyle = 'rgba(255,170,60,.35)';
  ctx.beginPath();
  ctx.arc(x + 0.5 * unit, y - 2 * unit, 3 * unit, 0, Math.PI * 2);
  ctx.fill();
  paintRect('#ff8a2a', x - 0.5 * unit + lean * unit, y - tall * unit, 2 * unit, tall * unit);
  paintRect('#ffd84a', x + lean * unit, y - (tall - 0.5) * unit, 1 * unit, (tall - 1) * unit);
  paintRect('#fff6d0', x + lean * unit, y - 1.5 * unit, 1 * unit, 1 * unit);
}

/**
 * The menorah, drawn rather than cut from a sheet so each candle can catch on its own: centre
 * `centerX`, base on `baseY`, `unit` world pixels per unit, `lit` candles burning (-1: not even
 * the shamash).
 */
function drawMenorah(centerX: number, baseY: number, unit: number, lit: number): void {
  const gold = '#f0c050',
    shade = '#b8862a',
    dark = '#3a2410';
  /** A rectangle in menorah units, relative to the centre of the base. */
  const block = function (
    color: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    paintRect(color, centerX + x * unit, baseY + y * unit, width * unit, height * unit);
  };
  // outline first, a unit larger all round, then the gold over it
  const layers: [string, number][] = [
    [dark, 0.5],
    [gold, 0],
  ];
  for (const [color, grow] of layers) {
    block(color, -10 - grow, -2 - grow, 20 + 2 * grow, 2 + 2 * grow);
    block(color, -4 - grow, -4 - grow, 8 + 2 * grow, 2 + 2 * grow);
    block(color, -1 - grow, -35 - grow, 2 + 2 * grow, 31 + 2 * grow);
    // four pairs of arms, each a wider U with its bar lower down
    for (let arm = 1; arm <= 4; arm++) {
      const barY = -24 + 3 * arm;
      block(color, -4 * arm - grow, -30 - grow, 1.5 + 2 * grow, barY + 30 + 1.5 + 2 * grow);
      block(color, 4 * arm - 1.5 - grow, -30 - grow, 1.5 + 2 * grow, barY + 30 + 1.5 + 2 * grow);
      block(color, -4 * arm - grow, barY - grow, 8 * arm + 2 * grow, 1.5 + 2 * grow);
    }
    for (const candleX of CANDLE_X)
      block(color, candleX - 1.5 - grow, -32 - grow, 3 + 2 * grow, 2 + 2 * grow);
    block(color, -1.5 - grow, -36 - grow, 3 + 2 * grow, 2 + 2 * grow);
  }
  block(shade, -10, -0.8, 20, 0.8);
  block(shade, 0.3, -35, 0.7, 31);
  // candles, then their flames
  const drawCandle = function (x: number, top: number, burning: boolean, seed: number): void {
    block('#fff6e6', x - 0.5, top, 1, 4);
    block(dark, x - 0.2, top - 0.8, 0.4, 0.8);
    if (burning) flame(centerX + (x - 0.5) * unit, baseY + (top - 0.4) * unit, unit * 0.8, seed);
  };
  CANDLE_X.forEach(function (candleX, index) {
    drawCandle(candleX, -36, index < lit, index);
  });
  // the shamash, taller in the middle
  drawCandle(0, -40, lit >= 0, 9);
}

/** The warm light the lit candles throw, brighter with each one. */
function warmGlow(centerX: number, centerY: number, strength: number): void {
  const gradient = ctx.createRadialGradient(centerX, centerY, 2, centerX, centerY, 90);
  gradient.addColorStop(0, `rgba(255,190,90,${String(0.55 * strength)})`);
  gradient.addColorStop(0.5, `rgba(255,140,60,${String(0.22 * strength)})`);
  gradient.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
}

/** `count` twinkling motes circling (centerX, centerY), up to `spread` px out. */
function sparkles(centerX: number, centerY: number, spread: number, count: number): void {
  for (let index = 0; index < count; index++) {
    const angle = index * 2.4 + game.time * 0.8;
    const radius = spread * (0.4 + (0.6 * ((index * 37) % 10)) / 10);
    if (Math.sin(game.time * 6 + index) > 0.3)
      paintRect(
        index % 2 !== 0 ? '#ffd84a' : '#fff6d0',
        centerX + Math.cos(angle) * radius,
        centerY + Math.sin(angle) * radius * 0.6,
        1,
        1,
      );
  }
}

/** Text typed out a letter at a time, `rate` letters a second from `elapsed` = 0. */
function typed(text: string, elapsed: number, rate?: number): string {
  return text.slice(0, Math.max(0, Math.floor(elapsed * orDefault(rate, 24))));
}

/** The runner from behind, `size` times bigger, feet at (x, y). */
function drawRunnerBig(x: number, y: number, size: number, frame: number): void {
  drawFrame(
    runnerImg(),
    frame,
    HER_WIDTH,
    HER_HEIGHT,
    x,
    y,
    false,
    HER_WIDTH * size,
    HER_HEIGHT * size,
  );
}

/**
 * The rabbi's family's business card, centred on (centerX, centerY): a menorah for a logo, the
 * family, the Shabbos table, and a number to call.
 */
function drawBusinessCard(centerX: number, centerY: number, elapsed: number): void {
  const cardWidth = 120,
    cardHeight = 68,
    left = Math.round(centerX - cardWidth / 2),
    top = Math.round(centerY - cardHeight / 2);
  paintRect('rgba(0,0,0,.45)', left + 3, top + 3, cardWidth, cardHeight);
  paintRect('#fff6e6', left, top, cardWidth, cardHeight);
  paintRect('#1b3a8a', left, top, cardWidth, 4);
  paintRect('#1b3a8a', left, top + cardHeight - 3, cardWidth, 3);
  drawMenorah(left + 16, top + 30, 0.55, CANDLE_X.length);
  candleGlow(left + 16, top + 10, 10);
  paintText(t('THE RABBI'), left + 30, top + 8, '#1b1530', 6);
  paintText(t('& FAMILY'), left + 30, top + 16, '#1b1530', 6);
  paintRect('#b8862a', left + 30, top + 25, 80, 1);
  paintText(t('SHABBOS MEALS'), left + 30, top + 29, '#1b3a8a', 5);
  paintText(t('EVERYONE WELCOME'), left + 30, top + 37, '#1b3a8a', 5);
  paintText(
    t('CALL US ANYTIME!'),
    left + cardWidth / 2,
    top + 50,
    blink(2) || elapsed < 1 ? '#c0392b' : '#1b1530',
    5,
    'center',
  );
}

function drawScene(): void {
  const scene = game.scene;
  if (scene === null) return;
  const elapsed = scene.elapsed;
  const shots = sceneImgs[runner];
  ctx.save();
  paintRect('#000', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  if (scene.phase === 'arrive') {
    // the wide shot, panning from the van to the runner walking up
    drawPanel(shots[0], ease(elapsed / SCENE.arrive) * 0.85, 1);
  } else if (scene.phase === 'ask') {
    drawPanel(shots[0], 0.85, 1);
    ctx.fillStyle = 'rgba(13,10,26,.6)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawSprite('rabbi_face', 40, 168, false, 1, 2);
    if (runner === 'him') drawSprite('his_face', 122, 168, true, 1, 2);
    else drawRunnerBig(124, 176, 3, HER_FRAME.stand);
    // his question, in a speech bubble over the shot
    paintRect('#fff6e6', 8, 34, 144, 34);
    paintRect('#fff6e6', 30, 68, 6, 5);
    paintText(typed(t('SHALOM! DID YOU'), elapsed), 80, 40, '#1b1530', 6, 'center');
    paintText(typed(t('LIGHT CANDLES YET?'), elapsed - 0.6), 80, 52, '#1b1530', 6, 'center');
    if (elapsed > 1.2) {
      paintRect('rgba(13,10,26,.8)', 0, 168, WORLD_WIDTH, 46);
      paintText(
        t('-{s}s  +{n}  GLOW x2', { s: CANDLE_COST, n: POINTS.candles }),
        80,
        173,
        '#ffd84a',
        5,
        'center',
      );
      for (const [index, choice] of CHOICES.entries()) {
        const lit = index === 0;
        paintRect('#000', choice.x + 1, choice.y + 1, choice.width, choice.height);
        paintRect(lit ? '#ffd84a' : '#3a3160', choice.x, choice.y, choice.width, choice.height);
        paintText(
          choice.label,
          choice.x + choice.width / 2,
          choice.y + 6,
          lit ? '#1b1530' : '#fff6e6',
          5,
          'center',
        );
      }
    }
  } else if (scene.phase === 'light' && elapsed < PASS_SHOT) {
    // the lit shamash passed across, panning from his hand to the runner's
    drawPanel(shots[1], ease(elapsed / PASS_SHOT), 1.05);
  } else if (scene.phase === 'light' && elapsed < WICK_SHOT) {
    // the wick catching, the camera creeping in on the flame
    const shotProgress = (elapsed - PASS_SHOT) / (WICK_SHOT - PASS_SHOT);
    const toScreen = drawPanel(shots[2], 0.5, 1 + 0.15 * ease(shotProgress));
    const [flameX, flameY] = toScreen(0.5, 0.3);
    candleGlow(flameX, flameY, 16 + 26 * ease(shotProgress * 1.5));
    sparkles(flameX, flameY, 6, 8);
  } else if (scene.phase === 'light') {
    // the menorah on the van's folding table, candle by candle
    const lit = candlesLit(elapsed);
    paintRect('#140c12', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    warmGlow(80, 112, 0.25 + 0.75 * (Math.max(0, lit) / CANDLE_X.length));
    const zoom = 2 + ease((elapsed - WICK_SHOT) / (SCENE.light - WICK_SHOT)) * 0.4;
    paintRect('#5a3420', 0, 168, WORLD_WIDTH, 46);
    paintRect('#7a4a2a', 0, 168, WORLD_WIDTH, 3);
    drawMenorah(80, 170, zoom, Math.max(0, lit));
    drawSprite('rabbi_light', 26, 214, false, 1, 2);
    // sparkle round the candle about to catch
    if (lit < CANDLE_X.length)
      sparkles(80 + need(CANDLE_X[Math.max(0, lit)], 'candle') * zoom, 170 - 37 * zoom, 4, 6);
  } else if (scene.phase === 'cheer') {
    // the two of them behind the lit menorah
    // panning from the rabbi across the menorah to the runner
    const toScreen = drawPanel(shots[3], 0.15 + 0.7 * ease(elapsed / SCENE.cheer), 1);
    const [menorahX, menorahY] = toScreen(0.6, 0.62);
    candleGlow(menorahX, menorahY, 40);
    sparkles(80, 100, 60, 24);
  } else if (scene.phase === 'together') {
    // the two runners behind the lit menorah, panning from him across the candles to her
    const toScreen = drawPanel(togetherImg, 0.38 + 0.5 * ease(elapsed / SCENE.together), 1);
    const [menorahX, menorahY] = toScreen(0.58, 0.55);
    candleGlow(menorahX, menorahY, 34);
    sparkles(menorahX, menorahY - 6, 22, 14);
  } else if (scene.phase === 'shabbos' || scene.phase === 'bless') {
    // back on the street: the rabbi's close-up, and the runner's
    const bless = scene.phase === 'bless';
    drawPanel(shots[3], 0.5, 1);
    ctx.fillStyle = 'rgba(13,10,26,.6)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    if (bless) warmGlow(40, 140, 0.5);
    drawSprite(
      bless ? 'rabbi_cheer' : 'rabbi_face',
      40,
      bless ? 196 : 168,
      false,
      1,
      bless ? 3 : 2,
    );
    if (runner === 'him') drawSprite('his_face', 122, 168, true, 1, 2);
    else drawRunnerBig(124, 176, 3, HER_FRAME.stand);
    if (bless) sparkles(40, 120, 30, 16);
    paintRect('#fff6e6', 8, 34, 144, 34);
    paintRect('#fff6e6', 30, 68, 6, 5);
    const [firstLine, secondLine] = bless
      ? [t('TIZKE LEMITZVOS,'), t('TZADDIK!')]
      : [t('DO YOU HAVE WHERE'), t('TO DO SHABBOS?')];
    paintText(typed(firstLine, elapsed), 80, 40, '#1b1530', 6, 'center');
    paintText(typed(secondLine, elapsed - 0.7), 80, 52, bless ? '#b8862a' : '#1b1530', 6, 'center');
  } else if (scene.phase === 'card') {
    // his family's business card, handed across
    drawPanel(shots[3], 0.5, 1);
    ctx.fillStyle = 'rgba(13,10,26,.75)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawBusinessCard(80 - 150 * (1 - ease(elapsed / 0.6)), 118, elapsed);
  } else {
    drawPanel(shots[0], 0.85, 1);
    ctx.fillStyle = 'rgba(13,10,26,.7)';
    ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    drawSprite('rabbi_sad', 80, 180, false, 1, 3);
  }
  // letterbox bars slide in, and every shot opens from black
  const bars = Math.min(1, scene.total / 0.3) * BAR;
  paintRect('#000', 0, 0, WORLD_WIDTH, bars);
  paintRect('#000', 0, WORLD_HEIGHT - bars, WORLD_WIDTH, bars);
  const shotStarts = scene.phase === 'light' ? [0, PASS_SHOT, WICK_SHOT] : [0];
  if (isBeat(scene.phase) || scene.phase === 'bless')
    paintText(t('TAP'), WORLD_WIDTH - 4, WORLD_HEIGHT - 9, 'rgba(255,246,230,.5)', 4, 'right');
  for (const start of shotStarts) {
    const since = elapsed - start;
    if (since >= 0 && since < 0.25) {
      ctx.fillStyle = `rgba(0,0,0,${String(1 - since / 0.25)})`;
      ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    }
  }
  // captions sit in the bottom bar
  const captions: Record<ScenePhase, string> = {
    arrive: t('A MITZVAH VAN!'),
    ask: '',
    light: '',
    cheer: t('MAZAL TOV! +{n}', { n: scene.points }),
    together: t('HAPPY CHANUKAH!'),
    shabbos: '',
    card: t('GIVE THEM A CALL!'),
    bless: '',
    sad: t('NEXT TIME!'),
  };
  let caption = captions[scene.phase];
  let captionFrom = 0; // when the caption starts typing, in seconds into the phase
  if (scene.phase === 'light') {
    if (elapsed < PASS_SHOT) caption = t('THE SHAMASH...');
    else if (elapsed < WICK_SHOT) {
      caption = t('THE WICK CATCHES');
      captionFrom = PASS_SHOT;
    } else {
      caption = t('ONE CANDLE AT A TIME');
      captionFrom = WICK_SHOT;
    }
  }
  if (caption !== '')
    paintText(
      typed(caption, elapsed - captionFrom, 30),
      80,
      WORLD_HEIGHT - 17,
      scene.phase === 'cheer' || scene.phase === 'together' ? '#ffd84a' : '#fff6e6',
      6,
      'center',
    );
  ctx.restore();
}

/* ================= rules, input and menus ================= */

const stage = byId('stage');
const scoreElement = byId('score');
const titleElement = byId('title');
const overElement = byId('over');
const bestStore = bestScore(BEST_KEY);
let best = bestStore.read();

function multiplier(): number {
  return Math.min(MULT_MAX, 1 + Math.floor(game.combo / COMBO_STEP));
}

/** Points for something worth `base`: times the combo, and doubled while she glows. */
function gain(base: number): number {
  return base * multiplier() * (game.glow > 0 ? 2 : 1);
}

function addPoints(points: number): void {
  game.score += points;
  updateHud();
}

/** A floating message at (x, y), kept on screen, for `life` seconds. */
function pop(
  x: number,
  y: number,
  text: string,
  color: string,
  life?: number,
  size?: number,
): void {
  const half = text.length * 2.5 + 2;
  game.popups.push({
    x: clamp(x, half, WORLD_WIDTH - half),
    y,
    text,
    color,
    life: orDefault(life, 0.9),
    size,
  });
}

/** `count` sparks thrown up from (x, y), in the given colours by turn. */
function burst(x: number, y: number, colors: readonly string[], count: number): void {
  for (let index = 0; index < count; index++)
    game.particles.push({
      x,
      y,
      velocityX: (Math.random() - 0.5) * 60,
      velocityY: -Math.random() * 50 - 10,
      life: 0.4 + Math.random() * 0.3,
      color: need(colors[index % colors.length], 'colour'),
    });
}

/** The first crossing whose far kerb she hasn't passed yet. */
function nextCrossing(): Crossing | undefined {
  return street.crossings.find(function (crossing) {
    return game.along < crossing.to + 2;
  });
}

/** The crossing whose road contains street position `along`, if any. */
function roadAt(along: number): Crossing | undefined {
  return street.crossings.find(function (crossing) {
    return along > crossing.from - 1 && along < crossing.to + 1;
  });
}

function inRoad(along: number): boolean {
  return roadAt(along) !== undefined;
}

/* ---------- the crowd ---------- */

/** A new pedestrian (see Pedestrian), with `extra` overriding the defaults. */
function newPed(
  along: number,
  x: number,
  speed: number,
  kind: number,
  extra: Partial<Pedestrian> = {},
): Pedestrian {
  return Object.assign(
    {
      along,
      x,
      speed,
      kind,
      wide: 9,
      zigzag: 0,
      held: false,
      passed: false,
      touched: false,
      bumped: 0,
      phase: Math.random() * 2,
      lost: false,
      guide: false,
    },
    extra,
  );
}

/** A random x across the pavement, clear of the shopfronts. */
function laneX(): number {
  return LEFT + 4 + Math.random() * (RIGHT - LEFT - 8);
}

function pick<T>(list: readonly T[]): T {
  return need(list[Math.floor(Math.random() * list.length)], 'pick');
}

/** A wave type, drawn by the stage's weights. */
function pickWave(): WaveType {
  const entries = Object.entries(level.waves) as [WaveType, number][];
  let roll = Math.random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [name, weight] of entries) {
    roll -= weight;
    if (roll < 0) return name;
  }
  return 'towards';
}

/** One wave of the crowd at street position `along`: who it is decides how she gets round it. */
function spawnWave(along: number): void {
  const wave = pickWave();
  const commuter = [WALKER.SALARYMAN, WALKER.OFFICE, WALKER.SCHOOLGIRL, WALKER.SCHOOLBOY];
  if (level.rain) commuter.push(WALKER.UMBRELLA, WALKER.UMBRELLA);
  if (wave === 'towards') {
    game.peds.push(newPed(along, laneX(), -(14 + Math.random() * 12), pick(commuter)));
  } else if (wave === 'ahead') {
    // someone ahead going her way, but slower
    game.peds.push(newPed(along, laneX(), 16 + Math.random() * 10, pick(commuter)));
  } else if (wave === 'slow') {
    // a grandma with her cart, an old man with his cane, a mum with a stroller: either way, slowly
    const kind = pick([WALKER.GRANDMA, WALKER.OLDMAN, WALKER.STROLLER]);
    const speed = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 4);
    game.peds.push(newPed(along, laneX(), speed, kind, { wide: kind === WALKER.OLDMAN ? 10 : 14 }));
  } else if (wave === 'zombie') {
    // a teen on his phone, drifting along, either way
    const speed = Math.random() < 0.5 ? -9 : 8;
    game.peds.push(
      newPed(along, laneX(), speed, WALKER.ZOMBIE, { zigzag: 0.6 + Math.random() * 0.6 }),
    );
  } else if (wave === 'kids') {
    // schoolkids walking slowly side by side: find the gap or wait behind them
    const count = 2 + Math.floor(Math.random() * 3);
    const firstX = LEFT + 4 + Math.random() * (RIGHT - LEFT - 8 - (count - 1) * 13);
    const speed = 9 + Math.random() * 6;
    for (let index = 0; index < count; index++)
      game.peds.push(
        newPed(
          along + (Math.random() - 0.5) * 3,
          firstX + index * 13,
          speed,
          pick([WALKER.SCHOOLGIRL, WALKER.SCHOOLBOY]),
        ),
      );
  } else if (wave === 'guide') {
    // a tour guide heading the same way: fall in behind her flag and the crowd parts
    game.peds.push(newPed(along, laneX(), DRAFT_SPEED, WALKER.GUIDE, { guide: true }));
  } else if (wave === 'lost') {
    // a lost tourist, standing still at the side with a map
    const onLeft = Math.random() < 0.5;
    game.peds.push(
      newPed(along, onLeft ? LEFT + 6 : RIGHT - 6, 0, WALKER.TOURIST, { wide: 12, lost: true }),
    );
  } else if (wave === 'tour') {
    // a tour group: the guide and her flag, tourists with suitcases behind, all coming at her
    const guideX = LEFT + 14 + Math.random() * (RIGHT - LEFT - 28);
    const speed = -(10 + Math.random() * 4);
    game.peds.push(newPed(along, guideX, speed, WALKER.GUIDE));
    const count = 2 + Math.floor(Math.random() * 3);
    // the tourists follow two abreast, one either side of her line
    for (let index = 0; index < count; index++)
      game.peds.push(
        newPed(
          along + 9 + (index >> 1) * 9,
          clamp(guideX + (index % 2 !== 0 ? 7 : -7), LEFT, RIGHT),
          speed,
          WALKER.TOURIST,
          {
            wide: 12,
          },
        ),
      );
  } else if (wave === 'late') {
    // a businessman running for his train, straight at her
    game.peds.push(newPed(along + 30, laneX(), -(34 + Math.random() * 8), WALKER.LATE));
  } else if (wave === 'umbrella') {
    // umbrellas take up more pavement
    game.peds.push(
      newPed(along, laneX(), -(12 + Math.random() * 8), WALKER.UMBRELLA, { wide: 15 }),
    );
  } else {
    // a pair of commuters coming at her
    const pairX = LEFT + 10 + Math.random() * (RIGHT - LEFT - 32);
    const speed = -(12 + Math.random() * 8);
    game.peds.push(
      newPed(along, pairX, speed, pick(commuter)),
      newPed(along + 2, pairX + 12, speed, pick(commuter)),
    );
  }
  // now and then, a coin beside them
  const roll = Math.random();
  const type: ItemType | null =
    roll < 0.06 ? 'clock' : roll < 0.13 ? 'onigiri' : roll < 0.45 ? 'coin' : null;
  if (type !== null && roadAt(along + 14) === undefined)
    game.items.push({ along: along + 14, x: laneX(), type });
}

/** The crowd waiting across the road pours over when the light turns green. */
function spawnCrossingCrowd(crossing: Crossing): void {
  const count = 3 + Math.floor(Math.random() * 3);
  for (let index = 0; index < count; index++)
    game.peds.push(
      newPed(
        crossing.to + 4 + Math.random() * 8,
        laneX(),
        -(15 + Math.random() * 10),
        need(
          [
            WALKER.SALARYMAN,
            WALKER.OFFICE,
            WALKER.ZOMBIE,
            WALKER.SCHOOLGIRL,
            level.rain ? WALKER.UMBRELLA : WALKER.SCHOOLBOY,
          ][index % 5],
          'walker kind',
        ),
      ),
    );
}

/** Spawns crowd waves up to just past the top of the screen (never on a road or at the finish). */
function fillCrowd(): void {
  const cameraAlong = camera();
  while (
    game.spawnAlong < cameraAlong + WORLD_HEIGHT + 40 &&
    game.spawnAlong < street.finish - 30
  ) {
    const road = roadAt(game.spawnAlong);
    if (road !== undefined) game.spawnAlong = road.to + 6;
    spawnWave(game.spawnAlong);
    game.spawnAlong += level.gap[0] + Math.random() * (level.gap[1] - level.gap[0]);
  }
}

function updatePed(ped: Pedestrian, deltaSeconds: number): void {
  ped.bumped = Math.max(0, ped.bumped - deltaSeconds);
  // walkers keep to the lights: a red (or flashing) light holds them at the kerb
  const next = ped.along + ped.speed * deltaSeconds;
  const road = roadAt(next) ?? roadAt(ped.along);
  ped.held = false;
  if (road !== undefined && !inRoad(ped.along) && lightOf(road).state !== 'green') {
    ped.held = true;
    return;
  }
  ped.along = next;
  // walkers coming at her step aside while she drafts a guide's flag
  if (
    game.drafting &&
    ped.speed < 0 &&
    ped.along > game.along &&
    ped.along - game.along < 45 &&
    Math.abs(ped.x - game.x) < 15
  )
    ped.x = clamp(ped.x + (ped.x >= game.x ? 1 : -1) * 34 * deltaSeconds, LEFT, RIGHT);
  if (ped.zigzag !== 0)
    ped.x = clamp(
      ped.x + Math.sin(game.time * 1.3 + ped.phase * 3) * ped.zigzag * 12 * deltaSeconds,
      LEFT,
      RIGHT,
    );
}

function updateCrowd(deltaSeconds: number): void {
  for (const ped of game.peds) updatePed(ped, deltaSeconds);
  const cameraAlong = camera();
  game.peds = game.peds.filter(function (ped) {
    return ped.along > cameraAlong - 30 && ped.along < cameraAlong + WORLD_HEIGHT + 120;
  });
  game.items = game.items.filter(function (item) {
    return item.along > cameraAlong - 10;
  });
}

/* ---------- traffic ---------- */

function updateTraffic(deltaSeconds: number): void {
  for (const crossing of street.crossings) {
    const light = lightOf(crossing);
    const near = Math.abs(crossing.from - game.along) < WORLD_HEIGHT;
    // taxis run while the walkers wait, in two lanes, one each way
    if (near && light.state === 'red' && light.since > 0.8) {
      crossing.untilCar = crossing.untilCar - deltaSeconds;
      if (crossing.untilCar <= 0) {
        crossing.untilCar = 0.9 + Math.random() * 1.1;
        const east = Math.random() < 0.5;
        const span = crossing.to - crossing.from;
        game.cars.push({
          along: crossing.from + span * (east ? 0.3 : 0.7),
          x: east ? -TAXI_WIDTH : WORLD_WIDTH + TAXI_WIDTH,
          speed: east ? TAXI_SPEED : -TAXI_SPEED,
          kind: Math.floor(Math.random() * 3),
        });
      }
    }
    // the crowd across the road crosses on green (the moment the light's green time restarts)
    if (
      near &&
      light.state === 'green' &&
      crossing.lastSince !== undefined &&
      light.since < crossing.lastSince
    )
      spawnCrossingCrowd(crossing);
    if (near && light.state === 'green' && light.since < 0.1 && (crossing.lastSince ?? 0) > 0.1)
      sfx.chirp();
    crossing.lastSince = light.state === 'green' ? light.since : 99;
  }
  for (const car of game.cars) car.x += car.speed * deltaSeconds;
  game.cars = game.cars.filter(function (car) {
    return car.x > -TAXI_WIDTH * 2 && car.x < WORLD_WIDTH + TAXI_WIDTH * 2;
  });
}

/* ---------- her ---------- */

function bump(by: 'car' | 'ped'): void {
  sfx.bump();
  game.bumps++;
  game.shake = 0.15;
  game.stunned = by === 'car' ? CAR_STUN : BUMP_STUN;
  game.safe = SAFE + game.stunned;
  game.savedCombo = Math.floor(game.combo / 2);
  game.bowWindow = game.combo >= 2 && by !== 'car' ? BOW_WINDOW : 0;
  if (game.combo > 0) pop(game.x, screenY(game.along) - 36, t('COMBO LOST'), '#ff7a8a');
  game.combo = 0;
  if (by === 'car') {
    sfx.honk();
    const road = roadAt(game.along);
    if (road !== undefined) game.along = road.from - 3; // back to the kerb
    pop(game.x, screenY(game.along) - 44, t('HONK!'), '#ff4a4a', 1.1, 8);
  } else game.along = Math.max(0, game.along - BUMP_BACK);
  burst(game.x, screenY(game.along) - 14, ['#fff6e6', '#ff7a8a'], 6);
}

/** A bow straight after a bump: "sumimasen!" keeps half the combo. */
function bow(): void {
  if (game.bowWindow <= 0) return;
  sfx.bow();
  game.bows++;
  game.combo = game.savedCombo;
  game.bowWindow = 0;
  game.bowPose = 0.35;
  addPoints(POINTS.bow);
  pop(game.x, screenY(game.along) - 40, t('SUMIMASEN!'), '#ffd84a', 1);
}

/** Feet boxes overlap: close enough sideways and in depth. */
function touching(ped: Pedestrian): boolean {
  return Math.abs(ped.x - game.x) < (ped.wide + 7) / 2 && Math.abs(ped.along - game.along) < 4;
}

function isProp(obstacle: Pedestrian | Prop): obstacle is Prop {
  return 'type' in obstacle;
}

function updateHer(deltaSeconds: number): void {
  game.stunned = Math.max(0, game.stunned - deltaSeconds);
  game.safe = Math.max(0, game.safe - deltaSeconds);
  game.bowWindow = Math.max(0, game.bowWindow - deltaSeconds);
  game.bowPose = Math.max(0, game.bowPose - deltaSeconds);
  game.helping = Math.max(0, game.helping - deltaSeconds);
  if (game.stunned > 0 || game.helping > 0) return;

  // steering: the finger's x, or the arrow keys
  let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (input.pointer !== null) {
    const gap = input.pointer.x - game.x;
    steer = Math.abs(gap) < 1.5 ? 0 : clamp(gap / 6, -1, 1);
  }
  const previousX = game.x;
  game.x = clamp(game.x + steer * STEER * deltaSeconds, LEFT, RIGHT);
  // props are solid: she can't sidestep into one she's level with
  for (const prop of game.props) {
    if (Math.abs(prop.along - game.along) < 3 && Math.abs(prop.x - game.x) < (prop.wide + 7) / 2) {
      game.x = previousX;
      break;
    }
  }

  // dashing, while stamina lasts (or for free after a lucky vending machine)
  game.freeDash = Math.max(0, game.freeDash - deltaSeconds);
  const wantDash = input.up || input.pointer?.dash === true;
  game.dashing = wantDash && (game.stamina > 0 || game.freeDash > 0);
  if (game.dashing && game.freeDash <= 0) game.stamina = Math.max(0, game.stamina - deltaSeconds);
  else if (!game.dashing)
    game.stamina = Math.min(STAMINA, game.stamina + STAMINA_BACK * deltaSeconds);
  let speed = game.dashing ? DASH : WALK;

  // a slow walker (or a prop) right in front holds her up
  let ahead: Pedestrian | Prop | null = null;
  for (const obstacle of [...game.peds, ...game.props]) {
    if (
      obstacle.speed >= 0 &&
      obstacle.along > game.along &&
      obstacle.along - game.along < 6 &&
      Math.abs(obstacle.x - game.x) < (obstacle.wide + 7) / 2
    ) {
      if (ahead === null || obstacle.along < ahead.along) ahead = obstacle;
    }
  }
  // drafting: right behind a guide walking her way
  game.drafting = game.peds.some(function (ped) {
    return (
      ped.guide &&
      ped.along > game.along &&
      ped.along - game.along < DRAFT_GAP &&
      Math.abs(ped.x - game.x) < 9
    );
  });
  if (game.drafting) speed = Math.min(speed, DRAFT_SPEED + 2);
  let next = game.along + speed * deltaSeconds;
  if (ahead !== null) next = Math.min(next, Math.max(game.along, ahead.along - 5));
  updateVending(ahead, deltaSeconds);
  // a lost tourist she walks up to gets directions
  if (ahead !== null && !isProp(ahead) && ahead.lost) {
    ahead.lost = false;
    ahead.speed = -12;
    ahead.touched = true;
    game.helping = HELP_TIME;
    game.deeds++;
    const points = gain(POINTS.help);
    addPoints(points);
    sfx.pickup();
    pop(game.x, screenY(game.along) - 40, t('THIS WAY! +{n}', { n: points }), '#5aff8a', 1.2, 6);
  }

  // the kerb: on red she waits, unless she dashes across
  const crossing = nextCrossing();
  game.waiting = false;
  if (crossing !== undefined && game.along <= crossing.from - 2 && next > crossing.from - 2) {
    const light = lightOf(crossing);
    if (light.state === 'green' && game.wavedAt !== street.crossings.indexOf(crossing)) {
      // a green wave: she walked up to it as it turned green, without waiting
      const index = street.crossings.indexOf(crossing);
      if (light.since < WAVE_WINDOW && game.waitedAt !== index) {
        game.wavedAt = index;
        game.waves++;
        sfx.wave();
        addPoints(gain(POINTS.wave));
        pop(
          game.x,
          screenY(game.along) - 40,
          t('GREEN WAVE! +{n}', { n: gain(POINTS.wave) }),
          '#5aff8a',
          1.3,
        );
      }
    } else if (light.state !== 'green' && !game.dashing) {
      next = crossing.from - 2;
      game.waiting = true;
      game.waitedAt = street.crossings.indexOf(crossing);
    } else if (light.state !== 'green' && crossing.koban) {
      // jaywalking right in front of the police box
      sfx.whistle();
      game.whistles++;
      game.combo = 0;
      game.shake = 0.1;
      pop(game.x, screenY(game.along) - 40, t('PWEEEE! NO JAYWALKING'), '#ff4a4a', 1.4);
    }
  }
  if (game.waiting) game.dashing = false;
  const moved = next - game.along;
  game.along = next;
  if (moved > 0) addPoints(0); // the HUD refreshes with the score
  game.distance = game.distance + Math.max(0, moved);

  // footsteps
  const steps = Math.floor(game.along / 9);
  if (steps !== game.steps) {
    game.steps = steps;
    sfx.step(steps);
  }

  // pickups
  for (const item of game.items) {
    if (
      item.taken !== true &&
      Math.abs(item.x - game.x) < 8 &&
      Math.abs(item.along - game.along) < 6
    ) {
      item.taken = true;
      collect(item);
    }
  }
  game.items = game.items.filter(function (item) {
    return item.taken !== true;
  });

  // the rabbi
  const chabad = game.chabad;
  if (
    chabad !== null &&
    chabad.met === null &&
    Math.abs(chabad.rabbi.x - game.x) < 10 &&
    Math.abs(chabad.rabbi.along - game.along) < 6
  ) {
    game.scene = { phase: 'arrive', elapsed: 0, total: 0, points: 0 };
    game.dashing = false;
    input.pointer = null;
    beep(880, 0.08, 'triangle', 0.06);
  }
}

function collect(item: Item): void {
  const y = screenY(item.along) - 14;
  if (item.type === 'coin') {
    game.coins++;
    sfx.coin();
    const points = gain(POINTS.coin);
    addPoints(points);
    pop(item.x, y, `+${String(points)}`, '#ffd84a', 0.7, 5);
  } else if (item.type === 'card') {
    sfx.pickup();
    game.card = true;
    pop(item.x, y, t('TRANSIT CARD! TAP AT THE GATES'), '#4aa3ff', 1.4, 5);
  } else if (item.type === 'onigiri') {
    sfx.pickup();
    game.stamina = STAMINA;
    pop(item.x, y, t('ONIGIRI! FULL DASH'), '#5aff8a', 0.9, 5);
  } else {
    sfx.pickup();
    game.timeLeft += CLOCK_BONUS;
    pop(item.x, y, `+${String(CLOCK_BONUS)}s`, '#4aa3ff', 0.9, 6);
  }
}

/** Held up at a vending machine for a moment, she buys a drink: full dash, and maybe ATARI. */
function updateVending(ahead: Pedestrian | Prop | null, deltaSeconds: number): void {
  for (const prop of game.props) if (prop !== ahead) prop.hold = 0;
  if (ahead === null || !isProp(ahead) || ahead.type !== 'vending' || ahead.used === true) return;
  ahead.hold = (ahead.hold ?? 0) + deltaSeconds;
  if (ahead.hold < STOP_TO_BUY) return;
  ahead.used = true;
  ahead.hold = 0;
  game.drinks++;
  game.stamina = STAMINA;
  sfx.clunk();
  const y = screenY(ahead.along) - 36;
  if (Math.random() < ATARI) {
    // the lottery machines in Japan sometimes give you a second drink
    game.freeDash = FREE_DASH;
    sfx.atari();
    pop(ahead.x + 10, y, t('ATARI! FREE DASH'), '#5aff8a', 1.3, 6);
  } else pop(ahead.x + 10, y, t('GULP! FULL DASH'), '#4aa3ff', 1, 5);
}

/* ---------- the candle-lighting cutscene ---------- */

/** The runner's answer to the rabbi. */
function answer(choice: Choice): void {
  const scene = game.scene;
  if (scene?.phase !== 'ask' || scene.elapsed < 1.2) return;
  scene.elapsed = 0;
  if (choice === 'light') {
    scene.phase = 'light';
    game.timeLeft = Math.max(1, game.timeLeft - CANDLE_COST);
    sfx.candles();
  } else {
    scene.phase = 'sad';
    if (game.chabad !== null) game.chabad.met = 'passed';
    sfx.shrug();
  }
}

function updateScene(deltaSeconds: number): void {
  const scene = game.scene;
  if (scene === null) return;
  const litBefore = scene.phase === 'light' ? candlesLit(scene.elapsed) : 0;
  scene.elapsed += deltaSeconds;
  scene.total = scene.total + deltaSeconds;
  // a ting as each candle catches
  if (scene.phase === 'light' && candlesLit(scene.elapsed) !== litBefore)
    beep(1200 + candlesLit(scene.elapsed) * 90, 0.06, 'triangle', 0.05);
  if (scene.phase === 'arrive' && scene.elapsed > SCENE.arrive) {
    scene.phase = 'ask';
    scene.elapsed = 0;
  } else if (scene.phase === 'light' && scene.elapsed > SCENE.light) {
    scene.phase = 'cheer';
    scene.elapsed = 0;
    scene.points = POINTS.candles * multiplier();
    addPoints(scene.points);
    game.candles = 1;
    game.deeds++;
    game.glow = GLOW;
    if (game.chabad !== null) game.chabad.met = 'lit';
    sfx.wave();
  } else if (isBeat(scene.phase) && scene.elapsed > SCENE[scene.phase]) {
    scene.phase = AFTER[scene.phase];
    scene.elapsed = 0;
    if (scene.phase === 'card') beep(880, 0.08, 'square', 0.04);
  } else if (
    (scene.phase === 'bless' && scene.elapsed > SCENE.bless) ||
    (scene.phase === 'sad' && scene.elapsed > SCENE.sad)
  )
    game.scene = null;
}

/** A tap or a key in the beats after the candles skips to the next one. */
function skipBeat(): boolean {
  const scene = game.scene;
  if (scene === null || scene.elapsed < 0.6) return false;
  if (isBeat(scene.phase)) {
    scene.elapsed = SCENE[scene.phase] + 1;
    return true;
  }
  if (scene.phase === 'bless') {
    scene.elapsed = SCENE.bless + 1;
    return true;
  }
  return false;
}

/* ---------- the street's props ---------- */

/** Props for the plain strips, the Chabad mobile at a side alley, the police box at a crossing. */
function furnish(): void {
  const props: Prop[] = [];
  const plain = [STRIP.PLAIN, STRIP.TACTILE, STRIP.DRAIN];
  const lastStrip = street.kinds.length - 3;
  street.kinds.forEach(function (kind, stripIndex) {
    if (stripIndex < 3 || stripIndex > lastStrip || !plain.includes(kind) || Math.random() > 0.35)
      return;
    const along = stripIndex * STRIP_HEIGHT + 8 + Math.random() * 20;
    const roll = Math.random();
    if (roll < 0.3) {
      const onLeft = Math.random() < 0.5;
      props.push({
        along,
        x: onLeft ? 42 : 131,
        type: Math.random() < 0.5 ? 'pole1' : 'pole2',
        wide: 6,
        speed: 0,
      });
    } else if (roll < 0.52) props.push({ along, x: 47, type: 'vending', wide: 16, speed: 0 });
    else if (roll < 0.76) {
      const onLeft = Math.random() < 0.5;
      props.push({ along, x: onLeft ? 56 : 116, type: 'bikes', wide: 32, flip: !onLeft, speed: 0 });
    } else props.push({ along, x: 60 + Math.random() * 40, type: 'works', wide: 28, speed: 0 });
  });
  // the police box watches the second crossing (or the only one) from beside its far kerb
  const watched = street.crossings[Math.min(1, street.crossings.length - 1)];
  if (watched !== undefined) {
    watched.koban = true;
    props.push({ along: watched.to + 14, x: 146, type: 'koban', wide: 8, speed: 0 });
  }
  game.props = props;
  // one transit card per run, tucked against a shopfront somewhere in the middle of the street
  const middle = Math.floor(street.kinds.length * (0.35 + Math.random() * 0.3));
  const cardAlong = middle * STRIP_HEIGHT + 18;
  if (roadAt(cardAlong) === undefined)
    game.items.push({
      along: cardAlong,
      x: Math.random() < 0.5 ? LEFT + 2 : RIGHT - 2,
      type: 'card',
    });
  // the Chabad mobile, parked across a side alley (not the first), on some runs
  const alleys: number[] = [];
  street.kinds.forEach(function (kind, stripIndex) {
    if (kind === STRIP.ALLEY && stripIndex > 3) alleys.push(stripIndex);
  });
  game.chabad = null;
  if (alleys.length > 0 && Math.random() < CHABAD_CHANCE) {
    const alleyStrip = need(alleys[Math.floor(Math.random() * alleys.length)], 'alley');
    const along = alleyStrip * STRIP_HEIGHT + 10;
    const right = level.alley === 'right';
    game.chabad = { along, rabbi: { along: along - 3, x: right ? 102 : 58 }, met: null };
    props.push({ along, x: right ? 136 : 24, type: 'van', wide: 50, speed: 0, flip: right });
  }
}

/** Bumps, and passes counted once someone is behind her. */
function updateContacts(): void {
  for (const ped of game.peds) {
    if (touching(ped)) {
      ped.touched = true;
      // only walkers coming at her (or ones she steers into side-on) knock her
      const knocks = ped.speed < 0 || Math.abs(ped.along - game.along) < 2.5;
      if (game.safe <= 0 && game.stunned <= 0 && !game.drafting && !ped.lost && knocks) {
        ped.bumped = 0.6;
        bump('ped');
      }
    }
    if (!ped.passed && ped.along < game.along - 4) {
      ped.passed = true;
      const gap = Math.abs(ped.x - game.x);
      if (!ped.touched && gap < PASS_NEAR && game.stunned <= 0) {
        game.combo++;
        game.passes++;
        game.bestCombo = Math.max(game.bestCombo, game.combo);
        const close = gap < PASS_CLOSE;
        const points = gain(close ? POINTS.close : POINTS.pass);
        addPoints(points);
        if (close) sfx.close(multiplier());
        else sfx.pass(multiplier());
        if (game.combo % COMBO_STEP === 0 && multiplier() > 1)
          pop(game.x, screenY(game.along) - 40, `x${String(multiplier())}!`, '#ffd84a', 1, 8);
        else
          pop(
            ped.x,
            screenY(ped.along) - 26,
            close ? t('CLOSE +{n}', { n: points }) : `+${String(points)}`,
            close ? '#ffd84a' : '#8fd14f',
            0.6,
            5,
          );
      }
    }
  }
  for (const car of game.cars) {
    if (
      game.safe <= 0 &&
      Math.abs(car.along - game.along) < 6 &&
      Math.abs(car.x - game.x) < TAXI_WIDTH / 2 + 3
    )
      bump('car');
  }
}

function updateEffects(deltaSeconds: number): void {
  game.shake = Math.max(0, game.shake - deltaSeconds);
  for (const particle of game.particles) {
    particle.velocityY += 200 * deltaSeconds;
    particle.x += particle.velocityX * deltaSeconds;
    particle.y += particle.velocityY * deltaSeconds;
    particle.life -= deltaSeconds;
  }
  game.particles = game.particles.filter(function (particle) {
    return particle.life > 0;
  });
  for (const popup of game.popups) {
    popup.y -= 14 * deltaSeconds;
    popup.life -= deltaSeconds;
  }
  game.popups = game.popups.filter(function (popup) {
    return popup.life > 0;
  });
}

/* ---------- a run ---------- */

function startGame(): void {
  unlockAudio();
  street = layout(level);
  Object.assign(game, {
    screen: 'play',
    clock: 0,
    timeLeft: level.time,
    score: 0,
    combo: 0,
    bestCombo: 0,
    passes: 0,
    bumps: 0,
    bows: 0,
    waves: 0,
    coins: 0,
    won: false,
    x: 86,
    along: 4,
    distance: 0,
    stamina: STAMINA,
    dashing: false,
    stunned: 0,
    safe: 0,
    bowWindow: 0,
    bowPose: 0,
    waiting: false,
    waitedAt: -1,
    wavedAt: -1,
    peds: [],
    cars: [],
    items: [],
    scene: null,
    glow: 0,
    freeDash: 0,
    candles: 0,
    drinks: 0,
    whistles: 0,
    deeds: 0,
    helping: 0,
    drafting: false,
    card: false,
    spawnAlong: 70,
    popups: [],
    particles: [],
    overDelay: 0,
  } satisfies Partial<Game>);
  furnish();
  titleElement.hidden = true;
  overElement.hidden = true;
  fillCrowd();
  updateHud();
}

function rankFor(won: boolean, score: number): string {
  if (!won) return t('The doors closed in your face.');
  if (score >= 3500) return t('Tokyo local. Nobody saw you coming.');
  if (score >= 2500) return t('Smooth operator.');
  if (score >= 1600) return t('Made it, a bit sweaty.');
  return t('Made it. Just.');
}

function endRun(won: boolean): void {
  game.screen = 'over';
  game.won = won;
  game.overDelay = 1.2;
  game.dashing = false;
  // the transit card taps her through the gates: double the time bonus
  const timeBonus = won ? Math.ceil(game.timeLeft) * POINTS.timeLeft * (game.card ? 2 : 1) : 0;
  // good deeds pay at the station, double for a real mensch
  const deedBonus = game.deeds * DEED_BONUS * (game.deeds >= MENSCH ? 2 : 1);
  game.score += timeBonus + deedBonus;
  const base = game.score;
  game.score = Math.round(game.score * level.m);
  if (won) {
    sfx.win();
    pop(game.x, screenY(game.along) - 40, t('MADE IT!'), '#ffd84a', 2, 8);
  } else sfx.lose();
  updateHud();
  reportScore(game.score);
  if (game.score > best) {
    best = game.score;
    bestStore.save(best);
  }
  byId('verdict').textContent = t(won ? 'MADE IT!' : 'MISSED IT!');
  byId('final').textContent = String(game.score);
  byId('rank').textContent = rankFor(won, game.score);
  byId('best').textContent = String(best);
  byId('mode').textContent = levelLabel(level, base);
  const lines: [string, string][] = [
    [t('TIME LEFT'), won ? `+${String(timeBonus)}${game.card ? t(' (CARD x2)') : ''}` : t('none')],
    [
      t('GOOD DEEDS'),
      String(game.deeds) +
        (deedBonus !== 0 ? ` +${String(deedBonus)}` : '') +
        (game.deeds >= MENSCH ? t(' MENSCH!') : ''),
    ],
    [t('PASSES'), String(game.passes)],
    [t('BEST COMBO'), String(game.bestCombo)],
    [t('GREEN WAVES'), String(game.waves)],
    [t('CANDLES LIT'), game.candles !== 0 ? t('YES') : game.chabad !== null ? t('NO') : '-'],
    [t('BUMPS'), String(game.bumps) + (game.bows !== 0 ? t(' ({n} BOWED)', { n: game.bows }) : '')],
  ];
  const tally = byId('tally');
  tally.replaceChildren();
  lines.forEach(function ([label, value], index) {
    if (index > 0) tally.appendChild(document.createElement('br'));
    tally.append(`${label} ${value}`);
  });
}

function update(deltaSeconds: number): void {
  game.time += deltaSeconds;
  if (game.screen !== 'play' || game.scene === null) {
    updateTraffic(deltaSeconds);
    updateCrowd(deltaSeconds);
  }
  if (game.screen === 'play' && game.scene !== null) {
    // the street holds still while he talks to her
    updateScene(deltaSeconds);
    updateEffects(deltaSeconds);
    return;
  }
  if (game.screen === 'play') {
    game.clock += deltaSeconds;
    game.glow = Math.max(0, game.glow - deltaSeconds);
    const before = Math.ceil(game.timeLeft);
    game.timeLeft -= deltaSeconds;
    if (Math.ceil(game.timeLeft) !== before && before <= 10 && before > 0) sfx.tick();
    updateHer(deltaSeconds);
    updateContacts();
    fillCrowd();
    if (game.along >= street.finish) endRun(true);
    else if (game.timeLeft <= 0) endRun(false);
  } else if (game.screen === 'title') {
    // the title screen's street: the lights keep cycling and the crowd keeps walking
    game.clock += deltaSeconds;
    fillCrowd();
  }
  if (game.screen === 'over' && game.overDelay > 0) {
    game.overDelay -= deltaSeconds;
    if (game.overDelay <= 0) overElement.hidden = false;
  }
  updateEffects(deltaSeconds);
}

/* ---------- input and menus ---------- */

function updateHud(): void {
  scoreElement.textContent = String(game.score).padStart(6, '0');
}

/** The pointer in world pixels. */
function worldPoint(event: PointerEvent): { x: number; y: number } {
  const box = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) / box.width) * WORLD_WIDTH,
    y: ((event.clientY - box.top) / box.height) * WORLD_HEIGHT,
  };
}

const toggleMute = muteButton(byId('mute'));
stage.addEventListener('pointerdown', function (event) {
  if (game.screen !== 'play') return;
  const point = worldPoint(event);
  if (game.scene) {
    if (skipBeat()) return;
    for (const choice of CHOICES)
      if (
        point.x >= choice.x &&
        point.x <= choice.x + choice.width &&
        point.y >= choice.y - 3 &&
        point.y <= choice.y + choice.height + 3
      )
        answer(choice.pick);
    return;
  }
  input.pointer = {
    x: point.x,
    startY: point.y,
    start: game.time,
    dash: false,
    id: event.pointerId,
  };
  // a tap is a bow, if there's a bump to apologise for
  bow();
});
stage.addEventListener('pointermove', function (event) {
  if (input.pointer?.id !== event.pointerId) return;
  const point = worldPoint(event);
  input.pointer.x = point.x;
  // dragging up past the start point dashes, until the finger comes back down
  input.pointer.dash = point.y < input.pointer.startY - 14;
});
function release(event: PointerEvent): void {
  if (input.pointer !== null && input.pointer.id === event.pointerId) input.pointer = null;
}
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

const KEYS: Record<string, HeldKey> = {
  ArrowLeft: 'left',
  a: 'left',
  A: 'left',
  ArrowRight: 'right',
  d: 'right',
  D: 'right',
  ArrowUp: 'up',
  w: 'up',
  W: 'up',
};
window.addEventListener('keydown', function (event) {
  if (game.scene) {
    skipBeat();
    // at the Chabad mobile: L or left lights, K or right keeps going
    if (event.key === 'l' || event.key === 'L' || event.key === 'ArrowLeft') answer('light');
    else if (event.key === 'k' || event.key === 'K' || event.key === 'ArrowRight') answer('pass');
    event.preventDefault();
    return;
  }
  const held = KEYS[event.key];
  if (held !== undefined) {
    event.preventDefault();
    input[held] = true;
  } else if (event.key === ' ' || event.key === 'Enter' || event.key === 'b' || event.key === 'B') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.screen === 'title' || (game.screen === 'over' && game.overDelay <= 0)) {
      if (event.key !== 'b' && event.key !== 'B') startGame();
    } else bow();
  } else if (event.key === 'm' || event.key === 'M') toggleMute();
});
window.addEventListener('keyup', function (event) {
  const held = KEYS[event.key];
  if (held !== undefined) input[held] = false;
});
/** The runner buttons on the title card: HER or HIM. */
function showRunner(): void {
  for (const button of document.querySelectorAll<HTMLElement>('.who'))
    button.classList.toggle('on', button.dataset['who'] === runner);
}
for (const button of document.querySelectorAll<HTMLElement>('.who'))
  button.addEventListener('click', function () {
    runner = button.dataset['who'] === 'him' ? 'him' : 'her';
    try {
      localStorage.setItem(RUNNER_KEY, runner);
    } catch {
      /* private mode: kept for this visit only */
    }
    showRunner();
  });
showRunner();
onLevelPick(LEVELS, function (picked) {
  level = picked;
  startGame();
});
byId('levels').addEventListener('click', function () {
  game.screen = 'title';
  overElement.hidden = true;
  titleElement.hidden = false;
});
byId('again').addEventListener('click', startGame);

game.spawnAlong = 70;
fillCrowd();
updateHud();
startLoop(update, draw);
