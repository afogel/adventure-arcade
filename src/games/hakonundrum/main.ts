// hakonundrum: game code. Built into one inline script by tools/build-games.mjs.
//
// A seating puzzle on a Lake Ashi pirate ship. Each voyage a boatload of passengers waits on the
// pier; you seat them before the horn. Some of them have secret wishes (see rules.ts) and show
// it on their faces. Nobody explains the rules: you work them out, and every rule you sail with
// kept goes in the Captain's Log. The file runs top to bottom as: config, state, voyages, input,
// per-frame animation, drawing, menus.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import type { Level as ArcadeLevel } from '../engine/arcade';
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
  /** Seconds before the ship sails. */
  clock: number;
}

// difficulty levels: more secret rules, more passengers, less time, and a bigger multiplier
const LEVELS: readonly [Level, Level, Level] = [
  { n: 'DECKHAND', m: 1, rules: 3, fewest: 6, most: 9, clock: 90 },
  { n: 'FIRST MATE', m: 1.5, rules: 4, fewest: 8, most: 11, clock: 80 },
  { n: 'CAPTAIN', m: 2, rules: 5, fewest: 9, most: 12, clock: 70 },
];

// points
const PER_SMILE = 100,
  ALL_SMILING = 500,
  PER_SECOND_LEFT = 10,
  PER_LOG = 300;

// the deck, in world pixels: seat columns (aisle between 1 and 2) and rows (row 0 is the bow)
const SEAT_X = [30, 51, 89, 110],
  SEAT_Y = [46, 70, 94, 118],
  SEAT_W = 20,
  SEAT_H = 22;
const SHIP_CX = 80,
  BOW_TIP = 22,
  BOW_END = 46,
  STERN = 152,
  HULL_HALF = 60;
// the pier: two rows of up to seven waiting passengers
const PIER_TOP = 157,
  PIER_ROWS = [161, 183],
  PIER_PER_ROW = 7,
  PIER_X0 = 14,
  PIER_DX = 22;

const SKINS = ['#f2c9a0', '#e3ad80', '#c08452', '#8d5a34'];
const HAT_COLOURS: Record<Exclude<Hat, 'none'>, [string, string]> = {
  red: ['#e23b4e', '#9a1f2e'],
  blue: ['#3d7be0', '#1f4790'],
  yellow: ['#ffd257', '#c9971e'],
};
// rules a run can open with: about where you sit, so the first voyage is about seats, not neighbours
const OPENERS = ['tourist-rail', 'kid-bow', 'granny-wind', 'local-stern', 'yellow-aisle'];

/** Guest stars from the other games, one per voyage from the third on (see startGame). */
type GuestStar = keyof typeof GUEST_RULES;
const GUEST_INTRO: Record<GuestStar, string> = {
  couple: 'ARIEL & ARIELLE ARE ON BOARD!',
  rabbi: 'THE MITZVAH VAN RABBI IS ON BOARD!',
  deer: 'A DEER FROM NARA SNUCK ON BOARD!',
  hiro: 'HIRO FROM GOLDEN GAI IS ON BOARD!',
};
const GUEST_HELLO: Record<GuestStar, readonly string[]> = {
  couple: ['OUR FIRST TIME IN JAPAN!', 'SUMIMASEN!'],
  rabbi: ['SHALOM! WHERE DO I SIT?', 'HAPPY CHANUKAH!'],
  deer: ['SENBEI?', '*BOWS*'],
  hiro: ['IRASSHAI!', 'NIGHT OFF FROM THE BAR.'],
};

type Phase = 'title' | 'arrive' | 'board' | 'sail' | 'tally' | 'over';
type Face = 'happy' | 'grumpy' | 'wait';

interface Rider extends Passenger {
  skin: string;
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

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Hakonundrum: missing ${what}`);
  return value;
}
function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}
function buttonById(id: string): HTMLButtonElement {
  const element = byId(id);
  if (!(element instanceof HTMLButtonElement))
    throw new Error(`Hakonundrum: #${id} is not a <button>`);
  return element;
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error('Hakonundrum: #game is not a canvas');
const canvas = canvasElement;
const ctx = need(canvas.getContext('2d'), '2d context');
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
  return { kind: pickRandom(kinds), hat, skin: pickRandom(SKINS) };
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
      { kind: 'him', hat: 'none', skin: '#f2c9a0' },
      { kind: 'her', hat: 'none', skin: '#f2c9a0' },
    ];
  return [{ kind: star, hat: 'none', skin: star === 'deer' ? '#c08452' : '#e3ad80' }];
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
  // voyages 3 to 5 bring a guest star from another game each, and the couple ride the last one
  const stars = shuffled<GuestStar>(['rabbi', 'deer', 'hiro']);
  guestPlan = [null, null, null, stars[0] ?? null, stars[1] ?? null, stars[2] ?? null, 'couple'];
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
  byId('verdict').innerHTML = rate >= 0.85 ? 'LAND HO!' : 'BACK TO PORT';
  byId('final').textContent = String(final);
  byId('rank').textContent = rank(rate);
  byId('story').innerHTML = story();
  byId('stats').innerHTML =
    'SMILES ' +
    String(smilesTotal) +
    '/' +
    String(ridersTotal) +
    ' &middot; PERFECT VOYAGES ' +
    String(perfectVoyages) +
    '/' +
    String(VOYAGES) +
    ' &middot; BEST ' +
    String(bestSoFar);
  byId('mode').textContent = levelLabel(level, base);
  score = final;
  updateHud();
  sfx.over(rate >= 0.85);
}

function rank(rate: number): string {
  if (rate >= 0.95 && runRules.every((rule) => logged.has(rule.id))) return 'LEGEND OF LAKE ASHI';
  if (rate >= 0.85) return 'BELOVED CAPTAIN';
  if (rate >= 0.65) return 'DECENT DECKHAND';
  if (rate >= 0.4) return 'SEASICK SKIPPER';
  return 'WALK THE PLANK';
}

/** Every secret rule of the run, cracked or not: the end screen finally tells you the ones you missed. */
function story(): string {
  const all = [...runRules, ...guestsMet.map((star) => GUEST_RULES[star])],
    cracked = all.filter((rule) => logged.has(rule.id)),
    missed = all.filter((rule) => !logged.has(rule.id));
  const parts: string[] = [];
  if (cracked.length > 0)
    parts.push(
      '<span class="b">IN YOUR LOG</span><br>' +
        cracked.map((rule) => '&middot; ' + rule.log).join('<br>'),
    );
  if (missed.length > 0)
    parts.push(
      '<span class="r">NEVER CRACKED</span><br>' +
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
  if (waiting > 0) subtitle = 'leave ' + String(waiting) + ' behind';
  else if (smiles === load.length) subtitle = 'all smiling!';
  else subtitle = String(smiles) + '/' + String(load.length) + ' smiling';
  setButton(sailButton, 'SAIL', subtitle, boarding);
  const cracked = active.filter((rule) => logged.has(rule.id)).length;
  setButton(logButton, 'LOG', String(cracked) + '/' + String(active.length) + ' rules', boarding);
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
      logged.has(rule.id) ? '<li>' + rule.log + '</li>' : '<li class="r">??? NOT CRACKED YET</li>',
    )
    .join('');
  byId('logsub').textContent =
    'VOYAGE ' +
    String(voyage) +
    ': ' +
    String(active.length) +
    (active.length === 1 ? ' SECRET RULE' : ' SECRET RULES') +
    ' ON BOARD. THE CLOCK WAITS WHILE YOU READ.';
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

function worldPoint(event: PointerEvent): { x: number; y: number } {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

canvas.addEventListener('pointerdown', (event) => {
  initAudio();
  if (phase === 'tally') {
    if (phaseTime > 0.8) afterTally();
    return;
  }
  if (phase !== 'board' || logOpen) return;
  const at = worldPoint(event),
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
  const at = worldPoint(event);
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
  const at = worldPoint(event);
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
          : rider.kind === 'rabbi' || rider.kind === 'deer' || rider.kind === 'hiro'
            ? rider.kind
            : null;
    bubble = {
      who,
      text: pickRandom(
        star !== null ? GUEST_HELLO[star] : ['CAN I BOARD?', 'WHERE DO I SIT?', 'AHOY!'],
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
        : pickRandom(['LOVELY BOAT.', 'AHOY!', 'COMFY!']);
    bubble = { who, text, angry: false, life: 2 };
    sfx.cheer();
  }
}

function afterTally(): void {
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
      if (tally !== null && tally.logged.length > 0) pop('LOGGED!', W / 2, 26, '#9fd8ff');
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
  drawWater();
  drawShore();
  if (phase !== 'tally' && phase !== 'over') drawShip();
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
      const target = seatAt(held.x, held.y - 6);
      if (target >= 0) drawSeatGlow(target, '#ffd257');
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

function drawWater(): void {
  paint('#2a6f9a', 0, 0, W, H);
  // drifting ripples; they stream past faster while the ship is under way
  const speed = phase === 'sail' ? 60 : 3;
  const drift = reduceMotion ? 0 : clock * speed;
  for (let i = 0; i < 46; i++) {
    const x = (i * 37) % W,
      y = Math.floor((i * 53 + drift) % H),
      len = 3 + (i % 4);
    paint(i % 3 === 0 ? '#5aa3cf' : '#3f86b3', x, y, len, 1);
  }
}

/** The far shore up top: green hills, Fuji's snowy cap, and the red torii standing in the lake. */
function drawShore(): void {
  paint('#2f5a3a', 0, 0, W, 9);
  for (let x = 0; x < W; x++) {
    const hill = Math.round(3 + Math.sin(x * 0.09) * 2 + Math.sin(x * 0.23) * 1.5);
    paint('#3f7a4a', x, 0, 1, 9 + hill);
  }
  // Fuji, far behind
  for (let row = 0; row < 12; row++) {
    const half = 3 + row * 2;
    paint(row < 5 ? '#f4f7ff' : '#6b7fa8', 100 - half, row - 2, half * 2, 1);
  }
  // the torii in the water, by the shore
  const tx = 16,
    ty = 14;
  paint('#000', tx - 1, ty - 1, 16, 4);
  paint('#d8343c', tx, ty, 14, 2);
  paint('#d8343c', tx + 1, ty + 4, 12, 1);
  paint('#d8343c', tx + 2, ty + 2, 2, 12);
  paint('#d8343c', tx + 10, ty + 2, 2, 12);
  paint('#5aa3cf', tx + 1, ty + 14, 4, 1);
  paint('#5aa3cf', tx + 9, ty + 14, 4, 1);
}

/** Half the hull's width at height y (in ship coordinates). */
function hullHalf(y: number): number {
  if (y < BOW_END)
    return Math.round(4 + (HULL_HALF - 4) * Math.sqrt((y - BOW_TIP) / (BOW_END - BOW_TIP)));
  if (y > STERN - 6) return HULL_HALF - Math.round(Math.pow(y - (STERN - 6), 2) / 3);
  return HULL_HALF;
}

function drawShip(): void {
  const dy = Math.round(shipDy);
  // wake behind the stern while sailing
  if (phase === 'sail' && !reduceMotion) {
    for (let i = 0; i < 12; i++) {
      const spread = i * 3;
      paint('#d8f0ff', SHIP_CX - 40 - spread + ((i * 7) % 5), STERN + dy + i * 6, 6, 1);
      paint('#d8f0ff', SHIP_CX + 34 + spread - ((i * 5) % 5), STERN + dy + i * 6, 6, 1);
    }
  }
  for (let y = BOW_TIP; y <= STERN; y++) {
    const half = hullHalf(y),
      sy = y + dy;
    if (sy < -2 || sy > H) continue;
    paint('#1a0a0c', SHIP_CX - half - 1, sy, half * 2 + 2, 1);
    paint('#a8262e', SHIP_CX - half, sy, half * 2, 1);
    if (half > 3) paint('#e0b040', SHIP_CX - half + 2, sy, half * 2 - 4, 1);
    if (half > 5) {
      paint('#b07a44', SHIP_CX - half + 4, sy, half * 2 - 8, 1);
      // deck planks run bow to stern
      for (let x = SHIP_CX - half + 4; x < SHIP_CX + half - 4; x++)
        if ((x - SHIP_CX) % 7 === 0) paint('#94633a', x, sy, 1, 1);
    }
  }
  // the gold figurehead at the bow and the captain's cabin roof at the stern
  paint('#000', SHIP_CX - 3, BOW_TIP - 5 + dy, 6, 7);
  paint('#e0b040', SHIP_CX - 2, BOW_TIP - 4 + dy, 4, 5);
  paint('#fff3a0', SHIP_CX - 1, BOW_TIP - 4 + dy, 1, 1);
  paint('#5a141a', SHIP_CX - 50, 142 + dy, 100, 6);
  paint('#e0b040', SHIP_CX - 50, 142 + dy, 100, 1);
  paint('#e0b040', SHIP_CX - 50, 147 + dy, 100, 1);
  // the aisle runner
  paint('#7a2234', 73, 44 + dy, 14, 97);
  paint('#e0b040', 73, 44 + dy, 1, 97);
  paint('#e0b040', 86, 44 + dy, 1, 97);
  for (let seat = 0; seat < SEATS; seat++) drawSeat(seat);
  // two masts in the aisle, the front one flying the skull and crossbones
  drawMast(SHIP_CX, 82 + dy, true);
  drawMast(SHIP_CX, 129 + dy, false);
}

function drawMast(x: number, y: number, flag: boolean): void {
  paint('#000', x - 4, y - 4, 8, 8);
  paint('#5a3a1e', x - 3, y - 3, 6, 6);
  paint('#8a5a30', x - 2, y - 3, 3, 2);
  if (!flag) return;
  const wave = reduceMotion ? 0 : Math.round(Math.sin(clock * 6));
  paint('#000', x + 3, y - 12 + wave, 11, 8);
  paint('#1a1a22', x + 4, y - 11 + wave, 9, 6);
  paint('#f4f0e0', x + 7, y - 10 + wave, 3, 3); // skull
  paint('#1a1a22', x + 7, y - 9 + wave, 1, 1);
  paint('#1a1a22', x + 9, y - 9 + wave, 1, 1);
  paint('#f4f0e0', x + 6, y - 7 + wave, 1, 1);
  paint('#f4f0e0', x + 10, y - 7 + wave, 1, 1);
  paint('#000', x + 3, y - 12, 1, 9); // pole
}

function drawSeat(seat: number): void {
  const box = seatBox(seat),
    x = box.x,
    y = box.y;
  paint('#000', x, y + 2, SEAT_W, SEAT_H - 2);
  paint('#e0b040', x + 1, y + 3, SEAT_W - 2, SEAT_H - 4);
  paint('#8f2430', x + 2, y + 4, SEAT_W - 4, SEAT_H - 6);
  paint('#b8404a', x + 3, y + 5, SEAT_W - 6, 2);
  // the seat back
  paint('#000', x, y, SEAT_W, 4);
  paint('#5a141a', x + 1, y + 1, SEAT_W - 2, 2);
  if (phase !== 'board') return;
  const who = seatMap(seating)[seat] ?? -1;
  if (who >= 0) drawSeatGlow(seat, moods[who]?.happy === true ? '#8fd14f' : '#ff5a4a');
  else if (selected >= 0) drawSeatGlow(seat, 'rgba(255,210,87,.6)');
}

function drawSeatGlow(seat: number, color: string): void {
  const box = seatBox(seat);
  paint(color, box.x - 1, box.y - 1, SEAT_W + 2, 1);
  paint(color, box.x - 1, box.y + SEAT_H, SEAT_W + 2, 1);
  paint(color, box.x - 1, box.y - 1, 1, SEAT_H + 2);
  paint(color, box.x + SEAT_W, box.y - 1, 1, SEAT_H + 2);
}

function drawPier(): void {
  paint('#000', 0, PIER_TOP - 1, W, H - PIER_TOP + 1);
  paint('#9a6a3a', 0, PIER_TOP, W, H - PIER_TOP);
  for (let y = PIER_TOP + 5; y < H; y += 6) paint('#7a4f2a', 0, y, W, 1);
  for (let i = 0; i < 9; i++)
    paint('#6a4022', (i * 41 + 13) % W, PIER_TOP + 2 + ((i * 17) % 40), 3, 1);
  // mooring posts
  for (const x of [4, W - 8]) {
    paint('#000', x - 1, PIER_TOP - 4, 6, 6);
    paint('#5a3a1e', x, PIER_TOP - 3, 4, 4);
  }
}

/** Shibuya Scramble's crow, perched on the mooring post; it flies off when the horn goes. */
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
  paint('#000', x - 1, y, 6, 6);
  paint('#1a1a28', x, y + 1, 4, 4);
  paint('#000', x - 2, y + 1, 2, 2); // head, looking at the ship
  paint('#ffd257', x - 3, y + 2, 1, 1); // beak
  paint('#fff3dc', x - 1, y + 1, 1, 1); // eye
  if (flying) paint('#000', x, flap ? y - 3 : y + 5, 4, 2); // wing
}

/** One passenger, centred on x with the top of the sprite at y. */
function drawRider(rider: Rider, x: number, y: number, face: Face, picked: boolean): void {
  const kid = rider.kind === 'kid',
    top = kid ? y + 3 : y,
    headW = kid ? 7 : 8,
    headX = x - Math.floor(headW / 2),
    headY = top + 2,
    bodyW = kid ? 10 : 12,
    bodyX = x - bodyW / 2,
    bodyY = headY + headW - 1,
    bodyH = y + 17 - bodyY;
  const shirt: Record<Kind, [string, string]> = {
    tourist: ['#2fb5a8', '#ff8fb8'],
    local: ['#2a3550', '#f4f0e0'],
    kid: ['#7ad04a', '#ffd257'],
    granny: ['#b08ad0', '#f4f0e0'],
    him: ['#1d1d22', '#3a3a44'],
    her: ['#26304f', '#3a4670'],
    rabbi: ['#16161c', '#f4f0e0'],
    deer: ['#c08452', '#f4e8d0'],
    hiro: ['#2a3550', '#e8dcc0'],
  };
  const [cloth, trim] = shirt[rider.kind];
  if (picked) {
    const bob = reduceMotion ? 0 : Math.round(Math.sin(clock * 8));
    paint('#ffd257', x - 1, y - 6 + bob, 3, 2);
    paint('#ffd257', x, y - 4 + bob, 1, 1);
  }
  // body
  paint('#000', bodyX - 1, bodyY - 1, bodyW + 2, bodyH + 1);
  paint(cloth, bodyX, bodyY, bodyW, bodyH);
  if (rider.kind === 'tourist') {
    paint(trim, bodyX + 2, bodyY + 2, 1, 1);
    paint(trim, bodyX + bodyW - 3, bodyY + 4, 1, 1);
    paint('#111', x - 2, bodyY + 3, 4, 3); // camera
    paint('#9aa4b0', x - 1, bodyY + 4, 2, 1);
  } else if (rider.kind === 'local') {
    paint(trim, x - 1, bodyY, 2, 3); // shirt collar
    paint('#d8343c', x - 1, bodyY + 1, 1, 4); // tie
  } else if (rider.kind === 'kid') {
    paint(trim, bodyX, bodyY + 3, bodyW, 1); // stripe
  } else if (rider.kind === 'granny') {
    for (let i = 0; i < 3; i++) paint(trim, x - 2 + i * 2, bodyY + 1, 1, 1); // pearls
  } else if (rider.kind === 'rabbi') {
    paint(trim, x - 1, bodyY, 2, 4); // white shirt
  } else if (rider.kind === 'hiro') {
    paint(trim, bodyX + 2, bodyY + 4, bodyW - 4, bodyH - 4); // apron
    paint('#000', bodyX + bodyW - 1, bodyY - 1, 6, 6); // his uchiwa fan
    paint('#e8dcc0', bodyX + bodyW, bodyY, 4, 4);
    paint('#d8343c', bodyX + bodyW + 1, bodyY + 1, 2, 2);
  } else if (rider.kind === 'deer') {
    paint(trim, bodyX + 2, bodyY + 2, 1, 1); // spots
    paint(trim, bodyX + 7, bodyY + 3, 1, 1);
    paint(trim, bodyX + 4, bodyY + 5, 1, 1);
  }
  // head
  paint('#000', headX - 1, headY - 1, headW + 2, headW + 1);
  paint(rider.skin, headX, headY, headW, headW);
  const hair = rider.kind === 'granny' ? '#d8d8e0' : rider.kind === 'him' ? '#3a2516' : '#2a1a10';
  if (rider.kind === 'deer') {
    paint('#000', headX - 4, headY, 4, 4); // ears
    paint('#000', headX + headW, headY, 4, 4);
    paint('#a86a3c', headX - 3, headY + 1, 3, 2);
    paint('#a86a3c', headX + headW, headY + 1, 3, 2);
    paint('#f4e8d0', x - 2, headY + 5, 4, 3); // muzzle
  } else paint(hair, headX, headY, headW, 2);
  if (rider.kind === 'granny' || rider.kind === 'her') {
    paint('#000', x - 2, headY - 4, 4, 3);
    paint(hair, x - 1, headY - 3, 2, 2); // bun
  }
  if (rider.kind === 'her') {
    paint(hair, headX, headY, 1, 6); // hair down the sides
    paint(hair, headX + headW - 1, headY, 1, 6);
  }
  drawFace(x, headY, face, rider.kind === 'granny');
  if (rider.kind === 'him') {
    paint('#3a2516', x - 2, headY + 4, 4, 1); // the moustache
    paint('#000', headX, headY - 1, headW, 2); // sunglasses pushed up
    paint('#9fd8ff', headX + 1, headY - 1, 1, 1);
    paint('#9fd8ff', headX + headW - 3, headY - 1, 1, 1);
  } else if (rider.kind === 'rabbi') {
    const beard = '#1a1010';
    paint(beard, headX, headY + 4, 2, 4);
    paint(beard, headX + headW - 2, headY + 4, 2, 4);
    paint(beard, headX, headY + 7, headW, 1);
    paint(beard, headX + 1, headY + 8, headW - 2, 2);
    paint('#000', x - 7, headY, 14, 2); // black hat
    paint('#000', headX, headY - 4, headW, 5);
    paint('#22222a', headX + 1, headY - 3, headW - 2, 2);
  } else if (rider.kind === 'hiro') {
    paint('#000', headX - 1, headY - 3, headW + 2, 5); // navy beanie
    paint('#2a3550', headX, headY - 2, headW, 3);
    paint('#3a4a70', headX, headY, headW, 1);
  }
  if (rider.hat !== 'none') {
    const [main, shade] = HAT_COLOURS[rider.hat];
    const brim = headW + 4;
    paint('#000', x - brim / 2 - 1, headY, brim + 2, 3);
    paint(main, x - brim / 2, headY + 1, brim, 1);
    paint('#000', headX, headY - 4, headW, 5);
    paint(main, headX + 1, headY - 3, headW - 2, 3);
    paint(shade, headX + 1, headY - 1, headW - 2, 1);
  }
  if (face === 'grumpy') {
    // a little red storm cloud of mood
    const puff = reduceMotion ? 0 : Math.round(Math.sin(clock * 5 + x));
    paint('#000', x + 3, headY - 7 + puff, 7, 5);
    paint('#ff5a4a', x + 4, headY - 6 + puff, 5, 3);
    paint('#ffb7a8', x + 5, headY - 6 + puff, 2, 1);
  }
}

function drawFace(x: number, headY: number, face: Face, glasses: boolean): void {
  const eyeY = headY + 3,
    mouthY = headY + 5,
    ink = '#2a1a10';
  if (glasses) {
    paint('#9fd8ff', x - 3, eyeY, 2, 1);
    paint('#9fd8ff', x + 1, eyeY, 2, 1);
  }
  paint(ink, x - 2, eyeY, 1, 1);
  paint(ink, x + 1, eyeY, 1, 1);
  if (face === 'happy') {
    paint(ink, x - 2, mouthY, 1, 1);
    paint(ink, x + 1, mouthY, 1, 1);
    paint(ink, x - 1, mouthY + 1, 2, 1);
  } else if (face === 'grumpy') {
    paint(ink, x - 1, mouthY, 2, 1);
    paint(ink, x - 2, mouthY + 1, 1, 1);
    paint(ink, x + 1, mouthY + 1, 1, 1);
    paint(ink, x - 3, eyeY - 2, 1, 1); // cross eyebrows
    paint(ink, x - 2, eyeY - 1, 1, 1);
    paint(ink, x + 2, eyeY - 2, 1, 1);
    paint(ink, x + 1, eyeY - 1, 1, 1);
  } else paint(ink, x - 1, mouthY + 1, 2, 1);
}

/** The line between the ship and the pier: what to do next, or what this voyage brings. */
function drawRibbon(): void {
  let text: string;
  const secret = active.length - active.filter((rule) => logged.has(rule.id)).length;
  const newRule = voyage <= runRules.length;
  if (introTimer > 2 && guest !== null) text = GUEST_INTRO[guest];
  else if (introTimer > 0 && voyage > 1)
    text = newRule
      ? 'A NEW FUSS IS ON BOARD!'
      : String(secret) + (secret === 1 ? ' RULE STILL SECRET' : ' RULES STILL SECRET');
  else if (aboard() < load.length) text = 'DRAG EVERYONE ONTO A SEAT';
  else if (smiling() < load.length) text = 'GRUMPY? TAP THEM TO HEAR WHY';
  else text = 'ALL SMILES! PRESS SAIL';
  paint('#000', 0, PIER_TOP - 8, W, 8);
  paint('#5a141a', 0, PIER_TOP - 7, W, 6);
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

/** The voyage's result on the open water once the ship has gone. */
function drawTally(t: Tally): void {
  const logLines = t.logged.reduce((n, rule) => n + wrap(rule.log, 26).length, 0);
  const rows =
    1 + (t.aboard < t.total ? 1 : 0) + (t.perfect ? 2 : 0) + (t.logged.length > 0 ? 1 : 0);
  const x = 14,
    y = 34,
    w = W - 28,
    h = 52 + rows * 8 + logLines * 6 + t.logged.length;
  paint('#000', x - 1, y - 1, w + 2, h + 2);
  paint('#12263a', x, y, w, h);
  paint('#fff3dc', x + 1, y + 1, w - 2, 1);
  drawText('VOYAGE ' + String(voyage) + ' SAILS!', W / 2, y + 6, '#ffd257', 6, 'center');
  const lines: [string, string][] = [];
  lines.push([
    'SMILES ' + String(t.smiles) + '/' + String(t.total),
    '+' + String(t.smiles * PER_SMILE),
  ]);
  if (t.aboard < t.total) lines.push(['LEFT ON THE PIER ' + String(t.total - t.aboard), '']);
  if (t.perfect) {
    lines.push(['ALL SMILING', '+' + String(ALL_SMILING)]);
    lines.push([
      'EARLY ' + String(t.secondsLeft) + 's',
      '+' + String(t.secondsLeft * PER_SECOND_LEFT),
    ]);
  }
  if (t.logged.length > 0) lines.push(['NEW IN THE LOG', '+' + String(t.logged.length * PER_LOG)]);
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
  drawText('TOTAL ' + String(score), W / 2, y + h - 24, '#ffd257', 5, 'center');
  if (phaseTime > 0.8 && (reduceMotion || Math.floor(clock * 2) % 2 === 0))
    drawText(
      voyage >= VOYAGES ? 'TAP FOR THE LOGBOOK' : 'TAP FOR THE NEXT VOYAGE',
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
  for (const word of text.split(' ')) {
    if (line.length > 0 && line.length + 1 + word.length > width) {
      lines.push(line);
      line = word;
    } else line = line.length > 0 ? line + ' ' + word : word;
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
    beep(1319, 0.25, 'sine', 0.05);
    beep(1319, 0.25, 'sine', 0.04, 0, 0.3);
  },
  page(): void {
    beep(500, 0.04, 'triangle', 0.03, 200);
  },
  horn(): void {
    beep(98, 0.9, 'sawtooth', 0.07);
    beep(147, 0.9, 'sawtooth', 0.05);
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
