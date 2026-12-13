// Kappaslashi's world: the size of the screen, where the board's object sits, and the numbers of
// cutting, timing and scoring (the shops, knives and levels are in data.ts).
import type { Pose } from './state';

/** The world is 320x480, drawn at 2x on the 640x960 canvas. */
export const WORLD_W = 320;
export const WORLD_H = 480;
export const SCALE = 2;
/** Where the thing being cut sits on the board. */
export const OBJ_X = 160;
export const OBJ_Y = 262;
/** A press that moves less than this (world px) is a tap. */
export const TAP_MAX = 10;
/** Seconds the how-to ghost plays for (twice through). */
export const HINT_TIME = 1.6;
/** On the first test of the day, show the how-to if nothing's been cut after this long. */
export const IDLE_HINT = 2.5;
/** How far apart the two sides of a cut drift, in world px. */
export const SPREAD = 3;
/** Styrofoam is light: cut peanut halves fly further apart, and near-misses get blown aside. */
export const FOAM_SPREAD = 9;
export const FOAM_PUSH = 9;
export const FOAM_NEAR = 20;
/** The peanut picture is drawn this many times its stored size: one big peanut fills the board. */
export const PEANUT_SCALE = 2.6;
/** How wide a peanut is, roughly: the blade's swish reaches this far past its middle. */
export const PEANUT_REACH = 20;
/** How far daikon pieces slip after a cut (world px, at most), and how far the whole thing turns. */
export const SLIP = 4;

/** A piece smaller than this share of the whole is a crumb (it still counts!). */
export const CRUMB = 0.04;
/** Seconds the review of a finished test stays up (a tap moves on sooner). */
export const DONE_TIME = 3.2;
/** Seconds each piece asked for adds to a test's clock. */
export const TIME_PER_PIECE = 0.85;
/** Seconds of freeze when the blade bites (hit-stop), and of the last-seconds warning. */
export const HIT_STOP = 0.045;
export const HURRY = 3;
/** How quickly things ease toward where they should be (per second): hand, pieces, meter. */
export const HAND_EASE = 30;
export const PIECE_EASE = 16;
export const METER_EASE = 8;
/** Seconds of swipe trail drawn behind your finger. */
export const TRAIL_LIFE = 0.12;
/** The score never goes above this. */
export const MAX_SCORE = 200000;
/** Points for a test cut: per piece asked, per second left, for par, for even pieces (at best). */
export const PIECE_POINTS = 100;
export const SECOND_POINTS = 15;
export const PAR_POINTS = 150;
export const EVEN_POINTS = 200;
/** Evenness (smallest piece / biggest) above this earns respect; below it costs respect. */
export const EVEN_PAR = 0.85;
/** Only below this is it lopsided enough to cost respect (in between: no gain, no loss). */
export const LOPSIDED = 0.7;
/** The most a lopsided test can cost, before the shop's snobbery. */
export const LOPSIDED_MAX = 4;
/** A swipe whose finger strays more than this (board pixels) off its line is wobbly. */
export const WOBBLE_MAX = 6;
/** Score points per point of quality (0-100) of the knife you buy. */
export const QUALITY_POINTS = 120;
/** Where your hand rests between cuts. */
export const REST: Pose = { x: 252, y: 436, ang: -2.4, len: 0.6 };
