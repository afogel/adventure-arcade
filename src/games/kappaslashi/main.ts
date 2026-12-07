// Kappaslashi: one day on Kappabashi, the kitchen-knife street, hunting for a gift knife. Walk
// between real shops (each with its hours and its twist), test their knives on daikon and
// styrofoam packing peanuts by cutting into EXACTLY the number of pieces asked, in time,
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
  DAY_END,
  DAY_START,
  KNIVES,
  LEVELS,
  OBJECTS,
  REACTIONS,
  RESPECT,
  SHOPS,
  QUICK_TEST_MINUTES,
  TEST_MINUTES,
  TESTS_PER_SESSION,
} from './data';
import type { Knife, KnifeId, Level, Material, ObjectDef, Shop, ShopId } from './data';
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
const WORLD_W = 320;
const WORLD_H = 480;
const SCALE = 2;
/** Where the thing being cut sits on the board. */
const OBJ_X = 160;
const OBJ_Y = 262;
/** A press that moves less than this (world px) is a tap. */
const TAP_MAX = 10;
/** Seconds the how-to ghost plays for (twice through). */
const HINT_TIME = 1.6;
/** On the first test of the day, show the how-to if nothing's been cut after this long. */
const IDLE_HINT = 2.5;
/** How far apart the two sides of a cut drift, in world px. */
const SPREAD = 3;
/** Styrofoam is light: cut peanut halves fly further apart, and near-misses get blown aside. */
const FOAM_SPREAD = 9;
const FOAM_PUSH = 7;
const FOAM_NEAR = 16;
/** A packing peanut, in board pixels. */
const PEANUT_LEN = 40;
const PEANUT_W = 20;
const PEANUT_PINCH = 2.5;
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
  const element = byId(id);
  if (!(element instanceof HTMLImageElement))
    throw new Error(`Kappaslashi: #${id} is not an <img>`);
  return element;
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

const knifeById = new Map<KnifeId, Knife>(KNIVES.map((knife) => [knife.id, knife]));
function knifeOf(id: KnifeId): Knife {
  return need(knifeById.get(id), `knife ${id}`);
}

/* ---------- state ---------- */

type Mode = 'title' | 'street' | 'shop' | 'cut' | 'result' | 'door' | 'over';

interface Piece {
  /** outline, in the object's own coordinates */
  poly: Pt[];
  /** where the piece has been pushed to (the cut maths uses this) */
  offsetX: number;
  offsetY: number;
  /** where it's drawn: eases toward ox, oy so pieces glide apart */
  shownX: number;
  shownY: number;
  /** a little twist and bounce that settle down (drawing only) */
  wobble: number;
  bounce: number;
}

interface Drag {
  id: number;
  start: Pt;
  end: Pt;
  /** recent finger positions, for the trail: x, y and the clock when it was there */
  trail: { x: number; y: number; time: number }[];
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
  master: boolean;
  respect: number;
}

interface Remark {
  text: string;
  good: boolean;
  timeLeft: number;
  /** how long it shows for, in seconds */
  life: number;
  /** the respect change it came with (0: just talking) */
  delta: number;
}

/** A gentle "how to" shown on the board: a ghost finger swiping (or chopping) across. */
interface Hint {
  x: number;
  y: number;
  timeLeft: number;
}

interface Pop {
  text: string;
  x: number;
  y: number;
  colour: string;
  timeLeft: number;
}

interface Crumb {
  x: number;
  y: number;
  speedX: number;
  speedY: number;
  timeLeft: number;
  colour: string;
  size: number;
}

interface Flash {
  start: Pt;
  end: Pt;
  timeLeft: number;
  hit: boolean;
}

interface Game {
  mode: Mode;
  level: Level;
  /** seconds since the page loaded (never reset) */
  clock: number;
  /** the time of day, in minutes after midnight */
  minutes: number;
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
  /** the how-to ghost, after a tap that can't cut or when you haven't started */
  hint: Hint | null;
  /** where your finger just went down: a ring, so you know the board felt it */
  touch: { x: number; y: number; timeLeft: number } | null;
  /** the first test of the day has shown its how-to already */
  hinted: boolean;
  gift: Gift | null;
  best: number;
  /** your hand as drawn: it eases toward where it should be */
  hand: Pose;
  pops: Pop[];
  crumbs: Crumb[];
  flash: Flash | null;
  chop: { x: number; timeLeft: number } | null;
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
  testPoints: 0,
  testsDone: 0,
  mastery: {},
  seisukeClose: DAY_END,
  seisukeKnown: false,
  shop: null,
  stock: [],
  streetSay: '',
  knife: knifeOf('gyuto'),
  session: [],
  test: null,
  respect: freshRespect(),
  shownRespect: RESPECT.start,
  banned: [],
  remark: null,
  hint: null,
  touch: null,
  hinted: false,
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
  for (let index = out.length - 1; index > 0; index--) {
    const swapWith = Math.floor(Math.random() * (index + 1));
    const item = need(out[index], 'item');
    out[index] = need(out[swapWith], 'item');
    out[swapWith] = item;
  }
  return out;
}

/** 1 - e^(-rate dt): how far to ease toward a target this frame, whatever the frame rate. */
function ease(rate: number, elapsed: number): number {
  return 1 - Math.exp(-rate * elapsed);
}

/** The angle `b` turned to be within half a turn of `a`, so easing goes the short way round. */
function near(from: number, to: number): number {
  let difference = to - from;
  while (difference > Math.PI) difference -= Math.PI * 2;
  while (difference < -Math.PI) difference += Math.PI * 2;
  return from + difference;
}

function hhmm(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  return `${String(hours)}:${String(mins).padStart(2, '0')}`;
}

/** Minutes a test session takes at this shop. */
function testMinutes(shop: Shop): number {
  return shop.perk === 'quick' ? QUICK_TEST_MINUTES : TEST_MINUTES;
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
  const change = delta < 0 ? Math.round(delta * shop.snob) : delta;
  game.respect[shop.id] = clamp(game.respect[shop.id] + change, 0, 100);
  game.remark = {
    text: pick(change < 0 ? shop.bad : shop.good),
    good: change > 0,
    timeLeft: 2.2,
    life: 2.2,
    delta: change,
  };
}

/** If they think enough of you now, they bring a master's knife out of the back. */
function maybeBackRoom(shop: Shop): boolean {
  if (game.respect[shop.id] < RESPECT.backRoom || game.stock.some((item) => item.master))
    return false;
  // the knife you'd most like to give comes back out, signed by the master
  const best = [...game.stock].sort(
    (first, second) => knifeOf(second.id).gift - knifeOf(first.id).gift,
  )[0];
  if (!best) return false;
  best.master = true;
  game.stock = [best, ...game.stock.filter((item) => item !== best)];
  return true;
}

/* ---------- pictures ---------- */

/** The daikon shapes, drawn from Ariel's art; peanuts are drawn in code (see drawPeanut). */
const SHAPES = ['whole', 'log', 'round'] as const;
type ArtShape = (typeof SHAPES)[number];

const pics = {
  street: img(STREET_IMG),
  shop: img(SHOP_IMG),
  board: img(BOARD_IMG),
  objects: new Map(SHAPES.map((shape) => [shape, img(OBJECT_ART[shape].src)])),
  hands: new Map(KNIVES.map((knife) => [knife.id, img(HAND_ART[knife.id].src)])),
  keepers: new Map(SHOPS.map((shop) => [shop.id, KEEPER_ART[shop.id].map((src) => img(src))])),
};

function ready(image: HTMLImageElement | undefined): image is HTMLImageElement {
  return image !== undefined && image.complete && image.naturalWidth > 0;
}

/** Draws `image` at x, y, w, h once it has loaded. */
function blit(
  image: HTMLImageElement | undefined,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  if (ready(image)) ctx.drawImage(image, x, y, width, height);
}

/** The outline of a thing you cut, traced from its picture, in its own coordinates. */
function outline(shape: ArtShape): Pt[] {
  return OBJECT_ART[shape].poly.map(([x, y]) => ({ x: x ?? 0, y: y ?? 0 }));
}

/** One styrofoam packing peanut: a fat, slightly bent figure-eight, turned by `rot`. */
function peanutPoly(rot: number, bend: number): Pt[] {
  const len = PEANUT_LEN / 2;
  const radius = PEANUT_W / 2;
  const steps = 12;
  // the spine bends a little, and the waist pinches in a little (not so much that it splits cuts)
  const spine = (along: number): Pt => ({
    x: (along * 2 - 1) * len,
    y: bend * Math.sin(Math.PI * along),
  });
  const half = (along: number): number =>
    radius - PEANUT_PINCH * Math.max(0, Math.cos(Math.PI * 2 * (along - 0.5)));
  const outlinePoints: Pt[] = [];
  for (let step = 0; step <= steps; step++) {
    const centre = spine(step / steps);
    outlinePoints.push({ x: centre.x, y: centre.y + half(step / steps) });
  }
  // round end cap at the right
  const right = spine(1);
  for (let step = 1; step < 6; step++) {
    const angle = Math.PI / 2 - (step / 6) * Math.PI;
    outlinePoints.push({
      x: right.x + Math.cos(angle) * radius,
      y: right.y + Math.sin(angle) * radius,
    });
  }
  for (let step = steps; step >= 0; step--) {
    const centre = spine(step / steps);
    outlinePoints.push({ x: centre.x, y: centre.y - half(step / steps) });
  }
  const left = spine(0);
  for (let step = 1; step < 6; step++) {
    const angle = -Math.PI / 2 - (step / 6) * Math.PI;
    outlinePoints.push({
      x: left.x + Math.cos(angle) * radius,
      y: left.y + Math.sin(angle) * radius,
    });
  }
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  return outlinePoints.map((point) => ({
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos,
  }));
}

/** A handful of peanuts dropped on the board, none touching. */
function scatterPeanuts(count: number): Piece[] {
  const spots: Pt[] = [];
  for (let tries = 0; spots.length < count && tries < 500; tries++) {
    const spot = { x: (Math.random() * 2 - 1) * 95, y: (Math.random() * 2 - 1) * 50 };
    if (spots.every((other) => Math.hypot(other.x - spot.x, other.y - spot.y) > PEANUT_LEN + 10))
      spots.push(spot);
  }
  return spots.map((spot, order) => ({
    poly: peanutPoly(Math.random() * Math.PI, (Math.random() < 0.5 ? -1 : 1) * 2.5),
    offsetX: spot.x,
    offsetY: spot.y,
    shownX: spot.x,
    // they rain down one after another
    shownY: reduceMotion ? spot.y : spot.y - 30 - order * 14,
    wobble: 0,
    bounce: 0.6,
  }));
}

/* ---------- the day: street and shops ---------- */

function startDay(level: Level): void {
  unlockAudio();
  Object.assign(game, {
    level,
    minutes: DAY_START,
    testPoints: 0,
    testsDone: 0,
    mastery: {},
    respect: freshRespect(),
    banned: [],
    remark: null,
    hint: null,
    touch: null,
    hinted: false,
    seisukeClose: pick([17 * 60, 17 * 60 + 30, 18 * 60]),
    seisukeKnown: false,
    shop: null,
    gift: null,
    pops: [],
    crumbs: [],
    flash: null,
    chop: null,
    streetSay: `${level.day}. Five knife shops, one gift.`,
  } satisfies Partial<Game>);
  // no browsing first: you start at Tsubaya's counter, and they hand you a knife to try at once
  const first = need(SHOPS[0], 'first shop');
  enterShop(first, true);
  const knife = need(game.stock[0], 'first knife');
  startSession(knife.id);
  const name = knifeOf(knife.id).name.toLowerCase();
  game.remark = {
    text: `Here, try our ${name}. Show me.`,
    good: true,
    timeLeft: 3.5,
    life: 3.5,
    delta: 0,
  };
}

/** Whether you can get to `shop` from here, and what its button says. */
function shopStatus(shop: Shop): { go: boolean; label: string } {
  const arrive = game.minutes + game.level.walk;
  if (game.banned.includes(shop.id)) return { go: false, label: 'NOT WELCOME' };
  if (shop.perk === 'calm' && game.level.day === 'SUNDAY')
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
  const reachable = SHOPS.some((shop) => shopStatus(shop).go);
  if (!reachable || game.minutes >= DAY_END) {
    endDay();
    return;
  }
  showStreet();
}

function enterShop(shop: Shop, here = false): void {
  if (!here && !shopStatus(shop).go) return;
  if (!here) game.minutes += game.level.walk;
  if (shop.id === 'seisuke') game.seisukeKnown = true;
  if (game.minutes < shop.open) game.minutes = shop.open; // wait outside for the shutter to go up
  if (game.minutes >= closeOf(shop)) {
    beep(150, 0.3, 'sawtooth', 0.07, -50);
    game.streetSay = `${shop.name} shut at ${hhmm(closeOf(shop))}. Their hours vary! Time lost.`;
    goStreet();
    return;
  }
  game.shop = shop;
  game.stock = shuffle(KNIVES.map((knife) => ({ id: knife.id, master: false })));
  game.shownRespect = game.respect[shop.id];
  game.mode = 'shop';
  beep(660, 0.06, 'triangle', 0.06);
  beep(880, 0.08, 'triangle', 0.06, 0, 0.07);
  showShop(shop, shop.hello);
}

function buy(id: KnifeId, master: boolean): void {
  const knife = knifeOf(id);
  const shop = game.shop;
  if (!shop) return;
  game.gift = { knife, shop, master, respect: game.respect[shop.id] };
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
  if (!shop || game.minutes + testMinutes(shop) > closeOf(shop)) return;
  game.minutes += testMinutes(shop);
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
  const pool = OBJECTS.filter((thing) => thing.tier <= maxTier);
  const hard = pool.filter((thing) => thing.tier === maxTier);
  const obj = Math.random() < 0.5 ? pick(hard) : pick(pool);
  const target = pick(obj.targets);
  const balance = game.shop?.perk === 'balance' ? 3 : 0;
  const time = level.time + game.knife.time + balance + target * 0.6;
  // it drops onto the board: starts a little high, bounces in
  const pieces =
    obj.shape === 'peanuts'
      ? scatterPeanuts(obj.count ?? 3)
      : [
          {
            poly: outline(obj.shape),
            offsetX: 0,
            offsetY: 0,
            shownX: 0,
            shownY: reduceMotion ? 0 : -14,
            wobble: 0,
            bounce: 0.6,
          },
        ];
  game.test = {
    obj,
    target,
    par: Math.max(1, obj.par(target)),
    pieces,
    angle: (Math.random() - 0.5) * 0.3 * (obj.tier > 0 ? 1 : 0),
    spin: obj.tier > 0 ? level.spin * (Math.random() < 0.5 ? -1 : 1) : 0,
    time,
    timeMax: time,
    cuts: 0,
    stuck: 0,
    done: null,
    doneTime: 0,
    drag: null,
    // a crumb is judged against one thing on the board (one peanut, or the daikon)
    full: Math.abs(area(need(pieces[0], 'piece').poly)),
    lastTick: Math.ceil(time),
  };
  game.flash = null;
  game.chop = null;
  game.countPop = 0;
}

/** The world point `p` in the frame of the object's pieces (it may be turning). */
function toLocal(point: Pt, test: Test): Pt {
  const dx = point.x - OBJ_X;
  const dy = point.y - OBJ_Y;
  const cos = Math.cos(-test.angle);
  const sin = Math.sin(-test.angle);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

interface Blade {
  start: Pt;
  end: Pt;
  ang: number;
  /** where the tip would be at full reach */
  full: Pt;
  /** the swipe was longer than the blade */
  short: boolean;
}

/** The blade that a swipe from `a` toward `b` really makes with this knife: reach and pull. */
function bladeLine(start: Pt, end: Pt): Blade {
  const knife = game.knife;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const steer = (knife.steer * Math.PI) / 180;
  const ang = Math.atan2(dy, dx) + steer;
  const reach = Math.min(len, knife.reach);
  return {
    start: start,
    end: { x: start.x + Math.cos(ang) * reach, y: start.y + Math.sin(ang) * reach },
    ang,
    full: { x: start.x + Math.cos(ang) * knife.reach, y: start.y + Math.sin(ang) * knife.reach },
    short: len > knife.reach,
  };
}

/** Cuts every piece the world segment a-b passes right through. Returns the new pieces. */
function slice(test: Test, start: Pt, end: Pt): Piece[] {
  const localStart = toLocal(start, test);
  const localEnd = toLocal(end, test);
  const normalX = -(localEnd.y - localStart.y);
  const normalY = localEnd.x - localStart.x;
  const normalLength = Math.hypot(normalX, normalY) || 1;
  const made: Piece[] = [];
  const next: Piece[] = [];
  const spread = test.obj.mat === 'foam' ? FOAM_SPREAD * (0.8 + Math.random() * 0.4) : SPREAD;
  for (const piece of test.pieces) {
    const pieceStart = { x: localStart.x - piece.offsetX, y: localStart.y - piece.offsetY };
    const pieceEnd = { x: localEnd.x - piece.offsetX, y: localEnd.y - piece.offsetY };
    const parts = cut(piece.poly, pieceStart, pieceEnd);
    if (!parts) {
      next.push(piece);
      continue;
    }
    for (const poly of parts) {
      const centre = centroid(poly);
      const side =
        Math.sign((centre.x - pieceStart.x) * normalX + (centre.y - pieceStart.y) * normalY) || 1;
      const fresh: Piece = {
        poly,
        offsetX: piece.offsetX + (side * spread * normalX) / normalLength,
        offsetY: piece.offsetY + (side * spread * normalY) / normalLength,
        // drawn where the old piece was: they glide apart from there
        shownX: piece.shownX,
        shownY: piece.shownY,
        wobble: reduceMotion ? 0 : side * (0.04 + Math.random() * 0.04),
        bounce: 0,
      };
      made.push(fresh);
      next.push(fresh);
    }
  }
  test.pieces = next;
  return made;
}

/** Daikon is slippery: after a cut every piece skids a little, and the whole thing turns. */
function slip(test: Test): void {
  if (test.obj.mat !== 'daikon') return;
  const ang = Math.random() * Math.PI * 2;
  const dist = SLIP * (0.4 + Math.random() * 0.6);
  for (const piece of test.pieces) {
    piece.offsetX += Math.cos(ang) * dist * (0.7 + Math.random() * 0.6);
    piece.offsetY += Math.sin(ang) * dist * (0.7 + Math.random() * 0.6);
  }
  test.angle += (Math.random() - 0.5) * 2 * SLIP_TURN;
}

/**
 * Styrofoam is light: the swish of a blade that passes close by (without cutting) blows a peanut
 * aside, and everything shuffles a little. Fair, but you have to aim again.
 */
function blowAside(test: Test, start: Pt, end: Pt, cutNow: readonly Piece[]): void {
  if (test.obj.mat !== 'foam') return;
  const localStart = toLocal(start, test);
  const localEnd = toLocal(end, test);
  const dx = localEnd.x - localStart.x;
  const dy = localEnd.y - localStart.y;
  const len = Math.hypot(dx, dy) || 1;
  for (const piece of test.pieces) {
    if (cutNow.includes(piece)) continue;
    const centre = centroid(piece.poly);
    const fromStartX = centre.x + piece.offsetX - localStart.x;
    const fromStartY = centre.y + piece.offsetY - localStart.y;
    const along = (fromStartX * dx + fromStartY * dy) / len;
    const off = (fromStartX * -dy + fromStartY * dx) / len;
    if (along > -FOAM_NEAR && along < len + FOAM_NEAR && Math.abs(off) < FOAM_NEAR + PEANUT_W) {
      const side = Math.sign(off) || 1;
      piece.offsetX += (side * -dy * FOAM_PUSH) / len;
      piece.offsetY += (side * dx * FOAM_PUSH) / len;
      piece.wobble += side * 0.15;
    } else {
      piece.offsetX += (Math.random() - 0.5) * 2;
      piece.offsetY += (Math.random() - 0.5) * 2;
    }
  }
  // nothing leaves the board
  for (const piece of test.pieces) {
    const centre = centroid(piece.poly);
    piece.offsetX = clamp(piece.offsetX + centre.x, -135, 135) - centre.x;
    piece.offsetY = clamp(piece.offsetY + centre.y, -85, 85) - centre.y;
  }
}

/** Would a longer blade along this line have cut something? (for "blade too short") */
function wouldCut(test: Test, line: Blade): boolean {
  const far = {
    x: line.start.x + (line.full.x - line.start.x) * 3,
    y: line.start.y + (line.full.y - line.start.y) * 3,
  };
  const back = {
    x: line.start.x - (line.full.x - line.start.x) * 2,
    y: line.start.y - (line.full.y - line.start.y) * 2,
  };
  const localBack = toLocal(back, test);
  const localFar = toLocal(far, test);
  return test.pieces.some(
    (piece) =>
      cut(
        piece.poly,
        { x: localBack.x - piece.offsetX, y: localBack.y - piece.offsetY },
        { x: localFar.x - piece.offsetX, y: localFar.y - piece.offsetY },
      ) !== null,
  );
}

function afterCut(test: Test, made: Piece[], start: Pt, end: Pt): void {
  if (made.length === 0) return;
  const mat = test.obj.mat;
  test.cuts++;
  burst(start, end, mat);
  if (!reduceMotion) game.hitStop = HIT_STOP;
  game.countPop = 1;
  buzz(8);
  const crumbs = made.filter((piece) => Math.abs(area(piece.poly)) < test.full * CRUMB);
  if (crumbs.length > 0 && mat === 'foam') {
    // a sliver of styrofoam just crumbles away: it doesn't count
    const crumb = need(crumbs[0], 'crumb');
    const where = toWorldPt(test, centroid(crumb.poly), crumb);
    pop('POOF', where.x, where.y - 10, '#c3ced8');
    test.pieces = test.pieces.filter((piece) => !crumbs.includes(piece));
  } else if (crumbs.length > 0) {
    // daikon crumbs count as pieces, though: the infuriating part
    const crumb = need(crumbs[0], 'crumb');
    const where = toWorldPt(test, centroid(crumb.poly), crumb);
    pop(
      crumbs.length > 1 ? `${String(crumbs.length)} CRUMBS COUNT!` : 'A CRUMB COUNTS!',
      where.x,
      where.y - 12,
      '#ff9a4a',
    );
  }
  const stick = game.shop?.perk === 'sharp' ? 0 : game.knife.stick[mat === 'daikon' ? 0 : 1];
  if (stick > 0) {
    test.stuck = stick;
    judge(RESPECT.stuck);
    pop('STUCK!', (start.x + end.x) / 2, (start.y + end.y) / 2 - 10, '#ff9a4a');
    beep(110, 0.18, 'triangle', 0.08);
  }
  slip(test);
  const count = test.pieces.length;
  if (count === test.target) finishTest(test, true, 'EXACT!');
  else if (count > test.target)
    finishTest(test, false, `TOO MANY: ${String(count)}/${String(test.target)}`);
}

function swipe(test: Test, start: Pt, end: Pt): void {
  const line = bladeLine(start, end);
  const made = slice(test, line.start, line.end);
  blowAside(test, line.start, line.end, made);
  game.flash = { start: line.start, end: line.end, timeLeft: 0.25, hit: made.length > 0 };
  if (made.length > 0) {
    beep(test.obj.mat === 'daikon' ? 1100 : 700, 0.09, 'sawtooth', 0.05, -500);
  } else if (line.short && wouldCut(test, line)) {
    pop('BLADE TOO SHORT', line.end.x, line.end.y - 8, '#ff7a6a');
    beep(220, 0.08, 'square', 0.05);
    judge(RESPECT.tooShort);
  } else {
    beep(330, 0.05, 'triangle', 0.04);
    judge(RESPECT.miss);
  }
  afterCut(test, made, line.start, line.end);
}

function tap(test: Test, point: Pt): void {
  if (!game.knife.chop) {
    // this blade slices, it doesn't chop: show how, right where you tapped (no penalty)
    game.hint = { x: point.x, y: point.y, timeLeft: HINT_TIME };
    pop('SWIPE ACROSS TO CUT', point.x, point.y - 14, '#ffd257');
    beep(520, 0.05, 'triangle', 0.04);
    buzz(6);
    return;
  }
  const top = { x: point.x, y: OBJ_Y - 150 };
  const bottom = { x: point.x, y: OBJ_Y + 150 };
  const made = slice(test, top, bottom);
  game.chop = { x: point.x, timeLeft: 0.2 };
  game.flash = { start: top, end: bottom, timeLeft: 0.25, hit: made.length > 0 };
  beep(made.length > 0 ? 260 : 180, 0.08, 'square', 0.08, -90);
  if (made.length > 0 && !reduceMotion) game.shake = 0.12;
  if (made.length > 0) pop('CHOP!', point.x, OBJ_Y - 70, '#f4f1ea');
  else {
    blowAside(test, top, bottom, made);
    pop('TAP RIGHT ON IT TO CHOP', point.x, point.y - 14, '#ffd257');
  }
  afterCut(test, made, { x: point.x, y: OBJ_Y - 60 }, { x: point.x, y: OBJ_Y + 60 });
}

function evenness(test: Test): number {
  const areas = test.pieces.map((piece) => Math.abs(area(piece.poly)));
  return Math.min(...areas) / Math.max(...areas);
}

function finishTest(test: Test, ok: boolean, why: string): void {
  if (test.done) return;
  let points = 0;
  let line: string;
  const name = `${test.obj.mat === 'daikon' ? 'DAIKON' : 'FOAM'} x${String(test.target)}`;
  if (ok) {
    const secs = Math.ceil(test.time);
    const par = test.cuts <= test.par;
    const even = Math.round(EVEN_POINTS * evenness(test));
    points = test.target * PIECE_POINTS + secs * SECOND_POINTS + (par ? PAR_POINTS : 0) + even;
    line = `${name} OK +${String(points)}${par ? ' PAR' : ''}`;
    judge(RESPECT.exact + (par ? RESPECT.par : 0));
    beep(784, 0.08, 'square', 0.06);
    beep(1047, 0.12, 'square', 0.06, 0, 0.08);
    buzz([10, 40, 10]);
    // the pieces hop for joy, and a few sparkles
    for (const piece of test.pieces) piece.bounce = 1;
    sparkle();
  } else {
    line = `${name} ${why}`;
    judge(why.startsWith('TIME') ? RESPECT.timeUp : RESPECT.overcut);
    beep(170, 0.35, 'sawtooth', 0.07, -60);
    buzz(40);
    if (!reduceMotion) game.shake = 0.25;
    for (const piece of test.pieces) piece.wobble += (Math.random() - 0.5) * 0.2;
  }
  test.done = { ok, why, points };
  test.doneTime = DONE_TIME;
  test.drag = null;
  game.session.push({ ok, points, line });
}

function endSession(): void {
  const total = game.session.reduce((sum, result) => sum + result.points, 0);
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
    const respect = game.respect[shop.id];
    let say =
      respect >= 60
        ? 'You clearly know knives.'
        : respect >= 35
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
  const bought = game.gift;
  if (!bought) return 0;
  const engrave = bought.shop.perk === 'sharp' ? ENGRAVE_POINTS : 0;
  return Math.round(
    bought.knife.gift *
      GIFT_POINTS *
      bought.shop.giftMul *
      (bought.master ? RESPECT.masterGift : 1) +
      bought.respect * RESPECT.giftPoints +
      engrave +
      0.5 * (game.mastery[bought.knife.id] ?? 0),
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
function handTarget(test: Test): Pose {
  const knife = game.knife;
  if (test.drag && !test.done) {
    const dragLen = Math.hypot(
      test.drag.end.x - test.drag.start.x,
      test.drag.end.y - test.drag.start.y,
    );
    if (dragLen >= TAP_MAX) {
      const line = bladeLine(test.drag.start, test.drag.end);
      // hold it from the end nearer you, the blade reaching away along the cut
      if (line.end.y > line.start.y)
        return { x: line.end.x, y: line.end.y, ang: line.ang + Math.PI, len: knife.reach };
      return { x: line.start.x, y: line.start.y, ang: line.ang, len: knife.reach };
    }
  }
  if (game.chop) return { x: game.chop.x, y: OBJ_Y + 120, ang: -Math.PI / 2, len: 170 };
  if (test.stuck > 0 && game.flash) {
    const flash = game.flash;
    const ang = Math.atan2(flash.end.y - flash.start.y, flash.end.x - flash.start.x);
    if (flash.end.y > flash.start.y)
      return { x: flash.end.x, y: flash.end.y, ang: ang + Math.PI, len: knife.reach };
    return { x: flash.start.x, y: flash.start.y, ang, len: knife.reach };
  }
  // at rest, breathing a little
  const bob = reduceMotion ? 0 : Math.sin(game.clock * 2.2) * 1.5;
  return { x: REST.x, y: REST.y + bob, ang: REST.ang, len: knife.reach * REST.len };
}

function update(elapsed: number): void {
  game.clock += elapsed;
  game.shake = Math.max(0, game.shake - elapsed);
  game.countPop = Math.max(0, game.countPop - elapsed * 4);
  if (game.shop)
    game.shownRespect +=
      (game.respect[game.shop.id] - game.shownRespect) * ease(METER_EASE, elapsed);
  if (game.flash) {
    game.flash.timeLeft -= elapsed;
    if (game.flash.timeLeft <= 0) game.flash = null;
  }
  if (game.chop) {
    game.chop.timeLeft -= elapsed;
    if (game.chop.timeLeft <= 0) game.chop = null;
  }
  for (const popup of game.pops) {
    popup.timeLeft -= elapsed;
    popup.y -= 14 * elapsed;
  }
  game.pops = game.pops.filter((popup) => popup.timeLeft > 0);
  if (game.hint) {
    game.hint.timeLeft -= elapsed;
    if (game.hint.timeLeft <= 0) game.hint = null;
  }
  if (game.touch) {
    game.touch.timeLeft -= elapsed;
    if (game.touch.timeLeft <= 0) game.touch = null;
  }
  if (game.remark) {
    game.remark.timeLeft -= elapsed;
    if (game.remark.timeLeft <= 0) game.remark = null;
  }
  for (const crumb of game.crumbs) {
    crumb.timeLeft -= elapsed;
    crumb.x += crumb.speedX * elapsed;
    crumb.y += crumb.speedY * elapsed;
    crumb.speedY += 160 * elapsed;
  }
  game.crumbs = game.crumbs.filter((crumb) => crumb.timeLeft > 0);

  const test = game.test;
  if (game.mode !== 'cut' || !test) return;

  // the hand and the pieces always glide, even through a hit-stop
  const target = handTarget(test);
  const blend = ease(HAND_EASE, elapsed);
  const hand = game.hand;
  const stuckShudder = test.stuck > 0 && !reduceMotion ? (Math.random() - 0.5) * 1.6 : 0;
  hand.x += (target.x + stuckShudder - hand.x) * blend;
  hand.y += (target.y - hand.y) * blend;
  hand.ang += (near(hand.ang, target.ang) - hand.ang) * blend;
  hand.len += (target.len - hand.len) * blend;
  const pieceBlend = ease(PIECE_EASE, elapsed);
  for (const piece of test.pieces) {
    piece.shownX += (piece.offsetX - piece.shownX) * pieceBlend;
    piece.shownY += (piece.offsetY - piece.shownY) * pieceBlend;
    piece.wobble *= Math.exp(-9 * elapsed);
    piece.bounce *= Math.exp(-5 * elapsed);
  }
  if (test.drag) {
    const cutoff = game.clock - TRAIL_LIFE;
    test.drag.trail = test.drag.trail.filter((point) => point.time >= cutoff);
  }

  // a bite of the blade freezes the clock for a moment: it lands harder
  if (game.hitStop > 0) {
    game.hitStop -= elapsed;
    return;
  }
  test.angle += test.spin * elapsed;
  if (test.done) {
    test.doneTime -= elapsed;
    if (test.doneTime <= 0) {
      if (game.session.length >= TESTS_PER_SESSION) endSession();
      else nextTest();
    }
    return;
  }
  test.stuck = Math.max(0, test.stuck - elapsed);
  test.time -= elapsed;
  // first test of the day and nothing cut yet: show them how, once
  if (!game.hinted && test.cuts === 0 && test.timeMax - test.time > IDLE_HINT && !test.drag) {
    game.hinted = true;
    const first = need(test.pieces[0], 'piece');
    const centre = toWorldPt(test, centroid(first.poly), first);
    game.hint = { x: centre.x, y: centre.y, timeLeft: HINT_TIME };
  }
  // the last seconds tick, louder and louder
  const whole = Math.ceil(test.time);
  if (whole < test.lastTick) {
    test.lastTick = whole;
    if (whole <= HURRY && whole > 0) {
      beep(1300 + (HURRY - whole) * 200, 0.04, 'square', 0.03 + (HURRY - whole) * 0.015);
      buzz(5);
    }
  }
  if (test.time <= 0) {
    test.time = 0;
    const pieceCount = test.pieces.length;
    finishTest(
      test,
      false,
      pieceCount === test.target - 1
        ? 'ONE SHORT!'
        : `TIME UP: ${String(pieceCount)}/${String(test.target)}`,
    );
  }
}

/* ---------- input ---------- */

function worldPoint(event: { clientX: number; clientY: number }): Pt {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_W,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_H,
  };
}

/** Every position the browser saw since the last event (smooth trails on fast phones). */
function pointsOf(event: PointerEvent): Pt[] {
  const many = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
  return many.length > 0 ? many.map(worldPoint) : [worldPoint(event)];
}

stage.addEventListener('pointerdown', (event) => {
  unlockAudio();
  const test = game.test;
  if (game.mode !== 'cut' || !test || test.done || test.stuck > 0) return;
  const point = worldPoint(event);
  test.drag = {
    id: event.pointerId,
    start: point,
    end: point,
    trail: [{ ...point, time: game.clock }],
  };
  game.touch = { x: point.x, y: point.y, timeLeft: 0.3 };
  // they've started: no need for the how-to
  game.hinted = true;
  try {
    stage.setPointerCapture(event.pointerId);
  } catch {
    /* the pointer is already gone: the drag just ends early */
  }
});

stage.addEventListener('pointermove', (event) => {
  const test = game.test;
  if (game.mode !== 'cut' || test?.drag?.id !== event.pointerId) return;
  for (const point of pointsOf(event)) test.drag.trail.push({ ...point, time: game.clock });
  test.drag.end = worldPoint(event);
});

stage.addEventListener('pointerup', (event) => {
  const test = game.test;
  if (game.mode !== 'cut' || test?.drag?.id !== event.pointerId) return;
  const { start: start } = test.drag;
  const end = worldPoint(event);
  test.drag = null;
  if (test.done || test.stuck > 0) return;
  if (Math.hypot(end.x - start.x, end.y - start.y) < TAP_MAX) tap(test, start);
  else swipe(test, start, end);
});

stage.addEventListener('pointercancel', (event) => {
  const test = game.test;
  if (game.mode === 'cut' && test?.drag?.id === event.pointerId) test.drag = null;
});

const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  if (event.key === 'm' || event.key === 'M') toggleMute();
});

/* ---------- effects ---------- */

function pop(text: string, x: number, y: number, colour: string): void {
  game.pops.push({
    text,
    x: clamp(x, 40, WORLD_W - 40),
    y: clamp(y, 60, WORLD_H - 30),
    colour: colour,
    timeLeft: 1,
  });
}

function burst(start: Pt, end: Pt, mat: Material): void {
  if (reduceMotion) return;
  for (let index = 0; index < 16; index++) {
    const along = Math.random();
    game.crumbs.push({
      x: lerp(start.x, end.x, along),
      y: lerp(start.y, end.y, along),
      speedX: (Math.random() - 0.5) * 90,
      speedY: -30 - Math.random() * 70,
      timeLeft: 0.45 + Math.random() * 0.35,
      colour: mat === 'daikon' ? '#e9f6ff' : '#ffffff',
      size: mat === 'daikon' ? 1.5 : 2 + Math.random() * 1.5,
    });
  }
}

function sparkle(): void {
  if (reduceMotion) return;
  for (let index = 0; index < 18; index++) {
    const angle = (index / 18) * Math.PI * 2;
    game.crumbs.push({
      x: OBJ_X + Math.cos(angle) * 30,
      y: OBJ_Y + Math.sin(angle) * 20,
      speedX: Math.cos(angle) * 120,
      speedY: Math.sin(angle) * 90 - 40,
      timeLeft: 0.6,
      colour: index % 2 === 0 ? '#ffd257' : '#ffffff',
      size: 2,
    });
  }
}

/** A point in a piece's own frame, in the world (where the piece is drawn). */
function toWorldPt(test: Test, point: Pt, piece: Piece): Pt {
  const x = point.x + piece.shownX;
  const y = point.y + piece.shownY;
  const cos = Math.cos(test.angle);
  const sin = Math.sin(test.angle);
  return { x: OBJ_X + x * cos - y * sin, y: OBJ_Y + x * sin + y * cos };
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
  const scale = len / (art.tip - art.heel);
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  // keep your arm on your side of the blade: mirror when the blade points back at you
  const flip = cos < 0 ? -1 : 1;
  const toWorld = (artX: number, artY: number): Pt => {
    const fromHeelX = (artX - art.heel) * scale;
    const fromEdgeY = (artY - art.edge) * scale * flip;
    return { x: x + fromHeelX * cos - fromEdgeY * sin, y: y + fromHeelX * sin + fromEdgeY * cos };
  };
  const [cuffX = 0, cuffY = 0] = art.cuff;
  // the sleeve: from just inside the cuff, on away from the hand
  const cuff = toWorld(cuffX + 14, cuffY - 10);
  const knuckle = toWorld(art.heel * 0.55, art.edge - 25);
  const dx = cuff.x - knuckle.x;
  const dy = cuff.y - knuckle.y;
  const length = Math.hypot(dx, dy) || 1;
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.strokeStyle = SLEEVE;
  ctx.lineWidth = 62 * scale;
  ctx.beginPath();
  ctx.moveTo(cuff.x, cuff.y);
  ctx.lineTo(cuff.x + (dx / length) * 600, cuff.y + (dy / length) * 600);
  ctx.stroke();
  ctx.restore();
  const image = pics.hands.get(id);
  if (!ready(image)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.scale(1, flip);
  ctx.drawImage(image, -art.heel * scale, -art.edge * scale, art.w * scale, art.h * scale);
  ctx.restore();
}

/* ---------- drawing: places ---------- */

function drawStreet(): void {
  blit(pics.street, 0, 0, WORLD_W, WORLD_H);
}

/** Which picture of the shopkeeper: 0 neutral, 1 presenting, 2 unimpressed, 3 showing you out. */
function keeperPose(shop: Shop): number {
  if (game.mode === 'door') return 3;
  const respect = game.respect[shop.id];
  if (respect >= RESPECT.backRoom) return 1;
  if (respect <= 30) return 2;
  return 0;
}

/** Where the shopkeeper stands behind the counter (world px), and how big they are. */
const KEEPER_X = 160;
const KEEPER_FOOT = 335;
const KEEPER_W = 150;

function drawShopInside(): void {
  blit(pics.shop, 0, 0, WORLD_W, WORLD_H);
  const shop = game.shop;
  if (!shop) return;
  const image = pics.keepers.get(shop.id)?.[keeperPose(shop)];
  if (!ready(image)) return;
  const height = (KEEPER_W * image.naturalHeight) / image.naturalWidth;
  // a gentle breath, so they're not a cardboard cut-out
  const breathe = reduceMotion ? 0 : Math.sin(game.clock * 1.6) * 0.8;
  ctx.drawImage(
    image,
    KEEPER_X - KEEPER_W / 2,
    KEEPER_FOOT - height + breathe,
    KEEPER_W,
    height - breathe,
  );
}

/* ---------- drawing: the pieces ---------- */

function tracePoly(poly: readonly Pt[]): void {
  ctx.beginPath();
  poly.forEach((point, index) => {
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  });
  ctx.closePath();
}

/** Styrofoam, drawn in code (inside the piece's clip): off-white, lit from the top left. */
function drawFoam(piece: Piece): void {
  ctx.fillStyle = '#d9d2bd';
  ctx.fill();
  const centre = centroid(piece.poly);
  ctx.save();
  ctx.translate(-1.5, -1.5);
  tracePoly(piece.poly);
  ctx.fillStyle = '#f6f2e6';
  ctx.fill();
  ctx.restore();
  // the little bubbly dimples of expanded foam
  ctx.fillStyle = '#e4ddc8';
  for (let index = 0; index < 5; index++) {
    const angle = index * 2.4 + centre.x * 0.37;
    ctx.fillRect(
      centre.x + Math.cos(angle) * (3 + index),
      centre.y + Math.sin(angle) * (2 + index * 0.6),
      1.5,
      1.5,
    );
  }
}

function drawPieces(test: Test): void {
  const shape = test.obj.shape;
  const art = shape === 'peanuts' ? null : OBJECT_ART[shape];
  const picture = shape === 'peanuts' ? undefined : pics.objects.get(shape);
  ctx.save();
  ctx.translate(OBJ_X, OBJ_Y);
  ctx.rotate(test.angle);
  const place = (piece: Piece, shadow: boolean): void => {
    const centre = centroid(piece.poly);
    const hop = Math.sin(piece.bounce * Math.PI) * 4 * piece.bounce;
    ctx.translate(
      piece.shownX + centre.x + (shadow ? 3 : 0),
      piece.shownY + centre.y - (shadow ? -4 : hop),
    );
    ctx.rotate(piece.wobble);
    const squash = 1 + piece.bounce * 0.05;
    ctx.scale(squash, 1 / squash);
    ctx.translate(-centre.x, -centre.y);
  };
  for (const piece of test.pieces) {
    ctx.save();
    place(piece, true);
    tracePoly(piece.poly);
    ctx.fillStyle = '#00000033';
    ctx.fill();
    ctx.restore();
  }
  for (const piece of test.pieces) {
    ctx.save();
    place(piece, false);
    tracePoly(piece.poly);
    ctx.save();
    ctx.clip();
    if (art && picture) blit(picture, -art.w / 2, -art.h / 2, art.w, art.h);
    else drawFoam(piece);
    ctx.restore();
    tracePoly(piece.poly);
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
  const respect = game.shownRespect;
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 100, WORLD_W, 16);
  // their face, watching
  const face = pics.keepers.get(shop.id)?.[keeperPose(shop)];
  ctx.fillStyle = shop.color;
  ctx.fillRect(4, 101, 15, 15);
  if (ready(face)) {
    const faceWidth = face.naturalWidth;
    ctx.drawImage(face, faceWidth * 0.3, 0, faceWidth * 0.4, faceWidth * 0.4, 5, 102, 13, 13);
  }
  txt('RESPECT', 22, 105, '#c3ced8', 6);
  ctx.fillStyle = '#34445a';
  ctx.fillRect(70, 105, 120, 6);
  const real = game.respect[shop.id];
  // the part you just lost lingers red for a moment before the bar catches up
  if (real < respect) {
    ctx.fillStyle = '#ff7a6a';
    ctx.fillRect(70, 105, 1.2 * respect, 6);
  }
  ctx.fillStyle = real >= RESPECT.backRoom ? '#ffd257' : real > 30 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(70, 105, 1.2 * Math.min(respect, real), 6);
  if (real > respect) {
    ctx.fillStyle = '#ffffffaa';
    ctx.fillRect(70 + 1.2 * respect, 105, 1.2 * (real - respect), 6);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(70 + 1.2 * RESPECT.door, 103, 1, 10);
  ctx.fillRect(70 + 1.2 * RESPECT.backRoom, 103, 1, 10);
  const remark = game.remark;
  if (remark) {
    ctx.save();
    ctx.globalAlpha = clamp(remark.timeLeft * 2, 0, 1);
    const sign = remark.delta > 0 ? '+' : '';
    if (remark.delta !== 0)
      txt(
        `${sign}${String(remark.delta)}`,
        WORLD_W - 8,
        105,
        remark.good ? '#8fd14f' : '#ff7a6a',
        6,
        'right',
      );
    // the bubble drops in from the meter
    const age = remark.life - remark.timeLeft;
    const drop = reduceMotion ? 0 : (1 - clamp(age / 0.15, 0, 1)) * -8;
    ctx.translate(0, drop);
    ctx.fillStyle = '#ffffffee';
    ctx.fillRect(8, 120, WORLD_W - 16, 16);
    ctx.fillRect(14, 117, 6, 3);
    txt(`"${remark.text}"`, WORLD_W / 2, 125, '#1a2230', 6, 'center');
    ctx.restore();
  } else {
    txt(shop.name, WORLD_W - 8, 105, '#c3ced8', 6, 'right');
  }
}

/** Text that pops: scaled about its centre by `s`. */
function popText(
  text: string,
  x: number,
  y: number,
  colour: string,
  size: number,
  scale: number,
): void {
  ctx.save();
  ctx.translate(x, y + size / 2);
  ctx.scale(scale, scale);
  txt(text, 0, -size / 2, colour, size, 'center');
  ctx.restore();
}

/* ---------- drawing: the frame ---------- */

function drawTrail(test: Test): void {
  if (!test.drag || test.drag.trail.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const outlinePoints = test.drag.trail;
  for (let index = 1; index < outlinePoints.length; index++) {
    const point = outlinePoints[index];
    const previous = outlinePoints[index - 1];
    if (!point || !previous) continue;
    const life = clamp(1 - (game.clock - point.time) / TRAIL_LIFE, 0, 1);
    ctx.strokeStyle = `rgba(255,255,255,${String(0.5 * life)})`;
    ctx.lineWidth = 1 + 3 * life;
    ctx.beginPath();
    ctx.moveTo(previous.x, previous.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** A ring where your finger went down, so a tap always shows it landed. */
function drawTouch(): void {
  const touch = game.touch;
  if (!touch) return;
  const progress = 1 - touch.timeLeft / 0.3;
  ctx.save();
  ctx.globalAlpha = 1 - progress;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(touch.x, touch.y, 5 + progress * 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The how-to ghost: a finger that swipes straight across the thing (or taps down on it). */
function drawHint(test: Test): void {
  const hint = game.hint;
  if (!hint || test.done) return;
  // aim at the piece nearest where they tapped
  let best: Pt = { x: OBJ_X, y: OBJ_Y };
  let bestD = Infinity;
  for (const piece of test.pieces) {
    const centre = toWorldPt(test, centroid(piece.poly), piece);
    const distance = Math.hypot(centre.x - hint.x, centre.y - hint.y);
    if (distance < bestD) {
      bestD = distance;
      best = centre;
    }
  }
  const half = HINT_TIME / 2;
  const phase = 1 - (hint.timeLeft % half) / half;
  const top = { x: best.x, y: best.y - 70 };
  const bottom = { x: best.x, y: best.y + 70 };
  const progress = reduceMotion ? 1 : clamp(phase * 1.4, 0, 1);
  const fingertip = { x: lerp(top.x, bottom.x, progress), y: lerp(top.y, bottom.y, progress) };
  ctx.save();
  ctx.globalAlpha = clamp(hint.timeLeft * 2, 0, 1) * 0.9;
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = '#ffd257';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(fingertip.x, fingertip.y);
  ctx.stroke();
  ctx.setLineDash([]);
  // the arrowhead and the ghost fingertip
  ctx.fillStyle = '#ffd257';
  ctx.beginPath();
  ctx.moveTo(bottom.x, bottom.y + 6);
  ctx.lineTo(bottom.x - 5, bottom.y - 2);
  ctx.lineTo(bottom.x + 5, bottom.y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffffcc';
  ctx.beginPath();
  ctx.arc(fingertip.x, fingertip.y, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCut(test: Test): void {
  blit(pics.board, 0, 0, WORLD_W, WORLD_H);
  drawPieces(test);
  for (const crumb of game.crumbs) {
    ctx.fillStyle = crumb.colour;
    ctx.fillRect(crumb.x, crumb.y, crumb.size, crumb.size);
  }
  // the cut flash: a bright line with a soft glow
  if (game.flash) {
    const flash = game.flash;
    ctx.save();
    ctx.globalAlpha = clamp(flash.timeLeft / 0.25, 0, 1);
    ctx.lineCap = 'round';
    if (flash.hit) {
      ctx.strokeStyle = '#ffffff55';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(flash.start.x, flash.start.y);
      ctx.lineTo(flash.end.x, flash.end.y);
      ctx.stroke();
    }
    ctx.strokeStyle = flash.hit ? '#ffffff' : '#ffffff88';
    ctx.lineWidth = flash.hit ? 2.5 : 1.5;
    ctx.beginPath();
    ctx.moveTo(flash.start.x, flash.start.y);
    ctx.lineTo(flash.end.x, flash.end.y);
    ctx.stroke();
    ctx.restore();
  }
  // where the blade will go: the dashed line (and, for a pulling knife, your real line, faint)
  const knife = game.knife;
  if (test.drag && !test.done) {
    const dragLen = Math.hypot(
      test.drag.end.x - test.drag.start.x,
      test.drag.end.y - test.drag.start.y,
    );
    if (dragLen >= TAP_MAX) {
      const line = bladeLine(test.drag.start, test.drag.end);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.lineDashOffset = -game.clock * 30;
      ctx.strokeStyle = line.short ? '#ff7a6a' : '#ffd257';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(line.start.x, line.start.y);
      ctx.lineTo(line.end.x, line.end.y);
      ctx.stroke();
      ctx.restore();
      if (knife.steer > 0) {
        ctx.save();
        ctx.strokeStyle = '#ffffff44';
        ctx.beginPath();
        ctx.moveTo(test.drag.start.x, test.drag.start.y);
        ctx.lineTo(test.drag.end.x, test.drag.end.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }
  drawTrail(test);
  drawTouch();
  drawHint(test);
  drawHand(knife.id, game.hand);

  // the brief: how many pieces, what of, and the clock
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 34, WORLD_W, 66);
  txt(`TEST ${String(game.session.length + 1)}/${String(TESTS_PER_SESSION)}`, 8, 40, '#9fd8ff', 7);
  txt(knife.name, WORLD_W - 8, 40, '#9fd8ff', 7, 'right');
  txt(`CUT INTO ${String(test.target)}`, WORLD_W / 2, 54, '#ffd257', 14, 'center');
  const how = knife.chop ? 'SWIPE ACROSS, OR TAP TO CHOP' : 'SWIPE ACROSS TO CUT';
  txt(
    `${test.obj.mat === 'daikon' ? 'DAIKON' : 'PACKING PEANUTS'} · ${how}`,
    WORLD_W / 2,
    74,
    '#f4f1ea',
    6,
    'center',
  );
  const timeShare = test.time / test.timeMax;
  const hurry = test.time <= HURRY && !test.done;
  const pulse = hurry && !reduceMotion ? 0.5 + 0.5 * Math.sin(game.clock * 18) : 0;
  ctx.fillStyle = '#34445a';
  ctx.fillRect(10, 88, WORLD_W - 20, 6);
  ctx.fillStyle = timeShare > 0.3 ? '#8fd14f' : '#ff7a6a';
  ctx.fillRect(10, 88 - pulse, (WORLD_W - 20) * timeShare, 6 + pulse * 2);
  drawRespect();
  // the count, which pops when it changes
  const count = test.pieces.length;
  const over = count > test.target;
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 450, 200, 30);
  const colour = over ? '#ff7a6a' : count === test.target ? '#8fd14f' : '#f4f1ea';
  const label = `PIECES ${String(count)}/${String(test.target)}`;
  const scale = 1 + Math.sin(game.countPop * Math.PI) * 0.25;
  ctx.save();
  ctx.translate(8, 459);
  ctx.scale(scale, scale);
  txt(label, 0, -4, colour, 8);
  ctx.restore();
  txt(`CUTS ${String(test.cuts)} PAR ${String(test.par)}`, 8, 468, '#c3ced8', 6);
  if (test.done) {
    // the verdict stamps in: big, then settles
    const age = DONE_TIME - test.doneTime;
    const stamp = reduceMotion ? 1 : 1 + Math.max(0, 0.6 - age * 4);
    ctx.fillStyle = test.done.ok ? '#1f5a2acc' : '#6a1f1fcc';
    ctx.fillRect(20, 200, WORLD_W - 40, 56);
    popText(
      test.done.ok ? 'EXACT!' : 'NOPE',
      WORLD_W / 2,
      208,
      test.done.ok ? '#8fd14f' : '#ff7a6a',
      14,
      stamp,
    );
    txt(
      test.done.ok ? `+${String(test.done.points)}` : test.done.why,
      WORLD_W / 2,
      232,
      '#f4f1ea',
      8,
      'center',
    );
  }
}

function draw(): void {
  ctx.save();
  if (game.shake > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
  const test = game.test;
  if (game.mode === 'cut' && test) drawCut(test);
  else if (game.mode === 'result' && test) drawCut(test);
  else if (game.mode === 'shop' || game.mode === 'door' || game.mode === 'result') drawShopInside();
  else drawStreet();
  for (const popup of game.pops) {
    ctx.globalAlpha = clamp(popup.timeLeft * 2, 0, 1);
    popText(
      popup.text,
      popup.x,
      popup.y,
      popup.colour,
      7,
      1 + Math.max(0, popup.timeLeft - 0.85) * 3,
    );
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawHud();
}

let hudText = '';
function drawHud(): void {
  const score = String(Math.min(MAX_SCORE, Math.round(game.testPoints))).padStart(6, '0');
  const clock = game.mode === 'title' ? '' : hhmm(game.minutes);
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
  const element = document.createElement(tag);
  if (cls !== '') element.className = cls;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** appendChild, because the Workers types shadow Element.append */
function add(parent: Node, ...kids: Node[]): void {
  for (const kid of kids) parent.appendChild(kid);
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const buttonEl = el('button', cls, text);
  buttonEl.type = 'button';
  buttonEl.addEventListener('click', onClick);
  return buttonEl;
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
    const status = shopStatus(shop);
    const shopButton = button('btn shopbtn', '', () => {
      enterShop(shop);
    });
    shopButton.style.setProperty('--c', shop.color);
    shopButton.disabled = !status.go;
    const head = el('div');
    add(head, el('b', '', shop.name), el('span', `st ${status.go ? 'g' : 'r'}`, status.label));
    const respect = game.respect[shop.id];
    const mood =
      respect <= 30
        ? ' They remember you...'
        : respect >= RESPECT.backRoom
          ? ' They like you.'
          : '';
    add(shopButton, head, el('div', 'dim', `${shop.jp} · ${shop.blurb}${mood}`));
    add(list, shopButton);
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
  const respect = game.respect[shop.id];
  byId('shopSay').textContent =
    `"${say}" ${shop.keeper}. Shuts ${close}. RESPECT ${String(respect)}/100`;
  const list = byId('knives');
  list.textContent = '';
  const mins = testMinutes(shop);
  const canTest = game.minutes + mins <= closeOf(shop);
  for (const { id, master } of game.stock) {
    const knife = knifeOf(id);
    const card = el('div', master ? 'card master' : 'card');
    const pic = el('img');
    pic.alt = '';
    pic.src = KNIFE_ART[id].src;
    const info = el('div');
    if (master) add(info, el('span', 'chip y', "MASTER'S KNIFE"), el('br'));
    add(info, el('b', '', `${knife.name} ${knife.jp}`), el('br'));
    const traits = el('div');
    for (const chip of chips(knife)) add(traits, el('span', 'chip', chip));
    const acts = el('div', 'acts');
    const test = button('btn ghost', canTest ? `TEST ${String(mins)}m` : 'NO TIME', () => {
      startSession(id);
    });
    test.disabled = !canTest;
    const buyBtn = button('btn', 'BUY GIFT', () => {
      buy(id, master);
    });
    add(acts, test, buyBtn);
    const right = el('div');
    add(right, traits, el('div', 'dim', knife.blurb));
    add(card, pic, info, right, acts);
    add(list, card);
  }
}

function showResult(total: number): void {
  showOnly('result');
  const ok = game.session.filter((result) => result.ok).length;
  byId('resultTitle').textContent =
    `${game.knife.name}: ${String(ok)}/${String(TESTS_PER_SESSION)}`;
  const lines = byId('resultLines');
  lines.textContent = '';
  for (const result of game.session)
    add(lines, el('span', result.ok ? 'g' : 'r', result.line), el('br'));
  byId('resultPts').textContent = `+${String(total)}`;
}

function showOver(score: number, base: number, gift: number): void {
  showOnly('over');
  const bought = game.gift;
  imgEl('overArt').src = bought ? STORY_ART.gift : STORY_ART.shutter;
  const verdict = byId('verdict');
  const story = byId('story');
  if (bought) {
    verdict.textContent = bought.respect <= 30 ? 'BOUGHT. BARELY.' : 'WRAPPED!';
    const extra = bought.shop.perk === 'sharp' ? ' Engraved for free.' : '';
    const master = bought.master ? "A master's knife from the back room! " : '';
    const wrap =
      bought.respect >= RESPECT.backRoom
        ? 'They bowed you out of the shop.'
        : bought.respect <= 30
          ? 'They sold it to you with a long sigh.'
          : 'They wrapped it politely.';
    story.textContent = `${master}${bought.knife.name} from ${bought.shop.name}.${extra} ${wrap} Your friend: "${REACTIONS[bought.knife.id]}"`;
  } else {
    verdict.textContent = 'EMPTY-HANDED';
    const bannedCount = game.banned.length;
    story.textContent =
      bannedCount > 0
        ? `Shown the door by ${String(bannedCount)} shop${bannedCount > 1 ? 's' : ''}. Word travels fast on Kappabashi. Maybe a nice card instead?`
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
byId('doorOk').addEventListener('click', () => {
  goStreet();
});
byId('resultOk').addEventListener('click', () => {
  afterResult();
});

startLoop(update, draw, { pauseWhenHidden: true });
