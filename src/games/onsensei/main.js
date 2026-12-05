// onsensei: game code. Built into one inline script by tools/build-games.mjs.
import {
  BG_IMG,
  WALK_IMG,
  HEAD_IMG,
  PORTRAIT_IMG,
  GUEST_IMG,
  PROP_IMG,
  CHEER_IMG,
} from './assets.js';

var W = 160,
  H = 240,
  SC = 4,
  SY = 172,
  LO = 38,
  HI = 62,
  PRUNY = 70,
  MAXSCORE = 200000,
  GOAL = 5,
  PAR = 240; // GOAL totonou cycles wins; each second under PAR is a speed bonus
var won = false; // LO..HI is the green ZEN band; it narrows a little as he gets harder to please
var cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(SC, 0, 0, SC, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x; sprites are stored at 4x so they keep their detail
var stage = document.getElementById('stage'),
  elScore = document.getElementById('score'),
  elSoak = document.getElementById('soak');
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
function rnd(a, b) {
  return a + Math.random() * (b - a);
}
function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function txt(s, x, y, c, size, align) {
  ctx.font = (size || 6) + 'px "Press Start 2P",monospace';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#000';
  ctx.fillText(s, x + 0.5, y + 0.5);
  ctx.fillStyle = c;
  ctx.fillText(s, x, y);
}

/* ---------- sprites ----------
   All sheets are stored at 4x (the canvas's real resolution) and built by tools/build_onsensei.py from art/sheets/.
   bg 160x172 scene;  walk 18x26: right, bucket, wave, back, front+towel;  head 16x14 (cut at the waterline):
   relaxed, towel, chilly, frozen, hot, overheated;  portrait 56x56: relaxed, towel, bucket, pruny, sake, chilly,
   cold, frozen, hot, overheated;  guest 12x12 heads;  prop 16x12: bucket, tray, sake, towel, ladle;  cheer 40x40 */
function img(src) {
  var i = new Image();
  i.src = src;
  return i;
}
function ok(i) {
  return i.complete && i.naturalWidth > 1;
} // the placeholders are 1x1, so they fall back to drawn shapes
var bgImg = img(BG_IMG),
  walkImg = img(WALK_IMG),
  headImg = img(HEAD_IMG),
  portraitImg = img(PORTRAIT_IMG),
  guestImg = img(GUEST_IMG),
  propImg = img(PROP_IMG),
  cheerImg = img(CHEER_IMG);

/* ---------- the onsen ----------
   x,y: where his head sits in the water (the waterline);  cx,cy,rx,ry: the water;  tx,ty: the (generous) tap area;
   rim: where he climbs in and out;  tgt/rate: the heat he is pulled toward and how fast;  prune per second;  f: points factor */
var PL = {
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
var POOLS = ['hot', 'warm', 'cold'],
  WP = [82, 100];
function inEll(x, y, cx, cy, rx, ry) {
  var a = (x - cx) / rx,
    b = (y - cy) / ry;
  return a * a + b * b <= 1;
}

/* water masks, one per pool, at the stored 4x resolution: read from the scene's own pixels when the art is there,
   plain ellipses otherwise. Tinted copies make the cold pool bluer and a surging pool glow. */
var masks = null,
  maskSrc = -1,
  tintCache = {};
function buildMasks() {
  masks = {};
  tintCache = {};
  maskSrc = bgImg.naturalWidth;
  var art = ok(bgImg),
    data = null,
    k,
    p,
    c,
    x;
  if (art) {
    try {
      var o = document.createElement('canvas');
      o.width = 640;
      o.height = 688;
      var ox = o.getContext('2d');
      ox.drawImage(bgImg, 0, 0, 640, 688);
      data = ox.getImageData(0, 0, 640, 688).data;
    } catch (e) {
      data = null;
    }
  }
  for (var n = 0; n < POOLS.length; n++) {
    k = POOLS[n];
    p = PL[k];
    c = document.createElement('canvas');
    c.width = 640;
    c.height = 688;
    x = c.getContext('2d');
    if (data) {
      var im = x.createImageData(640, 688),
        d = im.data,
        x0 = Math.max(0, Math.floor((p.cx - p.rx - 6) * 4)),
        x1 = Math.min(640, Math.ceil((p.cx + p.rx + 6) * 4)),
        y0 = Math.max(0, Math.floor((p.cy - p.ry - 6) * 4)),
        y1 = Math.min(688, Math.ceil((p.cy + p.ry + 6) * 4));
      for (var py = y0; py < y1; py++)
        for (var qx = x0; qx < x1; qx++) {
          if (!inEll(qx / 4, py / 4, p.cx, p.cy, p.rx + 6, p.ry + 6)) continue;
          var i = (py * 640 + qx) * 4,
            r = data[i],
            g = data[i + 1],
            b = data[i + 2];
          if (g > 150 && b > 140 && b - r > 8 && g - r > 12) {
            d[i] = d[i + 1] = d[i + 2] = 255;
            d[i + 3] = 255;
          }
        }
      x.putImageData(im, 0, 0);
    } else {
      x.fillStyle = '#fff';
      x.beginPath();
      x.ellipse(p.cx * 4, p.cy * 4, p.rx * 4, p.ry * 4, 0, 0, Math.PI * 2);
      x.fill();
    }
    masks[k] = c;
  }
  // the stone path stones around the waypoint, for when snow glazes them with ice
  c = document.createElement('canvas');
  c.width = 640;
  c.height = 688;
  x = c.getContext('2d');
  var im2 = x.createImageData(640, 688),
    d2 = im2.data,
    R = ICER + 3;
  for (var iy = Math.floor((WP[1] - R) * 4); iy < Math.ceil((WP[1] + R) * 4); iy++)
    for (var ix = Math.floor((WP[0] - R) * 4); ix < Math.ceil((WP[0] + R) * 4); ix++) {
      var dd = Math.hypot(ix / 4 - WP[0], (iy / 4 - WP[1]) * 1.2);
      if (dd > R) continue;
      var j = (iy * 640 + ix) * 4,
        stone = true;
      if (data) {
        var r2 = data[j],
          g2 = data[j + 1],
          b2 = data[j + 2];
        stone = g2 <= r2 + 6 && r2 > 64;
      }
      if (stone && (dd < R - 2 || (ix + iy) % 3)) {
        var e2 = data && data[j] + data[j + 1] > 260;
        d2[j] = e2 ? 236 : 186;
        d2[j + 1] = e2 ? 248 : 218;
        d2[j + 2] = 255;
        d2[j + 3] = 255;
      }
    }
  x.putImageData(im2, 0, 0);
  masks.ice = c;
}
function tinted(k, col) {
  var key = k + col;
  if (tintCache[key]) return tintCache[key];
  var c = document.createElement('canvas');
  c.width = 640;
  c.height = 688;
  var x = c.getContext('2d');
  x.drawImage(masks[k], 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = col;
  x.fillRect(0, 0, 640, 688);
  return (tintCache[key] = c);
}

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
var SCALE = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880];
var TUNE = [
  5, -1, 4, 3, -1, -1, 4, -1, 5, 7, -1, 5, 4, -1, 3, -1, 2, -1, 3, 4, -1, -1, 3, -1, 2, 1, -1, 0,
  -1, -1, -1, -1,
];
var mstep = 0,
  mT = 0;
function music(dt) {
  mT -= dt;
  if (mT > 0) return;
  mT += 0.3;
  var n = TUNE[mstep % TUNE.length];
  if (n >= 0) {
    beep(SCALE[n], 0.5, 'triangle', 0.035);
    beep(SCALE[n] * 2, 0.18, 'sine', 0.008);
  }
  if (mstep % 8 === 0) beep(mstep % 32 < 16 ? 73.4 : 110, 0.9, 'sine', 0.05);
  if (mstep % 8 === 4) beep(mstep % 32 < 16 ? 110 : 98, 0.6, 'sine', 0.03);
  mstep++;
}

/* ---------- state ---------- */
var state = 'title',
  T = 0,
  playT = 0,
  score = 0,
  best = 0,
  scoreF = 0;
var heat = 50,
  prune = 0,
  zen = 100,
  mult = 1,
  towels = 2,
  towelT = 0,
  lowArmed = true,
  totos = 0;
var at = 'warm',
  walk = null,
  cyc = 0,
  cycT = 0,
  ev = null,
  nx = null,
  lastType = '',
  guests = [],
  tray = null,
  trayCD = 14,
  sipT = 0,
  happyT = 0;
var banner = null,
  pops = [],
  steam = [],
  snow = [],
  parts = [],
  secT = 0,
  secPts = 0,
  warnT = 0,
  overT = 0,
  shakeT = 0,
  hintT = 0,
  tapHintT = 0;
try {
  best = +localStorage.getItem('onsensei.best') || 0;
} catch (e) {}
function hud() {
  var s = String(Math.floor(score));
  while (s.length < 6) s = '0' + s;
  elScore.textContent = s;
}
function clock(t) {
  var s = Math.floor(t * 10),
    m = Math.floor(s / 60);
  s %= 60;
  return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
}
function pop(x, y, t, c, life, size) {
  var sz = size || 6;
  pops.push({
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
  for (var i = 0; i < (reduceMotion ? 3 : n || 8); i++)
    parts.push({
      x: x + rnd(-5, 5),
      y: y,
      vx: rnd(-20, 20),
      vy: -rnd(15, 40),
      life: rnd(0.3, 0.55),
      c: i % 2 ? '#e8fbff' : '#9fd8ff',
    });
}
function sparkle(x, y, n) {
  for (var i = 0; i < (reduceMotion ? 4 : n); i++)
    parts.push({
      x: x,
      y: y,
      vx: rnd(-45, 45),
      vy: -rnd(20, 70),
      life: rnd(0.5, 0.9),
      c: pick(['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}
var NARROW = 3.5;
// difficulty levels: a head start on the difficulty ramp, and a bigger multiplier on the final score
var LEVELS = [
    { n: 'WARM', m: 1, d: 0 },
    { n: 'STEAMY', m: 1.5, d: 0.35 },
    { n: 'SCALDING', m: 2, d: 0.7 },
  ],
  LV = LEVELS[0];
function setLevel(i) {
  LV = LEVELS[i] || LEVELS[0];
  LVI = LEVELS.indexOf(LV);
}
function diff() {
  return Math.min(2.2, 1 + playT / 90 + LV.d);
}
function walking() {
  return !!walk;
}
function place() {
  return walk ? 'deck' : at;
} // walking counts as the deck for temperature
function glow() {
  return cyc === 2 && (walk || at === 'deck');
}
function crowded() {
  return !walk && ((ev && ev.type === 'bus' && ev.pool === at) || monkeyIn(at));
}

/* ---------- twists: a snow monkey, the bath attendant, cold milk, sakura and icy stones ----------
   every one of them shows itself IN the scene (a sprite, a speech bubble, a blinking target), so eyes can stay on the onsen.
   They scale with the level (LVI) and with the difficulty ramp. */
var LVI = 0;
var TW = {
  mkFirst: [45, 32, 24],
  mkRun: [6.5, 5, 4.2],
  attFirst: [60, 42, 32],
  attPen: [6, 10, 14],
  milkLife: [14, 11, 9],
  iceSlow: [0.65, 0.55, 0.5],
  slip: [0, 0.5, 0.8],
};
var mk = null,
  mkAt = 0,
  att = null,
  attAt = 0,
  milk = null,
  milkAt = 0,
  sak = null,
  sakAt = 0,
  iceA = 0,
  rinsed = false,
  rinseT = 0,
  rinseQ = false,
  milkQ = false,
  drinkT = 0,
  petals = [];
var BUCKET = [47, 75],
  MILKAT = [85, 75],
  TOWELS = [69, 45],
  MKIN = [168, 80],
  ATTDOOR = [44, 42],
  ATTAT = [29, 67],
  ICER = 12;
var MKSPOT = { hot: [124, 59], warm: [43, 103], cold: [142, 107] },
  MKVIA = {
    hot: [[136, 78]],
    warm: [[128, 82], WP, [62, 100]],
    cold: [[152, 90]],
    towel: [
      [128, 82],
      [96, 80],
      [88, 62],
    ],
  };
/* small procedural sprites: solid fills, and the dark ink outline is added all round automatically */
function mkSpr(rows, pal, open) {
  var h = rows.length,
    w = rows[0].length,
    c = document.createElement('canvas');
  c.width = (w + 2) * 4;
  c.height = (h + 2) * 4;
  var x = c.getContext('2d');
  function on(i, j) {
    return j >= 0 && j < h && i >= 0 && i < w && rows[j][i] !== '.';
  }
  for (var j = -1; j <= h; j++)
    for (var i = -1; i <= w; i++) {
      var col = null;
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
var MKP = { f: '#a8927c', F: '#6e5a4a', r: '#f0607a', R: '#b03048', k: '#1a1020', w: '#fff6e6' };
var ATP = {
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
var ATROWS = [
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
var MKBODY = [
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
var SPR = {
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
    MKP,
    true,
  ),
  mkA: mkSpr(MKBODY.concat(['.ff.....ff....', '.FF.....FF....']), MKP),
  mkB: mkSpr(MKBODY.concat(['..ff...ff.....', '..FF...FF.....']), MKP),
  att: mkSpr(ATROWS, ATP),
  attHappy: mkSpr(ATROWS.slice(0, 4).concat(['.hkksskkh.'], ATROWS.slice(5)), ATP),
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
function spr(c, x, y, flip) {
  // x: centre, y: the bottom row of the fill (feet / waterline)
  var w = c.width / 4,
    h = c.height / 4;
  x = Math.round(x * 4) / 4;
  y = Math.round(y * 4) / 4;
  if (flip) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(c, -w / 2, y - h + 2, w, h);
    ctx.restore();
  } else ctx.drawImage(c, x - w / 2, y - h + 2, w, h);
}
function plen(p) {
  var L = 0;
  for (var i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
  return L;
}
function follow(o, spd, dt) {
  var st = spd * dt;
  while (st > 0 && o.seg < o.pts.length - 1) {
    var b = o.pts[o.seg + 1],
      dx = b[0] - o.x,
      dy = b[1] - o.y,
      dl = Math.hypot(dx, dy);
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
function resetTwists() {
  mk = null;
  att = null;
  milk = null;
  sak = null;
  iceA = 0;
  rinsed = false;
  rinseT = 0;
  rinseQ = false;
  milkQ = false;
  drinkT = 0;
  petals = [];
  mkAt = TW.mkFirst[LVI];
  attAt = TW.attFirst[LVI];
  milkAt = rnd(26, 32);
  sakAt = rnd(38, 48);
}
function busy(k) {
  return ev && ev.type === 'bus' && ev.pool === k;
}
function monkeyIn(k) {
  return mk && mk.mode === 'sit' && mk.goal === k;
}

/* the snow monkey: sneaks in from the bamboo, either for his towels or for a hot bath in the pool he wants next */
function spawnMonkey() {
  var np = cyc === 0 ? 'hot' : cyc === 1 ? 'cold' : null,
    cand = POOLS.filter(function (k) {
      return k !== at && !busy(k) && !(walk && walk.dest === k);
    }),
    goal;
  if (towels > 0 && (Math.random() < 0.45 || !cand.length)) goal = 'towel';
  else if (cand.length) goal = cand.indexOf(np) >= 0 && Math.random() < 0.7 ? np : pick(cand);
  else {
    mkAt = playT + 6;
    return;
  }
  var pts = [MKIN.slice()].concat(MKVIA[goal], [
    goal === 'towel' ? [TOWELS[0] + 7, TOWELS[1] + 3] : MKSPOT[goal],
  ]);
  mk = {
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
    v: plen(pts) / (TW.mkRun[LVI] / Math.min(1.3, 1 + (diff() - 1) * 0.25)),
  };
  sfx.monkey();
  pop(146, 62, 'MONKEY!', '#ffb7c9', 1.4);
}
function monkeyLeave(v, mode) {
  var back = [[mk.x, mk.y]];
  for (var i = mk.seg; i >= 0; i--) back.push(mk.pts[i]);
  mk.pts = back;
  mk.seg = 0;
  mk.v = v;
  mk.mode = mode || 'run';
}
function updMonkey(dt) {
  if (!mk) {
    if (playT >= mkAt) {
      if (att) mkAt = playT + 5;
      else spawnMonkey();
    }
    return;
  }
  mk.t += dt;
  if (mk.mode === 'go') {
    if (follow(mk, mk.v, dt)) {
      if (mk.goal === 'towel') {
        if (towels > 0) {
          towels--;
          mk.hold = true;
          pop(TOWELS[0] + 8, TOWELS[1] + 12, 'TOWEL STOLEN!', '#ff7a8a', 1.4);
          sfx.drop();
        }
        monkeyLeave(22);
      } else if (busy(mk.goal))
        monkeyLeave(26); // the bus tour got there first
      else {
        mk.mode = 'sit';
        mk.sitT = 12;
        splash(mk.x, mk.y, 8);
        sfx.splash();
        pop(mk.x, mk.y - 18, 'MONKEY BATH!', '#ffb7c9', 1.4);
      }
    }
  } else if (mk.mode === 'sit') {
    mk.sitT -= dt;
    if (mk.sitT <= 0) {
      splash(mk.x, mk.y, 6);
      monkeyLeave(26);
    }
  } else if (follow(mk, mk.v, dt)) {
    mk = null;
    mkAt = playT + rnd(28, 40) / Math.sqrt(diff());
  }
}
function monkeyHit(x, y) {
  return (
    mk &&
    (mk.mode === 'go' || mk.mode === 'sit' || mk.hold) &&
    Math.hypot(x - mk.x, y - (mk.y - 4)) < 13
  );
}
function shoo() {
  if (mk.hold) {
    towels = Math.min(3, towels + 1);
    mk.hold = false;
    pop(mk.x, mk.y - 18, 'GOT IT BACK!', '#bfe8ff', 1.3);
    sfx.towel();
  } else {
    var p = 50 * mult;
    scoreF += p;
    pop(mk.x, mk.y - 18, 'SHOO! +' + p, '#ffd84a', 1.2);
    sfx.shoo();
  }
  if (mk.mode === 'sit') splash(mk.x, mk.y, 8);
  monkeyLeave(70, 'flee');
}

/* the bath attendant: comes out of the house and watches. While she watches, rinse at the bucket before every dip */
function updAtt(dt) {
  if (!att) {
    if (playT >= attAt) {
      if (mk && mk.mode !== 'flee' && mk.mode !== 'run') attAt = playT + 4;
      else {
        att = {
          pts: [ATTDOOR.slice(), ATTAT.slice()],
          seg: 0,
          x: ATTDOOR[0],
          y: ATTDOOR[1],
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
  att.bow = Math.max(0, att.bow - dt);
  att.mad = Math.max(0, att.mad - dt);
  if (att.mode === 'in') {
    att.a = Math.min(1, att.a + dt * 2);
    if (follow(att, 12, dt)) {
      att.mode = 'watch';
      att.end = playT + 14;
    }
  } else if (att.mode === 'watch') {
    if (playT >= att.end) {
      att.mode = 'out';
      att.pts = [[att.x, att.y], ATTDOOR.slice()];
      att.seg = 0;
    }
  } else if (follow(att, 12, dt)) {
    att.a -= dt * 2.5;
    if (att.a <= 0) {
      att = null;
      attAt = playT + rnd(40, 55) / Math.sqrt(diff());
    }
  }
}
function watching() {
  return att && att.mode === 'watch';
}
function bucketHit(x, y) {
  return Math.abs(x - BUCKET[0]) <= 9 && y >= BUCKET[1] - 14 && y <= BUCKET[1] + 4;
}
function startRinse() {
  rinseQ = false;
  rinseT = 0.9;
  rinsed = true;
  heat = Math.max(0, heat - 6);
  sfx.splash();
  splash(PL.deck.x, PL.deck.y - 22, 9);
  pop(PL.deck.x, PL.deck.y - 36, 'RINSED', '#bfe8ff', 1);
}
function useBucket() {
  if (state !== 'play' || rinseT > 0) return;
  if (!walk && at === 'deck') {
    startRinse();
    return;
  }
  goTo('deck');
  if (walk && walk.dest === 'deck') rinseQ = true; // walk up to the bucket first
}
function etiquette(k) {
  // he just got into pool k
  if (watching()) {
    if (rinsed) {
      var p = 100 * mult;
      scoreF += p;
      att.bow = 1.4;
      pop(PL[k].x, PL[k].y - 24, 'MANNERS +' + p, '#8fd14f', 1.4);
      sfx.pip();
    } else {
      zen = Math.max(4, zen - TW.attPen[LVI]);
      att.mad = 1.6;
      pop(PL[k].x, PL[k].y - 24, 'RINSE FIRST!', '#ff7a8a', 1.4);
      sfx.nope();
    }
  }
  rinsed = false;
}

/* a bottle of cold milk on the deck, the classic after-bath treat: cools a fever, calms, un-prunes */
function updMilk(dt) {
  if (!milk) {
    if (playT >= milkAt) {
      milk = { t: TW.milkLife[LVI], max: TW.milkLife[LVI] };
      sfx.news();
      pop(MILKAT[0], MILKAT[1] - 18, 'COLD MILK!', '#fff6e6', 1.4);
    }
    return;
  }
  milk.t -= dt;
  if (milk.t <= 0) {
    milk = null;
    milkQ = false;
    milkAt = playT + rnd(36, 48);
  }
}
function milkHit(x, y) {
  return milk && Math.abs(x - MILKAT[0]) <= 9 && y >= MILKAT[1] - 16 && y <= MILKAT[1] + 4;
}
function drinkMilk() {
  var p = 80 * mult;
  scoreF += p;
  zen = Math.min(100, zen + 30);
  prune = Math.max(0, prune - 30);
  heat += (50 - heat) * 0.5;
  drinkT = 1.6;
  milk = null;
  milkQ = false;
  milkAt = playT + rnd(36, 48);
  pop(PL.deck.x, PL.deck.y - 36, 'GULP! +' + p, '#fff6e6', 1.4);
  sfx.sake();
  sparkle(PL.deck.x, PL.deck.y - 24, 10);
}
function useMilk() {
  if (state !== 'play') return;
  if (!walk && at === 'deck') {
    drinkMilk();
    return;
  }
  goTo('deck');
  if (walk && walk.dest === 'deck') milkQ = true;
}

/* sakura: petals fall for a while, and every point he earns in the green counts double */
function updSak(dt) {
  if (!sak) {
    if (playT >= sakAt) {
      if (ev && ev.type === 'snow') sakAt = playT + 4;
      else {
        sak = { end: playT + 10 };
        sfx.chime();
        pop(80, 34, 'SAKURA! x2', '#ffb7c9', 1.8, 8);
      }
    }
  } else if (playT >= sak.end) {
    sak = null;
    sakAt = playT + rnd(50, 70);
  }
  if (sak && petals.length < (reduceMotion ? 10 : 36) && Math.random() < dt * 14)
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
  for (var i = 0; i < petals.length; i++) {
    var q = petals[i];
    q.x += (q.vx + Math.sin(T * 2 + q.s) * 6) * dt;
    q.y += q.vy * dt;
  }
  petals = petals.filter(function (q) {
    return q.y < SY && q.x < W + 4;
  });
}
function updTwists(dt) {
  updMonkey(dt);
  updAtt(dt);
  updMilk(dt);
  updSak(dt);
  // snow glazes the stone path with ice a couple of seconds in; it melts slowly afterwards
  var glaze = ev && ev.type === 'snow' && playT - (ev.end - ev.dur) > 2,
    was = iceA > 0.5;
  iceA = clamp(iceA + (glaze ? 0.6 : -0.3) * dt, 0, 1);
  if (!was && iceA > 0.5) pop(WP[0], WP[1] - 14, 'ICY PATH!', '#e8fbff', 1.6);
  rinseT = Math.max(0, rinseT - dt);
  drinkT = Math.max(0, drinkT - dt);
}
function onIce(x, y) {
  return iceA > 0.5 && Math.hypot(x - WP[0], (y - WP[1]) * 1.2) < ICER;
}

/* ---------- draw: the twists ---------- */
function drawIce() {
  if (iceA <= 0) return;
  ctx.globalAlpha = Math.min(1, iceA);
  ctx.globalAlpha = Math.min(1, iceA) * 0.8;
  ctx.drawImage(masks.ice, 0, 0, 640, 688, 0, 0, W, SY);
  ctx.globalAlpha = Math.min(1, iceA);
  var G = [
    [-7, -3],
    [-2, 4],
    [4, -5],
    [7, 2],
    [0, -1],
    [-5, 6],
    [3, 7],
  ];
  for (var i = 0; i < G.length; i++) {
    var tw = reduceMotion ? 1 : 0.5 + 0.5 * Math.sin(T * 3 + i * 1.7);
    ctx.globalAlpha = Math.min(1, iceA) * tw;
    px('#ffffff', WP[0] + G[i][0], WP[1] + G[i][1], 2, 0.5);
    px('#ffffff', WP[0] + G[i][0] + 0.5, WP[1] + G[i][1] - 0.5, 0.5, 1.5);
  }
  ctx.globalAlpha = 1;
}
function drawMonkey() {
  var f = mk.mode !== 'sit' && Math.floor(mk.t * 8) % 2,
    flip = mk.dx > 0;
  if (mk.mode === 'sit') {
    var bob = reduceMotion ? 0 : Math.round(Math.sin(T * 2) * 0.5 * 2) / 2;
    ripple(mk.x, mk.y, 7, false);
    spr(SPR.mkSit, mk.x, mk.y + bob);
    px('rgba(150,210,195,.6)', mk.x - 6, mk.y, 12, 1);
    ripple(mk.x, mk.y, 7, true);
    return;
  }
  ctx.fillStyle = 'rgba(20,30,20,.35)';
  ctx.beginPath();
  ctx.ellipse(mk.x, mk.y, 6, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  var hop = reduceMotion ? 0 : f * 0.5;
  spr(f ? SPR.mkB : SPR.mkA, mk.x, mk.y - hop, flip);
  if (mk.hold) {
    var tx = mk.x + (flip ? 6 : -6);
    px('#1a1020', tx - 3.5, mk.y - 6.5 - hop, 7, 4);
    px('#fff6e6', tx - 3, mk.y - 6 - hop, 6, 3);
    px('#7fc8ff', tx - 3, mk.y - 5 - hop, 6, 1);
  }
}
function drawAtt() {
  ctx.globalAlpha = clamp(att.a, 0, 1);
  ctx.fillStyle = 'rgba(20,30,20,.35)';
  ctx.beginPath();
  ctx.ellipse(att.x, att.y, 5, 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  var bow = att.bow > 0 ? 1 : 0;
  spr(att.bow > 0 ? SPR.attHappy : SPR.att, att.x, att.y + bow);
  ctx.globalAlpha = 1;
}
function drawBucket() {
  if (rinseT > 0) return; // he is using it
  if (ok(propImg)) ctx.drawImage(propImg, 0, 0, 64, 48, BUCKET[0] - 7, BUCKET[1] - 10, 14, 10.5);
  else spr(SPR.bucket, BUCKET[0], BUCKET[1]);
}
function drawTowels() {
  for (var i = 0; i < towels; i++) spr(SPR.towel, TOWELS[0], TOWELS[1] - i * 3);
}
function drawMilk() {
  spr(SPR.crate, MILKAT[0], MILKAT[1]);
  if (milk) {
    var k = milk.t < 3 && !reduceMotion && Math.floor(T * 6) % 2;
    if (!k) spr(SPR.milk, MILKAT[0], MILKAT[1] - 4);
  }
}
function bubble(x, y, w, txtS, col, iconFn) {
  // a speech bubble whose tail points down at (x,y)
  var bx = clamp(Math.round(x - w / 2), 1, W - w - 1),
    by = y - 13;
  px('#1a1020', bx - 1, by - 1, w + 2, 12);
  px('#fff6e6', bx, by, w, 10);
  px('#1a1020', x - 2, by + 10, 5, 2);
  px('#fff6e6', x - 1, by + 10, 3, 1.5);
  px('#1a1020', x - 0.5, by + 12, 2, 1);
  if (iconFn) iconFn(bx + 1, by + 1);
  ctx.font = '4px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = col;
  ctx.fillText(txtS, bx + (iconFn ? 10 : 2), by + 3);
}
function arrow(x, y, c) {
  var b = reduceMotion ? 0 : Math.floor(T * 4) % 2;
  px('#1a1020', x - 3, y - 6 + b, 7, 4);
  px('#1a1020', x - 2, y - 2 + b, 5, 2);
  px('#1a1020', x - 1, y + b, 3, 1);
  px(c, x - 2, y - 5 + b, 5, 2);
  px(c, x - 1, y - 3 + b, 3, 2);
  px(c, x - 0.5, y - 1 + b, 1, 1);
}
function drawTwistMarks() {
  if (state !== 'play') return;
  var blink = reduceMotion || Math.floor(T * 3) % 2;
  if (att && att.mode !== 'out') {
    var pail = function (x, y) {
      if (ok(propImg)) ctx.drawImage(propImg, 0, 0, 64, 48, x - 1, y - 1, 10, 7.5);
      else spr(SPR.bucket, x + 4, y + 6);
    };
    if (att.mad > 0) bubble(att.x, att.y - 22, 36, 'RINSE!', '#e03a3a', pail);
    else if (att.bow > 0) bubble(att.x, att.y - 22, 26, 'ARIGATO', '#2f7a3a');
    else
      bubble(
        att.x,
        att.y - 22,
        36,
        rinsed ? 'GOOD!' : 'RINSE!',
        rinsed ? '#2f7a3a' : '#3a4ea8',
        pail,
      );
    if (!rinsed && blink) arrow(BUCKET[0], BUCKET[1] - 12, '#7fc8ff');
  }
  if (mk && mk.mode === 'go') {
    var g =
      mk.goal === 'towel'
        ? [TOWELS[0], TOWELS[1] - towels * 3 - 2]
        : [MKSPOT[mk.goal][0], MKSPOT[mk.goal][1] - 4];
    if (blink) arrow(g[0], g[1], '#ff7a8a');
    if (mk.t < 1.6 || blink) txt('!', mk.x, mk.y - 18, '#ffd84a', 6, 'center');
  } else if (mk && mk.mode === 'sit' && blink) txt('TAP', mk.x, mk.y - 19, '#ffb7c9', 4, 'center');
  else if (mk && mk.hold && blink) txt('TAP', mk.x, mk.y - 15, '#bfe8ff', 4, 'center');
  if (milk) {
    px('#1a1020', MILKAT[0] - 6, MILKAT[1] + 2, 12, 2);
    px('#fff6e6', MILKAT[0] - 5.5, MILKAT[1] + 2.5, (11 * milk.t) / milk.max, 1); // how long it stays cold
    if (milk.t > milk.max - 2 || blink) {
      px('#ffffff', MILKAT[0] + 3, MILKAT[1] - 15, 1, 3);
      px('#ffffff', MILKAT[0] + 2, MILKAT[1] - 14, 3, 1);
    }
  }
  if (sak && !walk && at !== 'deck' && hint() === null && !reduceMotion && Math.random() < 0.25)
    parts.push({
      x: PL[at].x + rnd(-8, 8),
      y: PL[at].y - rnd(4, 14),
      vx: rnd(-8, 8),
      vy: -rnd(5, 15),
      life: 0.4,
      c: '#ff9ab8',
    });
}
function drawPetals() {
  if (sak) {
    var k = Math.min(1, (sak.end - playT) / 1.5);
    ctx.fillStyle = 'rgba(255,170,200,' + (0.1 * k).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, SY);
  }
  for (var i = 0; i < petals.length; i++) {
    var q = petals[i],
      x = Math.round(q.x * 2) / 2,
      y = Math.round(q.y * 2) / 2,
      fl = Math.sin(T * 4 + q.s) > 0;
    px('#c0406a', x - 0.5, y - 0.5, fl ? 3 : 2, 2);
    px(q.c, x, y, fl ? 2 : 1, 1);
  }
  if (sak && state === 'play') {
    // a blossom branch dips in from the top while it lasts, and he glows x2 while he's in the green
    var dip = Math.min(1, (playT - (sak.end - 10)) / 1, (sak.end - playT) / 1) * 8 - 8;
    ctx.fillStyle = '#4a2a20';
    ctx.fillRect(100, dip, 22, 1.5);
    ctx.fillRect(110, dip + 1, 1.5, 6);
    ctx.fillRect(118, dip + 1, 1.5, 4);
    var BL = [
      [100, 1],
      [105, 3],
      [111, 7],
      [116, 2],
      [119, 5],
      [123, 1],
      [108, 0],
    ];
    for (var j = 0; j < BL.length; j++) {
      var bx = BL[j][0],
        by = BL[j][1] + dip;
      px('#c0406a', bx - 1.5, by - 1.5, 4, 4);
      px('#ffb7c9', bx - 1, by - 1, 3, 3);
      px('#fff0f4', bx, by, 1, 1);
    }
    if (hint() === null) {
      var hx2 = walk ? walk.x : at === 'deck' ? PL.deck.x : PL[at].x,
        hy2 = walk ? walk.y - 30 : at === 'deck' ? PL.deck.y - 30 : PL[at].y - 20;
      if (reduceMotion || Math.floor(T * 2) % 2) txt('x2', hx2 - 12, hy2, '#ffb7c9', 6, 'center');
    }
  }
}
function twistEnts(ents) {
  ents.push([TOWELS[1], 9, drawTowels]);
  ents.push([BUCKET[1], 9, drawBucket]);
  ents.push([MILKAT[1], 9, drawMilk]);
  if (mk) ents.push([mk.y + (mk.mode === 'sit' ? 0.05 : 0), 9, drawMonkey]);
  if (att) ents.push([att.y, 9, drawAtt]);
}

/* the pull of each place right now, with the weather */
function params(k) {
  var p = PL[k],
    tgt = p.tgt,
    rate = p.rate,
    pr = p.prune;
  if (ev) {
    if (ev.type === 'snow') {
      if (k === 'deck') {
        tgt = 5;
        rate = 4;
      } else if (k === 'cold') rate = 10;
      else if (k === 'warm') tgt = 64;
    } else if (ev.type === 'sun') {
      tgt = Math.min(100, tgt + 14);
      if (k === 'cold') rate = 7;
      else if (k === 'warm') rate = 2.6;
    } else if (ev.type === 'surge' && ev.pool === k) {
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

/* ---------- the game ---------- */
function startGame() {
  initAudio();
  if (ac && ac.state === 'suspended') {
    try {
      ac.resume();
    } catch (e) {}
  }
  state = 'play';
  won = false;
  playT = 0;
  LO = 38;
  HI = 62;
  score = 0;
  scoreF = 0;
  heat = 50;
  prune = 0;
  zen = 100;
  mult = 1;
  towels = 2;
  towelT = 0;
  lowArmed = true;
  totos = 0;
  at = 'warm';
  walk = null;
  cyc = 0;
  cycT = 0;
  ev = null;
  lastType = '';
  guests = [];
  tray = null;
  trayCD = rnd(12, 18);
  sipT = 0;
  happyT = 0;
  banner = null;
  pops = [];
  parts = [];
  snow = [];
  secT = 0;
  secPts = 0;
  warnT = 0;
  overT = 0;
  mstep = 0;
  mT = 0;
  tapHintT = 5;
  nx = plan(16);
  resetTwists();
  elTitle.hidden = true;
  elOver.hidden = true;
  hud();
}
function plan(when) {
  var types = ['snow', 'sun', 'surge', 'bus'].filter(function (t) {
      return t !== lastType;
    }),
    t = pick(types);
  return { type: t, pool: pick(POOLS), at: when, dur: rnd(10, 14) };
}
var EVNAME = { snow: 'SNOW', sun: 'SUN', surge: 'SURGE', bus: 'BUS TOUR' };
function startEvent() {
  ev = nx;
  nx = null;
  ev.end = playT + ev.dur;
  lastType = ev.type;
  sfx.news();
  var p = PL[ev.pool];
  if (ev.type === 'bus') {
    var n = Math.random() < 0.5 ? 2 : 3;
    guests = [];
    for (var i = 0; i < n; i++) {
      guests.push({
        x: p.x + p.g[i][0],
        y: p.y + p.g[i][1],
        f: Math.floor(Math.random() * 6),
        ph: Math.random() * 6,
      });
      splash(p.x + p.g[i][0], p.y + p.g[i][1], 5);
    }
    pop(p.x, p.y - 26, 'BUS TOUR!', '#ffd84a', 1.6);
  } else if (ev.type === 'surge') pop(p.x, p.y - 26, 'SURGE!', '#ff7a45', 1.6);
  else
    pop(
      80,
      40,
      ev.type === 'snow' ? 'SNOW!' : 'SUNNY!',
      ev.type === 'snow' ? '#e8fbff' : '#ffd84a',
      1.6,
      8,
    );
}
function endEvent() {
  if (ev.type === 'bus')
    guests.forEach(function (g) {
      splash(g.x, g.y, 4);
    });
  guests = [];
  var d = diff(),
    gap = Math.max(9, rnd(14, 22) / Math.sqrt(d));
  nx = plan(playT + gap);
  ev = null;
}
function gameOver() {
  state = 'over';
  overT = won ? 2.4 : 1.1;
  if (!won) sfx.over();
  var base = Math.floor(scoreF),
    bonus = '';
  if (won) {
    // reaching totonou: a win bonus, plus more for doing it fast and staying calm
    var spd = Math.max(0, Math.round((PAR - playT) * 40)),
      calm = Math.round(zen * 20);
    base += 5000 + spd + calm;
    bonus = 'TOTONOU +5000<br>SPEED +' + spd + ' &middot; CALM +' + calm;
  }
  document.getElementById('bonus').innerHTML = bonus;
  document.getElementById('verdict').innerHTML = won ? 'TOTONOU!' : 'NOT<br>RELAXED!';
  score = Math.min(MAXSCORE, Math.round(base * LV.m));
  document.getElementById('mode').textContent =
    LV.n + ' x' + LV.m + (LV.m > 1 ? ' (' + base + ' x ' + LV.m + ')' : '');
  try {
    window.parent.postMessage({ type: 'arcade:score', score: score }, location.origin);
  } catch (e) {} // report to the arcade shell
  if (score > best) {
    best = score;
    try {
      localStorage.setItem('onsensei.best', best);
    } catch (e) {}
  }
  document.getElementById('final').textContent = score;
  document.getElementById('rank').textContent = won
    ? playT < 150
      ? 'TOTONOU MASTER'
      : 'ONSEN SENSEI'
    : totos >= 3
      ? 'ALMOST ZEN'
      : totos >= 1
        ? 'REGULAR'
        : score < 1000
          ? 'TOURIST'
          : 'SOAKER';
  document.getElementById('soaked').textContent = clock(playT);
  document.getElementById('toto').textContent = totos;
  document.getElementById('best').textContent = best;
  hud();
}

/* walking: out of the water at the rim, along the stone path, in at the next rim */
function goTo(k) {
  if (state !== 'play') return;
  if (walk ? walk.dest === k : at === k) return;
  if (k !== 'deck' && ev && ev.type === 'bus' && ev.pool === k) {
    pop(PL[k].x, PL[k].y - 20, 'FULL!', '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  if (k !== 'deck' && monkeyIn(k)) {
    pop(mk.x, mk.y - 30, 'SHOO IT FIRST', '#ffb7c9', 1.2);
    sfx.nope();
    return;
  }
  rinseQ = false;
  milkQ = false;
  rinseT = 0;
  var sx,
    sy,
    fresh = !walk;
  if (walk) {
    sx = walk.x;
    sy = walk.y;
  } else if (at === 'deck') {
    sx = PL.deck.x;
    sy = PL.deck.y;
  } else {
    sx = PL[at].rim[0];
    sy = PL[at].rim[1];
    splash(PL[at].x, PL[at].y, 6);
    sfx.out();
    if (tray && tray.pool === at) tray.lost = true;
  }
  var end = k === 'deck' ? [PL.deck.x, PL.deck.y] : PL[k].rim,
    pts = [[sx, sy]];
  if (!(sy < 92 && end[1] < 92) && Math.abs(sx - WP[0]) + Math.abs(sy - WP[1]) > 3) pts.push(WP);
  pts.push(end);
  var L = 0;
  for (var i = 1; i < pts.length; i++)
    L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  walk = {
    pts: pts,
    seg: 0,
    x: sx,
    y: sy,
    dest: k,
    spd: fresh ? Math.min(26, L / 1.2) : 26,
    t: walk ? walk.t : 0,
    dx: 1,
    dy: 0,
    pause: 0,
    slip: walk ? walk.slip : false,
  };
}
function arrive() {
  var k = walk.dest,
    rq = rinseQ && k === 'deck';
  walk = null;
  at = k;
  if (k !== 'deck') {
    splash(PL[k].x, PL[k].y, 10);
    sfx.splash();
    etiquette(k);
  } else {
    sfx.step();
    if (milkQ && milk) drinkMilk();
    if (rinseQ) startRinse();
  }
  milkQ = false;
  rinseQ = false;
  // the totonou order: HOT, then COLD, then REST. Going back to the same step is fine, anything else starts over.
  if (cyc === 1 && k !== 'cold' && k !== 'hot' && !rq)
    cyc = 0; // a quick rinse at the bucket on the way is allowed
  else if (cyc === 2 && k !== 'deck' && k !== 'cold') cyc = 0;
  cycT = 0;
}
function useTowel() {
  if (state !== 'play') return;
  if (walk || at === 'deck') {
    pop(PL.deck.x, PL.deck.y - 34, 'SOAK FIRST', '#bfe8ff', 1);
    sfx.nope();
    return;
  }
  if (towelT > 0) return;
  if (towels <= 0) {
    pop(PL[at].x, PL[at].y - 22, 'NO TOWELS', '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  towels--;
  towelT = 6;
  sfx.towel();
  pop(PL[at].x, PL[at].y - 22, 'AAAH...', '#bfe8ff', 1.2);
}
function totonou() {
  var pts = 200 * mult;
  scoreF += pts;
  totos++;
  banner = { t: 0, pts: pts, m: mult };
  mult = Math.min(5, mult + 1);
  towels = Math.min(3, towels + 1);
  cyc = 0;
  cycT = 0;
  happyT = 3;
  sfx.toto();
  sparkle(PL.deck.x, PL.deck.y - 20, 24);
  if (totos >= GOAL) {
    won = true;
    banner.win = true;
    gameOver();
  }
}

/* ---------- input ---------- */
function himHit(x, y) {
  if (walk || at === 'deck') return false;
  var p = PL[at];
  return Math.abs(x - p.x) <= 10 && y >= p.y - 17 && y <= p.y + 4;
}
function tap(x, y) {
  if (state !== 'play') return;
  if (tray && !tray.lost && !tray.got && Math.hypot(x - tray.x, y - (tray.y - 4)) < 11) {
    tray.got = true;
    var pts = 150 * mult;
    scoreF += pts;
    zen = Math.min(100, zen + 10);
    heat = Math.min(100, heat + 12);
    sipT = 2.2;
    pop(tray.x, tray.y - 16, '+' + pts + ' KANPAI!', '#ffd84a', 1.4);
    sfx.sake();
    sparkle(tray.x, tray.y - 6, 10);
    return;
  }
  if (y < SY) {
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
    for (var i = 0; i < POOLS.length; i++) {
      var p = PL[POOLS[i]];
      if (inEll(x, y, p.cx, p.cy, p.tx, p.ty)) {
        goTo(p.k);
        return;
      }
    }
    goTo('deck');
  } else if (x >= 60 && x <= 100 && y >= 221 && y <= 234) useTowel(); // the towel icons in the panel work too
}

/* ---------- update ---------- */
function spawnSteam(dt) {
  var hard = ev && ev.type === 'snow';
  for (var n = 0; n < POOLS.length; n++) {
    var k = POOLS[n],
      p = PL[k],
      rate = k === 'hot' ? 7 : k === 'warm' ? 2.2 : 0;
    if (hard) rate = rate * 2 + (k === 'cold' ? 1.2 : 0);
    if (ev && ev.type === 'surge' && ev.pool === k) rate += 9;
    if (ev && ev.type === 'sun') rate *= 0.7;
    if (reduceMotion) rate *= 0.4;
    if (Math.random() < rate * dt) {
      var a = Math.random() * Math.PI * 2,
        r = Math.sqrt(Math.random()) * 0.75;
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
function update(dt) {
  T += dt;
  var i,
    play = state === 'play';
  // the title screen keeps the onsen alive
  spawnSteam(dt);
  for (i = 0; i < steam.length; i++) {
    steam[i].life += dt;
    steam[i].y -= (reduceMotion ? 3 : 6) * dt;
  }
  steam = steam.filter(function (s) {
    return s.life < s.max;
  });
  if ((ev && ev.type === 'snow') || snow.length) {
    if (
      ev &&
      ev.type === 'snow' &&
      snow.length < (reduceMotion ? 18 : 55) &&
      Math.random() < dt * 30
    )
      snow.push({ x: rnd(0, W), y: -2, v: rnd(8, 16), s: Math.random() * 6 });
    for (i = 0; i < snow.length; i++) {
      snow[i].y += snow[i].v * dt;
      snow[i].x += Math.sin(T * 1.5 + snow[i].s) * 4 * dt;
    }
    snow = snow.filter(function (s) {
      return s.y < SY;
    });
  }
  if (walk) {
    var a = walk.pts[walk.seg],
      b = walk.pts[walk.seg + 1],
      dx = b[0] - walk.x,
      dy = b[1] - walk.y,
      dl = Math.hypot(dx, dy),
      st = walk.spd * dt;
    walk.t += dt;
    if (dl > 0.01) {
      walk.dx = dx / dl;
      walk.dy = dy / dl;
    }
    if (onIce(walk.x, walk.y)) {
      st *= TW.iceSlow[LVI];
      if (!walk.slip) {
        walk.slip = true;
        if (TW.slip[LVI] > 0) {
          walk.pause = TW.slip[LVI];
          pop(walk.x, walk.y - 34, 'SLIP!', '#e8fbff', 1);
          sfx.slip();
        }
      }
    }
    if (walk.pause > 0) {
      walk.pause -= dt;
      st = 0;
    }
    if (st <= 0) {
    } else if (dl <= st) {
      walk.x = b[0];
      walk.y = b[1];
      walk.seg++;
      if (walk.seg >= walk.pts.length - 1) arrive();
    } else {
      walk.x += (dx / dl) * st;
      walk.y += (dy / dl) * st;
    }
    if (
      walk &&
      Math.floor(walk.t * 8) !== Math.floor((walk.t - dt) * 8) &&
      Math.floor(walk.t * 8) % 2 === 0
    )
      sfx.step();
  }
  if (play) {
    playT += dt;
    music(dt);
    var d = diff(),
      k = place(),
      hk = 1 + (d - 1) * (k === 'hot' || k === 'cold' ? 0.5 : 0.9),
      pk = 0.75 + (d - 1) * 0.55,
      pp = params(k);
    var nar = Math.min(7, (d - 1) * NARROW + Math.max(0, playT - 108) / 100);
    LO = 38 + nar;
    HI = 62 - nar; // narrows to 42..58 by ~2 min, then creeps on
    // heat: pulled toward the place's target; a cold towel stops it rising
    var gap = pp.tgt - heat,
      stp = pp.rate * hk * dt;
    if (gap > 0 && towelT > 0) stp = 0;
    heat = clamp(heat + (gap > 0 ? Math.min(gap, stp) : -Math.min(-gap, stp)), 0, 100);
    prune = clamp(prune + (pp.pr > 0 ? pp.pr * pk : pp.pr) * dt, 0, 100);
    // after the cold plunge (the REST step of the cycle) being cool is bliss, not a chill: the afterglow
    var inBand = heat >= (glow() ? 20 : LO) && heat <= HI,
      pruny = prune >= PRUNY;
    if (inBand && !pruny) zen += 4 * dt;
    if (!inBand) zen -= (heat < 20 || heat > 80 ? 12 : 6) * pk * dt;
    if (pruny) zen -= 5 * pk * dt;
    zen = clamp(zen, 0, 100);
    if (zen < 25 && lowArmed) {
      lowArmed = false;
      if (mult > 1) {
        mult--;
        pop(80, 150, 'MULTIPLIER DOWN', '#ff7a8a', 1.4);
        sfx.drop();
      }
    }
    if (zen > 40) lowArmed = true;
    // points, totted up and shown once a second
    if (inBand && !pruny && !crowded()) {
      var gain = 10 * PL[k].f * mult * (sak ? 2 : 1) * dt;
      scoreF += gain;
      secPts += gain;
    }
    secT += dt;
    if (secT >= 1) {
      secT -= 1;
      var sp = Math.round(secPts);
      secPts = 0;
      if (sp > 0) {
        var hx = walk ? walk.x : PL[at].x,
          hy = walk ? walk.y - 22 : PL[at].y - 12;
        pop(hx + 14, hy, '+' + sp, sak ? '#ffb7c9' : mult > 1 ? '#ffd84a' : '#fff6e6', 0.9);
      }
    }
    score = Math.min(MAXSCORE, scoreF);
    hud();
    elSoak.textContent = 'SOAK ' + clock(playT);
    // the totonou cycle
    if (!walk) {
      if (cyc === 0 && at === 'hot') {
        cycT += dt;
        if (cycT >= 3) {
          cyc = 1;
          cycT = 0;
          sfx.pip();
          pop(PL.hot.x, PL.hot.y - 22, 'NOW COLD!', '#7fc8ff', 1.2);
        }
      } else if (cyc === 1 && at === 'cold') {
        cycT += dt;
        if (cycT >= 2) {
          cyc = 2;
          cycT = 0;
          sfx.pip();
          pop(PL.cold.x, PL.cold.y - 22, 'NOW REST!', '#ffd84a', 1.2);
        }
      } else if (cyc === 2 && at === 'deck') {
        cycT += dt;
        if (cycT >= 3) totonou();
      }
    }
    // the weather
    if (!ev && nx && playT >= nx.at) startEvent();
    if (ev && playT >= ev.end) endEvent();
    updTwists(dt);
    // a tray of sake drifts across his pool now and then
    if (!tray && !walk && at !== 'deck') {
      trayCD -= dt;
      if (trayCD <= 0) {
        var tp = PL[at],
          ty = tp.y + 5,
          half = tp.rx * Math.sqrt(Math.max(0.2, 1 - Math.pow((ty - tp.cy) / tp.ry, 2))),
          dir = Math.random() < 0.5 ? 1 : -1;
        tray = {
          pool: at,
          x: tp.cx - dir * (half - 2),
          x1: tp.cx + dir * (half - 2),
          y: ty,
          dir: dir,
          v: (2 * half - 4) / 6.5,
          a: 0,
        };
        trayCD = rnd(14, 22);
      }
    }
    if (tray) {
      tray.x += tray.dir * tray.v * dt;
      if (tray.got || tray.lost || (tray.x - tray.x1) * tray.dir > 0) tray.a += dt * 2.5;
      else tray.a = Math.min(1, tray.a + dt * 3);
      if ((tray.got || tray.lost || (tray.x - tray.x1) * tray.dir > 0) && tray.a >= 1.6)
        tray = null;
    }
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
  if (state === 'over' && overT > 0) {
    overT -= dt;
    if (overT <= 0) elOver.hidden = false;
  }
  if (banner) {
    banner.t += dt;
    if (banner.t > 2.4) banner = null;
  }
  for (i = 0; i < parts.length; i++) {
    var q = parts[i];
    q.vy += 120 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.life -= dt;
  }
  parts = parts.filter(function (q) {
    return q.life > 0;
  });
  updPetals(dt);
  for (i = 0; i < pops.length; i++) {
    pops[i].y -= 12 * dt;
    pops[i].life -= dt;
  }
  pops = pops.filter(function (q) {
    return q.life > 0;
  });
}

/* ---------- draw: the scene ---------- */
function ell(c, x, y, rx, ry) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}
function fallbackBg() {
  px('#4f7a3a', 0, 0, W, SY);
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
    var p = PL[k];
    ell('#4a4a52', p.cx, p.cy, p.rx + 4, p.ry + 4);
    ell('#90c6ae', p.cx, p.cy, p.rx, p.ry);
  });
}
function drawScene() {
  if (maskSrc !== bgImg.naturalWidth) buildMasks();
  if (ok(bgImg)) ctx.drawImage(bgImg, 0, 0, 640, 688, 0, 0, W, SY);
  else fallbackBg();
  ctx.drawImage(
    tinted('cold', ev && ev.type === 'snow' ? 'rgba(70,120,255,.45)' : 'rgba(60,110,255,.3)'),
    0,
    0,
    640,
    688,
    0,
    0,
    W,
    SY,
  );
  ctx.drawImage(tinted('hot', 'rgba(255,150,90,.14)'), 0, 0, 640, 688, 0, 0, W, SY);
  if (ev && ev.type === 'surge') {
    var sp = PL[ev.pool];
    ctx.globalAlpha = reduceMotion ? 0.8 : 0.6 + 0.4 * Math.sin(T * 5);
    ctx.drawImage(tinted(ev.pool, 'rgba(255,90,30,.42)'), 0, 0, 640, 688, 0, 0, W, SY);
    ctx.globalAlpha = 1;
    // the source bubbling up
    for (var bb = 0; bb < 6; bb++) {
      var bu = (T * 0.9 + bb * 0.37) % 1,
        bx = sp.cx + Math.sin(bb * 2.7) * sp.rx * 0.5,
        by = sp.cy + Math.cos(bb * 1.9) * sp.ry * 0.4 - bu * 3;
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
    for (var n = 0; n < POOLS.length; n++) {
      var p = PL[POOLS[n]];
      for (var j = 0; j < 4; j++) {
        var s = (T * 0.4 + j * 0.25 + n * 0.13) % 1,
          ax = p.cx + Math.sin(j * 2.1 + n) * p.rx * 0.6,
          ay = p.cy + Math.cos(j * 1.7 + n * 2) * p.ry * 0.55;
        ctx.globalAlpha = Math.sin(s * Math.PI) * 0.5;
        px('#f4ffff', Math.round(ax + s * 4), Math.round(ay), 3, 0.5);
      }
    }
  ctx.globalAlpha = 1;
  drawIce();
}
function drawSteam() {
  for (var i = 0; i < steam.length; i++) {
    var s = steam[i],
      u = s.life / s.max,
      a = Math.sin(u * Math.PI) * 0.75;
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    var x = s.x + Math.sin(s.life * 2.2 + s.s) * 1.6;
    ctx.fillRect(Math.round(x * 2) / 2, Math.round(s.y * 2) / 2, s.w, 1);
  }
}
function ripple(x, y, rx, front) {
  var ry = rx * 0.28,
    ph = reduceMotion ? 0 : (T * 0.8) % 1;
  ctx.lineWidth = 0.5;
  for (var r = 0; r < 2; r++) {
    var u = (ph + r * 0.5) % 1,
      rr = rx + u * 4;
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
function headFrame() {
  if (towelT > 0) return 1;
  return heat < 20 ? 3 : heat < LO && !glow() ? 2 : heat > 80 ? 5 : heat > HI ? 4 : 0;
}
var headTints = {};
function headTint(f, col) {
  var key = f + col;
  if (headTints[key]) return headTints[key];
  var c = document.createElement('canvas');
  c.width = 64;
  c.height = 56;
  var x = c.getContext('2d');
  x.drawImage(headImg, f * 64, 0, 64, 56, 0, 0, 64, 56);
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = col;
  x.fillRect(0, 0, 64, 56);
  return (headTints[key] = c);
}
function drawHead(x, y, f) {
  x = Math.round((x + jitter()) * 4) / 4;
  y = Math.round(y * 4) / 4;
  ripple(x, y, 9, false);
  if (ok(headImg)) {
    ctx.drawImage(headImg, f * 64, 0, 64, 56, x - 8, y - 14, 16, 14);
    if (state === 'play' && prune >= PRUNY) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.25 + 0.15 * Math.sin(T * 6);
      ctx.drawImage(headTint(f, '#b050ff'), x - 8, y - 14, 16, 14);
      ctx.globalAlpha = 1;
    }
  } else {
    var skin =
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
  var bob = reduceMotion ? 0 : Math.round(Math.sin(T * 1.6 + g.ph) * 0.5 * 2) / 2,
    x = Math.round(g.x),
    y = g.y + bob;
  ripple(x, y, 7, false);
  var n = ok(guestImg) ? Math.floor(guestImg.naturalWidth / 48) : 0;
  if (n > 0) ctx.drawImage(guestImg, (g.f % n) * 48, 0, 48, 48, x - 6, y - 12, 12, 12);
  else {
    var hair = ['#1a1420', '#3a2418', '#6a6a70', '#1a1420', '#5a3a20', '#2a1a22'][g.f % 6];
    px('#ffd8b8', x - 4, y - 9, 8, 8);
    px(hair, x - 5, y - 11, 10, 4);
    px('#1a1020', x - 2, y - 6, 1, 1);
    px('#1a1020', x + 1, y - 6, 1, 1);
    px('#e8a090', x - 4, y - 2, 8, 2);
  }
  px('rgba(150,210,195,.55)', x - 5, y - 1, 10, 1);
  ripple(x, y, 7, true);
}
var walkTints = {};
function walkTint(f, col) {
  // a solid colour copy of one walk frame, laid over him at low alpha
  var key = f + col;
  if (walkTints[key]) return walkTints[key];
  var c = document.createElement('canvas');
  c.width = 72;
  c.height = 104;
  var x = c.getContext('2d');
  x.drawImage(walkImg, f * 72, 0, 72, 104, 0, 0, 72, 104);
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = col;
  x.fillRect(0, 0, 72, 104);
  return (walkTints[key] = c);
}
function drawWalker() {
  var x = walk ? walk.x : PL.deck.x,
    y = walk ? walk.y : PL.deck.y,
    ph = walk ? Math.floor(walk.t * 8) % 2 : 0,
    bob = walk && !reduceMotion ? ph : 0;
  var f = walk ? (walk.dy < -0.75 ? 3 : 0) : 4,
    flip = walk && f === 0 && walk.dx < 0,
    step = walk && !reduceMotion ? (ph ? 0.5 : -0.5) * (flip ? -1 : 1) : 0;
  x = Math.round((x + step + jitter()) * 4) / 4;
  y = Math.round(y * 4) / 4;
  ctx.fillStyle = 'rgba(20,30,20,.35)';
  ctx.beginPath();
  ctx.ellipse(x, y, 6, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();
  if (state === 'over' && !walk) f = 2;
  if (!walk && rinseT > 0) f = 1;
  else if (!walk && drinkT > 0) f = 2;
  var tilt = walk && walk.pause > 0 && !reduceMotion;
  if (tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(T * 18) * 0.25);
    ctx.translate(-x, -y);
  }
  if (ok(walkImg)) {
    var tc = chill() ? '#4a8aff' : hotLv() ? '#ff3a2a' : null,
      ta = chill() > 1 || hotLv() > 1 ? 0.34 : 0.22,
      tw = tc ? walkTint(flip ? 0 : f, tc) : null;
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
    var yy = y - bob;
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
  if (!walk && drinkT > 0) spr(SPR.milk, x + 7, y - 17);
  if (tilt) ctx.restore();
}
function drawTray() {
  if (!tray) return;
  var a =
      tray.got || tray.lost || (tray.x - tray.x1) * tray.dir > 0
        ? Math.max(0, 1 - (tray.a - 0.2) / 1.4)
        : tray.a,
    x = Math.round(tray.x * 4) / 4,
    y = tray.y + (reduceMotion ? 0 : Math.round(Math.sin(T * 3) * 2) / 4);
  if (a <= 0) return;
  ctx.globalAlpha = Math.min(1, a);
  ripple(x, y + 1, 8, false);
  if (ok(propImg)) {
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
  if (!tray.got && !tray.lost && Math.floor(T * 3) % 2) px('#ffd84a', x - 1, y - 19, 2, 2);
  ctx.globalAlpha = 1;
}
function drawWeather() {
  if (ev && ev.type === 'sun') {
    var k = Math.min(1, (playT - (ev.end - ev.dur)) / 1.5, (ev.end - playT) / 1.5);
    ctx.fillStyle = 'rgba(255,170,60,' + (0.16 * k).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, SY);
    ctx.fillStyle = 'rgba(255,240,160,' + (0.25 * k).toFixed(3) + ')';
    for (var r = 0; r < 3; r++) {
      ctx.beginPath();
      ctx.moveTo(W, 0);
      ctx.lineTo(W - 60 - r * 30, SY);
      ctx.lineTo(W - 48 - r * 30, SY);
      ctx.closePath();
      ctx.fill();
    }
  }
  if (ev && ev.type === 'snow') {
    ctx.fillStyle = 'rgba(200,220,255,.12)';
    ctx.fillRect(0, 0, W, SY);
  }
  for (var i = 0; i < snow.length; i++) {
    var s = snow[i];
    px('#ffffff', Math.round(s.x * 2) / 2, Math.round(s.y * 2) / 2, 1, 1);
  }
}
function hint() {
  // the most urgent danger, written over his head
  var h = null;
  if (state !== 'play') return null;
  if (heat > 80) h = ['TOO HOT!', '#ff5a4a'];
  else if (heat < 20) h = ['FREEZING!', '#9fd8ff'];
  else if (prune >= PRUNY) h = ['PRUNY!', '#e0a0ff'];
  else if (heat > HI) h = ['HOT!', '#ff9a5a'];
  else if (heat < LO) h = glow() ? ['AFTERGLOW', '#8fd14f'] : ['BRRR', '#bfe8ff'];
  else if (crowded()) h = monkeyIn(at) ? ['TAP MONKEY', '#ffb7c9'] : ['CROWDED', '#ffb7c9'];
  else if (prune >= 55 && place() !== 'deck') h = ['WRINKLY...', '#e0a0ff'];
  return h;
}
/* ---------- in-scene status: his state is readable from him and the scene, so eyes can stay on the onsen ----------
   a little thermometer (+ prune bar) that follows him; his head shivers / sweats / wrinkles / sparkles;
   the zen level as a reddening vignette; the next totonou step glowing on its pool; goal lanterns and the forecast up top. */
var fx = [],
  fxT = 0,
  fxLast = 0,
  rims = {},
  thermoSide = -1;
function towelCue() {
  return state === 'play' && heat > HI && towels > 0 && towelT <= 0 && !walk && at !== 'deck';
}
function chill() {
  return state === 'play' && heat < LO && !glow() && towelT <= 0 ? (heat < 20 ? 2 : 1) : 0;
}
function hotLv() {
  return state === 'play' && heat > HI ? (heat > 80 ? 2 : 1) : 0;
}
function zoneOK() {
  return state === 'play' && heat >= (glow() ? 20 : LO) && heat <= HI && prune < PRUNY;
}
function jitter() {
  var c = chill();
  return c && !reduceMotion
    ? (Math.floor(T * (c > 1 ? 24 : 16)) % 2 ? 1 : -1) * (c > 1 ? 0.75 : 0.5)
    : 0;
}
function himPos() {
  // [x, y of the waterline / feet, on foot?]
  if (walk) return [walk.x, walk.y, true];
  if (at === 'deck') return [PL.deck.x, PL.deck.y, true];
  return [PL[at].x, PL[at].y, false];
}
function heatCol() {
  return heat > 80
    ? '#ff3a3a'
    : heat > HI
      ? '#ff8a3a'
      : heat < 20
        ? '#9fd8ff'
        : heat < (glow() ? 20 : LO)
          ? '#5aa8ff'
          : '#8fd14f';
}
// effects spawned and moved here (draw time), so the simulation in update() stays untouched
function stepFx() {
  var dt = Math.min(0.05, Math.max(0, T - fxLast));
  fxLast = T;
  for (var i = 0; i < fx.length; i++) {
    var q = fx[i];
    q.life -= dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += (q.g || 0) * dt;
  }
  fx = fx.filter(function (q) {
    return q.life > 0;
  });
  if (state !== 'play' || dt <= 0) return;
  var p = himPos(),
    x = p[0],
    y = p[1],
    foot = p[2],
    hy = foot ? y - 20 : y - 8,
    mx = foot ? x + (walk && walk.dx < 0 ? -2 : 2) : x + 2,
    c = chill(),
    h = hotLv(),
    rm = reduceMotion ? 0.4 : 1;
  fxT += dt;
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
    var s = Math.random() < 0.5 ? -1 : 1;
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
  for (var i = 0; i < fx.length; i++) {
    var q = fx[i],
      u = 1 - q.life / q.max,
      x = Math.round(q.x * 2) / 2,
      y = Math.round(q.y * 2) / 2;
    if (q.k === 'b') {
      var r = 0.5 + u * 1.6;
      ctx.globalAlpha = 0.85 * (1 - u);
      ell('#ffffff', x, y, r + 0.5, r);
      ell('#ffffff', x + r, y - r * 0.6, r * 0.7, r * 0.6);
    } else if (q.k === 's') {
      ctx.globalAlpha = 1;
      px('#1a5a9a', x - 0.5, y - 0.5, 2, 2.5);
      px('#bfe8ff', x, y, 1, 1.5);
    } else if (q.k === 'v') {
      ctx.globalAlpha = Math.sin((1 - u) * Math.PI) * 0.8;
      px('#ffffff', Math.round((q.x + Math.sin(q.life * 6 + q.s) * 1.2) * 2) / 2, y, 1, 1.5);
    } else {
      var tw = Math.sin(u * Math.PI);
      ctx.globalAlpha = 1;
      px('#ffd84a', x - 0.5, y - 1.5 * tw, 1, 3 * tw);
      px('#ffd84a', x - 1.5 * tw, y - 0.5, 3 * tw, 1);
      px('#fff6e6', x - 0.5, y - 0.5, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  if (state !== 'play') return;
  // wrinkles: wavy purple lines beside his head as the prune builds
  var p = himPos(),
    x = p[0] + jitter(),
    y = p[1],
    foot = p[2];
  if (prune >= 50 && !towelCue()) {
    var n = prune >= PRUNY ? 2 : 1,
      ph = reduceMotion ? 0 : Math.floor(T * 4) % 2,
      col = prune >= PRUNY ? '#e080ff' : '#c0a0f0',
      sd = -thermoSide;
    if (prune < PRUNY || reduceMotion || Math.floor(T * 3) % 3)
      for (var j = 0; j < n; j++) {
        var wx = Math.round(x + sd * 12 - (sd < 0 ? 5 : 0)),
          wy = Math.round(foot ? y - 24 : y - 13) + j * 4;
        for (var q = 0; q < 5; q++) {
          var up = (q + ph) % 2 ? 0 : 1;
          px('#2a1030', wx + q + 0.5, wy + up + 0.5, 1, 1);
          px(col, wx + q, wy + up, 1, 1);
        }
      }
  }
}
// the outline of a pool's water, from its mask, for the "go here next" glow
function rim(k, col) {
  var key = k + col;
  if (rims[key]) return rims[key];
  var m = masks[k],
    o = document.createElement('canvas');
  o.width = 640;
  o.height = 688;
  var x = o.getContext('2d');
  for (var a = 0; a < 16; a++)
    x.drawImage(
      m,
      Math.round(Math.cos((a / 8) * Math.PI) * 7),
      Math.round(Math.sin((a / 8) * Math.PI) * 7),
    );
  x.globalCompositeOperation = 'destination-out';
  x.drawImage(m, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = col;
  x.fillRect(0, 0, 640, 688);
  return (rims[key] = o);
}
var STEP = [
  { k: 'hot', lab: '1 HOT', c: '#ff8a3a', need: 3, tag: [111, 47] },
  { k: 'cold', lab: '2 COLD', c: '#5aa8ff', need: 2, tag: [124, 86] },
  { k: 'deck', lab: '3 REST', c: '#8fd14f', need: 3, tag: [46, 55] },
];
function dwelling() {
  var s = stepNow();
  return !!s && !walk && at === s.k;
}
function tagYieldsTo() {
  return heat > 80 || heat < 20 || prune >= PRUNY || crowded();
} // a real danger outranks the step tag over his head
function stepNow() {
  return state === 'play' ? STEP[cyc] : null;
}
function drawStepGlow() {
  // under the characters: the next place's rim pulses
  var s = stepNow();
  if (!s) return;
  var here = !walk && at === s.k,
    pul = reduceMotion ? 0.7 : 0.55 + 0.45 * Math.sin(T * 4),
    a = (cyc === 0 ? 0.55 : 0.85) * (here ? 0.6 : pul);
  ctx.globalAlpha = a;
  if (s.k === 'deck') {
    ctx.lineWidth = 1;
    ctx.strokeStyle = s.c;
    ctx.beginPath();
    ctx.ellipse(PL.deck.x, PL.deck.y, 9, 3, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else ctx.drawImage(rim(s.k, s.c), 0, 0, 640, 688, 0, 0, W, SY);
  ctx.globalAlpha = 1;
}
function drawStepTag() {
  // over everything: a little tag on that place, which fills while he dwells there
  var s = stepNow();
  if (!s) return;
  var here = !walk && at === s.k,
    full = here ? Math.min(1, cycT / s.need) : 0,
    bob = reduceMotion || here ? 0 : Math.floor(T * 2.5) % 2;
  var ax = here ? (s.k === 'deck' ? PL.deck.x + 2 : PL[s.k].x - thermoSide * 5) : s.tag[0],
    ay = here ? (s.k === 'deck' ? PL.deck.y + 12 : PL[s.k].y - 17) : s.tag[1],
    tail = !(here && s.k === 'deck'); // on the deck it sits at his feet, clear of the towels and the points
  if (here && tagYieldsTo()) return;
  var w = s.lab.length * 4 + 5,
    x = clamp(Math.round(ax - w / 2), 1, W - w - 1),
    y = ay - 9 - bob,
    tx = clamp(here ? PL[s.k].x : ax, x + 3, x + w - 3);
  if (cyc === 0 && !here && !reduceMotion && Math.floor(T * 1.25) % 3 === 2) return; // the very first step only nudges now and then
  var shut = !here && s.k !== 'deck' && (busy(s.k) || monkeyIn(s.k)),
    sc = shut ? '#7a7096' : s.c; // greyed while a bus tour or the monkey has that pool
  px('#1a1020', x - 1, y - 1, w + 2, 9);
  px('#2a2244', x, y, w, 7);
  px(sc, x, y, Math.round(w * (here ? full : 1)), 7);
  if (tail) {
    px('#1a1020', tx - 2, y + 8, 5, 1);
    px('#1a1020', tx - 1, y + 9, 3, 1);
    px(here && full < 1 ? '#2a2244' : sc, tx - 1, y + 7, 3, 1.5);
    px(here && full < 1 ? '#2a2244' : sc, tx - 0.5, y + 8, 1, 1);
  }
  ctx.font = '4px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  var fw = Math.round(w * (here ? full : 1));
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
function drawThermo() {
  if (state !== 'play') return;
  var p = himPos(),
    hx = p[0],
    hy = p[1],
    foot = p[2],
    top = foot ? hy - 26 : hy - 18,
    side = -1,
    x;
  // stand on whichever side of him is clear of other guests and the monkey
  function clear(cx) {
    if (cx < 2 || cx > W - 7) return false;
    for (var i = 0; i < guests.length; i++)
      if (
        Math.abs(guests[i].x - cx - 2) < 9 &&
        guests[i].y > top - 2 &&
        guests[i].y - 12 < top + 26
      )
        return false;
    if (mk && Math.abs(mk.x - cx - 2) < 10 && mk.y > top && mk.y - 12 < top + 26) return false;
    return true;
  }
  x = Math.round(hx - 15 + jitter());
  if (!clear(x)) {
    var xr = Math.round(hx + 11);
    if (clear(xr)) {
      x = xr;
      side = 1;
    }
  }
  x = clamp(x, 2, W - 7);
  thermoSide = side;
  var TH = 20,
    lo = glow() ? 20 : LO,
    col = heatCol(),
    out = col !== '#8fd14f',
    bl = out && !reduceMotion && Math.floor(T * 4) % 2;
  var yb = top + TH,
    lvl = Math.round((heat / 100) * TH * 2) / 2,
    yL = yb - Math.round((lo / 100) * TH * 2) / 2,
    yH = yb - Math.round((HI / 100) * TH * 2) / 2;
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
  ell('#1a1020', x + 2.5, yb + 3, 4, 4);
  ell(bl ? '#fff6e6' : col, x + 2.5, yb + 3, 3, 3);
  px('rgba(255,255,255,.7)', x + 1.5, yb + 1.5, 1, 1);
  // prune: a thin purple bar on the outside, once it starts to matter, with the PRUNY line at 70
  if (prune >= 20) {
    var bx = side < 0 ? x - 4 : x + 7,
      pl = Math.round((prune / 100) * TH * 2) / 2,
      pc =
        prune >= PRUNY
          ? reduceMotion || Math.floor(T * 4) % 2
            ? '#e080ff'
            : '#8a40b0'
          : '#b090e0';
    px('#1a1020', bx - 0.5, top - 0.5, 3, TH + 1);
    px('#2a2244', bx, top, 2, TH);
    px(pc, bx, yb - pl, 2, pl);
    px('#ff7a8a', bx - 0.5, yb - Math.round((PRUNY / 100) * TH), 3, 0.5);
  }
  // too hot with a towel in hand: a blinking towel says "tap him"
  if (towelCue() && (reduceMotion || Math.floor(T * 3) % 2)) {
    var tx = side < 0 ? hx + 16 : hx - 16;
    spr(SPR.towel, tx, hy - 5);
    ctx.font = '4px "Press Start 2P",monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#1a1020';
    ctx.fillText('TAP', tx + 0.5, hy - 14.5);
    ctx.fillStyle = '#bfe8ff';
    ctx.fillText('TAP', tx, hy - 15);
  }
}
function drawGoal() {
  // five paper lanterns on a string up top; the next one fills a third per totonou step
  if (state !== 'play') return;
  px('#1a1020', 63, 2, 42, 1);
  px('#6a5040', 63, 1.5, 42, 0.5);
  for (var i = 0; i < GOAL; i++) {
    var x = 65 + i * 8,
      y = 3,
      got = i < totos,
      nxt = i === totos;
    if (got) {
      ctx.globalAlpha = reduceMotion ? 0.35 : 0.3 + 0.1 * Math.sin(T * 3 + i);
      ell('#ffd84a', x + 3, y + 5, 6, 6);
      ctx.globalAlpha = 1;
    }
    px('#1a1020', x + 1, y, 4, 1);
    px('#1a1020', x, y + 1, 6, 8);
    px('#1a1020', x + 1, y + 9, 4, 1);
    px(got ? '#ffb43a' : '#7a3444', x + 1, y + 2, 4, 6);
    if (nxt && cyc > 0) px(STEP[cyc - 1].c, x + 1, y + 8 - cyc * 2, 4, cyc * 2);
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
function drawForecast() {
  // the weather to come (or now) as a chip under the lanterns
  if (state !== 'play') return;
  var e = ev || nx,
    soon = nx && !ev ? nx.at - playT : 0;
  if (!e || (!ev && soon > 8)) return;
  var lbl =
    e.type === 'surge'
      ? 'SURGE ' + PL[e.pool].name
      : e.type === 'bus'
        ? 'BUS ' + PL[e.pool].name
        : EVNAME[e.type];
  var col =
    e.type === 'snow'
      ? '#e8fbff'
      : e.type === 'sun'
        ? '#ffd84a'
        : e.type === 'surge'
          ? '#ff9a5a'
          : '#ffb7c9';
  var w = 12 + lbl.length * 4 + (ev ? 2 : 10),
    x = Math.round(91 - w / 2),
    y = 14;
  px('#1a1020', x - 1, y - 1, w + 2, 13);
  px('#221a40', x, y, w, 11);
  if (ev || soon > 3 || reduceMotion || Math.floor(T * 3) % 2) icon(e.type, x + 1, y + 1);
  ctx.font = '4px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ev ? col : '#bfb8d8';
  ctx.fillText(lbl, x + 11, y + 3.5);
  if (ev) px(col, x, y + 10, Math.round((w * Math.max(0, ev.end - playT)) / ev.dur), 1);
  else
    txt(String(Math.ceil(soon)), x + w - 1, y + 2.5, soon <= 3 ? '#ff7a8a' : '#ffd84a', 6, 'right');
}
function drawVignette() {
  // zen drains as the edges of the world go dark red; a heartbeat when it's critical
  if (state !== 'play' && state !== 'over') return;
  var z = state === 'over' && !won ? 0 : zen;
  if (z >= 55) return;
  var k = (55 - z) / 55,
    beat = 0;
  if (z < 25 && !reduceMotion) {
    var ph = (T * 1.25) % 1;
    beat =
      Math.max(0, Math.sin((ph * Math.PI * 2) / 0.25)) * (ph < 0.25 ? 1 : 0) +
      Math.max(0, Math.sin(((ph - 0.3) * Math.PI * 2) / 0.25)) * (ph > 0.3 && ph < 0.55 ? 0.6 : 0);
  }
  var a = Math.min(0.95, 0.3 + 0.55 * k + 0.25 * beat),
    g = ctx.createRadialGradient(
      W / 2,
      SY * 0.5,
      SY * (0.36 - 0.14 * k - 0.04 * beat),
      W / 2,
      SY * 0.5,
      SY * 0.62,
    );
  g.addColorStop(0, 'rgba(140,0,30,0)');
  g.addColorStop(0.55, 'rgba(140,0,30,' + (a * 0.45).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(110,0,25,' + a.toFixed(3) + ')');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SY);
}
function draw() {
  var i;
  ctx.save();
  if (shakeT > 0 && !reduceMotion) ctx.translate(Math.round((Math.random() - 0.5) * 2) / 2, 0);
  drawScene();
  drawStepGlow();
  // everyone sorted back to front by where they meet the ground or the water
  var ents = [],
    hx,
    hy;
  for (i = 0; i < guests.length; i++) ents.push([guests[i].y, 0, guests[i]]);
  if (tray) ents.push([tray.y, 2, null]);
  twistEnts(ents);
  if (walk || at === 'deck') {
    hx = walk ? walk.x : PL.deck.x;
    hy = walk ? walk.y : PL.deck.y;
    ents.push([hy + 0.1, 1, null]);
  } else {
    hx = PL[at].x;
    hy = PL[at].y;
    ents.push([hy + 0.1, 3, null]);
  }
  ents.sort(function (a, b) {
    return a[0] - b[0];
  });
  for (i = 0; i < ents.length; i++) {
    var e = ents[i];
    if (e[1] === 0) drawGuest(e[2]);
    else if (e[1] === 1) drawWalker();
    else if (e[1] === 2) drawTray();
    else if (e[1] === 9) e[2]();
    else drawHead(hx, hy, headFrame());
  }
  drawSteam();
  drawWeather();
  drawPetals();
  drawTwistMarks();
  for (i = 0; i < parts.length; i++) {
    var q = parts[i];
    px(q.c, Math.round(q.x * 2) / 2, Math.round(q.y * 2) / 2, 1, 1);
  }
  stepFx();
  drawFx();
  drawVignette();
  drawStepTag();
  drawThermo();
  drawGoal();
  drawForecast();
  // the danger hint
  var h = hint(),
    top = walk || at === 'deck' ? hy - 34 : hy - 25;
  if (h && dwelling() && !tagYieldsTo()) h = null;
  if (h && (reduceMotion || Math.floor(T * 3) % 3))
    txt(h[0], clamp(hx, h[0].length * 3 + 2, W - h[0].length * 3 - 2), top, h[1], 6, 'center');
  if (state === 'play' && tapHintT > 0 && !walk && at === 'warm' && playT < 5)
    txt('TAP A POOL', 80, 150, '#fff6e6', 6, 'center');
  for (i = 0; i < pops.length; i++) {
    var p = pops[i];
    ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2.5);
    txt(p.txt, p.x, p.y, p.c, p.s, 'center');
  }
  ctx.globalAlpha = 1;
  if (banner) drawBanner();
  ctx.restore();
  drawPanel();
}
function drawBanner() {
  var b = banner,
    s = Math.min(1, b.t / 0.25),
    y = Math.round(72 + (1 - s) * -30),
    a = b.t > 2 ? 1 - (b.t - 2) / 0.4 : 1;
  ctx.globalAlpha = clamp(a, 0, 1);
  px('rgba(13,10,26,.88)', 8, y, 144, 70);
  px('#ffd84a', 8, y, 144, 1);
  px('#ffd84a', 8, y + 69, 144, 1);
  if (ok(cheerImg)) ctx.drawImage(cheerImg, 0, 0, 160, 160, 12, y + 15, 40, 40);
  else {
    px('#2f8a4a', 24, y + 32, 14, 20);
    px('#ffd2b0', 25, y + 22, 12, 10);
    px('#f0d060', 24, y + 20, 14, 3);
    px('#ffd2b0', 20, y + 24, 3, 8);
    px('#ffd2b0', 39, y + 24, 3, 8);
  }
  var wob = reduceMotion ? 0 : Math.round(Math.sin(b.t * 10) * 1);
  txt('TOTONOU!', 100, y + 12 + wob, '#ffd84a', 8, 'center');
  txt('+' + b.pts, 100, y + 30, '#fff6e6', 6, 'center');
  if (b.win) {
    txt('PERFECT', 100, y + 42, '#8fd14f', 6, 'center');
    txt('RELAXATION', 100, y + 54, '#8fd14f', 6, 'center');
  } else {
    txt(totos + '/' + GOAL + ' NOW x' + Math.min(5, b.m + 1), 100, y + 42, '#8fd14f', 6, 'center');
    txt('+1 TOWEL', 100, y + 54, '#bfe8ff', 6, 'center');
  }
  ctx.globalAlpha = 1;
}

/* ---------- draw: the panel ---------- */
function portraitFrame() {
  if (state === 'title') return 0;
  if (sipT > 0 || drinkT > 0) return 4;
  if (rinseT > 0) return 2;
  if (towelT > 0) return 1;
  if (heat < 20) return 7;
  if (heat > 80) return 9;
  if (prune >= PRUNY) return 3;
  if (glow() && heat < LO) return 0;
  if (heat < 30) return 6;
  if (heat < LO) return 5;
  if (heat > HI) return 8;
  if (happyT > 0 || mult >= 3) return 2;
  return 0;
}
function meter(label, y, v, draw, warn) {
  var bx = 94,
    bw = 62;
  txt(label, 63, y, warn && Math.floor(T * 4) % 2 ? '#ff7a8a' : '#b0a8d0', 6);
  px('#000', bx - 1, y - 1, bw + 2, 8);
  px('#2a2244', bx, y, bw, 6);
  draw(bx, bw);
}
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
  var i,
    play = state !== 'title';
  px('#171030', 0, SY, W, H - SY);
  px('#fff6e6', 0, SY, W, 1);
  px('#000', 0, SY + 1, W, 1);
  // the close-up of him
  px('#fff6e6', 3, 175, 58, 58);
  if (ok(portraitImg))
    ctx.drawImage(portraitImg, portraitFrame() * 224, 0, 224, 224, 4, 176, 56, 56);
  else {
    var pf = portraitFrame(),
      sk = pf >= 5 && pf <= 7 ? '#c8b8f0' : pf >= 8 ? '#ff9a8a' : pf === 3 ? '#e8c0e0' : '#ffd2b0';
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
  var tag = walk ? 'WALKING' : PL[at].tag;
  txt(
    tag,
    32,
    234,
    walk
      ? '#bfe8ff'
      : at === 'hot'
        ? '#ff9a5a'
        : at === 'cold'
          ? '#7fc8ff'
          : at === 'warm'
            ? '#ffd84a'
            : '#8fd14f',
    6,
    'center',
  );
  // HEAT: cold blue to hot red, with the green ZEN band
  meter(
    'HEAT',
    178,
    heat,
    function (bx, bw) {
      var lo = (glow() ? 20 : LO) / 100,
        hi = HI / 100,
        b0 = bx + Math.round(bw * lo),
        b1 = bx + Math.round(bw * hi);
      for (var j = 0; j < bw; j++) {
        var u = (j + 0.5) / bw;
        px(
          u < 0.2
            ? '#2a4ab0'
            : u < lo
              ? '#3a6ad0'
              : u <= hi
                ? '#2f9a4a'
                : u < 0.8
                  ? '#d08030'
                  : '#d03a3a',
          bx + j,
          178,
          1,
          6,
        );
      }
      px('#8fd14f', b0, 178, b1 - b0, 1);
      px('#8fd14f', b0, 183, b1 - b0, 1);
      var m = bx + Math.round((heat / 100) * (bw - 1));
      px('#000', m - 1, 176, 3, 10);
      px('#fff6e6', m, 177, 1, 8);
    },
    (heat < LO - 8 && !glow()) || heat > HI + 8,
  );
  meter(
    'PRUNE',
    189,
    prune,
    function (bx, bw) {
      px(prune >= PRUNY ? '#c060ff' : '#a08ad8', bx, 189, Math.round((bw * prune) / 100), 6);
      px('#ff7a8a', bx + Math.round(bw * 0.7), 188, 1, 8);
    },
    prune >= 60,
  );
  meter(
    'ZEN',
    200,
    zen,
    function (bx, bw) {
      px(
        zen < 25
          ? Math.floor(T * 4) % 2
            ? '#ff4a5e'
            : '#a02536'
          : zen < 50
            ? '#ffd84a'
            : '#8fd14f',
        bx,
        200,
        Math.round((bw * zen) / 100),
        6,
      );
    },
    zen < 30,
  );
  // TOTONOU pips: HOT, COLD, REST
  var labs = ['HOT', 'COLD', 'REST'],
    cols = ['#ff7a45', '#4aa3ff', '#8fd14f'],
    ws = [22, 28, 28],
    need = [3, 2, 3],
    x = 63,
    cur = ['hot', 'cold', 'deck'];
  for (i = 0; i < 3; i++) {
    var done = cyc > i,
      active = cyc === i && !walk && at === cur[i];
    px(done ? cols[i] : '#000', x, 211, ws[i], 9);
    if (!done) {
      px('#2a2244', x + 1, 212, ws[i] - 2, 7);
      if (active) px(cols[i], x + 1, 212, Math.round((ws[i] - 2) * Math.min(1, cycT / need[i])), 7);
    }
    txt(
      labs[i],
      x + ws[i] / 2,
      212.5,
      done ? '#1b1530' : cyc === i ? '#fff6e6' : '#7a7096',
      6,
      'center',
    );
    x += ws[i] + (i < 2 ? 4 : 0);
  }
  // cold towels and the multiplier
  for (i = 0; i < 3; i++) {
    var tx = 63 + i * 11,
      have = i < towels;
    px(have ? '#fff6e6' : '#3a3356', tx, 224, 9, 7);
    px(have ? '#bfe8ff' : '#2a2244', tx, 227, 9, 1);
    if (have && towelT > 0 && i === towels - 1) px('#bfe8ff', tx, 224, 9, 7);
  }
  if (towelT > 0) px('#bfe8ff', 63, 232, Math.round((31 * towelT) / 6), 1);
  txt('x' + mult, 98, 224, mult > 1 ? '#ffd84a' : '#7a7096', 6);
  if (
    play &&
    state === 'play' &&
    towels > 0 &&
    towelT <= 0 &&
    heat > HI &&
    !walk &&
    at !== 'deck' &&
    Math.floor(T * 3) % 2
  )
    txt('TAP HIM', 116, 224, '#bfe8ff', 6);
  else
    for (i = 0; i < GOAL; i++) {
      var gx = 114 + i * 9,
        got = i < totos; // the goal: five totonou
      px('#000', gx, 223, 8, 8);
      px(got ? '#ffd84a' : '#2a2244', gx + 1, 224, 6, 6);
      if (got) px('#fff6e6', gx + 2, 225, 2, 2);
    }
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
stage.addEventListener('pointerdown', function (e) {
  var r = cv.getBoundingClientRect();
  tap(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
});
window.addEventListener('keydown', function (e) {
  var k = e.key;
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
    if (mk && (mk.mode === 'go' || mk.mode === 'sit' || mk.hold)) shoo();
  }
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
hud();
requestAnimationFrame(frame);
