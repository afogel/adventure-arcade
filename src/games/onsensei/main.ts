/**
 * Onsensei: walk a first-time visitor between the pools of a mountain onsen and keep them relaxed.
 * Built into one inline script by tools/build-games.mjs.
 */
import { unlockAudio, muteButton } from '../engine/audio';
import { t } from './i18n';
import { reportProgress, reportScore, onLevelPick, stored } from '../engine/arcade';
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
  SPEED_BONUS_PER_SEC,
  HOT_PEAK_TARGET,
  COLD_DIP_TARGET,
  FINAL_LANTERN_GRACE,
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
  ACTION_STRIP,
} from './data';
import type { EventType, PlaceId, Point, BatherId } from './data';
import { elTitle, elOver, reduceMotion, elSoak, stage, canvas } from './page';
import { randomBetween, pick, pathLength } from './helpers';
import { game, bestStore } from './state';
import type { PlannedEvent, ActiveEvent, Cooked, Walk, Banner } from './state';
import { restartMusic, sfx, updateSoundscape, stopSoundscape } from './sfx';
import {
  chapter,
  difficulty,
  himPosition,
  cookPoof,
  dumpled,
  DUMPLE_POOF,
  dumplePoof,
  busy,
  monkeyIn,
  withZenMonkey,
  withPartner,
  withCapybara,
  inYuzuWarm,
  place,
  placePull,
  inBand,
  crowded,
  cycleStepAt,
  onIce,
  HOP_TIME,
  trayLeaving,
  shooable,
  dwelling,
  nextAction,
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
  eggHit,
  tapEgg,
  iceHit,
  meltIce,
  showTip,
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

/* ===== bather persistence ===== */
const batherStore = stored('onsensei.bather');
function readBather(): BatherId {
  return batherStore.read() === 'her' ? 'her' : 'him';
}
game.bather = readBather();
const btnHim = byId('pick-him');
const btnHer = byId('pick-her');
function syncBatherButtons(): void {
  btnHim.classList.toggle('active', game.bather === 'him');
  btnHer.classList.toggle('active', game.bather === 'her');
}
syncBatherButtons();
btnHim.addEventListener('click', () => {
  game.bather = 'him';
  batherStore.save('him');
  syncBatherButtons();
});
btnHer.addEventListener('click', () => {
  game.bather = 'her';
  batherStore.save('her');
  syncBatherButtons();
});

/* ===== game flow ===== */
function startGame(): void {
  unlockAudio();
  game.state = 'play';
  game.won = false;
  game.endless = false;
  game.finalLanternTime = 0;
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
  game.offStepTime = 0;
  game.cycleHotPeak = false;
  game.cycleColdDip = false;
  game.cycleClean = true;
  game.curEvent = null;
  game.nextEvent = null; // armed once chapter >= 2
  game.lastType = '';
  game.guests = [];
  game.tray = null;
  game.trayCooldown = 5; // early sake tray on Lantern 1 so players discover it naturally
  game.sakeGivenOnLantern1 = false;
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
  game.duskAlpha = 0;
  game.nightAlpha = 0;
  game.snowBgAlpha = 0;
  game.seenTips = new Set<string>();
  restartMusic();
  game.tapHintTime = 5;
  game.massage = null;
  game.secretFound = false;
  game.norenTaps = [];
  game.norenSway = 0;
  resetTwists();
  elTitle.hidden = true;
  elOver.hidden = true;
  hud();
}

/* ---------- events: progressive unlock (chapter 2: weather, chapter 4: bus tours) ---------- */
function eventPool(): readonly EventType[] {
  return chapter() >= 4 ? ['snow', 'sun', 'surge', 'bus'] : ['snow', 'sun', 'surge'];
}
function plan(when: number): PlannedEvent {
  const pool = eventPool();
  const filtered = pool.filter((type) => type !== game.lastType);
  const type = pick(filtered.length > 0 ? filtered : pool);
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
  const gap = Math.max(8, randomBetween(12, 19) / Math.sqrt(ramp));
  game.nextEvent = plan(game.playTime + gap);
  game.curEvent = null;
}

function gameOver(): void {
  game.state = 'over';
  game.overTime = game.won && !game.endless ? 2.4 : 1.1;
  stopSoundscape();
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
    game.walk = null;
    game.bodyEffects = [];
    game.overTime = reduceMotion ? COOKED_PANEL_REDUCED : COOKED_PANEL - Math.min(time, poof);
    if (already) sfx.ding();
    else if (reduceMotion) sfx.poof();
    else if (game.dumpleTime < 0) sfx.sizzle();
    game.dumpleTime = -1;
  } else if (!game.won) sfx.over();
  let base = Math.floor(game.points);
  let bonus = '';
  if (game.won && !game.endless) {
    const speed = Math.max(0, Math.round((PAR - game.playTime) * SPEED_BONUS_PER_SEC));
    const calm = Math.round(game.zen * 20);
    base += 5000 + speed + calm;
    bonus = t('TOTONOU +5000<br>SPEED +{speed} &middot; CALM +{calm}', { speed, calm });
    game.score = Math.min(MAX_SCORE, Math.round(base * game.curLevel.m));
    reportScore(game.score);
    if (game.score > game.best) {
      game.best = game.score;
      bestStore.save(game.best);
    }
  } else if (!game.endless) {
    game.score = Math.min(MAX_SCORE, Math.round(base * game.curLevel.m));
    reportScore(game.score);
    if (game.score > game.best) {
      game.best = game.score;
      bestStore.save(game.best);
    }
  }
  showResults(base, bonus);
}

/* ---------- the cooked-dumpling ending ---------- */
const COOKED_GRACE = 2;
const COOKED_PANEL = 3.3;
const COOKED_PANEL_REDUCED = 1.4;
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

/* ---------- a dumpling while scalding ---------- */
const UNDUMPLE_AT = 70;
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
  if (!game.walk && game.spot === 'cold') {
    const earned = 120 * game.multiplier;
    game.points += earned;
    game.zen = Math.min(100, game.zen + 10);
    pop(x, top - 16, t('AL DENTE! +{n}', { n: earned }), '#8fd14f', 1.5);
  } else {
    pop(x, top - 16, t('UN-DUMPLED!'), '#bfe8ff', 1.3);
  }
  game.undumpleTime = 0;
}

/* ---------- walking: out of the water at the rim, along the stone path, in at the next rim ---------- */
const WALK_SPEED = 40;
const SHORTEST_WALK = 0.7;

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
  const detourOk = (game.rinseQueued || game.milkQueued) && destination === 'deck';
  game.walk = null;
  game.spot = destination;
  if (destination !== 'deck') {
    splash(PLACES[destination].x, PLACES[destination].y, 10);
    sfx.splash();
    etiquette(destination);
  } else {
    sfx.step();
    if (game.cycleStep === 1 && !detourOk) game.deckDetourTime = 1.5;
    if (game.milkQueued && game.milk) drinkMilk();
    if (game.rinseQueued) startRinse();
  }
  game.milkQueued = false;
  game.rinseQueued = false;
  // WARM is a sanctuary: visiting it PAUSES cycleStep instead of resetting!
  if (destination === 'warm') {
    game.cycleTime = 0;
    return;
  }
  // Preserving step 1 for rinse/milk detours or brief deck grace window
  if (game.cycleStep === 1 && destination !== 'cold' && destination !== 'hot' && !detourOk) {
    if (game.deckDetourTime <= 0) {
      game.cycleStep = 0;
      game.cycleHotPeak = false;
      game.cycleColdDip = false;
    }
  } else if (game.cycleStep === REST_STEP && destination !== 'deck' && destination !== 'cold') {
    game.cycleStep = 0;
    game.cycleHotPeak = false;
    game.cycleColdDip = false;
  }
  game.cycleTime = 0;
}

// A cold towel: instant -10 heat relief + 5.5s heat-rise shield, usable anywhere when hot!
function useTowel(): void {
  if (game.state !== 'play') return;
  if ((game.walk || game.spot === 'deck') && game.heat <= game.bandHi) {
    pop(PLACES.deck.x, PLACES.deck.y - 34, t('SOAK FIRST'), '#bfe8ff', 1);
    sfx.nope();
    return;
  }
  if (game.towelTime > 0) return;
  if (game.towels <= 0) {
    const pos = himPosition();
    pop(pos.x, pos.y - 22, t('NO TOWELS'), '#ff7a8a', 1);
    sfx.nope();
    return;
  }
  game.towels--;
  game.towelTime = 5.5;
  game.heat = Math.max(0, game.heat - 10);
  sfx.towel();
  const pos = himPosition();
  pop(pos.x, pos.y - 22, 'AAAH...', '#bfe8ff', 1.2);
}

// The cycle is complete: points, PERFECT grading, multiplier, towel, and maybe win (unless endless).
function totonou(): void {
  const perfect = game.cycleHotPeak && game.cycleColdDip && game.cycleClean;
  const baseEarned = 300 * game.multiplier;
  const perfectBonus = perfect ? 150 * game.multiplier : 0;
  const earned = baseEarned + perfectBonus;
  game.points += earned;
  game.totonouCount++;
  reportProgress(Math.min(game.totonouCount, GOAL), GOAL);
  const shown: Banner = {
    age: 0,
    points: earned,
    multiplier: game.multiplier,
    win: false,
    perfect,
  };
  game.banner = shown;
  if (perfect) {
    game.zen = Math.min(100, game.zen + 15);
    sfx.perfect();
  } else {
    sfx.toto();
  }
  game.multiplier = Math.min(MAX_MULTIPLIER, game.multiplier + 1);
  game.towels = Math.min(MAX_TOWELS, game.towels + 1);
  game.cycleStep = 0;
  game.cycleTime = 0;
  game.offStepTime = 0;
  game.cycleHotPeak = false;
  game.cycleColdDip = false;
  game.cycleClean = true;
  game.happyTime = 3;
  sparkle(PLACES.deck.x, PLACES.deck.y - 20, perfect ? 32 : 24);
  if (game.totonouCount >= GOAL && !game.endless) {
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
  if (game.walk?.destination === 'deck') game.rinseQueued = true;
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
function updateLighting(deltaSeconds: number): void {
  const targetDusk = game.endless || game.totonouCount >= 4 ? 0 : game.totonouCount >= 2 ? 1 : 0;
  const targetNight = game.endless || game.totonouCount >= 4 ? 1 : 0;
  const targetSnow = game.curEvent?.type === 'snow' ? 1 : 0;
  const rate = deltaSeconds * 0.45;
  const move = (cur: number, target: number): number =>
    cur < target ? Math.min(target, cur + rate) : Math.max(target, cur - rate);
  game.duskAlpha = move(game.duskAlpha, targetDusk);
  game.nightAlpha = move(game.nightAlpha, targetNight);
  game.snowBgAlpha = move(game.snowBgAlpha, targetSnow);
}

function update(deltaSeconds: number): void {
  game.now += deltaSeconds;
  if (game.massage) {
    updateMassage(game.massage, deltaSeconds);
    return;
  }
  game.norenSway = Math.max(0, game.norenSway - deltaSeconds);
  const playing = game.state === 'play';
  updateLighting(deltaSeconds);
  updateAmbient(deltaSeconds);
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

function updatePlay(deltaSeconds: number): void {
  game.playTime += deltaSeconds;
  updateSoundscape(deltaSeconds, {
    totonouCount: game.totonouCount,
    endless: game.endless,
    sakura: game.sakura !== null,
    zen: game.zen,
    heat: game.heat,
    eventType: game.curEvent?.type ?? null,
    massage: false,
  });
  updateBody(deltaSeconds);
  updateDumpled(deltaSeconds);
  // Anti-stall nudge on Lantern 5 (4/5 complete)
  if (game.totonouCount === GOAL - 1 && !game.endless) {
    game.finalLanternTime += deltaSeconds;
    if (game.finalLanternTime >= FINAL_LANTERN_GRACE) {
      showTip('finish5', 80, 32, t('FINISH 5TH LANTERN!'), '#ffd84a');
    }
  }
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
  if (game.state !== 'play') return;
  // Arm weather events once chapter >= 2
  if (chapter() >= 2 && !game.curEvent && !game.nextEvent) {
    game.nextEvent = plan(game.playTime + 6);
  }
  if (!game.curEvent && game.nextEvent && game.playTime >= game.nextEvent.startAt)
    startEvent(game.nextEvent);
  if (game.curEvent && game.playTime >= game.curEvent.endAt) endEvent(game.curEvent);
  updateTwists(deltaSeconds);
  updateTray(deltaSeconds);
  game.towelTime = Math.max(0, game.towelTime - deltaSeconds);
  game.sipTime = Math.max(0, game.sipTime - deltaSeconds);
  game.happyTime = Math.max(0, game.happyTime - deltaSeconds);
  game.tapHintTime = Math.max(0, game.tapHintTime - deltaSeconds);
  game.warnTime -= deltaSeconds;
  if (game.zen < 30 && game.warnTime <= 0) {
    sfx.warn();
    game.warnTime = 1.2;
  }
  if (game.zen <= 0) gameOver();
}

function updateBody(deltaSeconds: number): void {
  const ramp = difficulty();
  const here = place();
  const heatSpeedUp = 1 + (ramp - 1) * (here === 'hot' || here === 'cold' ? 0.5 : 0.9);
  const harmSpeedUp = 0.75 + (ramp - 1) * 0.55;
  const pull = placePull(here);
  const narrow = Math.min(7, (ramp - 1) * BAND_NARROWING + Math.max(0, game.playTime - 108) / 100);
  game.bandLo = BAND_LO + narrow;
  game.bandHi = BAND_HI - narrow;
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
  if (game.heat > SCALDING) {
    game.lastScaldAt = game.playTime;
    game.cycleClean = false;
  }
  if (game.heat < FREEZING) {
    game.cycleClean = false;
  }
  const comfy = inBand();
  const pruny = game.prune >= PRUNY_AT;
  // WARM sanctuary heals faster (+6/s, or +8/s with Yuzu!)
  const baseHeal = inYuzuWarm() ? 8 : here === 'warm' ? 6 : 4;
  if (comfy && !pruny) game.zen += baseHeal * deltaSeconds;
  // Friendly companions heal Zen passively in any pool
  if (withZenMonkey() || withPartner() || withCapybara()) game.zen += 3 * deltaSeconds;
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
    const companionBonus = withZenMonkey() || withPartner() ? 1.5 : 1;
    const stallFactor =
      game.totonouCount === GOAL - 1 &&
      !game.endless &&
      game.finalLanternTime >= FINAL_LANTERN_GRACE
        ? 0.25
        : 1;
    const gain =
      10 *
      PLACES[here].pointsFactor *
      game.multiplier *
      (game.sakura ? 2 : 1) *
      companionBonus *
      stallFactor *
      deltaSeconds;
    game.points += gain;
    game.secondPoints += gain;
  }
}

function updateCycle(deltaSeconds: number): void {
  if (dwelling()) {
    game.offStepTime = 0;
  } else {
    game.offStepTime += deltaSeconds;
  }
  if (game.walk) return;
  const step = cycleStepAt(game.cycleStep);
  if (game.spot !== step.place) return;
  // Track thermal contrast flags for PERFECT TOTONOU!
  if (game.cycleStep === 0 && game.heat >= HOT_PEAK_TARGET) game.cycleHotPeak = true;
  if (game.cycleStep === 1 && game.heat <= COLD_DIP_TARGET) game.cycleColdDip = true;
  game.cycleTime += deltaSeconds;
  if (game.cycleTime < step.need) return;
  if (game.cycleStep === REST_STEP) {
    totonou();
    return;
  }
  game.cycleStep++;
  game.cycleTime = 0;
  game.offStepTime = 0;
  sfx.pip();
  if (game.cycleStep === 1) {
    pop(PLACES.hot.x, PLACES.hot.y - 22, t('DONE! GO COLD!'), '#7fc8ff', 1.3);
    sparkle(PLACES.cold.x, PLACES.cold.y - 8, 10);
  } else {
    pop(PLACES.cold.x, PLACES.cold.y - 22, t('DONE! GO DECK!'), '#ffd84a', 1.3);
    sparkle(PLACES.deck.x, PLACES.deck.y - 14, 10);
  }
}

// Walking: 1.28x faster panicked hops while dumpled!
function updateWalk(current: Walk, deltaSeconds: number): void {
  const [nextX, nextY] = need(current.path[current.segment + 1], 'next waypoint');
  const deltaX = nextX - current.x;
  const deltaY = nextY - current.y;
  const distance = Math.hypot(deltaX, deltaY);
  const speedMul = dumpled() ? 1.28 : 1;
  let stepLength = current.speed * speedMul * deltaSeconds;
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
  if (
    !arrived &&
    Math.floor(current.time * 8) !== Math.floor((current.time - deltaSeconds) * 8) &&
    Math.floor(current.time * 8) % (dumpled() ? HOP_TIME * 8 : 2) === 0
  )
    sfx.step();
}

/* ---------- sake tray ---------- */
function updateTray(deltaSeconds: number): void {
  if (!game.tray && !game.walk && game.spot !== 'deck') {
    game.trayCooldown -= deltaSeconds;
    if (game.trayCooldown <= 0) {
      // On Lantern 1, only give one early introductory sake tray
      if (chapter() === 1 && game.sakeGivenOnLantern1) return;
      game.sakeGivenOnLantern1 = true;
      const pool = PLACES[game.spot];
      const trayY = pool.y + 5;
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
        speed: (2 * half - 4) / 6.5,
        fade: 0,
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
  const pos = himPosition();
  if (pos.onFoot) {
    return (
      game.heat > game.bandHi && Math.abs(x - pos.x) <= 11 && y >= pos.y - 26 && y <= pos.y + 2
    );
  }
  const pool = PLACES[game.spot];
  return Math.abs(x - pool.x) <= (dumpled() ? 12 : 10) && y >= pool.y - 17 && y <= pool.y + 4;
}
const TAP_PULL: Record<PlaceId, readonly [x: number, y: number, reachX: number, reachY: number]> = {
  hot: [PLACES.hot.waterX, PLACES.hot.waterY, 30, 22],
  warm: [PLACES.warm.waterX, PLACES.warm.waterY, PLACES.warm.tapRadiusX, PLACES.warm.tapRadiusY],
  cold: [PLACES.cold.waterX, PLACES.cold.waterY, PLACES.cold.tapRadiusX, PLACES.cold.tapRadiusY],
  deck: [52, 58, 34, 22],
};
const PLACE_IDS: readonly PlaceId[] = ['hot', 'warm', 'cold', 'deck'];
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

function takeTray(): void {
  if (!game.tray) return;
  game.tray.taken = true;
  const earned = 150 * game.multiplier;
  game.points += earned;
  game.zen = Math.min(100, game.zen + 10);
  game.heat = Math.min(100, game.heat + 12);
  game.sipTime = 2.2;
  pop(game.tray.x, game.tray.y - 16, t('+{n} KANPAI! +HEAT', { n: earned }), '#ffd84a', 1.4, 5);
  sfx.sake();
  sparkle(game.tray.x, game.tray.y - 6, 10);
}

function performNextAction(): boolean {
  const action = nextAction();
  switch (action.kind) {
    case 'towel':
      useTowel();
      return true;
    case 'shoo':
      shoo();
      return true;
    case 'rinse':
      useBucket();
      return true;
    case 'sake':
      takeTray();
      return true;
    case 'egg':
      if (game.egg?.state === 'ready') game.seenTips.add('eggDone');
      tapEgg();
      return true;
    case 'milk':
      useMilk();
      return true;
    case 'ice':
      meltIce();
      return true;
    case 'cool':
    case 'warm':
    case 'dry':
    case 'wait-blocked':
    case 'step-go':
      if (action.button) goTo(action.button);
      return true;
    case 'step-stay':
    case 'walking':
      return true;
  }
}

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
    takeTray();
    return;
  }
  if (y < SCENE_HEIGHT) {
    if (monkeyHit(x, y)) {
      shoo();
      return;
    }
    if (eggHit(x, y)) {
      if (game.egg?.state === 'ready') game.seenTips.add('eggDone');
      tapEgg();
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
    if (iceHit(x, y)) {
      meltIce();
      return;
    }
    if (himHit(x, y)) {
      useTowel();
      return;
    }
    if (norenHit(x, y) && tapNoren()) return;
    if (
      !game.banner &&
      x >= ACTION_STRIP.x &&
      x <= ACTION_STRIP.x + ACTION_STRIP.width &&
      y >= ACTION_STRIP.y &&
      y <= ACTION_STRIP.y + ACTION_STRIP.height
    ) {
      performNextAction();
      return;
    }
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
    useTowel();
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
byId('endless').addEventListener('click', () => {
  game.endless = true;
  game.state = 'play';
  game.finalLanternTime = 0;
  game.zen = Math.max(game.zen, 70);
  elOver.hidden = true;
  restartMusic();
  hud();
});
byId('levels').addEventListener('click', () => {
  game.state = 'title';
  game.cooked = null;
  game.dumpleTime = -1;
  stopSoundscape();
  elOver.hidden = true;
  elTitle.hidden = false;
});
byId('again').addEventListener('click', startGame);

/* ===== start ===== */
hud();
startLoop(update, draw);
