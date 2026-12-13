// Shibuya Scramble: what the game is made of (its types) and everything that changes while it
// runs, in one object: the rules update it, the rendering draws it.
import { AIM_Y, SHOTS, SPOT_X, START_X, START_Y } from './config';

type Screen = 'title' | 'play' | 'over';
/** Within a round: 'cross' -> 'aim' -> 'result', or 'red' when the light runs out. */
type Phase = 'cross' | 'aim' | 'result' | 'red';

/** A step in progress: from (fromX, fromY) to (toX, toY), `elapsed` of `duration` seconds done. */
interface Move {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  elapsed: number;
  duration: number;
}

/** A walker in a lane: which of the seven kinds, where it is in its stride, and if it's in costume. */
export interface Pedestrian {
  x: number;
  kind: number;
  stride: number;
  cosplay: boolean;
}

/** A lane of walkers, all heading the same way (direction 1 is right, -1 left). */
export interface Lane {
  y: number;
  direction: number;
  speed: number;
  peds: Pedestrian[];
  /** Distance the lane walks on before the next walker comes in. */
  gap: number;
  /** One of the five lanes she crosses (they get busier each round). */
  near: boolean;
}

/** A taxi racing through on the red light; `sprite` is its frame in TAXI_IMG. */
export interface Car {
  x: number;
  y: number;
  velocity: number;
  sprite: number;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface Particle {
  x: number;
  y: number;
  velocityX: number;
  velocityY: number;
  life: number;
  color: string;
  heart?: boolean;
}

type CrowState = 'wait' | 'perch' | 'fly';

export interface Crow {
  state: CrowState;
  /** Seconds in the current state. */
  elapsed: number;
  /** Seconds it waits before landing on the signal. */
  waitSeconds: number;
  direction: number;
  x: number;
  y: number;
  /** The top of its frame while perched, and on its flight line. */
  perchY: number;
  flightY: number;
}

/** A used charm burning up at (x, y), `elapsed` seconds in. */
interface Burn {
  x: number;
  y: number;
  elapsed: number;
}

/** A line under the polaroid: [text, colour]. */
export type Note = [string, string];

export type Grade = 'PERFECT!' | 'GREAT!' | 'NICE' | 'CROPPED' | 'MISSED!';

/** A photo taken (see snap). */
export interface Shot {
  x: number;
  y: number;
  grade: Grade;
  points: number;
  bomb: boolean;
  clean: boolean;
  base: number;
  /** Seconds since the snap. */
  age: number;
  /** Filled in by capturePhoto on the next frame. */
  image: HTMLCanvasElement | null;
  purikura: boolean;
  notes: Note[];
  /** A weak shot can be thrown away (see retake) once a round, with enough light left. */
  retake: boolean;
  /** What a retake puts back. */
  streakBefore: number;
  charmed: boolean;
  crow: boolean;
  shotsBefore: number;
}

/** A round lost to the red light. */
interface RedPhoto {
  image: null;
  points: 0;
  grade: 'RED';
}

export type Photo = Shot | RedPhoto;

/** A shot request (see REQUESTS). */
export interface SingleRequest {
  label: string;
  short: string;
  tag: string;
  /** Read at the snap: does a shot with the viewfinder centred at frameX get it? */
  met: (frameX: number, clean: boolean) => boolean;
  /** Timed requests only: does it line up at `time`? */
  at?: (time: number) => boolean;
  /** Is it fair to ask for this round? */
  can?: () => boolean;
}

/** Two different requests in one shot (see COMBOS). */
export interface ComboRequest {
  label: string;
  short: string;
  parts: [SingleRequest, SingleRequest];
}

export type ShotRequest = SingleRequest | ComboRequest;

interface GameState {
  screen: Screen;
  phase: Phase;
  time: number;
  score: number;
  round: number;
  shots: number;
  lightTime: number;
  timeLeft: number;
  lastSec: number;
  stepIndex: number;
  herX: number;
  herY: number;
  move: Move | null;
  queuedTap: boolean;
  stunned: number;
  invincible: number;
  aimTime: number;
  finderX: number;
  finderY: number;
  shot: Shot | null;
  retaken: boolean;
  captureShot: boolean;
  redTime: number;
  overDelay: number;
  photos: Photo[];
  flash: number;
  shake: number;
  popups: Popup[];
  particles: Particle[];
  cars: Car[];
  lanes: Lane[];
  backLanes: Lane[];
  request: ShotRequest | null;
  lastRequest: ShotRequest | null;
  streak: number;
  crow: Crow | null;
  charmStep: number;
  charm: number;
  charmPose: number;
  burn: Burn | null;
  peace: number;
  hachiko: number;
  replay: number;
  replayImage: HTMLCanvasElement | null;
}

export const game: GameState = {
  screen: 'title',
  phase: 'cross', // within a round: 'cross' -> 'aim' -> 'result', or 'red' when the light runs out
  time: 0, // seconds since load: drives every blink and animation
  score: 0,
  round: 0, // 0..shots-1
  shots: SHOTS, // photos on this roll: SHOTS, or one more once a streak earns an extra frame
  lightTime: 12, // this round's walk signal, in seconds
  timeLeft: 12, // of the walk signal
  lastSec: 0, // whole seconds left at the last tick sound

  // her walk across: 0 on the kerb, 1..5 in a crowd lane, SPOT_STEP on the photo spot
  stepIndex: 0,
  herX: START_X,
  herY: START_Y,
  move: null, // the step in progress
  queuedTap: false, // a tap made mid-step, taken as soon as she lands
  stunned: 0, // seconds left of being knocked back (taps are refused)
  invincible: 0, // seconds left in which she can't be bumped again

  // the shot
  aimTime: 0, // drives the viewfinder's sweep
  finderX: SPOT_X, // viewfinder centre
  finderY: AIM_Y,
  shot: null, // the current round's photo result (see snap)
  retaken: false, // this round's shot has already been retaken once
  captureShot: false, // the next draw copies the viewfinder's view into shot.image
  redTime: 0, // seconds left of the red light's traffic
  overDelay: 0, // seconds until the ROLL DONE panel appears
  photos: [], // the roll so far: shot results, or a RedPhoto

  // effects
  flash: 0, // seconds left of the camera flash
  shake: 0, // seconds left of screen shake
  popups: [], // floating text
  particles: [],
  cars: [], // only while the light is red
  lanes: [], // the five lanes she crosses
  backLanes: [], // the three behind the photo spot

  // strategy
  request: null, // this round's shot request (one of REQUESTS, or a combo of two: COMBOS)
  lastRequest: null, // so the same request never comes twice in a row
  streak: 0, // shots in a row graded NICE or better without a photobomb

  // the crow and the charm (see `luck`)
  crow: null, // this round's crow
  charmStep: 0, // the lane (1..5) an omamori charm lies in this round, 0 for none
  charm: 0, // charms she carries (up to CHARM_MAX): each saves her from one bump or photobomb
  charmPose: 0, // seconds left of her holding up a charm she's just picked up
  burn: null, // a used charm burning up

  // photo Easter eggs (see `luck`)
  peace: 0, // seconds left of a stranger's peace sign over her shoulder
  hachiko: 0, // seconds left of the dog statue wagging its tail
  replay: 0, // seconds left of the last great photo on the big screen
  replayImage: null,
};

/** True while she is mid-step. */
export function isMoving(): boolean {
  return game.move !== null && game.move.elapsed < game.move.duration;
}

/**
 * A second random stream, only for the shot requests, the crow, the charm and the photo Easter
 * eggs. Keeping them off Math.random leaves the crowd's sequence (and the seeded replay's crowd)
 * exactly as it was. (A mulberry32 generator.)
 */
function makeLuck(seed: number): () => number {
  let state = seed >>> 0;
  return function (): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
export const luck = makeLuck(Date.now());
