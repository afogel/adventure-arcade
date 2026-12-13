// Uniqlost: points, floating words and sparkles.
import { orDefault } from '../engine/draw';
import { MAX_SCORE } from './config';
import { randomBetween, pickOne } from './random';
import { currentHero, game } from './state';
import { reduceMotion } from './page';
import { sfx } from './sfx';

/* Points, with `text` floating up from (x, y) if given. */
export function addScore(
  points: number,
  x?: number,
  y?: number,
  colour?: string,
  text?: string,
): void {
  game.score = Math.min(MAX_SCORE, game.score + points);
  if (text !== undefined && x !== undefined && y !== undefined)
    floatText(x, y, text, colour ?? '#fff6e6');
}
/* Floating text at tile (x, y), rising and fading over `life` seconds. */
export function floatText(x: number, y: number, text: string, colour: string, life?: number): void {
  game.popups.push({ x, y, text, colour, age: 0, life: orDefault(life, 1.1) });
}
/* A burst of `count` particles in random colours from `colours` (fewer with reduced motion). */
export function sparkle(x: number, y: number, count: number, colours?: readonly string[]): void {
  for (let index = 0; index < (reduceMotion ? 4 : count); index++)
    game.particles.push({
      x,
      y,
      velocityX: randomBetween(-3, 3),
      velocityY: randomBetween(-4, -1),
      life: randomBetween(0.4, 0.8),
      age: 0,
      colour: pickOne(colours ?? ['#ffd84a', '#fff6e6', '#ff9ab8', '#8fd14f']),
    });
}
/* Him grumbling (no more than once every 1.6 s). */
export function say(text: string, colour?: string): void {
  if (game.sayCooldownT > 0) return;
  game.sayCooldownT = 1.6;
  const player = currentHero();
  floatText(player.x, player.y - 1.6, text, colour ?? '#ffb7c9', 1.4);
  sfx.nope();
}
