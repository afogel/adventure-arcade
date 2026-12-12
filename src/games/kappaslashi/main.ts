// Kappaslashi: one day on Kappabashi, the kitchen-knife street, hunting for one knife (the
// level you pick). Three shops each sell their own version; test it on daikon and styrofoam
// packing peanuts by cutting into EXACTLY the pieces asked, in time, evenly and straight. Win a
// snobby shopkeeper's respect and they bring out their master's knife; buying ends the day.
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
  FAVOURITE_DOOR_CHANCE,
  FAVOURITE_DOORS,
  KNIVES,
  LEVELS,
  MASTER_CLUES,
  MASTER_QUALITIES,
  OBJECTS,
  RESPECT,
  SHOPS,
  QUICK_TEST_MINUTES,
  TEST_MINUTES,
  TESTS_PER_SESSION,
} from './data';
import type { Knife, KnifeId, Level, Material, ObjectDef, Shop, ShopId } from './data';
import { area, centroid, cut } from './geometry';
import { t } from './i18n';
import type { Pt } from './geometry';
import {
  BOARD_IMG,
  HAND_ART,
  KEEPER_ART,
  KNIFE_ART,
  OBJECT_ART,
  PEANUT_ART,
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
const FOAM_PUSH = 9;
const FOAM_NEAR = 20;
/** The peanut picture is drawn this many times its stored size: one big peanut fills the board. */
const PEANUT_SCALE = 2.6;
/** How wide a peanut is, roughly: the blade's swish reaches this far past its middle. */
const PEANUT_REACH = 20;
/** How far daikon pieces slip after a cut (world px, at most), and how far the whole thing turns. */
const SLIP = 4;

/** A piece smaller than this share of the whole is a crumb (it still counts!). */
const CRUMB = 0.04;
/** Seconds the result of a test cut stays up before the next. */
/** Seconds the review of a finished test stays up (a tap moves on sooner). */
const DONE_TIME = 3.2;
/** Seconds each piece asked for adds to a test's clock. */
const TIME_PER_PIECE = 0.85;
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
/** Evenness (smallest piece / biggest) above this earns respect; below it costs respect. */
const EVEN_PAR = 0.85;
/** Only below this is it lopsided enough to cost respect (in between: no gain, no loss). */
const LOPSIDED = 0.7;
/** The most a lopsided test can cost, before the shop's snobbery. */
const LOPSIDED_MAX = 4;
/** A swipe whose finger strays more than this (board pixels) off its line is wobbly. */
const WOBBLE_MAX = 6;
/** Score points per point of quality (0-100) of the knife you buy. */
const QUALITY_POINTS = 120;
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

type Mode = 'title' | 'story' | 'street' | 'shop' | 'cut' | 'result' | 'door' | 'over';

interface Piece {
  /** outline, in the object's own coordinates */
  poly: Pt[];
  /** where the piece has been pushed to (the cut maths uses this) */
  offsetX: number;
  offsetY: number;
  /** where it's drawn: eases toward offsetX, offsetY so pieces glide apart */
  shownX: number;
  shownY: number;
  /** a little twist and bounce that settle down (drawing only) */
  wobble: number;
  bounce: number;
  /** which thing on the board it came from (every peanut is its own family; daikon is one) */
  family: number;
  /** a packing peanut's picture (cut pieces keep their parent's) */
  look?: PeanutLook | undefined;
}

interface PeanutLook {
  /** which picture in PEANUT_ART */
  art: number;
  /** how far the picture (and its outline) is turned, in radians */
  turn: number;
}

interface Drag {
  id: number;
  start: Pt;
  end: Pt;
  /** recent finger positions, for the trail: x, y and the clock when it was there */
  trail: { x: number; y: number; time: number }[];
  /** pieces this swipe has already made: one straight swipe can't cut its own pieces again */
  made: Piece[];
  /** every point the finger passed through, to judge how straight the swipe was */
  path: Pt[];
}

interface Outcome {
  ok: boolean;
  why: string;
  points: number;
  /** one thing to do better next time */
  tip: string;
}

/** One line of the respect tally: what the keeper reacted to, and by how much. */
interface Judgement {
  label: string;
  delta: number;
}

interface Test {
  obj: ObjectDef;
  target: number;
  par: number;
  pieces: Piece[];
  angle: number;
  time: number;
  timeMax: number;
  cuts: number;
  done: Outcome | null;
  doneTime: number;
  drag: Drag | null;
  /** the area of the whole object, to spot crumbs */
  full: number;
  /** the whole second the "hurry" tick last went off at */
  lastTick: number;
  /** what the keeper thought of each thing you did this test (shown in the review) */
  judged: Judgement[];
  /** swipes that cut nothing, and swipes that wandered off their line */
  misses: number;
  wobbles: number;
  /** daikon crumbs that counted as pieces */
  crumbsCounted: number;
  /** how many separate things the latest swipe cut (peanuts: one swipe can cut several) */
  lastSwipeFamilies: number;
  /** where even cuts would go across the daikon (its own x coordinates; none for peanuts) */
  evenCuts: number[];
  /** the direction of each cut (radians), and how many seconds in the first one landed */
  cutAngles: number[];
  firstCutAt: number | null;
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

/** The knife you went home with. */
interface Purchase {
  knife: Knife;
  shop: Shop;
  master: boolean;
  quality: number;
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
  /** seconds it lasts in all */
  life: number;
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
  /** best test-session points per knife: knowing your knife adds to its score */
  mastery: Partial<Record<KnifeId, number>>;
  /** Seisuke's real closing time today (it only shows once you get there) */
  seisukeClose: number;
  seisukeKnown: boolean;
  /** the shop you're in, the knives on its counter, and whether you've asked to see others */
  shop: Shop | null;
  stock: StockItem[];
  /** the line under the street heading */
  streetSay: string;
  /** you've been out on the street today (the first time, it tells you where you are) */
  walked: boolean;
  /** you haven't walked anywhere yet today: the first shop is no walk */
  atCorner: boolean;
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
  purchase: Purchase | null;
  /** today's quality (0-100) of each shop's regular knife: hidden until you've tested it there */
  quality: Record<ShopId, number>;
  /** the shops whose regular knife you've tested today (so you know its quality) */
  tested: ShopId[];
  /** the shops whose master's knife you've tested (you must try a knife before you can buy it) */
  triedMaster: ShopId[];
  /** how many clues about their master's knife each keeper has let slip today */
  clues: Record<ShopId, number>;
  /** how good each shop's master's knife is this game (shuffled each game) */
  masters: Record<ShopId, number>;
  /** which rumour and clue lines each keeper uses this game (0 to 1, rolled each game) */
  hearsay: Record<ShopId, number>;
  /** clean tests in a row (exact, par, even, no slips): each one adds to the next one's bonus */
  streak: number;
  /** the combos you've ever found, on this device */
  found: ComboId[];
  /** test sessions you've had at each shop today (their patience runs out) */
  sessionsAt: Record<ShopId, number>;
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
});

/** Today's quality of each shop's regular knife, somewhere in the shop's range. */
/** Deals the master's knives out to the shops at random: a different shop has the best each game. */
function rollMasters(): Record<ShopId, number> {
  const qualities: number[] = [...MASTER_QUALITIES];
  for (let at = qualities.length - 1; at > 0; at--) {
    const other = Math.floor(Math.random() * (at + 1));
    [qualities[at], qualities[other]] = [
      need(qualities[other], 'quality'),
      need(qualities[at], 'quality'),
    ];
  }
  const [tsubaya, seisuke, kamaasa] = qualities;
  return {
    tsubaya: need(tsubaya, 'tsubaya'),
    seisuke: need(seisuke, 'seisuke'),
    kamaasa: need(kamaasa, 'kamaasa'),
  };
}

function rollQuality(): Record<ShopId, number> {
  const roll = (shop: ShopId): number => {
    const [low, high] = need(
      SHOPS.find((each) => each.id === shop),
      'shop',
    ).quality;
    return Math.round(low + Math.random() * (high - low));
  };
  return { tsubaya: roll('tsubaya'), seisuke: roll('seisuke'), kamaasa: roll('kamaasa') };
}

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
  walked: false,
  atCorner: true,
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
  purchase: null,
  quality: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
  tested: [],
  triedMaster: [],
  clues: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
  masters: rollMasters(),
  hearsay: { tsubaya: Math.random(), seisuke: Math.random(), kamaasa: Math.random() },
  streak: 0,
  sessionsAt: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
  best: best.read(),
  found: readFound(),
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
/**
 * The keeper's respect changes by `delta` (losses scaled by how snobby they are). `label` names
 * what they reacted to, for the review at the end of the test.
 */
function judge(delta: number, label = ''): void {
  const shop = game.shop;
  if (!shop) return;
  // losses scaled by how snobby they are; gains shrink the more they already think of you
  const pickiness = 1 - game.respect[shop.id] / RESPECT.pickier;
  const change =
    delta < 0 ? Math.round(delta * shop.snob) : Math.max(1, Math.round(delta * pickiness));
  if (label !== '' && game.test) game.test.judged.push({ label, delta: change });
  game.respect[shop.id] = clamp(game.respect[shop.id] + change, 0, 100);
  // any slip breaks your clean streak
  if (change < 0) game.streak = 0;
  game.remark = {
    text: pick(change < 0 ? shop.bad : shop.good),
    good: change > 0,
    timeLeft: 2.2,
    life: 2.2,
    delta: change,
  };
}

/** Both clues a keeper can let slip: their own rumour, then how their knife ranks this game. */
function cluesOf(shop: Shop): string[] {
  const quality = game.masters[shop.id];
  const rank = SHOPS.filter((other) => game.masters[other.id] > quality).length;
  const best = need(
    SHOPS.find((other) => game.masters[other.id] === Math.max(...MASTER_QUALITIES)),
    'best shop',
  );
  const lineOf = (lines: readonly string[]): string =>
    need(lines[Math.floor(game.hearsay[shop.id] * lines.length)], 'line');
  return [
    lineOf(shop.rumours),
    lineOf(need(MASTER_CLUES[rank], 'clues')).replaceAll('{best}', best.name),
  ];
}

/** The next clue about their master's knife, if they now like you enough to let it slip. */
function newClue(shop: Shop): string | null {
  const earned = RESPECT.clues.filter((at) => game.respect[shop.id] >= at).length;
  if (earned <= game.clues[shop.id]) return null;
  game.clues[shop.id] = earned;
  return need(cluesOf(shop)[earned - 1], 'clue');
}

/** What you've heard about a shop's master's knife so far ('' for nothing yet). */
function heardAbout(shop: Shop): string {
  const heard = cluesOf(shop).slice(0, game.clues[shop.id]);
  return heard.length === 0 ? '' : t(' Heard: "{what}"', { what: heard.join(' ') });
}

/** If they think enough of you now, they bring a master's knife out of the back. */
function maybeBackRoom(shop: Shop): boolean {
  if (game.respect[shop.id] < RESPECT.backRoom || game.stock.some((item) => item.master))
    return false;
  // the knife you came for: their master's version, out from the back room
  game.stock = [{ id: game.level.knife, master: true }, ...game.stock];
  return true;
}

/* ---------- pictures ---------- */

/** The daikon shapes in OBJECT_ART (peanuts have their own pictures: PEANUT_ART). */
const SHAPES = ['log'] as const;
type ArtShape = (typeof SHAPES)[number];

const pics = {
  street: img(STREET_IMG),
  shop: img(SHOP_IMG),
  board: img(BOARD_IMG),
  objects: new Map(SHAPES.map((shape) => [shape, img(OBJECT_ART[shape].src)])),
  hands: new Map(KNIVES.map((knife) => [knife.id, img(HAND_ART[knife.id].src)])),
  peanuts: PEANUT_ART.map((art) => img(art.src)),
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

/** One big packing peanut, dropped in the middle of the board. */
function onePeanut(): Piece {
  const look = { art: Math.floor(Math.random() * PEANUT_ART.length), turn: 0 };
  return {
    poly: peanutOutline(look),
    look,
    family: 0,
    offsetX: 0,
    offsetY: 0,
    shownX: 0,
    shownY: reduceMotion ? 0 : -30,
    wobble: 0,
    bounce: 0.6,
  };
}

/** A peanut picture's traced outline, turned the way the picture is turned. */
function peanutOutline(look: PeanutLook): Pt[] {
  const art = need(PEANUT_ART[look.art], 'peanut art');
  const cos = Math.cos(look.turn);
  const sin = Math.sin(look.turn);
  return art.poly.map(([x = 0, y = 0]) => ({
    x: (x * cos - y * sin) * PEANUT_SCALE,
    y: (x * sin + y * cos) * PEANUT_SCALE,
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
    purchase: null,
    quality: rollQuality(),
    tested: [],
    triedMaster: [],
    clues: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
    masters: rollMasters(),
    hearsay: { tsubaya: Math.random(), seisuke: Math.random(), kamaasa: Math.random() },
    streak: 0,
    sessionsAt: { tsubaya: 0, seisuke: 0, kamaasa: 0 },
    pops: [],
    crumbs: [],
    flash: null,
    chop: null,
    streetSay: '',
    walked: false,
    atCorner: true,
  } satisfies Partial<Game>);
  startOnStreet();
}

/** From the title: a short cutscene first (why you're here), then you pick your knife. */
function playCutscene(): void {
  unlockAudio();
  game.mode = 'story';
  showOnly('cutscene');
  showScene(0);
}

/** After the cutscene: which knife you're hunting for, which sets how hard the day is. */
function showKnifePick(): void {
  game.mode = 'title';
  game.test = null;
  showOnly('pick');
}

/* ---------- the opening cutscene ---------- */

/** The opening panels (you pick your knife after them). */
const CUTSCENE = [
  {
    art: STORY_ART.map,
    text: t(
      "You've saved for months for one thing: the best hand-forged knife you can find on Kappabashi, Tokyo's kitchen-knife street.",
    ),
  },
  {
    art: STORY_ART.admire,
    text: t(
      "Each shop keeps one master's knife in the back room, and they are not equal. Win a keeper's respect and they'll start hinting about theirs.",
    ),
  },
  {
    art: STORY_ART.watch,
    text: t(
      'Three shops, three different knives. Shop around: test a knife to learn its quality, and cut exact, even and straight to win respect. Botch it and you are shown the door.',
    ),
  },
  {
    art: STORY_ART.gift,
    text: t(
      'You can buy only ONE knife, and buying ends your day. So compare the shops first, then buy the best you can: the better the knife, the bigger your score. Shops shut at 18:00.',
    ),
  },
] as const;
/** Caption letters typed per second. */
const TYPE_SPEED = 60;

const scene = { index: 0, letters: 0, shown: -1, text: '' };

function showScene(index: number): void {
  const panel = need(CUTSCENE[index], 'scene');
  scene.index = index;
  scene.text = panel.text;
  // the picture gets a beat to itself before the caption slides up and starts typing
  scene.letters = reduceMotion ? scene.text.length : -TYPE_SPEED * ARRIVE_BEAT;
  scene.shown = -1;
  setBackdrop(panel.art);
  arrive(byId('cutscene'));
  byId('storyDots').textContent = CUTSCENE.map((_panel, at) => (at === index ? '●' : '○')).join(
    ' ',
  );
  byId('storyGo').textContent = t(index === CUTSCENE.length - 1 ? 'PICK KNIFE' : 'NEXT');
  typeCaption();
}

/** Types the caption out a few letters a frame (only touching the page when it changes). */
function typeCaption(): void {
  const count = clamp(Math.floor(scene.letters), 0, scene.text.length);
  if (count === scene.shown) return;
  scene.shown = count;
  byId('storyText').textContent = scene.text.slice(0, count);
}

/** A tap: finish typing the caption first, then move on (off the last one: the first test). */
function nextScene(): void {
  if (scene.letters < scene.text.length) {
    scene.letters = scene.text.length;
    typeCaption();
  } else if (scene.index + 1 < CUTSCENE.length) showScene(scene.index + 1);
  else showKnifePick();
}

/** Off the story card: you start at Tsubaya's counter, and they hand you a knife to try at once. */
function startOnStreet(): void {
  const name = knifeOf(game.level.knife).name.toLowerCase();
  game.streetSay = t(
    '10:00. Three shops sell a {name}, and no two are as good. Which first? (No walk to your first shop.)',
    { name },
  );
  game.atCorner = true;
  goStreet();
}

/** The walk to a shop: nothing for your first, from the corner where you start. */
function walkTime(): number {
  return game.atCorner ? 0 : game.level.walk;
}

/** Whether you can get to `shop` from here, and what its button says. */
function shopStatus(shop: Shop): { go: boolean; label: string } {
  const arrive = game.minutes + walkTime();
  if (game.banned.includes(shop.id)) return { go: false, label: t('NOT WELCOME') };
  const close = closeOf(shop);
  const guessing = shop.id === 'seisuke' && !game.seisukeKnown;
  const shownClose = guessing ? `~${hhmm(18 * 60)}?` : hhmm(close);
  if (arrive >= (guessing ? shop.close : close)) return { go: false, label: t('CLOSED') };
  if (arrive >= DAY_END) return { go: false, label: t('CLOSED') };
  if (arrive < shop.open) return { go: true, label: t('OPENS {time}', { time: hhmm(shop.open) }) };
  return { go: true, label: t('OPEN TILL {time}', { time: shownClose }) };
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
  if (!here) game.minutes += walkTime();
  game.atCorner = false;
  if (shop.id === 'seisuke') game.seisukeKnown = true;
  if (game.minutes < shop.open) game.minutes = shop.open; // wait outside for the shutter to go up
  if (game.minutes >= closeOf(shop)) {
    beep(150, 0.3, 'sawtooth', 0.07, -50);
    game.streetSay = t('{shop} shut at {time}. Their hours vary! Time lost.', {
      shop: shop.name,
      time: hhmm(closeOf(shop)),
    });
    goStreet();
    return;
  }
  game.shop = shop;
  game.stock = [{ id: game.level.knife, master: false }];
  game.shownRespect = game.respect[shop.id];
  // they remember you from earlier: if you'd already impressed them, the master's knife is out
  maybeBackRoom(shop);
  game.mode = 'shop';
  beep(660, 0.06, 'triangle', 0.06);
  beep(880, 0.08, 'triangle', 0.06, 0, 0.07);
  showShop(shop, shop.hello);
}

/** How good this shop's knife is (their master's, or today's regular one). */
function qualityOf(shop: Shop, master: boolean): number {
  return master ? game.masters[shop.id] : game.quality[shop.id];
}

/** The knife you're about to buy, while the "happy with it?" question is up. */
let pending: StockItem | null = null;

/**
 * Buying ends the day, and you only get one knife: so first, are you sure? Says what it's worth,
 * and what you might be passing up (the back room, a better knife you've seen, shops still open).
 */
function askToBuy(id: KnifeId, master: boolean): void {
  const shop = game.shop;
  if (!shop || !(master ? game.triedMaster : game.tested).includes(shop.id)) return;
  pending = { id, master };
  const quality = qualityOf(shop, master);
  const respect = game.respect[shop.id];
  const worth = Math.round(
    (quality * QUALITY_POINTS + respect * RESPECT.points + 0.5 * (game.mastery[id] ?? 0)) *
      game.level.m,
  );
  byId('confirmSay').textContent = t(
    master
      ? "The master's knife: a {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife."
      : 'A {knife} from {shop}, quality {quality}. It ends your day and adds about {worth} to your score. You only get one knife.',
    { knife: knifeOf(id).name, shop: shop.name, quality, worth },
  );

  const warnings: string[] = [];
  const hasMaster = game.stock.some((item) => item.master);
  const canTest = testsLeft(shop) > 0 && game.minutes + testMinutes(shop) <= closeOf(shop);
  if (!master && !hasMaster && canTest)
    warnings.push(
      t(
        "Their master's knife is still in the back room. Win RESPECT {need} (you're at {respect}) and it comes out.",
        { need: RESPECT.backRoom, respect },
      ),
    );
  if (!master && hasMaster)
    warnings.push(t("Their master's knife is out, and it's finer than this one."));
  const others = SHOPS.filter((other) => other.id !== shop.id);
  const better = others.filter(
    (other) => game.tested.includes(other.id) && game.quality[other.id] > quality,
  );
  for (const other of better)
    warnings.push(
      t('You tried a better one at {shop} (quality {quality}).', {
        shop: other.name,
        quality: game.quality[other.id],
      }),
    );
  const open = others.filter((other) => shopStatus(other).go);
  if (open.length > 0)
    warnings.push(
      t(
        "Still open to you: {shops}. A better knife, or a master's knife, there would score more.",
        { shops: open.map((other) => other.name).join(t(' and ')) },
      ),
    );
  if (master && game.clues[shop.id] >= 2) {
    const finer = SHOPS.filter((other) => game.masters[other.id] > game.masters[shop.id]);
    if (finer.length > 0)
      warnings.push(
        t("But remember the rumour: {shop} isn't the shop with the finest master's knife.", {
          shop: shop.name,
        }),
      );
  }
  byId('confirmWarn').textContent =
    warnings.length > 0
      ? t('BEFORE YOU GO: {warnings}', { warnings: warnings.join(' ') })
      : t("Every other shop is closed or won't have you. This is as good as today gets.");
  showOnly('confirm');
}

function buy(id: KnifeId, master: boolean): void {
  const knife = knifeOf(id);
  const shop = game.shop;
  if (!shop) return;
  if (!(master ? game.triedMaster : game.tested).includes(shop.id)) return;
  game.purchase = {
    knife,
    shop,
    master,
    quality: qualityOf(shop, master),
    respect: game.respect[shop.id],
  };
  beep(523, 0.1, 'square', 0.07);
  beep(659, 0.1, 'square', 0.07, 0, 0.1);
  beep(784, 0.2, 'square', 0.07, 0, 0.2);
  buzz([10, 40, 10]);
  endDay();
}

/* ---------- test cuts ---------- */

/** Test sessions this shop will still put up with today. */
function testsLeft(shop: Shop): number {
  return Math.max(0, shop.patience - game.sessionsAt[shop.id]);
}

function startSession(id: KnifeId, master = false): void {
  const knife = knifeOf(id);
  const shop = game.shop;
  // the master's knife can always be tried once it's out: it doesn't use up their patience
  if (!shop || game.minutes + testMinutes(shop) > closeOf(shop)) return;
  if (!master && testsLeft(shop) === 0) return;
  if (master) {
    if (!game.triedMaster.includes(shop.id)) game.triedMaster.push(shop.id);
  } else {
    game.sessionsAt[shop.id]++;
    if (!game.tested.includes(shop.id)) game.tested.push(shop.id);
  }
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
  // more pieces asked, more time: about a second and a bit per piece
  const time = level.time + game.knife.time + balance + target * TIME_PER_PIECE;
  // it drops onto the board: starts a little high, bounces in
  const pieces =
    obj.shape === 'peanut'
      ? [onePeanut()]
      : [
          {
            poly: outline(obj.shape),
            family: 0,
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
    angle: 0,
    time,
    timeMax: time,
    cuts: 0,
    done: null,
    doneTime: 0,
    drag: null,
    // a crumb is judged against one thing on the board (one peanut, or the daikon)
    full: Math.abs(area(need(pieces[0], 'piece').poly)),
    lastTick: Math.ceil(time),
    judged: [],
    misses: 0,
    wobbles: 0,
    crumbsCounted: 0,
    lastSwipeFamilies: 0,
    evenCuts: obj.shape === 'peanut' ? [] : evenCutsAcross(need(pieces[0], 'piece').poly, target),
    cutAngles: [],
    firstCutAt: null,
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
}

/** How far past your fingertip this knife's cuts run on (a long blade keeps going). */
function carryOf(): number {
  return game.knife.carry;
}

/** The cut a swipe from `start` to your finger at `end` makes: straight, running on by the carry. */
function bladeLine(start: Pt, end: Pt): Blade {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const carry = carryOf();
  return {
    start,
    end: { x: end.x + (dx / len) * carry, y: end.y + (dy / len) * carry },
    ang,
  };
}

/**
 * Cuts every piece the world segment start-end passes right through (except the pieces in
 * `skip`). Returns the new pieces.
 */
function slice(test: Test, start: Pt, end: Pt, skip: readonly Piece[] = []): Piece[] {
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
    const parts = skip.includes(piece) ? null : cut(piece.poly, pieceStart, pieceEnd);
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
        look: piece.look,
        family: piece.family,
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
    if (along > -FOAM_NEAR && along < len + FOAM_NEAR && Math.abs(off) < FOAM_NEAR + PEANUT_REACH) {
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

/** What happens after a cut lands. `newSwipe` is false for the second cut of the same swipe. */
function afterCut(test: Test, made: Piece[], start: Pt, end: Pt, newSwipe = true): void {
  if (made.length === 0) return;
  const mat = test.obj.mat;
  if (newSwipe) {
    test.cuts++;
    test.cutAngles.push(Math.atan2(end.y - start.y, end.x - start.x));
    test.firstCutAt ??= test.timeMax - test.time;
  }
  burst(start, end, mat);
  if (!reduceMotion) game.hitStop = HIT_STOP;
  game.countPop = 1;
  buzz(8);
  const crumbs = made.filter((piece) => Math.abs(area(piece.poly)) < test.full * CRUMB);
  if (crumbs.length > 0 && mat === 'foam') {
    // a sliver of styrofoam just crumbles away: it doesn't count
    const crumb = need(crumbs[0], 'crumb');
    const where = toWorldPt(test, centroid(crumb.poly), crumb);
    pop(t('POOF'), where.x, where.y - 10, '#c3ced8');
    test.pieces = test.pieces.filter((piece) => !crumbs.includes(piece));
  } else if (crumbs.length > 0) {
    // daikon crumbs count as pieces, though: the infuriating part
    test.crumbsCounted += crumbs.length;
    const crumb = need(crumbs[0], 'crumb');
    const where = toWorldPt(test, centroid(crumb.poly), crumb);
    pop(
      crumbs.length > 1 ? t('{n} CRUMBS COUNT!', { n: crumbs.length }) : t('A CRUMB COUNTS!'),
      where.x,
      where.y - 12,
      '#ff9a4a',
    );
  }
  slip(test);
  const count = test.pieces.length;
  if (count === test.target) finishTest(test, true, 'EXACT!');
  else if (count > test.target)
    finishTest(test, false, `TOO MANY: ${String(count)}/${String(test.target)}`);
}

/**
 * Cuts as the finger moves: the moment the blade has passed right through a piece, it falls
 * apart (no waiting for you to lift your finger). Pieces this swipe made aren't cut again.
 */
function liveCut(test: Test, drag: Drag, finger: Pt): void {
  if (test.done || Math.hypot(finger.x - drag.start.x, finger.y - drag.start.y) < TAP_MAX) return;
  const line = bladeLine(drag.start, finger);
  const made = slice(test, line.start, line.end, drag.made);
  if (made.length === 0) return;
  const newSwipe = drag.made.length === 0;
  drag.made.push(...made);
  test.lastSwipeFamilies = new Set(drag.made.map((piece) => piece.family)).size;
  game.flash = { start: line.start, end: line.end, timeLeft: 0.25, hit: true };
  beep(test.obj.mat === 'daikon' ? 1100 : 700, 0.09, 'sawtooth', 0.05, -500);
  afterCut(test, made, line.start, line.end, newSwipe);
}

/** The finger lifts after a swipe: the swish blows peanuts aside, and a clean miss is noticed. */
function endSwipe(test: Test, drag: Drag, finger: Pt): void {
  liveCut(test, drag, finger);
  const line = bladeLine(drag.start, finger);
  blowAside(test, line.start, line.end, drag.made);
  if (drag.made.length > 0 && wander(drag.path, drag.start, finger) > WOBBLE_MAX) {
    // it cut, but the shopkeeper saw your hand wander
    pop(t('WOBBLY SWIPE'), finger.x, finger.y - 14, '#ff9a4a');
    test.wobbles++;
    judge(RESPECT.wobbly, t('wobbly'));
  }
  if (drag.made.length === 0 && !test.done) {
    game.flash = { start: line.start, end: line.end, timeLeft: 0.25, hit: false };
    beep(330, 0.05, 'triangle', 0.04);
    test.misses++;
    judge(RESPECT.miss, t('miss'));
  }
}

function tap(test: Test, point: Pt): void {
  if (!game.knife.chop) {
    // this blade slices, it doesn't chop: show how, right where you tapped (no penalty)
    game.hint = { x: point.x, y: point.y, timeLeft: HINT_TIME };
    pop(t('SWIPE ACROSS TO CUT'), point.x, point.y - 14, '#ffd257');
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
  if (made.length > 0) pop(t('CHOP!'), point.x, OBJ_Y - 70, '#f4f1ea');
  else {
    blowAside(test, top, bottom, made);
    pop(t('TAP RIGHT ON IT TO CHOP'), point.x, point.y - 14, '#ffd257');
  }
  afterCut(test, made, { x: point.x, y: OBJ_Y - 60 }, { x: point.x, y: OBJ_Y + 60 });
}

/**
 * How even the pieces are: the smallest piece over the biggest, 1 when they're all the same.
 * Pieces are only compared with pieces of the same thing (one peanut's halves with each other).
 */
function evenness(test: Test): number {
  let worst = 1;
  const families = new Set(test.pieces.map((piece) => piece.family));
  for (const family of families) {
    const areas = test.pieces
      .filter((piece) => piece.family === family)
      .map((piece) => Math.abs(area(piece.poly)));
    if (areas.length >= 2) worst = Math.min(worst, Math.min(...areas) / Math.max(...areas));
  }
  return worst;
}

/** How far (board pixels) the finger strayed from the straight line of its swipe. */
function wander(path: readonly Pt[], start: Pt, end: Pt): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  let furthest = 0;
  for (const point of path) {
    const off = Math.abs((point.x - start.x) * dy - (point.y - start.y) * dx) / len;
    furthest = Math.max(furthest, off);
  }
  return furthest;
}

/**
 * Where to cut a daikon (lying along x) into `count` pieces of equal area: the x of each cut.
 * Works column by column: how tall the outline is at each x, added up from the left.
 */
function evenCutsAcross(poly: readonly Pt[], count: number): number[] {
  const xs = poly.map((corner) => corner.x);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const step = 0.5;
  const columns: { x: number; area: number }[] = [];
  let total = 0;
  for (let x = left + step / 2; x < right; x += step) {
    const crossings: number[] = [];
    poly.forEach((corner, index) => {
      const following = need(poly[(index + 1) % poly.length], 'corner');
      if (corner.x <= x === following.x <= x) return;
      const share = (x - corner.x) / (following.x - corner.x);
      crossings.push(corner.y + (following.y - corner.y) * share);
    });
    crossings.sort((first, second) => first - second);
    let height = 0;
    for (let index = 0; index + 1 < crossings.length; index += 2)
      height += need(crossings[index + 1], 'y') - need(crossings[index], 'y');
    total += height * step;
    columns.push({ x, area: total });
  }
  const cuts: number[] = [];
  for (let cutNumber = 1; cutNumber < count; cutNumber++) {
    const wanted = (total * cutNumber) / count;
    const column = columns.find((each) => each.area >= wanted);
    if (column) cuts.push(column.x);
  }
  return cuts;
}

/** Each piece's share of the thing it came from, in percent (for the review labels). */
function shareOf(test: Test, piece: Piece): number {
  const family = test.pieces.filter((other) => other.family === piece.family);
  const whole = family.reduce((sum, other) => sum + Math.abs(area(other.poly)), 0) || 1;
  return Math.round((Math.abs(area(piece.poly)) / whole) * 100);
}

/** The one most useful thing to do better, from how the test went. */
function tipFor(test: Test, ok: boolean, why: string, even: number): string {
  const needed = test.target - test.pieces.length;
  if (!ok && why.startsWith('TOO MANY')) {
    if (test.crumbsCounted > 0) return t('A crumb counted as a piece. Cut well clear of the ends.');
    if (test.lastSwipeFamilies > 1)
      return t('Your last swipe cut {n} peanuts at once. Angle it to cross only what you need.', {
        n: test.lastSwipeFamilies,
      });
    return t('One cut too many. Plan your cuts before you swipe.');
  }
  if (!ok) {
    const missed =
      test.misses > 0
        ? t(
            test.misses > 1
              ? ' {n} swipes missed: start and finish outside the piece.'
              : ' {n} swipe missed: start and finish outside the piece.',
            { n: test.misses },
          )
        : '';
    return (
      t(
        needed > 1
          ? 'You needed {n} more cuts. Start swiping sooner.'
          : 'You needed {n} more cut. Start swiping sooner.',
        { n: needed },
      ) + missed
    );
  }
  if (even < LOPSIDED)
    return test.evenCuts.length > 0
      ? t('Lopsided pieces cost respect. The dashed lines show where even cuts go.')
      : t('Lopsided pieces cost respect. Cut each peanut through its middle.');
  if (test.time < test.timeMax * RESPECT.slowShare)
    return t('Too slow: they want it done with time to spare. Plan your cuts, then go.');
  if (test.wobbles > 0)
    return t('Wobbly swipes cost respect: keep your finger in a straight line.');
  if (test.cuts > test.par)
    return t('Par was {par} cuts, you used {cuts}. One swipe can cut two things in a row.', {
      par: test.par,
      cuts: test.cuts,
    });
  return t('Clean! More pieces, cut evenly, win the most respect.');
}

/* ---------- combos ---------- */

/**
 * Hidden combos: ways of cutting that impress a keeper more than an exact cut alone. Nobody
 * tells you about them; the first time you pull one off it's announced, and it's remembered on
 * this device (the game-over screen shows how many you've found).
 */
const COMBOS = [
  { id: 'mirror', name: 'MIRROR', bonus: 3, hint: 'pieces almost exactly the same size' },
  { id: 'parallel', name: 'PARALLEL', bonus: 2, hint: 'every cut at the same angle' },
  { id: 'square', name: 'SQUARE', bonus: 2, hint: 'every daikon cut straight up and down' },
  { id: 'quickdraw', name: 'QUICKDRAW', bonus: 1, hint: 'first cut within a second' },
  { id: 'lightning', name: 'LIGHTNING', bonus: 2, hint: 'done with most of the clock left' },
] as const;
type ComboId = (typeof COMBOS)[number]['id'];
/** How close (radians) cuts must be to count as parallel or square: about 4 degrees. */
const ANGLE_SLACK = 0.07;
/** Evenness for MIRROR, share of the clock left for LIGHTNING, seconds for QUICKDRAW. */
const MIRROR_EVEN = 0.97;
const LIGHTNING_LEFT = 0.6;
const QUICKDRAW_SECS = 1;
/** The streak bonus: +1 respect per clean test in a row before this one, up to this many. */
const STREAK_MAX = 4;
const FOUND_KEY = 'kappaslashi.combos';

function readFound(): ComboId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(FOUND_KEY) ?? '[]');
    return Array.isArray(saved)
      ? COMBOS.map((combo) => combo.id).filter((id) => saved.includes(id))
      : [];
  } catch {
    return [];
  }
}

/** How far apart two cut directions are, ignoring which way the finger went. */
function angleGap(first: number, second: number): number {
  const gap = Math.abs(first - second) % Math.PI;
  return Math.min(gap, Math.PI - gap);
}

/** After a clean exact test: the streak bonus, then any hidden combos it earned. */
function combos(test: Test, par: boolean, even: number): void {
  const angles = test.cutAngles;
  const earned: ComboId[] = [];
  // a lopsided test impresses nobody: no combos for it
  const tidy = even >= LOPSIDED;
  if (even >= MIRROR_EVEN) earned.push('mirror');
  const first = angles[0];
  if (
    first !== undefined &&
    angles.length >= 2 &&
    angles.every((angle) => angleGap(angle, first) <= ANGLE_SLACK)
  )
    earned.push('parallel');
  if (
    test.obj.mat === 'daikon' &&
    angles.length >= 2 &&
    angles.every((angle) => angleGap(angle, Math.PI / 2) <= ANGLE_SLACK)
  )
    earned.push('square');
  if (test.firstCutAt !== null && test.firstCutAt <= QUICKDRAW_SECS) earned.push('quickdraw');
  if (test.time >= test.timeMax * LIGHTNING_LEFT) earned.push('lightning');

  // a clean test (no slips at all) keeps the streak going: the longer it is, the bigger the bonus
  const clean = par && test.misses === 0 && test.wobbles === 0 && even >= EVEN_PAR;
  if (clean && game.streak > 0)
    judge(Math.min(STREAK_MAX, game.streak), t('streak {n}', { n: game.streak + 1 }));
  game.streak = clean ? game.streak + 1 : 0;

  if (!tidy) earned.length = 0;
  earned.forEach((id, index) => {
    const combo = need(
      COMBOS.find((each) => each.id === id),
      'combo',
    );
    judge(combo.bonus, t(combo.name).toLowerCase());
    const isNew = !game.found.includes(id);
    if (isNew) {
      game.found.push(id);
      try {
        localStorage.setItem(FOUND_KEY, JSON.stringify(game.found));
      } catch {
        /* private mode: it just won't be remembered */
      }
      beep(1319, 0.12, 'triangle', 0.06, 0, 0.15 + index * 0.1);
    }
    pop(
      isNew
        ? t('NEW COMBO! {name} +{n}', { name: t(combo.name), n: combo.bonus })
        : `${t(combo.name)} +${String(combo.bonus)}`,
      WORLD_W / 2,
      150 + index * 14,
      isNew ? '#ffd257' : '#8fd14f',
      2.2,
    );
  });
  if (clean && game.streak >= 2)
    pop(t('STREAK x{n}', { n: game.streak }), WORLD_W / 2, 136, '#ffb04a', 2.2);
}

/** A failed test's reason, in the player's language ('TOO MANY: 5/4', 'TIME UP: 2/3', 'ONE SHORT!'). */
function whyText(why: string): string {
  const match = /^(TOO MANY|TIME UP): (.*)$/u.exec(why);
  return match ? t(`${match[1] ?? ''}: {n}`, { n: match[2] ?? '' }) : t(why);
}

function finishTest(test: Test, ok: boolean, why: string): void {
  if (test.done) return;
  let points = 0;
  let line: string;
  const name = `${t(test.obj.mat === 'daikon' ? 'DAIKON' : 'FOAM')} x${String(test.target)}`;
  if (ok) {
    const secs = Math.ceil(test.time);
    const par = test.cuts <= test.par;
    const even = evenness(test);
    const percent = Math.round(even * 100);
    points = Math.round(
      test.target * PIECE_POINTS +
        secs * SECOND_POINTS +
        (par ? PAR_POINTS : 0) +
        EVEN_POINTS * even,
    );
    line = `${name} ${t('OK +{points} EVEN {percent}%', { points, percent })}${par ? t(' PAR') : ''}`;
    // even pieces earn respect, the more pieces (thinner slices) the more; lopsided ones cost it
    // pieces must be within EVEN_PAR of each other to earn anything; only properly lopsided
    // ones (under LOPSIDED) cost, gently and capped
    const evenRespect =
      even > EVEN_PAR
        ? Math.round(RESPECT.evenPerPiece * test.target * (even - EVEN_PAR) * 5)
        : even < LOPSIDED
          ? -Math.min(
              LOPSIDED_MAX,
              Math.round(RESPECT.evenPerPiece * test.target * (LOPSIDED - even)),
            )
          : 0;
    judge(RESPECT.exact, t('exact'));
    if (par) judge(RESPECT.par, t('par'));
    if (evenRespect !== 0) judge(evenRespect, t(evenRespect > 0 ? 'even' : 'lopsided'));
    if (test.time < test.timeMax * RESPECT.slowShare) judge(RESPECT.slow, t('slow'));
    combos(test, par, even);

    beep(784, 0.08, 'square', 0.06);
    beep(1047, 0.12, 'square', 0.06, 0, 0.08);
    buzz([10, 40, 10]);
    // the pieces hop for joy, and a few sparkles
    for (const piece of test.pieces) piece.bounce = 1;
    sparkle();
  } else {
    line = `${name} ${whyText(why)}`;
    game.streak = 0;
    judge(
      why.startsWith('TOO MANY') ? RESPECT.overcut : RESPECT.timeUp,
      t(why.startsWith('TOO MANY') ? 'too many' : 'time up'),
    );
    beep(170, 0.35, 'sawtooth', 0.07, -60);
    buzz(40);
    if (!reduceMotion) game.shake = 0.25;
    for (const piece of test.pieces) piece.wobble += (Math.random() - 0.5) * 0.2;
  }
  test.done = { ok, why, points, tip: tipFor(test, ok, why, evenness(test)) };
  test.doneTime = DONE_TIME;
  test.drag = null;
  game.session.push({ ok, points, line: `${line}. ${test.done.tip}` });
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
    const sendOff =
      Math.random() < FAVOURITE_DOOR_CHANCE ? pick(FAVOURITE_DOORS) : pick(shop.doors);
    byId('doorSay').textContent = `"${sendOff}"`;
    game.streetSay = t("{shop} won't have you back today.", { shop: shop.name });
    return;
  }
  if (shop && game.minutes < closeOf(shop) && game.minutes < DAY_END) {
    game.mode = 'shop';
    const respect = game.respect[shop.id];
    let say =
      respect >= 60
        ? t('You clearly know knives.')
        : respect >= 35
          ? t('Well? How did it feel?')
          : t('Hm. Maybe something simpler?');
    if (testsLeft(shop) === 0 && !game.stock.some((item) => item.master))
      say = t("That's enough testing for today. Buy it, or try another shop.");
    const clue = newClue(shop);
    if (clue !== null) say = t('Between us... {clue}', { clue });
    if (maybeBackRoom(shop)) {
      say = t('You have good hands. Let me bring something out from the back...');
      beep(784, 0.1, 'triangle', 0.06);
      beep(1175, 0.2, 'triangle', 0.06, 0, 0.1);
    }
    showShop(shop, say);
  } else {
    game.streetSay = shop
      ? t('{shop} pulls the shutter down behind you.', { shop: shop.name })
      : t('Back on the street.');
    goStreet();
  }
}

/* ---------- the end of the day ---------- */

/** Points for the knife you bought: its quality, and how proudly the shop sold it to you. */
function purchaseScore(): number {
  const bought = game.purchase;
  if (!bought) return 0;
  return Math.round(
    bought.quality * QUALITY_POINTS +
      bought.respect * RESPECT.points +
      0.5 * (game.mastery[bought.knife.id] ?? 0),
  );
}

function endDay(): void {
  const knifePoints = purchaseScore();
  const base = game.testPoints + knifePoints;
  const score = Math.min(MAX_SCORE, Math.round(base * game.level.m));
  game.mode = 'over';
  if (score > game.best) {
    game.best = score;
    best.save(score);
  }
  reportScore(score);
  showOver(score, base, knifePoints);
}

/* ---------- the frame ---------- */

/** Where your hand should be right now: on the swipe, mid-chop, or at rest. */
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
  // at rest, breathing a little
  const bob = reduceMotion ? 0 : Math.sin(game.clock * 2.2) * 1.5;
  return { x: REST.x, y: REST.y + bob, ang: REST.ang, len: knife.reach * REST.len };
}

function update(elapsed: number): void {
  game.clock += elapsed;
  if (game.mode === 'story') {
    scene.letters += elapsed * TYPE_SPEED;
    typeCaption();
  }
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
  hand.x += (target.x - hand.x) * blend;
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
  if (test.done) {
    test.doneTime -= elapsed;
    if (test.doneTime <= 0) {
      if (game.session.length >= TESTS_PER_SESSION) endSession();
      else nextTest();
    }
    return;
  }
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
  if (game.mode !== 'cut' || !test) return;
  if (test.done) {
    // read it? a tap moves on
    if (DONE_TIME - test.doneTime > 0.5) test.doneTime = Math.min(test.doneTime, 0.05);
    return;
  }
  const point = worldPoint(event);
  test.drag = {
    id: event.pointerId,
    start: point,
    end: point,
    trail: [{ ...point, time: game.clock }],
    made: [],
    path: [point],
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
  const drag = test.drag;
  for (const point of pointsOf(event)) {
    drag.trail.push({ ...point, time: game.clock });
    drag.path.push(point);
    // cut at every point the browser saw, so a fast flick still cuts where it crossed
    liveCut(test, drag, point);
  }
  drag.end = worldPoint(event);
});

stage.addEventListener('pointerup', (event) => {
  const test = game.test;
  if (game.mode !== 'cut' || test?.drag?.id !== event.pointerId) return;
  const drag = test.drag;
  const end = worldPoint(event);
  test.drag = null;
  if (test.done) return;
  if (Math.hypot(end.x - drag.start.x, end.y - drag.start.y) < TAP_MAX) tap(test, drag.start);
  else endSwipe(test, drag, end);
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

function pop(text: string, x: number, y: number, colour: string, life = 1): void {
  game.pops.push({
    text,
    x: clamp(x, 40, WORLD_W - 40),
    y: clamp(y, 60, WORLD_H - 30),
    colour: colour,
    timeLeft: life,
    life,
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

/** A peanut piece (inside its clip): Ariel's picture, turned to match its outline. */
function drawPeanut(piece: Piece): void {
  const look = piece.look;
  const art = look ? PEANUT_ART[look.art] : undefined;
  const picture = look ? pics.peanuts[look.art] : undefined;
  if (!look || !art || !ready(picture)) {
    drawFoam(piece);
    return;
  }
  ctx.save();
  ctx.rotate(look.turn);
  const width = art.w * PEANUT_SCALE;
  const height = art.h * PEANUT_SCALE;
  ctx.drawImage(picture, -width / 2, -height / 2, width, height);
  ctx.restore();
}

/** Styrofoam drawn in code, while the picture loads: off-white, lit from the top left. */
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
  const art = shape === 'peanut' ? null : OBJECT_ART[shape];
  const picture = shape === 'peanut' ? undefined : pics.objects.get(shape);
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
    else drawPeanut(piece);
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
  txt(t('RESPECT'), 22, 105, '#c3ced8', 6);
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
  align: CanvasTextAlign = 'center',
): void {
  ctx.save();
  ctx.translate(x, y + size / 2);
  ctx.scale(scale, scale);
  txt(text, 0, -size / 2, colour, size, align);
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
  // where the blade will go: the dashed line, running on past your finger by the carry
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
      ctx.strokeStyle = '#ffd257';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(line.start.x, line.start.y);
      ctx.lineTo(line.end.x, line.end.y);
      ctx.stroke();
      ctx.restore();
    }
  }
  drawTrail(test);
  drawTouch();
  drawHint(test);
  drawHand(knife.id, game.hand);

  // the brief: how many pieces, what of, and the clock
  ctx.fillStyle = '#0e1116cc';
  ctx.fillRect(0, 34, WORLD_W, 66);
  const testNumber = Math.min(game.session.length + 1, TESTS_PER_SESSION);
  txt(t('TEST {n}/{of}', { n: testNumber, of: TESTS_PER_SESSION }), 8, 40, '#9fd8ff', 7);
  txt(knife.name, WORLD_W - 8, 40, '#9fd8ff', 7, 'right');
  txt(t('CUT INTO {n}', { n: test.target }), WORLD_W / 2, 54, '#ffd257', 14, 'center');
  const how = t(knife.chop ? 'SWIPE ACROSS, OR TAP TO CHOP' : 'SWIPE ACROSS TO CUT');
  txt(
    `${t(test.obj.mat === 'daikon' ? 'DAIKON' : 'PACKING PEANUT')} · ${how}`,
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
  const toGo = test.target - count;
  const label = `${t('PIECES {n}/{of}', { n: count, of: test.target })}${toGo > 0 ? t('  {n} TO GO', { n: toGo }) : ''}`;
  const scale = 1 + Math.sin(game.countPop * Math.PI) * 0.25;
  ctx.save();
  ctx.translate(8, 459);
  ctx.scale(scale, scale);
  txt(label, 0, -4, colour, 8);
  ctx.restore();
  txt(t('CUTS {cuts} PAR {par}', { cuts: test.cuts, par: test.par }), 8, 468, '#c3ced8', 6);
  if (test.done) drawReview(test, test.done);
}

/** Splits `text` into lines of at most `width` letters, at spaces. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  // Japanese and Korean copy is spaced with narrow spaces; Japanese runs on with none at all
  const gap = text.includes('\u2005') ? '\u2005' : ' ';
  for (let word of text.split(gap)) {
    while (word.length > width) {
      if (line !== '') lines.push(line);
      line = '';
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (line !== '' && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line === '' ? word : `${line}${gap}${word}`;
  }
  if (line !== '') lines.push(line);
  return lines;
}

/**
 * The review after a test: where even cuts would have gone, each piece's share of its whole,
 * the verdict, what the keeper thought of each thing you did, and one tip to do better.
 */
function drawReview(test: Test, outcome: Outcome): void {
  const age = DONE_TIME - test.doneTime;
  // where even cuts go (daikon): dashed lines across it
  if (test.evenCuts.length > 0) {
    ctx.save();
    ctx.translate(OBJ_X, OBJ_Y);
    ctx.rotate(test.angle);
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = '#ffffffcc';
    ctx.lineWidth = 1;
    for (const x of test.evenCuts) {
      ctx.beginPath();
      ctx.moveTo(x, -62);
      ctx.lineTo(x, 62);
      ctx.stroke();
    }
    ctx.restore();
    txt(t('- - - EVEN CUTS'), OBJ_X, OBJ_Y - 76, '#ffffff', 6, 'center');
  }
  // each piece's share of its whole: green near an even share, red when far off
  const ideal = 100 / Math.max(1, test.pieces.length);
  for (const piece of test.pieces) {
    const where = toWorldPt(test, centroid(piece.poly), piece);
    const share = shareOf(test, piece);
    const close = Math.abs(share - ideal) <= ideal * 0.25;
    ctx.fillStyle = '#0e1116cc';
    ctx.fillRect(where.x - 13, where.y - 5, 26, 10);
    txt(`${String(share)}%`, where.x, where.y - 3, close ? '#8fd14f' : '#ff7a6a', 6, 'center');
  }
  // the card: verdict, the respect tally, the tip
  const tally = new Map<string, number>();
  for (const judgement of test.judged)
    tally.set(judgement.label, (tally.get(judgement.label) ?? 0) + judgement.delta);
  const tallyText = [...tally]
    .map(([label, delta]) => `${label.toUpperCase()} ${delta > 0 ? '+' : ''}${String(delta)}`)
    .join('  ');
  const tipLines = wrap(outcome.tip, 44);
  const tallyLines = wrap(`${t('RESPECT')}  ${tallyText}`, 50);
  const top = 352 - (tallyLines.length - 1) * 8;
  const height = 34 + tipLines.length * 9 + (tallyLines.length - 1) * 8;
  const slide = reduceMotion ? 0 : Math.max(0, 1 - age * 5) * 20;
  ctx.save();
  ctx.translate(0, slide);
  ctx.fillStyle = outcome.ok ? '#123a1cee' : '#4a1515ee';
  ctx.fillRect(8, top, WORLD_W - 16, height);
  ctx.strokeStyle = outcome.ok ? '#8fd14f' : '#ff7a6a';
  ctx.lineWidth = 1;
  ctx.strokeRect(8.5, top + 0.5, WORLD_W - 17, height - 1);
  const stamp = reduceMotion ? 1 : 1 + Math.max(0, 0.5 - age * 3);
  popText(
    outcome.ok ? t('EXACT!') : whyText(outcome.why),
    16,
    top + 5,
    outcome.ok ? '#8fd14f' : '#ff7a6a',
    9,
    stamp,
    'left',
  );
  if (outcome.ok) txt(`+${String(outcome.points)}`, WORLD_W - 16, top + 6, '#ffd257', 8, 'right');
  tallyLines.forEach((line, index) => {
    txt(line, 16, top + 19 + index * 8, '#c3ced8', 6);
  });
  const tipTop = top + 30 + (tallyLines.length - 1) * 8;
  tipLines.forEach((line, index) => {
    txt(line, 16, tipTop + index * 9, '#f4f1ea', 6);
  });
  ctx.restore();
  if (age > 0.6) txt(t('TAP TO GO ON'), WORLD_W / 2, top + height + 4, '#ffffffaa', 6, 'center');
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
      1 + Math.max(0, popup.timeLeft - (popup.life - 0.15)) * 3,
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

const OVERLAYS = [
  'title',
  'cutscene',
  'pick',
  'street',
  'shop',
  'result',
  'confirm',
  'door',
  'over',
] as const;
type Overlay = (typeof OVERLAYS)[number];

function hideOverlays(): void {
  for (const id of OVERLAYS) byId(id).hidden = true;
  byId('peek').hidden = true;
  setPeek(false);
  endWait();
}

/* ---------- pictures first, then words ---------- */

/** Seconds a new picture has the screen to itself before the text slides up over it. */
const ARRIVE_BEAT = 0.7;
/** The big picture behind each text sheet (the others have the street or the shop behind). */
const BACKDROPS: Partial<Record<Overlay, string>> = {
  title: STORY_ART.map,
  pick: STORY_ART.admire,
};
/** Where the last screen was: the text only waits for the picture when the picture is new. */
let lastPlace = '';

/** Shows `art` as the big picture behind the text (or takes it away), restarting its slow push-in. */
function setBackdrop(art: string | null): void {
  const backdrop = byId('backdrop');
  backdrop.hidden = art === null;
  if (art === null) return;
  const picture = imgEl('backdropArt');
  if (picture.getAttribute('src') === art) return;
  picture.src = art;
  picture.classList.remove('push');
  picture.getBoundingClientRect(); // makes the browser notice the class came off
  picture.classList.add('push');
}

/** With reduced motion, the picture is shown a little longer, as nothing moves to draw the eye. */
const ARRIVE_BEAT_STILL = 1;
let waitTimer = 0;

/** The text that was waiting for its picture appears now. */
function endWait(): void {
  window.clearTimeout(waitTimer);
  for (const id of OVERLAYS) byId(id).classList.remove('wait');
}

/** Plays the "picture first, then the text slides up" entrance on `overlay`. */
function arrive(overlay: HTMLElement): void {
  if (reduceMotion) {
    // no sliding: the picture still gets its beat, then the text simply appears
    overlay.classList.add('wait');
    window.clearTimeout(waitTimer);
    waitTimer = window.setTimeout(endWait, ARRIVE_BEAT_STILL * 1000);
    return;
  }
  overlay.classList.remove('arrive');
  overlay.getBoundingClientRect(); // so the entrance plays again
  overlay.classList.add('arrive');
}

/** ART in the corner: the text steps aside so you can see the whole picture; any tap brings it back. */
function setPeek(on: boolean): void {
  stage.classList.toggle('peek', on);
  byId('peekHint').hidden = !on;
  byId('peek').textContent = t(on ? 'TEXT' : 'ART');
}
function showOnly(id: Overlay): void {
  hideOverlays();
  const overlay = byId(id);
  overlay.hidden = false;
  byId('peek').hidden = false;
  if (id !== 'cutscene' && id !== 'over') setBackdrop(BACKDROPS[id] ?? null);
  // somewhere new (or the keeper showing you out): let the picture be seen first
  const inShop = id === 'shop' || id === 'result' || id === 'confirm' || id === 'door';
  const place = inShop ? `shop ${game.shop?.id ?? ''}` : id;
  const fresh = place !== lastPlace || id === 'door';
  lastPlace = place;
  overlay.classList.remove('arrive');
  if (fresh && id !== 'result' && id !== 'confirm' && id !== 'cutscene') arrive(overlay);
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

/** The street's reminder of where the hunt stands: the best knife you've tried so far today. */
function bestSeen(): string {
  const seen = SHOPS.flatMap((shop) => [
    ...(game.tested.includes(shop.id)
      ? [{ shop, quality: game.quality[shop.id], master: false }]
      : []),
    ...(game.triedMaster.includes(shop.id)
      ? [{ shop, quality: game.masters[shop.id], master: true }]
      : []),
  ]).sort((first, second) => second.quality - first.quality);
  const top = seen[0];
  if (!top) return t('Test a knife in a shop to learn its quality.');
  const untried = SHOPS.filter(
    (shop) => !game.tested.includes(shop.id) && !game.banned.includes(shop.id),
  ).length;
  const more =
    untried > 0
      ? t(untried > 1 ? ' {n} shops not tried yet.' : ' {n} shop not tried yet.', { n: untried })
      : '';
  return (
    t(
      top.master
        ? "Best tried so far: {shop} (master's knife), quality {quality}."
        : 'Best tried so far: {shop}, quality {quality}.',
      { shop: top.shop.name, quality: top.quality },
    ) + more
  );
}

function showStreet(): void {
  showOnly('street');
  byId('streetSay').textContent = game.streetSay;
  byId('streetBest').textContent = bestSeen();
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
        ? t(' They remember you...')
        : respect >= RESPECT.backRoom
          ? t(' They like you.')
          : '';
    const sign = shop.name.includes(shop.jp) ? '' : `${shop.jp} · `;
    add(shopButton, head, el('div', 'dim', `${sign}${shop.blurb}${mood}`));
    const heard = heardAbout(shop);
    if (heard !== '') add(shopButton, el('div', 'y', heard.trim()));
    add(list, shopButton);
  }
  add(
    list,
    button('btn ghost', t('CALL IT A DAY'), () => {
      endDay();
    }),
  );
  game.streetSay = t('{time}. {n} min walk to any shop.', {
    time: hhmm(game.minutes),
    n: game.level.walk,
  });
}

function chips(knife: Knife): string[] {
  const out: string[] = [];
  if (knife.carry >= 20) out.push(t('LONG: CUTS RUN ON'));
  else if (knife.carry === 0) out.push(t('STOPS AT YOUR FINGER'));
  if (knife.chop) out.push(t('TAP CHOP'));
  if (knife.time !== 0) out.push(`${knife.time > 0 ? '+' : ''}${String(knife.time)}s`);
  return out;
}

function showShop(shop: Shop, say: string): void {
  showOnly('shop');
  // (in Japanese the name already is the shop's sign)
  byId('shopName').textContent = shop.name.includes(shop.jp)
    ? shop.name
    : `${shop.name} ${shop.jp}`;
  const close = hhmm(closeOf(shop));
  const respect = game.respect[shop.id];
  const left = testsLeft(shop);
  const hasMaster = game.stock.some((item) => item.master);
  const goal = hasMaster
    ? t("The master's knife is out!")
    : t("Master's knife at RESPECT {n}.", { n: RESPECT.backRoom });
  byId('shopSay').textContent = t(
    '"{say}" {keeper}. Shuts {close}. RESPECT {respect}/100. {goal} Tests left: {left}.',
    { say, keeper: shop.keeper, close, respect, goal, left },
  );
  const list = byId('knives');
  list.textContent = '';
  const mins = testMinutes(shop);
  const hasTime = game.minutes + mins <= closeOf(shop);
  for (const { id, master } of game.stock) {
    const canTest = hasTime && (master || left > 0);
    // no buying a knife you haven't tried
    const tried = master ? game.triedMaster.includes(shop.id) : game.tested.includes(shop.id);
    const knife = knifeOf(id);
    const card = el('div', master ? 'card master' : 'card');
    const pic = el('img');
    pic.alt = '';
    pic.src = KNIFE_ART[id].src;
    const info = el('div');
    if (master) add(info, el('span', 'chip y', t("MASTER'S KNIFE")), el('br'));
    add(
      info,
      el('b', '', knife.name.includes(knife.jp) ? knife.name : `${knife.name} ${knife.jp}`),
      el('br'),
    );
    const known = master || game.tested.includes(shop.id);
    const quality = qualityOf(shop, master);
    add(
      info,
      el(
        'span',
        known ? (quality >= 85 ? 'g' : 'y') : 'dim',
        known ? t('QUALITY {n}', { n: quality }) : t('QUALITY ? (test it)'),
      ),
    );
    const traits = el('div');
    for (const chip of chips(knife)) add(traits, el('span', 'chip', chip));
    const acts = el('div', 'acts');
    const testLabel = canTest
      ? t('TEST {n}m', { n: mins })
      : t(hasTime ? 'NO MORE TESTS' : 'NO TIME');
    const test = button('btn ghost', testLabel, () => {
      startSession(id, master);
    });
    test.disabled = !canTest;
    const buyBtn = button('btn', t(tried ? 'BUY & GO HOME' : 'TRY IT FIRST'), () => {
      askToBuy(id, master);
    });
    buyBtn.disabled = !tried;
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

function showOver(score: number, base: number, knifePoints: number): void {
  showOnly('over');
  const bought = game.purchase;
  setBackdrop(bought ? STORY_ART.gift : STORY_ART.shutter);
  const verdict = byId('verdict');
  const story = byId('story');
  if (bought) {
    verdict.textContent = t(
      bought.master ? "THE MASTER'S KNIFE!" : bought.respect <= 30 ? 'BOUGHT. BARELY.' : 'BOUGHT!',
    );
    const master = bought.master ? t("The master's knife, from the back room! ") : '';
    const wrap = t(
      bought.respect >= RESPECT.backRoom
        ? 'They bowed you out of the shop.'
        : bought.respect <= 30
          ? 'They sold it to you with a long sigh.'
          : 'They wrapped it politely.',
    );
    story.textContent =
      master +
      t('A {knife} from {shop}, quality {quality}. {wrap}', {
        knife: bought.knife.name,
        shop: bought.shop.name,
        quality: bought.quality,
        wrap,
      });
  } else {
    verdict.textContent = t('EMPTY-HANDED');
    const bannedCount = game.banned.length;
    story.textContent =
      bannedCount > 0
        ? t(
            bannedCount > 1
              ? 'Shown the door by {n} shops. Word travels fast on Kappabashi. Home with no knife.'
              : 'Shown the door by {n} shop. Word travels fast on Kappabashi. Home with no knife.',
            { n: bannedCount },
          )
        : t('The shutters came down all along Kappabashi. Home with no knife.');
  }
  byId('combos').textContent = t('COMBOS FOUND {n}/{of}: {list}', {
    n: game.found.length,
    of: COMBOS.length,
    list: COMBOS.map((combo) => (game.found.includes(combo.id) ? t(combo.name) : '???')).join(
      ' · ',
    ),
  });
  byId('final').textContent = String(score);
  byId('stats').textContent = t('TESTS {tests} · CUTS {cuts} · KNIFE {knife} · BEST {best}', {
    tests: game.testsDone,
    cuts: game.testPoints,
    knife: knifePoints,
    best: game.best,
  });
  byId('mode').textContent = levelLabel(game.level, base);
}

setBackdrop(STORY_ART.map);
byId('peek').hidden = false;
arrive(byId('title'));
lastPlace = 'title';
byId('peek').addEventListener('click', (event) => {
  event.stopPropagation();
  setPeek(!stage.classList.contains('peek'));
});
// a tap while the text is still waiting for its picture brings the text at once
stage.addEventListener('pointerdown', endWait, true);
// while the text is aside, any tap brings it back (and does nothing else)
stage.addEventListener(
  'click',
  (event) => {
    if (!stage.classList.contains('peek') || event.target === byId('peek')) return;
    event.stopPropagation();
    event.preventDefault();
    setPeek(false);
  },
  true,
);

onLevelPick(LEVELS, (level) => {
  startDay(level);
});
byId('again').addEventListener('click', () => {
  startDay(game.level);
});
byId('levels').addEventListener('click', () => {
  showKnifePick();
});
byId('leave').addEventListener('click', () => {
  game.streetSay = game.walked
    ? t('{time}. Back out on Kappabashi.', { time: hhmm(game.minutes) })
    : t(
        '{time}. Back out on Kappabashi. Tsubaya was only the first: two more shops, each with its own hours, its own snob and its own {knife}. Which is best?',
        { time: hhmm(game.minutes), knife: game.knife.name.toLowerCase() },
      );
  game.walked = true;
  goStreet();
});
byId('storyGo').addEventListener('click', (event) => {
  event.stopPropagation();
  nextScene();
});
byId('storySkip').addEventListener('click', (event) => {
  event.stopPropagation();
  showKnifePick();
});
byId('begin').addEventListener('click', () => {
  playCutscene();
});
// tapping anywhere on the cutscene moves it on too
byId('cutscene').addEventListener('click', () => {
  nextScene();
});
byId('confirmBuy').addEventListener('click', () => {
  const choice = pending;
  pending = null;
  if (choice) buy(choice.id, choice.master);
});
byId('confirmBack').addEventListener('click', () => {
  pending = null;
  if (game.shop) showShop(game.shop, t('Take your time. The knives are not going anywhere.'));
});
byId('doorOk').addEventListener('click', () => {
  goStreet();
});
byId('resultOk').addEventListener('click', () => {
  afterResult();
});

startLoop(update, draw, { pauseWhenHidden: true });
