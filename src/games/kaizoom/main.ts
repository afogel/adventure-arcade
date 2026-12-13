// Kaizoom: Hakone's pirate ships on Lake Ashi. Board the passengers queued on the pier before the
// horn, parties side by side on one bench, then race the two rival ships across the lake. Five
// voyages, each with a bigger deck; coins buy upgrades at the dock shop in between.
// The numbers are data in data.ts and the geometry in world.ts; the state is in state.ts, the
// drawing (which only reads the state) in render.ts, the sounds in sfx.ts. This module has, in
// order: the boarding rules, the race rules, the shop, update, input, and the HTML overlays.
// Built into one inline script by tools/build-games.mjs.
import { reportProgress, reportScore, onLevelPick, levelLabel } from '../engine/arcade';
import { unlockAudio, muteButton } from '../engine/audio';
import { clamp } from '../engine/draw';
import { byId, itemAt } from '../engine/dom';
import { worldPoint } from '../engine/input';
import type { Point } from '../engine/input';
import { startLoop } from '../engine/loop';
import {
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
  SAIL_SPEED,
  STEP_TIME,
  UPGRADES,
  VOYAGES,
  raceLength,
} from './data';
import { t as tr } from './i18n';
import {
  BANNER_TIME,
  BASE_SPEED,
  BENCHES,
  BOOST,
  BUMP_KNOCK,
  BUMP_RECOVER,
  COAST_GRIP,
  DECK_BOTTOM,
  DECK_TOP,
  DEPART_TIME,
  DODGE,
  DRAG_GAIN,
  FINISH_TIME,
  FRONT,
  FULL_START_BOOST,
  HEEL_MAX,
  KEY_GRIP,
  KEY_SPEED,
  LINE,
  MAX_SCORE,
  MEMBER_GAP,
  REFUSE_LOCK,
  RIPPLE_TIME,
  SEAT_W,
  SHIP_Y,
  SHORE_MARGIN,
  SLOT_REACH,
  SPLIT_LOCK,
  STEER_SMOOTH,
  STEER_SPEED,
  TAP_SLOP,
  TAP_TIME,
  WALK_TIME,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  rowY,
} from './world';
import { canvas, reduceMotion, stage } from './screen';
import { benchCount, best, freshTiers, game } from './state';
import type { Mode, Obstacle, ObstacleKind, Party, Seat, Who } from './state';
import { burst, buzz, fxRandom, pop, speck } from './effects';
import { approach, smoothDamp } from './ease';
import { onWater, waterAt } from './lake';
import { draw } from './render';
import { music, sfx } from './sfx';

/* ---------- the page ---------- */

const scoreElement = byId('score');
const titleElement = byId('title');
const shopElement = byId('shop');
const overElement = byId('over');

function addCoins(coins: number): void {
  game.wallet += coins;
  game.earned += coins;
  game.voyageCoins += coins;
  game.score = Math.min(MAX_SCORE, game.earned);
  if (coins > 0) bumpScore();
}

/* ---------- the deck ---------- */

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
        reportProgress(game.voyage + 1, VOYAGES); // for the backoffice analytics
        if (game.voyage + 1 >= VOYAGES) endGame();
        else openShop();
      }
      break;
  }
}

/* ---------- input ---------- */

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
  const at = worldPoint(canvas, event, WORLD_WIDTH, WORLD_HEIGHT);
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
  const shift = worldPoint(canvas, event, WORLD_WIDTH, WORLD_HEIGHT).x - steerDrag.fingerX;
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
