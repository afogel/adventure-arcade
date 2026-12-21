/** Onsensei's sound effects, ambient soundscape, and generative Japanese score. */
import { beep } from '../engine/audio';
import { ambience } from '../engine/ambience';
import { music as createMusic } from '../engine/music';
import type { Mood } from '../engine/music-score';
import { SCALDING } from './data';
import type { EventType } from './data';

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
    scoreMusic.bell(62, 0.65);
  },
  perfect(): void {
    for (const [index, frequency] of [740, 880, 1175, 1480, 1760].entries())
      beep(frequency, 0.14, 'triangle', 0.055, 0, index * 0.07);
    scoreMusic.bell(67, 0.75);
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
  melt(): void {
    beep(620, 0.11, 'sine', 0.05, 360);
    beep(980, 0.09, 'triangle', 0.03, 220, 0.06);
  },
  eggReady(): void {
    beep(1319, 0.1, 'triangle', 0.055);
    beep(1568, 0.14, 'triangle', 0.055, 0, 0.09);
    beep(2093, 0.22, 'sine', 0.045, 0, 0.18);
  },
  eggCollect(): void {
    for (const [index, frequency] of [659, 880, 1175, 1319].entries())
      beep(frequency, 0.09, 'triangle', 0.055, 0, index * 0.055);
  },
  couple(): void {
    beep(880, 0.14, 'sine', 0.05);
    beep(1109, 0.16, 'sine', 0.05, 0, 0.08);
    beep(1319, 0.22, 'sine', 0.05, 0, 0.16);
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

/* ---------- generative Japanese score & cross-fading ambience ---------- */
const MOODS = {
  afternoon: { scale: 'yo', root: 50, phrase: 14, koto: 0.65, flute: 0.45, shade: 0.2, seed: 11 },
  dusk: {
    scale: 'ritsu',
    root: 50,
    phrase: 16,
    pad: 0.45,
    koto: 0.55,
    bellEvery: 3,
    shade: 0.35,
    seed: 23,
  },
  night: {
    scale: 'hirajoshi',
    root: 48,
    phrase: 18,
    pad: 0.5,
    flute: 0.5,
    koto: 0.45,
    bellEvery: 2,
    shade: 0.5,
    seed: 37,
  },
  sakura: { scale: 'yo', root: 55, phrase: 10, koto: 0.85, flute: 0.65, shade: 0.1, seed: 53 },
  tense: { scale: 'in', root: 47, phrase: 9, pad: 0.35, koto: 0.8, shade: 0.65, seed: 71 },
  massage: {
    scale: 'ritsu',
    root: 52,
    phrase: 18,
    pad: 0.6,
    flute: 0.55,
    koto: 0.25,
    shade: 0.25,
    seed: 89,
  },
} as const satisfies Record<string, Mood>;

type MoodKey = keyof typeof MOODS;

const scoreMusic = createMusic();
scoreMusic.volume(0.55, 0.2);

const soundAmbience = ambience({
  water: { kind: 'water', pan: 0.15 },
  wind: 'wind',
  leaves: { kind: 'leaves', pan: 0.45 },
  crickets: 'crickets',
  drips: { kind: 'drips', pan: -0.25 },
});
soundAmbience.volume(0.45, 0.2);

let currentMoodKey: MoodKey | null = null;
let currentAmbKey = '';
let soundCheckTimer = 0;

export interface SoundscapeState {
  totonouCount: number;
  endless: boolean;
  sakura: boolean;
  zen: number;
  heat: number;
  eventType: EventType | null;
  massage: boolean;
}

/** Resets soundscape state when starting a new game. */
export function restartMusic(): void {
  currentMoodKey = null;
  currentAmbKey = '';
  soundCheckTimer = 0;
}

/** Updates ambient layers and musical mood when game conditions change. */
export function updateSoundscape(deltaSeconds: number, state: SoundscapeState): void {
  soundCheckTimer -= deltaSeconds;
  if (soundCheckTimer > 0) return;
  soundCheckTimer = 0.5;

  let moodKey: MoodKey;
  if (state.massage) moodKey = 'massage';
  else if (state.zen < 30 || state.heat > SCALDING) moodKey = 'tense';
  else if (state.sakura) moodKey = 'sakura';
  else if (state.endless || state.totonouCount >= 4) moodKey = 'night';
  else if (state.totonouCount >= 2) moodKey = 'dusk';
  else moodKey = 'afternoon';

  if (moodKey !== currentMoodKey) {
    currentMoodKey = moodKey;
    scoreMusic.play(MOODS[moodKey]);
  }

  let water = state.eventType === 'surge' ? 0.65 : 0.35;
  let wind = state.eventType === 'snow' ? 0.55 : 0.1;
  let leaves = state.endless || state.totonouCount >= 4 ? 0.1 : 0.25;
  let crickets =
    state.endless || state.totonouCount >= 4 ? 0.45 : state.totonouCount >= 2 ? 0.25 : 0;
  let drips =
    state.endless || state.totonouCount >= 4 ? 0.25 : state.totonouCount >= 2 ? 0.15 : 0.2;

  if (state.massage) {
    water = 0;
    wind = 0;
    leaves = 0;
    crickets = 0.08;
    drips = 0;
  }

  const ambKey = `${String(water)},${String(wind)},${String(leaves)},${String(crickets)},${String(drips)}`;
  if (ambKey !== currentAmbKey) {
    currentAmbKey = ambKey;
    soundAmbience.set({ water, wind, leaves, crickets, drips }, 2.2);
  }
}

/** Fades out music and ambience on title screen or game over. */
export function stopSoundscape(): void {
  if (currentMoodKey === null && currentAmbKey === '') return;
  currentMoodKey = null;
  currentAmbKey = '';
  soundCheckTimer = 0;
  scoreMusic.stop(2);
  soundAmbience.hush(1.5);
}
