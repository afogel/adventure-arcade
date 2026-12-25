// hanoitori: chiptune grill & bamboo sound effects built on the shared arcade audio engine.
import { beep } from '../engine/audio';
import { clamp } from '../engine/draw';
import type { Special } from './rules';

export const sfx = {
  start(): void {
    beep(392, 0.09, 'triangle', 0.05);
    beep(523, 0.14, 'triangle', 0.05, 0, 0.09);
  },
  pick(): void {
    beep(740, 0.035, 'triangle', 0.04, 120);
  },
  drop(): void {
    beep(320, 0.045, 'triangle', 0.05, -70);
    beep(520, 0.03, 'square', 0.025, 0, 0.025);
  },
  nope(): void {
    beep(170, 0.11, 'square', 0.05, -45);
  },
  /** Sizzling clear whose pitch climbs a pentatonic/whole-tone scale with the chain count. */
  clear(chain: number, hanoi = false): void {
    const base = (hanoi ? 587 : 494) * Math.pow(1.122, clamp(chain - 1, 0, 9) * 2);
    beep(base, 0.08, 'square', 0.045);
    beep(base * 1.25, 0.1, 'triangle', 0.045, 0, 0.05);
    if (hanoi) beep(base * 1.5, 0.14, 'square', 0.045, 0, 0.1);
    if (chain >= 3) beep(95, 0.22, 'sawtooth', 0.065, -35);
  },
  made(): void {
    [784, 988, 1319].forEach((freq, i) => {
      beep(freq, 0.07, 'triangle', 0.05, 0, i * 0.045);
    });
  },
  fire(special: Special): void {
    if (special === 'yuzu') {
      beep(125, 0.28, 'sawtooth', 0.075, -55);
      beep(78, 0.32, 'square', 0.055, -28, 0.03);
    } else if (special === 'gold') {
      beep(180, 0.1, 'square', 0.07, -70);
      beep(1047, 0.28, 'triangle', 0.055, 480, 0.05);
    } else if (special === 'fan') {
      beep(240, 0.22, 'sawtooth', 0.055, 620);
      beep(620, 0.14, 'triangle', 0.045, 220, 0.06);
    } else {
      // tare brush horizontal wave
      beep(340, 0.18, 'sawtooth', 0.05, 760);
    }
  },
  crack(): void {
    beep(155, 0.08, 'sawtooth', 0.045, -45);
  },
  flare(): void {
    beep(190, 0.18, 'sawtooth', 0.055, -85);
  },
  deliver(): void {
    [523, 659, 784, 1047].forEach((freq, i) => {
      beep(freq, 0.09, 'square', 0.045, 0, i * 0.06);
    });
  },
  cupFull(): void {
    beep(1319, 0.08, 'square', 0.04);
    beep(1568, 0.16, 'square', 0.04, 0, 0.08);
  },
  kanpai(): void {
    [659, 784, 988, 1319].forEach((freq, i) => {
      beep(freq, 0.1, 'square', 0.05, 0, i * 0.06);
    });
  },
  spare(n: number): void {
    beep(620 + n * 55, 0.05, 'square', 0.04);
  },
  stage(): void {
    [523, 659, 784, 1047].forEach((freq, i) => {
      beep(freq, 0.12, 'square', 0.05, 0, i * 0.09);
    });
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((freq, i) => {
      beep(freq, 0.14, 'square', 0.05, 0, i * 0.09);
    });
  },
  over(): void {
    [784, 659, 587, 440, 392].forEach((freq, i) => {
      beep(freq, 0.26, 'triangle', 0.065, 0, i * 0.19);
    });
  },
};
