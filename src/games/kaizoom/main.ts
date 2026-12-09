// Kaizoom: Hakone's pirate ships on Lake Ashi. Board the passengers queued on the pier before the
// horn, parties side by side on one bench, then race the two rival ships across the lake. Five
// voyages, each with a bigger deck; coins buy upgrades at the dock shop in between.
// The numbers are data in data.ts; this module has, in order: geometry, state, the boarding rules,
// the race rules, input, drawing (which only reads the state), sound, and the HTML overlays.
// Built into one inline script by tools/build-games.mjs.
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, lerp, pixelPainter, prefersReducedMotion, textPainter } from '../engine/draw';
import { startLoop } from '../engine/loop';
import {
  BENCH_SEATS,
  BUMP_KEEP,
  CALL_UPS,
  COIN_BOW,
  COIN_EGG,
  COIN_FULL,
  COIN_MITZVAH,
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

/* ---------- the world ---------- */

/** The world is 160x240 pixels, drawn at 4x on the 640x960 canvas. */
const WORLD_WIDTH = 160;
const WORLD_HEIGHT = 240;
const SCALE = 4;

const SEAT_W = 13;
const SEAT_H = 12;
/** Rows of space above the first bench (the bow) and below the last (the stern). */
const BOW = 20;
const STERN = 8;
/** Top of the pier. */
const PIER_Y = 164;

interface Point {
  x: number;
  y: number;
}

/** Where each party waits: the front of the queue at the plank, then the line snaking back. */
const FRONT: Point = { x: 80, y: 180 };
const LINE: readonly Point[] = [
  { x: 80, y: 204 },
  { x: 102, y: 204 },
  { x: 124, y: 204 },
  { x: 146, y: 204 },
  { x: 146, y: 226 },
  { x: 124, y: 226 },
  { x: 102, y: 226 },
  { x: 80, y: 226 },
  { x: 58, y: 226 },
  { x: 36, y: 226 },
  { x: 14, y: 226 },
];
/** The waiting seats on the pier (the PIER BENCH upgrade unlocks the later ones). */
const BENCHES: readonly Point[] = [
  { x: 30, y: 180 },
  { x: 30, y: 204 },
  { x: 52, y: 204 },
];
/** How close a tap must be to a party or bench to touch it. */
const SLOT_REACH = 11;

/** In the race your ship sits at this screen y; the lake runs between the two shores. */
const SHIP_Y = 178;
const LAKE_LEFT = 28;
const LAKE_RIGHT = 132;
const STEER_SPEED = 85;
const BASE_SPEED = 74;
const BOOST = 1.45;
const GUST_TIME = 2;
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
 * Who's in the queue. Now and then a familiar face from the other games turns up: the rabbi from
 * Sumimasprint's mitzvah van (happiest sat next to somebody, and he hands out his card), or a Nara
 * deer from Shikattacku that wandered onto the pier (no ticket: bow and it goes).
 */
type Who = 'tourist' | 'rabbi' | 'deer';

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

interface Pop {
  x: number;
  y: number;
  text: string;
  colour: string;
  life: number;
  maxLife: number;
  size: number;
}

/**
 * On the lake: rocks (some with a snow monkey from Onsensei sitting on them), buoys, swan boats,
 * gusts of wind and, now and then, one of Hikarikyu's glowing eggs drifting by (a big boost).
 */
type ObstacleKind = 'rock' | 'monkey' | 'buoy' | 'swan' | 'gust' | 'egg';

interface Obstacle {
  kind: ObstacleKind;
  x: number;
  /** Distance along the lake. */
  pos: number;
  radius: number;
  /** Sideways speed (swan boats paddle back and forth). */
  drift: number;
  hit: boolean;
}

interface RivalShip {
  pos: number;
  speed: number;
  x: number;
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
  hatTurn: number;
  full: boolean;
  departWait: number;
  voyageCoins: number;
  // race
  rivals: RivalShip[];
  pos: number;
  x: number;
  steer: number | null;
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
  overDelay: number;
}

function freshTiers(): Record<UpgradeId, number> {
  return { plank: 0, bench: 0, megaphone: 0, sails: 0, hull: 0 };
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
  hatTurn: 0,
  full: false,
  departWait: 0,
  voyageCoins: 0,
  rivals: [],
  pos: 0,
  x: 80,
  steer: null,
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
  showScore();
}

/* ---------- the deck ---------- */

/** Top of the hull for a deck of `rows` benches, centred between the HUD and the pier. */
function shipTop(rows: number): number {
  const height = BOW + rows * SEAT_H + STERN;
  return Math.round(92 - height / 2);
}

function shipBottom(rows: number): number {
  return shipTop(rows) + BOW + rows * SEAT_H + STERN;
}

function buildDeck(voyage: number): Seat[][] {
  const plan = itemAt(DECKS, voyage);
  const top = shipTop(plan.length) + BOW;
  return plan.map((row, r) => {
    const left = 80 - (row.length * SEAT_W) / 2;
    const seats: Seat[] = [];
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== 'X') continue;
      seats[c] = {
        x: left + c * SEAT_W + SEAT_W / 2,
        y: top + r * SEAT_H + SEAT_H / 2,
        rail: c === 0 || c === row.length - 1,
        taken: false,
        hat: null,
        camera: false,
        who: 'tourist',
      };
    }
    return seats;
  });
}

/* ---------- the queue ---------- */

/** Chance a new party is the rabbi or a deer (never two of a kind waiting at once). */
const CAMEO_CHANCE = 0.035;

function waiting(who: Who): boolean {
  return [game.front, ...game.queue, ...game.bench].some((party) => party?.who === who);
}

function newParty(): Party {
  const cameo = Math.random();
  if (cameo < CAMEO_CHANCE && !waiting('rabbi'))
    return { size: 1, hat: '#1a1a24', camera: false, who: 'rabbi' };
  if (cameo > 1 - CAMEO_CHANCE && !waiting('deer'))
    return { size: 1, hat: '#a8743e', camera: false, who: 'deer' };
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
  game.pops = [];
  titleElement.hidden = true;
  overElement.hidden = true;
  shopElement.hidden = true;
  showScore();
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
  game.lock = 0;
  game.stepWait = 0;
  game.full = false;
  game.voyageCoins = 0;
  game.callUps = itemAt(CALL_UPS, game.tiers.megaphone);
  stepUp();
  const [fillA, fillB] = game.level.rivalFill;
  game.rivals = [fillA, fillB].map((share) => ({
    pos: 0,
    speed: game.level.rivalSpeed + game.voyage * 2.5,
    x: 0,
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
  if (party.who === 'deer') {
    const seat = row[c];
    game.lock = REFUSE_LOCK;
    if (seat) pop(seat.x, seat.y - 8, 'NO TICKET!', '#ff7a6a', 0.9, 4);
    pop(FRONT.x, FRONT.y - 16, 'TAP IT: BOW', '#ffd257', 1.2, 4);
    sfx.refuse();
    return;
  }
  const free = (i: number): boolean => {
    const seat = row[i];
    return seat !== undefined && !seat.taken;
  };
  // try starting at the tapped seat, then sliding left so the tapped seat stays covered
  for (let start = c; start > c - party.size; start--) {
    let fits = true;
    for (let i = start; i < start + party.size; i++) if (!free(i)) fits = false;
    if (!fits) continue;
    for (let i = 0; i < party.size; i++) {
      const seat = itemAt(row, start + i);
      seat.taken = true;
      const camera = party.camera && i === 0;
      let coins = COIN_SEAT + (party.size > 1 ? COIN_TOGETHER : 0);
      if (camera && seat.rail) coins += COIN_RAIL;
      if (party.who === 'rabbi') {
        const company = [row[start - 1], row[start + 1]].some((next) => next?.taken === true);
        if (company) {
          coins += COIN_MITZVAH;
          pop(seat.x, seat.y - 14, 'MITZVAH!', '#8fd14f', 1.2, 4);
        } else pop(seat.x, seat.y - 14, 'HAVE A CARD!', '#fff3dc', 1.2, 4);
      }
      game.walkers.push({
        seat,
        hat: party.hat,
        camera,
        who: party.who,
        from: { x: FRONT.x + (i - (party.size - 1) / 2) * 6, y: FRONT.y },
        age: -i * 0.12,
        coins,
      });
    }
    if (party.camera && !itemAt(row, start).rail)
      pop(itemAt(row, start).x, itemAt(row, start).y - 8, 'NO VIEW...', '#9fd8ff', 0.9, 4);
    game.front = null;
    game.stepWait = itemAt(STEP_TIME, game.tiers.plank);
    sfx.board();
    return;
  }
  game.lock = REFUSE_LOCK;
  const seat = row[c];
  if (seat) pop(seat.x, seat.y - 8, party.size > 1 ? 'NO ROOM!' : 'TAKEN!', '#ff7a6a', 0.8, 4);
  sfx.refuse();
}

/** Splits the front party into ones: they board apart, without the together coins. */
function splitFront(): void {
  const party = game.front;
  if (party?.who === 'deer') {
    bowToDeer();
    return;
  }
  if (!party || party.size < 2) return;
  const ones: Party[] = [];
  for (let i = 0; i < party.size; i++)
    ones.push({ size: 1, hat: party.hat, camera: party.camera && i === 0, who: party.who });
  game.front = itemAt(ones, 0);
  game.queue.unshift(...ones.slice(1));
  game.lock = SPLIT_LOCK;
  pop(FRONT.x, FRONT.y - 16, 'AWW...', '#ffb7a8', 1, 4);
  sfx.split();
}

/** The deer at the plank: you bow, it bows back and wanders off (Shikattacku rules). */
function bowToDeer(): void {
  game.front = null;
  game.stepWait = itemAt(STEP_TIME, game.tiers.plank) + 0.4;
  addCoins(COIN_BOW);
  pop(FRONT.x, FRONT.y - 16, 'BOW... +' + String(COIN_BOW), '#ffd257', 1.1, 4);
  sfx.bow();
}

function tapBench(index: number): void {
  if (index >= benchCount()) {
    pop(itemAt(BENCHES, index).x, itemAt(BENCHES, index).y - 12, 'LOCKED', '#9fb0bd', 0.7, 4);
    sfx.refuse();
    return;
  }
  const waiting = game.bench[index] ?? null;
  if (!waiting && !game.front) return;
  game.bench[index] = game.front;
  if (waiting) {
    game.front = waiting;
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
      game.tiers.megaphone > 0 ? 'NO CALLS' : 'NEED HORN',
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
  game.callUps--;
  topUpQueue();
  pop(FRONT.x, FRONT.y - 16, 'YOU! UP!', '#ffd257', 0.8, 4);
  sfx.megaphone();
}

function tapLoad(at: Point): void {
  if (game.lock > 0) return;
  for (let r = 0; r < game.rows.length; r++) {
    const row = itemAt(game.rows, r);
    for (let c = 0; c < row.length; c++) {
      const seat = row[c];
      if (!seat) continue;
      if (Math.abs(at.x - seat.x) <= SEAT_W / 2 && Math.abs(at.y - seat.y) <= SEAT_H / 2) {
        seatAt(r, c);
        return;
      }
    }
  }
  const near = (p: Point): boolean => Math.hypot(at.x - p.x, at.y - p.y) <= SLOT_REACH;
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

function updateLoad(dt: number): void {
  game.elapsed += dt;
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
      game.walkers.splice(i, 1);
      addCoins(walker.coins);
      pop(walker.seat.x, walker.seat.y - 6, `+${String(walker.coins)}`, '#ffd257', 0.7, 4);
    }
  }
  for (const [i, rival] of game.rivals.entries()) {
    const before = game.elapsed - dt;
    if (before < rival.fillTime && game.elapsed >= rival.fillTime)
      pop(i === 0 ? 20 : 140, 60, 'LEFT!', '#ff7a6a', 1.2, 4);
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
    pop(80, 70, 'ALL ABOARD!', '#8fd14f', 1.6, 7);
    pop(80, 82, `+${String(coins)}`, '#ffd257', 1.6, 5);
  } else {
    const empty = game.rows.reduce((sum, row) => sum + row.filter((s) => !s.taken).length, 0);
    pop(80, 70, 'HORN!', '#ff7a6a', 1.6, 7);
    pop(80, 82, `${String(empty)} EMPTY SEATS`, '#ffb7a8', 1.6, 4);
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
  game.boost = game.full ? FULL_START_BOOST : 0;
  game.bump = 1;
  game.current = Math.random() < 0.5 ? -1 : 1;
  game.currentWait = 5 + Math.random() * 4;
  game.place = 0;
  const left = Math.min(game.elapsed, game.loadTime);
  for (const [i, rival] of game.rivals.entries()) {
    // a head start (or a late start) for every second it left before (or after) you
    rival.pos = (left - Math.min(rival.fillTime, game.loadTime)) * rival.speed;
    rival.x = i === 0 ? 56 : 104;
    rival.finished = false;
  }
  const obstacles: Obstacle[] = [];
  const gap = game.level.obstacleGap;
  let nextGust = 300 + Math.random() * 120;
  for (let pos = 240; pos < game.length - 120; pos += gap * (0.7 + Math.random() * 0.6)) {
    const roll = Math.random();
    const kind: ObstacleKind =
      roll < 0.32 ? 'rock' : roll < 0.4 ? 'monkey' : roll < 0.72 ? 'buoy' : 'swan';
    obstacles.push({
      kind,
      x: LAKE_LEFT + 6 + Math.random() * (LAKE_RIGHT - LAKE_LEFT - 12),
      pos,
      radius: kind === 'buoy' ? 3 : 6,
      drift: kind === 'swan' ? (Math.random() < 0.5 ? -14 : 14) : 0,
      hit: false,
    });
    if (pos > nextGust) {
      obstacles.push({
        kind: Math.random() < 0.18 ? 'egg' : 'gust',
        x: LAKE_LEFT + 10 + Math.random() * (LAKE_RIGHT - LAKE_LEFT - 20),
        pos: pos + gap / 2,
        radius: 7,
        drift: 0,
        hit: false,
      });
      nextGust = pos + 240 + Math.random() * 160;
    }
  }
  game.obstacles = obstacles;
}

function yourSpeed(): number {
  return (
    BASE_SPEED * itemAt(SAIL_SPEED, game.tiers.sails) * (game.boost > 0 ? BOOST : 1) * game.bump
  );
}

function updateRace(dt: number): void {
  // steering: toward the finger, or with the arrow keys; the current pushes you sideways
  let target = game.steer;
  if (game.keyLeft !== game.keyRight) target = game.x + (game.keyLeft ? -40 : 40);
  if (target !== null) {
    const step = STEER_SPEED * dt;
    game.x += clamp(target - game.x, -step, step);
  }
  game.currentWait -= dt;
  if (game.currentWait <= 0) {
    game.current = -game.current;
    game.currentWait = 5 + Math.random() * 4;
  }
  game.x = clamp(game.x + game.current * game.level.current * dt, LAKE_LEFT + 6, LAKE_RIGHT - 6);
  game.boost = Math.max(0, game.boost - dt);
  game.bump = Math.min(1, game.bump + dt / BUMP_RECOVER);
  game.pos += yourSpeed() * dt;

  for (const ob of game.obstacles) {
    if (ob.drift !== 0) {
      ob.x += ob.drift * dt;
      if (ob.x < LAKE_LEFT + 6 || ob.x > LAKE_RIGHT - 6) ob.drift = -ob.drift;
    }
    if (ob.hit) continue;
    const dy = ob.pos - game.pos;
    if (Math.abs(ob.x - game.x) < ob.radius + 6 && dy > -12 && dy < 12 + ob.radius) {
      ob.hit = true;
      const y = SHIP_Y - dy;
      if (ob.kind === 'gust') {
        game.boost = GUST_TIME;
        pop(ob.x, y - 10, 'WHOOSH!', '#9fd8ff', 0.9, 5);
        sfx.gust();
      } else if (ob.kind === 'egg') {
        // one of Hikarikyu's glowing eggs, drifted all the way from Hama-rikyu
        game.boost = GUST_TIME * 1.6;
        addCoins(COIN_EGG);
        pop(ob.x, y - 10, 'GLOWING EGG!', '#c58bff', 1.2, 5);
        pop(ob.x, y - 2, `+${String(COIN_EGG)}`, '#ffd257', 1.2, 4);
        sfx.egg();
      } else {
        game.bump = Math.min(game.bump, itemAt(BUMP_KEEP, game.tiers.hull));
        game.boost = 0;
        const words = { swan: 'QUACK!', monkey: 'MONKEY BATH!', rock: 'BONK!', buoy: 'BONK!' };
        pop(ob.x, y - 10, words[ob.kind], '#ff7a6a', 0.9, 5);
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
    rival.x += Math.sin(game.clock * 0.7 + rival.speed) * 6 * dt;
    if (rival.pos >= game.length) rival.finished = true;
  }

  if (game.pos >= game.length) finishRace();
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
    ['1ST!', '2ND!', '3RD...'][game.place - 1] ?? '',
    game.place === 1 ? '#ffd257' : '#fff3dc',
    2,
    12,
  );
  pop(80, 110, `PRIZE +${String(game.prize)}`, '#ffd257', 2, 5);
  if (game.place === 1) sfx.win();
  else sfx.finish();
}

/* ---------- the shop and the end ---------- */

function openShop(): void {
  setMode('shop');
  const placeText = ['1ST PLACE', '2ND PLACE', '3RD PLACE'][game.place - 1] ?? '';
  setText(
    'shop-result',
    `VOYAGE ${String(game.voyage + 1)}: ${placeText}${game.full ? ' · FULL DECK' : ''} · +${String(game.voyageCoins)}`,
  );
  setText('shop-head', `DOCK SHOP`);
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
    if (next !== undefined) lines.push(`next: ${next}`);
    words.appendChild(name);
    for (const line of lines) {
      words.appendChild(document.createElement('br'));
      words.appendChild(document.createTextNode(line));
    }
    const buy = document.createElement('button');
    buy.type = 'button';
    buy.className = 'btn buy';
    if (cost === undefined) {
      buy.textContent = 'MAX';
      buy.disabled = true;
    } else {
      buy.textContent = `BUY ${String(cost)}`;
      buy.disabled = cost > game.wallet;
      buy.addEventListener('click', () => {
        if (cost > game.wallet) return;
        game.wallet -= cost;
        game.tiers[upgrade.id] = tier + 1;
        sfx.buy();
        renderShop();
      });
    }
    row.appendChild(words);
    row.appendChild(buy);
    list.appendChild(row);
  }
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
  setHtml('verdict', game.wins >= 3 ? 'LAKE<br>LEGEND' : 'LAST<br>VOYAGE');
  setText('final', String(game.score));
  setText('rank', rank());
  setText('wins', String(game.wins));
  setText('fulls', String(game.fulls));
  setText('best', String(game.best));
  setText('mode', levelLabel(game.level, base));
  showScore();
}

function rank(): string {
  if (game.wins === VOYAGES) return 'ADMIRAL OF ASHI';
  if (game.wins >= 3) return 'CAPTAIN';
  if (game.wins >= 1) return 'FIRST MATE';
  return game.fulls >= 3 ? 'BOSUN' : 'DECKHAND';
}

/* ---------- update ---------- */

function updateEffects(dt: number): void {
  for (let i = game.pops.length - 1; i >= 0; i--) {
    const floating = itemAt(game.pops, i);
    floating.life -= dt;
    floating.y -= 8 * dt;
    if (floating.life <= 0) game.pops.splice(i, 1);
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

let steerPointer: number | null = null;

stage.addEventListener('pointerdown', (event) => {
  const at = toWorld(event);
  if (game.mode === 'load') tapLoad(at);
  else if (game.mode === 'race') {
    steerPointer = event.pointerId;
    game.steer = at.x;
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
      /* the pointer is already gone */
    }
  }
});
stage.addEventListener('pointermove', (event) => {
  if (steerPointer !== event.pointerId || game.mode !== 'race') return;
  game.steer = toWorld(event).x;
});
const release = (event: PointerEvent): void => {
  if (steerPointer !== event.pointerId) return;
  steerPointer = null;
  game.steer = null;
};
stage.addEventListener('pointerup', release);
stage.addEventListener('pointercancel', release);

const toggleMute = muteButton(byId('mute'));

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'ArrowLeft') game.keyLeft = true;
  else if (key === 'ArrowRight') game.keyRight = true;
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
  if (event.key === 'ArrowLeft') game.keyLeft = false;
  else if (event.key === 'ArrowRight') game.keyRight = false;
});

/* ---------- drawing (reads the state, never changes it) ---------- */

const SKIN = '#f2c79a';
const INK = '#1a1a24';

/** A darker shade of a #rrggbb colour. */
function shade(colour: string, amount: number): string {
  const n = parseInt(colour.slice(1), 16);
  const f = (v: number): string =>
    Math.round(clamp(v * amount, 0, 255))
      .toString(16)
      .padStart(2, '0');
  return `#${f((n >> 16) & 255)}${f((n >> 8) & 255)}${f(n & 255)}`;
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
  const top = Math.round(y - 11 + bob);
  const left = Math.round(x - 2);
  if (who === 'deer') {
    drawDeer(x, y + bob);
    return;
  }
  if (who === 'rabbi') {
    // black hat with a wide brim, a full dark beard, black suit and white shirt
    paintRect(INK, left - 2, top - 1, 8, 12);
    paintRect('#2a2a34', left, top, 4, 2);
    paintRect(INK, left - 2, top + 2, 8, 1);
    paintRect(SKIN, left, top + 3, 4, 1);
    paintRect('#3a2a20', left, top + 4, 4, 2);
    paintRect('#22222c', left, top + 6, 4, 3);
    paintRect('#f4f4f4', left + 1, top + 6, 2, 1);
    paintRect('#22222c', left, top + 9, 4, 1);
    return;
  }
  paintRect(INK, left - 1, top - 1, 6, 12);
  paintRect(hat, left, top, 4, 2);
  paintRect(shade(hat, 0.7), left - 1, top + 2, 6, 1);
  paintRect(SKIN, left, top + 3, 4, 2);
  paintRect(shade(hat, 0.55), left, top + 5, 4, 3);
  paintRect('#2b3550', left, top + 8, 4, 2);
  if (camera) {
    paintRect(INK, left + 3, top + 5, 3, 3);
    paintRect('#9fd8ff', left + 4, top + 6, 1, 1);
  }
}

/** A seated passenger, seen from above, in the middle of a seat. */
function drawSitter(x: number, y: number, hat: string, camera: boolean, who: Who): void {
  const left = Math.round(x - 3);
  const top = Math.round(y - 3);
  if (who === 'rabbi') {
    paintRect('#22222c', left, top + 3, 6, 3);
    paintRect(INK, left - 1, top - 2, 8, 7);
    paintRect('#2a2a34', left, top - 1, 6, 5);
    paintRect('#4a4a58', left + 2, top, 2, 2);
    return;
  }
  paintRect(shade(hat, 0.55), left, top + 3, 6, 3);
  paintRect(INK, left, top - 1, 6, 5);
  paintRect(hat, left + 1, top, 4, 3);
  paintRect(shade(hat, 1.25), left + 1, top, 2, 1);
  if (camera) {
    paintRect(INK, left + 5, top + 2, 3, 2);
    paintRect('#9fd8ff', left + 6, top + 2, 1, 1);
  }
}

/** A Nara deer standing on the pier, feet at (x, y). */
function drawDeer(x: number, y: number): void {
  const left = Math.round(x - 5);
  const top = Math.round(y - 10);
  paintRect(INK, left - 1, top + 2, 12, 7);
  paintRect('#a8743e', left, top + 3, 10, 4);
  paintRect('#f4e6c8', left + 3, top + 4, 1, 1);
  paintRect('#f4e6c8', left + 6, top + 4, 1, 1);
  paintRect(INK, left + 7, top - 1, 5, 5);
  paintRect('#a8743e', left + 8, top, 3, 3);
  paintRect('#6a4428', left + 7, top - 2, 1, 2);
  paintRect('#6a4428', left + 11, top - 2, 1, 2);
  paintRect('#5a3a20', left + 1, top + 7, 1, 3);
  paintRect('#5a3a20', left + 8, top + 7, 1, 3);
}

function drawParty(party: Party, at: Point, bob: number): void {
  for (let i = 0; i < party.size; i++)
    drawPerson(
      at.x + (i - (party.size - 1) / 2) * 6,
      at.y + 6,
      party.hat,
      party.camera && i === 0,
      i % 2 === 0 ? bob : 0,
      party.who,
    );
}

function drawWater(scroll: number): void {
  paintRect('#2a78b8', 0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  const offset = reduceMotion ? 0 : scroll;
  for (let y = -12; y < WORLD_HEIGHT + 12; y += 12) {
    const row = Math.floor((y - offset) / 12);
    const yy = y + (((offset % 12) + 12) % 12);
    for (let x = (row * 23) % 40; x < WORLD_WIDTH; x += 40) paintRect('#4f9ad6', x, yy, 7, 1);
  }
}

/** The ship's hull seen from above, from `top` to `bottom`, `half` px each side of x = 80. */
function drawHull(top: number, bottom: number, half: number): void {
  const widthAt = (y: number): number => {
    const intoBow = (y - top) / BOW;
    if (intoBow < 1) return Math.max(1, Math.round(half * Math.sqrt(Math.max(0, intoBow))));
    const intoStern = (bottom - y) / 6;
    return intoStern < 1 ? Math.round(half * (0.82 + 0.18 * intoStern)) : half;
  };
  for (let y = top - 1; y <= bottom + 1; y++) {
    const w = widthAt(clamp(y, top, bottom)) + 2;
    paintRect(INK, 80 - w, y, w * 2, 1);
  }
  for (let y = top; y <= bottom; y++) {
    const w = widthAt(y);
    paintRect('#7a4421', 80 - w, y, w * 2, 1);
    if (w > 3) paintRect((y >> 1) % 3 === 0 ? '#a0663a' : '#b5784a', 80 - w + 2, y, w * 2 - 4, 1);
    if (w > 3) {
      paintRect('#e0b040', 80 - w + 1, y, 1, 1);
      paintRect('#e0b040', 80 + w - 2, y, 1, 1);
    }
  }
}

function drawFlag(x: number, y: number, wave: number): void {
  paintRect(INK, x, y, 1, 14);
  const flap = reduceMotion ? 0 : Math.round(Math.sin(wave) * 1);
  paintRect(INK, x + 1, y + flap, 10, 7);
  paintRect('#f4f4f4', x + 4, y + 2 + flap, 3, 2);
  paintRect('#f4f4f4', x + 5, y + 4 + flap, 1, 1);
}

function drawDeck(): void {
  const rows = game.rows.length;
  const top = shipTop(rows);
  const bottom = shipBottom(rows);
  const widest = Math.max(...itemAt(DECKS, game.voyage).map((r) => r.length));
  const half = Math.round((widest * SEAT_W) / 2) + 6;
  drawHull(top, bottom, half);
  // the captains at the helm, in the bow
  drawPerson(74, top + BOW - 2, '#222230', false, 0);
  drawPerson(86, top + BOW - 2, '#c89aa8', false, 0);
  drawFlag(79, top - 10, game.clock * 4);
  const plan = itemAt(DECKS, game.voyage);
  for (let r = 0; r < rows; r++) {
    const rowPlan = itemAt(plan, r);
    const left = 80 - (rowPlan.length * SEAT_W) / 2;
    const y = top + BOW + r * SEAT_H;
    for (let c = 0; c < rowPlan.length; c++) {
      const x = left + c * SEAT_W;
      const seat = itemAt(game.rows, r)[c];
      if (!seat) {
        // a mast
        paintRect(INK, x + 3, y + 2, 7, 7);
        paintRect('#5a3418', x + 4, y + 3, 5, 5);
        paintRect('#7a4a28', x + 5, y + 4, 2, 2);
        continue;
      }
      paintRect(INK, x + 1, y + 1, SEAT_W - 2, SEAT_H - 2);
      paintRect(
        seat.taken && seat.hat === null ? '#e8c890' : '#d9a868',
        x + 2,
        y + 2,
        SEAT_W - 4,
        SEAT_H - 4,
      );
      paintRect('#b5824a', x + 2, y + SEAT_H - 4, SEAT_W - 4, 2);
      if (seat.rail) paintRect('#5ad1ff', c === 0 ? x + 2 : x + SEAT_W - 4, y + 2, 2, 2);
      if (seat.hat !== null) drawSitter(seat.x, seat.y, seat.hat, seat.camera, seat.who);
    }
  }
}

function drawPier(): void {
  paintRect(INK, 0, PIER_Y - 1, WORLD_WIDTH, 1);
  for (let y = PIER_Y; y < WORLD_HEIGHT; y += 6) {
    paintRect(y % 12 === 4 ? '#9a6a40' : '#a87648', 0, y, WORLD_WIDTH, 5);
    paintRect('#6a4428', 0, y + 5, WORLD_WIDTH, 1);
  }
  // the plank up to the stern
  const bottom = shipBottom(game.rows.length);
  paintRect(INK, 73, bottom - 2, 14, PIER_Y - bottom + 6);
  paintRect('#c89a60', 74, bottom - 2, 12, PIER_Y - bottom + 6);
  for (let y = bottom; y < PIER_Y + 3; y += 3) paintRect('#9a6a40', 74, y, 12, 1);
  // queue posts and rope
  paintRect('#ffd257', 66, 214, 94, 1);
  // the benches
  for (let i = 0; i < BENCHES.length; i++) {
    const at = itemAt(BENCHES, i);
    const open = i < benchCount();
    paintRect(INK, at.x - 10, at.y + 2, 20, 6);
    paintRect(open ? '#5a8a3a' : '#4a4a52', at.x - 9, at.y + 3, 18, 4);
    if (!open) {
      paintRect('#ffd257', at.x - 2, at.y - 3, 4, 4);
      paintRect(INK, at.x - 1, at.y - 2, 2, 2);
    }
  }
}

function drawLoadHud(): void {
  const left = Math.max(0, game.loadTime - (game.mode === 'banner' ? 0 : game.elapsed));
  const urgent = left < 6 && game.mode === 'load';
  paintText('HORN', 4, 40, '#fff3dc', 5);
  const blink = urgent && Math.floor(game.clock * 4) % 2 === 0;
  paintText(String(Math.ceil(left)), 4, 48, blink ? '#ff5a5a' : '#ffd257', 10);
  paintText('SEATS', 4, 70, '#fff3dc', 5);
  const taken = game.rows.reduce((sum, row) => sum + row.filter((s) => s.taken).length, 0);
  paintText(`${String(taken)}/${String(game.seats)}`, 4, 78, '#8fd14f', 6);
  if (game.tiers.megaphone > 0) {
    paintText('CALLS', 4, 96, '#fff3dc', 5);
    paintText(String(game.callUps), 4, 104, '#9fd8ff', 6);
  }
  paintText(`V${String(game.voyage + 1)}`, 4, 124, '#ffb7a8', 6);
  // the rivals at their own piers, filling up
  for (const [i, rival] of game.rivals.entries()) {
    const def = RIVALS[i] ?? RIVALS[0];
    const y = 40 + i * 40;
    const share = clamp((game.mode === 'banner' ? 0 : game.elapsed) / rival.fillTime, 0, 1);
    drawMiniShip(
      146,
      y + 12,
      def.hull,
      def.sail,
      share >= 1 ? -Math.min(30, (game.elapsed - rival.fillTime) * 20) : 0,
    );
    paintRect(INK, 128, y + 26, 28, 4);
    paintRect(def.sail, 129, y + 27, Math.round(26 * share), 2);
  }
}

/** A small ship seen from above, centred at (x, y), sailing up. */
function drawMiniShip(x: number, y: number, hull: string, sail: string, lift: number): void {
  const yy = Math.round(y + lift);
  paintRect(INK, x - 5, yy - 9, 10, 19);
  paintRect(hull, x - 4, yy - 7, 8, 16);
  paintRect(hull, x - 2, yy - 9, 4, 2);
  paintRect(sail, x - 6, yy - 3, 12, 3);
  paintRect(shade(sail, 0.7), x - 6, yy, 12, 1);
}

function drawLoad(): void {
  drawWater(game.clock * 6);
  // Fuji peeking over the far shore
  for (let i = 0; i < 18; i++)
    paintRect(i < 5 ? '#f4f4f4' : '#6a7fa8', 132 - i * 1.5, 18 + i, 3 + i * 3, 1);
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
    paintRect(glow, FRONT.x - 12, FRONT.y + 8, 24, 2);
    drawParty(game.front, FRONT, bob);
  }
  const bottom = shipBottom(game.rows.length);
  for (const walker of game.walkers) {
    if (walker.age < 0) continue;
    const t = walker.age / WALK_TIME;
    // along the pier to the plank, up the plank, then across the deck to the seat
    let at: Point;
    if (t < 0.25)
      at = { x: lerp(walker.from.x, 80, t / 0.25), y: lerp(walker.from.y + 6, PIER_Y, t / 0.25) };
    else if (t < 0.55) at = { x: 80, y: lerp(PIER_Y, bottom, (t - 0.25) / 0.3) };
    else
      at = {
        x: lerp(80, walker.seat.x, (t - 0.55) / 0.45),
        y: lerp(bottom, walker.seat.y + 4, (t - 0.55) / 0.45),
      };
    drawPerson(at.x, at.y, walker.hat, walker.camera, 0, walker.who);
  }
  drawLoadHud();
  if (game.mode === 'banner') {
    paintRect('#000a', 0, 84, WORLD_WIDTH, 34);
    paintText(
      `VOYAGE ${String(game.voyage + 1)}/${String(VOYAGES)}`,
      80,
      90,
      '#ffd257',
      8,
      'center',
    );
    paintText(
      `${String(game.seats)} SEATS · ${String(game.loadTime)}s`,
      80,
      104,
      '#fff3dc',
      5,
      'center',
    );
  }
}

function drawShore(scroll: number): void {
  for (const side of [0, 1]) {
    const x0 = side === 0 ? 0 : LAKE_RIGHT + 4;
    const edge = side === 0 ? LAKE_LEFT - 4 : LAKE_RIGHT + 4;
    paintRect('#3f7a3a', x0, 0, LAKE_LEFT - 4, WORLD_HEIGHT);
    paintRect('#d8c48a', side === 0 ? edge - 2 : edge, 0, 2, WORLD_HEIGHT);
    for (let k = -1; k < 12; k++) {
      const pos = Math.floor(scroll / 26) + k;
      const y = SHIP_Y - (pos * 26 - scroll);
      const jitter = ((pos * 7919 + side * 31) % 9) - 4;
      const tx = (side === 0 ? 10 : 150) + jitter;
      paintRect(INK, tx - 6, y - 6, 12, 12);
      paintRect('#2c5e2a', tx - 5, y - 5, 10, 10);
      paintRect('#4f9a44', tx - 4, y - 5, 5, 4);
    }
  }
}

function drawObstacle(ob: Obstacle, y: number): void {
  const x = Math.round(ob.x);
  const yy = Math.round(y);
  switch (ob.kind) {
    case 'rock':
      paintRect(INK, x - 7, yy - 5, 14, 11);
      paintRect('#7a7a86', x - 6, yy - 4, 12, 9);
      paintRect('#a0a0ae', x - 4, yy - 4, 5, 3);
      paintRect('#cfe8ff', x - 8, yy + 5, 16, 1);
      break;
    case 'buoy':
      paintRect(INK, x - 4, yy - 4, 8, 8);
      paintRect('#ff5a5a', x - 3, yy - 3, 6, 6);
      paintRect('#f4f4f4', x - 3, yy - 1, 6, 2);
      break;
    case 'swan':
      paintRect(INK, x - 7, yy - 6, 14, 12);
      paintRect('#f4f4f4', x - 6, yy - 3, 12, 8);
      paintRect('#f4f4f4', x + (ob.drift > 0 ? 2 : -4), yy - 7, 2, 6);
      paintRect('#ff9a4a', x + (ob.drift > 0 ? 4 : -6), yy - 7, 2, 1);
      paintRect('#5ad1ff', x - 3, yy - 1, 6, 3);
      break;
    case 'monkey':
      // an Onsensei snow monkey, out for a swim
      paintRect(INK, x - 7, yy - 3, 14, 9);
      paintRect('#7a7a86', x - 6, yy - 2, 12, 7);
      paintRect('#cfe8ff', x - 8, yy + 5, 16, 1);
      paintRect(INK, x - 4, yy - 10, 8, 9);
      paintRect('#b0a090', x - 3, yy - 9, 6, 7);
      paintRect('#e88a8a', x - 2, yy - 8, 4, 3);
      paintRect(INK, x - 1, yy - 7, 1, 1);
      paintRect(INK, x + 1, yy - 7, 1, 1);
      paintRect('#f4f4f4', x - 3, yy - 11, 6, 2);
      break;
    case 'egg': {
      if (ob.hit) return;
      const glow = reduceMotion ? 0 : Math.floor(game.clock * 3) % 2;
      paintRect('#c58bff44', x - 9, yy - 11, 18, 22);
      paintRect(INK, x - 5, yy - 8, 10, 16);
      paintRect(INK, x - 6, yy - 5, 12, 11);
      paintRect(glow === 0 ? '#e8d4ff' : '#ffe0f0', x - 4, yy - 7, 8, 14);
      paintRect(glow === 0 ? '#e8d4ff' : '#ffe0f0', x - 5, yy - 4, 10, 9);
      paintRect('#ffffff', x - 2, yy - 5, 2, 3);
      paintRect('#ffb7c9', x - 4, yy + 4, 8, 2);
      break;
    }
    case 'gust': {
      if (ob.hit) return;
      const spin = reduceMotion ? 0 : Math.floor(game.clock * 6) % 4;
      paintRect('#ffffff88', x - 7, yy - 1, 14, 2);
      paintRect('#ffffffcc', x - 5 + spin, yy - 4, 8, 1);
      paintRect('#ffffffcc', x - 3 - spin, yy + 3, 8, 1);
      paintRect('#9fd8ff', x - 1, yy - 1, 2, 2);
      break;
    }
  }
}

/** A racing ship seen from above, centred at (x, y). */
function drawRacer(x: number, y: number, hull: string, sail: string, crew: boolean): void {
  const left = Math.round(x);
  const top = Math.round(y);
  paintRect(INK, left - 8, top - 14, 16, 28);
  paintRect(hull, left - 7, top - 10, 14, 23);
  paintRect(hull, left - 5, top - 13, 10, 3);
  paintRect(hull, left - 2, top - 15, 4, 2);
  paintRect('#e0b040', left - 7, top - 10, 1, 23);
  paintRect('#e0b040', left + 6, top - 10, 1, 23);
  if (crew)
    for (let i = 0; i < 6; i++)
      paintRect(
        itemAt(HATS, (i * 3 + game.voyage) % HATS.length),
        left - 5 + (i % 3) * 4,
        top + 4 + Math.floor(i / 3) * 4,
        2,
        2,
      );
  paintRect(INK, left - 11, top - 5, 22, 6);
  paintRect(sail, left - 10, top - 4, 20, 4);
  paintRect(INK, left - 1, top - 4, 2, 2);
  if (!reduceMotion) {
    const wake = Math.floor(game.clock * 8) % 3;
    paintRect('#cfe8ff', left - 4 - wake, top + 15, 2, 2);
    paintRect('#cfe8ff', left + 2 + wake, top + 15, 2, 2);
  }
}

function drawRace(): void {
  drawWater(game.pos);
  drawShore(game.pos);
  // the finish: a line of buoys and a red gate standing in the water by the left shore
  const finishY = SHIP_Y - (game.length - game.pos);
  if (finishY > -40 && finishY < WORLD_HEIGHT + 20) {
    for (let x = LAKE_LEFT; x < LAKE_RIGHT; x += 8)
      paintRect(x % 16 === LAKE_LEFT % 16 ? '#f4f4f4' : INK, x, finishY, 8, 2);
    paintRect(INK, 3, finishY - 24, 22, 4);
    paintRect('#e23b2e', 4, finishY - 23, 20, 2);
    paintRect('#e23b2e', 6, finishY - 18, 16, 2);
    paintRect('#e23b2e', 8, finishY - 20, 2, 22);
    paintRect('#e23b2e', 18, finishY - 20, 2, 22);
  }
  for (const ob of game.obstacles) {
    const y = SHIP_Y - (ob.pos - game.pos);
    if (y > -20 && y < WORLD_HEIGHT + 20) drawObstacle(ob, y);
  }
  for (const [i, rival] of game.rivals.entries()) {
    const def = RIVALS[i] ?? RIVALS[0];
    const y = SHIP_Y - (rival.pos - game.pos);
    if (y > -20 && y < WORLD_HEIGHT + 20) drawRacer(rival.x, y, def.hull, def.sail, false);
    else if (y <= -20) paintText('^', clamp(rival.x, 10, 150), 28, def.sail, 6, 'center');
    else paintText('v', clamp(rival.x, 10, 150), 228, def.sail, 6, 'center');
  }
  drawRacer(game.x, SHIP_Y, '#7a4421', game.boost > 0 ? '#fff6c8' : '#f4f4f4', true);
  if (game.boost > 0 && !reduceMotion)
    for (let i = 0; i < 3; i++)
      paintRect(
        '#ffffffaa',
        game.x - 14 + i * 12,
        SHIP_Y - 24 - ((game.clock * 60 + i * 9) % 18),
        1,
        6,
      );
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
    ['1ST', '2ND', '3RD'][game.mode === 'finish' ? game.place - 1 : ahead] ?? '',
    150,
    30,
    '#ffd257',
    6,
    'right',
  );
  if (game.mode === 'race' && game.modeTime < 2)
    paintText(game.full ? 'FULL SAILS!' : 'SET SAIL!', 80, 100, '#fff3dc', 7, 'center');
}

function drawPops(): void {
  for (const floating of game.pops) {
    if (floating.life / floating.maxLife < 0.25 && Math.floor(floating.life * 20) % 2 === 0)
      continue;
    paintText(floating.text, floating.x, floating.y, floating.colour, floating.size, 'center');
  }
}

function drawTitle(): void {
  drawWater(game.clock * 6);
  drawRacer(80 + Math.sin(game.clock) * 20, 150, '#7a4421', '#f4f4f4', true);
}

function draw(): void {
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
  drawPops();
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
  bow: (): void => {
    beep(392, 0.15, 'triangle', 0.05, -80);
    beep(294, 0.25, 'triangle', 0.05, 0, 0.18);
  },
  egg: (): void => {
    for (const [i, f] of [659, 880, 1109, 1319].entries()) beep(f, 0.3, 'sine', 0.04, 0, i * 0.07);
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
  bonk: (): void => {
    beep(90, 0.25, 'square', 0.07, -40);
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

function showScore(): void {
  scoreElement.textContent = String(Math.floor(game.score)).padStart(6, '0');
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
