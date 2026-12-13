// Uniqlost: tap to walk: the shortest way for him to a tapped tile.
import { need, itemAt } from '../engine/dom';
import { COLS, TILE_COUNT } from './config';
import type { Hero, Tile } from './types';
import { currentHero, game } from './state';
import { DIRS, heroCanEnter } from './floor';

/* Tap to walk: at each tile centre, the next step of the route he was given becomes the way he wants to go.
   A step to a tile that isn't next door is a warp: he walks into it. At the end of the route he stops. */
export function steerAlongRoute(player: Hero, tileX: number, tileY: number): boolean {
  const route = need(player.route, 'a route');
  let next = route[0];
  while (next?.[0] === tileX && next[1] === tileY) {
    route.shift();
    next = route[0];
  }
  if (next === undefined) {
    player.route = null;
    player.target = null;
    player.want = null;
    return true;
  }
  const nextX = next[0];
  const nextY = next[1];
  if (Math.abs(nextX - tileX) + Math.abs(nextY - tileY) === 1)
    player.want = [nextX - tileX, nextY - tileY];
  else {
    const warp = game.warpByTile.get(tileY * COLS + tileX);
    player.want = warp ? warp.dir : null;
    if (!warp) player.route = null;
  }
  return false;
}
/** His shortest walks from one tile: steps to every tile (-1: no way there), and the tile before it. */
interface Routes {
  stepsTo: Int16Array;
  cameFrom: Int32Array;
}
/* The hero's shortest walk from (startX, startY) to every tile, warps included. */
function heroRoutesFrom(startX: number, startY: number): Routes {
  const stepsTo = new Int16Array(TILE_COUNT).fill(-1);
  const cameFrom = new Int32Array(TILE_COUNT).fill(-1);
  const queue = [startX, startY];
  let head = 0;
  stepsTo[startY * COLS + startX] = 0;
  while (head < queue.length) {
    const x = itemAt(queue, head++);
    const y = itemAt(queue, head++);
    const tileIndex = y * COLS + x;
    const next: Tile[] = DIRS.map((direction) => [x + direction[0], y + direction[1]]);
    const warp = game.warpByTile.get(tileIndex);
    if (warp) next.push(warp.to);
    for (const step of next) {
      const nextX = step[0];
      const nextY = step[1];
      if (!heroCanEnter(nextX, nextY)) continue;
      const nextIndex = nextY * COLS + nextX;
      if (itemAt(stepsTo, nextIndex) >= 0) continue;
      stepsTo[nextIndex] = itemAt(stepsTo, tileIndex) + 1;
      cameFrom[nextIndex] = tileIndex;
      queue.push(nextX, nextY);
    }
  }
  return { stepsTo, cameFrom };
}
/* The tiles of the walk to tile index `goal`, not counting where it starts. */
function routeTo(routes: Routes, goal: number): Tile[] {
  const route: Tile[] = [];
  for (
    let tileIndex = goal;
    tileIndex >= 0 && itemAt(routes.stepsTo, tileIndex) > 0;
    tileIndex = itemAt(routes.cameFrom, tileIndex)
  )
    route.unshift([tileIndex % COLS, Math.floor(tileIndex / COLS)]);
  return route;
}
/* A tap on tile (tapX, tapY): send him there, or to the reachable tile nearest it. If he's between two tiles,
   the route starts from whichever end is quicker, turning him round if that's the one behind him. */
export function walkTo(tapX: number, tapY: number): void {
  const player = currentHero();
  const centreX = Math.round(player.x);
  const centreY = Math.round(player.y);
  // where the route may start: [x, y, how far he is from it]
  let starts: (readonly [number, number, number])[] = [
    [centreX, centreY, Math.abs(player.x - centreX) + Math.abs(player.y - centreY)],
  ];
  if (player.dx || player.dy) {
    // the tile behind him and the tile ahead
    const behindX =
      player.dx > 0
        ? Math.floor(player.x + 1e-6)
        : player.dx < 0
          ? Math.ceil(player.x - 1e-6)
          : centreX;
    const behindY =
      player.dy > 0
        ? Math.floor(player.y + 1e-6)
        : player.dy < 0
          ? Math.ceil(player.y - 1e-6)
          : centreY;
    starts = [
      [behindX, behindY, Math.abs(player.x - behindX) + Math.abs(player.y - behindY)],
      [
        behindX + player.dx,
        behindY + player.dy,
        Math.abs(player.x - behindX - player.dx) + Math.abs(player.y - behindY - player.dy),
      ],
    ];
  }
  let bestPlan: {
    cost: number;
    start: readonly [number, number, number];
    route: Tile[];
    goal: number;
  } | null = null;
  for (const start of starts) {
    if (!heroCanEnter(start[0], start[1])) continue;
    const routes = heroRoutesFrom(start[0], start[1]);
    let goal = -1;
    let goalScore = 1e9;
    for (let tileIndex = 0; tileIndex < TILE_COUNT; tileIndex++) {
      const steps = itemAt(routes.stepsTo, tileIndex);
      if (steps < 0) continue;
      // nearest reachable tile to the tap, then the shortest walk
      const closeness =
        Math.hypot((tileIndex % COLS) - tapX, Math.floor(tileIndex / COLS) - tapY) * 1000 + steps;
      if (closeness < goalScore) {
        goalScore = closeness;
        goal = tileIndex;
      }
    }
    if (goal < 0) continue;
    const cost = start[2] + itemAt(routes.stepsTo, goal);
    if (!bestPlan || cost < bestPlan.cost)
      bestPlan = { cost, start, route: routeTo(routes, goal), goal };
  }
  if (!bestPlan) return;
  const firstTile = bestPlan.start;
  // head for the route's first tile: turn round if it's behind him
  const towardX = firstTile[0] - player.x;
  const towardY = firstTile[1] - player.y;
  if (Math.abs(towardX) + Math.abs(towardY) > 1e-6) {
    player.dx = Math.sign(towardX);
    player.dy = Math.sign(towardY);
  }
  const firstStep: Tile = [firstTile[0], firstTile[1]];
  player.route = [firstStep].concat(bestPlan.route);
  player.target = [bestPlan.goal % COLS, Math.floor(bestPlan.goal / COLS)];
  player.want = null;
  if (player.dx === 0 && player.dy === 0 && steerAlongRoute(player, centreX, centreY))
    player.want = null;
}
