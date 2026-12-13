/** Onsensei's sound effects and background tune. */
import { beep } from '../engine/audio';

export const sfx = {
  step(): void {
    beep(520, 0.03, 'triangle', 0.03, 80);
  },
  splash(): void {
    beep(900, 0.12, 'triangle', 0.05, -600);
    beep(1400, 0.08, 'sine', 0.03, -900, 0.04);
  },
  out(): void {
    beep(500, 0.08, 'triangle', 0.04, 400);
  },
  towel(): void {
    beep(1320, 0.06, 'sine', 0.05);
    beep(1760, 0.1, 'sine', 0.05, 0, 0.07);
  },
  sake(): void {
    for (const [index, frequency] of [1047, 1319, 1568].entries())
      beep(frequency, 0.09, 'triangle', 0.06, 0, index * 0.06);
  },
  pip(): void {
    beep(880, 0.07, 'square', 0.04);
    beep(1175, 0.09, 'square', 0.04, 0, 0.07);
  },
  toto(): void {
    for (const [index, frequency] of [587, 740, 880, 1175, 880, 1175, 1480].entries())
      beep(frequency, 0.12, 'square', 0.05, 0, index * 0.08);
  },
  warn(): void {
    beep(330, 0.08, 'square', 0.035, -60);
  },
  nope(): void {
    beep(140, 0.1, 'square', 0.05, -30);
  },
  news(): void {
    beep(988, 0.08, 'triangle', 0.05);
    beep(740, 0.12, 'triangle', 0.05, 0, 0.1);
  },
  drop(): void {
    beep(392, 0.15, 'triangle', 0.05, -120);
    beep(294, 0.2, 'triangle', 0.05, -80, 0.12);
  },
  monkey(): void {
    beep(1500, 0.06, 'square', 0.04, 500);
    beep(1700, 0.07, 'square', 0.04, 500, 0.09);
  },
  shoo(): void {
    beep(700, 0.12, 'triangle', 0.06, -450);
    beep(1200, 0.06, 'square', 0.03, 300, 0.05);
  },
  bell(): void {
    beep(1568, 0.3, 'sine', 0.05);
    beep(2093, 0.35, 'sine', 0.03, 0, 0.12);
  },
  slip(): void {
    beep(420, 0.18, 'sawtooth', 0.03, -260);
  },
  chime(): void {
    for (const [index, frequency] of [880, 988, 1175, 1319, 1568].entries())
      beep(frequency, 0.16, 'sine', 0.04, 0, index * 0.07);
  },
  over(): void {
    for (const [index, frequency] of [784, 659, 587, 440, 392].entries())
      beep(frequency, 0.28, 'triangle', 0.07, 0, index * 0.2);
  },
  sizzle(): void {
    for (let index = 0; index < 8; index++)
      beep(1500 + (index % 3) * 260, 0.06, 'sawtooth', 0.018, -700, index * 0.11);
  },
  poof(): void {
    beep(180, 0.16, 'triangle', 0.08, 520);
    beep(1250, 0.1, 'sine', 0.04, -700, 0.04);
    sfx.ding(0.32);
  },
  // the steamer's timer
  ding(delay = 0): void {
    beep(1568, 0.45, 'sine', 0.05, 0, delay);
    beep(2093, 0.5, 'sine', 0.03, 0, delay + 0.04);
  },
  unpoof(): void {
    beep(520, 0.08, 'triangle', 0.06, -300);
    beep(660, 0.12, 'square', 0.03, 400, 0.06);
  },
};
/* a calm koto-ish loop on the D major pentatonic */
const PENTATONIC = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880];
const TUNE = [
  5, -1, 4, 3, -1, -1, 4, -1, 5, 7, -1, 5, 4, -1, 3, -1, 2, -1, 3, 4, -1, -1, 3, -1, 2, 1, -1, 0,
  -1, -1, -1, -1,
];
const TUNE_STEP = 0.3; // seconds per note; -1 in TUNE is a rest
let tuneStep = 0;
let tuneTime = 0;
/** Starts the tune again from its first note. */
export function restartMusic(): void {
  tuneStep = 0;
  tuneTime = 0;
}
export function music(deltaSeconds: number): void {
  tuneTime -= deltaSeconds;
  if (tuneTime > 0) return;
  tuneTime += TUNE_STEP;
  const note = TUNE[tuneStep % TUNE.length] ?? -1;
  const pitch = note >= 0 ? PENTATONIC[note] : undefined;
  if (pitch !== undefined) {
    beep(pitch, 0.5, 'triangle', 0.035);
    beep(pitch * 2, 0.18, 'sine', 0.008);
  }
  // a soft bass on beats 1 and 3 of each bar, alternating chords every two bars
  if (tuneStep % 8 === 0) beep(tuneStep % 32 < 16 ? 73.4 : 110, 0.9, 'sine', 0.05);
  if (tuneStep % 8 === 4) beep(tuneStep % 32 < 16 ? 110 : 98, 0.6, 'sine', 0.03);
  tuneStep++;
}
