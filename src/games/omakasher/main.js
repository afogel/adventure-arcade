// omakasher: game code. Built into one inline script by tools/build-games.mjs.
import { DISH_IMG, BG_IMG, HANDS_IMG } from './assets.js';

var W = 160,
  H = 240,
  SC = 4,
  MAXSCORE = 200000,
  GOAL = 100,
  STRIKES = 3,
  COURSE_LEN = 15;
var cv = document.getElementById('game'),
  ctx = cv.getContext('2d');
ctx.setTransform(SC, 0, 0, SC, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x; sprites are stored at 4x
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
function rnd(a, b) {
  return a + Math.random() * (b - a);
}
function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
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
   Built by tools/build_omakasher.py from art/sheets/24-29, stored at 4x.
   bg 640x960 private room (empty table);  hands 640x206, drawn from canvas row 754 over the dishes;
   dish atlas 8 columns of 144x128 cells, one dish per cell in the order of DISHES below, all cut at one scale. */
function img(src) {
  var i = new Image();
  i.src = src;
  return i;
}
function ok(i) {
  return i.complete && i.naturalWidth > 1;
}
var dishImg = img(DISH_IMG),
  bgImg = img(BG_IMG),
  handsImg = img(HANDS_IMG);
var CELL_W = 144,
  CELL_H = 128,
  COLS = 8,
  HANDS_Y = 754;

/* ---------- the menu ----------
   k: 1 kosher, 0 treif, 'tea' or 'sake' (drinks: kosher, no fill, a power-up).  f: how much it fills you.
   why: shown when you eat it by mistake (or waste it).  The house rules, also in the PR:
   beef and chicken come from the ryokan's kosher butcher, so they're fine on their own; fish need fins and scales;
   no pork, shellfish, octopus or eel; no meat with milk; grape wine needs certification (sake and tea are fine). */
var DISHES = [
  ['CHASHU RAMEN', 0, 0, 'chashu is pork'],
  ['GYUDON', 1, 6, 'beef bowl'],
  ['MISO SOUP', 1, 3, 'tofu, seaweed, fish dashi'],
  ['BENTO', 1, 6, 'rice, egg, chicken karaage'],
  ['TEMPURA UDON', 0, 0, 'a shrimp on top'],
  ['SUSHI', 1, 5, 'tuna and salmon'],
  ['SASHIMI', 1, 4, 'tuna, yellowtail, bream'],
  ['EBI TEMPURA', 0, 0, 'ebi = shrimp'],
  ['TAKOYAKI', 0, 0, 'tako = octopus'],
  ['GYOZA', 0, 0, 'pork filling'],
  ['ONIGIRI', 1, 5, 'rice and nori'],
  ['YAKITORI', 1, 4, 'chicken skewers'],
  ['DANGO', 1, 3, 'rice dumplings'],
  ['TAIYAKI', 1, 3, 'a cake, not a fish'],
  ['EDAMAME', 1, 2, 'soybeans'],
  ['TAMAGOYAKI', 1, 3, 'rolled omelette'],
  ['CURRY RICE', 0, 0, 'milky roux, meat stock'],
  ['GREEN TEA', 'tea', 0, 'tea'],
  ['SAKE', 'sake', 0, 'rice wine'],
  ['GOMA TOFU', 1, 3, 'sesame tofu'],
  ['HASSUN', 0, 0, 'a shrimp on the board'],
  ['OTSUKURI', 1, 4, 'tuna and bream'],
  ['SUIMONO', 1, 3, 'clear soup, fish cake'],
  ['EBI CHAWANMUSHI', 0, 0, 'a shrimp in the custard'],
  ['NIMONO', 1, 4, 'simmered vegetables'],
  ['AYU SHIOYAKI', 1, 4, 'sweetfish has scales'],
  ['TOFU NABE', 1, 4, 'tofu and mushrooms'],
  ['TEMPURA', 0, 0, 'shrimp in the mix'],
  ['TAKO SUNOMONO', 0, 0, 'octopus'],
  ['BEEF NIMONO', 1, 5, 'beef and kabocha'],
  ['TAKIKOMI GOHAN', 1, 6, 'mushroom rice'],
  ['TSUKEMONO', 1, 2, 'pickles'],
  ['AKADASHI', 1, 3, 'red miso, tofu'],
  ['WAGASHI', 1, 3, 'bean sweets'],
  ['MELON', 1, 3, 'fruit'],
  ['MATCHA', 'tea', 0, 'tea'],
  ['SENCHA', 'tea', 0, 'tea'],
  ['SAKE SET', 'sake', 0, 'rice wine'],
  ['KAKUNI', 0, 0, 'pork belly'],
  ['TONJIRU', 0, 0, 'ton = pork'],
  ['BUTA SHABU', 0, 0, 'buta = pork'],
  ['KUSHIKATSU', 0, 0, 'pork and shrimp'],
  ['TORI CHAWANMUSHI', 1, 4, 'chicken and shiitake'],
  ['SHOGAYAKI', 0, 0, 'ginger pork'],
  ['BEEF STEAK', 1, 5, 'grilled beef'],
  ['TONKATSU', 0, 0, 'pork cutlet'],
  ['TAKO SASHIMI', 0, 0, 'octopus slices'],
  ['HAMAGURI SOUP', 0, 0, 'clams'],
  ['UNAJU', 0, 0, 'eel has no scales'],
  ['SANMA & GINKGO', 1, 4, 'saury has scales'],
  ['KABOCHA NIMONO', 1, 4, 'simmered squash'],
  ['PICKLES', 1, 2, 'cucumber, umeboshi'],
  ['NERIKIRI', 1, 3, 'bean paste sweet'],
  ['KAKI & WINE', 0, 0, 'uncertified grape wine'],
  ['KATSUDON', 0, 0, 'pork cutlet'],
  ['KATSU CURRY', 0, 0, 'pork cutlet'],
  ['OKONOMIYAKI', 0, 0, 'pork belly inside'],
  ['NEGIMA', 1, 4, 'chicken and leek'],
  ['KATSU SANDO', 0, 0, 'pork cutlet'],
  ['NIKUMAN', 0, 0, 'pork bun'],
  ['TONPEIYAKI', 0, 0, 'pork omelette'],
];
/* the eight courses of a kaiseki, in order: k kosher dishes, t treif ones.  Agemono is a minefield. */
var COURSES = [
  { n: 'SAKIZUKE', s: 'appetizers', k: [14, 19, 15, 49, 51], t: [8, 20, 28] },
  { n: 'SUIMONO', s: 'soup', k: [2, 22, 32], t: [39, 47] },
  { n: 'OTSUKURI', s: 'sashimi', k: [5, 6, 21], t: [46, 28, 48] },
  { n: 'NIMONO', s: 'simmered', k: [24, 29, 26, 42, 50], t: [38, 23, 40] },
  { n: 'YAKIMONO', s: 'grilled', k: [25, 11, 57, 44, 49], t: [48, 43] },
  { n: 'AGEMONO', s: 'fried: careful!', k: [3, 15], t: [7, 27, 9, 41, 45, 8, 56], lean: 0.6 },
  { n: 'SHOKUJI', s: 'rice & noodles', k: [1, 10, 30, 31], t: [0, 4, 16, 54, 55, 58, 59, 60] },
  { n: 'MIZUMONO', s: 'dessert', k: [12, 13, 33, 34, 52], t: [53] },
];
var TEAS = [17, 35, 36],
  SAKES = [18, 37];
// levels: speed, how much each dish fills you (the meal is long enough only with few mistakes), how often the kitchen slips in treif, lids, and when dish names show (0 always, .5 from halfway, 2 never)
var LEVELS = [
    { n: 'SHOJIN', m: 1, sp: 1, kp: 0.56, lid: 0.12, name: 0, fill: 0.72 },
    { n: 'KAISEKI', m: 1.5, sp: 1.18, kp: 0.5, lid: 0.2, name: 0.5, fill: 0.64 },
    { n: 'OMAKASE', m: 2, sp: 1.36, kp: 0.46, lid: 0.28, name: 2, fill: 0.56 },
  ],
  LV = LEVELS[0];

/* ---------- the table ----------
   Dishes slide from the far end (p=0) to your place (p=1).  y is where the dish sits; it grows as it nears. */
var FAR_Y = 124,
  EAT_Y = 187,
  FAR_S = 0.4,
  NEAR_S = 1.22;
function dishY(p) {
  return lerp(FAR_Y, EAT_Y, p * p * 0.35 + p * 0.65);
} // a touch of perspective: slow far away, quick up close
function dishS(p) {
  return lerp(FAR_S, NEAR_S, p);
}
function laneX(l, p) {
  return 80 + l * lerp(13, 40, p);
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
  swish: function () {
    beep(700, 0.09, 'sawtooth', 0.03, -450);
  },
  push: function () {
    beep(330, 0.08, 'square', 0.05, 300);
    beep(880, 0.06, 'triangle', 0.04, 0, 0.05);
  },
  eat: function () {
    beep(660, 0.05, 'triangle', 0.05);
    beep(990, 0.07, 'triangle', 0.05, 0, 0.06);
  },
  oy: function () {
    beep(220, 0.18, 'square', 0.07, -90);
    beep(150, 0.25, 'square', 0.06, -40, 0.15);
  },
  waste: function () {
    beep(392, 0.1, 'triangle', 0.05, -120);
    beep(294, 0.16, 'triangle', 0.05, -80, 0.1);
  },
  lid: function () {
    beep(1320, 0.04, 'square', 0.04);
    beep(1760, 0.06, 'sine', 0.04, 0, 0.04);
  },
  tea: function () {
    [880, 1175, 1480].forEach(function (f, i) {
      beep(f, 0.18, 'sine', 0.05, 0, i * 0.1);
    });
  },
  sake: function () {
    [784, 988, 1175, 1568].forEach(function (f, i) {
      beep(f, 0.09, 'triangle', 0.06, 0, i * 0.06);
    });
  },
  course: function () {
    beep(523, 0.12, 'triangle', 0.05);
    beep(784, 0.2, 'triangle', 0.05, 0, 0.12);
  },
  win: function () {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) {
      beep(f, 0.14, 'square', 0.05, 0, i * 0.09);
    });
  },
  over: function () {
    [784, 659, 587, 440, 392].forEach(function (f, i) {
      beep(f, 0.28, 'triangle', 0.07, 0, i * 0.2);
    });
  },
};
/* a slow shamisen-ish loop on the miyako-bushi scale */
var SCALE = [293.66, 311.13, 392, 440, 466.16, 587.33, 622.25, 783.99];
var TUNE = [
  5, -1, 4, 3, -1, 2, 3, -1, 4, -1, 5, 7, -1, 6, 5, -1, 3, -1, 2, 1, -1, 0, -1, -1, 2, 3, -1, 4, 3,
  -1, -1, -1,
];
var mstep = 0,
  mT = 0;
function music(dt) {
  mT -= dt;
  if (mT > 0) return;
  mT += slowT > 0 ? 0.42 : 0.28;
  var n = TUNE[mstep % TUNE.length];
  if (n >= 0) beep(SCALE[n], 0.22, 'triangle', 0.03, -8);
  if (mstep % 8 === 0) beep(mstep % 32 < 16 ? 73.4 : 98, 0.8, 'sine', 0.045);
  mstep++;
}

/* ---------- state ---------- */
var state = 'title',
  T = 0,
  playT = 0,
  score = 0,
  scoreF = 0,
  best = 0,
  fill = 0,
  strikes = 0,
  combo = 1,
  ci = 0,
  courseT = 0,
  spawnT = 0;
var dishes = [],
  gone = [],
  pops = [],
  parts = [],
  trail = [],
  misses = [],
  won = false,
  overT = 0,
  slowT = 0,
  sakeT = 0,
  oyT = 0,
  bannerT = 0,
  shakeT = 0,
  lastId = -1,
  served = 0;
try {
  best = +localStorage.getItem('omakasher.best') || 0;
} catch (e) {}
function hud() {
  var s = String(Math.floor(score));
  while (s.length < 6) s = '0' + s;
  elScore.textContent = s;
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
function burst(x, y, n, cols) {
  for (var i = 0; i < (reduceMotion ? 3 : n); i++)
    parts.push({
      x: x,
      y: y,
      vx: rnd(-50, 50),
      vy: -rnd(20, 70),
      life: rnd(0.4, 0.8),
      c: pick(cols),
    });
}
function speed() {
  return LV.sp * (1 + ci * 0.05);
}
function travel() {
  return 4.4 / speed();
} // seconds from the far end to your place
function gap() {
  return Math.max(0.62, 1.55 / speed() - ci * 0.04);
} // seconds between dishes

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
  score = 0;
  scoreF = 0;
  fill = 0;
  strikes = 0;
  combo = 1;
  ci = 0;
  courseT = 0;
  spawnT = 1.2;
  dishes = [];
  gone = [];
  pops = [];
  parts = [];
  trail = [];
  misses = [];
  overT = 0;
  slowT = 0;
  sakeT = 0;
  oyT = 0;
  bannerT = 2.4;
  shakeT = 0;
  lastId = -1;
  served = 0;
  mstep = 0;
  mT = 0;
  elTitle.hidden = true;
  elOver.hidden = true;
  hud();
  sfx.course();
}
function chooseDish() {
  var c = COURSES[ci],
    r = Math.random(),
    id;
  if (served < 2)
    id = pick(c.k); // the first two dishes are always kosher: a gentle start
  else if (r < 0.1) id = Math.random() < 0.55 ? pick(TEAS) : pick(SAKES);
  else id = Math.random() < LV.kp * (c.lean || 1) + (c.lean ? 0.12 : 0) ? pick(c.k) : pick(c.t);
  if (id === lastId) id = Math.random() < 0.5 ? pick(c.k) : pick(c.t);
  lastId = id;
  served++;
  return id;
}
function spawn() {
  var free = [-1, 0, 1].filter(function (l) {
    return !dishes.some(function (d) {
      return d.l === l && d.p < 0.38;
    });
  });
  if (!free.length) return;
  var id = chooseDish(),
    def = DISHES[id],
    drink = typeof def[1] === 'string';
  dishes.push({
    id: id,
    l: pick(free),
    p: 0,
    lid: !drink && Math.random() < LV.lid,
    lidT: 0,
    born: T,
    wob: Math.random() * 6,
  });
}
function nextCourse() {
  ci++;
  courseT = 0;
  if (ci >= COURSES.length) {
    ci = COURSES.length - 1;
    gameOver();
    return;
  }
  bannerT = 2.4;
  sfx.course();
}
function scored(n) {
  var v = n * combo * (sakeT > 0 ? 2 : 1);
  scoreF += v;
  score = Math.min(MAXSCORE, scoreF);
  hud();
  return v;
}
function eat(d) {
  var def = DISHES[d.id],
    x = laneX(d.l, 1),
    y = EAT_Y - 14;
  if (def[1] === 'tea') {
    slowT = 5;
    sfx.tea();
    pop(x, y - 8, 'CALM: SLOW TIME', '#9fd8ff', 1.4, 5);
  } else if (def[1] === 'sake') {
    sakeT = 7;
    sfx.sake();
    pop(x, y - 8, 'KANPAI! x2', '#ffd257', 1.4, 6);
  } else if (def[1] === 1) {
    var got = def[2] * LV.fill;
    fill = Math.min(GOAL, fill + got);
    var v = scored(20 * def[2]);
    combo = Math.min(8, combo + 1);
    sfx.eat();
    pop(x, y - 8, '+' + Math.round(got) + '% FULL', '#8fd14f', 1, 5);
    pop(x, y, '+' + v, '#fff3dc', 0.9, 5);
    if (fill >= GOAL) {
      won = true;
      gameOver();
    }
  } else {
    strikes++;
    combo = 1;
    oyT = 1.6;
    shakeT = 0.35;
    sfx.oy();
    misses.push(def[0] + ': ' + def[3]);
    pop(80, 96, 'OY! TREIF', '#ff5a4a', 1.6, 8);
    pop(80, 108, def[3].toUpperCase(), '#ffb7a8', 1.8, 5);
    if (strikes >= STRIKES) gameOver();
  }
  gone.push({
    id: d.id,
    x: x,
    y: EAT_Y,
    s: dishS(1),
    vx: 0,
    vy: 0,
    rot: 0,
    vr: 0,
    t: 0,
    eat: true,
  });
}
function push(d, dx, dy) {
  var def = DISHES[d.id],
    x = laneX(d.l, d.p),
    y = dishY(d.p),
    m = Math.hypot(dx, dy) || 1;
  dishes.splice(dishes.indexOf(d), 1);
  gone.push({
    id: d.id,
    x: x,
    y: y,
    s: dishS(d.p),
    vx: (dx / m) * 230,
    vy: (dy / m) * 230 - 40,
    rot: 0,
    vr: (dx < 0 ? -1 : 1) * rnd(6, 11),
    t: 0,
    lid: d.lid && d.lidT < 1,
  });
  burst(x, y - 10 * dishS(d.p), 8, ['#fff3dc', '#ffd257', '#c8322f']);
  if (def[1] === 0) {
    var v = scored(40);
    combo = Math.min(8, combo + 1);
    sfx.push();
    pop(x, y - 24 * dishS(d.p), 'TREIF! +' + v, '#ffd257', 0.9, 5);
  } else if (def[1] === 1) {
    combo = 1;
    scoreF = Math.max(0, scoreF - 50);
    score = scoreF;
    hud();
    sfx.waste();
    pop(x, y - 24 * dishS(d.p), 'MOTTAINAI!', '#ff7a6a', 1.1, 5);
    pop(x, y - 16 * dishS(d.p), def[0] + ' WAS KOSHER', '#ffb7a8', 1.3, 4);
  } else sfx.swish();
}
function gameOver() {
  if (state !== 'play') return;
  state = 'over';
  overT = won ? 2.2 : 1.2;
  var base = Math.floor(scoreF),
    bonus = '';
  if (won) {
    // full before the meal ran out: a win bonus, more for strikes left and courses to spare
    var left = Math.max(0, Math.round(COURSES.length * COURSE_LEN - playT)),
      clean = (STRIKES - strikes) * 1500,
      spare = left * 30;
    base += 5000 + clean + spare;
    bonus = 'GOCHISOSAMA +5000<br>NO-OY +' + clean + ' &middot; TIME +' + spare;
    sfx.win();
  } else sfx.over();
  document.getElementById('bonus').innerHTML = bonus;
  document.getElementById('verdict').innerHTML = won
    ? 'GOCHISO-<br>SAMA!'
    : strikes >= STRIKES
      ? 'TOO MUCH<br>TREIF'
      : 'STILL<br>HUNGRY';
  score = Math.min(MAXSCORE, Math.round(base * LV.m));
  document.getElementById('mode').textContent =
    LV.n + ' x' + LV.m + (LV.m > 1 ? ' (' + base + ' x ' + LV.m + ')' : '');
  try {
    window.parent.postMessage({ type: 'arcade:score', score: score }, location.origin);
  } catch (e) {} // report to the arcade shell
  if (score > best) {
    best = score;
    try {
      localStorage.setItem('omakasher.best', String(best));
    } catch (e) {}
  }
  document.getElementById('final').textContent = String(score);
  document.getElementById('rank').textContent = won
    ? strikes === 0
      ? 'MASHGIACH'
      : 'SATISFIED GUEST'
    : strikes >= STRIKES
      ? 'OY VEY'
      : fill >= 75
        ? 'ALMOST FULL'
        : fill >= 40
          ? 'PECKISH'
          : 'STARVING';
  document.getElementById('full').textContent = String(Math.floor(fill));
  document.getElementById('course').textContent = String(ci + 1);
  document.getElementById('best').textContent = String(best);
  document.getElementById('misses').innerHTML = misses.length
    ? 'TREIF YOU ATE:<br>' +
      misses
        .map(function (m) {
          return '&middot; ' + m;
        })
        .join('<br>')
    : '';
  hud();
}

/* ---------- update ---------- */
function update(dt) {
  T += dt;
  var i, d;
  for (i = pops.length - 1; i >= 0; i--) {
    pops[i].life -= dt;
    pops[i].y -= 10 * dt;
    if (pops[i].life <= 0) pops.splice(i, 1);
  }
  for (i = parts.length - 1; i >= 0; i--) {
    var q = parts[i];
    q.life -= dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.vy += 160 * dt;
    if (q.life <= 0) parts.splice(i, 1);
  }
  for (i = gone.length - 1; i >= 0; i--) {
    var g = gone[i];
    g.t += dt;
    if (g.eat) {
      if (g.t > 0.3) gone.splice(i, 1);
      continue;
    }
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.vy += 120 * dt;
    g.rot += g.vr * dt;
    if (g.t > 1.2 || g.y > H + 30 || g.y < -40 || g.x < -40 || g.x > W + 40) gone.splice(i, 1);
  }
  for (i = trail.length - 1; i >= 0; i--) {
    trail[i].t -= dt;
    if (trail[i].t <= 0) trail.splice(i, 1);
  }
  if (state === 'over') {
    overT -= dt;
    if (overT <= 0 && elOver.hidden) elOver.hidden = false;
    return;
  }
  if (state !== 'play') return;
  music(dt);
  var ts = slowT > 0 ? 0.5 : 1; // tea slows the whole service
  playT += dt;
  courseT += dt;
  slowT = Math.max(0, slowT - dt);
  sakeT = Math.max(0, sakeT - dt);
  oyT = Math.max(0, oyT - dt);
  bannerT = Math.max(0, bannerT - dt);
  shakeT = Math.max(0, shakeT - dt);
  if (courseT >= COURSE_LEN) {
    nextCourse();
    if (state !== 'play') return;
  }
  spawnT -= dt * ts;
  if (spawnT <= 0 && courseT < COURSE_LEN - 1.2) {
    spawn();
    spawnT = gap() * rnd(0.75, 1.3);
    if (ci >= 3 && Math.random() < 0.18) spawn();
  }
  var step = (dt * ts) / travel();
  for (i = dishes.length - 1; i >= 0; i--) {
    d = dishes[i];
    d.p += step;
    if (d.lid && d.p > 0.62) d.lidT = Math.min(1, d.lidT + dt * 4);
    else if (d.lid && d.lidT > 0) d.lidT = Math.min(1, d.lidT + dt * 4);
    if (d.p >= 1) {
      dishes.splice(i, 1);
      eat(d);
      if (state !== 'play') return;
    }
  }
}

/* ---------- input: swipe to push, tap a lid to peek ---------- */
var drag = null;
function toWorld(e) {
  var r = cv.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}
function hitR(d) {
  return 13 * dishS(d.p) + 3;
}
function centre(d) {
  var s = dishS(d.p);
  return { x: laneX(d.l, d.p), y: dishY(d.p) - 13 * s };
}
function segHit(a, b, c, r) {
  var dx = b.x - a.x,
    dy = b.y - a.y,
    l = dx * dx + dy * dy,
    t = l ? clamp(((c.x - a.x) * dx + (c.y - a.y) * dy) / l, 0, 1) : 0,
    x = a.x + dx * t - c.x,
    y = a.y + dy * t - c.y;
  return x * x + y * y <= r * r;
}
stage.addEventListener('pointerdown', function (e) {
  if (state !== 'play') return;
  var w = toWorld(e);
  drag = { x: w.x, y: w.y, sx: w.x, sy: w.y, t: T, moved: 0, id: e.pointerId };
  try {
    stage.setPointerCapture(e.pointerId);
  } catch (err) {}
});
stage.addEventListener('pointermove', function (e) {
  if (!drag || e.pointerId !== drag.id || state !== 'play') return;
  var w = toWorld(e),
    a = { x: drag.x, y: drag.y },
    dx = w.x - a.x,
    dy = w.y - a.y;
  drag.moved += Math.hypot(dx, dy);
  trail.push({ x1: a.x, y1: a.y, x2: w.x, y2: w.y, t: 0.18 });
  if (drag.moved > 6) {
    for (var i = dishes.length - 1; i >= 0; i--) {
      var d = dishes[i];
      if (segHit(a, w, centre(d), hitR(d))) push(d, dx || 0.01, dy);
    }
  }
  drag.x = w.x;
  drag.y = w.y;
});
function release(e) {
  if (!drag || e.pointerId !== drag.id) return;
  if (state === 'play' && drag.moved < 6 && T - drag.t < 0.4) {
    // a tap: lift the nearest lid
    var best = null,
      bd = 1e9;
    dishes.forEach(function (d) {
      if (!d.lid || d.lidT > 0) return;
      var c = centre(d),
        q = Math.hypot(c.x - drag.sx, c.y - drag.sy);
      if (q < hitR(d) + 6 && q < bd) {
        bd = q;
        best = d;
      }
    });
    if (best) {
      best.lidT = 0.01;
      sfx.lid();
    }
  }
  drag = null;
}
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', function () {
  drag = null;
});

/* ---------- draw ---------- */
function drawDish(id, x, y, s, a, rot) {
  var w = 36 * s,
    h = 32 * s;
  ctx.save();
  ctx.globalAlpha = a == null ? 1 : a;
  if (rot) {
    ctx.translate(x, y - h / 2);
    ctx.rotate(rot);
    ctx.translate(-x, -(y - h / 2));
  }
  if (ok(dishImg))
    ctx.drawImage(
      dishImg,
      (id % COLS) * CELL_W,
      Math.floor(id / COLS) * CELL_H,
      CELL_W,
      CELL_H,
      x - w / 2,
      y - h + 0.9 * s,
      w,
      h,
    );
  else {
    ctx.fillStyle = '#eee';
    ctx.beginPath();
    ctx.ellipse(x, y - 6 * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
/* a black-and-red lacquer dome with a gold rim and knob */
function drawLid(x, y, s, lift, a) {
  var w = 15 * s,
    h = 12 * s,
    yy = y - 5 * s - lift * 14 * s;
  ctx.save();
  ctx.globalAlpha = (a == null ? 1 : a) * (1 - lift);
  ctx.fillStyle = '#1a0c0a';
  ctx.beginPath();
  ctx.ellipse(x, yy, w + 0.8, h + 0.8, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#8a1c1a';
  ctx.beginPath();
  ctx.ellipse(x, yy, w, h, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#b7302a';
  ctx.beginPath();
  ctx.ellipse(x - w * 0.35, yy - h * 0.55, w * 0.28, h * 0.22, -0.4, 0, Math.PI * 2);
  ctx.fill();
  px('#d9a640', x - w, yy - 0.8 * s, w * 2, 1.4 * s);
  px('#1a0c0a', x - 2.2 * s, yy - h - 2.2 * s, 4.4 * s, 2.6 * s);
  px('#d9a640', x - 1.6 * s, yy - h - 1.8 * s, 3.2 * s, 1.8 * s);
  if (lift === 0 && s > 0.6)
    txt('?', x, yy - h * 0.62, '#ffd257', Math.max(4, Math.round(6 * s)), 'center');
  ctx.restore();
}
function showName(d) {
  var n = LV.name;
  return n === 0 || (n < 1 && d.p >= n);
}
function draw() {
  ctx.save();
  if (shakeT > 0 && !reduceMotion) ctx.translate(rnd(-1.5, 1.5), rnd(-1, 1));
  if (ok(bgImg)) ctx.drawImage(bgImg, 0, 0, W, H);
  else {
    px('#3a2418', 0, 0, W, H);
    px('#a8643a', 30, 120, 100, 85);
  }
  // dishes, far ones first so nearer ones overlap them
  var list = dishes.slice().sort(function (a, b) {
      return a.p - b.p;
    }),
    sway = sakeT > 0 && !reduceMotion ? Math.sin(T * 3) : 0;
  for (var i = 0; i < list.length; i++) {
    var d = list[i],
      s = dishS(d.p),
      x = laneX(d.l, d.p) + sway * 2 * s,
      y = dishY(d.p),
      fade = Math.min(1, d.p * 6);
    ctx.save();
    ctx.globalAlpha = 0.25 * fade;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(x, y - 0.5, 14 * s, 3.2 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (!d.lid || d.lidT > 0.15) drawDish(d.id, x, y, s, fade);
    if (d.lid && d.lidT < 1) drawLid(x, y, s, d.lidT, fade);
    if (showName(d) && (!d.lid || d.lidT >= 1) && d.p > 0.18)
      txt(
        DISHES[d.id][0],
        x,
        y + 1,
        typeof DISHES[d.id][1] === 'string' ? '#9fd8ff' : '#fff3dc',
        4,
        'center',
      );
  }
  for (i = 0; i < gone.length; i++) {
    var g = gone[i];
    if (g.eat) {
      drawDish(g.id, g.x, g.y - g.t * 20, g.s * (1 - g.t * 2.2), 1 - g.t * 3);
      continue;
    }
    drawDish(g.id, g.x, g.y, g.s, 1 - g.t / 1.2, g.rot);
    if (g.lid) drawLid(g.x, g.y, g.s, 0, 1 - g.t / 1.2);
  }
  if (ok(handsImg)) ctx.drawImage(handsImg, 0, HANDS_Y / SC, W, handsImg.naturalHeight / SC);
  ctx.restore();
  // swipe trail
  for (i = 0; i < trail.length; i++) {
    var t = trail[i];
    ctx.strokeStyle = 'rgba(255,243,220,' + t.t / 0.18 + ')';
    ctx.lineWidth = (2.4 * t.t) / 0.18 + 0.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t.x1, t.y1);
    ctx.lineTo(t.x2, t.y2);
    ctx.stroke();
  }
  for (i = 0; i < parts.length; i++) {
    var q = parts[i];
    px(q.c, Math.round(q.x), Math.round(q.y), 1, 1);
  }
  if (slowT > 0) {
    ctx.fillStyle = 'rgba(120,190,255,' + 0.1 * Math.min(1, slowT) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (oyT > 0) {
    ctx.fillStyle = 'rgba(200,40,30,' + (0.25 * oyT) / 1.6 + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (state === 'play' || state === 'over') drawHud();
  for (i = 0; i < pops.length; i++) {
    var p = pops[i];
    ctx.globalAlpha = Math.min(1, (p.life / p.max) * 2);
    txt(p.txt, p.x, p.y, p.c, p.s, 'center');
  }
  ctx.globalAlpha = 1;
}
function drawHud() {
  var c = COURSES[ci];
  // the course card
  px('#000', 4, 15, 152, 25);
  px('#2a1710', 5, 16, 150, 23);
  px('#d9a640', 5, 16, 150, 1);
  txt(ci + 1 + '/8 ' + c.n, 8, 19, '#ffd257', 6);
  txt(c.s.toUpperCase(), 8, 28, '#e8cfa8', 4);
  for (var k = 0; k < 8; k++)
    px(k < ci ? '#d9a640' : k === ci ? '#ffd257' : '#5a3a28', 115 + k * 5, 29, 4, 4);
  px('#5a3a28', 5, 37, 150, 2);
  px('#ffd257', 5, 37, Math.round(150 * Math.min(1, courseT / COURSE_LEN)), 2);
  // the belly: the goal
  px('#000', 4, 43, 152, 13);
  px('#2a1710', 5, 44, 150, 11);
  txt('FULL', 8, 47, '#e8cfa8', 5);
  var bw = 104,
    bx = 30;
  px('#120b08', bx, 46, bw, 7);
  px(fill >= 75 ? '#8fd14f' : '#d9a640', bx, 46, Math.round((bw * fill) / GOAL), 7);
  for (k = 1; k < 4; k++) px('#2a1710', bx + Math.round((bw * k) / 4), 46, 1, 7);
  txt(Math.floor(fill) + '%', 152, 47, '#fff3dc', 5, 'right');
  // strikes and combo
  for (k = 0; k < STRIKES; k++) {
    var sx = 8 + k * 11,
      used = k < strikes;
    px('#000', sx, 59, 9, 9);
    px(used ? '#c8322f' : '#3a2418', sx + 1, 60, 7, 7);
    if (used) {
      px('#fff3dc', sx + 2, 61, 1, 1);
      px('#fff3dc', sx + 3, 62, 1, 1);
      px('#fff3dc', sx + 4, 63, 1, 1);
      px('#fff3dc', sx + 5, 64, 1, 1);
      px('#fff3dc', sx + 5, 61, 1, 1);
      px('#fff3dc', sx + 2, 64, 1, 1);
      px('#fff3dc', sx + 4, 62, 1, 1);
    } else txt('OY', sx + 1, 61.5, '#7a5a48', 3);
  }
  txt('x' + combo, 48, 60, combo > 1 ? '#ffd257' : '#7a5a48', 6);
  var fx = 152;
  if (sakeT > 0) {
    txt('SAKE x2 ' + Math.ceil(sakeT), fx, 60, '#ffd257', 4, 'right');
    fx -= 0;
  }
  if (slowT > 0) txt('TEA ' + Math.ceil(slowT), fx, sakeT > 0 ? 66 : 60, '#9fd8ff', 4, 'right');
  if (bannerT > 0 && state === 'play') {
    var a = Math.min(1, bannerT * 2);
    ctx.globalAlpha = a;
    px('#000', 14, 84, 132, 26);
    px('#8a1c1a', 15, 85, 130, 24);
    px('#d9a640', 15, 85, 130, 1);
    px('#d9a640', 15, 108, 130, 1);
    txt('COURSE ' + (ci + 1), 80, 89, '#ffd257', 6, 'center');
    txt(c.n + ' · ' + c.s.toUpperCase(), 80, 99, '#fff3dc', 4, 'center');
    ctx.globalAlpha = 1;
  }
}

/* ---------- loop ---------- */
var last = 0;
function frame(ts) {
  var dt = Math.min(0.05, (ts - last) / 1000 || 0);
  last = ts;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
window.addEventListener('keydown', function (e) {
  var k = e.key;
  if (k === ' ' || k === 'Enter') {
    if (state === 'title' || (state === 'over' && overT <= 0)) {
      e.preventDefault();
      startGame();
    }
  } else if (k === 'm' || k === 'M') toggleMute();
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
    LV = LEVELS[+b.getAttribute('data-level')] || LEVELS[0];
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
