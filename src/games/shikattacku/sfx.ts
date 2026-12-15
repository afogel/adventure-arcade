// shikattacku: the sound effects.
import { beep } from '../engine/audio';

export const sfx = {
  step(): void {
    beep(220, 0.05, 'triangle', 0.05, -60);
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
  /** a pretend bark at the deer: "woof!" */
  shoo(): void {
    beep(420, 0.07, 'square', 0.06, -180);
    beep(380, 0.09, 'square', 0.06, -200, 0.11);
  },
  /** two senbei arcing into the park */
  toss(): void {
    beep(500, 0.16, 'triangle', 0.05, 700);
    beep(600, 0.14, 'triangle', 0.04, 600, 0.08);
  },
  /** a handful dropped at your feet */
  scatter(): void {
    [900, 760, 1040, 820, 980].forEach((frequency, note) => {
      beep(frequency, 0.03, 'square', 0.035, -200, note * 0.04);
    });
  },
  /** the marathon runners shoulder you back */
  bump(): void {
    beep(160, 0.12, 'square', 0.07, -60);
    [1200, 1500].forEach((frequency, note) => {
      beep(frequency, 0.05, 'sine', 0.03, 0, 0.12 + note * 0.07);
    });
  },
  /** a deer chewing on your clothes */
  munch(): void {
    [180, 150, 200].forEach((frequency, note) => {
      beep(frequency, 0.05, 'sawtooth', 0.05, -80, note * 0.09);
    });
  },
  /** a page of a cutscene turns */
  page(): void {
    beep(660, 0.05, 'triangle', 0.035, 120);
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
