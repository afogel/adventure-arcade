// Uniqlost: the stage's floor: the store maps, who can walk where, how far it is, and where he has to go.
import { itemAt } from '../engine/dom';
import { MAPS } from './assets.js';
import { COLS, ROWS, TILE_COUNT } from './config';
import type { StoreMap, Direction, WayLetter, Tile } from './types';
import { hasTag, game } from './state';

// The generator writes uniqlost_maps.json as is, in this shape (JSON can't say a pair is a pair).
export const STORE_MAPS = MAPS as unknown as readonly StoreMap[];

/* ---------- the floor: what is where, and who can walk there ----------
   Grid legend (tools/uniqlost_maps.json): '#' blocked, '.' floor, 'S' start, 'E' exit, 'C' till (plain floor
   to walk on), 'H' fitting-room booth (only he fits), 'A' where Arielle may wait (street). A map's warps are
   pairs of tiles joined by an escalator or a passage through the edge of the floor: each end names the way you
   walk to go in ('U', 'L', 'D', 'R'), and you come out of the other end. Tiles are indexed y * COLS + x. */
export function tileAt(x: number, y: number): string {
  return x < 0 || y < 0 || x >= COLS || y >= ROWS ? '#' : (game.grid[y]?.[x] ?? '#');
}
export function heroCanEnter(x: number, y: number): boolean {
  const tile = tileAt(x, y);
  return tile !== '#' && !game.usedBooths.has(y * COLS + x);
}
export function crowdCanEnter(x: number, y: number): boolean {
  const tile = tileAt(x, y);
  return tile !== '#' && tile !== 'H';
}
// up, left, down, right: the order of a walker's `face`
export const DIRS: readonly Direction[] = [
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 0],
];
export const DIR_BY_LETTER: Readonly<Record<WayLetter, Direction>> = {
  U: [0, -1],
  L: [-1, 0],
  D: [0, 1],
  R: [1, 0],
};
/* Steps from every tile to (targetX, targetY) over the crowd's walkable floor, warps included (-1: no way
   there), by tile index. Breadth-first; kept for the rest of the frame, as the floor and the warps don't
   change. */
export function distancesTo(targetX: number, targetY: number): Int16Array {
  const key = `${String(targetX)},${String(targetY)}`;
  const cached = game.distanceCache.get(key);
  if (cached) return cached;
  const steps = new Int16Array(TILE_COUNT).fill(-1);
  const queue = new Int16Array(TILE_COUNT * 2); // x, y pairs
  let head = 0;
  let tail = 0;
  steps[targetY * COLS + targetX] = 0;
  queue[tail++] = targetX;
  queue[tail++] = targetY;
  while (head < tail) {
    const x = itemAt(queue, head++);
    const y = itemAt(queue, head++);
    const here = itemAt(steps, y * COLS + x);
    // the four neighbours, then the warp out of this tile, if any
    for (let way = 0; way < 5; way++) {
      let nextX: number;
      let nextY: number;
      if (way < 4) {
        const direction = itemAt(DIRS, way);
        nextX = x + direction[0];
        nextY = y + direction[1];
      } else {
        const warp = game.warpByTile.get(y * COLS + x);
        if (!warp) break;
        nextX = warp.to[0];
        nextY = warp.to[1];
      }
      if (!crowdCanEnter(nextX, nextY)) continue;
      const nextIndex = nextY * COLS + nextX;
      if (itemAt(steps, nextIndex) >= 0) continue;
      steps[nextIndex] = here + 1;
      queue[tail++] = nextX;
      queue[tail++] = nextY;
    }
  }
  game.distanceCache.set(key, steps);
  return steps;
}
/* Every tile of one kind ('E', 'C', ...), kept for the stage. */
export function tilesOf(kind: string): Tile[] {
  const cached = game.tilesOfCache.get(kind);
  if (cached) return cached;
  const found: Tile[] = [];
  game.tilesOfCache.set(kind, found);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) if (game.grid[y]?.[x] === kind) found.push([x, y]);
  return found;
}
/* Tiles split into groups that touch, for one label per exit or row of tills. */
export function touchingGroups(tiles: readonly Tile[]): Tile[][] {
  const groups: Tile[][] = [];
  const seen = new Set<string>();
  const keyOf = (tile: Tile): string => `${String(tile[0])},${String(tile[1])}`;
  for (const first of tiles) {
    if (seen.has(keyOf(first))) continue;
    const group: Tile[] = [];
    const queue: Tile[] = [first];
    seen.add(keyOf(first));
    for (let tile = queue.pop(); tile !== undefined; tile = queue.pop()) {
      group.push(tile);
      for (const other of tiles) {
        if (
          !seen.has(keyOf(other)) &&
          Math.abs(other[0] - tile[0]) + Math.abs(other[1] - tile[1]) === 1
        ) {
          seen.add(keyOf(other));
          queue.push(other);
        }
      }
    }
    groups.push(group);
  }
  return groups;
}
/* his goal: clear the tags (and, outside, find Arielle), then reach the exit */
export function exitOpen(): boolean {
  return game.tagCount === 0 && (!game.her || game.her.found);
}
/* Where to point him: the exit once it's open; until then Arielle, the tills while he has bags to pay for,
   and the last few stragglers of tags. */
export function goalTiles(): Tile[] {
  if (exitOpen()) return tilesOf('E');
  const goals: Tile[] = [];
  if (game.her && !game.her.found) goals.push([game.her.x, game.her.y]);
  if (game.bagsHeld > 0)
    for (const group of touchingGroups(tilesOf('C'))) goals.push(itemAt(group, 0));
  if (game.tagCount > 0 && game.tagCount <= 12)
    for (let index = 0; index < TILE_COUNT; index++)
      if (hasTag(index)) goals.push([index % COLS, Math.floor(index / COLS)]);
  return goals;
}
