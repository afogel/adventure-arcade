// Hikarikyu's music: an original, very slow ambient piece made live in Web Audio with 16-bit
// voices (soft triangle and pulse waves, a low-pass filter, a tape-ish echo). Long warm chords
// that drift every twelve seconds, a slow bass, the odd chime, and soft rain under it all.
// The eggs' own tones come from the same pentatonic scale, so touching them plays along.
import { audioContext, isMuted } from '../engine/audio';

/** Seconds each chord lasts, and how long they overlap as one fades into the next. */
const CHORD_TIME = 12;
const FADE_IN = 3;
const FADE_OUT = 6;
const MASTER = 0.9;

function hz(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Bass note and pad notes (MIDI). D major, drifting: Dadd9, Bm(add9), Gmaj9, A(sus2), Em9. */
const CHORDS: readonly { bass: number; pad: readonly number[] }[] = [
  { bass: 38, pad: [57, 62, 64, 66] },
  { bass: 35, pad: [54, 59, 61, 62] },
  { bass: 31, pad: [54, 59, 62, 69] },
  { bass: 33, pad: [52, 57, 59, 64] },
  { bass: 38, pad: [57, 62, 66, 69] },
  { bass: 28, pad: [55, 59, 62, 66] },
];
/** D major pentatonic, two octaves: the chimes and the eggs' tones. */
const SCALE: readonly number[] = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95];

interface Rig {
  ctx: AudioContext;
  master: GainNode;
  pad: BiquadFilterNode;
  echo: DelayNode;
  nextChord: number;
  chord: number;
  nextChime: number;
}

let rig: Rig | null = null;

/** Starts the music (call from a user gesture, after unlockAudio). Safe to call again. */
export function startMusic(): void {
  if (rig) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    const master = ctx.createGain();
    master.gain.value = 0;
    // a gentle limiter, so the music can sit loud enough for a phone speaker without clipping
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 12;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.05;
    limiter.release.value = 0.6;
    master.connect(limiter);
    limiter.connect(ctx.destination);

    // the pad bus: a warm low-pass that breathes very slowly
    const pad = ctx.createBiquadFilter();
    pad.type = 'lowpass';
    pad.frequency.value = 1500;
    pad.Q.value = 0.6;
    pad.connect(master);
    const lfo = ctx.createOscillator();
    const lfoDepth = ctx.createGain();
    lfo.frequency.value = 0.045;
    lfoDepth.gain.value = 600;
    lfo.connect(lfoDepth);
    lfoDepth.connect(pad.frequency);
    lfo.start();

    // the echo: each repeat a little darker
    const echo = ctx.createDelay(2);
    echo.delayTime.value = 0.62;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.46;
    const dark = ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 2400;
    const wet = ctx.createGain();
    wet.gain.value = 0.5;
    echo.connect(dark);
    dark.connect(feedback);
    feedback.connect(echo);
    dark.connect(wet);
    wet.connect(master);
    pad.connect(echo);

    rain(ctx, master);
    const now = ctx.currentTime;
    rig = { ctx, master, pad, echo, nextChord: now + 0.1, chord: 0, nextChime: now + 6 };
    tickMusic();
  } catch {
    rig = null;
  }
}

/** Soft rain: looped noise, band-limited, very quiet. */
function rain(ctx: AudioContext, out: AudioNode): void {
  const seconds = 3;
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // pink-ish noise with the odd louder drop
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = last * 0.86 + (Math.random() * 2 - 1) * 0.14;
    data[i] = last * 2.4 + (Math.random() < 0.0004 ? (Math.random() - 0.5) * 1.4 : 0);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 500;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 5200;
  const g = ctx.createGain();
  g.gain.value = 0.12;
  src.connect(hp);
  hp.connect(lp);
  lp.connect(g);
  g.connect(out);
  src.start();
}

function voice(
  r: Rig,
  freq: number,
  type: OscillatorType,
  peak: number,
  at: number,
  length: number,
  out: AudioNode,
  detune = 0,
): void {
  const o = r.ctx.createOscillator();
  const g = r.ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(peak, at + FADE_IN);
  g.gain.setValueAtTime(peak, at + length);
  g.gain.linearRampToValueAtTime(0.0001, at + length + FADE_OUT);
  o.connect(g);
  g.connect(out);
  o.start(at);
  o.stop(at + length + FADE_OUT + 0.1);
}

function chime(r: Rig, midi: number, at: number, loud: number): void {
  const f = hz(midi);
  for (const [type, mult, peak, decay] of [
    ['triangle', 1, 0.11, 2.8],
    ['square', 2, 0.008, 0.5],
  ] as const) {
    const o = r.ctx.createOscillator();
    const g = r.ctx.createGain();
    o.type = type;
    o.frequency.value = f * mult;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(peak * loud, at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(g);
    g.connect(r.master);
    g.connect(r.echo);
    o.start(at);
    o.stop(at + decay + 0.05);
  }
}

/** Schedules what's coming up. Call every frame; also follows the mute button. */
export function tickMusic(): void {
  const r = rig;
  if (!r) return;
  try {
    const now = r.ctx.currentTime;
    r.master.gain.setTargetAtTime(isMuted() ? 0 : MASTER, now, 0.4);
    if (now + 1 > r.nextChord) {
      const at = r.nextChord;
      const chord = CHORDS[r.chord % CHORDS.length] ?? CHORDS[0];
      if (chord) {
        for (const note of chord.pad) {
          voice(r, hz(note), 'triangle', 0.075, at, CHORD_TIME - FADE_IN, r.pad);
          // the same note an octave up, quietly: small speakers lose the low ones
          voice(r, hz(note + 12), 'sine', 0.022, at, CHORD_TIME - FADE_IN, r.pad, -4);
          voice(r, hz(note), 'square', 0.01, at, CHORD_TIME - FADE_IN, r.pad, 6);
        }
        voice(r, hz(chord.bass), 'sine', 0.09, at, CHORD_TIME - FADE_IN, r.master);
        voice(r, hz(chord.bass + 12), 'triangle', 0.07, at, CHORD_TIME - FADE_IN, r.pad);
      }
      r.chord++;
      r.nextChord = at + CHORD_TIME;
    }
    if (now > r.nextChime) {
      const chord = CHORDS[(r.chord - 1 + CHORDS.length) % CHORDS.length];
      const top = chord?.pad[Math.floor(Math.random() * chord.pad.length)] ?? 74;
      chime(r, top + 24, now + 0.05, 0.45);
      if (Math.random() < 0.4) chime(r, top + 19, now + 0.05 + 0.9, 0.3);
      r.nextChime = now + 3 + Math.random() * 5;
    }
  } catch {
    /* a dropped note is fine */
  }
}

/** An egg's tone: `n` picks a note of the scale. `delay` seconds from now. */
export function eggTone(n: number, delay: number, loud = 1): void {
  const r = rig;
  if (!r) return;
  try {
    const note = SCALE[((n % SCALE.length) + SCALE.length) % SCALE.length] ?? 74;
    chime(r, note, r.ctx.currentTime + delay, loud);
  } catch {
    /* fine */
  }
}

/** The garden in full bloom: a slow arpeggio up the scale. */
export function bloomTones(): void {
  const r = rig;
  if (!r) return;
  try {
    const t = r.ctx.currentTime;
    SCALE.forEach((note, i) => {
      chime(r, note, t + 0.05 + i * 0.22, 0.7);
    });
  } catch {
    /* fine */
  }
}
