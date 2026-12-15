/**
 * The engine's wandering music, played: the notes music-score.ts writes, on four instruments
 * made in Web Audio with no recordings.
 *
 *  - the pad: two slightly mistuned saws behind a low filter, swelling in and out over seconds;
 *  - the flute: a breathy end-blown bamboo flute, a pure tone with air in it, leaned into from
 *    below, its vibrato coming on late;
 *  - the koto: a bright pluck that dulls as it rings, sometimes pressed sharp after the pluck;
 *  - the bell: a great bronze temple bell, low, with the slow beating such bells have.
 *
 * All of it goes through a long dark echo, and out through the engine's master volume, so the
 * mute button silences it with everything else.
 *
 * `play(mood)` starts a mood or moves to another one: the phrase being played finishes and the
 * next is the new mood's, so walking from a garden into a hall changes the music the way a
 * scene changes in a film, without a cut.
 */
import { audioContext, audioOutput } from './audio';
import { hertz, phraseOf, phraseSeconds } from './music-score';
import type { Mood, Note } from './music-score';

export interface Music {
  /** Plays a mood, from the next phrase. With nothing playing yet it starts within a moment. */
  play: (mood: Mood) => void;
  /** Fades out over `seconds` (default 3) and stops writing phrases. */
  stop: (seconds?: number) => void;
  /** How loud the music is against everything else, 0..1 (default 0.8). */
  volume: (level: number, seconds?: number) => void;
  /** A single bell stroke now, on `midi`: for a moment that matters. */
  bell: (midi: number, level?: number) => void;
  /** The mood being played, or null when stopped. */
  readonly mood: Mood | null;
}

interface Rig {
  ctx: AudioContext;
  /** Everything is played into this. */
  bus: GainNode;
  /** The echo's way in. */
  echo: GainNode;
  out: GainNode;
  noise: AudioBuffer;
}

/** How far ahead of the clock phrases are written, in seconds. */
const AHEAD = 1.5;

function buildRig(ctx: AudioContext, level: number): Rig {
  const out = ctx.createGain();
  out.gain.value = level;
  out.connect(audioOutput() ?? ctx.destination);
  const bus = ctx.createGain();
  bus.connect(out);
  // the room: two echoes of different lengths feeding each other through a dull filter, so a
  // note leaves a long soft tail rather than a repeat
  const echo = ctx.createGain();
  echo.gain.value = 0.5;
  const dull = ctx.createBiquadFilter();
  dull.type = 'lowpass';
  dull.frequency.value = 1800;
  const wet = ctx.createGain();
  wet.gain.value = 0.55;
  echo.connect(dull);
  for (const [seconds, feed] of [
    // the three feed one filter, so together they must give back less than they are given
    [0.31, 0.3],
    [0.47, 0.27],
    [0.73, 0.22],
  ] as const) {
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = seconds;
    const back = ctx.createGain();
    back.gain.value = feed;
    dull.connect(delay);
    delay.connect(back);
    back.connect(dull);
    delay.connect(wet);
  }
  wet.connect(out);
  bus.connect(echo);
  // two seconds of hiss, for the flute's breath
  const rate = ctx.sampleRate || 44100;
  const noise = ctx.createBuffer(1, Math.max(1, Math.floor(rate * 2)), rate);
  const samples = noise.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }
  return { ctx, bus, echo, out, noise };
}

/** A volume that rises to `peak` over `attack`, holds, and falls away over `release`. */
function swell(
  ctx: AudioContext,
  at: number,
  peak: number,
  attack: number,
  length: number,
  release: number,
): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + attack);
  gain.gain.setValueAtTime(peak, at + Math.max(attack, length));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack, length) + release);
  return gain;
}

function playPad(rig: Rig, note: Note, at: number, shade: number): void {
  const { ctx } = rig;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900 - shade * 600;
  filter.Q.value = 0.4;
  const gain = swell(ctx, at, note.level * 0.05, 5, note.length - 5, 6);
  filter.connect(gain);
  gain.connect(rig.bus);
  for (const cents of [-7, 6]) {
    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.value = hertz(note.midi);
    saw.detune.value = cents;
    saw.connect(filter);
    saw.start(at);
    saw.stop(at + note.length + 7);
  }
}

function playFlute(rig: Rig, note: Note, at: number, shade: number): void {
  const { ctx } = rig;
  const pitch = hertz(note.midi);
  const end = at + note.length;
  const gain = swell(ctx, at, note.level * 0.11, 0.35, note.length, 0.9);
  gain.connect(rig.bus);
  const tone = ctx.createOscillator();
  tone.type = 'sine';
  const from = hertz(note.midi + (note.bend ?? 0));
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(pitch, at + 0.28);
  // the vibrato comes on once the note has settled, and deepens
  const wobble = ctx.createOscillator();
  wobble.frequency.value = 4.6;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(0, at);
  depth.gain.setValueAtTime(0, at + Math.min(0.9, note.length * 0.5));
  depth.gain.linearRampToValueAtTime(pitch * 0.012, end);
  wobble.connect(depth);
  depth.connect(tone.frequency);
  tone.connect(gain);
  // a breath of the octave, as a hard-blown bamboo flute has
  const over = ctx.createOscillator();
  over.type = 'sine';
  over.frequency.value = pitch * 2;
  const overGain = ctx.createGain();
  overGain.gain.value = 0.16 * (1 - shade * 0.6);
  over.connect(overGain);
  overGain.connect(gain);
  // air: hiss narrowed to around the note, loudest as the note is begun
  const air = ctx.createBufferSource();
  air.buffer = rig.noise;
  air.loop = true;
  const reed = ctx.createBiquadFilter();
  reed.type = 'bandpass';
  reed.frequency.value = pitch * 2;
  reed.Q.value = 1.6;
  const airGain = ctx.createGain();
  airGain.gain.setValueAtTime(0.9, at);
  airGain.gain.exponentialRampToValueAtTime(0.22, at + 0.5);
  air.connect(reed);
  reed.connect(airGain);
  airGain.connect(gain);
  for (const source of [tone, wobble, over, air]) {
    source.start(at);
    source.stop(end + 1.2);
  }
}

function playKoto(rig: Rig, note: Note, at: number, shade: number): void {
  const { ctx } = rig;
  const pitch = hertz(note.midi);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 2;
  // bright at the pluck, dull within half a second
  filter.frequency.setValueAtTime(pitch * (9 - shade * 4), at);
  filter.frequency.exponentialRampToValueAtTime(pitch * 1.5, at + 0.5);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(note.level * 0.16, at + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + note.length);
  filter.connect(gain);
  gain.connect(rig.bus);
  for (const [type, level] of [
    ['sawtooth', 0.6],
    ['triangle', 1],
  ] as const) {
    const string = ctx.createOscillator();
    string.type = type;
    string.frequency.setValueAtTime(pitch, at);
    if (note.bend !== undefined) {
      // the string pressed behind the bridge just after the pluck: the note rises and stays
      string.frequency.setValueAtTime(pitch, at + 0.12);
      string.frequency.exponentialRampToValueAtTime(hertz(note.midi + note.bend), at + 0.4);
    }
    const mix = ctx.createGain();
    mix.gain.value = level;
    string.connect(mix);
    mix.connect(filter);
    string.start(at);
    string.stop(at + note.length + 0.1);
  }
}

/** The pitches a temple bell sounds at once, against its lowest, and how loud and long each is. */
const BELL: readonly (readonly [number, number, number])[] = [
  [1, 1, 1],
  [1.006, 0.8, 1],
  [2.02, 0.5, 0.7],
  [2.76, 0.32, 0.45],
  [4.1, 0.2, 0.25],
  [5.43, 0.1, 0.15],
];

function playBell(rig: Rig, note: Note, at: number): void {
  const { ctx } = rig;
  const pitch = hertz(note.midi);
  for (const [ratio, level, lasting] of BELL) {
    const tone = ctx.createOscillator();
    tone.type = 'sine';
    tone.frequency.value = pitch * ratio;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(note.level * level * 0.14, at + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + note.length * lasting);
    tone.connect(gain);
    gain.connect(rig.bus);
    tone.start(at);
    tone.stop(at + note.length * lasting + 0.1);
  }
}

function playNote(rig: Rig, note: Note, at: number, shade: number): void {
  try {
    if (note.voice === 'pad') playPad(rig, note, at, shade);
    else if (note.voice === 'flute') playFlute(rig, note, at, shade);
    else if (note.voice === 'koto') playKoto(rig, note, at, shade);
    else playBell(rig, note, at);
  } catch {
    /* a dropped note is fine */
  }
}

/**
 * The music. Nothing sounds until `play`, which must come after the player's first touch (see
 * `unlockAudio`), because browsers allow no sound before one.
 */
export function music(): Music {
  let rig: Rig | null = null;
  let level = 0.8;
  let mood: Mood | null = null;
  /** The phrase to write next, and when on the audio clock it begins. */
  let index = 0;
  let nextAt = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const ready = (): Rig | null => {
    if (rig) return rig;
    const ctx = audioContext();
    if (!ctx) return null;
    try {
      rig = buildRig(ctx, level);
    } catch {
      rig = null;
    }
    return rig;
  };

  const write = (): void => {
    const r = ready();
    if (!r || !mood) return;
    const now = r.ctx.currentTime;
    // back from a long sleep (a locked phone): carry on from now, not from where the clock was
    if (nextAt < now - 1) nextAt = now + 0.2;
    while (nextAt < now + AHEAD) {
      const shade = mood.shade ?? 0.5;
      for (const note of phraseOf(mood, index)) playNote(r, note, nextAt + note.at, shade);
      nextAt += phraseSeconds(mood);
      index += 1;
    }
  };

  const fade = (to: number, seconds: number): void => {
    if (!rig) return;
    try {
      const now = rig.ctx.currentTime;
      rig.out.gain.cancelScheduledValues(now);
      rig.out.gain.setTargetAtTime(to, now, Math.max(0.01, seconds / 3));
    } catch {
      /* stays as loud as it was */
    }
  };

  return {
    get mood() {
      return mood;
    },
    play: (next) => {
      const starting = mood === null;
      mood = next;
      if (starting) {
        fade(level, 1.5);
        const r = ready();
        nextAt = r ? r.ctx.currentTime + 0.3 : 0;
      }
      timer ??= setInterval(write, 400);
      write();
    },
    stop: (seconds = 3) => {
      mood = null;
      clearInterval(timer);
      timer = undefined;
      fade(0, seconds);
    },
    volume: (to, seconds = 0.5) => {
      level = Math.max(0, Math.min(1, to));
      if (mood) fade(level, seconds);
    },
    bell: (midi, loud = 0.8) => {
      const r = ready();
      if (!r) return;
      playNote(r, { voice: 'bell', midi, at: 0, length: 12, level: loud }, r.ctx.currentTime, 0.5);
    },
  };
}
