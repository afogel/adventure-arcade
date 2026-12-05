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
 * The rules never draw; drawing only reads state (one exception is noted in drawTwistMarks).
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
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { img, pixelPainter, textPainter, clamp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';

/* ===== config ===== */

// A 160x240 pixel world drawn at 4x: the scene on top, the status panel below it.
const W = 160;
const H = 240;
const PIXEL_SCALE = 4;
const SCENE_H = 172;
// Images, masks and tint caches are kept at the canvas's real resolution: 4x the scene.
const SCENE_PX_W = W * PIXEL_SCALE;
const SCENE_PX_H = SCENE_H * PIXEL_SCALE;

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

/* ---------- the onsen ----------
   x,y: where his head sits in the water (the waterline);  cx,cy,rx,ry: the water;  tx,ty: the (generous) tap area;
   rim: where he climbs in and out;  tgt/rate: the heat he is pulled toward and how fast;  prune per second;
   f: points factor;  g: where bus tour guests sit, relative to x,y */
const PLACES = {
  hot: {
    k: 'hot',
    tag: '44° HOT',
    name: 'HOT',
    x: 112,
    y: 58,
    cx: 111,
    cy: 61,
    rx: 20,
    ry: 10,
    tx: 27,
    ty: 16,
    rim: [104, 77],
    tgt: 100,
    rate: 7,
    prune: 4.2,
    f: 3,
    g: [
      [-11, 3],
      [11, 2],
      [1, -5],
    ],
  },
  warm: {
    k: 'warm',
    tag: '40° WARM',
    name: 'WARM',
    x: 30,
    y: 116,
    cx: 26,
    cy: 116,
    rx: 31,
    ry: 26,
    tx: 38,
    ty: 32,
    rim: [70, 112],
    tgt: 72,
    rate: 2.2,
    prune: 1.7,
    f: 2,
    g: [
      [-14, -9],
      [13, -13],
      [-5, 13],
    ],
  },
  cold: {
    k: 'cold',
    tag: '17° COLD',
    name: 'COLD',
    x: 132,
    y: 128,
    cx: 132,
    cy: 124,
    rx: 29,
    ry: 36,
    tx: 34,
    ty: 42,
    rim: [93, 114],
    tgt: 0,
    rate: 8,
    prune: 0,
    f: 1,
    g: [
      [-14, -17],
      [10, -21],
      [6, 17],
    ],
  },
  deck: {
    k: 'deck',
    tag: 'DECK',
    name: 'DECK',
    x: 64,
    y: 74,
    tgt: 32,
    rate: 1.5,
    prune: -3.5,
    f: 0.5,
  },
};
const POOLS = ['hot', 'warm', 'cold'];
const WAYPOINT = [82, 100]; // the stone path's bend, which every walk between the low places passes

// Where things stand in the scene (world pixels; y is the ground line).
const BUCKET = [47, 75];
const MILK_CRATE = [85, 75];
const TOWEL_SHELF = [69, 45];
const MONKEY_ENTRY = [168, 80]; // off screen, in the bamboo
const ATTENDANT_DOOR = [44, 42];
const ATTENDANT_POST = [29, 67];
const ICE_RADIUS = 12; // how far round the waypoint snow glazes the stones
const MONKEY_SPOT = { hot: [124, 59], warm: [43, 103], cold: [142, 107] };
const MONKEY_VIA = {
  hot: [[136, 78]],
  warm: [[128, 82], WAYPOINT, [62, 100]],
  cold: [[152, 90]],
  towel: [
    [128, 82],
    [96, 80],
    [88, 62],
  ],
};

// The totonou cycle: HOT, then COLD, then REST, each for `need` seconds. `tag` is where its
// "go here next" tag floats while he is elsewhere.
const CYCLE_STEPS = [
  { k: 'hot', lab: '1 HOT', c: '#ff8a3a', need: 3, tag: [111, 47] },
  { k: 'cold', lab: '2 COLD', c: '#5aa8ff', need: 2, tag: [124, 86] },
  { k: 'deck', lab: '3 REST', c: '#8fd14f', need: 3, tag: [46, 55] },
];

// Difficulty levels: a head start on the difficulty ramp (d), and a bigger multiplier (m) on the final score.
const LEVELS = [
  { n: 'WARM', m: 1, d: 0 },
  { n: 'STEAMY', m: 1.5, d: 0.35 },
  { n: 'SCALDING', m: 2, d: 0.7 },
];

/* ---------- twists: a snow monkey, the bath attendant, cold milk, sakura and icy stones ----------
   every one of them shows itself IN the scene (a sprite, a speech bubble, a blinking target), so eyes can stay on the onsen.
   Each entry is indexed by level: [WARM, STEAMY, SCALDING]. They also scale with the difficulty ramp. */
const TWIST_TUNING = {
  mkFirst: [45, 32, 24], // seconds until the first monkey
  mkRun: [6.5, 5, 4.2], // seconds the monkey takes to reach his goal
  attFirst: [60, 42, 32], // seconds until the attendant first comes out
  attPen: [6, 10, 14], // zen lost for getting in unrinsed while she watches
  milkLife: [14, 11, 9], // seconds the milk stays cold
  iceSlow: [0.65, 0.55, 0.5], // walking speed on ice
  slip: [0, 0.5, 0.8], // seconds he stops when he first slips
};

/* ===== page: canvas, elements, images and helpers ===== */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.setTransform(PIXEL_SCALE, 0, 0, PIXEL_SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // sprites are stored at 4x so they keep their detail
const stage = document.getElementById('stage');
const elScore = document.getElementById('score');
const elSoak = document.getElementById('soak');
const elTitle = document.getElementById('title');
const elOver = document.getElementById('over');
const reduceMotion = prefersReducedMotion();
const px = pixelPainter(ctx);
const txt = textPainter(ctx);
function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}
function rnd(a, b) {
  return a + Math.random() * (b - a);
}
function inEllipse(x, y, cx, cy, rx, ry) {
  const a = (x - cx) / rx;
  const b = (y - cy) / ry;
  return a * a + b * b <= 1;
}

/* ---------- sprites ----------
   All sheets are stored at 4x (the canvas's real resolution) and built by tools/build_onsensei.py from art/sheets/.
   bg 160x172 scene;  walk 18x26: right, bucket, wave, back, front+towel;  head 16x14 (cut at the waterline):
   relaxed, towel, chilly, frozen, hot, overheated;  portrait 56x56: relaxed, towel, bucket, pruny, sake, chilly,
   cold, frozen, hot, overheated;  guest 12x12 heads;  prop 16x12: bucket, tray, sake, towel, ladle;  cheer 40x40 */
// An image the art pipeline did not produce is a 1x1 placeholder: draw a fallback shape instead.
function loaded(i) {
  return i.complete && i.naturalWidth > 1;
}
const bgImg = img(BG_IMG);
const walkImg = img(WALK_IMG);
const headImg = img(HEAD_IMG);
const portraitImg = img(PORTRAIT_IMG);
const guestImg = img(GUEST_IMG);
const propImg = img(PROP_IMG);
const cheerImg = img(CHEER_IMG);

/* ===== state ===== */
let state = 'title'; // 'title' | 'play' | 'over'
let curLevel = LEVELS[0];
let levelIndex = 0;
let now = 0; // seconds since the page opened (animation clock, runs on the title screen too)
let playT = 0; // seconds of this game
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
let towelT = 0; // a cold towel is on his head
let spot = 'warm'; // where he is (or last was, while walking): a pool or 'deck'
let walk = null; // the walk in progress
let cycleStep = 0; // the index of the next CYCLE_STEPS step
let cycleT = 0; // seconds spent on the current step
let totonouCount = 0;
let sipT = 0; // drinking the sake
let happyT = 0; // grinning after a totonou
// events: snow, sun, a hot surge in one pool, a bus tour filling one pool
let curEvent = null;
let nextEvent = null;
let lastType = '';
let guests = []; // the bus tour
let tray = null; // the floating sake tray
let trayCooldown = 14;
// twists
let monkey = null;
let monkeyAt = 0;
let attendant = null;
let attendantAt = 0;
let milk = null;
let milkAt = 0;
let sakura = null;
let sakuraAt = 0;
let iceAlpha = 0; // how glazed the stone path is, 0..1
let rinsed = false; // rinsed at the bucket since his last dip
let rinseT = 0;
let rinseQueued = false; // rinse once the walk to the deck ends
let milkQueued = false; // drink once the walk to the deck ends
let drinkT = 0;
// effects and feedback
let banner = null; // the TOTONOU! banner
let popups = []; // floating text
let steam = [];
let snow = [];
let particles = [];
let petals = [];
let secondT = 0; // points are shown once a second...
let secondPoints = 0; // ...totted up here
let warnT = 0;
let overT = 0; // delay before the game-over panel shows
let tapHintT = 0;

/* ===== sound ===== */
const sfx = {
  step: function () {
    beep(520, 0.03, 'triangle', 0.03, 80);
  },
  splash: function () {
    beep(900, 0.12, 'triangle', 0.05, -600);
    beep(1400, 0.08, 'sine', 0.03, -900, 0.04);
  },
  out: function () {
    beep(500, 0.08, 'triangle', 0.04, 400);
  },
  towel: function () {
    beep(1320, 0.06, 'sine', 0.05);
    beep(1760, 0.1, 'sine', 0.05, 0, 0.07);
  },
  sake: function () {
    [1047, 1319, 1568].forEach(function (f, i) {
      beep(f, 0.09, 'triangle', 0.06, 0, i * 0.06);
    });
  },
  pip: function () {
    beep(880, 0.07, 'square', 0.04);
    beep(1175, 0.09, 'square', 0.04, 0, 0.07);
  },
  toto: function () {
    [587, 740, 880, 1175, 880, 1175, 1480].forEach(function (f, i) {
      beep(f, 0.12, 'square', 0.05, 0, i * 0.08);
    });
  },
  warn: function () {
    beep(330, 0.08, 'square', 0.035, -60);
  },
  nope: function () {
    beep(140, 0.1, 'square', 0.05, -30);
  },
  news: function () {
    beep(988, 0.08, 'triangle', 0.05);
    beep(740, 0.12, 'triangle', 0.05, 0, 0.1);
  },
  drop: function () {
    beep(392, 0.15, 'triangle', 0.05, -120);
    beep(294, 0.2, 'triangle', 0.05, -80, 0.12);
  },
  monkey: function () {
    beep(1500, 0.06, 'square', 0.04, 500);
    beep(1700, 0.07, 'square', 0.04, 500, 0.09);
  },
  shoo: function () {
    beep(700, 0.12, 'triangle', 0.06, -450);
    beep(1200, 0.06, 'square', 0.03, 300, 0.05);
  },
  bell: function () {
    beep(1568, 0.3, 'sine', 0.05);
    beep(2093, 0.35, 'sine', 0.03, 0, 0.12);
  },
  slip: function () {
    beep(420, 0.18, 'sawtooth', 0.03, -260);
  },
  chime: function () {
    [880, 988, 1175, 1319, 1568].forEach(function (f, i) {
      beep(f, 0.16, 'sine', 0.04, 0, i * 0.07);
    });
  },
  over: function () {
    [784, 659, 587, 440, 392].forEach(function (f, i) {
      beep(f, 0.28, 'triangle', 0.07, 0, i * 0.2);
    });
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
let tuneT = 0;
function music(dt) {
  tuneT -= dt;
  if (tuneT > 0) return;
  tuneT += TUNE_STEP;
  const n = TUNE[tuneStep % TUNE.length];
  if (n >= 0) {
    beep(PENTATONIC[n], 0.5, 'triangle', 0.035);
    beep(PENTATONIC[n] * 2, 0.18, 'sine', 0.008);
  }
  // a soft bass on beats 1 and 3 of each bar, alternating chords every two bars
  if (tuneStep % 8 === 0) beep(tuneStep % 32 < 16 ? 73.4 : 110, 0.9, 'sine', 0.05);
  if (tuneStep % 8 === 4) beep(tuneStep % 32 < 16 ? 110 : 98, 0.6, 'sine', 0.03);
  tuneStep++;
}

/* ===== rules: derived state ===== */
// The difficulty ramp: 1 at the start of WARM, up to 2.2, plus the level's head start.
function diff() {
  return Math.min(2.2, 1 + playT / 90 + curLevel.d);
}
// Where he is for temperature: walking counts as the deck.
function place() {
  return walk ? 'deck' : spot;
}
// The afterglow: on the REST step, out of the water, being cool is bliss rather than a chill.
function glow() {
  return cycleStep === 2 && (walk || spot === 'deck');
}
// The bottom of the green band right now (it drops to FREEZING in the afterglow).
function bandFloor() {
  return glow() ? FREEZING : bandLo;
}
function inBand() {
  return heat >= bandFloor() && heat <= bandHi;
}
// Sharing his pool with a bus tour or the monkey: no points.
function crowded() {
  return !walk && (busy(spot) || monkeyIn(spot));
}
// A bus tour has taken pool k.
function busy(k) {
  return curEvent && curEvent.type === 'bus' && curEvent.pool === k;
}
function monkeyIn(k) {
  return monkey && monkey.mode === 'sit' && monkey.goal === k;
}
// The pull of each place right now, with the weather: its target heat, how fast he heads there
// (heat per second) and the prune per second.
function placePull(k) {
  const p = PLACES[k];
  let tgt = p.tgt;
  let rate = p.rate;
  const pr = p.prune;
  if (curEvent) {
    if (curEvent.type === 'snow') {
      if (k === 'deck') {
        tgt = 5;
        rate = 4;
      } else if (k === 'cold') rate = 10;
      else if (k === 'warm') tgt = 64;
    } else if (curEvent.type === 'sun') {
      tgt = Math.min(100, tgt + 14);
      if (k === 'cold') rate = 7;
      else if (k === 'warm') rate = 2.6;
    } else if (curEvent.type === 'surge' && curEvent.pool === k) {
      if (k === 'hot') rate = 12;
      else if (k === 'warm') {
        tgt = 92;
        rate = 4.5;
      } else {
        tgt = 40;
        rate = 5;
      }
    }
  }
  return { tgt: tgt, rate: rate, pr: pr };
}

/* ===== rules: effects spawned by the rules ===== */
// Floating text, kept inside the screen.
function pop(x, y, t, c, life, size) {
  const sz = size || 6;
  popups.push({
    x: clamp(x, 2 + (t.length * sz) / 2, W - 2 - (t.length * sz) / 2),
    y: y,
    txt: t,
    c: c,
    life: life || 1,
    max: life || 1,
    s: sz,
  });
}
function splash(x, y, n) {
  for (let i = 0; i < (reduceMotion ? 3 : n || 8); i++)
    particles.push({
      x: x + rnd(-5, 5),
      y: y,
      vx: rnd(-20, 20),
      vy: -rnd(15, 40),
      life: rnd(0.3, 0.55),
      c: i % 2 ? '#e8fbff' : '#9fd8ff',
    });
}
function sparkle(x, y, n) {
  for (let i = 0; i < (reduceMotion ? 4 : n); i++)
    particles.push({
      x: x,
      y: y,
      vx: rnd(-45, 45),
      vy: -rnd(20, 70),
      life: rnd(0.5, 0.9),
      c: pick(['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}

/* ===== rules: paths ===== */
// Things that walk a path ({pts, seg, x, y, dx}) between waypoints.
function pathLength(p) {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return L;
}
// Moves `o` along its path by spd * dt; returns true at the end of it.
function follow(o, spd, dt) {
  let st = spd * dt;
  while (st > 0 && o.seg < o.pts.length - 1) {
    const b = o.pts[o.seg + 1];
    const dx = b[0] - o.x;
    const dy = b[1] - o.y;
    const dl = Math.hypot(dx, dy);
    if (dl > 0.01) o.dx = dx / dl;
    if (dl <= st) {
      o.x = b[0];
      o.y = b[1];
      o.seg++;
      st -= dl;
    } else {
      o.x += (dx / dl) * st;
      o.y += (dy / dl) * st;
      st = 0;
    }
  }
  return o.seg >= o.pts.length - 1;
}

/* ===== rules: game flow ===== */
function startGame() {
  unlockAudio();
  state = 'play';
  won = false;
  playT = 0;
  bandLo = BAND_LO;
  bandHi = BAND_HI;
  score = 0;
  points = 0;
  heat = 50;
  prune = 0;
  zen = 100;
  multiplier = 1;
  towels = 2;
  towelT = 0;
  lowArmed = true;
  totonouCount = 0;
  spot = 'warm';
  walk = null;
  cycleStep = 0;
  cycleT = 0;
  curEvent = null;
  lastType = '';
  guests = [];
  tray = null;
  trayCooldown = rnd(12, 18);
  sipT = 0;
  happyT = 0;
  banner = null;
  popups = [];
  particles = [];
  snow = [];
  secondT = 0;
  secondPoints = 0;
  warnT = 0;
  overT = 0;
  tuneStep = 0;
  tuneT = 0;
  tapHintT = 5;
  nextEvent = plan(16);
  resetTwists();
  elTitle.hidden = true;
  elOver.hidden = true;
  hud();
}
/* ---------- events: one at a time, never the same kind twice in a row, announced in the forecast ---------- */
function plan(when) {
  const types = ['snow', 'sun', 'surge', 'bus'].filter(function (t) {
    return t !== lastType;
  });
  const t = pick(types);
  return { type: t, pool: pick(POOLS), at: when, dur: rnd(10, 14) };
}
const EVENT_NAME = { snow: 'SNOW', sun: 'SUN', surge: 'SURGE', bus: 'BUS TOUR' };
function startEvent() {
  curEvent = nextEvent;
  nextEvent = null;
  curEvent.end = playT + curEvent.dur;
  lastType = curEvent.type;
  sfx.news();
  const p = PLACES[curEvent.pool];
  if (curEvent.type === 'bus') {
    const n = Math.random() < 0.5 ? 2 : 3;
    guests = [];
    for (let i = 0; i < n; i++) {
      guests.push({
        x: p.x + p.g[i][0],
        y: p.y + p.g[i][1],
        f: Math.floor(Math.random() * 6),
        ph: Math.random() * 6,
      });
      splash(p.x + p.g[i][0], p.y + p.g[i][1], 5);
    }
    pop(p.x, p.y - 26, 'BUS TOUR!', '#ffd84a', 1.6);
  } else if (curEvent.type === 'surge') pop(p.x, p.y - 26, 'SURGE!', '#ff7a45', 1.6);
  else
    pop(
      80,
      40,
      curEvent.type === 'snow' ? 'SNOW!' : 'SUNNY!',
      curEvent.type === 'snow' ? '#e8fbff' : '#ffd84a',
      1.6,
      8,
    );
}
function endEvent() {
  if (curEvent.type === 'bus')
    guests.forEach(function (g) {
      splash(g.x, g.y, 4);
    });
  guests = [];
  const d = diff();
  const gap = Math.max(9, rnd(14, 22) / Math.sqrt(d));
  nextEvent = plan(playT + gap);
  curEvent = null;
}
function gameOver() {
  state = 'over';
  overT = won ? 2.4 : 1.1;
  if (!won) sfx.over();
  let base = Math.floor(points);
  let bonus = '';
  if (won) {
    // reaching totonou: a win bonus, plus more for doing it fast and staying calm
    const speed = Math.max(0, Math.round((PAR - playT) * 40));
    const calm = Math.round(zen * 20);
    base += 5000 + speed + calm;
    bonus = 'TOTONOU +5000<br>SPEED +' + speed + ' &middot; CALM +' + calm;
  }
  score = Math.min(MAX_SCORE, Math.round(base * curLevel.m));
  reportScore(score);
  if (score > best) {
    best = score;
    bestStore.save(best);
  }
  showResults(base, bonus);
}

/* ---------- walking: out of the water at the rim, along the stone path, in at the next rim ---------- */
const WALK_SPEED = 26; // world pixels per second

function goTo(k) {
  if (state !== 'play') return;
  if (walk ? walk.dest === k : spot === k) return;
  if (k !== 'deck' && busy(k)) {
    pop(PLACES[k].x, PLACES[k].y - 20, 'FULL!', '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  if (k !== 'deck' && monkeyIn(k)) {
    pop(monkey.x, monkey.y - 30, 'SHOO IT FIRST', '#ffb7c9', 1.2);
    sfx.nope();
    return;
  }
  rinseQueued = false;
  milkQueued = false;
  rinseT = 0;
  let sx;
  let sy;
  const fresh = !walk;
  if (walk) {
    sx = walk.x;
    sy = walk.y;
  } else if (spot === 'deck') {
    sx = PLACES.deck.x;
    sy = PLACES.deck.y;
  } else {
    sx = PLACES[spot].rim[0];
    sy = PLACES[spot].rim[1];
    splash(PLACES[spot].x, PLACES[spot].y, 6);
    sfx.out();
    if (tray && tray.pool === spot) tray.lost = true;
  }
  const end = k === 'deck' ? [PLACES.deck.x, PLACES.deck.y] : PLACES[k].rim;
  const pts = [[sx, sy]];
  // the upper places (the hot pool's rim and the deck) are joined directly; anything lower goes via the waypoint
  if (!(sy < 92 && end[1] < 92) && Math.abs(sx - WAYPOINT[0]) + Math.abs(sy - WAYPOINT[1]) > 3)
    pts.push(WAYPOINT);
  pts.push(end);
  walk = {
    pts: pts,
    seg: 0,
    x: sx,
    y: sy,
    dest: k,
    // a fresh short walk takes at least 1.2 s; a change of mind mid-walk goes at full speed
    spd: fresh ? Math.min(WALK_SPEED, pathLength(pts) / 1.2) : WALK_SPEED,
    t: walk ? walk.t : 0,
    dx: 1,
    dy: 0,
    pause: 0,
    slip: walk ? walk.slip : false,
  };
}
function arrive() {
  const k = walk.dest;
  const rq = rinseQueued && k === 'deck';
  walk = null;
  spot = k;
  if (k !== 'deck') {
    splash(PLACES[k].x, PLACES[k].y, 10);
    sfx.splash();
    etiquette(k);
  } else {
    sfx.step();
    if (milkQueued && milk) drinkMilk();
    if (rinseQueued) startRinse();
  }
  milkQueued = false;
  rinseQueued = false;
  // the totonou order: HOT, then COLD, then REST. Going back to the same step is fine, anything else starts over.
  // A quick rinse at the bucket on the way to COLD is allowed.
  if (cycleStep === 1 && k !== 'cold' && k !== 'hot' && !rq) cycleStep = 0;
  else if (cycleStep === 2 && k !== 'deck' && k !== 'cold') cycleStep = 0;
  cycleT = 0;
}
// A cold towel on his head: for 6 s his heat cannot rise.
function useTowel() {
  if (state !== 'play') return;
  if (walk || spot === 'deck') {
    pop(PLACES.deck.x, PLACES.deck.y - 34, 'SOAK FIRST', '#bfe8ff', 1);
    sfx.nope();
    return;
  }
  if (towelT > 0) return;
  if (towels <= 0) {
    pop(PLACES[spot].x, PLACES[spot].y - 22, 'NO TOWELS', '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  towels--;
  towelT = 6;
  sfx.towel();
  pop(PLACES[spot].x, PLACES[spot].y - 22, 'AAAH...', '#bfe8ff', 1.2);
}
// The cycle is complete: points, a bigger multiplier, a towel back, and maybe the win.
function totonou() {
  const pts = 200 * multiplier;
  points += pts;
  totonouCount++;
  banner = { t: 0, pts: pts, m: multiplier };
  multiplier = Math.min(MAX_MULTIPLIER, multiplier + 1);
  towels = Math.min(MAX_TOWELS, towels + 1);
  cycleStep = 0;
  cycleT = 0;
  happyT = 3;
  sfx.toto();
  sparkle(PLACES.deck.x, PLACES.deck.y - 20, 24);
  if (totonouCount >= GOAL) {
    won = true;
    banner.win = true;
    gameOver();
  }
}

/* ===== rules: twists ===== */
function resetTwists() {
  monkey = null;
  attendant = null;
  milk = null;
  sakura = null;
  iceAlpha = 0;
  rinsed = false;
  rinseT = 0;
  rinseQueued = false;
  milkQueued = false;
  drinkT = 0;
  petals = [];
  monkeyAt = TWIST_TUNING.mkFirst[levelIndex];
  attendantAt = TWIST_TUNING.attFirst[levelIndex];
  milkAt = rnd(26, 32);
  sakuraAt = rnd(38, 48);
}
/* the snow monkey: sneaks in from the bamboo, either for his towels or for a hot bath in the pool he wants next.
   mode: 'go' (on his way) -> 'sit' (bathing) -> 'run' (leaving); 'flee' when shooed. hold: carrying a stolen towel. */
function spawnMonkey() {
  const np = cycleStep === 0 ? 'hot' : cycleStep === 1 ? 'cold' : null;
  const cand = POOLS.filter(function (k) {
    return k !== spot && !busy(k) && !(walk && walk.dest === k);
  });
  let goal;
  if (towels > 0 && (Math.random() < 0.45 || !cand.length)) goal = 'towel';
  else if (cand.length) goal = cand.includes(np) && Math.random() < 0.7 ? np : pick(cand);
  else {
    monkeyAt = playT + 6;
    return;
  }
  const pts = [MONKEY_ENTRY.slice()].concat(MONKEY_VIA[goal], [
    goal === 'towel' ? [TOWEL_SHELF[0] + 7, TOWEL_SHELF[1] + 3] : MONKEY_SPOT[goal],
  ]);
  monkey = {
    pts: pts,
    seg: 0,
    x: pts[0][0],
    y: pts[0][1],
    dx: -1,
    goal: goal,
    mode: 'go',
    t: 0,
    hold: false,
    sitT: 0,
    v: pathLength(pts) / (TWIST_TUNING.mkRun[levelIndex] / Math.min(1.3, 1 + (diff() - 1) * 0.25)),
  };
  sfx.monkey();
  pop(146, 62, 'MONKEY!', '#ffb7c9', 1.4);
}
function monkeyLeave(v, mode) {
  const back = [[monkey.x, monkey.y]];
  for (let i = monkey.seg; i >= 0; i--) back.push(monkey.pts[i]);
  monkey.pts = back;
  monkey.seg = 0;
  monkey.v = v;
  monkey.mode = mode || 'run';
}
function updMonkey(dt) {
  if (!monkey) {
    if (playT >= monkeyAt) {
      if (attendant) monkeyAt = playT + 5;
      else spawnMonkey();
    }
    return;
  }
  monkey.t += dt;
  if (monkey.mode === 'go') {
    if (follow(monkey, monkey.v, dt)) {
      if (monkey.goal === 'towel') {
        if (towels > 0) {
          towels--;
          monkey.hold = true;
          pop(TOWEL_SHELF[0] + 8, TOWEL_SHELF[1] + 12, 'TOWEL STOLEN!', '#ff7a8a', 1.4);
          sfx.drop();
        }
        monkeyLeave(22);
      } else if (busy(monkey.goal))
        monkeyLeave(26); // the bus tour got there first
      else {
        monkey.mode = 'sit';
        monkey.sitT = 12;
        splash(monkey.x, monkey.y, 8);
        sfx.splash();
        pop(monkey.x, monkey.y - 18, 'MONKEY BATH!', '#ffb7c9', 1.4);
      }
    }
  } else if (monkey.mode === 'sit') {
    monkey.sitT -= dt;
    if (monkey.sitT <= 0) {
      splash(monkey.x, monkey.y, 6);
      monkeyLeave(26);
    }
  } else if (follow(monkey, monkey.v, dt)) {
    monkey = null;
    monkeyAt = playT + rnd(28, 40) / Math.sqrt(diff());
  }
}
// He can be shooed on his way in, in the bath, or while he runs off with a towel.
function shooable() {
  return monkey && (monkey.mode === 'go' || monkey.mode === 'sit' || monkey.hold);
}
function monkeyHit(x, y) {
  return shooable() && Math.hypot(x - monkey.x, y - (monkey.y - 4)) < 13;
}
function shoo() {
  if (monkey.hold) {
    towels = Math.min(MAX_TOWELS, towels + 1);
    monkey.hold = false;
    pop(monkey.x, monkey.y - 18, 'GOT IT BACK!', '#bfe8ff', 1.3);
    sfx.towel();
  } else {
    const p = 50 * multiplier;
    points += p;
    pop(monkey.x, monkey.y - 18, 'SHOO! +' + p, '#ffd84a', 1.2);
    sfx.shoo();
  }
  if (monkey.mode === 'sit') splash(monkey.x, monkey.y, 8);
  monkeyLeave(70, 'flee');
}

/* the bath attendant: comes out of the house and watches. While she watches, rinse at the bucket before every dip.
   mode: 'in' (walking to her post) -> 'watch' (for 14 s) -> 'out'. a: her fade in/out; bow/mad: seconds of her reaction. */
function updAttendant(dt) {
  if (!attendant) {
    if (playT >= attendantAt) {
      if (monkey && monkey.mode !== 'flee' && monkey.mode !== 'run') attendantAt = playT + 4;
      else {
        attendant = {
          pts: [ATTENDANT_DOOR.slice(), ATTENDANT_POST.slice()],
          seg: 0,
          x: ATTENDANT_DOOR[0],
          y: ATTENDANT_DOOR[1],
          dx: -1,
          mode: 'in',
          a: 0,
          bow: 0,
          mad: 0,
        };
        sfx.bell();
      }
    }
    return;
  }
  attendant.bow = Math.max(0, attendant.bow - dt);
  attendant.mad = Math.max(0, attendant.mad - dt);
  if (attendant.mode === 'in') {
    attendant.a = Math.min(1, attendant.a + dt * 2);
    if (follow(attendant, 12, dt)) {
      attendant.mode = 'watch';
      attendant.end = playT + 14;
    }
  } else if (attendant.mode === 'watch') {
    if (playT >= attendant.end) {
      attendant.mode = 'out';
      attendant.pts = [[attendant.x, attendant.y], ATTENDANT_DOOR.slice()];
      attendant.seg = 0;
    }
  } else if (follow(attendant, 12, dt)) {
    attendant.a -= dt * 2.5;
    if (attendant.a <= 0) {
      attendant = null;
      attendantAt = playT + rnd(40, 55) / Math.sqrt(diff());
    }
  }
}
function watching() {
  return attendant && attendant.mode === 'watch';
}
function bucketHit(x, y) {
  return Math.abs(x - BUCKET[0]) <= 9 && y >= BUCKET[1] - 14 && y <= BUCKET[1] + 4;
}
function startRinse() {
  rinseQueued = false;
  rinseT = 0.9;
  rinsed = true;
  heat = Math.max(0, heat - 6);
  sfx.splash();
  splash(PLACES.deck.x, PLACES.deck.y - 22, 9);
  pop(PLACES.deck.x, PLACES.deck.y - 36, 'RINSED', '#bfe8ff', 1);
}
function useBucket() {
  if (state !== 'play' || rinseT > 0) return;
  if (!walk && spot === 'deck') {
    startRinse();
    return;
  }
  goTo('deck');
  if (walk && walk.dest === 'deck') rinseQueued = true; // walk up to the bucket first
}
// He just got into pool k: bows or scolding if she is watching. Either way he needs a fresh rinse.
function etiquette(k) {
  if (watching()) {
    if (rinsed) {
      const p = 100 * multiplier;
      points += p;
      attendant.bow = 1.4;
      pop(PLACES[k].x, PLACES[k].y - 24, 'MANNERS +' + p, '#8fd14f', 1.4);
      sfx.pip();
    } else {
      zen = Math.max(4, zen - TWIST_TUNING.attPen[levelIndex]);
      attendant.mad = 1.6;
      pop(PLACES[k].x, PLACES[k].y - 24, 'RINSE FIRST!', '#ff7a8a', 1.4);
      sfx.nope();
    }
  }
  rinsed = false;
}

/* a bottle of cold milk on the deck, the classic after-bath treat: cools a fever, calms, un-prunes */
function updMilk(dt) {
  if (!milk) {
    if (playT >= milkAt) {
      milk = { t: TWIST_TUNING.milkLife[levelIndex], max: TWIST_TUNING.milkLife[levelIndex] };
      sfx.news();
      pop(MILK_CRATE[0], MILK_CRATE[1] - 18, 'COLD MILK!', '#fff6e6', 1.4);
    }
    return;
  }
  milk.t -= dt;
  if (milk.t <= 0) {
    milk = null;
    milkQueued = false;
    milkAt = playT + rnd(36, 48);
  }
}
function milkHit(x, y) {
  return (
    milk && Math.abs(x - MILK_CRATE[0]) <= 9 && y >= MILK_CRATE[1] - 16 && y <= MILK_CRATE[1] + 4
  );
}
function drinkMilk() {
  const p = 80 * multiplier;
  points += p;
  zen = Math.min(100, zen + 30);
  prune = Math.max(0, prune - 30);
  heat += (50 - heat) * 0.5;
  drinkT = 1.6;
  milk = null;
  milkQueued = false;
  milkAt = playT + rnd(36, 48);
  pop(PLACES.deck.x, PLACES.deck.y - 36, 'GULP! +' + p, '#fff6e6', 1.4);
  sfx.sake();
  sparkle(PLACES.deck.x, PLACES.deck.y - 24, 10);
}
function useMilk() {
  if (state !== 'play') return;
  if (!walk && spot === 'deck') {
    drinkMilk();
    return;
  }
  goTo('deck');
  if (walk && walk.dest === 'deck') milkQueued = true;
}

/* sakura: petals fall for a while, and every point he earns in the green counts double */
function updSakura(dt) {
  if (!sakura) {
    if (playT >= sakuraAt) {
      if (curEvent && curEvent.type === 'snow') sakuraAt = playT + 4;
      else {
        sakura = { end: playT + 10 };
        sfx.chime();
        pop(80, 34, 'SAKURA! x2', '#ffb7c9', 1.8, 8);
      }
    }
  } else if (playT >= sakura.end) {
    sakura = null;
    sakuraAt = playT + rnd(50, 70);
  }
  if (sakura && petals.length < (reduceMotion ? 10 : 36) && Math.random() < dt * 14)
    petals.push({
      x: rnd(-20, W - 20),
      y: -3,
      vx: rnd(5, 12),
      vy: rnd(9, 15),
      s: Math.random() * 6,
      c: pick(['#ffb7c9', '#ff9ab8', '#fff0f4']),
    });
}
function updPetals(dt) {
  for (const q of petals) {
    q.x += (q.vx + Math.sin(now * 2 + q.s) * 6) * dt;
    q.y += q.vy * dt;
  }
  petals = petals.filter(function (q) {
    return q.y < SCENE_H && q.x < W + 4;
  });
}
// Twists that tick while playing; icy stones follow the snow.
function updTwists(dt) {
  updMonkey(dt);
  updAttendant(dt);
  updMilk(dt);
  updSakura(dt);
  // snow glazes the stone path with ice a couple of seconds in; it melts slowly afterwards
  const glaze = curEvent && curEvent.type === 'snow' && playT - (curEvent.end - curEvent.dur) > 2;
  const was = iceAlpha > 0.5;
  iceAlpha = clamp(iceAlpha + (glaze ? 0.6 : -0.3) * dt, 0, 1);
  if (!was && iceAlpha > 0.5) pop(WAYPOINT[0], WAYPOINT[1] - 14, 'ICY PATH!', '#e8fbff', 1.6);
  rinseT = Math.max(0, rinseT - dt);
  drinkT = Math.max(0, drinkT - dt);
}
function onIce(x, y) {
  return iceAlpha > 0.5 && Math.hypot(x - WAYPOINT[0], (y - WAYPOINT[1]) * 1.2) < ICE_RADIUS;
}

/* ===== rules: the frame update ===== */
function update(dt) {
  now += dt;
  const play = state === 'play';
  updAmbient(dt); // the title screen keeps the onsen alive
  if (walk) updWalk(dt);
  if (play) updPlay(dt);
  if (state === 'over' && overT > 0) {
    overT -= dt;
    if (overT <= 0) elOver.hidden = false;
  }
  updFeedback(dt);
}

// One frame of play. Order matters: totonou() may end the game halfway through (a win), and
// the rest of the frame still runs.
function updPlay(dt) {
  playT += dt;
  music(dt);
  updBody(dt);
  // points are totted up and shown once a second
  secondT += dt;
  if (secondT >= 1) {
    secondT -= 1;
    const sp = Math.round(secondPoints);
    secondPoints = 0;
    if (sp > 0) {
      const hx = walk ? walk.x : PLACES[spot].x;
      const hy = walk ? walk.y - 22 : PLACES[spot].y - 12;
      pop(hx + 14, hy, '+' + sp, sakura ? '#ffb7c9' : multiplier > 1 ? '#ffd84a' : '#fff6e6', 0.9);
    }
  }
  score = Math.min(MAX_SCORE, points);
  hud();
  elSoak.textContent = 'SOAK ' + clock(playT);
  updCycle(dt);
  if (!curEvent && nextEvent && playT >= nextEvent.at) startEvent();
  if (curEvent && playT >= curEvent.end) endEvent();
  updTwists(dt);
  updTray(dt);
  towelT = Math.max(0, towelT - dt);
  sipT = Math.max(0, sipT - dt);
  happyT = Math.max(0, happyT - dt);
  tapHintT = Math.max(0, tapHintT - dt);
  // a soft warning bleep when he is losing it
  warnT -= dt;
  if (zen < 30 && warnT <= 0) {
    sfx.warn();
    warnT = 1.2;
  }
  if (zen <= 0) gameOver();
}

// Heat, prune and zen, and the points he earns for being comfortable.
function updBody(dt) {
  const d = diff();
  const k = place();
  const heatK = 1 + (d - 1) * (k === 'hot' || k === 'cold' ? 0.5 : 0.9); // the extremes speed up less
  const harmK = 0.75 + (d - 1) * 0.55; // pruning and zen loss speed up with difficulty
  const pull = placePull(k);
  // the band narrows to 42..58 by ~2 min of WARM, then creeps on
  const narrow = Math.min(7, (d - 1) * BAND_NARROWING + Math.max(0, playT - 108) / 100);
  bandLo = BAND_LO + narrow;
  bandHi = BAND_HI - narrow;
  // heat: pulled toward the place's target; a cold towel stops it rising
  const gap = pull.tgt - heat;
  let step = pull.rate * heatK * dt;
  if (gap > 0 && towelT > 0) step = 0;
  heat = clamp(heat + (gap > 0 ? Math.min(gap, step) : -Math.min(-gap, step)), 0, 100);
  prune = clamp(prune + (pull.pr > 0 ? pull.pr * harmK : pull.pr) * dt, 0, 100);
  const comfy = inBand();
  const pruny = prune >= PRUNY_AT;
  if (comfy && !pruny) zen += 4 * dt;
  if (!comfy) zen -= (heat < FREEZING || heat > SCALDING ? 12 : 6) * harmK * dt;
  if (pruny) zen -= 5 * harmK * dt;
  zen = clamp(zen, 0, 100);
  if (zen < 25 && lowArmed) {
    lowArmed = false;
    if (multiplier > 1) {
      multiplier--;
      pop(80, 150, 'MULTIPLIER DOWN', '#ff7a8a', 1.4);
      sfx.drop();
    }
  }
  if (zen > 40) lowArmed = true;
  if (comfy && !pruny && !crowded()) {
    const gain = 10 * PLACES[k].f * multiplier * (sakura ? 2 : 1) * dt;
    points += gain;
    secondPoints += gain;
  }
}

// The totonou cycle: stay CYCLE_STEPS[step].need seconds in the right place to move on.
function updCycle(dt) {
  if (walk) return;
  const step = CYCLE_STEPS[cycleStep];
  if (spot !== step.k) return;
  cycleT += dt;
  if (cycleT < step.need) return;
  if (cycleStep === 2) {
    totonou();
    return;
  }
  cycleStep++;
  cycleT = 0;
  sfx.pip();
  if (cycleStep === 1) pop(PLACES.hot.x, PLACES.hot.y - 22, 'NOW COLD!', '#7fc8ff', 1.2);
  else pop(PLACES.cold.x, PLACES.cold.y - 22, 'NOW REST!', '#ffd84a', 1.2);
}

// Walking: along the path, slowed (and once tripped up) by icy stones.
function updWalk(dt) {
  const b = walk.pts[walk.seg + 1];
  const dx = b[0] - walk.x;
  const dy = b[1] - walk.y;
  const dl = Math.hypot(dx, dy);
  let st = walk.spd * dt;
  walk.t += dt;
  if (dl > 0.01) {
    walk.dx = dx / dl;
    walk.dy = dy / dl;
  }
  if (onIce(walk.x, walk.y)) {
    st *= TWIST_TUNING.iceSlow[levelIndex];
    if (!walk.slip) {
      walk.slip = true;
      if (TWIST_TUNING.slip[levelIndex] > 0) {
        walk.pause = TWIST_TUNING.slip[levelIndex];
        pop(walk.x, walk.y - 34, 'SLIP!', '#e8fbff', 1);
        sfx.slip();
      }
    }
  }
  if (walk.pause > 0) {
    walk.pause -= dt;
    st = 0;
  }
  if (st > 0) {
    if (dl <= st) {
      walk.x = b[0];
      walk.y = b[1];
      walk.seg++;
      if (walk.seg >= walk.pts.length - 1) arrive();
    } else {
      walk.x += (dx / dl) * st;
      walk.y += (dy / dl) * st;
    }
  }
  // a footstep every other walk frame (8 frames a second)
  if (
    walk &&
    Math.floor(walk.t * 8) !== Math.floor((walk.t - dt) * 8) &&
    Math.floor(walk.t * 8) % 2 === 0
  )
    sfx.step();
}

/* ---------- a tray of sake drifts across his pool now and then: tap it for points ---------- */
// Past its far side, taken, or left behind when he climbed out: it fades away.
function trayLeaving() {
  return tray.got || tray.lost || (tray.x - tray.x1) * tray.dir > 0;
}
function updTray(dt) {
  if (!tray && !walk && spot !== 'deck') {
    trayCooldown -= dt;
    if (trayCooldown <= 0) {
      const tp = PLACES[spot];
      const ty = tp.y + 5;
      // half the pool's width at the tray's line
      const half = tp.rx * Math.sqrt(Math.max(0.2, 1 - Math.pow((ty - tp.cy) / tp.ry, 2)));
      const dir = Math.random() < 0.5 ? 1 : -1;
      tray = {
        pool: spot,
        x: tp.cx - dir * (half - 2),
        x1: tp.cx + dir * (half - 2),
        y: ty,
        dir: dir,
        v: (2 * half - 4) / 6.5, // crosses in 6.5 s
        a: 0, // fade: 0..1 in, then counts on to 1.6 out
      };
      trayCooldown = rnd(14, 22);
    }
  }
  if (tray) {
    tray.x += tray.dir * tray.v * dt;
    if (trayLeaving()) tray.a += dt * 2.5;
    else tray.a = Math.min(1, tray.a + dt * 3);
    if (trayLeaving() && tray.a >= 1.6) tray = null;
  }
}

/* ---------- ambient effects: steam, snow, particles, popups (they never touch the rules) ---------- */
function spawnSteam(dt) {
  const hard = curEvent && curEvent.type === 'snow';
  for (const k of POOLS) {
    const p = PLACES[k];
    let rate = k === 'hot' ? 7 : k === 'warm' ? 2.2 : 0;
    if (hard) rate = rate * 2 + (k === 'cold' ? 1.2 : 0);
    if (curEvent && curEvent.type === 'surge' && curEvent.pool === k) rate += 9;
    if (curEvent && curEvent.type === 'sun') rate *= 0.7;
    if (reduceMotion) rate *= 0.4;
    if (Math.random() < rate * dt) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * 0.75;
      steam.push({
        x: p.cx + Math.cos(a) * r * p.rx,
        y: p.cy + Math.sin(a) * r * p.ry,
        life: 0,
        max: rnd(1.6, 2.8),
        s: Math.random() * 6,
        w: Math.random() < 0.4 ? 2 : 1,
      });
    }
  }
}
function updAmbient(dt) {
  spawnSteam(dt);
  for (const s of steam) {
    s.life += dt;
    s.y -= (reduceMotion ? 3 : 6) * dt;
  }
  steam = steam.filter(function (s) {
    return s.life < s.max;
  });
  const snowing = curEvent && curEvent.type === 'snow';
  if (snowing || snow.length) {
    if (snowing && snow.length < (reduceMotion ? 18 : 55) && Math.random() < dt * 30)
      snow.push({ x: rnd(0, W), y: -2, v: rnd(8, 16), s: Math.random() * 6 });
    for (const s of snow) {
      s.y += s.v * dt;
      s.x += Math.sin(now * 1.5 + s.s) * 4 * dt;
    }
    snow = snow.filter(function (s) {
      return s.y < SCENE_H;
    });
  }
}
function updFeedback(dt) {
  if (banner) {
    banner.t += dt;
    if (banner.t > 2.4) banner = null;
  }
  for (const q of particles) {
    q.vy += 120 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.life -= dt;
  }
  particles = particles.filter(function (q) {
    return q.life > 0;
  });
  updPetals(dt);
  for (const q of popups) {
    q.y -= 12 * dt;
    q.life -= dt;
  }
  popups = popups.filter(function (q) {
    return q.life > 0;
  });
}

/* ===== page HUD ===== */
// The six-digit score over the scene.
function hud() {
  let s = String(Math.floor(score));
  while (s.length < 6) s = '0' + s;
  elScore.textContent = s;
}
// Onsen time: the soak clock runs ten times faster than real time, shown as m:ss.
function clock(t) {
  let s = Math.floor(t * 10);
  const m = Math.floor(s / 60);
  s %= 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function rankName() {
  if (won) return playT < 150 ? 'TOTONOU MASTER' : 'ONSEN SENSEI';
  if (totonouCount >= 3) return 'ALMOST ZEN';
  if (totonouCount >= 1) return 'REGULAR';
  return score < 1000 ? 'TOURIST' : 'SOAKER';
}
// Fills in the game-over panel (it shows once overT runs out). `base` is the score before the level multiplier.
function showResults(base, bonus) {
  document.getElementById('bonus').innerHTML = bonus;
  document.getElementById('verdict').innerHTML = won ? 'TOTONOU!' : 'NOT<br>RELAXED!';
  document.getElementById('mode').textContent = levelLabel(curLevel, base);
  document.getElementById('final').textContent = score;
  document.getElementById('rank').textContent = rankName();
  document.getElementById('soaked').textContent = clock(playT);
  document.getElementById('toto').textContent = totonouCount;
  document.getElementById('best').textContent = best;
  hud();
}

/* ===== render: cached images ===== */
// An offscreen canvas the size of the stored scene (4x), with its context.
function sceneCanvas() {
  const c = document.createElement('canvas');
  c.width = SCENE_PX_W;
  c.height = SCENE_PX_H;
  return [c, c.getContext('2d')];
}

/* water masks, one per pool, at the stored 4x resolution: read from the scene's own pixels when the art is there,
   plain ellipses otherwise. Tinted copies make the cold pool bluer and a surging pool glow; outlines (rims) make the
   "go here next" glow. Both caches are rebuilt with the masks. */
let masks = null;
let maskSrc = -1; // the bg image width the masks were built from: they are rebuilt once the art has loaded
let tintCache = {};
let rimCache = {};
// The scene's pixels, or null without the art (or if the canvas refuses to read them).
function scenePixels() {
  if (!loaded(bgImg)) return null;
  try {
    const [, ox] = sceneCanvas();
    ox.drawImage(bgImg, 0, 0, SCENE_PX_W, SCENE_PX_H);
    return ox.getImageData(0, 0, SCENE_PX_W, SCENE_PX_H).data;
  } catch {
    return null;
  }
}
// Pool k's water: the pale teal pixels within its ellipse (plus a margin).
function waterMask(k, data) {
  const p = PLACES[k];
  const [c, x] = sceneCanvas();
  if (!data) {
    x.fillStyle = '#fff';
    x.beginPath();
    x.ellipse(p.cx * 4, p.cy * 4, p.rx * 4, p.ry * 4, 0, 0, Math.PI * 2);
    x.fill();
    return c;
  }
  const im = x.createImageData(SCENE_PX_W, SCENE_PX_H);
  const d = im.data;
  const x0 = Math.max(0, Math.floor((p.cx - p.rx - 6) * 4));
  const x1 = Math.min(SCENE_PX_W, Math.ceil((p.cx + p.rx + 6) * 4));
  const y0 = Math.max(0, Math.floor((p.cy - p.ry - 6) * 4));
  const y1 = Math.min(SCENE_PX_H, Math.ceil((p.cy + p.ry + 6) * 4));
  for (let py = y0; py < y1; py++)
    for (let qx = x0; qx < x1; qx++) {
      if (!inEllipse(qx / 4, py / 4, p.cx, p.cy, p.rx + 6, p.ry + 6)) continue;
      const i = (py * SCENE_PX_W + qx) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      if (g > 150 && b > 140 && b - r > 8 && g - r > 12) {
        d[i] = d[i + 1] = d[i + 2] = 255;
        d[i + 3] = 255;
      }
    }
  x.putImageData(im, 0, 0);
  return c;
}
// The stones of the path around the waypoint, glazed pale blue, for when snow ices them over.
function iceMask(data) {
  const [c, x] = sceneCanvas();
  const im = x.createImageData(SCENE_PX_W, SCENE_PX_H);
  const d = im.data;
  const R = ICE_RADIUS + 3;
  for (let iy = Math.floor((WAYPOINT[1] - R) * 4); iy < Math.ceil((WAYPOINT[1] + R) * 4); iy++)
    for (let ix = Math.floor((WAYPOINT[0] - R) * 4); ix < Math.ceil((WAYPOINT[0] + R) * 4); ix++) {
      const dist = Math.hypot(ix / 4 - WAYPOINT[0], (iy / 4 - WAYPOINT[1]) * 1.2);
      if (dist > R) continue;
      const j = (iy * SCENE_PX_W + ix) * 4;
      // stone is grey-brown, not grass; without the art everything near the waypoint counts
      const stone = data ? data[j + 1] <= data[j] + 6 && data[j] > 64 : true;
      // a solid glaze inside, a dithered edge
      if (stone && (dist < R - 2 || (ix + iy) % 3)) {
        const bright = data && data[j] + data[j + 1] > 260;
        d[j] = bright ? 236 : 186;
        d[j + 1] = bright ? 248 : 218;
        d[j + 2] = 255;
        d[j + 3] = 255;
      }
    }
  x.putImageData(im, 0, 0);
  return c;
}
function buildMasks() {
  masks = {};
  tintCache = {};
  rimCache = {};
  maskSrc = bgImg.naturalWidth;
  const data = scenePixels();
  for (const k of POOLS) masks[k] = waterMask(k, data);
  masks.ice = iceMask(data);
}
// Mask k filled with colour col.
function tinted(k, col) {
  const key = k + col;
  if (tintCache[key]) return tintCache[key];
  const [c, x] = sceneCanvas();
  x.drawImage(masks[k], 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = col;
  x.fillRect(0, 0, SCENE_PX_W, SCENE_PX_H);
  return (tintCache[key] = c);
}
// The outline of a pool's water, from its mask, for the "go here next" glow.
function rim(k, col) {
  const key = k + col;
  if (rimCache[key]) return rimCache[key];
  const m = masks[k];
  const [o, x] = sceneCanvas();
  // the mask smeared 7 px (stored) all round, minus the mask itself
  for (let a = 0; a < 16; a++)
    x.drawImage(
      m,
      Math.round(Math.cos((a / 8) * Math.PI) * 7),
      Math.round(Math.sin((a / 8) * Math.PI) * 7),
    );
  x.globalCompositeOperation = 'destination-out';
  x.drawImage(m, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = col;
  x.fillRect(0, 0, SCENE_PX_W, SCENE_PX_H);
  return (rimCache[key] = o);
}

// A solid colour copy of frame f of a sprite sheet (frames fw x fh, stored size), laid over a
// character at low alpha to tint him. One cache per sheet, keyed by frame and colour.
function frameTint(sheet, cache, f, fw, fh, col) {
  const key = f + col;
  if (cache[key]) return cache[key];
  const c = document.createElement('canvas');
  c.width = fw;
  c.height = fh;
  const x = c.getContext('2d');
  x.drawImage(sheet, f * fw, 0, fw, fh, 0, 0, fw, fh);
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = col;
  x.fillRect(0, 0, fw, fh);
  return (cache[key] = c);
}
const headTints = {};
const walkTints = {};

/* small procedural sprites: solid fills, and the dark ink outline is added all round automatically */
function mkSpr(rows, pal, open) {
  const h = rows.length;
  const w = rows[0].length;
  const c = document.createElement('canvas');
  c.width = (w + 2) * 4;
  c.height = (h + 2) * 4;
  const x = c.getContext('2d');
  function on(i, j) {
    return j >= 0 && j < h && i >= 0 && i < w && rows[j][i] !== '.';
  }
  for (let j = -1; j <= h; j++)
    for (let i = -1; i <= w; i++) {
      let col = null;
      if (on(i, j)) col = pal[rows[j][i]];
      else if ((on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1)) && !(open && j >= h))
        col = '#1a1020'; // open: no ink under the waterline
      if (col) {
        x.fillStyle = col;
        x.fillRect((i + 1) * 4, (j + 1) * 4, 4, 4);
      }
    }
  return c;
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
  mkSit: mkSpr(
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
  mkA: mkSpr(MONKEY_BODY.concat(['.ff.....ff....', '.FF.....FF....']), MONKEY_PALETTE),
  mkB: mkSpr(MONKEY_BODY.concat(['..ff...ff.....', '..FF...FF.....']), MONKEY_PALETTE),
  att: mkSpr(ATTENDANT_ROWS, ATTENDANT_PALETTE),
  attHappy: mkSpr(
    ATTENDANT_ROWS.slice(0, 4).concat(['.hkksskkh.'], ATTENDANT_ROWS.slice(5)),
    ATTENDANT_PALETTE,
  ),
  milk: mkSpr(['.bbb.', '.www.', '.www.', 'wwwww', 'wpppw', 'wpppw', 'wwwww', 'wwwww'], {
    b: '#4aa3ff',
    w: '#f4f8ff',
    p: '#ff9ab8',
  }),
  crate: mkSpr(['ooooooooooo', 'oOOOOOOOOOo', 'ooooooooooo'], { o: '#b07a44', O: '#7a4a20' }),
  towel: mkSpr(['wwwwwwwwww', 'llllllllll', 'wwwwwwwwww'], { w: '#fff6e6', l: '#7fc8ff' }),
  bucket: mkSpr(['ooooooooo', 'OOOOOOOOO', 'ooooooooo', '.ooooooo.', '.OOOOOOO.', '.ooooooo.'], {
    o: '#b07a44',
    O: '#7a4a20',
  }),
};
// Draws a procedural sprite. x: centre, y: the bottom row of the fill (feet / waterline).
function spr(c, cx, bottom, flip) {
  const w = c.width / 4;
  const h = c.height / 4;
  const x = Math.round(cx * 4) / 4;
  const y = Math.round(bottom * 4) / 4;
  if (flip) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(c, -w / 2, y - h + 2, w, h);
    ctx.restore();
  } else ctx.drawImage(c, x - w / 2, y - h + 2, w, h);
}

/* ===== render: scene ===== */
function fillEllipse(c, x, y, rx, ry) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
// The soft shadow under someone standing at (x, y).
function shadow(x, y, rx, ry) {
  fillEllipse('rgba(20,30,20,.35)', x, y, rx, ry);
}
// A whole-scene layer stored at 4x (the background, a mask or one of its tints).
function drawLayer(c) {
  ctx.drawImage(c, 0, 0, SCENE_PX_W, SCENE_PX_H, 0, 0, W, SCENE_H);
}
function fallbackBg() {
  px('#4f7a3a', 0, 0, W, SCENE_H);
  px('#3d6a2e', 0, 0, W, 40);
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
  POOLS.forEach(function (k) {
    const p = PLACES[k];
    fillEllipse('#4a4a52', p.cx, p.cy, p.rx + 4, p.ry + 4);
    fillEllipse('#90c6ae', p.cx, p.cy, p.rx, p.ry);
  });
}
function drawScene() {
  if (maskSrc !== bgImg.naturalWidth) buildMasks();
  if (loaded(bgImg)) drawLayer(bgImg);
  else fallbackBg();
  const snowing = curEvent && curEvent.type === 'snow';
  drawLayer(tinted('cold', snowing ? 'rgba(70,120,255,.45)' : 'rgba(60,110,255,.3)'));
  drawLayer(tinted('hot', 'rgba(255,150,90,.14)'));
  if (curEvent && curEvent.type === 'surge') {
    const sp = PLACES[curEvent.pool];
    ctx.globalAlpha = reduceMotion ? 0.8 : 0.6 + 0.4 * Math.sin(now * 5);
    drawLayer(tinted(curEvent.pool, 'rgba(255,90,30,.42)'));
    ctx.globalAlpha = 1;
    // the source bubbling up
    for (let bb = 0; bb < 6; bb++) {
      const bu = (now * 0.9 + bb * 0.37) % 1;
      const bx = sp.cx + Math.sin(bb * 2.7) * sp.rx * 0.5;
      const by = sp.cy + Math.cos(bb * 1.9) * sp.ry * 0.4 - bu * 3;
      px(
        'rgba(255,250,230,' + (0.9 * (1 - bu)).toFixed(2) + ')',
        Math.round(bx * 2) / 2,
        Math.round(by * 2) / 2,
        1,
        1,
      );
      px(
        'rgba(255,250,230,' + (0.6 * (1 - bu)).toFixed(2) + ')',
        Math.round(bx * 2) / 2 + 1,
        Math.round(by * 2) / 2 + 1,
        0.5,
        0.5,
      );
    }
  }
  // shimmering highlights on the water
  if (!reduceMotion)
    for (let n = 0; n < POOLS.length; n++) {
      const p = PLACES[POOLS[n]];
      for (let j = 0; j < 4; j++) {
        const s = (now * 0.4 + j * 0.25 + n * 0.13) % 1;
        const ax = p.cx + Math.sin(j * 2.1 + n) * p.rx * 0.6;
        const ay = p.cy + Math.cos(j * 1.7 + n * 2) * p.ry * 0.55;
        ctx.globalAlpha = Math.sin(s * Math.PI) * 0.5;
        px('#f4ffff', Math.round(ax + s * 4), Math.round(ay), 3, 0.5);
      }
    }
  ctx.globalAlpha = 1;
  drawIce();
}
function drawSteam() {
  for (const s of steam) {
    const u = s.life / s.max;
    const a = Math.sin(u * Math.PI) * 0.75;
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    const x = s.x + Math.sin(s.life * 2.2 + s.s) * 1.6;
    ctx.fillRect(Math.round(x * 2) / 2, Math.round(s.y * 2) / 2, s.w, 1);
  }
}
function ripple(x, y, rx, front) {
  const ry = rx * 0.28;
  const ph = reduceMotion ? 0 : (now * 0.8) % 1;
  ctx.lineWidth = 0.5;
  for (let r = 0; r < 2; r++) {
    const u = (ph + r * 0.5) % 1;
    const rr = rx + u * 4;
    ctx.strokeStyle = 'rgba(240,255,255,' + (0.75 * (1 - u)).toFixed(2) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, rr, rr * 0.3, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
    ctx.stroke();
  }
  if (front) {
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx - 1.5, ry, 0, 0, Math.PI);
    ctx.stroke();
  }
}
// head frames: relaxed, towel, chilly, frozen, hot, overheated
function headFrame() {
  if (towelT > 0) return 1;
  if (heat < FREEZING) return 3;
  if (heat < bandLo && !glow()) return 2;
  if (heat > SCALDING) return 5;
  return heat > bandHi ? 4 : 0;
}
// His head and shoulders in a pool, (headX, headY) on the waterline.
function drawHead(headX, headY, f) {
  const x = Math.round((headX + jitter()) * 4) / 4;
  const y = Math.round(headY * 4) / 4;
  ripple(x, y, 9, false);
  if (loaded(headImg)) {
    ctx.drawImage(headImg, f * 64, 0, 64, 56, x - 8, y - 14, 16, 14);
    if (state === 'play' && prune >= PRUNY_AT) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(now * 6);
      ctx.drawImage(frameTint(headImg, headTints, f, 64, 56, '#b050ff'), x - 8, y - 14, 16, 14);
      ctx.globalAlpha = 1;
    }
  } else {
    const skin =
      f === 2
        ? '#d8a8e0'
        : f === 3
          ? '#9fc8ff'
          : f === 4
            ? '#ff9a8a'
            : f === 5
              ? '#ff6a5a'
              : '#ffd2b0';
    px('#2f6a3a', x - 7, y - 4, 14, 4);
    px(skin, x - 5, y - 12, 10, 9);
    px('#f0d060', x - 6, y - 14, 12, 4);
    px('#1a1020', x - 4, y - 14, 8, 1);
    px('#7a4a20', x - 3, y - 6, 6, 1);
    px('#1a1020', x - 3, y - 9, 2, 1);
    px('#1a1020', x + 1, y - 9, 2, 1);
    if (f === 1) {
      px('#fff6e6', x - 6, y - 16, 12, 3);
      px('#d9cdb8', x - 6, y - 14, 12, 1);
    }
  }
  px('rgba(150,210,195,.55)', x - 7, y - 1, 14, 1); // the waterline across his chest
  ripple(x, y, 9, true); // the ring passes in front of him
}
function drawGuest(g) {
  const bob = reduceMotion ? 0 : Math.round(Math.sin(now * 1.6 + g.ph) * 0.5 * 2) / 2;
  const x = Math.round(g.x);
  const y = g.y + bob;
  ripple(x, y, 7, false);
  const n = loaded(guestImg) ? Math.floor(guestImg.naturalWidth / 48) : 0;
  if (n > 0) ctx.drawImage(guestImg, (g.f % n) * 48, 0, 48, 48, x - 6, y - 12, 12, 12);
  else {
    const hair = ['#1a1420', '#3a2418', '#6a6a70', '#1a1420', '#5a3a20', '#2a1a22'][g.f % 6];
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
function drawWalker() {
  let x = walk ? walk.x : PLACES.deck.x;
  let y = walk ? walk.y : PLACES.deck.y;
  const ph = walk ? Math.floor(walk.t * 8) % 2 : 0;
  const bob = walk && !reduceMotion ? ph : 0;
  let f = walk ? (walk.dy < -0.75 ? 3 : 0) : 4;
  const flip = walk && f === 0 && walk.dx < 0;
  const step = walk && !reduceMotion ? (ph ? 0.5 : -0.5) * (flip ? -1 : 1) : 0;
  x = Math.round((x + step + jitter()) * 4) / 4;
  y = Math.round(y * 4) / 4;
  shadow(x, y, 6, 1.8);
  // walk frames: right, bucket, wave, back, front+towel
  if (state === 'over' && !walk) f = 2;
  if (!walk && rinseT > 0) f = 1;
  else if (!walk && drinkT > 0) f = 2;
  const tilt = walk && walk.pause > 0 && !reduceMotion;
  if (tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(now * 18) * 0.25);
    ctx.translate(-x, -y);
  }
  if (loaded(walkImg)) {
    const tc = chill() ? '#4a8aff' : hotLv() ? '#ff3a2a' : null;
    const ta = chill() > 1 || hotLv() > 1 ? 0.34 : 0.22;
    const tw = tc ? frameTint(walkImg, walkTints, flip ? 0 : f, 72, 104, tc) : null;
    if (flip) {
      ctx.save();
      ctx.translate(x, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(walkImg, 0, 0, 72, 104, -9, y - 26 - bob, 18, 26);
      if (tw) {
        ctx.globalAlpha = ta;
        ctx.drawImage(tw, -9, y - 26 - bob, 18, 26);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    } else {
      ctx.drawImage(walkImg, f * 72, 0, 72, 104, x - 9, y - 26 - bob, 18, 26);
      if (tw) {
        ctx.globalAlpha = ta;
        ctx.drawImage(tw, x - 9, y - 26 - bob, 18, 26);
        ctx.globalAlpha = 1;
      }
    }
  } else {
    const yy = y - bob;
    px('#2f8a4a', x - 5, yy - 17, 10, 14);
    px('#1e5a30', x - 5, yy - 9, 10, 1);
    px('#ffd2b0', x - 4, yy - 25, 8, 8);
    px('#f0d060', x - 5, yy - 26, 10, 3);
    px('#1a1020', x - 3, yy - 4, 2, 4);
    px('#1a1020', x + 1, yy - 4, 2, 4);
    if (f !== 3) {
      px('#1a1020', x - 2, yy - 21, 1, 1);
      px('#1a1020', x + 1, yy - 21, 1, 1);
      px('#7a4a20', x - 2, yy - 19, 4, 1);
    }
  }
  if (!walk && drinkT > 0) spr(SPRITES.milk, x + 7, y - 17);
  if (tilt) ctx.restore();
}
function drawTray() {
  if (!tray) return;
  const a = trayLeaving() ? Math.max(0, 1 - (tray.a - 0.2) / 1.4) : tray.a;
  const x = Math.round(tray.x * 4) / 4;
  const y = tray.y + (reduceMotion ? 0 : Math.round(Math.sin(now * 3) * 2) / 4);
  if (a <= 0) return;
  ctx.globalAlpha = Math.min(1, a);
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
  if (!tray.got && !tray.lost && Math.floor(now * 3) % 2) px('#ffd84a', x - 1, y - 19, 2, 2);
  ctx.globalAlpha = 1;
}
function drawWeather() {
  if (curEvent && curEvent.type === 'sun') {
    const k = Math.min(
      1,
      (playT - (curEvent.end - curEvent.dur)) / 1.5,
      (curEvent.end - playT) / 1.5,
    );
    ctx.fillStyle = 'rgba(255,170,60,' + (0.16 * k).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, SCENE_H);
    ctx.fillStyle = 'rgba(255,240,160,' + (0.25 * k).toFixed(3) + ')';
    for (let r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(W, 0);
      ctx.lineTo(W - 60 - r * 30, SCENE_H);
      ctx.lineTo(W - 48 - r * 30, SCENE_H);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (curEvent && curEvent.type === 'snow') {
    ctx.fillStyle = 'rgba(200,220,255,.12)';
    ctx.fillRect(0, 0, W, SCENE_H);
  }
  for (const s of snow) px('#ffffff', Math.round(s.x * 2) / 2, Math.round(s.y * 2) / 2, 1, 1);
}
const HINTS = {
  scalding: ['TOO HOT!', '#ff5a4a'],
  freezing: ['FREEZING!', '#9fd8ff'],
  pruny: ['PRUNY!', '#e0a0ff'],
  hot: ['HOT!', '#ff9a5a'],
  afterglow: ['AFTERGLOW', '#8fd14f'],
  chilly: ['BRRR', '#bfe8ff'],
  monkey: ['TAP MONKEY', '#ffb7c9'],
  crowded: ['CROWDED', '#ffb7c9'],
  wrinkly: ['WRINKLY...', '#e0a0ff'],
};
// The most urgent danger, written over his head: [text, colour] or null.
function hint() {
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
let fx = []; // little effects on him: breath, sweat, steam and zen sparkles
let fxLast = 0; // the animation clock when fx last moved
let thermoSide = -1; // which side of him the thermometer stands: -1 left, 1 right
// Too hot with a towel to hand: tell the player to tap him.
function towelCue() {
  return state === 'play' && heat > bandHi && towels > 0 && towelT <= 0 && !walk && spot !== 'deck';
}
// 0 fine, 1 chilly, 2 freezing (a towel or the afterglow keeps him from feeling it)
function chill() {
  return state === 'play' && heat < bandLo && !glow() && towelT <= 0
    ? heat < FREEZING
      ? 2
      : 1
    : 0;
}
// 0 fine, 1 hot, 2 overheating
function hotLv() {
  return state === 'play' && heat > bandHi ? (heat > SCALDING ? 2 : 1) : 0;
}
function zoneOK() {
  return state === 'play' && inBand() && prune < PRUNY_AT;
}
// He shivers sideways when he is cold.
function jitter() {
  const c = chill();
  return c && !reduceMotion
    ? (Math.floor(now * (c > 1 ? 24 : 16)) % 2 ? 1 : -1) * (c > 1 ? 0.75 : 0.5)
    : 0;
}
// [x, y of the waterline / feet, on foot?]
function himPos() {
  if (walk) return [walk.x, walk.y, true];
  if (spot === 'deck') return [PLACES.deck.x, PLACES.deck.y, true];
  return [PLACES[spot].x, PLACES[spot].y, false];
}
const HEAT_OK_COLOUR = '#8fd14f';
function heatCol() {
  if (heat > SCALDING) return '#ff3a3a';
  if (heat > bandHi) return '#ff8a3a';
  if (heat < FREEZING) return '#9fd8ff';
  if (heat < bandFloor()) return '#5aa8ff';
  return HEAT_OK_COLOUR;
}
// Effects spawned and moved here (draw time), so the simulation in update() stays untouched.
// (They do draw on Math.random, so they must stay in this order within draw().)
function stepFx() {
  const dt = Math.min(0.05, Math.max(0, now - fxLast));
  fxLast = now;
  for (const q of fx) {
    q.life -= dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += (q.g || 0) * dt;
  }
  fx = fx.filter(function (q) {
    return q.life > 0;
  });
  if (state !== 'play' || dt <= 0) return;
  const p = himPos();
  const x = p[0];
  const y = p[1];
  const foot = p[2];
  const hy = foot ? y - 20 : y - 8;
  const mx = foot ? x + (walk && walk.dx < 0 ? -2 : 2) : x + 2;
  const c = chill();
  const h = hotLv();
  const rm = reduceMotion ? 0.4 : 1;
  // b: frosty breath, s: sweat drops, v: steam off his head, z: zen sparkles
  if (c && Math.random() < dt * (c > 1 ? 2.6 : 1.6) * rm)
    fx.push({
      k: 'b',
      x: mx,
      y: foot ? y - 19 : y - 6,
      vx: rnd(2, 6) * (walk && walk.dx < 0 ? -1 : 1),
      vy: -rnd(2, 5),
      life: 1.1,
      max: 1.1,
    });
  if (h && Math.random() < dt * (h > 1 ? 5 : 2.5) * rm) {
    const s = Math.random() < 0.5 ? -1 : 1;
    fx.push({
      k: 's',
      x: x + s * rnd(4, 6),
      y: hy - rnd(2, 4),
      vx: s * rnd(1, 3),
      vy: -4,
      g: 40,
      life: 0.7,
      max: 0.7,
    });
  }
  if (h && Math.random() < dt * (h > 1 ? 6 : 3) * rm)
    fx.push({
      k: 'v',
      x: x + rnd(-5, 5),
      y: foot ? y - 26 : y - 14,
      vx: 0,
      vy: -rnd(5, 9),
      life: 1,
      max: 1,
      s: Math.random() * 6,
    });
  if (zoneOK() && !crowded() && Math.random() < dt * (zen >= 70 ? 1.4 : 0.6) * rm)
    fx.push({
      k: 'z',
      x: x + rnd(-11, 11),
      y: foot ? y - rnd(12, 28) : y - rnd(4, 16),
      vx: 0,
      vy: -2,
      life: 0.8,
      max: 0.8,
    });
}
function drawFx() {
  for (const q of fx) {
    const u = 1 - q.life / q.max;
    const x = Math.round(q.x * 2) / 2;
    const y = Math.round(q.y * 2) / 2;
    if (q.k === 'b') {
      const r = 0.5 + u * 1.6;
      ctx.globalAlpha = 0.85 * (1 - u);
      fillEllipse('#ffffff', x, y, r + 0.5, r);
      fillEllipse('#ffffff', x + r, y - r * 0.6, r * 0.7, r * 0.6);
    } else if (q.k === 's') {
      ctx.globalAlpha = 1;
      px('#1a5a9a', x - 0.5, y - 0.5, 2, 2.5);
      px('#bfe8ff', x, y, 1, 1.5);
    } else if (q.k === 'v') {
      ctx.globalAlpha = Math.sin((1 - u) * Math.PI) * 0.8;
      px('#ffffff', Math.round((q.x + Math.sin(q.life * 6 + q.s) * 1.2) * 2) / 2, y, 1, 1.5);
    } else {
      const tw = Math.sin(u * Math.PI);
      ctx.globalAlpha = 1;
      px('#ffd84a', x - 0.5, y - 1.5 * tw, 1, 3 * tw);
      px('#ffd84a', x - 1.5 * tw, y - 0.5, 3 * tw, 1);
      px('#fff6e6', x - 0.5, y - 0.5, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  if (state === 'play') drawWrinkles();
}
// Wavy purple lines beside his head as the prune builds (on the side away from the thermometer).
function drawWrinkles() {
  const p = himPos();
  const x = p[0] + jitter();
  const y = p[1];
  const foot = p[2];
  if (prune >= 50 && !towelCue()) {
    const n = prune >= PRUNY_AT ? 2 : 1;
    const ph = reduceMotion ? 0 : Math.floor(now * 4) % 2;
    const col = prune >= PRUNY_AT ? '#e080ff' : '#c0a0f0';
    const sd = -thermoSide;
    if (prune < PRUNY_AT || reduceMotion || Math.floor(now * 3) % 3)
      for (let j = 0; j < n; j++) {
        const wx = Math.round(x + sd * 12 - (sd < 0 ? 5 : 0));
        const wy = Math.round(foot ? y - 24 : y - 13) + j * 4;
        for (let q = 0; q < 5; q++) {
          const up = (q + ph) % 2 ? 0 : 1;
          px('#2a1030', wx + q + 0.5, wy + up + 0.5, 1, 1);
          px(col, wx + q, wy + up, 1, 1);
        }
      }
  }
}
/* ---------- the next totonou step: its place glows, and a tag on it fills while he dwells there ---------- */
function stepNow() {
  return state === 'play' ? CYCLE_STEPS[cycleStep] : null;
}
// He is where the next step wants him.
function dwelling() {
  const s = stepNow();
  return !!s && !walk && spot === s.k;
}
// A real danger outranks the step tag over his head.
function tagYieldsTo() {
  return heat > SCALDING || heat < FREEZING || prune >= PRUNY_AT || crowded();
}
// The 4px label font (no shadow).
function smallFont(align) {
  ctx.font = '4px "Press Start 2P",monospace';
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
}
// Under the characters: the next place's rim pulses.
function drawStepGlow() {
  const s = stepNow();
  if (!s) return;
  const here = !walk && spot === s.k;
  const pul = reduceMotion ? 0.7 : 0.55 + 0.45 * Math.sin(now * 4);
  const a = (cycleStep === 0 ? 0.55 : 0.85) * (here ? 0.6 : pul);
  ctx.globalAlpha = a;
  if (s.k === 'deck') {
    ctx.lineWidth = 1;
    ctx.strokeStyle = s.c;
    ctx.beginPath();
    ctx.ellipse(PLACES.deck.x, PLACES.deck.y, 9, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else drawLayer(rim(s.k, s.c));
  ctx.globalAlpha = 1;
}
// Over everything: a little tag on that place, which fills while he dwells there.
function drawStepTag() {
  const s = stepNow();
  if (!s) return;
  const here = !walk && spot === s.k;
  const full = here ? Math.min(1, cycleT / s.need) : 0;
  const bob = reduceMotion || here ? 0 : Math.floor(now * 2.5) % 2;
  const ax = here
    ? s.k === 'deck'
      ? PLACES.deck.x + 2
      : PLACES[s.k].x - thermoSide * 5
    : s.tag[0];
  const ay = here ? (s.k === 'deck' ? PLACES.deck.y + 12 : PLACES[s.k].y - 17) : s.tag[1];
  const tail = !(here && s.k === 'deck'); // on the deck it sits at his feet, clear of the towels and the points
  if (here && tagYieldsTo()) return;
  const w = s.lab.length * 4 + 5;
  const x = clamp(Math.round(ax - w / 2), 1, W - w - 1);
  const y = ay - 9 - bob;
  const tx = clamp(here ? PLACES[s.k].x : ax, x + 3, x + w - 3);
  if (cycleStep === 0 && !here && !reduceMotion && Math.floor(now * 1.25) % 3 === 2) return; // the very first step only nudges now and then
  const shut = !here && s.k !== 'deck' && (busy(s.k) || monkeyIn(s.k));
  const sc = shut ? '#7a7096' : s.c; // greyed while a bus tour or the monkey has that pool
  px('#1a1020', x - 1, y - 1, w + 2, 9);
  px('#2a2244', x, y, w, 7);
  px(sc, x, y, Math.round(w * (here ? full : 1)), 7);
  if (tail) {
    px('#1a1020', tx - 2, y + 8, 5, 1);
    px('#1a1020', tx - 1, y + 9, 3, 1);
    px(here && full < 1 ? '#2a2244' : sc, tx - 1, y + 7, 3, 1.5);
    px(here && full < 1 ? '#2a2244' : sc, tx - 0.5, y + 8, 1, 1);
  }
  smallFont('left');
  const fw = Math.round(w * (here ? full : 1));
  if (fw < w) {
    ctx.fillStyle = '#fff6e6';
    ctx.fillText(s.lab, x + 3, y + 1.5);
  }
  if (fw > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, fw, 7);
    ctx.clip();
    ctx.fillStyle = '#1a1020';
    ctx.fillText(s.lab, x + 3, y + 1.5);
    ctx.restore();
  }
}
// A thermometer at x (its top at `top`) would not cover a bus tour guest or the monkey.
function thermoClear(x, top) {
  if (x < 2 || x > W - 7) return false;
  for (const g of guests)
    if (Math.abs(g.x - x - 2) < 9 && g.y > top - 2 && g.y - 12 < top + 26) return false;
  if (monkey && Math.abs(monkey.x - x - 2) < 10 && monkey.y > top && monkey.y - 12 < top + 26)
    return false;
  return true;
}
// The thermometer beside him: his heat against the green band, and his prune once it matters.
function drawThermo() {
  if (state !== 'play') return;
  const p = himPos();
  const hx = p[0];
  const hy = p[1];
  const foot = p[2];
  const top = foot ? hy - 26 : hy - 18;
  let side = -1;
  // stand on whichever side of him is clear of other guests and the monkey (left by default)
  let x = Math.round(hx - 15 + jitter());
  if (!thermoClear(x, top)) {
    const xr = Math.round(hx + 11);
    if (thermoClear(xr, top)) {
      x = xr;
      side = 1;
    }
  }
  x = clamp(x, 2, W - 7);
  thermoSide = side;
  const TH = 20; // tube height
  const lo = bandFloor();
  const col = heatCol();
  const out = col !== HEAT_OK_COLOUR;
  const bl = out && !reduceMotion && Math.floor(now * 4) % 2;
  const yb = top + TH;
  const lvl = Math.round((heat / 100) * TH * 2) / 2;
  const yL = yb - Math.round((lo / 100) * TH * 2) / 2;
  const yH = yb - Math.round((bandHi / 100) * TH * 2) / 2;
  // the tube: dark ink, a dim scale with the green band, filled to his heat
  px('#1a1020', x, top - 1, 5, TH + 2);
  px('#1a1020', x - 1, top, 7, TH);
  px('#2a2244', x + 1, top, 3, TH);
  px('#1f4a2a', x + 1, yH, 3, yL - yH);
  px(col, x + 1, yb - lvl, 3, lvl);
  px('rgba(255,255,255,.55)', x + 1, yb - lvl, 1, lvl);
  px('#8fd14f', x - 1, yH, 1, yL - yH);
  px('#8fd14f', x + 5, yH, 1, yL - yH); // the green band, bracketed outside the tube
  px('#fff6e6', x, yb - lvl - 0.5, 5, 1); // the level line
  // the bulb
  fillEllipse('#1a1020', x + 2.5, yb + 3, 4, 4);
  fillEllipse(bl ? '#fff6e6' : col, x + 2.5, yb + 3, 3, 3);
  px('rgba(255,255,255,.7)', x + 1.5, yb + 1.5, 1, 1);
  // prune: a thin purple bar on the outside, once it starts to matter, with the PRUNY line at 70
  if (prune >= 20) {
    const bx = side < 0 ? x - 4 : x + 7;
    const pl = Math.round((prune / 100) * TH * 2) / 2;
    const pc =
      prune >= PRUNY_AT
        ? reduceMotion || Math.floor(now * 4) % 2
          ? '#e080ff'
          : '#8a40b0'
        : '#b090e0';
    px('#1a1020', bx - 0.5, top - 0.5, 3, TH + 1);
    px('#2a2244', bx, top, 2, TH);
    px(pc, bx, yb - pl, 2, pl);
    px('#ff7a8a', bx - 0.5, yb - Math.round((PRUNY_AT / 100) * TH), 3, 0.5);
  }
  // too hot with a towel in hand: a blinking towel says "tap him"
  if (towelCue() && (reduceMotion || Math.floor(now * 3) % 2)) {
    const tx = side < 0 ? hx + 16 : hx - 16;
    spr(SPRITES.towel, tx, hy - 5);
    smallFont('center');
    ctx.fillStyle = '#1a1020';
    ctx.fillText('TAP', tx + 0.5, hy - 14.5);
    ctx.fillStyle = '#bfe8ff';
    ctx.fillText('TAP', tx, hy - 15);
  }
}
// Five paper lanterns on a string up top; the next one fills a third per totonou step.
function drawGoal() {
  if (state !== 'play') return;
  px('#1a1020', 63, 2, 42, 1);
  px('#6a5040', 63, 1.5, 42, 0.5);
  for (let i = 0; i < GOAL; i++) {
    const x = 65 + i * 8;
    const y = 3;
    const got = i < totonouCount;
    const nxt = i === totonouCount;
    if (got) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.3 + 0.1 * Math.sin(now * 3 + i);
      fillEllipse('#ffd84a', x + 3, y + 5, 6, 6);
      ctx.globalAlpha = 1;
    }
    px('#1a1020', x + 1, y, 4, 1);
    px('#1a1020', x, y + 1, 6, 8);
    px('#1a1020', x + 1, y + 9, 4, 1);
    px(got ? '#ffb43a' : '#7a3444', x + 1, y + 2, 4, 6);
    if (nxt && cycleStep > 0)
      px(CYCLE_STEPS[cycleStep - 1].c, x + 1, y + 8 - cycleStep * 2, 4, cycleStep * 2);
    if (got) {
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
function drawForecast() {
  if (state !== 'play') return;
  const e = curEvent || nextEvent;
  const soon = nextEvent && !curEvent ? nextEvent.at - playT : 0;
  if (!e || (!curEvent && soon > 8)) return;
  const lbl =
    e.type === 'surge'
      ? 'SURGE ' + PLACES[e.pool].name
      : e.type === 'bus'
        ? 'BUS ' + PLACES[e.pool].name
        : EVENT_NAME[e.type];
  const col =
    e.type === 'snow'
      ? '#e8fbff'
      : e.type === 'sun'
        ? '#ffd84a'
        : e.type === 'surge'
          ? '#ff9a5a'
          : '#ffb7c9';
  const w = 12 + lbl.length * 4 + (curEvent ? 2 : 10);
  const x = Math.round(91 - w / 2);
  const y = 14;
  px('#1a1020', x - 1, y - 1, w + 2, 13);
  px('#221a40', x, y, w, 11);
  if (curEvent || soon > 3 || reduceMotion || Math.floor(now * 3) % 2) icon(e.type, x + 1, y + 1);
  smallFont('left');
  ctx.fillStyle = curEvent ? col : '#bfb8d8';
  ctx.fillText(lbl, x + 11, y + 3.5);
  if (curEvent)
    px(col, x, y + 10, Math.round((w * Math.max(0, curEvent.end - playT)) / curEvent.dur), 1);
  else
    txt(String(Math.ceil(soon)), x + w - 1, y + 2.5, soon <= 3 ? '#ff7a8a' : '#ffd84a', 6, 'right');
}
// Zen drains as the edges of the world go dark red; a heartbeat when it's critical.
function drawVignette() {
  if (state !== 'play' && state !== 'over') return;
  const z = state === 'over' && !won ? 0 : zen;
  if (z >= 55) return;
  const k = (55 - z) / 55;
  let beat = 0;
  if (z < 25 && !reduceMotion) {
    const ph = (now * 1.25) % 1;
    beat =
      Math.max(0, Math.sin((ph * Math.PI * 2) / 0.25)) * (ph < 0.25 ? 1 : 0) +
      Math.max(0, Math.sin(((ph - 0.3) * Math.PI * 2) / 0.25)) * (ph > 0.3 && ph < 0.55 ? 0.6 : 0);
  }
  const a = Math.min(0.95, 0.3 + 0.55 * k + 0.25 * beat);
  const g = ctx.createRadialGradient(
    W / 2,
    SCENE_H * 0.5,
    SCENE_H * (0.36 - 0.14 * k - 0.04 * beat),
    W / 2,
    SCENE_H * 0.5,
    SCENE_H * 0.62,
  );
  g.addColorStop(0, 'rgba(140,0,30,0)');
  g.addColorStop(0.55, 'rgba(140,0,30,' + (a * 0.45).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(110,0,25,' + a.toFixed(3) + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SCENE_H);
}
// What draw() sorts back to front: [y where it meets the ground or water, kind, guest or draw function]
const ENT_GUEST = 0;
const ENT_WALKER = 1;
const ENT_TRAY = 2;
const ENT_HEAD = 3;
const ENT_DRAWN = 9; // a twist's draw function
function draw() {
  ctx.save();
  drawScene();
  drawStepGlow();
  // everyone sorted back to front by where they meet the ground or the water
  const ents = [];
  let hx;
  let hy;
  for (const g of guests) ents.push([g.y, ENT_GUEST, g]);
  if (tray) ents.push([tray.y, ENT_TRAY, null]);
  twistEnts(ents);
  if (walk || spot === 'deck') {
    hx = walk ? walk.x : PLACES.deck.x;
    hy = walk ? walk.y : PLACES.deck.y;
    ents.push([hy + 0.1, ENT_WALKER, null]);
  } else {
    hx = PLACES[spot].x;
    hy = PLACES[spot].y;
    ents.push([hy + 0.1, ENT_HEAD, null]);
  }
  ents.sort(function (a, b) {
    return a[0] - b[0];
  });
  for (const e of ents) {
    if (e[1] === ENT_GUEST) drawGuest(e[2]);
    else if (e[1] === ENT_WALKER) drawWalker();
    else if (e[1] === ENT_TRAY) drawTray();
    else if (e[1] === ENT_DRAWN) e[2]();
    else drawHead(hx, hy, headFrame());
  }
  drawSteam();
  drawWeather();
  drawPetals();
  drawTwistMarks();
  for (const q of particles) px(q.c, Math.round(q.x * 2) / 2, Math.round(q.y * 2) / 2, 1, 1);
  stepFx();
  drawFx();
  drawVignette();
  drawStepTag();
  drawThermo();
  drawGoal();
  drawForecast();
  // the danger hint
  let h = hint();
  const top = walk || spot === 'deck' ? hy - 34 : hy - 25;
  if (h && dwelling() && !tagYieldsTo()) h = null;
  if (h && (reduceMotion || Math.floor(now * 3) % 3))
    txt(h[0], clamp(hx, h[0].length * 3 + 2, W - h[0].length * 3 - 2), top, h[1], 6, 'center');
  if (state === 'play' && tapHintT > 0 && !walk && spot === 'warm' && playT < 5)
    txt('TAP A POOL', 80, 150, '#fff6e6', 6, 'center');
  for (const p of popups) {
    ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2.5);
    txt(p.txt, p.x, p.y, p.c, p.s, 'center');
  }
  ctx.globalAlpha = 1;
  if (banner) drawBanner();
  ctx.restore();
  drawPanel();
}
// The TOTONOU! banner, sliding in from above.
function drawBanner() {
  const b = banner;
  const s = Math.min(1, b.t / 0.25);
  const y = Math.round(72 + (1 - s) * -30);
  const a = b.t > 2 ? 1 - (b.t - 2) / 0.4 : 1;
  ctx.globalAlpha = clamp(a, 0, 1);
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
  const wob = reduceMotion ? 0 : Math.round(Math.sin(b.t * 10) * 1);
  txt('TOTONOU!', 100, y + 12 + wob, '#ffd84a', 8, 'center');
  txt('+' + b.pts, 100, y + 30, '#fff6e6', 6, 'center');
  if (b.win) {
    txt('PERFECT', 100, y + 42, '#8fd14f', 6, 'center');
    txt('RELAXATION', 100, y + 54, '#8fd14f', 6, 'center');
  } else {
    txt(
      totonouCount + '/' + GOAL + ' NOW x' + Math.min(MAX_MULTIPLIER, b.m + 1),
      100,
      y + 42,
      '#8fd14f',
      6,
      'center',
    );
    txt('+1 TOWEL', 100, y + 54, '#bfe8ff', 6, 'center');
  }
  ctx.globalAlpha = 1;
}

/* ===== render: twists ===== */
// Twinkling glints on the ice, relative to the waypoint.
const ICE_GLINTS = [
  [-7, -3],
  [-2, 4],
  [4, -5],
  [7, 2],
  [0, -1],
  [-5, 6],
  [3, 7],
];
// The blossoms on the sakura branch: [x, y below the branch].
const BLOSSOMS = [
  [100, 1],
  [105, 3],
  [111, 7],
  [116, 2],
  [119, 5],
  [123, 1],
  [108, 0],
];
function drawIce() {
  if (iceAlpha <= 0) return;
  ctx.globalAlpha = Math.min(1, iceAlpha) * 0.8;
  drawLayer(masks.ice);
  for (let i = 0; i < ICE_GLINTS.length; i++) {
    const [gx, gy] = ICE_GLINTS[i];
    const tw = reduceMotion ? 1 : 0.5 + 0.5 * Math.sin(now * 3 + i * 1.7);
    ctx.globalAlpha = Math.min(1, iceAlpha) * tw;
    px('#ffffff', WAYPOINT[0] + gx, WAYPOINT[1] + gy, 2, 0.5);
    px('#ffffff', WAYPOINT[0] + gx + 0.5, WAYPOINT[1] + gy - 0.5, 0.5, 1.5);
  }
  ctx.globalAlpha = 1;
}
function drawMonkey() {
  const f = monkey.mode !== 'sit' && Math.floor(monkey.t * 8) % 2;
  const flip = monkey.dx > 0;
  if (monkey.mode === 'sit') {
    const bob = reduceMotion ? 0 : Math.round(Math.sin(now * 2) * 0.5 * 2) / 2;
    ripple(monkey.x, monkey.y, 7, false);
    spr(SPRITES.mkSit, monkey.x, monkey.y + bob);
    px('rgba(150,210,195,.6)', monkey.x - 6, monkey.y, 12, 1);
    ripple(monkey.x, monkey.y, 7, true);
    return;
  }
  shadow(monkey.x, monkey.y, 6, 1.5);
  const hop = reduceMotion ? 0 : f * 0.5;
  spr(f ? SPRITES.mkB : SPRITES.mkA, monkey.x, monkey.y - hop, flip);
  if (monkey.hold) {
    const tx = monkey.x + (flip ? 6 : -6);
    px('#1a1020', tx - 3.5, monkey.y - 6.5 - hop, 7, 4);
    px('#fff6e6', tx - 3, monkey.y - 6 - hop, 6, 3);
    px('#7fc8ff', tx - 3, monkey.y - 5 - hop, 6, 1);
  }
}
function drawAttendant() {
  ctx.globalAlpha = clamp(attendant.a, 0, 1);
  shadow(attendant.x, attendant.y, 5, 1.5);
  const bow = attendant.bow > 0 ? 1 : 0;
  spr(attendant.bow > 0 ? SPRITES.attHappy : SPRITES.att, attendant.x, attendant.y + bow);
  ctx.globalAlpha = 1;
}
function drawBucket() {
  if (rinseT > 0) return; // he is using it
  if (loaded(propImg))
    ctx.drawImage(propImg, 0, 0, 64, 48, BUCKET[0] - 7, BUCKET[1] - 10, 14, 10.5);
  else spr(SPRITES.bucket, BUCKET[0], BUCKET[1]);
}
function drawTowels() {
  for (let i = 0; i < towels; i++) spr(SPRITES.towel, TOWEL_SHELF[0], TOWEL_SHELF[1] - i * 3);
}
function drawMilk() {
  spr(SPRITES.crate, MILK_CRATE[0], MILK_CRATE[1]);
  if (milk) {
    const k = milk.t < 3 && !reduceMotion && Math.floor(now * 6) % 2;
    if (!k) spr(SPRITES.milk, MILK_CRATE[0], MILK_CRATE[1] - 4);
  }
}
// A speech bubble whose tail points down at (x, y), with an optional icon before the text.
function bubble(x, y, w, txtS, col, iconFn) {
  const bx = clamp(Math.round(x - w / 2), 1, W - w - 1);
  const by = y - 13;
  px('#1a1020', bx - 1, by - 1, w + 2, 12);
  px('#fff6e6', bx, by, w, 10);
  px('#1a1020', x - 2, by + 10, 5, 2);
  px('#fff6e6', x - 1, by + 10, 3, 1.5);
  px('#1a1020', x - 0.5, by + 12, 2, 1);
  if (iconFn) iconFn(bx + 1, by + 1);
  smallFont('left');
  ctx.fillStyle = col;
  ctx.fillText(txtS, bx + (iconFn ? 10 : 2), by + 3);
}
// The little wash pail icon in the attendant's bubble.
function drawPail(x, y) {
  if (loaded(propImg)) ctx.drawImage(propImg, 0, 0, 64, 48, x - 1, y - 1, 10, 7.5);
  else spr(SPRITES.bucket, x + 4, y + 6);
}
// A bobbing arrow pointing down at (x, y).
function arrow(x, y, c) {
  const b = reduceMotion ? 0 : Math.floor(now * 4) % 2;
  px('#1a1020', x - 3, y - 6 + b, 7, 4);
  px('#1a1020', x - 2, y - 2 + b, 5, 2);
  px('#1a1020', x - 1, y + b, 3, 1);
  px(c, x - 2, y - 5 + b, 5, 2);
  px(c, x - 1, y - 3 + b, 3, 2);
  px(c, x - 0.5, y - 1 + b, 1, 1);
}
// The twists' in-scene cues: speech bubbles, arrows at targets, TAP prompts, the milk's timer.
function drawTwistMarks() {
  if (state !== 'play') return;
  const blink = reduceMotion || Math.floor(now * 3) % 2;
  if (attendant && attendant.mode !== 'out') {
    if (attendant.mad > 0) bubble(attendant.x, attendant.y - 22, 36, 'RINSE!', '#e03a3a', drawPail);
    else if (attendant.bow > 0) bubble(attendant.x, attendant.y - 22, 26, 'ARIGATO', '#2f7a3a');
    else
      bubble(
        attendant.x,
        attendant.y - 22,
        36,
        rinsed ? 'GOOD!' : 'RINSE!',
        rinsed ? '#2f7a3a' : '#3a4ea8',
        drawPail,
      );
    if (!rinsed && blink) arrow(BUCKET[0], BUCKET[1] - 12, '#7fc8ff');
  }
  if (monkey && monkey.mode === 'go') {
    const g =
      monkey.goal === 'towel'
        ? [TOWEL_SHELF[0], TOWEL_SHELF[1] - towels * 3 - 2]
        : [MONKEY_SPOT[monkey.goal][0], MONKEY_SPOT[monkey.goal][1] - 4];
    if (blink) arrow(g[0], g[1], '#ff7a8a');
    if (monkey.t < 1.6 || blink) txt('!', monkey.x, monkey.y - 18, '#ffd84a', 6, 'center');
  } else if (monkey && monkey.mode === 'sit' && blink)
    txt('TAP', monkey.x, monkey.y - 19, '#ffb7c9', 4, 'center');
  else if (monkey && monkey.hold && blink)
    txt('TAP', monkey.x, monkey.y - 15, '#bfe8ff', 4, 'center');
  if (milk) {
    px('#1a1020', MILK_CRATE[0] - 6, MILK_CRATE[1] + 2, 12, 2);
    px('#fff6e6', MILK_CRATE[0] - 5.5, MILK_CRATE[1] + 2.5, (11 * milk.t) / milk.max, 1); // how long it stays cold
    if (milk.t > milk.max - 2 || blink) {
      px('#ffffff', MILK_CRATE[0] + 3, MILK_CRATE[1] - 15, 1, 3);
      px('#ffffff', MILK_CRATE[0] + 2, MILK_CRATE[1] - 14, 3, 1);
    }
  }
  // pink sparkles off him while sakura doubles his points. (This spawns particles and draws on
  // Math.random from draw(); it stays here so the random sequence stays as it was.)
  if (
    sakura &&
    !walk &&
    spot !== 'deck' &&
    hint() === null &&
    !reduceMotion &&
    Math.random() < 0.25
  )
    particles.push({
      x: PLACES[spot].x + rnd(-8, 8),
      y: PLACES[spot].y - rnd(4, 14),
      vx: rnd(-8, 8),
      vy: -rnd(5, 15),
      life: 0.4,
      c: '#ff9ab8',
    });
}
function drawPetals() {
  if (sakura) {
    const k = Math.min(1, (sakura.end - playT) / 1.5);
    ctx.fillStyle = 'rgba(255,170,200,' + (0.1 * k).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, SCENE_H);
  }
  for (const q of petals) {
    const x = Math.round(q.x * 2) / 2;
    const y = Math.round(q.y * 2) / 2;
    const fl = Math.sin(now * 4 + q.s) > 0;
    px('#c0406a', x - 0.5, y - 0.5, fl ? 3 : 2, 2);
    px(q.c, x, y, fl ? 2 : 1, 1);
  }
  if (sakura && state === 'play') {
    // a blossom branch dips in from the top while it lasts, and he glows x2 while he's in the green
    const dip = Math.min(1, (playT - (sakura.end - 10)) / 1, (sakura.end - playT) / 1) * 8 - 8;
    ctx.fillStyle = '#4a2a20';
    ctx.fillRect(100, dip, 22, 1.5);
    ctx.fillRect(110, dip + 1, 1.5, 6);
    ctx.fillRect(118, dip + 1, 1.5, 4);
    for (const [bx, below] of BLOSSOMS) {
      const by = below + dip;
      px('#c0406a', bx - 1.5, by - 1.5, 4, 4);
      px('#ffb7c9', bx - 1, by - 1, 3, 3);
      px('#fff0f4', bx, by, 1, 1);
    }
    if (hint() === null) {
      const hx2 = walk ? walk.x : spot === 'deck' ? PLACES.deck.x : PLACES[spot].x;
      const hy2 = walk ? walk.y - 30 : spot === 'deck' ? PLACES.deck.y - 30 : PLACES[spot].y - 20;
      if (reduceMotion || Math.floor(now * 2) % 2) txt('x2', hx2 - 12, hy2, '#ffb7c9', 6, 'center');
    }
  }
}
// The twists' props and characters, for draw()'s back-to-front sort.
function twistEnts(ents) {
  ents.push([TOWEL_SHELF[1], ENT_DRAWN, drawTowels]);
  ents.push([BUCKET[1], ENT_DRAWN, drawBucket]);
  ents.push([MILK_CRATE[1], ENT_DRAWN, drawMilk]);
  if (monkey) ents.push([monkey.y + (monkey.mode === 'sit' ? 0.05 : 0), ENT_DRAWN, drawMonkey]);
  if (attendant) ents.push([attendant.y, ENT_DRAWN, drawAttendant]);
}

/* ===== render: panel ===== */
// The status panel under the scene: his close-up, where he is, HEAT / PRUNE / ZEN meters,
// the totonou pips, towels, the multiplier and the goal.
const PLACE_COLOUR = { hot: '#ff9a5a', cold: '#7fc8ff', warm: '#ffd84a', deck: '#8fd14f' };
const PIP_LABELS = ['HOT', 'COLD', 'REST'];
const PIP_COLOURS = ['#ff7a45', '#4aa3ff', '#8fd14f'];
const PIP_WIDTHS = [22, 28, 28];
const METER_X = 94;
const METER_W = 62;

// portrait frames: relaxed, towel, bucket, pruny, sake, chilly, cold, frozen, hot, overheated
function portraitFrame() {
  if (state === 'title') return 0;
  if (sipT > 0 || drinkT > 0) return 4;
  if (rinseT > 0) return 2;
  if (towelT > 0) return 1;
  if (heat < FREEZING) return 7;
  if (heat > SCALDING) return 9;
  if (prune >= PRUNY_AT) return 3;
  if (glow() && heat < bandLo) return 0;
  if (heat < 30) return 6;
  if (heat < bandLo) return 5;
  if (heat > bandHi) return 8;
  if (happyT > 0 || multiplier >= 3) return 2;
  return 0;
}
// A meter's label (blinking red on `warn`) and its empty bar; the caller fills it in.
function meterFrame(label, y, warn) {
  txt(label, 63, y, warn && Math.floor(now * 4) % 2 ? '#ff7a8a' : '#b0a8d0', 6);
  px('#000', METER_X - 1, y - 1, METER_W + 2, 8);
  px('#2a2244', METER_X, y, METER_W, 6);
}
// The forecast chip's 9x9 icon for an event type.
function icon(type, x, y) {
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
function drawPanel() {
  px('#171030', 0, SCENE_H, W, H - SCENE_H);
  px('#fff6e6', 0, SCENE_H, W, 1);
  px('#000', 0, SCENE_H + 1, W, 1);
  // the close-up of him
  px('#fff6e6', 3, 175, 58, 58);
  if (loaded(portraitImg))
    ctx.drawImage(portraitImg, portraitFrame() * 224, 0, 224, 224, 4, 176, 56, 56);
  else {
    const pf = portraitFrame();
    const sk =
      pf >= 5 && pf <= 7 ? '#c8b8f0' : pf >= 8 ? '#ff9a8a' : pf === 3 ? '#e8c0e0' : '#ffd2b0';
    px('#5a8aa0', 4, 176, 56, 56);
    px('#7aaab8', 4, 214, 56, 18);
    px(sk, 18, 186, 28, 26);
    px('#f0d060', 16, 182, 32, 8);
    px('#1a1020', 20, 183, 24, 3);
    px('#7a4a20', 24, 204, 16, 2);
    px('#1a1020', 23, 195, 6, 2);
    px('#1a1020', 35, 195, 6, 2);
    px(sk, 12, 210, 40, 12);
    if (pf === 1) {
      px('#fff6e6', 16, 178, 32, 6);
    }
  }
  txt(
    walk ? 'WALKING' : PLACES[spot].tag,
    32,
    234,
    walk ? '#bfe8ff' : PLACE_COLOUR[spot],
    6,
    'center',
  );
  drawHeatMeter();
  // PRUNE, with the PRUNY line
  meterFrame('PRUNE', 189, prune >= 60);
  px(
    prune >= PRUNY_AT ? '#c060ff' : '#a08ad8',
    METER_X,
    189,
    Math.round((METER_W * prune) / 100),
    6,
  );
  px('#ff7a8a', METER_X + Math.round(METER_W * 0.7), 188, 1, 8);
  // ZEN
  meterFrame('ZEN', 200, zen < 30);
  const zenCol =
    zen < 25 ? (Math.floor(now * 4) % 2 ? '#ff4a5e' : '#a02536') : zen < 50 ? '#ffd84a' : '#8fd14f';
  px(zenCol, METER_X, 200, Math.round((METER_W * zen) / 100), 6);
  drawCyclePips();
  // cold towels and the multiplier
  for (let i = 0; i < MAX_TOWELS; i++) {
    const tx = 63 + i * 11;
    const have = i < towels;
    px(have ? '#fff6e6' : '#3a3356', tx, 224, 9, 7);
    px(have ? '#bfe8ff' : '#2a2244', tx, 227, 9, 1);
    if (have && towelT > 0 && i === towels - 1) px('#bfe8ff', tx, 224, 9, 7);
  }
  if (towelT > 0) px('#bfe8ff', 63, 232, Math.round((31 * towelT) / 6), 1);
  txt('x' + multiplier, 98, 224, multiplier > 1 ? '#ffd84a' : '#7a7096', 6);
  // the goal: five totonou (or, blinking, the towel hint)
  if (towelCue() && Math.floor(now * 3) % 2) txt('TAP HIM', 116, 224, '#bfe8ff', 6);
  else
    for (let i = 0; i < GOAL; i++) {
      const gx = 114 + i * 9;
      const got = i < totonouCount;
      px('#000', gx, 223, 8, 8);
      px(got ? '#ffd84a' : '#2a2244', gx + 1, 224, 6, 6);
      if (got) px('#fff6e6', gx + 2, 225, 2, 2);
    }
}
// HEAT: cold blue to hot red, with the green ZEN band and a marker at his heat.
function drawHeatMeter() {
  meterFrame('HEAT', 178, (heat < bandLo - 8 && !glow()) || heat > bandHi + 8);
  const bx = METER_X;
  const bw = METER_W;
  const lo = bandFloor() / 100;
  const hi = bandHi / 100;
  const b0 = bx + Math.round(bw * lo);
  const b1 = bx + Math.round(bw * hi);
  for (let j = 0; j < bw; j++) {
    const u = (j + 0.5) / bw;
    const col =
      u < 0.2
        ? '#2a4ab0'
        : u < lo
          ? '#3a6ad0'
          : u <= hi
            ? '#2f9a4a'
            : u < 0.8
              ? '#d08030'
              : '#d03a3a';
    px(col, bx + j, 178, 1, 6);
  }
  px('#8fd14f', b0, 178, b1 - b0, 1);
  px('#8fd14f', b0, 183, b1 - b0, 1);
  const m = bx + Math.round((heat / 100) * (bw - 1));
  px('#000', m - 1, 176, 3, 10);
  px('#fff6e6', m, 177, 1, 8);
}
// The totonou pips: HOT, COLD, REST. Done steps are solid; the current one fills while he dwells.
function drawCyclePips() {
  let x = 63;
  for (let i = 0; i < 3; i++) {
    const w = PIP_WIDTHS[i];
    const done = cycleStep > i;
    const active = cycleStep === i && !walk && spot === CYCLE_STEPS[i].k;
    px(done ? PIP_COLOURS[i] : '#000', x, 211, w, 9);
    if (!done) {
      px('#2a2244', x + 1, 212, w - 2, 7);
      if (active)
        px(
          PIP_COLOURS[i],
          x + 1,
          212,
          Math.round((w - 2) * Math.min(1, cycleT / CYCLE_STEPS[i].need)),
          7,
        );
    }
    const col = done ? '#1b1530' : cycleStep === i ? '#fff6e6' : '#7a7096';
    txt(PIP_LABELS[i], x + w / 2, 212.5, col, 6, 'center');
    x += w + (i < 2 ? 4 : 0);
  }
}

/* ===== input ===== */
function himHit(x, y) {
  if (walk || spot === 'deck') return false;
  const p = PLACES[spot];
  return Math.abs(x - p.x) <= 10 && y >= p.y - 17 && y <= p.y + 4;
}
// A tap at world (x, y): the sake tray first, then the twists, him, a pool, or else the deck.
function tap(x, y) {
  if (state !== 'play') return;
  if (tray && !tray.lost && !tray.got && Math.hypot(x - tray.x, y - (tray.y - 4)) < 11) {
    tray.got = true;
    const pts = 150 * multiplier;
    points += pts;
    zen = Math.min(100, zen + 10);
    heat = Math.min(100, heat + 12);
    sipT = 2.2;
    pop(tray.x, tray.y - 16, '+' + pts + ' KANPAI!', '#ffd84a', 1.4);
    sfx.sake();
    sparkle(tray.x, tray.y - 6, 10);
    return;
  }
  if (y < SCENE_H) {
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
    for (const k of POOLS) {
      const p = PLACES[k];
      if (inEllipse(x, y, p.cx, p.cy, p.tx, p.ty)) {
        goTo(p.k);
        return;
      }
    }
    goTo('deck');
  } else if (x >= 60 && x <= 100 && y >= 221 && y <= 234) useTowel(); // the towel icons in the panel work too
}
stage.addEventListener('pointerdown', function (e) {
  const r = canvas.getBoundingClientRect();
  tap(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
});
window.addEventListener('keydown', function (e) {
  const k = e.key;
  if (k === ' ' || k === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    if (state === 'title' || (state === 'over' && overT <= 0)) startGame();
    else useTowel();
  } else if (k === 'm' || k === 'M') toggleMute();
  else if (k === '1' || k === 'h' || k === 'H') goTo('hot');
  else if (k === '2' || k === 'w' || k === 'W') goTo('warm');
  else if (k === '3' || k === 'c' || k === 'C') goTo('cold');
  else if (k === '4' || k === 'd' || k === 'D') goTo('deck');
  else if (k === 't' || k === 'T') useTowel();
  else if (k === 'r' || k === 'R') useBucket();
  else if (k === 'g' || k === 'G') {
    if (milk) useMilk();
  } else if (k === 's' || k === 'S') {
    if (shooable()) shoo();
  }
});
const toggleMute = muteButton(document.getElementById('mute'));
onLevelPick(LEVELS, function (level) {
  curLevel = level;
  levelIndex = LEVELS.indexOf(level);
  startGame();
});
document.getElementById('levels').addEventListener('click', function () {
  state = 'title';
  elOver.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);

/* ===== start ===== */
hud();
startLoop(update, draw);
