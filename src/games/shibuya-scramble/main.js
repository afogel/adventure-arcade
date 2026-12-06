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
  cars: [], // { x, y, v, sprite (a taxi in TAXI_IMG) }: only while the light is red
  lanes: [], // the five lanes she crosses: { y, dir, speed, peds: [{ x, kind, stride, cosplay }], gap, near }
  backLanes: [], // the three behind the photo spot

  // strategy
  request: null, // this round's shot request (one of REQUESTS, or a combo of two: COMBOS)
  lastRequest: null, // so the same request never comes twice in a row
  streak: 0, // shots in a row graded NICE or better without a photobomb

  // the crow and the charm (see `luck`)
  crow: null, // this round's crow: { state: 'wait' | 'perch' | 'fly', t, wait, dir, x, y, y0, y1 }
  charmStep: 0, // the lane (1..5) an omamori charm lies in this round, 0 for none
  charm: 0, // charms she carries (up to CHARM_MAX): each saves her from one bump or photobomb
  charmPose: 0, // seconds left of her holding up a charm she's just picked up
  burn: null, // a used charm burning up: { x, y, t }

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
function ready(image) {
  return image.complete && image.naturalWidth;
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
let pedImgLeft = null;

/** The walker sheet mirrored (frame i ends up at PED_FRAMES - 1 - i), or null until it loads. */
function pedSheetLeft() {
  if (!pedImgLeft && ready(pedImg)) {
    const c = document.createElement('canvas');
    c.width = pedImg.naturalWidth;
    c.height = pedImg.naturalHeight;
    const pen = c.getContext('2d');
    pen.translate(c.width, 0);
    pen.scale(-1, 1);
    pen.drawImage(pedImg, 0, 0);
    pedImgLeft = c;
  }
  return pedImgLeft;
}

/* ---------- photo Easter eggs ---------- */

/* CROW_IMG: 15x15 frames facing right (feet on the bottom row when perched): perched (2),
   cawing (2), taking off (2), wings up (2), wings down (2), gliding (2). */
const crowImg = img(CROW_IMG);
const CROW_SIZE = 15;
let crowRimmed = null;

/**
 * The crow sheet with a pale rim round each bird, made once it loads: a black crow on a dark
 * night skyline (or a dark crowd) is otherwise very hard to spot. Null until then.
 */
function crowSheet() {
  if (!crowRimmed && ready(crowImg)) {
    const c = document.createElement('canvas');
    c.width = crowImg.naturalWidth;
    c.height = crowImg.naturalHeight;
    const pen = c.getContext('2d');
    for (const [dx, dy] of [
      [-3, 0],
      [3, 0],
      [0, -3],
      [0, 3],
    ])
      pen.drawImage(crowImg, dx, dy);
    pen.globalCompositeOperation = 'source-in';
    pen.fillStyle = '#a8a8c8';
    pen.fillRect(0, 0, c.width, c.height);
    pen.globalCompositeOperation = 'source-over';
    pen.drawImage(crowImg, 0, 0);
    crowRimmed = c;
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
const CARS = [0, 1, 2];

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

/** Which ad (one of AD) the big screen shows at time t. */
function bigScreenAdAt(t) {
  return AD_CYCLE[Math.floor(t / 2.5) % AD_CYCLE.length];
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
  // the big screen cycles every 2.5 s through its ads (see AD_CYCLE)
  px('#0d0a1a', 33, 30, 38, 26);
  const ad = bigScreenAd();
  if (game.replay > 0 && game.replayImage) {
    // Easter egg: a great photo goes up on the big screen, live
    ctx.drawImage(game.replayImage, 0, 24, 160, 107, 34, 31, 36, 24);
    if (blink(2)) px('#e23b4e', 36, 33, 2, 2);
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
    px('#e23b4e', 34, 31, 36, 24);
    ctx.drawImage(NIGIRI, 36, 33 + blink(3), 32, 20);
  } else if (ad === AD.HEART) {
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

/** A walker with its feet on line y, facing the way its lane walks, swinging between its two frames. */
function drawPed(ped, y, dir) {
  const sheet = dir < 0 ? pedSheetLeft() : ready(pedImg) ? pedImg : null;
  if (!sheet) return;
  const f = ped.kind * 2 + (Math.floor(game.time * 6 + ped.stride) % 2);
  ctx.drawImage(
    sheet,
    (dir < 0 ? PED_FRAMES - 1 - f : f) * PED_FRAME_W,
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
  if (!ready(taxiImg)) return;
  const sw = CAR_W * SCALE,
    sh = CAR_H * SCALE;
  if (car.v > 0)
    ctx.drawImage(
      taxiImg,
      car.sprite * sw,
      0,
      sw,
      sh,
      Math.round(car.x),
      car.y - CAR_H,
      CAR_W,
      CAR_H,
    );
  else {
    ctx.save();
    ctx.translate(Math.round(car.x) + CAR_W, car.y - CAR_H);
    ctx.scale(-1, 1);
    ctx.drawImage(taxiImg, car.sprite * sw, 0, sw, sh, 0, 0, CAR_W, CAR_H);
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
  for (const lane of game.lanes)
    for (const ped of lane.peds) ents.push([lane.y, KIND_PED, ped, lane.dir]);
  for (const lane of game.backLanes)
    for (const ped of lane.peds) ents.push([lane.y, KIND_PED, ped, lane.dir]);
  for (const car of game.cars) ents.push([car.y, KIND_CAR, car]);
  ents.sort(byDepth);
  for (const ent of ents) {
    if (ent[1] === KIND_PED) drawPed(ent[2], ent[0], ent[3]);
    else drawCar(ent[2]);
  }
}

/** Easter egg: a stranger pops up behind her shoulder with a peace sign (cycling three frames). */
function drawPeace() {
  if (game.peace <= 0 || !ready(bomberImg)) return;
  const f = Math.floor(game.time * 3) % 3;
  ctx.drawImage(
    bomberImg,
    f * 17 * SCALE,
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
function drawCrowFrame(f, x, y, dir) {
  const sw = CROW_SIZE * SCALE,
    sheet = crowSheet();
  if (dir > 0) ctx.drawImage(sheet, f * sw, 0, sw, sw, x, y, CROW_SIZE, CROW_SIZE);
  else {
    ctx.save();
    ctx.translate(x + CROW_SIZE, y);
    ctx.scale(-1, 1);
    ctx.drawImage(sheet, f * sw, 0, sw, sw, 0, 0, CROW_SIZE, CROW_SIZE);
    ctx.restore();
  }
}

/**
 * The crow: perched on a signal (shifting about, a caw, then crouching to go), then flapping
 * through the frame (gliding as it swoops down off the signal).
 */
function drawCrow() {
  const crow = game.crow;
  if (!crow || crow.state === 'wait' || !crowSheet()) return;
  let f;
  if (crow.state === 'perch')
    f =
      crow.t > CROW_PERCH - 0.25
        ? CROW_FRAME.TAKEOFF
        : crow.t > CROW_PERCH - 0.7
          ? CROW_FRAME.CAW + blink(6)
          : CROW_FRAME.PERCH + blink(1.5);
  else if (crow.t < CROW_DIVE) f = crow.t < 0.12 ? CROW_FRAME.TAKEOFF + 1 : CROW_FRAME.GLIDE;
  else f = CROW_FRAME.FLAP + (Math.floor(game.time * 12) % 4);
  drawCrowFrame(f, Math.round(crow.x), Math.round(crow.y), crow.dir);
}

/** The omamori charm, glinting where she'd stand in its lane, while she crosses. */
function drawOmamori() {
  const i = game.charmStep;
  if (!i || game.screen !== 'play' || game.phase !== 'cross' || !ready(charmImg)) return;
  // (where stepPos(i) puts her, without making an array every frame)
  const x = Math.round((START_X + ((SPOT_X - START_X) * i) / SPOT_STEP) * 4) / 4 - 5,
    y = LANE_Y[i - 1] - 12 - blink(3) * 0.5;
  px(SHADE, x + 2, LANE_Y[i - 1] - 1, 6, 1);
  ctx.drawImage(charmImg, (Math.floor(game.time * 6) % 6) * 40, 0, 40, 48, x, y, 10, 12);
}

/** A used charm burning up (and crumbling to ash) where it saved her. */
function drawBurn() {
  const burn = game.burn;
  if (!burn || !ready(burnImg)) return;
  const f = Math.min(BURN_FRAMES - 1, Math.floor((burn.t / BURN_TIME) * BURN_FRAMES));
  ctx.drawImage(
    burnImg,
    f * 64,
    0,
    64,
    72,
    Math.round(burn.x) - 8,
    Math.round(burn.y) - 18,
    16,
    18,
  );
}

/** Her frame for this moment: [sheet, frame, width, mirrored]. Reads `game` only. */
function herLook() {
  const playing = game.screen === 'play',
    shot = game.shot,
    crow = game.crow;
  if (!playing) {
    // idling on the title: shifting her weight, and blinking now and then
    if (game.time % 3.2 > 3.05) return [herPoseImg, HER_POSE.BLINK, 32, false];
    return [herImg, blink(2.5) ? HER_FRAME.STEP : HER_FRAME.FRONT, 26, false];
  }
  if (game.stunned > 0) return [herPoseImg, HER_POSE.STUMBLE + blink(8), 32, false];
  if (game.phase === 'red' && isMoving()) return [herPoseImg, HER_POSE.RUN, 32, true]; // back to the kerb
  if (game.phase === 'aim') {
    // the crow catches her eye; otherwise she poses for him
    if (crow && crow.state === 'fly') return [herPoseImg, HER_POSE.LOOK_UP, 32, crow.x < game.herX];
    return [herPoseImg, HER_POSE.PEACE, 32, false];
  }
  if (game.phase === 'result') {
    const great = shot && shot.base >= 100 && !shot.bomb;
    return [herImg, great ? HER_FRAME.CHEER : HER_FRAME.FRONT, 26, false];
  }
  if (game.charmPose > 0 && !isMoving()) return [herPoseImg, HER_POSE.CHARM, 32, false];
  return [herImg, HER_FRAME.AWAY, 26, false];
}

/** Her: she walks away from us into the crowd, then turns round for the photo. */
function drawHer() {
  const playing = game.screen === 'play',
    posing = playing && (game.phase === 'aim' || game.phase === 'result'),
    look = herLook(),
    sheet = look[0],
    w = look[2],
    x = Math.round(game.herX * 2) / 2,
    y = Math.round(game.herY * 2) / 2,
    hop = isMoving() ? blink(14) : 0;
  if (!ready(sheet)) return;
  ctx.save();
  ctx.translate(x, y - hop);
  if (look[3]) ctx.scale(-1, 1);
  const sw = w * SCALE,
    sh = HER_H * SCALE;
  ctx.drawImage(sheet, look[1] * sw, 0, sw, sh, -w / 2, 2 - HER_H, w, HER_H);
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

/**
 * Him, in the bottom-right corner with his camera: to his eye while aiming, then checking the
 * shot; thrilled by a good one, annoyed by a miss or a photobomb, startled by a bump, the red
 * light or a crow in the picture.
 */
function drawHim() {
  const playing = game.screen === 'play',
    shot = game.shot,
    result = playing && game.phase === 'result' && shot;
  let sheet = himCamImg,
    f = HIM_CAM.WATCH;
  if (playing && game.phase === 'aim') f = HIM_CAM.AIM;
  else if (result && shot.points >= 200) {
    sheet = himImg;
    f = HIM_FRAME.THRILLED;
  } else if (result && (shot.bomb || !shot.base)) f = HIM_CAM.ANNOYED;
  else if (result && shot.crow) f = HIM_CAM.SURPRISED;
  else if (result) f = HIM_CAM.CHECK;
  else if (playing && (game.stunned > 0 || game.phase === 'red')) f = HIM_CAM.SURPRISED;
  if (!ready(sheet)) return;
  const sw = HIM_W * SCALE,
    sh = HIM_H * SCALE;
  ctx.drawImage(sheet, f * sw, 0, sw, sh, 125, 205 + blink(2) * 0.5, HIM_W, HIM_H);
  if (sheet === himImg) {
    // the thrilled frame has no camera in his hands: it hangs at his chest
    px('#0d0a1a', 121, 228, 12, 8);
    px('#55556a', 122, 229, 10, 6);
    px('#0d0a1a', 124, 230, 5, 4);
    px('#9fd8ff', 125, 231, 3, 2);
    px('#e23b4e', 130, 229, 1, 1);
    px('#0d0a1a', 123, 227, 3, 1);
  }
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
  // stickers round the edges, kept clear of her in the middle
  if (!ready(stickerImg)) return;
  for (const [k, sx, sy] of PURIKURA_STICKERS)
    pen.drawImage(
      stickerImg,
      k * 40,
      0,
      40,
      40,
      sx < 0 ? w + sx : sx,
      sy < 0 ? h + sy : sy,
      40,
      40,
    );
}
/** [sticker, x, y] on the 160x192 photo; negative x/y count from the right/bottom edge. */
const PURIKURA_STICKERS = [
  [0, 10, 12], // pink heart
  [2, -50, 10], // gold star
  [5, -48, 60], // bow
  [4, 12, -62], // sparkles
  [7, -50, -54], // cat
  [6, 14, 70], // flower
];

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
    for (let i = 0; i < game.charm; i++)
      ctx.drawImage(charmImg, 0, 0, 40, 48, 4 + game.shots * pitch + i * 7, 14, 6, 7);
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
  drawBurn();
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
      return bigScreenAd() === AD.HEART && game.replay <= 0;
    },
    at: function (t) {
      return bigScreenAdAt(t) === AD.HEART;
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
  const kind = pick(PEDS);
  return { x: x, kind: kind, stride: Math.random() * 2, cosplay: PED_COSPLAY[kind] };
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
  game.charmPose = 0.6;
  sfx.chime();
  pop(game.herX, game.herY - 42, 'OMAMORI!', '#ffd84a');
  charmSparkle(game.herX, game.herY - 10);
}

/** The charm takes a bump for her: she keeps her step and is briefly safe. */
function charmSavesBump() {
  game.charm--;
  burnCharm();
  game.invincible = CHARM_SAFE;
  sfx.chime();
  pop(game.herX, game.herY - 42, 'SAVED!', '#ffd84a');
  charmSparkle(game.herX, game.herY - 20);
}

/** The used charm goes up in flames beside her. */
function burnCharm() {
  game.burn = { x: game.herX + 10, y: game.herY - 14, t: 0 };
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
    x: right ? 140 : 6, // on top of the signal boxes (see drawStreetFront)
    y: CROW_PERCH_Y,
    y0: CROW_PERCH_Y,
    y1: AIM_Y - 26 + luck() * 6, // its frame's top on its flight line, through the viewfinder band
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
      pop(crow.x + CROW_SIZE / 2, crow.y0 + 4, 'KAA!', '#c8ccd8');
    }
  } else {
    // a little hop up off the signal, then a swoop down to the flight line
    const u = Math.min(1, crow.t / CROW_DIVE);
    crow.x += crow.dir * CROW_SPEED * dt;
    crow.y = crow.y0 + (crow.y1 - crow.y0) * u * u - 8 * u * (1 - u);
    if (crow.x < -CROW_SIZE - 2 || crow.x > W + 2) game.crow = null;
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
    Math.abs(crow.x + CROW_SIZE / 2 - fx) <= FRAME_W / 2 - CROW_MARGIN &&
    Math.abs(crow.y + CROW_SIZE / 2 - fy) <= FRAME_H / 2 - CROW_MARGIN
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
    burnCharm();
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
    crow: gotCrow,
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
  game.charmPose = Math.max(0, game.charmPose - dt);
  if (game.burn) {
    game.burn.t += dt;
    if (game.burn.t >= BURN_TIME) game.burn = null;
  }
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
