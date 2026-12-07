/**
 * Bleeps and bloops: one shared Web Audio context, created on the first user gesture.
 * Every game makes its sound effects out of `beep`.
 */
import { orDefault } from './draw';

type AudioCtor = typeof AudioContext;

let ac: AudioContext | null = null;
let muted = false;

/** Creates the audio context. Call it from a user gesture (browsers refuse otherwise). */
export function initAudio(): void {
  if (ac) return;
  try {
    const w = window as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
    const Ctor = w.AudioContext ?? w.webkitAudioContext;
    ac = Ctor === undefined ? null : new Ctor();
  } catch {
    ac = null;
  }
}

/** `initAudio`, then wakes the context up if the browser suspended it. */
export function unlockAudio(): void {
  initAudio();
  try {
    // iPhones silence Web Audio when the ringer switch is off unless the page says it is playing
    // media; where the browser has this setting, ask for that.
    const session = (navigator as { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  } catch {
    /* older browsers: the ringer switch decides */
  }
  // 'suspended' before the first gesture; iOS also 'interrupted' after a call or a lock
  if (ac && ac.state !== 'running') {
    try {
      void ac.resume();
    } catch {
      /* stays silent */
    }
  }
}

/**
 * One tone.
 * @param f frequency in Hz
 * @param d duration in seconds
 * @param type oscillator shape (default square)
 * @param v volume (default .07)
 * @param slide Hz to glide by over the duration
 * @param delay seconds from now
 */
export function beep(
  f: number,
  d: number,
  type?: OscillatorType,
  v?: number,
  slide?: number,
  delay?: number,
): void {
  if (!ac || muted) return;
  try {
    const t = ac.currentTime + orDefault(delay, 0);
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type ?? 'square';
    o.frequency.setValueAtTime(f, t);
    if (orDefault(slide, 0) !== 0)
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f + orDefault(slide, 0)), t + d);
    g.gain.setValueAtTime(orDefault(v, 0.07), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(ac.destination);
    o.start(t);
    o.stop(t + d + 0.03);
  } catch {
    /* a dropped bleep is fine */
  }
}

export function isMuted(): boolean {
  return muted;
}

/**
 * Wires up the SND/OFF button. Returns the toggle, for the M key.
 * The button swallows its own pointer events so pressing it never counts as a game tap.
 */
export function muteButton(el: HTMLElement): () => void {
  const toggle = (): void => {
    muted = !muted;
    el.textContent = muted ? 'OFF' : 'SND';
  };
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    toggle();
    el.blur();
  });
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
  });
  return toggle;
}

/** The shared audio context (null until `initAudio`), for games that make their own music. */
export function audioContext(): AudioContext | null {
  return ac;
}
