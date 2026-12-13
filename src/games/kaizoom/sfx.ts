// Kaizoom's sounds and its sea shanty.
import { beep } from '../engine/audio';
import { itemAt } from '../engine/dom';

export const sfx = {
  board: (): void => {
    beep(660, 0.06, 'square', 0.05);
    beep(880, 0.08, 'square', 0.05, 0, 0.06);
  },
  refuse: (): void => {
    beep(140, 0.18, 'sawtooth', 0.05);
  },
  split: (): void => {
    beep(440, 0.12, 'triangle', 0.05, -120);
  },
  shuffle: (): void => {
    beep(520, 0.05, 'triangle', 0.05);
    beep(390, 0.05, 'triangle', 0.05, 0, 0.05);
  },
  megaphone: (): void => {
    beep(300, 0.25, 'sawtooth', 0.04, 200);
  },
  bell: (): void => {
    beep(1320, 0.3, 'triangle', 0.05);
    beep(1320, 0.3, 'triangle', 0.05, 0, 0.35);
  },
  horn: (): void => {
    beep(110, 0.9, 'sawtooth', 0.06);
    beep(165, 0.9, 'sawtooth', 0.04);
  },
  gust: (): void => {
    beep(400, 0.3, 'sine', 0.06, 600);
  },
  tick: (left: number): void => {
    beep(left <= 2 ? 1046 : 784, 0.05, 'square', 0.035);
  },
  pass: (): void => {
    beep(660, 0.07, 'square', 0.045);
    beep(990, 0.12, 'square', 0.045, 0, 0.07);
  },
  bonk: (): void => {
    beep(90, 0.25, 'square', 0.07, -40);
  },
  combo: (level: number): void => {
    beep(523 * Math.pow(1.06, Math.min(12, level)), 0.08, 'square', 0.04);
  },
  match: (): void => {
    for (const [i, f] of [784, 988, 1175].entries()) beep(f, 0.12, 'triangle', 0.05, 0, i * 0.08);
  },
  buy: (): void => {
    beep(988, 0.07, 'square', 0.05);
    beep(1319, 0.12, 'square', 0.05, 0, 0.07);
  },
  win: (): void => {
    for (const [i, f] of [523, 659, 784, 1047].entries())
      beep(f, 0.18, 'square', 0.05, 0, i * 0.12);
  },
  finish: (): void => {
    beep(523, 0.2, 'triangle', 0.05);
    beep(392, 0.3, 'triangle', 0.05, 0, 0.2);
  },
};

/** A little sea shanty in D minor, 6/8. */
const NOTES = [293.7, 329.6, 349.2, 392, 440, 466.2, 523.3, 587.3];
const TUNE = [0, -1, 0, 2, 4, 2, 0, -1, 0, 4, 3, 1, 1, -1, 1, 3, 5, 3, 1, -1, 1, 4, 2, 0];
const STEP = 0.19;
let tuneStep = 0;
let tuneWait = 0;

export function music(dt: number): void {
  tuneWait -= dt;
  if (tuneWait > 0) return;
  tuneWait += STEP;
  const note = itemAt(TUNE, tuneStep % TUNE.length);
  if (note >= 0) beep(itemAt(NOTES, note), 0.16, 'triangle', 0.025);
  if (tuneStep % 6 === 0) beep(tuneStep % 24 < 12 ? 73.4 : 87.3, 0.5, 'sine', 0.04);
  tuneStep++;
}
