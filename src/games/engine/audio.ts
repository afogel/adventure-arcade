/**
 * Bleeps and bloops: one shared Web Audio context, created on the first user gesture.
 * Every game makes its sound effects out of `beep`.
 *
 * Everything plays through one master volume (`audioOutput`), which the mute button turns all
 * the way down: muting also silences the beeps that were already on their way. The choice is
 * kept on the device, so a player who muted one game finds the next one muted too.
 */
import { engineT } from './i18n';

type AudioCtor = typeof AudioContext;

/** Where the mute choice is kept: '1' while muted, nothing otherwise. The same in every game. */
export const MUTED_KEY = 'arcade.muted';

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false; // private mode: every visit starts with the sound on
  }
}

function keepMuted(): void {
  try {
    if (muted) localStorage.setItem(MUTED_KEY, '1');
    else localStorage.removeItem(MUTED_KEY);
  } catch {
    /* private mode: the choice lasts as long as the page */
  }
}

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let muted = readMuted();

/** Turns the master volume all the way down or back up, to match `muted`. */
function setMasterVolume(): void {
  if (!ac || !master) return;
  try {
    // dropping an earlier change first, so quick presses of the button can't pile up
    master.gain.cancelScheduledValues(ac.currentTime);
    master.gain.setValueAtTime(muted ? 0 : 1, ac.currentTime);
  } catch {
    /* stays as it was */
  }
}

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
  if (!ac) return;
  try {
    master = ac.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ac.destination);
  } catch {
    master = null; // beeps then go straight to the speakers, and muting only stops new ones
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

/** `value` when it is a real number (0 included); `fallback` when it is left out or NaN. */
function given(value: number | undefined, fallback: number): number {
  return value === undefined || Number.isNaN(value) ? fallback : value;
}

/**
 * One tone.
 * @param f frequency in Hz
 * @param d duration in seconds
 * @param type oscillator shape (default square)
 * @param v volume (default .07 when left out; 0 or less plays nothing)
 * @param slide Hz to glide by over the duration (default 0: a steady note)
 * @param delay seconds from now (default 0)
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
  const volume = given(v, 0.07);
  if (volume <= 0) return; // silence, asked for by name
  const glide = given(slide, 0);
  try {
    const t = ac.currentTime + given(delay, 0);
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = type ?? 'square';
    o.frequency.setValueAtTime(f, t);
    if (glide !== 0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + glide), t + d);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g);
    g.connect(master ?? ac.destination);
    o.start(t);
    o.stop(t + d + 0.03);
  } catch {
    /* a dropped bleep is fine */
  }
}

/** True while the player has the sound off. */
export function isMuted(): boolean {
  return muted;
}

/** Turns the sound off or on, remembers the choice on the device and shows it on the button. */
export function setMuted(value: boolean): void {
  muted = value;
  keepMuted();
  setMasterVolume();
  for (const show of buttons) show();
}

/** Every mute button on the page shows the same thing. */
const buttons: (() => void)[] = [];

const SPEAKER = 'M1 4h3v4H1zM4 3h1v6H4zM5 2h1v8H5zM6 1h1v10H6z';
const RINGING = 'M9 5h1v2H9zM11 3h1v6h-1zM13 1h1v10h-1z';
const CROSSED =
  'M9 3h1v1H9zM10 4h1v1h-1zM11 5h1v2h-1zM12 4h1v1h-1zM13 3h1v1h-1zM10 7h1v1h-1zM9 8h1v1H9zM12 7h1v1h-1zM13 8h1v1h-1z';

/** A pixel speaker as a CSS image: `extra` is drawn beside it in `colour`. */
function speakerImage(extra: string, colour: string): string {
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 12' shape-rendering='crispEdges'>` +
    `<path fill='#fff' d='${SPEAKER}'/><path fill='${colour}' d='${extra}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * The look of the mute button, the same in every game: a speaker, ringing while the sound is on
 * and crossed out while it is muted. The button keeps its own size, border and place; its words
 * (SND or OFF) stay in the page for screen readers and are only hidden from view.
 */
function muteStyle(): void {
  if (document.getElementById('arcade-mute-style')) return;
  const style = document.createElement('style');
  style.id = 'arcade-mute-style';
  style.textContent =
    `.arcade-mute{color:transparent!important;text-shadow:none!important;` +
    `background-image:${speakerImage(RINGING, '#fff')}!important;` +
    `background-repeat:no-repeat!important;background-position:center!important;` +
    `background-size:auto 62%!important;image-rendering:pixelated}` +
    `.arcade-mute.muted{background-image:${speakerImage(CROSSED, '#ff8fa3')}!important;` +
    `border-color:#ff8fa3!important}`;
  document.head.appendChild(style);
}

/**
 * Wires up the mute button. Returns the toggle, for the M key.
 * The button swallows its own pointer events so pressing it never counts as a game tap.
 */
export function muteButton(el: HTMLElement): () => void {
  muteStyle();
  el.classList.add('arcade-mute');
  const show = (): void => {
    el.textContent = muted ? 'OFF' : 'SND';
    el.classList.toggle('muted', muted);
    el.setAttribute('aria-label', engineT(muted ? 'Turn the sound on' : 'Mute the sound'));
  };
  const toggle = (): void => {
    setMuted(!muted);
  };
  buttons.push(show);
  show();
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

/**
 * Where a game's own sounds should go instead of `audioContext().destination`: the master
 * volume, which the mute button turns down, so music connected here needs no muting of its own.
 * Null until `initAudio` (and in the rare browser that has a context but no gain node; connect to
 * the context's destination then).
 */
export function audioOutput(): AudioNode | null {
  return master;
}
