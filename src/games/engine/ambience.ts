/**
 * The sound of a place: layers of air, water and small life that run under everything and
 * change as the player walks, each made in Web Audio with no recordings.
 *
 * A game names the layers its world has (`ambience({ wind: 'wind', pond: 'water', ... })`) and
 * each place says how loud each is there (`set({ wind: 0.4, pond: 0.8 })`). Going from one
 * place to the next the layers cross over a few seconds: the pond is heard before it is seen,
 * and falls behind when the player walks on. A layer can sit to one side (`pan`), so a stream
 * on the left of the picture is on the left of the headphones.
 *
 * The kinds of layer:
 *  - `wind`: air moving, rising and falling by itself;
 *  - `water`: a stream or a spout, steady and bright;
 *  - `leaves`: dry leaves and bamboo stirred now and then;
 *  - `birds`: a few birds, far off, each with its own call;
 *  - `crickets`: evening insects, in pulses;
 *  - `hum`: the low tone of a closed room or a great bell still sounding;
 *  - `drips`: single drops into still water.
 *
 * It all goes out through the engine's master volume, so the mute button silences it too.
 */
import { audioContext, audioOutput } from './audio';

export type LayerKind = 'wind' | 'water' | 'leaves' | 'birds' | 'crickets' | 'hum' | 'drips';

/** A layer: its kind, and optionally where it sits (-1 left to 1 right) and its pitch. */
export type LayerSpec =
  | LayerKind
  | { kind: LayerKind; pan?: number; /** 1 = as made; 2 = an octave up. */ tone?: number };

export interface Ambience {
  /**
   * How loud each layer should be from now (0..1), reached over `seconds` (default 2.5). Layers
   * left out fall silent: a place names everything that can be heard there.
   */
  set: (levels: Readonly<Record<string, number>>, seconds?: number) => void;
  /** Moves a layer to one side (-1 left, 1 right). */
  pan: (layer: string, to: number) => void;
  /** How loud all of it is against everything else, 0..1 (default 0.6). */
  volume: (level: number, seconds?: number) => void;
  /** Fades everything out over `seconds` (default 2). `set` brings it back. */
  hush: (seconds?: number) => void;
  /** How loud each layer has been asked to be. */
  readonly levels: Readonly<Record<string, number>>;
}

/**
 * The levels to move to: every layer the ambience has, at the level asked for (kept within
 * 0..1), and at 0 if it wasn't named. Names that aren't layers are left out.
 */
export function mixOf(
  layers: readonly string[],
  asked: Readonly<Record<string, number>>,
): Record<string, number> {
  const mix: Record<string, number> = {};
  for (const name of layers) {
    const level = asked[name];
    mix[name] = level === undefined || Number.isNaN(level) ? 0 : Math.max(0, Math.min(1, level));
  }
  return mix;
}

/** A layer that is running: its volume, its place, and how to give it a nudge now and then. */
interface Running {
  gain: GainNode;
  panner: StereoPannerNode | null;
  /** Called a few times a second while the layer can be heard, with the audio clock's time. */
  tick?: (now: number) => void;
}

interface Rig {
  ctx: AudioContext;
  out: GainNode;
  noise: AudioBuffer;
  running: Map<string, Running>;
}

/** A hiss that loops, from the rig's noise. */
function hiss(rig: Rig): AudioBufferSourceNode {
  const source = rig.ctx.createBufferSource();
  source.buffer = rig.noise;
  source.loop = true;
  source.start();
  return source;
}

function filterOf(
  ctx: AudioContext,
  type: BiquadFilterType,
  frequency: number,
  q = 0.7,
): BiquadFilterNode {
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  return filter;
}

/** A number that wanders: each call moves it a little, staying within 0..1. */
function wanderer(seed: number): () => number {
  let a = seed >>> 0;
  let value = 0.5;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    value = Math.max(0, Math.min(1, value + (a / 4294967296 - 0.5) * 0.35));
    return value;
  };
}

/** A stream of 0..1 numbers, the same each run, for when the birds call. */
function chance(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}

/** One short tone into `to`: a chirp, a drop. */
function blip(
  ctx: AudioContext,
  to: AudioNode,
  at: number,
  from: number,
  until: number,
  seconds: number,
  level: number,
): void {
  const tone = ctx.createOscillator();
  tone.type = 'sine';
  tone.frequency.setValueAtTime(from, at);
  tone.frequency.exponentialRampToValueAtTime(Math.max(30, until), at + seconds);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(level, at + Math.min(0.012, seconds / 3));
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  tone.connect(gain);
  gain.connect(to);
  tone.start(at);
  tone.stop(at + seconds + 0.05);
}

/** Builds a layer's sound into `to`. Gives back its nudge, if it has one. */
function build(
  rig: Rig,
  kind: LayerKind,
  tone: number,
  to: AudioNode,
  seed: number,
): Running['tick'] {
  const { ctx } = rig;
  const random = chance(seed);
  if (kind === 'wind') {
    const band = filterOf(ctx, 'bandpass', 420 * tone, 0.6);
    const swell = ctx.createGain();
    swell.gain.value = 0.5;
    hiss(rig).connect(band);
    band.connect(swell);
    swell.connect(to);
    const drift = wanderer(seed);
    return (now) => {
      // gusts: louder and higher together, over a few seconds
      const gust = drift();
      swell.gain.setTargetAtTime(0.15 + gust * 0.8, now, 1.8);
      band.frequency.setTargetAtTime((260 + gust * 520) * tone, now, 1.8);
    };
  }
  if (kind === 'water') {
    const body = filterOf(ctx, 'bandpass', 1100 * tone, 0.9);
    const shine = filterOf(ctx, 'highpass', 3200 * tone, 0.5);
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.45;
    const shineGain = ctx.createGain();
    shineGain.gain.value = 0.14;
    const source = hiss(rig);
    source.connect(body);
    source.connect(shine);
    body.connect(bodyGain);
    shine.connect(shineGain);
    bodyGain.connect(to);
    shineGain.connect(to);
    const drift = wanderer(seed);
    return (now) => {
      body.frequency.setTargetAtTime((850 + drift() * 600) * tone, now, 0.5);
    };
  }
  if (kind === 'leaves') {
    const band = filterOf(ctx, 'highpass', 2600 * tone, 0.4);
    const stir = ctx.createGain();
    stir.gain.value = 0.0001;
    hiss(rig).connect(band);
    band.connect(stir);
    stir.connect(to);
    return (now) => {
      if (random() > 0.12) return;
      // a stir: up over half a second, away over two
      const peak = 0.1 + random() * 0.22;
      stir.gain.cancelScheduledValues(now);
      stir.gain.setTargetAtTime(peak, now, 0.25);
      stir.gain.setTargetAtTime(0.0001, now + 0.7 + random(), 0.7);
    };
  }
  if (kind === 'birds') {
    return (now) => {
      if (random() > 0.07) return;
      // one bird, one call: a few notes, each falling or rising a little
      const pitch = (2200 + random() * 2400) * tone;
      const count = 1 + Math.floor(random() * 4);
      const gap = 0.09 + random() * 0.1;
      const rise = random() < 0.5 ? 1.25 : 0.8;
      const level = 0.04 + random() * 0.06;
      for (let i = 0; i < count; i++) {
        blip(ctx, to, now + 0.05 + i * gap, pitch, pitch * rise, gap * 0.7, level);
      }
    };
  }
  if (kind === 'crickets') {
    for (const [n, pitch] of [4100, 4350, 4780].entries()) {
      const cricket = ctx.createOscillator();
      cricket.type = 'sine';
      cricket.frequency.value = pitch * tone;
      // each one's own pulse: a volume switched on and off some tens of times a second
      const pulse = ctx.createOscillator();
      pulse.type = 'square';
      pulse.frequency.value = 17 + n * 5;
      const depth = ctx.createGain();
      depth.gain.value = 0.02;
      const gain = ctx.createGain();
      gain.gain.value = 0.02;
      pulse.connect(depth);
      depth.connect(gain.gain);
      cricket.connect(gain);
      gain.connect(to);
      cricket.start();
      pulse.start();
    }
    return undefined;
  }
  if (kind === 'hum') {
    const dull = filterOf(ctx, 'lowpass', 220 * tone, 0.5);
    const level = ctx.createGain();
    level.gain.value = 0.16;
    dull.connect(level);
    level.connect(to);
    for (const [pitch, cents] of [
      [55, 0],
      [55, 9],
      [82.5, -5],
    ] as const) {
      const low = ctx.createOscillator();
      low.type = 'triangle';
      low.frequency.value = pitch * tone;
      low.detune.value = cents;
      low.connect(dull);
      low.start();
    }
    return undefined;
  }
  // drips
  return (now) => {
    if (random() > 0.05) return;
    const pitch = (900 + random() * 900) * tone;
    blip(ctx, to, now + 0.02, pitch, pitch * 2.2, 0.09, 0.12 + random() * 0.1);
  };
}

function specOf(spec: LayerSpec): { kind: LayerKind; pan: number; tone: number } {
  return typeof spec === 'string'
    ? { kind: spec, pan: 0, tone: 1 }
    : { kind: spec.kind, pan: spec.pan ?? 0, tone: spec.tone ?? 1 };
}

/**
 * The ambience of a world with these layers. Nothing sounds until `set`, which must come after
 * the player's first touch (see `unlockAudio`). A layer is only built the first time it is
 * asked to be heard.
 */
export function ambience(layers: Readonly<Record<string, LayerSpec>>): Ambience {
  const names = Object.keys(layers);
  let rig: Rig | null = null;
  let levels = mixOf(names, {});
  let level = 0.6;
  let timer: ReturnType<typeof setInterval> | undefined;
  const pans = new Map<string, number>();

  const ready = (): Rig | null => {
    if (rig) return rig;
    const ctx = audioContext();
    if (!ctx) return null;
    try {
      const out = ctx.createGain();
      out.gain.value = level;
      out.connect(audioOutput() ?? ctx.destination);
      const rate = ctx.sampleRate || 44100;
      const noise = ctx.createBuffer(1, Math.max(1, Math.floor(rate * 3)), rate);
      const samples = noise.getChannelData(0);
      let seed = 24680;
      for (let i = 0; i < samples.length; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        samples[i] = seed / 2147483648 - 1;
      }
      rig = { ctx, out, noise, running: new Map() };
    } catch {
      rig = null;
    }
    return rig;
  };

  const layer = (r: Rig, name: string): Running | null => {
    const made = r.running.get(name);
    if (made) return made;
    const spec = layers[name];
    if (spec === undefined) return null;
    try {
      const { kind, pan, tone } = specOf(spec);
      const gain = r.ctx.createGain();
      gain.gain.value = 0;
      let panner: StereoPannerNode | null = null;
      if (typeof r.ctx.createStereoPanner === 'function') {
        panner = r.ctx.createStereoPanner();
        panner.pan.value = pans.get(name) ?? pan;
        gain.connect(panner);
        panner.connect(r.out);
      } else gain.connect(r.out);
      const tick = build(r, kind, tone, gain, names.indexOf(name) * 7919 + 17);
      const running: Running = { gain, panner, ...(tick ? { tick } : {}) };
      r.running.set(name, running);
      return running;
    } catch {
      return null;
    }
  };

  const tick = (): void => {
    if (!rig) return;
    const now = rig.ctx.currentTime;
    for (const [name, running] of rig.running) {
      if ((levels[name] ?? 0) > 0) running.tick?.(now);
    }
  };

  const apply = (seconds: number): void => {
    const r = ready();
    if (!r) return;
    const now = r.ctx.currentTime;
    for (const name of names) {
      const to = levels[name] ?? 0;
      // a layer nobody has heard yet isn't built just to be silent
      const running = to > 0 ? layer(r, name) : (r.running.get(name) ?? null);
      if (!running) continue;
      try {
        running.gain.gain.cancelScheduledValues(now);
        running.gain.gain.setTargetAtTime(to, now, Math.max(0.01, seconds / 3));
      } catch {
        /* stays as loud as it was */
      }
    }
    timer ??= setInterval(tick, 250);
  };

  return {
    get levels() {
      return levels;
    },
    set: (asked, seconds = 2.5) => {
      levels = mixOf(names, asked);
      apply(seconds);
    },
    pan: (name, to) => {
      const side = Math.max(-1, Math.min(1, to));
      pans.set(name, side);
      const running = rig?.running.get(name);
      if (!rig || !running?.panner) return;
      try {
        running.panner.pan.setTargetAtTime(side, rig.ctx.currentTime, 0.2);
      } catch {
        /* stays where it was */
      }
    },
    volume: (to, seconds = 0.5) => {
      level = Math.max(0, Math.min(1, to));
      if (!rig) return;
      try {
        rig.out.gain.setTargetAtTime(level, rig.ctx.currentTime, Math.max(0.01, seconds / 3));
      } catch {
        /* stays as loud as it was */
      }
    },
    hush: (seconds = 2) => {
      levels = mixOf(names, {});
      apply(seconds);
    },
  };
}
