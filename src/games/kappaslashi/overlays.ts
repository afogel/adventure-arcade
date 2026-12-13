// Kappaslashi's HTML overlays: which one shows, the big picture behind them, the "picture first,
// then words" entrance, and small helpers for building their contents.
import { byId } from '../engine/dom';
import { t } from './i18n';
import { STORY_ART } from './assets.js';
import { reduceMotion, stage } from './screen';

export function imgEl(id: string): HTMLImageElement {
  const element = byId(id);
  if (!(element instanceof HTMLImageElement))
    throw new Error(`Kappaslashi: #${id} is not an <img>`);
  return element;
}

const OVERLAYS = [
  'title',
  'cutscene',
  'pick',
  'street',
  'shop',
  'result',
  'confirm',
  'door',
  'over',
] as const;
export type Overlay = (typeof OVERLAYS)[number];

export function hideOverlays(): void {
  for (const id of OVERLAYS) byId(id).hidden = true;
  byId('peek').hidden = true;
  setPeek(false);
  endWait();
}

/* ---------- pictures first, then words ---------- */

/** Seconds a new picture has the screen to itself before the text slides up over it. */
export const ARRIVE_BEAT = 0.7;
/** The big picture behind each text sheet (the others have the street or the shop behind). */
export const BACKDROPS: Partial<Record<Overlay, string>> = {
  title: STORY_ART.map,
  pick: STORY_ART.admire,
};

/** Shows `art` as the big picture behind the text (or takes it away), restarting its slow push-in. */
export function setBackdrop(art: string | null): void {
  const backdrop = byId('backdrop');
  backdrop.hidden = art === null;
  if (art === null) return;
  const picture = imgEl('backdropArt');
  if (picture.getAttribute('src') === art) return;
  picture.src = art;
  picture.classList.remove('push');
  picture.getBoundingClientRect(); // makes the browser notice the class came off
  picture.classList.add('push');
}

/** With reduced motion, the picture is shown a little longer, as nothing moves to draw the eye. */
const ARRIVE_BEAT_STILL = 1;
let waitTimer = 0;

/** The text that was waiting for its picture appears now. */
export function endWait(): void {
  window.clearTimeout(waitTimer);
  for (const id of OVERLAYS) byId(id).classList.remove('wait');
}

/** Plays the "picture first, then the text slides up" entrance on `overlay`. */
export function arrive(overlay: HTMLElement): void {
  if (reduceMotion) {
    // no sliding: the picture still gets its beat, then the text simply appears
    overlay.classList.add('wait');
    window.clearTimeout(waitTimer);
    waitTimer = window.setTimeout(endWait, ARRIVE_BEAT_STILL * 1000);
    return;
  }
  overlay.classList.remove('arrive');
  overlay.getBoundingClientRect(); // so the entrance plays again
  overlay.classList.add('arrive');
}

/** ART in the corner: the text steps aside so you can see the whole picture; any tap brings it back. */
export function setPeek(on: boolean): void {
  stage.classList.toggle('peek', on);
  byId('peekHint').hidden = !on;
  byId('peek').textContent = t(on ? 'TEXT' : 'ART');
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls = '',
  text?: string,
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (cls !== '') element.className = cls;
  if (text !== undefined) element.textContent = text;
  return element;
}

/** appendChild, because the Workers types shadow Element.append */
export function add(parent: Node, ...kids: Node[]): void {
  for (const kid of kids) parent.appendChild(kid);
}

export function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const buttonEl = el('button', cls, text);
  buttonEl.type = 'button';
  buttonEl.addEventListener('click', onClick);
  return buttonEl;
}
