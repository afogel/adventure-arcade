// Uniqlost: the sound effects.
import { beep } from '../engine/audio';
import { game } from './state';

/** Every sound in the game, by event. Counted down in update(). */
export const sfx = {
  tag(): void {
    if (game.tagSoundCooldownT > 0) return;
    game.tagSoundCooldownT = 0.09;
    game.tagTickHigh = !game.tagTickHigh;
    beep(game.tagTickHigh ? 520 : 400, 0.06, 'triangle', 0.05, game.tagTickHigh ? 160 : -120);
  },
  item(): void {
    [880, 1175, 1568].forEach((frequency, index) => {
      beep(frequency, 0.09, 'square', 0.05, 0, index * 0.07);
    });
  },
  power(): void {
    [392, 523, 659, 784, 1047].forEach((frequency, index) => {
      beep(frequency, 0.08, 'triangle', 0.06, 0, index * 0.05);
    });
  },
  bump(chain: number): void {
    beep(660 + chain * 160, 0.1, 'square', 0.05, 500);
    beep(1500 + chain * 200, 0.12, 'triangle', 0.04, -600, 0.08);
  },
  caught(): void {
    beep(440, 0.15, 'square', 0.06, -200);
    beep(330, 0.25, 'square', 0.06, -150, 0.15);
    beep(220, 0.35, 'triangle', 0.06, -100, 0.38);
  },
  open(): void {
    beep(1568, 0.06, 'square', 0.05);
    beep(2093, 0.18, 'triangle', 0.06, 0, 0.07);
    beep(2637, 0.25, 'sine', 0.04, 0, 0.16);
  },
  clear(): void {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((frequency, index) => {
      beep(frequency, 0.12, 'square', 0.05, 0, index * 0.09);
    });
  },
  nope(): void {
    beep(180, 0.12, 'square', 0.05, -40);
  },
  hide(): void {
    beep(300, 0.08, 'triangle', 0.05, 200);
  },
  warp(): void {
    beep(300, 0.18, 'sine', 0.05, 900);
  },
  bonus(): void {
    beep(1047, 0.08, 'triangle', 0.05);
    beep(1319, 0.1, 'triangle', 0.05, 0, 0.08);
  },
  her(): void {
    [784, 988, 1175, 1568].forEach((frequency, index) => {
      beep(frequency, 0.1, 'triangle', 0.06, 0, index * 0.08);
    });
  },
  // the crowd's hum, quicker and higher while they're scared off
  siren(scared: boolean): void {
    if (game.sirenCooldownT > 0) return;
    game.sirenCooldownT = scared ? 0.22 : 0.42;
    if (scared) {
      beep(240, 0.18, 'triangle', 0.018, 120);
    } else {
      beep(330, 0.36, 'sine', 0.012, 110);
    }
  },
};
