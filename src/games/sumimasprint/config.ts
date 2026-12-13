// Sumimasprint: the numbers the game is tuned with, and its three stages.
import type { Level } from '../engine/arcade';
import { t } from './i18n';

export const WORLD_WIDTH = 160; // the world is 160x240 pixels...
export const WORLD_HEIGHT = 240;
export const SCALE = 4; // ...drawn at 4x, the canvas's real resolution

export const STRIP_HEIGHT = 37; // one street strip, in world pixels
/** Strip kinds, in the order they're stacked in the tile image. */
export const STRIP = {
  PLAIN: 0,
  TACTILE: 1,
  DRAIN: 2,
  CURB_DOWN: 3,
  ZEBRA: 4,
  CURB_UP: 5,
  ALLEY: 6,
  FINISH: 7,
  SCRAMBLE: 8, // Harajuku's finish is the scramble, two strips tall: this is its lower half
};

export const LEFT = 38; // the walkable pavement between the shopfronts (feet x)
export const RIGHT = 134;
export const HER_Y = 196; // her feet on screen; the street scrolls past her

export const WALK = 40; // px/s: her pace
export const DASH = 66; // px/s while dashing
export const STEER = 80; // px/s sideways
export const STAMINA = 1.6; // seconds of dash when full
export const STAMINA_BACK = 0.45; // seconds of dash regained per second

export const BUMP_STUN = 0.45; // seconds she staggers after walking into someone
export const BUMP_BACK = 7; // px knocked back
export const BOW_WINDOW = 0.8; // seconds after a bump in which a bow keeps half the combo
export const SAFE = 0.9; // seconds she can't be bumped again
export const CAR_STUN = 1.1;
export const PASS_NEAR = 13; // px apart (feet centres) for a pass to count
export const PASS_CLOSE = 10; // ...and this close is a CLOSE pass, worth more
export const COMBO_STEP = 4; // passes per step of the multiplier
export const MULT_MAX = 5;

export const GREEN = 7; // seconds of walk signal
export const FLASH = 2.5; // seconds of flashing green at its end
export const RED = 8;
export const WAVE_WINDOW = 1.5; // seconds after the light turns green that count as a green wave

export const TAXI_WIDTH = 44;
export const TAXI_HEIGHT = 18;
export const TAXI_SPEED = 72;

export const STOP_TO_BUY = 0.5; // seconds held at a vending machine before the drink drops
export const ATARI = 0.25; // chance the vending machine pays out a second drink...
export const FREE_DASH = 4; // ...which is this many seconds of dash that costs no stamina
export const CLOCK_BONUS = 5; // seconds a clock pickup adds
export const CHABAD_CHANCE = 0.7; // that the Chabad mobile is out on this run
export const CANDLE_COST = 4; // seconds of clock lighting candles takes
export const GLOW = 15; // seconds of doubled points afterwards

export const DRAFT_GAP = 16; // px behind a tour guide that counts as drafting her flag
export const DRAFT_SPEED = 27; // px/s: the guide's pace, which drafting holds her to
export const HELP_TIME = 1.2; // seconds spent pointing a lost tourist the right way
export const DEED_BONUS = 200; // per good deed at the station...
export const MENSCH = 3; // ...doubled with this many deeds or more

export const POINTS = {
  candles: 500,
  help: 150,
  pass: 10,
  close: 25,
  bow: 20,
  wave: 200,
  coin: 25,
  timeLeft: 30, // per second left when she makes the train
};

/** The kinds of crowd wave a stage can send (see spawnWave). */
export type WaveType =
  | 'towards'
  | 'ahead'
  | 'slow'
  | 'zombie'
  | 'kids'
  | 'guide'
  | 'lost'
  | 'tour'
  | 'pair'
  | 'late'
  | 'umbrella';

/**
 * Stages: n name, m score multiplier (read by the engine's level helpers), time to make the
 * train, the street from start (first) to finish (last) as strip kinds, crowd gap between waves.
 */
/*
 * Each stage also has: its tile image; `up` and `down`, where the road starts in each strip that
 * leads onto a road and ends in each that leads off one (px from the strip's bottom); `finish`,
 * how far into the last strip the finish line is; `waves`, how likely each kind of crowd wave is
 * (see spawnWave); `rain`; and which side of the street its side alleys (and so the Chabad
 * mobile) are on.
 */
export interface Stage extends Level {
  time: number;
  /** Smallest and largest gap between crowd waves, in px. */
  gap: readonly [number, number];
  street: string;
  tiles: number;
  /** Strip kind -> px from that strip's bottom where the road starts. */
  up: Readonly<Partial<Record<number, number>>>;
  /** Strip kind -> px from that strip's bottom where the road ends. */
  down: Readonly<Partial<Record<number, number>>>;
  finish: number;
  /** How likely each wave type is, as weights. */
  waves: Readonly<Partial<Record<WaveType, number>>>;
  rain: boolean;
  alley: 'left' | 'right';
}

export const LEVELS: readonly Stage[] = [
  {
    n: t('YANAKA'),
    m: 1,
    time: 60,
    gap: [16, 30],
    street: '0010206010 5443 020016002010 54443 01060200 0010 7',
    tiles: 0,
    up: { 5: 21 },
    down: { 3: 18 },
    finish: 20,
    waves: {
      towards: 5,
      ahead: 4,
      slow: 3,
      zombie: 2,
      kids: 3,
      guide: 1,
      lost: 1,
      tour: 1,
      pair: 2,
    },
    rain: false,
    alley: 'left',
  },
  {
    // Harajuku in the afternoon: tour groups, schoolkids, and the scramble at the end
    n: t('HARAJUKU'),
    m: 1.5,
    time: 65,
    gap: [13, 26],
    street: '0010260100 5443 0201600201 54443 0102600201 0 0 87',
    tiles: 1,
    up: { 5: 21, 8: 17 },
    down: { 3: 18, 7: 20 },
    finish: 26,
    waves: {
      towards: 4,
      ahead: 3,
      slow: 2,
      zombie: 3,
      kids: 4,
      guide: 2,
      lost: 2,
      tour: 4,
      pair: 1,
    },
    rain: false,
    alley: 'left',
  },
  {
    // Shinjuku at rush hour, in the rain: umbrellas everywhere, salarymen running for trains
    n: t('SHINJUKU'),
    m: 2,
    time: 70,
    gap: [12, 24],
    street: '0010206010 5443 0201060102 544443 0106020100 5443 0201600 7',
    tiles: 2,
    up: { 5: 21 },
    down: { 3: 19 },
    finish: 20,
    waves: {
      towards: 5,
      ahead: 3,
      slow: 1,
      zombie: 2,
      kids: 1,
      guide: 1,
      lost: 1,
      tour: 1,
      pair: 4,
      late: 3,
      umbrella: 5,
    },
    rain: true,
    alley: 'right',
  },
];

/** Walker kinds, in the order they're stacked in the crowd sheet. */
export const WALKER = {
  SALARYMAN: 0,
  OFFICE: 1,
  GRANDMA: 2,
  ZOMBIE: 3, // the teen on his phone
  SCHOOLGIRL: 4,
  SCHOOLBOY: 5,
  TOURIST: 6,
  GUIDE: 7,
  UMBRELLA: 8,
  STROLLER: 9,
  LATE: 10, // running for his train
  OLDMAN: 11,
};
