// narumble: the sound effects.
import { beep } from '../engine/audio';

export const sfx = {
  swing(): void {
    beep(300, 0.06, 'triangle', 0.04, -120);
  },
  hit(): void {
    beep(180, 0.08, 'square', 0.07, -80);
    beep(900, 0.04, 'square', 0.03, 0, 0.02);
  },
  guard(): void {
    beep(520, 0.05, 'triangle', 0.05);
  },
  down(): void {
    beep(140, 0.18, 'square', 0.08, -70);
    beep(90, 0.2, 'triangle', 0.06, -30, 0.1);
  },
  jump(): void {
    beep(380, 0.1, 'triangle', 0.04, 260);
  },
  special(): void {
    [523, 784, 1047].forEach((frequency, note) => {
      beep(frequency, 0.07, 'square', 0.05, 0, note * 0.05);
    });
  },
  round(): void {
    beep(440, 0.12, 'square', 0.05);
  },
  fight(): void {
    beep(660, 0.1, 'square', 0.06);
    beep(880, 0.2, 'square', 0.06, 0, 0.1);
  },
  ko(): void {
    [660, 520, 392].forEach((frequency, note) => {
      beep(frequency, 0.16, 'triangle', 0.07, 0, note * 0.12);
    });
  },
  finisher(): void {
    [392, 523, 659, 784, 1047, 1319].forEach((frequency, note) => {
      beep(frequency, 0.1, 'square', 0.05, 0, note * 0.07);
    });
  },
  /** a senbei from Arielle, caught */
  snack(): void {
    beep(880, 0.05, 'triangle', 0.05);
    beep(1175, 0.08, 'triangle', 0.05, 0, 0.06);
  },
  /** Ariel, at a deer */
  woof(): void {
    beep(420, 0.07, 'square', 0.06, -180);
    beep(380, 0.09, 'square', 0.06, -200, 0.11);
  },
  pick(): void {
    beep(660, 0.06, 'square', 0.05);
    beep(990, 0.1, 'square', 0.05, 0, 0.06);
  },
  page(): void {
    beep(660, 0.05, 'triangle', 0.035, 120);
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
