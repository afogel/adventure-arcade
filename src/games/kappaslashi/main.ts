// Kappaslashi: one day on Kappabashi, the kitchen-knife street, hunting for a gift knife. Walk
// between real shops (each with its hours and its twist), test their knives on daikon and
// styrofoam by cutting each into EXACTLY the number of pieces asked before the timer runs out,
// then buy the one you'll give, without embarrassing yourself in front of the shopkeepers.
// Seen through your own eyes: your hand holds the knife.
//
// The knives, shops, objects and days are data in data.ts; the cutting maths is geometry.ts.
// This module has, in order: the world, state, the day (street and shops), the test cuts, the
// frame (with the easing that makes it feel smooth), input, effects, drawing (which only reads
// the state) and the HTML overlays.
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
} from './data';
import type { Knife, KnifeId, Level, Material, ObjectDef, Shape, Shop, ShopId } from './data';
import { area, centroid, cut } from './geometry';
import type { Pt } from './geometry';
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
/** How far daikon pieces slip after a cut (world px, at most), and how far the whole thing turns. */
const SLIP = 2.4;
const SLIP_TURN = 0.035;
/** A piece smaller than this share of the whole is a crumb (it still counts!). */
const CRUMB = 0.025;
/** Seconds the result of a test cut stays up before the next. */
const DONE_TIME = 1.1;
/** Seconds of freeze when the blade bites (hit-stop), and of the last-seconds warning. */
const HIT_STOP = 0.045;
const HURRY = 3;
/** How quickly things ease toward where they should be (per second): hand, pieces, meter. */
const HAND_EASE = 30;
const PIECE_EASE = 16;
const METER_EASE = 8;
/** Seconds of swipe trail drawn behind your finger. */
const TRAIL_LIFE = 0.12;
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
/** Where your hand rests between cuts. */
const REST: Pose = { x: 252, y: 436, ang: -2.4, len: 0.6 };

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Kappaslashi: missing ${what}`);
  return value;
}

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

function imgEl(id: string): HTMLImageElement {
  const e = byId(id);
  if (!(e instanceof HTMLImageElement)) throw new Error(`Kappaslashi: #${id} is not an <img>`);
  return e;
}

const canvasEl = byId('game');
if (!(canvasEl instanceof HTMLCanvasElement)) throw new Error('Kappaslashi: #game is not a canvas');
const canvas = canvasEl;
const ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
const stage = byId('stage');
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();
const best = bestScore('kappaslashi.best');

const knifeById = new Map<KnifeId, Knife>(KNIVES.map((k) => [k.id, k]));
function knifeOf(id: KnifeId): Knife {
  return need(knifeById.get(id), `knife ${id}`);
}

/* ---------- state ---------- */

type Mode = 'title' | 'street' | 'shop' | 'cut' | 'result' | 'door' | 'over';

interface Piece {
  /** outline, in the object's own coordinates */
  poly: Pt[];
  /** where the piece has been pushed to (the cut maths uses this) */
  ox: number;
  oy: number;
  /** where it's drawn: eases toward ox, oy so pieces glide apart */
  sx: number;
  sy: number;
  /** a little twist and bounce that settle down (drawing only) */
  wobble: number;
  bounce: number;
}

interface Drag {
  id: number;
  a: Pt;
  b: Pt;
  /** recent finger positions, for the trail: x, y and the clock when it was there */
  trail: { x: number; y: number; t: number }[];
}

interface Outcome {
  ok: boolean;
  why: string;
  points: number;
}

interface Test {
  obj: ObjectDef;
  target: number;
  par: number;
  pieces: Piece[];
  angle: number;
  spin: number;
  time: number;
  timeMax: number;
  cuts: number;
  stuck: number;
  done: Outcome | null;
  doneTime: number;
  drag: Drag | null;
  /** the area of the whole object, to spot crumbs */
  full: number;
  /** the whole second the "hurry" tick last went off at */
  lastTick: number;
}

interface Pose {
  x: number;
  y: number;
  ang: number;
  /** the blade's length (as a share of the knife's reach for REST) */
  len: number;
}

interface StockItem {
  id: KnifeId;
  master: boolean;
}

interface Gift {
  knife: Knife;
  shop: Shop;
  price: number;
  master: boolean;
  respect: number;
}

interface Remark {
  text: string;
  good: boolean;
  t: number;
  d: number;
}

interface Pop {
  text: string;
  x: number;
  y: number;
  c: string;
  t: number;
}

interface Crumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  c: string;
  size: number;
}

interface Flash {
  a: Pt;
  b: Pt;
  t: number;
  hit: boolean;
}

interface Game {
  mode: Mode;
  level: Level;
  /** seconds since the page loaded (never reset) */
  clock: number;
  /** the time of day, in minutes after midnight */
  minutes: number;
  yen: number;
  /** points from test cuts so far */
  testPoints: number;
  testsDone: number;
  /** best test-session points per knife: knowing the knife makes it a better gift */
  mastery: Partial<Record<KnifeId, number>>;
  /** Seisuke's real closing time today (it only shows once you get there) */
  seisukeClose: number;
  seisukeKnown: boolean;
  /** the shop you're in, the knives on its counter, and whether you've asked to see others */
  shop: Shop | null;
  stock: StockItem[];
  rerolled: boolean;
  /** the line under the street heading */
  streetSay: string;
  /** the test session: the knife, the cuts done and the current one */
  knife: Knife;
  session: { ok: boolean; points: number; line: string }[];
  test: Test | null;
  /** each shopkeeper's respect for you (0-100), the meter's eased value, and who's banned you */
  respect: Record<ShopId, number>;
  shownRespect: number;
  banned: ShopId[];
  /** the keeper's last remark, shown while you cut */
  remark: Remark | null;
  gift: Gift | null;
  best: number;
  /** your hand as drawn: it eases toward where it should be */
  hand: Pose;
  pops: Pop[];
  crumbs: Crumb[];
  flash: Flash | null;
  chop: { x: number; t: number } | null;
  shake: number;
  hitStop: number;
  /** 1 when the piece count just changed, easing to 0: the counter's pop */
  countPop: number;
}

const freshRespect = (): Record<ShopId, number> => ({
  tsubaya: RESPECT.start,
  seisuke: RESPECT.start,
  kamaasa: RESPECT.start,
  kamata: RESPECT.start,
  union: RESPECT.start,
});

const game: Game = {
  mode: 'title',
  level: need(LEVELS[0], 'level 0'),
  clock: 0,
  minutes: DAY_START,
  yen: BUDGET,
  testPoints: 0,
  testsDone: 0,
  mastery: {},
  seisukeClose: DAY_END,
  seisukeKnown: false,
  shop: null,
  stock: [],
  rerolled: false,
  streetSay: '',
  knife: knifeOf('gyuto'),
  session: [],
  test: null,
  respect: freshRespect(),
  shownRespect: RESPECT.start,
  banned: [],
  remark: null,
  gift: null,
  best: best.read(),
  hand: { ...REST },
  pops: [],
  crumbs: [],
  flash: null,
  chop: null,
  shake: 0,
  hitStop: 0,
  countPop: 0,
};

/* ---------- small helpers ---------- */

function pick<T>(list: readonly T[]): T {
  return need(list[Math.floor(Math.random() * list.length)], 'an item to pick');
}

function shuffle<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = need(out[i], 'item');
    out[i] = need(out[j], 'item');
    out[j] = a;
  }
  return out;
}

/** 1 - e^(-rate dt): how far to ease toward a target this frame, whatever the frame rate. */
function ease(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}

/** The angle `b` turned to be within half a turn of `a`, so easing goes the short way round. */
function near(a: number, b: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d;
}

function hhmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return `${String(h)}:${String(m).padStart(2, '0')}`;
}

function yen(n: number): string {
  return `¥${Math.round(n).toLocaleString('en-US')}`;
}

function priceAt(knife: Knife, shop: Shop, master: boolean): number {
  const mul = shop.priceMul * (master ? RESPECT.masterPrice : 1);
  return Math.round((knife.price * mul) / 1000) * 1000;
}

function closeOf(shop: Shop): number {
  return shop.id === 'seisuke' ? game.seisukeClose : shop.close;
}

/** A buzz on phones that have one; nothing elsewhere. */
function buzz(pattern: number | number[]): void {
  if (reduceMotion) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* no vibration motor, or not allowed: fine */
  }
}

/* ---------- respect ---------- */

/** Changes the current shopkeeper's respect by `delta` (losses scaled by how snobby they are). */
function judge(delta: number): void {
  const shop = game.shop;
  if (!shop) return;
  const d = delta < 0 ? Math.round(delta * shop.snob) : delta;
  game.respect[shop.id] = clamp(game.respect[shop.id] + d, 0, 100);
  game.remark = { text: pick(d < 0 ? shop.bad : shop.good), good: d > 0, t: 2.2, d };
}

/** If they think enough of you now, they bring a master's knife out of the back. */
function maybeBackRoom(shop: Shop): boolean {
  if (game.respect[shop.id] < RESPECT.backRoom || game.stock.some((s) => s.master)) return false;
  const shown = game.stock.map((s) => s.id);
  const hidden = shop.stock.filter((k) => !shown.includes(k));
  const id = pick(hidden.length > 0 ? hidden : shop.stock);
  game.stock.unshift({ id, master: true });
  return true;
}

/* ---------- pictures ---------- */

const SHAPES: readonly Shape[] = ['whole', 'log', 'round', 'block', 'cylinder', 'ell'];

const pics = {
  street: img(STREET_IMG),
  shop: img(SHOP_IMG),
  board: img(BOARD_IMG),
  objects: new Map(SHAPES.map((s) => [s, img(OBJECT_ART[s].src)])),
  hands: new Map(KNIVES.map((k) => [k.id, img(HAND_ART[k.id].src)])),
  keepers: new Map(SHOPS.map((s) => [s.id, KEEPER_ART[s.id].map((src) => img(src))])),
};

function ready(image: HTMLImageElement | undefined): image is HTMLImageElement {
  return image !== undefined && image.complete && image.naturalWidth > 0;
}

/** Draws `image` at x, y, w, h once it has loaded. */
function blit(
  image: HTMLImageElement | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (ready(image)) ctx.drawImage(image, x, y, w, h);
}

/** The outline of a thing you cut, traced from its picture, in its own coordinates. */
function outline(shape: Shape): Pt[] {
  return OBJECT_ART[shape].poly.map(([x, y]) => ({ x: x ?? 0, y: y ?? 0 }));
}

/* ---------- the day: street and shops ---------- */

function startDay(level: Level): void {
  unlockAudio();
  Object.assign(game, {
    level,
    minutes: DAY_START,
    yen: BUDGET,
    testPoints: 0,
    testsDone: 0,
    mastery: {},
    respect: freshRespect(),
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
  } satisfies Partial<Game>);
  goStreet();
}

/** Whether you can get to `shop` from here, and what its button says. */
function shopStatus(shop: Shop): { go: boolean; label: string } {
  const arrive = game.minutes + game.level.walk;
  if (game.banned.includes(shop.id)) return { go: false, label: 'NOT WELCOME' };
  if (shop.perk === 'rare' && game.level.day === 'SUNDAY')
    return { go: false, label: 'CLOSED SUNDAYS' };
  const close = closeOf(shop);
  const guessing = shop.id === 'seisuke' && !game.seisukeKnown;
  const shownClose = guessing ? `~${hhmm(18 * 60)}?` : hhmm(close);
  if (arrive >= (guessing ? shop.close : close)) return { go: false, label: 'CLOSED' };
  if (arrive >= DAY_END) return { go: false, label: 'CLOSED' };
  if (arrive < shop.open) return { go: true, label: `OPENS ${hhmm(shop.open)}` };
  return { go: true, label: `OPEN TILL ${shownClose}` };
}

function goStreet(): void {
  game.mode = 'street';
  game.shop = null;
  const reachable = SHOPS.some((s) => shopStatus(s).go);
  if (!reachable || game.minutes >= DAY_END) {
    endDay();
    return;
  }
  showStreet();
}

function enterShop(shop: Shop): void {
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
  game.shownRespect = game.respect[shop.id];
  game.mode = 'shop';
  beep(660, 0.06, 'triangle', 0.06);
  beep(880, 0.08, 'triangle', 0.06, 0, 0.07);
  showShop(shop, shop.hello);
}

function reroll(): void {
  const shop = game.shop;
  if (shop?.perk !== 'reroll' || game.rerolled) return;
  game.rerolled = true;
  const shown = game.stock.map((s) => s.id);
  const others = shop.stock.filter((id) => !shown.includes(id));
  const master = game.stock.filter((s) => s.master);
  game.stock = [
    ...master,
    ...shuffle([...others, ...shuffle(shown)])
      .slice(0, shop.shows)
      .map((id) => ({ id, master: false })),
  ];
  showShop(shop, 'Ah, then let me bring out the back room...');
}

function buy(id: KnifeId, master: boolean): void {
  const knife = knifeOf(id);
  const shop = game.shop;
  if (!shop) return;
  const price = priceAt(knife, shop, master);
  if (price > game.yen) return;
  game.yen -= price;
  game.gift = { knife, shop, price, master, respect: game.respect[shop.id] };
  beep(523, 0.1, 'square', 0.07);
  beep(659, 0.1, 'square', 0.07, 0, 0.1);
  beep(784, 0.2, 'square', 0.07, 0, 0.2);
  buzz([10, 40, 10]);
  endDay();
}

/* ---------- test cuts ---------- */

function startSession(id: KnifeId): void {
  const knife = knifeOf(id);
  const shop = game.shop;
  if (!shop || game.minutes + TEST_MINUTES > closeOf(shop)) return;
  game.minutes += TEST_MINUTES;
  game.knife = knife;
  game.session = [];
  game.mode = 'cut';
  game.hand = { ...REST };
  hideOverlays();
  nextTest();
}

function nextTest(): void {
  const level = game.level;
  const maxTier = Math.min(2, Math.floor(game.testsDone / level.tierAt));
  const pool = OBJECTS.filter((o) => o.tier <= maxTier);
  const hard = pool.filter((o) => o.tier === maxTier);
  const obj = Math.random() < 0.5 ? pick(hard) : pick(pool);
  const target = pick(obj.targets);
  const balance = game.shop?.perk === 'balance' ? 3 : 0;
  const time = level.time + game.knife.time + balance + target * 0.6;
  const poly = outline(obj.shape);
  game.test = {
    obj,
    target,
    par: obj.par(target),
    // it drops onto the board: starts a little high, bounces in
    pieces: [{ poly, ox: 0, oy: 0, sx: 0, sy: reduceMotion ? 0 : -14, wobble: 0, bounce: 0.6 }],
    angle: (Math.random() - 0.5) * 0.3 * (obj.tier > 0 ? 1 : 0),
    spin: obj.tier > 0 ? level.spin * (Math.random() < 0.5 ? -1 : 1) : 0,
    time,
    timeMax: time,
    cuts: 0,
    stuck: 0,
    done: null,
    doneTime: 0,
    drag: null,
    full: Math.abs(area(poly)),
    lastTick: Math.ceil(time),
  };
  game.flash = null;
  game.chop = null;
  game.countPop = 0;
}

/** The world point `p` in the frame of the object's pieces (it may be turning). */
function toLocal(p: Pt, t: Test): Pt {
  const dx = p.x - OBJ_X;
  const dy = p.y - OBJ_Y;
  const c = Math.cos(-t.angle);
  const s = Math.sin(-t.angle);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

interface Blade {
  a: Pt;
  b: Pt;
  ang: number;
  /** where the tip would be at full reach */
  full: Pt;
  /** the swipe was longer than the blade */
  short: boolean;
}

/** The blade that a swipe from `a` toward `b` really makes with this knife: reach and pull. */
function bladeLine(a: Pt, b: Pt): Blade {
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

/** Cuts every piece the world segment a-b passes right through. Returns the new pieces. */
function slice(t: Test, a: Pt, b: Pt): Piece[] {
  const la = toLocal(a, t);
  const lb = toLocal(b, t);
  const nx = -(lb.y - la.y);
  const ny = lb.x - la.x;
  const nl = Math.hypot(nx, ny) || 1;
  const made: Piece[] = [];
  const next: Piece[] = [];
  for (const piece of t.pieces) {
    const pa = { x: la.x - piece.ox, y: la.y - piece.oy };
    const pb = { x: lb.x - piece.ox, y: lb.y - piece.oy };
    const parts = cut(piece.poly, pa, pb);
    if (!parts) {
      next.push(piece);
      continue;
    }
    for (const poly of parts) {
      const c = centroid(poly);
      const side = Math.sign((c.x - pa.x) * nx + (c.y - pa.y) * ny) || 1;
      const fresh: Piece = {
        poly,
        ox: piece.ox + (side * SPREAD * nx) / nl,
        oy: piece.oy + (side * SPREAD * ny) / nl,
        // drawn where the old piece was: they glide apart from there
        sx: piece.sx,
        sy: piece.sy,
        wobble: reduceMotion ? 0 : side * (0.04 + Math.random() * 0.04),
        bounce: 0,
      };
      made.push(fresh);
      next.push(fresh);
    }
  }
  t.pieces = next;
  return made;
}

/** Daikon is slippery: after a cut every piece skids a little, and the whole thing turns. */
function slip(t: Test): void {
  if (t.obj.mat !== 'daikon') return;
  const ang = Math.random() * Math.PI * 2;
  const dist = SLIP * (0.4 + Math.random() * 0.6);
  for (const p of t.pieces) {
    p.ox += Math.cos(ang) * dist * (0.7 + Math.random() * 0.6);
    p.oy += Math.sin(ang) * dist * (0.7 + Math.random() * 0.6);
  }
  t.angle += (Math.random() - 0.5) * 2 * SLIP_TURN;
}

/** Would a longer blade along this line have cut something? (for "blade too short") */
function wouldCut(t: Test, line: Blade): boolean {
  const far = {
    x: line.a.x + (line.full.x - line.a.x) * 3,
    y: line.a.y + (line.full.y - line.a.y) * 3,
  };
  const back = {
    x: line.a.x - (line.full.x - line.a.x) * 2,
    y: line.a.y - (line.full.y - line.a.y) * 2,
  };
  const la = toLocal(back, t);
  const lb = toLocal(far, t);
  return t.pieces.some(
    (p) =>
      cut(p.poly, { x: la.x - p.ox, y: la.y - p.oy }, { x: lb.x - p.ox, y: lb.y - p.oy }) !== null,
  );
}

function afterCut(t: Test, made: Piece[], a: Pt, b: Pt): void {
  if (made.length === 0) return;
  const mat = t.obj.mat;
  t.cuts++;
  burst(a, b, mat);
  if (!reduceMotion) game.hitStop = HIT_STOP;
  game.countPop = 1;
  buzz(8);
  // crumbs count as pieces too: the infuriating part
  const crumbs = made.filter((p) => Math.abs(area(p.poly)) < t.full * CRUMB);
  if (crumbs.length > 0) {
    const c = need(crumbs[0], 'crumb');
    const w = toWorldPt(t, centroid(c.poly), c);
    pop(
      crumbs.length > 1 ? `${String(crumbs.length)} CRUMBS COUNT!` : 'A CRUMB COUNTS!',
      w.x,
      w.y - 12,
      '#ff9a4a',
    );
  }
  const stick = game.shop?.perk === 'sharp' ? 0 : game.knife.stick[mat === 'daikon' ? 0 : 1];
  if (stick > 0) {
    t.stuck = stick;
    judge(RESPECT.stuck);
    pop('STUCK!', (a.x + b.x) / 2, (a.y + b.y) / 2 - 10, '#ff9a4a');
    beep(110, 0.18, 'triangle', 0.08);
  }
  slip(t);
  const count = t.pieces.length;
  if (count === t.target) finishTest(t, true, 'EXACT!');
  else if (count > t.target) finishTest(t, false, `TOO MANY: ${String(count)}/${String(t.target)}`);
}

function swipe(t: Test, a: Pt, b: Pt): void {
  const line = bladeLine(a, b);
  const made = slice(t, line.a, line.b);
  game.flash = { a: line.a, b: line.b, t: 0.25, hit: made.length > 0 };
  if (made.length > 0) {
    beep(t.obj.mat === 'daikon' ? 1100 : 700, 0.09, 'sawtooth', 0.05, -500);
  } else if (line.short && wouldCut(t, line)) {
    pop('BLADE TOO SHORT', line.b.x, line.b.y - 8, '#ff7a6a');
    beep(220, 0.08, 'square', 0.05);
    judge(RESPECT.tooShort);
  } else {
    beep(330, 0.05, 'triangle', 0.04);
    judge(RESPECT.miss);
  }
  afterCut(t, made, line.a, line.b);
}

function tap(t: Test, p: Pt): void {
  if (!game.knife.chop) {
    // tapping with a slicer: you can't chop with this one, and they noticed
    pop(`NO CHOPPING WITH A ${game.knife.name}`, p.x, p.y - 8, '#ff7a6a');
    judge(RESPECT.wrongTap);
    buzz(20);
    return;
  }
  const a = { x: p.x, y: OBJ_Y - 150 };
  const b = { x: p.x, y: OBJ_Y + 150 };
  const made = slice(t, a, b);
  game.chop = { x: p.x, t: 0.2 };
  game.flash = { a, b, t: 0.25, hit: made.length > 0 };
  beep(made.length > 0 ? 260 : 180, 0.08, 'square', 0.08, -90);
  if (made.length > 0 && !reduceMotion) game.shake = 0.12;
  afterCut(t, made, { x: p.x, y: OBJ_Y - 60 }, { x: p.x, y: OBJ_Y + 60 });
}

function evenness(t: Test): number {
  const areas = t.pieces.map((p) => Math.abs(area(p.poly)));
  return Math.min(...areas) / Math.max(...areas);
}

function finishTest(t: Test, ok: boolean, why: string): void {
  if (t.done) return;
  let points = 0;
  let line: string;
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
    buzz([10, 40, 10]);
    // the pieces hop for joy, and a few sparkles
    for (const p of t.pieces) p.bounce = 1;
    sparkle();
  } else {
    line = `${name} ${why}`;
    judge(why.startsWith('TIME') ? RESPECT.timeUp : RESPECT.overcut);
    beep(170, 0.35, 'sawtooth', 0.07, -60);
    buzz(40);
    if (!reduceMotion) game.shake = 0.25;
    for (const p of t.pieces) p.wobble += (Math.random() - 0.5) * 0.2;
  }
  t.done = { ok, why, points };
  t.doneTime = DONE_TIME;
  t.drag = null;
  game.session.push({ ok, points, line });
}

function endSession(): void {
  const total = game.session.reduce((s, r) => s + r.points, 0);
  const id = game.knife.id;
  game.testPoints += total;
  game.testsDone++;
  game.mastery[id] = Math.max(game.mastery[id] ?? 0, total);
  game.mode = 'result';
  showResult(total);
}

function afterResult(): void {
  const shop = game.shop;
  if (shop && game.respect[shop.id] <= RESPECT.door) {
    // shown the door: they point you out, and that shop is closed to you for the day
    game.banned.push(shop.id);
    game.mode = 'door';
    beep(150, 0.4, 'sawtooth', 0.07, -60);
    buzz([30, 60, 30]);
    showOnly('door');
    byId('doorSay').textContent = `"${shop.door}"`;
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
    if (maybeBackRoom(shop)) {
      say = 'You have good hands. Let me bring something out from the back...';
      beep(784, 0.1, 'triangle', 0.06);
      beep(1175, 0.2, 'triangle', 0.06, 0, 0.1);
    }
    showShop(shop, say);
  } else {
    game.streetSay = shop
      ? `${shop.name} pulls the shutter down behind you.`
      : 'Back on the street.';
    goStreet();
  }
}

/* ---------- the end of the day ---------- */

function giftScore(): number {
  const g = game.gift;
  if (!g) return 0;
  const engrave = g.shop.perk === 'sharp' ? ENGRAVE_POINTS : 0;
  return Math.round(
    g.knife.gift * GIFT_POINTS * g.shop.giftMul * (g.master ? RESPECT.masterGift : 1) +
      g.respect * RESPECT.giftPoints +
      engrave +
      0.5 * (game.mastery[g.knife.id] ?? 0) +
      game.yen / YEN_PER_POINT,
  );
}

function endDay(): void {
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

/** Where your hand should be right now: on the swipe, mid-chop, stuck in the cut, or at rest. */
function handTarget(t: Test): Pose {
  const knife = game.knife;
  if (t.drag && !t.done) {
    const dragLen = Math.hypot(t.drag.b.x - t.drag.a.x, t.drag.b.y - t.drag.a.y);
    if (dragLen >= TAP_MAX) {
      const line = bladeLine(t.drag.a, t.drag.b);
      // hold it from the end nearer you, the blade reaching away along the cut
      if (line.b.y > line.a.y)
        return { x: line.b.x, y: line.b.y, ang: line.ang + Math.PI, len: knife.reach };
      return { x: line.a.x, y: line.a.y, ang: line.ang, len: knife.reach };
    }
  }
  if (game.chop) return { x: game.chop.x, y: OBJ_Y + 120, ang: -Math.PI / 2, len: 170 };
  if (t.stuck > 0 && game.flash) {
    const f = game.flash;
    const ang = Math.atan2(f.b.y - f.a.y, f.b.x - f.a.x);
    if (f.b.y > f.a.y) return { x: f.b.x, y: f.b.y, ang: ang + Math.PI, len: knife.reach };
    return { x: f.a.x, y: f.a.y, ang, len: knife.reach };
  }
  // at rest, breathing a little
  const bob = reduceMotion ? 0 : Math.sin(game.clock * 2.2) * 1.5;
  return { x: REST.x, y: REST.y + bob, ang: REST.ang, len: knife.reach * REST.len };
}

function update(dt: number): void {
  game.clock += dt;
  game.shake = Math.max(0, game.shake - dt);
  game.countPop = Math.max(0, game.countPop - dt * 4);
  if (game.shop)
    game.shownRespect += (game.respect[game.shop.id] - game.shownRespect) * ease(METER_EASE, dt);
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

  const t = game.test;
  if (game.mode !== 'cut' || !t) return;

  // the hand and the pieces always glide, even through a hit-stop
  const target = handTarget(t);
  const k = ease(HAND_EASE, dt);
  const h = game.hand;
  const stuckShudder = t.stuck > 0 && !reduceMotion ? (Math.random() - 0.5) * 1.6 : 0;
  h.x += (target.x + stuckShudder - h.x) * k;
  h.y += (target.y - h.y) * k;
  h.ang += (near(h.ang, target.ang) - h.ang) * k;
  h.len += (target.len - h.len) * k;
  const kp = ease(PIECE_EASE, dt);
  for (const p of t.pieces) {
    p.sx += (p.ox - p.sx) * kp;
    p.sy += (p.oy - p.sy) * kp;
    p.wobble *= Math.exp(-9 * dt);
    p.bounce *= Math.exp(-5 * dt);
  }
  if (t.drag) {
    const cutoff = game.clock - TRAIL_LIFE;
    t.drag.trail = t.drag.trail.filter((q) => q.t >= cutoff);
  }

  // a bite of the blade freezes the clock for a moment: it lands harder
  if (game.hitStop > 0) {
    game.hitStop -= dt;
    return;
  }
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
  // the last seconds tick, louder and louder
  const whole = Math.ceil(t.time);
  if (whole < t.lastTick) {
    t.lastTick = whole;
    if (whole <= HURRY && whole > 0) {
      beep(1300 + (HURRY - whole) * 200, 0.04, 'square', 0.03 + (HURRY - whole) * 0.015);
      buzz(5);
    }
  }
  if (t.time <= 0) {
    t.time = 0;
    const n = t.pieces.length;
    finishTest(
      t,
      false,
      n === t.target - 1 ? 'ONE SHORT!' : `TIME UP: ${String(n)}/${String(t.target)}`,
    );
  }
}

/* ---------- input ---------- */

function worldPoint(e: { clientX: number; clientY: number }): Pt {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

/** Every position the browser saw since the last event (smooth trails on fast phones). */
function pointsOf(e: PointerEvent): Pt[] {
  const many = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
  return many.length > 0 ? many.map(worldPoint) : [worldPoint(e)];
}

stage.addEventListener('pointerdown', (e) => {
  unlockAudio();
  const t = game.test;
  if (game.mode !== 'cut' || !t || t.done || t.stuck > 0) return;
  const p = worldPoint(e);
  t.drag = { id: e.pointerId, a: p, b: p, trail: [{ ...p, t: game.clock }] };
  try {
    stage.setPointerCapture(e.pointerId);
  } catch {
    /* the pointer is already gone: the drag just ends early */
  }
});

stage.addEventListener('pointermove', (e) => {
  const t = game.test;
  if (game.mode !== 'cut' || t?.drag?.id !== e.pointerId) return;
  for (const p of pointsOf(e)) t.drag.trail.push({ ...p, t: game.clock });
  t.drag.b = worldPoint(e);
});

stage.addEventListener('pointerup', (e) => {
  const t = game.test;
  if (game.mode !== 'cut' || t?.drag?.id !== e.pointerId) return;
  const { a } = t.drag;
  const b = worldPoint(e);
  t.drag = null;
  if (t.done || t.stuck > 0) return;
  if (Math.hypot(b.x - a.x, b.y - a.y) < TAP_MAX) tap(t, a);
  else swipe(t, a, b);
});

stage.addEventListener('pointercancel', (e) => {
  const t = game.test;
  if (game.mode === 'cut' && t?.drag?.id === e.pointerId) t.drag = null;
});

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') toggleMute();
});

/* ---------- effects ---------- */

function pop(text: string, x: number, y: number, c: string): void {
  game.pops.push({ text, x: clamp(x, 40, W - 40), y: clamp(y, 60, H - 30), c, t: 1 });
}

function burst(a: Pt, b: Pt, mat: Material): void {
  if (reduceMotion) return;
  for (let i = 0; i < 16; i++) {
    const k = Math.random();
    game.crumbs.push({
      x: lerp(a.x, b.x, k),
      y: lerp(a.y, b.y, k),
      vx: (Math.random() - 0.5) * 90,
      vy: -30 - Math.random() * 70,
      t: 0.45 + Math.random() * 0.35,
      c: mat === 'daikon' ? '#e9f6ff' : '#ffffff',
      size: mat === 'daikon' ? 1.5 : 2 + Math.random() * 1.5,
    });
  }
}

function sparkle(): void {
  if (reduceMotion) return;
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    game.crumbs.push({
      x: OBJ_X + Math.cos(a) * 30,
      y: OBJ_Y + Math.sin(a) * 20,
      vx: Math.cos(a) * 120,
      vy: Math.sin(a) * 90 - 40,
      t: 0.6,
      c: i % 2 === 0 ? '#ffd257' : '#ffffff',
      size: 2,
    });
  }
}

/** A point in a piece's own frame, in the world (where the piece is drawn). */
function toWorldPt(t: Test, p: Pt, piece: Piece): Pt {
  const x = p.x + piece.sx;
  const y = p.y + piece.sy;
  const c = Math.cos(t.angle);
  const s = Math.sin(t.angle);
  return { x: OBJ_X + x * c - y * s, y: OBJ_Y + x * s + y * c };
}

/* ---------- drawing: your hand ---------- */

/** Your sleeve's colour, to carry the forearm on from the hand picture to the edge of the screen. */
const SLEEVE = '#1d2440';

/**
 * Your own hand holding the knife (from the hand sheet), the heel of the blade at (x, y), the
 * edge running along `ang` and scaled so the blade is `len` px long. The sleeve is carried on off
 * the screen from where the picture's cuff ends.
 */
function drawHand(id: KnifeId, pose: Pose): void {
  const { x, y, ang, len } = pose;
  const art = HAND_ART[id];
  const s = len / (art.tip - art.heel);
  const c = Math.cos(ang);
  const sn = Math.sin(ang);
  // keep your arm on your side of the blade: mirror when the blade points back at you
  const f = c < 0 ? -1 : 1;
  const toWorld = (lx: number, ly: number): Pt => {
    const px = (lx - art.heel) * s;
    const py = (ly - art.edge) * s * f;
    return { x: x + px * c - py * sn, y: y + px * sn + py * c };
  };
  const [cuffX = 0, cuffY = 0] = art.cuff;
  // the sleeve: from just inside the cuff, on away from the hand
  const cuff = toWorld(cuffX + 14, cuffY - 10);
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
  const image = pics.hands.get(id);
  if (!ready(image)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(1, f);
  ctx.drawImage(image, -art.heel * s, -art.edge * s, art.w * s, art.h * s);
  ctx.restore();
}

/* ---------- drawing: places ---------- */

function drawStreet(): void {
  blit(pics.street, 0, 0, W, H);
}

/** Which picture of the shopkeeper: 0 neutral, 1 presenting, 2 unimpressed, 3 showing you out. */
function keeperPose(shop: Shop): number {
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

function drawShopInside(): void {
  blit(pics.shop, 0, 0, W, H);
  const shop = game.shop;
  if (!shop) return;
  const image = pics.keepers.get(shop.id)?.[keeperPose(shop)];
  if (!ready(image)) return;
  const h = (KEEPER_W * image.naturalHeight) / image.naturalWidth;
  // a gentle breath, so they're not a cardboard cut-out
  const breathe = reduceMotion ? 0 : Math.sin(game.clock * 1.6) * 0.8;
  ctx.drawImage(image, KEEPER_X - KEEPER_W / 2, KEEPER_FOOT - h + breathe, KEEPER_W, h - breathe);
}

/* ---------- drawing: the pieces ---------- */

function tracePoly(poly: readonly Pt[]): void {
  ctx.beginPath();
  poly.forEach((p, i) => {
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

function drawPieces(t: Test): void {
  const art = OBJECT_ART[t.obj.shape];
  const picture = pics.objects.get(t.obj.shape);
  ctx.save();
  ctx.translate(OBJ_X, OBJ_Y);
  ctx.rotate(t.angle);
  const place = (p: Piece, shadow: boolean): void => {
    const c = centroid(p.poly);
    const hop = Math.sin(p.bounce * Math.PI) * 4 * p.bounce;
    ctx.translate(p.sx + c.x + (shadow ? 3 : 0), p.sy + c.y - (shadow ? -4 : hop));
    ctx.rotate(p.wobble);
    const squash = 1 + p.bounce * 0.05;
    ctx.scale(squash, 1 / squash);
    ctx.translate(-c.x, -c.y);
  };
  for (const p of t.pieces) {
    ctx.save();
    place(p, true);
    tracePoly(p.poly);
    ctx.fillStyle = '#00000033';
    ctx.fill();
    ctx.restore();
  }
  for (const p of t.pieces) {
    ctx.save();
    place(p, false);
    tracePoly(p.poly);
    ctx.save();
    ctx.clip();
    blit(picture, -art.w / 2, -art.h / 2, art.w, art.h);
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
function drawRespect(): void {
  const shop = game.shop;
  if (!shop) return;
  const r = game.shownRespect;
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 100, W, 16);
  // their face, watching
  const face = pics.keepers.get(shop.id)?.[keeperPose(shop)];
  ctx.fillStyle = shop.color;
  ctx.fillRect(4, 101, 15, 15);
  if (ready(face)) {
    const fw = face.naturalWidth;
    ctx.drawImage(face, fw * 0.3, 0, fw * 0.4, fw * 0.4, 5, 102, 13, 13);
  }
  txt('RESPECT', 22, 105, '#c3ced8', 6);
  ctx.fillStyle = '#34445a';
  ctx.fillRect(70, 105, 120, 6);
  const real = game.respect[shop.id];
  // the part you just lost lingers red for a moment before the bar catches up
  if (real < r) {
    ctx.fillStyle = '#ff7a6a';
    ctx.fillRect(70, 105, 1.2 * r, 6);
  }
  ctx.fillStyle = real >= RESPECT.backRoom ? '#ffd257' : real > 30 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(70, 105, 1.2 * Math.min(r, real), 6);
  if (real > r) {
    ctx.fillStyle = '#ffffffaa';
    ctx.fillRect(70 + 1.2 * r, 105, 1.2 * (real - r), 6);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(70 + 1.2 * RESPECT.door, 103, 1, 10);
  ctx.fillRect(70 + 1.2 * RESPECT.backRoom, 103, 1, 10);
  const remark = game.remark;
  if (remark) {
    ctx.save();
    ctx.globalAlpha = clamp(remark.t * 2, 0, 1);
    const sign = remark.d > 0 ? '+' : '';
    txt(`${sign}${String(remark.d)}`, W - 8, 105, remark.good ? '#8fd14f' : '#ff7a6a', 6, 'right');
    // the bubble drops in from the meter
    const age = 2.2 - remark.t;
    const drop = reduceMotion ? 0 : (1 - clamp(age / 0.15, 0, 1)) * -8;
    ctx.translate(0, drop);
    ctx.fillStyle = '#ffffffee';
    ctx.fillRect(8, 120, W - 16, 16);
    ctx.fillRect(14, 117, 6, 3);
    txt(`"${remark.text}"`, W / 2, 125, '#1a2230', 6, 'center');
    ctx.restore();
  } else {
    txt(shop.name, W - 8, 105, '#c3ced8', 6, 'right');
  }
}

/** Text that pops: scaled about its centre by `s`. */
function popText(s: string, x: number, y: number, c: string, size: number, scale: number): void {
  ctx.save();
  ctx.translate(x, y + size / 2);
  ctx.scale(scale, scale);
  txt(s, 0, -size / 2, c, size, 'center');
  ctx.restore();
}

/* ---------- drawing: the frame ---------- */

function drawTrail(t: Test): void {
  if (!t.drag || t.drag.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const pts = t.drag.trail;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[i - 1];
    if (!p || !q) continue;
    const life = clamp(1 - (game.clock - p.t) / TRAIL_LIFE, 0, 1);
    ctx.strokeStyle = `rgba(255,255,255,${String(0.5 * life)})`;
    ctx.lineWidth = 1 + 3 * life;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCut(t: Test): void {
  blit(pics.board, 0, 0, W, H);
  drawPieces(t);
  for (const c of game.crumbs) {
    ctx.fillStyle = c.c;
    ctx.fillRect(c.x, c.y, c.size, c.size);
  }
  // the cut flash: a bright line with a soft glow
  if (game.flash) {
    const f = game.flash;
    ctx.save();
    ctx.globalAlpha = clamp(f.t / 0.25, 0, 1);
    ctx.lineCap = 'round';
    if (f.hit) {
      ctx.strokeStyle = '#ffffff55';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(f.a.x, f.a.y);
      ctx.lineTo(f.b.x, f.b.y);
      ctx.stroke();
    }
    ctx.strokeStyle = f.hit ? '#ffffff' : '#ffffff88';
    ctx.lineWidth = f.hit ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(f.a.x, f.a.y);
    ctx.lineTo(f.b.x, f.b.y);
    ctx.stroke();
    ctx.restore();
  }
  // where the blade will go: the dashed line (and, for a pulling knife, your real line, faint)
  const knife = game.knife;
  if (t.drag && !t.done) {
    const dragLen = Math.hypot(t.drag.b.x - t.drag.a.x, t.drag.b.y - t.drag.a.y);
    if (dragLen >= TAP_MAX) {
      const line = bladeLine(t.drag.a, t.drag.b);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -game.clock * 30;
      ctx.strokeStyle = line.short ? '#ff7a6a' : '#ffd257';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(line.a.x, line.a.y);
      ctx.lineTo(line.b.x, line.b.y);
      ctx.stroke();
      ctx.restore();
      if (knife.steer > 0) {
        ctx.save();
        ctx.strokeStyle = '#ffffff44';
        ctx.beginPath();
        ctx.moveTo(t.drag.a.x, t.drag.a.y);
        ctx.lineTo(t.drag.b.x, t.drag.b.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  drawTrail(t);
  drawHand(knife.id, game.hand);

  // the brief: how many pieces, what of, and the clock
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 34, W, 66);
  txt(`TEST ${String(game.session.length + 1)}/${String(TESTS_PER_SESSION)}`, 8, 40, '#9fd8ff', 7);
  txt(knife.name, W - 8, 40, '#9fd8ff', 7, 'right');
  txt(`CUT INTO ${String(t.target)}`, W / 2, 54, '#ffd257', 14, 'center');
  txt(t.obj.mat === 'daikon' ? 'DAIKON' : 'STYROFOAM', W / 2, 74, '#f4f1ea', 7, 'center');
  const k = t.time / t.timeMax;
  const hurry = t.time <= HURRY && !t.done;
  const pulse = hurry && !reduceMotion ? 0.5 + 0.5 * Math.sin(game.clock * 18) : 0;
  ctx.fillStyle = '#34445a';
  ctx.fillRect(10, 88, W - 20, 6);
  ctx.fillStyle = k > 0.3 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(10, 88 - pulse, (W - 20) * k, 6 + pulse * 2);
  drawRespect();
  // the count, which pops when it changes
  const count = t.pieces.length;
  const over = count > t.target;
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 450, 200, 30);
  const colour = over ? '#ff7a6a' : count === t.target ? '#8fd14f' : '#f4f1ea';
  const label = `PIECES ${String(count)}/${String(t.target)}`;
  const scale = 1 + Math.sin(game.countPop * Math.PI) * 0.25;
  ctx.save();
  ctx.translate(8, 459);
  ctx.scale(scale, scale);
  txt(label, 0, -4, colour, 8);
  ctx.restore();
  txt(`CUTS ${String(t.cuts)} PAR ${String(t.par)}`, 8, 468, '#c3ced8', 6);
  if (game.session.length === 0 && t.cuts === 0 && !t.drag && t.time > t.timeMax - 4) {
    const hint = knife.chop ? 'SWIPE ACROSS, OR TAP TO CHOP' : 'SWIPE STRAIGHT ACROSS';
    txt(hint, W / 2, 142, '#1a2230', 7, 'center');
  }
  if (t.done) {
    // the verdict stamps in: big, then settles
    const age = DONE_TIME - t.doneTime;
    const stamp = reduceMotion ? 1 : 1 + Math.max(0, 0.6 - age * 4);
    ctx.fillStyle = t.done.ok ? '#1f5a2acc' : '#6a1f1fcc';
    ctx.fillRect(20, 200, W - 40, 56);
    popText(
      t.done.ok ? 'EXACT!' : 'NOPE',
      W / 2,
      208,
      t.done.ok ? '#8fd14f' : '#ff7a6a',
      14,
      stamp,
    );
    txt(t.done.ok ? `+${String(t.done.points)}` : t.done.why, W / 2, 232, '#f4f1ea', 8, 'center');
  }
}

function draw(): void {
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
  const t = game.test;
  if (game.mode === 'cut' && t) drawCut(t);
  else if (game.mode === 'result' && t) drawCut(t);
  else if (game.mode === 'shop' || game.mode === 'door' || game.mode === 'result') drawShopInside();
  else drawStreet();
  for (const p of game.pops) {
    ctx.globalAlpha = clamp(p.t * 2, 0, 1);
    popText(p.text, p.x, p.y, p.c, 7, 1 + Math.max(0, p.t - 0.85) * 3);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawHud();
}

let hudText = '';
function drawHud(): void {
  const score = String(Math.min(MAX_SCORE, Math.round(game.testPoints))).padStart(6, '0');
  const clock = game.mode === 'title' ? '' : `${hhmm(game.minutes)} ${yen(game.yen)}`;
  const next = `${score}|${clock}`;
  if (next === hudText) return;
  hudText = next;
  byId('score').textContent = score;
  byId('clock').textContent = clock;
}

/* ---------- overlays ---------- */

const OVERLAYS = ['title', 'street', 'shop', 'result', 'door', 'over'] as const;
type Overlay = (typeof OVERLAYS)[number];

function hideOverlays(): void {
  for (const id of OVERLAYS) byId(id).hidden = true;
}
function showOnly(id: Overlay): void {
  hideOverlays();
  byId(id).hidden = false;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls !== '') e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** appendChild, because the Workers types shadow Element.append */
function add(parent: Node, ...kids: Node[]): void {
  for (const k of kids) parent.appendChild(k);
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function showStreet(): void {
  showOnly('street');
  byId('streetSay').textContent = game.streetSay;
  // late in the day: a glance at your watch
  const watch = imgEl('streetArt');
  watch.hidden = game.minutes < 16 * 60;
  watch.src = STORY_ART.watch;
  const list = byId('shops');
  list.textContent = '';
  for (const shop of SHOPS) {
    const st = shopStatus(shop);
    const b = button('btn shopbtn', '', () => {
      enterShop(shop);
    });
    b.style.setProperty('--c', shop.color);
    b.disabled = !st.go;
    const head = el('div');
    add(head, el('b', '', shop.name), el('span', `st ${st.go ? 'g' : 'r'}`, st.label));
    const r = game.respect[shop.id];
    const mood = r <= 30 ? ' They remember you...' : r >= RESPECT.backRoom ? ' They like you.' : '';
    add(b, head, el('div', 'dim', `${shop.jp} · ${shop.blurb}${mood}`));
    add(list, b);
  }
  add(
    list,
    button('btn ghost', 'CALL IT A DAY', () => {
      endDay();
    }),
  );
  game.streetSay = `${hhmm(game.minutes)}. ${String(game.level.walk)} min walk to any shop.`;
}

function chips(knife: Knife): string[] {
  const out = [`REACH ${String(knife.reach)}`];
  if (knife.chop) out.push('TAP CHOP');
  if (knife.steer > 0) out.push(`PULLS ${String(knife.steer)}°`);
  if (knife.stick[0] > 0 || knife.stick[1] > 0) out.push('STICKS');
  if (knife.time !== 0) out.push(`${knife.time > 0 ? '+' : ''}${String(knife.time)}s`);
  return out;
}

function showShop(shop: Shop, say: string): void {
  showOnly('shop');
  byId('shopName').textContent = `${shop.name} ${shop.jp}`;
  const close = hhmm(closeOf(shop));
  const r = game.respect[shop.id];
  byId('shopSay').textContent = `"${say}" ${shop.keeper}. Shuts ${close}. RESPECT ${String(r)}/100`;
  const list = byId('knives');
  list.textContent = '';
  const canTest = game.minutes + TEST_MINUTES <= closeOf(shop);
  for (const { id, master } of game.stock) {
    const knife = knifeOf(id);
    const price = priceAt(knife, shop, master);
    const card = el('div', master ? 'card master' : 'card');
    const pic = el('img');
    pic.alt = '';
    pic.src = KNIFE_ART[id].src;
    const info = el('div');
    if (master) add(info, el('span', 'chip y', "MASTER'S KNIFE"), el('br'));
    add(info, el('b', '', `${knife.name} ${knife.jp}`), el('br'));
    add(info, el('span', price > game.yen ? 'r' : 'y', yen(price)));
    const traits = el('div');
    for (const c of chips(knife)) add(traits, el('span', 'chip', c));
    const acts = el('div', 'acts');
    const test = button('btn ghost', canTest ? `TEST ${String(TEST_MINUTES)}m` : 'NO TIME', () => {
      startSession(id);
    });
    test.disabled = !canTest;
    const buyBtn = button('btn', price > game.yen ? 'TOO PRICEY' : 'BUY GIFT', () => {
      buy(id, master);
    });
    buyBtn.disabled = price > game.yen;
    add(acts, test, buyBtn);
    const right = el('div');
    add(right, traits, el('div', 'dim', knife.blurb));
    add(card, pic, info, right, acts);
    add(list, card);
  }
  byId('reroll').hidden = shop.perk !== 'reroll' || game.rerolled;
}

function showResult(total: number): void {
  showOnly('result');
  const ok = game.session.filter((r) => r.ok).length;
  byId('resultTitle').textContent =
    `${game.knife.name}: ${String(ok)}/${String(TESTS_PER_SESSION)}`;
  const lines = byId('resultLines');
  lines.textContent = '';
  for (const r of game.session) add(lines, el('span', r.ok ? 'g' : 'r', r.line), el('br'));
  byId('resultPts').textContent = `+${String(total)}`;
}

function showOver(score: number, base: number, gift: number): void {
  showOnly('over');
  const g = game.gift;
  imgEl('overArt').src = g ? STORY_ART.gift : STORY_ART.shutter;
  const verdict = byId('verdict');
  const story = byId('story');
  if (g) {
    verdict.textContent = g.respect <= 30 ? 'BOUGHT. BARELY.' : 'WRAPPED!';
    const extra = g.shop.perk === 'sharp' ? ' Engraved for free.' : '';
    const master = g.master ? "A master's knife from the back room! " : '';
    const wrap =
      g.respect >= RESPECT.backRoom
        ? 'They bowed you out of the shop.'
        : g.respect <= 30
          ? 'They sold it to you with a long sigh.'
          : 'They wrapped it politely.';
    story.textContent = `${master}${g.knife.name} from ${g.shop.name}, ${yen(g.price)}.${extra} ${wrap} Your friend: "${REACTIONS[g.knife.id]}"`;
  } else {
    verdict.textContent = 'EMPTY-HANDED';
    const n = game.banned.length;
    story.textContent =
      n > 0
        ? `Shown the door by ${String(n)} shop${n > 1 ? 's' : ''}. Word travels fast on Kappabashi. Maybe a nice card instead?`
        : 'The shutters came down all along Kappabashi. Maybe a nice card instead?';
  }
  byId('final').textContent = String(score);
  byId('stats').textContent =
    `TESTS ${String(game.testsDone)} · CUTS ${String(game.testPoints)} · GIFT ${String(gift)} · BEST ${String(game.best)}`;
  byId('mode').textContent = levelLabel(game.level, base);
}

imgEl('titleArt').src = STORY_ART.map;

onLevelPick(LEVELS, (level) => {
  startDay(level);
});
byId('again').addEventListener('click', () => {
  startDay(game.level);
});
byId('levels').addEventListener('click', () => {
  game.mode = 'title';
  game.test = null;
  showOnly('title');
});
byId('leave').addEventListener('click', () => {
  game.streetSay = `${hhmm(game.minutes)}. Back out on Kappabashi.`;
  goStreet();
});
byId('reroll').addEventListener('click', () => {
  reroll();
});
byId('doorOk').addEventListener('click', () => {
  goStreet();
});
byId('resultOk').addEventListener('click', () => {
  afterResult();
});

startLoop(update, draw, { pauseWhenHidden: true });
