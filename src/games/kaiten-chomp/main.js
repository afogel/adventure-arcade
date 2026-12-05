// kaiten-chomp: game code. Built into one inline script by tools/build-games.mjs.
import { HER_IMG, HIM_IMG } from './assets.js';

var W = 160,
  H = 240,
  YU = 88,
  YL = 158,
  TX = 142,
  LA = TX + 12,
  LB = YL - YU,
  LTOT = LA + LB + TX + 12;
var HER_W = 52,
  HER_H = 54,
  HER_X = W / 2 - 30,
  HER_Y = 175,
  MOUTH_X = W / 2,
  MOUTH_Y = HER_Y + 33,
  FLOOR_Y = 226,
  START_TIME = 40,
  MAX_TIME = 60;
var cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(3, 0, 0, 3, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world drawn at 3x so the photo heads keep their detail
var stage = document.getElementById('stage');
var elScore = document.getElementById('score'),
  elCombo = document.getElementById('combo');
var elTitle = document.getElementById('title'),
  elOver = document.getElementById('over');
var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)').matches;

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
/* sushi: salmon nigiri, shrimp (ebi) nigiri with its red fan tail, tamago with a nori belt, cut maki roll */
var SALMON = [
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
];
var SNEAK = [
  '....OOOOOOOOO...',
  '..OOoOOOoOOOoOO.',
  '.OOoOOOoOOOoOOOO',
  'OOoOOOoOOOoOOOOd',
  '.gGGgGGGgGGGgGg.',
  '.WWWWWWWWWWWWWW.',
  'WWWwWWWWWwWWWWWW',
  'WWWWWWwWWWWWwWWW',
  'wWWWWWWWWWWWWWWw',
  '.wwwwwwwwwwwwww.',
];
var EBI = [
  '..............RR',
  '...PPPPPPPPP.RRr',
  '.PPRPPRPPRPPRRR.',
  'PPRPPRPPRPPRRRr.',
  'PpRppRppRppRr...',
  '.WWWWWWWWWWWWW..',
  'WWWwWWWWWwWWWWW.',
  'WWWWWWwWWWWWwWW.',
  'wWWWWWWWWWWWWWw.',
  '.wwwwwwwwwwwww..',
];
var TAMAGO = [
  '..YYYYYNNYYYYY..',
  '.YYYYYYNNYYYYYY.',
  '.YyyyyyNNyyyyyY.',
  '.YYYYYYNNYYYYYY.',
  '.yyyyyyNNyyyyyy.',
  '.WWWWWWNNWWWWWW.',
  'WWWwWWWNNWWWwWWW',
  'WWWWWwWNNWwWWWWW',
  'wWWWWWWNNWWWWWWw',
  '.wwwwwwNNwwwwww.',
];
var MAKI = [
  '....NNNNNN....',
  '..NNWWWWWWNN..',
  '.NWWWWWWWWWWN.',
  '.NWWWwWWWWWWN.',
  'NWWWWPPPGWWWWN',
  'NWWWPPPPGGWWWN',
  'NWWWPPPPGGWwWN',
  'NWWWWPPGGWWWWN',
  '.NWWWWWWWWWWN.',
  '.NWWwWWWWWWWN.',
  '..NNWWWWWWNN..',
  '....NNNNNN....',
];
var WASABI = [
  '....gggg....',
  '...gGGGGg...',
  '..gGGGGGGg..',
  '.gGGEGGEGGg.',
  '.gGGEGGEGGg.',
  'gGGGGGGGGGGg',
  'gGGGddddGGGg',
  'gGGGGGGGGGGg',
  '.gggggggggg.',
];
var TEA = [
  '.s..s...',
  '..s..s..',
  'cCCCCCCc',
  'CTTTTTTC',
  'CCCCCCCC',
  'CCCwwCCC',
  '.CCCCCC.',
  '..cccc..',
];
function pal(extra) {
  var p = { W: '#fff6e6', w: '#d9cdb8' };
  for (var k in extra) p[k] = extra[k];
  return p;
}
var FOOD = {
  salmon: { spr: sprite(SALMON, pal({ O: '#ff7a45', o: '#ffd0b0', d: '#d9552a' })) },
  ebi: { spr: sprite(EBI, pal({ P: '#ffe6d6', p: '#f5c0a8', R: '#ff5a3c', r: '#c8321e' })) },
  tamago: { spr: sprite(TAMAGO, pal({ Y: '#ffd84a', y: '#e8a820', N: '#1e2b24' })) },
  maki: { spr: sprite(MAKI, pal({ N: '#1e2b24', G: '#6fc04a', P: '#ff6a70' })) },
  gold: { spr: sprite(SALMON, pal({ O: '#ffd84a', o: '#fff8c0', d: '#c79a20' })) },
  sneak: {
    spr: sprite(
      SNEAK,
      pal({ O: '#ff7a45', o: '#ffd0b0', d: '#d9552a', g: '#4c9a2a', G: '#8fd14f' }),
    ),
  },
  wasabi: { spr: sprite(WASABI, { g: '#4c9a2a', G: '#8fd14f', E: '#1a1020', d: '#2f6a1a' }) },
  tea: {
    spr: sprite(TEA, { s: '#ffffff', C: '#4aa3ff', c: '#2b6fb8', T: '#8fd14f', w: '#fff6e6' }),
  },
};
var SUSHI = ['salmon', 'ebi', 'tamago', 'maki'];
/* like a real kaiten bar, the plate colour is the price: [top, rim, points, how common] */
var PLATES = [
  ['#f4f4ff', '#b0b0c8', 10, 34],
  ['#8fd14f', '#5a9a2a', 15, 26],
  ['#4aa3ff', '#2b6fb8', 20, 20],
  ['#ffd84a', '#c79a20', 30, 12],
  ['#e23b4e', '#a02536', 40, 8],
];
function pickPlate() {
  var r = Math.random() * 100;
  for (var i = 0; i < PLATES.length; i++) {
    r -= PLATES[i][3];
    if (r < 0) return PLATES[i];
  }
  return PLATES[0];
}

/* ---------- characters: pixel sprite sheets ----------
   girl: 52x54 frames = waiting, mouth open, chew, wasabi, waiting 2, cheering;  chef: 36x48 frames = at ease, laughing.
   Both sheets are stored at 3x (the canvas's real resolution) and built by tools/build_kaiten_chomp.py from art/sheets/ */
function img(src) {
  var i = new Image();
  i.src = src;
  return i;
}
var herImg = img(HER_IMG),
  himImg = img(HIM_IMG);
function px(c, x, y, w, h) {
  ctx.fillStyle = c;
  ctx.fillRect(x, y, w || 1, h || 1);
}
function drawHer(t) {
  var near = false;
  if (state === 'play')
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.type === 'ebi') {
        var p = pos(it.s);
        if (p[1] === YL && Math.abs(p[0] - MOUTH_X) < 34) near = true;
      }
    }
  var f =
    stunT > 0
      ? 3
      : flights.length
        ? 1
        : loveT > 0
          ? 5
          : chewT > 0
            ? 2
            : near
              ? 5
              : Math.floor(t * 2.5) % 2
                ? 4
                : 0;
  var hy = HER_Y + (f === 2 ? Math.floor(t * 10) % 2 : 0);
  if (herImg.complete && herImg.naturalWidth)
    ctx.drawImage(herImg, f * HER_W * 3, 0, HER_W * 3, HER_H * 3, HER_X, hy, HER_W, HER_H);
}
function drawChef(t) {
  var cx = Math.round(W / 2 - 8 + Math.sin(t * 0.5) * 18) - 18,
    cy = 41 + (trayFlash > 0 ? -2 : Math.floor(t * 2) % 2);
  var f = stunT > 0 || trayFlash > 0 ? 1 : 0; // he laughs when she eats (and when she bites the wasabi)
  if (himImg.complete && himImg.naturalWidth)
    ctx.drawImage(himImg, f * 108, 0, 108, 144, cx, cy, 36, 48);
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
  eat: function (m) {
    beep(520 + m * 60, 0.07);
    beep(780 + m * 60, 0.09, 'square', 0.07, 0, 0.06);
  },
  gold: function () {
    [660, 880, 1100, 1320].forEach(function (f, i) {
      beep(f, 0.09, 'square', 0.07, 0, i * 0.06);
    });
  },
  hurt: function () {
    beep(140, 0.35, 'sawtooth', 0.09, -90);
    beep(90, 0.35, 'square', 0.06, -40, 0.05);
  },
  grab: function () {
    beep(900, 0.04, 'triangle', 0.05, 300);
  },
  nope: function () {
    beep(110, 0.08, 'square', 0.05);
  },
  tick: function () {
    beep(1200, 0.04, 'square', 0.04);
  },
  love: function () {
    [784, 988, 1175, 1568, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.08, 'square', 0.06, 0, i * 0.055);
    });
  },
  over: function () {
    [392, 330, 262, 196].forEach(function (f, i) {
      beep(f, 0.22, 'square', 0.08, 0, i * 0.2);
    });
  },
};
var SCALE = [293.66, 329.63, 392, 440, 493.88, 587.33, 659.25];
var TUNE = [
  0, 2, 3, 2, 5, 3, 2, -1, 3, 5, 6, 5, 3, 2, 0, -1, 0, 2, 3, 5, 6, 5, 3, -1, 5, 3, 2, 3, 2, 0, 0,
  -1,
];
var step = 0,
  stepT = 0;
function music(dt, d) {
  stepT -= dt;
  if (stepT > 0) return;
  stepT += Math.max(0.09, 0.2 - 0.07 * d);
  var n = TUNE[step % TUNE.length];
  if (n >= 0) beep(SCALE[n], 0.14, 'triangle', 0.045);
  if (step % 4 === 0) beep(step % 16 < 8 ? 73.42 : 98, 0.16, 'square', 0.035);
  step++;
}

// difficulty levels: harder play, bigger multiplier on the final score
var LEVELS = [
  { n: 'MILD', m: 1, d: 0, t: 40 },
  { n: 'SPICY', m: 1.5, d: 0.4, t: 35 },
  { n: 'WASABI', m: 2, d: 0.8, t: 30 },
]; // d head start on the difficulty ramp, t seconds on the clock
var LV = LEVELS[0];
function setLevel(i) {
  LV = LEVELS[i] || LEVELS[0];
}
/* ---------- state ---------- */
var state = 'title',
  T = 0,
  playT = 0,
  timeLeft = START_TIME,
  score = 0,
  streak = 0,
  best = 0,
  eaten = 0,
  lastSec = 0;
var items = [],
  flights = [],
  parts = [],
  pops = [],
  stack = [],
  gapLeft = 0,
  beltOff = 0,
  shakeT = 0,
  overT = 0,
  chewT = 0,
  stunT = 0;
var loveT = 0,
  flashT = 0,
  sets = 0,
  tray = [],
  trayFlash = 0,
  queued = null,
  wasted = 0,
  crave = null,
  craveT = 0,
  craveLeft = 0,
  fever = 0,
  feverT = 0,
  teaT = 0;
try {
  best = +localStorage.getItem('kaitenchomp.best') || 0;
} catch (e) {}
function diff() {
  return state === 'play' ? Math.min(1, playT / 60) + LV.d : 0;
}
function mult() {
  return 1 + Math.min(4, Math.floor(streak / 5));
}
function hud() {
  var s = String(score);
  while (s.length < 6) s = '0' + s;
  elScore.textContent = s;
  elCombo.textContent = feverT > 0 ? 'FEVER x2' : teaT > 0 ? 'TEA' : '';
}
function startGame() {
  initAudio();
  if (ac && ac.state === 'suspended') {
    try {
      ac.resume();
    } catch (e) {}
  }
  state = 'play';
  playT = 0;
  timeLeft = LV.t;
  loveT = 0;
  flashT = 0;
  sets = 0;
  tray = [];
  trayFlash = 0;
  queued = null;
  wasted = 0;
  crave = null;
  craveT = 1.5;
  craveLeft = 0;
  fever = 0;
  feverT = 0;
  teaT = 0;
  score = 0;
  streak = 0;
  eaten = 0;
  lastSec = 0;
  items = [];
  flights = [];
  parts = [];
  pops = [];
  stack = [];
  gapLeft = 0;
  step = 0;
  stepT = 0;
  chewT = stunT = 0;
  elTitle.hidden = true;
  elOver.hidden = true;
  hud();
}
function gameOver() {
  state = 'over';
  overT = 0.9;
  flights = [];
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
      localStorage.setItem('kaitenchomp.best', best);
    } catch (e) {}
  }
  document.getElementById('final').textContent = score;
  document.getElementById('plates').textContent = eaten;
  document.getElementById('wasted').textContent = sets;
  document.getElementById('rank').textContent =
    score < 500
      ? 'TOURIST'
      : score < 1100
        ? 'REGULAR'
        : score < 1800
          ? 'FOODIE'
          : score < 2800
            ? 'SUSHI MASTER'
            : 'KAITEN LEGEND';
  document.getElementById('best').textContent = best;
}

/* ---------- the belt: right along the chef, down the side, back left past her ---------- */
function pos(s) {
  if (s < LA) return [s - 12, YU];
  if (s < LA + LB) return [TX, YU + (s - LA)];
  return [TX - (s - LA - LB), YL];
}
function spawn() {
  var d = diff(),
    type,
    r = Math.random(),
    play = state === 'play',
    calm = feverT > 0,
    wp = 0.13 + 0.12 * d,
    sp = playT > 15 ? 0.04 + 0.08 * d : 0;
  if (play && !calm && r < wp) type = 'wasabi';
  else if (play && !calm && r < wp + sp)
    type = 'sneak'; // nigiri hiding wasabi
  else if (play && r < wp + sp + 0.06)
    type = null; // empty plate
  else if (play && Math.random() < 0.04) type = 'tea';
  else if (play && playT > 8 && Math.random() < 0.04) type = 'gold';
  else if (play && crave && Math.random() < 0.3) type = crave;
  else type = SUSHI[Math.floor(Math.random() * SUSHI.length)];
  items.push({ s: 0, type: type, plate: pickPlate() });
  gapLeft = 32 + Math.random() * 12;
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
function pop(x, y, txt, c) {
  pops.push({ x: Math.max(18, Math.min(W - 18, x)), y: y, txt: txt, c: c, life: 0.8 });
}
/* She eats one bite at a time. Tap while she is busy and that plate is lined up as her next bite. */
function busy() {
  return flights.length > 0 || chewT > 0;
}
function launch(it) {
  var p = pos(it.s);
  flights.push({ type: it.type, plate: it.plate, x0: p[0], y0: p[1] - 4, t: 0 });
  it.type = null;
  sfx.grab();
}
function grab(x, y) {
  if (state !== 'play') return;
  if (stunT > 0) {
    sfx.nope();
    return;
  }
  var bestI = -1,
    bestD = 15 * 15;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it.type) continue;
    var p = pos(it.s),
      dx = p[0] - x,
      dy = p[1] - 5 - y,
      dd = dx * dx + dy * dy;
    if (dd < bestD) {
      bestD = dd;
      bestI = i;
    }
  }
  if (bestI < 0) return;
  if (busy()) {
    queued = items[bestI];
    sfx.tick();
  } else launch(items[bestI]);
}
function addTime(n) {
  timeLeft = Math.max(0, Math.min(MAX_TIME, timeLeft + n));
}
function addFever(n) {
  if (feverT > 0) return;
  fever += n;
  if (fever >= 3) {
    fever = 0;
    feverT = 5;
    pop(W / 2, 130, 'FEVER!', '#ff8fae');
  }
}
function eat(f) {
  var bad = f.type === 'wasabi' || f.type === 'sneak',
    py = HER_Y - 4,
    fast = feverT > 0 ? 0.12 : teaT > 0 ? 0.4 : 0.85;
  if (bad && feverT <= 0) {
    stunT = 1.2;
    tray = [];
    fever = 0;
    queued = null;
    addTime(-3);
    sfx.hurt();
    if (!reduceMotion) shakeT = 0.25;
    burst(MOUTH_X, MOUTH_Y - 6, ['#fff', '#ffb0a0'], 10, 100);
    pop(MOUTH_X, py, f.type === 'sneak' ? 'SNEAKY! -3s' : 'HOT! -3s', '#8fd14f');
  } else if (bad) {
    score += 5;
    chewT = fast;
    sfx.eat(1);
    pop(MOUTH_X, py, 'SPICY! +5', '#8fd14f');
  } else if (f.type === 'tea') {
    teaT = 7;
    chewT = 0.3;
    sfx.gold();
    pop(MOUTH_X, py, 'FAST CHEW', '#8fd14f');
    burst(MOUTH_X, MOUTH_Y, ['#fff', '#8fd14f'], 8, 80);
  } else if (f.type === 'gold') {
    score += 100 * (feverT > 0 ? 2 : 1);
    eaten++;
    chewT = fast;
    addTime(5);
    stack.push(f.plate);
    sfx.gold();
    burst(MOUTH_X, MOUTH_Y, ['#ffd84a', '#fff8c0'], 12, 90);
    pop(MOUTH_X, py, '+100 +5s', '#ffd84a');
  } else {
    var pts = f.plate[2] * (feverT > 0 ? 2 : 1),
      hit = f.type === crave,
      ebi = f.type === 'ebi';
    if (ebi) {
      pts *= 2;
      addTime(1);
      loveT = 1.1;
      if (!reduceMotion) flashT = 0.18;
      hearts(MOUTH_X, HER_Y + 20, 9);
    }
    if (hit) {
      pts *= 3;
      addTime(3);
      crave = null;
      craveT = 1;
    }
    score += pts;
    eaten++;
    chewT = fast;
    stack.push(f.plate);
    if (ebi) {
      sfx.love();
      pop(MOUTH_X, py, (hit ? 'SHRIMP YUM! +' : 'SHRIMP! +') + pts, '#ff4a7a');
    } else if (hit) {
      sfx.gold();
      burst(MOUTH_X, MOUTH_Y, ['#ff8fae', '#fff6e6'], 10, 80);
      pop(MOUTH_X, py, 'YUM! +' + pts, '#ff8fae');
    } else {
      sfx.eat(1);
      burst(MOUTH_X, MOUTH_Y, ['#fff6e6', '#ffd84a'], 5, 50);
      pop(MOUTH_X, py, '+' + pts, '#fff6e6');
    }
    // sets of three: all the same, or all different
    if (tray.length >= 3) tray = [];
    tray.push(f.type);
    if (tray.length === 3) {
      var same = tray[0] === tray[1] && tray[1] === tray[2],
        differ = tray[0] !== tray[1] && tray[1] !== tray[2] && tray[0] !== tray[2];
      if (same) {
        score += 100;
        addTime(3);
        sets++;
        addFever(2);
        trayFlash = 1;
        pop(W / 2, 118, 'TRIPLE! +100', '#ffd84a');
        sfx.gold();
      } else if (differ) {
        score += 40;
        addTime(1);
        sets++;
        addFever(1);
        trayFlash = 1;
        pop(W / 2, 118, 'VARIETY! +40', '#8fd14f');
        sfx.gold();
      } else {
        trayFlash = -1;
      }
    }
  }
  hud();
}

/* ---------- update ---------- */
function update(dt) {
  T += dt;
  var d = diff(),
    belt = state === 'play' ? 32 + 22 * d : 28,
    i;
  if (state === 'play') {
    playT += dt;
    timeLeft -= dt;
    music(dt, d + (feverT > 0 ? 0.6 : 0));
    if (feverT > 0) {
      feverT -= dt;
      if (feverT <= 0) {
        feverT = 0;
        hud();
      }
    }
    teaT = Math.max(0, teaT - dt);
    if (!crave) {
      craveT -= dt;
      if (craveT <= 0) {
        crave = Math.random() < 0.45 ? 'ebi' : SUSHI[Math.floor(Math.random() * SUSHI.length)];
        craveLeft = 9 - 3 * d;
      }
    } else {
      craveLeft -= dt;
      if (craveLeft <= 0) {
        crave = null;
        craveT = 1;
        addTime(-2);
        sfx.nope();
        pop(MOUTH_X + 24, HER_Y - 2, 'HANGRY -2s', '#ff7a8a');
      }
    }
    var sec = Math.ceil(timeLeft);
    if (sec !== lastSec) {
      lastSec = sec;
      if (sec <= 5 && sec > 0) sfx.tick();
    }
    if (timeLeft <= 0) {
      timeLeft = 0;
      gameOver();
    }
  }
  if (state === 'over' && overT > 0) {
    overT -= dt;
    if (overT <= 0) elOver.hidden = false;
  }
  beltOff = (beltOff + belt * dt) % 8;
  gapLeft -= belt * dt;
  if (gapLeft <= 0) spawn();
  for (i = 0; i < items.length; i++) {
    var it = items[i];
    it.s += belt * dt;
  }
  items = items.filter(function (it) {
    return it.s < LTOT;
  });
  for (i = 0; i < flights.length; i++) {
    flights[i].t += dt / 0.3;
    if (flights[i].t >= 1) {
      if (state === 'play') eat(flights[i]);
      flights[i].done = true;
    }
  }
  flights = flights.filter(function (f) {
    return !f.done;
  });
  if (queued) {
    if (state !== 'play' || items.indexOf(queued) < 0 || !queued.type) queued = null;
    else if (!busy() && stunT <= 0) {
      launch(queued);
      queued = null;
    }
  }
  trayFlash =
    trayFlash > 0 ? Math.max(0, trayFlash - dt) : trayFlash < 0 ? Math.min(0, trayFlash + dt) : 0;
  loveT = Math.max(0, loveT - dt);
  flashT = Math.max(0, flashT - dt);
  chewT = Math.max(0, chewT - dt);
  stunT = Math.max(0, stunT - dt);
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
    pops[i].y -= 22 * dt;
    pops[i].life -= dt;
  }
  pops = pops.filter(function (p) {
    return p.life > 0;
  });
}

/* ---------- draw ---------- */
function drawBg() {
  px('#1b1530', 0, 0, W, H);
  for (var y = 108; y < FLOOR_Y; y += 16)
    for (var x = ((y >> 4) % 2) * 8; x < W; x += 16) px('#251d42', x, y, 2, 2);
  px('#241b40', 0, 0, W, YU);
  for (var sx = 6; sx < W; sx += 12) px('#2e2350', sx, 26, 2, YU - 26);
  // window onto Mt. Fuji at dusk, framed by the belt loop
  ctx.save();
  ctx.translate(-13, 5);
  px('#5a3520', 46, 100, 68, 48);
  px('#3a2a6a', 49, 103, 62, 42);
  px('#6a3a7a', 49, 125, 62, 10);
  px('#c8587a', 49, 135, 62, 10);
  px('#ff5a6a', 92, 108, 10, 10);
  px('#ff5a6a', 94, 106, 6, 14);
  px('#ff5a6a', 90, 110, 14, 6);
  for (var f = 0; f < 19; f++)
    px(
      f < 5 ? '#fff6e6' : '#4a5a9a',
      (80 - 4 - f * 1.4) | 0,
      (117 + f * 1.5) | 0,
      (8 + f * 2.8) | 0,
      2,
    );
  px('#fff6e6', 74, 124, 3, 2);
  px('#fff6e6', 80, 124, 3, 3);
  px('#fff6e6', 86, 124, 3, 2);
  ctx.restore();
  // noren curtain + lanterns
  px('#5a3520', 0, 0, W, 3);
  for (var n = 0; n < 5; n++) {
    px('#b82c40', n * 32 + 1, 3, 30, 20);
    px('#e23b4e', n * 32 + 1, 3, 28, 18);
    px('#fff6e6', n * 32 + 12, 9, 6, 6);
    px('#e23b4e', n * 32 + 14, 11, 2, 2);
  }
  [14, W - 14].forEach(function (lx) {
    var gl = Math.floor(T * 3) % 2;
    px('#3a2340', lx - 9, 29, 18, 20);
    px('#5a3520', lx - 1, 24, 2, 4);
    px('#ffd84a', lx - 4, 28, 8, 2);
    px(gl ? '#ff5a6a' : '#e23b4e', lx - 6, 30, 12, 14);
    px('#ff8a7a', lx - 4, 32, 2, 10);
    px('#ffd84a', lx - 4, 44, 8, 2);
    px('#b82c40', lx + 4, 30, 2, 14);
  });
}
function lane(y, dir) {
  px(
    feverT > 0 ? ['#ff8fae', '#ffd84a', '#8fd14f', '#4aa3ff'][Math.floor(T * 8) % 4] : '#8a8aa0',
    0,
    y + 1,
    TX + 9,
    1,
  );
  px('#2c2c3a', 0, y + 2, TX + 9, 9);
  for (var x = -8 + (dir > 0 ? beltOff : 8 - beltOff); x < TX + 9; x += 8)
    px('#44445a', Math.round(x), y + 2, 1, 9);
  px('#15151f', 0, y + 11, TX + 9, 1);
  px('#5a3520', 0, y + 12, TX + 9, 3);
  px('#7a4a2a', 0, y + 12, TX + 9, 1);
}
function drawBelt() {
  lane(YU, 1);
  lane(YL, -1);
  px('#15151f', 0, YL - 5, 9, 17);
  px('#55556a', 0, YL - 4, 8, 15);
  px('#8a8aa0', 0, YL - 6, 10, 2);
  px('#2c2c3a', 2, YL - 1, 1, 9);
  px('#2c2c3a', 5, YL - 1, 1, 9);
  px('#2c2c3a', TX - 9, YU + 2, 18, LB + 9);
  for (var y = YU - 6 + beltOff; y < YL + 10; y += 8)
    if (y > YU + 2) px('#44445a', TX - 9, Math.round(y), 18, 1);
  px('#8a8aa0', TX - 9, YU + 11, 1, LB - 9);
  px('#8a8aa0', TX + 9, YU + 1, 1, LB + 11);
  px('#15151f', TX + 10, YU + 1, 1, LB + 14);
}
function drawFood(type, x, y) {
  var s = FOOD[type].spr;
  ctx.drawImage(s, Math.round(x - s.width / 2), Math.round(y - s.height));
  if (type === 'gold' && Math.floor(T * 8) % 2) {
    px('#fff', Math.round(x) - 7, Math.round(y) - 9);
    px('#fff', Math.round(x) + 6, Math.round(y) - 4);
  }
}
function draw() {
  ctx.save();
  if (shakeT > 0)
    ctx.translate(Math.round((Math.random() - 0.5) * 4), Math.round((Math.random() - 0.5) * 4));
  drawBg();
  drawChef(T);
  drawBelt();
  var i, it, p;
  for (i = 0; i < items.length; i++) {
    it = items[i];
    p = pos(it.s);
    var X = Math.round(p[0]),
      Y = Math.round(p[1]);
    px(it.plate[0], X - 10, Y, 20, 2);
    px(it.plate[1], X - 8, Y + 2, 16, 1);
    if (it.type) drawFood(it.type, X, Y);
    if (it === queued && Math.floor(T * 6) % 3) {
      var c = '#ffd84a';
      px(c, X - 12, Y - 14, 4, 1);
      px(c, X - 12, Y - 14, 1, 4);
      px(c, X + 8, Y - 14, 4, 1);
      px(c, X + 11, Y - 14, 1, 4);
      px(c, X - 12, Y + 4, 4, 1);
      px(c, X - 12, Y + 1, 1, 4);
      px(c, X + 8, Y + 4, 4, 1);
      px(c, X + 11, Y + 1, 1, 4);
    }
  }
  // drifting sakura petals
  for (i = 0; i < 7; i++) {
    var py = (T * (9 + i * 2) + i * 37) % 120,
      pxx = (i * 53 + Math.sin(T * 0.8 + i) * 10 + py * 0.3) % W;
    px(i % 2 ? '#ffb7c9' : '#ff8fae', Math.round(pxx), Math.round(104 + py), 2, 1);
  }
  drawHer(T);
  // her craving: feed it for triple points and bonus time
  if (state === 'play' && crave && (craveLeft > 2 || Math.floor(T * 6) % 2)) {
    var bx = HER_X + HER_W + 1,
      by = HER_Y;
    px('#1b1530', bx - 1, by - 1, 26, 19);
    px('#fff6e6', bx, by, 24, 17);
    px('#fff6e6', bx - 3, by + 11, 3, 2);
    px('#fff6e6', bx - 5, by + 13, 2, 2);
    px('#ff8fae', bx + 19, by + 1, 1, 1);
    px('#ff8fae', bx + 21, by + 1, 1, 1);
    px('#ff8fae', bx + 19, by + 2, 3, 1);
    px('#ff8fae', bx + 20, by + 3, 1, 1);
    drawFood(crave, bx + 10, by + 15);
  }
  // counter, with her stack of finished plates
  px('#7a4a2a', 0, FLOOR_Y, W, H - FLOOR_Y);
  px('#a86a3c', 0, FLOOR_Y, W, 2);
  px('#5a3520', 0, FLOOR_Y + 8, W, 1);
  for (i = 0; i < stack.length; i++) {
    var col = Math.floor(i / 14),
      sx = col % 2 ? W - 22 - (col >> 1) * 18 : 6 + (col >> 1) * 18,
      sy = FLOOR_Y - 2 - (i % 14) * 2;
    if (sx < HER_X - 18 || sx > HER_X + HER_W + 2) {
      px(stack[i][0], sx, sy, 16, 1);
      px(stack[i][1], sx + 1, sy + 1, 14, 1);
    }
  }
  for (i = 0; i < flights.length; i++) {
    var f = flights[i],
      u = f.t,
      fx = f.x0 + (MOUTH_X - f.x0) * u,
      fy = f.y0 + (MOUTH_Y + 3 - f.y0) * u - Math.sin(Math.PI * u) * 22;
    drawFood(f.type, fx, fy);
  }
  for (i = 0; i < parts.length; i++) {
    var q = parts[i],
      qx = Math.round(q.x),
      qy = Math.round(q.y);
    if (q.h) {
      px(q.c, qx, qy, 2, 1);
      px(q.c, qx + 3, qy, 2, 1);
      px(q.c, qx, qy + 1, 5, 2);
      px(q.c, qx + 1, qy + 3, 3, 1);
      px(q.c, qx + 2, qy + 4, 1, 1);
    } else px(q.c, qx, qy, 2, 2);
  }
  if (flashT > 0) {
    ctx.fillStyle = 'rgba(255,74,122,' + (flashT * 1.4).toFixed(2) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.font = '8px "Press Start 2P",monospace';
  ctx.textAlign = 'center';
  for (i = 0; i < pops.length; i++) {
    p = pops[i];
    ctx.fillStyle = '#000';
    ctx.fillText(p.txt, Math.round(p.x) + 1, Math.round(p.y) + 1);
    ctx.fillStyle = p.c;
    ctx.fillText(p.txt, Math.round(p.x), Math.round(p.y));
  }
  if (feverT > 0) {
    ctx.fillStyle = 'rgba(255,143,174,' + (0.07 + 0.04 * Math.sin(T * 12)) + ')';
    ctx.fillRect(0, 24, W, H);
  } else if (teaT > 0) {
    ctx.fillStyle = 'rgba(74,163,255,.09)';
    ctx.fillRect(0, 24, W, H);
  }
  // chew bar over her head, and the tray of her last three bites
  if (state === 'play' && chewT > 0 && feverT <= 0) {
    px('#000', HER_X + 7, HER_Y - 6, 26, 4);
    px('#8fd14f', HER_X + 8, HER_Y - 5, Math.round(24 * (1 - Math.min(1, chewT / 0.85))), 2);
  }
  if (state !== 'title')
    for (i = 0; i < 3; i++) {
      px(
        trayFlash > 0 && tray.length === 3
          ? '#ffd84a'
          : trayFlash < 0 && tray.length === 3
            ? '#ff4a5e'
            : '#000',
        1 + i * 19,
        12,
        18,
        15,
      );
      px('#241b40', 2 + i * 19, 13, 16, 13);
      if (tray[i]) {
        var sp = FOOD[tray[i]].spr;
        ctx.drawImage(sp, Math.round(10 + i * 19 - sp.width / 2), Math.round(25 - sp.height));
      }
    }
  // time bar, with the fever meter under it
  if (state !== 'title') {
    var frac = timeLeft / MAX_TIME;
    px('#000', 61, 6, 40, 8);
    px('#fff6e6', 62, 7, 38, 6);
    px('#1b1530', 63, 8, 36, 4);
    px(
      timeLeft < 10 && Math.floor(T * 6) % 2 ? '#ff4a5e' : timeLeft < 10 ? '#ff7a45' : '#ffd84a',
      63,
      8,
      Math.round(36 * frac),
      4,
    );
    ctx.textAlign = 'left';
    ctx.fillStyle = '#000';
    ctx.fillText(String(Math.ceil(timeLeft)), 105, 15);
    ctx.fillStyle = timeLeft < 10 ? '#ff7a8a' : '#fff6e6';
    ctx.fillText(String(Math.ceil(timeLeft)), 104, 14);
    px('#000', 61, 15, 40, 4);
    px('#1b1530', 62, 16, 38, 2);
    px('#ff8fae', 62, 16, Math.round(38 * (feverT > 0 ? feverT / 5 : fever / 3)), 2);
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
stage.addEventListener('pointerdown', function (e) {
  var r = stage.getBoundingClientRect();
  grab(((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H);
});
window.addEventListener('keydown', function (e) {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (state === 'title' || (state === 'over' && overT <= 0)) startGame();
    else if (state === 'play') {
      // keyboard: eat whatever is passing right in front of her
      var bx = null,
        bd = 1e9;
      items.forEach(function (it) {
        if (!it.type) return;
        var p = pos(it.s);
        if (p[1] !== YL) return;
        var d = Math.abs(p[0] - MOUTH_X);
        if (d < bd) {
          bd = d;
          bx = p;
        }
      });
      if (bx && bd < 24) grab(bx[0], bx[1] - 5);
    }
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
hud();
requestAnimationFrame(frame);
