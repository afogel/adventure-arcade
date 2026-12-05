// shibuya-scramble: game code. Built into one inline script by tools/build-games.mjs.
import { HER_IMG, HIM_IMG } from './assets.js';

var W = 160,
  H = 240,
  SC = 4,
  SHOTS = 6;
var LY = [201, 190, 179, 168, 158],
  FY = [137, 126, 115]; // feet lines of the crowd: five lanes she must cross, three behind the photo spot
var SX = 34,
  SY = 214,
  CX = 80,
  CY = 148,
  FW = 40,
  FH = 48,
  AIMY = CY - 19,
  AMP = 50;
var cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(SC, 0, 0, SC, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x; she draws at half size and the crowd at 3/4, still on whole device pixels
var stage = document.getElementById('stage'),
  elScore = document.getElementById('score');
var elTitle = document.getElementById('title'),
  elOver = document.getElementById('over');
var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;
function px(c, x, y, w, h) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w || 1, h || 1);
}
function pick(a) {
  return a[Math.floor(Math.random() * a.length)];
}

/* ---------- sprites ---------- */
function sprite(rows, pal) {
  var c = document.createElement('canvas');
  c.width = rows[0].length;
  c.height = rows.length;
  var x = c.getContext('2d');
  for (var r = 0; r < rows.length; r++)
    for (var i = 0; i < rows[r].length; i++) {
      var ch = rows[r][i];
      if (ch === '.' || !pal[ch]) continue;
      x.fillStyle = pal[ch];
      x.fillRect(i, r, 1, 1);
    }
  return c;
}
/* a cameo on the big screen: the salmon nigiri from Kaiten Chomp */
var NIGIRI = sprite(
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
var HEART = sprite(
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
function img(src) {
  var i = new Image();
  i.src = src;
  return i;
}
/* her: 26x38 frames = facing us, mid-step, walking away, cheering;  him: 27x36 frames = watching, thrilled.
   Both sheets are stored at 4x (the canvas's real resolution) and built by tools/build_shibuya_scramble.py from art/sheets/ */
var herImg = img(HER_IMG),
  himImg = img(HIM_IMG);
/* the crowd: little walkers, two frames each */
var HAIRS = [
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
  ],
  SKINS = ['#ffdcc0', '#f5c8a0', '#e8b890'];
var COATS = [
    '#3a4a8a',
    '#8a3a4a',
    '#2f6a5a',
    '#5a5a6a',
    '#c79a20',
    '#d9d9e8',
    '#7a4a8a',
    '#1e2b34',
    '#b85a2a',
  ],
  PANTS = ['#1b1530', '#2b2a4a', '#3a3a4a', '#4a3a2a'];
/* Walkers are built from big blocks (the old 14x28 grid, tripled to the canvas's real pixels),
   then get fine detail and an ink outline so they sit alongside the hand-drawn leads. */
function tone(hex, k) {
  var n = parseInt(hex.slice(1), 16),
    c = [n >> 16, (n >> 8) & 255, n & 255].map(function (v) {
      return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
    });
  return 'rgb(' + c.join(',') + ')';
}
function inkEdges(x, x0, w, h) {
  var im = x.getImageData(x0, 0, w, h),
    d = im.data,
    solid = new Uint8Array(w * h),
    i,
    px2,
    py;
  for (i = 0; i < w * h; i++) solid[i] = d[i * 4 + 3] > 0 ? 1 : 0;
  for (py = 0; py < h; py++)
    for (px2 = 0; px2 < w; px2++) {
      i = py * w + px2;
      if (solid[i]) continue;
      if (
        (px2 > 0 && solid[i - 1]) ||
        (px2 < w - 1 && solid[i + 1]) ||
        (py > 0 && solid[i - w]) ||
        (py < h - 1 && solid[i + w])
      ) {
        d[i * 4] = 26;
        d[i * 4 + 1] = 16;
        d[i * 4 + 2] = 32;
        d[i * 4 + 3] = 255;
      }
    }
  x.putImageData(im, x0, 0);
}
function makePed(role) {
  var suit = role === 1,
    anime = role === 2;
  var S = 3,
    FWD = 14 * S,
    c = document.createElement('canvas');
  c.width = FWD * 2;
  c.height = 28 * S;
  var x = c.getContext('2d');
  function r(col, a, b, w, h) {
    x.fillStyle = col;
    x.fillRect(a * S, b * S, w * S, h * S);
  } // blocks, in grid units
  function d(col, a, b, w, h) {
    x.fillStyle = col;
    x.fillRect(a, b, w || 1, h || 1);
  } // detail, in real pixels
  var hair = pick(HAIRS),
    coat = pick(COATS),
    pants = pick(PANTS),
    skin = pick(SKINS),
    kind = Math.floor(Math.random() * 7),
    t = Math.random() < 0.5 ? 0 : 2;
  // salarymen: dark suit, white shirt, tie, tidy dark hair, and often a briefcase or glasses
  var tie = pick(['#e23b4e', '#4aa3ff', '#c79a20', '#8fd14f', '#b05ad8']),
    tieD = tone(tie, -0.3),
    caseOn = suit && Math.random() < 0.6;
  if (suit) {
    var cloth = pick([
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
  var look = Math.floor(Math.random() * 5),
    iris = pick(['#4aa3ff', '#3aff7a', '#b05ad8', '#ff7a45', '#ff4a7a']),
    trim = pick(['#e23b4e', '#ffd84a', '#4aa3ff', '#fff6e6']);
  if (anime) {
    t = 2;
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
  var coatD,
    coatL,
    skinD = tone(skin, -0.14),
    hairL,
    pantsD;
  coatD = tone(coat, -0.28);
  coatL = tone(coat, 0.2);
  hairL = tone(hair, 0.28);
  pantsD = tone(pants, -0.3);
  for (var f = 0; f < 2; f++) {
    var o = f * 14,
      O = o * S,
      ty = t * S;
    // legs and shoes
    r(pants, o + 4, 20, 3, f ? 6 : 7);
    r(pants, o + 8, 20, 3, f ? 7 : 6);
    r('#0d0a1a', o + 4, f ? 26 : 27, 3, 1);
    r('#0d0a1a', o + 8, f ? 27 : 26, 3, 1);
    d(pantsD, O + 18, 60, 3, (f ? 6 : 7) * S);
    d(pantsD, O + 30, 60, 3, (f ? 7 : 6) * S);
    d('#6a6a80', O + 12, (f ? 26 : 27) * S + 2, 9, 1);
    d('#6a6a80', O + 24, (f ? 27 : 26) * S + 2, 9, 1);
    // coat, with a lit side, a shaded side, a collar and hands
    r(coat, o + 3, 11 + t, 9, 10 - t);
    r(coat, o + 2, 12 + t, 1, 6);
    r(coat, o + 12, 12 + t, 1, 6);
    d(coatD, O + 30, 33 + ty, 6, 30 - ty);
    d(coatL, O + 9, 33 + ty, 2, 30 - ty);
    d(coatD, O + 9, 61, 27, 2);
    d(coatD, O + 9, 36 + ty, 1, 18);
    d(coatD, O + 35, 36 + ty, 1, 18);
    d(coatD, O + 38, 36 + ty, 1, 18);
    d(coatL, O + 17, 33 + ty, 11, 2);
    d(tone(coat, 0.38), O + 20, 35 + ty, 5, 2);
    d(skin, O + 6, 51 + ty, 3, 3);
    d(skinD, O + 36, 51 + ty, 3, 3);
    if (kind === 0) for (var bt = 0; bt < 3; bt++) d(coatL, O + 22, 40 + ty + bt * 6, 2, 2); // buttons
    if (suit) {
      r('#fff6e6', o + 6, 11 + t, 3, 4);
      r(tie, o + 7, 12 + t, 1, 4);
      d(tieD, O + 23, 36 + ty, 1, 12);
      d(coatD, O + 17, 33 + ty, 2, 14);
      d(coatD, O + 28, 33 + ty, 2, 14);
    } // shirt, tie, lapels
    if (caseOn) {
      d('#3a2a1c', O + 33, 54 + ty, 9, 8);
      d('#5c4024', O + 33, 54 + ty, 9, 1);
      d('#c79a20', O + 37, 57 + ty, 1, 2);
      d('#1a1020', O + 36, 52 + ty, 3, 2);
    } // briefcase
    if (kind === 4) {
      r('#fff6e6', o + 3, 15 + t, 9, 1);
      d('#d9cdb8', O + 9, 47 + ty, 27, 1);
    }
    if (kind === 5) {
      r('#c79a20', o + 10, 15 + t, 3, 5);
      d('#8a6a10', O + 30, 45 + ty, 9, 2);
      d('#e8c040', O + 31, 48 + ty, 2, 10);
      d('#8a6a10', O + 33, 40 + ty, 1, 5);
    } // tote bag
    // head: rounded, shaded, with a proper little face
    r(skin, o + 3, 3 + t, 9, 8);
    d(skinD, O + 31, 15 + ty, 5, 18);
    d(skinD, O + 9, 31 + ty, 27, 2);
    x.clearRect(O + 9, 31 + ty, 2, 2);
    x.clearRect(O + 34, 31 + ty, 2, 2);
    r(hair, o + 2, 1 + t, 11, 4);
    r(hair, o + 2, 5 + t, 1, 4);
    r(hair, o + 12, 5 + t, 1, 4);
    d(hair, O + 11, 15 + ty, 4, 2);
    d(hair, O + 18, 15 + ty, 5, 3);
    d(hair, O + 27, 15 + ty, 5, 2); // fringe
    d(hairL, O + 12, 5 + ty, 14, 2);
    d(hairL, O + 10, 8 + ty, 3, 2);
    x.clearRect(O + 6, 3 + ty, 2, 2);
    x.clearRect(O + 37, 3 + ty, 2, 2);
    d('#1a1020', O + 15, 21 + ty, 3, 5);
    d('#1a1020', O + 27, 21 + ty, 3, 5);
    d('#fff6e6', O + 15, 21 + ty, 1, 2);
    d('#fff6e6', O + 27, 21 + ty, 1, 2);
    d('rgba(255,110,130,.5)', O + 11, 27 + ty, 4, 2);
    d('rgba(255,110,130,.5)', O + 30, 27 + ty, 4, 2);
    if (kind !== 3) d('#8a4a44', O + 20, 29 + ty, 5, 1);
    if (kind === 2) {
      r(coat, o + 2, t, 11, 3);
      r(coat, o + 1, 3 + t, 13, 1);
      d(coatL, O + 9, 1 + ty, 20, 2);
      d(coatD, O + 3, 11 + ty, 39, 1);
    } // cap
    if (kind === 3) {
      r('#f4f4ff', o + 4, 9 + t, 7, 2);
      d('#c8c8dc', O + 12, 32 + ty, 21, 1);
      d('#c8c8dc', O + 9, 28 + ty, 3, 1);
      d('#c8c8dc', O + 33, 28 + ty, 3, 1);
    } // face mask
    if (kind === 6) {
      d('#1a1020', O + 12, 20 + ty, 9, 1);
      d('#1a1020', O + 24, 20 + ty, 9, 1);
      d('#1a1020', O + 21, 21 + ty, 3, 1);
    } // glasses
    if (anime) {
      d(iris, O + 15, 23 + ty, 3, 3);
      d(iris, O + 27, 23 + ty, 3, 3);
      d('#fff6e6', O + 15, 21 + ty, 2, 2);
      d('#fff6e6', O + 27, 21 + ty, 2, 2); // big shiny eyes
      if (look === 0 || look === 3) {
        d(hair, O + 8, 5, 5, 5);
        d(hair, O + 14, 1, 6, 9);
        d(hair, O + 22, 3, 6, 7);
        d(hair, O + 30, 0, 5, 10);
        d(hairL, O + 15, 2, 2, 5);
        d(hairL, O + 31, 1, 2, 5);
      } // gravity-defying spikes
      if (look === 0) {
        d(trim, O + 9, 33 + ty, 27, 4);
        d(tone(trim, -0.25), O + 9, 36 + ty, 27, 1);
        d(trim, O + 33, 37 + ty, 4, 11 + f * 2);
        d('#fff6e6', O + 11, 13 + ty, 22, 2);
      } // hero: scarf and headband
      if (look === 1) {
        d(hair, O + 2, 16 + ty, 6, 24);
        d(hair, O + 34, 16 + ty, 6, 24);
        d(hairL, O + 3, 18 + ty, 2, 18);
        d(trim, O + 3, 14 + ty, 5, 3);
        d(trim, O + 34, 14 + ty, 5, 3);
        d('#23335a', O + 12, 33 + ty, 18, 4);
        d('#fff6e6', O + 13, 36 + ty, 16, 1);
        d('#e23b4e', O + 19, 37 + ty, 4, 6);
      } // twin tails, sailor collar
      if (look === 2) {
        d(hair, O + 8, 2, 6, 7);
        d(hair, O + 28, 2, 6, 7);
        d('#ff9ab8', O + 10, 4, 2, 4);
        d('#ff9ab8', O + 30, 4, 2, 4);
        d(coatL, O + 9, 33 + ty, 27, 3);
        d(hair, O + 38, 48 + ty, 3, 12);
        d(hair, O + 36, 58 + ty, 3, 3);
      } // cat ears, hood and tail
      if (look === 3) {
        d('#5c4024', O + 36, 22, 3, 10);
        d('#c79a20', O + 34, 32, 7, 2);
        d('#c8ccd8', O + 3, 60, 3, 14);
        d(trim, O + 9, 33 + ty, 27, 3);
        d(coatD, O + 6, 36 + ty, 3, 34 - ty);
        d(coatD, O + 36, 36 + ty, 3, 34 - ty);
      } // swordsman: hilt, blade tip, cloak
      if (look === 4) {
        d('#ff4a7a', O + 10, 3, 9, 6);
        d('#ff4a7a', O + 25, 3, 9, 6);
        d('#e23b4e', O + 18, 4, 8, 5);
        d('#ffd84a', O + 38, 40 + ty, 2, 14);
        d('#ffd84a', O + 36, 36 + ty, 6, 5);
        d('#fff6e6', O + 38, 37 + ty, 2, 3);
        d('#fff6e6', O + 9, 58, 27, 3);
      } // magical girl: bow, star wand, frills
    }
    inkEdges(x, O, FWD, 28 * S);
  }
  return c;
}
var PEDS = [];
for (var pi = 0; pi < 28; pi++) PEDS.push(makePed(pi % 7 < 3 ? 1 : pi % 7 < 5 ? 2 : 0)); // mostly salarymen and cosplayers
function makeCar(col, top) {
  var c = document.createElement('canvas');
  c.width = 40;
  c.height = 19;
  var x = c.getContext('2d');
  function r(cc, a, b, w, h) {
    x.fillStyle = cc;
    x.fillRect(a, b, w, h);
  }
  r('#ffd84a', 17, 0, 5, 2);
  r(top, 8, 2, 22, 6);
  r('#9fd8ff', 10, 3, 8, 4);
  r('#9fd8ff', 20, 3, 8, 4);
  r(col, 0, 7, 40, 8);
  r(top, 0, 12, 40, 1);
  r('#fff8c0', 38, 9, 2, 3);
  r('#e23b4e', 0, 9, 1, 3);
  r('#0d0a1a', 5, 13, 8, 6);
  r('#0d0a1a', 27, 13, 8, 6);
  r('#8a8aa0', 8, 15, 2, 2);
  r('#8a8aa0', 30, 15, 2, 2);
  return c;
}
var CARS = [
  makeCar('#ffd84a', '#c79a20'),
  makeCar('#2f8f4a', '#1e5a30'),
  makeCar('#23233a', '#3a3a5a'),
];

/* ---------- audio ---------- */
var ac = null,
  muted = false;
function initAudio() {
  if (ac) return;
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
  } catch (e) {
    ac = null;
  }
}
function beep(f, d, type, v, slide, delay) {
  if (!ac || muted) return;
  try {
    var t = ac.currentTime + (delay || 0),
      o = ac.createOscillator(),
      g = ac.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + d);
    g.gain.setValueAtTime(v || 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + d + 0.03);
  } catch (e) {}
}
var sfx = {
  step: function (i) {
    beep(420 + i * 50, 0.05, 'triangle', 0.06, 120);
  },
  bump: function () {
    beep(160, 0.18, 'sawtooth', 0.08, -80);
    beep(110, 0.2, 'square', 0.05, -40, 0.04);
  },
  shutter: function () {
    beep(2400, 0.02, 'square', 0.06);
    beep(300, 0.05, 'sawtooth', 0.07, -200, 0.03);
    beep(1800, 0.02, 'square', 0.05, 0, 0.11);
  },
  perfect: function () {
    [784, 988, 1175, 1568, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.08, 'square', 0.06, 0, 0.18 + i * 0.055);
    });
  },
  good: function () {
    [660, 880, 1100].forEach(function (f, i) {
      beep(f, 0.09, 'square', 0.06, 0, 0.18 + i * 0.07);
    });
  },
  meh: function () {
    beep(300, 0.12, 'square', 0.05, -60, 0.18);
    beep(220, 0.16, 'square', 0.05, -60, 0.3);
  },
  honk: function () {
    beep(330, 0.28, 'sawtooth', 0.08);
    beep(415, 0.28, 'sawtooth', 0.06);
    beep(330, 0.3, 'sawtooth', 0.08, 0, 0.36);
    beep(415, 0.3, 'sawtooth', 0.06, 0, 0.36);
  },
  tick: function () {
    beep(1200, 0.04, 'square', 0.04);
  },
  nope: function () {
    beep(110, 0.08, 'square', 0.05);
  },
  over: function () {
    [523, 659, 784, 1047].forEach(function (f, i) {
      beep(f, 0.2, 'square', 0.07, 0, i * 0.16);
    });
  },
};
var SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
var TUNE = [
  5, -1, 4, 5, 7, -1, 5, 4, 3, -1, 3, 4, 5, 3, 1, -1, 2, -1, 3, 4, 6, -1, 5, 4, 3, 4, 5, 3, 2, -1,
  0, -1,
];
var step = 0,
  stepT = 0;
function music(dt, d) {
  stepT -= dt;
  if (stepT > 0) return;
  stepT += Math.max(0.1, 0.19 - 0.012 * d);
  var n = TUNE[step % TUNE.length];
  if (n >= 0) beep(SCALE[n], 0.13, 'triangle', 0.045);
  if (step % 4 === 0) beep(step % 16 < 8 ? 110 : step % 32 < 24 ? 82.4 : 98, 0.16, 'square', 0.035);
  if (step % 4 === 2) beep(3000, 0.015, 'square', 0.012);
  step++;
}

/* ---------- state ---------- */
var state = 'title',
  phase = 'cross',
  T = 0,
  score = 0,
  best = 0,
  round = 0,
  timeLeft = 12,
  lightTime = 12,
  lastSec = 0;
var idx = 0,
  herX = SX,
  herY = SY,
  mv = null,
  buffered = false,
  stunT = 0,
  invT = 0,
  aimT = 0,
  fx = CX,
  fy = AIMY,
  res = null,
  needCap = false,
  redT = 0,
  overT = 0;
var photos = [],
  flashT = 0,
  shakeT = 0,
  pops = [],
  parts = [],
  cars = [],
  near = [],
  far = [];
try {
  best = +localStorage.getItem('shibuyascramble.best') || 0;
} catch (e) {}
// difficulty levels: harder play, bigger multiplier on the final score
var LEVELS = [
  { n: 'STROLL', m: 1, c: 1, g: 1, l: 0, a: 1 },
  { n: 'RUSH HOUR', m: 1.5, c: 1.22, g: 0.84, l: 2, a: 1.25 },
  { n: 'MATSURI', m: 2, c: 1.45, g: 0.7, l: 4, a: 1.55 },
]; // c crowd speed, g gaps, l seconds off the light, a viewfinder speed
var LV = LEVELS[0];
function setLevel(i) {
  LV = LEVELS[i] || LEVELS[0];
}
function P(i) {
  return i <= 0 ? [SX, SY] : i >= 6 ? [CX, CY] : [SX + ((CX - SX) * i) / 6, LY[i - 1]];
}
function moveTo(p, d) {
  mv = { x0: herX, y0: herY, x1: p[0], y1: p[1], t: 0, d: d };
}
function moving() {
  return mv && mv.t < mv.d;
}
function hud() {
  var s = String(score);
  while (s.length < 6) s = '0' + s;
  elScore.textContent = s;
}
function pop(x, y, txt, c, life) {
  pops.push({
    x: Math.max(4 + txt.length * 4, Math.min(W - 4 - txt.length * 4, x)),
    y: y,
    txt: txt,
    c: c,
    life: life || 0.9,
  });
}
function burst(x, y, cols, n, up) {
  for (var i = 0; i < n; i++)
    parts.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 70,
      vy: -Math.random() * (up || 60) - 10,
      life: 0.5 + Math.random() * 0.3,
      c: cols[i % cols.length],
    });
}
function hearts(x, y, n) {
  for (var i = 0; i < n; i++)
    parts.push({
      x: x + (Math.random() - 0.5) * 36,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 24,
      vy: -25 - Math.random() * 35,
      life: 0.9 + Math.random() * 0.5,
      c: i % 2 ? '#ff4a7a' : '#ff9ab8',
      h: 1,
    });
}

/* ---------- the crowd ---------- */
function gapFor(l) {
  return l.near
    ? (Math.max(34, 54 - 3 * round) + Math.random() * 44) * LV.g
    : 26 + Math.random() * 34;
}
function fillLanes() {
  var sp = [22, 17, 26, 15, 20],
    fs = [12, 16, 11],
    i,
    x;
  near = [];
  far = [];
  for (i = 0; i < 5; i++)
    near.push({ y: LY[i], dir: i % 2 ? -1 : 1, sp: sp[i], peds: [], gap: 0, near: 1 });
  for (i = 0; i < 3; i++) far.push({ y: FY[i], dir: i % 2 ? 1 : -1, sp: fs[i], peds: [], gap: 0 });
  near.concat(far).forEach(function (l) {
    for (x = -10 + Math.random() * 30; x < W + 10; x += gapFor(l))
      l.peds.push({ x: x, s: pick(PEDS), ph: Math.random() * 2 });
    l.gap = gapFor(l) * Math.random();
  });
}
function laneUpd(l, dt, mul, spawn) {
  var v = l.sp * mul * dt;
  for (var i = 0; i < l.peds.length; i++) l.peds[i].x += l.dir * v;
  l.peds = l.peds.filter(function (p) {
    return p.x > -12 && p.x < W + 12;
  });
  if (spawn) {
    l.gap -= v;
    if (l.gap <= 0) {
      l.peds.push({ x: l.dir > 0 ? -10 : W + 10, s: pick(PEDS), ph: Math.random() * 2 });
      l.gap = gapFor(l);
    }
  }
}

/* ---------- rounds ---------- */
function startGame() {
  initAudio();
  if (ac && ac.state === 'suspended') {
    try {
      ac.resume();
    } catch (e) {}
  }
  state = 'play';
  score = 0;
  round = 0;
  photos = [];
  pops = [];
  parts = [];
  cars = [];
  step = 0;
  stepT = 0;
  flashT = 0;
  res = null;
  herX = SX;
  herY = SY;
  mv = null;
  elTitle.hidden = true;
  elOver.hidden = true;
  fillLanes();
  startRound();
  hud();
}
function startRound() {
  phase = 'cross';
  idx = 0;
  buffered = false;
  stunT = 0;
  invT = 0;
  res = null;
  cars = [];
  lightTime = 14 - round - LV.l;
  timeLeft = lightTime;
  lastSec = 0;
  if (herX !== SX || herY !== SY) moveTo(P(0), 0.25);
  pop(W / 2, 120, 'SHOT ' + (round + 1) + '/' + SHOTS, '#fff6e6', 1.2);
}
function nextRound() {
  var wasRed = phase === 'red';
  round++;
  if (round >= SHOTS) {
    gameOver();
    return;
  }
  if (wasRed) fillLanes();
  startRound();
}
function redLight() {
  phase = 'red';
  redT = 2.8;
  idx = 0;
  buffered = false;
  photos.push({ c: null, pts: 0, grade: 'RED' });
  moveTo(P(0), 0.35);
  sfx.honk();
  if (!reduceMotion) shakeT = 0.3;
  pop(W / 2, 128, 'RED LIGHT!', '#ff4a5e', 1.6);
  pop(W / 2, 140, 'SHOT WASTED', '#ff7a8a', 1.6);
  cars = [
    { x: -380, y: 136, v: 320, s: CARS[0] },
    { x: -520, y: 150, v: 320, s: CARS[2] },
    { x: W + 420, y: 184, v: -320, s: CARS[1] },
    { x: W + 590, y: 198, v: -320, s: CARS[0] },
  ];
}
function gameOver() {
  state = 'over';
  overT = 0.5;
  sfx.over();
  var base = score;
  score = Math.round(score * LV.m);
  document.getElementById('mode').textContent =
    LV.n + ' x' + LV.m + (LV.m > 1 ? ' (' + base + ' x ' + LV.m + ')' : '');
  try {
    window.parent.postMessage({ type: 'arcade:score', score: score }, location.origin);
  } catch (e) {} // report to the arcade shell
  if (score > best) {
    best = score;
    try {
      localStorage.setItem('shibuyascramble.best', best);
    } catch (e) {}
  }
  document.getElementById('final').textContent = score;
  document.getElementById('rank').textContent =
    score < 500
      ? 'LOST TOURIST'
      : score < 1000
        ? 'SNAPSHOOTER'
        : score < 1500
          ? 'STREET PRO'
          : score < 2000
            ? 'COVER SHOT'
            : 'SCRAMBLE LEGEND';
  document.getElementById('best').textContent = best;
  // the developed roll: six polaroids
  var rc = document.getElementById('roll'),
    x = rc.getContext('2d');
  x.setTransform(2, 0, 0, 2, 0, 0);
  x.imageSmoothingEnabled = false;
  x.clearRect(0, 0, 232, 196);
  x.font = '8px "Press Start 2P",monospace';
  x.textAlign = 'center';
  for (var i = 0; i < SHOTS; i++) {
    var ph = photos[i],
      ox = 4 + (i % 3) * 76,
      oy = 4 + Math.floor(i / 3) * 96;
    x.fillStyle = '#000';
    x.fillRect(ox + 2, oy + 2, 72, 92);
    x.fillStyle = '#fff6e6';
    x.fillRect(ox, oy, 72, 92);
    x.fillStyle = '#1b1530';
    x.fillRect(ox + 6, oy + 6, 60, 72);
    if (ph && ph.c) x.drawImage(ph.c, ox + 6, oy + 6, 60, 72);
    else {
      x.fillStyle = '#e23b4e';
      x.fillText('RED', ox + 36, oy + 40);
      x.fillText('LIGHT', ox + 36, oy + 52);
    }
    x.fillStyle = ph && ph.grade === 'PERFECT!' ? '#e23b4e' : '#1b1530';
    x.fillText(ph ? String(ph.pts) : '-', ox + 37, oy + 89);
  }
}

/* ---------- input ---------- */
function stepOn() {
  idx++;
  moveTo(P(idx), 0.11);
  sfx.step(idx);
}
function tap() {
  if (state !== 'play') return;
  if (phase === 'cross') {
    if (stunT > 0) {
      sfx.nope();
      return;
    }
    if (moving()) {
      buffered = true;
      return;
    }
    if (idx < 6) stepOn();
  } else if (phase === 'aim') snap();
  else if (phase === 'result' && res && res.t > 0.7) nextRound();
}
function snap() {
  var off = Math.sqrt((fx - CX) * (fx - CX) + (fy - AIMY) * (fy - AIMY)),
    base = off <= 4 ? 300 : off <= 8 ? 200 : off <= 15 ? 100 : off <= 24 ? 40 : 0;
  var grade =
      off <= 4
        ? 'PERFECT!'
        : off <= 8
          ? 'GREAT!'
          : off <= 15
            ? 'NICE'
            : off <= 24
              ? 'CROPPED'
              : 'MISSED!',
    bomb = false,
    clean = true,
    pts = base;
  [near[3], near[4]].forEach(function (l) {
    l.peds.forEach(function (p) {
      if (Math.abs(p.x - CX) < 6) bomb = true;
      if (Math.abs(p.x - fx) < FW / 2 + 4) clean = false;
    });
  });
  if (base) {
    if (bomb) pts = Math.round(pts / 2);
    else if (clean) pts += 50;
    pts += Math.ceil(timeLeft) * 5;
  }
  score += pts;
  res = {
    fx: fx,
    fy: fy,
    grade: grade,
    pts: pts,
    bomb: bomb && base > 0,
    clean: clean && !bomb && base > 0,
    base: base,
    t: 0,
    c: null,
  };
  photos.push(res);
  needCap = true;
  phase = 'result';
  if (!reduceMotion) flashT = 0.3;
  sfx.shutter();
  if (base >= 300 && !bomb) {
    sfx.perfect();
    hearts(CX, CY - 24, 10);
  } else if (base >= 100 && !bomb) sfx.good();
  else sfx.meh();
  hud();
}

/* ---------- update ---------- */
function update(dt) {
  T += dt;
  var play = state === 'play',
    clearing = play && phase === 'red',
    mul = clearing ? 8 : play ? (1 + 0.06 * round) * LV.c : 1,
    i;
  near.forEach(function (l) {
    laneUpd(l, dt, mul, !clearing);
  });
  far.forEach(function (l) {
    laneUpd(l, dt, clearing ? 8 : 1, !clearing);
  });
  if (mv) {
    mv.t = Math.min(mv.d, mv.t + dt);
    var u = mv.t / mv.d;
    herX = mv.x0 + (mv.x1 - mv.x0) * u;
    herY = mv.y0 + (mv.y1 - mv.y0) * u;
    if (u >= 1) mv = null;
  }
  if (play) {
    music(dt, round);
    if (phase === 'cross' || phase === 'aim') {
      timeLeft -= dt;
      var sec = Math.ceil(timeLeft);
      if (sec !== lastSec) {
        lastSec = sec;
        if (sec <= 3 && sec > 0) sfx.tick();
      }
      if (timeLeft <= 0) {
        timeLeft = 0;
        redLight();
      }
    }
    if (phase === 'cross' && !moving()) {
      var hit = false;
      if (idx >= 1 && idx <= 5 && invT <= 0)
        near[idx - 1].peds.forEach(function (p) {
          if (Math.abs(p.x - herX) < 6.5) hit = true;
        });
      if (hit) {
        idx--;
        moveTo(P(idx), 0.15);
        stunT = 0.35;
        invT = 1.2;
        buffered = false;
        sfx.bump();
        if (!reduceMotion) shakeT = 0.15;
        pop(herX, herY - 42, 'SUMIMASEN!', '#ff7a8a');
        burst(herX, herY - 14, ['#fff', '#ffb0a0'], 6, 70);
      } else if (idx >= 6) {
        phase = 'aim';
        aimT = (0.75 * 4 * AMP) / ((48 + 8 * round) * LV.a);
        buffered = false;
        pop(CX, CY + 14, 'TAP TO SNAP!', '#ffd84a', 1.1);
      } else if (buffered && stunT <= 0) {
        buffered = false;
        stepOn();
      }
    }
    if (phase === 'aim') {
      aimT += dt;
      var q = ((aimT * ((48 + 8 * round) * LV.a)) / (4 * AMP)) % 1,
        tri = q < 0.25 ? 4 * q : q < 0.75 ? 2 - 4 * q : 4 * q - 4;
      fx = CX + AMP * tri;
      fy = AIMY + (round >= 4 ? Math.sin(aimT * 1.3) * (1.5 + 1.5 * (round - 3)) : 0);
    }
    if (phase === 'result' && res) {
      res.t += dt;
      if (res.t > 2.4) nextRound();
    } else if (phase === 'red') {
      redT -= dt;
      if (redT <= 0) nextRound();
    }
  }
  if (state === 'over' && overT > 0) {
    overT -= dt;
    if (overT <= 0) elOver.hidden = false;
  }
  for (i = 0; i < cars.length; i++) cars[i].x += cars[i].v * dt;
  stunT = Math.max(0, stunT - dt);
  invT = Math.max(0, invT - dt);
  flashT = Math.max(0, flashT - dt);
  shakeT = Math.max(0, shakeT - dt);
  for (i = 0; i < parts.length; i++) {
    var p = parts[i];
    p.vy += (p.h ? 20 : 260) * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  parts = parts.filter(function (p) {
    return p.life > 0;
  });
  for (i = 0; i < pops.length; i++) {
    pops[i].y -= 14 * dt;
    pops[i].life -= dt;
  }
  pops = pops.filter(function (p) {
    return p.life > 0;
  });
}

/* ---------- draw ---------- */
function tower(x, y, w, col) {
  px(col, x, y, w, 88 - y);
  for (var wy = y + 4; wy < 82; wy += 6)
    for (var wx = x + 3; wx < x + w - 3; wx += 5)
      px(
        (wx * 7 + wy * 13) % 5 < 2 ? '#ffd84a' : (wx * 3 + wy * 5) % 7 < 2 ? '#8fd8ff' : '#3a3160',
        wx,
        wy,
        2,
        3,
      );
}
function neon(x, y, h, c, n) {
  px(Math.floor(T * 3 + x) % 7 ? c : '#fff6e6', x, y, 7, h);
  for (var i = 0; i < n; i++) {
    px('#1b1530', x + 2, y + 3 + i * 7, 3, 2);
    px('#1b1530', x + 2 + (i % 2) * 2, y + 5 + i * 7, 2, 2);
  }
}
function signal(x, green) {
  px('#55556a', x + 4, 72, 2, 18);
  px('#0d0a1a', x, 60, 10, 13);
  px(green ? '#3a2030' : '#ff4a5e', x + 3, 62, 4, 4);
  px(
    green && (timeLeft > 3 || state !== 'play' || Math.floor(T * 6) % 2) ? '#3aff7a' : '#1e3a2a',
    x + 3,
    67,
    4,
    4,
  );
}
function drawBg() {
  var i,
    x,
    y,
    green = state !== 'play' || phase === 'cross' || phase === 'aim';
  px('#0d0a1a', 0, 0, W, 90);
  for (i = 0; i < 9; i++) px('#5a5a8a', (i * 47 + 13) % W, ((i * 29) % 24) + 2);
  tower(0, 36, 30, '#231b3e');
  tower(30, 26, 44, '#2c2350');
  tower(74, 40, 40, '#1f1836');
  tower(114, 28, 46, '#2a2148');
  // the round tower on the corner
  ['#6a6a84', '#9a9ab4', '#d0d0e2', '#f0f0fa', '#d0d0e2', '#9a9ab4', '#6a6a84'].forEach(
    function (c, k) {
      px(c, 127 + k * 3, 12, 3, 18);
    },
  );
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
  // the big screen: a sushi ad, a beating heart, colour bars
  px('#0d0a1a', 33, 30, 38, 26);
  var ad = Math.floor(T / 2.5) % 3;
  if (ad === 0) {
    px('#e23b4e', 34, 31, 36, 24);
    ctx.drawImage(NIGIRI, 36, 33 + (Math.floor(T * 3) % 2), 32, 20);
  } else if (ad === 1) {
    px('#1b1530', 34, 31, 36, 24);
    var hs = Math.floor(T * 4) % 2 ? 2 : 1;
    ctx.drawImage(HEART, 52 - 4.5 * hs, 43 - 4 * hs, 9 * hs, 8 * hs);
  } else
    for (i = 0; i < 6; i++)
      px(
        ['#ffd84a', '#4aa3ff', '#8fd14f', '#ff8fae', '#e23b4e', '#fff6e6'][
          (i + Math.floor(T * 4)) % 6
        ],
        34 + i * 6,
        31,
        6,
        24,
      );
  // a ticker on the right-hand tower
  px('#0d0a1a', 117, 33, 40, 12);
  ctx.save();
  ctx.beginPath();
  ctx.rect(118, 34, 38, 10);
  ctx.clip();
  ctx.font = '8px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd14f';
  ctx.fillText('WELCOME TO TOKYO', 156 - (Math.floor(T * 26) % 190), 43);
  ctx.restore();
  // the railway bridge, and the green-striped train that rumbles over it
  px('#3a3550', 0, 66, W, 2);
  px('#55556a', 0, 74, W, 3);
  for (x = 3; x < W; x += 14) px('#3a3550', x, 68, 2, 6);
  var tx = Math.floor((T * 70) % 900) - 260;
  if (tx < W) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 67, W, 7);
    ctx.clip();
    for (i = 0; i < 5; i++) {
      x = tx + i * 50;
      px('#c8ccd8', x, 67, 48, 7);
      px('#3fa34d', x, 71, 48, 1.5);
      px('#e8ecf4', x, 67, 48, 0.5);
      for (y = 0; y < 5; y++) px('#9fd8ff', x + 3 + y * 9, 68, 6, 2.5);
      px('#55556a', x + 48, 69, 2, 4);
    }
    ctx.restore();
  }
  neon(21, 42, 31, '#ff4a7a', 4);
  neon(78, 46, 24, '#3aff7a', 3);
  neon(104, 44, 31, '#4aa3ff', 4);
  neon(148, 50, 24, '#ffd84a', 3);
  px('#ffd84a', 84, 32, 24, 8);
  px('#e23b4e', 86, 34, 20, 4);
  px('#1e5a30', 51, 77, 58, 11);
  px('#2f8f4a', 52, 78, 56, 9);
  ctx.font = '8px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff6e6';
  ctx.fillText('SHIBUYA', 80, 87);
  px('#4a4560', 0, 88, W, 4);
  px('#8a8aa0', 0, 91, W, 1);
  signal(8, green);
  signal(142, green);
  // the scramble: zebra on all four sides and both diagonals
  px('#262633', 0, 92, W, 116);
  [
    [21, 'rgba(255,74,122,.07)'],
    [78, 'rgba(58,255,122,.05)'],
    [104, 'rgba(74,163,255,.07)'],
    [40, 'rgba(255,216,74,.05)'],
  ].forEach(function (r) {
    px(r[1], r[0], 92, 10, 116);
  });
  // worn asphalt: fine speckles at the canvas's real resolution
  for (i = 0; i < 170; i++)
    px(
      i % 3 ? '#2e2e3d' : '#1e1e29',
      ((i * 37) % W) + (i % 4) * 0.25,
      92 + ((i * 53) % 116) + (i % 2) * 0.5,
      0.5,
      0.25,
    );
  // long, bold zebra bars on all four sides, and the famous diagonal
  var z = '#cfcfe0',
    zd = '#9494ac',
    zl = '#eeeef8';
  function bar(bx, by, bw, bh) {
    px(z, bx, by, bw, bh);
    px(zl, bx, by, bw, 0.25);
    px(zd, bx, by + bh - 0.5, bw, 0.5);
    px(
      zd,
      bx + ((bx * 3 + by) % Math.max(2, bw - 2)),
      by + ((bx + by * 2) % Math.max(2, bh - 1)),
      Math.min(2, bw / 3),
      0.25,
    );
  }
  for (x = 22; x < 138; x += 8) {
    bar(x, 94, 5, 13);
    bar(x, 193, 5, 13);
  }
  for (y = 110; y < 190; y += 7) {
    bar(2, y, 15, 4);
    bar(143, y, 15, 4);
  }
  for (i = 0; i < 19; i++) {
    y = 186 - i * 4;
    x = 28 + i * 5.6;
    bar(Math.round(x) - 9, y, 18, 2.5);
  }
  // stop lines where the traffic waits
  px(z, 19, 108, 1.5, 83);
  px(z, 139.5, 108, 1.5, 83);
  px('#4a4560', 0, 208, W, 32);
  px('#8a8aa0', 0, 208, W, 1);
  px('#b4b4c8', 0, 208, W, 0.25);
  px('#2c2940', 0, 209, W, 0.5);
  px('#c79a20', 0, 212, W, 2);
  px('#e8c040', 0, 212, W, 0.5);
  for (x = 1; x < W; x += 3) px('#a07a10', x, 213, 1, 0.5); // tactile paving studs
  for (x = 4; x < W; x += 12) px('#3a3550', x, 216, 1, 24);
  px('#3a3550', 0, 226, W, 1);
  // the faithful dog, waiting outside the station as ever
  px('#2c2940', 2, 238, 16, 2);
  px('#8a8aa0', 4, 229, 12, 10);
  px('#b4b4c8', 4, 229, 12, 1);
  px('#6a6a84', 4, 238, 12, 1);
  px('#55556a', 6, 232, 8, 1);
  px('#55556a', 6, 234, 6, 1);
  var d = '#8a6238',
    dl = '#b88a52',
    dk = '#5c4024';
  px(dk, 6, 227, 8, 2);
  px(d, 6, 221, 6, 6);
  px(dl, 7, 222, 2, 4);
  px(d, 11, 223, 2, 4);
  px(d, 7, 215, 6, 6);
  px(dl, 8, 216, 3, 3);
  px(dk, 7, 214, 1, 2);
  px(dk, 12, 214, 1, 2);
  px(dl, 12, 218, 3, 2);
  px(dk, 14, 218, 1, 1);
  px('#0d0a1a', 10, 217, 1, 1);
  px(dk, 5, 222, 1, 3);
  px(dk, 5, 221, 1, 1);
  px('#e23b4e', 8, 220, 4, 1);
}
function drawPed(p, y) {
  ctx.drawImage(
    p.s,
    (Math.floor(T * 6 + p.ph) % 2) * 42,
    0,
    42,
    84,
    Math.round(p.x * 4) / 4 - 5.25,
    y - 21,
    10.5,
    21,
  );
}
function drawHer() {
  // she walks away from us into the crowd, then turns round for the photo
  var posing = state === 'play' && (phase === 'aim' || phase === 'result'),
    great = phase === 'result' && res && res.base >= 100 && !res.bomb;
  var f =
    stunT > 0
      ? 0
      : posing
        ? great
          ? 3
          : 0
        : state !== 'play'
          ? Math.floor(T * 2.5) % 2
            ? 1
            : 0
          : 2;
  var x = Math.round(herX * 2) / 2,
    y = Math.round(herY * 2) / 2,
    hop = moving() ? Math.floor(T * 14) % 2 : 0;
  if (!(herImg.complete && herImg.naturalWidth)) return;
  ctx.save();
  ctx.translate(x, y - hop);
  if (stunT > 0) ctx.rotate(Math.sin(T * 30) * 0.25); // bumped: she wobbles
  ctx.drawImage(herImg, f * 104, 0, 104, 160, -13, -38, 26, 40);
  ctx.restore();
  // dark clothes in a dark crowd: a little marker bobs over her head while she crosses
  if (state === 'play' && !posing) {
    var my = y - 44 - hop - (Math.floor(T * 4) % 2);
    px('#0d0a1a', x - 3, my - 1, 7, 3);
    px('#0d0a1a', x - 2, my + 2, 5, 1);
    px('#0d0a1a', x - 1, my + 3, 3, 1);
    px('#ffd84a', x - 2, my, 5, 1);
    px('#ffd84a', x - 1, my + 1, 3, 1);
    px('#ffd84a', x, my + 2, 1, 1);
  }
}
function drawHim() {
  var f = (stunT > 0 || (phase === 'result' && res && res.pts >= 200)) && state === 'play' ? 1 : 0,
    up = phase === 'aim' && state === 'play';
  if (himImg.complete && himImg.naturalWidth)
    ctx.drawImage(himImg, f * 136, 0, 136, 144, 125, 205 + (Math.floor(T * 2) % 2) * 0.5, 34, 36);
  var cy = up ? 221 : 228;
  px('#0d0a1a', 121, cy, 12, 8);
  px('#55556a', 122, cy + 1, 10, 6);
  px('#0d0a1a', 124, cy + 2, 5, 4);
  px('#9fd8ff', 125, cy + 3, 3, 2);
  px('#e23b4e', 130, cy + 1, 1, 1);
  px('#0d0a1a', 123, cy - 1, 3, 1);
}
function draw() {
  var i,
    p,
    play = state === 'play';
  ctx.save();
  if (shakeT > 0)
    ctx.translate(
      Math.round((Math.random() - 0.5) * 4) / 2,
      Math.round((Math.random() - 0.5) * 4) / 2,
    );
  drawBg();
  // the photo spot
  if (phase === 'cross' && idx < 6 && state !== 'over') {
    var c = Math.floor(T * 4) % 2 ? '#ffd84a' : '#c79a20';
    px(c, CX - 9, CY - 3, 4, 1);
    px(c, CX - 9, CY - 3, 1, 3);
    px(c, CX + 5, CY - 3, 4, 1);
    px(c, CX + 8, CY - 3, 1, 3);
    px(c, CX - 9, CY + 3, 4, 1);
    px(c, CX - 9, CY + 1, 1, 3);
    px(c, CX + 5, CY + 3, 4, 1);
    px(c, CX + 8, CY + 1, 1, 3);
  }
  // everyone, back to front
  var ents = [];
  near.concat(far).forEach(function (l) {
    l.peds.forEach(function (q) {
      ents.push([l.y, 0, q]);
    });
  });
  cars.forEach(function (q) {
    ents.push([q.y, 2, q]);
  });
  ents.sort(function (a, b) {
    return a[0] - b[0];
  });
  for (i = 0; i < ents.length; i++) {
    var e = ents[i];
    if (e[1] === 0) drawPed(e[2], e[0]);
    else {
      var q = e[2];
      if (q.v > 0) ctx.drawImage(q.s, Math.round(q.x), q.y - 19);
      else {
        ctx.save();
        ctx.translate(Math.round(q.x) + 40, q.y - 19);
        ctx.scale(-1, 1);
        ctx.drawImage(q.s, 0, 0);
        ctx.restore();
      }
    }
  }
  drawHer(); // the star is never hidden behind the crowd
  for (i = 0; i < parts.length; i++) {
    var k = parts[i],
      qx = Math.round(k.x),
      qy = Math.round(k.y);
    if (k.h) {
      px(k.c, qx, qy, 2, 1);
      px(k.c, qx + 3, qy, 2, 1);
      px(k.c, qx, qy + 1, 5, 2);
      px(k.c, qx + 1, qy + 3, 3, 1);
      px(k.c, qx + 2, qy + 4, 1, 1);
    } else px(k.c, qx, qy, 2, 2);
  }
  // develop the photo from what is on screen right now, before any overlay
  if (needCap && res) {
    needCap = false;
    var pc = document.createElement('canvas');
    pc.width = FW * SC;
    pc.height = FH * SC;
    var x = pc.getContext('2d');
    x.fillStyle = '#000';
    x.fillRect(0, 0, pc.width, pc.height);
    try {
      x.drawImage(
        cv,
        Math.round((res.fx - FW / 2) * SC),
        Math.round((res.fy - FH / 2) * SC),
        FW * SC,
        FH * SC,
        0,
        0,
        FW * SC,
        FH * SC,
      );
    } catch (err) {}
    res.c = pc;
  }
  drawHim();
  ctx.font = '8px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  // viewfinder
  if (play && phase === 'aim') {
    var vx = Math.round(fx - FW / 2),
      vy = Math.round(fy - FH / 2),
      sh = 'rgba(13,10,26,.45)',
      ok = Math.abs(fx - CX) <= 7 && Math.abs(fy - AIMY) <= 7,
      vc = ok ? '#ffd84a' : '#fff6e6';
    px(sh, 0, 24, W, vy - 24);
    px(sh, 0, vy + FH, W, H - vy - FH);
    px(sh, 0, vy, vx, FH);
    px(sh, vx + FW, vy, W - vx - FW, FH);
    px(vc, vx, vy, 8, 2);
    px(vc, vx, vy, 2, 8);
    px(vc, vx + FW - 8, vy, 8, 2);
    px(vc, vx + FW - 2, vy, 2, 8);
    px(vc, vx, vy + FH - 2, 8, 2);
    px(vc, vx, vy + FH - 8, 2, 8);
    px(vc, vx + FW - 8, vy + FH - 2, 8, 2);
    px(vc, vx + FW - 2, vy + FH - 8, 2, 8);
    px(vc, vx + FW / 2 - 2, vy + FH / 2, 5, 1);
    px(vc, vx + FW / 2, vy + FH / 2 - 2, 1, 5);
    if (Math.floor(T * 2) % 2) px('#e23b4e', vx + 4, vy + 4, 2, 2);
  }
  for (i = 0; i < pops.length; i++) {
    p = pops[i];
    ctx.fillStyle = '#000';
    ctx.fillText(p.txt, Math.round(p.x) + 1, Math.round(p.y) + 1);
    ctx.fillStyle = p.c;
    ctx.fillText(p.txt, Math.round(p.x), Math.round(p.y));
  }
  // the polaroid
  if (play && phase === 'result' && res && res.c) {
    var s = 1 - Math.min(1, res.t / 0.25),
      py = Math.round(52 + s * s * 190);
    px('rgba(13,10,26,.6)', 0, 24, W, H);
    px('#000', CX - 32, py + 2, 68, 92);
    px('#fff6e6', CX - 34, py, 68, 92);
    ctx.drawImage(res.c, CX - 30, py + 4, 60, 72);
    ctx.fillStyle = res.base >= 300 ? '#e23b4e' : '#1b1530';
    ctx.fillText(res.grade, CX + 1, py + 88);
    if (res.t > 0.3) {
      ctx.fillStyle = '#000';
      ctx.fillText('+' + res.pts, CX + 1, py + 107);
      ctx.fillStyle = '#ffd84a';
      ctx.fillText('+' + res.pts, CX, py + 106);
      var note = res.bomb ? 'PHOTOBOMB!' : res.clean ? 'CLEAN SHOT' : '',
        nc = res.bomb ? '#ff7a8a' : '#8fd14f';
      if (note) {
        ctx.fillStyle = '#000';
        ctx.fillText(note, CX + 1, py + 119);
        ctx.fillStyle = nc;
        ctx.fillText(note, CX, py + 118);
      }
    }
  }
  if (flashT > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + Math.min(1, flashT * 4).toFixed(2) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  // walk-signal timer and the film counter
  if (state !== 'title') {
    var red = phase === 'red' || phase === 'result',
      low = timeLeft < 3;
    px('#000', 53, 4, 64, 9);
    px('#fff6e6', 54, 5, 62, 7);
    px('#1b1530', 55, 6, 60, 5);
    px(
      red ? '#e23b4e' : low && Math.floor(T * 6) % 2 ? '#ff4a5e' : low ? '#ff7a45' : '#3aff7a',
      55,
      6,
      red && phase === 'red' ? 60 : Math.round((60 * timeLeft) / lightTime),
      5,
    );
    for (i = 0; i < SHOTS; i++) {
      var ph = photos[i];
      px('#000', 3 + i * 9, 14, 8, 7);
      px(
        !ph
          ? i === round && Math.floor(T * 3) % 2
            ? '#8a8aa0'
            : '#3a3550'
          : !ph.c && ph.grade === 'RED'
            ? '#e23b4e'
            : ph.base >= 300
              ? '#ffd84a'
              : ph.base >= 100
                ? '#8fd14f'
                : ph.base
                  ? '#4aa3ff'
                  : '#55556a',
        4 + i * 9,
        15,
        6,
        5,
      );
    }
  }
  ctx.restore();
}

/* ---------- loop + input ---------- */
var last = 0;
function frame(ts) {
  var dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
stage.addEventListener('pointerdown', function () {
  tap();
});
window.addEventListener('keydown', function (e) {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (e.repeat) return;
    if (state === 'title' || (state === 'over' && overT <= 0)) startGame();
    else tap();
  } else if (e.key === 'm' || e.key === 'M') toggleMute();
});
var elMute = document.getElementById('mute');
function toggleMute() {
  muted = !muted;
  elMute.textContent = muted ? 'OFF' : 'SND';
}
elMute.addEventListener('click', function (e) {
  e.stopPropagation();
  toggleMute();
  elMute.blur();
});
elMute.addEventListener('pointerdown', function (e) {
  e.stopPropagation();
});
Array.prototype.forEach.call(document.querySelectorAll('.lvl'), function (b) {
  b.addEventListener('click', function () {
    setLevel(+b.getAttribute('data-level'));
    startGame();
  });
});
document.getElementById('levels').addEventListener('click', function () {
  state = 'title';
  elOver.hidden = true;
  elTitle.hidden = false;
});
document.getElementById('again').addEventListener('click', startGame);
fillLanes();
hud();
requestAnimationFrame(frame);
