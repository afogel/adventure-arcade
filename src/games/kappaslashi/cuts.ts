// Measuring cuts in Kappaslashi: the blade's line, the board's turning frame, how even the pieces
// are and where the even cuts would have been.
import { need } from '../engine/dom';
import { area } from './geometry';
import type { Pt } from './geometry';
import { OBJ_X, OBJ_Y } from './world';
import { game } from './state';
import type { Piece, Test } from './state';

/** The world point `p` in the frame of the object's pieces (it may be turning). */
export function toLocal(point: Pt, test: Test): Pt {
  const dx = point.x - OBJ_X;
  const dy = point.y - OBJ_Y;
  const cos = Math.cos(-test.angle);
  const sin = Math.sin(-test.angle);
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

interface Blade {
  start: Pt;
  end: Pt;
  ang: number;
}

/** How far past your fingertip this knife's cuts run on (a long blade keeps going). */
function carryOf(): number {
  return game.knife.carry;
}

/** The cut a swipe from `start` to your finger at `end` makes: straight, running on by the carry. */
export function bladeLine(start: Pt, end: Pt): Blade {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const carry = carryOf();
  return {
    start,
    end: { x: end.x + (dx / len) * carry, y: end.y + (dy / len) * carry },
    ang,
  };
}

/**
 * How even the pieces are: the smallest piece over the biggest, 1 when they're all the same.
 * Pieces are only compared with pieces of the same thing (one peanut's halves with each other).
 */
export function evenness(test: Test): number {
  let worst = 1;
  const families = new Set(test.pieces.map((piece) => piece.family));
  for (const family of families) {
    const areas = test.pieces
      .filter((piece) => piece.family === family)
      .map((piece) => Math.abs(area(piece.poly)));
    if (areas.length >= 2) worst = Math.min(worst, Math.min(...areas) / Math.max(...areas));
  }
  return worst;
}

/** How far (board pixels) the finger strayed from the straight line of its swipe. */
export function wander(path: readonly Pt[], start: Pt, end: Pt): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  let furthest = 0;
  for (const point of path) {
    const off = Math.abs((point.x - start.x) * dy - (point.y - start.y) * dx) / len;
    furthest = Math.max(furthest, off);
  }
  return furthest;
}

/**
 * Where to cut a daikon (lying along x) into `count` pieces of equal area: the x of each cut.
 * Works column by column: how tall the outline is at each x, added up from the left.
 */
export function evenCutsAcross(poly: readonly Pt[], count: number): number[] {
  const xs = poly.map((corner) => corner.x);
  const left = Math.min(...xs);
  const right = Math.max(...xs);
  const step = 0.5;
  const columns: { x: number; area: number }[] = [];
  let total = 0;
  for (let x = left + step / 2; x < right; x += step) {
    const crossings: number[] = [];
    poly.forEach((corner, index) => {
      const following = need(poly[(index + 1) % poly.length], 'corner');
      if (corner.x <= x === following.x <= x) return;
      const share = (x - corner.x) / (following.x - corner.x);
      crossings.push(corner.y + (following.y - corner.y) * share);
    });
    crossings.sort((first, second) => first - second);
    let height = 0;
    for (let index = 0; index + 1 < crossings.length; index += 2)
      height += need(crossings[index + 1], 'y') - need(crossings[index], 'y');
    total += height * step;
    columns.push({ x, area: total });
  }
  const cuts: number[] = [];
  for (let cutNumber = 1; cutNumber < count; cutNumber++) {
    const wanted = (total * cutNumber) / count;
    const column = columns.find((each) => each.area >= wanted);
    if (column) cuts.push(column.x);
  }
  return cuts;
}

/** Each piece's share of the thing it came from, in percent (for the review labels). */
export function shareOf(test: Test, piece: Piece): number {
  const family = test.pieces.filter((other) => other.family === piece.family);
  const whole = family.reduce((sum, other) => sum + Math.abs(area(other.poly)), 0) || 1;
  return Math.round((Math.abs(area(piece.poly)) / whole) * 100);
}

/** A point in a piece's own frame, in the world (where the piece is drawn). */
export function toWorldPt(test: Test, point: Pt, piece: Piece): Pt {
  const x = point.x + piece.shownX;
  const y = point.y + piece.shownY;
  const cos = Math.cos(test.angle);
  const sin = Math.sin(test.angle);
  return { x: OBJ_X + x * cos - y * sin, y: OBJ_Y + x * sin + y * cos };
}
