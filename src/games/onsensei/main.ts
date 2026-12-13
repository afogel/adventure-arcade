/**
 * Onsensei: walk a first-time visitor between the pools of a mountain onsen and keep him relaxed.
 * Built into one inline script by tools/build-games.mjs.
 *
 * The modules:
 *   data          the world, the places, the twists' tuning, the difficulty levels
 *   page          canvas, page elements, images
 *   helpers       random picks, geometry, paths
 *   state         everything one game changes, in one `game` object
 *   status        derived state: questions about `game` that the rules and the drawing share
 *   sfx           sound effects and the background tune
 *   effects       floating text, splashes and the ambient steam, snow and petals
 *   twists        the monkey, the attendant, the milk, the sakura and the ice
 *   massage       the secret behind the noren
 *   hud           the score line and the game-over panel (DOM)
 *   sprites, paint, scene, render, twists-art, massage-art, dumpling, panel
 *                 draw(): the scene, the characters, in-scene status, the panel under the scene
 *   main (this)   the game's flow, his walking, the frame update, taps and keys
 * The rules never draw; drawing only reads state.
 */
import { unlockAudio, muteButton } from '../engine/audio';
import { t } from './i18n';
import { reportProgress, reportScore, onLevelPick } from '../engine/arcade';
import { clamp } from '../engine/draw';
import { need, byId } from '../engine/dom';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import {
  BAND_LO,
  BAND_HI,
  POOLS,
  PLACES,
  PAR,
  MAX_SCORE,
  SCALDING,
  WAYPOINT,
  REST_STEP,
  MAX_MULTIPLIER,
  MAX_TOWELS,
  GOAL,
  BAND_NARROWING,
  PRUNY_AT,
  FREEZING,
  TWIST_TUNING,
  SCENE_HEIGHT,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  LEVELS,
} from './data';
import type { EventType, PlaceId, Point } from './data';
import { elTitle, elOver, reduceMotion, elSoak, stage, canvas } from './page';
import { randomBetween, pick, pathLength } from './helpers';
import { game, bestStore } from './state';
import type { PlannedEvent, ActiveEvent, Cooked, Walk, Banner } from './state';
import { restartMusic, sfx, music } from './sfx';
import {
  difficulty,
  himPosition,
  cookPoof,
  dumpled,
  DUMPLE_POOF,
  dumplePoof,
  busy,
  monkeyIn,
  place,
  placePull,
  inBand,
  crowded,
  cycleStepAt,
  onIce,
  HOP_TIME,
  trayLeaving,
  shooable,
} from './status';
import {
  splash,
  pop,
  poofCloud,
  sparkle,
  updateAmbient,
  updateFeedback,
  sakuraSparkle,
  updateBodyEffects,
} from './effects';
import {
  resetTwists,
  etiquette,
  drinkMilk,
  startRinse,
  updateTwists,
  monkeyHit,
  shoo,
  milkHit,
  bucketHit,
} from './twists';
import {
  updateMassage,
  massageTap,
  norenHit,
  tapNoren,
  nextMassagePanel,
  finishMassage,
} from './massage';
import { hud, showResults, clock } from './hud';
import { draw } from './render';
import { buttonAt, PANEL_LEFT, TOWEL_ROW_Y } from './panel';

/* ===== game flow ===== */
function startGame(): void {
  unlockAudio();
  game.state = 'play';
  game.won = false;
  game.playTime = 0;
  game.bandLo = BAND_LO;
  game.bandHi = BAND_HI;
  game.score = 0;
  game.points = 0;
  game.heat = 50;
  game.prune = 0;
  game.zen = 100;
  game.multiplier = 1;
  game.towels = 2;
  game.towelTime = 0;
  game.lowArmed = true;
  game.totonouCount = 0;
  game.spot = 'warm';
  game.walk = null;
  game.cycleStep = 0;
  game.cycleTime = 0;
  game.curEvent = null;
  game.lastType = '';
  game.guests = [];
  game.tray = null;
  game.trayCooldown = randomBetween(12, 18);
  game.sipTime = 0;
  game.happyTime = 0;
  game.banner = null;
  game.popups = [];
  game.particles = [];
  game.snow = [];
  game.bodyEffects = [];
  game.secondTime = 0;
  game.secondPoints = 0;
  game.warnTime = 0;
  game.overTime = 0;
  game.lastScaldAt = -99;
  game.cooked = null;
  game.dumpleTime = -1;
  game.dumpledOnce = false;
  game.undumpleTime = 99;
  restartMusic();
  game.tapHintTime = 5;
  game.massage = null;
  game.secretFound = false;
  game.norenTaps = [];
  game.norenSway = 0;
  game.nextEvent = plan(16);
  resetTwists();
  elTitle.hidden = true;
  elOver.hidden = true;
  hud();
}
/* ---------- events: one at a time, never the same kind twice in a row, announced in the forecast ---------- */
const EVENT_TYPES: readonly EventType[] = ['snow', 'sun', 'surge', 'bus'];
function plan(when: number): PlannedEvent {
  const types = EVENT_TYPES.filter((type) => type !== game.lastType);
  const type = pick(types);
  return { type, pool: pick(POOLS), startAt: when, duration: randomBetween(10, 14) };
}
function startEvent(planned: PlannedEvent): void {
  const event: ActiveEvent = { ...planned, endAt: game.playTime + planned.duration };
  game.curEvent = event;
  game.nextEvent = null;
  game.lastType = event.type;
  sfx.news();
  const pool = PLACES[event.pool];
  if (event.type === 'bus') {
    const count = Math.random() < 0.5 ? 2 : 3;
    game.guests = [];
    for (const [offsetX, offsetY] of pool.guestSeats.slice(0, count)) {
      game.guests.push({
        x: pool.x + offsetX,
        y: pool.y + offsetY,
        face: Math.floor(Math.random() * 6),
        phase: Math.random() * 6,
      });
      splash(pool.x + offsetX, pool.y + offsetY, 5);
    }
    pop(pool.x, pool.y - 26, t('BUS TOUR!'), '#ffd84a', 1.6);
  } else if (event.type === 'surge') pop(pool.x, pool.y - 26, t('SURGE!'), '#ff7a45', 1.6);
  else
    pop(
      80,
      40,
      event.type === 'snow' ? t('SNOW!') : t('SUNNY!'),
      event.type === 'snow' ? '#e8fbff' : '#ffd84a',
      1.6,
      8,
    );
}
function endEvent(event: ActiveEvent): void {
  if (event.type === 'bus')
    for (const guest of game.guests) {
      splash(guest.x, guest.y, 4);
    }
  game.guests = [];
  const ramp = difficulty();
  const gap = Math.max(9, randomBetween(14, 22) / Math.sqrt(ramp));
  game.nextEvent = plan(game.playTime + gap);
  game.curEvent = null;
}
function gameOver(): void {
  game.state = 'over';
  game.overTime = game.won ? 2.4 : 1.1;
  // Cooked: he lost while above SCALDING, or within COOKED_GRACE seconds of it (the heat lags as
  // he climbs out). Then he boils over into a dumpling and the panel waits for it.
  // A dumpling already (or on the way) skips the build-up it has had.
  if (!game.won && (game.dumpleTime >= 0 || game.playTime - game.lastScaldAt <= COOKED_GRACE)) {
    const at = himPosition();
    const poof = cookPoof();
    const already = dumpled();
    const time = already
      ? poof + 1
      : game.dumpleTime >= 0
        ? (game.dumpleTime / DUMPLE_POOF) * poof
        : 0;
    game.cooked = { x: at.x, y: at.y, inPool: !at.onFoot, time };
    game.walk = null; // he stops where he is
    game.bodyEffects = []; // no sweat on a dumpling
    game.overTime = reduceMotion ? COOKED_PANEL_REDUCED : COOKED_PANEL - Math.min(time, poof);
    if (already) sfx.ding();
    else if (reduceMotion) sfx.poof();
    else if (game.dumpleTime < 0) sfx.sizzle(); // a dumpling on the way is sizzling already
    game.dumpleTime = -1;
  } else if (!game.won) sfx.over();
  let base = Math.floor(game.points);
  let bonus = '';
  if (game.won) {
    // reaching totonou: a win bonus, plus more for doing it fast and staying calm
    const speed = Math.max(0, Math.round((PAR - game.playTime) * 40));
    const calm = Math.round(game.zen * 20);
    base += 5000 + speed + calm;
    bonus = t('TOTONOU +5000<br>SPEED +{speed} &middot; CALM +{calm}', { speed, calm });
  }
  game.score = Math.min(MAX_SCORE, Math.round(base * game.curLevel.m));
  reportScore(game.score);
  if (game.score > game.best) {
    game.best = game.score;
    bestStore.save(game.best);
  }
  showResults(base, bonus);
}

/* ---------- the cooked-dumpling ending: red, steam, POOF, a steamed dumpling (drawn in dumpling.ts) ---------- */
const COOKED_GRACE = 2; // seconds after he was last scalding that a loss still counts as overheating
const COOKED_PANEL = 3.3; // seconds before the results panel shows
const COOKED_PANEL_REDUCED = 1.4; // with reduced motion there is no build-up: he is a dumpling at once
function updateCooked(cooking: Cooked, deltaSeconds: number): void {
  const before = cooking.time;
  cooking.time += deltaSeconds;
  const poof = cookPoof();
  if (poof > 0 && before < poof && cooking.time >= poof) {
    sfx.poof();
    const top = cooking.y - (cooking.inPool ? 6 : 10);
    poofCloud(cooking.x, top, 22, 1);
    pop(cooking.x, top - 14, t('POOF!'), '#fff6e6', 1.1, 8);
  }
}

/* ---------- a dumpling while scalding: above SCALDING in play he boils over into the dumpling ---------- */
/* It is only a look: the overheating penalties are the downside. He stays a dumpling (sitting in
   the pool, hopping along the path, sitting on the deck, all steaming) until he cools below
   UNDUMPLE_AT, then pops back. Losing as one plays the cooked ending without its build-up. */
const UNDUMPLE_AT = 70; // below this heat he is himself again (well under SCALDING, so it doesn't flicker)
function updateDumpled(deltaSeconds: number): void {
  game.undumpleTime += deltaSeconds;
  if (game.dumpleTime < 0) {
    if (game.heat <= SCALDING) return;
    game.dumpleTime = 0;
    if (dumplePoof() > 0) sfx.sizzle();
    else dumplePoofIn();
    return;
  }
  const before = game.dumpleTime;
  game.dumpleTime += deltaSeconds;
  const poof = dumplePoof();
  if (before < poof && game.dumpleTime >= poof) dumplePoofIn();
  if (game.heat < UNDUMPLE_AT) {
    if (dumpled()) dumplePoofOut();
    game.dumpleTime = -1;
  }
}
function dumplePoofIn(): void {
  const { x, y, onFoot } = himPosition();
  const top = y - (onFoot ? 10 : 6);
  sfx.poof();
  poofCloud(x, top, 16, 0.8);
  pop(
    x,
    top - 16,
    game.dumpledOnce ? t('POOF!') : t('DUMPLING!'),
    '#ffd84a',
    1.3,
    game.dumpledOnce ? 6 : 8,
  );
  game.dumpledOnce = true;
  game.bodyEffects = game.bodyEffects.filter((effect) => effect.kind !== 'sweat');
}
function dumplePoofOut(): void {
  const { x, y, onFoot } = himPosition();
  const top = y - (onFoot ? 12 : 7);
  sfx.unpoof();
  poofCloud(x, top, 10, 0.6);
  pop(x, top - 16, t('UN-DUMPLED!'), '#bfe8ff', 1.3);
  game.undumpleTime = 0;
}

/* ---------- walking: out of the water at the rim, along the stone path, in at the next rim ---------- */
const WALK_SPEED = 40; // world pixels per second
const SHORTEST_WALK = 0.7; // seconds: a fresh short walk still reads as a walk

function goTo(destination: PlaceId): void {
  if (game.state !== 'play') return;
  if (game.walk ? game.walk.destination === destination : game.spot === destination) return;
  if (destination !== 'deck' && busy(destination)) {
    pop(PLACES[destination].x, PLACES[destination].y - 20, t('FULL!'), '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  if (destination !== 'deck' && game.monkey && monkeyIn(destination)) {
    pop(game.monkey.x, game.monkey.y - 30, t('SHOO IT FIRST'), '#ffb7c9', 1.2);
    sfx.nope();
    return;
  }
  game.rinseQueued = false;
  game.milkQueued = false;
  game.rinseTime = 0;
  let startX: number;
  let startY: number;
  const fresh = !game.walk;
  if (game.walk) {
    startX = game.walk.x;
    startY = game.walk.y;
  } else if (game.spot === 'deck') {
    startX = PLACES.deck.x;
    startY = PLACES.deck.y;
  } else {
    const leaving = PLACES[game.spot];
    startX = leaving.rim[0];
    startY = leaving.rim[1];
    splash(leaving.x, leaving.y, 6);
    sfx.out();
    if (game.tray?.pool === game.spot) game.tray.lost = true;
  }
  const end: Point =
    destination === 'deck' ? [PLACES.deck.x, PLACES.deck.y] : PLACES[destination].rim;
  const path: Point[] = [[startX, startY]];
  // the upper places (the hot pool's rim and the deck) are joined directly; anything lower goes via the waypoint
  if (
    !(startY < 92 && end[1] < 92) &&
    Math.abs(startX - WAYPOINT[0]) + Math.abs(startY - WAYPOINT[1]) > 3
  )
    path.push(WAYPOINT);
  path.push(end);
  game.walk = {
    path,
    segment: 0,
    x: startX,
    y: startY,
    destination,
    // a fresh short walk takes at least SHORTEST_WALK; a change of mind mid-walk goes at full speed
    speed: fresh ? Math.min(WALK_SPEED, pathLength(path) / SHORTEST_WALK) : WALK_SPEED,
    time: game.walk ? game.walk.time : 0,
    dirX: 1,
    dirY: 0,
    pauseTime: 0,
    slipped: game.walk ? game.walk.slipped : false,
  };
}
function arrive(finished: Walk): void {
  const destination = finished.destination;
  const rinseOnTheWay = game.rinseQueued && destination === 'deck';
  game.walk = null;
  game.spot = destination;
  if (destination !== 'deck') {
    splash(PLACES[destination].x, PLACES[destination].y, 10);
    sfx.splash();
    etiquette(destination);
  } else {
    sfx.step();
    if (game.milkQueued && game.milk) drinkMilk();
    if (game.rinseQueued) startRinse();
  }
  game.milkQueued = false;
  game.rinseQueued = false;
  // the totonou order: HOT, then COLD, then REST. Going back to the same step is fine, anything else starts over.
  // A quick rinse at the bucket on the way to COLD is allowed.
  if (game.cycleStep === 1 && destination !== 'cold' && destination !== 'hot' && !rinseOnTheWay)
    game.cycleStep = 0;
  else if (game.cycleStep === REST_STEP && destination !== 'deck' && destination !== 'cold')
    game.cycleStep = 0;
  game.cycleTime = 0;
}
// A cold towel on his head: for 6 s his heat cannot rise.
function useTowel(): void {
  if (game.state !== 'play') return;
  if (game.walk || game.spot === 'deck') {
    pop(PLACES.deck.x, PLACES.deck.y - 34, t('SOAK FIRST'), '#bfe8ff', 1);
    sfx.nope();
    return;
  }
  if (game.towelTime > 0) return;
  if (game.towels <= 0) {
    pop(PLACES[game.spot].x, PLACES[game.spot].y - 22, t('NO TOWELS'), '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  game.towels--;
  game.towelTime = 6;
  sfx.towel();
  pop(PLACES[game.spot].x, PLACES[game.spot].y - 22, 'AAAH...', '#bfe8ff', 1.2);
}
// The cycle is complete: points, a bigger multiplier, a towel back, and maybe the win.
function totonou(): void {
  const earned = 200 * game.multiplier;
  game.points += earned;
  game.totonouCount++;
  reportProgress(game.totonouCount, GOAL); // for the backoffice analytics
  const shown: Banner = { age: 0, points: earned, multiplier: game.multiplier, win: false };
  game.banner = shown;
  game.multiplier = Math.min(MAX_MULTIPLIER, game.multiplier + 1);
  game.towels = Math.min(MAX_TOWELS, game.towels + 1);
  game.cycleStep = 0;
  game.cycleTime = 0;
  game.happyTime = 3;
  sfx.toto();
  sparkle(PLACES.deck.x, PLACES.deck.y - 20, 24);
  if (game.totonouCount >= GOAL) {
    game.won = true;
    shown.win = true;
    gameOver();
  }
}
function useBucket(): void {
  if (game.state !== 'play' || game.rinseTime > 0) return;
  if (!game.walk && game.spot === 'deck') {
    startRinse();
    return;
  }
  goTo('deck');
  if (game.walk?.destination === 'deck') game.rinseQueued = true; // walk up to the bucket first
}
function useMilk(): void {
  if (game.state !== 'play') return;
  if (!game.walk && game.spot === 'deck') {
    drinkMilk();
    return;
  }
  goTo('deck');
  if (game.walk?.destination === 'deck') game.milkQueued = true;
}

/* ===== the frame update ===== */
function update(deltaSeconds: number): void {
  game.now += deltaSeconds;
  if (game.massage) {
    // the onsen holds its breath: no heat, prune, zen, events or walking until the cutscene ends
    updateMassage(game.massage, deltaSeconds);
    return;
  }
  game.norenSway = Math.max(0, game.norenSway - deltaSeconds);
  const playing = game.state === 'play';
  updateAmbient(deltaSeconds); // the title screen keeps the onsen alive
  if (game.walk) updateWalk(game.walk, deltaSeconds);
  if (playing) updatePlay(deltaSeconds);
  if (game.cooked) updateCooked(game.cooked, deltaSeconds);
  if (game.state === 'over' && game.overTime > 0) {
    game.overTime -= deltaSeconds;
    if (game.overTime <= 0) elOver.hidden = false;
  }
  updateFeedback(deltaSeconds);
  sakuraSparkle(deltaSeconds);
  updateBodyEffects(deltaSeconds);
}

// One frame of play. Order matters: totonou() (in updateCycle) may end the game with a win, and
// then the rest of the frame's play logic is skipped so the game ends only once.
function updatePlay(deltaSeconds: number): void {
  game.playTime += deltaSeconds;
  music(deltaSeconds);
  updateBody(deltaSeconds);
  updateDumpled(deltaSeconds);
  // points are totted up and shown once a second
  game.secondTime += deltaSeconds;
  if (game.secondTime >= 1) {
    game.secondTime -= 1;
    const shownPoints = Math.round(game.secondPoints);
    game.secondPoints = 0;
    if (shownPoints > 0) {
      const headX = game.walk ? game.walk.x : PLACES[game.spot].x;
      const headY = game.walk ? game.walk.y - 22 : PLACES[game.spot].y - 12;
      pop(
        headX + 14,
        headY,
        '+' + String(shownPoints),
        game.sakura ? '#ffb7c9' : game.multiplier > 1 ? '#ffd84a' : '#fff6e6',
        0.9,
      );
    }
  }
  game.score = Math.min(MAX_SCORE, game.points);
  hud();
  elSoak.textContent = t('SOAK {time}', { time: clock(game.playTime) });
  updateCycle(deltaSeconds);
  if (game.state !== 'play') return; // totonou() may have ended the game
  if (!game.curEvent && game.nextEvent && game.playTime >= game.nextEvent.startAt)
    startEvent(game.nextEvent);
  if (game.curEvent && game.playTime >= game.curEvent.endAt) endEvent(game.curEvent);
  updateTwists(deltaSeconds);
  updateTray(deltaSeconds);
  game.towelTime = Math.max(0, game.towelTime - deltaSeconds);
  game.sipTime = Math.max(0, game.sipTime - deltaSeconds);
  game.happyTime = Math.max(0, game.happyTime - deltaSeconds);
  game.tapHintTime = Math.max(0, game.tapHintTime - deltaSeconds);
  // a soft warning bleep when he is losing it
  game.warnTime -= deltaSeconds;
  if (game.zen < 30 && game.warnTime <= 0) {
    sfx.warn();
    game.warnTime = 1.2;
  }
  if (game.zen <= 0) gameOver();
}

// Heat, prune and zen, and the points he earns for being comfortable.
function updateBody(deltaSeconds: number): void {
  const ramp = difficulty();
  const here = place();
  const heatSpeedUp = 1 + (ramp - 1) * (here === 'hot' || here === 'cold' ? 0.5 : 0.9); // the extremes speed up less
  const harmSpeedUp = 0.75 + (ramp - 1) * 0.55; // pruning and zen loss speed up with difficulty
  const pull = placePull(here);
  // the band narrows to 42..58 by ~2 min of WARM, then creeps on
  const narrow = Math.min(7, (ramp - 1) * BAND_NARROWING + Math.max(0, game.playTime - 108) / 100);
  game.bandLo = BAND_LO + narrow;
  game.bandHi = BAND_HI - narrow;
  // heat: pulled toward the place's target; a cold towel stops it rising
  const gap = pull.targetHeat - game.heat;
  let heatStep = pull.heatRate * heatSpeedUp * deltaSeconds;
  if (gap > 0 && game.towelTime > 0) heatStep = 0;
  game.heat = clamp(
    game.heat + (gap > 0 ? Math.min(gap, heatStep) : -Math.min(-gap, heatStep)),
    0,
    100,
  );
  game.prune = clamp(
    game.prune +
      (pull.prunePerSecond > 0 ? pull.prunePerSecond * harmSpeedUp : pull.prunePerSecond) *
        deltaSeconds,
    0,
    100,
  );
  if (game.heat > SCALDING) game.lastScaldAt = game.playTime;
  const comfy = inBand();
  const pruny = game.prune >= PRUNY_AT;
  if (comfy && !pruny) game.zen += 4 * deltaSeconds;
  if (!comfy)
    game.zen -=
      (game.heat < FREEZING || game.heat > SCALDING ? 12 : 6) * harmSpeedUp * deltaSeconds;
  if (pruny) game.zen -= 5 * harmSpeedUp * deltaSeconds;
  game.zen = clamp(game.zen, 0, 100);
  if (game.zen < 25 && game.lowArmed) {
    game.lowArmed = false;
    if (game.multiplier > 1) {
      game.multiplier--;
      pop(80, 150, t('MULTIPLIER DOWN'), '#ff7a8a', 1.4);
      sfx.drop();
    }
  }
  if (game.zen > 40) game.lowArmed = true;
  if (comfy && !pruny && !crowded()) {
    const gain =
      10 * PLACES[here].pointsFactor * game.multiplier * (game.sakura ? 2 : 1) * deltaSeconds;
    game.points += gain;
    game.secondPoints += gain;
  }
}
// The totonou cycle: stay CYCLE_STEPS[step].need seconds in the right place to move on.
function updateCycle(deltaSeconds: number): void {
  if (game.walk) return;
  const step = cycleStepAt(game.cycleStep);
  if (game.spot !== step.place) return;
  game.cycleTime += deltaSeconds;
  if (game.cycleTime < step.need) return;
  if (game.cycleStep === REST_STEP) {
    totonou();
    return;
  }
  game.cycleStep++;
  game.cycleTime = 0;
  sfx.pip();
  if (game.cycleStep === 1) pop(PLACES.hot.x, PLACES.hot.y - 22, t('NOW COLD!'), '#7fc8ff', 1.2);
  else pop(PLACES.cold.x, PLACES.cold.y - 22, t('NOW REST!'), '#ffd84a', 1.2);
}

// Walking: along the path, slowed (and once tripped up) by icy stones.
function updateWalk(current: Walk, deltaSeconds: number): void {
  const [nextX, nextY] = need(current.path[current.segment + 1], 'next waypoint');
  const deltaX = nextX - current.x;
  const deltaY = nextY - current.y;
  const distance = Math.hypot(deltaX, deltaY);
  let stepLength = current.speed * deltaSeconds;
  current.time += deltaSeconds;
  if (distance > 0.01) {
    current.dirX = deltaX / distance;
    current.dirY = deltaY / distance;
  }
  if (onIce(current.x, current.y)) {
    stepLength *= TWIST_TUNING.iceSpeed[game.levelIndex];
    if (!current.slipped) {
      current.slipped = true;
      if (TWIST_TUNING.slipPause[game.levelIndex] > 0) {
        current.pauseTime = TWIST_TUNING.slipPause[game.levelIndex];
        pop(current.x, current.y - 34, t('SLIP!'), '#e8fbff', 1);
        sfx.slip();
      }
    }
  }
  if (current.pauseTime > 0) {
    current.pauseTime -= deltaSeconds;
    stepLength = 0;
  }
  let arrived = false;
  if (stepLength > 0) {
    if (distance <= stepLength) {
      current.x = nextX;
      current.y = nextY;
      current.segment++;
      if (current.segment >= current.path.length - 1) {
        arrived = true;
        arrive(current);
      }
    } else {
      current.x += (deltaX / distance) * stepLength;
      current.y += (deltaY / distance) * stepLength;
    }
  }
  // a footstep every other walk frame (8 frames a second); a hopping dumpling only lands every HOP_TIME
  if (
    !arrived &&
    Math.floor(current.time * 8) !== Math.floor((current.time - deltaSeconds) * 8) &&
    Math.floor(current.time * 8) % (dumpled() ? HOP_TIME * 8 : 2) === 0
  )
    sfx.step();
}

/* ---------- a tray of sake drifts across his pool now and then: tap it for points ---------- */
function updateTray(deltaSeconds: number): void {
  if (!game.tray && !game.walk && game.spot !== 'deck') {
    game.trayCooldown -= deltaSeconds;
    if (game.trayCooldown <= 0) {
      const pool = PLACES[game.spot];
      const trayY = pool.y + 5;
      // half the pool's width at the tray's line
      const half =
        pool.waterRadiusX *
        Math.sqrt(Math.max(0.2, 1 - Math.pow((trayY - pool.waterY) / pool.waterRadiusY, 2)));
      const direction = Math.random() < 0.5 ? 1 : -1;
      game.tray = {
        pool: game.spot,
        x: pool.waterX - direction * (half - 2),
        endX: pool.waterX + direction * (half - 2),
        y: trayY,
        direction,
        speed: (2 * half - 4) / 6.5, // crosses in 6.5 s
        fade: 0, // fade: 0..1 in, then counts on to 1.6 out
        taken: false,
        lost: false,
      };
      game.trayCooldown = randomBetween(14, 22);
    }
  }
  if (game.tray) {
    game.tray.x += game.tray.direction * game.tray.speed * deltaSeconds;
    if (trayLeaving(game.tray)) game.tray.fade += deltaSeconds * 2.5;
    else game.tray.fade = Math.min(1, game.tray.fade + deltaSeconds * 3);
    if (trayLeaving(game.tray) && game.tray.fade >= 1.6) game.tray = null;
  }
}

/* ===== input ===== */
function himHit(x: number, y: number): boolean {
  if (game.walk || game.spot === 'deck') return false;
  const pool = PLACES[game.spot];
  return Math.abs(x - pool.x) <= (dumpled() ? 12 : 10) && y >= pool.y - 17 && y <= pool.y + 4;
}
/** Where a scene tap pulls toward each place: a centre and how far its pull reaches (x and y). */
const TAP_PULL: Record<PlaceId, readonly [x: number, y: number, reachX: number, reachY: number]> = {
  hot: [PLACES.hot.waterX, PLACES.hot.waterY, 30, 22],
  warm: [PLACES.warm.waterX, PLACES.warm.waterY, PLACES.warm.tapRadiusX, PLACES.warm.tapRadiusY],
  cold: [PLACES.cold.waterX, PLACES.cold.waterY, PLACES.cold.tapRadiusX, PLACES.cold.tapRadiusY],
  deck: [52, 58, 34, 22], // the wooden deck in front of the house
};
const PLACE_IDS: readonly PlaceId[] = ['hot', 'warm', 'cold', 'deck'];
// The place nearest a scene tap, each distance scaled by how far that place's pull reaches.
function nearestPlace(x: number, y: number): PlaceId {
  let nearest: PlaceId = 'deck';
  let nearestDistance = Infinity;
  for (const placeId of PLACE_IDS) {
    const [centreX, centreY, reachX, reachY] = TAP_PULL[placeId];
    const distance = Math.hypot((x - centreX) / reachX, (y - centreY) / reachY);
    if (distance < nearestDistance) {
      nearest = placeId;
      nearestDistance = distance;
    }
  }
  return nearest;
}
// A tap at world (x, y): the sake tray first, then the twists, him, the noren, the nearest place;
// in the panel, the place buttons and the towels.
function tap(x: number, y: number): void {
  if (game.state !== 'play') return;
  if (game.massage) {
    massageTap(game.massage, x, y);
    return;
  }
  if (
    game.tray &&
    !game.tray.lost &&
    !game.tray.taken &&
    Math.hypot(x - game.tray.x, y - (game.tray.y - 4)) < 11
  ) {
    game.tray.taken = true;
    const earned = 150 * game.multiplier;
    game.points += earned;
    game.zen = Math.min(100, game.zen + 10);
    game.heat = Math.min(100, game.heat + 12);
    game.sipTime = 2.2;
    pop(game.tray.x, game.tray.y - 16, t('+{n} KANPAI!', { n: earned }), '#ffd84a', 1.4);
    sfx.sake();
    sparkle(game.tray.x, game.tray.y - 6, 10);
    return;
  }
  if (y < SCENE_HEIGHT) {
    if (monkeyHit(x, y)) {
      shoo();
      return;
    }
    if (milkHit(x, y)) {
      useMilk();
      return;
    }
    if (bucketHit(x, y)) {
      useBucket();
      return;
    }
    if (himHit(x, y)) {
      useTowel();
      return;
    }
    if (norenHit(x, y) && tapNoren()) return;
    goTo(nearestPlace(x, y));
    return;
  }
  const button = buttonAt(x, y);
  if (button) goTo(button.place);
  else if (
    x >= PANEL_LEFT - 2 &&
    x <= PANEL_LEFT + 33 &&
    y >= TOWEL_ROW_Y - 3 &&
    y <= TOWEL_ROW_Y + 9
  )
    useTowel(); // the towel icons in the panel work too
}
stage.addEventListener('pointerdown', (event) => {
  const at = worldPoint(canvas, event, WORLD_WIDTH, WORLD_HEIGHT);
  tap(at.x, at.y);
});
window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (game.massage) {
    if (key === 'm' || key === 'M') toggleMute();
    else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) nextMassagePanel(game.massage);
    } else if (key === 'Escape') finishMassage();
    return;
  }
  if (key === ' ' || key === 'Enter') {
    event.preventDefault();
    if (event.repeat) return;
    if (game.state === 'title' || (game.state === 'over' && game.overTime <= 0)) startGame();
    else useTowel();
  } else if (key === 'm' || key === 'M') toggleMute();
  else if (key === '1' || key === 'h' || key === 'H') goTo('hot');
  else if (key === '2' || key === 'w' || key === 'W') goTo('warm');
  else if (key === '3' || key === 'c' || key === 'C') goTo('cold');
  else if (key === '4' || key === 'd' || key === 'D') goTo('deck');
  else if (key === 't' || key === 'T') useTowel();
  else if (key === 'r' || key === 'R') useBucket();
  else if (key === 'g' || key === 'G') {
    if (game.milk) useMilk();
  } else if (key === 's' || key === 'S') {
    if (shooable()) shoo();
  }
});
const toggleMute = muteButton(byId('mute'));
onLevelPick(LEVELS, (level) => {
  game.curLevel = level;
  const index = LEVELS.indexOf(level);
  game.levelIndex = index === 1 ? 1 : index === 2 ? 2 : 0;
  startGame();
});
byId('levels').addEventListener('click', () => {
  game.state = 'title';
  game.cooked = null; // he is himself again behind the title
  game.dumpleTime = -1;
  elOver.hidden = true;
  elTitle.hidden = false;
});
byId('again').addEventListener('click', startGame);

/* ===== start ===== */
hud();
startLoop(update, draw);
