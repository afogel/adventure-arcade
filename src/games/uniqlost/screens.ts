// Uniqlost: the screens between stages: the stage card and the end of the run.
import { byId, itemAt, context2d, canvasById } from '../engine/dom';
import { initAudio } from '../engine/audio';
import { reportScore, levelLabel } from '../engine/arcade';
import { t } from './i18n';
import { STAGE_SUBTITLES, LAST_STAGE, STARS, MAX_SCORE, BAG_KINDS } from './config';
import type { BagContent } from './config';
import type { GameState, MarkKind } from './types';
import { currentMap, bestStore, game } from './state';
import { stageCard, overScreen } from './page';
import {
  loaded,
  manImg,
  FRAME_CHEER,
  FRAME_FRONT,
  FRAME_WIDTH,
  FRAME_HEIGHT,
  herImg,
} from './sprites';
import { padLayout } from './camera';
import { keyHtml } from './marks';
import { drawGoals } from './hud';

/* A change of screen: the arrow pad shows only while playing, which changes the layout. */
export function setState(state: GameState): void {
  game.gameState = state;
  padLayout();
}
/* The card before each stage: last stage's tally, then what this one asks of him. */
export function showCard(): void {
  setState('card');
  const exitLabel = t(currentMap().exitLabel);
  byId('cardTitle').textContent = t('STAGE {n} OF 4', { n: game.stage + 1 });
  byId('cardSub').textContent = itemAt(STAGE_SUBTITLES, game.stage);
  let text =
    game.stage < LAST_STAGE
      ? t('Clear all {n} price tags.<br>Then the {exit} opens: run!', {
          n: game.tagTotal,
          exit: exitLabel,
        })
      : t('Find Arielle and clear all {n} tags.<br>Then catch the {exit}!', {
          n: game.tagTotal,
          exit: exitLabel,
        });
  if (game.stage < LAST_STAGE) text += t('<br><span class="r">3 lucky bags</span>: pay at a till!');
  if (game.stage === 0) text += t('<br>Tap anywhere to walk there, or use the arrows.');
  text += `<br><span class="y">&#9733; ${itemAt(STARS, game.stage)}</span>`;
  if (game.stageTally) text = `<span class="g">${game.stageTally}</span><br><br>${text}`;
  byId('cardText').innerHTML = text;
  const kinds: MarkKind[] = ['tag'];
  if (game.her) kinds.push('her');
  kinds.push('exit', 'phones');
  if (game.stage < LAST_STAGE) kinds.push('luck', 'till');
  if (game.warpEnds.length) kinds.push('warp');
  byId('cardKey').innerHTML = keyHtml(kinds);
  drawGoals(context2d(canvasById('cardGoals')), 600, 80, 2);
  stageCard.hidden = false;
}
/* GO: from the card into the stage. */
export function dismissCard(): void {
  if (game.gameState !== 'card') return;
  initAudio();
  stageCard.hidden = true;
  setState('play');
}
/* The run is over: the level's multiplier, the arcade and the best score are told, and the end screen shows. */
export function gameOver(won: boolean): void {
  setState('over');
  game.score = Math.min(MAX_SCORE, Math.round(game.score * game.level.m));
  reportScore(game.score);
  if (game.score > game.best) {
    game.best = game.score;
    bestStore.save(game.best);
  }
  showOverScreen(won);
}
/* Where Arielle had got to while he was lost: at the sushi belt (Kaiten Chomp), or doing a good deed
   for a lost tourist (Sumimasprint). Picked by the run's time, so no extra random draw. */
const WHERE_SHE_WAS: readonly string[] = [
  'SHE WAS AT THE SUSHI BELT. ONE MORE PLATE.',
  'SHE WAS SHOWING A LOST TOURIST THE WAY.',
];
function whereSheWas(): string {
  return t(itemAt(WHERE_SHE_WAS, Math.floor(game.runTime) % WHERE_SHE_WAS.length));
}
function showOverScreen(won: boolean): void {
  byId('verdict').innerHTML = won ? t('HOME<br>FREE!') : t('STILL<br>SHOPPING');
  let finds = game.bonusFinds.length ? t('<br>SALE FINDS: {n}', { n: game.bonusFinds.length }) : '';
  if (game.bagsOpened.length) {
    const countByContent = new Map<BagContent, number>();
    for (const content of game.bagsOpened)
      countByContent.set(content, (countByContent.get(content) ?? 0) + 1);
    finds += t('<br>LUCKY BAGS HELD: {list}', {
      list: BAG_KINDS.filter((kind) => countByContent.has(kind.id))
        .map((kind) => `${String(countByContent.get(kind.id))} ${kind.short}`)
        .join(', '),
    });
  }
  if (game.stars.length)
    finds += t('<br>STARS {stars}', {
      stars: game.stars.map((star) => (star ? '&#9733;' : '&#9734;')).join(''),
    });
  byId('bonus').innerHTML =
    (won
      ? `${game.stageTally}<br>${whereSheWas()}`
      : t('Made it to stage {n} of 4', { n: game.stage + 1 })) + finds;
  byId('mode').textContent = levelLabel(game.level);
  byId('final').textContent = String(game.score);
  byId('best').textContent = String(game.best);
  byId('rank').textContent = won
    ? game.runTime < 480
      ? t('SPEED SHOPPER')
      : t('FOUND THE WAY')
    : game.stage >= 2
      ? t('ALMOST OUT')
      : game.stage >= 1
        ? t('WINDOW SHOPPER')
        : t('LOST IN HEATTECH');
  // him standing there, or the two of them cheering
  const art = context2d(canvasById('overArt'));
  art.clearRect(0, 0, 160, 72);
  art.imageSmoothingEnabled = false;
  if (loaded(manImg)) {
    const frame = won ? FRAME_CHEER : FRAME_FRONT;
    art.drawImage(
      manImg,
      frame * FRAME_WIDTH,
      0,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      won ? 36 : 56,
      2,
      44,
      68,
    );
    if (won && loaded(herImg))
      art.drawImage(herImg, FRAME_CHEER * FRAME_WIDTH, 0, FRAME_WIDTH, FRAME_HEIGHT, 82, 2, 44, 68);
  }
  overScreen.hidden = false;
}
