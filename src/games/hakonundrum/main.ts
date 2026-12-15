// hakonundrum: game code. Built into one inline script by tools/build-games.mjs.
//
// A seating puzzle in a shinkansen car at Tokyo Station. For each train a platform of passengers
// waits; you seat them before the departure chime. Some of them have secret wishes (see rules.ts)
// and show it on their faces. Nobody explains the rules: you work them out, and every rule you
// depart with kept goes in the Conductor's Log. The file runs top to bottom as: config, state,
// trains, input, per-frame animation, drawing, menus. (In the code a train is still a `voyage`,
// the car the `ship` and the platform the `pier`, from the game's first setting on Lake Ashi.)
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { img, pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { buttonById, byId, canvasById, context2d, need } from '../engine/dom';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { reportProgress, reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t as tr } from './i18n';
import { PEOPLE_IMG, GUESTS_IMG, HATS_IMG, HAT_ANCHORS } from './assets.js';
import {
  SEATS,
  RULES,
  GUEST_RULES,
  judgeAll,
  seatCol,
  seatRow,
  seatMap,
  solve,
  type Hat,
  type Kind,
  type Mood,
  type Passenger,
  type Rule,
} from './rules';

/* ---------- config ---------- */

const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;
const VOYAGES = 6;

interface Level extends ArcadeLevel {
  /** Secret rules in play by the end of the run (one more each voyage until this many). */
  rules: number;
  /** Passengers on the first and on the last voyage. */
  fewest: number;
  most: number;
  /** Seconds before the train leaves. */
  clock: number;
}

// difficulty levels: more secret rules, more passengers, less time, and a bigger multiplier
const LEVELS: readonly [Level, Level, Level] = [
  { n: tr('TRAINEE'), m: 1, rules: 3, fewest: 6, most: 9, clock: 90 },
  { n: tr('CONDUCTOR'), m: 1.5, rules: 4, fewest: 8, most: 11, clock: 80 },
  { n: tr('STATIONMASTER'), m: 2, rules: 5, fewest: 9, most: 12, clock: 70 },
];

// points
const PER_SMILE = 100,
  ALL_SMILING = 500,
  PER_SECOND_LEFT = 10,
  PER_LOG = 300;

// the car, in world pixels: seat columns (aisle between 1 and 2) and rows (row 0 is the front,
// by the door to the driver's end)
const SEAT_X = [30, 51, 89, 110],
  SEAT_Y = [44, 70, 96, 122],
  SEAT_W = 20,
  SEAT_H = 24;
// the car body: its walls, the tip of its nose, where the cabin starts and where it ends
const CAR_LEFT = 22,
  CAR_RIGHT = 138,
  NOSE_TIP = 12,
  CABIN_TOP = 38,
  CAR_END = 151;
// the platform: two rows of up to seven waiting passengers
const PIER_TOP = 157,
  PIER_ROWS = [160, 182],
  PIER_PER_ROW = 7,
  PIER_X0 = 14,
  PIER_DX = 22;
// sprite sizes in world px (the sheets hold them at 4x)
const PERSON_W = 18,
  PERSON_H = 20,
  HAT_W = 14,
  HAT_H = 10;
const KIND_FRAME: Record<Kind, [HTMLImageElement, number]> = {
  tourist: [img(PEOPLE_IMG), 0],
  local: [img(PEOPLE_IMG), 1],
  kid: [img(PEOPLE_IMG), 2],
  granny: [img(PEOPLE_IMG), 3],
  him: [img(GUESTS_IMG), 0],
  her: [img(GUESTS_IMG), 1],
  rabbi: [img(GUESTS_IMG), 2],
  hiro: [img(GUESTS_IMG), 3],
};
const hatsImage = img(HATS_IMG);
const HAT_COLUMN: Record<Exclude<Hat, 'none'>, number> = { red: 0, blue: 1, yellow: 2 };
// rules a run can open with: about where you sit, so the first train is about seats, not neighbours
const OPENERS = ['tourist-rail', 'kid-bow', 'granny-wind', 'local-stern', 'yellow-aisle'];

/** Guest stars from the other games, one per voyage from the third on (see startGame). */
type GuestStar = keyof typeof GUEST_RULES;
const GUEST_INTRO: Record<GuestStar, string> = {
  couple: tr('ARIEL & ARIELLE ARE ON BOARD!'),
  rabbi: tr('THE MITZVAH VAN RABBI IS ON BOARD!'),
  hiro: tr('HIRO FROM GOLDEN GAI IS ON BOARD!'),
};
const GUEST_HELLO: Record<GuestStar, readonly string[]> = {
  couple: [tr('OUR FIRST TIME IN JAPAN!'), tr('SUMIMASEN!')],
  rabbi: [tr('SHALOM! WHERE DO I SIT?'), tr('HAPPY CHANUKAH!')],
  hiro: [tr('IRASSHAI!'), tr('NIGHT OFF FROM THE BAR.')],
};

type Phase = 'title' | 'arrive' | 'board' | 'sail' | 'tally' | 'over';
type Face = 'happy' | 'grumpy' | 'wait';

interface Rider extends Passenger {
  /** A baseball cap instead of a bucket hat (just the look: only the colour matters). */
  cap: boolean;
}

interface Tally {
  smiles: number;
  aboard: number;
  total: number;
  perfect: boolean;
  secondsLeft: number;
  logged: Rule[];
  points: number;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

/* ---------- canvas, DOM and drawing helpers ---------- */

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x
const scoreLabel = byId('score'),
  clockLabel = byId('clock'),
  titleOverlay = byId('title'),
  overOverlay = byId('over'),
  logOverlay = byId('log'),
  pad = byId('pad'),
  sailButton = buttonById('sail'),
  logButton = buttonById('logbtn');
const reduceMotion = prefersReducedMotion();
const paint = pixelPainter(ctx);
const drawText = textPainter(ctx);
const bestStore = bestScore('hakonundrum.best');

function pickRandom<T>(options: readonly T[]): T {
  return need(options[Math.floor(Math.random() * options.length)], 'random pick');
}
function shuffled<T>(items: readonly T[]): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [need(out[j], 'shuffle'), need(out[i], 'shuffle')];
  }
  return out;
}

/* ---------- state ---------- */

let level: Level = LEVELS[0];
let phase: Phase = 'title';
let voyage = 0;
let runRules: Rule[] = []; // every secret rule this run, in the order they come aboard
let active: Rule[] = []; // the ones in play this voyage
let logged = new Set<string>(); // ids of the rules in the Captain's Log
let guestPlan: (GuestStar | null)[] = []; // the guest star on each voyage (index = voyage)
let guest: GuestStar | null = null; // this voyage's
let guestsMet: GuestStar[] = [];
let load: Rider[] = []; // this voyage's passengers
let seating: number[] = []; // seat of each passenger, -1 on the pier
let pier: number[] = []; // who waits on the pier, in order
let moods: Mood[] = [];
let pos: { x: number; y: number }[] = []; // where each passenger is drawn (eases toward its place)
let clockLeft = 0;
let phaseTime = 0; // seconds since the phase began
let clock = 0; // seconds since the page loaded, for animation
let shipDy = 0; // the ship's offset while it arrives and sails off
let score = 0;
let bestSoFar = bestStore.read();
let tally: Tally | null = null;
let logOpen = false;
let overTimer = 0;
let introTimer = 0; // the voyage's opening line on the ribbon
let selected = -1; // tapped passenger waiting for a seat to be tapped
let bubble: { who: number; text: string; angry: boolean; life: number } | null = null;
let grumbleTurn = 0; // which broken rule the next tap on a grumpy passenger talks about
let popups: Popup[] = [];
let sparks: Spark[] = [];
// the run's record, for the end screen
let smilesTotal = 0,
  ridersTotal = 0,
  perfectVoyages = 0;
// a press on a passenger: dragging once it moves a few pixels, a tap if it doesn't
let held: {
  who: number;
  x: number;
  y: number;
  downX: number;
  downY: number;
  dragging: boolean;
} | null = null;

/* ---------- voyages ---------- */

function newRider(): Rider {
  const kinds: readonly Kind[] = ['tourist', 'local', 'kid', 'granny'];
  const hatRoll = Math.random();
  const hat: Hat =
    hatRoll < 0.28 ? 'red' : hatRoll < 0.56 ? 'blue' : hatRoll < 0.8 ? 'yellow' : 'none';
  return { kind: pickRandom(kinds), hat, cap: Math.random() < 0.5 };
}

/** The run's secret rules: one about seats to open with, then the rest at random (one hat club at most). */
function pickRules(howMany: number): Rule[] {
  const openerId = pickRandom(OPENERS);
  const opener = need(
    RULES.find((rule) => rule.id === openerId),
    'opening rule',
  );
  const picked = [opener];
  let club = false;
  for (const rule of shuffled(RULES)) {
    if (picked.length >= howMany) break;
    if (picked.includes(rule)) continue;
    if (rule.id.startsWith('club-')) {
      if (club) continue;
      club = true;
    }
    picked.push(rule);
  }
  return picked;
}

/** A boatload that every active rule matters to and that can all be made happy. */
function drawLoad(size: number, stars: readonly Rider[]): Rider[] {
  for (let n = size - stars.length; n >= 3; n--) {
    let solves = 0;
    for (let attempt = 0; attempt < 400 && solves < 12; attempt++) {
      const riders = shuffled([...Array.from({ length: n }, newRider), ...stars]);
      if (!active.every((rule) => rule.matters(riders))) continue;
      solves++;
      if (solve(riders, active, Math.random) !== null) return riders;
    }
  }
  return [...Array.from({ length: 3 }, newRider), ...stars];
}

/** The guest star (or the couple) as passengers. */
function starRiders(star: GuestStar | null): Rider[] {
  if (star === null) return [];
  if (star === 'couple')
    return [
      { kind: 'him', hat: 'none', cap: false },
      { kind: 'her', hat: 'none', cap: false },
    ];
  return [{ kind: star, hat: 'none', cap: false }];
}

function startGame(): void {
  unlockAudio();
  voyage = 0;
  score = 0;
  smilesTotal = 0;
  ridersTotal = 0;
  perfectVoyages = 0;
  logged = new Set();
  runRules = pickRules(level.rules);
  // voyages 3 and 5 bring a guest star from a released game each (on a day trip out of Tokyo),
  // and the couple ride the last one
  const stars = shuffled<GuestStar>(['rabbi', 'hiro']);
  guestPlan = [null, null, null, stars[0] ?? null, null, stars[1] ?? null, 'couple'];
  guestsMet = [];
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  logOverlay.hidden = true;
  logOpen = false;
  nextVoyage();
}

function nextVoyage(): void {
  voyage++;
  active = runRules.slice(0, Math.min(voyage, runRules.length));
  guest = guestPlan[voyage] ?? null;
  if (guest !== null) {
    active.push(GUEST_RULES[guest]);
    guestsMet.push(guest);
  }
  const size = Math.round(lerp(level.fewest, level.most, (voyage - 1) / (VOYAGES - 1)));
  load = drawLoad(size, starRiders(guest));
  seating = load.map(() => -1);
  pier = load.map((_, who) => who);
  pos = load.map((_, who) => pierSpot(who));
  moods = judgeAll(load, seating, active);
  clockLeft = level.clock;
  selected = -1;
  held = null;
  bubble = null;
  tally = null;
  popups = [];
  sparks = [];
  introTimer = guest !== null ? 6 : 4;
  setPhase('arrive');
  shipDy = reduceMotion ? 0 : -190;
  pad.hidden = false;
  sfx.bell();
  updateHud();
}

function setPhase(next: Phase): void {
  phase = next;
  phaseTime = 0;
}

/** Puts `who` in `seat` (or back on the pier with -1). Whoever sat there takes their old place. */
function move(who: number, seat: number): void {
  const from = seating[who] ?? -1;
  if (seat === from) return;
  if (seat >= 0) {
    const sitter = seatMap(seating)[seat] ?? -1;
    if (sitter >= 0) {
      seating[sitter] = from;
      if (from < 0) pier.splice(pier.indexOf(who), 0, sitter); // swaps places on the pier too
    }
    pier = pier.filter((p) => p !== who);
    seating[who] = seat;
    sfx.sit();
  } else {
    seating[who] = -1;
    pier.push(who);
    sfx.up();
  }
  if (bubble?.who === who) bubble = null;
  rejudge();
}

/** Works out every face again, with a chime for each new smile and a grumble for each new frown. */
function rejudge(): void {
  const before = moods;
  moods = judgeAll(load, seating, active);
  let cheered = false,
    grumbled = false;
  for (let who = 0; who < moods.length; who++) {
    const mood = moods[who],
      was = before[who];
    if (mood === undefined || (seating[who] ?? -1) < 0) continue;
    if (mood.happy) {
      if (was?.happy !== true) {
        cheered = true;
        burst(who, '#ffd257');
      }
    } else if (was === undefined || was.happy || was.broken.length === 0) grumbled = true;
  }
  if (grumbled) sfx.grumble();
  else if (cheered) sfx.cheer();
  updateHud();
}

function aboard(): number {
  return seating.filter((seat) => seat >= 0).length;
}
function smiling(): number {
  return moods.filter((mood, who) => mood.happy && (seating[who] ?? -1) >= 0).length;
}

function sail(): void {
  if (phase !== 'board') return;
  held = null;
  selected = -1;
  bubble = null;
  const smiles = smiling(),
    onBoard = aboard(),
    perfect = onBoard === load.length && smiles === load.length,
    secondsLeft = perfect ? Math.floor(clockLeft) : 0;
  // a rule goes in the log when it mattered to someone aboard and nobody aboard minds it
  const newlyLogged = active.filter((rule) => {
    if (logged.has(rule.id)) return false;
    const cares = moods.filter(
      (m, who) =>
        (seating[who] ?? -1) >= 0 && (m.pleased.includes(rule) || m.broken.includes(rule)),
    );
    return cares.length > 0 && cares.every((m) => !m.broken.includes(rule));
  });
  for (const rule of newlyLogged) logged.add(rule.id);
  const points =
    smiles * PER_SMILE +
    (perfect ? ALL_SMILING : 0) +
    secondsLeft * PER_SECOND_LEFT +
    newlyLogged.length * PER_LOG;
  score += points;
  smilesTotal += smiles;
  ridersTotal += load.length;
  if (perfect) perfectVoyages++;
  tally = {
    smiles,
    aboard: onBoard,
    total: load.length,
    perfect,
    secondsLeft,
    logged: newlyLogged,
    points,
  };
  setPhase('sail');
  sfx.horn();
  updateHud();
}

function finish(): void {
  setPhase('over');
  overTimer = 1.2;
  pad.hidden = true;
  overOverlay.hidden = false;
  const base = score;
  const final = Math.min(MAX_SCORE, Math.round(base * level.m));
  reportScore(final);
  if (final > bestSoFar) {
    bestSoFar = final;
    bestStore.save(bestSoFar);
  }
  const rate = ridersTotal === 0 ? 0 : smilesTotal / ridersTotal;
  byId('verdict').innerHTML = tr(rate >= 0.85 ? 'RIGHT ON TIME!' : 'END OF THE LINE');
  byId('final').textContent = String(final);
  byId('rank').textContent = rank(rate);
  byId('story').innerHTML = story();
  byId('stats').innerHTML = tr(
    'SMILES {smiles}/{riders} &middot; PERFECT TRAINS {perfect}/{voyages} &middot; BEST {best}',
    {
      smiles: smilesTotal,
      riders: ridersTotal,
      perfect: perfectVoyages,
      voyages: VOYAGES,
      best: bestSoFar,
    },
  );
  byId('mode').textContent = levelLabel(level, base);
  score = final;
  updateHud();
  sfx.over(rate >= 0.85);
}

function rank(rate: number): string {
  if (rate >= 0.95 && runRules.every((rule) => logged.has(rule.id)))
    return tr('LEGEND OF THE TOKAIDO');
  if (rate >= 0.85) return tr('BELOVED CONDUCTOR');
  if (rate >= 0.65) return tr('DECENT TRAINEE');
  if (rate >= 0.4) return tr('RUNNING LATE');
  return tr('MIND THE GAP');
}

/** Every secret rule of the run, cracked or not: the end screen finally tells you the ones you missed. */
function story(): string {
  const all = [...runRules, ...guestsMet.map((star) => GUEST_RULES[star])],
    cracked = all.filter((rule) => logged.has(rule.id)),
    missed = all.filter((rule) => !logged.has(rule.id));
  const parts: string[] = [];
  if (cracked.length > 0)
    parts.push(
      '<span class="b">' +
        tr('IN YOUR LOG') +
        '</span><br>' +
        cracked.map((rule) => '&middot; ' + rule.log).join('<br>'),
    );
  if (missed.length > 0)
    parts.push(
      '<span class="r">' +
        tr('NEVER CRACKED') +
        '</span><br>' +
        missed.map((rule) => '&middot; ' + rule.log).join('<br>'),
    );
  return parts.join('<br><br>');
}

/* ---------- HUD, buttons and the log ---------- */

function updateHud(): void {
  if (phase === 'title' || phase === 'over') {
    scoreLabel.textContent = String(Math.floor(score)).padStart(6, '0');
    clockLabel.textContent = '';
    return;
  }
  scoreLabel.textContent = 'V' + String(voyage) + '/' + String(VOYAGES);
  const seconds = Math.ceil(clockLeft);
  clockLabel.textContent = phase === 'board' || phase === 'arrive' ? String(seconds) + 's' : '';
  clockLabel.classList.toggle('late', seconds <= 10);
  const waiting = load.length - aboard(),
    smiles = smiling(),
    boarding = phase === 'board';
  let subtitle: string;
  if (waiting > 0) subtitle = tr('leave {n} behind', { n: waiting });
  else if (smiles === load.length) subtitle = tr('all smiling!');
  else subtitle = tr('{n}/{of} smiling', { n: smiles, of: load.length });
  setButton(sailButton, tr('DEPART'), subtitle, boarding);
  const cracked = active.filter((rule) => logged.has(rule.id)).length;
  setButton(
    logButton,
    tr('LOG'),
    tr('{n}/{of} rules', { n: cracked, of: active.length }),
    boarding,
  );
}

function setButton(
  button: HTMLButtonElement,
  label: string,
  subtitle: string,
  enabled: boolean,
): void {
  button.innerHTML = label + '<small>' + subtitle + '</small>';
  button.classList.toggle('off', !enabled);
  button.setAttribute('aria-disabled', enabled ? 'false' : 'true');
}

function openLog(): void {
  if (phase !== 'board') return;
  logOpen = true;
  held = null;
  const list = byId('loglist');
  list.innerHTML = active
    .map((rule) =>
      logged.has(rule.id)
        ? '<li>' + rule.log + '</li>'
        : '<li class="r">' + tr('??? NOT CRACKED YET') + '</li>',
    )
    .join('');
  byId('logsub').textContent = tr(
    active.length === 1
      ? 'TRAIN {voyage}: {n} SECRET RULE ON BOARD. THE CLOCK WAITS WHILE YOU READ.'
      : 'TRAIN {voyage}: {n} SECRET RULES ON BOARD. THE CLOCK WAITS WHILE YOU READ.',
    { voyage, n: active.length },
  );
  logOverlay.hidden = false;
  sfx.page();
}
function closeLog(): void {
  logOpen = false;
  logOverlay.hidden = true;
}

/* ---------- where things are ---------- */

function seatBox(seat: number): { x: number; y: number } {
  return {
    x: need(SEAT_X[seatCol(seat)], 'seat x'),
    y: need(SEAT_Y[seatRow(seat)], 'seat y') + shipDy,
  };
}
/** Where a passenger stands on the pier (top-left of their sprite cell, centred x). */
function pierSpot(who: number): { x: number; y: number } {
  const index = Math.max(0, pier.indexOf(who));
  return {
    x: PIER_X0 + (index % PIER_PER_ROW) * PIER_DX,
    y: need(PIER_ROWS[Math.min(1, Math.floor(index / PIER_PER_ROW))], 'pier row'),
  };
}
/** Where a passenger belongs right now: centre x and sprite top. */
function home(who: number): { x: number; y: number } {
  const seat = seating[who] ?? -1;
  if (seat < 0) return pierSpot(who);
  const box = seatBox(seat);
  return { x: box.x + SEAT_W / 2, y: box.y + 3 };
}

function seatAt(x: number, y: number): number {
  for (let seat = 0; seat < SEATS; seat++) {
    const box = seatBox(seat);
    if (x >= box.x - 1 && x < box.x + SEAT_W + 1 && y >= box.y - 1 && y < box.y + SEAT_H + 1)
      return seat;
  }
  return -1;
}
function riderAt(x: number, y: number): number {
  for (let who = 0; who < load.length; who++) {
    const seat = seating[who] ?? -1;
    if (seat >= 0) {
      if (seatAt(x, y) === seat) return who;
    } else {
      const spot = pierSpot(who);
      if (Math.abs(x - spot.x) <= 10 && y >= spot.y - 2 && y < spot.y + 20) return who;
    }
  }
  return -1;
}

/* ---------- input ---------- */

canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  if (phase === 'tally') {
    if (phaseTime > 0.8) afterTally();
    return;
  }
  if (phase !== 'board' || logOpen) return;
  const at = worldPoint(canvas, event, W, H),
    who = riderAt(at.x, at.y);
  if (who >= 0) {
    held = { who, x: at.x, y: at.y, downX: at.x, downY: at.y, dragging: false };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      /* synthetic events have no capture */
    }
    return;
  }
  // an empty seat or the pier while someone is picked: send them there
  if (selected >= 0) {
    const seat = seatAt(at.x, at.y);
    if (seat >= 0) move(selected, seat);
    else if (at.y >= PIER_TOP - 4) move(selected, -1);
    selected = -1;
  }
});

canvas.addEventListener('pointermove', (event) => {
  if (held === null) return;
  const at = worldPoint(canvas, event, W, H);
  held.x = at.x;
  held.y = at.y;
  if (!held.dragging && Math.hypot(at.x - held.downX, at.y - held.downY) > 3) {
    held.dragging = true;
    selected = -1;
    bubble = null;
    sfx.up();
  }
});

function release(event: PointerEvent): void {
  if (held === null) return;
  const grab = held;
  held = null;
  if (phase !== 'board') return;
  const at = worldPoint(canvas, event, W, H);
  if (grab.dragging) {
    const seat = seatAt(at.x, at.y - 6); // the sprite is drawn a little above the finger
    if (seat >= 0) move(grab.who, seat);
    else if (at.y >= PIER_TOP - 4) move(grab.who, -1);
    return;
  }
  // a tap: on the picked passenger again, or on another while one is picked
  if (selected >= 0 && selected !== grab.who) {
    const seat = seating[grab.who] ?? -1;
    if (seat >= 0) move(selected, seat);
    selected = -1;
    return;
  }
  selected = selected === grab.who ? -1 : grab.who;
  speak(grab.who);
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', () => {
  held = null;
});

/** A passenger says how they feel: what bothers them (one broken rule at a time), or a happy line. */
function speak(who: number): void {
  const seat = seating[who] ?? -1,
    mood = moods[who];
  if (seat < 0 || mood === undefined) {
    const rider = load[who];
    const star: GuestStar | null =
      rider === undefined
        ? null
        : rider.kind === 'him' || rider.kind === 'her'
          ? 'couple'
          : rider.kind === 'rabbi' || rider.kind === 'hiro'
            ? rider.kind
            : null;
    bubble = {
      who,
      text: pickRandom(
        star !== null
          ? GUEST_HELLO[star]
          : [tr('CAN I BOARD?'), tr('WHERE DO I SIT?'), tr('KONNICHIWA!')],
      ),
      angry: false,
      life: 2,
    };
    sfx.tick();
    return;
  }
  if (mood.broken.length > 0) {
    const rule = need(mood.broken[grumbleTurn++ % mood.broken.length], 'broken rule');
    bubble = { who, text: pickRandom(rule.grumbles), angry: true, life: 2.6 };
    sfx.grumble();
  } else {
    const rule = mood.pleased[0];
    const text =
      rule !== undefined
        ? pickRandom(rule.cheers)
        : pickRandom([tr('LOVELY TRAIN.'), tr('KONNICHIWA!'), tr('COMFY!')]);
    bubble = { who, text, angry: false, life: 2 };
    sfx.cheer();
  }
}

function afterTally(): void {
  reportProgress(voyage, VOYAGES); // for the backoffice analytics: voyages sailed
  if (voyage >= VOYAGES) finish();
  else nextVoyage();
}

/* ---------- per-frame animation ---------- */

function burst(who: number, color: string): void {
  const at = home(who);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    sparks.push({
      x: at.x,
      y: at.y + 4,
      vx: Math.cos(angle) * 18,
      vy: Math.sin(angle) * 18 - 10,
      life: 0.5,
      color,
    });
  }
}

function pop(text: string, x: number, y: number, color: string): void {
  popups.push({ text, x, y, color, life: 1.4, maxLife: 1.4 });
}

function update(dt: number): void {
  clock += dt;
  phaseTime += dt;
  if (overTimer > 0) overTimer -= dt;
  if (introTimer > 0 && phase === 'board') introTimer -= dt;
  if (phase === 'arrive') {
    shipDy = reduceMotion ? 0 : lerp(-190, 0, 1 - Math.pow(1 - Math.min(1, phaseTime / 1.1), 3));
    if (phaseTime >= 1.1) {
      shipDy = 0;
      setPhase('board');
    }
  } else if (phase === 'board') {
    if (!logOpen) {
      const before = Math.ceil(clockLeft);
      clockLeft = Math.max(0, clockLeft - dt);
      const now = Math.ceil(clockLeft);
      if (now !== before) {
        if (now <= 5 && now > 0) sfx.tick();
        updateHud();
      }
      if (clockLeft <= 0) sail();
    }
  } else if (phase === 'sail') {
    const t = Math.min(1, phaseTime / 1.8);
    shipDy = reduceMotion ? (t >= 1 ? -220 : 0) : -220 * t * t;
    if (t >= 1) {
      setPhase('tally');
      sfx.tally(tally?.perfect === true);
      if (tally !== null && tally.logged.length > 0) pop(tr('LOGGED!'), W / 2, 26, '#9fd8ff');
    }
  }
  // passengers ease toward their seat or pier spot
  const ease = reduceMotion ? 1 : Math.min(1, dt * 14);
  pos.forEach((at, who) => {
    const target = home(who);
    if ((seating[who] ?? -1) >= 0 && phase !== 'board') {
      at.x = target.x;
      at.y = target.y; // ride with the ship as it comes and goes
      return;
    }
    at.x = lerp(at.x, target.x, ease);
    at.y = lerp(at.y, target.y, ease);
  });
  if (bubble !== null) {
    bubble.life -= dt;
    if (bubble.life <= 0) bubble = null;
  }
  popups = popups.filter((p) => {
    p.life -= dt;
    p.y -= dt * 8;
    return p.life > 0;
  });
  sparks = sparks.filter((s) => {
    s.life -= dt;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 60 * dt;
    return s.life > 0;
  });
}

/* ---------- drawing ---------- */

function draw(): void {
  drawLake();
  const dragTarget = held?.dragging === true ? seatAt(held.x, held.y - 6) : -1;
  if (phase !== 'tally' && phase !== 'over') drawShip(dragTarget);
  drawPier();
  if (phase !== 'title') {
    // passengers on deck ride with the ship; those still on the pier stay behind
    load.forEach((rider, who) => {
      if (held?.dragging === true && held.who === who) return;
      const at = pos[who];
      if (at === undefined) return;
      const seated = (seating[who] ?? -1) >= 0;
      if (seated && (phase === 'tally' || phase === 'over')) return;
      drawRider(rider, Math.round(at.x), Math.round(at.y), faceOf(who), who === selected);
    });
  }
  if (phase === 'board') drawRibbon();
  drawCrow();
  if (held?.dragging === true) {
    const rider = load[held.who];
    if (rider !== undefined) {
      paint('rgba(0,0,0,.35)', Math.round(held.x) - 6, Math.round(held.y) + 6, 12, 3);
      drawRider(rider, Math.round(held.x), Math.round(held.y) - 14, 'wait', false);
    }
  }
  if (bubble !== null) drawBubble(bubble.who, bubble.text, bubble.angry);
  for (const s of sparks) {
    ctx.globalAlpha = clamp(s.life * 2, 0, 1);
    paint(s.color, Math.round(s.x), Math.round(s.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  for (const p of popups) {
    ctx.globalAlpha = clamp((p.life / p.maxLife) * 2, 0, 1);
    drawText(p.text, p.x, p.y, p.color, 5, 'center');
  }
  ctx.globalAlpha = 1;
  if (phase === 'tally' && tally !== null) drawTally(tally);
}

function faceOf(who: number): Face {
  if ((seating[who] ?? -1) < 0) return phase === 'tally' || phase === 'sail' ? 'grumpy' : 'wait';
  return moods[who]?.happy === true ? 'happy' : 'grumpy';
}

function ready(image: HTMLImageElement): boolean {
  return image.complete && image.naturalWidth > 0;
}

/** The track bed: ballast, sleepers and the two rails the car stands on. */
function drawLake(): void {
  paint('#6b655c', 0, 0, W, H);
  for (let i = 0; i < 90; i++)
    paint(i % 3 === 0 ? '#7d776d' : '#5a544c', (i * 37) % W, (i * 53) % PIER_TOP, 1, 1);
  for (let y = 2; y < PIER_TOP; y += 8) {
    paint('#3d342c', 26, y, 108, 3);
    paint('#4f453b', 26, y, 108, 1);
  }
  for (const x of [44, 113]) {
    paint('#2a2622', x - 1, 0, 5, PIER_TOP);
    paint('#b8bcc4', x, 0, 3, PIER_TOP);
    paint('#e8ecf2', x + 1, 0, 1, PIER_TOP);
  }
}

/** The platform, over the end of the train: concrete tiles, the white line and the yellow strip. */
function drawPier(): void {
  paint('#1a1d24', 0, PIER_TOP - 1, W, H - PIER_TOP + 1);
  paint('#c4c0b6', 0, PIER_TOP, W, H - PIER_TOP);
  for (let y = PIER_TOP + 14; y < H; y += 12) paint('#aba79d', 0, y, W, 1);
  for (let x = 8; x < W; x += 16) paint('#aba79d', x, PIER_TOP + 6, 1, H - PIER_TOP - 6);
  paint('#f4f6f8', 0, PIER_TOP, W, 2); // the white line at the edge
  paint('#f2c531', 0, PIER_TOP + 3, W, 3); // the yellow tactile strip
  for (let x = 1; x < W; x += 3) paint('#c99a12', x, PIER_TOP + 4, 1, 1);
  // boarding marks in front of the doors
  for (const x of [20, 126]) {
    paint('#2a5fd0', x, PIER_TOP + 8, 14, 2);
    paint('#2a5fd0', x + 6, PIER_TOP + 10, 2, 3);
  }
}

/** Half the width of the nose at height y (car coordinates). */
function noseHalf(y: number): number {
  const half = (CAR_RIGHT - CAR_LEFT) / 2;
  return Math.round(8 + (half - 8) * Math.sqrt((y - NOSE_TIP) / (CABIN_TOP - NOSE_TIP)));
}

/** The lead car with its roof off: the long nose, the cabin floor and aisle, windows, seats. */
function drawShip(dragTarget: number): void {
  const dy = Math.round(shipDy),
    mid = (CAR_LEFT + CAR_RIGHT) / 2;
  // the rest of the train, roofs on, coupled behind
  for (let top = CAR_END + 3 + dy; top < PIER_TOP; top += 150) {
    paint('#1a2233', CAR_LEFT - 1, top, CAR_RIGHT - CAR_LEFT + 2, 147);
    paint('#eef2f7', CAR_LEFT, top + 1, CAR_RIGHT - CAR_LEFT, 145);
    paint('#2a5fd0', CAR_LEFT + 2, top + 1, 2, 145);
    paint('#2a5fd0', CAR_RIGHT - 4, top + 1, 2, 145);
    for (let unit = top + 14; unit < top + 130; unit += 40) {
      paint('#1a2233', mid - 13, unit, 26, 18);
      paint('#c2c8d2', mid - 12, unit + 1, 24, 16);
      paint('#9aa3b2', mid - 12, unit + 6, 24, 1);
      paint('#9aa3b2', mid - 12, unit + 11, 24, 1);
    }
  }
  paint('#2a2f3a', mid - 8, CAR_END + dy, 16, 3); // the gangway to the next car
  // the nose
  for (let y = NOSE_TIP; y < CABIN_TOP; y++) {
    const half = noseHalf(y);
    paint('#1a2233', mid - half - 1, y + dy, half * 2 + 2, 1);
    paint('#f4f6f8', mid - half, y + dy, half * 2, 1);
    if (half > 14) {
      paint('#2a5fd0', mid - half + 2, y + dy, 2, 1);
      paint('#2a5fd0', mid + half - 4, y + dy, 2, 1);
    }
  }
  paint('#1a2233', mid - 5, NOSE_TIP - 1 + dy, 10, 1);
  // the driver's windscreen and headlights
  for (let y = 22; y < 31; y++) {
    const half = Math.round(noseHalf(y) * 0.55);
    paint('#1a2233', mid - half - 1, y + dy, half * 2 + 2, 1);
    if (y > 22 && y < 30) paint(y < 25 ? '#9fd8ff' : '#3a6ea8', mid - half, y + dy, half * 2, 1);
  }
  paint('#ffd257', mid - 12, 17 + dy, 3, 2);
  paint('#ffd257', mid + 9, 17 + dy, 3, 2);
  // the cabin: walls, the blue stripe, the floor and the aisle carpet
  const height = CAR_END - CABIN_TOP;
  paint('#1a2233', CAR_LEFT - 1, CABIN_TOP + dy, CAR_RIGHT - CAR_LEFT + 2, height + 1);
  paint('#f4f6f8', CAR_LEFT, CABIN_TOP + dy, CAR_RIGHT - CAR_LEFT, height);
  paint('#2a5fd0', CAR_LEFT + 2, CABIN_TOP + dy, 1, height);
  paint('#2a5fd0', CAR_RIGHT - 3, CABIN_TOP + dy, 1, height);
  paint('#cfd4dc', CAR_LEFT + 4, CABIN_TOP + 3 + dy, CAR_RIGHT - CAR_LEFT - 8, height - 5);
  paint('#7f8ba3', 73, CABIN_TOP + 3 + dy, 14, height - 5);
  paint('#6b778f', 79, CABIN_TOP + 3 + dy, 2, height - 5);
  paint('#2a2f3a', 74, CABIN_TOP + dy, 12, 3); // the door to the driver's end
  // a window beside every row
  for (const row of SEAT_Y) {
    for (const x of [CAR_LEFT, CAR_RIGHT - 2]) {
      paint('#1a2233', x, row + 3 + dy, 2, 18);
      paint('#9fd8ff', x, row + 4 + dy, 2, 16);
    }
  }
  for (let seat = 0; seat < SEATS; seat++) drawSeat(seat, seat === dragTarget);
}

/** A seat: outlined green under a happy passenger, red under a grumpy one, gold where a drag will land. */
function drawSeat(seat: number, target: boolean): void {
  const { x, y } = seatBox(seat);
  paint('#0d1a33', x, y, SEAT_W, SEAT_H);
  paint('#2f5fb0', x + 1, y + 1, SEAT_W - 2, SEAT_H - 2);
  paint('#3f73c8', x + 4, y + 10, SEAT_W - 8, SEAT_H - 13); // the cushion
  paint('#0d1a33', x + 2, y + 1, SEAT_W - 4, 7);
  paint('#eef2f7', x + 3, y + 1, SEAT_W - 6, 5); // the white headrest cover
  paint('#c2c8d2', x + 3, y + 5, SEAT_W - 6, 1);
  paint('#8f9bb0', x + 1, y + 9, 2, SEAT_H - 12); // armrests
  paint('#8f9bb0', x + SEAT_W - 3, y + 9, 2, SEAT_H - 12);
  const who = seatMap(seating)[seat] ?? -1;
  if (target) drawSeatGlow(seat, '#ffd257');
  else if (phase !== 'board') return;
  else if (who >= 0) drawSeatGlow(seat, moods[who]?.happy === true ? '#8fd14f' : '#ff5a4a');
  else if (selected >= 0) drawSeatGlow(seat, 'rgba(255,210,87,.6)');
}

function drawSeatGlow(seat: number, color: string): void {
  const box = seatBox(seat);
  paint(color, box.x - 1, box.y - 1, SEAT_W + 2, 2);
  paint(color, box.x - 1, box.y + SEAT_H - 1, SEAT_W + 2, 2);
  paint(color, box.x - 1, box.y - 1, 2, SEAT_H + 2);
  paint(color, box.x + SEAT_W - 1, box.y - 1, 2, SEAT_H + 2);
}

/** Shibuya Scramble's crow, perched on a platform post; it flies off when the train leaves. */
function drawCrow(): void {
  if (phase === 'title' || phase === 'over' || phase === 'tally') return;
  let x = W - 7,
    y = PIER_TOP - 15;
  const flying = phase === 'sail';
  if (flying) {
    x += phaseTime * 30;
    y -= phaseTime * 40;
  }
  const flap = flying && !reduceMotion && Math.floor(clock * 10) % 2 === 0;
  paint('#1a1d24', W - 8, PIER_TOP - 10, 6, 12); // its post
  paint('#8f9bb0', W - 7, PIER_TOP - 9, 4, 11);
  paint('#000', x - 1, y, 6, 6);
  paint('#1a1a28', x, y + 1, 4, 4);
  paint('#000', x - 2, y + 1, 2, 2); // head, looking at the train
  paint('#ffd257', x - 3, y + 2, 1, 1); // beak
  paint('#fff3dc', x - 1, y + 1, 1, 1); // eye
  if (flying) paint('#000', x, flap ? y - 3 : y + 5, 4, 2); // wing
}

/** One passenger, centred on x with the top of the sprite at y: their face for their mood, and their hat. */
function drawRider(rider: Rider, x: number, y: number, face: Face, picked: boolean): void {
  const [sheet, column] = KIND_FRAME[rider.kind];
  const row = face === 'happy' ? 0 : face === 'wait' ? 1 : 2;
  const left = x - PERSON_W / 2;
  if (picked) {
    const bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 8));
    paint('#000', x - 3, y - 8 + bob, 7, 4);
    paint('#ffd257', x - 2, y - 7 + bob, 5, 2);
    paint('#ffd257', x - 1, y - 5 + bob, 3, 1);
  }
  if (ready(sheet)) {
    const fw = sheet.naturalWidth / 12;
    ctx.drawImage(
      sheet,
      (column * 3 + row) * fw,
      0,
      fw,
      sheet.naturalHeight,
      left,
      y,
      PERSON_W,
      PERSON_H,
    );
  }
  if (rider.hat !== 'none' && ready(hatsImage)) {
    const anchors: Partial<Record<Kind, readonly number[]>> = HAT_ANCHORS;
    const [ax = PERSON_W / 2, ay = 2, aw = 12] = anchors[rider.kind] ?? [];
    const width = aw * 1.1,
      height = (width * HAT_H) / HAT_W,
      hw = hatsImage.naturalWidth / 6,
      frame = HAT_COLUMN[rider.hat] + (rider.cap ? 3 : 0);
    ctx.drawImage(
      hatsImage,
      frame * hw,
      0,
      hw,
      hatsImage.naturalHeight,
      Math.round(left + ax - width / 2),
      Math.round(y + ay + 3 - height),
      Math.round(width),
      Math.round(height),
    );
  }
  if (face === 'grumpy') {
    // a little red storm cloud of mood, so a frown reads at a glance
    const puff = reduceMotion ? 0 : Math.round(Math.sin(clock * 5 + x));
    paint('#000', x + 4, y - 4 + puff, 7, 5);
    paint('#ff5a4a', x + 5, y - 3 + puff, 5, 3);
    paint('#ffb7a8', x + 6, y - 3 + puff, 2, 1);
  }
}

/** The line between the car and the platform: what to do next, or what this train brings. */
function drawRibbon(): void {
  let text: string;
  const secret = active.length - active.filter((rule) => logged.has(rule.id)).length;
  const newRule = voyage <= runRules.length;
  if (introTimer > 2 && guest !== null) text = GUEST_INTRO[guest];
  else if (introTimer > 0 && voyage > 1)
    text = newRule
      ? tr('A NEW FUSS IS ON BOARD!')
      : tr(secret === 1 ? '{n} RULE STILL SECRET' : '{n} RULES STILL SECRET', { n: secret });
  else if (aboard() < load.length) text = tr('DRAG EVERYONE ONTO A SEAT');
  else if (smiling() < load.length) text = tr('GRUMPY? TAP THEM TO HEAR WHY');
  else text = tr('ALL SMILES! PRESS DEPART');
  paint('#000', 0, PIER_TOP - 8, W, 8);
  paint('#14306e', 0, PIER_TOP - 7, W, 6);
  drawText(text, W / 2, PIER_TOP - 6, '#ffd257', 4, 'center');
}

function drawBubble(who: number, text: string, angry: boolean): void {
  const at = pos[who];
  if (at === undefined) return;
  const width = text.length * 4 + 6,
    x = clamp(Math.round(at.x - width / 2), 1, W - width - 1),
    y = Math.max(1, Math.round(at.y) - 14);
  paint('#000', x - 1, y - 1, width + 2, 11);
  paint(angry ? '#ffe0d8' : '#fff3dc', x, y, width, 9);
  paint('#000', Math.round(at.x) - 1, y + 9, 3, 2);
  paint(angry ? '#ffe0d8' : '#fff3dc', Math.round(at.x), y + 9, 1, 1);
  ctx.font = '4px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = angry ? '#9a1f2e' : '#1d1208';
  ctx.fillText(text, x + 3, y + 3);
}

/** The train's result, over the empty track once it has gone. */
function drawTally(t: Tally): void {
  const logLines = t.logged.reduce((n, rule) => n + wrap(rule.log, 26).length, 0);
  const rows =
    1 + (t.aboard < t.total ? 1 : 0) + (t.perfect ? 2 : 0) + (t.logged.length > 0 ? 1 : 0);
  const x = 14,
    y = 34,
    w = W - 28,
    h = 52 + rows * 8 + logLines * 6 + t.logged.length;
  paint('#000', x - 1, y - 1, w + 2, h + 2);
  paint('#14244a', x, y, w, h);
  paint('#fff3dc', x + 1, y + 1, w - 2, 1);
  drawText(tr('TRAIN {n} DEPARTS!', { n: voyage }), W / 2, y + 6, '#ffd257', 6, 'center');
  const lines: [string, string][] = [];
  lines.push([
    tr('SMILES {n}/{of}', { n: t.smiles, of: t.total }),
    '+' + String(t.smiles * PER_SMILE),
  ]);
  if (t.aboard < t.total)
    lines.push([tr('LEFT ON THE PLATFORM {n}', { n: t.total - t.aboard }), '']);
  if (t.perfect) {
    lines.push([tr('ALL SMILING'), '+' + String(ALL_SMILING)]);
    lines.push([
      tr('EARLY {n}s', { n: t.secondsLeft }),
      '+' + String(t.secondsLeft * PER_SECOND_LEFT),
    ]);
  }
  if (t.logged.length > 0)
    lines.push([tr('NEW IN THE LOG'), '+' + String(t.logged.length * PER_LOG)]);
  let ly = y + 20;
  for (const [label, points] of lines) {
    drawText(label, x + 6, ly, '#fff3dc', 4);
    drawText(points, x + w - 6, ly, '#8fd14f', 4, 'right');
    ly += 8;
  }
  for (const rule of t.logged) {
    ly += 1;
    for (const line of wrap(rule.log, 26)) {
      drawText(line, W / 2, ly, '#9fd8ff', 4, 'center');
      ly += 6;
    }
  }
  drawText(tr('TOTAL {n}', { n: score }), W / 2, y + h - 24, '#ffd257', 5, 'center');
  if (phaseTime > 0.8 && (reduceMotion || Math.floor(clock * 2) % 2 === 0))
    drawText(
      tr(voyage >= VOYAGES ? 'TAP FOR THE LOGBOOK' : 'TAP FOR THE NEXT TRAIN'),
      W / 2,
      y + h - 12,
      '#fff3dc',
      4,
      'center',
    );
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  // Japanese and Korean copy is spaced with narrow spaces; Japanese runs on with none at all
  const gap = text.includes('\u2005') ? '\u2005' : ' ';
  for (let word of text.split(gap)) {
    while (word.length > width) {
      if (line.length > 0) lines.push(line);
      line = '';
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    if (line.length > 0 && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line.length > 0 ? line + gap + word : word;
  }
  if (line.length > 0) lines.push(line);
  return lines;
}

/* ---------- menus and keys ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  startGame();
});
byId('levels').addEventListener('click', () => {
  setPhase('title');
  score = 0;
  overOverlay.hidden = true;
  pad.hidden = true;
  titleOverlay.hidden = false;
  updateHud();
});
byId('again').addEventListener('click', startGame);
sailButton.addEventListener('click', sail);
logButton.addEventListener('click', openLog);
byId('logclose').addEventListener('click', closeLog);
const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const key = event.key;
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (key === 'm' || key === 'M') toggleMute();
  if (logOpen) {
    if (key === 'Escape' || key === 'Enter' || key === ' ' || key === 'l' || key === 'L') {
      event.preventDefault();
      closeLog();
    }
    return;
  }
  if (phase === 'board') {
    if (key === 'l' || key === 'L') openLog();
    else if (key === 'Enter') {
      event.preventDefault();
      sail();
    }
  } else if (phase === 'tally') {
    if ((key === 'Enter' || key === ' ') && phaseTime > 0.8) {
      event.preventDefault();
      afterTally();
    }
  } else if (key === 'Enter' || key === ' ') {
    if (phase === 'title' || (phase === 'over' && overTimer <= 0)) {
      event.preventDefault();
      startGame();
    }
  }
});

/* ---------- sound effects ---------- */

const sfx = {
  up(): void {
    beep(660, 0.05, 'triangle', 0.04, 120);
  },
  sit(): void {
    beep(330, 0.06, 'triangle', 0.05, -80);
  },
  tick(): void {
    beep(1175, 0.03, 'square', 0.025);
  },
  cheer(): void {
    beep(784, 0.06, 'triangle', 0.045);
    beep(1047, 0.08, 'triangle', 0.045, 0, 0.06);
  },
  grumble(): void {
    beep(150, 0.14, 'sawtooth', 0.04, -30);
  },
  bell(): void {
    // the train pulls in: two soft station chimes
    beep(1047, 0.22, 'sine', 0.05);
    beep(784, 0.3, 'sine', 0.05, 0, 0.24);
  },
  page(): void {
    beep(500, 0.04, 'triangle', 0.03, 200);
  },
  horn(): void {
    // the departure melody, then the motors winding up
    [784, 988, 1175, 988, 1319].forEach((f, i) => {
      beep(f, 0.14, 'triangle', 0.05, 0, i * 0.11);
    });
    beep(110, 1.1, 'sawtooth', 0.04, 330, 0.5);
  },
  tally(perfect: boolean): void {
    const notes = perfect ? [523, 659, 784, 1047] : [523, 587, 523];
    notes.forEach((f, i) => {
      beep(f, 0.12, 'square', 0.045, 0, i * 0.09);
    });
  },
  over(good: boolean): void {
    const notes = good ? [523, 659, 784, 1047, 784, 1047, 1319] : [784, 659, 587, 440, 392];
    notes.forEach((f, i) => {
      beep(f, 0.18, 'triangle', 0.06, 0, i * 0.12);
    });
  },
};

/* ---------- start ---------- */

updateHud();
startLoop(update, draw);
