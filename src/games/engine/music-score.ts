/**
 * The notes of the engine's wandering music (music.ts plays them): an original score that
 * writes itself, phrase after phrase, in the scales of Japanese music.
 *
 * It is the kind of music a quiet, lonely place wants: a low drone that hardly moves, a breathy
 * flute that says a few notes and stops, a plucked string answering it, a temple bell now and
 * then, and a great deal of nothing in between (the silence is the point: in Japanese music it
 * has a name, ma). Each mood has a short tune of its own, made from its seed, that comes back
 * changed a little each time, so a place is known by its music without it ever looping.
 *
 * Everything here is arithmetic on numbers, the same on every machine for the same seed, so it
 * can be tested without a speaker.
 */

/** The five notes of each scale, as semitones above its root. */
export const SCALES = {
  /** The dark scale of the koto and shamisen: the in scale (miyako-bushi). */
  in: [0, 1, 5, 7, 8],
  /** Hirajoshi, the koto's usual tuning: minor, with a wide leap in it. */
  hirajoshi: [0, 2, 3, 7, 8],
  /** The yo scale of folk songs and festivals: open, with no half steps. */
  yo: [0, 2, 5, 7, 9],
  /** Iwato: the strangest of them, for places that are not quite of this world. */
  iwato: [0, 1, 5, 6, 10],
  /** Ritsu, the scale of court music: calm and a little grand. */
  ritsu: [0, 2, 5, 7, 10],
} as const satisfies Record<string, readonly number[]>;

export type ScaleName = keyof typeof SCALES;

/** The instruments. */
export type Voice = 'pad' | 'flute' | 'koto' | 'bell';

/** What a place's music is like. */
export interface Mood {
  scale: ScaleName;
  /** The note the scale is built on, as a MIDI number (50 is the D below middle C). */
  root: number;
  /** Seconds each phrase lasts. A phrase is one breath of the music. Default 18. */
  phrase?: number;
  /** How much each instrument has to say, 0 (silent) to 1 (in every phrase). */
  pad?: number;
  flute?: number;
  koto?: number;
  /** A bell every this many phrases (0 = never). */
  bellEvery?: number;
  /** 0 = bright and open, 1 = dark and close: how much of the sound's shine is taken off. */
  shade?: number;
  /** Makes this mood's tune its own: two moods alike but for the seed play different tunes. */
  seed?: number;
}

/** One note to play. */
export interface Note {
  voice: Voice;
  /** MIDI number. */
  midi: number;
  /** Seconds after the phrase begins. */
  at: number;
  /** Seconds it sounds for (a plucked note rings on by itself: this is its length before it is damped). */
  length: number;
  /** How loud, 0..1. */
  level: number;
  /** A slide into the note from this many semitones away (the flute's scoop, the koto's bend). */
  bend?: number;
}

/** A stream of numbers in 0..1 that is the same every time for the same seed. */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The MIDI note `degree` steps up a scale from `root` (5 steps to the octave, below 0 goes down). */
export function scaleNote(scale: ScaleName, root: number, degree: number): number {
  const steps = SCALES[scale];
  const octave = Math.floor(degree / steps.length);
  const step = ((degree % steps.length) + steps.length) % steps.length;
  return root + octave * 12 + (steps[step] ?? 0);
}

/** Cycles per second of a MIDI note. */
export function hertz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * A mood's own tune: a handful of scale steps that rise, turn and fall back towards where they
 * began, as a sung line does. Always the same for the same mood.
 */
export function motifOf(mood: Mood): number[] {
  const next = seeded((mood.seed ?? 1) * 7919 + mood.root * 31 + mood.scale.length);
  const length = 4 + Math.floor(next() * 3);
  const tune = [Math.floor(next() * 3)];
  for (let i = 1; i < length; i++) {
    const before = tune[i - 1] ?? 0;
    // mostly a step, sometimes a leap; the second half leans back down
    const leap = next() < 0.25 ? 2 : 1;
    const up = next() < (i < length / 2 ? 0.7 : 0.25);
    tune.push(Math.max(-2, Math.min(7, before + (up ? leap : -leap))));
  }
  return tune;
}

const DEFAULTS = { phrase: 18, pad: 0.8, flute: 0.5, koto: 0.5, bellEvery: 0, shade: 0.5 };

/** How long a mood's phrases are, in seconds. */
export function phraseSeconds(mood: Mood): number {
  return Math.max(4, mood.phrase ?? DEFAULTS.phrase);
}

/**
 * The notes of a mood's `index`th phrase, in the order they begin. Every phrase has the drone;
 * whether the flute, the koto and the bell speak in it, and what they say, follows from the
 * mood's seed and the phrase's number, so the hundredth phrase is as planned as the first.
 */
export function phraseOf(mood: Mood, index: number): Note[] {
  const long = phraseSeconds(mood);
  const next = seeded(((mood.seed ?? 1) * 104729 + index * 2654435761) >>> 0);
  const motif = motifOf(mood);
  const notes: Note[] = [];
  const pad = mood.pad ?? DEFAULTS.pad;
  const flute = mood.flute ?? DEFAULTS.flute;
  const koto = mood.koto ?? DEFAULTS.koto;
  const bellEvery = mood.bellEvery ?? DEFAULTS.bellEvery;

  if (pad > 0) {
    // the ground under everything: the root and its fifth, and above them one note that drifts
    notes.push({ voice: 'pad', midi: mood.root - 12, at: 0, length: long + 4, level: pad });
    notes.push({ voice: 'pad', midi: mood.root - 5, at: 0, length: long + 4, level: pad * 0.6 });
    const colours = [2, 3, 1, 4, 2, 0];
    const colour = scaleNote(mood.scale, mood.root, colours[index % colours.length] ?? 2);
    notes.push({ voice: 'pad', midi: colour, at: long * 0.25, length: long, level: pad * 0.4 });
  }

  // which way the tune is told this time: as it is, a step higher, backwards, or only its start
  const tellings = ['plain', 'higher', 'back', 'half'] as const;
  const telling = tellings[Math.floor(next() * tellings.length)] ?? 'plain';
  let tune = telling === 'back' ? [...motif].reverse() : [...motif];
  if (telling === 'higher') tune = tune.map((step) => step + 1);
  if (telling === 'half') tune = tune.slice(0, Math.ceil(tune.length / 2));

  const fluteSpeaks = next() < flute;
  if (fluteSpeaks) {
    // long notes on a slow breath, the last one held; each is leaned into from below
    let at = long * (0.08 + next() * 0.12);
    for (const [i, step] of tune.entries()) {
      const last = i === tune.length - 1;
      const length = last ? 3.2 + next() * 1.6 : 1.1 + next() * 1.3;
      notes.push({
        voice: 'flute',
        midi: scaleNote(mood.scale, mood.root + 12, step),
        at,
        length,
        level: 0.5 + next() * 0.3,
        bend: next() < 0.6 ? -1 : -0.3,
      });
      at += length + (next() < 0.3 ? 0.9 : 0.15);
      if (at > long * 0.8) break;
    }
  }

  if (next() < koto) {
    // the string answers once the flute is done, or fills the phrase when the flute is silent
    let at = long * (fluteSpeaks ? 0.55 + next() * 0.1 : 0.15 + next() * 0.3);
    const answer = fluteSpeaks ? [...tune].reverse() : tune;
    for (const step of answer) {
      if (at > long - 1) break;
      notes.push({
        voice: 'koto',
        midi: scaleNote(mood.scale, mood.root, step),
        at,
        length: 2.4,
        level: 0.45 + next() * 0.35,
        ...(next() < 0.2 ? { bend: 1 } : {}),
      });
      at += next() < 0.3 ? 0.38 : 0.75 + next() * 0.5;
    }
    if (next() < 0.35 && at < long - 2) {
      // a run across the strings, top to bottom, to close
      for (let i = 0; i < 6; i++) {
        notes.push({
          voice: 'koto',
          midi: scaleNote(mood.scale, mood.root + 12, 5 - i),
          at: at + 0.6 + i * 0.07,
          length: 2,
          level: 0.22 + i * 0.03,
        });
      }
    }
  }

  if (bellEvery > 0 && index % bellEvery === 0) {
    notes.push({ voice: 'bell', midi: mood.root - 12, at: long * 0.02, length: 12, level: 0.7 });
  }

  return notes.sort((a, b) => a.at - b.at);
}

/** Moods to begin from. A game makes its own with `{ ...MOODS.garden, root: 52, seed: 7 }`. */
export const MOODS = {
  /** Open air, daylight, nothing wrong. */
  garden: { scale: 'yo', root: 50, pad: 0.7, flute: 0.55, koto: 0.5, shade: 0.3, seed: 11 },
  /** Still water at dusk: sadder, slower. */
  water: {
    scale: 'hirajoshi',
    root: 48,
    phrase: 22,
    pad: 0.9,
    flute: 0.6,
    koto: 0.3,
    shade: 0.55,
    seed: 23,
  },
  /** An old hall, a bell tower: dark, with a bell in it. */
  shrine: {
    scale: 'in',
    root: 45,
    phrase: 20,
    pad: 1,
    flute: 0.4,
    koto: 0.45,
    bellEvery: 3,
    shade: 0.7,
    seed: 37,
  },
  /** Somewhere that should not be there. */
  strange: {
    scale: 'iwato',
    root: 46,
    phrase: 24,
    pad: 1,
    flute: 0.35,
    koto: 0.2,
    bellEvery: 4,
    shade: 0.85,
    seed: 53,
  },
  /** Something has been put right. */
  solved: {
    scale: 'ritsu',
    root: 53,
    phrase: 14,
    pad: 0.8,
    flute: 0.8,
    koto: 0.9,
    shade: 0.2,
    seed: 71,
  },
} as const satisfies Record<string, Mood>;
