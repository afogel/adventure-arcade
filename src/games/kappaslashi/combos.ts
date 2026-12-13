// Kappaslashi's hidden combos: what they are, the numbers that decide them, and which ones this
// device has already found.
import { stored } from '../engine/arcade';

/**
 * Hidden combos: ways of cutting that impress a keeper more than an exact cut alone. Nobody
 * tells you about them; the first time you pull one off it's announced, and it's remembered on
 * this device (the game-over screen shows how many you've found).
 */
export const COMBOS = [
  { id: 'mirror', name: 'MIRROR', bonus: 3, hint: 'pieces almost exactly the same size' },
  { id: 'parallel', name: 'PARALLEL', bonus: 2, hint: 'every cut at the same angle' },
  { id: 'square', name: 'SQUARE', bonus: 2, hint: 'every daikon cut straight up and down' },
  { id: 'quickdraw', name: 'QUICKDRAW', bonus: 1, hint: 'first cut within a second' },
  { id: 'lightning', name: 'LIGHTNING', bonus: 2, hint: 'done with most of the clock left' },
] as const;
export type ComboId = (typeof COMBOS)[number]['id'];
/** How close (radians) cuts must be to count as parallel or square: about 4 degrees. */
export const ANGLE_SLACK = 0.07;
/** Evenness for MIRROR, share of the clock left for LIGHTNING, seconds for QUICKDRAW. */
export const MIRROR_EVEN = 0.97;
export const LIGHTNING_LEFT = 0.6;
export const QUICKDRAW_SECS = 1;
/** The streak bonus: +1 respect per clean test in a row before this one, up to this many. */
export const STREAK_MAX = 4;
export const FOUND_KEY = 'kappaslashi.combos';

export function readFound(): ComboId[] {
  const saved = stored(FOUND_KEY).read();
  return Array.isArray(saved)
    ? COMBOS.map((combo) => combo.id).filter((id) => saved.includes(id))
    : [];
}

/** How far apart two cut directions are, ignoring which way the finger went. */
export function angleGap(first: number, second: number): number {
  const gap = Math.abs(first - second) % Math.PI;
  return Math.min(gap, Math.PI - gap);
}
