// sakescade: the sounds, each a few beeps.
import { beep } from '../engine/audio';
import { clamp } from '../engine/draw';
import type { Special } from './rules';

export const sfx = {
  start(): void {
    beep(392, 0.1, 'triangle', 0.05);
    beep(523, 0.16, 'triangle', 0.05, 0, 0.1);
  },
  pick(): void {
    beep(880, 0.03, 'square', 0.03);
  },
  swap(): void {
    beep(440, 0.05, 'triangle', 0.04, 80);
  },
  nope(): void {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  /** A clear rings higher the longer the chain. */
  clear(n: number): void {
    const base = 523 * Math.pow(1.122, clamp(n - 1, 0, 9) * 2);
    beep(base, 0.08, 'square', 0.04);
    beep(base * 1.5, 0.12, 'square', 0.04, 0, 0.06);
    // a long chain lands with a thump
    if (n >= 3) beep(90, 0.22, 'sawtooth', 0.07, -40);
  },
  made(): void {
    [784, 988, 1319].forEach((frequency, index) => {
      beep(frequency, 0.07, 'triangle', 0.05, 0, index * 0.05);
    });
  },
  fire(special: Special): void {
    if (special === 'masu') {
      beep(110, 0.3, 'sawtooth', 0.08, -60);
      beep(70, 0.35, 'square', 0.06, -30, 0.03);
    } else if (special === 'mallet') {
      beep(160, 0.1, 'square', 0.08, -80);
      beep(1047, 0.3, 'triangle', 0.05, 500, 0.06);
    } else if (special === 'tokkuri') beep(700, 0.22, 'sine', 0.06, -400);
    else beep(300, 0.18, 'sawtooth', 0.05, 900);
  },
  crack(): void {
    beep(140, 0.08, 'sawtooth', 0.04, -40);
  },
  yeast(): void {
    beep(200, 0.2, 'sawtooth', 0.05, -90);
  },
  deliver(): void {
    [523, 784, 1047].forEach((frequency, index) => {
      beep(frequency, 0.1, 'square', 0.05, 0, index * 0.07);
    });
  },
  shuffle(): void {
    beep(330, 0.06, 'triangle', 0.04);
    beep(294, 0.06, 'triangle', 0.04, 0, 0.06);
    beep(392, 0.1, 'triangle', 0.04, 0, 0.12);
  },
  cupFull(): void {
    beep(1319, 0.08, 'square', 0.04);
    beep(1568, 0.16, 'square', 0.04, 0, 0.08);
  },
  kanpai(): void {
    [659, 784, 988, 1319].forEach((frequency, index) => {
      beep(frequency, 0.1, 'square', 0.05, 0, index * 0.06);
    });
  },
  spare(n: number): void {
    beep(600 + n * 60, 0.05, 'square', 0.04);
  },
  stage(): void {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      beep(frequency, 0.12, 'square', 0.05, 0, index * 0.09);
    });
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((frequency, index) => {
      beep(frequency, 0.14, 'square', 0.05, 0, index * 0.09);
    });
  },
  over(): void {
    [784, 659, 587, 440, 392].forEach((frequency, index) => {
      beep(frequency, 0.28, 'triangle', 0.07, 0, index * 0.2);
    });
  },
};
