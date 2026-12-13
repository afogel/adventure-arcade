// Shibuya Scramble: one-shot sound effects and the walk-signal chiptune.
import { beep } from '../engine/audio';
import { itemAt } from '../engine/dom';

/** Sound effects, all built from engine beeps. Fanfares wait for the shutter (delay .18 s). */
export const sfx = {
  step(stepNumber: number): void {
    beep(420 + stepNumber * 50, 0.05, 'triangle', 0.06, 120);
  },
  bump(): void {
    beep(160, 0.18, 'sawtooth', 0.08, -80);
    beep(110, 0.2, 'square', 0.05, -40, 0.04);
  },
  shutter(): void {
    beep(2400, 0.02, 'square', 0.06);
    beep(300, 0.05, 'sawtooth', 0.07, -200, 0.03);
    beep(1800, 0.02, 'square', 0.05, 0, 0.11);
  },
  perfect(): void {
    [784, 988, 1175, 1568, 1175, 1568].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'square', 0.06, 0, 0.18 + index * 0.055);
    });
  },
  good(): void {
    [660, 880, 1100].forEach(function (frequency, index) {
      beep(frequency, 0.09, 'square', 0.06, 0, 0.18 + index * 0.07);
    });
  },
  meh(): void {
    beep(300, 0.12, 'square', 0.05, -60, 0.18);
    beep(220, 0.16, 'square', 0.05, -60, 0.3);
  },
  honk(): void {
    beep(330, 0.28, 'sawtooth', 0.08);
    beep(415, 0.28, 'sawtooth', 0.06);
    beep(330, 0.3, 'sawtooth', 0.08, 0, 0.36);
    beep(415, 0.3, 'sawtooth', 0.06, 0, 0.36);
  },
  tick(): void {
    beep(1200, 0.04, 'square', 0.04);
  },
  chime(): void {
    [1568, 2093, 2637].forEach(function (frequency, index) {
      beep(frequency, 0.12, 'triangle', 0.05, 0, index * 0.06);
    });
  },
  caw(): void {
    beep(700, 0.12, 'sawtooth', 0.05, -250, 0.08);
    beep(650, 0.14, 'sawtooth', 0.05, -250, 0.26);
  },
  nope(): void {
    beep(110, 0.08, 'square', 0.05);
  },
  retake(): void {
    beep(1400, 0.07, 'square', 0.05, -900);
    beep(1100, 0.07, 'square', 0.05, -700, 0.08);
  },
  over(): void {
    [523, 659, 784, 1047].forEach(function (frequency, index) {
      beep(frequency, 0.2, 'square', 0.07, 0, index * 0.16);
    });
  },
};
/* ---------- music ---------- */

// The melody walks an A-minor-ish scale; -1 is a rest.
const NOTES = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33];
const TUNE = [
  5, -1, 4, 5, 7, -1, 5, 4, 3, -1, 3, 4, 5, 3, 1, -1, 2, -1, 3, 4, 6, -1, 5, 4, 3, 4, 5, 3, 2, -1,
  0, -1,
];
let beat = 0,
  untilBeat = 0;

/** Back to the start of the tune. */
export function resetMusic(): void {
  beat = 0;
  untilBeat = 0;
}

/** Advances the tune by `deltaSeconds`; it speeds up a little each round. */
export function music(deltaSeconds: number, round: number): void {
  untilBeat -= deltaSeconds;
  if (untilBeat > 0) return;
  untilBeat += Math.max(0.1, 0.19 - 0.012 * round);
  const note = itemAt(TUNE, beat % TUNE.length);
  if (note >= 0) beep(itemAt(NOTES, note), 0.13, 'triangle', 0.045);
  // bass on every 4th beat (A, then E or G), a hi-hat between
  if (beat % 4 === 0) beep(beat % 16 < 8 ? 110 : beat % 32 < 24 ? 82.4 : 98, 0.16, 'square', 0.035);
  if (beat % 4 === 2) beep(3000, 0.015, 'square', 0.012);
  beat++;
}
