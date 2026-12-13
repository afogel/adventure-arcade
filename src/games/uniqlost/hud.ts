// Uniqlost: the strip along the top: hearts, score, time and what is left to do.
import { context2d } from '../engine/dom';
import { t } from './i18n';
import { drawIcon } from './icons';
import type { IconName } from './icons';
import { MAX_HEARTS } from './config';
import { game } from './state';
import { reduceMotion, FONT, hudCanvas, hudCtx } from './page';
import { exitOpen } from './floor';
import { drawTagMark } from './marks';

/** A box in the goals strip (its picture, whether it's done, whether it's the thing to do now), or an arrow. */
type GoalStripItem =
  | { arrow: true }
  | { arrow: false; icon: 'tag' | IconName; done: boolean; now: boolean; count: number };
/* The stage's goals as a strip, centred on a width x height canvas at `unit` device pixels per pixel: tags left
   (counting down), Arielle on the street, then the exit. For the HUD and the stage card. */
export function drawGoals(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  unit: number,
): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, width, height);
  context.imageSmoothingEnabled = false;
  const boxSize = Math.min(24 * unit, height - 12 * unit);
  const gap = boxSize * 0.45;
  const items: GoalStripItem[] = [];
  const open = exitOpen();
  const blink = reduceMotion || Math.floor(game.clock * 3) % 2 !== 0;
  items.push({
    arrow: false,
    icon: 'tag',
    done: game.tagCount === 0,
    now: game.tagCount > 0,
    count: game.tagCount,
  });
  if (game.her)
    items.push({
      arrow: false,
      icon: 'heart',
      done: game.her.found,
      now: !game.her.found,
      count: 0,
    });
  items.push({ arrow: true });
  items.push({ arrow: false, icon: open ? 'exit' : 'lock', done: false, now: open, count: 0 });
  context.font = `${String(Math.round(10 * unit))}px ${FONT}`;
  let stripWidth = 0;
  for (const item of items) {
    stripWidth += item.arrow
      ? gap + 4 * unit
      : boxSize + gap + (item.count ? context.measureText(String(item.count)).width + 4 * unit : 0);
  }
  let x = (width - stripWidth) / 2;
  const y = (height - boxSize) / 2;
  for (const item of items) {
    if (item.arrow) {
      context.fillStyle = '#8a7a70';
      context.beginPath();
      context.moveTo(x, y + boxSize / 2 - 4 * unit);
      context.lineTo(x + gap, y + boxSize / 2);
      context.lineTo(x, y + boxSize / 2 + 4 * unit);
      context.fill();
      x += gap + 4 * unit;
      continue;
    }
    context.fillStyle = item.now && blink ? '#ffd84a' : '#000';
    context.fillRect(x - 2 * unit, y - 2 * unit, boxSize + 4 * unit, boxSize + 4 * unit);
    context.fillStyle = item.done ? '#3a5a2a' : '#3a2622';
    context.fillRect(x, y, boxSize, boxSize);
    context.globalAlpha = item.done ? 0.55 : 1;
    if (item.icon === 'tag')
      drawTagMark(context, x + boxSize / 2, y + boxSize / 2, boxSize / 10, false);
    else drawIcon(context, item.icon, x + 2 * unit, y + 2 * unit, boxSize - 4 * unit);
    context.globalAlpha = 1;
    if (item.done) {
      // a tick
      context.strokeStyle = '#8fd14f';
      context.lineWidth = 3 * unit;
      context.beginPath();
      context.moveTo(x + 4 * unit, y + boxSize * 0.55);
      context.lineTo(x + boxSize * 0.42, y + boxSize - 5 * unit);
      context.lineTo(x + boxSize - 3 * unit, y + 4 * unit);
      context.stroke();
    }
    x += boxSize + gap;
    if (item.count) {
      context.fillStyle = '#ffd84a';
      context.textAlign = 'left';
      context.textBaseline = 'middle';
      context.fillText(String(item.count), x - gap + 4 * unit, y + boxSize / 2);
      x += context.measureText(String(item.count)).width + 4 * unit;
    }
  }
}
/* The HUD bar: stage, hearts, the goals strip (drawn at full resolution on a scratch canvas) and the score. */
const scratch = document.createElement('canvas');
export function drawHud(): void {
  const deviceWidth = hudCanvas.width;
  const deviceHeight = hudCanvas.height;
  const context = hudCtx;
  if (!deviceWidth || !deviceHeight) return;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, deviceWidth, deviceHeight);
  if (game.gameState === 'title' || !game.map) return;
  const unit = game.pixelRatio;
  const width = deviceWidth / unit;
  const height = deviceHeight / unit;
  context.setTransform(unit, 0, 0, unit, 0, 0);
  context.textBaseline = 'middle';
  const small = width < 520;
  const fontSize = small ? 8 : 10;
  context.font = `${String(fontSize)}px ${FONT}`;
  context.textAlign = 'left';
  context.fillStyle = '#ffd84a';
  context.fillText(
    small ? t('ST{n}', { n: game.stage + 1 }) : t('STAGE {n}/4', { n: game.stage + 1 }),
    8,
    height / 2 - (small ? 8 : 0),
  );
  for (let heart = 0; heart < MAX_HEARTS; heart++) {
    context.globalAlpha = heart < game.hearts ? 1 : 0.25;
    drawIcon(
      context,
      'heart',
      (small ? 6 : 110) + heart * 15,
      small ? height / 2 + 2 : height / 2 - 8,
      16,
    );
  }
  context.globalAlpha = 1;
  context.textAlign = 'right';
  context.fillStyle = '#fff6e6';
  context.font = `${String(small ? 9 : 12)}px ${FONT}`;
  context.fillText(String(game.score).padStart(6, '0'), width - 52, height / 2);
  const stripLeft = small ? 56 : 164;
  const stripRight = width - (small ? 114 : 140);
  const stripWidth = stripRight - stripLeft;
  const scratchWidth = Math.max(1, Math.round(stripWidth * unit));
  const scratchHeight = Math.round(height * unit);
  if (scratch.width !== scratchWidth) scratch.width = scratchWidth;
  if (scratch.height !== scratchHeight) scratch.height = scratchHeight;
  drawGoals(context2d(scratch), scratchWidth, scratchHeight, unit);
  context.drawImage(scratch, stripLeft, 0, stripWidth, height);
}
