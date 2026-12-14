// shikattacku: game code. Built into one inline script by tools/build-games.mjs.
//
// A turn-based walk from Nara Station to Todaiji on a grid seen from the side: three lanes (the
// park, the sidewalk, the road with the Nara Marathon on it) and PATH columns. Each turn the
// couple either moves one tile or deals with the deer next to them (hand a senbei over, throw two
// into the park, scatter three at their feet, or shoo), then the runners and the deer take their
// turn (see playerTurn, runnersTurn and deerTurn). Deer smell the senbei from further away the
// more the couple holds, so the aim is to be rid of them fast. The file runs top to bottom as:
// state, game rules, the end, HUD and coach, per-frame animation, rendering, input, menus. The
// numbers and types are in data.ts, the canvas in screen.ts, the props drawn in code in art.ts,
// the cutscenes in scenes.ts, the sounds in sfx.ts.
import { initAudio, unlockAudio, muteButton } from '../engine/audio';
import { clamp, lerp, prefersReducedMotion } from '../engine/draw';
import { byId, buttonById, itemAt, need } from '../engine/dom';
import { cutscene } from '../engine/cutscene';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { reportProgress, reportScore, bestScore, onLevelPick, levelLabel } from '../engine/arcade';
import { t } from './i18n';
import { DEER_FRAMES, PERSON_FRAMES } from './sprites';
import {
  BUMP_BACK,
  BUSY_HIT,
  BUSY_TURN,
  CHARGE_CLOTHES,
  CHARGE_REACH,
  CLOTHES,
  COUPLE_SX,
  EAT_TURNS,
  H,
  LANE_BOTTOM,
  LANE_NAMES,
  LANE_TOP,
  LANE_Y,
  LEVELS,
  LOCK_TURNS,
  LOOKS,
  MAX_SCORE,
  NANDAIMON,
  PARK,
  PATH,
  ROAD,
  RUSH,
  SCATTER_COST,
  SCATTER_PULL,
  SCENT_PER,
  SHOO_PUSH,
  SHOO_TURNS,
  SIDEWALK,
  SWEAR,
  THROW_AHEAD,
  THROW_COST,
  THROW_RANGE,
  THROW_REST,
  TILE,
  TYPES,
  W,
  WANDER,
} from './data';
import type {
  Action,
  Deer,
  DeerType,
  Figure,
  FlyingCracker,
  Ledger,
  Level,
  LossRecord,
  Particle,
  Phase,
  Pile,
  Popup,
  Rect,
  Tile,
  Who,
} from './data';
import { canvas, ctx, drawDeer, drawPerson, drawShadow, drawText, paint } from './screen';
import {
  bubbleBox,
  drawArrow,
  drawBubble,
  drawBurner,
  drawClothing,
  drawCracker,
  drawDaibutsuden,
  drawLantern,
  drawNandaimon,
  drawRunner,
  drawSmoke,
  drawStation,
  drawTree,
} from './art';
import { INTRO_PAGES, LOSE_PAGE, WIN_PAGE } from './scenes';
import { sfx } from './sfx';

/* ---------- DOM ---------- */

const scoreLabel = byId('score'),
  titleOverlay = byId('title'),
  overOverlay = byId('over'),
  pad = byId('pad'),
  coachLine = byId('coach');
const buttons: Record<Action, HTMLButtonElement> = {
  hand: buttonById('hand'),
  throw: buttonById('throw'),
  scatter: buttonById('scatter'),
  shoo: buttonById('shoo'),
  back: buttonById('back'),
  up: buttonById('up'),
  down: buttonById('down'),
  step: buttonById('step'),
};
const ACTIONS = Object.keys(buttons) as Action[];
const reduceMotion = prefersReducedMotion();
const bestStore = bestScore('shikattacku.best');

function pickRandom<T>(options: readonly T[]): T {
  return need(options[Math.floor(Math.random() * options.length)], 'random pick');
}

/* ---------- state ---------- */

let level: Level = LEVELS[0];
let phase: Phase = 'title',
  clock = 0, // seconds since load, drives every animation cycle
  bestSoFar = bestStore.read(),
  score = 0,
  introSeen = false; // the intro plays once, before the first walk
let col = 0, // the couple's tile
  lane = SIDEWALK,
  furthest = 0, // the furthest column reached, reported to the arcade
  camera = 0, // the column the view follows; trails `col`
  coupleX = 0, // where the couple are drawn: x in columns, y in px
  coupleY = LANE_Y[SIDEWALK],
  senbei = 0,
  clothes = 0,
  turns = 0,
  holding = 0, // turns ended still holding senbei
  fedCount = 0,
  bumps = 0,
  runIn = 0, // turns until the next pack of runners
  scentBoost = 0, // extra scent range this turn, after a scatter
  throwRest = 0, // turns until the arm can throw again
  won = false,
  endTimer = 0, // seconds until the ending's cutscene
  loseTimer = 0; // seconds from the last piece of clothing going to the end
let herd: Deer[] = [],
  piles: Pile[] = [],
  popups: Popup[] = [],
  sparks: Particle[] = [],
  flying: FlyingCracker[] = [];
let busy = 0, // input waits while > 0 (one tap is kept for when it ends)
  queued: { action: Action; target: Deer | null } | null = null,
  stepTimer = 0, // the couple's walk
  hitTimer = 0, // the couple knocked about by a charge or the runners
  hitWho: Who = 'him',
  runnerTime = 0, // a pack of runners crossing the screen
  runnerSeed = 0,
  bagFlash = 0,
  nextId = 0;
/** What happened to the senbei and the clothes, for the game-over panel: the "why" of the game. */
let ledger: Ledger = { start: 0, handed: 0, thrown: 0, scattered: 0, charged: 0 },
  losses: LossRecord[] = [];
/** Why the last bad thing happened, for the coach; cleared when the next turn starts. */
let why = '';

/* ---------- the grid ---------- */

function here(): Tile {
  return { col, lane };
}
/** Tiles apart, counting diagonals as one (the eight tiles around you are "next to you"). */
function apart(a: Tile, b: Tile): number {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.lane - b.lane));
}
function deerOn(tileCol: number, tileLane: number): Deer | undefined {
  return herd.find((deer) => deer.col === tileCol && deer.lane === tileLane);
}
/** A tile a deer may move to: on the route, off the road, not taken. */
function openForDeer(tileCol: number, tileLane: number): boolean {
  return (
    tileCol >= 0 &&
    tileCol < PATH &&
    (tileLane === PARK || tileLane === SIDEWALK) &&
    !(tileCol === col && tileLane === lane) &&
    deerOn(tileCol, tileLane) === undefined
  );
}
/** How far the deer smell the senbei you hold: further the more you hold, nothing once you hold none. */
function scent(): number {
  return senbei <= 0 ? 0 : 1 + Math.ceil(senbei / SCENT_PER);
}
function nextTo(deer: Deer): boolean {
  return apart(deer, here()) === 1;
}
/** Will take a senbei from you, or be shooed: next to you and not busy eating or fighting. */
function reachable(deer: Deer): boolean {
  return (
    nextTo(deer) &&
    deer.state !== 'calm' &&
    deer.state !== 'lured' &&
    deer.state !== 'locked' &&
    deer.chargeTime <= 0
  );
}
/** Turns until a hungry deer gets next to you, if nothing is in its way. */
function turnsToReach(deer: Deer): number {
  return Math.max(1, Math.ceil((apart(deer, here()) - 1) / RUSH));
}
/** Next to you, hungry, and counting down to a nibble (or, a buck, to rearing up). */
function thronging(deer: Deer): boolean {
  return deer.state === 'hungry' && nextTo(deer);
}
/** It nibbles (or a buck gets angry) at the end of this turn unless something is done. */
function urgent(deer: Deer): boolean {
  return thronging(deer) && !deer.angry && deer.close && deer.bite <= 1;
}
/** It charges at the end of this turn. */
function charging(deer: Deer): boolean {
  return deer.angry && deer.fuse === 0 && apart(deer, here()) <= CHARGE_REACH;
}
/** Most dangerous first: about to charge, then about to nibble, then the rest by how soon. */
function danger(deer: Deer): number {
  if (charging(deer)) return 0;
  if (deer.angry) return 1;
  if (urgent(deer)) return deer.type === 'buck' ? 2 : 3;
  if (thronging(deer)) return 4 + deer.bite;
  return 20 + apart(deer, here());
}
function byDanger(left: Deer, right: Deer): number {
  return danger(left) - danger(right) || right.id - left.id;
}
/** The deer HAND feeds: the most dangerous one next to you. */
function handTarget(): Deer | null {
  return herd.filter(reachable).sort(byDanger)[0] ?? null;
}
/** Where thrown senbei land: in the park, a few columns ahead. */
function throwSpot(): Tile {
  return { col: Math.min(PATH - 1, col + THROW_AHEAD), lane: PARK };
}
/** The deer that would run for thrown senbei: the hungry ones in range, most dangerous first,
    one for each senbei thrown. */
function lurable(): Deer[] {
  const spot = throwSpot();
  return herd
    .filter(
      (deer) => deer.state === 'hungry' && deer.chargeTime <= 0 && apart(deer, spot) <= THROW_RANGE,
    )
    .sort(byDanger)
    .slice(0, Math.min(THROW_COST, senbei));
}
/** The tile a move goes to. */
function moveTarget(action: Action): Tile {
  if (action === 'step') return { col: col + 1, lane };
  if (action === 'back') return { col: col - 1, lane };
  if (action === 'up') return { col, lane: lane - 1 };
  return { col, lane: lane + 1 };
}
/** The deer's type in capitals, for the coach. */
function typeLabel(deer: Deer): string {
  return t(deer.type.toUpperCase());
}
/** Speech bubble; `life` 0 keeps it up until replaced. */
function say(deer: Deer, text: string, life = 1.4): void {
  deer.bubble = text;
  deer.bubbleTime = life;
}

/* ---------- the route ---------- */

function newDeer(type: DeerType, tileCol: number, tileLane: number): Deer {
  return {
    id: nextId++,
    type,
    col: tileCol,
    lane: tileLane,
    state: type !== 'buck' && Math.random() < 0.25 ? 'rest' : 'roam',
    timer: 0,
    bite: 0,
    close: false,
    angry: false,
    fuse: 0,
    spot: { col: tileCol, lane: tileLane },
    partner: null,
    lockCooldown: 0,
    sitting: false,
    handTime: 0,
    x: tileCol,
    y: LANE_Y[tileLane === PARK ? PARK : SIDEWALK],
    bubble: '',
    bubbleTime: 0,
    chargeTime: 0,
    facing: Math.random() < 0.5 ? 1 : -1,
    moving: false,
    stamp: Math.random() * 2,
  };
}

/* The deer along the route: spread from a few columns past the station to just short of the hall,
   in the park and on the sidewalk (never on the road), a little thicker by Nandaimon. */
function layout(): void {
  herd = [];
  const count = level.deer,
    first = 4,
    span = PATH - 2 - first;
  for (let index = 0; index < count; index++) {
    const roll = Math.random();
    const type: DeerType =
      roll < level.buck ? 'buck' : roll < level.buck + (1 - level.buck) * 0.6 ? 'doe' : 'fawn';
    // even spacing with a jitter, bunched a little toward the gate
    let at = first + ((index + Math.random() * 0.9) * span) / count;
    if (Math.abs(at - NANDAIMON) < 6) at = lerp(at, NANDAIMON, 0.25);
    let tileCol = clamp(Math.round(at), first, PATH - 2),
      tileLane = Math.random() < 0.55 ? PARK : SIDEWALK;
    for (let tries = 0; tries < 6 && deerOn(tileCol, tileLane) !== undefined; tries++) {
      if (tries % 2 === 0) tileLane = tileLane === PARK ? SIDEWALK : PARK;
      else tileCol = clamp(tileCol + 1, first, PATH - 2);
    }
    if (deerOn(tileCol, tileLane) === undefined) herd.push(newDeer(type, tileCol, tileLane));
  }
}

function startGame(): void {
  unlockAudio();
  intro.close();
  winScene.close();
  loseScene.close();
  introSeen = true;
  phase = 'play';
  won = false;
  col = 0;
  lane = SIDEWALK;
  furthest = 0;
  camera = 0;
  coupleX = 0;
  coupleY = LANE_Y[SIDEWALK];
  senbei = level.senbei;
  clothes = level.clothes;
  turns = 0;
  holding = 0;
  fedCount = 0;
  bumps = 0;
  runIn = level.runners;
  scentBoost = 0;
  throwRest = 0;
  score = 0;
  endTimer = 0;
  loseTimer = 0;
  piles = [];
  popups = [];
  sparks = [];
  flying = [];
  busy = 0;
  queued = null;
  stepTimer = 0;
  hitTimer = 0;
  runnerTime = 0;
  bagFlash = 0;
  why = '';
  ledger = { start: senbei, handed: 0, thrown: 0, scattered: 0, charged: 0 };
  losses = [];
  layout();
  titleOverlay.hidden = true;
  overOverlay.hidden = true;
  pad.hidden = false;
  coachLine.hidden = false;
  updateButtons();
}

/* ---------- a turn ----------
   The player moves or deals with the deer; then the runners pass if it is their turn; then every
   deer takes its turn (see deerTurn). Something that can't be done costs no turn and says why. */

/** Why `action` can't be done now, or '' when it can. */
function blockedReason(action: Action): string {
  switch (action) {
    case 'hand':
    case 'scatter':
      if (senbei <= 0) return t('no senbei left');
      return herd.some(reachable) ? '' : t('no deer next to you');
    case 'throw':
      if (senbei <= 0) return t('no senbei left');
      if (throwRest > 0) return t('arm resting: {n}', { n: throwRest });
      return lurable().length > 0 ? '' : t('no hungry deer near');
    case 'shoo':
      return herd.some(reachable) ? '' : t('no deer next to you');
    case 'back':
    case 'step':
    case 'up':
    case 'down': {
      const target = moveTarget(action);
      if (target.col < 0) return t("that's the station");
      if (target.lane < PARK) return t('already in the park');
      if (target.lane > ROAD) return t('already on the road');
      return deerOn(target.col, target.lane) !== undefined ? t("a deer's there") : '';
    }
  }
}

function playerTurn(action: Action, target: Deer | null = null): void {
  if (phase !== 'play' || loseTimer > 0) return;
  if (busy > 0) {
    queued = { action, target }; // one tap waits for the animation instead of being lost
    return;
  }
  const reason = blockedReason(action);
  if (reason !== '') {
    pop(reason.toUpperCase(), W / 2, 66, '#fff3dc', 1.2, 4, true);
    sfx.nope();
    return;
  }
  initAudio();
  why = '';
  busy = BUSY_TURN;
  throwRest = Math.max(0, throwRest - 1);
  switch (action) {
    case 'step':
    case 'back':
    case 'up':
    case 'down': {
      const to = moveTarget(action);
      col = to.col;
      lane = to.lane;
      stepTimer = 0.3;
      sfx.step();
      break;
    }
    case 'hand':
      hand(target !== null && reachable(target) ? target : need(handTarget(), 'deer to feed'));
      break;
    case 'throw':
      throwSenbei();
      break;
    case 'scatter':
      scatter();
      break;
    case 'shoo':
      shoo();
      break;
  }
  turns++;
  if (col > furthest) {
    // For the backoffice analytics: the furthest column reached.
    furthest = col;
    reportProgress(col, PATH);
  }
  if (col >= PATH) {
    win();
    return;
  }
  runnersTurn();
  deerTurn();
  scentBoost = 0;
  if (senbei > 0) holding++;
  if (clothes <= 0) {
    loseTimer = 1.1;
    pad.hidden = true;
  }
  updateButtons();
}

/** A senbei flies from the couple's hands to (toX columns, toY px), `delay` seconds later. */
function toss(toX: number, toY: number, delay = 0): void {
  flying.push({
    fromX: col,
    fromY: LANE_Y[lane === PARK ? PARK : lane === SIDEWALK ? SIDEWALK : ROAD] - 22,
    toX,
    toY,
    progress: -delay / 0.45,
  });
}
/** A deer eats: `byHand` sits down with it for a while; otherwise it eats where it is. */
function feed(deer: Deer, turnsCalm: number, byHand: boolean): void {
  deer.state = 'calm';
  deer.timer = turnsCalm;
  deer.sitting = byHand;
  deer.handTime = byHand ? 0.9 : 0;
  deer.close = false;
  deer.angry = false;
  deer.partner = null;
  deer.bubble = '';
  fedCount++;
}
function hand(deer: Deer): void {
  senbei--;
  ledger.handed++;
  bagFlash = 0.6;
  toss(deer.col, deer.y - 14);
  feed(deer, TYPES[deer.type].calm, true);
  say(deer, 'arigato', 1.2);
  sfx.feed();
}
function throwSenbei(): void {
  const spend = Math.min(THROW_COST, senbei),
    spot = throwSpot();
  senbei -= spend;
  ledger.thrown += spend;
  bagFlash = 0.6;
  throwRest = THROW_REST;
  const lured = lurable();
  piles.push({ col: spot.col, lane: spot.lane, left: spend, timer: EAT_TURNS + 2 });
  for (let index = 0; index < spend; index++)
    toss(spot.col + index * 0.3 - 0.15, LANE_Y[PARK] - 1, index * 0.12);
  lured.forEach((deer) => {
    deer.state = 'lured';
    deer.spot = spot;
    deer.close = false;
    deer.angry = false;
    say(deer, 'senbei!', 1);
  });
  pop(t('-{n} SENBEI', { n: spend }), COUPLE_SX + 10, 70, '#ffd257', 1, 5);
  sfx.toss();
}
function scatter(): void {
  const spend = Math.min(SCATTER_COST, senbei);
  senbei -= spend;
  ledger.scattered += spend;
  bagFlash = 0.6;
  herd.filter(reachable).forEach((deer) => {
    feed(deer, EAT_TURNS, false);
  });
  for (let index = 0; index < spend; index++)
    toss(col + (index - 1) * 0.35, coupleY + 1, index * 0.07);
  scentBoost = SCATTER_PULL;
  pop(t('-{n} SENBEI', { n: spend }), COUPLE_SX + 10, 70, '#ffd257', 1, 5);
  sfx.scatter();
}
/** "woof!": does and fawns next to you back off for a few turns; bucks take it badly. */
function shoo(): void {
  pop(t('WOOF!'), COUPLE_SX + 4, coupleY - 40, '#fff3dc', 1, 6, true);
  sfx.shoo();
  herd.filter(reachable).forEach((deer) => {
    if (deer.type === 'buck') {
      if (!deer.angry) {
        deer.angry = true;
        deer.fuse = 1;
        deer.state = 'hungry';
        say(deer, SWEAR, 2);
        sfx.rear();
      }
      return;
    }
    deer.state = 'scared';
    deer.timer = SHOO_TURNS;
    deer.close = false;
    moveAway(deer, SHOO_PUSH);
    say(deer, 'eek!', 1);
  });
}

/* The marathon: a pack comes along the road every few turns. Anyone on the road then is bumped
   back a couple of columns; deer keep off the road. */
function runnersTurn(): void {
  runIn--;
  if (runIn > 0) return;
  runIn = level.runners;
  runnerTime = 1.5;
  runnerSeed = Math.floor(Math.random() * 90);
  if (lane !== ROAD) return;
  const from = col;
  col = Math.max(0, col - BUMP_BACK);
  bumps++;
  hitTimer = 0.8;
  hitWho = pickRandom<Who>(['him', 'her']);
  busy = BUSY_HIT;
  why = t('<b class="r">RUNNERS</b> bumped you back {n}: you were on the road.', {
    n: from - col,
  });
  pop(t('BUMPED!'), COUPLE_SX + 44, LANE_Y[ROAD] - 14, '#9fd8ff', 1.4, 6, true);
  sfx.bump();
}

/** Moves a deer up to `steps` tiles toward `target`, never onto it (when it's the couple's tile). */
function moveToward(deer: Deer, target: Tile, steps: number): void {
  for (let step = 0; step < steps; step++) {
    const cost = (tileCol: number, tileLane: number): number =>
      apart({ col: tileCol, lane: tileLane }, target) * 10 + Math.abs(tileCol - target.col);
    let best: Tile | null = null,
      bestCost = cost(deer.col, deer.lane);
    for (let dc = -1; dc <= 1; dc++)
      for (let dl = -1; dl <= 1; dl++) {
        const tileCol = deer.col + dc,
          tileLane = deer.lane + dl;
        if ((dc === 0 && dl === 0) || !openForDeer(tileCol, tileLane)) continue;
        const tileCost = cost(tileCol, tileLane) + (dl !== 0 ? 0.5 : 0);
        if (tileCost < bestCost) {
          best = { col: tileCol, lane: tileLane };
          bestCost = tileCost;
        }
      }
    if (best === null) return;
    deer.col = best.col;
    deer.lane = best.lane;
  }
}
/** Moves a deer up to `steps` tiles away from the couple, into the park if it can. */
function moveAway(deer: Deer, steps: number): void {
  for (let step = 0; step < steps; step++) {
    const gain = (tileCol: number, tileLane: number): number =>
      apart({ col: tileCol, lane: tileLane }, here()) * 10 +
      Math.abs(tileCol - col) +
      (tileLane === PARK ? 0.5 : 0);
    let best: Tile | null = null,
      bestGain = gain(deer.col, deer.lane);
    for (let dc = -1; dc <= 1; dc++)
      for (let dl = -1; dl <= 1; dl++) {
        const tileCol = deer.col + dc,
          tileLane = deer.lane + dl;
        if ((dc === 0 && dl === 0) || !openForDeer(tileCol, tileLane)) continue;
        if (gain(tileCol, tileLane) > bestGain) {
          best = { col: tileCol, lane: tileLane };
          bestGain = gain(tileCol, tileLane);
        }
      }
    if (best === null) return;
    deer.col = best.col;
    deer.lane = best.lane;
  }
}

/* The deer's turn, in order:
   1. an angry buck within reach charges (one a turn);
   2. every deer moves on its state: calm, scared and locked deer count down; lured deer run for the
      thrown senbei; deer that smell yours come for you (one tile a turn);
   3. a hungry deer that has stood next to you since last turn counts down, and nibbles your
      clothes when it gets to 0 (a buck rears up instead, and charges the turn after);
   4. two bucks side by side may lock antlers. */
function deerTurn(): void {
  const range = scent() + scentBoost,
    nibbled: Deer[] = [];
  const charger = herd.filter(charging).sort(byDanger)[0];
  herd.forEach((deer) => {
    if (deer.angry && deer.fuse > 0) deer.fuse--;
  });
  if (charger !== undefined) charge(charger);
  const order = [...herd].sort((left, right) => apart(left, here()) - apart(right, here()));
  order.forEach((deer) => {
    deer.lockCooldown = Math.max(0, deer.lockCooldown - 1);
    const distance = apart(deer, here());
    switch (deer.state) {
      case 'calm':
      case 'scared':
        if (--deer.timer <= 0) {
          deer.state = 'roam';
          deer.sitting = false;
        }
        break;
      case 'locked':
        if (--deer.timer <= 0) {
          deer.state = 'roam';
          deer.partner = null;
          deer.lockCooldown = 10;
        }
        break;
      case 'lured':
        moveToward(deer, deer.spot, 2);
        if (apart(deer, deer.spot) <= 1) {
          feed(deer, EAT_TURNS, false);
          say(deer, 'nom', 1);
        }
        break;
      case 'rest':
        if (senbei > 0 && distance <= Math.max(1, scentBoost > 0 ? range : 1)) {
          deer.state = 'hungry';
          say(deer, 'senbei?');
          sfx.notice();
        }
        break;
      case 'roam':
        if (senbei > 0 && distance <= range) {
          deer.state = 'hungry';
          say(deer, 'senbei?!');
          sfx.notice();
        } else if (Math.random() < WANDER) {
          // ambling about, so nothing stays in the way for good
          const tileCol = deer.col + pickRandom([-1, 0, 1]),
            tileLane = pickRandom([PARK, SIDEWALK]);
          if (
            openForDeer(tileCol, tileLane) &&
            apart({ col: tileCol, lane: tileLane }, here()) > 1
          ) {
            deer.col = tileCol;
            deer.lane = tileLane;
          }
        }
        break;
      case 'hungry':
        // with no senbei left, the deer already at you don't believe it: they give up only once
        // you're out of reach (an angry buck's charge reaches further)
        if (senbei <= 0 ? distance > (deer.angry ? CHARGE_REACH : 1) : distance > range + 2) {
          deer.state = 'roam';
          deer.angry = false;
          deer.close = false;
          say(deer, 'hmph', 1);
          sfx.giveup();
        } else if (distance > 1) moveToward(deer, here(), RUSH);
        break;
    }
  });
  // standing next to you, hungry
  herd.forEach((deer) => {
    if (!thronging(deer)) {
      deer.close = false;
      return;
    }
    if (!deer.close) {
      // just got here: one turn's warning at least
      deer.close = true;
      deer.bite = TYPES[deer.type].grace;
      return;
    }
    if (deer.angry) return;
    if (--deer.bite > 0) return;
    deer.bite = TYPES[deer.type].grace;
    if (deer.type === 'buck') {
      deer.angry = true;
      deer.fuse = 0;
      say(deer, SWEAR, 2.2);
      sfx.rear();
    } else nibbled.push(deer);
  });
  nibbled.forEach((deer) => {
    nibble(deer);
  });
  if (nibbled.length > 0 && clothes > 0) {
    const first = itemAt(nibbled, 0);
    why =
      (why !== '' ? why + ' ' : '') +
      (nibbled.length > 1
        ? t('<b class="r">{n} DEER NIBBLED</b> you: hungry next to you, and unfed.', {
            n: nibbled.length,
          })
        : t('<b class="r">THE {type} ATE</b> your {piece}: hungry next to you, and unfed.', {
            type: typeLabel(first),
            piece: lastLoss(),
          }));
  }
  lockAntlers();
  piles = piles.filter((pile) => --pile.timer > 0);
}
function lastLoss(): string {
  const record = losses[losses.length - 1];
  return record === undefined ? '' : t(record.piece);
}
/** Takes the next piece of clothing; the deer swears about it, as is tradition. */
function loseClothes(by: Deer, count: number, isCharge: boolean): void {
  for (let piece = 0; piece < count && clothes > 0; piece++) {
    const name = itemAt(CLOTHES, level.clothes - clothes);
    clothes--;
    losses.push({ piece: name, by: by.type, col, charge: isCharge });
    pop('-' + t(name), COUPLE_SX + 2, coupleY - 34 - piece * 12, '#ff7a6a', 1.6, 5, true);
  }
}
function nibble(deer: Deer): void {
  loseClothes(deer, 1, false);
  say(deer, SWEAR, 2.2);
  hitWho = deer.x > coupleX ? 'him' : 'her';
  sfx.munch();
}
/* A charge: "attacku!", two pieces of clothing gone and knocked back a tile; a senbei spills out of
   the stack and the buck eats it off the ground. With none left it just stomps off for a while. */
function charge(deer: Deer): void {
  deer.chargeTime = 0.42;
  deer.angry = false;
  loseClothes(deer, CHARGE_CLOTHES, true);
  hitWho = deer.x > coupleX ? 'him' : 'her';
  if (col > 0 && deerOn(col - 1, lane) === undefined) col--;
  if (senbei > 0) {
    senbei--;
    ledger.charged++;
    bagFlash = 0.8;
    feed(deer, EAT_TURNS, false);
  } else {
    deer.state = 'scared';
    deer.timer = SHOO_TURNS;
  }
  say(deer, 'attacku!', 1.8);
  why = t(
    '<b class="r">THE BUCK CHARGED</b> (-{n} clothes): feed angry bucks before they charge.',
    { n: CHARGE_CLOTHES },
  );
  hitTimer = 1;
  busy = BUSY_HIT;
  sfx.hit();
  for (let sparkIndex = 0; sparkIndex < 10; sparkIndex++)
    sparks.push({
      x: COUPLE_SX + (hitWho === 'him' ? 6 : -6),
      y: coupleY - 16,
      vx: Math.random() * 80 - 40,
      vy: -Math.random() * 60 - 10,
      life: 0.6,
      color: pickRandom(['#fff3dc', '#ffd257', '#ff9a4a']),
    });
}
/** Two bucks side by side, minding their own business, may lock antlers and block the way. */
function lockAntlers(): void {
  for (const deer of herd) {
    if (deer.type !== 'buck' || deer.state !== 'roam' || deer.lockCooldown > 0) continue;
    const other = herd.find(
      (buck) =>
        buck !== deer &&
        buck.type === 'buck' &&
        buck.state === 'roam' &&
        buck.lockCooldown <= 0 &&
        buck.lane === deer.lane &&
        Math.abs(buck.col - deer.col) === 1,
    );
    if (other === undefined || apart(deer, here()) > 6) continue;
    if (Math.random() < 0.6) {
      for (const [buck, partner] of [
        [deer, other],
        [other, deer],
      ] as const) {
        buck.state = 'locked';
        buck.timer = LOCK_TURNS;
        buck.partner = partner;
        say(buck, '!!', 1);
      }
      sfx.angry();
    } else {
      deer.lockCooldown = 3;
      other.lockCooldown = 3;
    }
  }
}

/* ---------- the end: scoring and the game-over panel ---------- */

const intro = cutscene({
  pages: INTRO_PAGES,
  label: t('Ariel and Arielle in Nara'),
  onPage: () => {
    sfx.page();
  },
  onEnd: startGame,
});
const winScene = cutscene({
  pages: [WIN_PAGE],
  label: t('Ariel and Arielle at Todaiji'),
  onPage: () => {
    sfx.page();
  },
  onEnd: showPanel,
});
const loseScene = cutscene({
  pages: [LOSE_PAGE],
  label: t('Ariel and Arielle at the roadside'),
  onPage: () => {
    sfx.page();
  },
  onEnd: showPanel,
});
function showPanel(): void {
  if (phase === 'over') overOverlay.hidden = false;
}

function win(): void {
  won = true;
  phase = 'over';
  endTimer = 2.8;
  pad.hidden = true;
  coachLine.hidden = true;
  sfx.snap();
  sfx.win();
  // at the incense burner he takes her photo, the way he does on the Shibuya crossing
  pop(t('SNAP!'), COUPLE_SX + 4, LANE_Y[SIDEWALK] - 52, '#fff3dc', 1.4, 8, true);
  const clothesBonus = clothes * 1000,
    quickBonus = Math.max(0, 30 - holding) * 200,
    // the runners cost you: every bump comes off the pace
    paceBonus = Math.max(0, (60 - turns) * 60 - bumps * 400),
    fedBonus = fedCount * 100,
    leftPenalty = senbei * 500;
  finish(
    Math.max(0, 5000 + clothesBonus + quickBonus + paceBonus + fedBonus - leftPenalty),
    t(
      'TODAIJI +5000<br>CLOTHES +{clothes} &middot; QUICK HANDS +{quick}<br>PACE +{pace} &middot; DEER FED +{fed}',
      { clothes: clothesBonus, quick: quickBonus, pace: paceBonus, fed: fedBonus },
    ) + (leftPenalty > 0 ? t(' &middot; SENBEI LEFT -{n}', { n: leftPenalty }) : ''),
  );
}
function lose(): void {
  if (phase !== 'play') return;
  won = false;
  phase = 'over';
  endTimer = 1.8;
  pad.hidden = true;
  coachLine.hidden = true;
  sfx.over();
  // the deer close in on what's left
  herd
    .filter((deer) => apart(deer, here()) <= 3 && deer.state !== 'locked')
    .forEach((deer) => {
      moveToward(deer, here(), 3);
    });
  finish(
    furthest * 120 + fedCount * 100,
    t('GOT {n} OF {of} STEPS TO TODAIJI', { n: furthest, of: PATH }),
  );
}
function rank(): string {
  if (won) {
    if (senbei > 0) return t('STILL HOLDING SENBEI');
    if (clothes === level.clothes) return t('DEER WHISPERER');
    return clothes >= level.clothes - 2 ? t('GRACIOUS GUEST') : t('BRUISED PILGRIM');
  }
  if (furthest >= NANDAIMON) return t('SO CLOSE');
  return furthest >= PATH / 3 ? t('DEER CHOW') : t('MUNCHED BY THE STATION');
}
/** Where the senbei and the clothes went: the "why" of the game. */
function story(): string {
  const paragraphs = [
    t('SENBEI: {n} IN THE STACK', { n: ledger.start }) +
      '<br>' +
      t(
        '{handed} HANDED &middot; {thrown} THROWN &middot; {scattered} SCATTERED &middot; {charged} LOST IN CHARGES &middot; {left} LEFT',
        {
          handed: ledger.handed,
          thrown: ledger.thrown,
          scattered: ledger.scattered,
          charged: ledger.charged,
          left: senbei,
        },
      ),
  ];
  if (losses.length > 0)
    paragraphs.push(
      t('EATEN OFF YOU:<br>') +
        losses
          .map((record) =>
            t(
              record.charge
                ? '{piece}: A {type} CHARGE AT STEP {at}'
                : '{piece}: A {type} AT STEP {at}',
              {
                piece: t(record.piece),
                type: t(record.by.toUpperCase()),
                at: record.col,
              },
            ),
          )
          .join('<br>'),
    );
  else paragraphs.push(t('NOT A THREAD LOST'));
  if (bumps > 0)
    paragraphs.push(
      t(bumps > 1 ? 'THE RUNNERS BUMPED YOU {n} TIMES' : 'THE RUNNERS BUMPED YOU ONCE', {
        n: bumps,
      }),
    );
  // Shibuya Scramble's photo and omamori, at Nara's temple
  if (won) paragraphs.push(t('AT TODAIJI: HER PHOTO, AND A DEER OMAMORI FOR HER CHARMS.'));
  return paragraphs.join('<br><br>');
}
function finish(base: number, bonus: string): void {
  score = Math.min(MAX_SCORE, Math.round(base * level.m));
  reportScore(score);
  if (score > bestSoFar) {
    bestSoFar = score;
    bestStore.save(bestSoFar);
  }
  byId('verdict').innerHTML = won ? t('PURIFIED AT<br>TODAIJI!') : t('MUNCHED!');
  byId('final').textContent = String(score);
  byId('rank').textContent = rank();
  byId('story').innerHTML = story();
  byId('stats').innerHTML = t(
    'TURNS {turns} &middot; HOLDING SENBEI {holding} &middot; BEST {best}',
    {
      turns,
      holding,
      best: bestSoFar,
    },
  );
  byId('bonus').innerHTML = bonus;
  byId('mode').textContent = levelLabel(level, base);
  showScore();
}

/* ---------- HUD: the step counter, the buttons and the coach line ---------- */

function showScore(): void {
  scoreLabel.textContent =
    phase === 'play'
      ? t('TODAIJI {n}', { n: Math.max(0, PATH - col) })
      : String(Math.floor(score)).padStart(6, '0');
}
function setButton(action: Action, label: string, subtitle: string): void {
  const button = buttons[action],
    enabled = blockedReason(action) === '';
  button.innerHTML = label + '<small>' + subtitle + '</small>';
  button.classList.toggle('off', !enabled);
  button.setAttribute('aria-disabled', enabled ? 'false' : 'true');
}
/** Each button says what it will do this turn and what it costs, or why it can't. */
function updateButtons(): void {
  const playing = phase === 'play';
  for (const action of ACTIONS) buttons[action].disabled = !playing;
  showScore();
  if (!playing) return;
  const reasonOr = (action: Action, ok: string): string => blockedReason(action) || ok;
  setButton('hand', t('HAND'), reasonOr('hand', t('-1 to one deer')));
  setButton(
    'throw',
    t('THROW'),
    reasonOr(
      'throw',
      t('-{n}, lures {d}', { n: Math.min(THROW_COST, senbei), d: lurable().length }),
    ),
  );
  setButton(
    'scatter',
    t('SCATTER'),
    reasonOr(
      'scatter',
      t('-{n}, feeds {d}', {
        n: Math.min(SCATTER_COST, senbei),
        d: herd.filter(reachable).length,
      }),
    ),
  );
  setButton('shoo', t('SHOO'), reasonOr('shoo', t('free; bucks get mad')));
  setButton('back', '&#9664; ' + t('BACK'), reasonOr('back', t('one step')));
  const laneWords = (to: number): string =>
    to === ROAD
      ? t('road, runners in {n}', { n: runIn })
      : to === PARK
        ? t('to the park')
        : t('to the sidewalk');
  setButton('up', '&#9650; ' + t('UP'), reasonOr('up', laneWords(lane - 1)));
  setButton('down', '&#9660; ' + t('DOWN'), reasonOr('down', laneWords(lane + 1)));
  setButton(
    'step',
    t('STEP') + ' &#9654;',
    reasonOr('step', col + 1 >= PATH ? t('into Todaiji!') : t('to Todaiji')),
  );
  coach();
}
function plural(count: number, word: string): string {
  return t(count === 1 ? '{n} ' + word : '{n} ' + word + 's', { n: count });
}
/** A move that ends at least `gap` tiles from `deer`, if there is one. */
function escapeFrom(deer: Deer, gap: number): Action | null {
  return (
    (['step', 'up', 'down', 'back'] as const).find(
      (move) => blockedReason(move) === '' && apart(moveTarget(move), deer) >= gap,
    ) ?? null
  );
}
/** The ways to deal with `deer` right now, as button names for the coach. */
function waysWith(deer: Deer, gap: number): string[] {
  const ways: string[] = [];
  if (senbei > 0 && reachable(deer)) ways.push(t('<b class="y">HAND</b> it one'));
  if (senbei > 0 && reachable(deer) && herd.filter(reachable).length > 1)
    ways.push(t('<b class="y">SCATTER</b>'));
  if (senbei > 0 && lurable().includes(deer)) ways.push(t('<b class="y">THROW</b>'));
  if (deer.type !== 'buck' && reachable(deer)) ways.push(t('<b class="p">SHOO</b> it (woof!)'));
  // a deer after your senbei keeps up with you: stepping away only works once you hold none, or
  // to get out of an angry buck's reach
  const away = senbei <= 0 || deer.angry ? escapeFrom(deer, gap) : null;
  if (away !== null)
    ways.push(
      t('step away (<b class="g">{move}</b>)', {
        move: t(away === 'step' ? 'STEP' : away.toUpperCase()),
      }),
    );
  return ways;
}
function orList(ways: string[]): string {
  return ways.length === 0 ? t('nothing stops it now. Brace!') : ways.join(t(', or '));
}
/* The coach: what just went wrong and why (in red), then the most useful thing to do now, in
   plain words, naming the buttons. It talks about the deer with the arrow over it. */
function coach(): void {
  const first = [...herd].sort(byDanger)[0],
    urgentOnes = herd.filter(urgent),
    thronged = herd.filter(thronging),
    coming = herd.filter((deer) => deer.state === 'hungry' && !nextTo(deer)),
    steps = PATH - col;
  let line: string;
  if (turns === 0)
    line = t(
      'Walk to <b class="r">TODAIJI</b>, {steps} steps. Deer smell your {n} <b class="y">SENBEI</b>, further the more you hold: hand, throw or scatter them to deer, fast.',
      { steps, n: senbei },
    );
  else if (first !== undefined && charging(first))
    line =
      t('<b class="r">THE BUCK CHARGES</b> this turn (-{n} clothes)! ', { n: CHARGE_CLOTHES }) +
      orList(waysWith(first, CHARGE_REACH + 1).filter((way) => !way.includes('SHOO'))) +
      '.';
  else if (first?.angry === true)
    line = t(
      'A <b class="r">BUCK IS ANGRY</b> and charges from {n} tiles: feed it before it gets that close, or keep away.',
      { n: CHARGE_REACH },
    );
  else if (runIn === 1 && lane === ROAD)
    line = t(
      '<b class="r">RUNNERS IN 1</b>: get off the road (<b class="g">UP</b>) or they bump you back {n}.',
      { n: BUMP_BACK },
    );
  else if (urgentOnes.length >= 2)
    line =
      t('<b class="r">{n} DEER NIBBLE</b> your clothes this turn. ', { n: urgentOnes.length }) +
      (senbei > 0
        ? t('<b class="y">SCATTER</b> feeds them all.')
        : t('No senbei left for them: step away, or <b class="p">SHOO</b> the does and fawns.')) +
      (senbei > 0 && urgentOnes.every((deer) => deer.type !== 'buck')
        ? t(' Or <b class="p">SHOO</b> them (woof!).')
        : '');
  else if (first !== undefined && urgent(first))
    line =
      (first.type === 'buck'
        ? t('The <b class="r">BUCK</b> next to you gets angry this turn: ')
        : t('The {type} next to you <b class="r">NIBBLES</b> this turn: ', {
            type: typeLabel(first),
          })) +
      orList(waysWith(first, 2)) +
      '.' +
      (first.type === 'buck' ? t(' Shooing a buck makes it charge.') : '');
  else if (first !== undefined && thronged.includes(first))
    line =
      senbei > 0
        ? t(
            'A {type} is next to you: it nibbles in {n}. Feed it now: you want rid of the senbei anyway.',
            { type: typeLabel(first), n: plural(first.bite, 'turn') },
          )
        : t('A {type} next to you wants senbei you no longer have: step away or SHOO it.', {
            type: typeLabel(first),
          });
  else if (senbei <= 0)
    line =
      t('No senbei left: new deer leave you alone. Walk on to <b class="r">TODAIJI</b>, {n}.', {
        n: plural(steps, 'step'),
      }) + (blockedReason('step') !== '' ? t(' A deer is in the way: go round it.') : '');
  else if (coming.length > 0)
    line =
      (coming.length === 1
        ? t('A deer smells your senbei and is coming (the number: turns to reach you). ')
        : t('{n} smell your senbei and are coming (the number: turns to reach you). ', {
            n: t('{n} deer', { n: coming.length }),
          })) +
      (blockedReason('throw') === ''
        ? t('<b class="y">THROW</b> to lure them into the park, or let them come and feed them.')
        : t('Let them come and feed them, or keep walking.'));
  else if (blockedReason('step') !== '')
    line = t(
      'A deer is in the way: go round it (<b class="g">UP</b>/<b class="g">DOWN</b>), or wait and feed it.',
    );
  else if (lane === ROAD)
    line = t('No deer on the road, but <b class="r">RUNNERS IN {n}</b>.', { n: runIn });
  else
    line = t(
      '{n} senbei left: deer smell them {r} tiles away. <b class="g">STEP</b> on and feed the deer that come.',
      { n: senbei, r: scent() },
    );
  coachLine.innerHTML =
    '<span>' + (why !== '' ? '<span class="why">' + why + '</span> ' : '') + line + '</span>';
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
  popups.push({ boxed: boxed === true, text, x, y, color, life, maxLife: life, size });
}

/* ---------- per-frame animation ---------- */

/** A column to a screen x, relative to the camera. */
function screenX(at: number): number {
  return COUPLE_SX + (at - camera) * TILE;
}
function update(deltaSeconds: number): void {
  clock += deltaSeconds;
  intro.update(deltaSeconds);
  winScene.update(deltaSeconds);
  loseScene.update(deltaSeconds);
  for (let index = popups.length - 1; index >= 0; index--) {
    const popup = itemAt(popups, index);
    popup.life -= deltaSeconds;
    popup.y -= 8 * deltaSeconds;
    if (popup.life <= 0) popups.splice(index, 1);
  }
  for (let index = sparks.length - 1; index >= 0; index--) {
    const spark = itemAt(sparks, index);
    spark.life -= deltaSeconds;
    spark.x += spark.vx * deltaSeconds;
    spark.y += spark.vy * deltaSeconds;
    spark.vy += 160 * deltaSeconds;
    if (spark.life <= 0) sparks.splice(index, 1);
  }
  for (let index = flying.length - 1; index >= 0; index--) {
    const cracker = itemAt(flying, index);
    cracker.progress += deltaSeconds / 0.45;
    if (cracker.progress >= 1) flying.splice(index, 1);
  }
  if (busy > 0) {
    busy -= deltaSeconds;
    if (busy <= 0 && queued !== null) {
      const { action, target } = queued;
      queued = null;
      playerTurn(action, target);
    }
  }
  bagFlash = Math.max(0, bagFlash - deltaSeconds);
  stepTimer = Math.max(0, stepTimer - deltaSeconds);
  hitTimer = Math.max(0, hitTimer - deltaSeconds);
  runnerTime = Math.max(0, runnerTime - deltaSeconds);
  // the couple and the camera follow the grid; having won, they walk up to the burner
  const goalX = phase === 'over' && won ? PATH + 0.55 : col,
    goalY = phase === 'over' && won ? LANE_Y[SIDEWALK] : laneY(lane);
  coupleX += (goalX - coupleX) * Math.min(1, deltaSeconds * (phase === 'over' ? 2 : 10));
  coupleY += (goalY - coupleY) * Math.min(1, deltaSeconds * 10);
  const cameraGoal = phase === 'over' && won ? PATH + 0.4 : col;
  camera += (cameraGoal - camera) * Math.min(1, deltaSeconds * 6);
  if (Math.abs(cameraGoal - camera) < 0.002) camera = cameraGoal;
  herd.forEach(updateDeer);
  if (loseTimer > 0) {
    loseTimer -= deltaSeconds;
    if (loseTimer <= 0) lose();
  }
  if (phase === 'over' && endTimer > 0) {
    endTimer -= deltaSeconds;
    if (endTimer <= 0) (won ? winScene : loseScene).start();
  }

  function updateDeer(deer: Deer): void {
    if (deer.bubbleTime > 0) {
      deer.bubbleTime -= deltaSeconds;
      if (deer.bubbleTime <= 0) {
        deer.bubbleTime = 0;
        deer.bubble = '';
      }
    }
    deer.handTime = Math.max(0, deer.handTime - deltaSeconds);
    deer.stamp += deltaSeconds;
    let targetX = deer.col,
      speed = 7;
    if (deer.chargeTime > 0) {
      deer.chargeTime -= deltaSeconds;
      targetX = coupleX + (deer.col > col ? 0.4 : -0.4);
      speed = 16;
    }
    deer.moving = Math.abs(targetX - deer.x) > 0.06;
    deer.x += (targetX - deer.x) * Math.min(1, deltaSeconds * speed);
    deer.y += (laneY(deer.lane) - deer.y) * Math.min(1, deltaSeconds * speed);
    if (deer.moving) deer.facing = targetX > deer.x ? 1 : -1;
    else if (deer.state === 'locked' && deer.partner !== null)
      deer.facing = deer.partner.col > deer.col ? 1 : -1;
    else if (deer.state === 'hungry' || deer.state === 'lured')
      deer.facing = (deer.state === 'lured' ? deer.spot.col : coupleX) >= deer.x ? 1 : -1;
  }
}
function laneY(at: number): number {
  return LANE_Y[at === PARK ? PARK : at === SIDEWALK ? SIDEWALK : ROAD];
}

/* ---------- rendering ---------- */

function draw(): void {
  ctx.save();
  if (hitTimer > 0.6 && !reduceMotion)
    ctx.translate(Math.round(Math.random() * 2 - 1), Math.round(Math.random() * 2 - 1)); // screen shake
  drawBackdrop();
  if (phase === 'title' || phase === 'intro') {
    ctx.restore();
    return;
  }
  drawLanes();
  drawLaneLabels();
  drawPiles();
  const figures = coupleFigures();
  herd.forEach((deer) => {
    const x = screenX(deer.x);
    if (x < -30 || x > W + 30) return;
    const y = Math.round(deer.y),
      frame = deerFrame(deer),
      hop = urgent(deer) && Math.floor(deer.stamp * 6) % 3 === 0 ? -1 : 0,
      rearing = deer.angry;
    figures.push({
      y: y + x / 1000,
      draw: function (): void {
        drawShadow(x, y, LOOKS[deer.type].shadow);
        drawDeer(frame, rearing ? x + Math.sin(clock * 30) * 0.6 : x, y + hop, deer.facing < 0);
      },
    });
  });
  figures.push({
    y: LANE_Y[SIDEWALK] + 0.5,
    draw: () => {
      drawBurner(screenX(PATH + 1.05), LANE_Y[SIDEWALK]);
    },
  });
  figures.sort((left, right) => left.y - right.y);
  figures.forEach((figure) => {
    figure.draw();
  });
  drawSmoke(screenX(PATH + 1.05), LANE_Y[SIDEWALK], clock, phase === 'over' && won ? 1 : 0.4);
  drawRunners();
  for (const spark of sparks) {
    ctx.globalAlpha = Math.min(1, spark.life * 2);
    paint(spark.color, Math.round(spark.x), Math.round(spark.y), 2, 2);
  }
  ctx.globalAlpha = 1;
  drawFlying();
  drawRunnerWarning();
  const tags = drawTags();
  drawBubbles(tags);
  for (const popup of popups) {
    ctx.globalAlpha = Math.min(1, (popup.life / popup.maxLife) * 2);
    if (popup.boxed) {
      const plateWidth = popup.text.length * popup.size + 8;
      const left = clamp(Math.round(popup.x - plateWidth / 2), 1, W - plateWidth - 1);
      paint('#000', left - 1, Math.round(popup.y) - 4, plateWidth + 2, popup.size + 8);
      paint('#3a120e', left, Math.round(popup.y) - 3, plateWidth, popup.size + 6);
      drawText(popup.text, left + plateWidth / 2, popup.y, popup.color, popup.size, 'center');
    } else drawText(popup.text, popup.x, popup.y, popup.color, popup.size, 'center');
  }
  ctx.globalAlpha = 1;
  // his camera's flash as he takes her photo at the burner (softer with reduced motion)
  const sinceWin = phase === 'over' && won ? 2.8 - endTimer : 1;
  if (sinceWin < 0.35) {
    ctx.globalAlpha = (1 - sinceWin / 0.35) * (reduceMotion ? 0.25 : 0.7);
    paint('#fff', 0, 0, W, H);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  drawTop();
}

/** Sky, the town by the station, the park's trees, Nandaimon and the great hall. */
function drawBackdrop(): void {
  paint('#16240f', 0, 0, W, H);
  paint('#9ccfe4', 0, 40, W, 36);
  paint('#c4e4f0', 0, 54, W, 10);
  const firstCol = Math.floor(camera) - 3,
    lastCol = Math.ceil(camera) + 6;
  for (let tileCol = firstCol; tileCol <= lastCol; tileCol++) {
    const x = screenX(tileCol);
    if (tileCol < 5) {
      // shops along Sanjo-dori
      const tall = 18 + ((tileCol * 7 + 20) % 3) * 5;
      paint('#000', Math.round(x) - 13, 76 - tall - 1, 27, tall + 1);
      paint(tileCol % 2 === 0 ? '#d8c8a8' : '#c8b898', Math.round(x) - 12, 76 - tall, 25, tall);
      paint('#5a6a7a', Math.round(x) - 9, 76 - tall + 4, 7, 5);
      paint('#5a6a7a', Math.round(x) + 2, 76 - tall + 4, 7, 5);
    } else if (tileCol <= PATH + 4) {
      drawTree(x - 6, 76, 9 + ((tileCol * 5) % 3), tileCol);
      drawTree(x + 8, 74, 7 + ((tileCol * 3) % 3), tileCol + 1);
    }
  }
  drawStation(screenX(0.2), 76);
  drawNandaimon(screenX(NANDAIMON), 78);
  drawDaibutsuden(screenX(PATH + 2.3), 76);
}
/** The three lanes: grass, paving, and the marathon road; the tile seams show the grid. */
function drawLanes(): void {
  paint('#6fa04a', 0, LANE_TOP[PARK], W, LANE_BOTTOM[PARK] - LANE_TOP[PARK]);
  paint('#5f8f3c', 0, LANE_TOP[PARK], W, 2);
  paint('#c9c2b0', 0, LANE_TOP[SIDEWALK], W, LANE_BOTTOM[SIDEWALK] - LANE_TOP[SIDEWALK]);
  paint('#8a8478', 0, LANE_BOTTOM[SIDEWALK] - 2, W, 2); // the kerb
  paint('#55555c', 0, LANE_TOP[ROAD], W, LANE_BOTTOM[ROAD] - LANE_TOP[ROAD]);
  paint('#3a5aa8', 0, LANE_BOTTOM[ROAD] - 3, W, 1); // the marathon's blue line
  const firstCol = Math.floor(camera) - 3,
    lastCol = Math.ceil(camera) + 6;
  for (let tileCol = firstCol; tileCol <= lastCol; tileCol++) {
    const x = Math.round(screenX(tileCol));
    // grass tufts, paving seams and the road's dashes, one set per tile
    paint('#4f8034', x - 6, LANE_Y[PARK] - 3, 2, 2);
    paint('#4f8034', x + 7, LANE_Y[PARK] + 2, 2, 2);
    paint(
      '#aaa392',
      x - TILE / 2,
      LANE_TOP[SIDEWALK],
      1,
      LANE_BOTTOM[SIDEWALK] - LANE_TOP[SIDEWALK] - 2,
    );
    paint('#e8e4d8', x - 6, LANE_Y[ROAD] - 8, 12, 1);
    if (tileCol % 4 === 2 && tileCol > 4 && tileCol < PATH) drawLantern(x + 12, LANE_TOP[PARK] + 3);
  }
  // the tiles you can step to, faintly marked
  if (phase === 'play' && loseTimer <= 0)
    for (const action of ['step', 'back', 'up', 'down'] as const) {
      if (blockedReason(action) !== '') continue;
      const to = moveTarget(action),
        x = Math.round(screenX(to.col));
      ctx.globalAlpha = 0.45;
      paint('#fff3dc', x - 5, laneY(to.lane) + 1, 11, 1);
      ctx.globalAlpha = 1;
    }
}
/** Each lane's name, painted on the ground at its left (under the figures). */
function drawLaneLabels(): void {
  [PARK, SIDEWALK, ROAD].forEach((at) => {
    const text = t(itemAt(LANE_NAMES, at)),
      top = itemAt(LANE_BOTTOM, at) - 9;
    ctx.globalAlpha = 0.55;
    paint('#000', 0, top, text.length * 4 + 3, 7);
    ctx.globalAlpha = 1;
    drawText(text, 2, top + 1, at === PARK ? '#bfe89a' : at === ROAD ? '#9fd8ff' : '#fff3dc', 4);
  });
}
/** When the next pack of runners comes, at the far end of the road (over everything). */
function drawRunnerWarning(): void {
  if (phase !== 'play') return;
  const text = runIn <= 1 ? t('RUNNERS IN 1!') : t('RUNNERS IN {n}', { n: runIn }),
    width = text.length * 4 + 3,
    top = LANE_TOP[ROAD] + 1;
  const color =
    runIn <= 1
      ? Math.floor(clock * 4) % 2
        ? '#ff7a6a'
        : '#fff3dc'
      : runIn === 2
        ? '#ffd257'
        : '#9fd8ff';
  paint('#000', W - width - 1, top, width + 1, 7);
  drawText(text, W - 2, top + 1, color, 4, 'right');
}
function drawPiles(): void {
  piles.forEach((pile) => {
    const x = Math.round(screenX(pile.col));
    for (let index = 0; index < pile.left; index++)
      drawCracker(x - 3 + index * 5, LANE_Y[PARK] + 1);
  });
}
/** A pack of runners sweeping along the road, right to left. */
function drawRunners(): void {
  if (runnerTime <= 0) return;
  const progress = 1 - runnerTime / 1.5,
    lead = lerp(W + 20, -120, progress);
  for (let runner = 0; runner < 6; runner++) {
    const x = lead + runner * 17 + (runner % 2) * 4,
      y = LANE_Y[ROAD] + (runner % 3) * 2 - 2;
    if (x < -10 || x > W + 10) continue;
    drawShadow(x, y, 6);
    drawRunner(
      x,
      y,
      runner + runnerSeed,
      runnerSeed * 7 + runner * 13 + 1,
      Math.floor(clock * 10 + runner) % 2 === 0,
    );
  }
}
function deerFrame(deer: Deer): number {
  const frames = DEER_FRAMES[deer.type];
  if (deer.chargeTime > 0) return itemAt(frames.charge, Math.floor(clock * 6) % 2);
  if (deer.handTime > 0) return frames.hand;
  if (deer.state === 'calm')
    return deer.sitting ? frames.rest : itemAt(frames.eat, Math.floor(clock * 3 + deer.id) % 2);
  if (deer.angry) return frames.rear;
  if (deer.moving) return itemAt(frames.walk, Math.floor(clock * 8) % frames.walk.length);
  if (deer.state === 'locked') return frames.bow;
  if (deer.state === 'rest') return frames.rest;
  if (deer.state === 'hungry')
    return nextTo(deer)
      ? frames.look
      : frames.bow2 !== undefined && Math.floor(clock * 1.5) % 2
        ? frames.bow2
        : frames.bow;
  return Math.floor(clock / 3 + deer.id) % 2 ? frames.idle2 : frames.idle;
}
/** The couple as two figures in their tile, her a little behind him; how they stand shows how it's going. */
function coupleFigures(): Figure[] {
  const figures: Figure[] = [];
  const bare = clothes <= 1;
  const drawOrder: Who[] = ['her', 'him'];
  drawOrder.forEach((who) => {
    const frames = PERSON_FRAMES[who],
      x = screenX(coupleX) + (who === 'him' ? 5 : -6),
      y = Math.round(coupleY) + (who === 'him' ? 1 : -1);
    let frame = frames.stand,
      lift = 0;
    if ((phase === 'over' && !won) || loseTimer > 0)
      frame = loseTimer > 0.6 ? frames.tumble : frames.down;
    else if (hitTimer > 0 && who === hitWho) {
      const elapsed = 1 - hitTimer;
      frame = elapsed < 0.2 ? frames.hit : elapsed < 0.6 ? frames.knock : frames.dazed;
      lift = elapsed > 0.2 && elapsed < 0.6 ? -Math.sin(((elapsed - 0.2) / 0.4) * Math.PI) * 8 : 0;
    } else if (
      stepTimer > 0 ||
      (phase === 'over' && won && Math.abs(coupleX - (PATH + 0.55)) > 0.05)
    )
      frame = Math.floor(clock * 8) % 2 ? frames.run : frames.stand;
    else if (bare) frame = Math.floor(clock * 2) % 2 ? frames.dizzy : frames.dazed;
    figures.push({
      y: y + 0.2,
      draw: function (): void {
        drawShadow(x, y, 8);
        drawPerson(frame, x, y + lift, 0);
      },
    });
  });
  return figures;
}

/** A tag over a deer: what it will do and when. */
interface DeerTag extends Rect {
  deer: Deer;
  text: string;
  color: string;
}
/* Tags over the deer that matter: a hungry deer on its way shows the turns until it reaches you;
   one next to you shows NOM and the turns until it nibbles (red NOM! this turn); a buck shows CHG,
   red CHG! when it charges this turn; locked bucks show LOCK. Overlapping tags stack upwards. */
function drawTags(): DeerTag[] {
  const tags: DeerTag[] = [];
  const me = here();
  [...herd]
    .sort((left, right) => left.x - right.x)
    .forEach((deer) => {
      let text = '',
        color = '#fffaf0';
      if (deer.angry) {
        text = deer.fuse === 0 && apart(deer, me) <= CHARGE_REACH ? t('CHG!') : t('CHG');
        color = '#ff4a3a';
      } else if (deer.state === 'locked') {
        text = t('LOCK') + String(deer.timer);
        color = '#c8c0b0';
      } else if (thronging(deer)) {
        const soon = deer.close ? deer.bite : TYPES[deer.type].grace;
        text = (deer.type === 'buck' ? t('MAD') : t('NOM')) + (soon <= 1 ? '!' : String(soon));
        color = soon <= 1 ? '#ff4a3a' : '#ffd257';
      } else if (deer.state === 'hungry') {
        text = '>' + String(turnsToReach(deer));
        color = '#fffaf0';
      }
      if (text === '' || phase !== 'play') return;
      const centreX = Math.round(screenX(deer.x));
      if (centreX < -12 || centreX > W + 12) return;
      const width = text.length * 4 + 3,
        height = 7;
      const tag: DeerTag = {
        deer,
        text,
        color,
        width,
        height,
        x: clamp(centreX - Math.floor(width / 2), 1, W - width - 1),
        y: Math.round(deer.y) - LOOKS[deer.type].head - 9,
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
  const marked = phase === 'play' ? handTarget() : null;
  tags.forEach((tag) => {
    paint('#000', tag.x - 1, tag.y - 1, tag.width + 2, tag.height + 2);
    paint(tag.color, tag.x, tag.y, tag.width, tag.height);
    ctx.font = '4px "Press Start 2P",monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#2a1a10';
    ctx.fillText(tag.text, tag.x + 2, tag.y + 2);
    if (tag.deer === marked) drawArrow(tag.x + Math.floor(tag.width / 2), tag.y - 2, clock);
  });
  return tags;
}
/** Speech bubbles on top of everything; when several deer swear at once they take turns. */
function drawBubbles(tags: DeerTag[]): void {
  const talkers = herd.filter((deer) => {
    const x = screenX(deer.x);
    return deer.bubble !== '' && x > -20 && x < W + 20;
  });
  const swearing = talkers.filter((deer) => deer.bubble === SWEAR);
  const speaker =
    swearing.length > 1 ? (swearing[Math.floor(clock / 1.2) % swearing.length] ?? null) : null;
  const placed: Rect[] = tags.map((tag) => ({
    x: tag.x,
    y: tag.y - 7,
    width: tag.width,
    height: tag.height + 7,
  }));
  // bubbles keep off the couple, so you can always see what is happening to them
  placed.push({ x: screenX(coupleX) - 20, y: coupleY - 36, width: 40, height: 36 });
  function place(deer: Deer, text: string): void {
    const box = bubbleBox(text, screenX(deer.x), Math.round(deer.y) - LOOKS[deer.type].head - 2);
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
    box.y = Math.max(40, box.y);
    placed.push(box);
    drawBubble(screenX(deer.x), box, text === SWEAR || text === 'attacku!' || text === '!!!');
  }
  talkers
    .filter((deer) => deer !== speaker)
    .sort((left, right) => (left.bubble === SWEAR ? 1 : 0) - (right.bubble === SWEAR ? 1 : 0))
    .forEach((deer) => {
      place(deer, speaker !== null && deer.bubble === SWEAR ? '!!!' : deer.bubble);
    });
  if (speaker !== null) place(speaker, SWEAR);
}
/** Senbei in the air: from the couple's hands to a deer's mouth, the park or their feet. */
function drawFlying(): void {
  flying.forEach((cracker) => {
    if (cracker.progress < 0) return;
    const progress = cracker.progress;
    const x = lerp(screenX(cracker.fromX), screenX(cracker.toX), progress),
      y = lerp(cracker.fromY, cracker.toY, progress) - Math.sin(progress * Math.PI) * 16;
    drawCracker(Math.round(x), Math.round(y));
  });
}
/* Up top: the clothes still on, the senbei in the stack, then the whole route at a glance. */
function drawTop(): void {
  if (phase === 'title' || phase === 'intro') return;
  const y = 21;
  paint('rgba(0,0,0,.6)', 0, y - 1, W, 19);
  for (let piece = 0; piece < level.clothes; piece++)
    drawClothing(itemAt(CLOTHES, piece), 3 + piece * 10, y + 1, piece >= level.clothes - clothes);
  const flash = bagFlash > 0 && Math.floor(bagFlash * 10) % 2 === 0,
    left = 6 + level.clothes * 10;
  drawText(t('SENBEI'), left, y + 2, flash ? '#fff3dc' : '#ffd257', 4);
  drawText(
    String(senbei),
    left + 26,
    y + 1,
    senbei === 0 ? '#8fd14f' : flash ? '#fff3dc' : '#ffd257',
    6,
  );
  for (let cracker = 0; cracker < senbei; cracker++) {
    const crackerX = left + 40 + cracker * 5;
    if (crackerX > W - 3) break;
    drawCracker(crackerX, y + 4);
  }
  drawRouteMap(y + 12);
}
/** The whole route on three thin rows at height `mapY`: the station, the gate, the hall, every deer, and you. */
function drawRouteMap(mapY: number): void {
  const mapLeft = 6,
    mapRight = 152;
  const mapX = (at: number): number => Math.round(mapLeft + ((mapRight - mapLeft) * at) / PATH);
  paint('#4f7f34', mapLeft, mapY, mapRight - mapLeft, 2);
  paint('#a8a294', mapLeft, mapY + 2, mapRight - mapLeft, 2);
  paint(runIn <= 1 ? '#c8322f' : '#55555c', mapLeft, mapY + 4, mapRight - mapLeft, 2);
  paint('#d8d0c0', mapLeft - 3, mapY - 1, 3, 7);
  paint('#a8502e', mapX(NANDAIMON) - 1, mapY - 2, 3, 2);
  paint('#e8b830', mapRight, mapY - 2, 4, 8);
  herd.forEach((deer) => {
    const color =
      deer.angry || urgent(deer)
        ? '#ff4a3a'
        : deer.state === 'hungry'
          ? '#ffd257'
          : deer.state === 'calm' || deer.state === 'lured'
            ? '#8fd14f'
            : LOOKS[deer.type].mapColor;
    paint(color, mapX(deer.col), mapY + deer.lane * 2, deer.type === 'fawn' ? 1 : 2, 2);
  });
  const you = mapX(col);
  paint('#000', you - 2, mapY + lane * 2 - 2, 5, 5);
  paint('#fff3dc', you - 1, mapY + lane * 2 - 1, 3, 3);
}

/* ---------- input ---------- */

/** The deer you could hand a senbei to under a tap at world (worldX, worldY). */
function deerAt(worldX: number, worldY: number): Deer | null {
  let found: Deer | null = null,
    nearest = 1e9;
  for (const deer of herd) {
    if (!reachable(deer)) continue;
    const x = screenX(deer.x),
      y = deer.y,
      reach = LOOKS[deer.type].head;
    if (worldX < x - 14 || worldX > x + 14 || worldY < y - reach - 4 || worldY > y + 4) continue;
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
  const { x: worldX, y: worldY } = worldPoint(canvas, event, W, H);
  const tapped = deerAt(worldX, worldY);
  if (tapped !== null) {
    if (senbei > 0) playerTurn('hand', tapped);
    else pop(t('NO SENBEI LEFT'), worldX, worldY - 10, '#fff3dc', 0.9, 4);
    return;
  }
  // a tap on a tile next to you walks there
  const tileCol = Math.round((worldX - COUPLE_SX) / TILE + camera),
    tileLane = [PARK, SIDEWALK, ROAD].find(
      (at) => worldY >= itemAt(LANE_TOP, at) - 10 && worldY < itemAt(LANE_BOTTOM, at) - 4,
    );
  if (tileLane === undefined) return;
  const action = (['step', 'back', 'up', 'down'] as const).find((move) => {
    const to = moveTarget(move);
    return to.col === tileCol && to.lane === tileLane;
  });
  if (action !== undefined) playerTurn(action);
});
for (const action of ACTIONS)
  buttons[action].addEventListener('click', () => {
    playerTurn(action);
  });
const KEYS: Record<string, Action> = {
  ArrowRight: 'step',
  ArrowLeft: 'back',
  ArrowUp: 'up',
  ArrowDown: 'down',
  h: 'hand',
  t: 'throw',
  s: 'scatter',
  w: 'shoo',
  b: 'shoo',
};
const toggleMute = muteButton(byId('mute'));
window.addEventListener('keydown', (event) => {
  const key = event.key;
  // a focused button handles its own Enter and Space (a level button starts that level)
  if ((key === 'Enter' || key === ' ') && event.target instanceof HTMLButtonElement) return;
  if (key === 'm' || key === 'M') toggleMute();
  const scene = [intro, winScene, loseScene].find((each) => each.showing);
  if (scene !== undefined) {
    if (key === 'Escape') {
      scene.close();
      if (scene === intro) startGame();
      else showPanel();
    } else if (key === 'Enter' || key === ' ') {
      event.preventDefault();
      scene.tap();
    }
    return;
  }
  if (phase === 'play') {
    const action = KEYS[key.length === 1 ? key.toLowerCase() : key];
    if (action !== undefined) {
      event.preventDefault();
      playerTurn(action);
    }
  } else if (
    (key === 'Enter' || key === ' ') &&
    (phase === 'title' || overOverlay.hidden === false)
  ) {
    event.preventDefault();
    startGame();
  }
});

/* ---------- menus ---------- */

onLevelPick(LEVELS, (picked) => {
  level = picked;
  if (introSeen) startGame();
  else {
    unlockAudio();
    phase = 'intro';
    titleOverlay.hidden = true;
    intro.start();
  }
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

/* ---------- start ---------- */

showScore();
startLoop(update, draw);
