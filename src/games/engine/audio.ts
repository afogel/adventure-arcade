/**
 * Bleeps and bloops: one shared Web Audio context, created on the first user gesture.
 * Every game makes its sound effects out of `beep`.
 */
import { orDefault } from './draw';
import { engineT } from './i18n';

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
    muted = !muted;
    show();
  };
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
