// Kabanzai!: musical feedback and Candy-Crush-inspired ascending chimes, fever, cascades & boosts.
import { beep } from '../engine/audio';

const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568] as const;

function noteAt(index: number): number {
  const idx = Math.max(0, Math.min(SCALE.length - 1, index));
  return SCALE[idx] ?? 523;
}

export const sfx = {
  arrive(): void {
    beep(784, 0.12, 'sine', 0.05);
    beep(1047, 0.2, 'sine', 0.05, 0, 0.13);
  },
  go(): void {
    beep(523, 0.06, 'square', 0.04);
    beep(784, 0.1, 'square', 0.04, 0, 0.07);
  },
  put(streak = 1, fever = false): void {
    const f = noteAt(streak - 1);
    beep(220, 0.055, 'triangle', 0.065, -90);
    beep(f, 0.09, 'sine', 0.045, 0, 0.02);
    if (fever) beep(f * 1.5, 0.08, 'triangle', 0.025, 0, 0.04);
  },
  good(streak = 1, fever = false): void {
    const root = Math.max(0, Math.min(SCALE.length - 3, streak - 1));
    beep(220, 0.05, 'triangle', 0.06, -90);
    [noteAt(root), noteAt(root + 1), noteAt(root + 2)].forEach((f, i) => {
      beep(f, 0.09, fever ? 'square' : 'triangle', fever ? 0.038 : 0.048, 0, 0.04 + i * 0.055);
    });
  },
  star(count: 1 | 2 | 3): void {
    const base = count === 3 ? 4 : count === 2 ? 2 : 0;
    [noteAt(base), noteAt(base + 2), noteAt(base + 4)].forEach((f, i) => {
      beep(f, 0.14, 'triangle', 0.055, 0, i * 0.07);
    });
    if (count === 3) beep(noteAt(8) * 1.25, 0.22, 'sine', 0.05, 0, 0.21);
  },
  fever(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      beep(f, 0.11, 'square', 0.04, 0, i * 0.055);
      beep(f * 2, 0.09, 'sine', 0.025, 0, i * 0.055 + 0.02);
    });
  },
  cascade(depth = 1): void {
    const shift = Math.min(3, Math.max(0, depth - 1));
    [0, 2, 4, 5].forEach((step, i) => {
      beep(noteAt(step + shift), 0.1, 'triangle', 0.05, 0, i * 0.05);
    });
  },
  squish(): void {
    beep(620, 0.18, 'sawtooth', 0.04, -460);
    beep(280, 0.11, 'triangle', 0.05, 320, 0.14);
  },
  wrap(): void {
    [740, 920, 1140].forEach((f, i) => {
      beep(f, 0.05, 'sine', 0.05, 180, i * 0.055);
    });
  },
  pouch(): void {
    beep(980, 0.06, 'triangle', 0.045, 240);
    beep(1320, 0.12, 'sine', 0.05, 0, 0.06);
  },
  crush(): void {
    [523, 784, 1047, 1319, 1568].forEach((f, i) => {
      beep(f, 0.13, 'triangle', 0.05, 60, i * 0.06);
    });
  },
  bad(): void {
    beep(160, 0.2, 'sawtooth', 0.05, -60);
    beep(120, 0.2, 'sawtooth', 0.04, -40, 0.1);
  },
  no(): void {
    beep(140, 0.12, 'square', 0.04, -20);
  },
  turn(): void {
    beep(660, 0.04, 'triangle', 0.04, 160);
  },
  later(): void {
    beep(500, 0.05, 'triangle', 0.035, -180);
  },
  tick(): void {
    beep(1175, 0.03, 'square', 0.03);
  },
  zip(): void {
    beep(200, 0.7, 'sawtooth', 0.04, 900);
    beep(1319, 0.1, 'square', 0.04, 0, 0.75);
  },
  tally(perfect: boolean): void {
    const notes = perfect ? [523, 659, 784, 1047, 1319] : [523, 659, 784];
    notes.forEach((f, i) => {
      beep(f, 0.12, 'square', 0.045, 0, i * 0.09);
    });
  },
  over(good: boolean): void {
    const notes = good ? [523, 659, 784, 1047, 784, 1047, 1319] : [784, 659, 587, 440, 392];
    notes.forEach((f, i) => {
      beep(f, 0.18, 'triangle', 0.06, 0, i * 0.12);
    });
  },
};
