// Kaizoom: Hakone's pirate ships on Lake Ashi. Board the passengers queued on the pier before the
// horn, parties side by side on one bench, then race the two rival ships across the lake. Five
// voyages, each with a bigger deck; coins buy upgrades at the dock shop in between.
// The numbers are data in data.ts; this module has, in order: geometry, state, the boarding rules,
// the race rules, input, drawing (which only reads the state), sound, and the HTML overlays.
// Built into one inline script by tools/build-games.mjs.
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, lerp, pixelPainter, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import {
  BENCHES_IMG,
  BOARD_IMG,
  LAKE_IMG,
  PAIRS_IMG,
  PEOPLE_IMG,
  PLANK_IMG,
  RACERS_IMG,
  RING_IMG,
  ROPE_IMG,
  SEATS_IMG,
  SHIP_IMG,
  SHOUTER_IMG,
  SITTERS_IMG,
  THINGS_IMG,
  TITLE_IMG,
  TORII_IMG,
  LAKE_EDGES,
} from './assets.js';
import {
  BENCH_SEATS,
  BUMP_KEEP,
  CALL_UPS,
  COIN_FULL,
  COIN_MATCH,
  COIN_MITZVAH,
  COIN_ROW,
  COMBO_MAX,
  COMBO_STEP,
  COMBO_WINDOW,
  GUST_TIMES,
  RUDDER,
  STREAK_CAP,
  TICKET_BONUS,
  COIN_RAIL,
  COIN_SEAT,
  COIN_SPARE,
  COIN_TOGETHER,
  DECKS,
  HATS,
  LEVELS,
  PRIZES,
  RIVALS,
  SAIL_SPEED,
  STEP_TIME,
  UPGRADES,
  VOYAGES,
  raceLength,
} from './data';
import type { Level, UpgradeId } from './data';
import { t as tr } from './i18n';

/* ---------- the world ---------- */

/** The world is 160x240 pixels, drawn at 4x on the 640x960 canvas. */
const WORLD_WIDTH = 160;
const WORLD_HEIGHT = 240;
const SCALE = 4;

/**
 * The ship, seen from above (its picture is SHIP_W x SHIP_H), and the part of its deck where the
 * benches go: the bow narrows above DECK_TOP and the stern rail sits below DECK_BOTTOM.
 */
const SHIP_LEFT = 38;
const SHIP_TOP = 22;
const SHIP_W = 84;
const SHIP_H = 132;
const SHIP_BOTTOM = SHIP_TOP + SHIP_H;
const DECK_TOP = 54;
const DECK_BOTTOM = 134;
/** A bench seat is SEAT_W wide; a row of benches gets an equal share of the deck's height. */
const SEAT_W = 13;
const SEAT_TILE_H = 10;
/** Top of the pier. */
const PIER_Y = 164;

interface Point {
  x: number;
  y: number;
}

/**
 * Where each party waits (the feet of its middle member): the front of the queue at the plank,
 * then the line snaking back along the pier.
 */
const FRONT: Point = { x: 80, y: 184 };
const LINE: readonly Point[] = [
  { x: 80, y: 210 },
  { x: 108, y: 210 },
  { x: 136, y: 210 },
  { x: 140, y: 234 },
  { x: 112, y: 234 },
  { x: 84, y: 234 },
  { x: 56, y: 234 },
  { x: 28, y: 234 },
];
/** The waiting seats on the pier (the PIER BENCH upgrade unlocks the later ones). */
const BENCHES: readonly Point[] = [
  { x: 26, y: 186 },
  { x: 26, y: 210 },
  { x: 52, y: 210 },
];
/** The captain with the megaphone, on the pier beside the plank. */
const SHOUTER: Point = { x: 114, y: 186 };
/** How close a tap must be to a party or bench (a little above its feet) to touch it. */
const SLOT_REACH = 12;
/** A standing person is PERSON_W x PERSON_H; members of a party stand MEMBER_GAP apart. */
const PERSON_W = 12;
const PERSON_H = 14;
const MEMBER_GAP = 7;

/** In the race your ship sits at this screen y; the lake runs between the two shores. */
const SHIP_Y = 176;
/** Ships and obstacles keep this far inside the water's edge. */
const SHORE_MARGIN = 8;
/**
 * Steering has momentum, so it never snaps or stutters: dragging eases the ship toward where the
 * drag puts it (a critically damped spring, STEER_SMOOTH seconds to catch up, never faster than
 * STEER_SPEED world px a second); the arrow keys speed it up to KEY_SPEED and slow it down again,
 * KEY_GRIP the rate of both; and let go, it coasts to a stop at COAST_GRIP. The BIG RUDDER makes all
 * of it quicker. The ship heels into the turn, up to HEEL_MAX radians, by how fast it's moving.
 */
const STEER_SPEED = 200;
const STEER_SMOOTH = 0.1;
const KEY_SPEED = 120;
const KEY_GRIP = 10;
const COAST_GRIP = 7;
const HEEL_MAX = 0.2;
/** A bump knocks the ship this many px a second away from what it hit. */
const BUMP_KNOCK = 70;
/** Dragging moves the ship this many px per px the finger moves. */
const DRAG_GAIN = 1.6;
/** A tap (a press shorter than this, that barely moves) dodges one lane toward its side. */
const TAP_TIME = 0.25;
const TAP_SLOP = 4;
const DODGE = 22;
const BASE_SPEED = 74;
const BOOST = 1.45;
const FULL_START_BOOST = 2.5;
const BUMP_RECOVER = 1.5;

/** Seconds of the banner before boarding, of the horn, and of the finish before the shop. */
const BANNER_TIME = 1.8;
const DEPART_TIME = 1.8;
const FINISH_TIME = 2.2;
/** Seconds a boarding walk takes, and the lockout after a refused or split party. */
const WALK_TIME = 0.6;
const REFUSE_LOCK = 0.35;
const SPLIT_LOCK = 0.8;
const MAX_SCORE = 200000;
/** Seconds a tap's ring takes to spread and fade. */
const RIPPLE_TIME = 0.3;

/* ---------- canvas and page ---------- */

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Kaizoom: missing ${what}`);
  return value;
}

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

function itemAt<T>(list: readonly T[], index: number): T {
  return need(list[index], `item ${String(index)}`);
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error('Kaizoom: #game is not a canvas');
const canvas = canvasElement;
const ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false;
const stage = byId('stage');
const scoreElement = byId('score');
const titleElement = byId('title');
const shopElement = byId('shop');
const overElement = byId('over');
const reduceMotion = prefersReducedMotion();
const paintRect = pixelPainter(ctx);
const paintText = textPainter(ctx);
const best = bestScore('kaizoom.best');

/* ---------- state ---------- */

type Mode = 'title' | 'banner' | 'load' | 'depart' | 'race' | 'finish' | 'shop' | 'over';

/**
 * Who's in the queue. Now and then a familiar face from Ariel and Arielle's earlier stops turns up:
 * the rabbi from Sumimasprint's mitzvah van, out on a day trip (happiest sat next to somebody;
 * alone, he hands out his card), or Shibuya Scramble's photobomber in his green hoodie, who throws
 * a peace sign into the shot of any camera tourist sat beside him.
 */
type Who = 'tourist' | 'rabbi' | 'bomber';

/** A party in the queue: 1 to 3 people in matching hats. */
interface Party {
  size: number;
  hat: string;
  /** A camera tourist (parties of 1 or 2): +coins on a rail seat. */
  camera: boolean;
  who: Who;
}

interface Seat {
  x: number;
  y: number;
  /** At either end of its bench, by the ship's rail. */
  rail: boolean;
  /** Someone is walking to it or sitting in it. */
  taken: boolean;
  /** The hat of whoever sits there, once they've arrived. */
  hat: string | null;
  /** The hat of whoever it was given to, from the moment they're sent (for matching rows). */
  booked: string | null;
  /** game.clock when its sitter sat down (for the little drop into the seat). */
  landed: number;
  camera: boolean;
  who: Who;
}

/** Someone walking from the plank to their seat. */
interface Walker {
  seat: Seat;
  hat: string;
  camera: boolean;
  who: Who;
  from: Point;
  age: number;
  coins: number;
}

/**
 * A speck of foam, spray or confetti, in world px. On the lake (`drifts`), it's carried down the
 * screen as you sail on. `fall` is its gravity.
 */
interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fall: number;
  life: number;
  maxLife: number;
  colour: string;
  size: number;
  drifts: boolean;
}

/** A ring spreading out from a tap. */
interface Ripple {
  x: number;
  y: number;
  age: number;
  colour: string;
}

interface Pop {
  x: number;
  y: number;
  text: string;
  colour: string;
  life: number;
  maxLife: number;
  size: number;
}

/** On the lake: rocks, buoys, swan boats, and gusts of wind to catch. */
type ObstacleKind = 'rock' | 'buoy' | 'swan' | 'gust';

interface Obstacle {
  kind: ObstacleKind;
  x: number;
  /** Distance along the lake. */
  pos: number;
  radius: number;
  /** Sideways speed (swan boats paddle back and forth). */
  drift: number;
  hit: boolean;
  /** Already counted towards the clean-sailing streak (passed without a bump). */
  passed: boolean;
}

interface RivalShip {
  pos: number;
  speed: number;
  x: number;
  /** How far it leans into its turn, in radians (drawing only). */
  heel: number;
  /** When it filled up and left, seconds into boarding. */
  fillTime: number;
  slow: number;
  slowWait: number;
  finished: boolean;
}

interface Game {
  mode: Mode;
  level: Level;
  /** 0-based voyage. */
  voyage: number;
  tiers: Record<UpgradeId, number>;
  wallet: number;
  /** Coins earned in total: the score before the level multiplier. */
  earned: number;
  score: number;
  best: number;
  wins: number;
  fulls: number;
  clock: number;
  modeTime: number;
  // boarding
  rows: Seat[][];
  seats: number;
  loadTime: number;
  elapsed: number;
  front: Party | null;
  queue: Party[];
  bench: (Party | null)[];
  stepWait: number;
  lock: number;
  callUps: number;
  walkers: Walker[];
  /** game.clock when the front party stepped up. */
  frontAt: number;
  hatTurn: number;
  full: boolean;
  departWait: number;
  voyageCoins: number;
  // race
  rivals: RivalShip[];
  pos: number;
  x: number;
  steer: number | null;
  /** Sideways speed (not counting the current), world px a second. */
  vx: number;
  heel: number;
  /** Has steered at all this game (the hint shows until you do). */
  steered: boolean;
  /** Rivals ahead of you, last frame (passing one cheers). */
  ahead: number;
  /** Seconds of screen shake left after a bump. */
  shake: number;
  /** Boarding combo: parties seated in a row, each within the window of the last. */
  combo: number;
  comboWait: number;
  /** Clean sailing: obstacles passed (and gusts caught) since the last bump. */
  streak: number;
  bestStreak: number;
  bestCombo: number;
  keyLeft: boolean;
  keyRight: boolean;
  boost: number;
  bump: number;
  current: number;
  currentWait: number;
  obstacles: Obstacle[];
  length: number;
  place: number;
  prize: number;
  pops: Pop[];
  specks: Speck[];
  ripples: Ripple[];
  /** The score the HUD shows, counting up to the real one. */
  shownScore: number;
  /** Distance last frame, to carry the lake's specks along with the scroll. */
  lastPos: number;
  wakeWait: number;
  overDelay: number;
}

function freshTiers(): Record<UpgradeId, number> {
  return {
    plank: 0,
    bench: 0,
    megaphone: 0,
    tickets: 0,
    band: 0,
    sails: 0,
    rudder: 0,
    spinnaker: 0,
    hull: 0,
  };
}

const game: Game = {
  mode: 'title',
  level: itemAt(LEVELS, 0),
  voyage: 0,
  tiers: freshTiers(),
  wallet: 0,
  earned: 0,
  score: 0,
  best: best.read(),
  wins: 0,
  fulls: 0,
  clock: 0,
  modeTime: 0,
  rows: [],
  seats: 0,
  loadTime: 30,
  elapsed: 0,
  front: null,
  queue: [],
  bench: [],
  stepWait: 0,
  lock: 0,
  callUps: 0,
  walkers: [],
  frontAt: 0,
  hatTurn: 0,
  full: false,
  departWait: 0,
  voyageCoins: 0,
  rivals: [],
  pos: 0,
  x: 80,
  steer: null,
  vx: 0,
  heel: 0,
  steered: false,
  ahead: 0,
  shake: 0,
  combo: 0,
  comboWait: 0,
  streak: 0,
  bestStreak: 0,
  bestCombo: 0,
  keyLeft: false,
  keyRight: false,
  boost: 0,
  bump: 1,
  current: 1,
  currentWait: 6,
  obstacles: [],
  length: 1500,
  place: 0,
  prize: 0,
  pops: [],
  specks: [],
  ripples: [],
  shownScore: 0,
  lastPos: 0,
  wakeWait: 0,
  overDelay: 0,
};

function pop(x: number, y: number, text: string, colour: string, life = 1, size = 5): void {
  game.pops.push({ x, y, text, colour, life, maxLife: life, size });
}

function addCoins(coins: number): void {
  game.wallet += coins;
  game.earned += coins;
  game.voyageCoins += coins;
  game.score = Math.min(MAX_SCORE, game.earned);
  if (coins > 0) bumpScore();
}

/**
 * Effects get their own random numbers, so that foam and confetti never change the game's own
 * dice (Math.random) and with them the obstacles and the queue.
 */
let fxSeed = 12345;
function fxRandom(): number {
  fxSeed = (Math.imul(fxSeed, 1103515245) + 12345) >>> 0;
  return fxSeed / 4294967296;
}

function speck(
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  colour: string,
  options: { fall?: number; size?: number; drifts?: boolean } = {},
): void {
  if (game.specks.length > 240) return;
  game.specks.push({
    x,
    y,
    vx,
    vy,
    fall: options.fall ?? 0,
    life,
    maxLife: life,
    colour,
    size: options.size ?? 1,
    drifts: options.drifts ?? false,
  });
}

/** A burst of `count` specks flying out from (x, y). */
function burst(
  x: number,
  y: number,
  count: number,
  colour: string,
  speed: number,
  drifts: boolean,
): void {
  if (reduceMotion) return;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + fxRandom() * 0.6;
    const v = speed * (0.6 + fxRandom() * 0.6);
    speck(x, y, Math.cos(angle) * v, Math.sin(angle) * v, 0.35 + fxRandom() * 0.2, colour, {
      drifts,
    });
  }
}

/** A short buzz on phones that can. */
function buzz(pattern: number | number[]): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
}

/** Eases from 0 to 1, overshooting a little on the way (for things that pop in). */
function easeOutBack(t: number): number {
  const k = clamp(t, 0, 1) - 1;
  return 1 + 2.70158 * k * k * k + 1.70158 * k * k;
}

/** `value` eased toward `target`, at `rate` per second, the same at any frame rate. */
function approach(value: number, target: number, rate: number, dt: number): number {
  return target + (value - target) * Math.exp(-rate * dt);
}

/**
 * A critically damped spring from `from` toward `to` (Game Programming Gems 4, 1.10): it reaches
 * `to` in about `smoothTime` seconds without overshooting, never faster than `maxSpeed`. Returns
 * the new position and speed.
 */
function smoothDamp(
  from: number,
  to: number,
  velocity: number,
  smoothTime: number,
  maxSpeed: number,
  dt: number,
): [number, number] {
  if (dt <= 0) return [from, velocity];
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = clamp(from - to, -maxSpeed * smoothTime, maxSpeed * smoothTime);
  const goal = from - change;
  const temp = (velocity + omega * change) * dt;
  const out = goal + (change + temp) * decay;
  if (to - from > 0 === out > to) return [to, 0];
  return [out, (velocity - omega * temp) * decay];
}

/* ---------- the deck ---------- */

/** Top of the hull for a deck of `rows` benches, centred between the HUD and the pier. */
/** The middle of bench row `r` of `rows`. */
function rowY(r: number, rows: number): number {
  const height = (DECK_BOTTOM - DECK_TOP) / rows;
  return Math.round(DECK_TOP + (r + 0.5) * height);
}

function buildDeck(voyage: number): Seat[][] {
  const plan = itemAt(DECKS, voyage);
  return plan.map((row, r) => {
    const left = 80 - (row.length * SEAT_W) / 2;
    const seats: Seat[] = [];
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== 'X') continue;
      seats[c] = {
        x: left + c * SEAT_W + SEAT_W / 2,
        y: rowY(r, plan.length),
        rail: c === 0 || c === row.length - 1,
        taken: false,
        hat: null,
        booked: null,
        landed: -1,
        camera: false,
        who: 'tourist',
      };
    }
    return seats;
  });
}

/* ---------- the queue ---------- */

/** Chance a new party is the rabbi or the photobomber (never two of a kind waiting at once). */
const CAMEO_CHANCE = 0.035;

function waiting(who: Who): boolean {
  return [game.front, ...game.queue, ...game.bench].some((party) => party?.who === who);
}

function newParty(): Party {
  const cameo = Math.random();
  if (cameo < CAMEO_CHANCE && !waiting('rabbi'))
    return { size: 1, hat: '#1a1a24', camera: false, who: 'rabbi' };
  if (cameo > 1 - CAMEO_CHANCE && !waiting('bomber'))
    return { size: 1, hat: '#7a4a28', camera: false, who: 'bomber' };
  const roll = Math.random();
  const size = roll < 0.36 ? 1 : roll < 0.76 ? 2 : 3;
  game.hatTurn = (game.hatTurn + 1 + Math.floor(Math.random() * 3)) % HATS.length;
  return {
    size,
    hat: itemAt(HATS, game.hatTurn),
    camera: size < 3 && Math.random() < 0.22,
    who: 'tourist',
  };
}

function topUpQueue(): void {
  while (game.queue.length < LINE.length) game.queue.push(newParty());
}

/** The next party steps up to the plank. */
function stepUp(): void {
  topUpQueue();
  game.front = game.queue.shift() ?? null;
  game.frontAt = game.clock;
  topUpQueue();
}

/* ---------- starting a game and a voyage ---------- */

function startGame(): void {
  unlockAudio();
  game.voyage = 0;
  game.tiers = freshTiers();
  game.wallet = 0;
  game.earned = 0;
  game.score = 0;
  game.wins = 0;
  game.fulls = 0;
  game.bestCombo = 0;
  game.bestStreak = 0;
  game.pops = [];
  game.steered = false;
  titleElement.hidden = true;
  overElement.hidden = true;
  shopElement.hidden = true;
  showScore(true);
  startVoyage();
}

function setMode(mode: Mode): void {
  game.mode = mode;
  game.modeTime = 0;
}

function startVoyage(): void {
  shopElement.hidden = true;
  game.rows = buildDeck(game.voyage);
  game.seats = game.rows.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
  game.loadTime = Math.round(game.seats * game.level.perSeat + 4);
  game.elapsed = 0;
  game.queue = [];
  game.bench = [null, null, null];
  game.walkers = [];
  game.specks = [];
  game.ripples = [];
  game.lock = 0;
  game.stepWait = 0;
  game.full = false;
  game.voyageCoins = 0;
  game.combo = 0;
  game.comboWait = 0;
  game.callUps = itemAt(CALL_UPS, game.tiers.megaphone);
  stepUp();
  const [fillA, fillB] = game.level.rivalFill;
  game.rivals = [fillA, fillB].map((share) => ({
    pos: 0,
    speed: game.level.rivalSpeed + game.voyage * 2.5,
    x: 0,
    heel: 0,
    fillTime: game.loadTime * clamp(share + (Math.random() - 0.5) * 0.08, 0.5, 1),
    slow: 0,
    slowWait: 2 + Math.random() * 3,
    finished: false,
  }));
  setMode('banner');
  sfx.bell();
}

/* ---------- boarding ---------- */

function benchCount(): number {
  return itemAt(BENCH_SEATS, game.tiers.bench);
}

function deckFull(): boolean {
  return game.rows.every((row) => row.every((seat) => seat.taken));
}

/** Seats the front party on bench row `r`, covering column `c` if they fit side by side. */
function seatAt(r: number, c: number): void {
  const party = game.front;
  if (!party) return;
  const row = itemAt(game.rows, r);
  const free = (i: number): boolean => {
    const seat = row[i];
    return seat !== undefined && !seat.taken;
  };
  // try starting at the tapped seat, then sliding left so the tapped seat stays covered
  for (let start = c; start > c - party.size; start--) {
    let fits = true;
    for (let i = start; i < start + party.size; i++) if (!free(i)) fits = false;
    if (!fits) continue;
    let anyBombed = false;
    // the combo: seated within the window of the last party, it goes up
    game.combo = game.comboWait > 0 ? game.combo + 1 : 1;
    game.comboWait = itemAt(COMBO_WINDOW, game.tiers.band);
    game.bestCombo = Math.max(game.bestCombo, game.combo);
    const comboFactor = Math.min(COMBO_MAX, 1 + (game.combo - 1) * COMBO_STEP);
    if (game.combo >= 2) {
      pop(FRONT.x, FRONT.y - 34, tr('COMBO x{n}', { n: game.combo }), '#ffd257', 0.9, 5);
      sfx.combo(game.combo);
    }
    for (let i = 0; i < party.size; i++) {
      const seat = itemAt(row, start + i);
      seat.taken = true;
      const camera = party.camera && i === 0;
      seat.camera = camera;
      seat.who = party.who;
      seat.booked = party.hat;
      const beside = [row[start + i - 1], row[start + i + 1]];
      let coins =
        COIN_SEAT + itemAt(TICKET_BONUS, game.tiers.tickets) + (party.size > 1 ? COIN_TOGETHER : 0);
      const bombed =
        (camera && beside.some((next) => next?.taken === true && next.who === 'bomber')) ||
        (party.who === 'bomber' && beside.some((next) => next?.taken === true && next.camera));
      if (bombed) {
        anyBombed = true;
        coins = party.who === 'bomber' ? 0 : coins;
        pop(seat.x, seat.y - 14, tr('PHOTOBOMB!'), '#ff7a6a', 1.2, 4);
      } else if (camera && seat.rail) coins += COIN_RAIL;
      if (party.who === 'rabbi') {
        const company = [row[start - 1], row[start + 1]].some((next) => next?.taken === true);
        if (company) {
          coins += COIN_MITZVAH;
          pop(seat.x, seat.y - 14, tr('MITZVAH!'), '#8fd14f', 1.2, 4);
        } else pop(seat.x, seat.y - 14, tr('HAVE A CARD!'), '#fff3dc', 1.2, 4);
      }
      game.walkers.push({
        seat,
        hat: party.hat,
        camera,
        who: party.who,
        from: { x: FRONT.x + (i - (party.size - 1) / 2) * MEMBER_GAP, y: FRONT.y },
        age: -i * 0.12,
        coins: Math.round(coins * comboFactor),
      });
    }
    if (party.camera && !itemAt(row, start).rail && !anyBombed)
      pop(itemAt(row, start).x, itemAt(row, start).y - 8, tr('NO VIEW...'), '#9fd8ff', 0.9, 4);
    game.front = null;
    game.stepWait = itemAt(STEP_TIME, game.tiers.plank);
    sfx.board();
    rowBonus(row);
    return;
  }
  game.lock = REFUSE_LOCK;
  breakCombo();
  const seat = row[c];
  if (seat) pop(seat.x, seat.y - 8, tr(party.size > 1 ? 'NO ROOM!' : 'TAKEN!'), '#ff7a6a', 0.8, 4);
  sfx.refuse();
}

/** Splits the front party into ones: they board apart, without the together coins. */
function splitFront(): void {
  const party = game.front;
  if (!party || party.size < 2) return;
  const ones: Party[] = [];
  for (let i = 0; i < party.size; i++)
    ones.push({ size: 1, hat: party.hat, camera: party.camera && i === 0, who: party.who });
  game.front = itemAt(ones, 0);
  game.queue.unshift(...ones.slice(1));
  game.lock = SPLIT_LOCK;
  breakCombo();
  pop(FRONT.x, FRONT.y - 24, tr('AWW...'), '#ffb7a8', 1, 4);
  sfx.split();
}

function tapBench(index: number): void {
  if (index >= benchCount()) {
    pop(itemAt(BENCHES, index).x, itemAt(BENCHES, index).y - 12, tr('LOCKED'), '#9fb0bd', 0.7, 4);
    sfx.refuse();
    return;
  }
  const waiting = game.bench[index] ?? null;
  if (!waiting && !game.front) return;
  game.bench[index] = game.front;
  if (waiting) {
    game.front = waiting;
    game.frontAt = game.clock;
  } else {
    game.front = null;
    game.stepWait = itemAt(STEP_TIME, game.tiers.plank);
  }
  sfx.shuffle();
}

/** Megaphone: the party at line slot `index` comes to the front. */
function callUp(index: number): void {
  const spot = itemAt(LINE, index);
  if (game.callUps <= 0) {
    pop(
      spot.x,
      spot.y - 12,
      tr(game.tiers.megaphone > 0 ? 'NO CALLS' : 'NEED HORN'),
      '#9fb0bd',
      0.7,
      4,
    );
    sfx.refuse();
    return;
  }
  const [party] = game.queue.splice(index, 1);
  if (!party) return;
  if (game.front) game.queue.unshift(game.front);
  game.front = party;
  game.frontAt = game.clock;
  game.callUps--;
  topUpQueue();
  pop(FRONT.x, FRONT.y - 24, tr('YOU! UP!'), '#ffd257', 0.8, 4);
  sfx.megaphone();
}

function tapLoad(at: Point): void {
  if (game.lock > 0) return;
  for (let r = 0; r < game.rows.length; r++) {
    const row = itemAt(game.rows, r);
    for (let c = 0; c < row.length; c++) {
      const seat = row[c];
      if (!seat) continue;
      const reach = Math.min(7, (DECK_BOTTOM - DECK_TOP) / game.rows.length / 2);
      if (Math.abs(at.x - seat.x) <= SEAT_W / 2 && Math.abs(at.y - seat.y) <= reach) {
        seatAt(r, c);
        return;
      }
    }
  }
  const near = (p: Point): boolean => Math.hypot(at.x - p.x, at.y - p.y + 6) <= SLOT_REACH;
  if (near(FRONT)) {
    splitFront();
    return;
  }
  for (let i = 0; i < BENCHES.length; i++)
    if (near(itemAt(BENCHES, i))) {
      tapBench(i);
      return;
    }
  for (let i = 0; i < LINE.length; i++)
    if (near(itemAt(LINE, i))) {
      callUp(i);
      return;
    }
}

/** A refused tap or a split party ends the combo. */
function breakCombo(): void {
  if (game.combo >= 3) pop(FRONT.x, FRONT.y - 34, tr('COMBO OVER'), '#ff7a6a', 0.9, 4);
  game.combo = 0;
  game.comboWait = 0;
}

/** A bench row just filled: coins, and more if everyone on it wears the same colour hat. */
function rowBonus(row: readonly (Seat | undefined)[]): void {
  const seats = row.filter((seat) => seat !== undefined);
  if (seats.some((seat) => !seat.taken)) return;
  const first = itemAt(seats, 0);
  const last = itemAt(seats, seats.length - 1);
  const x = (first.x + last.x) / 2;
  const hat = first.booked;
  const matching =
    hat !== null &&
    seats.length > 1 &&
    seats.every((seat) => seat.booked === hat && seat.who === 'tourist');
  if (matching) {
    addCoins(COIN_MATCH);
    pop(x, first.y - 14, tr('MATCHING HATS +{n}', { n: COIN_MATCH }), '#ff8fd0', 1.3, 4);
    sfx.match();
  } else {
    addCoins(COIN_ROW);
    pop(x, first.y - 14, tr('ROW +{n}', { n: COIN_ROW }), '#8fd14f', 0.9, 4);
  }
}

function updateLoad(dt: number): void {
  if (game.comboWait > 0) {
    game.comboWait -= dt;
    if (game.comboWait <= 0) game.combo = 0;
  }
  // the last five seconds before the horn tick
  const before = Math.ceil(game.loadTime - game.elapsed);
  game.elapsed += dt;
  const left = Math.ceil(game.loadTime - game.elapsed);
  if (left < before && left >= 1 && left <= 5) sfx.tick(left);
  game.lock = Math.max(0, game.lock - dt);
  if (!game.front) {
    game.stepWait -= dt;
    if (game.stepWait <= 0) stepUp();
  }
  for (let i = game.walkers.length - 1; i >= 0; i--) {
    const walker = itemAt(game.walkers, i);
    walker.age += dt;
    if (walker.age >= WALK_TIME) {
      walker.seat.hat = walker.hat;
      walker.seat.camera = walker.camera;
      walker.seat.who = walker.who;
      walker.seat.landed = game.clock;
      burst(walker.seat.x, walker.seat.y, 6, '#ffd257', 24, false);
      game.walkers.splice(i, 1);
      addCoins(walker.coins);
      pop(walker.seat.x, walker.seat.y - 6, `+${String(walker.coins)}`, '#ffd257', 0.7, 4);
    }
  }
  for (const [i, rival] of game.rivals.entries()) {
    const before = game.elapsed - dt;
    if (before < rival.fillTime && game.elapsed >= rival.fillTime)
      pop(i === 0 ? 20 : 140, 60, tr('LEFT!'), '#ff7a6a', 1.2, 4);
  }
  if (game.walkers.length === 0 && deckFull()) depart(true);
  else if (game.elapsed >= game.loadTime) depart(false);
}

function depart(full: boolean): void {
  game.full = full;
  setMode('depart');
  if (full) {
    game.fulls++;
    const spare = Math.max(0, Math.floor(game.loadTime - game.elapsed));
    const coins = COIN_FULL + spare * COIN_SPARE;
    addCoins(coins);
    pop(80, 70, tr('ALL ABOARD!'), '#8fd14f', 1.6, 7);
    pop(80, 82, `+${String(coins)}`, '#ffd257', 1.6, 5);
  } else {
    const empty = game.rows.reduce((sum, row) => sum + row.filter((s) => !s.taken).length, 0);
    pop(80, 70, tr('HORN!'), '#ff7a6a', 1.6, 7);
    pop(80, 82, tr('{n} EMPTY SEATS', { n: empty }), '#ffb7a8', 1.6, 4);
  }
  sfx.horn();
}

/* ---------- the race ---------- */

function startRace(): void {
  setMode('race');
  game.length = raceLength(game.voyage);
  game.pos = 0;
  game.x = 80;
  game.steer = null;
  game.vx = 0;
  game.heel = 0;
  game.shake = 0;
  game.specks = [];
  game.ripples = [];
  game.lastPos = 0;
  game.wakeWait = 0;
  game.boost = game.full ? FULL_START_BOOST : 0;
  game.bump = 1;
  game.current = Math.random() < 0.5 ? -1 : 1;
  game.currentWait = 5 + Math.random() * 4;
  game.place = 0;
  game.streak = 0;
  const left = Math.min(game.elapsed, game.loadTime);
  for (const [i, rival] of game.rivals.entries()) {
    // a head start (or a late start) for every second it left before (or after) you
    rival.pos = (left - Math.min(rival.fillTime, game.loadTime)) * rival.speed;
    rival.x = (waterAt(rival.pos).left + waterAt(rival.pos).right) / 2 + (i === 0 ? -10 : 10);
    rival.heel = 0;
    rival.finished = false;
  }
  game.ahead = game.rivals.filter((rival) => rival.pos > game.pos).length;
  const obstacles: Obstacle[] = [];
  const gap = game.level.obstacleGap;
  let nextGust = 300 + Math.random() * 120;
  for (let pos = 240; pos < game.length - 120; pos += gap * (0.7 + Math.random() * 0.6)) {
    const roll = Math.random();
    const kind: ObstacleKind = roll < 0.4 ? 'rock' : roll < 0.72 ? 'buoy' : 'swan';
    obstacles.push({
      kind,
      x: onWater(pos, SHORE_MARGIN),
      pos,
      radius: kind === 'buoy' ? 3 : 6,
      drift: kind === 'swan' ? (Math.random() < 0.5 ? -14 : 14) : 0,
      hit: false,
      passed: false,
    });
    if (pos > nextGust) {
      obstacles.push({
        kind: 'gust',
        x: onWater(pos + gap / 2, SHORE_MARGIN + 2),
        pos: pos + gap / 2,
        radius: 7,
        drift: 0,
        hit: false,
        passed: false,
      });
      nextGust = pos + 240 + Math.random() * 160;
    }
  }
  game.obstacles = obstacles;
}

/**
 * The water's edges, row by row, with the odd glitch smoothed out: the picture has a few rows
 * where a rock or a fleck of foam was read as shore, up to 35 px in from the real edge, and those
 * shoved the ship sideways for a frame as they scrolled past. Each row takes the middle value of
 * the EDGE_ROWS rows around it (the lake tiles, so it wraps).
 */
const EDGE_ROWS = 9;
const EDGES: readonly (readonly [number, number])[] = LAKE_EDGES.map((_row, r) => {
  const near = (side: 0 | 1): number => {
    const values: number[] = [];
    for (let d = -(EDGE_ROWS >> 1); d <= EDGE_ROWS >> 1; d++) {
      const row = LAKE_EDGES[(r + d + WORLD_HEIGHT) % WORLD_HEIGHT];
      values.push(row?.[side] ?? (side === 0 ? 34 : 126));
    }
    values.sort((a, b) => a - b);
    return values[EDGE_ROWS >> 1] ?? (side === 0 ? 34 : 126);
  };
  return [near(0), near(1)];
});

/**
 * The left and right edge of the water at distance `pos` along the lake. The lake picture tiles
 * every WORLD_HEIGHT px and scrolls with you, so a distance always meets the same picture row.
 */
function waterAt(pos: number): { left: number; right: number } {
  const row = ((Math.floor(SHIP_Y - pos) % WORLD_HEIGHT) + WORLD_HEIGHT) % WORLD_HEIGHT;
  const [left, right] = EDGES[row] ?? [34, 126];
  return { left, right };
}

/** A random x on the water at `pos`, `margin` from either edge. */
function onWater(pos: number, margin: number): number {
  const { left, right } = waterAt(pos);
  return left + margin + Math.random() * Math.max(0, right - left - margin * 2);
}

function yourSpeed(): number {
  return (
    BASE_SPEED * itemAt(SAIL_SPEED, game.tiers.sails) * (game.boost > 0 ? BOOST : 1) * game.bump
  );
}

function updateRace(dt: number): void {
  // steering: the arrow keys, or easing toward where the drag (or a dodge) puts you, or coasting
  const rudder = itemAt(RUDDER, game.tiers.rudder);
  const keys = (game.keyRight ? 1 : 0) - (game.keyLeft ? 1 : 0);
  const water = waterAt(game.pos);
  const left = water.left + SHORE_MARGIN;
  const right = water.right - SHORE_MARGIN;
  if (keys !== 0) {
    game.steer = null;
    game.steered = true;
    game.vx = approach(game.vx, keys * KEY_SPEED * rudder, KEY_GRIP * rudder, dt);
    game.x += game.vx * dt;
  } else if (game.steer !== null) {
    // a drag's target is left as the finger put it, so a held finger keeps its line as the shore
    // winds past (only a dodge, with no finger down, gives up on water it can't reach)
    const aim = clamp(game.steer, left, right);
    if (steerDrag === null) game.steer = aim;
    [game.x, game.vx] = smoothDamp(
      game.x,
      aim,
      game.vx,
      STEER_SMOOTH / rudder,
      STEER_SPEED * rudder,
      dt,
    );
    if (steerDrag === null && Math.abs(game.steer - game.x) < 0.3 && Math.abs(game.vx) < 3)
      game.steer = null;
  } else {
    game.vx = approach(game.vx, 0, COAST_GRIP, dt);
    game.x += game.vx * dt;
  }
  // the current pushes you sideways; the shore stops you
  game.currentWait -= dt;
  if (game.currentWait <= 0) {
    game.current = -game.current;
    game.currentWait = 5 + Math.random() * 4;
  }
  game.x += game.current * game.level.current * dt;
  if ((game.x <= left && game.vx < 0) || (game.x >= right && game.vx > 0)) game.vx = 0;
  game.x = clamp(game.x, left, right);
  game.heel = approach(game.heel, clamp(game.vx / KEY_SPEED, -1, 1) * HEEL_MAX, 12, dt);
  game.shake = Math.max(0, game.shake - dt);
  game.boost = Math.max(0, game.boost - dt);
  game.bump = Math.min(1, game.bump + dt / BUMP_RECOVER);
  game.pos += yourSpeed() * dt;

  for (const ob of game.obstacles) {
    if (ob.drift !== 0) {
      ob.x += ob.drift * dt;
      const edges = waterAt(ob.pos);
      if (ob.x < edges.left + SHORE_MARGIN) ob.drift = Math.abs(ob.drift);
      else if (ob.x > edges.right - SHORE_MARGIN) ob.drift = -Math.abs(ob.drift);
    }
    if (ob.hit) continue;
    const dy = ob.pos - game.pos;
    if (!ob.passed && ob.kind !== 'gust' && dy < -16) {
      ob.passed = true;
      streakUp(game.x, SHIP_Y - 20);
      continue;
    }
    if (Math.abs(ob.x - game.x) < ob.radius + 6 && dy > -12 && dy < 12 + ob.radius) {
      ob.hit = true;
      const y = SHIP_Y - dy;
      if (ob.kind === 'gust') {
        game.boost = itemAt(GUST_TIMES, game.tiers.spinnaker);
        streakUp(ob.x, y);
        pop(ob.x, y - 10, tr('WHOOSH!'), '#9fd8ff', 0.9, 5);
        burst(ob.x, y, 12, '#bfe6ff', 55, true);
        buzz(15);
        sfx.gust();
      } else {
        game.bump = Math.min(game.bump, itemAt(BUMP_KEEP, game.tiers.hull));
        game.boost = 0;
        // knocked aside, away from what you hit
        game.vx += (game.x >= ob.x ? 1 : -1) * BUMP_KNOCK;
        if (steerDrag === null) game.steer = null;
        game.shake = 0.25;
        burst(ob.x, y, 10, '#e6f6ff', 40, true);
        buzz(40);
        if (game.streak >= 5) pop(game.x, SHIP_Y - 34, tr('STREAK OVER'), '#ff7a6a', 0.9, 4);
        game.streak = 0;
        ob.passed = true;
        pop(ob.x, y - 10, tr(ob.kind === 'swan' ? 'QUACK!' : 'BONK!'), '#ff7a6a', 0.9, 5);
        sfx.bonk();
      }
    }
  }

  for (const rival of game.rivals) {
    if (rival.finished) continue;
    rival.slowWait -= dt;
    if (rival.slowWait <= 0) {
      rival.slow = Math.random() < 0.35 ? 1 : 0;
      rival.slowWait = 2.5 + Math.random() * 3;
    }
    rival.slow = Math.max(0, rival.slow - dt);
    rival.pos += rival.speed * (rival.slow > 0 ? 0.6 : 1) * dt;
    // each rival keeps to its own side of the channel as it winds
    const lane = waterAt(rival.pos);
    const aim = (lane.left + lane.right) / 2 + (rival === game.rivals[0] ? -10 : 10);
    const before = rival.x;
    rival.x += (aim - rival.x) * Math.min(1, dt * 2);
    rival.heel = approach(
      rival.heel,
      clamp((rival.x - before) / Math.max(dt, 0.001) / KEY_SPEED, -1, 1) * HEEL_MAX,
      8,
      dt,
    );
    if (rival.pos >= game.length) rival.finished = true;
  }

  // passing a rival cheers
  const ahead = game.rivals.filter((rival) => rival.pos > game.pos).length;
  if (ahead < game.ahead && game.modeTime > 0.5) {
    pop(game.x, SHIP_Y - 44, tr(ahead === 0 ? 'IN THE LEAD!' : 'PASSED!'), '#ffd257', 1, 5);
    sfx.pass();
    buzz(20);
  }
  game.ahead = ahead;

  wake(dt);

  if (game.pos >= game.length) finishRace();
}

/** Clean sailing: one more obstacle behind you (or gust caught) without a bump pays the streak. */
function streakUp(x: number, y: number): void {
  game.streak++;
  game.bestStreak = Math.max(game.bestStreak, game.streak);
  const coins = Math.min(STREAK_CAP, game.streak);
  addCoins(coins);
  if (game.streak >= 2)
    pop(x, y - 6, `x${String(game.streak)} +${String(coins)}`, '#9fd8ff', 0.7, 4);
  if (game.streak % 5 === 0) sfx.combo(game.streak / 2);
}

/** Foam trailing from your stern (and the rivals'), carried down the lake as you sail on. */
function wake(dt: number): void {
  if (reduceMotion) return;
  game.wakeWait -= dt;
  if (game.wakeWait > 0) return;
  game.wakeWait += 0.05;
  const trail = (x: number, y: number, heel: number, speed: number): void => {
    if (y < -30 || y > WORLD_HEIGHT + 30) return;
    // the stern, swung by the heel
    const sx = x - Math.sin(heel) * 18;
    const sy = y + Math.cos(heel) * 18;
    for (const side of [-1, 1])
      speck(
        sx + side * 4 + (fxRandom() - 0.5),
        sy + fxRandom(),
        side * (6 + fxRandom() * 6),
        speed * 0.1,
        0.7 + fxRandom() * 0.3,
        '#ffffff',
        { drifts: true },
      );
  };
  trail(game.x, SHIP_Y, game.heel, yourSpeed());
  for (const rival of game.rivals)
    trail(rival.x, SHIP_Y - (rival.pos - game.pos), rival.heel, rival.speed);
}

function finishRace(): void {
  game.place = 1 + game.rivals.filter((rival) => rival.finished).length;
  game.prize = itemAt(PRIZES, game.place - 1) * (game.voyage + 1);
  if (game.place === 1) game.wins++;
  addCoins(game.prize);
  setMode('finish');
  pop(
    80,
    90,
    tr(['1ST!', '2ND!', '3RD...'][game.place - 1] ?? ''),
    game.place === 1 ? '#ffd257' : '#fff3dc',
    2,
    12,
  );
  pop(80, 110, tr('PRIZE +{n}', { n: game.prize }), '#ffd257', 2, 5);
  if (game.place === 1) {
    sfx.win();
    buzz([40, 40, 80]);
    confetti();
  } else sfx.finish();
}

/** Paper streamers for a win. */
function confetti(): void {
  if (reduceMotion) return;
  const colours = ['#ffd257', '#ff5a5a', '#8fd14f', '#9fd8ff', '#ff8fd0'];
  for (let i = 0; i < 46; i++)
    speck(
      10 + fxRandom() * 140,
      -6 - fxRandom() * 30,
      (fxRandom() - 0.5) * 30,
      10 + fxRandom() * 30,
      1.6 + fxRandom() * 0.8,
      itemAt(colours, i % colours.length),
      { fall: 40, size: 1 + (i % 2) },
    );
}

/* ---------- the shop and the end ---------- */

function openShop(): void {
  setMode('shop');
  const placeText = tr(['1ST PLACE', '2ND PLACE', '3RD PLACE'][game.place - 1] ?? '');
  setText(
    'shop-result',
    `${tr('VOYAGE {n}', { n: game.voyage + 1 })}: ${placeText}${game.full ? tr(' · FULL DECK') : ''} · +${String(game.voyageCoins)}`,
  );
  setText('shop-head', tr('DOCK SHOP'));
  renderShop();
  shopElement.hidden = false;
}

function renderShop(): void {
  setText('wallet', String(game.wallet));
  const list = byId('shop-list');
  list.textContent = '';
  for (const upgrade of UPGRADES) {
    const tier = game.tiers[upgrade.id];
    const cost = upgrade.costs[tier];
    const row = document.createElement('div');
    row.className = 'up';
    const words = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = upgrade.name;
    const lines = [itemAt(upgrade.tiers, tier)];
    const next = upgrade.tiers[tier + 1];
    if (next !== undefined) lines.push(tr('next: {what}', { what: next }));
    words.appendChild(name);
    for (const line of lines) {
      words.appendChild(document.createElement('br'));
      words.appendChild(document.createTextNode(line));
    }
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'btn buy';
    if (cost === undefined) {
      buy.textContent = tr('MAX');
      buy.disabled = true;
    } else {
      buy.textContent = tr('BUY {n}', { n: cost });
      buy.disabled = cost > game.wallet;
      buy.addEventListener('click', () => {
        if (cost > game.wallet) return;
        game.wallet -= cost;
        game.tiers[upgrade.id] = tier + 1;
        sfx.buy();
        buzz(15);
        renderShop();
        flash(list.children[UPGRADES.indexOf(upgrade)], byId('wallet'));
      });
    }
    row.appendChild(words);
    row.appendChild(buy);
    list.appendChild(row);
  }
}

/** A row just bought glows gold, and the wallet ticks down. */
function flash(row: Element | undefined, wallet: HTMLElement): void {
  if (reduceMotion || !row || typeof wallet.animate !== 'function') return;
  row.animate(
    [
      { background: '#ffd25766', borderColor: '#ffd257', transform: 'scale(1.03)' },
      { background: 'transparent', borderColor: '#ffffff44', transform: 'scale(1)' },
    ],
    { duration: 420, easing: 'ease-out' },
  );
  wallet.animate(
    [
      { transform: 'scale(1.3)', color: '#ff7a6a' },
      { transform: 'scale(1)', color: '#ffd257' },
    ],
    { duration: 300, easing: 'ease-out' },
  );
}

function sailOn(): void {
  if (game.mode !== 'shop') return;
  game.voyage++;
  startVoyage();
}

function endGame(): void {
  setMode('over');
  game.overDelay = 0.6;
  const base = game.earned;
  game.score = Math.min(MAX_SCORE, Math.round(base * game.level.m));
  reportScore(game.score);
  if (game.score > game.best) {
    game.best = game.score;
    best.save(game.best);
  }
  setHtml('verdict', tr(game.wins >= 3 ? 'LAKE<br>LEGEND' : 'LAST<br>VOYAGE'));
  setText('final', String(game.score));
  setText('rank', rank());
  setText('wins', String(game.wins));
  setText('fulls', String(game.fulls));
  setText('bestcombo', String(game.bestCombo));
  setText('beststreak', String(game.bestStreak));
  setText('best', String(game.best));
  setText('mode', levelLabel(game.level, base));
}

function rank(): string {
  if (game.wins === VOYAGES) return tr('ADMIRAL OF ASHI');
  if (game.wins >= 3) return tr('CAPTAIN');
  if (game.wins >= 1) return tr('FIRST MATE');
  return tr(game.fulls >= 3 ? 'BOSUN' : 'DECKHAND');
}

/* ---------- update ---------- */

function updateEffects(dt: number): void {
  for (let i = game.pops.length - 1; i >= 0; i--) {
    const floating = itemAt(game.pops, i);
    floating.life -= dt;
    floating.y -= 8 * dt;
    if (floating.life <= 0) game.pops.splice(i, 1);
  }
  // the lake scrolls down the screen by however far you sailed
  const scroll = game.pos - game.lastPos;
  game.lastPos = game.pos;
  for (let i = game.specks.length - 1; i >= 0; i--) {
    const bit = itemAt(game.specks, i);
    bit.life -= dt;
    if (bit.life <= 0) {
      game.specks.splice(i, 1);
      continue;
    }
    bit.vy += bit.fall * dt;
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt + (bit.drifts ? scroll : 0);
    // foam slows as it spreads
    if (bit.drifts) bit.vx = approach(bit.vx, 0, 3, dt);
  }
  for (let i = game.ripples.length - 1; i >= 0; i--) {
    const ring = itemAt(game.ripples, i);
    ring.age += dt;
    if (ring.age >= RIPPLE_TIME) game.ripples.splice(i, 1);
  }
  // the score counts up to what you've earned
  if (game.shownScore !== game.score) {
    const gap = game.score - game.shownScore;
    game.shownScore = Math.abs(gap) < 1 ? game.score : game.shownScore + gap * Math.min(1, dt * 12);
    showScore();
  }
}

function update(dt: number): void {
  game.clock += dt;
  game.modeTime += dt;
  updateEffects(dt);
  switch (game.mode) {
    case 'title':
    case 'shop':
      break;
    case 'over':
      if (game.overDelay > 0) {
        game.overDelay -= dt;
        if (game.overDelay <= 0) overElement.hidden = false;
      }
      break;
    case 'banner':
      if (game.modeTime >= BANNER_TIME) setMode('load');
      break;
    case 'load':
      updateLoad(dt);
      music(dt);
      break;
    case 'depart':
      if (game.modeTime >= DEPART_TIME) startRace();
      break;
    case 'race':
      updateRace(dt);
      music(dt);
      break;
    case 'finish':
      // the rivals keep sailing past the line
      for (const rival of game.rivals) rival.pos += rival.speed * dt;
      game.pos += BASE_SPEED * 0.4 * dt;
      if (game.modeTime >= FINISH_TIME) {
        if (game.voyage + 1 >= VOYAGES) endGame();
        else openShop();
      }
      break;
  }
}

/* ---------- input ---------- */

function toWorld(event: PointerEvent): Point {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * WORLD_WIDTH,
    y: ((event.clientY - rect.top) / rect.height) * WORLD_HEIGHT,
  };
}

/**
 * Race steering, made for thumbs: drag anywhere and the ship follows the drag (it moves by how
 * far your finger moves, not to where it is, so your finger never covers the ship); a quick tap
 * dodges one lane toward the side you tapped. Let go mid-swing and the ship coasts to a stop.
 */
interface SteerDrag {
  pointerId: number;
  fingerX: number;
  shipX: number;
  startTime: number;
  moved: number;
}
let steerDrag: SteerDrag | null = null;

stage.addEventListener('pointerdown', (event) => {
  const at = toWorld(event);
  if (game.mode === 'load') {
    game.ripples.push({ x: at.x, y: at.y, age: 0, colour: game.lock > 0 ? '#ff7a6a' : '#fff3dc' });
    tapLoad(at);
  } else if (game.mode === 'race') {
    steerDrag = {
      pointerId: event.pointerId,
      fingerX: at.x,
      shipX: game.x,
      startTime: game.clock,
      moved: 0,
    };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      /* the pointer is already gone */
    }
  }
});
stage.addEventListener('pointermove', (event) => {
  if (steerDrag?.pointerId !== event.pointerId || game.mode !== 'race') return;
  const shift = toWorld(event).x - steerDrag.fingerX;
  steerDrag.moved = Math.max(steerDrag.moved, Math.abs(shift));
  if (steerDrag.moved < TAP_SLOP) return;
  game.steered = true;
  // past the shore the drag slides along with it, so turning back answers at once
  const water = waterAt(game.pos);
  const want = steerDrag.shipX + shift * DRAG_GAIN;
  const target = clamp(want, water.left + SHORE_MARGIN, water.right - SHORE_MARGIN);
  if (target !== want) steerDrag.shipX = target - shift * DRAG_GAIN;
  game.steer = target;
});
const release = (event: PointerEvent): void => {
  if (steerDrag?.pointerId !== event.pointerId) return;
  const tap = steerDrag.moved < TAP_SLOP && game.clock - steerDrag.startTime < TAP_TIME;
  // a tap dodges toward its side (and keeps going until it gets there); a drag lets go and the
  // ship coasts on its own momentum
  if (tap && game.mode === 'race') {
    game.steer = game.x + (steerDrag.fingerX < game.x ? -DODGE : DODGE);
    game.steered = true;
  } else game.steer = null;
  steerDrag = null;
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

const toggleMute = muteButton(byId('mute'));

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'ArrowLeft' || key === 'a' || key === 'A') game.keyLeft = true;
  else if (key === 'ArrowRight' || key === 'd' || key === 'D') game.keyRight = true;
  else if (key === ' ' || key === 'Enter') {
    if (game.mode === 'title' || (game.mode === 'over' && game.overDelay <= 0)) {
      event.preventDefault();
      startGame();
    } else if (game.mode === 'shop') {
      event.preventDefault();
      sailOn();
    }
  } else if (key === 'm' || key === 'M') toggleMute();
});
window.addEventListener('keyup', (event) => {
  const key = event.key;
  if (key === 'ArrowLeft' || key === 'a' || key === 'A') game.keyLeft = false;
  else if (key === 'ArrowRight' || key === 'd' || key === 'D') game.keyRight = false;
});
// a key let go while the game wasn't looking would otherwise stay held
window.addEventListener('blur', () => {
  game.keyLeft = false;
  game.keyRight = false;
});

/* ---------- drawing (reads the state, never changes it) ---------- */

/* Pictures, built by tools/build_kaizoom.py from art/sheets/100-108 and stored at 4x. Strips of
   equal frames, side by side:
   people: 12x14 standing, the 8 hats (in the order of HATS), the 8 camera tourists, the rabbi,
     the photobomber; sitters: 13x13 seated on their bench seen from above, in the same order;
   seats: 12x10 bench seat, glowing seat (someone's on the way), and an 11x11 mast;
   benches: 24x14 pier bench, locked; racers: 24x44 yours, the two rivals;
   things: 24x20 rock, buoy, swan facing left, swan facing right, gust;
   pairs: 40x30 the captains cheering, sad; board and lake: whole-screen backgrounds. */
const peopleImg = img(PEOPLE_IMG);
const sittersImg = img(SITTERS_IMG);
const pairsImg = img(PAIRS_IMG);
const shouterImg = img(SHOUTER_IMG);
const shipImg = img(SHIP_IMG);
const seatsImg = img(SEATS_IMG);
const benchesImg = img(BENCHES_IMG);
const plankImg = img(PLANK_IMG);
const ringImg = img(RING_IMG);
const racersImg = img(RACERS_IMG);
const thingsImg = img(THINGS_IMG);
const toriiImg = img(TORII_IMG);
const ropeImg = img(ROPE_IMG);
const boardImg = img(BOARD_IMG);
const lakeImg = img(LAKE_IMG);
const titleImg = img(TITLE_IMG);

const INK = '#1a1a24';

function loaded(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 1;
}

/** Frame `index` (each `w` x `h` world px) of a strip, with its top left corner at (x, y). */
function frameAt(
  image: HTMLImageElement,
  index: number,
  w: number,
  h: number,
  x: number,
  y: number,
): void {
  if (!loaded(image)) return;
  ctx.drawImage(
    image,
    index * w * SCALE,
    0,
    w * SCALE,
    h * SCALE,
    Math.round(x * SCALE) / SCALE,
    Math.round(y * SCALE) / SCALE,
    w,
    h,
  );
}

/** A whole image drawn at w x h world px, top left at (x, y). */
function picture(image: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  if (loaded(image)) ctx.drawImage(image, x, y, w, h);
}

/** Which frame of the people (and sitters) strips shows this person. */
function personFrame(hat: string, camera: boolean, who: Who): number {
  if (who === 'rabbi') return 16;
  if (who === 'bomber') return 17;
  const hatIndex = Math.max(0, (HATS as readonly string[]).indexOf(hat));
  return (camera ? 8 : 0) + hatIndex;
}

/** One standing passenger, feet at (x, y). */
function drawPerson(
  x: number,
  y: number,
  hat: string,
  camera: boolean,
  bob: number,
  who: Who = 'tourist',
): void {
  frameAt(
    peopleImg,
    personFrame(hat, camera, who),
    PERSON_W,
    PERSON_H,
    x - PERSON_W / 2,
    y - PERSON_H + bob,
  );
}

function drawParty(party: Party, at: Point, bob: number): void {
  for (let i = 0; i < party.size; i++)
    drawPerson(
      at.x + (i - (party.size - 1) / 2) * MEMBER_GAP,
      at.y,
      party.hat,
      party.camera && i === 0,
      i % 2 === 0 ? bob : 0,
      party.who,
    );
}

function drawDeck(): void {
  picture(shipImg, SHIP_LEFT, SHIP_TOP, SHIP_W, SHIP_H);
  const plan = itemAt(DECKS, game.voyage);
  for (let r = 0; r < plan.length; r++) {
    const rowPlan = itemAt(plan, r);
    const left = 80 - (rowPlan.length * SEAT_W) / 2;
    const y = rowY(r, plan.length);
    for (let c = 0; c < rowPlan.length; c++) {
      const x = left + c * SEAT_W + SEAT_W / 2;
      const seat = itemAt(game.rows, r)[c];
      if (!seat) {
        frameAt(seatsImg, 2, 11, 11, x - 5.5, y - 5.5); // a mast
        continue;
      }
      if (seat.hat !== null) {
        // they drop into the seat with a little bounce
        const sat = (game.clock - seat.landed) / 0.22;
        const drop = reduceMotion || sat >= 1 ? 0 : -2.5 * (1 - easeOutBack(sat));
        frameAt(
          sittersImg,
          personFrame(seat.hat, seat.camera, seat.who),
          13,
          13,
          x - 6.5,
          y - 7 + drop,
        );
        continue;
      }
      frameAt(seatsImg, seat.taken ? 1 : 0, 12, SEAT_TILE_H, x - 6, y - SEAT_TILE_H / 2);
      if (seat.rail) paintRect('#5ad1ff', c === 0 ? x - 6 : x + 4, y - 5, 2, 2);
    }
  }
}

function drawPier(): void {
  // the gangplank from the stern down to the pier
  frameAt(plankImg, 0, 12, 14, 74, SHIP_BOTTOM - 4);
  for (let i = 0; i < BENCHES.length; i++) {
    const at = itemAt(BENCHES, i);
    frameAt(benchesImg, i < benchCount() ? 0 : 1, 24, 14, at.x - 12, at.y - 12);
  }
  frameAt(ringImg, 0, 12, 12, 140, 168);
  frameAt(shouterImg, 0, 16, 18, SHOUTER.x - 8, SHOUTER.y - 18);
}

function drawLoadHud(): void {
  const left = Math.max(0, game.loadTime - (game.mode === 'banner' ? 0 : game.elapsed));
  const urgent = left < 6 && game.mode === 'load';
  paintText(tr('HORN'), 4, 40, '#fff3dc', 5);
  const blink = urgent && Math.floor(game.clock * 4) % 2 === 0;
  paintText(String(Math.ceil(left)), 4, 48, blink ? '#ff5a5a' : '#ffd257', 10);
  paintText(tr('SEATS'), 4, 70, '#fff3dc', 5);
  const taken = game.rows.reduce((sum, row) => sum + row.filter((s) => s.taken).length, 0);
  paintText(`${String(taken)}/${String(game.seats)}`, 4, 78, '#8fd14f', 6);
  if (game.tiers.megaphone > 0) {
    paintText(tr('CALLS'), 4, 96, '#fff3dc', 5);
    paintText(String(game.callUps), 4, 104, '#9fd8ff', 6);
  }
  paintText(`V${String(game.voyage + 1)}`, 4, 124, '#ffb7a8', 6);
  if (game.combo >= 2 && game.comboWait > 0) {
    paintText(tr('COMBO'), 4, 138, '#fff3dc', 5);
    paintText(`x${String(game.combo)}`, 4, 146, '#ffd257', 8);
    const share = game.comboWait / itemAt(COMBO_WINDOW, game.tiers.band);
    paintRect(INK, 4, 156, 28, 3);
    paintRect('#ffd257', 5, 157, Math.round(26 * share), 1);
  }
  // the rivals at their own piers, filling up, then sailing off
  for (const [i, rival] of game.rivals.entries()) {
    const def = RIVALS[i] ?? RIVALS[0];
    const y = 40 + i * 44;
    const share = clamp((game.mode === 'banner' ? 0 : game.elapsed) / rival.fillTime, 0, 1);
    const lift = share >= 1 ? -Math.min(40, (game.elapsed - rival.fillTime) * 24) : 0;
    if (y + lift > 14) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(124, 14, 36, 200);
      ctx.clip();
      frameAt(racersImg, i + 1, 24, 44, 130, y - 8 + lift);
      ctx.restore();
    }
    paintRect(INK, 128, y + 30, 28, 4);
    paintRect(def.sail, 129, y + 31, Math.round(26 * share), 2);
  }
}

function drawLoad(): void {
  picture(boardImg, 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  drawDeck();
  drawPier();
  const bob = reduceMotion ? 0 : Math.floor(game.clock * 3) % 2;
  for (let i = 0; i < Math.min(game.queue.length, LINE.length); i++)
    drawParty(itemAt(game.queue, i), itemAt(LINE, i), 0);
  for (let i = 0; i < BENCHES.length; i++) {
    const waiting = game.bench[i];
    if (waiting) drawParty(waiting, itemAt(BENCHES, i), 0);
  }
  if (game.front) {
    const glow = game.lock > 0 ? '#ff5a5a' : '#ffd257';
    const half = (PERSON_W + (game.front.size - 1) * MEMBER_GAP) / 2 + 1;
    paintRect(INK, FRONT.x - half - 1, FRONT.y - 1, half * 2 + 2, 4);
    paintRect(glow, FRONT.x - half, FRONT.y, half * 2, 2);
    // a refused party shakes its heads; a new one steps up with a hop
    const shake =
      game.lock > 0 && !reduceMotion
        ? Math.sin(game.lock * 70) * 1.5 * Math.min(1, game.lock * 4)
        : 0;
    const arrived = game.clock - game.frontAt;
    const hop = reduceMotion || arrived > 0.2 ? 0 : -Math.sin((arrived / 0.2) * Math.PI) * 3;
    drawParty(game.front, { x: FRONT.x + shake, y: FRONT.y + hop }, bob);
  }
  for (const walker of game.walkers) {
    if (walker.age < 0) continue;
    const t = walker.age / WALK_TIME;
    // along the pier to the plank, up the plank, then across the deck to the seat
    let at: Point;
    if (t < 0.25)
      at = { x: lerp(walker.from.x, 80, t / 0.25), y: lerp(walker.from.y, PIER_Y + 4, t / 0.25) };
    else if (t < 0.55) at = { x: 80, y: lerp(PIER_Y + 4, SHIP_BOTTOM - 4, (t - 0.25) / 0.3) };
    else
      at = {
        x: lerp(80, walker.seat.x, (t - 0.55) / 0.45),
        y: lerp(SHIP_BOTTOM - 4, walker.seat.y + 5, (t - 0.55) / 0.45),
      };
    // a skip in their step
    const hop = reduceMotion ? 0 : -Math.abs(Math.sin(t * Math.PI * 4)) * 1.5;
    drawPerson(at.x, at.y + hop, walker.hat, walker.camera, 0, walker.who);
  }
  drawLoadHud();
  if (game.mode === 'banner') {
    // it slides in from the left and out to the right
    const slideIn = 1 - easeOutBack(game.modeTime / 0.4);
    const slideOut = clamp((game.modeTime - (BANNER_TIME - 0.25)) / 0.25, 0, 1);
    const shift = reduceMotion ? 0 : slideIn * -WORLD_WIDTH + slideOut * slideOut * WORLD_WIDTH;
    paintRect('#000a', shift, 84, WORLD_WIDTH, 34);
    paintText(
      tr('VOYAGE {n}/{of}', { n: game.voyage + 1, of: VOYAGES }),
      80 + shift * 1.15,
      90,
      '#ffd257',
      8,
      'center',
    );
    paintText(
      tr('{n} SEATS · {s}s', { n: game.seats, s: game.loadTime }),
      80 + shift * 1.3,
      104,
      '#fff3dc',
      5,
      'center',
    );
  }
}

/** The lake scrolls: its picture tiles top to bottom. */
function drawLake(scroll: number): void {
  // (it scrolls even with reduced motion: the shores are where you can and can't steer)
  const offset = scroll % WORLD_HEIGHT;
  picture(lakeImg, 0, offset - WORLD_HEIGHT, WORLD_WIDTH, WORLD_HEIGHT);
  picture(lakeImg, 0, offset, WORLD_WIDTH, WORLD_HEIGHT);
}

const THING_FRAMES: Record<ObstacleKind, number> = { rock: 0, buoy: 1, swan: 2, gust: 4 };

function drawObstacle(ob: Obstacle, y: number): void {
  if (ob.kind === 'gust' && ob.hit) return;
  const index = ob.kind === 'swan' && ob.drift > 0 ? 3 : THING_FRAMES[ob.kind];
  const bob = ob.kind === 'gust' && !reduceMotion ? Math.sin(game.clock * 6) : 0;
  frameAt(thingsImg, index, 24, 20, ob.x - 12, y - 10 + bob);
}

function drawRace(): void {
  // the lake moves by your own speed even in the finish, so the scroll is your distance
  drawLake(game.pos);
  // the finish: a rope of floats across the lake and a red gate standing in the water
  const finishY = SHIP_Y - (game.length - game.pos);
  if (finishY > -40 && finishY < WORLD_HEIGHT + 20) {
    if (loaded(ropeImg)) {
      const h = (ropeImg.naturalHeight / ropeImg.naturalWidth) * 40;
      const edges = waterAt(game.length);
      ctx.save();
      ctx.beginPath();
      ctx.rect(edges.left - 2, finishY - h, edges.right - edges.left + 4, h * 2);
      ctx.clip();
      for (let x = edges.left - 2; x < edges.right + 2; x += 40)
        ctx.drawImage(ropeImg, x, finishY - h / 2, 40, h);
      ctx.restore();
    }
    frameAt(toriiImg, 0, 32, 28, waterAt(game.length).left - 24, finishY - 30);
  }
  drawSpecks(true);
  for (const ob of game.obstacles) {
    const y = SHIP_Y - (ob.pos - game.pos);
    if (y > -20 && y < WORLD_HEIGHT + 20) drawObstacle(ob, y);
  }
  for (const [i, rival] of game.rivals.entries()) {
    const def = RIVALS[i] ?? RIVALS[0];
    const y = SHIP_Y - (rival.pos - game.pos);
    if (y > -24 && y < WORLD_HEIGHT + 24) drawRacer(i + 1, rival.x, y, rival.heel);
    else if (y <= -24) paintText('^', clamp(rival.x, 10, 150), 28, def.sail, 6, 'center');
    else paintText('v', clamp(rival.x, 10, 150), 228, def.sail, 6, 'center');
  }
  // just bumped: the ship blinks while it gets its speed back
  const hurt = game.mode === 'race' && game.bump < 0.85 && Math.floor(game.clock * 16) % 2 === 0;
  if (!hurt) drawRacer(0, game.x, SHIP_Y, game.heel);
  if (game.boost > 0 && !reduceMotion)
    for (let i = 0; i < 3; i++)
      paintRect(
        '#ffffffaa',
        game.x - 14 + i * 14,
        SHIP_Y - 26 - ((game.clock * 60 + i * 9) % 18),
        1,
        6,
      );
  // the first race of a game shows how to steer, until you do
  if (game.mode === 'race' && !game.steered && game.voyage === 0 && game.modeTime > 1) {
    const nudge = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 6) * 2);
    paintText('<', 80 - 40 - nudge, SHIP_Y + 30, '#fff3dc', 6, 'center');
    paintText('>', 80 + 40 + nudge, SHIP_Y + 30, '#fff3dc', 6, 'center');
    paintText(tr('DRAG TO STEER'), 80, SHIP_Y + 31, '#fff3dc', 4, 'center');
  }
  // progress strip
  paintRect(INK, 10, 20, 140, 5);
  paintRect('#1d5f8a', 11, 21, 138, 3);
  const mark = (pos: number, colour: string): void => {
    paintRect(colour, 11 + Math.round(clamp(pos / game.length, 0, 1) * 134), 20, 4, 5);
  };
  for (const [i, rival] of game.rivals.entries()) mark(rival.pos, (RIVALS[i] ?? RIVALS[0]).sail);
  mark(game.pos, '#ffd257');
  const ahead = game.rivals.filter((r) => r.pos > game.pos).length;
  paintText(
    tr(['1ST', '2ND', '3RD'][game.mode === 'finish' ? game.place - 1 : ahead] ?? ''),
    150,
    30,
    '#ffd257',
    6,
    'right',
  );
  if (game.streak >= 2)
    paintText(tr('STREAK x{n}', { n: game.streak }), 150, 38, '#9fd8ff', 4, 'right');
  if (game.mode === 'race' && game.modeTime < 2) {
    const grow = reduceMotion ? 1 : 0.4 + 0.6 * easeOutBack(game.modeTime / 0.35);
    paintText(
      tr(game.full ? 'FULL SAILS!' : 'SET SAIL!'),
      80,
      103 - 3 * grow,
      '#fff3dc',
      7 * grow,
      'center',
    );
  }
  // the captains, thrilled with a win or glum with anything less
  if (game.mode === 'finish' || game.mode === 'shop' || game.mode === 'over')
    frameAt(pairsImg, game.place === 1 ? 0 : 1, 40, 30, 60, 126);
}

/** One of the ships, its middle at (x, y), leaning `heel` radians into its turn. */
function drawRacer(index: number, x: number, y: number, heel: number): void {
  if (Math.abs(heel) < 0.02) {
    frameAt(racersImg, index, 24, 44, x - 12, y - 22);
    return;
  }
  if (!loaded(racersImg)) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heel);
  // turned, the 4x picture reads better smoothed than with jagged pixel steps
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(racersImg, index * 24 * SCALE, 0, 24 * SCALE, 44 * SCALE, -12, -22, 24, 44);
  ctx.restore();
}

/** Foam on the lake (`drifting`), or sparkles and confetti over everything. */
function drawSpecks(drifting: boolean): void {
  for (const bit of game.specks) {
    if (bit.drifts !== drifting) continue;
    ctx.globalAlpha = clamp((bit.life / bit.maxLife) * (drifting ? 0.8 : 1.6), 0, 1);
    paintRect(bit.colour, Math.round(bit.x * 2) / 2, Math.round(bit.y * 2) / 2, bit.size, bit.size);
  }
  ctx.globalAlpha = 1;
}

function drawRipples(): void {
  ctx.lineWidth = 0.75;
  for (const ring of game.ripples) {
    const t = ring.age / RIPPLE_TIME;
    ctx.globalAlpha = 1 - t;
    ctx.strokeStyle = ring.colour;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, 2 + (1 - (1 - t) * (1 - t)) * 8, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPops(): void {
  for (const floating of game.pops) {
    if (floating.life / floating.maxLife < 0.25 && Math.floor(floating.life * 20) % 2 === 0)
      continue;
    // each one pops in, a touch too big, then settles
    const age = floating.maxLife - floating.life;
    const grow = reduceMotion ? 1 : 0.5 + 0.5 * easeOutBack(age / 0.2);
    paintText(
      floating.text,
      floating.x,
      floating.y + (floating.size * (1 - grow)) / 2,
      floating.colour,
      floating.size * grow,
      'center',
    );
  }
}

function drawTitle(): void {
  paintRect('#1d5f8a', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  // the title bobs on the water
  const bob = reduceMotion ? 0 : Math.round(Math.sin(game.clock * 1.6) * 2 * SCALE) / SCALE;
  picture(titleImg, 0, 40 + bob, WORLD_WIDTH, WORLD_WIDTH);
}

function draw(): void {
  // a bump shakes the screen for a moment
  if (game.shake > 0 && !reduceMotion) {
    const k = game.shake / 0.25;
    const sx = Math.round(Math.sin(game.clock * 90) * 2 * k * SCALE) / SCALE;
    const sy = Math.round(Math.cos(game.clock * 77) * 1.5 * k * SCALE) / SCALE;
    paintRect('#1d5f8a', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    ctx.setTransform(SCALE, 0, 0, SCALE, sx * SCALE, sy * SCALE);
  }
  switch (game.mode) {
    case 'title':
      drawTitle();
      break;
    case 'banner':
    case 'load':
    case 'depart':
      drawLoad();
      break;
    case 'race':
    case 'finish':
    case 'shop':
    case 'over':
      drawRace();
      break;
  }
  drawSpecks(false);
  drawRipples();
  drawPops();
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
}

/* ---------- sound ---------- */

const sfx = {
  board: (): void => {
    beep(660, 0.06, 'square', 0.05);
    beep(880, 0.08, 'square', 0.05, 0, 0.06);
  },
  refuse: (): void => {
    beep(140, 0.18, 'sawtooth', 0.05);
  },
  split: (): void => {
    beep(440, 0.12, 'triangle', 0.05, -120);
  },
  shuffle: (): void => {
    beep(520, 0.05, 'triangle', 0.05);
    beep(390, 0.05, 'triangle', 0.05, 0, 0.05);
  },
  megaphone: (): void => {
    beep(300, 0.25, 'sawtooth', 0.04, 200);
  },
  bell: (): void => {
    beep(1320, 0.3, 'triangle', 0.05);
    beep(1320, 0.3, 'triangle', 0.05, 0, 0.35);
  },
  horn: (): void => {
    beep(110, 0.9, 'sawtooth', 0.06);
    beep(165, 0.9, 'sawtooth', 0.04);
  },
  gust: (): void => {
    beep(400, 0.3, 'sine', 0.06, 600);
  },
  tick: (left: number): void => {
    beep(left <= 2 ? 1046 : 784, 0.05, 'square', 0.035);
  },
  pass: (): void => {
    beep(660, 0.07, 'square', 0.045);
    beep(990, 0.12, 'square', 0.045, 0, 0.07);
  },
  bonk: (): void => {
    beep(90, 0.25, 'square', 0.07, -40);
  },
  combo: (level: number): void => {
    beep(523 * Math.pow(1.06, Math.min(12, level)), 0.08, 'square', 0.04);
  },
  match: (): void => {
    for (const [i, f] of [784, 988, 1175].entries()) beep(f, 0.12, 'triangle', 0.05, 0, i * 0.08);
  },
  buy: (): void => {
    beep(988, 0.07, 'square', 0.05);
    beep(1319, 0.12, 'square', 0.05, 0, 0.07);
  },
  win: (): void => {
    for (const [i, f] of [523, 659, 784, 1047].entries())
      beep(f, 0.18, 'square', 0.05, 0, i * 0.12);
  },
  finish: (): void => {
    beep(523, 0.2, 'triangle', 0.05);
    beep(392, 0.3, 'triangle', 0.05, 0, 0.2);
  },
};

/** A little sea shanty in D minor, 6/8. */
const NOTES = [293.7, 329.6, 349.2, 392, 440, 466.2, 523.3, 587.3];
const TUNE = [0, -1, 0, 2, 4, 2, 0, -1, 0, 4, 3, 1, 1, -1, 1, 3, 5, 3, 1, -1, 1, 4, 2, 0];
const STEP = 0.19;
let tuneStep = 0;
let tuneWait = 0;

function music(dt: number): void {
  tuneWait -= dt;
  if (tuneWait > 0) return;
  tuneWait += STEP;
  const note = itemAt(TUNE, tuneStep % TUNE.length);
  if (note >= 0) beep(itemAt(NOTES, note), 0.16, 'triangle', 0.025);
  if (tuneStep % 6 === 0) beep(tuneStep % 24 < 12 ? 73.4 : 87.3, 0.5, 'sine', 0.04);
  tuneStep++;
}

/* ---------- overlays and the HTML HUD ---------- */

/** The HUD score; `snap` skips the count-up. */
function showScore(snap = false): void {
  if (snap) game.shownScore = game.score;
  scoreElement.textContent = String(Math.floor(game.shownScore)).padStart(6, '0');
}

/** The HUD score jumps and flashes gold when coins come in. */
function bumpScore(): void {
  if (reduceMotion || typeof scoreElement.animate !== 'function') return;
  scoreElement.animate(
    [
      { transform: 'scale(1.2)', color: '#ffd257' },
      { transform: 'scale(1)', color: '#fff3dc' },
    ],
    { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1.2)' },
  );
}

function setText(id: string, text: string): void {
  byId(id).textContent = text;
}

function setHtml(id: string, html: string): void {
  byId(id).innerHTML = html;
}

onLevelPick(LEVELS, (level) => {
  game.level = level;
  startGame();
});
byId('levels').addEventListener('click', () => {
  setMode('title');
  overElement.hidden = true;
  titleElement.hidden = false;
});
byId('again').addEventListener('click', startGame);
byId('sail').addEventListener('click', sailOn);

showScore();
startLoop(update, draw);
