// Uniqlost: walking the grid, for him and the crowd alike.
import { COLS } from './config';
import type { Walker, Direction } from './types';
import { game } from './state';
import { heroCanEnter, crowdCanEnter } from './floor';

/* ---------- movement on the grid ----------
   Everything walks from tile centre to tile centre and turns at centres. He may reverse at any time, and a turn
   asked for just before or after a centre is taken there (the corner is cut a little, so turns feel quick). */

/* Moves a walker `distance` tiles along its way. At each tile centre it reaches, decide(walker, x, y) picks the
   way on (dx, dy); zero means it stops there. */
export function advance<W extends Walker>(
  walker: W,
  distance: number,
  decide: (walker: W, tileX: number, tileY: number) => void,
): void {
  let distanceLeft = distance;
  let guard = 0;
  while (distanceLeft > 1e-6 && guard++ < 8) {
    const centreX = Math.round(walker.x);
    const centreY = Math.round(walker.y);
    if (Math.abs(walker.x - centreX) < 1e-6 && Math.abs(walker.y - centreY) < 1e-6) {
      walker.x = centreX;
      walker.y = centreY;
      decide(walker, centreX, centreY);
      if (!walker.dx && !walker.dy) return;
    }
    // the next tile centre along the way
    const nextX =
      walker.dx > 0
        ? Math.floor(walker.x + 1e-6) + 1
        : walker.dx < 0
          ? Math.ceil(walker.x - 1e-6) - 1
          : walker.x;
    const nextY =
      walker.dy > 0
        ? Math.floor(walker.y + 1e-6) + 1
        : walker.dy < 0
          ? Math.ceil(walker.y - 1e-6) - 1
          : walker.y;
    const toCentre = Math.abs(nextX - walker.x) + Math.abs(nextY - walker.y);
    const stepLength = Math.min(toCentre, distanceLeft);
    walker.x += walker.dx * stepLength;
    walker.y += walker.dy * stepLength;
    distanceLeft -= stepLength;
    if (stepLength >= toCentre - 1e-6) {
      walker.x = nextX;
      walker.y = nextY;
    }
  }
}
/* Stepping into an escalator or an edge passage from tile (tileX, tileY) going `way`: out of the other end,
   walking on if the way is open. False if there's no warp that way. */
export function warpFrom(walker: Walker, tileX: number, tileY: number, way: Direction): boolean {
  const warp = game.warpByTile.get(tileY * COLS + tileX);
  if (!warp) return false;
  if (way[0] !== warp.dir[0] || way[1] !== warp.dir[1]) return false;
  walker.x = warp.to[0];
  walker.y = warp.to[1];
  const outX = -warp.out[0];
  const outY = -warp.out[1];
  const canEnter = walker === game.hero ? heroCanEnter : crowdCanEnter;
  if (canEnter(walker.x + outX, walker.y + outY)) {
    walker.dx = outX;
    walker.dy = outY;
  } else {
    walker.dx = 0;
    walker.dy = 0;
  }
  return true;
}
/* The way a move faces: 0 up, 1 left, 2 down, 3 right (as DIRS). */
export function faceOf(dx: number, dy: number): number {
  return dy < 0 ? 0 : dx < 0 ? 1 : dy > 0 ? 2 : 3;
}
