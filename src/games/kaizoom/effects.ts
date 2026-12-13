// Kaizoom's effects: floating words, specks of foam and confetti (with their own random numbers),
// and the phone's buzz.
import { reduceMotion } from './screen';
import { game } from './state';

export function pop(x: number, y: number, text: string, colour: string, life = 1, size = 5): void {
  game.pops.push({ x, y, text, colour, life, maxLife: life, size });
}

/**
 * Effects get their own random numbers, so that foam and confetti never change the game's own
 * dice (Math.random) and with them the obstacles and the queue.
 */
let fxSeed = 12345;
export function fxRandom(): number {
  fxSeed = (Math.imul(fxSeed, 1103515245) + 12345) >>> 0;
  return fxSeed / 4294967296;
}

export function speck(
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  colour: string,
  options: { fall?: number; size?: number; drifts?: boolean } = {},
): void {
  if (game.specks.length > 240) return;
  game.specks.push({
    x,
    y,
    vx,
    vy,
    fall: options.fall ?? 0,
    life,
    maxLife: life,
    colour,
    size: options.size ?? 1,
    drifts: options.drifts ?? false,
  });
}

/** A burst of `count` specks flying out from (x, y). */
export function burst(
  x: number,
  y: number,
  count: number,
  colour: string,
  speed: number,
  drifts: boolean,
): void {
  if (reduceMotion) return;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + fxRandom() * 0.6;
    const v = speed * (0.6 + fxRandom() * 0.6);
    speck(x, y, Math.cos(angle) * v, Math.sin(angle) * v, 0.35 + fxRandom() * 0.2, colour, {
      drifts,
    });
  }
}

/** A short buzz on phones that can. */
export function buzz(pattern: number | number[]): void {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
}
