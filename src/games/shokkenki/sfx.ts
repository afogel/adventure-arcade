/**
 * Shokkenki! synthesized arcade & ramen vending machine sound effects.
 * Mechanical button clacks, coin drops, reel ticks, Tama-chan bell & orb tosses,
 * rising cascade chimes, pot-pop sirens, and jackpot fanfare.
 */
import { beep } from '../engine/audio';
import { clamp } from '../engine/draw';

export const sfx = {
  start(): void {
    beep(392, 0.08, 'triangle', 0.05);
    beep(523, 0.09, 'triangle', 0.05, 0, 0.08);
    beep(659, 0.14, 'square', 0.04, 0, 0.17);
  },

  /** Crisp shokkenki plastic button clack when holding or tapping a reel. */
  clack(held: boolean): void {
    beep(held ? 920 : 480, 0.035, 'square', 0.045);
    beep(held ? 1240 : 320, 0.03, 'triangle', 0.035, 0, 0.025);
  },

  /** Coin insertion + big red plunger push. */
  spin(): void {
    beep(1318, 0.045, 'sine', 0.045);
    beep(1760, 0.06, 'sine', 0.04, 0, 0.04);
    beep(210, 0.09, 'sawtooth', 0.05, 160, 0.06);
  },

  /** Mechanical reel stop thunk, subtly higher for each column 0..4. */
  reelStop(col: number, teaser: boolean): void {
    const f = 180 + col * 28;
    beep(f, 0.05, 'triangle', 0.055, -35);
    if (teaser) {
      beep(880 + col * 110, 0.11, 'sine', 0.05, 120, 0.02);
    }
  },

  /** Suspense heartbeat tick during slow-roll anticipation on a hot reel. */
  teaseTick(step: number): void {
    const f = 540 + clamp(step, 0, 8) * 55;
    beep(f, 0.04, 'square', 0.035);
  },

  /** Winning cascade chime — climbs pentatonic scale with each chain step. */
  win(chain: number): void {
    const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568];
    const base = scale[clamp(chain - 1, 0, scale.length - 1)] ?? 523;
    beep(base, 0.08, 'square', 0.045);
    beep(base * 1.25, 0.11, 'triangle', 0.05, 0, 0.055);
    beep(base * 1.5, 0.14, 'sine', 0.045, 0, 0.11);
    if (chain >= 3) {
      beep(110, 0.2, 'sawtooth', 0.06, -40, 0.02);
    }
  },

  /** Thermal paper ticket spitting out of the vending machine slot. */
  ticketPrint(): void {
    beep(660, 0.03, 'square', 0.03);
    beep(880, 0.03, 'square', 0.03, 0, 0.035);
    beep(1100, 0.04, 'square', 0.03, 0, 0.07);
  },

  /** Bonus gem / dashi orb / coin zipping up into one of the 3 top pots. */
  potFeed(potIndex: number): void {
    const base = 520 + potIndex * 140;
    beep(base, 0.09, 'sine', 0.045, 360);
    beep(base * 1.5, 0.08, 'triangle', 0.04, 180, 0.07);
  },

  /** Metamorphic pot POP! ("LUCK HAS ARRIVED!" — dramatic pachislot fanfare). */
  potPop(potCount: number): void {
    const notes =
      potCount >= 3
        ? [523, 659, 784, 1047, 1319, 1568]
        : potCount === 2
          ? [440, 554, 659, 880, 1109]
          : [440, 587, 784, 1047];
    notes.forEach((n, i) => {
      beep(n, 0.13, 'square', 0.05, 40, i * 0.065);
      beep(n * 0.5, 0.14, 'triangle', 0.05, 0, i * 0.065);
    });
  },

  /** Lucky cat bell jingle + golden Dashi Orb toss across the cabinet. */
  orbThrow(): void {
    beep(1480, 0.07, 'sine', 0.045, 220);
    beep(480, 0.12, 'triangle', 0.05, 460, 0.05);
  },

  /** Dashi Orb landing / transforming a cell or cracking a Sold-Out shutter. */
  orbHit(): void {
    beep(160, 0.12, 'sawtooth', 0.065, -70);
    beep(1047, 0.12, 'sine', 0.05, 220, 0.02);
  },

  /** Locking a prize coin/ticket during Broth Link Hold-and-Spin. */
  lockPrize(count: number): void {
    const f = 587 * Math.pow(1.06, clamp(count, 0, 16));
    beep(f, 0.09, 'square', 0.045);
    beep(f * 1.5, 0.12, 'triangle', 0.045, 0, 0.05);
  },

  /** Breaking a Sold-Out shutter or Frosted button. */
  crack(): void {
    beep(180, 0.08, 'sawtooth', 0.05, -60);
    beep(740, 0.06, 'square', 0.03, 120, 0.03);
  },

  /** Steam fog creeping onto a cell on a dry pull. */
  steam(): void {
    beep(240, 0.14, 'triangle', 0.035, -80);
  },

  /** Order checklist item completed! */
  orderTick(): void {
    beep(784, 0.08, 'square', 0.045);
    beep(1047, 0.12, 'square', 0.05, 0, 0.07);
    beep(1319, 0.16, 'triangle', 0.05, 0, 0.14);
  },

  /** Jackpot celebration! */
  jackpot(): void {
    const fanfare = [523, 659, 784, 1047, 784, 1047, 1319, 1568];
    fanfare.forEach((n, i) => {
      beep(n, 0.14, 'square', 0.05, 0, i * 0.075);
      beep(n * 0.5, 0.14, 'triangle', 0.04, 0, i * 0.075);
    });
  },

  /** Spare-pull victory lap kaedama firework. */
  spare(n: number): void {
    beep(620 + clamp(n, 0, 12) * 55, 0.06, 'square', 0.045);
  },

  /** Stage clear fanfare. */
  stageClear(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      beep(f, 0.12, 'square', 0.05, 0, i * 0.085);
    });
  },

  /** All 6 ramen shops cleared! */
  grandWin(): void {
    [523, 659, 784, 1047, 880, 1047, 1319, 1568].forEach((f, i) => {
      beep(f, 0.15, 'square', 0.05, 0, i * 0.09);
    });
  },

  /** Shop closed / out of pulls. */
  over(): void {
    [587, 523, 440, 392, 330].forEach((f, i) => {
      beep(f, 0.24, 'triangle', 0.06, -15, i * 0.17);
    });
  },

  nope(): void {
    beep(170, 0.1, 'square', 0.045, -40);
  },
};
