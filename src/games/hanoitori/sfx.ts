// hanoitori: chiptune binchotan sizzle, bamboo snap, tare splash, and counter bell sound effects.
import { beep } from '../engine/audio';
import { clamp } from '../engine/draw';

export const sfx = {
  start(): void {
    beep(392, 0.08, 'triangle', 0.05);
    beep(523, 0.09, 'triangle', 0.05, 0, 0.08);
    beep(659, 0.14, 'triangle', 0.05, 0, 0.16);
  },
  pick(): void {
    beep(720, 0.032, 'triangle', 0.04, 140);
  },
  fire(): void {
    // Crisp grill drop + short coal sizzle
    beep(260, 0.05, 'triangle', 0.05, -60);
    beep(920, 0.07, 'sawtooth', 0.022, -260, 0.02);
  },
  move(): void {
    beep(460, 0.04, 'triangle', 0.04, 80);
  },
  flip(perfect: boolean): void {
    beep(540, 0.045, 'triangle', 0.05, 220);
    if (perfect) beep(880, 0.08, 'square', 0.038, 120, 0.04);
  },
  golden(glazed: boolean): void {
    beep(glazed ? 880 : 740, 0.06, 'triangle', 0.045);
    beep(glazed ? 1319 : 988, 0.1, 'triangle', 0.045, 0, 0.05);
  },
  dip(): void {
    beep(300, 0.06, 'sine', 0.05, -90);
    beep(520, 0.09, 'triangle', 0.045, 180, 0.05);
  },
  serve(streak: number, perfectRhythm: boolean, glazed: boolean): void {
    const base = 523 * Math.pow(1.06, clamp(streak, 0, 10) * 2);
    beep(base, 0.07, 'square', 0.042);
    beep(base * 1.25, 0.09, 'triangle', 0.048, 0, 0.05);
    if (perfectRhythm || glazed) beep(base * 1.5, 0.13, 'square', 0.042, 0, 0.1);
  },
  stick(): void {
    // Wooden clack into ceramic kushi-ire cup
    beep(980, 0.03, 'triangle', 0.035, -340);
  },
  char(): void {
    beep(155, 0.18, 'sawtooth', 0.055, -75);
  },
  toss(): void {
    beep(210, 0.06, 'square', 0.035, -80);
  },
  nope(): void {
    beep(170, 0.09, 'square', 0.045, -40);
  },
  fanReady(): void {
    beep(1175, 0.07, 'square', 0.038);
    beep(1568, 0.14, 'square', 0.038, 0, 0.07);
  },
  fanSurge(): void {
    beep(220, 0.24, 'sawtooth', 0.055, 680);
    beep(520, 0.18, 'triangle', 0.045, 320, 0.08);
  },
  marudori(): void {
    [523, 659, 784, 1047, 1319].forEach((freq, i) => {
      beep(freq, 0.09, 'square', 0.045, 0, i * 0.06);
    });
  },
  wave(): void {
    beep(440, 0.1, 'triangle', 0.05);
    beep(659, 0.16, 'triangle', 0.05, 0, 0.09);
  },
  win(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((freq, i) => {
      beep(freq, 0.13, 'square', 0.048, 0, i * 0.08);
    });
  },
  over(): void {
    [659, 587, 523, 440, 392].forEach((freq, i) => {
      beep(freq, 0.22, 'triangle', 0.058, 0, i * 0.16);
    });
  },
};
