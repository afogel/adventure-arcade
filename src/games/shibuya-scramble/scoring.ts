// Shibuya Scramble: the scoring tables and the shot requests.
import { itemAt } from '../engine/dom';
import { AD, bigScreenAd, bigScreenAdAt, trainInView, trainInViewAt } from './backdrop';
import { FRAME_W } from './config';
import { t } from './i18n';
import { game, luck } from './state';
import type { ComboRequest, Grade, ShotRequest, SingleRequest } from './state';

// how far (px) the viewfinder's centre is from perfect -> base points and grade
export const GRADES: readonly { within: number; base: number; grade: Grade }[] = [
  { within: 4, base: 300, grade: 'PERFECT!' },
  { within: 8, base: 200, grade: 'GREAT!' },
  { within: 15, base: 100, grade: 'NICE' },
  { within: 24, base: 40, grade: 'CROPPED' },
];
export const MISSED: { base: number; grade: Grade } = { base: 0, grade: 'MISSED!' };
export const CLEAN_BONUS = 50; // no walker inside the frame
export const SECOND_BONUS = 5; // per whole second left on the walk signal
export const REQUEST_BONUS = 100; // the shot got this round's request (it must be framed, not MISSED)
export const STREAK_BONUS = 50; // per shot of the streak before this one
export const STREAK_GRADE = 100; // NICE or better, without a photobomb, keeps the streak going
const QUICK_SECONDS = 5;
export const CROW_BONUS = 75; // the crow flying through the frame (it must be framed, not MISSED)
export const COMBO_BONUS = 250; // both halves of a combo request in one shot (instead of REQUEST_BONUS)
const COMBO_FROM = 2; // the first round (from 0) that can ask for a combo
const COMBO_CHANCE = 0.4;
const COMBO_QUICK_LIGHT = QUICK_SECONDS + 6; // the light a combo with QUICK needs (s)
const COMBO_LEAD = 3; // seconds into the round before a timed combo is checked (crossing, replay)

/**
 * Shot requests: one per round, shown under the timer. Each asks for something that only lines
 * up now and then, so it's a choice: wait for it (and lose seconds, or the light) or just shoot.
 * `met(frameX, clean)` is read at the snap; `can()` says if it's fair to ask for this round. `tag`
 * names it in a combo; `at(time)` (timed requests only) says if it lines up at that time.
 */
const REQUESTS: readonly SingleRequest[] = [
  {
    label: t('GET THE TRAIN'),
    short: t('TRAIN'),
    tag: t('TRAIN'),
    met: trainInView,
    at: trainInViewAt,
  },
  {
    label: t('HEART ON SCREEN'),
    short: t('HEART'),
    tag: t('HEART'),
    met: function (): boolean {
      return bigScreenAd() === AD.HEART && game.replay <= 0;
    },
    at: function (time: number): boolean {
      return bigScreenAdAt(time) === AD.HEART;
    },
  },
  {
    label: t('GET A COSPLAYER'),
    short: t('COSPLAYER'),
    tag: t('COSPLAY'),
    met: function (frameX: number): boolean {
      return cosplayerInFrame(frameX);
    },
  },
  {
    label: t('NOBODY ELSE'),
    short: t('SOLO'),
    tag: t('SOLO'),
    met: function (_frameX: number, clean: boolean): boolean {
      return clean;
    },
  },
  {
    label: t('{n} SECONDS LEFT', { n: QUICK_SECONDS }),
    short: t('QUICK'),
    tag: t('QUICK'),
    met: function (): boolean {
      return game.timeLeft >= QUICK_SECONDS;
    },
    can: function (): boolean {
      return game.lightTime >= QUICK_SECONDS + 4;
    },
  },
];

const QUICK = itemAt(REQUESTS, 4);

/**
 * Combo requests: every pair of different requests, labelled 'TRAIN + SOLO'. Both halves must line
 * up at the snap. `comboFair` says which of them are fair to ask for in a round.
 */
const COMBOS: ComboRequest[] = [];
for (const [firstIndex, first] of REQUESTS.entries())
  for (const second of REQUESTS.slice(firstIndex + 1))
    COMBOS.push({
      label: first.tag + ' + ' + second.tag,
      short: t('COMBO'),
      parts: [first, second],
    });

export function requestMet(request: ShotRequest, frameX: number, clean: boolean): boolean {
  if ('parts' in request)
    return request.parts[0].met(frameX, clean) && request.parts[1].met(frameX, clean);
  return request.met(frameX, clean);
}

/**
 * True if a combo can be got this round: QUICK only on a long light and never with a timed
 * request (it may not line up before 5 s are left); two timed requests only if they overlap for
 * half a second while the light is green, after she has had time to cross.
 */
function comboFair(combo: ComboRequest): boolean {
  const [first, second] = combo.parts;
  if (first === QUICK || second === QUICK)
    return game.lightTime >= COMBO_QUICK_LIGHT && !first.at && !second.at;
  if (!first.at && !second.at) return true;
  // the timed half (or both) must hold for half a second in a row while the light is usable:
  // sample every 0.1 s and count the samples in a row where both line up
  let run = 0;
  for (let offset = COMBO_LEAD; offset < game.lightTime - 0.5; offset += 0.1) {
    const sampleTime = game.time + offset;
    run =
      (!first.at || first.at(sampleTime)) && (!second.at || second.at(sampleTime)) ? run + 1 : 0;
    if (run >= 5) return true;
  }
  return false;
}

/** True if a cosplayer is inside a viewfinder centred at frameX (the two near lanes or the back lanes). */
function cosplayerInFrame(frameX: number): boolean {
  for (const lane of [itemAt(game.lanes, 3), itemAt(game.lanes, 4)].concat(game.backLanes))
    for (const ped of lane.peds)
      if (ped.cosplay && Math.abs(ped.x - frameX) < FRAME_W / 2) return true;
  return false;
}

/** True if no walker in the two near lanes is inside a viewfinder centred at frameX. */
export function liveClean(frameX: number): boolean {
  for (const lane of [itemAt(game.lanes, 3), itemAt(game.lanes, 4)])
    for (const ped of lane.peds) if (Math.abs(ped.x - frameX) < FRAME_W / 2 + 4) return false;
  return true;
}

/** A request for the round (from COMBO_FROM, sometimes a combo), never the same one twice running. */
export function pickRequest(): void {
  let options: readonly ShotRequest[] | null = null;
  if (game.round >= COMBO_FROM && luck() < COMBO_CHANCE)
    options = COMBOS.filter(function (combo) {
      return combo !== game.lastRequest && comboFair(combo);
    });
  if (options === null || options.length === 0)
    options = REQUESTS.filter(function (request) {
      return request !== game.lastRequest && (!request.can || request.can());
    });
  game.request = itemAt(options, Math.floor(luck() * options.length));
  game.lastRequest = game.request;
}

// final score -> rank on the ROLL DONE panel
const RANKS = [
  { below: 600, rank: t('LOST TOURIST') },
  { below: 1200, rank: t('SNAPSHOOTER') },
  { below: 1800, rank: t('STREET PRO') },
  { below: 2500, rank: t('COVER SHOT') },
];
const TOP_RANK = t('SCRAMBLE LEGEND');

export function rankFor(score: number): string {
  for (const entry of RANKS) if (score < entry.below) return entry.rank;
  return TOP_RANK;
}
