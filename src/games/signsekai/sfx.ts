// signsekai: chiptune Osaka arcade sound effects built on engine/audio.ts.

import { beep } from '../engine/audio';
import type { SfxId } from './rules';

export function sfxCash(combo = 1): void {
  const step = Math.min(Math.max(0, combo - 1), 14);
  const base = 660 * Math.pow(1.06, step);
  beep(base, 0.045, 'square', 0.06);
  beep(base * 1.5, 0.075, 'triangle', 0.065, 0, 0.045);
  if (combo >= 4) {
    beep(base * 2, 0.07, 'sine', 0.045, 0, 0.07);
  }
  if (combo >= 6) {
    beep(110, 0.14, 'sawtooth', 0.045, -35);
  }
}

export function sfxUpgrade(): void {
  beep(523, 0.05, 'square', 0.07);
  beep(659, 0.05, 'square', 0.07, 0, 0.05);
  beep(784, 0.08, 'triangle', 0.075, 0, 0.1);
}

export function sfxDeal(): void {
  beep(659, 0.05, 'triangle', 0.07);
  beep(988, 0.09, 'square', 0.065, 0, 0.05);
}

export function sfxCallout(): void {
  beep(440, 0.055, 'square', 0.08, 220);
  beep(740, 0.085, 'square', 0.075, 160, 0.055);
}

export function sfxBilliken(): void {
  const notes = [659, 784, 988, 1318];
  notes.forEach((f, idx) => {
    beep(f, 0.06, 'sine', 0.07, 0, idx * 0.045);
  });
}

export function sfxRivalAd(): void {
  beep(280, 0.08, 'sawtooth', 0.065, -70);
  beep(210, 0.12, 'sawtooth', 0.065, -40, 0.085);
}

export function sfxCounterAd(): void {
  beep(392, 0.05, 'square', 0.075);
  beep(587, 0.05, 'square', 0.075, 0, 0.05);
  beep(1046, 0.11, 'square', 0.08, 0, 0.1);
}

export function sfxViral(combo = 1): void {
  const shift = 1 + Math.min(0.25, Math.max(0, combo - 1) * 0.025);
  const notes = [587, 740, 880, 1175, 1480];
  notes.forEach((f, idx) => {
    beep(f * shift, 0.065, 'triangle', 0.075, 0, idx * 0.045);
  });
}

export function sfxTrap(): void {
  beep(311, 0.07, 'sawtooth', 0.065);
  beep(233, 0.12, 'sawtooth', 0.065, 0, 0.075);
}

export function sfxPrice(): void {
  beep(560, 0.035, 'triangle', 0.055);
}

export function sfxTap(): void {
  beep(480, 0.03, 'triangle', 0.05);
}

export function sfxFeverReady(): void {
  [659, 880, 1175, 1568].forEach((f, idx) => {
    beep(f, 0.07, 'square', 0.06, 0, idx * 0.05);
  });
}

export function sfxFever(): void {
  const notes = [523, 659, 784, 1046, 1318, 1568];
  notes.forEach((f, idx) => {
    beep(f, 0.08, 'square', 0.07, 40, idx * 0.045);
  });
  beep(130, 0.28, 'sawtooth', 0.07, -40);
}

export function sfxHook(): void {
  beep(587, 0.04, 'triangle', 0.06, 260);
  beep(988, 0.06, 'square', 0.055, 0, 0.04);
}

export function sfxShoo(): void {
  beep(260, 0.05, 'square', 0.075, 340);
  beep(680, 0.07, 'sawtooth', 0.065, -180, 0.045);
}

export function sfxSizzle(): void {
  beep(920, 0.035, 'sawtooth', 0.045, 240);
}

export function sfxGoal(): void {
  [587, 740, 880, 1175].forEach((f, idx) => {
    beep(f, 0.08, 'square', 0.065, 0, idx * 0.055);
  });
}

export function sfxComboDrop(): void {
  beep(280, 0.07, 'triangle', 0.05, -120);
}

export function sfxNightClear(): void {
  const notes = [523, 659, 784, 1046, 1318];
  notes.forEach((f, idx) => {
    beep(f, 0.09, 'triangle', 0.08, 0, idx * 0.07);
  });
}

export function sfxGameOver(): void {
  beep(370, 0.11, 'triangle', 0.07);
  beep(311, 0.11, 'triangle', 0.07, 0, 0.12);
  beep(247, 0.22, 'triangle', 0.07, 0, 0.24);
}

export function sfxTwist(): void {
  const notes = [330, 392, 587, 880];
  notes.forEach((f, idx) => {
    beep(f, 0.065, idx === 3 ? 'square' : 'sawtooth', 0.06, idx === 3 ? 60 : 0, idx * 0.055);
  });
}

export function sfxChoice(): void {
  beep(523, 0.055, 'triangle', 0.07);
  beep(784, 0.095, 'square', 0.065, 0, 0.055);
}

export function playGameSfx(id: SfxId, combo = 1): void {
  switch (id) {
    case 'cash':
      sfxCash(combo);
      break;
    case 'upgrade':
      sfxUpgrade();
      break;
    case 'deal':
      sfxDeal();
      break;
    case 'callout':
      sfxCallout();
      break;
    case 'billiken':
      sfxBilliken();
      break;
    case 'rival_ad':
      sfxRivalAd();
      break;
    case 'counter_ad':
      sfxCounterAd();
      break;
    case 'viral':
      sfxViral(combo);
      break;
    case 'trap':
      sfxTrap();
      break;
    case 'price':
      sfxPrice();
      break;
    case 'fever_ready':
      sfxFeverReady();
      break;
    case 'fever':
      sfxFever();
      break;
    case 'hook':
      sfxHook();
      break;
    case 'shoo':
      sfxShoo();
      break;
    case 'sizzle':
      sfxSizzle();
      break;
    case 'goal':
      sfxGoal();
      break;
    case 'combo_drop':
      sfxComboDrop();
      break;
    case 'twist':
      sfxTwist();
      break;
    case 'choice':
      sfxChoice();
      break;
    case 'night_clear':
      sfxNightClear();
      break;
    case 'game_over':
      sfxGameOver();
      break;
  }
}
