// shikattacku: game code. Built into one inline script by tools/build-games.mjs.
//
// A turn-based walk up a Nara Park path: every step, bow or cracker handed out is one turn, after
// which every deer near the couple takes its turn (see playerTurn and deerTurn). The file runs
// top to bottom as: config, state, game rules, per-frame animation, rendering, input, menus.
import { beep, initAudio, unlockAudio, muteButton } from '../engine/audio';
import { pixelPainter, textPainter, clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { startLoop } from '../engine/loop';
import { reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { t } from './i18n';
import type { Level as ArcadeLevel } from '../engine/arcade';
import {
  DEER_FRAMES,
  PERSON_FRAMES,
  SCENERY_W,
  SCENERY_H,
  scenery,
  loaded,
  spriteArtist,
} from './sprites';

/* ---------- config ---------- */

const W = 160,
  H = 240,
  SCALE = 4,
  MAX_SCORE = 200000;
const PATH = 30, // stones to the torii
  STALL_STONE = 15, // the senbei stall's stone
  HEARTS = 4,
  STALL_SENBEI = 3; // crackers the stall sells you
const GROUND_Y = 160, // the feet line
  COUPLE_X = 58, // the couple's screen x
  STONE_PX = 30; // world px per stone

type DeerType = 'fawn' | 'doe' | 'buck';

/** How a deer type behaves (see TYPES). */
interface DeerTraits {
  patience: number;
  bows: number;
  leash: number;
  notice: number;
  damage: number;
}

/* Deer types.
   patience: turns of patience (it falls by one each turn the deer is following you).  bows: how many bows it accepts.
   leash: how many stones from its own patch it will follow you before giving up.  notice: how close you must come.
   damage: hearts a charge costs.
   Patience shows in the scene: bowing (polite) -> looking and stamping -> the swear bubble -> rearing -> the charge. */
const TYPES: Record<DeerType, DeerTraits> = {
  fawn: { patience: 6, bows: 2, leash: 2, notice: 1, damage: 1 },
  doe: { patience: 4, bows: 1, leash: 3, notice: 2, damage: 1 },
  buck: { patience: 3, bows: 1, leash: 4, notice: 2, damage: 2 },
};

/** How a deer type looks (see LOOKS). */
interface DeerLooks {
  bubble: number;
  ask: number;
  reach: number;
  shadow: number;
  mapColor: string;
}

/* How each type looks, in world px above its feet: where its speech bubble and its "senbei?" ask
   sit, how tall a tap on it may land, plus its shadow's half width and its dot on the path map. */
const LOOKS: Record<DeerType, DeerLooks> = {
  fawn: { bubble: 30, ask: 28, reach: 28, shadow: 9, mapColor: '#f0c896' },
  doe: { bubble: 35, ask: 33, reach: 33, shadow: 13, mapColor: '#d9a066' },
  buck: { bubble: 42, ask: 39, reach: 40, shadow: 13, mapColor: '#c07a3a' },
};
const SWEAR = 'fuckin shite give me my crackersu';

/** A place to stand around the couple. */
interface Slot {
  x: number;
  depth: number;
}

/* Where a following deer stands around the couple: x in stones (positive in front, on his side; negative
   behind, on hers) and depth (+1 in front of the path, -1 behind it). The first deer to follow you gets the
   first slot; slots are handed out again every turn, so they close up when a deer leaves. All of them stay
   on screen, so every deer that can charge can be seen and tapped. */
const SLOTS: readonly Slot[] = [
  { x: 1.1, depth: 1 },
  { x: -1.05, depth: -1 },
  { x: 1.75, depth: -1 },
  { x: -1.6, depth: 1 },
  { x: 2.3, depth: 1 },
  { x: 2.75, depth: -1 },
  { x: 3.15, depth: 1 },
  { x: -0.55, depth: -1 },
];
const BOW_PATIENCE = 2; // turns of patience a bow gives back (and a bowed-to deer loses none that turn)

/** A difficulty level: the arcade's name (n) and score multiplier (m), plus this game's settings. */
interface Level extends ArcadeLevel {
  /** Crackers in the bag at the start. */
  senbei: number;
  /** Deer on the path. */
  deer: number;
  /** Share of the deer that are bucks. */
  buck: number;
}

// difficulty levels: fewer crackers, more deer and more bucks, and a bigger multiplier on the final score
const LEVELS: readonly [Level, Level, Level] = [
  { n: t('FAWN'), m: 1, senbei: 6, deer: 12, buck: 0.18 },
  { n: t('DOE'), m: 1.5, senbei: 4, deer: 14, buck: 0.28 },
  { n: t('BUCK'), m: 2, senbei: 3, deer: 16, buck: 0.4 },
];
// how long the game is busy (input ignored) after each kind of turn, in seconds
const BUSY_FEED = 0.55,
  BUSY_BOW = 0.5,
  BUSY_STEP = 0.32,
  BUSY_HIT = 1.45;
const HIT_TIME = 1.4; // the knock-back animation
const SULK_TURNS = 3; // turns a deer that gave up (or charged an empty bag) keeps away

/* ---------- types ---------- */

type Phase = 'title' | 'play' | 'over';
type TurnKind = 'step' | 'bow' | 'feed';
/** One of the couple: him in front, her behind. */
type Who = 'him' | 'her';
type DeerState = 'idle' | 'rest' | 'hungry' | 'rear' | 'fed' | 'sulk';

interface Deer {
  type: DeerType;
  /** Its patch, in stones. */
  home: number;
  /** Where it stands now, in stones. */
  x: number;
  /** In front of (+1) or behind (-1) the path. */
  lane: number;
  state: DeerState;
  patience: number;
  bows: number;
  /** A fawn's mother. */
  mom: Deer | null;
  /** Index into SLOTS while hungry. */
  slot: number;
  /** The order it started following you in. */
  since: number;
  /** The turn it started following you on. */
  engagedOn: number;
  /** Turns left keeping away. */
  sulk: number;
  bubble: string;
  /** Seconds left on the speech bubble; 0 keeps it up until replaced. */
  bubbleTime: number;
  /** Seconds left of its charge. */
  chargeTime: number;
  /** Which side of the couple it charged from: +1 his, -1 hers. */
  chargeFrom: number;
  /** Seconds left eating. */
  eatTime: number;
  /** Fed by hand (eats from the couple's hand). */
  handFed: boolean;
  /** Eating a cracker that spilled in its charge. */
  spilled: boolean;
  /** Phase of the impatient stamping hop. */
  stamp: number;
  /** +1 facing right, -1 facing left. */
  facing: number;
  /** Seconds left of bowing back. */
  bowTime: number;
  /** Walking this frame. */
  moving: boolean;
}

/** Floating text. */
interface Popup {
  boxed: boolean;
  text: string;
  x: number;
  y: number;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

/** A bit of flying debris: a charge's spark or a hand-fed cracker's crumb. */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface Spark extends Particle {
  color: string;
}

/** A cracker in the air from the bag to a deer. */
interface FlyingCracker {
  fromX: number;
  fromY: number;
  to: Deer;
  /** Spilled in a charge (to the ground) rather than handed out (to the mouth). */
  spill: boolean;
  /** 0 at the bag to 1 at the deer. */
  progress: number;
}

/** A tap that waits for the current animation. */
interface QueuedTurn {
  kind: TurnKind;
  target: Deer | undefined;
}

/** Where the crackers went, for the game-over panel. */
interface Ledger {
  start: number;
  stall: number;
  fed: number;
  dropped: number;
  moms: number;
}

/** A charge that hit the couple, for the game-over panel. */
interface ChargeRecord {
  type: DeerType;
  damage: number;
  stone: number;
  dropped: boolean;
}

/** A box on screen, in world px. */
interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A speech bubble's wrapped lines and box; `tail` is the y its tail points to. */
interface BubbleBox extends Rect {
  lines: string[];
  tail: number;
}

/** The tag over a following deer. */
interface Tag extends Rect {
  deer: Deer;
}

/** Something drawn in depth order by its feet line. */
interface Figure {
  y: number;
  draw: () => void;
}

/* ---------- canvas, DOM and drawing helpers ---------- */

function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`Shikattacku: missing ${what}`);
  return value;
}

function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

function buttonById(id: string): HTMLButtonElement {
  const element = byId(id);
  if (!(element instanceof HTMLButtonElement))
    throw new Error(`Shikattacku: #${id} is not a <button>`);
  return element;
}

const canvasElement = byId('game');
if (!(canvasElement instanceof HTMLCanvasElement))
  throw new Error('Shikattacku: #game is not a canvas');
const canvas = canvasElement;
const ctx = need(canvas.getContext('2d'), '2d context');
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
ctx.imageSmoothingEnabled = false; // 160x240 pixel world at 4x; sprites are stored at 4x
const scoreLabel = byId('score'),
  titleOverlay = byId('title'),
  overOverlay = byId('over');
const pad = byId('pad'),
  stepButton = buttonById('step'),
  bowButton = buttonById('bow'),
  feedButton = buttonById('feed'),
  coachLine = byId('coach');
const reduceMotion = prefersReducedMotion();
const paint = pixelPainter(ctx);
const drawText = textPainter(ctx);
const { drawDeer, drawPerson, drawShadow } = spriteArtist(ctx);
const bestStore = bestScore('shikattacku.best');

function pickRandom<T>(options: readonly T[]): T {
  return need(options[Math.floor(Math.random() * options.length)], 'random pick');
}

/* ---------- state ---------- */

let level: Level = LEVELS[0];
let phase: Phase = 'title',
  clock = 0, // seconds since load, drives every animation cycle
  bestSoFar = bestStore.read(),
  score = 0;
let stone = 0, // the couple's stone (0..PATH)
  camera = 0, // the stone the view is centred on; trails `stone`
  senbei = 0,
  hearts = HEARTS,
  turns = 0,
  fedCount = 0,
  hits = 0,
  stallUsed = false,
  won = false,
  overTimer = 0, // countdown until the game-over panel shows
  loseTimer = 0; // countdown from the last heart going to the game-over
let herd: Deer[] = [],
  popups: Popup[] = [], // floating text
  sparks: Spark[] = [], // the burst of a charge
  crumbs: Particle[] = [], // bits of a hand-fed cracker
  flying: FlyingCracker[] = []; // crackers flying out of the bag (to a deer's mouth, or to the ground in a charge)
let busy = 0, // input is ignored while > 0 (one tap is kept for when it ends)
  queued: QueuedTurn | null = null, // that tap
  bowTimer = 0, // the couple's bow animation
  stepTimer = 0, // the couple's walk animation
  hitTimer = 0, // counts down from HIT_TIME through the knock-back
  hitWho: Who = 'him', // who the last charge hit
  knockFrom = 0, // the stone the couple was knocked back from
  lastHit: Who | '' = '', // who to show dazed now and then once hurt
  bagFlash = 0, // the senbei count flashes when it changes
  emptyBannerTimer = 0, // the "bag empty" banner
  engagedTurn = 0, // turn counter, to keep the order deer started following you
  lastDrawn = 0; // deer the last cracker handed out drew over
/* What happened to the crackers and the hearts, for the game-over panel: so a player can see why
   they ran out. */
let ledger: Ledger = { start: 0, stall: 0, fed: 0, dropped: 0, moms: 0 },
  charges: ChargeRecord[] = [];
let seen: { follow?: boolean } = {}; // coach tips already shown this game

/* ---------- game rules ---------- */

/** How many stones a deer's patch is from the couple. */
function distanceFromCouple(deer: Deer): number {
  return Math.abs(deer.home - stone);
}
/** Following the couple and wanting a cracker (rearing deer charge next turn). */
function hungry(deer: Deer): boolean {
  return deer.state === 'hungry' || deer.state === 'rear';
}
/** Close enough to hand a cracker to: following you, or standing within a stone. */
function feedable(deer: Deer): boolean {
  return deer.state !== 'fed' && (hungry(deer) || distanceFromCouple(deer) <= 1);
}
/** Stones you still have to walk before this following deer gives up (leaves its patch behind). */
function stonesToLose(deer: Deer): number {
  return Math.max(0, TYPES[deer.type].leash - (stone - deer.home)) + 1;
}
/** Turns until this following deer charges if nothing is done: it rears when patience runs out, then charges. */
function turnsToCharge(deer: Deer): number {
  return deer.state === 'rear' ? 1 : deer.patience + 1;
}
/** Hand out the slots around the couple again, in the order the deer started following. */
function packSlots(): void {
  herd
    .filter(hungry)
    .sort((left, right) => left.since - right.since)
    .forEach((deer, order) => {
      deer.slot = Math.min(order, SLOTS.length - 1);
    });
}
/** The slot a following deer stands in. */
function slotOf(deer: Deer): Slot {
  return need(SLOTS[deer.slot], `slot ${String(deer.slot)}`);
}
function slotX(deer: Deer): number {
  return stone + slotOf(deer).x;
}
/** A deer starts following the couple, if there is room around them; false if there is not, and
    it stays where it is until a place frees up. */
function engage(deer: Deer): boolean {
  if (herd.filter(hungry).length >= SLOTS.length) return false;
  deer.state = 'hungry';
  deer.patience = TYPES[deer.type].patience;
  deer.since = engagedTurn++;
  deer.engagedOn = turns; // it loses no patience on the turn it starts following
  deer.bubble = '';
  packSlots();
  sfx.notice();
  return true;
}
/** Speech bubble; `life` 0 (or none) keeps it up until replaced. */
function say(deer: Deer, text: string, life = 0): void {
  deer.bubble = text;
  deer.bubbleTime = life;
}
/** The deer's type in capitals, for the coach. */
function typeLabel(deer: Deer): string {
  return t(deer.type.toUpperCase());
}

function newDeer(type: DeerType, home: number, mom?: Deer): Deer {
  const traits = TYPES[type],
    deer: Deer = {
      type: type,
      home: home, // its patch, in stones
      x: home + (Math.random() * 0.5 - 0.25), // where it stands now, in stones
      lane: Math.random() < 0.5 ? -1 : 1, // in front of (+1) or behind (-1) the path
      state: 'idle',
      patience: traits.patience,
      bows: traits.bows,
      mom: mom ?? null,
      slot: 0, // index into SLOTS while hungry
      since: 0,
      engagedOn: -1,
      sulk: 0, // turns left keeping away
      bubble: '',
      bubbleTime: 0,
      chargeTime: 0,
      chargeFrom: 0,
      eatTime: 0,
      handFed: false,
      spilled: false,
      stamp: Math.random() * 2, // phase of the impatient stamping hop
      facing: -1,
      bowTime: 0,
      moving: false,
    };
  if (type !== 'buck' && Math.random() < 0.28) deer.state = 'rest';
  return deer;
}

/* The path: groups of one to three deer spread along stones 3..PATH-2, two of them by the stall.
   A fawn usually stands next to its mother. Some does and fawns are lying down and only wake when you
   reach their stone, or when they smell a cracker being handed out. */
function layout(): void {
  herd = [];
  let deerLeft = level.deer;
  function add(type: DeerType, home: number, mom?: Deer): Deer {
    const deer = newDeer(type, home, mom);
    herd.push(deer);
    return deer;
  }
  function randomType(): DeerType {
    const roll = Math.random();
    return roll < level.buck
      ? 'buck'
      : roll < level.buck + (1 - level.buck) * 0.55
        ? 'doe'
        : 'fawn';
  }
  // the stall always draws a crowd of two (added last); the rest come in groups of one to three
  const groupSizes: number[] = [];
  while (deerLeft > 2) {
    const groupSize = Math.min(
      deerLeft - 2,
      Math.random() < 0.35 ? 1 : Math.random() < 0.7 ? 2 : 3,
    );
    groupSizes.push(groupSize);
    deerLeft -= groupSize;
  }
  const room = PATH - 5 - 3,
    gap = room / groupSizes.length;
  const spots: { stone: number; size: number }[] = [];
  groupSizes.forEach((groupSize, groupIndex) => {
    let spotStone = Math.round(3 + groupIndex * gap + Math.random() * Math.max(0, gap - groupSize));
    if (Math.abs(spotStone - STALL_STONE) <= 1) spotStone = STALL_STONE + 2;
    spots.push({ stone: spotStone, size: groupSize });
  });
  spots.forEach((spot) => {
    let at = spot.stone,
      count = spot.size;
    if (count >= 2 && Math.random() < 0.55) {
      // a doe with her fawn on the other side of the path; when she lies down, so does her fawn
      const mom = add('doe', at);
      const kid = add('fawn', at + (Math.random() < 0.5 ? 0 : 1), mom);
      kid.lane = -mom.lane;
      if (mom.state === 'rest') kid.state = 'rest';
      count -= 2;
      at++;
    }
    while (count-- > 0) {
      add(randomType(), at);
      at += Math.random() < 0.5 ? 0 : 1;
    }
  });
  // at the stall: a doe and a buck (or a second doe on the easiest level)
  add('doe', STALL_STONE - 1).state = 'idle';
  add(level.buck > 0.2 ? 'buck' : 'doe', STALL_STONE + 1).state = 'idle';
  herd.forEach((deer) => {
    deer.home = Math.min(PATH - 2, deer.home);
    deer.x = deer.home + (deer.x - Math.round(deer.x));
  });
}

function startGame(): void {
  unlockAudio();
  phase = 'play';
  won = false;
  stone = 0;
  camera = 0;
  senbei = level.senbei;
  hearts = HEARTS;
  turns = 0;
  fedCount = 0;
  hits = 0;
  stallUsed = false;
  score = 0;
  popups = [];
  sparks = [];
  crumbs = [];
  flying = [];
  busy = 0;
  queued = null;
  bowTimer = 0;
  stepTimer = 0;
  hitTimer = 0;
  loseTimer = 0;
  lastHit = '';
  bagFlash = 0;
  emptyBannerTimer = 0;
  engagedTurn = 0;
  lastDrawn = 0;
  ledger = { start: senbei, stall: 0, fed: 0, dropped: 0, moms: 0 };
  charges = [];
  seen = {};
  layout();
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  pad.hidden = false;
  coachLine.hidden = false;
  showScore();
  updateButtons();
}

/** Which following deer is the bigger danger: the one that charges sooner, then the harder hitter,
    then the one that has followed longest. Charges, the FEED button and the coach all use this order. */
function byDanger(left: Deer, right: Deer): number {
  return (
    turnsToCharge(left) - turnsToCharge(right) ||
    TYPES[right.type].damage - TYPES[left.type].damage ||
    left.since - right.since
  );
}
/** The following deer, most dangerous first. */
function followersByDanger(): Deer[] {
  return herd.filter(hungry).sort(byDanger);
}
/** The deer the FEED button feeds: the most dangerous one following you, else one standing by you. */
function feedTarget(): Deer | null {
  const mostDangerous = followersByDanger()[0];
  if (mostDangerous !== undefined) return mostDangerous;
  return herd.find((deer) => feedable(deer)) ?? null;
}

/* ---------- a turn ----------
   The player acts (step, bow, or feed one deer), then every deer acts in turn order:
   a rearing deer charges; a following deer gives up if you have left its patch, or loses a turn of patience;
   an idle deer notices you if you are close enough. */
function playerTurn(kind: TurnKind, target?: Deer): void {
  if (phase !== 'play' || loseTimer > 0) return;
  if (busy > 0) {
    queued = { kind: kind, target: target }; // one tap waits for the animation instead of being lost
    return;
  }
  initAudio();
  const followers = herd.filter(hungry);
  let fedNow: Deer | null = null,
    drawn = 0;
  const bowed: Deer[] = [];
  if (kind === 'feed') {
    const fedDeer = target ?? feedTarget();
    if (senbei <= 0) {
      pop(t('BAG IS EMPTY'), 80, 110, '#ff7a6a', 1.2, 5);
      sfx.nope();
      return;
    }
    if (fedDeer === null) {
      pop(t('NO DEER CLOSE ENOUGH'), 80, 110, '#fff3dc', 1.2, 5);
      sfx.nope();
      return;
    }
    senbei--;
    ledger.fed++;
    bagFlash = 0.6;
    toss(fedDeer, false);
    feed(fedDeer, true);
    // the smell of a cracker: lying and idle deer close by get up and come over (if they'd follow that far)
    herd.forEach((other) => {
      if (
        (other.state === 'idle' || other.state === 'rest') &&
        other.sulk <= 0 &&
        distanceFromCouple(other) <= Math.min(3, TYPES[other.type].leash) &&
        engage(other)
      ) {
        say(other, 'senbei?!', 1.2);
        drawn++;
      }
    });
    busy = BUSY_FEED;
    fedNow = fedDeer;
  } else if (kind === 'bow') {
    if (followers.length === 0) {
      pop(t('NO DEER TO BOW TO'), 80, 110, '#fff3dc', 1, 5);
      sfx.nope();
      return; // costs no turn
    }
    bowTimer = 0.7;
    busy = BUSY_BOW;
    // every following deer with a bow left bows back and gets patience back; the rest won't have it
    followers.forEach((deer) => {
      if (deer.bows > 0) {
        deer.bows--;
        deer.patience += BOW_PATIENCE;
        if (deer.state === 'rear') deer.state = 'hungry';
        deer.bowTime = 0.8;
        bowed.push(deer);
      } else say(deer, 'no more bows', 1.1);
    });
    if (bowed.length > 0) {
      sfx.bow();
      pop(
        t('+{n} TURNS', { n: BOW_PATIENCE }) +
          (bowed.length > 1 ? ' x' + String(bowed.length) : ''),
        COUPLE_X,
        92,
        '#ffb7a8',
        1.1,
        5,
      );
    } else sfx.nope();
  } else {
    stone++;
    stepTimer = 0.3;
    busy = BUSY_STEP;
    sfx.step();
    if (stone === STALL_STONE && !stallUsed) {
      stallUsed = true;
      senbei += STALL_SENBEI;
      ledger.stall += STALL_SENBEI;
      bagFlash = 0.8;
      sfx.stall();
      pop(t('SENBEI STALL: +{n}', { n: STALL_SENBEI }), 80, 84, '#ffd257', 1.8, 6, true);
    }
  }
  turns++;
  if (stone >= PATH) {
    win();
    return;
  }
  lastDrawn = drawn;
  deerTurn(fedNow, bowed);
  if (senbei === 0 && (kind === 'feed' || hitTimer > 0)) emptyBannerTimer = 2.2;
  updateButtons();
}
/** A cracker flies from the bag to a deer's mouth, or (`spill`) out of the bag onto the ground by it. */
function toss(deer: Deer, spill: boolean): void {
  flying.push({ fromX: W - 12, fromY: 26, to: deer, spill: spill, progress: 0 });
}
/** A deer eats: by hand (the player fed it) or a cracker that spilled in a charge. Feeding a fawn feeds its mom too. */
function feed(deer: Deer, byHand: boolean): void {
  deer.state = 'fed';
  deer.eatTime = byHand ? 1.4 : 2.2;
  deer.handFed = byHand;
  deer.spilled = !byHand;
  deer.bubble = '';
  fedCount++;
  if (byHand) {
    sfx.feed();
    pop(t('ARIGATO'), screenX(deer.x), GROUND_Y - 44, '#8fd14f', 1.1, 5);
    for (let crumbIndex = 0; crumbIndex < 6; crumbIndex++)
      crumbs.push({
        x: screenX(deer.x),
        y: GROUND_Y - 20,
        vx: Math.random() * 30 - 15,
        vy: -Math.random() * 30,
        life: 0.7,
      });
  }
  if (deer.type === 'fawn' && deer.mom !== null && deer.mom.state !== 'fed') {
    const mom = deer.mom;
    mom.state = 'fed';
    mom.eatTime = 0;
    say(mom, 'my baby ate! thank you', 1.6);
    fedCount++;
    ledger.moms++;
  }
  packSlots();
}
function deerTurn(justFed: Deer | null, bowed: Deer[]): void {
  const rearing: Deer[] = [];
  herd.forEach((deer) => {
    if (deer === justFed) return;
    if (deer.sulk > 0) {
      deer.sulk--;
      if (deer.sulk === 0 && deer.state === 'sulk') deer.state = 'idle';
      return;
    }
    if (hungry(deer)) {
      if (distanceFromCouple(deer) > TYPES[deer.type].leash) {
        deer.state = 'sulk';
        deer.sulk = SULK_TURNS;
        say(deer, 'hmph', 1);
        sfx.giveup();
        return;
      }
      if (deer.state === 'rear') {
        rearing.push(deer);
        return;
      }
      if (deer.engagedOn === turns || bowed.includes(deer)) return; // just started following, or just bowed to
      deer.patience--;
      if (deer.patience <= 0) {
        deer.state = 'rear';
        say(deer, SWEAR);
        sfx.rear();
      } else if (deer.patience === 1) {
        say(deer, 'grrr...', 1.2);
        sfx.angry();
      }
      return;
    }
    if (deer.state === 'idle' && distanceFromCouple(deer) <= TYPES[deer.type].notice) engage(deer);
    else if (deer.state === 'rest' && deer.home === stone && engage(deer)) say(deer, 'senbei?', 1);
  });
  packSlots();
  // one charge a turn: the hardest hitter goes first, the others keep rearing and go on later turns
  rearing.sort(byDanger);
  const charger = rearing[0];
  if (charger !== undefined) charge(charger);
}
/* A charge: "attacku!", a heart or two gone, knocked back two stones, and a cracker spills out of the bag;
   the charger eats it off the ground and is done with you. With no crackers left it just stomps off for a while. */
function charge(deer: Deer): void {
  const damage = TYPES[deer.type].damage;
  deer.chargeTime = 0.42;
  deer.chargeFrom = slotOf(deer).x > 0 ? 1 : -1;
  hitWho = deer.chargeFrom > 0 ? 'him' : 'her';
  let dropped = false;
  if (senbei > 0) {
    senbei--;
    ledger.dropped++;
    bagFlash = 0.8;
    dropped = true;
    toss(deer, true);
    feed(deer, false);
  } else {
    deer.state = 'sulk';
    deer.sulk = SULK_TURNS;
  }
  say(deer, 'attacku!', 1.8);
  pop(
    t(damage > 1 ? '-{n} HEARTS' : '-{n} HEART', { n: damage }) + (dropped ? t(' -1 SENBEI') : ''),
    80,
    84,
    '#ff7a6a',
    1.8,
    5,
    true,
  );
  hits++;
  charges.push({ type: deer.type, damage: damage, stone: stone, dropped: dropped });
  lastHit = hitWho;
  hearts = Math.max(0, hearts - damage);
  knockFrom = stone;
  stone = Math.max(0, stone - 2);
  hitTimer = HIT_TIME;
  busy = BUSY_HIT;
  sfx.hit();
  for (let sparkIndex = 0; sparkIndex < 10; sparkIndex++)
    sparks.push({
      x: COUPLE_X + (hitWho === 'him' ? 6 : -6),
      y: GROUND_Y - 24,
      vx: Math.random() * 80 - 40,
      vy: -Math.random() * 60 - 10,
      life: 0.6,
      color: pickRandom(['#fff3dc', '#ffd257', '#ff9a4a']),
    });
  if (hearts <= 0) loseTimer = 0.9;
}

/* ---------- the end: scoring and the game-over panel ---------- */

function win(): void {
  won = true;
  phase = 'over';
  overTimer = 2;
  pad.hidden = true;
  coachLine.hidden = true;
  sfx.snap();
  sfx.win();
  // at the torii he takes her photo, the way he does on the Shibuya crossing
  pop(t('SNAP!'), COUPLE_X + 4, GROUND_Y - 52, '#fff3dc', 1.4, 8, true);
  const senbeiBonus = senbei * 1500,
    heartsBonus = hearts * 1500,
    paceBonus = Math.max(0, 60 - turns) * 80,
    cleanBonus = hits === 0 ? 3000 : 0;
  const base = 5000 + senbeiBonus + heartsBonus + paceBonus + cleanBonus + fedCount * 200;
  finish(
    base,
    t('SHRINE +5000<br>SENBEI LEFT +{senbei} &middot; HEARTS +{hearts}<br>PACE +{pace}', {
      senbei: senbeiBonus,
      hearts: heartsBonus,
      pace: paceBonus,
    }) +
      (cleanBonus !== 0 ? t(' &middot; NO CHARGES +{n}', { n: cleanBonus }) : '') +
      t(' &middot; FED +{n}', { n: fedCount * 200 }),
  );
}
function lose(): void {
  if (phase !== 'play') return;
  won = false;
  phase = 'over';
  overTimer = 1.6;
  pad.hidden = true;
  coachLine.hidden = true;
  sfx.over();
  finish(
    knockFrom * 150 + fedCount * 100,
    t('GOT TO STONE {n} OF {of}', { n: knockFrom, of: PATH }),
  );
}
function rank(): string {
  if (won) {
    if (hits === 0) return senbei > 0 ? t('DEER WHISPERER') : t('GRACIOUS GUEST');
    return t('BRUISED PILGRIM');
  }
  if (knockFrom >= PATH * 0.66) return t('SO CLOSE');
  return knockFrom >= PATH / 3 ? t('DEER CHOW') : t('TRAMPLED AT THE GATE');
}
/** Where the crackers went and who charged you: the "why" of the game. */
function story(): string {
  const paragraphs = [
    t('SENBEI: {n} IN THE BAG', { n: ledger.start }) +
      (ledger.stall !== 0 ? t(' +{n} FROM THE STALL', { n: ledger.stall }) : '') +
      '<br>' +
      t('{n} HANDED OUT', { n: ledger.fed }) +
      (ledger.moms !== 0
        ? t(ledger.moms > 1 ? ' (+{n} MOMS FED VIA A FAWN)' : ' (+{n} MOM FED VIA A FAWN)', {
            n: ledger.moms,
          })
        : '') +
      t(' &middot; {dropped} DROPPED IN CHARGES &middot; {left} LEFT', {
        dropped: ledger.dropped,
        left: senbei,
      }),
  ];
  if (charges.length > 0) {
    const list = charges.map((record) =>
      t(
        record.damage > 1
          ? 'A {type} NEAR STONE {stone} (-{n} HEARTS{senbei})'
          : 'A {type} NEAR STONE {stone} (-{n} HEART{senbei})',
        {
          type: t(record.type.toUpperCase()),
          stone: record.stone,
          n: record.damage,
          senbei: record.dropped ? t(', -1 SENBEI') : '',
        },
      ),
    );
    paragraphs.push(t('CHARGED BY:<br>') + list.join('<br>'));
  } else paragraphs.push(t('NEVER CHARGED'));
  // Shibuya Scramble's photo and omamori, at Nara's shrine
  if (won) paragraphs.push(t('AT THE TORII: HER PHOTO, AND A DEER OMAMORI FOR HER CHARMS.'));
  return paragraphs.join('<br><br>');
}
function finish(base: number, bonus: string): void {
  score = Math.min(MAX_SCORE, Math.round(base * level.m));
  reportScore(score);
  if (score > bestSoFar) {
    bestSoFar = score;
    bestStore.save(bestSoFar);
  }
  byId('verdict').innerHTML = won ? t('MADE IT TO<br>THE SHRINE!') : t("ATTACKU'D");
  byId('final').textContent = String(score);
  byId('rank').textContent = rank();
  byId('story').innerHTML = story();
  byId('stats').innerHTML = t('TURNS {turns} &middot; DEER FED {fed} &middot; BEST {best}', {
    turns,
    fed: fedCount,
    best: bestSoFar,
  });
  byId('bonus').innerHTML = bonus;
  byId('mode').textContent = levelLabel(level, base);
  showScore();
}

/* ---------- HUD: the stone counter, the three buttons and the coach line ---------- */

function showScore(): void {
  scoreLabel.textContent =
    phase === 'play'
      ? t('STONE {n}/{of}', { n: stone, of: PATH })
      : String(Math.floor(score)).padStart(6, '0');
}
function setButton(button: HTMLElement, label: string, subtitle: string, enabled: boolean): void {
  button.innerHTML = label + '<small>' + subtitle + '</small>';
  button.classList.toggle('off', !enabled);
  button.setAttribute('aria-disabled', enabled ? 'false' : 'true');
}
/** Each button says what it will do this turn, and what it costs. */
function updateButtons(): void {
  const playing = phase === 'play';
  stepButton.disabled = bowButton.disabled = feedButton.disabled = !playing;
  showScore();
  if (!playing) return;
  const followers = followersByDanger(),
    next = followers[0],
    bowable = followers.filter((deer) => deer.bows > 0),
    escapes = followers.filter((deer) => Math.abs(stone + 1 - deer.home) > TYPES[deer.type].leash),
    target = feedTarget();
  let bowSubtitle: string;
  if (followers.length === 0) bowSubtitle = t('no deer to bow to');
  else if (bowable.length === 0) bowSubtitle = t('no bows left');
  else if (next?.state === 'rear' && next.bows === 0)
    bowSubtitle = t("won't stop the {type}", { type: t(next.type) });
  else
    bowSubtitle =
      bowable.length === followers.length
        ? t('+{n} turns, all {count} deer', { n: BOW_PATIENCE, count: followers.length })
        : t('+{n} turns, {some} of {count} deer', {
            n: BOW_PATIENCE,
            some: bowable.length,
            count: followers.length,
          });
  setButton(bowButton, t('BOW'), bowSubtitle, bowable.length > 0);
  setButton(
    feedButton,
    t('FEED'),
    senbei <= 0
      ? t('bag empty')
      : target !== null
        ? t('the {type}, -1 senbei (have {n})', { type: t(target.type), n: senbei })
        : t('no deer close'),
    senbei > 0 && target !== null,
  );
  setButton(
    stepButton,
    t('STEP'),
    escapes.length > 0
      ? t('lose {n} deer, stone {stone}', { n: escapes.length, stone: stone + 1 })
      : stone + 1 >= PATH
        ? t('into the torii!')
        : t('to stone {stone}', { stone: stone + 1 }),
    true,
  );
  coach();
}
function plural(count: number, word: string): string {
  return t(count === 1 ? '{n} ' + word : '{n} ' + word + 's', { n: count });
}
/* The coach: one or two plain lines over the buttons saying what matters this turn and what each
   choice would do. It always talks about the deer with the arrow over it: the one that will hurt you
   first. Tips about how things work are shown the first time they come up. */
function coach(): void {
  const followers = followersByDanger(),
    next = followers[0];
  let line: string;
  if (stone === 0 && turns === 0)
    line = t(
      'Walk to the <b class="r">TORII</b>, {path} stones away. Deer on the path want your <b class="y">SENBEI</b>, and you have {n}. Tap <b class="y">STEP</b>.',
      { path: PATH, n: senbei },
    );
  else if (next?.state === 'rear') {
    const others = followers.filter((deer) => deer !== next && deer.state === 'rear'),
      ways: string[] = [];
    if (senbei > 0) ways.push(t('<b class="y">FEED</b> it'));
    if (next.bows > 0) ways.push(t('<b class="p">BOW</b>'));
    if (Math.abs(stone + 1 - next.home) > TYPES[next.type].leash)
      ways.push(t('<b class="y">STEP</b> away (it gives up)'));
    line =
      t('<b class="r">THE {type} WITH THE ARROW CHARGES NEXT TURN</b>: -{hearts}{senbei}. ', {
        type: typeLabel(next),
        hearts: plural(TYPES[next.type].damage, 'heart'),
        senbei: senbei > 0 ? t(' and a senbei') : '',
      }) +
      (ways.length > 0
        ? t('Stop it: {ways}.', { ways: ways.join(t(', or ')) })
        : t('Nothing can stop it now. Brace!')) +
      (others.length > 0
        ? t(' Then the {deer} (one charge a turn).', {
            deer: others.map(typeLabel).join(t(' and the ')),
          })
        : '');
  } else if (lastDrawn > 0)
    line = t(
      'Your senbei drew <b class="r">{deer}</b> over: deer close by smell it. Feed where few deer are around.',
      { deer: plural(lastDrawn, 'more deer').replace('deers', 'deer') },
    );
  else if (next !== undefined && seen.follow !== true) {
    seen.follow = true;
    line = t(
      'A deer wants senbei and follows you. Its tag counts the <b class="y">turns until it charges</b>; the <b class="p">pink</b> part is how many bows it will still accept.',
    );
  } else if (next !== undefined) {
    const turnsLeft = turnsToCharge(next),
      stonesLeft = stonesToLose(next);
    line =
      t('The {type} with the arrow charges in <b class="r">{turns}</b>. ', {
        type: typeLabel(next),
        turns: plural(turnsLeft, 'turn'),
      }) +
      (senbei > 0 ? t('<b class="y">FEED</b> it, ') : '') +
      (next.bows > 0 ? t('<b class="p">BOW</b> (+{n} turns), ', { n: BOW_PATIENCE }) : '') +
      t('or walk <b class="y">{stones}</b> and it gives up.', {
        stones: plural(stonesLeft, 'stone'),
      });
  } else if (senbei === 0)
    line = t(
      'Bag empty. From here on: <b class="p">BOW</b> to buy time and keep walking to leave deer behind.',
    );
  else if (!stallUsed && STALL_STONE - stone > 0 && STALL_STONE - stone <= 3)
    line = t(
      'The <b class="y">SENBEI STALL</b> is {stones} ahead: reach it for +{n} senbei. Deer hang around it.',
      { stones: plural(STALL_STONE - stone, 'stone'), n: STALL_SENBEI },
    );
  else {
    const ahead = herd.filter(
      (deer) => deer.state !== 'fed' && deer.home > stone && deer.home <= stone + 3,
    );
    line =
      ahead.length > 0
        ? t(
            '{deer} just ahead (dots on the map up top). Bucks hit twice as hard; fawns are patient, and feeding one feeds its mom.',
            { deer: plural(ahead.length, 'deer').replace('deers', 'deer') },
          )
        : t('No deer close. <b class="y">STEP</b> on: {stones} to the torii.', {
            stones: plural(PATH - stone, 'stone'),
          });
  }
  coachLine.innerHTML = '<span>' + line + '</span>';
}
/** Floating text at a screen position that drifts up and fades over `life` seconds. */
function pop(
  text: string,
  x: number,
  y: number,
  color: string,
  life: number,
  size: number,
  boxed?: boolean,
): void {
  popups.push({
    boxed: boxed === true,
    text: text,
    x: x,
    y: y,
    color: color,
    life: life,
    maxLife: life,
    size: size,
  });
}

/* ---------- per-frame animation ---------- */

/** A position in stones to a screen x, relative to the camera. */
function screenX(at: number): number {
  return COUPLE_X + (at - camera) * STONE_PX;
}
function update(deltaSeconds: number): void {
  clock += deltaSeconds;
  for (let index = popups.length - 1; index >= 0; index--) {
    const popup = popups[index];
    if (popup === undefined) continue;
    popup.life -= deltaSeconds;
    popup.y -= 8 * deltaSeconds;
    if (popup.life <= 0) popups.splice(index, 1);
  }
  for (let index = sparks.length - 1; index >= 0; index--) {
    const spark = sparks[index];
    if (spark === undefined) continue;
    spark.life -= deltaSeconds;
    spark.x += spark.vx * deltaSeconds;
    spark.y += spark.vy * deltaSeconds;
    spark.vy += 160 * deltaSeconds;
    if (spark.life <= 0) sparks.splice(index, 1);
  }
  for (let index = crumbs.length - 1; index >= 0; index--) {
    const crumb = crumbs[index];
    if (crumb === undefined) continue;
    crumb.life -= deltaSeconds;
    crumb.x += crumb.vx * deltaSeconds;
    crumb.y += crumb.vy * deltaSeconds;
    crumb.vy += 120 * deltaSeconds;
    if (crumb.life <= 0) crumbs.splice(index, 1);
  }
  if (busy > 0) {
    busy -= deltaSeconds;
    if (busy <= 0) {
      busy = 0;
      updateButtons();
      if (queued !== null) {
        const waiting = queued;
        queued = null;
        playerTurn(waiting.kind, waiting.target);
      }
    }
  }
  if (loseTimer > 0) {
    loseTimer -= deltaSeconds;
    if (loseTimer <= 0) lose();
  }
  bagFlash = Math.max(0, bagFlash - deltaSeconds);
  emptyBannerTimer = Math.max(0, emptyBannerTimer - deltaSeconds);
  for (let index = flying.length - 1; index >= 0; index--) {
    const cracker = flying[index];
    if (cracker === undefined) continue;
    cracker.progress += deltaSeconds / 0.45;
    if (cracker.progress >= 1) flying.splice(index, 1);
  }
  bowTimer = Math.max(0, bowTimer - deltaSeconds);
  stepTimer = Math.max(0, stepTimer - deltaSeconds);
  if (hitTimer > 0) hitTimer = Math.max(0, hitTimer - deltaSeconds);
  // the camera follows the couple; during a hit it waits for the impact, then flies back with them
  const cameraTarget = hitTimer > 1.15 ? knockFrom : stone;
  const rate = hitTimer > 0 ? 5 : 9;
  camera += (cameraTarget - camera) * Math.min(1, deltaSeconds * rate);
  if (Math.abs(cameraTarget - camera) < 0.002) camera = cameraTarget;
  herd.forEach(updateDeer);
  if (phase === 'over') {
    overTimer -= deltaSeconds;
    if (overTimer <= 0 && overOverlay.hidden !== false) overOverlay.hidden = false;
  }

  function updateDeer(deer: Deer): void {
    if (deer.bubbleTime > 0) {
      deer.bubbleTime -= deltaSeconds;
      if (deer.bubbleTime <= 0) {
        deer.bubbleTime = 0;
        deer.bubble = hungry(deer) && deer.patience <= 1 ? SWEAR : '';
      }
    }
    deer.bowTime = Math.max(0, deer.bowTime - deltaSeconds);
    deer.eatTime = Math.max(0, deer.eatTime - deltaSeconds);
    deer.stamp += deltaSeconds;
    // where it walks to: its patch, its slot by the couple, the couple (charging, or eating from a hand)
    let targetX = deer.home + (deer.lane > 0 ? 0.12 : -0.12),
      speed = 3;
    if (hungry(deer)) targetX = slotX(deer);
    if (deer.chargeTime > 0) {
      deer.chargeTime -= deltaSeconds;
      targetX = knockFrom + deer.chargeFrom * 0.45;
      speed = 16;
    } else if (deer.state === 'fed' && deer.eatTime > 0) targetX = deer.x;
    if (deer.state === 'fed' && deer.handFed && deer.eatTime > 0)
      targetX = stone + (deer.x > stone ? 0.7 : -0.7);
    deer.moving = Math.abs(targetX - deer.x) > 0.06;
    deer.x += (targetX - deer.x) * Math.min(1, deltaSeconds * speed);
    const watching =
      hungry(deer) ||
      deer.chargeTime > 0 ||
      (deer.state === 'idle' && Math.abs(deer.home - stone) <= 3);
    if (deer.moving) deer.facing = targetX > deer.x ? 1 : -1;
    else if (watching) deer.facing = camera > deer.x ? 1 : -1;
  }
}

/* ---------- rendering ---------- */

function draw(): void {
  ctx.save();
  if (hitTimer > 1.1 && !reduceMotion)
    ctx.translate(Math.round(Math.random() * 2 - 1), Math.round(Math.random() * 2 - 1)); // screen shake
  drawBackground();
  if (phase === 'title') {
    ctx.restore();
    return;
  }
  drawStones();
  // figures back to front by their feet line
  const figures = coupleFigures();
  herd.forEach((deer) => {
    const x = screenX(deer.x);
    if (x < -30 || x > W + 30) return;
    const y = deerY(deer),
      frame = deerFrame(deer),
      hop = stampHop(deer),
      rearing = deer.state === 'rear';
    figures.push({
      y: y,
      draw: function (): void {
        drawShadow(x, y, LOOKS[deer.type].shadow);
        const trembleX = rearing ? x + Math.sin(clock * 30) * 0.6 : x; // a rearing deer trembles
        drawDeer(frame, trembleX, y + hop, deer.facing < 0);
        if (deer.spilled && deer.eatTime > 0)
          drawCracker(Math.round(x + (deer.facing < 0 ? -12 : 12)), y - 1);
      },
    });
  });
  figures.sort((left, right) => left.y - right.y);
  figures.forEach((figure) => {
    figure.draw();
  });
  for (const crumb of crumbs) paint('#d99a52', Math.round(crumb.x), Math.round(crumb.y), 1, 1);
  for (const spark of sparks) {
    ctx.globalAlpha = Math.min(1, spark.life * 2);
    paint(spark.color, Math.round(spark.x), Math.round(spark.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  const tags = layoutTags();
  drawBubbles(tags);
  drawTags(tags);
  drawFlying();
  for (const popup of popups) {
    ctx.globalAlpha = Math.min(1, (popup.life / popup.maxLife) * 2);
    if (popup.boxed) {
      // the ones that matter (a charge, the stall) on a dark plate so they read over the forest
      const plateWidth = popup.text.length * popup.size + 8;
      paint(
        '#000',
        Math.round(popup.x - plateWidth / 2) - 1,
        Math.round(popup.y) - 4,
        plateWidth + 2,
        popup.size + 8,
      );
      paint(
        '#3a120e',
        Math.round(popup.x - plateWidth / 2),
        Math.round(popup.y) - 3,
        plateWidth,
        popup.size + 6,
      );
    }
    drawText(popup.text, popup.x, popup.y, popup.color, popup.size, 'center');
  }
  ctx.globalAlpha = 1;
  if (emptyBannerTimer > 0 && phase === 'play') {
    ctx.globalAlpha = Math.min(1, emptyBannerTimer * 2);
    paint('#000', 22, 70, 116, 22);
    paint('#5a1a14', 23, 71, 114, 20);
    drawText(t('BAG EMPTY!'), 80, 74, '#ffd257', 6, 'center');
    drawText(t('bow and walk on'), 80, 83, '#fff3dc', 4, 'center');
    ctx.globalAlpha = 1;
  }
  // the camera's flash as he takes her photo at the torii (softer with reduced motion)
  const sinceWin = phase === 'over' && won ? 2 - overTimer : 1;
  if (sinceWin < 0.35) {
    ctx.globalAlpha = (1 - sinceWin / 0.35) * (reduceMotion ? 0.25 : 0.7);
    paint('#fff', 0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawTop();
}

function drawBackground(): void {
  // the torii sits at about (480,300) in the scenery; walking the path zooms in on it
  let zoom = clamp(camera / PATH, 0, 1);
  zoom = zoom * zoom * (3 - 2 * zoom); // smoothstep
  if (!loaded(scenery)) {
    paint('#24361a', 0, 0, W, H);
    return;
  }
  const sourceHeight = lerp(SCENERY_H, 360, zoom),
    sourceWidth = (sourceHeight * W) / H,
    centreX = lerp(470, 482, zoom),
    centreY = lerp(384, 318, zoom);
  const sourceLeft = clamp(centreX - sourceWidth / 2, 0, SCENERY_W - sourceWidth),
    sourceTop = clamp(centreY - sourceHeight / 2, 0, SCENERY_H - sourceHeight);
  ctx.drawImage(scenery, sourceLeft, sourceTop, sourceWidth, sourceHeight, 0, 0, W, H);
  // a soft band of path for the stones and figures
  ctx.fillStyle = 'rgba(30,20,10,.18)';
  ctx.fillRect(0, GROUND_Y - 14, W, 26);
}
function drawStones(): void {
  for (let stoneIndex = Math.floor(camera) - 3; stoneIndex <= Math.ceil(camera) + 6; stoneIndex++) {
    if (stoneIndex < 0 || stoneIndex > PATH) continue;
    const x = screenX(stoneIndex);
    if (x < -12 || x > W + 12) continue;
    const last = stoneIndex === PATH;
    ctx.fillStyle = last ? '#b8302a' : 'rgba(150,150,140,.85)';
    ctx.beginPath();
    ctx.ellipse(Math.round(x), GROUND_Y + 4, 8, 2.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = last ? '#e05a48' : 'rgba(200,200,190,.9)';
    ctx.fillRect(Math.round(x) - 5, GROUND_Y + 2, 9, 1);
    if (stoneIndex === STALL_STONE) drawStall(x);
    if (last) drawGate(x);
  }
}
function drawStall(x: number): void {
  const left = Math.round(x) + 6, // beside its stone, so the couple standing on it doesn't cover it
    top = GROUND_Y - 36;
  paint('#000', left - 1, top + 10, 30, 19);
  paint('#7a4a28', left, top + 11, 28, 17);
  paint('#9a6234', left, top + 11, 28, 3); // counter
  for (let stripe = 0; stripe < 7; stripe++)
    paint(stripe % 2 ? '#fff3dc' : '#c8322f', left - 2 + stripe * 4.6, top, 5, 7); // awning
  paint('#000', left - 2, top + 7, 32, 1);
  paint('#5a3418', left + 1, top + 7, 2, 4);
  paint('#5a3418', left + 25, top + 7, 2, 4);
  // senbei stacks, sold out once used
  for (let stack = 0; stack < 4; stack++) {
    paint('#000', left + 3 + stack * 6, top + 14, 5, 4);
    paint(stallUsed ? '#7a5a3a' : '#e0a85a', left + 4 + stack * 6, top + 15, 3, 2);
  }
  drawText(t('SENBEI'), left + 14, top + 22, '#ffd257', 3, 'center');
}
function drawGate(x: number): void {
  const centre = Math.round(x);
  paint('#000', centre - 17, GROUND_Y - 47, 34, 5);
  paint('#c8322f', centre - 16, GROUND_Y - 46, 32, 3);
  paint('#000', centre - 14, GROUND_Y - 40, 28, 3);
  paint('#c8322f', centre - 13, GROUND_Y - 39, 26, 1);
  paint('#000', centre - 12, GROUND_Y - 43, 4, 46);
  paint('#c8322f', centre - 11, GROUND_Y - 43, 2, 45);
  paint('#000', centre + 8, GROUND_Y - 43, 4, 46);
  paint('#c8322f', centre + 9, GROUND_Y - 43, 2, 45);
}
/** One frame out of an animation cycle's list of atlas frames. */
function frameAt(frames: readonly number[], index: number): number {
  return need(frames[index], `frame ${String(index)}`);
}
function deerFrame(deer: Deer): number {
  const frames = DEER_FRAMES[deer.type];
  if (deer.chargeTime > 0) return frameAt(frames.charge, Math.floor(clock * 6) % 2);
  if (deer.state === 'fed') {
    if (deer.eatTime > 0)
      return deer.handFed ? frames.hand : frameAt(frames.eat, Math.floor(clock * 3) % 2);
    return deer.type === 'buck' ? frames.idle : frames.rest;
  }
  if (deer.state === 'rear') return frames.rear;
  if (deer.moving) return frameAt(frames.walk, Math.floor(clock * 8) % frames.walk.length);
  if (deer.state === 'rest') return frames.rest;
  if (deer.bowTime > 0) return frames.bow;
  if (deer.state === 'hungry') {
    const calm = deer.patience / TYPES[deer.type].patience;
    // bowing politely for a cracker
    if (calm > 0.55)
      return frames.bow2 !== undefined && Math.floor(clock * 1.5) % 2 ? frames.bow2 : frames.bow;
    return frames.look; // staring at you, stamping
  }
  return Math.floor(clock / 3 + deer.home) % 2 ? frames.idle2 : frames.idle;
}
/** The deer's feet line: by the couple it stands on its slot's side, otherwise in its lane. */
function deerY(deer: Deer): number {
  if (hungry(deer)) return GROUND_Y + (slotOf(deer).depth > 0 ? 6 : -5);
  if (deer.chargeTime > 0) return GROUND_Y + (deer.chargeFrom > 0 ? 6 : -5);
  return GROUND_Y + deer.lane * 6;
}
/** The top of a deer's speech bubble's tail. */
function bubbleTop(deer: Deer): number {
  if (hungry(deer) && deer.chargeTime <= 0) return deerY(deer) - LOOKS[deer.type].ask - 17; // over its tag
  return deerY(deer) - LOOKS[deer.type].bubble - (deer.state === 'rear' ? 6 : 0);
}
/** An impatient deer stamps: a little hop, faster when it is about to blow. */
function stampHop(deer: Deer): number {
  if (deer.state !== 'hungry' || deer.moving || deer.chargeTime > 0) return 0;
  const calm = deer.patience / TYPES[deer.type].patience;
  if (calm > 0.55) return 0;
  const rate = deer.patience <= 1 ? 7 : 4;
  return Math.floor(deer.stamp * rate) % 3 === 0 ? -1.5 : 0;
}
/** The couple as two depth-sorted figures, her a little behind him; their posture is their health. */
function coupleFigures(): Figure[] {
  const figures: Figure[] = [];
  const dazed = hearts <= 1,
    hurt = hearts <= HEARTS - 2;
  const drawOrder: Who[] = ['her', 'him'];
  drawOrder.forEach((who) => {
    const frames = PERSON_FRAMES[who],
      x = COUPLE_X + (who === 'him' ? 7 : -8),
      y = GROUND_Y + (who === 'him' ? 1 : -1);
    let frame = frames.stand,
      rotation = 0,
      lift = 0;
    if (phase === 'over' && !won && hearts <= 0) frame = frames.down;
    else if (hitTimer > 0) {
      // the knock-back: hit, flung through the air (the other one runs after), tumble, dazed
      const elapsed = HIT_TIME - hitTimer,
        isHit = who === hitWho;
      if (elapsed < 0.25) frame = isHit ? frames.hit : frames.stand;
      else if (elapsed < 0.85) {
        frame = isHit ? frames.knock : frames.run;
        lift = isHit ? -Math.sin(((elapsed - 0.25) / 0.6) * Math.PI) * 14 : 0;
      } else if (elapsed < 1.1) frame = isHit ? frames.tumble : frames.stand;
      else frame = isHit ? frames.dazed : frames.stand;
    } else if (stepTimer > 0 || (phase === 'over' && won))
      frame = Math.floor(clock * 8) % 2 ? frames.run : frames.stand;
    else if (dazed) frame = Math.floor(clock * 2) % 2 ? frames.dizzy : frames.dazed;
    else if (hurt && who === lastHit && Math.floor(clock / 2.5) % 3 === 0) frame = frames.dazed;
    if (bowTimer > 0 && hitTimer <= 0) {
      // tip forward over 0.2 s, hold, straighten up over the last 0.2 s
      rotation =
        Math.sin((Math.min(1, (0.7 - bowTimer) / 0.2) * Math.PI) / 2) *
        0.38 *
        (bowTimer < 0.2 ? bowTimer / 0.2 : 1);
    }
    // having won, they walk off to the right
    const walkX = phase === 'over' && won ? x + Math.min(80, (2 - overTimer) * 40) : x;
    figures.push({
      y: y,
      draw: function (): void {
        drawShadow(walkX, y, 9);
        drawPerson(frame, walkX, y + lift, rotation);
      },
    });
  });
  return figures;
}
/** Speech bubbles on top of everything; the swearing ones last so they read. */
function drawBubbles(tags: Tag[]): void {
  const talkers = herd.filter((deer) => {
    const x = screenX(deer.x);
    return deer.bubble !== '' && x > -20 && x < W + 20;
  });
  talkers.sort((left, right) => (left.bubble === SWEAR ? 1 : 0) - (right.bubble === SWEAR ? 1 : 0));
  // several deer swearing at once would bury the scene in text: they take turns saying it in full,
  // and the rest show a short red "!!!" or "grr" until it's their turn
  const swearing = talkers.filter((deer) => deer.bubble === SWEAR);
  let speaker: Deer | null = null;
  if (swearing.length > 1) {
    const first = swearing[0],
      second = swearing[1];
    const apart =
      swearing.length === 2 &&
      first !== undefined &&
      second !== undefined &&
      Math.abs(screenX(first.x) - screenX(second.x)) > 64;
    if (!apart) speaker = swearing[Math.floor(clock / 1.8) % swearing.length] ?? null;
  }
  // lay them out first, then nudge any that would overlap upwards so every one reads
  const placed: Rect[] = tags.map((tag) => ({
    x: tag.x,
    y: tag.y - 7,
    width: tag.width,
    height: tag.height + 7,
  })); // a tag and the arrow over it
  function place(deer: Deer, text: string): void {
    const box = bubbleBox(text, screenX(deer.x), bubbleTop(deer));
    for (let pass = 0; pass < 6; pass++) {
      const overlapping = placed.find(
        (other) =>
          box.x < other.x + other.width + 2 &&
          other.x < box.x + box.width + 2 &&
          box.y < other.y + other.height + 3 &&
          other.y < box.y + box.height + 3,
      );
      if (overlapping === undefined) break;
      box.y = overlapping.y - box.height - 4;
    }
    placed.push(box);
    drawBubble(
      screenX(deer.x),
      box,
      text === SWEAR || text === 'attacku!' || text === '!!!' || text === 'grrr...',
    );
  }
  if (speaker !== null) place(speaker, SWEAR);
  talkers.forEach((deer) => {
    if (deer === speaker) return;
    let text = deer.bubble;
    if (speaker !== null && text === SWEAR) text = '!!!';
    place(deer, text);
  });
}
/** Where a bubble with `text` goes: its lines and its box, centred over x with its tail ending at y. */
function bubbleBox(text: string, x: number, y: number): BubbleBox {
  const angry = text === SWEAR,
    size = 4,
    maxChars = angry ? 12 : 14,
    lines: string[] = [],
    words = t(text),
    // Japanese and Korean copy comes with narrow spaces (see engine/i18n.ts)
    gap = words.includes('\u2005') ? '\u2005' : ' ';
  // word-wrap to maxChars per line
  let currentLine = '';
  words.split(gap).forEach((word) => {
    if ((currentLine + gap + word).trim().length > maxChars) {
      lines.push(currentLine.trim());
      currentLine = word;
    } else currentLine = (currentLine + gap + word).trim();
  });
  if (currentLine) lines.push(currentLine);
  let widestLine = 0;
  lines.forEach((line) => {
    widestLine = Math.max(widestLine, line.length * size);
  });
  const width = widestLine + 6,
    height = lines.length * (size + 2) + 4;
  return {
    lines: lines,
    width: width,
    height: height,
    x: clamp(Math.round(x - width / 2), 2, W - width - 2),
    y: Math.round(y - height - 4),
    tail: y,
  };
}
/** Draws a bubble laid out by bubbleBox, its tail pointing down at x; `angry` ones are red. */
function drawBubble(x: number, box: BubbleBox, angry: boolean): void {
  const size = 4,
    left = box.x,
    top = box.y,
    width = box.width,
    height = box.height;
  const fill = angry ? '#ffe2dc' : '#fffaf0',
    ink = angry ? '#b0201c' : '#2a1a10';
  paint('#000', left - 1, top - 1, width + 2, height + 2);
  paint(fill, left, top, width, height);
  // the tail (only when the bubble still sits over its deer)
  if (box.tail - (top + height) < 8) {
    const tailX = clamp(Math.round(x), left + 3, left + width - 4);
    paint('#000', tailX - 2, top + height, 5, 1);
    paint(fill, tailX - 1, top + height, 3, 1);
    paint('#000', tailX - 1, top + height + 1, 3, 1);
    paint(fill, tailX, top + height, 1, 2);
    paint('#000', tailX, top + height + 2, 1, 1);
  }
  // plain text, no shadow (so not drawText())
  ctx.font = String(size) + 'px "Press Start 2P",monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = ink;
  box.lines.forEach((line, lineIndex) => {
    ctx.fillText(line, left + 3, top + 3 + lineIndex * (size + 2));
  });
}
/* Over every deer that is following you, a tag: a senbei and the turns until it charges (white, yellow
   at 2, red at 1, "!" when it charges next turn), then in pink a bowing figure and the bows it will still
   accept. Tags that would overlap stack upwards; none leaves the screen. */
function layoutTags(): Tag[] {
  const tags: Tag[] = [];
  herd
    .filter((deer) => hungry(deer) && deer.chargeTime <= 0)
    .sort((left, right) => left.x - right.x)
    .forEach((deer) => {
      const width = deer.bows > 0 ? 27 : 16,
        height = 9;
      const centreX = Math.round(screenX(deer.x));
      if (centreX < -12 || centreX > W + 12) return;
      const tag: Tag = {
        deer: deer,
        width: width,
        height: height,
        x: clamp(centreX - 8, 1, W - width - 1),
        y: deerY(deer) - LOOKS[deer.type].ask - 9,
      };
      for (let pass = 0; pass < 6; pass++) {
        const overlapping = tags.find(
          (other) =>
            tag.x < other.x + other.width + 1 &&
            other.x < tag.x + tag.width + 1 &&
            tag.y < other.y + other.height + 1 &&
            other.y < tag.y + tag.height + 1,
        );
        if (overlapping === undefined) break;
        tag.y = overlapping.y - height - 2;
      }
      tags.push(tag);
    });
  return tags;
}
function drawTags(tags: Tag[]): void {
  const marked =
    phase === 'play' ? (followersByDanger()[0] ?? (senbei > 0 ? feedTarget() : null)) : null;
  tags.forEach((tag) => {
    const deer = tag.deer,
      turnsLeft = turnsToCharge(deer),
      color = turnsLeft <= 1 ? '#ff4a3a' : turnsLeft === 2 ? '#ffd257' : '#fffaf0';
    paint('#000', tag.x - 1, tag.y - 1, tag.width + 2, tag.height + 2);
    paint(color, tag.x, tag.y, 15, tag.height);
    drawCracker(tag.x + 4, tag.y + 4);
    ctx.font = '5px "Press Start 2P",monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#2a1a10';
    ctx.fillText(
      deer.state === 'rear' ? '!' : String(Math.min(9, turnsLeft)),
      tag.x + 9,
      tag.y + 2,
    );
    if (deer.bows > 0) {
      // pink: a little bowing figure and the bows left
      paint('#ff9fbf', tag.x + 15, tag.y, 12, tag.height);
      paint('#2a1a10', tag.x + 16, tag.y + 2, 2, 2); // head
      paint('#2a1a10', tag.x + 18, tag.y + 3, 2, 1); // back, bent over
      paint('#2a1a10', tag.x + 19, tag.y + 4, 1, 4); // legs
      ctx.fillStyle = '#2a1a10';
      ctx.fillText(String(deer.bows), tag.x + 21, tag.y + 2);
    }
    if (deer === marked) drawArrow(tag.x + 7, tag.y - 2);
  });
  // the deer FEED would reach while none is following: just the arrow over it
  if (marked !== null && !hungry(marked)) {
    const x = clamp(Math.round(screenX(marked.x)), 4, W - 4);
    drawArrow(x, deerY(marked) - LOOKS[marked.type].ask);
  }
}
/** The bouncing yellow arrow over the deer the coach is talking about (and FEED would feed), tip at (x, y). */
function drawArrow(x: number, y: number): void {
  const bob = Math.floor(clock * 4) % 2;
  paint('#000', x - 4, y - 6 - bob, 9, 4);
  paint('#000', x - 2, y - 2 - bob, 5, 2);
  paint('#ffd257', x - 3, y - 5 - bob, 7, 2);
  paint('#ffd257', x - 2, y - 3 - bob, 5, 1);
  paint('#ffd257', x - 1, y - 2 - bob, 3, 1);
  paint('#ffd257', x, y - 1 - bob, 1, 1);
}
/** Crackers in the air: from the bag up top to a deer's mouth (fed), or arcing to the ground (dropped in a charge). */
function drawFlying(): void {
  flying.forEach((cracker) => {
    const targetX = screenX(cracker.to.x),
      targetY = cracker.spill ? deerY(cracker.to) - 2 : deerY(cracker.to) - 24,
      progress = cracker.progress;
    const x = lerp(cracker.fromX, targetX, progress),
      y = lerp(cracker.fromY, targetY, progress) - Math.sin(progress * Math.PI) * 18;
    drawCracker(Math.round(x), Math.round(y));
  });
}
function drawCracker(x: number, y: number): void {
  paint('#000', x - 2, y - 2, 5, 5);
  paint('#d99a52', x - 1, y - 1, 3, 3);
  paint('#8a5a2a', x, y, 1, 1);
}
/* Up top: hearts and crackers in the bag, then the whole path at a glance (every deer on it, the stall, the torii),
   so you can plan the next few stones. */
function drawTop(): void {
  const y = 22;
  paint('rgba(0,0,0,.55)', 0, y - 2, W, 26);
  for (let heart = 0; heart < HEARTS; heart++) drawHeart(4 + heart * 9, y, heart < hearts);
  // the bag: SENBEI and how many, then one cracker per senbei; it flashes when the count changes
  const flash = bagFlash > 0 && Math.floor(bagFlash * 10) % 2 === 0;
  drawText(t('SENBEI'), 46, y + 1, flash ? '#fff3dc' : '#ffd257', 4);
  drawText(String(senbei), 72, y, senbei === 0 ? '#ff7a6a' : flash ? '#fff3dc' : '#ffd257', 6);
  for (let cracker = 0; cracker < senbei; cracker++) {
    const crackerX = W - 6 - cracker * 7;
    if (crackerX < 86) break;
    drawCracker(crackerX, y + 4);
  }
  drawPathMap(y + 16);
}
function drawHeart(x: number, y: number, full: boolean): void {
  const color = full ? '#e8384a' : '#4a2a2a';
  paint('#000', x, y + 1, 7, 5);
  paint('#000', x + 1, y + 6, 5, 1);
  paint('#000', x + 2, y + 7, 3, 1);
  paint(color, x + 1, y + 1, 2, 2);
  paint(color, x + 4, y + 1, 2, 2);
  paint(color, x + 1, y + 3, 5, 2);
  paint(color, x + 2, y + 5, 3, 1);
}
/** The whole path on one line at height `mapY`: the stall, the torii, every deer by its mood, and you. */
function drawPathMap(mapY: number): void {
  const mapLeft = 8,
    mapRight = 150;
  /** A stone to its x on the map. */
  function mapX(at: number): number {
    return Math.round(mapLeft + ((mapRight - mapLeft) * at) / PATH);
  }
  paint('#5a4a30', mapLeft, mapY, mapRight - mapLeft, 1);
  paint('#000', mapX(STALL_STONE) - 2, mapY - 3, 5, 4);
  paint('#c8322f', mapX(STALL_STONE) - 1, mapY - 2, 3, 2);
  paint('#c8322f', mapRight - 2, mapY - 5, 6, 1);
  paint('#c8322f', mapRight - 1, mapY - 4, 1, 5);
  paint('#c8322f', mapRight + 2, mapY - 4, 1, 5);
  herd.forEach((deer) => {
    let color: string;
    if (deer.state === 'fed') color = '#5f8f3a';
    else if (hungry(deer))
      color = deer.state === 'rear' || deer.patience <= 1 ? '#ff4a3a' : '#ffd257';
    else color = LOOKS[deer.type].mapColor;
    const dotX = mapX(deer.home),
      dotY = mapY - 1 - (deer.lane > 0 ? 0 : 2);
    if (deer.type === 'fawn') paint(color, dotX, dotY + 1, 1, 1);
    else paint(color, dotX, dotY, 2, 2);
    if (deer.type === 'buck' && deer.state !== 'fed') {
      // antlers
      paint(color, dotX - 1, dotY - 2, 1, 2);
      paint(color, dotX + 2, dotY - 2, 1, 2);
    }
    if (deer.state === 'rest') paint('#9fd8ff', dotX + 1, dotY - 2, 1, 1); // asleep
  });
  const you = mapX(camera);
  paint('#000', you - 2, mapY - 2, 5, 5);
  paint('#fff3dc', you - 1, mapY - 1, 3, 3);
}

/* ---------- input ---------- */

/** The feedable deer under a tap at world (worldX, worldY), nearest its body centre. */
function deerAt(worldX: number, worldY: number): Deer | null {
  let found: Deer | null = null,
    nearest = 1e9;
  for (const deer of herd) {
    if (!feedable(deer)) continue;
    const x = screenX(deer.x),
      y = deerY(deer),
      reach = LOOKS[deer.type].reach;
    if (worldX < x - 18 || worldX > x + 18 || worldY < y - reach - 4 || worldY > y + 6) continue;
    // distance to the middle of its body, counting height half as much as width
    const distance = Math.abs(worldX - x) + Math.abs(worldY - (y - reach / 2)) * 0.5;
    if (distance < nearest) {
      nearest = distance;
      found = deer;
    }
  }
  return found;
}
canvas.addEventListener('pointerdown', (event) => {
  if (phase !== 'play') return;
  const rect = canvas.getBoundingClientRect(),
    worldX = ((event.clientX - rect.left) / rect.width) * W,
    worldY = ((event.clientY - rect.top) / rect.height) * H;
  const tapped = deerAt(worldX, worldY);
  if (tapped !== null) {
    playerTurn('feed', tapped);
    return;
  }
  // a deer further off: say why nothing happened
  const far = herd.some((deer) => {
    const x = screenX(deer.x),
      y = deerY(deer);
    return deer.state !== 'fed' && Math.abs(worldX - x) < 15 && worldY > y - 32 && worldY < y + 6;
  });
  if (far && busy <= 0) pop(t('TOO FAR AWAY'), worldX, worldY - 10, '#fff3dc', 0.9, 4);
});
stepButton.addEventListener('click', () => {
  playerTurn('step');
});
bowButton.addEventListener('click', () => {
  playerTurn('bow');
});
feedButton.addEventListener('click', () => {
  playerTurn('feed');
});
const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const key = event.key;
  // a focused button handles its own Enter and Space (a level button starts that level)
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (phase === 'play') {
    if (key === 'ArrowRight' || key === ' ') {
      event.preventDefault();
      playerTurn('step');
    } else if (key === 'ArrowDown' || key === 'b' || key === 'B') {
      event.preventDefault();
      playerTurn('bow');
    } else if (key === 'f' || key === 'F' || key === 'ArrowUp') {
      event.preventDefault();
      playerTurn('feed');
    }
  } else if (key === 'Enter' || key === ' ') {
    // on the title, or on the game-over panel once it is up
    if (phase === 'title' || overTimer <= 0) {
      event.preventDefault();
      startGame();
    }
  }
  if (key === 'm' || key === 'M') toggleMute();
});

/* ---------- menus ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  startGame();
});
byId('levels').addEventListener('click', () => {
  phase = 'title';
  score = 0;
  showScore();
  overOverlay.hidden = true;
  pad.hidden = true;
  coachLine.hidden = true;
  titleOverlay.hidden = false;
});
byId('again').addEventListener('click', startGame);

/* ---------- sound effects ---------- */

const sfx = {
  step(): void {
    beep(220, 0.05, 'triangle', 0.05, -60);
  },
  bow(): void {
    beep(523, 0.1, 'sine', 0.05);
    beep(392, 0.16, 'sine', 0.05, 0, 0.1);
  },
  nope(): void {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  feed(): void {
    beep(660, 0.05, 'triangle', 0.05);
    beep(880, 0.05, 'triangle', 0.05, 0, 0.06);
    beep(1175, 0.08, 'triangle', 0.05, 0, 0.12);
  },
  notice(): void {
    beep(988, 0.04, 'square', 0.03);
  },
  angry(): void {
    beep(140, 0.16, 'sawtooth', 0.05, -30);
  },
  rear(): void {
    beep(300, 0.12, 'sawtooth', 0.06, 300);
  },
  hit(): void {
    beep(110, 0.2, 'square', 0.09, -60);
    beep(70, 0.3, 'sawtooth', 0.07, -30, 0.08);
  },
  stall(): void {
    [784, 988, 1175].forEach((frequency, note) => {
      beep(frequency, 0.1, 'triangle', 0.05, 0, note * 0.08);
    });
  },
  giveup(): void {
    beep(330, 0.1, 'triangle', 0.04, -120);
  },
  /** his camera at the torii: the shutter, as in Shibuya */
  snap(): void {
    beep(1800, 0.03, 'square', 0.05);
    beep(900, 0.05, 'square', 0.04, 0, 0.04);
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((frequency, note) => {
      beep(frequency, 0.14, 'square', 0.05, 0, note * 0.09);
    });
  },
  over(): void {
    [784, 659, 587, 440, 392].forEach((frequency, note) => {
      beep(frequency, 0.28, 'triangle', 0.07, 0, note * 0.2);
    });
  },
};

/* ---------- start ---------- */

showScore();
startLoop(update, draw);
