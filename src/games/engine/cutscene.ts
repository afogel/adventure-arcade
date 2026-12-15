/**
 * A cutscene: full-screen pictures with the words on top, a tap to turn the page.
 *
 * Each page is a picture that drifts slowly across the screen, with a line saying where it is, a
 * name and a few sentences of story. The words fade away by themselves once there has been time
 * to read them, so the whole picture shows. A tap while the words are up fades them first, holds
 * on the bare picture for a beat and then turns the page; a tap on the bare picture turns the
 * page at once. Turning the last page ends the cutscene. A SKIP button in the corner ends it from
 * any page.
 *
 * The page needs `<link rel="stylesheet" href="../engine/cutscene.css" />` and an empty
 * `<div id="cut" hidden></div>` inside `#stage`; the rest of the markup is made here. In the
 * game:
 *
 *   const intro = cutscene({ pages: INTRO, label: t('Ariel and Arielle in Kyoto'), onEnd: startGame });
 *   intro.start();             // when the level is picked
 *   intro.update(dt);          // every frame, in the game's update
 *   intro.tap();               // from the game's own Enter and Space keys (clicks are wired here)
 *   intro.skip();              // from the game's own Escape key (the SKIP button is wired here)
 */
import { byId } from './dom';
import { prefersReducedMotion } from './draw';
import { waterPass, type WaterPass } from './water';
import { engineT } from './i18n';

/** One page of a cutscene. */
export interface CutscenePage {
  /** The small line above the name: where this is. */
  place: string;
  name: string;
  story: string;
  /** The picture, as a data URI, or a function that makes it the first time the page is shown. */
  picture: string | (() => string);
  /**
   * Where the picture drifts from and to, as percentages across it (0 is its left edge at the
   * screen's left edge, 100 its right edge at the screen's right), when it is wider than the
   * screen.
   */
  pan: readonly [from: number, to: number];
  /**
   * Where the picture's water is, for ripples: a mask as a data URI, the same shape as the
   * picture, white on water and black elsewhere. See engine/water.ts.
   */
  water?: string;
  /** How many leaves drift down across the picture (up to 12). Default none. */
  leaves?: number;
}

export interface CutsceneOptions {
  /** The pages, in order. */
  pages: readonly CutscenePage[];
  /**
   * Called when the last page is turned, or the cutscene is skipped. The cutscene is already
   * hidden and `showing` is false by then. Not called by `close`.
   */
  onEnd: () => void;
  /** Called as each page comes up, the first one included: the place for a page-turn sound. */
  onPage?: (index: number) => void;
  /**
   * Called for each tap that does something, before it does it: the place for a tap sound.
   * `turning` is false when the tap fades the words (the page turns a beat later) and true when
   * the words were already gone and the tap turns the page at once. Taps during the beat between
   * the words fading and the page turning do nothing and are not reported.
   */
  onTap?: (turning: boolean) => void;
  /** The cutscene's element. Default: the element with the id `cut`. */
  root?: HTMLElement;
  /**
   * Whether a click on the cutscene is a tap. Default true. A game whose click on the cutscene
   * has to do more than turn the page passes false, listens for the click itself and calls `tap`.
   */
  taps?: boolean;
  /** What the pictures show, for screen readers. Only used when the markup is made here. */
  label?: string;
  /** Seconds a page's words stay up before they fade by themselves. Default 8. */
  wordsSeconds?: number;
  /** Seconds the bare picture holds after a tap, before the page turns. Default 1.1. */
  beatSeconds?: number;
  /**
   * Which end of its drift a picture rests at for players who asked for less motion.
   * Default 'to': where the drift would have ended.
   */
  still?: 'from' | 'to';
}

export interface Cutscene {
  /** Shows page `index` (default: the first). Past the last page, ends the cutscene. */
  start: (index?: number) => void;
  /** A tap, or the Enter or Space key. Does nothing while the cutscene isn't showing. */
  tap: () => void;
  /** Call once a frame with the seconds gone by. Does nothing while the cutscene isn't showing. */
  update: (dt: number) => void;
  /**
   * Ends the cutscene from whatever page is showing, as turning the last page does: `onEnd` is
   * called. The SKIP button does this; so should the game's Escape key. Does nothing while the
   * cutscene isn't showing.
   */
  skip: () => void;
  /** Puts the cutscene away without calling `onEnd`: for when a game starts over. */
  close: () => void;
  /** The page that is showing, or -1 while the cutscene isn't. */
  readonly page: number;
  /** True while a page is showing. */
  readonly showing: boolean;
}

/** `<tag id="id">` inside `parent`. */
function child(parent: HTMLElement, tag: string, id: string): HTMLElement {
  const element = document.createElement(tag);
  element.id = id;
  parent.appendChild(element);
  return element;
}

/** The markup of a cutscene, for a page that only has the empty `#cut`. */
function build(root: HTMLElement, label: string): void {
  const art = child(root, 'div', 'cut-art');
  art.setAttribute('role', 'img');
  if (label !== '') art.setAttribute('aria-label', label);
  const words = child(root, 'div', 'cut-words');
  child(words, 'p', 'cut-place');
  child(words, 'h1', 'cut-name');
  child(words, 'p', 'cut-story');
  const next = child(root, 'p', 'cut-next');
  child(next, 'span', 'cut-dots');
  const prompt = document.createElement('span');
  prompt.className = 'blink';
  prompt.textContent = engineT('TAP TO GO ON');
  next.appendChild(prompt);
  const skip = child(root, 'button', 'cut-skip');
  skip.setAttribute('type', 'button');
  skip.textContent = `${engineT('SKIP')} »`;
}

/** Sets a cutscene up on the page. Nothing shows until `start`. */
export function cutscene(options: CutsceneOptions): Cutscene {
  const { pages, onEnd, onPage, onTap } = options;
  const root = options.root ?? byId('cut');
  const wordsSeconds = options.wordsSeconds ?? 8;
  const beatSeconds = options.beatSeconds ?? 1.1;
  if (root.childElementCount === 0) build(root, options.label ?? '');
  const place = byId('cut-place'),
    name = byId('cut-name'),
    story = byId('cut-story'),
    dots = byId('cut-dots'),
    art = byId('cut-art');
  art.style.setProperty('--still', `var(--${options.still ?? 'to'})`);

  // Pages with water or leaves are redrawn every frame on a canvas over the still picture
  // (engine/water.ts). Not for players who asked for less motion, not without WebGL, and not
  // under automation unless #shade is in the address, so recordings don't depend on a GPU.
  // It is set up the first time a page asks for it, so a cutscene of plain pictures never
  // touches WebGL.
  let liveCanvas: HTMLCanvasElement | null = null;
  let live: WaterPass | null | undefined;
  const liveLayer = (): WaterPass | null => {
    if (live !== undefined) return live;
    const automated = navigator.webdriver && !location.hash.includes('shade');
    if (prefersReducedMotion() || automated) return (live = null);
    const canvas = document.createElement('canvas');
    canvas.id = 'cut-live';
    canvas.hidden = true;
    live = waterPass(canvas);
    if (live !== null) {
      art.appendChild(canvas);
      liveCanvas = canvas;
    }
    return live;
  };
  /** Loaded images, by their data URI. */
  const images = new Map<string, HTMLImageElement>();
  const imageOf = (src: string): Promise<HTMLImageElement> => {
    const known = images.get(src);
    if (known?.complete === true) return Promise.resolve(known);
    const image = known ?? new Image();
    images.set(src, image);
    return new Promise((resolve) => {
      image.addEventListener('load', () => {
        resolve(image);
      });
      if (known === undefined) image.src = src;
    });
  };
  /** Seconds the live picture has been moving, and how many leaves are in it. */
  let liveTime = 0,
    liveLeaves = 0,
    liveShowing = false;

  /** The page that is showing, or -1. */
  let page = -1;
  /** Seconds this page has been up. */
  let age = 0;
  /** Counts down the beat between the words fading and the page turning; below 0 otherwise. */
  let leaving = -1;
  /** The pictures made so far, for pages whose picture is a function. */
  const pictures: string[] = [];

  const close = (): void => {
    page = -1;
    root.hidden = true;
  };

  const show = (index: number): void => {
    const shown = pages[index];
    if (shown === undefined) {
      close();
      onEnd();
      return;
    }
    page = index;
    place.textContent = shown.place;
    name.textContent = shown.name;
    story.textContent = shown.story;
    dots.replaceChildren(
      ...pages.map((_, at) => {
        const dot = document.createElement('span');
        dot.textContent = at === index ? '■ ' : '□ ';
        if (at === index) dot.className = 'on';
        return dot;
      }),
    );
    // a new picture, and its drift and the words' fade start over
    const made = shown.picture;
    const picture = (pictures[index] ??= typeof made === 'string' ? made : made());
    art.style.backgroundImage = `url(${picture})`;
    art.style.setProperty('--from', `${String(shown.pan[0])}%`);
    art.style.setProperty('--to', `${String(shown.pan[1])}%`);
    if (liveCanvas !== null) liveCanvas.hidden = true;
    liveShowing = false;
    if (shown.water !== undefined || (shown.leaves ?? 0) > 0) {
      const layer = liveLayer();
      const canvas = liveCanvas;
      if (layer !== null && canvas !== null)
        void Promise.all([
          imageOf(picture),
          shown.water === undefined ? Promise.resolve(null) : imageOf(shown.water),
        ]).then(([image, mask]) => {
          if (page !== index) return; // the page was turned while they loaded
          layer.load(image, mask);
          liveLeaves = shown.leaves ?? 0;
          layer.render(liveTime, liveLeaves);
          canvas.hidden = false;
          liveShowing = true;
        });
    }
    root.hidden = true;
    root.classList.remove('clear');
    root.getBoundingClientRect(); // makes the browser notice, so the drift starts from the top
    root.hidden = false;
    age = 0;
    leaving = -1;
    onPage?.(index);
  };

  const tap = (): void => {
    if (page < 0 || leaving >= 0) return;
    const turning = root.classList.contains('clear');
    onTap?.(turning);
    if (turning) show(page + 1);
    else {
      root.classList.add('clear');
      leaving = beatSeconds;
    }
  };

  const skip = (): void => {
    if (page < 0) return;
    close();
    onEnd();
  };

  if (options.taps !== false) root.addEventListener('click', tap);
  // The SKIP button, when the page has one. Its click stops there, so it isn't also a tap.
  document.getElementById('cut-skip')?.addEventListener('click', (event) => {
    event.stopPropagation();
    skip();
  });

  return {
    start: (index = 0) => {
      show(index);
    },
    tap,
    update: (dt) => {
      if (page < 0) return;
      if (live && liveShowing) {
        liveTime += dt;
        live.render(liveTime, liveLeaves);
      }
      // the words clear by themselves once there has been time to read them
      age += dt;
      if (age > wordsSeconds) root.classList.add('clear');
      if (leaving >= 0) {
        leaving -= dt;
        if (leaving < 0) show(page + 1);
      }
    },
    skip,
    close,
    get page(): number {
      return page;
    },
    get showing(): boolean {
      return page >= 0;
    },
  };
}
