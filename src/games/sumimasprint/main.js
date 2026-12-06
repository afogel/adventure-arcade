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
// Sections, in order: config, state (the one mutable `game` object), sprites, sound, rendering
// (reads `game`, never changes the rules), and rules, input and menus.
import { TILES1_IMG, HER_IMG, CROWD_IMG, ATLAS_IMG, ATLAS } from './assets.js';
import { TAXI_IMG } from '../shibuya-scramble/assets.js';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, pixelPainter, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';

/* ================= config ================= */

const W = 160; // the world is 160x240 pixels...
const H = 240;
const SCALE = 4; // ...drawn at 4x, the canvas's real resolution

const STRIP_H = 37; // one street strip, in world pixels
/** Strip kinds, in the order they're stacked in the tile image. */
const T = {
  PLAIN: 0,
  TACTILE: 1,
  DRAIN: 2,
  CURB_DOWN: 3,
  ZEBRA: 4,
  CURB_UP: 5,
  ALLEY: 6,
  FINISH: 7,
};
/** Where the road starts in a CURB_UP strip and ends in a CURB_DOWN one, from the strip's bottom. */
const ROAD_IN = 21;
const ROAD_OUT = 18;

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

const TAXI_W = 44;
const TAXI_H = 18;
const TAXI_SPEED = 72;

const STOP_TO_BUY = 0.5; // seconds held at a vending machine before the drink drops
const ATARI = 0.25; // chance the vending machine pays out a second drink...
const FREE_DASH = 4; // ...which is this many seconds of dash that costs no stamina
const CLOCK_BONUS = 5; // seconds a clock pickup adds
const CHABAD_CHANCE = 0.7; // that the Chabad mobile is out on this run
const CANDLE_COST = 4; // seconds of clock lighting candles takes
const GLOW = 15; // seconds of doubled points afterwards

const POINTS = {
  candles: 500,
  pass: 10,
  close: 25,
  bow: 20,
  wave: 200,
  coin: 25,
  timeLeft: 30, // per second left when she makes the train
};

/**
 * Stages: n name, m score multiplier (read by the engine's level helpers), time to make the
 * train, the street from start (first) to finish (last) as strip kinds, crowd gap between waves.
 */
const LEVELS = [
  {
    n: 'YANAKA',
    m: 1,
    time: 60,
    gap: [16, 30],
    street: '0010206010 5443 020016002010 54443 01060200 0010 7',
  },
];

const BEST_KEY = 'sumimasprint.best';

/** The stage's street as strip kinds, bottom first, with each crossing's road found. */
function layout(stage) {
  const kinds = stage.street
    .replace(/\s/gu, '')
    .split('')
    .map(function (c) {
      return Number(c);
    });
  const crossings = [];
  kinds.forEach(function (kind, i) {
    if (kind === T.CURB_UP) {
      const end = kinds.indexOf(T.CURB_DOWN, i);
      crossings.push({
        from: i * STRIP_H + ROAD_IN,
        to: end * STRIP_H + ROAD_OUT,
        offset: crossings.length * 5.5, // so the lights aren't all in step
      });
    }
  });
  const finishStrip = kinds.lastIndexOf(T.FINISH);
  return { kinds, crossings, length: kinds.length * STRIP_H, finish: finishStrip * STRIP_H + 20 };
}

/* ================= state ================= */

let level = LEVELS[0];
let street = layout(level);

const game = {
  screen: 'title', // 'title' | 'play' | 'over'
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
  d: 0, // how far up the street she is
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
  items: [], // pickups lying in the street: { d, x, type: 'coin' | 'onigiri' | 'clock' }
  props: [], // things on the pavement: { d, x, type, wide }
  chabad: null, // the Chabad mobile, when it's out: { d, rabbi: { d, x }, met }
  scene: null, // the candle-lighting cutscene while it plays: { phase, t, pick }
  glow: 0, // seconds left of doubled points
  freeDash: 0, // seconds left of dash that costs no stamina
  candles: 0, // 1 once she has lit candles this run
  drinks: 0,
  whistles: 0,
  spawnD: 0, // the next crowd wave appears here
  popups: [],
  particles: [],
  shake: 0,
  overDelay: 0,
};

/** Input, kept apart from the rules: held keys and the steering finger. */
const input = { left: false, right: false, up: false, pointer: null };

/* ================= sprites ================= */

const tilesImg = img(TILES1_IMG);
/* HER_IMG: her from behind, 20x28 frames: running x4, standing, tapping her foot x2, stumbling,
   dashing, bowing. */
const herImg = img(HER_IMG);
const HER_W = 20;
const HER_H = 28;
const HER_F = { run: 0, stand: 4, tap: 5, stumble: 7, dash: 8, bow: 9 };
/* CROWD_IMG: seven kinds of walker, four 24x24 frames each: walking away x2, walking towards x2.
   The grandma, the tourist and the umbrella are drawn walking towards her only. */
const crowdImg = img(CROWD_IMG);
const PED_W = 24;
const PED_H = 24;
const K = { SALARYMAN: 0, ZOMBIE: 1, SCHOOLKID: 2, GRANDMA: 3, TOURIST: 4, GUIDE: 5, UMBRELLA: 6 };
/* ATLAS_IMG: icons, street props and the Chabad mobile; ATLAS says where each is (4x pixels). */
const atlasImg = img(ATLAS_IMG);

/** Draws atlas sprite `name` at world size with its bottom centre at (x, y). */
function drawSprite(name, x, y, flip, alpha) {
  const at = ATLAS[name];
  if (!at || !ready(atlasImg)) return;
  const w = at[2] / SCALE,
    h = at[3] / SCALE;
  ctx.save();
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.translate(Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(atlasImg, at[0], at[1], at[2], at[3], -w / 2, -h, w, h);
  ctx.restore();
}

/* TAXI_IMG: three 44x18 taxis facing right. */
const taxiImg = img(TAXI_IMG);

function ready(image) {
  return image.complete && image.naturalWidth;
}

/** Draws frame `f` of a strip of `w`x`h` frames (world size) with its feet at (x, y). */
function drawFrame(image, f, w, h, x, y, flip, dw, dh) {
  if (!ready(image)) return;
  const outW = dw || w,
    outH = dh || h;
  ctx.save();
  ctx.translate(Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, f * w * SCALE, 0, w * SCALE, h * SCALE, -outW / 2, -outH, outW, outH);
  ctx.restore();
}

/* ================= sound ================= */

const sfx = {
  step(i) {
    beep(i % 2 ? 300 : 260, 0.03, 'triangle', 0.025);
  },
  bump() {
    beep(160, 0.18, 'sawtooth', 0.08, -80);
    beep(110, 0.2, 'square', 0.05, -40, 0.04);
  },
  bow() {
    [880, 660].forEach(function (f, i) {
      beep(f, 0.08, 'triangle', 0.06, 0, i * 0.08);
    });
  },
  pass(mult) {
    beep(700 + mult * 120, 0.05, 'square', 0.04);
  },
  close(mult) {
    beep(900 + mult * 120, 0.05, 'square', 0.05);
    beep(1350 + mult * 120, 0.06, 'square', 0.04, 0, 0.05);
  },
  coin() {
    beep(1320, 0.05, 'square', 0.05);
    beep(1760, 0.08, 'square', 0.05, 0, 0.05);
  },
  honk() {
    beep(330, 0.25, 'sawtooth', 0.08);
    beep(415, 0.25, 'sawtooth', 0.06);
  },
  wave() {
    [784, 988, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.08, 'square', 0.06, 0, i * 0.06);
    });
  },
  /** The crossing's "walk" chirp, as Japanese signals play it. */
  chirp() {
    beep(2200, 0.05, 'sine', 0.03, -400);
    beep(2200, 0.05, 'sine', 0.03, -400, 0.12);
  },
  tick() {
    beep(1200, 0.04, 'square', 0.04);
  },
  pickup() {
    [988, 1319, 1568].forEach(function (f, i) {
      beep(f, 0.06, 'square', 0.05, 0, i * 0.05);
    });
  },
  clunk() {
    beep(140, 0.08, 'square', 0.07, -40);
    beep(90, 0.1, 'square', 0.06, -20, 0.08);
  },
  atari() {
    [1047, 1319, 1568, 2093, 1568, 2093].forEach(function (f, i) {
      beep(f, 0.07, 'square', 0.05, 0, i * 0.07);
    });
  },
  whistle() {
    beep(2600, 0.12, 'sine', 0.06, 200);
    beep(2600, 0.3, 'sine', 0.06, -150, 0.16);
  },
  /** A little hora for the candles. */
  candles() {
    [587, 659, 698, 880, 698, 659, 587, 880].forEach(function (f, i) {
      beep(f, 0.11, 'triangle', 0.06, 0, i * 0.13);
    });
  },
  shrug() {
    beep(392, 0.12, 'triangle', 0.05, -60);
    beep(330, 0.16, 'triangle', 0.05, -60, 0.14);
  },
  win() {
    [523, 659, 784, 1047, 784, 1047].forEach(function (f, i) {
      beep(f, 0.14, 'square', 0.07, 0, i * 0.12);
    });
  },
  lose() {
    [392, 330, 262, 196].forEach(function (f, i) {
      beep(f, 0.2, 'square', 0.06, 0, i * 0.18);
    });
  },
};

/* ================= rendering ================= */

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
const px = pixelPainter(ctx);
const txt = textPainter(ctx);

/** How far up the street the bottom of the screen is. */
function camera() {
  return clamp(game.d - (H - HER_Y), 0, Math.max(0, street.length - H));
}

/** Screen y of a point `d` up the street. */
function screenY(d) {
  return H - (d - camera());
}

function blink(rate) {
  return Math.floor(game.time * rate) % 2;
}

/** The walk signal of a crossing: 'green', 'flash' or 'red', and seconds left of it. */
function lightOf(crossing) {
  const t = (game.clock + crossing.offset) % (GREEN + RED);
  if (t < GREEN - FLASH) return { state: 'green', left: GREEN - t, since: t };
  if (t < GREEN) return { state: 'flash', left: GREEN - t, since: t };
  return { state: 'red', left: GREEN + RED - t, since: t - GREEN };
}

function drawStreet() {
  if (!ready(tilesImg)) {
    px('#55525e', 0, 0, W, H);
    return;
  }
  const cam = camera();
  const first = Math.max(0, Math.floor(cam / STRIP_H));
  const last = Math.min(street.kinds.length - 1, Math.floor((cam + H) / STRIP_H));
  for (let i = first; i <= last; i++) {
    const y = Math.round(screenY((i + 1) * STRIP_H) * SCALE) / SCALE;
    const kind = street.kinds[i];
    // a hair of overlap hides the seam between strips
    ctx.drawImage(
      tilesImg,
      0,
      kind * STRIP_H * SCALE,
      W * SCALE,
      STRIP_H * SCALE,
      0,
      y,
      W,
      STRIP_H + 0.25,
    );
  }
}

/** A walk signal on a pole beside the kerb at street position `d`, facing her. */
function drawSignal(d, light) {
  const y = screenY(d);
  if (y < -10 || y > H + 40) return;
  // flashing green alternates between the plain green figure and the one with the flash rays
  let name = light.state === 'red' ? 'signal_red' : 'signal_green';
  if (light.state === 'flash' && blink(4)) name = 'signal_flash';
  drawSprite(name, 144, y, false);
}

/** Every pedestrian and her, nearest last, so feet further down the screen draw on top. */
function drawPeople() {
  const list = game.peds.map(function (p) {
    return { y: screenY(p.d), ped: p };
  });
  list.push({ y: screenY(game.d), her: true });
  for (const prop of game.props) list.push({ y: screenY(prop.d), prop });
  if (game.chabad) list.push({ y: screenY(game.chabad.rabbi.d), rabbi: game.chabad });
  list.sort(function (a, b) {
    return a.y - b.y;
  });
  for (const item of list) {
    if (item.y < -10 || item.y > H + 30) continue;
    if (item.her) drawHer(item.y);
    else if (item.prop) drawProp(item.prop, item.y);
    else if (item.rabbi) drawRabbi(item.rabbi, item.y);
    else drawPed(item.ped, item.y);
  }
}

function drawProp(prop, y) {
  drawSprite(prop.type, prop.x, y + 1, prop.flip);
  if (prop.type === 'vending' && prop.hold > 0) {
    const share = prop.hold / STOP_TO_BUY;
    px('rgba(13,10,26,.7)', prop.x - 8, y - 34, 16, 3);
    px('#5aff8a', prop.x - 7, y - 33, 14 * share, 1);
  }
}

function drawRabbi(chabad, y) {
  // waving her over, then asking; shrugging or cheering once she's met him
  let name = Math.floor(game.time * 1.5) % 2 ? 'rabbi_wave' : 'rabbi_ask';
  if (chabad.met === 'lit') name = 'rabbi_cheer';
  else if (chabad.met === 'passed') name = 'rabbi_sad';
  drawSprite(name, chabad.rabbi.x, y + 1, false);
  if (!chabad.met && blink(2)) txt('?', chabad.rabbi.x + 7, y - 27, '#ffd84a', 6, 'center');
}

function drawPed(p, y) {
  const moving = p.v !== 0 && !p.held;
  const step = moving ? Math.floor(game.time * (Math.abs(p.v) < 10 ? 3 : 5) + p.phase) % 2 : 0;
  const f = p.kind * 4 + (p.v < 0 ? 2 : 0) + step;
  // someone she just walked into wobbles, with a "!"
  const wobble = p.bumped > 0 ? Math.sin(game.time * 50) * 0.8 : 0;
  drawFrame(crowdImg, f, PED_W, PED_H, p.x + wobble, y + 1, false);
  if (p.bumped > 0) txt('!', p.x + 6, y - PED_H - 2, '#ff4a4a', 6, 'center');
}

function drawHer(y) {
  let x = game.x;
  if (game.stunned > 0) x += Math.sin(game.time * 60) * 1.2;
  let f = HER_F.stand;
  if (game.bowPose > 0) f = HER_F.bow;
  else if (game.stunned > 0) f = HER_F.stumble;
  else if (game.screen === 'over') f = HER_F.stand;
  else if (game.waiting) f = HER_F.tap + (Math.floor(game.time * 3) % 2);
  else if (game.dashing) f = Math.floor(game.time * 10) % 2 ? HER_F.dash : HER_F.run + 1;
  else if (game.screen === 'play') f = HER_F.run + (Math.floor(game.time * 7) % 4);
  if (game.glow > 0) {
    // a warm glow round her while lit candles double her points
    ctx.fillStyle = 'rgba(255,200,80,' + (0.18 + 0.08 * Math.sin(game.time * 6)) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y - 12, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawFrame(herImg, f, HER_W, HER_H, x, y + 1, false);
  if (game.bowWindow > 0 && blink(6)) txt('BOW!', x, y - HER_H - 9, '#ffd84a', 6, 'center');
}

function drawCars() {
  for (const car of game.cars) {
    const y = screenY(car.d);
    if (y < -10 || y > H + 20) continue;
    drawFrame(taxiImg, car.kind, TAXI_W, TAXI_H, car.x, y + TAXI_H / 2, car.v < 0);
  }
}

function drawItems() {
  for (const item of game.items) {
    const y = screenY(item.d);
    if (y < -6 || y > H + 14) continue;
    // (the icons have their own shadows)
    const bob = Math.sin(game.time * 4 + item.d) * 0.7;
    drawSprite(item.type, item.x, y + bob, false);
  }
}

function drawPopups() {
  for (const p of game.popups) txt(p.text, p.x, p.y, p.color, p.size || 6, 'center');
  for (const p of game.particles) px(p.color, p.x, p.y, 1.5, 1.5);
}

function drawHud() {
  // the train clock
  const secs = Math.max(0, Math.ceil(game.timeLeft));
  const clock = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  const low = secs <= 10;
  // (under the score, which the page draws in the top left corner)
  px('rgba(13,10,26,.7)', 2, 15, 60, 10);
  txt('TRAIN ' + clock, 4, 17, low && blink(4) ? '#ff4a4a' : '#fff6e6', 6);
  // the combo multiplier
  const m = multiplier();
  if (m > 1) drawSprite('x' + m, 10, 41, false);
  if (game.combo > 0)
    txt('COMBO ' + game.combo, m > 1 ? 18 : 4, 30, m >= 3 ? '#ffd84a' : '#8fd14f', 5);
  if (game.glow > 0)
    txt('GLOW x2 ' + Math.ceil(game.glow), 4, m > 1 ? 45 : 38, blink(3) ? '#ffd84a' : '#ffb84a', 5);
  if (game.freeDash > 0) txt('FREE DASH!', 4, H - 18, '#5aff8a', 5);
  // dash stamina
  px('rgba(13,10,26,.7)', 3, H - 8, 34, 5);
  const full = game.freeDash > 0 ? 1 : game.stamina / STAMINA;
  px(game.freeDash > 0 ? '#5aff8a' : game.dashing ? '#ffd84a' : '#4aa3ff', 4, H - 7, 32 * full, 3);
  txt('DASH', 40, H - 9, '#fff6e6', 5);
  // how far to the station
  const share = clamp(game.d / street.finish, 0, 1);
  px('rgba(13,10,26,.7)', W - 6, 30, 4, 150);
  px('#ff7a8a', W - 5, 31 + 148 * (1 - share), 2, 148 * share);
  px('#ffd84a', W - 7, 27, 6, 3);
  // the next light, while she's waiting at it
  const crossing = nextCrossing();
  if (crossing && game.waiting) {
    const light = lightOf(crossing);
    txt('WAIT ' + Math.ceil(light.left), 80, 34, '#ff4a4a', 6, 'center');
    txt('or DASH', 80, 43, '#ffd84a', 5, 'center');
  }
}

function draw() {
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
  drawPopups();
  ctx.restore();
  if (game.screen === 'play') drawHud();
  if (game.scene) drawScene();
}

/* ---------- the candle-lighting cutscene ---------- */

/** The two answers, as world boxes on the cutscene card. */
const CHOICES = [
  { x: 14, y: 176, w: 62, h: 18, label: 'LIGHT', pick: 'light' },
  { x: 84, y: 176, w: 62, h: 18, label: 'KEEP GOING', pick: 'pass' },
];

function drawScene() {
  const scene = game.scene;
  ctx.fillStyle = 'rgba(13,10,26,.82)';
  ctx.fillRect(0, 0, W, H);
  // the card
  px('#fff6e6', 6, 52, W - 12, 150);
  px('#1b1530', 8, 54, W - 16, 146);
  if (scene.phase === 'ask') {
    drawSprite('rabbi_face', 34, 124, false);
    // his speech bubble
    px('#fff6e6', 58, 70, 92, 40);
    px('#fff6e6', 54, 96, 6, 4);
    txt('SHALOM!', 104, 74, '#1b1530', 6, 'center');
    txt('DID YOU LIGHT', 104, 86, '#1b1530', 5, 'center');
    txt('CANDLES YET?', 104, 95, '#1b1530', 5, 'center');
    txt(
      '-' + CANDLE_COST + 's, +' + POINTS.candles + ' & GLOW x2',
      80,
      136,
      '#ffd84a',
      5,
      'center',
    );
    txt('...or save the time', 80, 148, '#fff6e6', 5, 'center');
    for (const [i, choice] of CHOICES.entries()) {
      const lit = i === 0;
      px('#000', choice.x + 1, choice.y + 1, choice.w, choice.h);
      px(lit ? '#ffd84a' : '#3a3160', choice.x, choice.y, choice.w, choice.h);
      txt(
        choice.label,
        choice.x + choice.w / 2,
        choice.y + 6,
        lit ? '#1b1530' : '#fff6e6',
        5,
        'center',
      );
    }
  } else if (scene.phase === 'light') {
    // the menorah brightens as he lights it
    drawSprite('menorah', 80, 150, false, 0.25 + 0.75 * Math.min(1, scene.t / 2));
    drawSprite('rabbi_light', 36, 192, false);
    txt('LIGHTING...', 80, 62, '#ffd84a', 6, 'center');
  } else if (scene.phase === 'cheer') {
    drawSprite('menorah', 80, 150, false);
    drawSprite('rabbi_cheer', 36, 193, false);
    txt('MAZAL TOV!', 80, 62, '#ffd84a', 8, 'center');
    txt('+' + scene.points, 98, 166, '#5aff8a', 6, 'center');
    txt('GLOW x2 for ' + GLOW + 's', 98, 178, '#ffd84a', 5, 'center');
  } else {
    drawSprite('rabbi_sad', 80, 150, false);
    txt('NEXT TIME!', 80, 70, '#fff6e6', 8, 'center');
  }
}

/* ================= rules, input and menus ================= */

const stage = document.getElementById('stage');
const elScore = document.getElementById('score');
const elTitle = document.getElementById('title');
const elOver = document.getElementById('over');
const bestStore = bestScore(BEST_KEY);
let best = bestStore.read();

function multiplier() {
  return Math.min(MULT_MAX, 1 + Math.floor(game.combo / COMBO_STEP));
}

/** Points for something worth `base`: times the combo, and doubled while she glows. */
function gain(base) {
  return base * multiplier() * (game.glow > 0 ? 2 : 1);
}

function addPoints(n) {
  game.score += n;
  updateHud();
}

function pop(x, y, text, color, life, size) {
  const half = text.length * 2.5 + 2;
  game.popups.push({ x: clamp(x, half, W - half), y, text, color, life: life || 0.9, size });
}

function burst(x, y, colors, n) {
  for (let i = 0; i < n; i++)
    game.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 60,
      vy: -Math.random() * 50 - 10,
      life: 0.4 + Math.random() * 0.3,
      color: colors[i % colors.length],
    });
}

/** The first crossing whose far kerb she hasn't passed yet. */
function nextCrossing() {
  return street.crossings.find(function (c) {
    return game.d < c.to + 2;
  });
}

/** The crossing whose road contains street position `d`, if any. */
function roadAt(d) {
  return street.crossings.find(function (c) {
    return d > c.from - 1 && d < c.to + 1;
  });
}

function inRoad(d) {
  return roadAt(d) !== undefined;
}

/* ---------- the crowd ---------- */

/*
 * A pedestrian: d and x of the feet, v forward speed (positive walks up the street with her,
 * negative walks towards her), kind (the sprite), wide (how much pavement they take),
 * zigzag (a phone-zombie's drift), held (waiting at a red light), passed (already counted).
 */
function newPed(d, x, v, kind, extra) {
  return Object.assign(
    {
      d,
      x,
      v,
      kind,
      wide: 9,
      zigzag: 0,
      held: false,
      passed: false,
      touched: false,
      bumped: 0,
      phase: Math.random() * 2,
    },
    extra || {},
  );
}

function laneX() {
  return LEFT + 4 + Math.random() * (RIGHT - LEFT - 8);
}

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/** One wave of the crowd at street position `d`: who it is decides how she gets round it. */
function spawnWave(d) {
  const r = Math.random();
  if (r < 0.26) {
    // someone walking towards her
    game.peds.push(
      newPed(d, laneX(), -(14 + Math.random() * 12), pick([K.SALARYMAN, K.SALARYMAN, K.SCHOOLKID])),
    );
  } else if (r < 0.42) {
    // someone ahead going her way, but slower
    game.peds.push(newPed(d, laneX(), 16 + Math.random() * 10, pick([K.SALARYMAN, K.SCHOOLKID])));
  } else if (r < 0.52) {
    // a grandma with her cart, coming her way very slowly: she takes up the pavement
    game.peds.push(newPed(d, laneX(), -(5 + Math.random() * 3), K.GRANDMA, { wide: 13 }));
  } else if (r < 0.64) {
    // a phone-zombie drifting along, either way
    const v = Math.random() < 0.5 ? -9 : 8;
    game.peds.push(newPed(d, laneX(), v, K.ZOMBIE, { zigzag: 0.6 + Math.random() * 0.6 }));
  } else if (r < 0.78) {
    // schoolkids walking slowly side by side: find the gap or wait behind them
    const n = 2 + Math.floor(Math.random() * 3);
    const start = LEFT + 4 + Math.random() * (RIGHT - LEFT - 8 - (n - 1) * 13);
    const v = 9 + Math.random() * 6;
    for (let i = 0; i < n; i++)
      game.peds.push(newPed(d + (Math.random() - 0.5) * 3, start + i * 13, v, K.SCHOOLKID));
  } else if (r < 0.88) {
    // a tour group: the guide and her flag, tourists with suitcases behind, all coming at her
    const x = LEFT + 14 + Math.random() * (RIGHT - LEFT - 28);
    const v = -(10 + Math.random() * 4);
    game.peds.push(newPed(d, x, v, K.GUIDE));
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++)
      game.peds.push(
        newPed(d + 9 + (i >> 1) * 9, clamp(x + (i % 2 ? 7 : -7), LEFT, RIGHT), v, K.TOURIST, {
          wide: 12,
        }),
      );
  } else {
    // a pair of salarymen coming at her
    const x = LEFT + 10 + Math.random() * (RIGHT - LEFT - 32);
    const v = -(12 + Math.random() * 8);
    game.peds.push(newPed(d, x, v, K.SALARYMAN), newPed(d + 2, x + 12, v, K.SALARYMAN));
  }
  // now and then, a coin beside them
  const r2 = Math.random();
  const type = r2 < 0.06 ? 'clock' : r2 < 0.13 ? 'onigiri' : r2 < 0.45 ? 'coin' : null;
  if (type && !roadAt(d + 14)) game.items.push({ d: d + 14, x: laneX(), type });
}

/** The crowd waiting across the road pours over when the light turns green. */
function spawnCrossingCrowd(crossing) {
  const n = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++)
    game.peds.push(
      newPed(
        crossing.to + 4 + Math.random() * 8,
        laneX(),
        -(15 + Math.random() * 10),
        [K.SALARYMAN, K.ZOMBIE, K.SCHOOLKID][i % 3],
      ),
    );
}

function fillCrowd() {
  const cam = camera();
  while (game.spawnD < cam + H + 40 && game.spawnD < street.finish - 30) {
    const road = roadAt(game.spawnD);
    if (road) game.spawnD = road.to + 6;
    spawnWave(game.spawnD);
    game.spawnD += level.gap[0] + Math.random() * (level.gap[1] - level.gap[0]);
  }
}

function updatePed(p, dt) {
  p.bumped = Math.max(0, p.bumped - dt);
  // walkers keep to the lights: a red (or flashing) light holds them at the kerb
  const next = p.d + p.v * dt;
  const road = roadAt(next) || roadAt(p.d);
  p.held = false;
  if (road && !inRoad(p.d) && lightOf(road).state !== 'green') {
    p.held = true;
    return;
  }
  p.d = next;
  if (p.zigzag)
    p.x = clamp(p.x + Math.sin(game.time * 1.3 + p.phase * 3) * p.zigzag * 12 * dt, LEFT, RIGHT);
}

function updateCrowd(dt) {
  for (const p of game.peds) updatePed(p, dt);
  const cam = camera();
  game.peds = game.peds.filter(function (p) {
    return p.d > cam - 30 && p.d < cam + H + 120;
  });
  game.items = game.items.filter(function (c) {
    return c.d > cam - 10;
  });
}

/* ---------- traffic ---------- */

function updateTraffic(dt) {
  for (const crossing of street.crossings) {
    const light = lightOf(crossing);
    const near = Math.abs(crossing.from - game.d) < H;
    // taxis run while the walkers wait, in two lanes, one each way
    if (near && light.state === 'red' && light.since > 0.8) {
      crossing.untilCar = (crossing.untilCar || 0) - dt;
      if (crossing.untilCar <= 0) {
        crossing.untilCar = 0.9 + Math.random() * 1.1;
        const east = Math.random() < 0.5;
        const span = crossing.to - crossing.from;
        game.cars.push({
          d: crossing.from + span * (east ? 0.3 : 0.7),
          x: east ? -TAXI_W : W + TAXI_W,
          v: east ? TAXI_SPEED : -TAXI_SPEED,
          kind: Math.floor(Math.random() * 3),
        });
      }
    }
    // the crowd across the road crosses on green
    if (near && light.state === 'green' && light.since < crossing.lastSince)
      spawnCrossingCrowd(crossing);
    if (near && light.state === 'green' && light.since < 0.1 && (crossing.lastSince || 0) > 0.1)
      sfx.chirp();
    crossing.lastSince = light.state === 'green' ? light.since : 99;
  }
  for (const car of game.cars) car.x += car.v * dt;
  game.cars = game.cars.filter(function (car) {
    return car.x > -TAXI_W * 2 && car.x < W + TAXI_W * 2;
  });
}

/* ---------- her ---------- */

function bump(by) {
  sfx.bump();
  game.bumps++;
  game.shake = 0.15;
  game.stunned = by === 'car' ? CAR_STUN : BUMP_STUN;
  game.safe = SAFE + game.stunned;
  game.savedCombo = Math.floor(game.combo / 2);
  game.bowWindow = game.combo >= 2 && by !== 'car' ? BOW_WINDOW : 0;
  if (game.combo > 0) pop(game.x, screenY(game.d) - 36, 'COMBO LOST', '#ff7a8a');
  game.combo = 0;
  if (by === 'car') {
    sfx.honk();
    const road = roadAt(game.d);
    if (road) game.d = road.from - 3; // back to the kerb
    pop(game.x, screenY(game.d) - 44, 'HONK!', '#ff4a4a', 1.1, 8);
  } else game.d = Math.max(0, game.d - BUMP_BACK);
  burst(game.x, screenY(game.d) - 14, ['#fff6e6', '#ff7a8a'], 6);
}

/** A bow straight after a bump: "sumimasen!" keeps half the combo. */
function bow() {
  if (game.bowWindow <= 0) return;
  sfx.bow();
  game.bows++;
  game.combo = game.savedCombo;
  game.bowWindow = 0;
  game.bowPose = 0.35;
  addPoints(POINTS.bow);
  pop(game.x, screenY(game.d) - 40, 'SUMIMASEN!', '#ffd84a', 1);
}

/** Feet boxes overlap: close enough sideways and in depth. */
function touching(p) {
  return Math.abs(p.x - game.x) < (p.wide + 7) / 2 && Math.abs(p.d - game.d) < 4;
}

function updateHer(dt) {
  game.stunned = Math.max(0, game.stunned - dt);
  game.safe = Math.max(0, game.safe - dt);
  game.bowWindow = Math.max(0, game.bowWindow - dt);
  game.bowPose = Math.max(0, game.bowPose - dt);
  if (game.stunned > 0) return;

  // steering: the finger's x, or the arrow keys
  let steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (input.pointer) {
    const gap = input.pointer.x - game.x;
    steer = Math.abs(gap) < 1.5 ? 0 : clamp(gap / 6, -1, 1);
  }
  const wasX = game.x;
  game.x = clamp(game.x + steer * STEER * dt, LEFT, RIGHT);
  // props are solid: she can't sidestep into one she's level with
  for (const prop of game.props) {
    if (Math.abs(prop.d - game.d) < 3 && Math.abs(prop.x - game.x) < (prop.wide + 7) / 2) {
      game.x = wasX;
      break;
    }
  }

  // dashing, while stamina lasts (or for free after a lucky vending machine)
  game.freeDash = Math.max(0, game.freeDash - dt);
  const wantDash = input.up || (input.pointer !== null && input.pointer.dash);
  game.dashing = wantDash && (game.stamina > 0 || game.freeDash > 0);
  if (game.dashing && game.freeDash <= 0) game.stamina = Math.max(0, game.stamina - dt);
  else if (!game.dashing) game.stamina = Math.min(STAMINA, game.stamina + STAMINA_BACK * dt);
  let speed = game.dashing ? DASH : WALK;

  // a slow walker (or a prop) right in front holds her up
  let ahead = null;
  for (const p of game.peds.concat(game.props)) {
    if (p.v >= 0 && p.d > game.d && p.d - game.d < 6 && Math.abs(p.x - game.x) < (p.wide + 7) / 2) {
      if (!ahead || p.d < ahead.d) ahead = p;
    }
  }
  let next = game.d + speed * dt;
  if (ahead) next = Math.min(next, Math.max(game.d, ahead.d - 5));
  updateVending(ahead, dt);

  // the kerb: on red she waits, unless she dashes across
  const crossing = nextCrossing();
  game.waiting = false;
  if (crossing && game.d <= crossing.from - 2 && next > crossing.from - 2) {
    const light = lightOf(crossing);
    if (light.state === 'green' && game.wavedAt !== street.crossings.indexOf(crossing)) {
      // a green wave: she walked up to it as it turned green, without waiting
      const index = street.crossings.indexOf(crossing);
      if (light.since < WAVE_WINDOW && game.waitedAt !== index) {
        game.wavedAt = index;
        game.waves++;
        sfx.wave();
        addPoints(gain(POINTS.wave));
        pop(game.x, screenY(game.d) - 40, 'GREEN WAVE! +' + gain(POINTS.wave), '#5aff8a', 1.3);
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
      pop(game.x, screenY(game.d) - 40, 'PWEEEE! NO JAYWALKING', '#ff4a4a', 1.4);
    }
  }
  if (game.waiting) game.dashing = false;
  const moved = next - game.d;
  game.d = next;
  if (moved > 0) addPoints(0); // the HUD refreshes with the score
  game.distance = (game.distance || 0) + Math.max(0, moved);

  // footsteps
  const steps = Math.floor(game.d / 9);
  if (steps !== game.steps) {
    game.steps = steps;
    sfx.step(steps);
  }

  // pickups
  for (const item of game.items) {
    if (!item.taken && Math.abs(item.x - game.x) < 8 && Math.abs(item.d - game.d) < 6) {
      item.taken = true;
      collect(item);
    }
  }
  game.items = game.items.filter(function (c) {
    return !c.taken;
  });

  // the rabbi
  const chabad = game.chabad;
  if (
    chabad &&
    !chabad.met &&
    Math.abs(chabad.rabbi.x - game.x) < 10 &&
    Math.abs(chabad.rabbi.d - game.d) < 6
  ) {
    game.scene = { phase: 'ask', t: 0, points: 0 };
    game.dashing = false;
    input.pointer = null;
    beep(880, 0.08, 'triangle', 0.06);
  }
}

function collect(item) {
  const y = screenY(item.d) - 14;
  if (item.type === 'coin') {
    game.coins++;
    sfx.coin();
    const n = gain(POINTS.coin);
    addPoints(n);
    pop(item.x, y, '+' + n, '#ffd84a', 0.7, 5);
  } else if (item.type === 'onigiri') {
    sfx.pickup();
    game.stamina = STAMINA;
    pop(item.x, y, 'ONIGIRI! FULL DASH', '#5aff8a', 0.9, 5);
  } else {
    sfx.pickup();
    game.timeLeft += CLOCK_BONUS;
    pop(item.x, y, '+' + CLOCK_BONUS + 's', '#4aa3ff', 0.9, 6);
  }
}

/** Held up at a vending machine for a moment, she buys a drink: full dash, and maybe ATARI. */
function updateVending(ahead, dt) {
  for (const prop of game.props) if (prop !== ahead) prop.hold = 0;
  if (!ahead || ahead.type !== 'vending' || ahead.used) return;
  ahead.hold = (ahead.hold || 0) + dt;
  if (ahead.hold < STOP_TO_BUY) return;
  ahead.used = true;
  ahead.hold = 0;
  game.drinks++;
  game.stamina = STAMINA;
  sfx.clunk();
  const y = screenY(ahead.d) - 36;
  if (Math.random() < ATARI) {
    // the lottery machines in Japan sometimes give you a second drink
    game.freeDash = FREE_DASH;
    sfx.atari();
    pop(ahead.x + 10, y, 'ATARI! FREE DASH', '#5aff8a', 1.3, 6);
  } else pop(ahead.x + 10, y, 'GULP! FULL DASH', '#4aa3ff', 1, 5);
}

/* ---------- the candle-lighting cutscene ---------- */

/** Her answer to the rabbi. */
function answer(pick) {
  const scene = game.scene;
  if (!scene || scene.phase !== 'ask' || scene.t < 0.4) return;
  scene.t = 0;
  if (pick === 'light') {
    scene.phase = 'light';
    game.timeLeft = Math.max(1, game.timeLeft - CANDLE_COST);
    sfx.candles();
  } else {
    scene.phase = 'sad';
    game.chabad.met = 'passed';
    sfx.shrug();
  }
}

function updateScene(dt) {
  const scene = game.scene;
  scene.t += dt;
  if (scene.phase === 'light' && scene.t > 2) {
    scene.phase = 'cheer';
    scene.t = 0;
    scene.points = POINTS.candles * multiplier();
    addPoints(scene.points);
    game.candles = 1;
    game.glow = GLOW;
    game.chabad.met = 'lit';
  } else if ((scene.phase === 'cheer' && scene.t > 1.6) || (scene.phase === 'sad' && scene.t > 1))
    game.scene = null;
}

/* ---------- the street's props ---------- */

/** Props for the plain strips, the Chabad mobile at a side alley, the police box at a crossing. */
function furnish() {
  const props = [];
  const plain = [T.PLAIN, T.TACTILE, T.DRAIN];
  const last = street.kinds.length - 3;
  street.kinds.forEach(function (kind, i) {
    if (i < 3 || i > last || !plain.includes(kind) || Math.random() > 0.35) return;
    const d = i * STRIP_H + 8 + Math.random() * 20;
    const r = Math.random();
    if (r < 0.3) {
      const left = Math.random() < 0.5;
      props.push({ d, x: left ? 42 : 131, type: Math.random() < 0.5 ? 'pole1' : 'pole2', wide: 6 });
    } else if (r < 0.52) props.push({ d, x: 47, type: 'vending', wide: 16 });
    else if (r < 0.76) {
      const left = Math.random() < 0.5;
      props.push({ d, x: left ? 56 : 116, type: 'bikes', wide: 32, flip: !left });
    } else props.push({ d, x: 60 + Math.random() * 40, type: 'works', wide: 28 });
  });
  for (const prop of props) prop.v = 0;
  // the police box watches the second crossing (or the only one) from beside its far kerb
  const watched = street.crossings[Math.min(1, street.crossings.length - 1)];
  if (watched) {
    watched.koban = true;
    props.push({ d: watched.to + 14, x: 146, type: 'koban', wide: 8, v: 0 });
  }
  game.props = props;
  // the Chabad mobile, parked across a side alley (not the first), on some runs
  const alleys = [];
  street.kinds.forEach(function (kind, i) {
    if (kind === T.ALLEY && i > 3) alleys.push(i);
  });
  game.chabad = null;
  if (alleys.length && Math.random() < CHABAD_CHANCE) {
    const i = alleys[Math.floor(Math.random() * alleys.length)];
    const d = i * STRIP_H + 10;
    game.chabad = { d, rabbi: { d: d - 3, x: 58 }, met: null };
    props.push({ d, x: 24, type: 'van', wide: 50, v: 0 });
  }
}

/** Bumps, and passes counted once someone is behind her. */
function updateContacts() {
  for (const p of game.peds) {
    if (touching(p)) {
      p.touched = true;
      // only walkers coming at her (or ones she steers into side-on) knock her
      if (game.safe <= 0 && game.stunned <= 0 && (p.v < 0 || Math.abs(p.d - game.d) < 2.5)) {
        p.bumped = 0.6;
        bump('ped');
      }
    }
    if (!p.passed && p.d < game.d - 4) {
      p.passed = true;
      const gap = Math.abs(p.x - game.x);
      if (!p.touched && gap < PASS_NEAR && game.stunned <= 0) {
        game.combo++;
        game.passes++;
        game.bestCombo = Math.max(game.bestCombo, game.combo);
        const close = gap < PASS_CLOSE;
        const n = gain(close ? POINTS.close : POINTS.pass);
        addPoints(n);
        if (close) sfx.close(multiplier());
        else sfx.pass(multiplier());
        if (game.combo % COMBO_STEP === 0 && multiplier() > 1)
          pop(game.x, screenY(game.d) - 40, 'x' + multiplier() + '!', '#ffd84a', 1, 8);
        else
          pop(
            p.x,
            screenY(p.d) - 26,
            close ? 'CLOSE +' + n : '+' + n,
            close ? '#ffd84a' : '#8fd14f',
            0.6,
            5,
          );
      }
    }
  }
  for (const car of game.cars) {
    if (game.safe <= 0 && Math.abs(car.d - game.d) < 6 && Math.abs(car.x - game.x) < TAXI_W / 2 + 3)
      bump('car');
  }
}

function updateEffects(dt) {
  game.shake = Math.max(0, game.shake - dt);
  for (const p of game.particles) {
    p.vy += 200 * dt;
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

/* ---------- a run ---------- */

function startGame() {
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
    d: 4,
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
    spawnD: 70,
    popups: [],
    particles: [],
    overDelay: 0,
  });
  furnish();
  elTitle.hidden = true;
  elOver.hidden = true;
  fillCrowd();
  updateHud();
}

function rankFor(won, score) {
  if (!won) return 'The doors closed in your face.';
  if (score >= 6000) return 'Tokyo local. Nobody saw you coming.';
  if (score >= 4000) return 'Smooth operator.';
  if (score >= 2500) return 'Made it, a bit sweaty.';
  return 'Made it. Just.';
}

function endRun(won) {
  game.screen = 'over';
  game.won = won;
  game.overDelay = 1.2;
  game.dashing = false;
  const timeBonus = won ? Math.ceil(game.timeLeft) * POINTS.timeLeft : 0;
  game.score += timeBonus;
  const base = game.score;
  game.score = Math.round(game.score * level.m);
  if (won) {
    sfx.win();
    pop(game.x, screenY(game.d) - 40, 'MADE IT!', '#ffd84a', 2, 8);
  } else sfx.lose();
  updateHud();
  reportScore(game.score);
  if (game.score > best) {
    best = game.score;
    bestStore.save(best);
  }
  document.getElementById('verdict').textContent = won ? 'MADE IT!' : 'MISSED IT!';
  document.getElementById('final').textContent = String(game.score);
  document.getElementById('rank').textContent = rankFor(won, game.score);
  document.getElementById('best').textContent = String(best);
  document.getElementById('mode').textContent = levelLabel(level, base);
  const lines = [
    ['TIME LEFT', won ? '+' + timeBonus : 'none'],
    ['PASSES', String(game.passes)],
    ['BEST COMBO', String(game.bestCombo)],
    ['GREEN WAVES', String(game.waves)],
    ['CANDLES LIT', game.candles ? 'YES' : game.chabad ? 'NO' : '-'],
    ['BUMPS', game.bumps + (game.bows ? ' (' + game.bows + ' BOWED)' : '')],
  ];
  const tally = document.getElementById('tally');
  tally.replaceChildren();
  lines.forEach(function (line, i) {
    if (i) tally.append(document.createElement('br'));
    tally.append(line[0] + ' ' + line[1]);
  });
}

function update(dt) {
  game.time += dt;
  if (game.screen !== 'play' || !game.scene) {
    updateTraffic(dt);
    updateCrowd(dt);
  }
  if (game.screen === 'play' && game.scene) {
    // the street holds still while he talks to her
    updateScene(dt);
    updateEffects(dt);
    return;
  }
  if (game.screen === 'play') {
    game.clock += dt;
    game.glow = Math.max(0, game.glow - dt);
    const before = Math.ceil(game.timeLeft);
    game.timeLeft -= dt;
    if (Math.ceil(game.timeLeft) !== before && before <= 10 && before > 0) sfx.tick();
    updateHer(dt);
    updateContacts();
    fillCrowd();
    if (game.d >= street.finish) endRun(true);
    else if (game.timeLeft <= 0) endRun(false);
  } else if (game.screen === 'title') {
    // the title screen's street: the lights keep cycling and the crowd keeps walking
    game.clock += dt;
    fillCrowd();
  }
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

/** The pointer in world pixels. */
function worldPoint(e) {
  const box = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - box.left) / box.width) * W,
    y: ((e.clientY - box.top) / box.height) * H,
  };
}

const toggleMute = muteButton(document.getElementById('mute'));
stage.addEventListener('pointerdown', function (e) {
  if (game.screen !== 'play') return;
  const p = worldPoint(e);
  if (game.scene) {
    for (const choice of CHOICES)
      if (
        p.x >= choice.x &&
        p.x <= choice.x + choice.w &&
        p.y >= choice.y - 3 &&
        p.y <= choice.y + choice.h + 3
      )
        answer(choice.pick);
    return;
  }
  input.pointer = { x: p.x, startY: p.y, start: game.time, dash: false, id: e.pointerId };
  // a tap is a bow, if there's a bump to apologise for
  bow();
});
stage.addEventListener('pointermove', function (e) {
  if (!input.pointer || input.pointer.id !== e.pointerId) return;
  const p = worldPoint(e);
  input.pointer.x = p.x;
  // dragging up past the start point dashes, until the finger comes back down
  input.pointer.dash = p.y < input.pointer.startY - 14;
});
function release(e) {
  if (input.pointer && input.pointer.id === e.pointerId) input.pointer = null;
}
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

const KEYS = {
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
window.addEventListener('keydown', function (e) {
  if (game.scene) {
    // at the Chabad mobile: L or left lights, K or right keeps going
    if (e.key === 'l' || e.key === 'L' || e.key === 'ArrowLeft') answer('light');
    else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowRight') answer('pass');
    e.preventDefault();
    return;
  }
  const held = KEYS[e.key];
  if (held) {
    e.preventDefault();
    input[held] = true;
  } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'b' || e.key === 'B') {
    e.preventDefault();
    if (e.repeat) return;
    if (game.screen === 'title' || (game.screen === 'over' && game.overDelay <= 0)) {
      if (e.key !== 'b' && e.key !== 'B') startGame();
    } else bow();
  } else if (e.key === 'm' || e.key === 'M') toggleMute();
});
window.addEventListener('keyup', function (e) {
  const held = KEYS[e.key];
  if (held) input[held] = false;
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

game.spawnD = 70;
fillCrowd();
updateHud();
startLoop(update, draw);
