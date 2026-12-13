// Uniqlost: what's what: the picture and the words of each thing on the floor, the key and the goal bar.
import { context2d, byId } from '../engine/dom';
import { t } from './i18n';
import { drawIcon } from './icons';
import { TILE } from './config';
import type { MarkKind } from './types';
import { currentMap, game } from './state';
import { goalbar } from './page';
import { exitOpen } from './floor';

/* ---------- what's what ----------
   Every marker on the floor has a picture (drawn as in the game) and a few words: in the key on the title
   screen and stage cards, in the goal bar, and floating over it the first time it comes into view in a run. */

/* A price tag as on the floor, centred on (centreX, centreY), `unit` pixels per floor pixel. */
export function drawTagMark(
  context: CanvasRenderingContext2D,
  centreX: number,
  centreY: number,
  unit: number,
  onSale: boolean,
): void {
  context.fillStyle = '#1a1020';
  context.fillRect(centreX - 3 * unit, centreY - 3 * unit, 6 * unit, 6 * unit);
  context.fillStyle = onSale ? '#ff5aa0' : '#ffd84a';
  context.fillRect(centreX - 2 * unit, centreY - 2 * unit, 4 * unit, 4 * unit);
  context.fillStyle = '#fff6c0';
  context.fillRect(centreX - 2 * unit, centreY - 2 * unit, 2 * unit, 2 * unit);
}
/* A tile of floor with a tint, for the key's pictures. */
function keyTile(context: CanvasRenderingContext2D, tint?: string): void {
  context.fillStyle = '#e8c896';
  context.fillRect(0, 0, TILE, TILE);
  context.fillStyle = '#d8b480';
  context.fillRect(0, TILE - 2, TILE, 2);
  context.fillRect(TILE - 2, 0, 2, TILE);
  if (tint !== undefined) {
    context.fillStyle = tint;
    context.fillRect(2, 2, TILE - 4, TILE - 4);
  }
}
function keyGlow(context: CanvasRenderingContext2D, colour: string): void {
  context.fillStyle = colour;
  context.beginPath();
  context.arc(16, 17, 14, 0, Math.PI * 2);
  context.fill();
}
interface Mark {
  label: string;
  /** what the first-sighting bubble says, if not the label */
  tip?: () => string;
  draw: (context: CanvasRenderingContext2D) => void;
}
export const MARKS: Readonly<Record<MarkKind, Mark>> = {
  tag: {
    label: t('PRICE TAG: pick up all'),
    draw: (context) => {
      keyTile(context);
      drawTagMark(context, 16, 16, 2.4, false);
    },
  },
  her: {
    label: t('ARIELLE: find her'),
    draw: (context) => {
      keyTile(context);
      drawIcon(context, 'heart', 5, 5, 22);
    },
  },
  exit: {
    label: t('EXIT: opens once tags are gone'),
    tip: () =>
      t(exitOpen() ? '{exit} IS OPEN: GO!' : '{exit}: OPENS ONCE TAGS ARE GONE', {
        exit: t(currentMap().exitLabel),
      }),
    draw: (context) => {
      keyTile(context, 'rgba(255,90,90,.45)');
      drawIcon(context, 'lock', 7, 6, 18);
    },
  },
  phones: {
    label: t('HEADPHONES: scare shoppers'),
    draw: (context) => {
      keyTile(context);
      keyGlow(context, 'rgba(127,208,255,.6)');
      drawIcon(context, 'phones', 5, 6, 22);
    },
  },
  luck: {
    label: t('LUCKY BAG: grab, then pay'),
    draw: (context) => {
      keyTile(context);
      keyGlow(context, 'rgba(255,216,74,.45)');
      drawIcon(context, 'luck', 4, 3, 24);
    },
  },
  till: {
    label: t('TILL: pay for bags here'),
    draw: (context) => {
      keyTile(context, 'rgba(140,220,90,.6)');
      drawIcon(context, 'coin', 7, 7, 18);
    },
  },
  warp: {
    label: t('SHORTCUT: step in'),
    draw: (context) => {
      keyTile(context, 'rgba(170,120,255,.5)');
      context.fillStyle = '#1a1020';
      context.beginPath();
      context.moveTo(26, 16);
      context.lineTo(10, 6);
      context.lineTo(10, 26);
      context.fill();
      context.fillStyle = '#e0ccff';
      context.beginPath();
      context.moveTo(22, 16);
      context.lineTo(12, 10);
      context.lineTo(12, 22);
      context.fill();
    },
  },
  bonus: {
    label: t('BONUS ITEM: grab it fast'),
    draw: (context) => {
      keyTile(context);
      context.fillStyle = '#1a1020';
      context.beginPath();
      context.arc(16, 16, 14, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd84a';
      context.beginPath();
      context.arc(16, 16, 12, 0, Math.PI * 2);
      context.fill();
      drawIcon(context, 'tee', 7, 7, 18);
    },
  },
};
/** The markers in the order first sightings check them. */
export const MARK_KINDS: readonly MarkKind[] = [
  'tag',
  'her',
  'exit',
  'phones',
  'luck',
  'till',
  'warp',
  'bonus',
];
/** A marker's picture, or one that isn't a marker of its own: the exit once it's open. */
type PictureKind = MarkKind | 'exitOpen';
function drawOpenExitPicture(context: CanvasRenderingContext2D): void {
  keyTile(context, 'rgba(80,220,120,.6)');
  drawIcon(context, 'exit', 5, 5, 22);
}
const markPics = new Map<PictureKind, string>();
/* A picture, as an image URL (drawn once, then kept). */
function markPic(kind: PictureKind): string {
  let url = markPics.get(kind);
  if (url === undefined) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = TILE * 2;
    const context = context2d(canvas);
    context.imageSmoothingEnabled = false;
    context.scale(2, 2);
    if (kind === 'exitOpen') drawOpenExitPicture(context);
    else MARKS[kind].draw(context);
    url = canvas.toDataURL();
    markPics.set(kind, url);
  }
  return url;
}
function markImg(kind: PictureKind): string {
  return `<img alt="" src="${markPic(kind)}">`;
}
export function keyHtml(kinds: readonly MarkKind[]): string {
  return kinds
    .map((kind) => `<div>${markImg(kind)}<span>${MARKS[kind].label}</span></div>`)
    .join('');
}
byId('titleKey').innerHTML = keyHtml([
  'tag',
  'exit',
  'phones',
  'luck',
  'till',
  'warp',
  'bonus',
  'her',
]);

/* The goal bar: what to do next, in words. */
let goalbarHtml = '';
export function updateGoalbar(): void {
  if (!game.map || game.gameState === 'title' || game.gameState === 'over') return;
  const open = exitOpen();
  let html: string;
  if (open)
    html = `${markImg('exitOpen')}<span>${t('{exit} OPEN: RUN!', { exit: t(game.map.exitLabel) })}</span>`;
  else {
    const parts: string[] = [];
    if (game.tagCount)
      parts.push(
        `${markImg('tag')}<span>${t(game.tagCount === 1 ? '{n} TAG' : '{n} TAGS', { n: game.tagCount })}</span>`,
      );
    if (game.her && !game.her.found)
      parts.push(`${markImg('her')}<span>${t('FIND ARIELLE')}</span>`);
    html = `${parts.join('<span>+</span>')}<span>${t('THEN')}</span>${markImg('exit')}<span>${t(game.map.exitLabel)}</span>`;
  }
  if (game.bagsHeld)
    html += `<span class="bags">${markImg('till')} ${t(game.bagsHeld === 1 ? 'PAY: {n} BAG' : 'PAY: {n} BAGS', { n: game.bagsHeld })}</span>`;
  if (html === goalbarHtml) return;
  goalbarHtml = html;
  goalbar.innerHTML = html;
  goalbar.classList.toggle('open', open);
}
