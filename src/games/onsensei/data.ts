/** Onsensei's fixed numbers and tables: the world, the places, the twists' tuning, the levels. */
import { t } from './i18n';

/** A point in world pixels: [x, y]. */
export type Point = readonly [number, number];
export type PoolId = 'hot' | 'warm' | 'cold';
/** Where he can be: one of the pools, or the deck. */
export type PlaceId = PoolId | 'deck';
/** Playable bather character. */
export type BatherId = 'him' | 'her';

// A 160x240 pixel world drawn at 4x: the scene on top, the status panel below it.
export const WORLD_WIDTH = 160;
export const WORLD_HEIGHT = 240;
export const PIXEL_SCALE = 4;
export const SCENE_HEIGHT = 172;
// Images, masks and tint caches are kept at the canvas's real resolution: 4x the scene.
export const SCENE_PX_WIDTH = WORLD_WIDTH * PIXEL_SCALE;
export const SCENE_PX_HEIGHT = SCENE_HEIGHT * PIXEL_SCALE;

// Heat runs 0..100. The green ZEN band starts at 38..62 and narrows as the game gets harder.
export const BAND_LO = 38;
export const BAND_HI = 62;
export const BAND_NARROWING = 3.5; // band points lost per unit of difficulty above 1
export const FREEZING = 20; // below this he freezes (and, in the afterglow, the band's floor drops here)
export const SCALDING = 80; // above this he overheats
export const PRUNY_AT = 70; // prune at which he stops enjoying any heat
export const MAX_TOWELS = 3;
export const MAX_MULTIPLIER = 5;
export const MAX_SCORE = 200000;
export const GOAL = 5; // GOAL totonou cycles win the game
export const PAR = 180; // each second under PAR is a speed bonus
export const SPEED_BONUS_PER_SEC = 55;
export const HOT_PEAK_TARGET = 64; // thermal contrast target for Perfect Totonou
export const COLD_DIP_TARGET = 52;
export const FINAL_LANTERN_GRACE = 25; // seconds on lantern 5 before passive soak points taper
export const EGG_COOK_TIME = 8; // seconds for onsen tamago to hit soft-boiled window
export const EGG_READY_WINDOW = 6; // seconds it stays golden ready

/* ---------- the onsen ---------- */
/** A place he can be, with the heat it pulls him toward. */
interface Place {
  id: PlaceId;
  name: string;
  /** where his head sits in the water (the waterline), or where he stands on the deck */
  x: number;
  y: number;
  /** the heat he is pulled toward, and how fast (heat per second) */
  targetHeat: number;
  heatRate: number;
  /** prune gained per second (negative: he un-prunes) */
  prunePerSecond: number;
  /** points factor */
  pointsFactor: number;
}
/** A pool: a place with water. */
interface Pool extends Place {
  id: PoolId;
  /** the water: an ellipse centred on waterX, waterY */
  waterX: number;
  waterY: number;
  waterRadiusX: number;
  waterRadiusY: number;
  /** the (generous) tap area round the water's centre */
  tapRadiusX: number;
  tapRadiusY: number;
  /** where he climbs in and out */
  rim: Point;
  /** where bus tour guests sit, relative to x, y */
  guestSeats: readonly Point[];
}

export const PLACES: { hot: Pool; warm: Pool; cold: Pool; deck: Place } = {
  hot: {
    id: 'hot',
    name: t('HOT'),
    x: 112,
    y: 58,
    waterX: 111,
    waterY: 61,
    waterRadiusX: 20,
    waterRadiusY: 10,
    tapRadiusX: 27,
    tapRadiusY: 16,
    rim: [104, 77],
    targetHeat: 100,
    heatRate: 7,
    prunePerSecond: 3.8,
    pointsFactor: 3,
    guestSeats: [
      [-11, 3],
      [11, 2],
      [1, -5],
    ],
  },
  warm: {
    id: 'warm',
    name: t('WARM'),
    x: 30,
    y: 116,
    waterX: 26,
    waterY: 116,
    waterRadiusX: 31,
    waterRadiusY: 26,
    tapRadiusX: 38,
    tapRadiusY: 32,
    rim: [70, 112],
    targetHeat: 66,
    heatRate: 2.2,
    prunePerSecond: 1.0,
    pointsFactor: 2,
    guestSeats: [
      [-14, -9],
      [13, -13],
      [-5, 13],
    ],
  },
  cold: {
    id: 'cold',
    name: t('COLD'),
    x: 132,
    y: 128,
    waterX: 132,
    waterY: 124,
    waterRadiusX: 29,
    waterRadiusY: 36,
    tapRadiusX: 34,
    tapRadiusY: 42,
    rim: [93, 114],
    targetHeat: 0,
    heatRate: 8,
    prunePerSecond: 0,
    pointsFactor: 1,
    guestSeats: [
      [-14, -17],
      [10, -21],
      [6, 17],
    ],
  },
  deck: {
    id: 'deck',
    name: t('DECK'),
    x: 64,
    y: 74,
    targetHeat: 34,
    heatRate: 1.5,
    prunePerSecond: -3.5,
    pointsFactor: 0.5,
  },
};
export const POOLS: readonly PoolId[] = ['hot', 'warm', 'cold'];
export const WAYPOINT: Point = [82, 100]; // the stone path's bend, which every walk between the low places passes

// Where things stand in the scene (world pixels; y is the ground line).
export const BUCKET: Point = [47, 75];
export const MILK_CRATE: Point = [85, 75];
export const TOWEL_SHELF: Point = [69, 45];
export const EGG_SPOT: Point = [129, 64]; // bamboo egg basket at the HOT pool rim
export const SPOUT_SPOT: Point = [122, 49]; // bamboo water spout feeding the HOT pool
export const MONKEY_ENTRY: Point = [168, 80]; // off screen, in the bamboo
export const ATTENDANT_DOOR: Point = [44, 42];
export const ATTENDANT_POST: Point = [29, 67];
export const ICE_RADIUS = 12; // how far round the waypoint snow glazes the stones
/** What the snow monkey is after: his towels, or a bath in one of the pools. */
export type MonkeyGoal = PoolId | 'towel';
export const MONKEY_SPOT: Record<PoolId, Point> = {
  hot: [124, 59],
  warm: [43, 103],
  cold: [142, 107],
};
export const MONKEY_VIA: Record<MonkeyGoal, readonly Point[]> = {
  hot: [[136, 78]],
  warm: [[128, 82], WAYPOINT, [62, 100]],
  cold: [[152, 90]],
  towel: [
    [128, 82],
    [96, 80],
    [88, 62],
  ],
};

/** One step of the totonou cycle. */
export interface CycleStep {
  place: PlaceId;
  label: string;
  colour: string;
  /** base seconds he must stay there (scales gently per lantern) */
  need: number;
  /** where its "go here next" tag floats while he is elsewhere */
  tag: Point;
}
// The totonou cycle: HOT, then COLD, then REST, each for `need` seconds.
export const CYCLE_STEPS: readonly CycleStep[] = [
  { place: 'hot', label: t('1 HOT'), colour: '#ff8a3a', need: 3.5, tag: [111, 47] },
  { place: 'cold', label: t('2 COLD'), colour: '#5aa8ff', need: 2.2, tag: [124, 86] },
  { place: 'deck', label: t('3 REST'), colour: '#8fd14f', need: 2.8, tag: [46, 55] },
];
export const REST_STEP = 2; // the index of the last step, REST

/** A difficulty level: its name (n), the multiplier on the final score (m) and its head start on the difficulty ramp. */
export interface Difficulty {
  n: string;
  m: number;
  headStart: number;
}
export type LevelIndex = 0 | 1 | 2;
export const LEVELS: readonly [Difficulty, Difficulty, Difficulty] = [
  { n: t('WARM'), m: 1, headStart: 0 },
  { n: t('STEAMY'), m: 1.5, headStart: 0.35 },
  { n: t('SCALDING'), m: 2, headStart: 0.7 },
];

/* ---------- twists: a snow monkey, the bath attendant, cold milk, sakura and icy stones ----------
   every one of them shows itself IN the scene (a sprite, a speech bubble, a blinking target), so eyes can stay on the onsen.
   Each entry is indexed by level: [WARM, STEAMY, SCALDING]. They also scale with the difficulty ramp. */
type ByLevel = readonly [warm: number, steamy: number, scalding: number];
interface TwistTuning {
  /** seconds until the first monkey (after unlock) */
  monkeyFirst: ByLevel;
  /** seconds the monkey takes to reach his goal */
  monkeyRunTime: ByLevel;
  /** seconds until the attendant first comes out (after unlock) */
  attendantFirst: ByLevel;
  /** zen lost for getting in unrinsed while she watches */
  attendantPenalty: ByLevel;
  /** seconds the milk stays cold */
  milkLife: ByLevel;
  /** walking speed on ice */
  iceSpeed: ByLevel;
  /** seconds he stops when he first slips */
  slipPause: ByLevel;
}
export const TWIST_TUNING: TwistTuning = {
  monkeyFirst: [6, 5, 4],
  monkeyRunTime: [6.5, 5, 4.2],
  attendantFirst: [6, 5, 4],
  attendantPenalty: [6, 10, 14],
  milkLife: [14, 11, 9],
  iceSpeed: [0.65, 0.55, 0.5],
  slipPause: [0, 0.5, 0.8],
};
export type EventType = 'snow' | 'sun' | 'surge' | 'bus';
export const EVENT_NAME: Record<EventType, string> = {
  snow: t('SNOW'),
  sun: t('SUN'),
  surge: t('SURGE'),
  bus: t('BUS TOUR'),
};

/* ---------- the secret ---------- */
/* Standing on the deck, tap the noren (the curtain in the house's doorway) three times quickly and
   two kindly old massage ladies come calling: a short cutscene, then he is totally refreshed.
   Once a game; the onsen waits while it plays. Its rules are in massage.ts; it is drawn in massage-art.ts. */
export const NOREN = { x: 30, y: 9, width: 34, height: 22 }; // the curtain in the scene, world pixels
/** The cutscene's panels: what each shows (for the code that draws it), how long it lasts, and its caption. */
export interface MassagePanel {
  shot: 'door' | 'bed' | 'massage' | 'card';
  seconds: number;
  caption: string;
}
export const MASSAGE_PANELS: readonly MassagePanel[] = [
  { shot: 'door', seconds: 3.6, caption: t('KNOCK KNOCK...') },
  { shot: 'bed', seconds: 4.8, caption: t('LOST IN TRANSLATION') },
  { shot: 'massage', seconds: 4.4, caption: t('MOMI MOMI... BLISS') },
  { shot: 'card', seconds: 3.2, caption: t('BACK TO THE ONSEN!') },
];
export const MASSAGE_SKIP = { x: 121, y: 228, width: 36, height: 10 };

// Prominent tappable banner across the lower edge of the scene showing the single next action.
export const ACTION_STRIP = { x: 6, y: 156, width: 148, height: 14 } as const;
