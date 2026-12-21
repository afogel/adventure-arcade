/**
 * Synthesized Web Audio sound effects for Aizomatch! (Bando Shoten indigo workshop).
 * All sounds route through engine/audio.ts beep() so muteButton controls them.
 */
import { beep } from '../engine/audio';

export function sfxFold(): void {
  beep(280, 0.06, 'triangle', 0.07);
  beep(420, 0.06, 'triangle', 0.05, 0.045);
}

export function sfxTube(on: boolean): void {
  beep(on ? 540 : 360, 0.07, 'square', 0.045);
  beep(on ? 720 : 260, 0.06, 'triangle', 0.05, 0.035);
}

export function sfxRibbon(on: boolean): void {
  beep(on ? 440 : 330, 0.09, 'sine', 0.07);
  beep(on ? 554 : 293, 0.1, 'triangle', 0.05, 0.04);
}

export function sfxBand(on: boolean): void {
  beep(on ? 620 : 410, 0.045, 'sawtooth', 0.035);
  beep(on ? 880 : 300, 0.065, 'triangle', 0.045, 0.03);
}

export function sfxString(on: boolean): void {
  beep(on ? 740 : 490, 0.04, 'triangle', 0.05);
  beep(on ? 660 : 430, 0.04, 'triangle', 0.045, 0.04);
  beep(on ? 784 : 380, 0.05, 'triangle', 0.04, 0.08);
}

export function sfxDipPick(): void {
  beep(350, 0.08, 'sine', 0.07);
  beep(523, 0.1, 'sine', 0.055, 0.05);
}

export function sfxPlunge(): void {
  beep(190, 0.16, 'sine', 0.09);
  beep(140, 0.22, 'triangle', 0.08, 0.08);
  beep(290, 0.09, 'sine', 0.04, 0.16);
}

export function sfxOxidize(): void {
  beep(392, 0.14, 'sine', 0.05);
  beep(494, 0.16, 'sine', 0.05, 0.08);
  beep(587, 0.2, 'sine', 0.05, 0.16);
}

export function sfxSwatchPin(): void {
  beep(523, 0.06, 'triangle', 0.06);
  beep(784, 0.09, 'sine', 0.06, 0.06);
}

export function sfxPerfect(): void {
  beep(523, 0.09, 'triangle', 0.075);
  beep(659, 0.09, 'triangle', 0.075, 0.08);
  beep(784, 0.11, 'triangle', 0.075, 0.16);
  beep(1047, 0.24, 'sine', 0.08, 0.25);
}

export function sfxGood(): void {
  beep(440, 0.09, 'triangle', 0.065);
  beep(554, 0.1, 'triangle', 0.065, 0.08);
  beep(659, 0.18, 'sine', 0.07, 0.16);
}

export function sfxMiss(): void {
  beep(262, 0.13, 'sawtooth', 0.05);
  beep(220, 0.16, 'sawtooth', 0.045, 0.11);
  beep(175, 0.22, 'triangle', 0.05, 0.22);
}

export function sfxClear(): void {
  beep(523, 0.1, 'triangle', 0.07);
  beep(659, 0.1, 'triangle', 0.07, 0.09);
  beep(784, 0.12, 'triangle', 0.07, 0.18);
  beep(988, 0.12, 'triangle', 0.07, 0.28);
  beep(1047, 0.34, 'sine', 0.08, 0.39);
}
