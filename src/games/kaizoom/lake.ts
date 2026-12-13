// The lake's shores in Kaizoom's race: where the water is at each distance along it.
import { LAKE_EDGES } from './assets.js';
import { SHIP_Y, WORLD_HEIGHT } from './world';

/**
 * The water's edges, row by row, with the odd glitch smoothed out: the picture has a few rows
 * where a rock or a fleck of foam was read as shore, up to 35 px in from the real edge, and those
 * shoved the ship sideways for a frame as they scrolled past. Each row takes the middle value of
 * the EDGE_ROWS rows around it (the lake tiles, so it wraps).
 */
const EDGE_ROWS = 9;
const EDGES: readonly (readonly [number, number])[] = LAKE_EDGES.map((_row, r) => {
  const near = (side: 0 | 1): number => {
    const values: number[] = [];
    for (let d = -(EDGE_ROWS >> 1); d <= EDGE_ROWS >> 1; d++) {
      const row = LAKE_EDGES[(r + d + WORLD_HEIGHT) % WORLD_HEIGHT];
      values.push(row?.[side] ?? (side === 0 ? 34 : 126));
    }
    values.sort((a, b) => a - b);
    return values[EDGE_ROWS >> 1] ?? (side === 0 ? 34 : 126);
  };
  return [near(0), near(1)];
});

/**
 * The left and right edge of the water at distance `pos` along the lake. The lake picture tiles
 * every WORLD_HEIGHT px and scrolls with you, so a distance always meets the same picture row.
 */
export function waterAt(pos: number): { left: number; right: number } {
  const row = ((Math.floor(SHIP_Y - pos) % WORLD_HEIGHT) + WORLD_HEIGHT) % WORLD_HEIGHT;
  const [left, right] = EDGES[row] ?? [34, 126];
  return { left, right };
}

/** A random x on the water at `pos`, `margin` from either edge. */
export function onWater(pos: number, margin: number): number {
  const { left, right } = waterAt(pos);
  return left + margin + Math.random() * Math.max(0, right - left - margin * 2);
}
