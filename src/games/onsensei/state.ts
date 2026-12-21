/** Everything one game of Onsensei changes: the shapes of its things, and `game`, which holds them. */
import { bestScore } from '../engine/arcade';
import { LEVELS, BAND_LO, BAND_HI } from './data';
import type {
  Point,
  PlaceId,
  EventType,
  PoolId,
  MonkeyGoal,
  Difficulty,
  LevelIndex,
  BatherId,
} from './data';
import type { PathWalker } from './helpers';

type GameState = 'title' | 'play' | 'over';
/** His walk between two places. */
export interface Walk {
  path: readonly Point[];
  segment: number;
  x: number;
  y: number;
  destination: PlaceId;
  speed: number;
  /** seconds he has been walking (it carries over a change of mind) */
  time: number;
  /** the direction he is walking in */
  dirX: number;
  dirY: number;
  /** seconds he stands still after slipping */
  pauseTime: number;
  /** he has slipped on the ice already this walk */
  slipped: boolean;
}
/** An event announced in the forecast. */
export interface PlannedEvent {
  type: EventType;
  /** the pool a surge or a bus tour picks */
  pool: PoolId;
  startAt: number;
  duration: number;
}
/** The event happening now. */
export interface ActiveEvent extends PlannedEvent {
  endAt: number;
}
/** A bus tour guest in a pool. */
export interface Guest {
  x: number;
  y: number;
  /** which face from the guest sheet */
  face: number;
  /** offset of the bobbing animation */
  phase: number;
}
/** The tray of sake drifting across his pool. */
export interface Tray {
  pool: PoolId;
  x: number;
  /** where it leaves the water */
  endX: number;
  y: number;
  /** 1: drifts right, -1: drifts left */
  direction: number;
  speed: number;
  /** fade: 0..1 in, then counts on to 1.6 out */
  fade: number;
  /** he tapped it */
  taken: boolean;
  /** he climbed out and left it behind */
  lost: boolean;
}
export type MonkeyMode = 'go' | 'sit' | 'run' | 'flee';
export interface Monkey extends PathWalker {
  goal: MonkeyGoal;
  mode: MonkeyMode;
  /** seconds since he appeared */
  age: number;
  /** carrying a stolen towel */
  holdingTowel: boolean;
  /** seconds of bath left */
  bathTimeLeft: number;
  speed: number;
  /** true for a peaceful Zen Macaque that boosts Zen instead of blocking */
  friendly: boolean;
  /** cooldown so petting doesn't spam points */
  petCooldown: number;
}
type AttendantMode = 'in' | 'watch' | 'out';
export interface Attendant extends PathWalker {
  mode: AttendantMode;
  /** her fade in and out */
  alpha: number;
  /** seconds left of her bow (he rinsed) or her scolding (he did not) */
  bowTime: number;
  madTime: number;
  /** when she stops watching */
  watchUntil: number;
}
interface Milk {
  /** seconds it stays cold for */
  timeLeft: number;
  lifetime: number;
}
interface Sakura {
  endAt: number;
}
export type EggState = 'idle' | 'cooking' | 'ready' | 'overcooked';
export interface EggBasket {
  state: EggState;
  timer: number;
}
export interface Yuzu {
  timeLeft: number;
  lifetime: number;
}
export interface Partner {
  pool: PoolId;
  timeLeft: number;
  phase: number;
  heartTime: number;
}
export interface Capybara {
  pool: 'warm' | 'hot';
  timeLeft: number;
  sparkleTime: number;
}
/** The TOTONOU! banner. */
export interface Banner {
  age: number;
  points: number;
  /** the multiplier the points were earned at */
  multiplier: number;
  win: boolean;
  perfect: boolean;
}
/** Floating text. */
interface Popup {
  x: number;
  y: number;
  text: string;
  colour: string;
  life: number;
  maxLife: number;
  size: number;
}
interface SteamPuff {
  x: number;
  y: number;
  life: number;
  maxLife: number;
  phase: number;
  width: number;
}
interface Snowflake {
  x: number;
  y: number;
  speed: number;
  phase: number;
}
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  colour: string;
}
interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  colour: string;
}
/** The little effects on him: frosty breath, sweat drops, steam off his head, zen sparkles. */
type EffectKind = 'breath' | 'sweat' | 'steam' | 'sparkle';
interface BodyEffect {
  kind: EffectKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity?: number;
  life: number;
  maxLife: number;
  phase?: number;
}

/** The cooked-dumpling ending: where he was when he boiled over, and how long ago (see COOK_POOF). */
export interface Cooked {
  x: number; // the waterline (in a pool) or his feet (on foot), world pixels
  y: number;
  inPool: boolean;
  time: number; // seconds since the game ended
}
/** The secret massage cutscene: which panel (see MASSAGE_PANELS) and how long it has shown. */
export interface Massage {
  panel: number;
  /** seconds into this panel */
  elapsed: number;
  /** seconds since the cutscene began */
  total: number;
  /** the points the bonus is worth (fixed when it starts) */
  bonus: number;
  /** seconds since the last kneading pat sound */
  patTime: number;
}

/** Everything one game changes. */
interface Game {
  state: GameState;
  bather: BatherId;
  curLevel: Difficulty;
  levelIndex: LevelIndex;
  /** seconds since the page opened (animation clock, runs on the title screen too) */
  now: number;
  /** seconds of this game */
  playTime: number;
  won: boolean;
  /** true after clicking KEEP SOAKING following the 5-lantern win */
  endless: boolean;
  /** seconds spent on lantern 5 (4/5 complete) before winning, for anti-stall tapering */
  finalLanternTime: number;
  /** the running score, fractional */
  points: number;
  /** what is shown: points capped, then the final score */
  score: number;
  best: number;

  // him / her
  heat: number;
  prune: number;
  /** the "health" bar: the game ends at 0 */
  zen: number;
  bandLo: number;
  bandHi: number;
  multiplier: number;
  /** the multiplier drops once each time zen falls below 25 */
  lowArmed: boolean;
  towels: number;
  /** a cold towel is on his head */
  towelTime: number;
  /** where he is (or last was, while walking): a pool or 'deck' */
  spot: PlaceId;
  /** the walk in progress */
  walk: Walk | null;
  /** the index of the next CYCLE_STEPS step */
  cycleStep: number;
  /** seconds spent on the current step */
  cycleTime: number;
  /** seconds spent off the current cycle step (drives gentle guiding arrow) */
  offStepTime: number;
  /** thermal contrast & clean tracking for PERFECT TOTONOU */
  cycleHotPeak: boolean;
  cycleColdDip: boolean;
  cycleClean: boolean;
  totonouCount: number;
  /** drinking the sake */
  sipTime: number;
  /** grinning after a totonou */
  happyTime: number;

  // events: snow, sun, a hot surge in one pool, a bus tour filling one pool
  curEvent: ActiveEvent | null;
  nextEvent: PlannedEvent | null;
  lastType: EventType | '';
  /** the bus tour */
  guests: Guest[];
  /** the floating sake tray */
  tray: Tray | null;
  trayCooldown: number;
  sakeGivenOnLantern1: boolean;

  // twists
  monkey: Monkey | null;
  monkeyAt: number;
  attendant: Attendant | null;
  attendantAt: number;
  milk: Milk | null;
  milkAt: number;
  sakura: Sakura | null;
  sakuraAt: number;
  sakuraGuaranteeDone: boolean;
  yuzu: Yuzu | null;
  yuzuAt: number;
  egg: EggBasket | null;
  eggAt: number;
  partner: Partner | null;
  partnerAt: number;
  capybara: Capybara | null;
  capybaraAt: number;
  /** how glazed the stone path is, 0..1 */
  iceAlpha: number;
  /** rinsed at the bucket since his last dip */
  rinsed: boolean;
  rinseTime: number;
  /** rinse once the walk to the deck ends */
  rinseQueued: boolean;
  /** drink once the walk to the deck ends */
  milkQueued: boolean;
  /** brief grace window on deck so tapping deck then bucket/milk preserves cycleStep */
  deckDetourTime: number;
  drinkTime: number;

  // scene lighting crossfade alphas (0..1)
  duskAlpha: number;
  nightAlpha: number;
  snowBgAlpha: number;

  // one-time coaching tips shown during this run
  seenTips: Set<string>;

  // effects and feedback
  /** the TOTONOU! banner */
  banner: Banner | null;
  /** floating text */
  popups: Popup[];
  steam: SteamPuff[];
  snow: Snowflake[];
  particles: Particle[];
  petals: Petal[];
  /** little effects on him: breath, sweat, steam and zen sparkles */
  bodyEffects: BodyEffect[];
  /** points are shown once a second... */
  secondTime: number;
  /** ...totted up here */
  secondPoints: number;
  warnTime: number;
  /** delay before the game-over panel shows */
  overTime: number;
  /** playTime when he was last above SCALDING */
  lastScaldAt: number;
  /** lost by overheating: he turns into a dumpling before the results */
  cooked: Cooked | null;
  /** seconds since he began to boil over into a dumpling in play (see DUMPLE_POOF); -1: himself */
  dumpleTime: number;
  /** the first time each game he says DUMPLING! */
  dumpledOnce: boolean;
  /** seconds since he popped back out of the dumpling */
  undumpleTime: number;
  tapHintTime: number;

  // the secret
  /** the massage cutscene while it plays (the onsen waits) */
  massage: Massage | null;
  /** once a game */
  secretFound: boolean;
  /** when he last tapped the noren from the deck (now, in seconds) */
  norenTaps: number[];
  /** seconds left of the noren's little sway */
  norenSway: number;
}
export const bestStore = bestScore('onsensei.best');
export const game: Game = {
  state: 'title',
  bather: 'him',
  curLevel: LEVELS[0],
  levelIndex: 0,
  now: 0,
  playTime: 0,
  won: false,
  endless: false,
  finalLanternTime: 0,
  points: 0,
  score: 0,
  best: bestStore.read(),
  // him / her
  heat: 50,
  prune: 0,
  zen: 100,
  bandLo: BAND_LO,
  bandHi: BAND_HI,
  multiplier: 1,
  lowArmed: true,
  towels: 2,
  towelTime: 0,
  spot: 'warm',
  walk: null,
  cycleStep: 0,
  cycleTime: 0,
  offStepTime: 0,
  cycleHotPeak: false,
  cycleColdDip: false,
  cycleClean: true,
  totonouCount: 0,
  sipTime: 0,
  happyTime: 0,
  // events: snow, sun, a hot surge in one pool, a bus tour filling one pool
  curEvent: null,
  nextEvent: null,
  lastType: '',
  guests: [],
  tray: null,
  trayCooldown: 8,
  sakeGivenOnLantern1: false,
  // twists
  monkey: null,
  monkeyAt: 0,
  attendant: null,
  attendantAt: 0,
  milk: null,
  milkAt: 0,
  sakura: null,
  sakuraAt: 0,
  sakuraGuaranteeDone: false,
  yuzu: null,
  yuzuAt: 0,
  egg: null,
  eggAt: 0,
  partner: null,
  partnerAt: 0,
  capybara: null,
  capybaraAt: 0,
  iceAlpha: 0,
  rinsed: false,
  rinseTime: 0,
  rinseQueued: false,
  milkQueued: false,
  deckDetourTime: 0,
  drinkTime: 0,
  // scene lighting
  duskAlpha: 0,
  nightAlpha: 0,
  snowBgAlpha: 0,
  seenTips: new Set<string>(),
  // effects and feedback
  banner: null,
  popups: [],
  steam: [],
  snow: [],
  particles: [],
  petals: [],
  bodyEffects: [],
  secondTime: 0,
  secondPoints: 0,
  warnTime: 0,
  overTime: 0,
  lastScaldAt: -99,
  cooked: null,
  dumpleTime: -1,
  dumpledOnce: false,
  undumpleTime: 99,
  tapHintTime: 0,
  // the secret
  massage: null,
  secretFound: false,
  norenTaps: [],
  norenSway: 0,
};
