// Kaizoom's world: the size of the screen, where the ship, the deck, the pier and the queue are,
// and the numbers of steering, timing and scoring that are not upgrades (those are in data.ts).
import type { Point } from '../engine/input';

/** The world is 160x240 pixels, drawn at 4x on the 640x960 canvas. */
export const WORLD_WIDTH = 160;
export const WORLD_HEIGHT = 240;
export const SCALE = 4;

/**
 * The ship, seen from above (its picture is SHIP_W x SHIP_H), and the part of its deck where the
 * benches go: the bow narrows above DECK_TOP and the stern rail sits below DECK_BOTTOM.
 */
export const SHIP_LEFT = 38;
export const SHIP_TOP = 22;
export const SHIP_W = 84;
export const SHIP_H = 132;
export const SHIP_BOTTOM = SHIP_TOP + SHIP_H;
export const DECK_TOP = 54;
export const DECK_BOTTOM = 134;
/** A bench seat is SEAT_W wide; a row of benches gets an equal share of the deck's height. */
export const SEAT_W = 13;
export const SEAT_TILE_H = 10;
/** Top of the pier. */
export const PIER_Y = 164;

/**
 * Where each party waits (the feet of its middle member): the front of the queue at the plank,
 * then the line snaking back along the pier.
 */
export const FRONT: Point = { x: 80, y: 184 };
export const LINE: readonly Point[] = [
  { x: 80, y: 210 },
  { x: 108, y: 210 },
  { x: 136, y: 210 },
  { x: 140, y: 234 },
  { x: 112, y: 234 },
  { x: 84, y: 234 },
  { x: 56, y: 234 },
  { x: 28, y: 234 },
];
/** The waiting seats on the pier (the PIER BENCH upgrade unlocks the later ones). */
export const BENCHES: readonly Point[] = [
  { x: 26, y: 186 },
  { x: 26, y: 210 },
  { x: 52, y: 210 },
];
/** The captain with the megaphone, on the pier beside the plank. */
export const SHOUTER: Point = { x: 114, y: 186 };
/** How close a tap must be to a party or bench (a little above its feet) to touch it. */
export const SLOT_REACH = 12;
/** A standing person is PERSON_W x PERSON_H; members of a party stand MEMBER_GAP apart. */
export const PERSON_W = 12;
export const PERSON_H = 14;
export const MEMBER_GAP = 7;

/** In the race your ship sits at this screen y; the lake runs between the two shores. */
export const SHIP_Y = 176;
/** Ships and obstacles keep this far inside the water's edge. */
export const SHORE_MARGIN = 8;
/**
 * Steering has momentum, so it never snaps or stutters: dragging eases the ship toward where the
 * drag puts it (a critically damped spring, STEER_SMOOTH seconds to catch up, never faster than
 * STEER_SPEED world px a second); the arrow keys speed it up to KEY_SPEED and slow it down again,
 * KEY_GRIP the rate of both; and let go, it coasts to a stop at COAST_GRIP. The BIG RUDDER makes all
 * of it quicker. The ship heels into the turn, up to HEEL_MAX radians, by how fast it's moving.
 */
export const STEER_SPEED = 200;
export const STEER_SMOOTH = 0.1;
export const KEY_SPEED = 120;
export const KEY_GRIP = 10;
export const COAST_GRIP = 7;
export const HEEL_MAX = 0.2;
/** A bump knocks the ship this many px a second away from what it hit. */
export const BUMP_KNOCK = 70;
/** Dragging moves the ship this many px per px the finger moves. */
export const DRAG_GAIN = 1.6;
/** A tap (a press shorter than this, that barely moves) dodges one lane toward its side. */
export const TAP_TIME = 0.25;
export const TAP_SLOP = 4;
export const DODGE = 22;
export const BASE_SPEED = 74;
export const BOOST = 1.45;
export const FULL_START_BOOST = 2.5;
export const BUMP_RECOVER = 1.5;

/** Seconds of the banner before boarding, of the horn, and of the finish before the shop. */
export const BANNER_TIME = 1.8;
export const DEPART_TIME = 1.8;
export const FINISH_TIME = 2.2;
/** Seconds a boarding walk takes, and the lockout after a refused or split party. */
export const WALK_TIME = 0.6;
export const REFUSE_LOCK = 0.35;
export const SPLIT_LOCK = 0.8;
export const MAX_SCORE = 200000;
/** Seconds a tap's ring takes to spread and fade. */
export const RIPPLE_TIME = 0.3;

/** The middle of bench row `r` of `rows`. */
export function rowY(r: number, rows: number): number {
  const height = (DECK_BOTTOM - DECK_TOP) / rows;
  return Math.round(DECK_TOP + (r + 0.5) * height);
}
