// signsekai: chiptune Osaka arcade sound effects built on engine/audio.ts.

import { beep } from '../engine/audio';
import type { SfxId } from './rules';

export function sfxCash(): void {
  beep(880, 0.045, 'square', 0.065);
  beep(1318, 0.075, 'triangle', 0.065, 0, 0.045);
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

export function sfxViral(): void {
  const notes = [587, 740, 880, 1175, 1480];
  notes.forEach((f, idx) => {
    beep(f, 0.065, 'triangle', 0.075, 0, idx * 0.05);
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

export function playGameSfx(id: SfxId): void {
  switch (id) {
    case 'cash':
      sfxCash();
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
      sfxViral();
      break;
    case 'trap':
      sfxTrap();
      break;
    case 'price':
      sfxPrice();
      break;
    case 'night_clear':
      sfxNightClear();
      break;
    case 'game_over':
      sfxGameOver();
      break;
  }
}
