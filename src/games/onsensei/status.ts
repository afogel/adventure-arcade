/** What the state means: questions the rules and the drawing both ask of `game`. None changes it. */
import { need } from '../engine/dom';
import { t } from './i18n';
import {
  REST_STEP,
  FREEZING,
  PLACES,
  WAYPOINT,
  ICE_RADIUS,
  MASSAGE_PANELS,
  CYCLE_STEPS,
  SCALDING,
  PRUNY_AT,
} from './data';
import type { PlaceId, MassagePanel, CycleStep } from './data';
import { reduceMotion } from './page';
import { game } from './state';
import type { Walk, Attendant, Tray } from './state';

// The difficulty ramp: 1 at the start of WARM, up to 2.2, plus the level's head start.
export function difficulty(): number {
  return Math.min(2.2, 1 + game.playTime / 90 + game.curLevel.headStart);
}
// Where he is for temperature: walking counts as the deck.
export function place(): PlaceId {
  return game.walk ? 'deck' : game.spot;
}
// The afterglow: on the REST step, out of the water, being cool is bliss rather than a chill.
export function glow(): boolean {
  return game.cycleStep === REST_STEP && (game.walk !== null || game.spot === 'deck');
}
// The bottom of the green band right now (it drops to FREEZING in the afterglow).
export function bandFloor(): number {
  return glow() ? FREEZING : game.bandLo;
}
export function inBand(): boolean {
  return game.heat >= bandFloor() && game.heat <= game.bandHi;
}
// Sharing his pool with a bus tour or the monkey: no points.
export function crowded(): boolean {
  return !game.walk && (busy(game.spot) || monkeyIn(game.spot));
}
// A bus tour has taken this pool.
export function busy(placeId: PlaceId): boolean {
  return game.curEvent?.type === 'bus' && game.curEvent.pool === placeId;
}
export function monkeyIn(placeId: PlaceId): boolean {
  return game.monkey?.mode === 'sit' && game.monkey.goal === placeId;
}
/** The pull of a place right now. */
interface Pull {
  targetHeat: number;
  /** heat per second */
  heatRate: number;
  prunePerSecond: number;
}
// The pull of each place right now, with the weather: its target heat, how fast he heads there
// (heat per second) and the prune per second.
export function placePull(placeId: PlaceId): Pull {
  const pulling = PLACES[placeId];
  let targetHeat = pulling.targetHeat;
  let heatRate = pulling.heatRate;
  const prunePerSecond = pulling.prunePerSecond;
  if (game.curEvent) {
    if (game.curEvent.type === 'snow') {
      if (placeId === 'deck') {
        targetHeat = 5;
        heatRate = 4;
      } else if (placeId === 'cold') heatRate = 10;
      else if (placeId === 'warm') targetHeat = 64;
    } else if (game.curEvent.type === 'sun') {
      targetHeat = Math.min(100, targetHeat + 14);
      if (placeId === 'cold') heatRate = 7;
      else if (placeId === 'warm') heatRate = 2.6;
    } else if (game.curEvent.type === 'surge' && game.curEvent.pool === placeId) {
      if (placeId === 'hot') heatRate = 12;
      else if (placeId === 'warm') {
        targetHeat = 92;
        heatRate = 4.5;
      } else {
        targetHeat = 40;
        heatRate = 5;
      }
    }
  }
  return { targetHeat, heatRate, prunePerSecond };
}
const COOK_POOF = 1.4; // seconds of reddening and billowing steam before the poof
// The poof comes at once with reduced motion.
export function cookPoof(): number {
  return reduceMotion ? 0 : COOK_POOF;
}
export const DUMPLE_POOF = 0.75; // seconds of the quick build-up before the poof
export const UNPOOF_TIME = 0.35; // seconds of the little cloud as he pops back
export const HOP_TIME = 0.5; // seconds per hop along the path
// The poof comes at once with reduced motion.
export function dumplePoof(): number {
  return reduceMotion ? 0 : DUMPLE_POOF;
}
// He is the dumpling now (past the build-up).
export function dumpled(): boolean {
  return game.dumpleTime >= dumplePoof(); // -1 while he is himself
}
// How high the dumpling is off the path (0..1 of a hop) while hopping along it.
export function hopHeight(current: Walk | null): number {
  if (!current || current.pauseTime > 0 || reduceMotion) return 0;
  return Math.sin(((current.time / HOP_TIME) % 1) * Math.PI);
}
// He can be shooed on his way in, in the bath, or while he runs off with a towel.
export function shooable(): boolean {
  return (
    game.monkey !== null &&
    (game.monkey.mode === 'go' || game.monkey.mode === 'sit' || game.monkey.holdingTowel)
  );
}
// The attendant, if she is out watching (else null).
export function watchingAttendant(): Attendant | null {
  return game.attendant?.mode === 'watch' ? game.attendant : null;
}
export function onIce(x: number, y: number): boolean {
  return game.iceAlpha > 0.5 && Math.hypot(x - WAYPOINT[0], (y - WAYPOINT[1]) * 1.2) < ICE_RADIUS;
}
export function massagePanel(index: number): MassagePanel {
  return need(MASSAGE_PANELS[index], `massage panel ${String(index)}`);
}

// The step of the totonou cycle at this index.
export function cycleStepAt(index: number): CycleStep {
  return need(CYCLE_STEPS[index], `cycle step ${String(index)}`);
}

// Past its far side, taken, or left behind when he climbed out: it fades away.
export function trayLeaving(floating: Tray): boolean {
  return floating.taken || floating.lost || (floating.x - floating.endX) * floating.direction > 0;
}
/** A warning written over his head. */
interface Hint {
  text: string;
  colour: string;
}
const HINTS = {
  scalding: { text: t('TOO HOT!'), colour: '#ff5a4a' },
  freezing: { text: t('FREEZING!'), colour: '#9fd8ff' },
  pruny: { text: t('PRUNY!'), colour: '#e0a0ff' },
  hot: { text: t('HOT!'), colour: '#ff9a5a' },
  afterglow: { text: t('AFTERGLOW'), colour: '#8fd14f' },
  chilly: { text: t('BRRR'), colour: '#bfe8ff' },
  monkey: { text: t('TAP MONKEY'), colour: '#ffb7c9' },
  crowded: { text: t('CROWDED'), colour: '#ffb7c9' },
  wrinkly: { text: t('WRINKLY...'), colour: '#e0a0ff' },
} satisfies Record<string, Hint>;
// The most urgent danger, written over his head, or null.
export function hint(): Hint | null {
  if (game.state !== 'play') return null;
  if (game.heat > SCALDING) return HINTS.scalding;
  if (game.heat < FREEZING) return HINTS.freezing;
  if (game.prune >= PRUNY_AT) return HINTS.pruny;
  if (game.heat > game.bandHi) return HINTS.hot;
  if (game.heat < game.bandLo) return glow() ? HINTS.afterglow : HINTS.chilly;
  if (crowded()) return monkeyIn(game.spot) ? HINTS.monkey : HINTS.crowded;
  if (game.prune >= 55 && place() !== 'deck') return HINTS.wrinkly;
  return null;
}
// Too hot with a towel to hand: tell the player to tap him.
export function towelCue(): boolean {
  return (
    game.state === 'play' &&
    game.heat > game.bandHi &&
    game.towels > 0 &&
    game.towelTime <= 0 &&
    !game.walk &&
    game.spot !== 'deck'
  );
}
// 0 fine, 1 chilly, 2 freezing (a towel or the afterglow keeps him from feeling it)
export function chill(): number {
  return game.state === 'play' && game.heat < game.bandLo && !glow() && game.towelTime <= 0
    ? game.heat < FREEZING
      ? 2
      : 1
    : 0;
}
// 0 fine, 1 hot, 2 overheating
export function hotness(): number {
  return game.state === 'play' && game.heat > game.bandHi ? (game.heat > SCALDING ? 2 : 1) : 0;
}
export function zoneOK(): boolean {
  return game.state === 'play' && inBand() && game.prune < PRUNY_AT;
}
// He shivers sideways when he is cold.
export function jitter(): number {
  const chillLevel = chill();
  return chillLevel && !reduceMotion
    ? (Math.floor(game.now * (chillLevel > 1 ? 24 : 16)) % 2 ? 1 : -1) *
        (chillLevel > 1 ? 0.75 : 0.5)
    : 0;
}
/** Where he is: x, y of the waterline (in a pool) or of his feet (on foot). */
interface HimPosition {
  x: number;
  y: number;
  onFoot: boolean;
}
export function himPosition(): HimPosition {
  if (game.walk) return { x: game.walk.x, y: game.walk.y, onFoot: true };
  if (game.spot === 'deck') return { x: PLACES.deck.x, y: PLACES.deck.y, onFoot: true };
  return { x: PLACES[game.spot].x, y: PLACES[game.spot].y, onFoot: false };
}
// The next step of the totonou cycle, while a game is on.
export function stepNow(): CycleStep | null {
  return game.state === 'play' ? cycleStepAt(game.cycleStep) : null;
}
// He is where the next step wants him.
export function dwelling(): boolean {
  const step = stepNow();
  return !!step && !game.walk && game.spot === step.place;
}
// A real danger outranks the step tag over his head.
export function tagYieldsTo(): boolean {
  return game.heat > SCALDING || game.heat < FREEZING || game.prune >= PRUNY_AT || crowded();
}
