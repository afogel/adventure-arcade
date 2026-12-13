// Sumimasprint: the sound effects.
import { beep } from '../engine/audio';

export const sfx = {
  step(stepIndex: number): void {
    beep(stepIndex % 2 !== 0 ? 300 : 260, 0.03, 'triangle', 0.025);
  },
  bump(): void {
    beep(160, 0.18, 'sawtooth', 0.08, -80);
    beep(110, 0.2, 'square', 0.05, -40, 0.04);
  },
  bow(): void {
    [880, 660].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'triangle', 0.06, 0, index * 0.08);
    });
  },
  pass(mult: number): void {
    beep(700 + mult * 120, 0.05, 'square', 0.04);
  },
  close(mult: number): void {
    beep(900 + mult * 120, 0.05, 'square', 0.05);
    beep(1350 + mult * 120, 0.06, 'square', 0.04, 0, 0.05);
  },
  coin(): void {
    beep(1320, 0.05, 'square', 0.05);
    beep(1760, 0.08, 'square', 0.05, 0, 0.05);
  },
  honk(): void {
    beep(330, 0.25, 'sawtooth', 0.08);
    beep(415, 0.25, 'sawtooth', 0.06);
  },
  wave(): void {
    [784, 988, 1175, 1568].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'square', 0.06, 0, index * 0.06);
    });
  },
  /** The crossing's "walk" chirp, as Japanese signals play it. */
  chirp(): void {
    beep(2200, 0.05, 'sine', 0.03, -400);
    beep(2200, 0.05, 'sine', 0.03, -400, 0.12);
  },
  tick(): void {
    beep(1200, 0.04, 'square', 0.04);
  },
  pickup(): void {
    [988, 1319, 1568].forEach(function (frequency, index) {
      beep(frequency, 0.06, 'square', 0.05, 0, index * 0.05);
    });
  },
  clunk(): void {
    beep(140, 0.08, 'square', 0.07, -40);
    beep(90, 0.1, 'square', 0.06, -20, 0.08);
  },
  atari(): void {
    [1047, 1319, 1568, 2093, 1568, 2093].forEach(function (frequency, index) {
      beep(frequency, 0.07, 'square', 0.05, 0, index * 0.07);
    });
  },
  whistle(): void {
    beep(2600, 0.12, 'sine', 0.06, 200);
    beep(2600, 0.3, 'sine', 0.06, -150, 0.16);
  },
  /** A little hora for the candles. */
  candles(): void {
    [587, 659, 698, 880, 698, 659, 587, 880].forEach(function (frequency, index) {
      beep(frequency, 0.11, 'triangle', 0.06, 0, index * 0.13);
    });
  },
  shrug(): void {
    beep(392, 0.12, 'triangle', 0.05, -60);
    beep(330, 0.16, 'triangle', 0.05, -60, 0.14);
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047].forEach(function (frequency, index) {
      beep(frequency, 0.14, 'square', 0.07, 0, index * 0.12);
    });
  },
  lose(): void {
    [392, 330, 262, 196].forEach(function (frequency, index) {
      beep(frequency, 0.2, 'square', 0.06, 0, index * 0.18);
    });
  },
};
