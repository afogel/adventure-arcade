// sakescade: your wall.
import { stored } from '../engine/arcade';
import { drawTile } from './art';
import { t } from './i18n';

// Every stage cleared puts a barrel on a wall that is kept on this device and fills up over many
// runs: the label you burst most in that stage, or the gold-star offering for the last one.
const WALL_KEY = 'sakescade-wall',
  WALL_COLS = 10,
  WALL_ROWS = 4,
  WALL_FULL = WALL_COLS * WALL_ROWS;
/** The offering barrel, on the wall. */
export const GOLD = 6;
const keptWall = stored(WALL_KEY);

function readWall(): number[] {
  const kept = keptWall.read();
  return Array.isArray(kept)
    ? kept.filter(
        (label): label is number => Number.isInteger(label) && label >= 0 && label <= GOLD,
      )
    : [];
}

const wall = readWall();
let wallNew = 0; // barrels added this run, drawn with a gold frame

/** A new run: nothing on the wall is new any more. */
export function startWallRun(): void {
  wallNew = 0;
}

/** Whether there is a barrel on the wall yet. */
export function wallStarted(): boolean {
  return wall.length > 0;
}

export function addToWall(label: number): void {
  wall.push(label);
  wallNew++;
  keptWall.save(wall);
}

/** How the wall stands, in words: full walls are counted and a new one started. */
export function wallLine(): string {
  const full = Math.floor(wall.length / WALL_FULL),
    on = wall.length % WALL_FULL;
  return (
    t('YOUR WALL: {on} OF {all} BARRELS', { on, all: WALL_FULL }) +
    (full > 0 ? t(' ({n} FULL)', { n: full }) : '')
  );
}

/** Draws the wall being filled now, stacked from the bottom shelf up. */
export function drawWall(target: HTMLCanvasElement): void {
  const g = target.getContext('2d');
  if (!g) return;
  const size = target.width / WALL_COLS;
  const start = wall.length - (wall.length % WALL_FULL || (wall.length > 0 ? WALL_FULL : 0));
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#241a14';
  g.fillRect(0, 0, target.width, target.height);
  for (let slot = 0; slot < WALL_FULL; slot++) {
    const x = (slot % WALL_COLS) * size,
      y = (WALL_ROWS - 1 - Math.floor(slot / WALL_COLS)) * size;
    g.fillStyle = '#3a2a1e';
    g.fillRect(x, y + size - 4, size, 4); // the shelf
    const label = wall[start + slot];
    if (label === undefined) {
      // an empty place, waiting
      g.fillStyle = '#2e2219';
      g.fillRect(x + size * 0.3, y + size * 0.3, size * 0.4, size * 0.4);
      continue;
    }
    drawTile(g, label === GOLD ? -1 : label, 'none', label === GOLD, x, y, size);
    if (start + slot >= wall.length - wallNew) {
      g.strokeStyle = '#ffd257';
      g.lineWidth = 4;
      g.strokeRect(x + 2, y + 2, size - 4, size - 4);
    }
  }
}
