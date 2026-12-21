/** The page HUD: the score line over the scene and the game-over panel (DOM). */
import { t } from './i18n';
import { byId } from '../engine/dom';
import { levelLabel } from '../engine/arcade';
import { elScore } from './page';
import { game } from './state';
import { dumplingPicture } from './dumpling';
import { GOAL } from './data';

// The six-digit score over the scene.
export function hud(): void {
  let digits = String(Math.floor(game.score));
  while (digits.length < 6) digits = '0' + digits;
  elScore.textContent = digits;
}
// Onsen time: the soak clock runs ten times faster than real time, shown as m:ss.
export function clock(seconds: number): string {
  let onsenSeconds = Math.floor(seconds * 10);
  const minutes = Math.floor(onsenSeconds / 60);
  onsenSeconds %= 60;
  return (
    (minutes < 10 ? '0' : '') +
    String(minutes) +
    ':' +
    (onsenSeconds < 10 ? '0' : '') +
    String(onsenSeconds)
  );
}
function rankName(): string {
  if (game.won) {
    if (game.endless && game.totonouCount >= 10) return t('NIGHT MASTER');
    return game.playTime < 130 ? t('TOTONOU MASTER') : t('ONSEN SENSEI');
  }
  if (game.cooked) return t('STEAMED TO PERFECTION');
  if (game.totonouCount >= 3) return t('ALMOST ZEN');
  if (game.totonouCount >= 1) return t('REGULAR');
  return game.score < 1000 ? t('TOURIST') : t('SOAKER');
}
// Fills in the game-over panel (it shows once overTime runs out). `base` is the score before the level multiplier.
export function showResults(base: number, bonus: string): void {
  byId('bonus').innerHTML = bonus;
  byId('verdict').innerHTML = game.won
    ? t('TOTONOU!')
    : game.cooked
      ? t('YOU&#39;RE<br>COOKED,<br>DUMPLING!')
      : t('NOT<br>RELAXED!');
  byId('mode').textContent = levelLabel(game.curLevel, base);
  byId('final').textContent = String(game.score);
  byId('rank').textContent = rankName();
  byId('soaked').textContent = clock(game.playTime);
  byId('toto').textContent = String(game.totonouCount);
  byId('best').textContent = String(game.best);
  byId('secret').hidden = !game.secretFound;
  byId('endless').hidden = !(game.won && !game.endless && game.totonouCount >= GOAL);
  const picture = byId('dumpling');
  picture.hidden = !game.cooked;
  if (game.cooked && picture instanceof HTMLImageElement) picture.src = dumplingPicture();
  hud();
}
