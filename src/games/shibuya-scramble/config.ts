// Shibuya Scramble: the fixed numbers: the world, the crossing's layout and the difficulty levels.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/** A difficulty level (see LEVELS). */
export interface Level extends ArcadeLevel {
  /** Crowd speed factor. */
  crowd: number;
  /** Gaps between walkers factor. */
  gaps: number;
  /** Seconds off the walk signal. */
  lightCut: number;
  /** Viewfinder speed factor. */
  aim: number;
}

export const W = 160; // the world is 160x240 pixels...
export const H = 240;
export const SCALE = 4; // ...drawn at 4x, the canvas's real resolution
export const SHOTS = 6; // photos on the roll, one per round
export const EXTRA_STREAK = 3; // the first streak this long earns one more shot (game.shots)

/** Feet lines of the five crowd lanes she crosses, nearest first. */
export const LANE_Y = [201, 190, 179, 168, 158];
/** Feet lines of three more lanes behind the photo spot (scenery: they never bump her). */
export const BACK_LANE_Y = [137, 126, 115];
/** Steps from the kerb to the photo spot: one per lane, plus the last one onto the spot. */
export const SPOT_STEP = LANE_Y.length + 1;

export const START_X = 34; // where she waits on the kerb
export const START_Y = 214;
export const SPOT_X = 80; // the photo spot, beyond the last lane
export const SPOT_Y = 148;

export const FRAME_W = 40; // the viewfinder
export const FRAME_H = 48;
export const AIM_Y = SPOT_Y - 19; // a perfect shot centres the viewfinder at (SPOT_X, AIM_Y)
export const SWEEP = 50; // how far the viewfinder swings either side of SPOT_X

/* The crow (see updateCrow): it lands on a signal as a tell, then flies through the frame. */
export const CROW_CHANCE = 0.5; // of the rounds after the first
export const CROW_PERCH = 1.5; // seconds on the signal before it flies
export const CROW_SPEED = 80; // px/s: half a second across a viewfinder
export const CROW_DIVE = 0.35; // seconds to swoop from the signal down to its flight line
export const CROW_PERCH_Y = 46; // the top of the perched crow's frame, feet on the signal box (y 60)
/** The omamori charm: a chance per round after the first, while she carries fewer than CHARM_MAX. */
export const CHARM_CHANCE = 0.35;
export const CHARM_SAFE = 1.2; // seconds she can't be bumped after the charm takes a bump
export const CHARM_MAX = 2; // charms she can carry
export const CHARM_BANK = 150; // points per charm still carried at the end of the roll (before the multiplier)
/* The retake: a weak shot (CROPPED, MISSED or photobombed) can be thrown away once a round. */
export const RETAKE_MIN = 3; // seconds of light the shot must leave for a retake
export const RETAKE_GRACE = 0.25; // seconds after the snap before the RETAKE button shows
/** The RETAKE button above the settled polaroid, in world pixels (any other tap keeps the shot). */
export const RETAKE_BTN = { x: 80 - 30, y: 52 - 19, width: 60, height: 15 };

/**
 * Difficulty levels: harder play, bigger multiplier on the final score.
 * n name, m score multiplier (both read by the engine's level helpers), crowd speed factor,
 * gaps between walkers factor, lightCut seconds off the walk signal, aim viewfinder speed factor.
 */
export const LEVELS: readonly Level[] = [
  { n: t('STROLL'), m: 1, crowd: 1, gaps: 1, lightCut: 0, aim: 1 },
  { n: t('RUSH HOUR'), m: 1.5, crowd: 1.22, gaps: 0.84, lightCut: 2, aim: 1.25 },
  { n: t('MATSURI'), m: 2, crowd: 1.45, gaps: 0.7, lightCut: 4, aim: 1.55 },
];
