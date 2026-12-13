// Kappaslashi's effects: floating words, bursts and sparkles.
import { clamp, lerp } from '../engine/draw';
import type { Material } from './data';
import type { Pt } from './geometry';
import { OBJ_X, OBJ_Y, WORLD_H, WORLD_W } from './world';
import { reduceMotion } from './screen';
import { game } from './state';

export function pop(text: string, x: number, y: number, colour: string, life = 1): void {
  game.pops.push({
    text,
    x: clamp(x, 40, WORLD_W - 40),
    y: clamp(y, 60, WORLD_H - 30),
    colour: colour,
    timeLeft: life,
    life,
  });
}

export function burst(start: Pt, end: Pt, mat: Material): void {
  if (reduceMotion) return;
  for (let index = 0; index < 16; index++) {
    const along = Math.random();
    game.crumbs.push({
      x: lerp(start.x, end.x, along),
      y: lerp(start.y, end.y, along),
      speedX: (Math.random() - 0.5) * 90,
      speedY: -30 - Math.random() * 70,
      timeLeft: 0.45 + Math.random() * 0.35,
      colour: mat === 'daikon' ? '#e9f6ff' : '#ffffff',
      size: mat === 'daikon' ? 1.5 : 2 + Math.random() * 1.5,
    });
  }
}

export function sparkle(): void {
  if (reduceMotion) return;
  for (let index = 0; index < 18; index++) {
    const angle = (index / 18) * Math.PI * 2;
    game.crumbs.push({
      x: OBJ_X + Math.cos(angle) * 30,
      y: OBJ_Y + Math.sin(angle) * 20,
      speedX: Math.cos(angle) * 120,
      speedY: Math.sin(angle) * 90 - 40,
      timeLeft: 0.6,
      colour: index % 2 === 0 ? '#ffd257' : '#ffffff',
      size: 2,
    });
  }
}
