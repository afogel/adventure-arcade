// shikattacku: the sound effects.
import { beep } from '../engine/audio';

export const sfx = {
  step(): void {
    beep(220, 0.05, 'triangle', 0.05, -60);
  },
  bow(): void {
    beep(523, 0.1, 'sine', 0.05);
    beep(392, 0.16, 'sine', 0.05, 0, 0.1);
  },
  nope(): void {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  feed(): void {
    beep(660, 0.05, 'triangle', 0.05);
    beep(880, 0.05, 'triangle', 0.05, 0, 0.06);
    beep(1175, 0.08, 'triangle', 0.05, 0, 0.12);
  },
  notice(): void {
    beep(988, 0.04, 'square', 0.03);
  },
  angry(): void {
    beep(140, 0.16, 'sawtooth', 0.05, -30);
  },
  rear(): void {
    beep(300, 0.12, 'sawtooth', 0.06, 300);
  },
  hit(): void {
    beep(110, 0.2, 'square', 0.09, -60);
    beep(70, 0.3, 'sawtooth', 0.07, -30, 0.08);
  },
  stall(): void {
    [784, 988, 1175].forEach((frequency, note) => {
      beep(frequency, 0.1, 'triangle', 0.05, 0, note * 0.08);
    });
  },
  giveup(): void {
    beep(330, 0.1, 'triangle', 0.04, -120);
  },
  /** his camera at the torii: the shutter, as in Shibuya */
  snap(): void {
    beep(1800, 0.03, 'square', 0.05);
    beep(900, 0.05, 'square', 0.04, 0, 0.04);
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((frequency, note) => {
      beep(frequency, 0.14, 'square', 0.05, 0, note * 0.09);
    });
  },
  over(): void {
    [784, 659, 587, 440, 392].forEach((frequency, note) => {
      beep(frequency, 0.28, 'triangle', 0.07, 0, note * 0.2);
    });
  },
};
