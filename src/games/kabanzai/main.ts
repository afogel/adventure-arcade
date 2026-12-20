// Kabanzai!: game code. Built into one inline script by tools/build-games.mjs.
//
// Checkout morning, four times over: a daypack in Tokyo, a backpack in Hakone, a suitcase in
// Kyoto, then everything at once for the flight home. Things to pack come one at a time, like
// the pieces of a falling-blocks game, but the bags are three layers deep: a thing dropped in
// lands on whatever is under it, and can be turned and tipped over first. The rules of what may
// touch what are in rules.ts and the pictures in art.ts. This file runs top to bottom as:
// config, state, stages, packing, input, per-frame update, drawing, menus, sounds.
import { unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, prefersReducedMotion } from '../engine/draw';
import { buttonById, byId, canvasById, context2d } from '../engine/dom';
import { worldPoint } from '../engine/input';
import type { Point } from '../engine/input';
import { startLoop } from '../engine/loop';
import {
  reportProgress,
  reportScore,
  bestScore,
  onLevelPick,
  levelLabel,
  stored,
} from '../engine/arcade';
import type { Level as ArcadeLevel } from '../engine/arcade';
import { CELL, LIFT, SHIFT_X, cellTop, drawElevation, drawPile, drawShell, drawStar } from './art';
import type { DrawPileOptions, KabanzaiSprites, Mark, Shown } from './art';
import { ITEMS_IMG, ROOM_IMG } from './assets';
import { LANG } from '../engine/i18n';
import { t as tr } from './i18n';
import { sfx } from './sfx';
import {
  BOOSTER_POINTS,
  POINTS,
  compressBag,
  extent,
  fillOf,
  fitsSomewhere,
  judge,
  landing,
  load,
  nearFullCells,
  praiseFor,
  starThresholds,
  starsFor,
  streakBonus,
  suggestMove,
  tallyOf,
  tipped,
  turned,
} from './rules';
import type {
  BagSize,
  BoosterId,
  Cell,
  Kind,
  Packed,
  StarThresholds,
  Suggestion,
  Tally,
  Verdict,
} from './rules';

/* ---------- config ---------- */

const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 100000;

interface Level extends ArcadeLevel {
  /** How much of the bags' room the things to pack fill. */
  share: number;
  /** Seconds on the clock for each thing. */
  perThing: number;
  /** Whether the things come in an order that packs well as it is. */
  inOrder: boolean;
}

const LEVELS: readonly [Level, Level, Level] = [
  { n: tr('WEEKENDER'), m: 1, share: 0.66, perThing: 7, inOrder: true },
  { n: tr('BACKPACKER'), m: 1.5, share: 0.78, perThing: 5.5, inOrder: false },
  { n: tr('OVERPACKER'), m: 2, share: 0.9, perThing: 4.5, inOrder: false },
];

interface BagSpec {
  look: 'pack' | 'case';
  name: string;
  size: BagSize;
}
interface Stage {
  place: string;
  what: string;
  tip: string;
  bags: readonly BagSpec[];
}

const STAGES: readonly Stage[] = [
  {
    place: tr('TOKYO'),
    what: tr('PACK THE DAYPACK'),
    tip: tr('DRAG THINGS IN. A LAYER WITH NO GAPS IS A BONUS.'),
    bags: [{ look: 'pack', name: tr('DAYPACK'), size: { w: 4, d: 4, h: 2 } }],
  },
  {
    place: tr('HAKONE'),
    what: tr('PACK THE BACKPACK'),
    tip: tr('TIP TALL THINGS OVER. KEEP CLEAN CLOTHES OFF DIRTY ONES.'),
    bags: [{ look: 'pack', name: tr('BACKPACK'), size: { w: 4, d: 5, h: 3 } }],
  },
  {
    place: tr('KYOTO'),
    what: tr('PACK THE SUITCASE'),
    tip: tr('WRAP FRAGILE THINGS IN CLOTHES. NOTHING HARD ON TOP.'),
    bags: [{ look: 'case', name: tr('SUITCASE'), size: { w: 5, d: 6, h: 3 } }],
  },
  {
    place: tr('FLIGHT HOME'),
    what: tr('PACK EVERYTHING'),
    tip: tr('TWO BAGS, ONE TAXI. DIRTY IN ONE, CLEAN IN THE OTHER?'),
    bags: [
      { look: 'pack', name: tr('BACKPACK'), size: { w: 4, d: 4, h: 3 } },
      { look: 'case', name: tr('SUITCASE'), size: { w: 5, d: 6, h: 3 } },
    ],
  },
];

// the screen, in world pixels
const BAGS_BOTTOM = 127,
  BAG_GAP = 18,
  TRAY_TOP = 148,
  HAND_X = 34,
  HAND_Y = 181,
  ELEV_X = 77,
  ELEV_Y = 183,
  /** How far above a finger the thing it is carrying is aimed, so the finger doesn't hide it. */
  FINGER = 16;
const INTRO_TIME = 5,
  ZIP_TIME = 1.1,
  FEVER_SECONDS = 8,
  FEVER_GOAL = 5,
  IDLE_HINT_DELAY = 4.5,
  CASCADE_BONUS = 150,
  MAX_BOOST = 3;

type Phase = 'title' | 'intro' | 'play' | 'zip' | 'tally' | 'over';

/** A thing waiting to be packed, the way up it is being held. */
interface Item {
  kind: Kind;
  cells: Cell[];
}
/** A thing in a bag, with its cells where they are in the bag. */
interface Stowed extends Packed {
  where: Cell[];
}
interface Bag {
  spec: BagSpec;
  left: number;
  top: number;
  packed: Stowed[];
  verdict: Verdict;
  /** Seconds left of the flash a completed layer gives. */
  flash: number;
}
interface Hover {
  bag: number;
  x: number;
  y: number;
}
interface Popup {
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
}
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}
interface Banner {
  text: string;
  color: string;
  life: number;
  maxLife: number;
}
interface DropAnim {
  offset: number;
  vel: number;
}

/* ---------- the page ---------- */

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.scale(SCALE, SCALE);
ctx.imageSmoothingEnabled = false;
const scoreEl = byId('score'),
  clockEl = byId('clock'),
  layersEl = byId('layers'),
  boostsEl = byId('boosts'),
  pad = byId('pad'),
  titleOverlay = byId('title'),
  tallyOverlay = byId('tally'),
  overOverlay = byId('over'),
  turnButton = buttonById('turn'),
  tipButton = buttonById('tip'),
  zipButton = buttonById('zip'),
  undoButton = buttonById('undo'),
  laterButton = buttonById('later'),
  squishButton = buttonById('squish'),
  wrapButton = buttonById('wrap'),
  pouchButton = buttonById('pouch'),
  squishCountEl = byId('squish-n'),
  wrapCountEl = byId('wrap-n'),
  pouchCountEl = byId('pouch-n');
const layerButtons = [...layersEl.querySelectorAll<HTMLButtonElement>('.lyr')];
const reduceMotion = prefersReducedMotion();
const bestStore = bestScore('kabanzai.best');
const starStore = stored('kabanzai.stars');
const sprites: KabanzaiSprites = { room: img(ROOM_IMG), items: img(ITEMS_IMG) };

/* ---------- state ---------- */

let phase: Phase = 'title';
let phaseTime = 0;
let clock = 0;
let level: Level = LEVELS[0];
let stageIndex = 0;
let bags: Bag[] = [];
let queue: Item[] = [];
/** The bag each thing went into, in the order they were packed, for UNDO. */
let history: number[] = [];
let hover: Hover | null = null;
/** Active layer slice view (0..h-1), or null to show all layers. */
let viewLayer: number | null = null;
/** A finger or the mouse button down on the canvas: where, where it began, and how far it went. */
let drag: { at: Point; from: Point; touch: boolean } | null = null;
let secondsLeft = 0;
let score = 0;
let stageWorth = 0;
let stageBonus = 0;
let stageVacuumed = 0;
let bestSoFar = bestStore.read();
let bestStars = readBestStars();
let streak = 0;
let bestStreak = 0;
let feverTime = 0;
let feverCharge = 0;
let thresholds: StarThresholds = [200, 400, 800];
let starsEarned: 0 | 1 | 2 | 3 = 0;
let runStars = 0;
let boosts: Record<BoosterId, number> = { squish: 1, wrap: 1, pouch: 1 };
let popups: Popup[] = [];
let sparks: Spark[] = [];
let banner: Banner | null = null;
let shake = 0;
let anims = new WeakMap<Stowed, DropAnim>();
let idleTime = 0;
let idleHint: Suggestion | null = null;
/** True when the thing in hand has nowhere to go, any way up. */
let stuck = false;
/** Seconds left in which a second press of ZIP leaves things behind. */
let zipArmed = 0;
let lastTally: Tally | null = null;
let hint = '';
let hintTime = 0;
// the whole run, for the last screen
let run = { things: 0, packed: 0, left: 0, cracked: 0, smelly: 0, spotless: 0 };

function readBestStars(): number {
  const raw = starStore.read();
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : 0;
}

function maxBagHeight(): number {
  let max = 2;
  for (const bag of bags) max = Math.max(max, bag.spec.size.h);
  return max;
}

function updateLayersUi(): void {
  const show = phase === 'intro' || phase === 'play';
  layersEl.hidden = !show;
  const maxH = maxBagHeight();
  for (const btn of layerButtons) {
    const raw = btn.dataset['layer'];
    if (raw === 'all') {
      btn.classList.toggle('on', viewLayer === null);
    } else {
      const idx = Number(raw);
      btn.hidden = idx >= maxH;
      btn.classList.toggle('on', viewLayer === idx);
    }
  }
}

function setViewLayer(next: number | null): void {
  const maxH = maxBagHeight();
  const clamped = next !== null && next >= 0 && next < maxH ? next : null;
  viewLayer = clamped;
  updateLayersUi();
}

function setPhase(next: Phase): void {
  phase = next;
  phaseTime = 0;
}

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = out[i],
      b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
}

/* ---------- stages ---------- */

function startGame(): void {
  unlockAudio();
  score = 0;
  stageIndex = 0;
  runStars = 0;
  bestStreak = 0;
  boosts = { squish: 1, wrap: 1, pouch: 1 };
  run = { things: 0, packed: 0, left: 0, cracked: 0, smelly: 0, spotless: 0 };
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  tallyOverlay.hidden = true;
  startStage();
}

function startStage(): void {
  const stage = STAGES[stageIndex] ?? STAGES[0];
  if (stage === undefined) return;
  const sizes = stage.bags.map((spec) => spec.size);
  const totalFloor =
    stage.bags.reduce((sum, spec) => sum + spec.size.w * CELL, 0) +
    BAG_GAP * (stage.bags.length - 1);
  const maxShiftX = Math.max(...stage.bags.map((spec) => spec.size.h * SHIFT_X));
  let left = Math.round((W - totalFloor + maxShiftX) / 2);
  bags = stage.bags.map((spec) => {
    const bag: Bag = {
      spec,
      left,
      top: BAGS_BOTTOM - spec.size.d * CELL,
      packed: [],
      verdict: judge(spec.size, []),
      flash: 0,
    };
    left += spec.size.w * CELL + BAG_GAP;
    return bag;
  });
  let things = load(sizes, stageIndex, level.share, Math.random);
  if (level.inOrder) {
    // nearly the order that is known to work: only neighbours change places
    for (let i = 0; i + 1 < things.length; i += 2) {
      const a = things[i],
        b = things[i + 1];
      if (a !== undefined && b !== undefined && Math.random() < 0.5) {
        things[i] = b;
        things[i + 1] = a;
      }
    }
  } else things = shuffled(things);
  thresholds = starThresholds(things);
  starsEarned = 0;
  queue = things.map((kind) => ({ kind, cells: [...kind.cells] }));
  history = [];
  hover = null;
  viewLayer = null;
  drag = null;
  popups = [];
  sparks = [];
  banner = null;
  shake = 0;
  anims = new WeakMap<Stowed, DropAnim>();
  streak = 0;
  feverTime = 0;
  feverCharge = 0;
  idleTime = 0;
  idleHint = null;
  zipArmed = 0;
  stageWorth = 0;
  stageBonus = 0;
  stageVacuumed = 0;
  boosts = {
    squish: Math.min(MAX_BOOST, Math.max(1, boosts.squish)),
    wrap: Math.min(MAX_BOOST, Math.max(1, boosts.wrap)),
    pouch: Math.min(MAX_BOOST, Math.max(1, boosts.pouch)),
  };
  lastTally = null;
  secondsLeft = Math.max(45, Math.ceil((queue.length * level.perThing) / 5) * 5);
  run.things += queue.length;
  hintTime = 0;
  checkStuck();
  updateBoostsUi();
  boostsEl.hidden = false;
  pad.hidden = false;
  tallyOverlay.hidden = true;
  setPhase('intro');
  updateLayersUi();
  sfx.arrive();
  updateHud();
}

function beginPacking(): void {
  if (phase !== 'intro') return;
  idleTime = 0;
  idleHint = null;
  setPhase('play');
  updateLayersUi();
  updateBoostsUi();
  sfx.go();
}

function burst(x: number, y: number, color: string, count = 12, speed = 36): void {
  if (reduceMotion) return;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const spd = speed * (0.45 + Math.random() * 0.7);
    const maxLife = 0.38 + Math.random() * 0.28;
    sparks.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 14,
      color,
      life: maxLife,
      maxLife,
      size: Math.random() > 0.4 ? 2 : 1,
    });
  }
}

function showBanner(text: string, color: string, duration = 1.25): void {
  banner = { text, color, life: duration, maxLife: duration };
}

function triggerShake(amount = 2): void {
  if (!reduceMotion) shake = Math.max(shake, amount);
}

function markActive(): void {
  idleTime = 0;
  if (idleHint !== null) {
    idleHint = null;
    updateBoostsUi();
  }
}

function awardBooster(bag: Bag): void {
  const order: readonly BoosterId[] = ['squish', 'wrap', 'pouch'];
  let pick: BoosterId | null = null;
  let lowest = MAX_BOOST;
  for (const id of order) {
    if (boosts[id] < lowest) {
      lowest = boosts[id];
      pick = id;
    }
  }
  if (pick === null) return;
  boosts[pick] += 1;
  pop(tr('+1 BOOST!'), bag, bag.spec.size.w / 2, 0.5, '#ffd257');
  updateBoostsUi();
}

function starMarkerX(targetScore: number): number {
  const barX = 4;
  const barW = W - 8;
  const pct = thresholds[2] > 0 ? clamp(targetScore / thresholds[2], 0, 1) : 1;
  return barX + pct * barW;
}

function checkStars(liveScore: number): void {
  const next = starsFor(liveScore, thresholds);
  if (next !== 0 && next > starsEarned) {
    for (let s = starsEarned + 1; s <= next; s++) {
      const idx = (s - 1) as 0 | 1 | 2;
      const sx = starMarkerX(thresholds[idx]);
      burst(sx, TRAY_TOP + 3.5, '#ffd257', 12, 42);
    }
    starsEarned = next;
    sfx.star(next);
    triggerShake(1.6);
  }
}

function finishStage(): void {
  if (phase !== 'play') return;
  hover = null;
  drag = null;
  idleHint = null;
  zipArmed = 0;
  if (queue.length === 0) {
    const unused = boosts.squish + boosts.wrap + boosts.pouch;
    if (unused > 0) {
      stageBonus += unused * BOOSTER_POINTS.unused;
    }
    showBanner(tr('KABANZAI CRUSH!'), '#ffd257', 1.5);
    for (const bag of bags) {
      const cx = bag.left + (bag.spec.size.w * CELL) / 2;
      const cy = bag.top + (bag.spec.size.d * CELL) / 2;
      burst(cx, cy, '#ffd257', 16, 48);
      burst(cx - 10, cy - 8, '#ff9ab0', 10, 38);
      burst(cx + 10, cy - 6, '#6ce0d8', 10, 38);
    }
    sfx.crush();
  }
  lastTally = tallyOf(
    bags.map((bag) => ({ size: bag.spec.size, packed: bag.packed })),
    queue.length,
    secondsLeft,
  );
  setPhase('zip');
  updateLayersUi();
  boostsEl.hidden = true;
  sfx.zip();
  updateHud();
}

function showTally(): void {
  const tally = lastTally;
  if (tally === null) return;
  const comboExtra = stageBonus + stageVacuumed;
  const stageTotal = tally.total + comboExtra;
  score += stageTotal;
  stageWorth = 0;
  const stageStars = starsFor(stageTotal, thresholds);
  starsEarned = stageStars;
  runStars += stageStars;
  run.packed += tally.packed;
  run.left += tally.left;
  run.cracked += tally.cracked;
  run.smelly += tally.smelly;
  if (tally.spotless) run.spotless += 1;
  reportProgress(stageIndex + 1, STAGES.length);
  byId('tallystars').textContent = '★'.repeat(stageStars) + '☆'.repeat(3 - stageStars);
  const rows: [string, number][] = [
    [tr('PACKED x{n}', { n: tally.packed }), tally.cells * POINTS.cell],
    [tr('FULL LAYERS x{n}', { n: tally.layers }), tally.layers * POINTS.layer],
    [tr('PADDED x{n}', { n: tally.padded }), tally.padded * POINTS.padded],
    [tr('COMBO & BOOSTS'), comboExtra],
    [tr('CRACKED x{n}', { n: tally.cracked }), tally.cracked * POINTS.cracked],
    [tr('SMELLY x{n}', { n: tally.smelly }), tally.smelly * POINTS.smelly],
    [tr('LEFT BEHIND x{n}', { n: tally.left }), tally.left * POINTS.left],
    [tr('EVERYTHING IN!'), tally.everything ? POINTS.everything : 0],
    [tr('{n}s TO SPARE', { n: tally.seconds }), tally.seconds * POINTS.second],
    [tr('SPOTLESS!'), tally.spotless ? POINTS.spotless : 0],
  ];
  const list = byId('tallyrows');
  list.replaceChildren();
  for (const [label, points] of rows) {
    if (points === 0) continue;
    const row = document.createElement('div');
    const name = document.createElement('span');
    name.textContent = label;
    const worth = document.createElement('span');
    worth.textContent = points > 0 ? `+${String(points)}` : String(points);
    worth.className = points > 0 ? 'g' : 'r';
    row.appendChild(name);
    row.appendChild(worth);
    list.appendChild(row);
  }
  const last = stageIndex + 1 >= STAGES.length;
  byId('tallyhead').textContent = tally.spotless
    ? tr('KABANZAI!')
    : tally.everything
      ? tr('ZIPPED!')
      : tr('CHECKOUT!');
  byId('tallytotal').textContent = String(stageTotal);
  byId('next').textContent = last ? tr('TO THE AIRPORT') : tr('NEXT STOP');
  boostsEl.hidden = true;
  pad.hidden = true;
  tallyOverlay.hidden = false;
  setPhase('tally');
  updateLayersUi();
  sfx.tally(tally.spotless);
  updateHud();
}

function afterTally(): void {
  if (phase !== 'tally') return;
  tallyOverlay.hidden = true;
  stageIndex += 1;
  if (stageIndex < STAGES.length) startStage();
  else endGame();
}

function endGame(): void {
  const final = Math.min(MAX_SCORE, Math.round(score * level.m));
  const rank =
    run.spotless >= STAGES.length
      ? tr('FOLDING GRANDMASTER')
      : run.left === 0
        ? tr('CARRY-ON SENSEI')
        : run.left <= 5
          ? tr('SAT ON THE SUITCASE TO SHUT IT')
          : run.left <= 14
            ? tr('BOUGHT AN EXTRA BAG AT THE AIRPORT')
            : tr('MAILED HALF OF IT HOME');
  const fresh = final > bestSoFar;
  if (fresh) {
    bestSoFar = final;
    bestStore.save(bestSoFar);
  }
  if (runStars > bestStars) {
    bestStars = runStars;
    starStore.save(bestStars);
  }
  byId('verdict').textContent = fresh ? tr('NEW BEST!') : tr('WHEELS UP!');
  byId('final').textContent = String(final);
  byId('rank').textContent = rank;
  byId('overstars').textContent = tr('STARS {n}/{of}', {
    n: runStars,
    of: STAGES.length * 3,
  });
  byId('stats').innerHTML = tr(
    'PACKED {packed}/{things} &middot; CRACKED {cracked} &middot; SMELLY {smelly} &middot; BEST {best}',
    { ...run, best: bestSoFar },
  );
  byId('mode').textContent = levelLabel(level, score);
  boostsEl.hidden = true;
  pad.hidden = true;
  overOverlay.hidden = false;
  setPhase('over');
  updateLayersUi();
  sfx.over(run.left <= 5);
  reportScore(final);
  updateHud();
}

/* ---------- packing ---------- */

function say(text: string, seconds = 2.5): void {
  hint = text;
  hintTime = seconds;
}

function pop(text: string, bag: Bag, x: number, y: number, color: string): void {
  popups.push({
    text,
    x: clamp(bag.left + x * CELL, 24, W - 24),
    y: bag.top + y * CELL - 8 - popups.length * 6,
    color,
    life: 1.4,
  });
}

function hasVulnerableFragile(): boolean {
  return bags.some((bag) =>
    bag.packed.some(
      (thing, idx) =>
        thing.kind.fragile &&
        thing.wrapped !== true &&
        (bag.verdict.cracked[idx] === true || bag.verdict.padded[idx] !== true),
    ),
  );
}

function hasSmellyClothes(): boolean {
  return bags.some((bag) => bag.verdict.smelly.some(Boolean));
}

function updateBoostsUi(): void {
  squishCountEl.textContent = String(boosts.squish);
  wrapCountEl.textContent = String(boosts.wrap);
  pouchCountEl.textContent = String(boosts.pouch);
  squishButton.classList.toggle('off', boosts.squish <= 0);
  wrapButton.classList.toggle('off', boosts.wrap <= 0);
  pouchButton.classList.toggle('off', boosts.pouch <= 0);
  squishButton.classList.toggle('glow', phase === 'play' && stuck && boosts.squish > 0);
  wrapButton.classList.toggle(
    'glow',
    phase === 'play' && boosts.wrap > 0 && hasVulnerableFragile(),
  );
  pouchButton.classList.toggle('glow', phase === 'play' && boosts.pouch > 0 && hasSmellyClothes());
  const reshapeGlow = phase === 'play' && idleHint?.needsReshape === true;
  turnButton.classList.toggle('glow', reshapeGlow);
  tipButton.classList.toggle('glow', reshapeGlow);
}

function checkStuck(): void {
  const item = queue[0];
  stuck =
    item !== undefined &&
    !bags.some((bag) => fitsSomewhere(fillOf(bag.spec.size, bag.packed), item.cells));
  zipButton.classList.toggle('hot', stuck || queue.length === 0);
  undoButton.classList.toggle('off', history.length === 0);
  laterButton.classList.toggle('off', queue.length < 2);
  updateBoostsUi();
}

function liveWorth(): void {
  const base = tallyOf(
    bags.map((bag) => ({ size: bag.spec.size, packed: bag.packed })),
    0,
    0,
    false,
  ).total;
  stageWorth = base + stageBonus + stageVacuumed;
  if (phase === 'play') checkStars(stageWorth);
  updateHud();
}

/** What dropping the thing in hand at `spot` would do. */
interface Preview {
  z: number | null;
  /** What it would spoil, in words, or '' for nothing. */
  warning: string;
  /** Existing packed items that would be cracked/smelled/padded by this drop. */
  highlights: Map<number, string>;
  completesLayer: boolean;
  tooTall: boolean;
}

function stowedAt(item: Item, x: number, y: number, z: number): Stowed {
  return {
    kind: item.kind,
    cells: item.cells,
    x,
    y,
    z,
    where: item.cells.map(([cx, cy, cz]): Cell => [x + cx, y + cy, z + cz]),
  };
}

const countOf = (flags: readonly boolean[]): number => flags.filter(Boolean).length;

function previewAt(spot: Hover): Preview {
  const bag = bags[spot.bag];
  const item = queue[0];
  const highlights = new Map<number, string>();
  if (bag === undefined || item === undefined)
    return { z: null, warning: '', highlights, completesLayer: false, tooTall: false };
  const z = landing(fillOf(bag.spec.size, bag.packed), item.cells, spot.x, spot.y);
  if (z === null) {
    const tooTall = extent(item.cells)[2] > bag.spec.size.h;
    return {
      z,
      warning: tooTall ? tr('OVER LID! TIP IT') : tr('NO ROOM THERE'),
      highlights,
      completesLayer: false,
      tooTall,
    };
  }
  const after = judge(bag.spec.size, [...bag.packed, stowedAt(item, spot.x, spot.y, z)]);
  for (let i = 0; i < bag.packed.length; i++) {
    if (after.cracked[i] === true && bag.verdict.cracked[i] !== true) highlights.set(i, '#ff4a4a');
    else if (after.smelly[i] === true && bag.verdict.smelly[i] !== true)
      highlights.set(i, '#8fe34a');
    else if (after.padded[i] === true && bag.verdict.padded[i] !== true)
      highlights.set(i, '#7be3ff');
  }
  const completesLayer = after.layers > bag.verdict.layers;
  if (countOf(after.cracked) > countOf(bag.verdict.cracked))
    return {
      z,
      warning: tr('THAT WOULD CRACK SOMETHING!'),
      highlights,
      completesLayer,
      tooTall: false,
    };
  if (countOf(after.smelly) > countOf(bag.verdict.smelly))
    return {
      z,
      warning: tr('PEE-YEW! CLEAN WOULD TOUCH DIRTY'),
      highlights,
      completesLayer,
      tooTall: false,
    };
  if (completesLayer)
    return { z, warning: tr('FULL LAYER!'), highlights, completesLayer, tooTall: false };
  return { z, warning: '', highlights, completesLayer, tooTall: false };
}

function drop(): void {
  if (phase !== 'play' || hover === null) return;
  markActive();
  const bag = bags[hover.bag];
  const item = queue[0];
  if (bag === undefined || item === undefined) return;
  const z = landing(fillOf(bag.spec.size, bag.packed), item.cells, hover.x, hover.y);
  if (z === null) {
    sfx.no();
    say(tr('NO ROOM THERE'));
    return;
  }
  const before = bag.verdict;
  const stowed = stowedAt(item, hover.x, hover.y, z);
  anims.set(stowed, { offset: Math.max(0.8, bag.spec.size.h - z + 0.6), vel: 0 });
  bag.packed.push(stowed);
  bag.verdict = judge(bag.spec.size, bag.packed);
  history.push(hover.bag);
  queue.shift();
  const [w] = extent(item.cells);
  const px = hover.x + w / 2,
    py = hover.y;
  const [sparkX, sparkY] = cellTop(bag.left, bag.top, px - 0.5, py, z);
  const more = (now: readonly boolean[], then: readonly boolean[]): number =>
    countOf(now) - countOf(then);
  const crackedMore = more(bag.verdict.cracked, before.cracked) > 0;
  const smellyMore = more(bag.verdict.smelly, before.smelly) > 0;
  const paddedMore = more(bag.verdict.padded, before.padded) > 0;
  const fullLayer = bag.verdict.layers > before.layers;
  const inFever = feverTime > 0;
  let sound: 'put' | 'bad' | 'good' = 'put';
  if (crackedMore) {
    pop(tr('CRACK!'), bag, px, py, '#ff7a6a');
    burst(sparkX + CELL / 2, sparkY + CELL / 2, '#ff7a6a', 10, 32);
    triggerShake(2.2);
    sound = 'bad';
  }
  if (smellyMore) {
    pop(tr('PEE-YEW!'), bag, px, py, '#a8e06a');
    burst(sparkX + CELL / 2, sparkY + CELL / 2, '#8fe34a', 10, 26);
    triggerShake(1.6);
    sound = 'bad';
  }
  if (sound === 'bad') {
    streak = 0;
    feverCharge = 0;
  } else {
    streak += 1;
    bestStreak = Math.max(bestStreak, streak);
    const sb = streakBonus(streak, inFever);
    if (sb > 0) stageBonus += sb;
    if (paddedMore) {
      const pAmt = POINTS.padded;
      pop(tr('PADDED +{n}', { n: pAmt }), bag, px, py, '#9fd8ff');
      burst(sparkX + CELL / 2, sparkY + CELL / 2, '#9fd8ff', 10, 34);
      sound = 'good';
    }
    if (fullLayer) {
      pop(tr('FULL LAYER +{n}', { n: POINTS.layer }), bag, bag.spec.size.w / 2, 0, '#ffd257');
      burst(bag.left + (bag.spec.size.w * CELL) / 2, bag.top + 8, '#ffd257', 16, 44);
      bag.flash = 0.7;
      triggerShake(2.0);
      sound = 'good';
      awardBooster(bag);
    } else if (streak === 5) {
      awardBooster(bag);
    }
    const praise = praiseFor(streak, 1, fullLayer);
    if (praise !== null) {
      showBanner(tr(praise.text), praise.color, fullLayer ? 1.35 : 1.0);
    }
    if (fullLayer || (!inFever && (feverCharge += 1) >= FEVER_GOAL)) {
      feverCharge = 0;
      if (!inFever) {
        feverTime = FEVER_SECONDS;
        showBanner(tr('FEVER x2!'), '#ffd257', 1.3);
        sfx.fever();
        triggerShake(2);
      } else {
        feverTime = Math.min(FEVER_SECONDS + 2, feverTime + 2.5);
      }
    }
  }
  if (sound === 'bad') sfx.bad();
  else if (sound === 'good') sfx.good(streak, feverTime > 0);
  else sfx.put(streak, feverTime > 0);
  if (drag !== null || hover.bag >= bags.length) hover = null;
  else refit();
  checkStuck();
  liveWorth();
  if (queue.length === 0) finishStage();
  else if (stuck) say(tr("WON'T FIT ANYWHERE. LATER, UNDO OR ZIP!"), 4);
}

function useSquish(): void {
  if (phase !== 'play' || boosts.squish <= 0) return;
  markActive();
  const bagIndex =
    hover !== null && bags[hover.bag] !== undefined
      ? hover.bag
      : bags.findIndex((bag) => compressBag(bag.spec.size, bag.packed).removed.length > 0);
  const bag = bagIndex >= 0 ? bags[bagIndex] : undefined;
  if (bag === undefined) {
    sfx.no();
    say(tr('NOTHING TO SQUISH'));
    return;
  }
  const result = compressBag(bag.spec.size, bag.packed);
  if (result.removed.length === 0) {
    sfx.no();
    say(tr('NOTHING TO SQUISH'));
    return;
  }
  boosts.squish -= 1;
  const before = bag.verdict;
  const movedFrom = new Map<Packed, number>();
  for (const m of result.moved) movedFrom.set(m.item, m.fromZ - m.toZ);
  bag.packed = result.kept.map((item): Stowed => {
    const stowed: Stowed = {
      ...item,
      where: item.cells.map(([cx, cy, cz]): Cell => [item.x + cx, item.y + cy, item.z + cz]),
    };
    const dropDist = movedFrom.get(item);
    if (dropDist !== undefined && dropDist > 0) {
      anims.set(stowed, { offset: dropDist, vel: 0 });
    }
    return stowed;
  });
  bag.verdict = judge(bag.spec.size, bag.packed);
  history = [];
  const removedCells = result.removed.reduce((sum, item) => sum + item.cells.length, 0);
  const mult = feverTime > 0 ? 2 : 1;
  const pts = BOOSTER_POINTS.squish * mult;
  stageVacuumed += removedCells * POINTS.cell;
  stageBonus += pts;
  const cx = bag.left + (bag.spec.size.w * CELL) / 2;
  const cy = bag.top + (bag.spec.size.d * CELL) / 2;
  burst(cx, cy, '#6ce0d8', 18, 44);
  pop(tr('VACUUM +{n}', { n: pts }), bag, bag.spec.size.w / 2, 1, '#6ce0d8');
  triggerShake(2.2);
  sfx.squish();
  const cascadeLayer = bag.verdict.layers > before.layers;
  const cascadePad = countOf(bag.verdict.padded) > countOf(before.padded);
  if (cascadeLayer || cascadePad) {
    const cPts = CASCADE_BONUS * mult;
    stageBonus += cPts;
    bag.flash = 0.7;
    showBanner(tr('CASCADE x{n}!', { n: 2 }), '#ffd257', 1.35);
    sfx.cascade(2);
  }
  checkStuck();
  liveWorth();
}

function useWrap(): void {
  if (phase !== 'play' || boosts.wrap <= 0) return;
  markActive();
  let wrappedCount = 0;
  for (const bag of bags) {
    let changed = false;
    for (const thing of bag.packed) {
      if (thing.kind.fragile && thing.wrapped !== true) {
        thing.wrapped = true;
        wrappedCount += 1;
        changed = true;
        const [sx, sy] = cellTop(bag.left, bag.top, thing.x, thing.y, thing.z);
        burst(sx + CELL / 2, sy + CELL / 2, '#ff9ad8', 10, 30);
      }
    }
    if (changed) bag.verdict = judge(bag.spec.size, bag.packed);
  }
  if (wrappedCount === 0) {
    sfx.no();
    say(tr('NO FRAGILE TO WRAP'));
    return;
  }
  boosts.wrap -= 1;
  const pts = BOOSTER_POINTS.wrap * (feverTime > 0 ? 2 : 1);
  stageBonus += pts;
  const targetBag = bags[0];
  if (targetBag !== undefined) {
    pop(tr('WRAPPED +{n}', { n: pts }), targetBag, targetBag.spec.size.w / 2, 1, '#ff9ad8');
  }
  sfx.wrap();
  updateBoostsUi();
  liveWorth();
}

function usePouch(): void {
  if (phase !== 'play' || boosts.pouch <= 0) return;
  markActive();
  let sealedCount = 0;
  for (const bag of bags) {
    let changed = false;
    for (const thing of bag.packed) {
      if (thing.kind.wash === 'dirty' && thing.sealed !== true) {
        thing.sealed = true;
        sealedCount += 1;
        changed = true;
        const [sx, sy] = cellTop(bag.left, bag.top, thing.x, thing.y, thing.z);
        burst(sx + CELL / 2, sy + CELL / 2, '#7ef2d4', 10, 30);
      }
    }
    if (changed) bag.verdict = judge(bag.spec.size, bag.packed);
  }
  if (sealedCount === 0) {
    sfx.no();
    say(tr('NO DIRTY TO SEAL'));
    return;
  }
  boosts.pouch -= 1;
  const pts = BOOSTER_POINTS.pouch * (feverTime > 0 ? 2 : 1);
  stageBonus += pts;
  const targetBag = bags[0];
  if (targetBag !== undefined) {
    pop(tr('SEALED +{n}', { n: pts }), targetBag, targetBag.spec.size.w / 2, 1, '#7ef2d4');
  }
  sfx.pouch();
  updateBoostsUi();
  liveWorth();
}

/** Keeps the hovering thing inside its bag after it has changed shape. */
function refit(): void {
  if (hover === null) return;
  const bag = bags[hover.bag];
  const item = queue[0];
  if (bag === undefined || item === undefined) {
    hover = null;
    return;
  }
  const [w, d] = extent(item.cells);
  hover.x = Math.max(0, Math.min(hover.x, bag.spec.size.w - w));
  hover.y = Math.max(0, Math.min(hover.y, bag.spec.size.d - d));
}

function reshape(change: (cells: readonly Cell[]) => Cell[]): void {
  const item = queue[0];
  if (phase !== 'play' || item === undefined) return;
  markActive();
  item.cells = change(item.cells);
  if (drag !== null) hover = aim(drag.at, drag.touch);
  else refit();
  sfx.turn();
}

function later(): void {
  const item = queue[0];
  if (phase !== 'play' || item === undefined || queue.length < 2) return;
  markActive();
  queue.shift();
  queue.push(item);
  refit();
  checkStuck();
  sfx.later();
}

function undo(): void {
  if (phase !== 'play') return;
  markActive();
  const index = history.pop();
  const bag = index === undefined ? undefined : bags[index];
  const thing = bag?.packed.pop();
  if (bag === undefined || thing === undefined) return;
  bag.verdict = judge(bag.spec.size, bag.packed);
  streak = 0;
  feverCharge = 0;
  queue.unshift({ kind: thing.kind, cells: [...thing.cells] });
  refit();
  checkStuck();
  liveWorth();
  sfx.later();
}

function zip(): void {
  if (phase !== 'play') return;
  markActive();
  if (queue.length > 0 && zipArmed <= 0) {
    zipArmed = 2.5;
    say(tr('LEAVE {n} BEHIND? PRESS ZIP AGAIN', { n: queue.length }), 2.5);
    sfx.turn();
    return;
  }
  finishStage();
}

/* ---------- input ---------- */

/** The cell the thing in hand is over when the pointer is at `point`, if it is over a bag. */
function aim(point: Point, touch: boolean): Hover | null {
  const item = queue[0];
  if (item === undefined) return null;
  const x = point.x,
    y = point.y - (touch ? FINGER : 0);
  const [w, d] = extent(item.cells);
  const zRef = viewLayer ?? 0;
  for (let index = 0; index < bags.length; index++) {
    const bag = bags[index];
    if (bag === undefined) continue;
    const { size } = bag.spec;
    const inside =
      x >= bag.left - size.h * SHIFT_X - 8 &&
      x <= bag.left + size.w * CELL + 8 &&
      y >= bag.top - size.h * LIFT - 10 &&
      y <= bag.top + size.d * CELL + 8;
    if (!inside) continue;
    return {
      bag: index,
      x: Math.max(
        0,
        Math.min(size.w - w, Math.round((x + (zRef + 1) * SHIFT_X - bag.left) / CELL - w / 2)),
      ),
      y: Math.max(
        0,
        Math.min(size.d - d, Math.round((y + (zRef + 1) * LIFT - bag.top) / CELL - d / 2)),
      ),
    };
  }
  return null;
}

const pointOf = (event: PointerEvent): Point => worldPoint(canvas, event, W, H);

canvas.addEventListener('pointerdown', (event) => {
  unlockAudio();
  if (phase === 'intro') {
    beginPacking();
    return;
  }
  if (phase !== 'play') return;
  markActive();
  try {
    canvas.setPointerCapture(event.pointerId);
  } catch {
    /* a pointer made up by a test has nothing to capture */
  }
  const at = pointOf(event);
  const touch = event.pointerType !== 'mouse';
  drag = { at, from: at, touch };
  hover = aim(at, touch);
});
canvas.addEventListener('pointermove', (event) => {
  if (phase !== 'play') return;
  const at = pointOf(event);
  if (drag !== null) {
    markActive();
    drag.at = at;
    hover = aim(at, drag.touch);
  } else if (event.pointerType === 'mouse') {
    const nextHover = aim(at, false);
    if (nextHover !== null) markActive();
    hover = nextHover;
  }
});
function release(event: PointerEvent, cancelled: boolean): void {
  const held = drag;
  drag = null;
  if (held === null || phase !== 'play') return;
  const at = pointOf(event);
  const moved = Math.hypot(at.x - held.from.x, at.y - held.from.y);
  if (cancelled) hover = null;
  else if (hover !== null) drop();
  else if (moved < 4 && at.y > TRAY_TOP && at.x < 100) reshape(turned);
  if (held.touch) hover = null;
}
canvas.addEventListener('pointerup', (event) => {
  release(event, false);
});
canvas.addEventListener('pointercancel', (event) => {
  release(event, true);
});

/** Moves the hovering thing a cell with the keys, starting over the first bag. */
function nudge(dx: number, dy: number): void {
  const item = queue[0];
  if (phase !== 'play' || item === undefined) return;
  markActive();
  if (hover === null) hover = { bag: 0, x: 0, y: 0 };
  else {
    hover.x += dx;
    hover.y += dy;
    const bag = bags[hover.bag];
    const [w] = extent(item.cells);
    // off the side of one bag is onto the next
    if (bag !== undefined && hover.x + w > bag.spec.size.w && hover.bag + 1 < bags.length) {
      hover.bag += 1;
      hover.x = 0;
    } else if (hover.x < 0 && hover.bag > 0) {
      hover.bag -= 1;
      hover.x = 99;
    }
  }
  refit();
}

/* ---------- per-frame update ---------- */

function clockText(): string {
  const whole = Math.max(0, Math.ceil(secondsLeft));
  return `${String(Math.floor(whole / 60))}:${String(whole % 60).padStart(2, '0')}`;
}

function updateHud(): void {
  scoreEl.textContent = String(score + stageWorth).padStart(6, '0');
  const running = phase === 'intro' || phase === 'play' || phase === 'zip';
  clockEl.textContent = running ? clockText() : '';
  clockEl.classList.toggle('late', phase === 'play' && secondsLeft <= 10);
  zipButton.classList.toggle('armed', zipArmed > 0);
}

function update(dt: number): void {
  clock += dt;
  phaseTime += dt;
  hintTime = Math.max(0, hintTime - dt);
  feverTime = Math.max(0, feverTime - dt);
  shake = Math.max(0, shake - dt * 10);
  for (const bag of bags) {
    bag.flash = Math.max(0, bag.flash - dt);
    for (const thing of bag.packed) {
      const anim = anims.get(thing);
      if (anim === undefined) continue;
      if (reduceMotion) {
        anims.delete(thing);
        continue;
      }
      anim.vel -= anim.offset * 120 * dt;
      anim.vel *= Math.pow(0.015, dt);
      anim.offset += anim.vel * dt;
      if (Math.abs(anim.offset) < 0.02 && Math.abs(anim.vel) < 0.1) {
        anims.delete(thing);
      }
    }
  }
  for (const spark of sparks) {
    spark.life -= dt;
    spark.x += spark.vx * dt;
    spark.y += spark.vy * dt;
    spark.vy += 90 * dt;
  }
  sparks = sparks.filter((spark) => spark.life > 0);
  if (banner !== null) {
    banner.life -= dt;
    if (banner.life <= 0) banner = null;
  }
  for (const popup of popups) {
    popup.life -= dt;
    popup.y -= dt * 9;
  }
  popups = popups.filter((popup) => popup.life > 0);
  if (phase === 'intro') {
    if (phaseTime >= INTRO_TIME) beginPacking();
  } else if (phase === 'play') {
    const before = Math.ceil(secondsLeft);
    secondsLeft = Math.max(0, secondsLeft - dt);
    const now = Math.ceil(secondsLeft);
    if (now !== before) {
      if (now <= 10 && now > 0) sfx.tick();
      updateHud();
    }
    if (zipArmed > 0) {
      zipArmed = Math.max(0, zipArmed - dt);
      if (zipArmed === 0) updateHud();
    }
    if (hover === null && drag === null) {
      idleTime += dt;
      const item = queue[0];
      if (idleTime >= IDLE_HINT_DELAY && idleHint === null && item !== undefined) {
        idleHint = suggestMove(
          bags.map((bag) => ({ size: bag.spec.size, packed: bag.packed })),
          item.kind,
          item.cells,
        );
        updateBoostsUi();
      }
    }
    if (secondsLeft <= 0) {
      say(tr('THE TAXI IS HERE!'), 3);
      finishStage();
    }
  } else if (phase === 'zip') {
    if (phaseTime >= ZIP_TIME) showTally();
  }
}

/* ---------- drawing ---------- */

const FONT = '"Press Start 2P",monospace';

/** Words with a one-pixel shadow, squeezed to `fit` pixels when they are longer. */
function write(
  text: string,
  x: number,
  y: number,
  color: string,
  size = 4,
  align: CanvasTextAlign = 'center',
  fit = W - 6,
): void {
  // kana, hangul and Hebrew letters need a pixel more than Latin capitals to be read
  ctx.font = `${String(LANG !== 'en' && size < 5 ? 5 : size)}px ${FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#000';
  ctx.fillText(text, x + 0.5, y + 0.5, fit);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y, fit);
}

function box(color: string, x: number, y: number, w: number, h: number): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

/** The ryokan room: a paper screen along the back, tatami on the floor, the pile's corner below. */
function drawRoom(): void {
  if (sprites.room.complete && sprites.room.naturalWidth > 0) {
    ctx.drawImage(sprites.room, 0, 0, W, TRAY_TOP);
  } else {
    box('#e9dcc0', 0, 0, W, 26);
    for (let x = 0; x < W; x += 20) box('#6b4a2c', x + 9, 0, 1, 24);
    box('#6b4a2c', 0, 11, W, 1);
    box('#4a3220', 0, 24, W, 2);
    box('#b7b07a', 0, 26, W, TRAY_TOP - 26);
    // tatami mats, two to a row, staggered
    for (let row = 0; row * 32 + 26 < TRAY_TOP; row++) {
      const y = 26 + row * 32;
      box('#7e7a4c', 0, y, W, 1);
      for (let x = row % 2 === 0 ? 0 : -40; x < W; x += 80) box('#7e7a4c', x, y, 1, 32);
      for (let line = 4; line < 32; line += 4) box('#aaa36f', 0, y + line, W, 1);
    }
  }
  box('#1d1208', 0, TRAY_TOP - 1, W, 1);
  box('#231a33', 0, TRAY_TOP, W, H - TRAY_TOP);
  box('#ffd257', 0, TRAY_TOP, W, 1);
}

/** Full-width 3-Star Progress + Fever gauge across the top rim of the tray (y = TRAY_TOP..TRAY_TOP+7). */
function drawStarBar(): void {
  const barX = 4;
  const barY = TRAY_TOP + 2;
  const barW = W - 8;
  const barH = 4;
  const inFever = feverTime > 0;
  const fillPct = thresholds[2] > 0 ? clamp(stageWorth / thresholds[2], 0, 1) : 0;
  const filledW = Math.round(barW * fillPct);

  box('#120b1c', barX - 1, barY - 1, barW + 2, barH + 2);
  box('#392c54', barX, barY, barW, barH);
  if (filledW > 0) {
    box(
      inFever ? (Math.floor(clock * 12) % 2 === 0 ? '#ffd257' : '#ff9ad8') : '#ffd257',
      barX,
      barY,
      filledW,
      barH,
    );
    box('#fff9d6', barX, barY, filledW, 1);
  }
  if (inFever) {
    const feverPct = clamp(feverTime / FEVER_SECONDS, 0, 1);
    box('#6ce0d8', barX, barY + barH - 1, Math.round(barW * feverPct), 1);
  }
  const starY = barY + barH / 2;
  const goals: readonly [number, number, number] = thresholds;
  goals.forEach((goal, i) => {
    const sx = i === 2 ? barX + barW - 2 : starMarkerX(goal);
    const earned = starsEarned > i;
    drawStar(ctx, sx, starY, 3.6, earned, earned);
  });
}

function markOf(verdict: Verdict, index: number): Mark {
  if (verdict.cracked[index] === true) return 'cracked';
  if (verdict.smelly[index] === true) return 'smelly';
  if (verdict.padded[index] === true) return 'padded';
  return 'none';
}

/**
 * Landing footprint on the resting surface, vertical drop guide rails, translucent 3D ghost at
 * landing height, pulsing outline, and a compact layer badge.
 */
function drawGhost(bag: Bag, item: Item, spot: Hover, preview: Preview): void {
  const { size } = bag.spec;
  const z = preview.z ?? size.h;
  const badWarning = preview.warning !== '' && !preview.completesLayer;
  const tone =
    preview.z === null
      ? '#ff5a4a'
      : badWarning
        ? '#ffb347'
        : preview.completesLayer
          ? '#ffd257'
          : '#8fe36a';
  const ghost: Shown = {
    kind: item.kind,
    cells: item.cells.map(([cx, cy, cz]): Cell => [spot.x + cx, spot.y + cy, z + cz]),
  };

  // Resting surface height for each unique (cx, cy) column of the piece.
  const fill = fillOf(size, bag.packed);
  const footprint = new Map<string, { x: number; y: number; surfZ: number; minGhostZ: number }>();
  for (const [cx, cy, cz] of ghost.cells) {
    const key = `${String(cx)},${String(cy)}`;
    const existing = footprint.get(key);
    if (existing !== undefined) {
      existing.minGhostZ = Math.min(existing.minGhostZ, cz);
      continue;
    }
    let surfZ = 0;
    for (let sz = size.h - 1; sz >= 0; sz--) {
      if (fill.who[cx + cy * size.w + sz * size.w * size.d] !== -1) {
        surfZ = sz + 1;
        break;
      }
    }
    footprint.set(key, { x: cx, y: cy, surfZ, minGhostZ: cz });
  }

  // Draw landing footprint tiles on the resting surface.
  for (const { x, y, surfZ } of footprint.values()) {
    const fx = bag.left + x * CELL - surfZ * SHIFT_X;
    const fy = bag.top + y * CELL - surfZ * LIFT;
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = tone;
    ctx.fillRect(fx + 1, fy + 1, CELL - 2, CELL - 2);
    ctx.globalAlpha = 0.9;
    ctx.fillRect(fx, fy, 3, 1);
    ctx.fillRect(fx, fy, 1, 3);
    ctx.fillRect(fx + CELL - 3, fy, 3, 1);
    ctx.fillRect(fx + CELL - 1, fy, 1, 3);
    ctx.fillRect(fx, fy + CELL - 1, 3, 1);
    ctx.fillRect(fx, fy + CELL - 3, 1, 3);
    ctx.fillRect(fx + CELL - 3, fy + CELL - 1, 3, 1);
    ctx.fillRect(fx + CELL - 1, fy + CELL - 3, 1, 3);
  }

  // Subtle vertical drop guide rails connecting footprint corners up to the ghost piece.
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = tone;
  ctx.lineWidth = 0.75;
  ctx.save();
  ctx.setLineDash([1.5, 1.5]);
  for (const { x, y, surfZ, minGhostZ } of footprint.values()) {
    if (minGhostZ <= surfZ) continue;
    const fx = bag.left + x * CELL - surfZ * SHIFT_X;
    const fy = bag.top + y * CELL - surfZ * LIFT;
    const gx = bag.left + x * CELL - minGhostZ * SHIFT_X;
    const gy = bag.top + y * CELL - minGhostZ * LIFT;
    for (const [ox, oy] of [
      [1, CELL - 1],
      [CELL - 1, CELL - 1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(fx + ox, fy + oy);
      ctx.lineTo(gx + ox, gy + oy);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Translucent 3D ghost piece at landing height.
  ctx.globalAlpha = preview.z === null ? 0.45 : 0.78;
  drawPile(ctx, [ghost], bag.left, bag.top, 0, { sprites });

  // Pulsing outline round the top of each column.
  ctx.globalAlpha = reduceMotion ? 1 : 0.65 + 0.35 * Math.sin(clock * 9);
  const tops = new Map<string, number>();
  let minTopX = Infinity;
  let maxTopX = -Infinity;
  let minTopY = Infinity;
  for (const [cx, cy, cz] of ghost.cells) {
    const key = `${String(cx)},${String(cy)}`;
    tops.set(key, Math.max(tops.get(key) ?? -1, cz));
  }
  ctx.fillStyle = tone;
  for (const [cx, cy] of ghost.cells) {
    const height = tops.get(`${String(cx)},${String(cy)}`) ?? 0;
    const [sx, sy] = cellTop(bag.left, bag.top, cx, cy, height);
    minTopX = Math.min(minTopX, sx);
    maxTopX = Math.max(maxTopX, sx + CELL);
    minTopY = Math.min(minTopY, sy);
    const flush = (x: number, y: number): boolean =>
      tops.get(`${String(x)},${String(y)}`) === height;
    if (!flush(cx - 1, cy)) ctx.fillRect(sx - 1, sy - 1, 2, CELL + 2);
    if (!flush(cx + 1, cy)) ctx.fillRect(sx + CELL - 1, sy - 1, 2, CELL + 2);
    if (!flush(cx, cy - 1)) ctx.fillRect(sx - 1, sy - 1, CELL + 2, 2);
    if (!flush(cx, cy + 1)) ctx.fillRect(sx - 1, sy + CELL - 1, CELL + 2, 2);
  }
  ctx.globalAlpha = 1;

  // Compact landing layer badge (e.g. L1, L2, L1->L3, or OVER!).
  const [, , h] = extent(item.cells);
  const badge =
    preview.z === null
      ? tr('OVER!')
      : h > 1
        ? `L${String(z + 1)}→L${String(z + h)}`
        : `L${String(z + 1)}`;
  ctx.font = `${String(LANG !== 'en' ? 5 : 4)}px ${FONT}`;
  const bw = Math.min(64, Math.ceil(ctx.measureText(badge).width) + 4);
  const bx = clamp(Math.round((minTopX + maxTopX - bw) / 2), 2, W - bw - 2);
  const by = Math.max(20, Math.round(minTopY - 9));
  box('rgba(23,16,34,0.88)', bx, by, bw, 7);
  write(badge, bx + bw / 2, by + 1.5, tone, 4, 'center', bw - 2);
}

function drawBag(bag: Bag, index: number): void {
  const { size } = bag.spec;
  const w = size.w * CELL;
  const d = size.d * CELL;
  const riseX = size.h * SHIFT_X;
  const riseY = size.h * LIFT;
  const fill = fillOf(size, bag.packed);
  const fullLayers: boolean[] = [];
  for (let z = 0; z < size.h; z++) {
    let full = true;
    for (let i = 0; i < size.w * size.d; i++) {
      if ((fill.who[i + z * size.w * size.d] ?? -1) < 0) full = false;
    }
    fullLayers.push(full);
  }

  drawShell(ctx, bag.spec.look, size, bag.left, bag.top, fullLayers, viewLayer);
  const shown = bag.packed.map((thing, at): Shown => {
    const anim = anims.get(thing);
    return {
      kind: thing.kind,
      cells: thing.where,
      mark: markOf(bag.verdict, at),
      ...(thing.wrapped === true ? { wrapped: true } : {}),
      ...(thing.sealed === true ? { sealed: true } : {}),
      ...(anim !== undefined ? { zOffset: anim.offset } : {}),
    };
  });
  const item = queue[0];
  const preview =
    phase === 'play' && hover !== null && hover.bag === index && item !== undefined
      ? previewAt(hover)
      : null;
  const pileOpts: DrawPileOptions = {
    sprites,
    bagHeight: size.h,
    slice: viewLayer,
    ...(preview !== null ? { highlights: preview.highlights } : {}),
  };
  drawPile(ctx, shown, bag.left, bag.top, reduceMotion ? 0 : clock, pileOpts);

  // Highlight open empty cells on the active slice layer with crisp corner brackets.
  if (viewLayer !== null && viewLayer < size.h) {
    ctx.fillStyle = 'rgba(255,210,87,0.72)';
    for (let y = 0; y < size.d; y++) {
      for (let x = 0; x < size.w; x++) {
        if (fill.who[x + y * size.w + viewLayer * size.w * size.d] !== -1) continue;
        const [ox, oy] = cellTop(bag.left, bag.top, x, y, viewLayer);
        ctx.fillRect(ox + 1, oy + 1, 2, 1);
        ctx.fillRect(ox + 1, oy + 1, 1, 2);
        ctx.fillRect(ox + CELL - 3, oy + 1, 2, 1);
        ctx.fillRect(ox + CELL - 2, oy + 1, 1, 2);
        ctx.fillRect(ox + 1, oy + CELL - 2, 2, 1);
        ctx.fillRect(ox + 1, oy + CELL - 3, 1, 2);
        ctx.fillRect(ox + CELL - 3, oy + CELL - 2, 2, 1);
        ctx.fillRect(ox + CELL - 2, oy + CELL - 3, 1, 2);
      }
    }
  }

  // Gentle pulsing golden shimmer on layers with only 1-2 empty cells remaining.
  if (phase === 'play') {
    const holes = nearFullCells(size, bag.packed);
    if (holes.length > 0) {
      const pulse = reduceMotion ? 0.55 : 0.3 + 0.45 * (0.5 + 0.5 * Math.sin(clock * 6));
      for (const [hx, hy, hz] of holes) {
        if (viewLayer !== null && hz !== viewLayer) continue;
        const [ox, oy] = cellTop(bag.left, bag.top, hx, hy, hz);
        ctx.globalAlpha = pulse;
        ctx.fillStyle = '#ffd257';
        ctx.fillRect(ox + 1, oy + 1, CELL - 2, CELL - 2);
        ctx.strokeStyle = '#fff9d6';
        ctx.lineWidth = 0.75;
        ctx.strokeRect(ox + 1, oy + 1, CELL - 2, CELL - 2);
        ctx.globalAlpha = 1;
      }
    }
  }

  // Idle move hint shimmer when the player pauses for 4.5s.
  if (phase === 'play' && hover === null && idleHint !== null && idleHint.bag === index) {
    const pulse = reduceMotion ? 0.8 : 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(clock * 8));
    ctx.globalAlpha = pulse;
    ctx.fillStyle = idleHint.needsReshape ? '#ff9ad8' : '#6ce0d8';
    for (const [cx, cy, cz] of idleHint.cells) {
      const [ox, oy] = cellTop(
        bag.left,
        bag.top,
        idleHint.x + cx,
        idleHint.y + cy,
        idleHint.z + cz,
      );
      ctx.fillRect(ox + 1, oy + 1, CELL - 2, CELL - 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox + 0.5, oy + 0.5, CELL - 1, CELL - 1);
    }
    ctx.globalAlpha = 1;
  }

  if (
    phase === 'play' &&
    hover !== null &&
    hover.bag === index &&
    item !== undefined &&
    preview !== null
  )
    drawGhost(bag, item, hover, preview);
  if (bag.flash > 0 && (reduceMotion || Math.floor(bag.flash * 12) % 2 === 0)) {
    ctx.strokeStyle = '#fff3a0';
    ctx.lineWidth = 2;
    ctx.strokeRect(bag.left - riseX - 1, bag.top - riseY - 1, w + riseX + 2, d + riseY + 2);
  }
  if (phase === 'zip' || phase === 'tally' || phase === 'over') {
    // The lid sweeps across the 3D top rim, its zip leading.
    const shut = phase === 'zip' ? clamp(phaseTime / (ZIP_TIME - 0.3), 0, 1) : 1;
    const lid = Math.round((w + riseX + 8) * shut);
    const shell = bag.spec.look === 'case' ? '#37a39d' : '#e8674a';
    const lx = bag.left - riseX - 4;
    const ly = bag.top - riseY - 4;
    const lh = d + riseY + 8;
    box(shell, lx, ly, lid, lh);
    box('#00000030', lx, bag.top + d - 4, lid, 8);
    if (lid > 6) {
      box('#ffd257', lx + lid - 2, ly, 2, lh);
      for (let y = ly + 1; y < ly + lh; y += 3) box('#1d1208', lx + lid - 2, y, 2, 1);
    }
  }
  let room = 0;
  for (const thing of bag.packed) room += thing.cells.length;
  const bagLabel = `${bag.spec.name} ${String(room)}/${String(size.w * size.d * size.h)}`;
  const bagLabelX = bag.left + w / 2 - Math.round(riseX / 4);
  ctx.font = `${String(LANG !== 'en' ? 5 : 4)}px ${FONT}`;
  const bagLabelW = Math.min(w + 20, Math.ceil(ctx.measureText(bagLabel).width) + 4);
  box('rgba(29,18,8,0.72)', Math.round(bagLabelX - bagLabelW / 2), BAGS_BOTTOM + 7, bagLabelW, 6);
  write(bagLabel, bagLabelX, BAGS_BOTTOM + 8, '#fff3dc', 4, 'center', w + 18);
}

/** One thing on its own, its middle at (x, y), drawn at `scale`. */
function drawLoose(item: Item, x: number, y: number, scale: number): void {
  const [w, d, h] = extent(item.cells);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  drawPile(ctx, [item], (-w * CELL + h * SHIFT_X) / 2, (-d * CELL + h * LIFT) / 2, 0, { sprites });
  ctx.restore();
}

/** The biggest of the tidy scales at which the thing fits a box `fitW` by `fitH`. */
function scaleToFit(item: Item, fitW: number, fitH: number): number {
  const [w, d, h] = extent(item.cells);
  for (const scale of [1, 0.75, 0.5])
    if ((w * CELL + h * SHIFT_X) * scale <= fitW && (d * CELL + h * LIFT) * scale <= fitH)
      return scale;
  return 0.5;
}

function tagOf(kind: Kind): [string, string] {
  if (kind.fragile) return [tr('FRAGILE'), '#ff9ab0'];
  if (kind.wash === 'clean') return [tr('CLEAN'), '#9fd8ff'];
  if (kind.wash === 'dirty') return [tr('DIRTY'), '#c8cf6a'];
  return [tr('STURDY'), '#ffd257'];
}

function drawTray(): void {
  const item = queue[0];
  if (item === undefined) return;
  const [tag, tagColor] = tagOf(item.kind);
  const [iw, id, ih] = extent(item.cells);
  const maxH = maxBagHeight();
  const dimColor = ih > maxH ? '#ff7a6a' : ih > 1 ? '#ffd257' : '#d6d0e0';
  write(tr(item.kind.name), 48, TRAY_TOP + 9, '#fff3dc', 5, 'center', 94);
  write(tag, 31, TRAY_TOP + 16, tagColor, 4, 'center', 54);
  write(`${String(iw)}×${String(id)}×${String(ih)}`, 77, TRAY_TOP + 16, dimColor, 4, 'center', 40);
  const carried = phase === 'play' && drag !== null && hover === null;
  if (!carried) {
    ctx.globalAlpha = phase === 'play' && hover !== null ? 0.35 : 1;
    drawLoose(item, HAND_X - 3, HAND_Y, scaleToFit(item, 52, 26));
    ctx.globalAlpha = 1;
  }
  // Mini front elevation cross-section showing how tall the piece is vs the bag ceiling.
  write(tr('FRONT'), ELEV_X, 170, '#9fd8ff', 4, 'center', 34);
  drawElevation(ctx, item.kind, item.cells, maxH, ELEV_X, ELEV_Y, clock, reduceMotion);
  // Subtle divider separating current piece inspector from NEXT queue.
  box('#392c54', 100, TRAY_TOP + 9, 1, 39);
  // what comes after it
  write(tr('NEXT'), 130, TRAY_TOP + 9, '#9fd8ff', 4, 'center', 50);
  const second = queue[1],
    third = queue[2];
  if (second !== undefined) drawLoose(second, 116, TRAY_TOP + 29, 0.5);
  if (third !== undefined) drawLoose(third, 144, TRAY_TOP + 29, 0.5);
  write(tr('{n} TO GO', { n: queue.length }), 130, TRAY_TOP + 42, '#fff3dc', 4, 'center', 54);
  if (carried && drag !== null)
    drawLoose(item, drag.at.x, drag.at.y - (drag.touch ? FINGER : 0), 1);
}

function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  // Japanese and Korean copy is spaced with narrow spaces
  const gap = text.includes(' ') ? ' ' : ' ';
  for (let word of text.split(gap)) {
    // Japanese runs on with no spaces at all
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

function drawIntro(): void {
  const stage = STAGES[stageIndex];
  if (stage === undefined) return;
  const lines = wrap(stage.tip, 30);
  const h = 44 + lines.length * 7;
  const y = 52;
  box('#1d1208', 9, y - 1, W - 18, h + 2);
  box('#231a33', 10, y, W - 20, h);
  box('#ffd257', 10, y, W - 20, 1);
  write(
    tr('STOP {n} OF {of}', { n: stageIndex + 1, of: STAGES.length }),
    W / 2,
    y + 6,
    '#9fd8ff',
    4,
  );
  write(stage.place, W / 2, y + 14, '#ffd257', 8, 'center', W - 28);
  write(stage.what, W / 2, y + 26, '#fff3dc', 5, 'center', W - 28);
  lines.forEach((line, index) => {
    write(line, W / 2, y + 36 + index * 7, '#ffb7a8', 4, 'center', W - 28);
  });
  if (reduceMotion || Math.floor(clock * 2) % 2 === 0)
    write(tr('TAP TO START'), W / 2, y + h + 5, '#fff3dc', 5);
}

function draw(): void {
  ctx.save();
  if (shake > 0 && !reduceMotion) {
    const sx = (Math.random() - 0.5) * shake * 1.6;
    const sy = (Math.random() - 0.5) * shake * 1.6;
    ctx.translate(sx, sy);
  }
  drawRoom();
  if (phase === 'title') {
    ctx.restore();
    return;
  }
  const stage = STAGES[stageIndex];
  if (stage !== undefined) {
    const label = `${String(stageIndex + 1)}/${String(STAGES.length)} ${stage.place}`;
    ctx.font = `${String(LANG !== 'en' ? 5 : 4)}px ${FONT}`;
    const labelW = Math.min(W - 8, Math.ceil(ctx.measureText(label).width));
    box('rgba(29,18,8,0.72)', 2, 17, labelW + 4, 8);
    write(label, 4, 19, '#fff3dc', 4, 'left', W - 8);
    // Live Streak / Fever pill beside the stage badge.
    const pillX = labelW + 8;
    if (feverTime > 0 && pillX < 92) {
      const ft = tr('FEVER x2!');
      ctx.font = `${String(LANG !== 'en' ? 5 : 4)}px ${FONT}`;
      const fw = Math.min(W - pillX - 2, Math.ceil(ctx.measureText(ft).width) + 4);
      box(Math.floor(clock * 10) % 2 === 0 ? '#ffd257' : '#ff9ad8', pillX, 17, fw, 8);
      write(ft, pillX + 2, 19, '#1d1208', 4, 'left', fw - 2);
    } else if (streak >= 2 && pillX < 98) {
      const st = `x${String(streak)}`;
      ctx.font = `${String(LANG !== 'en' ? 5 : 4)}px ${FONT}`;
      const sw = Math.ceil(ctx.measureText(st).width) + 4;
      box('rgba(43,32,64,0.9)', pillX, 17, sw, 8);
      write(st, pillX + 2, 19, streak >= 5 ? '#ffd257' : '#9fd8ff', 4, 'left', sw);
    }
  }
  bags.forEach(drawBag);
  if (phase === 'play' || phase === 'intro' || phase === 'zip') drawStarBar();
  if (phase === 'play' || phase === 'intro') drawTray();
  if (phase === 'intro') drawIntro();
  if (phase === 'play') {
    // one line under the bags: what dropping here would spoil (or complete), or else the last thing said
    const preview = hover === null ? null : previewAt(hover);
    const warning = preview?.warning ?? '';
    const words = warning !== '' ? warning : hintTime > 0 ? hint : '';
    if (words !== '') {
      box('#231a33', 0, TRAY_TOP - 7, W, 7);
      const color =
        warning === ''
          ? '#fff3dc'
          : preview?.z === null
            ? '#ff7a6a'
            : preview?.completesLayer === true
              ? '#ffd257'
              : '#ffb347';
      write(words, W / 2, TRAY_TOP - 5, color, 4);
    }
  }
  if (phase === 'zip') write(tr('ZIIIP!'), W / 2, TRAY_TOP + 22, '#ffd257', 10);
  for (const spark of sparks) {
    ctx.globalAlpha = clamp(spark.life / spark.maxLife, 0, 1);
    ctx.fillStyle = spark.color;
    ctx.fillRect(spark.x, spark.y, spark.size, spark.size);
  }
  ctx.globalAlpha = 1;
  if (banner !== null && phase !== 'intro') {
    const tNorm = clamp(banner.life / banner.maxLife, 0, 1);
    ctx.globalAlpha = tNorm > 0.2 ? 1 : tNorm / 0.2;
    const by = 31 - (1 - tNorm) * 4;
    ctx.font = `9px ${FONT}`;
    const bw = Math.min(W - 8, Math.ceil(ctx.measureText(banner.text).width) + 10);
    box('rgba(23,16,34,0.9)', Math.round((W - bw) / 2), by - 2, bw, 13);
    write(banner.text, W / 2, by + 1, banner.color, 8, 'center', W - 14);
    ctx.globalAlpha = 1;
  }
  for (const popup of popups) {
    ctx.globalAlpha = clamp(popup.life * 2, 0, 1);
    write(popup.text, popup.x, popup.y, popup.color, 5, 'center', 120);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/* ---------- menus and keys ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  startGame();
});
byId('levels').addEventListener('click', () => {
  setPhase('title');
  score = 0;
  stageWorth = 0;
  stageBonus = 0;
  stageVacuumed = 0;
  bags = [];
  viewLayer = null;
  idleHint = null;
  overOverlay.hidden = true;
  boostsEl.hidden = true;
  pad.hidden = true;
  titleOverlay.hidden = false;
  updateLayersUi();
  updateHud();
});
for (const btn of layerButtons) {
  btn.addEventListener('click', () => {
    const raw = btn.dataset['layer'];
    setViewLayer(raw === 'all' ? null : Number(raw));
  });
}
byId('again').addEventListener('click', startGame);
byId('next').addEventListener('click', afterTally);
turnButton.addEventListener('click', () => {
  reshape(turned);
});
tipButton.addEventListener('click', () => {
  reshape(tipped);
});
laterButton.addEventListener('click', later);
undoButton.addEventListener('click', undo);
zipButton.addEventListener('click', zip);
squishButton.addEventListener('click', useSquish);
wrapButton.addEventListener('click', useWrap);
pouchButton.addEventListener('click', usePouch);
const toggleMute = muteButton(byId('mute'));

window.addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  const press = key === 'Enter' || key === ' ';
  if (press && event.target instanceof HTMLButtonElement) return;
  if (key === 'm') toggleMute();
  if (phase === 'intro') {
    if (press) beginPacking();
  } else if (phase === 'tally') {
    if (press && phaseTime > 0.5) afterTally();
  } else if (phase === 'title' || phase === 'over') {
    if (press && (phase === 'title' || phaseTime > 1)) startGame();
  } else if (phase === 'play') {
    if (key === 'ArrowLeft') nudge(-1, 0);
    else if (key === 'ArrowRight') nudge(1, 0);
    else if (key === 'ArrowUp') nudge(0, -1);
    else if (key === 'ArrowDown') nudge(0, 1);
    else if (key === 'r') reshape(turned);
    else if (key === 't') reshape(tipped);
    else if (key === 'q') useSquish();
    else if (key === 'w') useWrap();
    else if (key === 'e') usePouch();
    else if (key === '1' || key === '2' || key === '3') {
      const idx = Number(key) - 1;
      setViewLayer(viewLayer === idx ? null : idx);
    } else if (key === '0' || key === 'v') setViewLayer(null);
    else if (key === 'l') later();
    else if (key === 'u' || key === 'Backspace') undo();
    else if (key === 'z') zip();
    else if (press) {
      if (hover === null) nudge(0, 0);
      else drop();
    } else return;
  } else return;
  if (press || key.startsWith('Arrow')) event.preventDefault();
});

/* ---------- start ---------- */

updateHud();
startLoop(update, draw);
