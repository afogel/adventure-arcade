/**
 * Synthesized Web Audio sound effects for Murakeep! routed through engine/audio.beep.
 */
import { beep } from '../engine/audio';
import type { GameEvent } from './rules';

function playOne(ev: GameEvent): void {
  switch (ev) {
    case 'build':
      beep(330, 0.06, 'square', 0.08);
      beep(440, 0.08, 'triangle', 0.09, 0, 0.05);
      break;
    case 'upgrade':
      beep(392, 0.06, 'triangle', 0.09);
      beep(523, 0.07, 'triangle', 0.1, 0, 0.05);
      beep(659, 0.12, 'triangle', 0.11, 0, 0.1);
      break;
    case 'claim':
      beep(294, 0.08, 'triangle', 0.1);
      beep(440, 0.09, 'triangle', 0.11, 0, 0.07);
      beep(587, 0.18, 'triangle', 0.12, 0, 0.14);
      break;
    case 'ship':
      beep(262, 0.07, 'triangle', 0.09);
      beep(392, 0.1, 'sawtooth', 0.06, 0, 0.06);
      beep(523, 0.12, 'triangle', 0.1, 0, 0.12);
      break;
    case 'order':
      beep(494, 0.045, 'triangle', 0.07);
      beep(622, 0.055, 'triangle', 0.07, 0, 0.04);
      break;
    case 'toll':
      beep(880, 0.045, 'sine', 0.07);
      beep(1175, 0.07, 'sine', 0.07, 0, 0.04);
      break;
    case 'firebomb':
      beep(240, 0.14, 'sawtooth', 0.09, -150);
      break;
    case 'sink':
      beep(210, 0.2, 'sawtooth', 0.11, -150);
      break;
    case 'breach':
      beep(220, 0.28, 'sawtooth', 0.14, -150);
      break;
    case 'conch':
      beep(190, 0.28, 'sawtooth', 0.1, 100);
      beep(290, 0.22, 'triangle', 0.11, 0, 0.24);
      break;
    case 'policy':
      beep(360, 0.05, 'triangle', 0.07);
      beep(480, 0.06, 'triangle', 0.07, 0, 0.04);
      break;
    case 'bargain_ok':
      beep(523, 0.06, 'triangle', 0.09);
      beep(659, 0.08, 'triangle', 0.1, 0, 0.06);
      beep(784, 0.14, 'triangle', 0.11, 0, 0.12);
      break;
    case 'bargain_fail':
      beep(310, 0.22, 'sawtooth', 0.1, -165);
      break;
    case 'pact':
      beep(349, 0.08, 'triangle', 0.09);
      beep(523, 0.1, 'triangle', 0.11, 0, 0.07);
      beep(698, 0.2, 'triangle', 0.12, 0, 0.15);
      break;
    case 'victory':
      beep(392, 0.1, 'triangle', 0.11);
      beep(523, 0.1, 'triangle', 0.11, 0, 0.1);
      beep(659, 0.12, 'triangle', 0.12, 0, 0.2);
      beep(784, 0.28, 'triangle', 0.13, 0, 0.32);
      break;
    case 'defeat':
      beep(330, 0.14, 'sawtooth', 0.1);
      beep(262, 0.16, 'sawtooth', 0.1, 0, 0.15);
      beep(196, 0.3, 'sawtooth', 0.11, 0, 0.32);
      break;
  }
}

export function playEvents(events: readonly GameEvent[]): void {
  const seen = new Set<GameEvent>();
  for (const ev of events) {
    if (seen.has(ev)) continue;
    seen.add(ev);
    playOne(ev);
  }
}
