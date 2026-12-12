// Shibuya Scramble. Built into one inline script by tools/build-games.mjs.
//
// Each round she crosses five lanes of crowd one tap at a time (a walker in her lane knocks her
// back a step), turns round on the photo spot, and he snaps her with a sweeping viewfinder. The
// walk signal runs out into a red light that wastes the shot. Six shots make the roll (seven
// once a streak of three earns an extra frame). Now and then a crow perches on a signal and
// then flies through the frame, and an omamori charm lies in one of the lanes (she can carry
// two, and each one left at the end of the roll scores). A weak shot can be retaken while the
// light lasts, and later rounds sometimes ask for two things in one shot (a combo request).
//
// Sections, in order: config (fixed numbers), state (the one mutable `game` object), sprites
// (the leads, the crowd, the cars), sound, rendering (reads `game`, never changes the rules), and
// rules, input and menus (the only code that changes `game`, apart from the photo capture).
import {
  HER_IMG,
  HIM_IMG,
  HER2_IMG,
  HIM2_IMG,
  CROW_IMG,
  PED_IMG,
  DOG_IMG,
  ADS_IMG,
  STICKER_IMG,
  TAXI_IMG,
  BOMBER_IMG,
  CHARM_IMG,
  BURN_IMG,
} from './assets.js';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, lerp, pixelPainter, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { t } from './i18n';
import type { Level as ArcadeLevel } from '../engine/arcade';

/* ================= types ================= */

/** A difficulty level (see LEVELS). */
interface Level extends ArcadeLevel {
  /** Crowd speed factor. */
  crowd: number;
  /** Gaps between walkers factor. */
  gaps: number;
  /** Seconds off the walk signal. */
  lightCut: number;
  /** Viewfinder speed factor. */
  aim: number;
}

type Screen = 'title' | 'play' | 'over';
/** Within a round: 'cross' -> 'aim' -> 'result', or 'red' when the light runs out. */
type Phase = 'cross' | 'aim' | 'result' | 'red';

/** A step in progress: from (fromX, fromY) to (toX, toY), `elapsed` of `duration` seconds done. */
interface Move {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsed: number;
  duration: number;
}

/** A walker in a lane: which of the seven kinds, where it is in its stride, and if it's in costume. */
interface Pedestrian {
  x: number;
  kind: number;
  stride: number;
  cosplay: boolean;
}

/** A lane of walkers, all heading the same way (direction 1 is right, -1 left). */
interface Lane {
  y: number;
  direction: number;
  speed: number;
  peds: Pedestrian[];
  /** Distance the lane walks on before the next walker comes in. */
  gap: number;
  /** One of the five lanes she crosses (they get busier each round). */
  near: boolean;
}

/** A taxi racing through on the red light; `sprite` is its frame in TAXI_IMG. */
interface Car {
  x: number;
  y: number;
  velocity: number;
  sprite: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  color: string;
  heart?: boolean;
}

type CrowState = 'wait' | 'perch' | 'fly';

interface Crow {
  state: CrowState;
  /** Seconds in the current state. */
  elapsed: number;
  /** Seconds it waits before landing on the signal. */
  waitSeconds: number;
  direction: number;
  x: number;
  y: number;
  /** The top of its frame while perched, and on its flight line. */
  perchY: number;
  flightY: number;
}

/** A used charm burning up at (x, y), `elapsed` seconds in. */
interface Burn {
  x: number;
  y: number;
  elapsed: number;
}

/** A line under the polaroid: [text, colour]. */
type Note = [string, string];

type Grade = 'PERFECT!' | 'GREAT!' | 'NICE' | 'CROPPED' | 'MISSED!';

/** A photo taken (see snap). */
interface Shot {
  x: number;
  y: number;
  grade: Grade;
  points: number;
  bomb: boolean;
  clean: boolean;
  base: number;
  /** Seconds since the snap. */
  age: number;
  /** Filled in by capturePhoto on the next frame. */
  image: HTMLCanvasElement | null;
  purikura: boolean;
  notes: Note[];
  /** A weak shot can be thrown away (see retake) once a round, with enough light left. */
  retake: boolean;
  /** What a retake puts back. */
  streakBefore: number;
  charmed: boolean;
  crow: boolean;
  shotsBefore: number;
}

/** A round lost to the red light. */
interface RedPhoto {
  image: null;
  points: 0;
  grade: 'RED';
}

type Photo = Shot | RedPhoto;

/** A shot request (see REQUESTS). */
interface SingleRequest {
  label: string;
  short: string;
  tag: string;
  /** Read at the snap: does a shot with the viewfinder centred at frameX get it? */
  met: (frameX: number, clean: boolean) => boolean;
  /** Timed requests only: does it line up at `time`? */
  at?: (time: number) => boolean;
  /** Is it fair to ask for this round? */
  can?: () => boolean;
}

/** Two different requests in one shot (see COMBOS). */
interface ComboRequest {
  label: string;
  short: string;
  parts: [SingleRequest, SingleRequest];
}

type ShotRequest = SingleRequest | ComboRequest;

interface GameState {
  screen: Screen;
  phase: Phase;
  time: number;
  score: number;
  round: number;
  shots: number;
  lightTime: number;
  timeLeft: number;
  lastSec: number;
  stepIndex: number;
  herX: number;
  herY: number;
  move: Move | null;
  queuedTap: boolean;
  stunned: number;
  invincible: number;
  aimTime: number;
  finderX: number;
  finderY: number;
  shot: Shot | null;
  retaken: boolean;
  captureShot: boolean;
  redTime: number;
  overDelay: number;
  photos: Photo[];
  flash: number;
  shake: number;
  popups: Popup[];
  particles: Particle[];
  cars: Car[];
  lanes: Lane[];
  backLanes: Lane[];
  request: ShotRequest | null;
  lastRequest: ShotRequest | null;
  streak: number;
  crow: Crow | null;
  charmStep: number;
  charm: number;
  charmPose: number;
  burn: Burn | null;
  peace: number;
  hachiko: number;
  replay: number;
  replayImage: HTMLCanvasElement | null;
}

/* ================= helpers ================= */

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Shibuya Scramble: missing ${what}`);
  return value;
}

/** list[index], which the code only ever asks for inside the list. */
function itemAt<T>(list: readonly T[], index: number): T {
  return need(list[index], `item ${String(index)}`);
}

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

function canvasById(id: string): HTMLCanvasElement {
  const element = byId(id);
  if (!(element instanceof HTMLCanvasElement))
    throw new Error(`Shibuya Scramble: #${id} is not a canvas`);
  return element;
}

function context2d(target: HTMLCanvasElement): CanvasRenderingContext2D {
  return need(target.getContext('2d'), '2d context');
}

/* ================= config ================= */

// the world, the crossing's layout and the difficulty levels

const W = 160; // the world is 160x240 pixels...
const H = 240;
const SCALE = 4; // ...drawn at 4x, the canvas's real resolution
const SHOTS = 6; // photos on the roll, one per round
const EXTRA_STREAK = 3; // the first streak this long earns one more shot (game.shots)

/** Feet lines of the five crowd lanes she crosses, nearest first. */
const LANE_Y = [201, 190, 179, 168, 158];
/** Feet lines of three more lanes behind the photo spot (scenery: they never bump her). */
const BACK_LANE_Y = [137, 126, 115];
/** Steps from the kerb to the photo spot: one per lane, plus the last one onto the spot. */
const SPOT_STEP = LANE_Y.length + 1;

const START_X = 34; // where she waits on the kerb
const START_Y = 214;
const SPOT_X = 80; // the photo spot, beyond the last lane
const SPOT_Y = 148;

const FRAME_W = 40; // the viewfinder
const FRAME_H = 48;
const AIM_Y = SPOT_Y - 19; // a perfect shot centres the viewfinder at (SPOT_X, AIM_Y)
const SWEEP = 50; // how far the viewfinder swings either side of SPOT_X

/* The crow (see updateCrow): it lands on a signal as a tell, then flies through the frame. */
const CROW_CHANCE = 0.5; // of the rounds after the first
const CROW_PERCH = 1.5; // seconds on the signal before it flies
const CROW_SPEED = 80; // px/s: half a second across a viewfinder
const CROW_DIVE = 0.35; // seconds to swoop from the signal down to its flight line
const CROW_PERCH_Y = 46; // the top of the perched crow's frame, feet on the signal box (y 60)
/** The omamori charm: a chance per round after the first, while she carries fewer than CHARM_MAX. */
const CHARM_CHANCE = 0.35;
const CHARM_SAFE = 1.2; // seconds she can't be bumped after the charm takes a bump
const CHARM_MAX = 2; // charms she can carry
const CHARM_BANK = 150; // points per charm still carried at the end of the roll (before the multiplier)
/* The retake: a weak shot (CROPPED, MISSED or photobombed) can be thrown away once a round. */
const RETAKE_MIN = 3; // seconds of light the shot must leave for a retake
const RETAKE_GRACE = 0.25; // seconds after the snap before the RETAKE button shows
/** The RETAKE button above the settled polaroid, in world pixels (any other tap keeps the shot). */
const RETAKE_BTN = { x: 80 - 30, y: 52 - 19, width: 60, height: 15 };

/**
 * Difficulty levels: harder play, bigger multiplier on the final score.
 * n name, m score multiplier (both read by the engine's level helpers), crowd speed factor,
 * gaps between walkers factor, lightCut seconds off the walk signal, aim viewfinder speed factor.
 */
const LEVELS: readonly Level[] = [
  { n: t('STROLL'), m: 1, crowd: 1, gaps: 1, lightCut: 0, aim: 1 },
  { n: t('RUSH HOUR'), m: 1.5, crowd: 1.22, gaps: 0.84, lightCut: 2, aim: 1.25 },
  { n: t('MATSURI'), m: 2, crowd: 1.45, gaps: 0.7, lightCut: 4, aim: 1.55 },
];

const BEST_KEY = 'shibuyascramble.best';

/* ================= state ================= */

// Everything that changes while the game runs, in one object: the rules update it, the
// rendering draws it.

const game: GameState = {
  screen: 'title',
  phase: 'cross', // within a round: 'cross' -> 'aim' -> 'result', or 'red' when the light runs out
  time: 0, // seconds since load: drives every blink and animation
  score: 0,
  round: 0, // 0..shots-1
  shots: SHOTS, // photos on this roll: SHOTS, or one more once a streak earns an extra frame
  lightTime: 12, // this round's walk signal, in seconds
  timeLeft: 12, // of the walk signal
  lastSec: 0, // whole seconds left at the last tick sound

  // her walk across: 0 on the kerb, 1..5 in a crowd lane, SPOT_STEP on the photo spot
  stepIndex: 0,
  herX: START_X,
  herY: START_Y,
  move: null, // the step in progress
  queuedTap: false, // a tap made mid-step, taken as soon as she lands
  stunned: 0, // seconds left of being knocked back (taps are refused)
  invincible: 0, // seconds left in which she can't be bumped again

  // the shot
  aimTime: 0, // drives the viewfinder's sweep
  finderX: SPOT_X, // viewfinder centre
  finderY: AIM_Y,
  shot: null, // the current round's photo result (see snap)
  retaken: false, // this round's shot has already been retaken once
  captureShot: false, // the next draw copies the viewfinder's view into shot.image
  redTime: 0, // seconds left of the red light's traffic
  overDelay: 0, // seconds until the ROLL DONE panel appears
  photos: [], // the roll so far: shot results, or a RedPhoto

  // effects
  flash: 0, // seconds left of the camera flash
  shake: 0, // seconds left of screen shake
  popups: [], // floating text
  particles: [],
  cars: [], // only while the light is red
  lanes: [], // the five lanes she crosses
  backLanes: [], // the three behind the photo spot

  // strategy
  request: null, // this round's shot request (one of REQUESTS, or a combo of two: COMBOS)
  lastRequest: null, // so the same request never comes twice in a row
  streak: 0, // shots in a row graded NICE or better without a photobomb

  // the crow and the charm (see `luck`)
  crow: null, // this round's crow
  charmStep: 0, // the lane (1..5) an omamori charm lies in this round, 0 for none
  charm: 0, // charms she carries (up to CHARM_MAX): each saves her from one bump or photobomb
  charmPose: 0, // seconds left of her holding up a charm she's just picked up
  burn: null, // a used charm burning up

  // photo Easter eggs (see `luck`)
  peace: 0, // seconds left of a stranger's peace sign over her shoulder
  hachiko: 0, // seconds left of the dog statue wagging its tail
  replay: 0, // seconds left of the last great photo on the big screen
  replayImage: null,
};

/** True while she is mid-step. */
function isMoving(): boolean {
  return game.move !== null && game.move.elapsed < game.move.duration;
}

/**
 * A second random stream, only for the shot requests, the crow, the charm and the photo Easter
 * eggs. Keeping them off Math.random leaves the crowd's sequence (and the seeded replay's crowd)
 * exactly as it was. (A mulberry32 generator.)
 */
function makeLuck(seed: number): () => number {
  let state = seed >>> 0;
  return function (): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
const luck = makeLuck(Date.now());

/* ================= sprites ================= */

// The two leads are cut from the art sheets (assets.js); everything else (the crowd, the cars,
// the big-screen ads) is drawn here once, at load, into small canvases.

/** A random element of `list`. */
function pick<T>(list: readonly T[]): T {
  return itemAt(list, Math.floor(Math.random() * list.length));
}

/** A canvas painted from rows of palette keys, one character per pixel ('.' is transparent). */
function sprite(
  rows: readonly string[],
  palette: Readonly<Record<string, string>>,
): HTMLCanvasElement {
  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = itemAt(rows, 0).length;
  spriteCanvas.height = rows.length;
  const pen = context2d(spriteCanvas);
  for (let y = 0; y < rows.length; y++) {
    const row = itemAt(rows, y);
    for (let x = 0; x < row.length; x++) {
      const key = row.charAt(x);
      const colour = palette[key];
      if (key === '.' || colour === undefined || colour === '') continue;
      pen.fillStyle = colour;
      pen.fillRect(x, y, 1, 1);
    }
  }
  return spriteCanvas;
}

/* ---------- the big screen's ads ---------- */

/** A cameo on the big screen: the salmon nigiri from Kaiten Chomp. */
const NIGIRI = sprite(
  [
    '....OOOOOOOOO...',
    '..OOoOOOoOOOoOO.',
    '.OOoOOOoOOOoOOOO',
    'OOoOOOoOOOoOOOOd',
    '.dddddddddddddd.',
    '.WWWWWWWWWWWWWW.',
    'WWWwWWWWWwWWWWWW',
    'WWWWWWwWWWWWwWWW',
    'wWWWWWWWWWWWWWWw',
    '.wwwwwwwwwwwwww.',
  ],
  { W: '#fff6e6', w: '#d9cdb8', O: '#ff7a45', o: '#ffd0b0', d: '#d9552a' },
);
const HEART = sprite(
  [
    '.XX...XX.',
    'XXXX.XXXX',
    'XXXXXXXXX',
    'XXXXXXXXX',
    '.XXXXXXX.',
    '..XXXXX..',
    '...XXX...',
    '....X....',
  ],
  { X: '#ff4a7a' },
);

/* ---------- the leads ---------- */

/* Her: 26x40 frames = facing us, mid-step, walking away, cheering (see HER_FRAME), and 32x40
   poses = peace sign, stumbling (2), running, holding up the omamori, looking up, eyes shut
   (see HER_POSE). Him: 34x36 frames = watching, thrilled (HIM_FRAME), and with the camera =
   watching, camera to his eye, checking the screen, "!?", annoyed (HIM_CAM).
   All sheets are stored at 4x (the canvas's real resolution) and built by
   tools/build_shibuya_scramble.py from art/sheets/. */
const herImg = img(HER_IMG);
const himImg = img(HIM_IMG);
const herPoseImg = img(HER2_IMG);
const himCamImg = img(HIM2_IMG);
const HER_FRAME = { FRONT: 0, STEP: 1, AWAY: 2, CHEER: 3 };
const HER_POSE = { PEACE: 0, STUMBLE: 1, RUN: 3, CHARM: 4, LOOK_UP: 5, BLINK: 6 };
const HIM_FRAME = { WATCH: 0, THRILLED: 1 };
const HIM_CAM = { WATCH: 0, AIM: 1, CHECK: 2, SURPRISED: 3, ANNOYED: 4 };

/** True once a sheet has loaded and can be drawn. */
function ready(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth !== 0;
}

/* ---------- the crowd: little walkers, two frames each ---------- */

/* PED_IMG: seven kinds of walker, two 16x23 frames each, facing right: a salaryman, a gyaru, a
   tourist with a selfie stick, a high-schooler, a knight cosplayer, a magical-girl cosplayer and
   a delivery rider. Walkers heading left use a mirrored copy, made once the sheet has loaded. */
const pedImg = img(PED_IMG);
const PED_KINDS = 7;
const PED_FRAMES = PED_KINDS * 2;
const PED_FRAME_W = 16 * SCALE;
const PED_FRAME_H = 23 * SCALE;
const PED_COSPLAY = [false, false, false, false, true, true, false];
/** 28 slots, so the crowd mix is weighted: plenty of salarymen, a few of everyone else. */
const PEDS = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6];
let pedImgLeft: HTMLCanvasElement | null = null;

/** The walker sheet mirrored (frame i ends up at PED_FRAMES - 1 - i), or null until it loads. */
function pedSheetLeft(): HTMLCanvasElement | null {
  if (!pedImgLeft && ready(pedImg)) {
    const mirrored = document.createElement('canvas');
    mirrored.width = pedImg.naturalWidth;
    mirrored.height = pedImg.naturalHeight;
    const pen = context2d(mirrored);
    pen.translate(mirrored.width, 0);
    pen.scale(-1, 1);
    pen.drawImage(pedImg, 0, 0);
    pedImgLeft = mirrored;
  }
  return pedImgLeft;
}

/* ---------- photo Easter eggs ---------- */

/* CROW_IMG: 15x15 frames facing right (feet on the bottom row when perched): perched (2),
   cawing (2), taking off (2), wings up (2), wings down (2), gliding (2). */
const crowImg = img(CROW_IMG);
const CROW_SIZE = 15;
let crowRimmed: HTMLCanvasElement | null = null;

/**
 * The crow sheet with a pale rim round each bird, made once it loads: a black crow on a dark
 * night skyline (or a dark crowd) is otherwise very hard to spot. Null until then.
 */
function crowSheet(): HTMLCanvasElement | null {
  if (!crowRimmed && ready(crowImg)) {
    const rimmed = document.createElement('canvas');
    rimmed.width = crowImg.naturalWidth;
    rimmed.height = crowImg.naturalHeight;
    const pen = context2d(rimmed);
    // the bird stamped 3px off in each direction, filled pale: the rim
    for (const [offsetX, offsetY] of [
      [-3, 0],
      [3, 0],
      [0, -3],
      [0, 3],
    ] as const)
      pen.drawImage(crowImg, offsetX, offsetY);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = '#a8a8c8';
    pen.fillRect(0, 0, rimmed.width, rimmed.height);
    pen.globalCompositeOperation = 'source-over';
    pen.drawImage(crowImg, 0, 0);
    crowRimmed = rimmed;
  }
  return crowRimmed;
}
const CROW_FRAME = { PERCH: 0, CAW: 2, TAKEOFF: 4, FLAP: 6, GLIDE: 10 };
/* CHARM_IMG: the omamori lying in the road, 10x12, six frames of a glint. BURN_IMG: 16x18, six
   frames of it going up in flames when it's used, then six of it crumbling to ash. */
const charmImg = img(CHARM_IMG);
const burnImg = img(BURN_IMG);
const BURN_FRAMES = 12;
const BURN_TIME = 1; // seconds for the whole burn
/* BOMBER_IMG: the photobomber rising behind her shoulder with a peace sign, 17x12, three frames. */
const bomberImg = img(BOMBER_IMG);
/* STICKER_IMG: purikura stickers, 10x10 (40x40 on the 4x photo): pink heart, red heart, gold
   star, blue star, sparkles, pink bow, flower, white cat. */
const stickerImg = img(STICKER_IMG);
/* DOG_IMG: Hachiko, 16x17: sitting (2), wagging his tail (2), tilting his head (2). */
const dogImg = img(DOG_IMG);
/* ADS_IMG: four big-screen ads, 36x24: a mascot, ramen, an idol, a fizzy drink. */
const adsImg = img(ADS_IMG);

/* ---------- traffic ---------- */

const CAR_W = 44;
const CAR_H = 18;
/* TAXI_IMG: a yellow taxi, a green one and a black cab, 44x18, facing right. */
const taxiImg = img(TAXI_IMG);
const CARS = [0, 1, 2] as const;

/* ================= sound ================= */

// one-shot effects and the walk-signal chiptune

/** Sound effects, all built from engine beeps. Fanfares wait for the shutter (delay .18 s). */
const sfx = {
  step(stepNumber: number): void {
    beep(420 + stepNumber * 50, 0.05, 'triangle', 0.06, 120);
  },
  bump(): void {
    beep(160, 0.18, 'sawtooth', 0.08, -80);
    beep(110, 0.2, 'square', 0.05, -40, 0.04);
  },
  shutter(): void {
    beep(2400, 0.02, 'square', 0.06);
    beep(300, 0.05, 'sawtooth', 0.07, -200, 0.03);
    beep(1800, 0.02, 'square', 0.05, 0, 0.11);
  },
  perfect(): void {
    [784, 988, 1175, 1568, 1175, 1568].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'square', 0.06, 0, 0.18 + index * 0.055);
    });
  },
  good(): void {
    [660, 880, 1100].forEach(function (frequency, index) {
      beep(frequency, 0.09, 'square', 0.06, 0, 0.18 + index * 0.07);
    });
  },
  meh(): void {
    beep(300, 0.12, 'square', 0.05, -60, 0.18);
    beep(220, 0.16, 'square', 0.05, -60, 0.3);
  },
  honk(): void {
    beep(330, 0.28, 'sawtooth', 0.08);
    beep(415, 0.28, 'sawtooth', 0.06);
    beep(330, 0.3, 'sawtooth', 0.08, 0, 0.36);
    beep(415, 0.3, 'sawtooth', 0.06, 0, 0.36);
  },
  tick(): void {
    beep(1200, 0.04, 'square', 0.04);
  },
  chime(): void {
    [1568, 2093, 2637].forEach(function (frequency, index) {
      beep(frequency, 0.12, 'triangle', 0.05, 0, index * 0.06);
    });
  },
  caw(): void {
    beep(700, 0.12, 'sawtooth', 0.05, -250, 0.08);
    beep(650, 0.14, 'sawtooth', 0.05, -250, 0.26);
  },
  nope(): void {
    beep(110, 0.08, 'square', 0.05);
  },
  retake(): void {
    beep(1400, 0.07, 'square', 0.05, -900);
    beep(1100, 0.07, 'square', 0.05, -700, 0.08);
  },
  over(): void {
    [523, 659, 784, 1047].forEach(function (frequency, index) {
      beep(frequency, 0.2, 'square', 0.07, 0, index * 0.16);
    });
  },
};
/* ---------- music ---------- */

// The melody walks an A-minor-ish scale; -1 is a rest.
const NOTES = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
const TUNE = [
  5, -1, 4, 5, 7, -1, 5, 4, 3, -1, 3, 4, 5, 3, 1, -1, 2, -1, 3, 4, 6, -1, 5, 4, 3, 4, 5, 3, 2, -1,
  0, -1,
];
let beat = 0,
  untilBeat = 0;

/** Back to the start of the tune. */
function resetMusic(): void {
  beat = 0;
  untilBeat = 0;
}

/** Advances the tune by `deltaSeconds`; it speeds up a little each round. */
function music(deltaSeconds: number, round: number): void {
  untilBeat -= deltaSeconds;
  if (untilBeat > 0) return;
  untilBeat += Math.max(0.1, 0.19 - 0.012 * round);
  const note = itemAt(TUNE, beat % TUNE.length);
  if (note >= 0) beep(itemAt(NOTES, note), 0.13, 'triangle', 0.045);
  // bass on every 4th beat (A, then E or G), a hi-hat between
  if (beat % 4 === 0) beep(beat % 16 < 8 ? 110 : beat % 32 < 24 ? 82.4 : 98, 0.16, 'square', 0.035);
  if (beat % 4 === 2) beep(3000, 0.015, 'square', 0.012);
  beat++;
}

/* ================= rendering ================= */

// Reads `game` and paints one frame. Nothing here changes the rules; the only state it touches
// is the photo capture it was asked for.

const canvas = canvasById('game');
const ctx = context2d(canvas);
// 160x240 pixel world at 4x; she draws at half size and the crowd at 3/4, still on whole device pixels
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
/** paint(colour, x, y, width = 1, height = 1): a filled rectangle in world pixels. */
const paint = pixelPainter(ctx);

const FONT = '8px "Press Start 2P",monospace';
const HER_H = 40;
const HIM_W = 34;
const HIM_H = 36;
const PED_W = PED_FRAME_W / SCALE; // a walker on screen, in world pixels
const PED_H = PED_FRAME_H / SCALE;
const SHADE = 'rgba(13,10,26,.45)'; // the dim outside the viewfinder

/** Text with a one-pixel drop shadow, on the alphabetic baseline (the HUD's txt is top-anchored). */
function shadowText(text: string, x: number, y: number, color: string): void {
  ctx.fillStyle = '#000';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** On/off blinker: 1 for every other 1/rate of a second, else 0. */
function blink(rate: number): number {
  return Math.floor(game.time * rate) % 2;
}

/** The blinker as a yes/no: true while blink(rate) is on. */
function blinkOn(rate: number): boolean {
  return blink(rate) !== 0;
}

/* ---------- the backdrop ---------- */

const ROUND_TOWER = ['#6a6a84', '#9a9ab4', '#d0d0e2', '#f0f0fa', '#d0d0e2', '#9a9ab4', '#6a6a84'];
const COLOUR_BARS = ['#ffd84a', '#4aa3ff', '#8fd14f', '#ff8fae', '#e23b4e', '#fff6e6'];
// the neon signs' glow on the asphalt: [x, colour]
const NEON_GLOW: readonly (readonly [number, string])[] = [
  [21, 'rgba(255,74,122,.07)'],
  [78, 'rgba(58,255,122,.05)'],
  [104, 'rgba(74,163,255,.07)'],
  [40, 'rgba(255,216,74,.05)'],
];
const ZEBRA = '#cfcfe0',
  ZEBRA_DARK = '#9494ac',
  ZEBRA_LIGHT = '#eeeef8';

/** A tower block from y down to the bridge, with a scatter of lit windows. */
function tower(x: number, y: number, width: number, colour: string): void {
  paint(colour, x, y, width, 88 - y);
  for (let windowY = y + 4; windowY < 82; windowY += 6)
    for (let windowX = x + 3; windowX < x + width - 3; windowX += 5)
      paint(
        (windowX * 7 + windowY * 13) % 5 < 2
          ? '#ffd84a'
          : (windowX * 3 + windowY * 5) % 7 < 2
            ? '#8fd8ff'
            : '#3a3160',
        windowX,
        windowY,
        2,
        3,
      );
}

/** A vertical neon sign with `marks` glyph-ish marks; it flickers white now and then. */
function neon(x: number, y: number, height: number, colour: string, marks: number): void {
  paint(Math.floor(game.time * 3 + x) % 7 !== 0 ? colour : '#fff6e6', x, y, 7, height);
  for (let mark = 0; mark < marks; mark++) {
    paint('#1b1530', x + 2, y + 3 + mark * 7, 3, 2);
    paint('#1b1530', x + 2 + (mark % 2) * 2, y + 5 + mark * 7, 2, 2);
  }
}

/** A pedestrian light; green blinks in the last three seconds of a round. */
function signal(x: number, green: boolean): void {
  paint('#55556a', x + 4, 72, 2, 18);
  paint('#0d0a1a', x, 60, 10, 13);
  paint(green ? '#3a2030' : '#ff4a5e', x + 3, 62, 4, 4);
  paint(
    green && (game.timeLeft > 3 || game.screen !== 'play' || blinkOn(6)) ? '#3aff7a' : '#1e3a2a',
    x + 3,
    67,
    4,
    4,
  );
}

/** One zebra stripe, with a lit top edge, a shaded bottom edge and a scuff. */
function zebraBar(x: number, y: number, width: number, height: number): void {
  paint(ZEBRA, x, y, width, height);
  paint(ZEBRA_LIGHT, x, y, width, 0.25);
  paint(ZEBRA_DARK, x, y + height - 0.5, width, 0.5);
  paint(
    ZEBRA_DARK,
    x + ((x * 3 + y) % Math.max(2, width - 2)),
    y + ((x + y * 2) % Math.max(2, height - 1)),
    Math.min(2, width / 3),
    0.25,
  );
}

/** The big screen's ads, 2.5 s each. The heart comes round a third of the time. */
const AD = { SUSHI: 0, HEART: 1, BARS: 2, MASCOT: 3, RAMEN: 4, IDOL: 5, DRINK: 6 };
const AD_CYCLE = [
  AD.SUSHI,
  AD.HEART,
  AD.MASCOT,
  AD.RAMEN,
  AD.HEART,
  AD.IDOL,
  AD.DRINK,
  AD.HEART,
  AD.BARS,
];

/** Which ad (one of AD) the big screen shows at `time`. */
function bigScreenAdAt(time: number): number {
  return itemAt(AD_CYCLE, Math.floor(time / 2.5) % AD_CYCLE.length);
}

/** Which ad the big screen shows now. */
function bigScreenAd(): number {
  return bigScreenAdAt(game.time);
}

/** The skyline: stars, towers, the round tower, the big screen and the ticker. */
function drawSkyline(): void {
  paint('#0d0a1a', 0, 0, W, 90);
  for (let star = 0; star < 9; star++)
    paint('#5a5a8a', (star * 47 + 13) % W, ((star * 29) % 24) + 2);
  tower(0, 36, 30, '#231b3e');
  tower(30, 26, 44, '#2c2350');
  tower(74, 40, 40, '#1f1836');
  tower(114, 28, 46, '#2a2148');
  // the round tower on the corner, with its red "109" band
  for (const [column, colour] of ROUND_TOWER.entries()) paint(colour, 127 + column * 3, 12, 3, 18);
  paint('#e23b4e', 127, 14, 21, 5);
  paint('#fff6e6', 131, 15, 1, 3);
  paint('#fff6e6', 134, 15, 3, 1);
  paint('#fff6e6', 134, 17, 3, 1);
  paint('#fff6e6', 134, 15, 1, 3);
  paint('#fff6e6', 136, 15, 1, 3);
  paint('#fff6e6', 139, 15, 3, 1);
  paint('#fff6e6', 139, 16, 1, 1);
  paint('#fff6e6', 141, 16, 1, 2);
  paint('#fff6e6', 139, 17, 3, 1);
  paint('#4a4560', 136, 9, 2, 3);
  // the big screen cycles every 2.5 s through its ads (see AD_CYCLE)
  paint('#0d0a1a', 33, 30, 38, 26);
  const ad = bigScreenAd();
  if (game.replay > 0 && game.replayImage) {
    // Easter egg: a great photo goes up on the big screen, live
    ctx.drawImage(game.replayImage, 0, 24, 160, 107, 34, 31, 36, 24);
    if (blinkOn(2)) paint('#e23b4e', 36, 33, 2, 2);
  } else if (ad >= AD.MASCOT) {
    if (ready(adsImg))
      ctx.drawImage(
        adsImg,
        (ad - AD.MASCOT) * 36 * SCALE,
        0,
        36 * SCALE,
        24 * SCALE,
        34,
        31,
        36,
        24,
      );
  } else if (ad === AD.SUSHI) {
    paint('#e23b4e', 34, 31, 36, 24);
    ctx.drawImage(NIGIRI, 36, 33 + blink(3), 32, 20);
  } else if (ad === AD.HEART) {
    paint('#1b1530', 34, 31, 36, 24);
    const size = blinkOn(4) ? 2 : 1;
    ctx.drawImage(HEART, 52 - 4.5 * size, 43 - 4 * size, 9 * size, 8 * size);
  } else
    for (let bar = 0; bar < 6; bar++)
      paint(itemAt(COLOUR_BARS, (bar + Math.floor(game.time * 4)) % 6), 34 + bar * 6, 31, 6, 24);
  // a ticker on the right-hand tower
  paint('#0d0a1a', 117, 33, 40, 12);
  ctx.save();
  ctx.beginPath();
  ctx.rect(118, 34, 38, 10);
  ctx.clip();
  ctx.font = FONT;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd14f';
  ctx.fillText('WELCOME TO TOKYO', 156 - (Math.floor(game.time * 26) % 190), 43);
  ctx.restore();
}

/** The left end of the train (five 50px cars) at `time`: some of it shows between -250 and W. */
function trainPosAt(time: number): number {
  return Math.floor((time * 70) % 900) - 260;
}

function trainPos(): number {
  return trainPosAt(game.time);
}

/** True while some of the train is on the bridge at `time`. */
function trainInViewAt(time: number): boolean {
  const trainX = trainPosAt(time);
  return trainX > -250 && trainX < W;
}

/** True while some of the train is on the bridge. */
function trainInView(): boolean {
  return trainInViewAt(game.time);
}

/** The railway bridge, and the green-striped train that rumbles over it every ~13 s. */
function drawBridge(): void {
  paint('#3a3550', 0, 66, W, 2);
  paint('#55556a', 0, 74, W, 3);
  for (let x = 3; x < W; x += 14) paint('#3a3550', x, 68, 2, 6);
  const trainX = trainPos();
  if (trainX < W) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 67, W, 7);
    ctx.clip();
    for (let car = 0; car < 5; car++) {
      const x = trainX + car * 50;
      paint('#c8ccd8', x, 67, 48, 7);
      paint('#3fa34d', x, 71, 48, 1.5);
      paint('#e8ecf4', x, 67, 48, 0.5);
      for (let window = 0; window < 5; window++) paint('#9fd8ff', x + 3 + window * 9, 68, 6, 2.5);
      paint('#55556a', x + 48, 69, 2, 4);
    }
    ctx.restore();
  }
}

/** Neon signs, the station sign, the kerb and the two pedestrian lights. */
function drawStreetFront(): void {
  const green = game.screen !== 'play' || game.phase === 'cross' || game.phase === 'aim';
  neon(21, 42, 31, '#ff4a7a', 4);
  neon(78, 46, 24, '#3aff7a', 3);
  neon(104, 44, 31, '#4aa3ff', 4);
  neon(148, 50, 24, '#ffd84a', 3);
  paint('#ffd84a', 84, 32, 24, 8);
  paint('#e23b4e', 86, 34, 20, 4);
  paint('#1e5a30', 51, 77, 58, 11);
  paint('#2f8f4a', 52, 78, 56, 9);
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e6';
  ctx.fillText('SHIBUYA', 80, 87);
  paint('#4a4560', 0, 88, W, 4);
  paint('#8a8aa0', 0, 91, W, 1);
  signal(8, green);
  signal(142, green);
}

/** The scramble itself: asphalt, zebra on all four sides and the famous diagonal. */
function drawCrossing(): void {
  paint('#262633', 0, 92, W, 116);
  for (const [glowX, glowColour] of NEON_GLOW) paint(glowColour, glowX, 92, 10, 116);
  // worn asphalt: fine speckles at the canvas's real resolution
  for (let speck = 0; speck < 170; speck++)
    paint(
      speck % 3 !== 0 ? '#2e2e3d' : '#1e1e29',
      ((speck * 37) % W) + (speck % 4) * 0.25,
      92 + ((speck * 53) % 116) + (speck % 2) * 0.5,
      0.5,
      0.25,
    );
  for (let x = 22; x < 138; x += 8) {
    zebraBar(x, 94, 5, 13);
    zebraBar(x, 193, 5, 13);
  }
  for (let y = 110; y < 190; y += 7) {
    zebraBar(2, y, 15, 4);
    zebraBar(143, y, 15, 4);
  }
  for (let stripe = 0; stripe < 19; stripe++)
    zebraBar(Math.round(28 + stripe * 5.6) - 9, 186 - stripe * 4, 18, 2.5);
  // stop lines where the traffic waits
  paint(ZEBRA, 19, 108, 1.5, 83);
  paint(ZEBRA, 139.5, 108, 1.5, 83);
}

/** The near pavement, with its tactile paving, and the faithful dog by the station. */
function drawPavement(): void {
  paint('#4a4560', 0, 208, W, 32);
  paint('#8a8aa0', 0, 208, W, 1);
  paint('#b4b4c8', 0, 208, W, 0.25);
  paint('#2c2940', 0, 209, W, 0.5);
  paint('#c79a20', 0, 212, W, 2);
  paint('#e8c040', 0, 212, W, 0.5);
  for (let x = 1; x < W; x += 3) paint('#a07a10', x, 213, 1, 0.5); // tactile paving studs
  for (let x = 4; x < W; x += 12) paint('#3a3550', x, 216, 1, 24);
  paint('#3a3550', 0, 226, W, 1);
  // the dog's plinth...
  paint('#2c2940', 2, 238, 16, 2);
  paint('#8a8aa0', 4, 229, 12, 10);
  paint('#b4b4c8', 4, 229, 12, 1);
  paint('#6a6a84', 4, 238, 12, 1);
  paint('#55556a', 6, 232, 8, 1);
  paint('#55556a', 6, 234, 6, 1);
  // ...and the dog, waiting as ever: now and then he tilts his head, and a perfect shot gets
  // his tail going
  const dogFrame =
    game.hachiko > 0
      ? 2 + blink(8)
      : game.time % 7 > 6.2
        ? 4 + blink(3)
        : game.time % 4 > 3.8
          ? 1
          : 0;
  if (ready(dogImg))
    ctx.drawImage(dogImg, dogFrame * 16 * SCALE, 0, 16 * SCALE, 17 * SCALE, 2, 213, 16, 17);
}

/* ---------- the people ---------- */

/** The blinking corner brackets that mark the photo spot while she crosses. */
function drawSpotMarker(): void {
  const colour = blinkOn(4) ? '#ffd84a' : '#c79a20';
  paint(colour, SPOT_X - 9, SPOT_Y - 3, 4, 1);
  paint(colour, SPOT_X - 9, SPOT_Y - 3, 1, 3);
  paint(colour, SPOT_X + 5, SPOT_Y - 3, 4, 1);
  paint(colour, SPOT_X + 8, SPOT_Y - 3, 1, 3);
  paint(colour, SPOT_X - 9, SPOT_Y + 3, 4, 1);
  paint(colour, SPOT_X - 9, SPOT_Y + 1, 1, 3);
  paint(colour, SPOT_X + 5, SPOT_Y + 3, 4, 1);
  paint(colour, SPOT_X + 8, SPOT_Y + 1, 1, 3);
}

/** A walker with its feet on line y, facing the way its lane walks, swinging between its two frames. */
function drawPed(ped: Pedestrian, y: number, direction: number): void {
  const sheet = direction < 0 ? pedSheetLeft() : ready(pedImg) ? pedImg : null;
  if (!sheet) return;
  const frame = ped.kind * 2 + (Math.floor(game.time * 6 + ped.stride) % 2);
  ctx.drawImage(
    sheet,
    (direction < 0 ? PED_FRAMES - 1 - frame : frame) * PED_FRAME_W,
    0,
    PED_FRAME_W,
    PED_FRAME_H,
    Math.round(ped.x * 4) / 4 - PED_W / 2,
    y - PED_H,
    PED_W,
    PED_H,
  );
}

/** A car; the sprite faces right, so cars driving left are mirrored. */
function drawCar(car: Car): void {
  if (!ready(taxiImg)) return;
  const sourceWidth = CAR_W * SCALE,
    sourceHeight = CAR_H * SCALE;
  if (car.velocity > 0)
    ctx.drawImage(
      taxiImg,
      car.sprite * sourceWidth,
      0,
      sourceWidth,
      sourceHeight,
      Math.round(car.x),
      car.y - CAR_H,
      CAR_W,
      CAR_H,
    );
  else {
    ctx.save();
    ctx.translate(Math.round(car.x) + CAR_W, car.y - CAR_H);
    ctx.scale(-1, 1);
    ctx.drawImage(
      taxiImg,
      car.sprite * sourceWidth,
      0,
      sourceWidth,
      sourceHeight,
      0,
      0,
      CAR_W,
      CAR_H,
    );
    ctx.restore();
  }
}

/** Something drawn in the crowd pass, at the depth of its feet line. */
type CrowdEntity =
  | { depth: number; kind: 'ped'; ped: Pedestrian; direction: number }
  | { depth: number; kind: 'car'; car: Car };

function byDepth(left: CrowdEntity, right: CrowdEntity): number {
  return left.depth - right.depth;
}

/** The crowd and the traffic, back to front. */
function drawCrowd(): void {
  const entities: CrowdEntity[] = [];
  for (const lane of game.lanes)
    for (const ped of lane.peds)
      entities.push({ depth: lane.y, kind: 'ped', ped, direction: lane.direction });
  for (const lane of game.backLanes)
    for (const ped of lane.peds)
      entities.push({ depth: lane.y, kind: 'ped', ped, direction: lane.direction });
  for (const car of game.cars) entities.push({ depth: car.y, kind: 'car', car });
  entities.sort(byDepth);
  for (const entity of entities) {
    if (entity.kind === 'ped') drawPed(entity.ped, entity.depth, entity.direction);
    else drawCar(entity.car);
  }
}

/** Easter egg: a stranger pops up behind her shoulder with a peace sign (cycling three frames). */
function drawPeace(): void {
  if (game.peace <= 0 || !ready(bomberImg)) return;
  const frame = Math.floor(game.time * 3) % 3;
  ctx.drawImage(
    bomberImg,
    frame * 17 * SCALE,
    0,
    17 * SCALE,
    12 * SCALE,
    Math.round(game.herX) + 1,
    Math.round(game.herY) - 42,
    17,
    12,
  );
}

/** One crow frame at (x, y), mirrored when it faces left. */
function drawCrowFrame(
  sheet: HTMLCanvasElement,
  frame: number,
  x: number,
  y: number,
  direction: number,
): void {
  const sourceSize = CROW_SIZE * SCALE;
  if (direction > 0)
    ctx.drawImage(sheet, frame * sourceSize, 0, sourceSize, sourceSize, x, y, CROW_SIZE, CROW_SIZE);
  else {
    ctx.save();
    ctx.translate(x + CROW_SIZE, y);
    ctx.scale(-1, 1);
    ctx.drawImage(sheet, frame * sourceSize, 0, sourceSize, sourceSize, 0, 0, CROW_SIZE, CROW_SIZE);
    ctx.restore();
  }
}

/**
 * The crow: perched on a signal (shifting about, a caw, then crouching to go), then flapping
 * through the frame (gliding as it swoops down off the signal).
 */
function drawCrow(): void {
  const crow = game.crow;
  if (!crow || crow.state === 'wait') return;
  const sheet = crowSheet();
  if (!sheet) return;
  let frame: number;
  if (crow.state === 'perch')
    frame =
      crow.elapsed > CROW_PERCH - 0.25
        ? CROW_FRAME.TAKEOFF
        : crow.elapsed > CROW_PERCH - 0.7
          ? CROW_FRAME.CAW + blink(6)
          : CROW_FRAME.PERCH + blink(1.5);
  else if (crow.elapsed < CROW_DIVE)
    frame = crow.elapsed < 0.12 ? CROW_FRAME.TAKEOFF + 1 : CROW_FRAME.GLIDE;
  else frame = CROW_FRAME.FLAP + (Math.floor(game.time * 12) % 4);
  drawCrowFrame(sheet, frame, Math.round(crow.x), Math.round(crow.y), crow.direction);
}

/** The omamori charm, glinting where she'd stand in its lane, while she crosses. */
function drawOmamori(): void {
  const step = game.charmStep;
  if (step === 0 || game.screen !== 'play' || game.phase !== 'cross' || !ready(charmImg)) return;
  // (where stepPos(step) puts her, without making an array every frame)
  const laneY = itemAt(LANE_Y, step - 1),
    x = Math.round((START_X + ((SPOT_X - START_X) * step) / SPOT_STEP) * 4) / 4 - 5,
    y = laneY - 12 - blink(3) * 0.5;
  paint(SHADE, x + 2, laneY - 1, 6, 1);
  ctx.drawImage(charmImg, (Math.floor(game.time * 6) % 6) * 40, 0, 40, 48, x, y, 10, 12);
}

/** A used charm burning up (and crumbling to ash) where it saved her. */
function drawBurn(): void {
  const burn = game.burn;
  if (!burn || !ready(burnImg)) return;
  const frame = Math.min(BURN_FRAMES - 1, Math.floor((burn.elapsed / BURN_TIME) * BURN_FRAMES));
  ctx.drawImage(
    burnImg,
    frame * 64,
    0,
    64,
    72,
    Math.round(burn.x) - 8,
    Math.round(burn.y) - 18,
    16,
    18,
  );
}

/** Which of her frames to draw: the sheet, the frame on it, its width and if it's mirrored. */
interface HerLook {
  sheet: HTMLImageElement;
  frame: number;
  width: number;
  mirrored: boolean;
}

/** Her frame for this moment. Reads `game` only. */
function herLook(): HerLook {
  const playing = game.screen === 'play',
    shot = game.shot,
    crow = game.crow;
  if (!playing) {
    // idling on the title: shifting her weight, and blinking now and then
    if (game.time % 3.2 > 3.05)
      return { sheet: herPoseImg, frame: HER_POSE.BLINK, width: 32, mirrored: false };
    return {
      sheet: herImg,
      frame: blinkOn(2.5) ? HER_FRAME.STEP : HER_FRAME.FRONT,
      width: 26,
      mirrored: false,
    };
  }
  if (game.stunned > 0)
    return { sheet: herPoseImg, frame: HER_POSE.STUMBLE + blink(8), width: 32, mirrored: false };
  if (game.phase === 'red' && isMoving())
    return { sheet: herPoseImg, frame: HER_POSE.RUN, width: 32, mirrored: true }; // back to the kerb
  if (game.phase === 'aim') {
    // the crow catches her eye; otherwise she poses for him
    if (crow?.state === 'fly')
      return {
        sheet: herPoseImg,
        frame: HER_POSE.LOOK_UP,
        width: 32,
        mirrored: crow.x < game.herX,
      };
    return { sheet: herPoseImg, frame: HER_POSE.PEACE, width: 32, mirrored: false };
  }
  if (game.phase === 'result') {
    const great = shot !== null && shot.base >= 100 && !shot.bomb;
    return {
      sheet: herImg,
      frame: great ? HER_FRAME.CHEER : HER_FRAME.FRONT,
      width: 26,
      mirrored: false,
    };
  }
  if (game.charmPose > 0 && !isMoving())
    return { sheet: herPoseImg, frame: HER_POSE.CHARM, width: 32, mirrored: false };
  return { sheet: herImg, frame: HER_FRAME.AWAY, width: 26, mirrored: false };
}

/** Her: she walks away from us into the crowd, then turns round for the photo. */
function drawHer(): void {
  const playing = game.screen === 'play',
    posing = playing && (game.phase === 'aim' || game.phase === 'result'),
    look = herLook(),
    sheet = look.sheet,
    width = look.width,
    x = Math.round(game.herX * 2) / 2,
    y = Math.round(game.herY * 2) / 2,
    hop = isMoving() ? blink(14) : 0;
  if (!ready(sheet)) return;
  ctx.save();
  ctx.translate(x, y - hop);
  if (look.mirrored) ctx.scale(-1, 1);
  const sourceWidth = width * SCALE,
    sourceHeight = HER_H * SCALE;
  ctx.drawImage(
    sheet,
    look.frame * sourceWidth,
    0,
    sourceWidth,
    sourceHeight,
    -width / 2,
    2 - HER_H,
    width,
    HER_H,
  );
  ctx.restore();
  // dark clothes in a dark crowd: a little marker bobs over her head while she crosses
  if (playing && !posing) {
    const markerY = y - 44 - hop - blink(4);
    paint('#0d0a1a', x - 3, markerY - 1, 7, 3);
    paint('#0d0a1a', x - 2, markerY + 2, 5, 1);
    paint('#0d0a1a', x - 1, markerY + 3, 3, 1);
    paint('#ffd84a', x - 2, markerY, 5, 1);
    paint('#ffd84a', x - 1, markerY + 1, 3, 1);
    paint('#ffd84a', x, markerY + 2, 1, 1);
  }
}

/**
 * Him, in the bottom-right corner with his camera: to his eye while aiming, then checking the
 * shot; thrilled by a good one, annoyed by a miss or a photobomb, startled by a bump, the red
 * light or a crow in the picture.
 */
function drawHim(): void {
  const playing = game.screen === 'play',
    // the shot, while its result is showing
    result = playing && game.phase === 'result' ? game.shot : null;
  let sheet = himCamImg,
    frame = HIM_CAM.WATCH;
  if (playing && game.phase === 'aim') frame = HIM_CAM.AIM;
  else if (result && result.points >= 200) {
    sheet = himImg;
    frame = HIM_FRAME.THRILLED;
  } else if (result && (result.bomb || result.base === 0)) frame = HIM_CAM.ANNOYED;
  else if (result?.crow === true) frame = HIM_CAM.SURPRISED;
  else if (result) frame = HIM_CAM.CHECK;
  else if (playing && (game.stunned > 0 || game.phase === 'red')) frame = HIM_CAM.SURPRISED;
  if (!ready(sheet)) return;
  const sourceWidth = HIM_W * SCALE,
    sourceHeight = HIM_H * SCALE;
  ctx.drawImage(
    sheet,
    frame * sourceWidth,
    0,
    sourceWidth,
    sourceHeight,
    125,
    205 + blink(2) * 0.5,
    HIM_W,
    HIM_H,
  );
  if (sheet === himImg) {
    // the thrilled frame has no camera in his hands: it hangs at his chest
    paint('#0d0a1a', 121, 228, 12, 8);
    paint('#55556a', 122, 229, 10, 6);
    paint('#0d0a1a', 124, 230, 5, 4);
    paint('#9fd8ff', 125, 231, 3, 2);
    paint('#e23b4e', 130, 229, 1, 1);
    paint('#0d0a1a', 123, 227, 3, 1);
  }
}

function drawParticles(): void {
  for (const particle of game.particles) {
    const x = Math.round(particle.x),
      y = Math.round(particle.y);
    if (particle.heart === true) {
      paint(particle.color, x, y, 2, 1);
      paint(particle.color, x + 3, y, 2, 1);
      paint(particle.color, x, y + 1, 5, 2);
      paint(particle.color, x + 1, y + 3, 3, 1);
      paint(particle.color, x + 2, y + 4, 1, 1);
    } else paint(particle.color, x, y, 2, 2);
  }
}

/* ---------- the camera ---------- */

/** Develops the requested photo from what is on screen right now, before any overlay. */
function capturePhoto(shot: Shot): void {
  game.captureShot = false;
  const photo = document.createElement('canvas');
  photo.width = FRAME_W * SCALE;
  photo.height = FRAME_H * SCALE;
  const pen = context2d(photo);
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, photo.width, photo.height);
  try {
    pen.drawImage(
      canvas,
      Math.round((shot.x - FRAME_W / 2) * SCALE),
      Math.round((shot.y - FRAME_H / 2) * SCALE),
      FRAME_W * SCALE,
      FRAME_H * SCALE,
      0,
      0,
      FRAME_W * SCALE,
      FRAME_H * SCALE,
    );
  } catch {
    /* a tainted or lost canvas: the photo stays black */
  }
  if (shot.purikura) decoratePurikura(pen, photo.width, photo.height);
  shot.image = photo;
}

/** Easter egg: a perfect clean shot develops as a photo-booth sticker, all frames and sparkles. */
function decoratePurikura(pen: CanvasRenderingContext2D, width: number, height: number): void {
  const paintPhoto = pixelPainter(pen);
  paintPhoto('#ff9ab8', 0, 0, width, 8);
  paintPhoto('#ff9ab8', 0, height - 8, width, 8);
  paintPhoto('#ff9ab8', 0, 0, 8, height);
  paintPhoto('#ff9ab8', width - 8, 0, 8, height);
  paintPhoto('#fff6e6', 8, 8, width - 16, 2);
  paintPhoto('#fff6e6', 8, height - 10, width - 16, 2);
  for (let dot = 0; dot < 12; dot++)
    paintPhoto(
      dot % 2 !== 0 ? '#ffd84a' : '#fff6e6',
      4 + dot * 14,
      dot % 2 !== 0 ? 2 : height - 6,
      4,
      4,
    );
  // stickers round the edges, kept clear of her in the middle
  if (!ready(stickerImg)) return;
  for (const [sticker, stickerX, stickerY] of PURIKURA_STICKERS)
    pen.drawImage(
      stickerImg,
      sticker * 40,
      0,
      40,
      40,
      stickerX < 0 ? width + stickerX : stickerX,
      stickerY < 0 ? height + stickerY : stickerY,
      40,
      40,
    );
}
/** [sticker, x, y] on the 160x192 photo; negative x/y count from the right/bottom edge. */
const PURIKURA_STICKERS: readonly (readonly [number, number, number])[] = [
  [0, 10, 12], // pink heart
  [2, -50, 10], // gold star
  [5, -48, 60], // bow
  [4, 12, -62], // sparkles
  [7, -50, -54], // cat
  [6, 14, 70], // flower
];

/** The viewfinder: the world dimmed outside it, corner brackets, a crosshair and a REC dot. */
function drawViewfinder(): void {
  const left = Math.round(game.finderX - FRAME_W / 2),
    top = Math.round(game.finderY - FRAME_H / 2),
    onTarget = Math.abs(game.finderX - SPOT_X) <= 7 && Math.abs(game.finderY - AIM_Y) <= 7,
    colour = onTarget ? '#ffd84a' : '#fff6e6';
  paint(SHADE, 0, 24, W, top - 24);
  paint(SHADE, 0, top + FRAME_H, W, H - top - FRAME_H);
  paint(SHADE, 0, top, left, FRAME_H);
  paint(SHADE, left + FRAME_W, top, W - left - FRAME_W, FRAME_H);
  paint(colour, left, top, 8, 2);
  paint(colour, left, top, 2, 8);
  paint(colour, left + FRAME_W - 8, top, 8, 2);
  paint(colour, left + FRAME_W - 2, top, 2, 8);
  paint(colour, left, top + FRAME_H - 2, 8, 2);
  paint(colour, left, top + FRAME_H - 8, 2, 8);
  paint(colour, left + FRAME_W - 8, top + FRAME_H - 2, 8, 2);
  paint(colour, left + FRAME_W - 2, top + FRAME_H - 8, 2, 8);
  paint(colour, left + FRAME_W / 2 - 2, top + FRAME_H / 2, 5, 1);
  paint(colour, left + FRAME_W / 2, top + FRAME_H / 2 - 2, 1, 5);
  if (blinkOn(2)) paint('#e23b4e', left + 4, top + 4, 2, 2);
}

function drawPopups(): void {
  for (const popup of game.popups)
    shadowText(popup.text, Math.round(popup.x), Math.round(popup.y), popup.color);
}

/** The shot's polaroid slides up, then shows its points and any CLEAN/PHOTOBOMB note. */
function drawPolaroid(shot: Shot, image: HTMLCanvasElement): void {
  const slide = 1 - Math.min(1, shot.age / 0.25),
    polaroidTop = Math.round(52 + slide * slide * 190);
  paint('rgba(13,10,26,.6)', 0, 24, W, H);
  paint('#000', SPOT_X - 32, polaroidTop + 2, 68, 92);
  paint('#fff6e6', SPOT_X - 34, polaroidTop, 68, 92);
  ctx.drawImage(image, SPOT_X - 30, polaroidTop + 4, 60, 72);
  ctx.fillStyle = shot.base >= 300 ? '#e23b4e' : '#1b1530';
  ctx.fillText(t(shot.grade), SPOT_X + 1, polaroidTop + 88);
  // a weak shot offers a retake, above the polaroid (clear of the notes below it)
  if (shot.retake && shot.age > RETAKE_GRACE) {
    const button = RETAKE_BTN;
    paint('#000', button.x + 1, button.y + 1, button.width, button.height);
    paint(blinkOn(4) ? '#3aff7a' : '#8fd14f', button.x, button.y, button.width, button.height);
    ctx.fillStyle = '#1b1530';
    ctx.fillText(t('RETAKE'), SPOT_X, button.y + button.height - 4);
  }
  if (shot.age > 0.3) {
    shadowText(`+${String(shot.points)}`, SPOT_X, polaroidTop + 106, '#ffd84a');
    // the notes come in one by one
    const shown = Math.min(shot.notes.length, Math.floor((shot.age - 0.3) / 0.2) + 1);
    for (let line = 0; line < shown; line++) {
      const [text, colour] = itemAt(shot.notes, line);
      shadowText(text, SPOT_X, polaroidTop + 118 + line * 11, colour);
    }
  }
}

/* ---------- the HUD ---------- */

/** A photo's colour on the film counter (`photo` is undefined for a shot not yet taken). */
function counterColour(photo: Photo | undefined, index: number): string {
  if (!photo) return index === game.round && blinkOn(3) ? '#8a8aa0' : '#3a3550';
  if (photo.grade === 'RED') return '#e23b4e';
  if (photo.base >= 300) return '#ffd84a';
  if (photo.base >= 100) return '#8fd14f';
  return photo.base !== 0 ? '#4aa3ff' : '#55556a';
}

/** This round's request under the timer: green while the shot would get it right now. */
function drawRequest(): void {
  const request = game.request;
  if (!request || (game.phase !== 'cross' && game.phase !== 'aim')) return;
  const live = game.phase === 'aim' && requestMet(request, game.finderX, liveClean(game.finderX));
  // a combo is pink until both halves line up
  const idle = 'parts' in request ? '#ff9ab8' : '#ffd84a';
  shadowText(request.label, W / 2, 31, live ? (blinkOn(6) ? '#3aff7a' : '#8fd14f') : idle);
}

/** The walk-signal timer bar, the film counter and the charms she carries. */
function drawTimerAndFilm(): void {
  const red = game.phase === 'red' || game.phase === 'result',
    low = game.timeLeft < 3;
  paint('#000', 53, 4, 64, 9);
  paint('#fff6e6', 54, 5, 62, 7);
  paint('#1b1530', 55, 6, 60, 5);
  paint(
    red ? '#e23b4e' : low && blinkOn(6) ? '#ff4a5e' : low ? '#ff7a45' : '#3aff7a',
    55,
    6,
    red && game.phase === 'red' ? 60 : Math.round((60 * game.timeLeft) / game.lightTime),
    5,
  );
  // an extra frame squeezes the counter up so it stays clear of the timer bar
  const pitch = game.shots > SHOTS ? 8 : 9;
  for (let index = 0; index < game.shots; index++) {
    paint('#000', 3 + index * pitch, 14, pitch - 1, 7);
    paint(counterColour(game.photos[index], index), 4 + index * pitch, 15, pitch - 3, 5);
  }
  // (banked at the end of the roll, so they leave the HUD then)
  if (game.screen === 'play')
    for (let index = 0; index < game.charm; index++)
      ctx.drawImage(charmImg, 0, 0, 40, 48, 4 + game.shots * pitch + index * 7, 14, 6, 7);
}

/* ---------- one frame ---------- */

function draw(): void {
  const playing = game.screen === 'play';
  ctx.save();
  if (game.shake > 0)
    ctx.translate(
      Math.round((Math.random() - 0.5) * 4) / 2,
      Math.round((Math.random() - 0.5) * 4) / 2,
    );
  drawSkyline();
  drawBridge();
  drawStreetFront();
  drawCrossing();
  drawPavement();
  if (game.phase === 'cross' && game.stepIndex < SPOT_STEP && game.screen !== 'over')
    drawSpotMarker();
  drawCrowd();
  drawOmamori();
  drawPeace();
  drawHer(); // the star is never hidden behind the crowd
  drawBurn();
  drawParticles();
  drawCrow();
  if (game.captureShot && game.shot) capturePhoto(game.shot);
  drawHim();
  ctx.font = FONT;
  ctx.textAlign = 'center';
  if (playing && game.phase === 'aim') drawViewfinder();
  drawPopups();
  if (playing && game.phase === 'result' && game.shot?.image)
    drawPolaroid(game.shot, game.shot.image);
  if (game.flash > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, game.flash * 4).toFixed(2) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (game.screen !== 'title') drawTimerAndFilm();
  if (playing) drawRequest();
  ctx.restore();
}

/* ---------- the developed roll, on the ROLL DONE panel ---------- */

const POLAROID_W = 72,
  POLAROID_H = 92;

const ROLL_W = 232, // the roll canvas in its own pixels (it is 2x)
  ROLL_H = 196,
  ROLL_PITCH_X = 76, // a polaroid and its gap
  ROLL_PITCH_Y = 96;

/**
 * The polaroids in two rows (three and three, or four and three with an extra frame, shrunk to
 * fit and centred); a red-light round shows RED LIGHT instead of a photo.
 */
function drawRoll(rollCanvas: HTMLCanvasElement, photos: readonly Photo[]): void {
  const pen = context2d(rollCanvas),
    count = Math.max(SHOTS, photos.length),
    perRow = Math.ceil(count / 2),
    shrink = Math.min(1, (ROLL_W - 4) / (perRow * ROLL_PITCH_X)),
    top = (ROLL_H - shrink * (ROLL_PITCH_Y + POLAROID_H)) / 2;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, rollCanvas.width, rollCanvas.height);
  pen.imageSmoothingEnabled = false;
  pen.font = FONT;
  pen.textAlign = 'center';
  for (let index = 0; index < count; index++) {
    const photo = photos[index],
      row = index < perRow ? 0 : 1,
      column = row !== 0 ? index - perRow : index,
      inRow = row !== 0 ? count - perRow : perRow,
      left = (ROLL_W - shrink * ((inRow - 1) * ROLL_PITCH_X + POLAROID_W)) / 2;
    // each polaroid is drawn at full size in its own scaled frame
    pen.setTransform(
      2 * shrink,
      0,
      0,
      2 * shrink,
      2 * (left + column * ROLL_PITCH_X * shrink),
      2 * (top + row * ROLL_PITCH_Y * shrink),
    );
    pen.fillStyle = '#000';
    pen.fillRect(2, 2, POLAROID_W, POLAROID_H);
    pen.fillStyle = '#fff6e6';
    pen.fillRect(0, 0, POLAROID_W, POLAROID_H);
    pen.fillStyle = '#1b1530';
    pen.fillRect(6, 6, 60, 72);
    if (photo?.image) pen.drawImage(photo.image, 6, 6, 60, 72);
    else {
      pen.fillStyle = '#e23b4e';
      pen.fillText(t('RED'), 36, 40);
      pen.fillText(t('LIGHT'), 36, 52);
    }
    pen.fillStyle = photo?.grade === 'PERFECT!' ? '#e23b4e' : '#1b1530';
    pen.fillText(photo ? String(photo.points) : '-', 37, 89);
  }
}

/* ================= rules, input and menus ================= */

const stage = byId('stage');
const elScore = byId('score');
const elTitle = byId('title');
const elOver = byId('over');
const reduceMotion = prefersReducedMotion();
const bestStore = bestScore(BEST_KEY);

let best = bestStore.read();
let level: Level = itemAt(LEVELS, 0);

/* ---------- scoring tables ---------- */

// how far (px) the viewfinder's centre is from perfect -> base points and grade
const GRADES: readonly { within: number; base: number; grade: Grade }[] = [
  { within: 4, base: 300, grade: 'PERFECT!' },
  { within: 8, base: 200, grade: 'GREAT!' },
  { within: 15, base: 100, grade: 'NICE' },
  { within: 24, base: 40, grade: 'CROPPED' },
];
const MISSED: { base: number; grade: Grade } = { base: 0, grade: 'MISSED!' };
const CLEAN_BONUS = 50; // no walker inside the frame
const SECOND_BONUS = 5; // per whole second left on the walk signal
const REQUEST_BONUS = 100; // the shot got this round's request (it must be framed, not MISSED)
const STREAK_BONUS = 50; // per shot of the streak before this one
const STREAK_GRADE = 100; // NICE or better, without a photobomb, keeps the streak going
const QUICK_SECONDS = 5;
const CROW_BONUS = 75; // the crow flying through the frame (it must be framed, not MISSED)
const COMBO_BONUS = 250; // both halves of a combo request in one shot (instead of REQUEST_BONUS)
const COMBO_FROM = 2; // the first round (from 0) that can ask for a combo
const COMBO_CHANCE = 0.4;
const COMBO_QUICK_LIGHT = QUICK_SECONDS + 6; // the light a combo with QUICK needs (s)
const COMBO_LEAD = 3; // seconds into the round before a timed combo is checked (crossing, replay)

/**
 * Shot requests: one per round, shown under the timer. Each asks for something that only lines
 * up now and then, so it's a choice: wait for it (and lose seconds, or the light) or just shoot.
 * `met(frameX, clean)` is read at the snap; `can()` says if it's fair to ask for this round. `tag`
 * names it in a combo; `at(time)` (timed requests only) says if it lines up at that time.
 */
const REQUESTS: readonly SingleRequest[] = [
  {
    label: t('GET THE TRAIN'),
    short: t('TRAIN'),
    tag: t('TRAIN'),
    met: trainInView,
    at: trainInViewAt,
  },
  {
    label: t('HEART ON SCREEN'),
    short: t('HEART'),
    tag: t('HEART'),
    met: function (): boolean {
      return bigScreenAd() === AD.HEART && game.replay <= 0;
    },
    at: function (time: number): boolean {
      return bigScreenAdAt(time) === AD.HEART;
    },
  },
  {
    label: t('GET A COSPLAYER'),
    short: t('COSPLAYER'),
    tag: t('COSPLAY'),
    met: function (frameX: number): boolean {
      return cosplayerInFrame(frameX);
    },
  },
  {
    label: t('NOBODY ELSE'),
    short: t('SOLO'),
    tag: t('SOLO'),
    met: function (_frameX: number, clean: boolean): boolean {
      return clean;
    },
  },
  {
    label: t('{n} SECONDS LEFT', { n: QUICK_SECONDS }),
    short: t('QUICK'),
    tag: t('QUICK'),
    met: function (): boolean {
      return game.timeLeft >= QUICK_SECONDS;
    },
    can: function (): boolean {
      return game.lightTime >= QUICK_SECONDS + 4;
    },
  },
];

const QUICK = itemAt(REQUESTS, 4);

/**
 * Combo requests: every pair of different requests, labelled 'TRAIN + SOLO'. Both halves must line
 * up at the snap. `comboFair` says which of them are fair to ask for in a round.
 */
const COMBOS: ComboRequest[] = [];
for (const [firstIndex, first] of REQUESTS.entries())
  for (const second of REQUESTS.slice(firstIndex + 1))
    COMBOS.push({
      label: first.tag + ' + ' + second.tag,
      short: t('COMBO'),
      parts: [first, second],
    });

function requestMet(request: ShotRequest, frameX: number, clean: boolean): boolean {
  if ('parts' in request)
    return request.parts[0].met(frameX, clean) && request.parts[1].met(frameX, clean);
  return request.met(frameX, clean);
}

/**
 * True if a combo can be got this round: QUICK only on a long light and never with a timed
 * request (it may not line up before 5 s are left); two timed requests only if they overlap for
 * half a second while the light is green, after she has had time to cross.
 */
function comboFair(combo: ComboRequest): boolean {
  const [first, second] = combo.parts;
  if (first === QUICK || second === QUICK)
    return game.lightTime >= COMBO_QUICK_LIGHT && !first.at && !second.at;
  if (!first.at && !second.at) return true;
  // the timed half (or both) must hold for half a second in a row while the light is usable:
  // sample every 0.1 s and count the samples in a row where both line up
  let run = 0;
  for (let offset = COMBO_LEAD; offset < game.lightTime - 0.5; offset += 0.1) {
    const sampleTime = game.time + offset;
    run =
      (!first.at || first.at(sampleTime)) && (!second.at || second.at(sampleTime)) ? run + 1 : 0;
    if (run >= 5) return true;
  }
  return false;
}

/** True if a cosplayer is inside a viewfinder centred at frameX (the two near lanes or the back lanes). */
function cosplayerInFrame(frameX: number): boolean {
  for (const lane of [itemAt(game.lanes, 3), itemAt(game.lanes, 4)].concat(game.backLanes))
    for (const ped of lane.peds)
      if (ped.cosplay && Math.abs(ped.x - frameX) < FRAME_W / 2) return true;
  return false;
}

/** True if no walker in the two near lanes is inside a viewfinder centred at frameX. */
function liveClean(frameX: number): boolean {
  for (const lane of [itemAt(game.lanes, 3), itemAt(game.lanes, 4)])
    for (const ped of lane.peds) if (Math.abs(ped.x - frameX) < FRAME_W / 2 + 4) return false;
  return true;
}

/** A request for the round (from COMBO_FROM, sometimes a combo), never the same one twice running. */
function pickRequest(): void {
  let options: readonly ShotRequest[] | null = null;
  if (game.round >= COMBO_FROM && luck() < COMBO_CHANCE)
    options = COMBOS.filter(function (combo) {
      return combo !== game.lastRequest && comboFair(combo);
    });
  if (options === null || options.length === 0)
    options = REQUESTS.filter(function (request) {
      return request !== game.lastRequest && (!request.can || request.can());
    });
  game.request = itemAt(options, Math.floor(luck() * options.length));
  game.lastRequest = game.request;
}

// final score -> rank on the ROLL DONE panel
const RANKS = [
  { below: 600, rank: t('LOST TOURIST') },
  { below: 1200, rank: t('SNAPSHOOTER') },
  { below: 1800, rank: t('STREET PRO') },
  { below: 2500, rank: t('COVER SHOT') },
];
const TOP_RANK = t('SCRAMBLE LEGEND');

function rankFor(score: number): string {
  for (const entry of RANKS) if (score < entry.below) return entry.rank;
  return TOP_RANK;
}

/* ---------- effects: floating text and particles ---------- */

/** Floating text, kept inside the screen (8px text is ~4px per character either side). */
function pop(x: number, y: number, text: string, color: string, life?: number): void {
  const half = 4 + text.length * 4;
  game.popups.push({
    // text too wide to fit is centred rather than clamped past the far edge
    x: half * 2 > W ? W / 2 : Math.max(half, Math.min(W - half, x)),
    y: y,
    text: text,
    color: color,
    life: life ?? 0.9,
  });
}

/** `count` sparks thrown up from (x, y), coloured in turn from `colors`. */
function burst(x: number, y: number, colors: readonly string[], count: number, up?: number): void {
  for (let index = 0; index < count; index++)
    game.particles.push({
      x: x,
      y: y,
      velocityX: (Math.random() - 0.5) * 70,
      velocityY: -Math.random() * (up ?? 60) - 10,
      life: 0.5 + Math.random() * 0.3,
      color: itemAt(colors, index % colors.length),
    });
}

/** `count` little hearts that float up around (x, y). */
function hearts(x: number, y: number, count: number): void {
  for (let index = 0; index < count; index++)
    game.particles.push({
      x: x + (Math.random() - 0.5) * 36,
      y: y + (Math.random() - 0.5) * 14,
      velocityX: (Math.random() - 0.5) * 24,
      velocityY: -25 - Math.random() * 35,
      life: 0.9 + Math.random() * 0.5,
      color: index % 2 !== 0 ? '#ff4a7a' : '#ff9ab8',
      heart: true,
    });
}

/* ---------- the crowd ---------- */

/** Distance to the next walker in a lane: the lanes she crosses get busier each round. */
function gapFor(lane: Lane): number {
  return lane.near
    ? (Math.max(34, 54 - 3 * game.round) + Math.random() * 44) * level.gaps
    : 26 + Math.random() * 34;
}

function newPed(x: number): Pedestrian {
  const kind = pick(PEDS);
  return { x: x, kind: kind, stride: Math.random() * 2, cosplay: itemAt(PED_COSPLAY, kind) };
}

/** Fresh lanes, already full of walkers. Lanes alternate direction. */
function fillLanes(): void {
  const speeds = [22, 17, 26, 15, 20],
    backSpeeds = [12, 16, 11];
  game.lanes = [];
  game.backLanes = [];
  for (const [index, laneY] of LANE_Y.entries())
    game.lanes.push({
      y: laneY,
      direction: index % 2 !== 0 ? -1 : 1,
      speed: itemAt(speeds, index),
      peds: [],
      gap: 0,
      near: true,
    });
  for (const [index, laneY] of BACK_LANE_Y.entries())
    game.backLanes.push({
      y: laneY,
      direction: index % 2 !== 0 ? 1 : -1,
      speed: itemAt(backSpeeds, index),
      peds: [],
      gap: 0,
      near: false,
    });
  for (const lane of game.lanes.concat(game.backLanes)) {
    for (let x = -10 + Math.random() * 30; x < W + 10; x += gapFor(lane)) lane.peds.push(newPed(x));
    lane.gap = gapFor(lane) * Math.random();
  }
}

/** Walks a lane on at `speedFactor` times its speed; drops walkers off screen and, if `spawn`, adds new ones. */
function updateLane(lane: Lane, deltaSeconds: number, speedFactor: number, spawn: boolean): void {
  const distance = lane.speed * speedFactor * deltaSeconds;
  for (const ped of lane.peds) ped.x += lane.direction * distance;
  lane.peds = lane.peds.filter(function (ped) {
    return ped.x > -12 && ped.x < W + 12;
  });
  if (spawn) {
    lane.gap -= distance;
    if (lane.gap <= 0) {
      lane.peds.push(newPed(lane.direction > 0 ? -10 : W + 10));
      lane.gap = gapFor(lane);
    }
  }
}

/* ---------- her walk ---------- */

/** Where she stands after `step` steps: the kerb, a point in lane `step`, or the photo spot. */
function stepPos(step: number): [number, number] {
  return step <= 0
    ? [START_X, START_Y]
    : step >= SPOT_STEP
      ? [SPOT_X, SPOT_Y]
      : [START_X + ((SPOT_X - START_X) * step) / SPOT_STEP, itemAt(LANE_Y, step - 1)];
}

/** Starts a straight walk to `to` taking `duration` seconds. */
function moveTo(to: [number, number], duration: number): void {
  game.move = {
    fromX: game.herX,
    fromY: game.herY,
    toX: to[0],
    toY: to[1],
    elapsed: 0,
    duration: duration,
  };
}

function stepOn(): void {
  game.stepIndex++;
  moveTo(stepPos(game.stepIndex), 0.11);
  sfx.step(game.stepIndex);
}

/** True if a walker in the lane she's standing in is close enough to bump her. */
function bumped(): boolean {
  const step = game.stepIndex;
  if (step < 1 || step > LANE_Y.length || game.invincible > 0) return false;
  for (const ped of itemAt(game.lanes, step - 1).peds)
    if (Math.abs(ped.x - game.herX) < 6.5) return true;
  return false;
}

/** Knocked back a step: briefly stunned, then briefly safe. */
function knockBack(): void {
  game.stepIndex--;
  moveTo(stepPos(game.stepIndex), 0.15);
  game.stunned = 0.35;
  game.invincible = 1.2;
  game.queuedTap = false;
  sfx.bump();
  if (!reduceMotion) game.shake = 0.15;
  pop(game.herX, game.herY - 42, t('SUMIMASEN!'), '#ff7a8a');
  burst(game.herX, game.herY - 14, ['#fff', '#ffb0a0'], 6, 70);
}

/* ---------- the omamori charm ---------- */

/** A few gold sparks in a fixed ring (no Math.random: the crowd's sequence stays as it was). */
function charmSparkle(x: number, y: number): void {
  for (let spark = 0; spark < 6; spark++)
    game.particles.push({
      x: x,
      y: y,
      velocityX: Math.cos(spark * 1.047) * 40,
      velocityY: Math.sin(spark * 1.047) * 30 - 40,
      life: 0.6,
      color: spark % 2 !== 0 ? '#ffd84a' : '#fff6e6',
    });
}

/** She steps onto the charm and keeps it for a bump or photobomb (or the end of the roll). */
function collectCharm(): void {
  game.charm++;
  game.charmStep = 0;
  game.charmPose = 0.6;
  sfx.chime();
  pop(game.herX, game.herY - 42, t('OMAMORI!'), '#ffd84a');
  charmSparkle(game.herX, game.herY - 10);
}

/** The charm takes a bump for her: she keeps her step and is briefly safe. */
function charmSavesBump(): void {
  game.charm--;
  burnCharm();
  game.invincible = CHARM_SAFE;
  sfx.chime();
  pop(game.herX, game.herY - 42, t('SAVED!'), '#ffd84a');
  charmSparkle(game.herX, game.herY - 20);
}

/** The used charm goes up in flames beside her. */
function burnCharm(): void {
  game.burn = { x: game.herX + 10, y: game.herY - 14, elapsed: 0 };
}

/* ---------- the crow ---------- */

/** A crow for this round: it lands on either signal after 1-4 s (sooner on a short light). */
function newCrow(): Crow {
  const right = luck() < 0.5;
  return {
    state: 'wait',
    elapsed: 0,
    waitSeconds: 1 + luck() * clamp(game.lightTime - 6, 0, 3),
    direction: right ? -1 : 1, // it flies away from its signal, across the frame
    x: right ? 140 : 6, // on top of the signal boxes (see drawStreetFront)
    y: CROW_PERCH_Y,
    perchY: CROW_PERCH_Y,
    flightY: AIM_Y - 26 + luck() * 6, // its frame's top on its flight line, through the viewfinder band
  };
}

/**
 * The crow waits and perches only while the light is green, then hops off with a caw, swoops down
 * to its flight line and flies off the far side of the screen. It doesn't come back that round.
 */
function updateCrow(deltaSeconds: number): void {
  const crow = game.crow;
  if (!crow || (crow.state !== 'fly' && game.phase !== 'cross' && game.phase !== 'aim')) return;
  crow.elapsed += deltaSeconds;
  if (crow.state === 'wait') {
    if (crow.elapsed >= crow.waitSeconds) {
      crow.state = 'perch';
      crow.elapsed = 0;
    }
  } else if (crow.state === 'perch') {
    if (crow.elapsed >= CROW_PERCH) {
      crow.state = 'fly';
      crow.elapsed = 0;
      sfx.caw();
      pop(crow.x + CROW_SIZE / 2, crow.perchY + 4, t('KAA!'), '#c8ccd8');
    }
  } else {
    // a little hop up off the signal, then a swoop down to the flight line
    const progress = Math.min(1, crow.elapsed / CROW_DIVE);
    crow.x += crow.direction * CROW_SPEED * deltaSeconds;
    crow.y =
      crow.perchY +
      (crow.flightY - crow.perchY) * progress * progress -
      8 * progress * (1 - progress);
    if (crow.x < -CROW_SIZE - 2 || crow.x > W + 2) game.crow = null;
  }
}

const CROW_MARGIN = 4;

/**
 * True if the flying crow is well inside a viewfinder centred at (frameX, frameY): its middle at
 * least CROW_MARGIN px in from every edge, so most of it is in the photo even after the one frame
 * it flies on between the snap and the capture.
 */
function crowInFrame(frameX: number, frameY: number): boolean {
  const crow = game.crow;
  return (
    !!crow &&
    crow.state === 'fly' &&
    Math.abs(crow.x + CROW_SIZE / 2 - frameX) <= FRAME_W / 2 - CROW_MARGIN &&
    Math.abs(crow.y + CROW_SIZE / 2 - frameY) <= FRAME_H / 2 - CROW_MARGIN
  );
}

/* ---------- the viewfinder ---------- */

/** The viewfinder's sweep speed in px/s: faster each round and on harder levels. */
function finderSpeed(): number {
  return (48 + 8 * game.round) * level.aim;
}

function startAiming(): void {
  game.phase = 'aim';
  // start a quarter-period before the sweep's left end, so it first swings in from the left
  game.aimTime = (0.75 * 4 * SWEEP) / finderSpeed();
  game.queuedTap = false;
  pop(SPOT_X, SPOT_Y + 14, t('TAP TO SNAP!'), '#ffd84a', 1.1);
}

/** Sweeps the viewfinder side to side (a triangle wave); from round 5 it also bobs up and down. */
function updateAim(deltaSeconds: number): void {
  game.aimTime += deltaSeconds;
  // how far through one full swing (0..1), and the triangle wave it makes (-1..1)
  const cycle = ((game.aimTime * finderSpeed()) / (4 * SWEEP)) % 1,
    triangle = cycle < 0.25 ? 4 * cycle : cycle < 0.75 ? 2 - 4 * cycle : 4 * cycle - 4;
  game.finderX = SPOT_X + SWEEP * triangle;
  game.finderY =
    AIM_Y + (game.round >= 4 ? Math.sin(game.aimTime * 1.3) * (1.5 + 1.5 * (game.round - 3)) : 0);
}

/** Takes the photo: grade it on framing, then the crowd, then the time left. */
function snap(): void {
  const frameX = game.finderX,
    frameY = game.finderY,
    offCentre = Math.sqrt(
      (frameX - SPOT_X) * (frameX - SPOT_X) + (frameY - AIM_Y) * (frameY - AIM_Y),
    ),
    request = game.request;
  const { base, grade } = GRADES.find((entry) => offCentre <= entry.within) ?? MISSED;
  // the two lanes nearest the spot are in the picture: a walker right in front of her photobombs,
  // and any walker inside the frame spoils a clean shot
  let bomb = false,
    points = base;
  for (const lane of [itemAt(game.lanes, 3), itemAt(game.lanes, 4)])
    for (const ped of lane.peds) if (Math.abs(ped.x - SPOT_X) < 6) bomb = true;
  // a charm she carries wards off the photobomb (and is used up)
  const charmed = bomb && base > 0 && game.charm > 0; // (refunded if the shot is retaken)
  if (charmed) {
    bomb = false;
    burnCharm();
    game.charm--;
  }
  const clean = liveClean(frameX),
    notes: Note[] = [],
    gotRequest = base > 0 && request !== null && requestMet(request, frameX, clean && !bomb),
    gotCrow = base > 0 && crowInFrame(frameX, frameY);
  if (base !== 0) {
    if (bomb) points = Math.round(points / 2);
    else if (clean) points += CLEAN_BONUS;
    points += Math.ceil(game.timeLeft) * SECOND_BONUS;
  }
  if (charmed) notes.push([t('CHARM SAVED IT'), '#ffd84a']);
  else if (bomb && base !== 0) notes.push([t('PHOTOBOMB!'), '#ff7a8a']);
  else if (clean && base !== 0) notes.push([t('CLEAN SHOT'), '#8fd14f']);
  if (gotRequest) {
    const bonus = 'parts' in request ? COMBO_BONUS : REQUEST_BONUS;
    points += bonus;
    notes.push([`${request.short}! +${String(bonus)}`, '#4aa3ff']);
  }
  if (gotCrow) {
    points += CROW_BONUS;
    notes.push([t('KAA-MEO! +{n}', { n: CROW_BONUS }), '#c8ccd8']);
    pop(frameX, frameY - 26, t('KAA!'), '#c8ccd8');
    sfx.caw();
  }
  // the streak: NICE or better without a photobomb, shot after shot
  const streakBefore = game.streak,
    shotsBefore = game.shots;
  if (base >= STREAK_GRADE && !bomb) {
    game.streak++;
    if (game.streak > 1) {
      points += STREAK_BONUS * (game.streak - 1);
      notes.push([
        t('STREAK x{n} +{bonus}', { n: game.streak, bonus: STREAK_BONUS * (game.streak - 1) }),
        '#ff9ab8',
      ]);
    }
    // the first long enough streak on the roll earns one more shot
    if (game.streak >= EXTRA_STREAK && game.shots === SHOTS) {
      game.shots = SHOTS + 1;
      notes.push([t('EXTRA FRAME!'), '#3aff7a']);
      pop(W / 2, 48, t('EXTRA FRAME!'), '#3aff7a', 1); // above the polaroid
    }
  } else {
    if (game.streak > 1) notes.push([t('STREAK LOST'), '#8a8aa0']);
    game.streak = 0;
  }
  game.score += points;
  const shot: Shot = {
    x: frameX,
    y: frameY,
    grade: grade,
    points: points,
    bomb: bomb && base > 0,
    clean: clean && !bomb && base > 0,
    base: base,
    age: 0, // seconds since the snap
    image: null, // filled in by capturePhoto on the next frame
    purikura: base >= 300 && clean && !bomb,
    notes: notes,
    // a weak shot can be thrown away (see retake) once a round, with enough light left
    retake: (base < STREAK_GRADE || bomb) && game.timeLeft >= RETAKE_MIN && !game.retaken,
    streakBefore: streakBefore, // what a retake puts back
    charmed: charmed,
    crow: gotCrow,
    shotsBefore: shotsBefore,
  };
  game.shot = shot;
  photoEggs(shot);
  game.photos.push(shot);
  game.captureShot = true;
  game.phase = 'result';
  if (!reduceMotion) game.flash = 0.3;
  sfx.shutter();
  if (base >= 300 && !bomb) {
    sfx.perfect();
    hearts(SPOT_X, SPOT_Y - 24, 10);
  } else if (base >= 100 && !bomb) sfx.good();
  else sfx.meh();
  updateHud();
}

/**
 * Throws the weak shot away: its points, its place on the roll and its effect on the streak are
 * undone (a charm it used stays used), and he aims again with the light running on from where it
 * stopped. Only once a round.
 */
function retake(): void {
  const shot = game.shot;
  if (!shot) return;
  game.score -= shot.points;
  game.photos.pop();
  game.streak = shot.streakBefore;
  game.shots = shot.shotsBefore;
  if (shot.charmed) game.charm++; // the charm went on a shot that's being thrown away
  game.retaken = true;
  game.shot = null;
  game.captureShot = false;
  game.peace = 0; // the stranger's peace sign was for the discarded shot
  game.flash = 0;
  game.popups = []; // the discarded shot's KAA! and friends
  game.phase = 'aim';
  game.queuedTap = false;
  sfx.retake();
  pop(SPOT_X, SPOT_Y + 14, t('RETAKE!'), '#3aff7a', 1.1);
  updateHud();
}

/**
 * The photo Easter eggs, decided at the snap so they're in the picture: a stranger's peace sign,
 * a photo-booth sticker frame, and the dog statue wagging its tail. They never change the score.
 * (The luck draw always happens, to keep the stream simple.)
 */
function photoEggs(shot: Shot): void {
  const peaceRoll = luck(),
    framed = shot.base > 0 && !shot.bomb;
  if (framed && peaceRoll < 0.2) {
    game.peace = 1.6;
    shot.notes.push([t('PEACE!'), '#ffd84a']);
  }
  if (shot.purikura) shot.notes.push([t('PURIKURA!'), '#ff9ab8']);
  if (shot.base >= 300 && !shot.bomb) {
    game.hachiko = 1.6;
    pop(10, 206, t('WAN!'), '#ffd84a', 1.2);
    hearts(10, 204, 1);
  }
}

/* ---------- rounds ---------- */

function startGame(): void {
  unlockAudio();
  game.screen = 'play';
  game.score = 0;
  game.round = 0;
  game.shots = SHOTS;
  game.photos = [];
  game.popups = [];
  game.particles = [];
  game.cars = [];
  resetMusic();
  game.flash = 0;
  game.shot = null;
  game.herX = START_X;
  game.herY = START_Y;
  game.move = null;
  game.streak = 0;
  game.lastRequest = null;
  game.crow = null;
  game.charmStep = 0;
  game.charm = 0;
  game.charmPose = 0;
  game.burn = null;
  game.peace = 0;
  game.hachiko = 0;
  game.replay = 0;
  game.replayImage = null;
  elTitle.hidden = true;
  elOver.hidden = true;
  fillLanes();
  startRound();
  updateHud();
}

function startRound(): void {
  game.phase = 'cross';
  game.stepIndex = 0;
  game.queuedTap = false;
  game.stunned = 0;
  game.invincible = 0;
  game.shot = null;
  game.retaken = false;
  game.cars = [];
  // (never under 5 s, even for the extra frame on the hardest level)
  game.lightTime = Math.max(5, 14 - game.round - level.lightCut);
  game.timeLeft = game.lightTime;
  game.lastSec = 0;
  if (game.herX !== START_X || game.herY !== START_Y) moveTo(stepPos(0), 0.25);
  pickRequest();
  // after the first round, maybe a crow, and maybe a charm in one of the lanes
  game.crow = game.round > 0 && luck() < CROW_CHANCE ? newCrow() : null;
  game.charmStep =
    game.round > 0 && game.charm < CHARM_MAX && luck() < CHARM_CHANCE
      ? 1 + Math.floor(luck() * LANE_Y.length)
      : 0;
  pop(W / 2, 120, t('SHOT {n}/{of}', { n: game.round + 1, of: game.shots }), '#fff6e6', 1.2);
}

function nextRound(): void {
  const wasRed = game.phase === 'red',
    shot = game.shot;
  // Easter egg: a GREAT or PERFECT photo goes up on the big screen for a few seconds
  if (shot?.image && shot.base >= 200 && !shot.bomb) {
    game.replay = 3;
    game.replayImage = shot.image;
  }
  game.round++;
  game.crow = null;
  if (game.round >= game.shots) {
    gameOver();
    return;
  }
  if (wasRed) fillLanes(); // the traffic scattered the crowd
  startRound();
}

/** The walk signal ran out: she runs back to the kerb, the shot is wasted, taxis race through. */
function redLight(): void {
  game.phase = 'red';
  game.redTime = 2.8;
  game.stepIndex = 0;
  game.queuedTap = false;
  game.photos.push({ image: null, points: 0, grade: 'RED' });
  game.streak = 0;
  game.crow = null; // scared off by the traffic
  game.charmStep = 0;
  moveTo(stepPos(0), 0.35);
  sfx.honk();
  if (!reduceMotion) game.shake = 0.3;
  pop(W / 2, 128, t('RED LIGHT!'), '#ff4a5e', 1.6);
  pop(W / 2, 140, t('SHOT WASTED'), '#ff7a8a', 1.6);
  game.cars = [
    { x: -380, y: 136, velocity: 320, sprite: CARS[0] },
    { x: -520, y: 150, velocity: 320, sprite: CARS[2] },
    { x: W + 420, y: 184, velocity: -320, sprite: CARS[1] },
    { x: W + 590, y: 198, velocity: -320, sprite: CARS[0] },
  ];
}

function gameOver(): void {
  game.screen = 'over';
  game.overDelay = 0.5;
  sfx.over();
  // each charm still carried is banked, before the level multiplier
  const bank = game.charm * CHARM_BANK;
  game.score += bank;
  const base = game.score;
  game.score = Math.round(game.score * level.m);
  updateHud();
  byId('bank').textContent =
    bank !== 0 ? t('OMAMORI x{n} +{bonus}', { n: game.charm, bonus: bank }) : '';
  elOver.classList.toggle('banked', bank > 0);
  byId('mode').textContent = levelLabel(level, base);
  reportScore(game.score);
  if (game.score > best) {
    best = game.score;
    bestStore.save(best);
  }
  byId('final').textContent = String(game.score);
  byId('rank').textContent = rankFor(game.score);
  byId('best').textContent = String(best);
  drawRoll(canvasById('roll'), game.photos);
}

/* ---------- update ---------- */

function updateCrowd(deltaSeconds: number): void {
  const playing = game.screen === 'play',
    clearing = playing && game.phase === 'red', // walkers hurry off the road
    speedFactor = clearing ? 8 : playing ? (1 + 0.06 * game.round) * level.crowd : 1;
  for (const lane of game.lanes) updateLane(lane, deltaSeconds, speedFactor, !clearing);
  for (const lane of game.backLanes) updateLane(lane, deltaSeconds, clearing ? 8 : 1, !clearing);
}

function updateWalk(deltaSeconds: number): void {
  const move = game.move;
  if (!move) return;
  move.elapsed = Math.min(move.duration, move.elapsed + deltaSeconds);
  const progress = move.elapsed / move.duration;
  game.herX = lerp(move.fromX, move.toX, progress);
  game.herY = lerp(move.fromY, move.toY, progress);
  if (progress >= 1) game.move = null;
}

/** The round's rules, while playing: the signal, the crossing, the aim, the result. */
function updateRound(deltaSeconds: number): void {
  music(deltaSeconds, game.round);
  if (game.phase === 'cross' || game.phase === 'aim') {
    game.timeLeft -= deltaSeconds;
    const wholeSeconds = Math.ceil(game.timeLeft);
    if (wholeSeconds !== game.lastSec) {
      game.lastSec = wholeSeconds;
      if (wholeSeconds <= 3 && wholeSeconds > 0) sfx.tick();
    }
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      redLight();
    }
  }
  // she's only checked between steps
  if (game.phase === 'cross' && !isMoving()) {
    if (bumped()) {
      if (game.charm !== 0) charmSavesBump();
      else knockBack();
    } else {
      if (game.charmStep !== 0 && game.stepIndex === game.charmStep) collectCharm();
      if (game.stepIndex >= SPOT_STEP) startAiming();
      else if (game.queuedTap && game.stunned <= 0) {
        game.queuedTap = false;
        stepOn();
      }
    }
  }
  if (game.phase === 'aim') updateAim(deltaSeconds);
  updateCrow(deltaSeconds);
  if (game.phase === 'result' && game.shot) {
    game.shot.age += deltaSeconds;
    if (game.shot.age > 2.4) nextRound();
  } else if (game.phase === 'red') {
    game.redTime -= deltaSeconds;
    if (game.redTime <= 0) nextRound();
  }
}

function updateEffects(deltaSeconds: number): void {
  for (const car of game.cars) car.x += car.velocity * deltaSeconds;
  game.stunned = Math.max(0, game.stunned - deltaSeconds);
  game.invincible = Math.max(0, game.invincible - deltaSeconds);
  game.flash = Math.max(0, game.flash - deltaSeconds);
  game.shake = Math.max(0, game.shake - deltaSeconds);
  game.peace = Math.max(0, game.peace - deltaSeconds);
  game.charmPose = Math.max(0, game.charmPose - deltaSeconds);
  if (game.burn) {
    game.burn.elapsed += deltaSeconds;
    if (game.burn.elapsed >= BURN_TIME) game.burn = null;
  }
  game.hachiko = Math.max(0, game.hachiko - deltaSeconds);
  game.replay = Math.max(0, game.replay - deltaSeconds);
  for (const particle of game.particles) {
    particle.velocityY += (particle.heart === true ? 20 : 260) * deltaSeconds; // hearts float, sparks fall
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

function update(deltaSeconds: number): void {
  game.time += deltaSeconds;
  updateCrowd(deltaSeconds);
  updateWalk(deltaSeconds);
  if (game.screen === 'play') updateRound(deltaSeconds);
  if (game.screen === 'over' && game.overDelay > 0) {
    game.overDelay -= deltaSeconds;
    if (game.overDelay <= 0) elOver.hidden = false;
  }
  updateEffects(deltaSeconds);
}

/* ---------- input and menus ---------- */

function updateHud(): void {
  elScore.textContent = String(game.score).padStart(6, '0');
}

/** True if the world point (x, y) is on the RETAKE button, while it's showing. */
function onRetakeButton(x: number, y: number): boolean {
  const shot = game.shot,
    button = RETAKE_BTN;
  return (
    game.phase === 'result' &&
    !!shot &&
    shot.retake &&
    shot.age > RETAKE_GRACE &&
    x >= button.x &&
    x <= button.x + button.width &&
    y >= button.y - 2 &&
    y <= button.y + button.height + 2
  );
}

/** One tap: step, snap, or move on from the result, depending on the phase. */
function tap(): void {
  if (game.screen !== 'play') return;
  if (game.phase === 'cross') {
    if (game.stunned > 0) {
      sfx.nope();
      return;
    }
    if (isMoving()) {
      game.queuedTap = true;
      return;
    }
    if (game.stepIndex < SPOT_STEP) stepOn();
  } else if (game.phase === 'aim') snap();
  else if (game.phase === 'result' && game.shot) {
    if (game.shot.age > 0.7) nextRound();
  }
}

const toggleMute = muteButton(byId('mute'));
stage.addEventListener('pointerdown', function (event) {
  // the RETAKE button takes a deliberate tap on it; a tap anywhere else keeps the shot
  const box = canvas.getBoundingClientRect(),
    x = ((event.clientX - box.left) / box.width) * W,
    y = ((event.clientY - box.top) / box.height) * H;
  if (onRetakeButton(x, y)) retake();
  else tap();
});
window.addEventListener('keydown', function (event) {
  if (event.key === ' ' || event.key === 'Enter') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.screen === 'title' || (game.screen === 'over' && game.overDelay <= 0)) startGame();
    else tap();
  } else if (event.key === 'm' || event.key === 'M') toggleMute();
  else if ((event.key === 'r' || event.key === 'R') && onRetakeButton(RETAKE_BTN.x, RETAKE_BTN.y))
    retake();
});
onLevelPick(LEVELS, function (picked) {
  level = picked;
  startGame();
});
byId('levels').addEventListener('click', function () {
  game.screen = 'title';
  elOver.hidden = true;
  elTitle.hidden = false;
});
byId('again').addEventListener('click', startGame);

fillLanes();
updateHud();
startLoop(update, draw);
