// Kabanzai!: game code. Built into one inline script by tools/build-games.mjs.
//
// Checkout morning, four times over: a daypack in Tokyo, a backpack in Hakone, a suitcase in
// Kyoto, then everything at once for the flight home. Things to pack come one at a time, like
// the pieces of a falling-blocks game, but the bags are three layers deep: a thing dropped in
// lands on whatever is under it, and can be turned and tipped over first. The rules of what may
// touch what are in rules.ts and the pictures in art.ts. This file runs top to bottom as:
// config, state, stages, packing, input, per-frame update, drawing, menus, sounds.
import { beep, unlockAudio, muteButton } from '../engine/audio';
import { clamp, img, prefersReducedMotion } from '../engine/draw';
import { buttonById, byId, canvasById, context2d } from '../engine/dom';
import { worldPoint } from '../engine/input';
import type { Point } from '../engine/input';
import { startLoop } from '../engine/loop';
import { reportProgress, reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import type { Level as ArcadeLevel } from '../engine/arcade';
import { CELL, LIFT, drawPile, drawShell } from './art';
import type { KabanzaiSprites, Mark, Shown } from './art';
import { ITEMS_IMG, ROOM_IMG } from './assets';
import { LANG } from '../engine/i18n';
import { t as tr } from './i18n';
import {
  POINTS,
  extent,
  fillOf,
  fitsSomewhere,
  judge,
  landing,
  load,
  tallyOf,
  tipped,
  turned,
} from './rules';
import type { BagSize, Cell, Kind, Packed, Tally, Verdict } from './rules';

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
const BAGS_BOTTOM = 134,
  BAG_GAP = 12,
  TRAY_TOP = 154,
  HAND_X = 50,
  HAND_Y = 189,
  /** How far above a finger the thing it is carrying is aimed, so the finger doesn't hide it. */
  FINGER = 16;
const INTRO_TIME = 5,
  ZIP_TIME = 1.1;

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

/* ---------- the page ---------- */

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.scale(SCALE, SCALE);
ctx.imageSmoothingEnabled = false;
const scoreEl = byId('score'),
  clockEl = byId('clock'),
  pad = byId('pad'),
  titleOverlay = byId('title'),
  tallyOverlay = byId('tally'),
  overOverlay = byId('over'),
  zipButton = buttonById('zip'),
  undoButton = buttonById('undo'),
  laterButton = buttonById('later');
const reduceMotion = prefersReducedMotion();
const bestStore = bestScore('kabanzai.best');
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
/** A finger or the mouse button down on the canvas: where, where it began, and how far it went. */
let drag: { at: Point; from: Point; touch: boolean } | null = null;
let secondsLeft = 0;
let score = 0;
let stageWorth = 0;
let bestSoFar = bestStore.read();
let popups: Popup[] = [];
/** True when the thing in hand has nowhere to go, any way up. */
let stuck = false;
/** Seconds left in which a second press of ZIP leaves things behind. */
let zipArmed = 0;
let lastTally: Tally | null = null;
let hint = '';
let hintTime = 0;
// the whole run, for the last screen
let run = { things: 0, packed: 0, left: 0, cracked: 0, smelly: 0, spotless: 0 };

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
  const width = stage.bags.reduce((sum, spec) => sum + spec.size.w * CELL, 0);
  let left = Math.round((W - width - BAG_GAP * (stage.bags.length - 1)) / 2);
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
  queue = things.map((kind) => ({ kind, cells: [...kind.cells] }));
  history = [];
  hover = null;
  drag = null;
  popups = [];
  zipArmed = 0;
  stageWorth = 0;
  lastTally = null;
  secondsLeft = Math.max(45, Math.ceil((queue.length * level.perThing) / 5) * 5);
  run.things += queue.length;
  hintTime = 0;
  checkStuck();
  pad.hidden = false;
  tallyOverlay.hidden = true;
  setPhase('intro');
  sfx.arrive();
  updateHud();
}

function beginPacking(): void {
  if (phase !== 'intro') return;
  setPhase('play');
  sfx.go();
}

function finishStage(): void {
  if (phase !== 'play') return;
  hover = null;
  drag = null;
  zipArmed = 0;
  lastTally = tallyOf(
    bags.map((bag) => ({ size: bag.spec.size, packed: bag.packed })),
    queue.length,
    secondsLeft,
  );
  setPhase('zip');
  sfx.zip();
  updateHud();
}

function showTally(): void {
  const tally = lastTally;
  if (tally === null) return;
  score += tally.total;
  stageWorth = 0;
  run.packed += tally.packed;
  run.left += tally.left;
  run.cracked += tally.cracked;
  run.smelly += tally.smelly;
  if (tally.spotless) run.spotless += 1;
  reportProgress(stageIndex + 1, STAGES.length);
  const rows: [string, number][] = [
    [tr('PACKED x{n}', { n: tally.packed }), tally.cells * POINTS.cell],
    [tr('FULL LAYERS x{n}', { n: tally.layers }), tally.layers * POINTS.layer],
    [tr('PADDED x{n}', { n: tally.padded }), tally.padded * POINTS.padded],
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
  byId('tallytotal').textContent = String(tally.total);
  byId('next').textContent = last ? tr('TO THE AIRPORT') : tr('NEXT STOP');
  pad.hidden = true;
  tallyOverlay.hidden = false;
  setPhase('tally');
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
  byId('verdict').textContent = fresh ? tr('NEW BEST!') : tr('WHEELS UP!');
  byId('final').textContent = String(final);
  byId('rank').textContent = rank;
  byId('stats').innerHTML = tr(
    'PACKED {packed}/{things} &middot; CRACKED {cracked} &middot; SMELLY {smelly} &middot; BEST {best}',
    { ...run, best: bestSoFar },
  );
  byId('mode').textContent = levelLabel(level, score);
  pad.hidden = true;
  overOverlay.hidden = false;
  setPhase('over');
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

function checkStuck(): void {
  const item = queue[0];
  stuck =
    item !== undefined &&
    !bags.some((bag) => fitsSomewhere(fillOf(bag.spec.size, bag.packed), item.cells));
  zipButton.classList.toggle('hot', stuck || queue.length === 0);
  undoButton.classList.toggle('off', history.length === 0);
  laterButton.classList.toggle('off', queue.length < 2);
}

function liveWorth(): void {
  stageWorth = tallyOf(
    bags.map((bag) => ({ size: bag.spec.size, packed: bag.packed })),
    0,
    0,
    false,
  ).total;
  updateHud();
}

/** What dropping the thing in hand at `spot` would do. */
interface Preview {
  z: number | null;
  /** What it would spoil, in words, or '' for nothing. */
  warning: string;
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
  if (bag === undefined || item === undefined) return { z: null, warning: '' };
  const z = landing(fillOf(bag.spec.size, bag.packed), item.cells, spot.x, spot.y);
  if (z === null) return { z, warning: tr('NO ROOM THERE') };
  const after = judge(bag.spec.size, [...bag.packed, stowedAt(item, spot.x, spot.y, z)]);
  if (countOf(after.cracked) > countOf(bag.verdict.cracked))
    return { z, warning: tr('THAT WOULD CRACK SOMETHING!') };
  if (countOf(after.smelly) > countOf(bag.verdict.smelly))
    return { z, warning: tr('PEE-YEW! CLEAN WOULD TOUCH DIRTY') };
  return { z, warning: '' };
}

function drop(): void {
  if (phase !== 'play' || hover === null) return;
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
  bag.packed.push(stowedAt(item, hover.x, hover.y, z));
  bag.verdict = judge(bag.spec.size, bag.packed);
  history.push(hover.bag);
  queue.shift();
  const [w] = extent(item.cells);
  const px = hover.x + w / 2,
    py = hover.y;
  const more = (now: readonly boolean[], then: readonly boolean[]): number =>
    countOf(now) - countOf(then);
  let sound: 'put' | 'bad' | 'good' = 'put';
  if (more(bag.verdict.cracked, before.cracked) > 0) {
    pop(tr('CRACK!'), bag, px, py, '#ff7a6a');
    sound = 'bad';
  }
  if (more(bag.verdict.smelly, before.smelly) > 0) {
    pop(tr('PEE-YEW!'), bag, px, py, '#a8e06a');
    sound = 'bad';
  }
  if (sound !== 'bad' && more(bag.verdict.padded, before.padded) > 0) {
    pop(tr('PADDED +{n}', { n: POINTS.padded }), bag, px, py, '#9fd8ff');
    sound = 'good';
  }
  if (bag.verdict.layers > before.layers) {
    pop(tr('FULL LAYER +{n}', { n: POINTS.layer }), bag, bag.spec.size.w / 2, 0, '#ffd257');
    bag.flash = 0.7;
    sound = 'good';
  }
  if (sound === 'bad') sfx.bad();
  else if (sound === 'good') sfx.good();
  else sfx.put();
  if (drag !== null || hover.bag >= bags.length) hover = null;
  else refit();
  checkStuck();
  liveWorth();
  if (queue.length === 0) finishStage();
  else if (stuck) say(tr("WON'T FIT ANYWHERE. LATER, UNDO OR ZIP!"), 4);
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
  item.cells = change(item.cells);
  if (drag !== null) hover = aim(drag.at, drag.touch);
  else refit();
  sfx.turn();
}

function later(): void {
  const item = queue[0];
  if (phase !== 'play' || item === undefined || queue.length < 2) return;
  queue.shift();
  queue.push(item);
  refit();
  checkStuck();
  sfx.later();
}

function undo(): void {
  if (phase !== 'play') return;
  const index = history.pop();
  const bag = index === undefined ? undefined : bags[index];
  const thing = bag?.packed.pop();
  if (bag === undefined || thing === undefined) return;
  bag.verdict = judge(bag.spec.size, bag.packed);
  queue.unshift({ kind: thing.kind, cells: [...thing.cells] });
  refit();
  checkStuck();
  liveWorth();
  sfx.later();
}

function zip(): void {
  if (phase !== 'play') return;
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
  for (let index = 0; index < bags.length; index++) {
    const bag = bags[index];
    if (bag === undefined) continue;
    const { size } = bag.spec;
    const inside =
      x >= bag.left - 8 &&
      x <= bag.left + size.w * CELL + 8 &&
      y >= bag.top - size.h * LIFT - 10 &&
      y <= bag.top + size.d * CELL + 8;
    if (!inside) continue;
    return {
      bag: index,
      x: Math.max(0, Math.min(size.w - w, Math.round((x - bag.left) / CELL - w / 2))),
      y: Math.max(0, Math.min(size.d - d, Math.round((y + LIFT - bag.top) / CELL - d / 2))),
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
    drag.at = at;
    hover = aim(at, drag.touch);
  } else if (event.pointerType === 'mouse') hover = aim(at, false);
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
  for (const bag of bags) bag.flash = Math.max(0, bag.flash - dt);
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

function markOf(verdict: Verdict, index: number): Mark {
  if (verdict.cracked[index] === true) return 'cracked';
  if (verdict.smelly[index] === true) return 'smelly';
  if (verdict.padded[index] === true) return 'padded';
  return 'none';
}

/** The outline of where the thing in hand would land, and the thing itself, see-through. */
function drawGhost(bag: Bag, item: Item, spot: Hover, preview: Preview): void {
  const z = preview.z ?? bag.spec.size.h;
  const tone = preview.z === null ? '#ff5a4a' : preview.warning === '' ? '#8fe36a' : '#ffb347';
  const ghost: Shown = {
    kind: item.kind,
    cells: item.cells.map(([cx, cy, cz]): Cell => [spot.x + cx, spot.y + cy, z + cz]),
  };
  ctx.globalAlpha = preview.z === null ? 0.45 : 0.8;
  drawPile(ctx, [ghost], bag.left, bag.top, 0, sprites);
  ctx.globalAlpha = reduceMotion ? 1 : 0.65 + 0.35 * Math.sin(clock * 9);
  // round the top of each column of it
  const tops = new Map<string, number>();
  for (const [cx, cy, cz] of ghost.cells) {
    const key = `${String(cx)},${String(cy)}`;
    tops.set(key, Math.max(tops.get(key) ?? -1, cz));
  }
  ctx.fillStyle = tone;
  for (const [cx, cy] of ghost.cells) {
    const height = tops.get(`${String(cx)},${String(cy)}`) ?? 0;
    const sx = bag.left + cx * CELL,
      sy = bag.top + cy * CELL - (height + 1) * LIFT;
    const flush = (x: number, y: number): boolean =>
      tops.get(`${String(x)},${String(y)}`) === height;
    if (!flush(cx - 1, cy)) ctx.fillRect(sx - 1, sy - 1, 2, CELL + 2);
    if (!flush(cx + 1, cy)) ctx.fillRect(sx + CELL - 1, sy - 1, 2, CELL + 2);
    if (!flush(cx, cy - 1)) ctx.fillRect(sx - 1, sy - 1, CELL + 2, 2);
    if (!flush(cx, cy + 1)) ctx.fillRect(sx - 1, sy + CELL - 1, CELL + 2, 2);
  }
  ctx.globalAlpha = 1;
}

function drawBag(bag: Bag, index: number): void {
  const { size } = bag.spec;
  const w = size.w * CELL,
    d = size.d * CELL,
    rise = size.h * LIFT;
  drawShell(ctx, bag.spec.look, size, bag.left, bag.top);
  const shown = bag.packed.map((thing, at): Shown => ({
    kind: thing.kind,
    cells: thing.where,
    mark: markOf(bag.verdict, at),
  }));
  drawPile(ctx, shown, bag.left, bag.top, reduceMotion ? 0 : clock, sprites);
  const item = queue[0];
  if (phase === 'play' && hover !== null && hover.bag === index && item !== undefined)
    drawGhost(bag, item, hover, previewAt(hover));
  if (bag.flash > 0 && (reduceMotion || Math.floor(bag.flash * 12) % 2 === 0)) {
    ctx.strokeStyle = '#fff3a0';
    ctx.lineWidth = 2;
    ctx.strokeRect(bag.left - 1, bag.top - rise - 1, w + 2, d + rise + 2);
  }
  if (phase === 'zip' || phase === 'tally' || phase === 'over') {
    // the lid comes across, its zip leading
    const shut = phase === 'zip' ? clamp(phaseTime / (ZIP_TIME - 0.3), 0, 1) : 1;
    const lid = Math.round((w + 8) * shut);
    const shell = bag.spec.look === 'case' ? '#37a39d' : '#e8674a';
    box(shell, bag.left - 4, bag.top - rise - 4, lid, d + rise + 8);
    box('#00000030', bag.left - 4, bag.top + d - 4, lid, 8);
    if (lid > 6) {
      box('#ffd257', bag.left - 4 + lid - 2, bag.top - rise - 4, 2, d + rise + 8);
      for (let y = bag.top - rise - 3; y < bag.top + d + 4; y += 3)
        box('#1d1208', bag.left - 4 + lid - 2, y, 2, 1);
    }
  }
  let room = 0;
  for (const thing of bag.packed) room += thing.cells.length;
  write(
    `${bag.spec.name} ${String(room)}/${String(size.w * size.d * size.h)}`,
    bag.left + w / 2,
    BAGS_BOTTOM + 9,
    '#fff3dc',
    4,
    'center',
    w + 16,
  );
}

/** One thing on its own, its middle at (x, y), drawn at `scale`. */
function drawLoose(item: Item, x: number, y: number, scale: number): void {
  const [w, d, h] = extent(item.cells);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  drawPile(ctx, [item], (-w * CELL) / 2, (-d * CELL + h * LIFT) / 2, 0, sprites);
  ctx.restore();
}

/** The biggest of the tidy scales at which the thing fits a box `fitW` by `fitH`. */
function scaleToFit(item: Item, fitW: number, fitH: number): number {
  const [w, d, h] = extent(item.cells);
  for (const scale of [1, 0.75, 0.5])
    if (w * CELL * scale <= fitW && (d * CELL + h * LIFT) * scale <= fitH) return scale;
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
  write(tr(item.kind.name), HAND_X, TRAY_TOP + 4, '#fff3dc', 5, 'center', 94);
  write(tag, HAND_X, TRAY_TOP + 12, tagColor, 4, 'center', 94);
  const carried = phase === 'play' && drag !== null && hover === null;
  if (!carried) {
    ctx.globalAlpha = phase === 'play' && hover !== null ? 0.35 : 1;
    drawLoose(item, HAND_X, HAND_Y, scaleToFit(item, 62, 34));
    ctx.globalAlpha = 1;
  }
  // what comes after it
  write(tr('NEXT'), 130, TRAY_TOP + 4, '#9fd8ff', 4, 'center', 50);
  const second = queue[1],
    third = queue[2];
  if (second !== undefined) drawLoose(second, 116, TRAY_TOP + 27, 0.5);
  if (third !== undefined) drawLoose(third, 144, TRAY_TOP + 27, 0.5);
  write(tr('{n} TO GO', { n: queue.length }), 130, TRAY_TOP + 46, '#fff3dc', 4, 'center', 54);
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
  drawRoom();
  if (phase === 'title') return;
  const stage = STAGES[stageIndex];
  if (stage !== undefined) {
    const label = `${String(stageIndex + 1)}/${String(STAGES.length)} ${stage.place}`;
    ctx.font = `${String(LANG !== 'en' ? 5 : 4)}px ${FONT}`;
    const labelW = Math.min(W - 8, Math.ceil(ctx.measureText(label).width));
    box('rgba(29,18,8,0.72)', 2, 17, labelW + 4, 8);
    write(label, 4, 19, '#fff3dc', 4, 'left', W - 8);
  }
  bags.forEach(drawBag);
  if (phase === 'play' || phase === 'intro') drawTray();
  if (phase === 'intro') drawIntro();
  if (phase === 'play') {
    // one line under the bags: what dropping here would spoil, or else the last thing said
    const preview = hover === null ? null : previewAt(hover);
    const warning = preview?.warning ?? '';
    const words = warning !== '' ? warning : hintTime > 0 ? hint : '';
    if (words !== '') {
      box('#231a33', 0, TRAY_TOP - 7, W, 7);
      const color = warning === '' ? '#fff3dc' : preview?.z === null ? '#ff7a6a' : '#ffb347';
      write(words, W / 2, TRAY_TOP - 5, color, 4);
    }
  }
  if (phase === 'zip') write(tr('ZIIIP!'), W / 2, TRAY_TOP + 20, '#ffd257', 10);
  for (const popup of popups) {
    ctx.globalAlpha = clamp(popup.life * 2, 0, 1);
    write(popup.text, popup.x, popup.y, popup.color, 5, 'center', 120);
    ctx.globalAlpha = 1;
  }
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
  bags = [];
  overOverlay.hidden = true;
  pad.hidden = true;
  titleOverlay.hidden = false;
  updateHud();
});
byId('again').addEventListener('click', startGame);
byId('next').addEventListener('click', afterTally);
buttonById('turn').addEventListener('click', () => {
  reshape(turned);
});
buttonById('tip').addEventListener('click', () => {
  reshape(tipped);
});
laterButton.addEventListener('click', later);
undoButton.addEventListener('click', undo);
zipButton.addEventListener('click', zip);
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

/* ---------- sound effects ---------- */

const sfx = {
  arrive(): void {
    beep(784, 0.12, 'sine', 0.05);
    beep(1047, 0.2, 'sine', 0.05, 0, 0.13);
  },
  go(): void {
    beep(523, 0.06, 'square', 0.04);
    beep(784, 0.1, 'square', 0.04, 0, 0.07);
  },
  put(): void {
    beep(220, 0.07, 'triangle', 0.07, -90);
  },
  good(): void {
    beep(220, 0.05, 'triangle', 0.06, -90);
    [784, 988, 1319].forEach((f, i) => {
      beep(f, 0.08, 'triangle', 0.05, 0, 0.05 + i * 0.06);
    });
  },
  bad(): void {
    beep(160, 0.2, 'sawtooth', 0.05, -60);
    beep(120, 0.2, 'sawtooth', 0.04, -40, 0.1);
  },
  no(): void {
    beep(140, 0.12, 'square', 0.04, -20);
  },
  turn(): void {
    beep(660, 0.04, 'triangle', 0.04, 160);
  },
  later(): void {
    beep(500, 0.05, 'triangle', 0.035, -180);
  },
  tick(): void {
    beep(1175, 0.03, 'square', 0.03);
  },
  zip(): void {
    beep(200, 0.7, 'sawtooth', 0.04, 900);
    beep(1319, 0.1, 'square', 0.04, 0, 0.75);
  },
  tally(perfect: boolean): void {
    const notes = perfect ? [523, 659, 784, 1047, 1319] : [523, 659, 784];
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
