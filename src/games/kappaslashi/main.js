// Kappaslashi: one day on Kappabashi, the kitchen-knife street, hunting for a gift knife. Walk
// between real shops (each with its hours and its twist), test their knives on daikon and
// styrofoam by cutting each into EXACTLY the number of pieces asked before the timer runs out,
// then buy the one you'll give. Seen through your own eyes: your hand holds the knife.
// The knives, shops, objects and days are data in data.js; the cutting maths is geometry.js.
// This module has, in order: the world, state, the day (street and shops), the test cuts, input,
// drawing (which only reads the state), sound, and the HTML overlays.
// Built into one inline script by tools/build-games.mjs.
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, lerp, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import {
  BUDGET,
  DAY_END,
  DAY_START,
  KNIVES,
  LEVELS,
  OBJECTS,
  REACTIONS,
  SHOPS,
  TEST_MINUTES,
  TESTS_PER_SESSION,
} from './data.js';
import { area, centroid, cut, ellipse } from './geometry.js';

/* ---------- the world ---------- */

/** The world is 320x480, drawn at 2x on the 640x960 canvas. */
const W = 320;
const H = 480;
const SCALE = 2;
/** Where the thing being cut sits on the board. */
const OBJ_X = 160;
const OBJ_Y = 262;
/** A press that moves less than this (world px) is a tap. */
const TAP_MAX = 10;
/** How far apart the two sides of a cut drift, in world px. */
const SPREAD = 3;
/** Seconds the result of a test cut stays up before the next. */
const DONE_TIME = 1.1;
/** The score never goes above this. */
const MAX_SCORE = 200000;
/** Points for a test cut: per piece asked, per second left, for par, for even pieces (at best). */
const PIECE_POINTS = 100;
const SECOND_POINTS = 15;
const PAR_POINTS = 150;
const EVEN_POINTS = 200;
/** Gift points: per point of the knife's gift rating, for engraving, per ¥ left over. */
const GIFT_POINTS = 60;
const ENGRAVE_POINTS = 1500;
const YEN_PER_POINT = 10;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
const stage = document.getElementById('stage');
const $ = (id) => document.getElementById(id);
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();
const best = bestScore('kappaslashi.best');

const knifeById = Object.fromEntries(KNIVES.map((k) => [k.id, k]));

/* ---------- state ---------- */

const game = {
  /** 'title' | 'street' | 'shop' | 'cut' | 'result' | 'over' */
  mode: 'title',
  level: LEVELS[0],
  /** seconds since the page loaded (never reset) */
  clock: 0,
  /** the time of day, in minutes after midnight */
  minutes: DAY_START,
  yen: BUDGET,
  /** points from test cuts so far */
  testPoints: 0,
  testsDone: 0,
  /** best test-session points per knife id: knowing the knife makes it a better gift */
  mastery: {},
  /** Seisuke's real closing time today (it only shows once you get there) */
  seisukeClose: DAY_END,
  seisukeKnown: false,
  /** the shop you're in, the knives on its counter, and whether you've asked to see others */
  shop: null,
  stock: [],
  rerolled: false,
  /** the line under the street heading */
  streetSay: '',
  /** the test session: the knife, the cuts done ({ ok, points, line }) and the current one */
  knife: null,
  session: [],
  test: null,
  /** the gift, once bought: { knife, shop, price } */
  gift: null,
  best: best.read(),
  /** floating text, crumbs, the last cut's flash, the chop flash, screen shake */
  pops: [],
  crumbs: [],
  flash: null,
  chop: null,
  shake: 0,
};

/* ---------- small helpers ---------- */

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function shuffle(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function hhmm(minutes) {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${String(h)}:${String(m).padStart(2, '0')}`;
}

function yen(n) {
  return `¥${Math.round(n).toLocaleString('en-US')}`;
}

function priceAt(knife, shop) {
  return Math.round((knife.price * shop.priceMul) / 1000) * 1000;
}

function closeOf(shop) {
  return shop.id === 'seisuke' ? game.seisukeClose : shop.close;
}

/* ---------- the things you cut: outlines, in the object's own coordinates ---------- */

function roundedRect(w, h, r, steps) {
  const out = [];
  const corners = [
    [w / 2 - r, -h / 2 + r, -Math.PI / 2],
    [w / 2 - r, h / 2 - r, 0],
    [-w / 2 + r, h / 2 - r, Math.PI / 2],
    [-w / 2 + r, -h / 2 + r, Math.PI],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (i / steps) * (Math.PI / 2);
      out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    }
  }
  return out;
}

function daikonOutline() {
  // a whole radish lying sideways: fat rounded shoulder on the left, tapering to a tip
  const top = [];
  const bottom = [];
  const x0 = -118;
  const x1 = 112;
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const x = lerp(x0, x1, t);
    const hw = 3 + 29 * (1 - t ** 1.8);
    top.push({ x, y: -hw });
    bottom.push({ x, y: hw });
  }
  const cap = [];
  for (let i = 1; i < 8; i++) {
    const a = Math.PI / 2 + (i / 8) * Math.PI;
    cap.push({ x: x0 + Math.cos(a) * 12, y: Math.sin(a) * 32 });
  }
  return [...top, ...bottom.reverse(), ...cap];
}

function outline(shape) {
  switch (shape) {
    case 'log':
      return roundedRect(212, 62, 10, 4);
    case 'block':
      return [
        { x: -76, y: -56 },
        { x: 76, y: -56 },
        { x: 76, y: 56 },
        { x: -76, y: 56 },
      ];
    case 'whole':
      return daikonOutline();
    case 'round':
      return ellipse(66, 66, 36);
    case 'cylinder':
      return roundedRect(206, 68, 33, 6);
    case 'ell':
      return [
        { x: -82, y: -72 },
        { x: -14, y: -72 },
        { x: -14, y: 12 },
        { x: 82, y: 12 },
        { x: 82, y: 72 },
        { x: -82, y: 72 },
      ];
    default:
      return roundedRect(100, 60, 8, 3);
  }
}

/* ---------- the day: street and shops ---------- */

function startDay(level) {
  unlockAudio();
  Object.assign(game, {
    level,
    minutes: DAY_START,
    yen: BUDGET,
    testPoints: 0,
    testsDone: 0,
    mastery: {},
    seisukeClose: pick([17 * 60, 17 * 60 + 30, 18 * 60]),
    seisukeKnown: false,
    shop: null,
    gift: null,
    pops: [],
    crumbs: [],
    flash: null,
    chop: null,
    streetSay: `${level.day} 10:00. Five knife shops, one gift, ${yen(BUDGET)}.`,
  });
  goStreet();
}

/** Whether you can get to `shop` from here, and what its button says. */
function shopStatus(shop) {
  const arrive = game.minutes + game.level.walk;
  if (shop.perk === 'rare' && game.level.day === 'SUNDAY')
    return { go: false, label: 'CLOSED SUNDAYS' };
  const close = closeOf(shop);
  const shownClose =
    shop.id === 'seisuke' && !game.seisukeKnown ? `~${hhmm(18 * 60)}?` : hhmm(close);
  const guessing = shop.id === 'seisuke' && !game.seisukeKnown;
  if (arrive >= (guessing ? shop.close : close)) return { go: false, label: 'CLOSED' };
  if (arrive >= DAY_END) return { go: false, label: 'CLOSED' };
  if (arrive < shop.open) return { go: true, label: `OPENS ${hhmm(shop.open)}` };
  return { go: true, label: `OPEN TILL ${shownClose}` };
}

function goStreet() {
  game.mode = 'street';
  game.shop = null;
  const reachable = SHOPS.some((s) => shopStatus(s).go);
  if (!reachable || game.minutes >= DAY_END) {
    endDay();
    return;
  }
  showStreet();
}

function enterShop(shop) {
  if (!shopStatus(shop).go) return;
  game.minutes += game.level.walk;
  if (shop.id === 'seisuke') game.seisukeKnown = true;
  if (game.minutes < shop.open) game.minutes = shop.open; // wait outside for the shutter to go up
  if (game.minutes >= closeOf(shop)) {
    beep(150, 0.3, 'sawtooth', 0.07, -50);
    game.streetSay = `${shop.name} shut at ${hhmm(closeOf(shop))}. Their hours vary! Time lost.`;
    goStreet();
    return;
  }
  game.shop = shop;
  game.rerolled = false;
  game.stock = shuffle(shop.stock).slice(0, shop.shows);
  game.mode = 'shop';
  beep(660, 0.06, 'triangle', 0.06);
  beep(880, 0.08, 'triangle', 0.06, 0, 0.07);
  showShop(shop.hello);
}

function reroll() {
  if (!game.shop || game.shop.perk !== 'reroll' || game.rerolled) return;
  game.rerolled = true;
  const others = game.shop.stock.filter((id) => !game.stock.includes(id));
  game.stock = shuffle([...others, ...shuffle(game.stock)]).slice(0, game.shop.shows);
  showShop('Ah, then let me bring out the back room...');
}

function buy(id) {
  const knife = knifeById[id];
  const shop = game.shop;
  if (!knife || !shop) return;
  const price = priceAt(knife, shop);
  if (price > game.yen) return;
  game.yen -= price;
  game.gift = { knife, shop, price };
  beep(523, 0.1, 'square', 0.07);
  beep(659, 0.1, 'square', 0.07, 0, 0.1);
  beep(784, 0.2, 'square', 0.07, 0, 0.2);
  endDay();
}

/* ---------- test cuts ---------- */

function startSession(id) {
  const knife = knifeById[id];
  const shop = game.shop;
  if (!knife || !shop || game.minutes + TEST_MINUTES > closeOf(shop)) return;
  game.minutes += TEST_MINUTES;
  game.knife = knife;
  game.session = [];
  game.mode = 'cut';
  hideOverlays();
  nextTest();
}

function nextTest() {
  const level = game.level;
  const maxTier = Math.min(2, Math.floor(game.testsDone / level.tierAt));
  const pool = OBJECTS.filter((o) => o.tier <= maxTier);
  const hard = pool.filter((o) => o.tier === maxTier);
  const obj = Math.random() < 0.5 ? pick(hard) : pick(pool);
  const target = pick(obj.targets);
  const shop = game.shop;
  const time =
    level.time + game.knife.time + (shop && shop.perk === 'balance' ? 3 : 0) + target * 0.6;
  game.test = {
    obj,
    target,
    par: obj.par(target),
    pieces: [{ poly: outline(obj.shape), ox: 0, oy: 0 }],
    angle: (Math.random() - 0.5) * 0.3 * (obj.tier > 0 ? 1 : 0),
    spin: obj.tier > 0 ? level.spin * (Math.random() < 0.5 ? -1 : 1) : 0,
    time,
    timeMax: time,
    cuts: 0,
    stuck: 0,
    /** null while cutting, then { ok, line } */
    done: null,
    doneTime: 0,
    drag: null,
    full: Math.abs(area(outline(obj.shape))),
  };
  game.flash = null;
  game.chop = null;
}

/** The world point `p` in the frame of the object's pieces (it may be turning). */
function toLocal(p, t) {
  const dx = p.x - OBJ_X;
  const dy = p.y - OBJ_Y;
  const c = Math.cos(-t.angle);
  const s = Math.sin(-t.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

/** The blade that a swipe from `a` toward `b` really makes with this knife: reach and pull. */
function bladeLine(a, b) {
  const knife = game.knife;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const steer = (knife.steer * Math.PI) / 180;
  const ang = Math.atan2(dy, dx) + steer;
  const reach = Math.min(len, knife.reach);
  return {
    a,
    b: { x: a.x + Math.cos(ang) * reach, y: a.y + Math.sin(ang) * reach },
    ang,
    full: { x: a.x + Math.cos(ang) * knife.reach, y: a.y + Math.sin(ang) * knife.reach },
    short: len > knife.reach,
  };
}

/** Cuts every piece the world segment a-b passes right through. Returns how many it cut. */
function slice(a, b) {
  const t = game.test;
  const la = toLocal(a, t);
  const lb = toLocal(b, t);
  const nx = -(lb.y - la.y);
  const ny = lb.x - la.x;
  const nl = Math.hypot(nx, ny) || 1;
  let cutCount = 0;
  const next = [];
  for (const piece of t.pieces) {
    const pa = { x: la.x - piece.ox, y: la.y - piece.oy };
    const pb = { x: lb.x - piece.ox, y: lb.y - piece.oy };
    const parts = cut(piece.poly, pa, pb);
    if (!parts) {
      next.push(piece);
      continue;
    }
    cutCount++;
    for (const poly of parts) {
      const c = centroid(poly);
      const side = Math.sign((c.x - pa.x) * nx + (c.y - pa.y) * ny) || 1;
      next.push({
        poly,
        ox: piece.ox + (side * SPREAD * nx) / nl,
        oy: piece.oy + (side * SPREAD * ny) / nl,
      });
    }
  }
  t.pieces = next;
  return cutCount;
}

/** Would a longer blade along this line have cut something? (for "blade too short") */
function wouldCut(line) {
  const far = {
    x: line.a.x + (line.full.x - line.a.x) * 3,
    y: line.a.y + (line.full.y - line.a.y) * 3,
  };
  const back = {
    x: line.a.x - (line.full.x - line.a.x) * 2,
    y: line.a.y - (line.full.y - line.a.y) * 2,
  };
  const t = game.test;
  const la = toLocal(back, t);
  const lb = toLocal(far, t);
  return t.pieces.some((p) =>
    cut(p.poly, { x: la.x - p.ox, y: la.y - p.oy }, { x: lb.x - p.ox, y: lb.y - p.oy }),
  );
}

function afterCut(n, a, b) {
  const t = game.test;
  const mat = t.obj.mat;
  if (n === 0) return;
  t.cuts++;
  burst(a, b, mat);
  const stick =
    game.shop && game.shop.perk === 'sharp' ? 0 : game.knife.stick[mat === 'daikon' ? 0 : 1];
  if (stick > 0) {
    t.stuck = stick;
    pop('STUCK!', (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, '#ff9a4a');
    beep(110, 0.18, 'triangle', 0.08);
  }
  const count = t.pieces.length;
  if (count === t.target) finishTest(true, 'EXACT!');
  else if (count > t.target) finishTest(false, `TOO MANY: ${String(count)}/${String(t.target)}`);
}

function swipe(a, b) {
  const t = game.test;
  const line = bladeLine(a, b);
  const n = slice(line.a, line.b);
  game.flash = { a: line.a, b: line.b, t: 0.25, hit: n > 0 };
  if (n > 0) {
    beep(t.obj.mat === 'daikon' ? 1100 : 700, 0.09, 'sawtooth', 0.05, -500);
  } else if (line.short && wouldCut(line)) {
    pop('BLADE TOO SHORT', line.b.x, line.b.y - 8, '#ff7a6a');
    beep(220, 0.08, 'square', 0.05);
  } else {
    beep(330, 0.05, 'triangle', 0.04);
  }
  afterCut(n, line.a, line.b);
}

function tap(p) {
  if (!game.knife.chop) {
    pop('SWIPE ACROSS', p.x, p.y - 8, '#9fd8ff');
    return;
  }
  const a = { x: p.x, y: OBJ_Y - 150 };
  const b = { x: p.x, y: OBJ_Y + 150 };
  const n = slice(a, b);
  game.chop = { x: p.x, t: 0.2 };
  game.flash = { a, b, t: 0.25, hit: n > 0 };
  beep(n > 0 ? 260 : 180, 0.08, 'square', 0.08, -90);
  if (n > 0 && !reduceMotion) game.shake = 0.12;
  afterCut(n, { x: p.x, y: OBJ_Y - 60 }, { x: p.x, y: OBJ_Y + 60 });
}

function evenness(t) {
  const areas = t.pieces.map((p) => Math.abs(area(p.poly)));
  return Math.min(...areas) / Math.max(...areas);
}

function finishTest(ok, why) {
  const t = game.test;
  if (t.done) return;
  let points = 0;
  let line;
  const name = `${t.obj.mat === 'daikon' ? 'DAIKON' : 'FOAM'} x${String(t.target)}`;
  if (ok) {
    const secs = Math.ceil(t.time);
    const par = t.cuts <= t.par;
    const even = Math.round(EVEN_POINTS * evenness(t));
    points = t.target * PIECE_POINTS + secs * SECOND_POINTS + (par ? PAR_POINTS : 0) + even;
    line = `${name} OK +${String(points)}${par ? ' PAR' : ''}`;
    beep(784, 0.08, 'square', 0.06);
    beep(1047, 0.12, 'square', 0.06, 0, 0.08);
  } else {
    line = `${name} ${why}`;
    beep(170, 0.35, 'sawtooth', 0.07, -60);
    if (!reduceMotion) game.shake = 0.25;
  }
  t.done = { ok, why, points };
  t.doneTime = DONE_TIME;
  t.drag = null;
  game.session.push({ ok, points, line });
}

function endSession() {
  const total = game.session.reduce((s, r) => s + r.points, 0);
  const id = game.knife.id;
  game.testPoints += total;
  game.testsDone++;
  game.mastery[id] = Math.max(game.mastery[id] || 0, total);
  game.mode = 'result';
  showResult(total);
}

function afterResult() {
  if (game.shop && game.minutes < closeOf(game.shop) && game.minutes < DAY_END) {
    game.mode = 'shop';
    showShop('Well? How did it feel?');
  } else {
    game.streetSay = game.shop
      ? `${game.shop.name} pulls the shutter down behind you.`
      : 'Back on the street.';
    goStreet();
  }
}

/* ---------- the end of the day ---------- */

function giftScore() {
  const g = game.gift;
  if (!g) return 0;
  const engrave = g.shop.perk === 'sharp' ? ENGRAVE_POINTS : 0;
  return Math.round(
    g.knife.gift * GIFT_POINTS * g.shop.giftMul +
      engrave +
      0.5 * (game.mastery[g.knife.id] || 0) +
      game.yen / YEN_PER_POINT,
  );
}

function endDay() {
  const gift = giftScore();
  const base = game.testPoints + gift;
  const score = Math.min(MAX_SCORE, Math.round(base * game.level.m));
  game.mode = 'over';
  if (score > game.best) {
    game.best = score;
    best.save(score);
  }
  reportScore(score);
  showOver(score, base, gift);
}

/* ---------- the frame ---------- */

function update(dt) {
  game.clock += dt;
  game.shake = Math.max(0, game.shake - dt);
  if (game.flash) {
    game.flash.t -= dt;
    if (game.flash.t <= 0) game.flash = null;
  }
  if (game.chop) {
    game.chop.t -= dt;
    if (game.chop.t <= 0) game.chop = null;
  }
  for (const p of game.pops) {
    p.t -= dt;
    p.y -= 14 * dt;
  }
  game.pops = game.pops.filter((p) => p.t > 0);
  for (const c of game.crumbs) {
    c.t -= dt;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    c.vy += 160 * dt;
  }
  game.crumbs = game.crumbs.filter((c) => c.t > 0);

  if (game.mode !== 'cut') return;
  const t = game.test;
  t.angle += t.spin * dt;
  if (t.done) {
    t.doneTime -= dt;
    if (t.doneTime <= 0) {
      if (game.session.length >= TESTS_PER_SESSION) endSession();
      else nextTest();
    }
    return;
  }
  t.stuck = Math.max(0, t.stuck - dt);
  t.time -= dt;
  if (t.time <= 0) {
    t.time = 0;
    finishTest(false, `TIME UP: ${String(t.pieces.length)}/${String(t.target)}`);
  }
}

/* ---------- input ---------- */

function worldPoint(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

stage.addEventListener('pointerdown', (e) => {
  unlockAudio();
  if (game.mode !== 'cut') return;
  const t = game.test;
  if (t.done || t.stuck > 0) return;
  const p = worldPoint(e);
  t.drag = { id: e.pointerId, a: p, b: p };
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {
    /* the pointer is already gone: the drag just ends early */
  }
});

stage.addEventListener('pointermove', (e) => {
  if (game.mode !== 'cut') return;
  const t = game.test;
  if (!t.drag || t.drag.id !== e.pointerId) return;
  t.drag.b = worldPoint(e);
});

stage.addEventListener('pointerup', (e) => {
  if (game.mode !== 'cut') return;
  const t = game.test;
  if (!t.drag || t.drag.id !== e.pointerId) return;
  const { a } = t.drag;
  const b = worldPoint(e);
  t.drag = null;
  if (t.done || t.stuck > 0) return;
  if (Math.hypot(b.x - a.x, b.y - a.y) < TAP_MAX) tap(a);
  else swipe(a, b);
});

stage.addEventListener('pointercancel', (e) => {
  if (game.mode === 'cut' && game.test.drag && game.test.drag.id === e.pointerId)
    game.test.drag = null;
});

const toggleMute = muteButton($('mute'));
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') toggleMute();
});

/* ---------- effects ---------- */

function pop(text, x, y, c) {
  game.pops.push({ text, x: clamp(x, 40, W - 40), y: clamp(y, 60, H - 30), c, t: 1 });
}

function burst(a, b, mat) {
  if (reduceMotion) return;
  for (let i = 0; i < 14; i++) {
    const k = Math.random();
    game.crumbs.push({
      x: lerp(a.x, b.x, k),
      y: lerp(a.y, b.y, k),
      vx: (Math.random() - 0.5) * 80,
      vy: -30 - Math.random() * 60,
      t: 0.5 + Math.random() * 0.3,
      c: mat === 'daikon' ? '#e9f6ff' : '#ffffff',
    });
  }
}

/* ---------- drawing: knives and your hand ---------- */

/*
  Blade outlines: x along the blade (0 at the heel, 1 at the tip, scaled by the blade length),
  y in px for a 100-unit tall reference (the edge is y = 0, the spine is negative).
*/
const BLADES = {
  nakiri: [
    [0, 0],
    [1, 0],
    [1, -22],
    [0, -22],
  ],
  gyuto: [
    [0, 0],
    [0.7, 0],
    [0.9, -4],
    [1, -11],
    [0.6, -18],
    [0, -19],
  ],
  bunka: [
    [0, 0],
    [0.8, 0],
    [1, -9],
    [0.86, -20],
    [0, -20],
  ],
  yanagi: [
    [0, 0],
    [0.86, 0],
    [1, -6],
    [0, -9],
  ],
  usuba: [
    [0, 0],
    [0.92, 0],
    [1, -7],
    [0.97, -18],
    [0.86, -24],
    [0, -24],
  ],
  deba: [
    [0, 0],
    [0.66, 0],
    [1, -6],
    [0.22, -28],
    [0, -28],
  ],
  petty: [
    [0, 0],
    [0.8, 0],
    [1, -5],
    [0.6, -11],
    [0, -12],
  ],
  chuka: [
    [0, 0],
    [1, 0],
    [1, -44],
    [0, -44],
  ],
};

/** A knife with its edge from (0,0) along +x for `len` px, in the current transform. */
function drawKnifeShape(g, id, len) {
  const blade = BLADES[id] || BLADES.gyuto;
  const h = Math.min(...blade.map((p) => p[1]));
  g.beginPath();
  blade.forEach(([x, y], i) => {
    if (i === 0) g.moveTo(x * len, y);
    else g.lineTo(x * len, y);
  });
  g.closePath();
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#eef4f8');
  grad.addColorStop(0.25, '#c3ced8');
  grad.addColorStop(1, '#7d8b99');
  g.fillStyle = grad;
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = '#2a323c';
  g.stroke();
  // the bright edge
  g.strokeStyle = '#ffffff';
  g.beginPath();
  g.moveTo(1, -1);
  g.lineTo(len * 0.86, -1);
  g.stroke();
  // handle: a wa-handle with a dark ferrule, centred on the spine half
  const hy = Math.max(h, -14) / 2 - 1;
  g.fillStyle = '#1c1c1c';
  g.fillRect(-9, hy - 5, 9, 10);
  g.fillStyle = id === 'chuka' ? '#5a3418' : '#8a5a30';
  g.fillRect(-48, hy - 4.5, 39, 9);
  g.fillStyle = '#ffffff22';
  g.fillRect(-48, hy - 4.5, 39, 2);
  g.strokeStyle = '#2a1a0c';
  g.strokeRect(-48, hy - 4.5, 48, 9);
  return hy;
}

/** Your forearm, hand and the knife, the handle at (x, y), the blade pointing at `ang`. */
function drawHand(id, x, y, ang, len) {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  // the grip, in world space
  const gx = x - c * 26;
  const gy = y - s * 26;
  // your arm comes in from the bottom-right corner
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#121a33';
  ctx.lineWidth = 34;
  ctx.beginPath();
  ctx.moveTo(W + 40, H + 70);
  ctx.lineTo(gx + 10, gy + 14);
  ctx.stroke();
  ctx.strokeStyle = '#25356a';
  ctx.lineWidth = 30;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // keep the spine away from you: flip so the blade body sits on the far side
  if (c < 0) ctx.scale(1, -1);
  const hy = drawKnifeShape(ctx, id, len);
  ctx.restore();

  // the hand: palm over the handle, a pinch at the bolster
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  if (c < 0) ctx.scale(1, -1);
  ctx.fillStyle = '#f0c49c';
  ctx.strokeStyle = '#7a4a2a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(-26, hy + 2, 15, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(-6, hy - 6, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** The knife's picture for the shop counter, drawn once per knife. */
const cardArt = {};
function knifeArt(id) {
  if (cardArt[id]) return cardArt[id];
  const knife = knifeById[id];
  const c = document.createElement('canvas');
  c.width = 240;
  c.height = 80;
  const g = c.getContext('2d');
  g.scale(1, 1);
  g.translate(56, 60);
  drawKnifeShape(g, id, knife.reach * 0.82);
  let url;
  try {
    url = c.toDataURL();
  } catch {
    url = '';
  }
  cardArt[id] = url;
  return url;
}

/* ---------- drawing: places ---------- */

function drawStreet() {
  // first person, standing in the middle of the street looking down it
  const vx = 160;
  const vy = 190;
  const sky = ctx.createLinearGradient(0, 0, 0, vy);
  sky.addColorStop(0, '#7fb6e6');
  sky.addColorStop(1, '#ffe2b0');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, vy);
  ctx.fillStyle = '#5b5f66';
  ctx.beginPath();
  ctx.moveTo(vx - 6, vy);
  ctx.lineTo(vx + 6, vy);
  ctx.lineTo(W + 80, H);
  ctx.lineTo(-80, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f4f1ea';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const k0 = (i + ((game.clock * 0.15) % 1)) / 6;
    const k1 = k0 + 0.06;
    ctx.beginPath();
    ctx.moveTo(vx, lerp(vy, H, k0 ** 2));
    ctx.lineTo(vx, lerp(vy, H, k1 ** 2));
    ctx.stroke();
  }
  // shopfronts on both sides, nearest biggest
  const sides = [
    [SHOPS[0], SHOPS[2], SHOPS[4]],
    [SHOPS[1], SHOPS[3]],
  ];
  sides.forEach((row, side) => {
    row.forEach((shop, i) => {
      const k0 = 0.35 + i * 0.22;
      const k1 = k0 + 0.2;
      const xNear = side === 0 ? lerp(vx - 8, -70, k1) : lerp(vx + 8, W + 70, k1);
      const xFar = side === 0 ? lerp(vx - 8, -70, k0) : lerp(vx + 8, W + 70, k0);
      const topNear = lerp(vy - 20, -40, k1);
      const topFar = lerp(vy - 20, -40, k0);
      const botNear = lerp(vy + 4, H - 40, k1);
      const botFar = lerp(vy + 4, H - 40, k0);
      ctx.fillStyle = shop.color;
      ctx.beginPath();
      ctx.moveTo(xFar, topFar);
      ctx.lineTo(xNear, topNear);
      ctx.lineTo(xNear, botNear);
      ctx.lineTo(xFar, botFar);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#00000088';
      ctx.stroke();
      // noren curtain and a glowing window of knives
      ctx.fillStyle = '#f4f1ea22';
      ctx.beginPath();
      ctx.moveTo(xFar, lerp(topFar, botFar, 0.45));
      ctx.lineTo(xNear, lerp(topNear, botNear, 0.45));
      ctx.lineTo(xNear, lerp(topNear, botNear, 0.6));
      ctx.lineTo(xFar, lerp(topFar, botFar, 0.6));
      ctx.closePath();
      ctx.fill();
    });
  });
  // the giant chef's head at the far end
  ctx.fillStyle = '#f4f1ea';
  ctx.beginPath();
  ctx.arc(vx, vy - 34, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(vx - 12, vy - 62, 24, 16);
  ctx.fillStyle = '#e8c891';
  ctx.beginPath();
  ctx.arc(vx, vy - 30, 9, 0, Math.PI * 2);
  ctx.fill();
}

function drawShopInside() {
  const shop = game.shop;
  ctx.fillStyle = '#3a2618';
  ctx.fillRect(0, 0, W, H);
  // racks of knives on the back wall
  for (let row = 0; row < 6; row++) {
    const y = 50 + row * 30;
    ctx.fillStyle = '#5a3a22';
    ctx.fillRect(10, y + 18, W - 20, 4);
    for (let i = 0; i < 12; i++) {
      const x = 22 + i * 24 + (row % 2) * 8;
      ctx.fillStyle = '#c3ced8';
      ctx.fillRect(x, y, 3, 16);
      ctx.fillStyle = '#8a5a30';
      ctx.fillRect(x, y + 12, 3, 6);
    }
  }
  // the shopkeeper, facing you
  const c = shop ? shop.color : '#666';
  ctx.fillStyle = c;
  ctx.fillRect(110, 270, 100, 120);
  ctx.fillStyle = '#f0c49c';
  ctx.beginPath();
  ctx.arc(160, 248, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1c1c';
  ctx.fillRect(146, 244, 6, 4);
  ctx.fillRect(168, 244, 6, 4);
  // the glass counter, your side
  ctx.fillStyle = '#9fd8ff55';
  ctx.fillRect(0, 360, W, 120);
  ctx.fillStyle = '#e8f6ff';
  ctx.fillRect(0, 358, W, 3);
}

function drawBoard() {
  ctx.fillStyle = '#1f252c';
  ctx.fillRect(0, 0, W, H);
  // the hinoki board, a little narrower at the far edge
  ctx.fillStyle = '#e8c891';
  ctx.beginPath();
  ctx.moveTo(26, 104);
  ctx.lineTo(W - 26, 104);
  ctx.lineTo(W - 6, 440);
  ctx.lineTo(6, 440);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d4b07a';
  ctx.lineWidth = 1;
  for (let i = 1; i < 14; i++) {
    const y = 104 + i * 24;
    ctx.beginPath();
    ctx.moveTo(lerp(26, 6, (y - 104) / 336) + 4, y + Math.sin(i) * 3);
    ctx.lineTo(lerp(W - 26, W - 6, (y - 104) / 336) - 4, y - Math.sin(i * 1.7) * 3);
    ctx.stroke();
  }
  ctx.fillStyle = '#b48a52';
  ctx.fillRect(6, 440, W - 12, 8);
}

/* ---------- drawing: the pieces ---------- */

function tracePoly(poly) {
  ctx.beginPath();
  poly.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
  }
  return hit;
}

/** The surface of the whole object, in its own coordinates (drawn clipped to each piece). */
function drawTexture(shape, mat) {
  if (mat === 'daikon') {
    ctx.fillStyle = '#f7f4ea';
    ctx.fillRect(-130, -90, 260, 180);
    if (shape === 'round') {
      ctx.strokeStyle = '#e6e1cf';
      for (let r = 10; r < 66; r += 11) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#d8e8c0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 63, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    } else {
      const green = ctx.createLinearGradient(-120, 0, -40, 0);
      green.addColorStop(0, '#a9d07a');
      green.addColorStop(1, '#a9d07a00');
      ctx.fillStyle = green;
      ctx.fillRect(-130, -90, 100, 180);
      ctx.strokeStyle = '#e8e2d0';
      const taper = shape === 'whole' ? 0.2 : 1;
      for (let y = -24; y <= 24; y += 8) {
        ctx.beginPath();
        ctx.moveTo(-110, y);
        ctx.lineTo(110, y * taper);
        ctx.stroke();
      }
    }
  } else {
    ctx.fillStyle = '#fbfbff';
    ctx.fillRect(-130, -90, 260, 180);
    ctx.fillStyle = '#dfe3ee';
    for (let y = -88; y < 90; y += 7) {
      for (let x = -128; x < 130; x += 7) {
        const j = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const f = j - Math.floor(j);
        ctx.fillRect(x + f * 4, y + ((f * 7) % 4), 2, 2);
      }
    }
  }
}

function drawPieces(t) {
  ctx.save();
  ctx.translate(OBJ_X, OBJ_Y);
  ctx.rotate(t.angle);
  // shadows first
  for (const p of t.pieces) {
    ctx.save();
    ctx.translate(p.ox + 3, p.oy + 4);
    tracePoly(p.poly);
    ctx.fillStyle = '#00000033';
    ctx.fill();
    ctx.restore();
  }
  for (const p of t.pieces) {
    ctx.save();
    ctx.translate(p.ox, p.oy);
    if (t.obj.shape === 'whole' && inside(p.poly, -112, 0)) drawLeaves();
    tracePoly(p.poly);
    ctx.save();
    ctx.clip();
    drawTexture(t.obj.shape, t.obj.mat);
    ctx.restore();
    tracePoly(p.poly);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#3a3a42';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawLeaves() {
  ctx.fillStyle = '#4f9a3a';
  ctx.strokeStyle = '#24461a';
  for (const [dy, len] of [
    [-14, 46],
    [0, 54],
    [14, 44],
  ]) {
    ctx.beginPath();
    ctx.ellipse(-120 - len / 2, dy * 1.4, len / 2, 7, dy * 0.012, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

/* ---------- drawing: the frame ---------- */

function drawCut() {
  const t = game.test;
  drawBoard();
  drawPieces(t);
  for (const c of game.crumbs) {
    ctx.fillStyle = c.c;
    ctx.fillRect(c.x, c.y, 2, 2);
  }
  // the cut flash
  if (game.flash) {
    ctx.save();
    ctx.globalAlpha = clamp(game.flash.t / 0.25, 0, 1);
    ctx.strokeStyle = game.flash.hit ? '#ffffff' : '#ffffff88';
    ctx.lineWidth = game.flash.hit ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(game.flash.a.x, game.flash.a.y);
    ctx.lineTo(game.flash.b.x, game.flash.b.y);
    ctx.stroke();
    ctx.restore();
  }
  // the knife: following your swipe, chopping, stuck, or resting in your hand
  const knife = game.knife;
  if (t.drag && !t.done) {
    const line = bladeLine(t.drag.a, t.drag.b);
    const dragLen = Math.hypot(t.drag.b.x - t.drag.a.x, t.drag.b.y - t.drag.a.y);
    if (dragLen >= TAP_MAX) {
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = line.short ? '#ff7a6a' : '#ffd257';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(line.a.x, line.a.y);
      ctx.lineTo(line.b.x, line.b.y);
      ctx.stroke();
      ctx.restore();
      if (knife.steer) {
        ctx.save();
        ctx.strokeStyle = '#ffffff44';
        ctx.beginPath();
        ctx.moveTo(t.drag.a.x, t.drag.a.y);
        ctx.lineTo(t.drag.b.x, t.drag.b.y);
        ctx.stroke();
        ctx.restore();
      }
      // hold it from the end nearer you, the blade reaching away along the cut
      if (line.b.y > line.a.y)
        drawHand(knife.id, line.b.x, line.b.y, line.ang + Math.PI, knife.reach);
      else drawHand(knife.id, line.a.x, line.a.y, line.ang, knife.reach);
    } else {
      drawHand(knife.id, 252, 436, -2.4, knife.reach * 0.6);
    }
  } else if (game.chop) {
    drawHand(knife.id, game.chop.x, OBJ_Y + 120, -Math.PI / 2, 170);
  } else if (t.stuck > 0 && game.flash) {
    const f = game.flash;
    const ang = Math.atan2(f.b.y - f.a.y, f.b.x - f.a.x);
    if (f.b.y > f.a.y) drawHand(knife.id, f.b.x, f.b.y, ang + Math.PI, knife.reach);
    else drawHand(knife.id, f.a.x, f.a.y, ang, knife.reach);
  } else {
    drawHand(knife.id, 252, 436, -2.4, knife.reach * 0.6);
  }

  // the brief: how many pieces, what of, and the clock
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 34, W, 66);
  txt(`TEST ${String(game.session.length + 1)}/${String(TESTS_PER_SESSION)}`, 8, 40, '#9fd8ff', 7);
  txt(knife.name, W - 8, 40, '#9fd8ff', 7, 'right');
  txt(`CUT INTO ${String(t.target)}`, W / 2, 54, '#ffd257', 14, 'center');
  txt(t.obj.mat === 'daikon' ? 'DAIKON' : 'STYROFOAM', W / 2, 74, '#f4f1ea', 7, 'center');
  const k = t.time / t.timeMax;
  ctx.fillStyle = '#34445a';
  ctx.fillRect(10, 88, W - 20, 6);
  ctx.fillStyle = k > 0.3 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(10, 88, (W - 20) * k, 6);
  // the count
  const count = t.pieces.length;
  const over = count > t.target;
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 450, 200, 30);
  txt(
    `PIECES ${String(count)}/${String(t.target)}`,
    8,
    455,
    over ? '#ff7a6a' : count === t.target ? '#8fd14f' : '#f4f1ea',
    8,
  );
  txt(`CUTS ${String(t.cuts)} PAR ${String(t.par)}`, 8, 468, '#c3ced8', 6);
  if (!game.session.length && !t.cuts && !t.drag && t.time > t.timeMax - 4) {
    const hint = knife.chop ? 'SWIPE ACROSS, OR TAP TO CHOP' : 'SWIPE STRAIGHT ACROSS';
    txt(hint, W / 2, 112, '#1a2230', 7, 'center');
  }
  if (t.done) {
    ctx.fillStyle = t.done.ok ? '#1f5a2acc' : '#6a1f1fcc';
    ctx.fillRect(20, 200, W - 40, 56);
    txt(t.done.ok ? 'EXACT!' : 'NOPE', W / 2, 208, t.done.ok ? '#8fd14f' : '#ff7a6a', 14, 'center');
    txt(t.done.ok ? `+${String(t.done.points)}` : t.done.why, W / 2, 232, '#f4f1ea', 8, 'center');
  }
}

function draw() {
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
  if (game.mode === 'cut') drawCut();
  else if (game.mode === 'shop' || game.mode === 'result') {
    if (game.mode === 'result' && game.test) drawCut();
    else drawShopInside();
  } else drawStreet();
  for (const p of game.pops) {
    ctx.globalAlpha = clamp(p.t * 2, 0, 1);
    txt(p.text, p.x, p.y, p.c, 7, 'center');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawHud();
}

let hudText = '';
function drawHud() {
  const score = String(Math.min(MAX_SCORE, Math.round(game.testPoints))).padStart(6, '0');
  const clock = game.mode === 'title' ? '' : `${hhmm(game.minutes)} ${yen(game.yen)}`;
  const next = `${score}|${clock}`;
  if (next === hudText) return;
  hudText = next;
  $('score').textContent = score;
  $('clock').textContent = clock;
}

/* ---------- overlays ---------- */

const OVERLAYS = ['title', 'street', 'shop', 'result', 'over'];
function hideOverlays() {
  for (const id of OVERLAYS) $(id).hidden = true;
}
function showOnly(id) {
  hideOverlays();
  $(id).hidden = false;
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function showStreet() {
  showOnly('street');
  $('streetSay').textContent = game.streetSay;
  const list = $('shops');
  list.textContent = '';
  for (const shop of SHOPS) {
    const st = shopStatus(shop);
    const b = el('button', 'btn shopbtn');
    b.type = 'button';
    b.style.setProperty('--c', shop.color);
    b.disabled = !st.go;
    const head = el('div');
    head.append(el('b', '', shop.name), el('span', `st ${st.go ? 'g' : 'r'}`, st.label));
    b.append(head, el('div', 'dim', `${shop.jp} · ${shop.blurb}`));
    b.addEventListener('click', () => {
      enterShop(shop);
    });
    list.append(b);
  }
  const home = el('button', 'btn ghost', 'CALL IT A DAY');
  home.type = 'button';
  home.addEventListener('click', () => {
    endDay();
  });
  list.append(home);
  game.streetSay = `${hhmm(game.minutes)}. ${String(game.level.walk)} min walk to any shop.`;
}

function chips(knife) {
  const out = [`REACH ${String(knife.reach)}`];
  if (knife.chop) out.push('TAP CHOP');
  if (knife.steer) out.push(`PULLS ${String(knife.steer)}°`);
  if (knife.stick[0] || knife.stick[1]) out.push('STICKS');
  if (knife.time) out.push(`${knife.time > 0 ? '+' : ''}${String(knife.time)}s`);
  return out;
}

function showShop(say) {
  const shop = game.shop;
  showOnly('shop');
  $('shopName').textContent = `${shop.name} ${shop.jp}`;
  const close = hhmm(closeOf(shop));
  $('shopSay').textContent = `"${say}" ${shop.keeper}. Shuts ${close}.`;
  const list = $('knives');
  list.textContent = '';
  const canTest = game.minutes + TEST_MINUTES <= closeOf(shop);
  for (const id of game.stock) {
    const knife = knifeById[id];
    const price = priceAt(knife, shop);
    const card = el('div', 'card');
    const pic = el('img');
    pic.alt = '';
    pic.src = knifeArt(id);
    const info = el('div');
    info.append(el('b', '', `${knife.name} ${knife.jp}`), document.createElement('br'));
    info.append(el('span', price > game.yen ? 'r' : 'y', yen(price)));
    const traits = el('div');
    for (const c of chips(knife)) traits.append(el('span', 'chip', c));
    const blurb = el('div', 'dim', knife.blurb);
    const acts = el('div', 'acts');
    const test = el('button', 'btn ghost', canTest ? `TEST ${String(TEST_MINUTES)}m` : 'NO TIME');
    test.type = 'button';
    test.disabled = !canTest;
    test.addEventListener('click', () => {
      startSession(id);
    });
    const buyBtn = el('button', 'btn', price > game.yen ? 'TOO PRICEY' : 'BUY GIFT');
    buyBtn.type = 'button';
    buyBtn.disabled = price > game.yen;
    buyBtn.addEventListener('click', () => {
      buy(id);
    });
    acts.append(test, buyBtn);
    const right = el('div');
    right.append(traits, blurb);
    card.append(pic, info, right, acts);
    list.append(card);
  }
  $('reroll').hidden = shop.perk !== 'reroll' || game.rerolled;
}

function showResult(total) {
  showOnly('result');
  const ok = game.session.filter((r) => r.ok).length;
  $('resultTitle').textContent = `${game.knife.name}: ${String(ok)}/${String(TESTS_PER_SESSION)}`;
  const lines = $('resultLines');
  lines.textContent = '';
  for (const r of game.session) {
    lines.append(el('span', r.ok ? 'g' : 'r', r.line), document.createElement('br'));
  }
  $('resultPts').textContent = `+${String(total)}`;
}

function showOver(score, base, gift) {
  showOnly('over');
  const g = game.gift;
  if (g) {
    $('verdict').textContent = 'WRAPPED!';
    const extra = g.shop.perk === 'sharp' ? ' Engraved for free.' : '';
    $('story').textContent =
      `${g.knife.name} from ${g.shop.name}, ${yen(g.price)}.${extra} "${REACTIONS[g.knife.id] || ''}"`;
  } else {
    $('verdict').textContent = 'EMPTY-HANDED';
    $('story').textContent =
      'The shutters came down all along Kappabashi. Maybe a nice card instead?';
  }
  $('final').textContent = String(score);
  $('stats').textContent =
    `TESTS ${String(game.testsDone)} · CUTS ${String(game.testPoints)} · GIFT ${String(gift)} · BEST ${String(game.best)}`;
  $('mode').textContent = levelLabel(game.level, base);
}

onLevelPick(LEVELS, (level) => {
  startDay(level);
});
$('again').addEventListener('click', () => {
  startDay(game.level);
});
$('levels').addEventListener('click', () => {
  game.mode = 'title';
  game.test = null;
  showOnly('title');
});
$('leave').addEventListener('click', () => {
  game.streetSay = `${hhmm(game.minutes)}. Back out on Kappabashi.`;
  goStreet();
});
$('reroll').addEventListener('click', () => {
  reroll();
});
$('resultOk').addEventListener('click', () => {
  afterResult();
});

startLoop(update, draw, { pauseWhenHidden: true });
