// Uzumaze!: chiptune ocean, buoy bell, bubble and whirlpool SFX built on engine/audio.ts.
import { beep } from '../engine/audio';

export function sfxSelect(): void {
  beep(520, 0.05, 'triangle', 0.06, 120);
}

export function sfxAim(): void {
  beep(420, 0.04, 'sine', 0.05, 70);
}

export function sfxLaunch(): void {
  beep(300, 0.09, 'triangle', 0.08, 220);
  beep(450, 0.07, 'sine', 0.05, 160, 0.04);
}

export function sfxStep(): void {
  beep(240, 0.03, 'sine', 0.025, 30);
}

export function sfxTurn(): void {
  beep(560, 0.05, 'triangle', 0.045, 90);
}

export function sfxFlip(): void {
  beep(640, 0.05, 'square', 0.035, -180);
  beep(480, 0.05, 'square', 0.03, 180, 0.04);
}

export function sfxBell(): void {
  beep(880, 0.14, 'triangle', 0.075, -20);
  beep(1320, 0.18, 'sine', 0.055, -30, 0.03);
}

export function sfxAnchor(): void {
  beep(320, 0.08, 'triangle', 0.06, -90);
  beep(220, 0.12, 'sine', 0.05, -40, 0.05);
}

export function sfxBump(): void {
  beep(260, 0.07, 'square', 0.05, 220);
  beep(520, 0.09, 'triangle', 0.06, 160, 0.04);
}

export function sfxPhoto(): void {
  beep(1180, 0.05, 'square', 0.045, -400);
  beep(980, 0.1, 'triangle', 0.055, 260, 0.05);
  beep(1480, 0.14, 'sine', 0.05, 0, 0.1);
}

export function sfxSafe(streak: number): void {
  const boost = Math.min(4, streak) * 40;
  beep(523 + boost, 0.08, 'triangle', 0.07);
  beep(659 + boost, 0.09, 'triangle', 0.07, 0, 0.06);
  beep(784 + boost, 0.14, 'sine', 0.07, 0, 0.12);
}

export function sfxWhirlpool(): void {
  beep(440, 0.16, 'sawtooth', 0.06, -240);
  beep(280, 0.22, 'triangle', 0.07, -180, 0.12);
  beep(140, 0.26, 'sawtooth', 0.05, -80, 0.24);
}

export function sfxTideShift(): void {
  beep(196, 0.2, 'triangle', 0.09, -40);
  beep(294, 0.22, 'sine', 0.06, 120, 0.06);
  beep(392, 0.26, 'triangle', 0.06, 180, 0.12);
}

export function sfxStageClear(): void {
  beep(523, 0.09, 'triangle', 0.075);
  beep(659, 0.09, 'triangle', 0.075, 0, 0.08);
  beep(784, 0.09, 'triangle', 0.075, 0, 0.16);
  beep(1047, 0.26, 'sine', 0.08, 0, 0.24);
}

export function sfxGameOver(): void {
  beep(392, 0.14, 'triangle', 0.07);
  beep(330, 0.14, 'triangle', 0.07, 0, 0.13);
  beep(262, 0.28, 'sawtooth', 0.05, -40, 0.26);
}
