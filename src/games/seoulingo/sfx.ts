// seoulingo: chiptune Seoul adventure sound effects built on engine/audio.ts.

import { beep } from '../engine/audio';

export function sfxTap(): void {
  beep(540, 0.035, 'triangle', 0.06);
}

export function sfxPop(): void {
  beep(360, 0.035, 'triangle', 0.05);
}

export function sfxSwap(): void {
  beep(440, 0.04, 'sine', 0.06);
  beep(660, 0.045, 'sine', 0.06, 0.04);
}

export function sfxPour(): void {
  beep(340, 0.05, 'sine', 0.06);
  beep(500, 0.06, 'triangle', 0.05, 0.05);
  beep(700, 0.07, 'sine', 0.05, 0.1);
}

export function sfxGuardCrack(): void {
  beep(320, 0.05, 'square', 0.08);
  beep(560, 0.06, 'square', 0.08, 0.05);
  beep(840, 0.09, 'triangle', 0.07, 0.1);
}

export function sfxChuckle(): void {
  beep(440, 0.05, 'triangle', 0.07);
  beep(554, 0.05, 'triangle', 0.07, 0.055);
  beep(659, 0.07, 'triangle', 0.07, 0.11);
}

export function sfxDaebak(): void {
  const notes = [523, 659, 784, 1046];
  notes.forEach((f, idx) => {
    beep(f, 0.08, 'square', 0.075, idx * 0.065);
  });
}

export function sfxOrderFlip(): void {
  beep(330, 0.07, 'sawtooth', 0.06);
  beep(247, 0.11, 'sawtooth', 0.06, 0.075);
}

export function sfxStern(): void {
  beep(196, 0.09, 'square', 0.07);
  beep(155, 0.14, 'square', 0.07, 0.085);
}

export function sfxHydrateSparkle(): void {
  beep(740, 0.05, 'sine', 0.06);
  beep(988, 0.06, 'sine', 0.06, 0.055);
  beep(1318, 0.09, 'sine', 0.06, 0.11);
}

export function sfxDiscover(): void {
  beep(659, 0.05, 'triangle', 0.07);
  beep(880, 0.09, 'triangle', 0.07, 0.06);
}

export function sfxBarClear(): void {
  const notes = [523, 659, 784, 1046, 1318];
  notes.forEach((f, idx) => {
    beep(f, 0.09, 'triangle', 0.08, idx * 0.075);
  });
}

export function sfxDecode(): void {
  beep(880, 0.045, 'sine', 0.06);
  beep(1174, 0.07, 'sine', 0.055, 0.045);
}

export function sfxBatchim(): void {
  beep(587, 0.045, 'triangle', 0.07);
  beep(880, 0.06, 'triangle', 0.07, 0.045);
  beep(1174, 0.08, 'sine', 0.065, 0.09);
}

export function sfxGameOver(): void {
  beep(392, 0.11, 'triangle', 0.07);
  beep(330, 0.11, 'triangle', 0.07, 0.12);
  beep(262, 0.2, 'triangle', 0.07, 0.24);
}
