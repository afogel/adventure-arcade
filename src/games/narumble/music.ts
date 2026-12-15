// narumble: the soundtrack. Three original chiptunes, played live in Web Audio so they cost no
// download: a gentle plucked one for the menus and the story, a brisk one for the fights, and a
// faster, darker one for the final boss. Each is eight bars that loop: a lead, a bass, a quiet
// run of chord notes, and drums made of noise.
//
// Notes are scheduled a fifth of a second ahead of the audio clock, a step (a sixteenth note)
// at a time, by `tickMusic`, which the game calls every frame. Everything goes out through the
// engine's master volume, so the sound button mutes it with the rest.
import { audioContext, audioOutput } from '../engine/audio';

export type Tune = 'menu' | 'fight' | 'boss';

interface Chord {
  /** The bass note (MIDI). */
  root: number;
  /** The notes the quiet run goes through. */
  notes: readonly [number, number, number];
}

interface Song {
  bpm: number;
  /** Eight bars of eight eighth-notes: MIDI numbers, 0 for a rest. */
  lead: readonly number[];
  /** One chord a bar. */
  chords: readonly Chord[];
  leadWave: OscillatorType;
  /** How long a lead note rings, in steps. */
  ring: number;
  /** Which of the eight eighths of a bar the bass plays on, and which of those jump an octave. */
  bass: readonly number[];
  /** Kick, snare and hat, by sixteenth of the bar. */
  kick: readonly number[];
  snare: readonly number[];
  hat: readonly number[];
  /** Whether the run of chord notes plays. */
  run: boolean;
}

const chord = (root: number, a: number, b: number, c: number): Chord => ({
  root,
  notes: [a, b, c],
});
const AM = chord(45, 69, 72, 76),
  F = chord(41, 69, 72, 77),
  G = chord(43, 67, 71, 74),
  E = chord(40, 68, 71, 76),
  D = chord(38, 66, 69, 74),
  G_LOW = chord(43, 67, 71, 74),
  A_SUS = chord(45, 69, 71, 76),
  EM_SOFT = chord(40, 67, 71, 76),
  EM = chord(40, 67, 71, 76),
  F_DARK = chord(41, 65, 69, 72),
  G_DARK = chord(43, 67, 71, 74),
  B = chord(35, 66, 71, 75);

const SONGS: Record<Tune, Song> = {
  // D, in the five notes of a koto tuning: unhurried, plucked
  menu: {
    bpm: 96,
    // prettier-ignore
    lead: [
      74, 0, 76, 79, 81, 0, 79, 0,
      83, 0, 81, 79, 76, 0, 0, 0,
      74, 76, 79, 0, 76, 74, 71, 0,
      69, 0, 71, 74, 76, 0, 0, 0,
      81, 0, 83, 86, 83, 0, 81, 0,
      79, 0, 76, 79, 81, 0, 0, 0,
      83, 81, 79, 76, 79, 76, 74, 0,
      71, 0, 69, 71, 74, 0, 0, 0,
    ],
    chords: [D, G_LOW, D, A_SUS, D, G_LOW, EM_SOFT, A_SUS],
    leadWave: 'triangle',
    ring: 5,
    bass: [0, 5],
    kick: [0],
    snare: [],
    hat: [4, 12],
    run: false,
  },
  // A minor, quick on its feet
  fight: {
    bpm: 152,
    // prettier-ignore
    lead: [
      69, 0, 72, 74, 76, 0, 74, 72,
      69, 0, 67, 69, 72, 0, 0, 0,
      77, 0, 76, 72, 74, 0, 72, 69,
      71, 0, 74, 71, 67, 0, 71, 74,
      76, 0, 79, 81, 79, 0, 76, 74,
      72, 74, 76, 0, 81, 0, 0, 0,
      77, 76, 72, 69, 77, 76, 72, 69,
      68, 0, 71, 76, 80, 0, 76, 0,
    ],
    chords: [AM, AM, F, G, AM, AM, F, E],
    leadWave: 'square',
    ring: 2,
    bass: [0, 1, 3, 4, 6, 7],
    kick: [0, 8],
    snare: [4, 12],
    hat: [2, 6, 10, 14],
    run: true,
  },
  // E, with the flat second that makes it sound like trouble
  boss: {
    bpm: 172,
    // prettier-ignore
    lead: [
      76, 76, 0, 77, 76, 0, 74, 76,
      79, 0, 77, 76, 74, 0, 76, 0,
      77, 77, 0, 81, 77, 0, 76, 74,
      76, 0, 71, 0, 76, 0, 0, 0,
      88, 0, 86, 84, 83, 0, 84, 86,
      83, 0, 79, 0, 86, 0, 83, 0,
      81, 79, 77, 76, 81, 79, 77, 76,
      75, 0, 78, 0, 83, 0, 87, 0,
    ],
    chords: [EM, EM, F_DARK, EM, EM, G_DARK, F_DARK, B],
    leadWave: 'sawtooth',
    ring: 2,
    bass: [0, 1, 2, 3, 4, 5, 6, 7],
    kick: [0, 6, 8, 14],
    snare: [4, 12],
    hat: [0, 2, 4, 6, 8, 10, 12, 14],
    run: true,
  },
};

const STEPS = 128; // eight bars of sixteen sixteenths
const AHEAD = 0.2;
const FULL = 0.9,
  DUCKED = 0.3;

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

let wanted: Tune | null = null;
let playing: Tune | null = null;
let bus: GainNode | null = null;
let noise: AudioBuffer | null = null;
let step = 0;
let nextAt = 0;
let level = FULL;

/** Says which tune should be playing, or none. It changes at the next tick. */
export function setTune(tune: Tune | null): void {
  wanted = tune;
}

/** Turns the music down under a pause, and back up. */
export function duckMusic(down: boolean): void {
  level = down ? DUCKED : FULL;
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  wave: OscillatorType,
  midi: number,
  at: number,
  seconds: number,
  peak: number,
): void {
  const osc = ctx.createOscillator(),
    gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.value = hz(midi);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + seconds + 0.03);
}

function drum(
  ctx: AudioContext,
  out: AudioNode,
  at: number,
  seconds: number,
  peak: number,
  above: number,
): void {
  if (noise === null) {
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let each = 0; each < data.length; each++) data[each] = Math.random() * 2 - 1;
  }
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    gain = ctx.createGain();
  source.buffer = noise;
  filter.type = 'highpass';
  filter.frequency.value = above;
  gain.gain.setValueAtTime(peak, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(out);
  source.start(at);
  source.stop(at + seconds + 0.02);
}

/** A kick: a low note falling fast. */
function kick(ctx: AudioContext, out: AudioNode, at: number): void {
  const osc = ctx.createOscillator(),
    gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, at);
  osc.frequency.exponentialRampToValueAtTime(45, at + 0.11);
  gain.gain.setValueAtTime(0.16, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.14);
  osc.connect(gain);
  gain.connect(out);
  osc.start(at);
  osc.stop(at + 0.16);
}

function schedule(ctx: AudioContext, out: AudioNode, song: Song, at: number, long: number): void {
  const inBar = step % 16,
    eighth = inBar / 2;
  const chordNow = song.chords[Math.floor(step / 16) % song.chords.length];
  if (chordNow === undefined) return;
  if (inBar % 2 === 0) {
    const note = song.lead[Math.floor(step / 2) % song.lead.length] ?? 0;
    if (note > 0) {
      tone(ctx, out, song.leadWave, note, at, long * song.ring * 1.6, 0.05);
      // the same note an octave down, quietly, to fill it out on a phone speaker
      tone(ctx, out, 'triangle', note - 12, at, long * song.ring * 1.2, 0.02);
    }
    const plays = song.bass.indexOf(eighth);
    if (plays >= 0)
      tone(ctx, out, 'triangle', chordNow.root + (plays % 3 === 2 ? 12 : 0), at, long * 1.8, 0.09);
  }
  if (song.run) tone(ctx, out, 'square', chordNow.notes[step % 3] ?? 69, at, long * 0.9, 0.012);
  if (song.kick.includes(inBar)) kick(ctx, out, at);
  if (song.snare.includes(inBar)) drum(ctx, out, at, 0.11, 0.07, 1200);
  if (song.hat.includes(inBar)) drum(ctx, out, at, 0.035, 0.03, 6000);
}

/** Keeps the music going: call every frame. Does nothing until sound has been unlocked. */
export function tickMusic(): void {
  const ctx = audioContext();
  if (ctx?.state !== 'running') return;
  try {
    const now = ctx.currentTime;
    if (wanted !== playing) {
      // the old tune fades out on its own bus; the new one starts from its first bar
      if (bus !== null) {
        bus.gain.cancelScheduledValues(now);
        bus.gain.setTargetAtTime(0, now, 0.08);
        const old = bus;
        window.setTimeout(() => {
          old.disconnect();
        }, 1500);
        bus = null;
      }
      playing = wanted;
      if (playing !== null) {
        bus = ctx.createGain();
        bus.gain.value = level;
        bus.connect(audioOutput() ?? ctx.destination);
        step = 0;
        nextAt = now + 0.12;
      }
    }
    if (playing === null || bus === null) return;
    bus.gain.setTargetAtTime(level, now, 0.15);
    const song = SONGS[playing];
    const long = 60 / song.bpm / 4;
    // a tab that was away comes back to now, not to a pile of late notes
    if (nextAt < now - 0.1) nextAt = now + 0.05;
    while (nextAt < now + AHEAD) {
      schedule(ctx, bus, song, nextAt, long);
      step = (step + 1) % STEPS;
      nextAt += long;
    }
  } catch {
    // sound is a nicety: a browser that refuses a node goes without the tune
  }
}
