// Sumimasprint: the state of a run (the one mutable `game` object, and the held input), the
// street it is run on, and the questions the rules and the drawing both ask of them.
import { stored } from '../engine/arcade';
import { need } from '../engine/dom';
import { clamp } from '../engine/draw';
import {
  COMBO_STEP,
  FLASH,
  GREEN,
  HER_Y,
  LEVELS,
  MULT_MAX,
  RED,
  STAMINA,
  STRIP_HEIGHT,
  WORLD_HEIGHT,
} from './config';
import type { Stage } from './config';

/** One road to cross: where it starts and ends along the street, and its lights and taxis. */
export interface Crossing {
  from: number;
  to: number;
  /** Seconds the light's cycle is shifted by, so the lights aren't all in step. */
  offset: number;
  /** Seconds until the next taxi. */
  untilCar: number;
  /** How long the light had been green last frame (99 when it wasn't); unset before the first. */
  lastSince: number | undefined;
  /** The police box watches this one: no jaywalking. */
  koban: boolean;
}

interface Street {
  /** Strip kinds, bottom first. */
  kinds: number[];
  crossings: Crossing[];
  length: number;
  /** Where along the street the finish line is. */
  finish: number;
}

/** The stage's street as strip kinds, bottom first, with each crossing's road found. */
export function layout(stageDef: Stage): Street {
  const kinds = stageDef.street
    .replace(/\s/gu, '')
    .split('')
    .map(function (character) {
      return Number(character);
    });
  const crossings: Crossing[] = [];
  kinds.forEach(function (kind, stripIndex) {
    const roadStart = stageDef.up[kind];
    if (roadStart === undefined) return;
    // the road runs on to the first strip that leads off it
    let endStrip = stripIndex + 1;
    while (endStrip < kinds.length && downOffset(stageDef, kinds[endStrip]) === undefined)
      endStrip++;
    crossings.push({
      from: stripIndex * STRIP_HEIGHT + roadStart,
      to: endStrip * STRIP_HEIGHT + (downOffset(stageDef, kinds[endStrip]) ?? NaN),
      offset: crossings.length * 5.5, // so the lights aren't all in step
      untilCar: 0,
      lastSince: undefined,
      koban: false,
    });
  });
  const finishStrip = kinds.length - 1;
  return {
    kinds,
    crossings,
    length: kinds.length * STRIP_HEIGHT,
    finish: finishStrip * STRIP_HEIGHT + stageDef.finish,
  };
}

/** Where the road ends in a strip of this kind, if it's one that leads off a road. */
function downOffset(stageDef: Stage, kind: number | undefined): number | undefined {
  return kind === undefined ? undefined : stageDef.down[kind];
}

/* ================= state ================= */

type Screen = 'title' | 'play' | 'over';
export type Runner = 'her' | 'him';
export type ItemType = 'coin' | 'onigiri' | 'clock' | 'card';
type PropType = 'pole1' | 'pole2' | 'vending' | 'bikes' | 'works' | 'koban' | 'van';
export type ScenePhase =
  'arrive' | 'ask' | 'light' | 'cheer' | 'together' | 'shabbos' | 'card' | 'bless' | 'sad';
export type Choice = 'light' | 'pass';

/*
 * A pedestrian: along and x of the feet, speed forward (positive walks up the street with her,
 * negative walks towards her), kind (the sprite), wide (how much pavement they take),
 * zigzag (a phone-zombie's drift), held (waiting at a red light), passed (already counted).
 */
export interface Pedestrian {
  along: number;
  x: number;
  speed: number;
  kind: number;
  wide: number;
  zigzag: number;
  held: boolean;
  passed: boolean;
  touched: boolean;
  /** Seconds left of looking bumped. */
  bumped: number;
  /** Where in their walk cycle they start. */
  phase: number;
  /** A lost tourist with a map, waiting to be helped. */
  lost: boolean;
  /** A tour guide walking her way, whose flag she can draft. */
  guide: boolean;
}

interface Car {
  along: number;
  x: number;
  speed: number;
  /** Which of the three taxis. */
  kind: number;
}

/** A pickup lying in the street. */
export interface Item {
  along: number;
  x: number;
  type: ItemType;
  taken?: boolean;
}

/** A thing on the pavement. Props stand still (speed 0), so walkers' hold-up rules cover them. */
export interface Prop {
  along: number;
  x: number;
  type: PropType;
  wide: number;
  speed: number;
  flip?: boolean;
  /** Seconds she has been held at this vending machine. */
  hold?: number;
  /** This vending machine has sold its drink. */
  used?: boolean;
}

/** The Chabad mobile, when it's out. */
export interface Chabad {
  along: number;
  rabbi: { along: number; x: number };
  met: 'lit' | 'passed' | null;
}

/** The candle-lighting cutscene while it plays. */
interface Scene {
  phase: ScenePhase;
  /** Seconds into this phase. */
  elapsed: number;
  /** Seconds since the cutscene began. */
  total: number;
  points: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number | undefined;
}

interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  color: string;
}

export interface Game {
  /** The stage being played, and its street laid out. */
  level: Stage;
  street: Street;
  /** Who's running: picked on the title card, kept on this device. */
  runner: Runner;
  screen: Screen;
  time: number;
  clock: number;
  timeLeft: number;
  score: number;
  combo: number;
  bestCombo: number;
  passes: number;
  bumps: number;
  bows: number;
  waves: number;
  coins: number;
  won: boolean;
  x: number;
  along: number;
  distance: number;
  stamina: number;
  dashing: boolean;
  stunned: number;
  safe: number;
  bowWindow: number;
  savedCombo: number;
  bowPose: number;
  waiting: boolean;
  waitedAt: number;
  wavedAt: number;
  steps: number;
  peds: Pedestrian[];
  cars: Car[];
  items: Item[];
  props: Prop[];
  chabad: Chabad | null;
  scene: Scene | null;
  glow: number;
  freeDash: number;
  candles: number;
  drinks: number;
  whistles: number;
  deeds: number;
  helping: number;
  drafting: boolean;
  card: boolean;
  spawnAlong: number;
  popups: Popup[];
  particles: Particle[];
  shake: number;
  overDelay: number;
}

/** Where the runner picked on the title card is kept on this device. */
export const RUNNER_KEY = 'sumimasprint.runner';

const FIRST_STAGE = need(LEVELS[0], 'first stage');

export const game: Game = {
  level: FIRST_STAGE,
  street: layout(FIRST_STAGE),
  runner: stored(RUNNER_KEY).read() === 'him' ? 'him' : 'her', // (private mode: she runs)
  screen: 'title',
  time: 0, // seconds since load: drives every blink and animation
  clock: 0, // seconds into this run
  timeLeft: 0, // until the train leaves
  score: 0,
  combo: 0,
  bestCombo: 0,
  passes: 0,
  bumps: 0,
  bows: 0,
  waves: 0,
  coins: 0,
  won: false,

  x: 86, // her feet
  along: 0, // how far up the street she is
  distance: 0, // how far she has walked this run
  stamina: STAMINA,
  dashing: false,
  stunned: 0,
  safe: 0,
  bowWindow: 0, // seconds left to bow after a bump
  savedCombo: 0, // half the combo a bow brings back
  bowPose: 0,
  waiting: false, // held at a red light
  waitedAt: -1, // the crossing she last waited at
  wavedAt: -1, // the crossing she last got a green wave at
  steps: 0, // for the step sound

  peds: [],
  cars: [],
  items: [], // pickups lying in the street
  props: [], // things on the pavement
  chabad: null, // the Chabad mobile, when it's out
  scene: null, // the candle-lighting cutscene while it plays
  glow: 0, // seconds left of doubled points
  freeDash: 0, // seconds left of dash that costs no stamina
  candles: 0, // 1 once she has lit candles this run
  drinks: 0,
  whistles: 0,
  deeds: 0, // good deeds: lost tourists helped, candles lit
  helping: 0, // seconds left pointing a tourist the right way
  drafting: false, // right behind a tour guide's flag: the crowd parts
  card: false, // carrying the transit card: the gates at the station double the time bonus
  spawnAlong: 0, // the next crowd wave appears here
  popups: [],
  particles: [],
  shake: 0,
  overDelay: 0,
};

export type HeldKey = 'left' | 'right' | 'up';

/** The steering finger: where it is, where it went down, and whether it has dragged up to dash. */
interface Pointer {
  x: number;
  startY: number;
  start: number;
  dash: boolean;
  id: number;
}

/** Input, kept apart from the rules: held keys and the steering finger. */
export const input: Record<HeldKey, boolean> & { pointer: Pointer | null } = {
  left: false,
  right: false,
  up: false,
  pointer: null,
};

/* ================= questions ================= */

/** How far up the street the bottom of the screen is. */
export function camera(): number {
  return clamp(
    game.along - (WORLD_HEIGHT - HER_Y),
    0,
    Math.max(0, game.street.length - WORLD_HEIGHT),
  );
}

/** Screen y of a point `along` up the street. */
export function screenY(along: number): number {
  return WORLD_HEIGHT - (along - camera());
}

/** Flips between off and on `rate` times a second. */
export function blink(rate: number): boolean {
  return Math.floor(game.time * rate) % 2 !== 0;
}

export interface Light {
  state: 'green' | 'flash' | 'red';
  /** Seconds left of this state. */
  left: number;
  /** Seconds since this state began. */
  since: number;
}

/** The walk signal of a crossing: 'green', 'flash' or 'red', and seconds left of it. */
export function lightOf(crossing: Crossing): Light {
  const cycleTime = (game.clock + crossing.offset) % (GREEN + RED);
  if (cycleTime < GREEN - FLASH)
    return { state: 'green', left: GREEN - cycleTime, since: cycleTime };
  if (cycleTime < GREEN) return { state: 'flash', left: GREEN - cycleTime, since: cycleTime };
  return { state: 'red', left: GREEN + RED - cycleTime, since: cycleTime - GREEN };
}

export function multiplier(): number {
  return Math.min(MULT_MAX, 1 + Math.floor(game.combo / COMBO_STEP));
}

/** The first crossing whose far kerb she hasn't passed yet. */
export function nextCrossing(): Crossing | undefined {
  return game.street.crossings.find(function (crossing) {
    return game.along < crossing.to + 2;
  });
}

/** The crossing whose road contains street position `along`, if any. */
export function roadAt(along: number): Crossing | undefined {
  return game.street.crossings.find(function (crossing) {
    return along > crossing.from - 1 && along < crossing.to + 1;
  });
}

export function inRoad(along: number): boolean {
  return roadAt(along) !== undefined;
}
