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
// It stays one module because the lint setup only relaxes type-checked rules for main.js.
import { HER_IMG, HIM_IMG } from './assets.js';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, lerp, pixelPainter, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';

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
const CROW_PERCH_Y = 53; // the top of the perched crow, feet on the signal box (y 60)
/** The omamori charm: a chance per round after the first, while she carries fewer than CHARM_MAX. */
const CHARM_CHANCE = 0.35;
const CHARM_SAFE = 1.2; // seconds she can't be bumped after the charm takes a bump
const CHARM_MAX = 2; // charms she can carry
const CHARM_BANK = 150; // points per charm still carried at the end of the roll (before the multiplier)
/* The retake: a weak shot (CROPPED, MISSED or photobombed) can be thrown away once a round. */
const RETAKE_MIN = 3; // seconds of light the shot must leave for a retake
const RETAKE_GRACE = 0.25; // seconds after the snap before the RETAKE button shows
/** The RETAKE button above the settled polaroid, in world pixels (any other tap keeps the shot). */
const RETAKE_BTN = { x: 80 - 30, y: 52 - 19, w: 60, h: 15 };

/**
 * Difficulty levels: harder play, bigger multiplier on the final score.
 * n name, m score multiplier (both read by the engine's level helpers), crowd speed factor,
 * gaps between walkers factor, lightCut seconds off the walk signal, aim viewfinder speed factor.
 */
const LEVELS = [
  { n: 'STROLL', m: 1, crowd: 1, gaps: 1, lightCut: 0, aim: 1 },
  { n: 'RUSH HOUR', m: 1.5, crowd: 1.22, gaps: 0.84, lightCut: 2, aim: 1.25 },
  { n: 'MATSURI', m: 2, crowd: 1.45, gaps: 0.7, lightCut: 4, aim: 1.55 },
];

const BEST_KEY = 'shibuyascramble.best';

/* ================= state ================= */

// Everything that changes while the game runs, in one object: the rules update it, the
// rendering draws it.

const game = {
  screen: 'title', // 'title' | 'play' | 'over'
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
  move: null, // the step in progress: { x0, y0, x1, y1, t, d } (t of d seconds done)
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
  photos: [], // the roll so far: shot results, or { image: null, points: 0, grade: 'RED' }

  // effects
  flash: 0, // seconds left of the camera flash
  shake: 0, // seconds left of screen shake
  popups: [], // floating text: { x, y, text, color, life }
  particles: [], // { x, y, vx, vy, life, color, heart? }
  cars: [], // { x, y, v, sprite }: only while the light is red
  lanes: [], // the five lanes she crosses: { y, dir, speed, peds: [{ x, sprite, stride, cosplay }], gap, near }
  backLanes: [], // the three behind the photo spot

  // strategy
  request: null, // this round's shot request (one of REQUESTS, or a combo of two: COMBOS)
  lastRequest: null, // so the same request never comes twice in a row
  streak: 0, // shots in a row graded NICE or better without a photobomb

  // the crow and the charm (see `luck`)
  crow: null, // this round's crow: { state: 'wait' | 'perch' | 'fly', t, wait, dir, x, y, y0, y1 }
  charmStep: 0, // the lane (1..5) an omamori charm lies in this round, 0 for none
  charm: 0, // charms she carries (up to CHARM_MAX): each saves her from one bump or photobomb

  // photo Easter eggs (see `luck`)
  peace: 0, // seconds left of a stranger's peace sign over her shoulder
  hachiko: 0, // seconds left of the dog statue wagging its tail
  replay: 0, // seconds left of the last great photo on the big screen
  replayImage: null,
};

/** True while she is mid-step. */
function isMoving() {
  return game.move && game.move.t < game.move.d;
}

/**
 * A second random stream, only for the shot requests, the crow, the charm and the photo Easter
 * eggs. Keeping them off Math.random leaves the crowd's sequence (and the seeded replay's crowd)
 * exactly as it was.
 */
function makeLuck(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let luck = makeLuck(Date.now());

/* ================= sprites ================= */

// The two leads are cut from the art sheets (assets.js); everything else (the crowd, the cars,
// the big-screen ads) is drawn here once, at load, into small canvases.

/** A random element of `list`. */
function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/** A canvas painted from rows of palette keys, one character per pixel ('.' is transparent). */
function sprite(rows, palette) {
  const canvas = document.createElement('canvas');
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const pen = canvas.getContext('2d');
  for (let y = 0; y < rows.length; y++)
    for (let x = 0; x < rows[y].length; x++) {
      const key = rows[y][x];
      if (key === '.' || !palette[key]) continue;
      pen.fillStyle = palette[key];
      pen.fillRect(x, y, 1, 1);
    }
  return canvas;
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

/* Her: 26x40 frames = facing us, mid-step, walking away, cheering (see HER_FRAME).
   Him: 34x36 frames = watching, thrilled.
   Both sheets are stored at 4x (the canvas's real resolution) and built by
   tools/build_shibuya_scramble.py from art/sheets/. */
const herImg = img(HER_IMG);
const himImg = img(HIM_IMG);
const HER_FRAME = { FRONT: 0, STEP: 1, AWAY: 2, CHEER: 3 };

/** True once a sheet has loaded and can be drawn. */
function ready(image) {
  return image.complete && image.naturalWidth;
}

/* ---------- the crowd: little walkers, two frames each ---------- */

const HAIRS = [
  '#1a1420',
  '#1a1420',
  '#2a1a22',
  '#3a2418',
  '#6a4a28',
  '#c8a060',
  '#3a2418',
  '#1a1420',
  '#1a1420',
  '#ff8fae',
];
const SKINS = ['#ffdcc0', '#f5c8a0', '#e8b890'];
const COATS = [
  '#3a4a8a',
  '#8a3a4a',
  '#2f6a5a',
  '#5a5a6a',
  '#c79a20',
  '#d9d9e8',
  '#7a4a8a',
  '#1e2b34',
  '#b85a2a',
];
const PANTS = ['#1b1530', '#2b2a4a', '#3a3a4a', '#4a3a2a'];
const INK = [26, 16, 32]; // the outline colour the hand-drawn leads use

/** `hex` darkened (k < 0) or lightened (k > 0) by the fraction |k|, as an rgb() string. */
function tone(hex, k) {
  const n = parseInt(hex.slice(1), 16),
    rgb = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) {
      return clamp(Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k), 0, 255);
    });
  return 'rgb(' + rgb.join(',') + ')';
}

/** Outlines the opaque pixels of the w x h area at (x0, 0) with a one-pixel ink edge. */
function inkEdges(pen, x0, w, h) {
  const image = pen.getImageData(x0, 0, w, h),
    data = image.data,
    solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = data[i * 4 + 3] > 0 ? 1 : 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (solid[i]) continue;
      if (
        (x > 0 && solid[i - 1]) ||
        (x < w - 1 && solid[i + 1]) ||
        (y > 0 && solid[i - w]) ||
        (y < h - 1 && solid[i + w])
      ) {
        data[i * 4] = INK[0];
        data[i * 4 + 1] = INK[1];
        data[i * 4 + 2] = INK[2];
        data[i * 4 + 3] = 255;
      }
    }
  pen.putImageData(image, x0, 0);
}

const ROLE = { PLAIN: 0, SALARYMAN: 1, COSPLAYER: 2 };
const PED_GRID = 3; // canvas pixels per block
const PED_COLS = 14; // a walker frame is 14x28 blocks
const PED_ROWS = 28;
/** Width and height of one walker frame in the sheet, in canvas pixels. */
const PED_FRAME_W = PED_COLS * PED_GRID;
const PED_FRAME_H = PED_ROWS * PED_GRID;

/* Walkers are built from big blocks (the old 14x28 grid, tripled to the canvas's real pixels),
   then get fine detail and an ink outline so they sit alongside the hand-drawn leads.
   `kind` picks an accessory: 0 buttons, 1 (salarymen only) none, 2 cap, 3 face mask,
   4 white belt, 5 tote bag, 6 glasses. */
function makePed(role) {
  const suit = role === ROLE.SALARYMAN,
    anime = role === ROLE.COSPLAYER;
  const S = PED_GRID,
    FWD = PED_FRAME_W,
    c = document.createElement('canvas');
  c.width = FWD * 2;
  c.height = PED_FRAME_H;
  const pen = c.getContext('2d');
  // blocks, in grid units
  function block(col, a, b, w, h) {
    pen.fillStyle = col;
    pen.fillRect(a * S, b * S, w * S, h * S);
  }
  const dot = pixelPainter(pen); // detail, in real pixels
  // (the order of these random picks is part of the seeded replay: keep it)
  let hair = pick(HAIRS),
    coat = pick(COATS),
    pants = pick(PANTS),
    skin = pick(SKINS),
    kind = Math.floor(Math.random() * 7),
    drop = Math.random() < 0.5 ? 0 : 2; // shorter walkers: everything above the legs drops 2 blocks
  // salarymen: dark suit, white shirt, tie, tidy dark hair, and often a briefcase or glasses
  const tie = pick(['#e23b4e', '#4aa3ff', '#c79a20', '#8fd14f', '#b05ad8']),
    tieD = tone(tie, -0.3),
    caseOn = suit && Math.random() < 0.6;
  if (suit) {
    const cloth = pick([
      ['#23233a', '#1b1b2e'],
      ['#2e3340', '#23262f'],
      ['#1e2a44', '#172036'],
      ['#3a3a48', '#2a2a36'],
      ['#2b2622', '#1f1b18'],
    ]);
    coat = cloth[0];
    pants = cloth[1];
    hair = pick(['#1a1020', '#241a1a', '#2a2230', '#6a6a78']);
    kind = pick([1, 1, 1, 3, 6, 6]);
  } else if (kind === 1) kind = 0;
  // cosplayers: made-up anime types with loud hair, big bright eyes and a signature prop
  const look = Math.floor(Math.random() * 5), // 0 hero, 1 sailor, 2 cat, 3 swordsman, 4 magical girl
    iris = pick(['#4aa3ff', '#3aff7a', '#b05ad8', '#ff7a45', '#ff4a7a']),
    trim = pick(['#e23b4e', '#ffd84a', '#4aa3ff', '#fff6e6']);
  if (anime) {
    drop = 2;
    kind = 0;
    hair = pick([
      '#ff6fa8',
      '#4aa3ff',
      '#3fd98a',
      '#ffd84a',
      '#b05ad8',
      '#ff7a45',
      '#e8ecf4',
      '#e23b4e',
    ]);
    if (look === 1) {
      coat = '#f4f4ff';
      pants = '#23335a';
    } else if (look === 3) {
      coat = '#3a1e2e';
      pants = '#1b1b2e';
    } else if (look === 4) {
      coat = '#ff9ab8';
      pants = '#fff6e6';
    } else coat = pick(['#e2622b', '#2a6ad8', '#2f8f4a', '#6a3ab0']);
  }
  const skinD = tone(skin, -0.14),
    coatD = tone(coat, -0.28),
    coatL = tone(coat, 0.2),
    hairL = tone(hair, 0.28),
    pantsD = tone(pants, -0.3);
  for (let f = 0; f < 2; f++) {
    // o: the frame's left edge in blocks, O: in pixels; t/ty: the drop in blocks/pixels
    const o = f * PED_COLS,
      O = o * S,
      t = drop,
      ty = t * S;
    // legs and shoes
    block(pants, o + 4, 20, 3, f ? 6 : 7);
    block(pants, o + 8, 20, 3, f ? 7 : 6);
    block('#0d0a1a', o + 4, f ? 26 : 27, 3, 1);
    block('#0d0a1a', o + 8, f ? 27 : 26, 3, 1);
    dot(pantsD, O + 18, 60, 3, (f ? 6 : 7) * S);
    dot(pantsD, O + 30, 60, 3, (f ? 7 : 6) * S);
    dot('#6a6a80', O + 12, (f ? 26 : 27) * S + 2, 9, 1);
    dot('#6a6a80', O + 24, (f ? 27 : 26) * S + 2, 9, 1);
    // coat, with a lit side, a shaded side, a collar and hands
    block(coat, o + 3, 11 + t, 9, 10 - t);
    block(coat, o + 2, 12 + t, 1, 6);
    block(coat, o + 12, 12 + t, 1, 6);
    dot(coatD, O + 30, 33 + ty, 6, 30 - ty);
    dot(coatL, O + 9, 33 + ty, 2, 30 - ty);
    dot(coatD, O + 9, 61, 27, 2);
    dot(coatD, O + 9, 36 + ty, 1, 18);
    dot(coatD, O + 35, 36 + ty, 1, 18);
    dot(coatD, O + 38, 36 + ty, 1, 18);
    dot(coatL, O + 17, 33 + ty, 11, 2);
    dot(tone(coat, 0.38), O + 20, 35 + ty, 5, 2);
    dot(skin, O + 6, 51 + ty, 3, 3);
    dot(skinD, O + 36, 51 + ty, 3, 3);
    if (kind === 0) for (let bt = 0; bt < 3; bt++) dot(coatL, O + 22, 40 + ty + bt * 6, 2, 2); // buttons
    if (suit) {
      block('#fff6e6', o + 6, 11 + t, 3, 4);
      block(tie, o + 7, 12 + t, 1, 4);
      dot(tieD, O + 23, 36 + ty, 1, 12);
      dot(coatD, O + 17, 33 + ty, 2, 14);
      dot(coatD, O + 28, 33 + ty, 2, 14);
    } // shirt, tie, lapels
    if (caseOn) {
      dot('#3a2a1c', O + 33, 54 + ty, 9, 8);
      dot('#5c4024', O + 33, 54 + ty, 9, 1);
      dot('#c79a20', O + 37, 57 + ty, 1, 2);
      dot('#1a1020', O + 36, 52 + ty, 3, 2);
    } // briefcase
    if (kind === 4) {
      block('#fff6e6', o + 3, 15 + t, 9, 1);
      dot('#d9cdb8', O + 9, 47 + ty, 27, 1);
    }
    if (kind === 5) {
      block('#c79a20', o + 10, 15 + t, 3, 5);
      dot('#8a6a10', O + 30, 45 + ty, 9, 2);
      dot('#e8c040', O + 31, 48 + ty, 2, 10);
      dot('#8a6a10', O + 33, 40 + ty, 1, 5);
    } // tote bag
    // head: rounded, shaded, with a proper little face
    block(skin, o + 3, 3 + t, 9, 8);
    dot(skinD, O + 31, 15 + ty, 5, 18);
    dot(skinD, O + 9, 31 + ty, 27, 2);
    pen.clearRect(O + 9, 31 + ty, 2, 2);
    pen.clearRect(O + 34, 31 + ty, 2, 2);
    block(hair, o + 2, 1 + t, 11, 4);
    block(hair, o + 2, 5 + t, 1, 4);
    block(hair, o + 12, 5 + t, 1, 4);
    dot(hair, O + 11, 15 + ty, 4, 2);
    dot(hair, O + 18, 15 + ty, 5, 3);
    dot(hair, O + 27, 15 + ty, 5, 2); // fringe
    dot(hairL, O + 12, 5 + ty, 14, 2);
    dot(hairL, O + 10, 8 + ty, 3, 2);
    pen.clearRect(O + 6, 3 + ty, 2, 2);
    pen.clearRect(O + 37, 3 + ty, 2, 2);
    dot('#1a1020', O + 15, 21 + ty, 3, 5);
    dot('#1a1020', O + 27, 21 + ty, 3, 5);
    dot('#fff6e6', O + 15, 21 + ty, 1, 2);
    dot('#fff6e6', O + 27, 21 + ty, 1, 2);
    dot('rgba(255,110,130,.5)', O + 11, 27 + ty, 4, 2);
    dot('rgba(255,110,130,.5)', O + 30, 27 + ty, 4, 2);
    if (kind !== 3) dot('#8a4a44', O + 20, 29 + ty, 5, 1);
    if (kind === 2) {
      block(coat, o + 2, t, 11, 3);
      block(coat, o + 1, 3 + t, 13, 1);
      dot(coatL, O + 9, 1 + ty, 20, 2);
      dot(coatD, O + 3, 11 + ty, 39, 1);
    } // cap
    if (kind === 3) {
      block('#f4f4ff', o + 4, 9 + t, 7, 2);
      dot('#c8c8dc', O + 12, 32 + ty, 21, 1);
      dot('#c8c8dc', O + 9, 28 + ty, 3, 1);
      dot('#c8c8dc', O + 33, 28 + ty, 3, 1);
    } // face mask
    if (kind === 6) {
      dot('#1a1020', O + 12, 20 + ty, 9, 1);
      dot('#1a1020', O + 24, 20 + ty, 9, 1);
      dot('#1a1020', O + 21, 21 + ty, 3, 1);
    } // glasses
    if (anime) {
      dot(iris, O + 15, 23 + ty, 3, 3);
      dot(iris, O + 27, 23 + ty, 3, 3);
      dot('#fff6e6', O + 15, 21 + ty, 2, 2);
      dot('#fff6e6', O + 27, 21 + ty, 2, 2); // big shiny eyes
      if (look === 0 || look === 3) {
        dot(hair, O + 8, 5, 5, 5);
        dot(hair, O + 14, 1, 6, 9);
        dot(hair, O + 22, 3, 6, 7);
        dot(hair, O + 30, 0, 5, 10);
        dot(hairL, O + 15, 2, 2, 5);
        dot(hairL, O + 31, 1, 2, 5);
      } // gravity-defying spikes
      if (look === 0) {
        dot(trim, O + 9, 33 + ty, 27, 4);
        dot(tone(trim, -0.25), O + 9, 36 + ty, 27, 1);
        dot(trim, O + 33, 37 + ty, 4, 11 + f * 2);
        dot('#fff6e6', O + 11, 13 + ty, 22, 2);
      } // hero: scarf and headband
      if (look === 1) {
        dot(hair, O + 2, 16 + ty, 6, 24);
        dot(hair, O + 34, 16 + ty, 6, 24);
        dot(hairL, O + 3, 18 + ty, 2, 18);
        dot(trim, O + 3, 14 + ty, 5, 3);
        dot(trim, O + 34, 14 + ty, 5, 3);
        dot('#23335a', O + 12, 33 + ty, 18, 4);
        dot('#fff6e6', O + 13, 36 + ty, 16, 1);
        dot('#e23b4e', O + 19, 37 + ty, 4, 6);
      } // twin tails, sailor collar
      if (look === 2) {
        dot(hair, O + 8, 2, 6, 7);
        dot(hair, O + 28, 2, 6, 7);
        dot('#ff9ab8', O + 10, 4, 2, 4);
        dot('#ff9ab8', O + 30, 4, 2, 4);
        dot(coatL, O + 9, 33 + ty, 27, 3);
        dot(hair, O + 38, 48 + ty, 3, 12);
        dot(hair, O + 36, 58 + ty, 3, 3);
      } // cat ears, hood and tail
      if (look === 3) {
        dot('#5c4024', O + 36, 22, 3, 10);
        dot('#c79a20', O + 34, 32, 7, 2);
        dot('#c8ccd8', O + 3, 60, 3, 14);
        dot(trim, O + 9, 33 + ty, 27, 3);
        dot(coatD, O + 6, 36 + ty, 3, 34 - ty);
        dot(coatD, O + 36, 36 + ty, 3, 34 - ty);
      } // swordsman: hilt, blade tip, cloak
      if (look === 4) {
        dot('#ff4a7a', O + 10, 3, 9, 6);
        dot('#ff4a7a', O + 25, 3, 9, 6);
        dot('#e23b4e', O + 18, 4, 8, 5);
        dot('#ffd84a', O + 38, 40 + ty, 2, 14);
        dot('#ffd84a', O + 36, 36 + ty, 6, 5);
        dot('#fff6e6', O + 38, 37 + ty, 2, 3);
        dot('#fff6e6', O + 9, 58, 27, 3);
      } // magical girl: bow, star wand, frills
    }
    inkEdges(pen, O, FWD, PED_FRAME_H);
  }
  return c;
}
/** 28 walkers, most of them salarymen and cosplayers. */
const PEDS = [];
const PED_ROLES = [];
for (let i = 0; i < 28; i++) {
  const role = i % 7 < 3 ? ROLE.SALARYMAN : i % 7 < 5 ? ROLE.COSPLAYER : ROLE.PLAIN;
  PEDS.push(makePed(role));
  PED_ROLES.push(role);
}

/* ---------- photo Easter eggs ---------- */

/** A Tokyo crow, wings up and wings down, facing right (a sheen on the wings keeps it readable). */
const CROW_ROWS = [
  ['..G.......', '..GK......', '...KG..KK.', '.KKKKKKEKY', 'KKKKKKKK..', '...KK.....'],
  ['..........', '.......KK.', '.GGGKKKEKY', 'KKKKKKKK..', '..KKG.....', '.KG.......'],
];
const CROW_PALETTE = { K: '#0d0a14', G: '#6a6a92', Y: '#8a8aa0', E: '#fff6e6' };
const CROW = CROW_ROWS.map(function (rows) {
  return sprite(rows, CROW_PALETTE);
});
/** The crow perched on a signal, facing right; its feet are the bottom row. */
const CROW_PERCHED = sprite(
  [
    '.......GG.',
    '......GKEY',
    '..GGGGKKK.',
    '.GKKKKKKK.',
    'GKKKKKKK..',
    'K...KKK...',
    '.....Y.Y..',
  ],
  CROW_PALETTE,
);
/** An omamori charm: a red brocade pouch with a gold knot and a gold crest. */
const OMAMORI = sprite(['.Y.Y.', '..Y..', 'RRRRR', 'RYYYR', 'RRYRR', 'RRYRR', 'rRRRr'], {
  R: '#e23b4e',
  r: '#a8243a',
  Y: '#ffd84a',
});
/** A hand making a peace sign. */
const PEACE = sprite(
  ['S..S', 'S..S', 'SS.S', '.SSS', 'SSSS', 'SSSS', '.SS.', '.CC.', '.CC.', '.CC.', '.CC.', '.CC.'],
  { S: '#ffdcc0', C: '#ff9ab8' },
);

/* ---------- traffic ---------- */

const CAR_W = 40;
const CAR_H = 19;
/** A little car facing right, in its body colour and its roof/trim colour. */
function makeCar(body, roof) {
  const c = document.createElement('canvas');
  c.width = CAR_W;
  c.height = CAR_H;
  const fill = pixelPainter(c.getContext('2d'));
  fill('#ffd84a', 17, 0, 5, 2); // roof light
  fill(roof, 8, 2, 22, 6);
  fill('#9fd8ff', 10, 3, 8, 4); // windows
  fill('#9fd8ff', 20, 3, 8, 4);
  fill(body, 0, 7, 40, 8);
  fill(roof, 0, 12, 40, 1);
  fill('#fff8c0', 38, 9, 2, 3); // headlight
  fill('#e23b4e', 0, 9, 1, 3); // tail light
  fill('#0d0a1a', 5, 13, 8, 6); // wheels
  fill('#0d0a1a', 27, 13, 8, 6);
  fill('#8a8aa0', 8, 15, 2, 2);
  fill('#8a8aa0', 30, 15, 2, 2);
  return c;
}
/** A yellow taxi, a green one and a black cab. */
const CARS = [
  makeCar('#ffd84a', '#c79a20'),
  makeCar('#2f8f4a', '#1e5a30'),
  makeCar('#23233a', '#3a3a5a'),
];

/* ================= sound ================= */

// one-shot effects and the walk-signal chiptune

/** Sound effects, all built from engine beeps. Fanfares wait for the shutter (delay .18 s). */
const sfx = {
  step(i) {
    beep(420 + i * 50, 0.05, 'triangle', 0.06, 120);
  },
  bump() {
    beep(160, 0.18, 'sawtooth', 0.08, -80);
    beep(110, 0.2, 'square', 0.05, -40, 0.04);
  },
  shutter() {
    beep(2400, 0.02, 'square', 0.06);
    beep(300, 0.05, 'sawtooth', 0.07, -200, 0.03);
    beep(1800, 0.02, 'square', 0.05, 0, 0.11);
  },
  perfect() {
    [784, 988, 1175, 1568, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.08, 'square', 0.06, 0, 0.18 + i * 0.055);
    });
  },
  good() {
    [660, 880, 1100].forEach(function (f, i) {
      beep(f, 0.09, 'square', 0.06, 0, 0.18 + i * 0.07);
    });
  },
  meh() {
    beep(300, 0.12, 'square', 0.05, -60, 0.18);
    beep(220, 0.16, 'square', 0.05, -60, 0.3);
  },
  honk() {
    beep(330, 0.28, 'sawtooth', 0.08);
    beep(415, 0.28, 'sawtooth', 0.06);
    beep(330, 0.3, 'sawtooth', 0.08, 0, 0.36);
    beep(415, 0.3, 'sawtooth', 0.06, 0, 0.36);
  },
  tick() {
    beep(1200, 0.04, 'square', 0.04);
  },
  chime() {
    [1568, 2093, 2637].forEach(function (f, i) {
      beep(f, 0.12, 'triangle', 0.05, 0, i * 0.06);
    });
  },
  caw() {
    beep(700, 0.12, 'sawtooth', 0.05, -250, 0.08);
    beep(650, 0.14, 'sawtooth', 0.05, -250, 0.26);
  },
  nope() {
    beep(110, 0.08, 'square', 0.05);
  },
  retake() {
    beep(1400, 0.07, 'square', 0.05, -900);
    beep(1100, 0.07, 'square', 0.05, -700, 0.08);
  },
  over() {
    [523, 659, 784, 1047].forEach(function (f, i) {
      beep(f, 0.2, 'square', 0.07, 0, i * 0.16);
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
function resetMusic() {
  beat = 0;
  untilBeat = 0;
}

/** Advances the tune by `dt` seconds; it speeds up a little each round. */
function music(dt, round) {
  untilBeat -= dt;
  if (untilBeat > 0) return;
  untilBeat += Math.max(0.1, 0.19 - 0.012 * round);
  const note = TUNE[beat % TUNE.length];
  if (note >= 0) beep(NOTES[note], 0.13, 'triangle', 0.045);
  // bass on every 4th beat (A, then E or G), a hi-hat between
  if (beat % 4 === 0) beep(beat % 16 < 8 ? 110 : beat % 32 < 24 ? 82.4 : 98, 0.16, 'square', 0.035);
  if (beat % 4 === 2) beep(3000, 0.015, 'square', 0.012);
  beat++;
}

/* ================= rendering ================= */

// Reads `game` and paints one frame. Nothing here changes the rules; the only state it touches
// is the photo capture it was asked for.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// 160x240 pixel world at 4x; she draws at half size and the crowd at 3/4, still on whole device pixels
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
const px = pixelPainter(ctx);

const FONT = '8px "Press Start 2P",monospace';
const HER_W = 26; // her frame in world pixels (the sheet is 4x)
const HER_H = 40;
const HIM_W = 34;
const HIM_H = 36;
const PED_W = PED_FRAME_W / SCALE; // a walker on screen, in world pixels
const PED_H = PED_FRAME_H / SCALE;
const SHADE = 'rgba(13,10,26,.45)'; // the dim outside the viewfinder

/** Text with a one-pixel drop shadow, on the alphabetic baseline (the HUD's txt is top-anchored). */
function shadowText(text, x, y, color) {
  ctx.fillStyle = '#000';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** On/off blinker: true for every other 1/rate of a second. */
function blink(rate) {
  return Math.floor(game.time * rate) % 2;
}

/* ---------- the backdrop ---------- */

const ROUND_TOWER = ['#6a6a84', '#9a9ab4', '#d0d0e2', '#f0f0fa', '#d0d0e2', '#9a9ab4', '#6a6a84'];
const COLOUR_BARS = ['#ffd84a', '#4aa3ff', '#8fd14f', '#ff8fae', '#e23b4e', '#fff6e6'];
// the neon signs' glow on the asphalt: [x, colour]
const NEON_GLOW = [
  [21, 'rgba(255,74,122,.07)'],
  [78, 'rgba(58,255,122,.05)'],
  [104, 'rgba(74,163,255,.07)'],
  [40, 'rgba(255,216,74,.05)'],
];
const ZEBRA = '#cfcfe0',
  ZEBRA_DARK = '#9494ac',
  ZEBRA_LIGHT = '#eeeef8';

/** A tower block from y down to the bridge, with a scatter of lit windows. */
function tower(x, y, w, col) {
  px(col, x, y, w, 88 - y);
  for (let wy = y + 4; wy < 82; wy += 6)
    for (let wx = x + 3; wx < x + w - 3; wx += 5)
      px(
        (wx * 7 + wy * 13) % 5 < 2 ? '#ffd84a' : (wx * 3 + wy * 5) % 7 < 2 ? '#8fd8ff' : '#3a3160',
        wx,
        wy,
        2,
        3,
      );
}

/** A vertical neon sign with `n` glyph-ish marks; it flickers white now and then. */
function neon(x, y, h, c, n) {
  px(Math.floor(game.time * 3 + x) % 7 ? c : '#fff6e6', x, y, 7, h);
  for (let i = 0; i < n; i++) {
    px('#1b1530', x + 2, y + 3 + i * 7, 3, 2);
    px('#1b1530', x + 2 + (i % 2) * 2, y + 5 + i * 7, 2, 2);
  }
}

/** A pedestrian light; green blinks in the last three seconds of a round. */
function signal(x, green) {
  px('#55556a', x + 4, 72, 2, 18);
  px('#0d0a1a', x, 60, 10, 13);
  px(green ? '#3a2030' : '#ff4a5e', x + 3, 62, 4, 4);
  px(
    green && (game.timeLeft > 3 || game.screen !== 'play' || blink(6)) ? '#3aff7a' : '#1e3a2a',
    x + 3,
    67,
    4,
    4,
  );
}

/** One zebra stripe, with a lit top edge, a shaded bottom edge and a scuff. */
function zebraBar(bx, by, bw, bh) {
  px(ZEBRA, bx, by, bw, bh);
  px(ZEBRA_LIGHT, bx, by, bw, 0.25);
  px(ZEBRA_DARK, bx, by + bh - 0.5, bw, 0.5);
  px(
    ZEBRA_DARK,
    bx + ((bx * 3 + by) % Math.max(2, bw - 2)),
    by + ((bx + by * 2) % Math.max(2, bh - 1)),
    Math.min(2, bw / 3),
    0.25,
  );
}

/** Which ad the big screen shows at time t: 0 sushi, 1 heart, 2 colour bars (each for 2.5 s). */
function bigScreenAdAt(t) {
  return Math.floor(t / 2.5) % 3;
}

/** Which ad the big screen shows now. */
function bigScreenAd() {
  return bigScreenAdAt(game.time);
}

/** The skyline: stars, towers, the round tower, the big screen and the ticker. */
function drawSkyline() {
  px('#0d0a1a', 0, 0, W, 90);
  for (let i = 0; i < 9; i++) px('#5a5a8a', (i * 47 + 13) % W, ((i * 29) % 24) + 2);
  tower(0, 36, 30, '#231b3e');
  tower(30, 26, 44, '#2c2350');
  tower(74, 40, 40, '#1f1836');
  tower(114, 28, 46, '#2a2148');
  // the round tower on the corner, with its red "109" band
  for (let k = 0; k < ROUND_TOWER.length; k++) px(ROUND_TOWER[k], 127 + k * 3, 12, 3, 18);
  px('#e23b4e', 127, 14, 21, 5);
  px('#fff6e6', 131, 15, 1, 3);
  px('#fff6e6', 134, 15, 3, 1);
  px('#fff6e6', 134, 17, 3, 1);
  px('#fff6e6', 134, 15, 1, 3);
  px('#fff6e6', 136, 15, 1, 3);
  px('#fff6e6', 139, 15, 3, 1);
  px('#fff6e6', 139, 16, 1, 1);
  px('#fff6e6', 141, 16, 1, 2);
  px('#fff6e6', 139, 17, 3, 1);
  px('#4a4560', 136, 9, 2, 3);
  // the big screen cycles every 2.5 s: a sushi ad, a beating heart, colour bars
  px('#0d0a1a', 33, 30, 38, 26);
  const ad = bigScreenAd();
  if (game.replay > 0 && game.replayImage) {
    // Easter egg: a great photo goes up on the big screen, live
    ctx.drawImage(game.replayImage, 0, 24, 160, 107, 34, 31, 36, 24);
    if (blink(2)) px('#e23b4e', 36, 33, 2, 2);
  } else if (ad === 0) {
    px('#e23b4e', 34, 31, 36, 24);
    ctx.drawImage(NIGIRI, 36, 33 + blink(3), 32, 20);
  } else if (ad === 1) {
    px('#1b1530', 34, 31, 36, 24);
    const size = blink(4) ? 2 : 1;
    ctx.drawImage(HEART, 52 - 4.5 * size, 43 - 4 * size, 9 * size, 8 * size);
  } else
    for (let i = 0; i < 6; i++)
      px(COLOUR_BARS[(i + Math.floor(game.time * 4)) % 6], 34 + i * 6, 31, 6, 24);
  // a ticker on the right-hand tower
  px('#0d0a1a', 117, 33, 40, 12);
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

/** The left end of the train (five 50px cars) at time t: some of it shows between -250 and W. */
function trainPosAt(t) {
  return Math.floor((t * 70) % 900) - 260;
}

function trainPos() {
  return trainPosAt(game.time);
}

/** True while some of the train is on the bridge at time t. */
function trainInViewAt(t) {
  const x = trainPosAt(t);
  return x > -250 && x < W;
}

/** True while some of the train is on the bridge. */
function trainInView() {
  return trainInViewAt(game.time);
}

/** The railway bridge, and the green-striped train that rumbles over it every ~13 s. */
function drawBridge() {
  px('#3a3550', 0, 66, W, 2);
  px('#55556a', 0, 74, W, 3);
  for (let x = 3; x < W; x += 14) px('#3a3550', x, 68, 2, 6);
  const trainX = trainPos();
  if (trainX < W) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 67, W, 7);
    ctx.clip();
    for (let car = 0; car < 5; car++) {
      const x = trainX + car * 50;
      px('#c8ccd8', x, 67, 48, 7);
      px('#3fa34d', x, 71, 48, 1.5);
      px('#e8ecf4', x, 67, 48, 0.5);
      for (let w = 0; w < 5; w++) px('#9fd8ff', x + 3 + w * 9, 68, 6, 2.5);
      px('#55556a', x + 48, 69, 2, 4);
    }
    ctx.restore();
  }
}

/** Neon signs, the station sign, the kerb and the two pedestrian lights. */
function drawStreetFront() {
  const green = game.screen !== 'play' || game.phase === 'cross' || game.phase === 'aim';
  neon(21, 42, 31, '#ff4a7a', 4);
  neon(78, 46, 24, '#3aff7a', 3);
  neon(104, 44, 31, '#4aa3ff', 4);
  neon(148, 50, 24, '#ffd84a', 3);
  px('#ffd84a', 84, 32, 24, 8);
  px('#e23b4e', 86, 34, 20, 4);
  px('#1e5a30', 51, 77, 58, 11);
  px('#2f8f4a', 52, 78, 56, 9);
  ctx.font = FONT;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e6';
  ctx.fillText('SHIBUYA', 80, 87);
  px('#4a4560', 0, 88, W, 4);
  px('#8a8aa0', 0, 91, W, 1);
  signal(8, green);
  signal(142, green);
}

/** The scramble itself: asphalt, zebra on all four sides and the famous diagonal. */
function drawCrossing() {
  px('#262633', 0, 92, W, 116);
  for (const glow of NEON_GLOW) px(glow[1], glow[0], 92, 10, 116);
  // worn asphalt: fine speckles at the canvas's real resolution
  for (let i = 0; i < 170; i++)
    px(
      i % 3 ? '#2e2e3d' : '#1e1e29',
      ((i * 37) % W) + (i % 4) * 0.25,
      92 + ((i * 53) % 116) + (i % 2) * 0.5,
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
  for (let i = 0; i < 19; i++) zebraBar(Math.round(28 + i * 5.6) - 9, 186 - i * 4, 18, 2.5);
  // stop lines where the traffic waits
  px(ZEBRA, 19, 108, 1.5, 83);
  px(ZEBRA, 139.5, 108, 1.5, 83);
}

/** The near pavement, with its tactile paving, and the faithful dog by the station. */
function drawPavement() {
  px('#4a4560', 0, 208, W, 32);
  px('#8a8aa0', 0, 208, W, 1);
  px('#b4b4c8', 0, 208, W, 0.25);
  px('#2c2940', 0, 209, W, 0.5);
  px('#c79a20', 0, 212, W, 2);
  px('#e8c040', 0, 212, W, 0.5);
  for (let x = 1; x < W; x += 3) px('#a07a10', x, 213, 1, 0.5); // tactile paving studs
  for (let x = 4; x < W; x += 12) px('#3a3550', x, 216, 1, 24);
  px('#3a3550', 0, 226, W, 1);
  // the dog's plinth...
  px('#2c2940', 2, 238, 16, 2);
  px('#8a8aa0', 4, 229, 12, 10);
  px('#b4b4c8', 4, 229, 12, 1);
  px('#6a6a84', 4, 238, 12, 1);
  px('#55556a', 6, 232, 8, 1);
  px('#55556a', 6, 234, 6, 1);
  // ...and the dog, waiting as ever
  const fur = '#8a6238',
    furLight = '#b88a52',
    furDark = '#5c4024';
  px(furDark, 6, 227, 8, 2);
  px(fur, 6, 221, 6, 6);
  px(furLight, 7, 222, 2, 4);
  px(fur, 11, 223, 2, 4);
  px(fur, 7, 215, 6, 6);
  px(furLight, 8, 216, 3, 3);
  px(furDark, 7, 214, 1, 2);
  px(furDark, 12, 214, 1, 2);
  px(furLight, 12, 218, 3, 2);
  px(furDark, 14, 218, 1, 1);
  px('#0d0a1a', 10, 217, 1, 1);
  if (game.hachiko > 0 && blink(8)) {
    px(furDark, 4, 218, 1, 3); // Easter egg: a perfect shot, and even he wags his tail
    px(furDark, 5, 221, 1, 1);
  } else {
    px(furDark, 5, 222, 1, 3);
    px(furDark, 5, 221, 1, 1);
  }
  px('#e23b4e', 8, 220, 4, 1);
}

/* ---------- the people ---------- */

/** The blinking corner brackets that mark the photo spot while she crosses. */
function drawSpotMarker() {
  const c = blink(4) ? '#ffd84a' : '#c79a20';
  px(c, SPOT_X - 9, SPOT_Y - 3, 4, 1);
  px(c, SPOT_X - 9, SPOT_Y - 3, 1, 3);
  px(c, SPOT_X + 5, SPOT_Y - 3, 4, 1);
  px(c, SPOT_X + 8, SPOT_Y - 3, 1, 3);
  px(c, SPOT_X - 9, SPOT_Y + 3, 4, 1);
  px(c, SPOT_X - 9, SPOT_Y + 1, 1, 3);
  px(c, SPOT_X + 5, SPOT_Y + 3, 4, 1);
  px(c, SPOT_X + 8, SPOT_Y + 1, 1, 3);
}

/** A walker with its feet on line y, swinging between its two frames. */
function drawPed(ped, y) {
  ctx.drawImage(
    ped.sprite,
    (Math.floor(game.time * 6 + ped.stride) % 2) * PED_FRAME_W,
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
function drawCar(car) {
  if (car.v > 0) ctx.drawImage(car.sprite, Math.round(car.x), car.y - CAR_H);
  else {
    ctx.save();
    ctx.translate(Math.round(car.x) + CAR_W, car.y - CAR_H);
    ctx.scale(-1, 1);
    ctx.drawImage(car.sprite, 0, 0);
    ctx.restore();
  }
}

const KIND_PED = 0,
  KIND_CAR = 2;
function byDepth(a, b) {
  return a[0] - b[0];
}

/** The crowd and the traffic, back to front. */
function drawCrowd() {
  const ents = [];
  for (const lane of game.lanes) for (const ped of lane.peds) ents.push([lane.y, KIND_PED, ped]);
  for (const lane of game.backLanes)
    for (const ped of lane.peds) ents.push([lane.y, KIND_PED, ped]);
  for (const car of game.cars) ents.push([car.y, KIND_CAR, car]);
  ents.sort(byDepth);
  for (const ent of ents) {
    if (ent[1] === KIND_PED) drawPed(ent[2], ent[0]);
    else drawCar(ent[2]);
  }
}

/** Easter egg: a stranger behind her throws a peace sign over her shoulder. */
function drawPeace() {
  if (game.peace <= 0) return;
  const wave = blink(5) * 0.5; // already up for the snap, then a little wave
  ctx.drawImage(PEACE, Math.round(game.herX) + 7, Math.round(game.herY) - 46 - wave, 4, 12);
}

/** The crow: perched on a signal (flapping just before it goes), then flying through the frame. */
function drawCrow() {
  const crow = game.crow;
  if (!crow || crow.state === 'wait') return;
  const leaving = crow.state === 'perch' && crow.t > CROW_PERCH - 0.3,
    pose = crow.state === 'perch' && !leaving ? CROW_PERCHED : CROW[blink(10)],
    x = Math.round(crow.x),
    // perched, it bobs its head (a tell that catches the eye); about to go, it crouches up
    y = Math.round(crow.y) - (leaving ? 1 : crow.state === 'perch' ? blink(2.5) * 0.5 : 0);
  if (crow.dir > 0) ctx.drawImage(pose, x, y);
  else {
    ctx.save();
    ctx.translate(x + 10, y);
    ctx.scale(-1, 1);
    ctx.drawImage(pose, 0, 0);
    ctx.restore();
  }
}

/** The omamori charm, bobbing and glinting where she'd stand in its lane, while she crosses. */
function drawOmamori() {
  const i = game.charmStep;
  if (!i || game.screen !== 'play' || game.phase !== 'cross') return;
  // (where stepPos(i) puts her, without making an array every frame)
  const x = Math.round((START_X + ((SPOT_X - START_X) * i) / SPOT_STEP) * 4) / 4 - 2.5,
    y = LANE_Y[i - 1] - 10 - blink(3);
  px(SHADE, x, LANE_Y[i - 1] - 1, 5, 1);
  ctx.drawImage(OMAMORI, x, y);
  const glint = Math.floor(game.time * 5) % 8; // a glint runs down the pouch now and then
  if (glint < 4) px('#fff6e6', x + 1, y + 2 + glint, 1, 1);
}

/** Her: she walks away from us into the crowd, then turns round for the photo. */
function drawHer() {
  const playing = game.screen === 'play',
    shot = game.shot,
    posing = playing && (game.phase === 'aim' || game.phase === 'result'),
    great = game.phase === 'result' && shot && shot.base >= 100 && !shot.bomb;
  let frame;
  if (game.stunned > 0) frame = HER_FRAME.FRONT;
  else if (posing) frame = great ? HER_FRAME.CHEER : HER_FRAME.FRONT;
  else if (!playing)
    frame = blink(2.5) ? HER_FRAME.STEP : HER_FRAME.FRONT; // idling on the title
  else frame = HER_FRAME.AWAY;
  const x = Math.round(game.herX * 2) / 2,
    y = Math.round(game.herY * 2) / 2,
    hop = isMoving() ? blink(14) : 0;
  if (!ready(herImg)) return;
  ctx.save();
  ctx.translate(x, y - hop);
  if (game.stunned > 0) ctx.rotate(Math.sin(game.time * 30) * 0.25); // bumped: she wobbles
  const sw = HER_W * SCALE,
    sh = HER_H * SCALE;
  ctx.drawImage(herImg, frame * sw, 0, sw, sh, -HER_W / 2, 2 - HER_H, HER_W, HER_H);
  ctx.restore();
  // dark clothes in a dark crowd: a little marker bobs over her head while she crosses
  if (playing && !posing) {
    const my = y - 44 - hop - blink(4);
    px('#0d0a1a', x - 3, my - 1, 7, 3);
    px('#0d0a1a', x - 2, my + 2, 5, 1);
    px('#0d0a1a', x - 1, my + 3, 3, 1);
    px('#ffd84a', x - 2, my, 5, 1);
    px('#ffd84a', x - 1, my + 1, 3, 1);
    px('#ffd84a', x, my + 2, 1, 1);
  }
}

/** Him, in the bottom-right corner with his camera: thrilled when she's bumped or the shot is good. */
function drawHim() {
  const playing = game.screen === 'play',
    shot = game.shot,
    thrilled =
      (game.stunned > 0 || (game.phase === 'result' && shot && shot.points >= 200)) && playing,
    raised = game.phase === 'aim' && playing;
  if (ready(himImg)) {
    const sw = HIM_W * SCALE,
      sh = HIM_H * SCALE;
    ctx.drawImage(
      himImg,
      (thrilled ? 1 : 0) * sw,
      0,
      sw,
      sh,
      125,
      205 + blink(2) * 0.5,
      HIM_W,
      HIM_H,
    );
  }
  // the camera: raised to his eye while aiming
  const cy = raised ? 221 : 228;
  px('#0d0a1a', 121, cy, 12, 8);
  px('#55556a', 122, cy + 1, 10, 6);
  px('#0d0a1a', 124, cy + 2, 5, 4);
  px('#9fd8ff', 125, cy + 3, 3, 2);
  px('#e23b4e', 130, cy + 1, 1, 1);
  px('#0d0a1a', 123, cy - 1, 3, 1);
}

function drawParticles() {
  for (const p of game.particles) {
    const x = Math.round(p.x),
      y = Math.round(p.y);
    if (p.heart) {
      px(p.color, x, y, 2, 1);
      px(p.color, x + 3, y, 2, 1);
      px(p.color, x, y + 1, 5, 2);
      px(p.color, x + 1, y + 3, 3, 1);
      px(p.color, x + 2, y + 4, 1, 1);
    } else px(p.color, x, y, 2, 2);
  }
}

/* ---------- the camera ---------- */

/** Develops the requested photo from what is on screen right now, before any overlay. */
function capturePhoto() {
  const shot = game.shot;
  game.captureShot = false;
  const photo = document.createElement('canvas');
  photo.width = FRAME_W * SCALE;
  photo.height = FRAME_H * SCALE;
  const pen = photo.getContext('2d');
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
function decoratePurikura(pen, w, h) {
  const p = pixelPainter(pen);
  p('#ff9ab8', 0, 0, w, 8);
  p('#ff9ab8', 0, h - 8, w, 8);
  p('#ff9ab8', 0, 0, 8, h);
  p('#ff9ab8', w - 8, 0, 8, h);
  p('#fff6e6', 8, 8, w - 16, 2);
  p('#fff6e6', 8, h - 10, w - 16, 2);
  for (let i = 0; i < 12; i++)
    p(i % 2 ? '#ffd84a' : '#fff6e6', 4 + i * 14, i % 2 ? 2 : h - 6, 4, 4);
  pen.drawImage(HEART, 14, 16, 27, 24);
  pen.drawImage(HEART, w - 36, h - 44, 18, 16);
  // four-point sparkles
  for (const [sx, sy] of [
    [w - 30, 22],
    [22, h - 34],
    [w - 52, 46],
  ]) {
    p('#fff6e6', sx - 6, sy - 1, 14, 3);
    p('#fff6e6', sx, sy - 7, 3, 14);
    p('#ffd84a', sx, sy - 1, 3, 3);
  }
}

/** The viewfinder: the world dimmed outside it, corner brackets, a crosshair and a REC dot. */
function drawViewfinder() {
  const vx = Math.round(game.finderX - FRAME_W / 2),
    vy = Math.round(game.finderY - FRAME_H / 2),
    onTarget = Math.abs(game.finderX - SPOT_X) <= 7 && Math.abs(game.finderY - AIM_Y) <= 7,
    vc = onTarget ? '#ffd84a' : '#fff6e6';
  px(SHADE, 0, 24, W, vy - 24);
  px(SHADE, 0, vy + FRAME_H, W, H - vy - FRAME_H);
  px(SHADE, 0, vy, vx, FRAME_H);
  px(SHADE, vx + FRAME_W, vy, W - vx - FRAME_W, FRAME_H);
  px(vc, vx, vy, 8, 2);
  px(vc, vx, vy, 2, 8);
  px(vc, vx + FRAME_W - 8, vy, 8, 2);
  px(vc, vx + FRAME_W - 2, vy, 2, 8);
  px(vc, vx, vy + FRAME_H - 2, 8, 2);
  px(vc, vx, vy + FRAME_H - 8, 2, 8);
  px(vc, vx + FRAME_W - 8, vy + FRAME_H - 2, 8, 2);
  px(vc, vx + FRAME_W - 2, vy + FRAME_H - 8, 2, 8);
  px(vc, vx + FRAME_W / 2 - 2, vy + FRAME_H / 2, 5, 1);
  px(vc, vx + FRAME_W / 2, vy + FRAME_H / 2 - 2, 1, 5);
  if (blink(2)) px('#e23b4e', vx + 4, vy + 4, 2, 2);
}

function drawPopups() {
  for (const p of game.popups) shadowText(p.text, Math.round(p.x), Math.round(p.y), p.color);
}

/** The shot's polaroid slides up, then shows its points and any CLEAN/PHOTOBOMB note. */
function drawPolaroid() {
  const shot = game.shot,
    slide = 1 - Math.min(1, shot.age / 0.25),
    py = Math.round(52 + slide * slide * 190);
  px('rgba(13,10,26,.6)', 0, 24, W, H);
  px('#000', SPOT_X - 32, py + 2, 68, 92);
  px('#fff6e6', SPOT_X - 34, py, 68, 92);
  ctx.drawImage(shot.image, SPOT_X - 30, py + 4, 60, 72);
  ctx.fillStyle = shot.base >= 300 ? '#e23b4e' : '#1b1530';
  ctx.fillText(shot.grade, SPOT_X + 1, py + 88);
  // a weak shot offers a retake, above the polaroid (clear of the notes below it)
  if (shot.retake && shot.age > RETAKE_GRACE) {
    const b = RETAKE_BTN;
    px('#000', b.x + 1, b.y + 1, b.w, b.h);
    px(blink(4) ? '#3aff7a' : '#8fd14f', b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#1b1530';
    ctx.fillText('RETAKE', SPOT_X, b.y + b.h - 4);
  }
  if (shot.age > 0.3) {
    shadowText('+' + shot.points, SPOT_X, py + 106, '#ffd84a');
    // the notes come in one by one
    const shown = Math.min(shot.notes.length, Math.floor((shot.age - 0.3) / 0.2) + 1);
    for (let i = 0; i < shown; i++)
      shadowText(shot.notes[i][0], SPOT_X, py + 118 + i * 11, shot.notes[i][1]);
  }
}

/* ---------- the HUD ---------- */

/** A photo's colour on the film counter. */
function counterColour(photo, i) {
  if (!photo) return i === game.round && blink(3) ? '#8a8aa0' : '#3a3550';
  if (!photo.image && photo.grade === 'RED') return '#e23b4e';
  if (photo.base >= 300) return '#ffd84a';
  if (photo.base >= 100) return '#8fd14f';
  return photo.base ? '#4aa3ff' : '#55556a';
}

/** This round's request under the timer: green while the shot would get it right now. */
function drawRequest() {
  const request = game.request;
  if (!request || (game.phase !== 'cross' && game.phase !== 'aim')) return;
  const live = game.phase === 'aim' && requestMet(request, game.finderX, liveClean(game.finderX));
  // a combo is pink until both halves line up
  const idle = request.parts ? '#ff9ab8' : '#ffd84a';
  shadowText(request.label, W / 2, 31, live ? (blink(6) ? '#3aff7a' : '#8fd14f') : idle);
}

/** The walk-signal timer bar, the film counter and the charms she carries. */
function drawTimerAndFilm() {
  const red = game.phase === 'red' || game.phase === 'result',
    low = game.timeLeft < 3;
  px('#000', 53, 4, 64, 9);
  px('#fff6e6', 54, 5, 62, 7);
  px('#1b1530', 55, 6, 60, 5);
  px(
    red ? '#e23b4e' : low && blink(6) ? '#ff4a5e' : low ? '#ff7a45' : '#3aff7a',
    55,
    6,
    red && game.phase === 'red' ? 60 : Math.round((60 * game.timeLeft) / game.lightTime),
    5,
  );
  // an extra frame squeezes the counter up so it stays clear of the timer bar
  const pitch = game.shots > SHOTS ? 8 : 9;
  for (let i = 0; i < game.shots; i++) {
    px('#000', 3 + i * pitch, 14, pitch - 1, 7);
    px(counterColour(game.photos[i], i), 4 + i * pitch, 15, pitch - 3, 5);
  }
  // (banked at the end of the roll, so they leave the HUD then)
  if (game.screen === 'play')
    for (let i = 0; i < game.charm; i++) ctx.drawImage(OMAMORI, 4 + game.shots * pitch + i * 7, 14);
}

/* ---------- one frame ---------- */

function draw() {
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
  drawParticles();
  drawCrow();
  if (game.captureShot && game.shot) capturePhoto();
  drawHim();
  ctx.font = FONT;
  ctx.textAlign = 'center';
  if (playing && game.phase === 'aim') drawViewfinder();
  drawPopups();
  if (playing && game.phase === 'result' && game.shot && game.shot.image) drawPolaroid();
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
function drawRoll(rollCanvas, photos) {
  const pen = rollCanvas.getContext('2d'),
    n = Math.max(SHOTS, photos.length),
    perRow = Math.ceil(n / 2),
    s = Math.min(1, (ROLL_W - 4) / (perRow * ROLL_PITCH_X)),
    top = (ROLL_H - s * (ROLL_PITCH_Y + POLAROID_H)) / 2;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  pen.clearRect(0, 0, rollCanvas.width, rollCanvas.height);
  pen.imageSmoothingEnabled = false;
  pen.font = FONT;
  pen.textAlign = 'center';
  for (let i = 0; i < n; i++) {
    const photo = photos[i],
      row = i < perRow ? 0 : 1,
      col = row ? i - perRow : i,
      inRow = row ? n - perRow : perRow,
      left = (ROLL_W - s * ((inRow - 1) * ROLL_PITCH_X + POLAROID_W)) / 2;
    // each polaroid is drawn at full size in its own scaled frame
    pen.setTransform(
      2 * s,
      0,
      0,
      2 * s,
      2 * (left + col * ROLL_PITCH_X * s),
      2 * (top + row * ROLL_PITCH_Y * s),
    );
    pen.fillStyle = '#000';
    pen.fillRect(2, 2, POLAROID_W, POLAROID_H);
    pen.fillStyle = '#fff6e6';
    pen.fillRect(0, 0, POLAROID_W, POLAROID_H);
    pen.fillStyle = '#1b1530';
    pen.fillRect(6, 6, 60, 72);
    if (photo && photo.image) pen.drawImage(photo.image, 6, 6, 60, 72);
    else {
      pen.fillStyle = '#e23b4e';
      pen.fillText('RED', 36, 40);
      pen.fillText('LIGHT', 36, 52);
    }
    pen.fillStyle = photo && photo.grade === 'PERFECT!' ? '#e23b4e' : '#1b1530';
    pen.fillText(photo ? String(photo.points) : '-', 37, 89);
  }
}

/* ================= rules, input and menus ================= */

const stage = document.getElementById('stage');
const elScore = document.getElementById('score');
const elTitle = document.getElementById('title');
const elOver = document.getElementById('over');
const reduceMotion = prefersReducedMotion();
const bestStore = bestScore(BEST_KEY);

let best = bestStore.read();
let level = LEVELS[0];

/* ---------- scoring tables ---------- */

// how far (px) the viewfinder's centre is from perfect -> base points and grade
const GRADES = [
  { within: 4, base: 300, grade: 'PERFECT!' },
  { within: 8, base: 200, grade: 'GREAT!' },
  { within: 15, base: 100, grade: 'NICE' },
  { within: 24, base: 40, grade: 'CROPPED' },
];
const MISSED = { base: 0, grade: 'MISSED!' };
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
 * `met(fx, clean)` is read at the snap; `can()` says if it's fair to ask for this round. `tag`
 * names it in a combo; `at(t)` (timed requests only) says if it lines up at time t.
 */
const REQUESTS = [
  { label: 'GET THE TRAIN', short: 'TRAIN', tag: 'TRAIN', met: trainInView, at: trainInViewAt },
  {
    label: 'HEART ON SCREEN',
    short: 'HEART',
    tag: 'HEART',
    met: function () {
      return bigScreenAd() === 1 && game.replay <= 0;
    },
    at: function (t) {
      return bigScreenAdAt(t) === 1;
    },
  },
  {
    label: 'GET A COSPLAYER',
    short: 'COSPLAYER',
    tag: 'COSPLAY',
    met: function (fx) {
      return cosplayerInFrame(fx);
    },
  },
  {
    label: 'NOBODY ELSE',
    short: 'SOLO',
    tag: 'SOLO',
    met: function (fx, clean) {
      return clean;
    },
  },
  {
    label: QUICK_SECONDS + ' SECONDS LEFT',
    short: 'QUICK',
    tag: 'QUICK',
    met: function () {
      return game.timeLeft >= QUICK_SECONDS;
    },
    can: function () {
      return game.lightTime >= QUICK_SECONDS + 4;
    },
  },
];

const QUICK = REQUESTS[4];

/**
 * Combo requests: every pair of different requests, labelled 'TRAIN + SOLO'. Both halves must line
 * up at the snap. `comboFair` says which of them are fair to ask for in a round.
 */
const COMBOS = [];
for (let i = 0; i < REQUESTS.length; i++)
  for (let j = i + 1; j < REQUESTS.length; j++)
    COMBOS.push({
      label: REQUESTS[i].tag + ' + ' + REQUESTS[j].tag,
      short: 'COMBO',
      parts: [REQUESTS[i], REQUESTS[j]],
    });

function requestMet(request, fx, clean) {
  if (request.parts) return request.parts[0].met(fx, clean) && request.parts[1].met(fx, clean);
  return request.met(fx, clean);
}

/**
 * True if a combo can be got this round: QUICK only on a long light and never with a timed
 * request (it may not line up before 5 s are left); two timed requests only if they overlap for
 * half a second while the light is green, after she has had time to cross.
 */
function comboFair(combo) {
  const a = combo.parts[0],
    b = combo.parts[1];
  if (a === QUICK || b === QUICK) return game.lightTime >= COMBO_QUICK_LIGHT && !a.at && !b.at;
  if (!a.at && !b.at) return true;
  // the timed half (or both) must hold for half a second in a row while the light is usable
  let run = 0;
  for (let t = COMBO_LEAD; t < game.lightTime - 0.5; t += 0.1) {
    const now = game.time + t;
    run = (!a.at || a.at(now)) && (!b.at || b.at(now)) ? run + 1 : 0;
    if (run >= 5) return true;
  }
  return false;
}

/** True if a cosplayer is inside a viewfinder centred at fx (the two near lanes or the back lanes). */
function cosplayerInFrame(fx) {
  for (const lane of [game.lanes[3], game.lanes[4]].concat(game.backLanes))
    for (const ped of lane.peds) if (ped.cosplay && Math.abs(ped.x - fx) < FRAME_W / 2) return true;
  return false;
}

/** True if no walker in the two near lanes is inside a viewfinder centred at fx. */
function liveClean(fx) {
  for (const lane of [game.lanes[3], game.lanes[4]])
    for (const ped of lane.peds) if (Math.abs(ped.x - fx) < FRAME_W / 2 + 4) return false;
  return true;
}

/** A request for the round (from COMBO_FROM, sometimes a combo), never the same one twice running. */
function pickRequest() {
  let options = null;
  if (game.round >= COMBO_FROM && luck() < COMBO_CHANCE)
    options = COMBOS.filter(function (c) {
      return c !== game.lastRequest && comboFair(c);
    });
  if (!options || !options.length)
    options = REQUESTS.filter(function (r) {
      return r !== game.lastRequest && (!r.can || r.can());
    });
  game.request = options[Math.floor(luck() * options.length)];
  game.lastRequest = game.request;
}

// final score -> rank on the ROLL DONE panel
const RANKS = [
  { below: 600, rank: 'LOST TOURIST' },
  { below: 1200, rank: 'SNAPSHOOTER' },
  { below: 1800, rank: 'STREET PRO' },
  { below: 2500, rank: 'COVER SHOT' },
];
const TOP_RANK = 'SCRAMBLE LEGEND';

function rankFor(score) {
  for (const r of RANKS) if (score < r.below) return r.rank;
  return TOP_RANK;
}

/* ---------- effects: floating text and particles ---------- */

/** Floating text, kept inside the screen (8px text is ~4px per character either side). */
function pop(x, y, text, color, life) {
  const half = 4 + text.length * 4;
  game.popups.push({
    // text too wide to fit is centred rather than clamped past the far edge
    x: half * 2 > W ? W / 2 : Math.max(half, Math.min(W - half, x)),
    y: y,
    text: text,
    color: color,
    life: life || 0.9,
  });
}

/** `n` sparks thrown up from (x, y), coloured in turn from `colors`. */
function burst(x, y, colors, n, up) {
  for (let i = 0; i < n; i++)
    game.particles.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 70,
      vy: -Math.random() * (up || 60) - 10,
      life: 0.5 + Math.random() * 0.3,
      color: colors[i % colors.length],
    });
}

/** `n` little hearts that float up around (x, y). */
function hearts(x, y, n) {
  for (let i = 0; i < n; i++)
    game.particles.push({
      x: x + (Math.random() - 0.5) * 36,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 24,
      vy: -25 - Math.random() * 35,
      life: 0.9 + Math.random() * 0.5,
      color: i % 2 ? '#ff4a7a' : '#ff9ab8',
      heart: true,
    });
}

/* ---------- the crowd ---------- */

/** Distance to the next walker in a lane: the lanes she crosses get busier each round. */
function gapFor(lane) {
  return lane.near
    ? (Math.max(34, 54 - 3 * game.round) + Math.random() * 44) * level.gaps
    : 26 + Math.random() * 34;
}

function newPed(x) {
  // (the same random draw as pick(PEDS), so the seeded replay's crowd is unchanged)
  const i = Math.floor(Math.random() * PEDS.length);
  return {
    x: x,
    sprite: PEDS[i],
    stride: Math.random() * 2,
    cosplay: PED_ROLES[i] === ROLE.COSPLAYER,
  };
}

/** Fresh lanes, already full of walkers. Lanes alternate direction. */
function fillLanes() {
  const speeds = [22, 17, 26, 15, 20],
    backSpeeds = [12, 16, 11];
  game.lanes = [];
  game.backLanes = [];
  for (let i = 0; i < LANE_Y.length; i++)
    game.lanes.push({
      y: LANE_Y[i],
      dir: i % 2 ? -1 : 1,
      speed: speeds[i],
      peds: [],
      gap: 0,
      near: 1,
    });
  for (let i = 0; i < BACK_LANE_Y.length; i++)
    game.backLanes.push({
      y: BACK_LANE_Y[i],
      dir: i % 2 ? 1 : -1,
      speed: backSpeeds[i],
      peds: [],
      gap: 0,
    });
  for (const lane of game.lanes.concat(game.backLanes)) {
    for (let x = -10 + Math.random() * 30; x < W + 10; x += gapFor(lane)) lane.peds.push(newPed(x));
    lane.gap = gapFor(lane) * Math.random();
  }
}

/** Walks a lane on at `mul` times its speed; drops walkers off screen and, if `spawn`, adds new ones. */
function updateLane(lane, dt, mul, spawn) {
  const v = lane.speed * mul * dt;
  for (const ped of lane.peds) ped.x += lane.dir * v;
  lane.peds = lane.peds.filter(function (ped) {
    return ped.x > -12 && ped.x < W + 12;
  });
  if (spawn) {
    lane.gap -= v;
    if (lane.gap <= 0) {
      lane.peds.push(newPed(lane.dir > 0 ? -10 : W + 10));
      lane.gap = gapFor(lane);
    }
  }
}

/* ---------- her walk ---------- */

/** Where she stands after `i` steps: the kerb, a point in lane i, or the photo spot. */
function stepPos(i) {
  return i <= 0
    ? [START_X, START_Y]
    : i >= SPOT_STEP
      ? [SPOT_X, SPOT_Y]
      : [START_X + ((SPOT_X - START_X) * i) / SPOT_STEP, LANE_Y[i - 1]];
}

/** Starts a straight walk to `to` taking `duration` seconds. */
function moveTo(to, duration) {
  game.move = { x0: game.herX, y0: game.herY, x1: to[0], y1: to[1], t: 0, d: duration };
}

function stepOn() {
  game.stepIndex++;
  moveTo(stepPos(game.stepIndex), 0.11);
  sfx.step(game.stepIndex);
}

/** True if a walker in the lane she's standing in is close enough to bump her. */
function bumped() {
  const i = game.stepIndex;
  if (i < 1 || i > LANE_Y.length || game.invincible > 0) return false;
  for (const ped of game.lanes[i - 1].peds) if (Math.abs(ped.x - game.herX) < 6.5) return true;
  return false;
}

/** Knocked back a step: briefly stunned, then briefly safe. */
function knockBack() {
  game.stepIndex--;
  moveTo(stepPos(game.stepIndex), 0.15);
  game.stunned = 0.35;
  game.invincible = 1.2;
  game.queuedTap = false;
  sfx.bump();
  if (!reduceMotion) game.shake = 0.15;
  pop(game.herX, game.herY - 42, 'SUMIMASEN!', '#ff7a8a');
  burst(game.herX, game.herY - 14, ['#fff', '#ffb0a0'], 6, 70);
}

/* ---------- the omamori charm ---------- */

/** A few gold sparks in a fixed ring (no Math.random: the crowd's sequence stays as it was). */
function charmSparkle(x, y) {
  for (let i = 0; i < 6; i++)
    game.particles.push({
      x: x,
      y: y,
      vx: Math.cos(i * 1.047) * 40,
      vy: Math.sin(i * 1.047) * 30 - 40,
      life: 0.6,
      color: i % 2 ? '#ffd84a' : '#fff6e6',
    });
}

/** She steps onto the charm and keeps it for a bump or photobomb (or the end of the roll). */
function collectCharm() {
  game.charm++;
  game.charmStep = 0;
  sfx.chime();
  pop(game.herX, game.herY - 42, 'OMAMORI!', '#ffd84a');
  charmSparkle(game.herX, game.herY - 10);
}

/** The charm takes a bump for her: she keeps her step and is briefly safe. */
function charmSavesBump() {
  game.charm--;
  game.invincible = CHARM_SAFE;
  sfx.chime();
  pop(game.herX, game.herY - 42, 'SAVED!', '#ffd84a');
  charmSparkle(game.herX, game.herY - 20);
}

/* ---------- the crow ---------- */

/** A crow for this round: it lands on either signal after 1-4 s (sooner on a short light). */
function newCrow() {
  const right = luck() < 0.5;
  return {
    state: 'wait',
    t: 0,
    wait: 1 + luck() * clamp(game.lightTime - 6, 0, 3),
    dir: right ? -1 : 1, // it flies away from its signal, across the frame
    x: right ? 142 : 8, // on top of the signal boxes (see drawStreetFront)
    y: CROW_PERCH_Y,
    y0: CROW_PERCH_Y,
    y1: AIM_Y - 21 + luck() * 6, // its flight line: through the top of the viewfinder band
  };
}

/**
 * The crow waits and perches only while the light is green, then hops off with a caw, swoops down
 * to its flight line and flies off the far side of the screen. It doesn't come back that round.
 */
function updateCrow(dt) {
  const crow = game.crow;
  if (!crow || (crow.state !== 'fly' && game.phase !== 'cross' && game.phase !== 'aim')) return;
  crow.t += dt;
  if (crow.state === 'wait') {
    if (crow.t >= crow.wait) {
      crow.state = 'perch';
      crow.t = 0;
    }
  } else if (crow.state === 'perch') {
    if (crow.t >= CROW_PERCH) {
      crow.state = 'fly';
      crow.t = 0;
      sfx.caw();
      pop(crow.x + 5, crow.y0 - 2, 'KAA!', '#c8ccd8');
    }
  } else {
    // a little hop up off the signal, then a swoop down to the flight line
    const u = Math.min(1, crow.t / CROW_DIVE);
    crow.x += crow.dir * CROW_SPEED * dt;
    crow.y = crow.y0 + (crow.y1 - crow.y0) * u * u - 8 * u * (1 - u);
    if (crow.x < -12 || crow.x > W + 2) game.crow = null;
  }
}

/**
 * True if the flying crow is well inside a viewfinder centred at (fx, fy): its middle at least
 * CROW_MARGIN px in from every edge, so most of it is in the photo even after the one frame it
 * flies on between the snap and the capture.
 */
function crowInFrame(fx, fy) {
  const crow = game.crow;
  return (
    !!crow &&
    crow.state === 'fly' &&
    Math.abs(crow.x + 5 - fx) <= FRAME_W / 2 - CROW_MARGIN &&
    Math.abs(crow.y + 3 - fy) <= FRAME_H / 2 - CROW_MARGIN
  );
}
const CROW_MARGIN = 4;

/* ---------- the viewfinder ---------- */

/** The viewfinder's sweep speed in px/s: faster each round and on harder levels. */
function finderSpeed() {
  return (48 + 8 * game.round) * level.aim;
}

function startAiming() {
  game.phase = 'aim';
  // start a quarter-period before the sweep's left end, so it first swings in from the left
  game.aimTime = (0.75 * 4 * SWEEP) / finderSpeed();
  game.queuedTap = false;
  pop(SPOT_X, SPOT_Y + 14, 'TAP TO SNAP!', '#ffd84a', 1.1);
}

/** Sweeps the viewfinder side to side (a triangle wave); from round 5 it also bobs up and down. */
function updateAim(dt) {
  game.aimTime += dt;
  const q = ((game.aimTime * finderSpeed()) / (4 * SWEEP)) % 1,
    tri = q < 0.25 ? 4 * q : q < 0.75 ? 2 - 4 * q : 4 * q - 4;
  game.finderX = SPOT_X + SWEEP * tri;
  game.finderY =
    AIM_Y + (game.round >= 4 ? Math.sin(game.aimTime * 1.3) * (1.5 + 1.5 * (game.round - 3)) : 0);
}

/** Takes the photo: grade it on framing, then the crowd, then the time left. */
function snap() {
  const fx = game.finderX,
    fy = game.finderY,
    off = Math.sqrt((fx - SPOT_X) * (fx - SPOT_X) + (fy - AIM_Y) * (fy - AIM_Y));
  const { base, grade } = GRADES.find((g) => off <= g.within) || MISSED;
  // the two lanes nearest the spot are in the picture: a walker right in front of her photobombs,
  // and any walker inside the frame spoils a clean shot
  let bomb = false,
    points = base;
  for (const lane of [game.lanes[3], game.lanes[4]])
    for (const ped of lane.peds) if (Math.abs(ped.x - SPOT_X) < 6) bomb = true;
  // a charm she carries wards off the photobomb (and is used up)
  const charmed = bomb && base > 0 && game.charm > 0; // (refunded if the shot is retaken)
  if (charmed) {
    bomb = false;
    game.charm--;
  }
  const clean = liveClean(fx),
    notes = [],
    gotRequest = base > 0 && game.request && requestMet(game.request, fx, clean && !bomb),
    gotCrow = base > 0 && crowInFrame(fx, fy);
  if (base) {
    if (bomb) points = Math.round(points / 2);
    else if (clean) points += CLEAN_BONUS;
    points += Math.ceil(game.timeLeft) * SECOND_BONUS;
  }
  if (charmed) notes.push(['CHARM SAVED IT', '#ffd84a']);
  else if (bomb && base) notes.push(['PHOTOBOMB!', '#ff7a8a']);
  else if (clean && base) notes.push(['CLEAN SHOT', '#8fd14f']);
  if (gotRequest) {
    const bonus = game.request.parts ? COMBO_BONUS : REQUEST_BONUS;
    points += bonus;
    notes.push([game.request.short + '! +' + bonus, '#4aa3ff']);
  }
  if (gotCrow) {
    points += CROW_BONUS;
    notes.push(['KAA-MEO! +' + CROW_BONUS, '#c8ccd8']);
    pop(fx, fy - 26, 'KAA!', '#c8ccd8');
    sfx.caw();
  }
  // the streak: NICE or better without a photobomb, shot after shot
  const streakBefore = game.streak,
    shotsBefore = game.shots;
  if (base >= STREAK_GRADE && !bomb) {
    game.streak++;
    if (game.streak > 1) {
      points += STREAK_BONUS * (game.streak - 1);
      notes.push(['STREAK x' + game.streak + ' +' + STREAK_BONUS * (game.streak - 1), '#ff9ab8']);
    }
    // the first long enough streak on the roll earns one more shot
    if (game.streak >= EXTRA_STREAK && game.shots === SHOTS) {
      game.shots = SHOTS + 1;
      notes.push(['EXTRA FRAME!', '#3aff7a']);
      pop(W / 2, 48, 'EXTRA FRAME!', '#3aff7a', 1); // above the polaroid
    }
  } else {
    if (game.streak > 1) notes.push(['STREAK LOST', '#8a8aa0']);
    game.streak = 0;
  }
  game.score += points;
  game.shot = {
    x: fx,
    y: fy,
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
    shotsBefore: shotsBefore,
  };
  photoEggs(game.shot);
  game.photos.push(game.shot);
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
function retake() {
  const shot = game.shot;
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
  pop(SPOT_X, SPOT_Y + 14, 'RETAKE!', '#3aff7a', 1.1);
  updateHud();
}

/**
 * The photo Easter eggs, decided at the snap so they're in the picture: a stranger's peace sign,
 * a photo-booth sticker frame, and the dog statue wagging its tail. They never change the score.
 * (The luck draw always happens, to keep the stream simple.)
 */
function photoEggs(shot) {
  const peaceRoll = luck(),
    framed = shot.base > 0 && !shot.bomb;
  if (framed && peaceRoll < 0.2) {
    game.peace = 1.6;
    shot.notes.push(['PEACE!', '#ffd84a']);
  }
  if (shot.purikura) shot.notes.push(['PURIKURA!', '#ff9ab8']);
  if (shot.base >= 300 && !shot.bomb) {
    game.hachiko = 1.6;
    pop(10, 206, 'WAN!', '#ffd84a', 1.2);
    hearts(10, 204, 1);
  }
}

/* ---------- rounds ---------- */

function startGame() {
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

function startRound() {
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
  pop(W / 2, 120, 'SHOT ' + (game.round + 1) + '/' + game.shots, '#fff6e6', 1.2);
}

function nextRound() {
  const wasRed = game.phase === 'red',
    shot = game.shot;
  // Easter egg: a GREAT or PERFECT photo goes up on the big screen for a few seconds
  if (shot && shot.image && shot.base >= 200 && !shot.bomb) {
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
function redLight() {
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
  pop(W / 2, 128, 'RED LIGHT!', '#ff4a5e', 1.6);
  pop(W / 2, 140, 'SHOT WASTED', '#ff7a8a', 1.6);
  game.cars = [
    { x: -380, y: 136, v: 320, sprite: CARS[0] },
    { x: -520, y: 150, v: 320, sprite: CARS[2] },
    { x: W + 420, y: 184, v: -320, sprite: CARS[1] },
    { x: W + 590, y: 198, v: -320, sprite: CARS[0] },
  ];
}

function gameOver() {
  game.screen = 'over';
  game.overDelay = 0.5;
  sfx.over();
  // each charm still carried is banked, before the level multiplier
  const bank = game.charm * CHARM_BANK;
  game.score += bank;
  const base = game.score;
  game.score = Math.round(game.score * level.m);
  updateHud();
  document.getElementById('bank').textContent = bank ? 'OMAMORI x' + game.charm + ' +' + bank : '';
  elOver.classList.toggle('banked', bank > 0);
  document.getElementById('mode').textContent = levelLabel(level, base);
  reportScore(game.score);
  if (game.score > best) {
    best = game.score;
    bestStore.save(best);
  }
  document.getElementById('final').textContent = String(game.score);
  document.getElementById('rank').textContent = rankFor(game.score);
  document.getElementById('best').textContent = String(best);
  drawRoll(document.getElementById('roll'), game.photos);
}

/* ---------- update ---------- */

function updateCrowd(dt) {
  const playing = game.screen === 'play',
    clearing = playing && game.phase === 'red', // walkers hurry off the road
    mul = clearing ? 8 : playing ? (1 + 0.06 * game.round) * level.crowd : 1;
  for (const lane of game.lanes) updateLane(lane, dt, mul, !clearing);
  for (const lane of game.backLanes) updateLane(lane, dt, clearing ? 8 : 1, !clearing);
}

function updateWalk(dt) {
  const move = game.move;
  if (!move) return;
  move.t = Math.min(move.d, move.t + dt);
  const u = move.t / move.d;
  game.herX = lerp(move.x0, move.x1, u);
  game.herY = lerp(move.y0, move.y1, u);
  if (u >= 1) game.move = null;
}

/** The round's rules, while playing: the signal, the crossing, the aim, the result. */
function updateRound(dt) {
  music(dt, game.round);
  if (game.phase === 'cross' || game.phase === 'aim') {
    game.timeLeft -= dt;
    const sec = Math.ceil(game.timeLeft);
    if (sec !== game.lastSec) {
      game.lastSec = sec;
      if (sec <= 3 && sec > 0) sfx.tick();
    }
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      redLight();
    }
  }
  // she's only checked between steps
  if (game.phase === 'cross' && !isMoving()) {
    if (bumped()) {
      if (game.charm) charmSavesBump();
      else knockBack();
    } else {
      if (game.charmStep && game.stepIndex === game.charmStep) collectCharm();
      if (game.stepIndex >= SPOT_STEP) startAiming();
      else if (game.queuedTap && game.stunned <= 0) {
        game.queuedTap = false;
        stepOn();
      }
    }
  }
  if (game.phase === 'aim') updateAim(dt);
  updateCrow(dt);
  if (game.phase === 'result' && game.shot) {
    game.shot.age += dt;
    if (game.shot.age > 2.4) nextRound();
  } else if (game.phase === 'red') {
    game.redTime -= dt;
    if (game.redTime <= 0) nextRound();
  }
}

function updateEffects(dt) {
  for (const car of game.cars) car.x += car.v * dt;
  game.stunned = Math.max(0, game.stunned - dt);
  game.invincible = Math.max(0, game.invincible - dt);
  game.flash = Math.max(0, game.flash - dt);
  game.shake = Math.max(0, game.shake - dt);
  game.peace = Math.max(0, game.peace - dt);
  game.hachiko = Math.max(0, game.hachiko - dt);
  game.replay = Math.max(0, game.replay - dt);
  for (const p of game.particles) {
    p.vy += (p.heart ? 20 : 260) * dt; // hearts float, sparks fall
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  game.particles = game.particles.filter(function (p) {
    return p.life > 0;
  });
  for (const p of game.popups) {
    p.y -= 14 * dt;
    p.life -= dt;
  }
  game.popups = game.popups.filter(function (p) {
    return p.life > 0;
  });
}

function update(dt) {
  game.time += dt;
  updateCrowd(dt);
  updateWalk(dt);
  if (game.screen === 'play') updateRound(dt);
  if (game.screen === 'over' && game.overDelay > 0) {
    game.overDelay -= dt;
    if (game.overDelay <= 0) elOver.hidden = false;
  }
  updateEffects(dt);
}

/* ---------- input and menus ---------- */

function updateHud() {
  elScore.textContent = String(game.score).padStart(6, '0');
}

/** True if the world point (x, y) is on the RETAKE button, while it's showing. */
function onRetakeButton(x, y) {
  const shot = game.shot,
    b = RETAKE_BTN;
  return (
    game.phase === 'result' &&
    !!shot &&
    shot.retake &&
    shot.age > RETAKE_GRACE &&
    x >= b.x &&
    x <= b.x + b.w &&
    y >= b.y - 2 &&
    y <= b.y + b.h + 2
  );
}

/** One tap: step, snap, or move on from the result, depending on the phase. */
function tap() {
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

const toggleMute = muteButton(document.getElementById('mute'));
stage.addEventListener('pointerdown', function (e) {
  // the RETAKE button takes a deliberate tap on it; a tap anywhere else keeps the shot
  const box = canvas.getBoundingClientRect(),
    x = ((e.clientX - box.left) / box.width) * W,
    y = ((e.clientY - box.top) / box.height) * H;
  if (onRetakeButton(x, y)) retake();
  else tap();
});
window.addEventListener('keydown', function (e) {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    if (game.screen === 'title' || (game.screen === 'over' && game.overDelay <= 0)) startGame();
    else tap();
  } else if (e.key === 'm' || e.key === 'M') toggleMute();
  else if ((e.key === 'r' || e.key === 'R') && onRetakeButton(RETAKE_BTN.x, RETAKE_BTN.y)) retake();
});
onLevelPick(LEVELS, function (picked) {
  level = picked;
  startGame();
});
document.getElementById('levels').addEventListener('click', function () {
  game.screen = 'title';
  elOver.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);

fillLanes();
updateHud();
startLoop(update, draw);
