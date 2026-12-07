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
import { clamp, img, lerp, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import {
  BUDGET,
  DAY_END,
  DAY_START,
  KNIVES,
  LEVELS,
  OBJECTS,
  REACTIONS,
  RESPECT,
  SHOPS,
  TEST_MINUTES,
  TESTS_PER_SESSION,
} from './data.js';
import { area, centroid, cut } from './geometry.js';
import {
  BOARD_IMG,
  HAND_ART,
  KEEPER_ART,
  KNIFE_ART,
  OBJECT_ART,
  SHOP_IMG,
  STORY_ART,
  STREET_IMG,
} from './assets.js';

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
  /** each shopkeeper's respect for you (0-100), and the shops that have shown you the door */
  respect: {},
  banned: [],
  /** the keeper's last remark, shown while you cut */
  remark: null,
  /** the gift, once bought: { knife, shop, price, master, respect } */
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

function priceAt(knife, shop, master) {
  const mul = shop.priceMul * (master ? RESPECT.masterPrice : 1);
  return Math.round((knife.price * mul) / 1000) * 1000;
}

/* ---------- respect ---------- */

/** Changes the current shopkeeper's respect by `delta` (losses scaled by how snobby they are). */
function judge(delta) {
  const shop = game.shop;
  if (!shop) return;
  const d = delta < 0 ? Math.round(delta * shop.snob) : delta;
  game.respect[shop.id] = clamp(game.respect[shop.id] + d, 0, 100);
  game.remark = { text: pick(d < 0 ? shop.bad : shop.good), good: d > 0, t: 2.2, d };
}

/** If they think enough of you now, they bring a master's knife out of the back. */
function maybeBackRoom() {
  const shop = game.shop;
  if (game.respect[shop.id] < RESPECT.backRoom || game.stock.some((s) => s.master)) return false;
  const shown = game.stock.map((s) => s.id);
  const hidden = shop.stock.filter((k) => !shown.includes(k));
  const id = pick(hidden.length ? hidden : shop.stock);
  game.stock.unshift({ id, master: true });
  return true;
}

function closeOf(shop) {
  return shop.id === 'seisuke' ? game.seisukeClose : shop.close;
}

/* ---------- pictures ---------- */

const pics = {
  street: img(STREET_IMG),
  shop: img(SHOP_IMG),
  board: img(BOARD_IMG),
  objects: Object.fromEntries(Object.entries(OBJECT_ART).map(([k, v]) => [k, img(v.src)])),
  hands: Object.fromEntries(Object.entries(HAND_ART).map(([k, v]) => [k, img(v.src)])),
  keepers: Object.fromEntries(
    Object.entries(KEEPER_ART).map(([k, poses]) => [k, poses.map((src) => img(src))]),
  ),
};

/** Draws `image` at x, y, w, h once it has loaded. */
function blit(image, x, y, w, h) {
  if (image.complete && image.naturalWidth) ctx.drawImage(image, x, y, w, h);
}

/** The outline of a thing you cut, traced from its picture, in its own coordinates. */
function outline(shape) {
  const art = OBJECT_ART[shape] || OBJECT_ART.block;
  return art.poly.map(([x, y]) => ({ x, y }));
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
    respect: Object.fromEntries(SHOPS.map((s) => [s.id, RESPECT.start])),
    banned: [],
    remark: null,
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
  if (game.banned.includes(shop.id)) return { go: false, label: 'NOT WELCOME' };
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
  game.stock = shuffle(shop.stock)
    .slice(0, shop.shows)
    .map((id) => ({ id, master: false }));
  game.mode = 'shop';
  beep(660, 0.06, 'triangle', 0.06);
  beep(880, 0.08, 'triangle', 0.06, 0, 0.07);
  showShop(shop.hello);
}

function reroll() {
  if (!game.shop || game.shop.perk !== 'reroll' || game.rerolled) return;
  game.rerolled = true;
  const shown = game.stock.map((s) => s.id);
  const others = game.shop.stock.filter((id) => !shown.includes(id));
  const master = game.stock.filter((s) => s.master);
  game.stock = [
    ...master,
    ...shuffle([...others, ...shuffle(shown)])
      .slice(0, game.shop.shows)
      .map((id) => ({ id, master: false })),
  ];
  showShop('Ah, then let me bring out the back room...');
}

function buy(id, master) {
  const knife = knifeById[id];
  const shop = game.shop;
  if (!knife || !shop) return;
  const price = priceAt(knife, shop, master);
  if (price > game.yen) return;
  game.yen -= price;
  game.gift = { knife, shop, price, master, respect: game.respect[shop.id] };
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
    judge(RESPECT.stuck);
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
    judge(RESPECT.tooShort);
  } else {
    beep(330, 0.05, 'triangle', 0.04);
    judge(RESPECT.miss);
  }
  afterCut(n, line.a, line.b);
}

function tap(p) {
  if (!game.knife.chop) {
    // tapping with a slicer: you can't chop with this one, and they noticed
    pop(`NO CHOPPING WITH A ${game.knife.name}`, p.x, p.y - 8, '#ff7a6a');
    judge(RESPECT.wrongTap);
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
    judge(RESPECT.exact + (par ? RESPECT.par : 0));
    beep(784, 0.08, 'square', 0.06);
    beep(1047, 0.12, 'square', 0.06, 0, 0.08);
  } else {
    line = `${name} ${why}`;
    judge(why.startsWith('TIME') ? RESPECT.timeUp : RESPECT.overcut);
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
  const shop = game.shop;
  if (shop && game.respect[shop.id] <= RESPECT.door) {
    // shown the door: they point you out, and that shop is closed to you for the day
    game.banned.push(shop.id);
    game.mode = 'door';
    beep(150, 0.4, 'sawtooth', 0.07, -60);
    showOnly('door');
    $('doorSay').textContent = `"${shop.door}"`;
    game.streetSay = `${shop.name} won't have you back today.`;
    return;
  }
  if (shop && game.minutes < closeOf(shop) && game.minutes < DAY_END) {
    game.mode = 'shop';
    const r = game.respect[shop.id];
    let say =
      r >= 60
        ? 'You clearly know knives.'
        : r >= 35
          ? 'Well? How did it feel?'
          : 'Hm. Maybe something simpler?';
    if (maybeBackRoom()) {
      say = 'You have good hands. Let me bring something out from the back...';
      beep(784, 0.1, 'triangle', 0.06);
      beep(1175, 0.2, 'triangle', 0.06, 0, 0.1);
    }
    showShop(say);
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
    g.knife.gift * GIFT_POINTS * g.shop.giftMul * (g.master ? RESPECT.masterGift : 1) +
      g.respect * RESPECT.giftPoints +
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
  if (game.remark) {
    game.remark.t -= dt;
    if (game.remark.t <= 0) game.remark = null;
  }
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

/** Your sleeve's colour, to carry the forearm on from the hand picture to the edge of the screen. */
const SLEEVE = '#1d2440';

/**
 * Your own hand holding the knife (from the hand sheet), the heel of the blade at (x, y), the
 * edge running along `ang` and scaled so the blade is `len` px long. The sleeve is carried on off
 * the screen from where the picture's cuff ends.
 */
function drawHand(id, x, y, ang, len) {
  const art = HAND_ART[id] || HAND_ART.gyuto;
  const image = pics.hands[id];
  const s = len / (art.tip - art.heel);
  const c = Math.cos(ang);
  const sn = Math.sin(ang);
  // keep your arm on your side of the blade: mirror when the blade points back at you
  const f = c < 0 ? -1 : 1;
  const toWorld = (lx, ly) => {
    const px = (lx - art.heel) * s;
    const py = (ly - art.edge) * s * f;
    return { x: x + px * c - py * sn, y: y + px * sn + py * c };
  };
  // the sleeve: from just inside the cuff, on away from the hand
  const cuff = toWorld(art.cuff[0] + 14, art.cuff[1] - 10);
  const knuckle = toWorld(art.heel * 0.55, art.edge - 25);
  const dx = cuff.x - knuckle.x;
  const dy = cuff.y - knuckle.y;
  const dl = Math.hypot(dx, dy) || 1;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = SLEEVE;
  ctx.lineWidth = 62 * s;
  ctx.beginPath();
  ctx.moveTo(cuff.x, cuff.y);
  ctx.lineTo(cuff.x + (dx / dl) * 600, cuff.y + (dy / dl) * 600);
  ctx.stroke();
  ctx.restore();
  if (!image || !image.complete || !image.naturalWidth) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(1, f);
  ctx.drawImage(image, -art.heel * s, -art.edge * s, art.w * s, art.h * s);
  ctx.restore();
}

/** The knife's picture for the shop counter. */
function knifeArt(id) {
  return (KNIFE_ART[id] || KNIFE_ART.gyuto).src;
}

/* ---------- drawing: places ---------- */

function drawStreet() {
  blit(pics.street, 0, 0, W, H);
}

/** Which picture of the shopkeeper: 0 neutral, 1 presenting, 2 unimpressed, 3 showing you out. */
function keeperPose(shop) {
  if (game.mode === 'door') return 3;
  const r = game.respect[shop.id];
  if (r >= RESPECT.backRoom) return 1;
  if (r <= 30) return 2;
  return 0;
}

/** Where the shopkeeper stands behind the counter (world px), and how big they are. */
const KEEPER_X = 160;
const KEEPER_FOOT = 335;
const KEEPER_W = 150;

function drawShopInside() {
  blit(pics.shop, 0, 0, W, H);
  const shop = game.shop;
  if (!shop) return;
  const poses = pics.keepers[shop.id];
  if (!poses) return;
  const image = poses[keeperPose(shop)];
  if (!image.complete || !image.naturalWidth) return;
  const h = (KEEPER_W * image.naturalHeight) / image.naturalWidth;
  ctx.drawImage(image, KEEPER_X - KEEPER_W / 2, KEEPER_FOOT - h, KEEPER_W, h);
}

function drawBoard() {
  blit(pics.board, 0, 0, W, H);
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
    tracePoly(p.poly);
    ctx.save();
    ctx.clip();
    const art = OBJECT_ART[t.obj.shape];
    blit(pics.objects[t.obj.shape], -art.w / 2, -art.h / 2, art.w, art.h);
    ctx.restore();
    tracePoly(p.poly);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#3a3a42';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The shopkeeper watching you: their respect meter and what they just muttered. */
function drawRespect() {
  const shop = game.shop;
  if (!shop) return;
  const r = game.respect[shop.id];
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 100, W, 16);
  // their face, watching
  const face = pics.keepers[shop.id]?.[keeperPose(shop)];
  ctx.fillStyle = shop.color;
  ctx.fillRect(4, 101, 15, 15);
  if (face && face.complete && face.naturalWidth) {
    const fw = face.naturalWidth;
    ctx.drawImage(face, fw * 0.3, 0, fw * 0.4, fw * 0.4, 5, 102, 13, 13);
  }
  txt('RESPECT', 22, 105, '#c3ced8', 6);
  ctx.fillStyle = '#34445a';
  ctx.fillRect(70, 105, 120, 6);
  ctx.fillStyle = r >= RESPECT.backRoom ? '#ffd257' : r > 30 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(70, 105, 1.2 * r, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(70 + 1.2 * RESPECT.door, 103, 1, 10);
  ctx.fillRect(70 + 1.2 * RESPECT.backRoom, 103, 1, 10);
  if (game.remark) {
    ctx.globalAlpha = clamp(game.remark.t * 2, 0, 1);
    const sign = game.remark.d > 0 ? '+' : '';
    const c = game.remark.good ? '#8fd14f' : '#ff7a6a';
    txt(`${sign}${String(game.remark.d)}`, W - 8, 105, c, 6, 'right');
    ctx.fillStyle = '#ffffffee';
    ctx.fillRect(8, 120, W - 16, 16);
    txt(`"${game.remark.text}"`, W / 2, 125, '#1a2230', 6, 'center');
    ctx.globalAlpha = 1;
  } else {
    txt(shop.name, W - 8, 105, '#c3ced8', 6, 'right');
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
  drawRespect();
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
    txt(hint, W / 2, 142, '#1a2230', 7, 'center');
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
  else if (game.mode === 'shop' || game.mode === 'result' || game.mode === 'door') {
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

const OVERLAYS = ['title', 'street', 'shop', 'result', 'door', 'over'];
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
  // late in the day: a glance at your watch
  $('streetArt').hidden = game.minutes < 16 * 60;
  $('streetArt').src = STORY_ART.watch;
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
    const r = game.respect[shop.id];
    const mood = r <= 30 ? ' They remember you...' : r >= RESPECT.backRoom ? ' They like you.' : '';
    b.append(head, el('div', 'dim', `${shop.jp} · ${shop.blurb}${mood}`));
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
  const r = game.respect[shop.id];
  $('shopSay').textContent = `"${say}" ${shop.keeper}. Shuts ${close}. RESPECT ${String(r)}/100`;
  const list = $('knives');
  list.textContent = '';
  const canTest = game.minutes + TEST_MINUTES <= closeOf(shop);
  for (const { id, master } of game.stock) {
    const knife = knifeById[id];
    const price = priceAt(knife, shop, master);
    const card = el('div', master ? 'card master' : 'card');
    const pic = el('img');
    pic.alt = '';
    pic.src = knifeArt(id);
    const info = el('div');
    if (master) info.append(el('span', 'chip y', "MASTER'S KNIFE"), document.createElement('br'));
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
      buy(id, master);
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
  $('overArt').src = g ? STORY_ART.gift : STORY_ART.shutter;
  if (g) {
    $('verdict').textContent = 'WRAPPED!';
    const extra = g.shop.perk === 'sharp' ? ' Engraved for free.' : '';
    const master = g.master ? "A master's knife from the back room! " : '';
    const wrap =
      g.respect >= RESPECT.backRoom
        ? 'They bowed you out of the shop.'
        : g.respect <= 30
          ? 'They sold it to you with a long sigh.'
          : 'They wrapped it politely.';
    if (g.respect <= 30) $('verdict').textContent = 'BOUGHT. BARELY.';
    $('story').textContent =
      `${master}${g.knife.name} from ${g.shop.name}, ${yen(g.price)}.${extra} ${wrap} Your friend: "${REACTIONS[g.knife.id] || ''}"`;
  } else {
    $('verdict').textContent = 'EMPTY-HANDED';
    const n = game.banned.length;
    $('story').textContent = n
      ? `Shown the door by ${String(n)} shop${n > 1 ? 's' : ''}. Word travels fast on Kappabashi. Maybe a nice card instead?`
      : 'The shutters came down all along Kappabashi. Maybe a nice card instead?';
  }
  $('final').textContent = String(score);
  $('stats').textContent =
    `TESTS ${String(game.testsDone)} · CUTS ${String(game.testPoints)} · GIFT ${String(gift)} · BEST ${String(game.best)}`;
  $('mode').textContent = levelLabel(game.level, base);
}

$('titleArt').src = STORY_ART.map;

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
$('doorOk').addEventListener('click', () => {
  goStreet();
});
$('resultOk').addEventListener('click', () => {
  afterResult();
});

startLoop(update, draw, { pauseWhenHidden: true });
