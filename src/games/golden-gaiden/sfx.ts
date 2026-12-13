// golden-gaiden: the sounds, each a few beeps.
import { beep } from '../engine/audio';

export const sfx = {
  tap(): void {
    beep(660, 0.04, 'square', 0.03);
  },
  roll(): void {
    beep(300, 0.05, 'square', 0.04, 200);
  },
  rattle(): void {
    beep(500 + Math.random() * 400, 0.02, 'square', 0.02);
  },
  land(): void {
    beep(220, 0.08, 'triangle', 0.06);
    beep(330, 0.08, 'triangle', 0.06, 0, 0.07);
  },
  step(): void {
    beep(440, 0.04, 'triangle', 0.04, 60);
  },
  thud(): void {
    beep(110, 0.08, 'square', 0.06, -40);
  },
  clink(): void {
    beep(1568, 0.03, 'square', 0.03);
  },
  coin(): void {
    beep(988, 0.06, 'square', 0.04);
    beep(1319, 0.12, 'square', 0.04, 0, 0.06);
  },
  calm(): void {
    beep(523, 0.1, 'sine', 0.05);
    beep(659, 0.16, 'sine', 0.05, 0, 0.1);
  },
  nope(): void {
    beep(180, 0.14, 'square', 0.05, -40);
  },
  trouble(): void {
    beep(160, 0.12, 'sawtooth', 0.06, 40);
    beep(120, 0.2, 'sawtooth', 0.06, -30, 0.12);
  },
  crack(): void {
    beep(90, 0.18, 'sawtooth', 0.06, -30);
  },
  buy(): void {
    [659, 784, 1047].forEach(function (frequency, index) {
      beep(frequency, 0.08, 'triangle', 0.05, 0, index * 0.07);
    });
  },
  win1(): void {
    beep(784, 0.08, 'square', 0.04);
    beep(1047, 0.14, 'square', 0.04, 0, 0.08);
  },
  close(): void {
    beep(392, 0.12, 'triangle', 0.05);
    beep(523, 0.18, 'triangle', 0.05, 0, 0.12);
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (frequency, index) {
      beep(frequency, 0.14, 'square', 0.05, 0, index * 0.09);
    });
  },
  over(): void {
    [784, 659, 587, 440, 392].forEach(function (frequency, index) {
      beep(frequency, 0.28, 'triangle', 0.07, 0, index * 0.2);
    });
  },
};
