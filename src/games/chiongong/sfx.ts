// chiongong: the sounds, each a few beeps.
import { beep } from '../engine/audio';

export const sfx = {
  start(): void {
    beep(392, 0.5, 'sine', 0.05);
    beep(587, 0.6, 'sine', 0.04, 0, 0.25);
  },
  pick(): void {
    beep(523, 0.05, 'triangle', 0.045, 80);
  },
  unpick(): void {
    beep(392, 0.05, 'triangle', 0.04, -80);
  },
  lead(): void {
    beep(523, 0.06, 'square', 0.035);
    beep(784, 0.08, 'square', 0.035, 0, 0.07);
  },
  no(): void {
    beep(150, 0.14, 'sawtooth', 0.04, -30);
  },
  page(): void {
    beep(500, 0.04, 'triangle', 0.03, 200);
  },
  heave(n: number): void {
    // "yoisho!": a grunt on each heave, a little higher each time
    beep(140 + n * 30, 0.16, 'sawtooth', 0.05, -40);
    beep(70, 0.2, 'triangle', 0.05, -20);
  },
  bong(): void {
    // the great bell: a deep hum with slow-dying overtones
    beep(98, 3.2, 'sine', 0.16);
    beep(196, 2.6, 'sine', 0.07);
    beep(247, 2.2, 'sine', 0.035);
    beep(294, 1.8, 'triangle', 0.03);
    beep(523, 0.9, 'sine', 0.02);
  },
  toll(last: boolean): void {
    beep(98, last ? 3 : 1.2, 'sine', 0.1);
    beep(196, last ? 2.4 : 1, 'sine', 0.04);
  },
  thud(ratio: number): void {
    if (ratio >= 0.9) {
      beep(120, 0.25, 'triangle', 0.06, -30);
      return;
    }
    beep(90, 0.3, 'triangle', 0.04, -40);
  },
  laugh(): void {
    // the spirits snicker
    [660, 620, 680, 600].forEach((f, i) => {
      beep(f, 0.07, 'square', 0.025, -60, 0.35 + i * 0.09);
    });
  },
  curse(): void {
    [392, 370, 311, 277, 233, 196].forEach((f, i) => {
      beep(f, 0.35, 'sawtooth', 0.035, -20, i * 0.22);
    });
  },
  over(good: boolean): void {
    const notes = good ? [523, 659, 784, 1047, 784, 1047, 1319] : [392, 349, 311, 262, 233];
    notes.forEach((f, i) => {
      beep(f, 0.18, 'triangle', 0.06, 0, i * 0.12);
    });
  },
};
