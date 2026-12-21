/** The secret's rules: three taps on the noren from the deck start a massage cutscene. */
import { beep } from '../engine/audio';
import { t } from './i18n';
import { NOREN, MASSAGE_PANELS, MAX_SCORE, PLACES, MASSAGE_SKIP } from './data';
import { game } from './state';
import type { Massage } from './state';
import { sfx, updateSoundscape } from './sfx';
import { massagePanel } from './status';
import { sparkle, pop } from './effects';
import { hud } from './hud';

const NOREN_TAPS = 3;
const NOREN_WINDOW = 2.5; // seconds the taps must fall within
const MASSAGE_BONUS = 1000; // times the multiplier
export function norenHit(x: number, y: number): boolean {
  return x >= NOREN.x && x <= NOREN.x + NOREN.width && y >= NOREN.y && y <= NOREN.y + NOREN.height;
}
// A tap on the noren: it sways (a hint that it is special). From the deck it counts toward the
// secret; returns false when the tap should walk him (toward the deck) as usual.
export function tapNoren(): boolean {
  game.norenSway = 0.6;
  sparkle(NOREN.x + NOREN.width / 2, NOREN.y + 14, 5);
  beep(1760 + game.norenTaps.length * 220, 0.05, 'sine', 0.03);
  if (game.walk || game.spot !== 'deck') return false;
  if (game.secretFound) return true;
  game.norenTaps = game.norenTaps.filter((time) => game.now - time < NOREN_WINDOW);
  game.norenTaps.push(game.now);
  if (game.norenTaps.length >= NOREN_TAPS) startMassage();
  return true;
}
function startMassage(): void {
  game.secretFound = true;
  game.norenTaps = [];
  game.norenSway = 0;
  game.massage = {
    panel: 0,
    elapsed: 0,
    total: 0,
    bonus: MASSAGE_BONUS * game.multiplier,
    patTime: 0,
  };
  sfx.chime();
}
export function updateMassage(playing: Massage, deltaSeconds: number): void {
  playing.elapsed += deltaSeconds;
  playing.total += deltaSeconds;
  updateSoundscape(deltaSeconds, {
    totonouCount: game.totonouCount,
    endless: game.endless,
    sakura: game.sakura !== null,
    zen: game.zen,
    heat: game.heat,
    eventType: game.curEvent?.type ?? null,
    massage: true,
  });
  const shot = massagePanel(playing.panel).shot;
  // a soft knock on the door, then the pats of the massage
  if (shot === 'door' && playing.elapsed - deltaSeconds < 0.15 && playing.elapsed >= 0.15) {
    beep(180, 0.06, 'square', 0.05);
    beep(180, 0.06, 'square', 0.05, 0, 0.18);
  }
  if (shot === 'massage') {
    playing.patTime += deltaSeconds;
    if (playing.patTime >= 0.35) {
      playing.patTime -= 0.35;
      beep(240 + Math.floor(playing.elapsed * 3) * 20, 0.05, 'triangle', 0.04, -60);
    }
  }
  if (playing.elapsed >= massagePanel(playing.panel).seconds) nextMassagePanel(playing, true);
}
// On to the next panel (a tap, a key, or the panel's time running out); after the last, back to the onsen.
export function nextMassagePanel(playing: Massage, timedOut = false): void {
  if (!timedOut && playing.elapsed < 0.5) return; // a stray double tap doesn't skip a panel
  if (playing.panel >= MASSAGE_PANELS.length - 1) {
    finishMassage();
    return;
  }
  playing.panel++;
  playing.elapsed = 0;
  beep(880, 0.06, 'triangle', 0.04);
}
// The payoff: totally refreshed, and back to the onsen with a pop.
export function finishMassage(): void {
  const finished = game.massage;
  if (!finished) return;
  game.massage = null;
  game.zen = 100;
  game.prune = 0;
  game.heat = 50;
  game.lowArmed = true;
  game.points += finished.bonus;
  game.score = Math.min(MAX_SCORE, game.points);
  hud();
  sfx.toto();
  pop(100, 50, t('REFRESHED!'), '#8fd14f', 1.6, 8);
  pop(100, 60, '+' + String(finished.bonus), '#ffd84a', 1.6);
  sparkle(PLACES.deck.x, PLACES.deck.y - 16, 28);
}
// A tap during the cutscene: SKIP (bottom right) ends it, anywhere else moves on a panel.
export function massageTap(playing: Massage, x: number, y: number): void {
  if (y >= MASSAGE_SKIP.y - 3 && x >= MASSAGE_SKIP.x - 6) finishMassage();
  else nextMassagePanel(playing);
}
