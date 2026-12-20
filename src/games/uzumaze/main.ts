// Uzumaze!: Naruto whirlpools current-grid puzzle for Adventure Arcade.
// Mobile-first adaptation of Zoombinis' Bubblewonder Abyss set under the Onaruto Bridge.

import {
  bestScore,
  levelLabel,
  onLevelPick,
  reportPlaying,
  reportProgress,
  reportScore,
} from '../engine/arcade';
import { muteButton, unlockAudio } from '../engine/audio';
import { buttonById, byId, canvasById, context2d } from '../engine/dom';
import { clamp, lerp } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import {
  SCALE,
  WORLD_H,
  WORLD_W,
  cellCenter,
  describeTile,
  gateBoxes,
  gridCellAt,
  queueBoxes,
  renderFrame,
} from './art';
import type { ActiveBoatDraw, CoupleMood, FlashRing, FloatPopup } from './art';
import { t } from './i18n';
import { CROSSINGS, LEVELS } from './puzzles';
import type { CrossingDef, LevelDef } from './puzzles';
import {
  ROWS,
  SCORE_PHOTO,
  SCORE_SAFE_BOAT,
  SCORE_VIP_BONUS,
  applyTideShift,
  cloneGrid,
  countAnchored,
  dirDelta,
  previewPath,
  scoreCrossing,
  simulateLaunch,
  tileAt,
  updateStreak,
} from './rules';
import type { Boat, LaunchResult, PreviewPoint, Tile, VoyageTrace } from './rules';
import {
  sfxAim,
  sfxAnchor,
  sfxBell,
  sfxBump,
  sfxFlip,
  sfxGameOver,
  sfxLaunch,
  sfxPhoto,
  sfxSafe,
  sfxSelect,
  sfxStageClear,
  sfxStep,
  sfxTideShift,
  sfxTurn,
  sfxWhirlpool,
} from './sfx';

type Screen = 'title' | 'play' | 'guide' | 'tally' | 'over';

const MAX_SCORE = 200_000;
const STEP_SECS = 0.28;
const EXIT_SECS = 0.36;
const SINK_SECS = 0.55;
const FAST_MULT = 2.6;

interface SailingState {
  readonly result: LaunchResult;
  voyageIdx: number;
  stepIdx: number;
  stepAge: number;
  phase: 'step' | 'exit' | 'sink';
  fast: boolean;
  lastPlayedStep: number;
}

const canvas = canvasById('game');
const ctx = context2d(canvas);
canvas.width = WORLD_W * SCALE;
canvas.height = WORLD_H * SCALE;
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

const scoreEl = byId('score');
const clockEl = byId('clock');
const padEl = byId('pad');
const launchBtn = buttonById('launch');
const shiftBtn = buttonById('shift');
const shiftLabelEl = byId('shiftlabel');
const shiftCountEl = byId('shiftcount');
const guideBtn = buttonById('guidebtn');
const titleOverlay = byId('title');
const guideOverlay = byId('guide');
const guideCloseBtn = buttonById('guideclose');
const tallyOverlay = byId('tally');
const tallyHeadEl = byId('tallyhead');
const tallyRowsEl = byId('tallyrows');
const tallyTotalEl = byId('tallytotal');
const nextBtn = buttonById('next');
const overOverlay = byId('over');
const verdictEl = byId('verdict');
const finalEl = byId('final');
const rankEl = byId('rank');
const storyEl = byId('story');
const statsEl = byId('stats');
const modeEl = byId('mode');
const againBtn = buttonById('again');
const levelsBtn = buttonById('levels');

const toggleMute = muteButton(buttonById('mute'));
const bestStore = bestScore('uzumaze.best');

const firstLevel: LevelDef = LEVELS[0] ?? {
  index: 0,
  n: 'CALM TIDE',
  m: 1,
  shifts: 2,
  previewSteps: 4,
  sub: '4-step sonar',
};
const firstCrossings: readonly CrossingDef[] = CROSSINGS[0] ?? [];
const firstCrossing = firstCrossings[0];
if (!firstCrossing) {
  throw new Error('Uzumaze level data missing');
}

let screen: Screen = 'title';
let time = 0;
let level: LevelDef = firstLevel;
let levelCrossings: readonly CrossingDef[] = firstCrossings;
let crossingIndex = 0;
let crossing: CrossingDef = firstCrossing;
let grid: Tile[][] = cloneGrid(crossing.grid);
let queue: Boat[] = [...crossing.boats];
let savedBoats: Boat[] = [];
let lostBoats: Boat[] = [];
let selectedBoatIdx = 0;
let aimedGateCol = crossing.gates[0] ?? 2;
let shiftsLeft = level.shifts;
let crossingScore = 0;
let crossingStreak = 0;
let crossingStreakBonus = 0;
let crossingPhotos = 0;
let crossingSavedVip = 0;
let crossingElapsed = 0;
let totalScore = 0;
let totalSaved = 0;
let totalBoatsRun = 0;
let crossingsCleared = 0;
let sailing: SailingState | null = null;
let dragBoatIdx: number | null = null;
let dragPos = { x: 0, y: 0 };
let inspected: {
  readonly col: number;
  readonly row: number;
  readonly text: string;
  ttl: number;
} | null = null;
let popups: FloatPopup[] = [];
let rings: FlashRing[] = [];
let coupleMood: CoupleMood = 'idle';
let coupleMoodTtl = 0;
let tideFlash = 0;
let shake = 0;
let cachedPreview: PreviewPoint[] = [];
let previewDirty = true;

function padScore(v: number): string {
  return String(Math.max(0, Math.round(v))).padStart(6, '0');
}

function setMood(mood: CoupleMood, ttl: number): void {
  coupleMood = mood;
  coupleMoodTtl = ttl;
}

function spawnPopup(text: string, x: number, y: number, color: string, maxAge = 1.0): void {
  popups.push({ text, x, y, color, age: 0, maxAge });
}

function spawnRing(x: number, y: number, color: string, maxR = 28, maxAge = 0.45): void {
  rings.push({ x, y, color, age: 0, maxAge, maxR });
}

function recomputePreview(): void {
  previewDirty = false;
  const boat = queue[selectedBoatIdx];
  if (!boat || sailing !== null || level.previewSteps <= 0) {
    cachedPreview = [];
    return;
  }
  cachedPreview = previewPath(grid, boat, aimedGateCol, level.previewSteps);
}

function updateHud(): void {
  scoreEl.textContent = padScore(totalScore + crossingScore);
  const mins = Math.floor(crossingElapsed / 60);
  const secs = Math.floor(crossingElapsed % 60);
  clockEl.textContent = `${String(mins)}:${String(secs).padStart(2, '0')}`;

  if (sailing !== null) {
    launchBtn.textContent = t('2x FAST');
    launchBtn.classList.toggle('fast', true);
  } else {
    launchBtn.textContent = t('LAUNCH');
    launchBtn.classList.toggle('fast', false);
  }

  shiftLabelEl.textContent = t('TIDE SHIFT');
  shiftCountEl.textContent = t('SHIFTS {n}', { n: shiftsLeft });
  shiftBtn.classList.toggle('empty', shiftsLeft <= 0);
}

function showOverlay(nextScreen: Screen): void {
  screen = nextScreen;
  titleOverlay.hidden = nextScreen !== 'title';
  guideOverlay.hidden = nextScreen !== 'guide';
  tallyOverlay.hidden = nextScreen !== 'tally';
  overOverlay.hidden = nextScreen !== 'over';
  padEl.hidden = nextScreen !== 'play';
  reportPlaying(nextScreen === 'play');
}

function loadCrossing(idx: number): void {
  const next = levelCrossings[idx] ?? levelCrossings[0];
  if (!next) return;
  crossingIndex = idx;
  crossing = next;
  grid = cloneGrid(crossing.grid);
  queue = [...crossing.boats];
  savedBoats = [];
  lostBoats = [];
  selectedBoatIdx = 0;
  aimedGateCol = crossing.gates[0] ?? 2;
  shiftsLeft = level.shifts;
  crossingScore = 0;
  crossingStreak = 0;
  crossingStreakBonus = 0;
  crossingPhotos = 0;
  crossingSavedVip = 0;
  crossingElapsed = 0;
  sailing = null;
  dragBoatIdx = null;
  inspected = null;
  popups = [];
  rings = [];
  tideFlash = 0;
  shake = 0;
  setMood('idle', 0);
  previewDirty = true;
  updateHud();
}

function startRun(picked: LevelDef): void {
  unlockAudio();
  level = picked;
  levelCrossings = CROSSINGS[picked.index] ?? firstCrossings;
  totalScore = 0;
  totalSaved = 0;
  totalBoatsRun = 0;
  crossingsCleared = 0;
  loadCrossing(0);
  showOverlay('play');
  sfxSelect();
}

function triggerTideShift(): void {
  if (screen !== 'play' || shiftsLeft <= 0) return;
  unlockAudio();
  const flipped = applyTideShift(grid);
  shiftsLeft -= 1;
  tideFlash = 1;
  previewDirty = true;
  sfxTideShift();
  spawnPopup(flipped > 0 ? t('FLIP!') : t('TIDE SHIFT'), WORLD_W / 2, 180, '#9fe9ff', 0.9);
  setMood('cheer', 0.9);
  updateHud();
}

function launchSelected(gateCol: number): void {
  if (screen !== 'play') return;
  unlockAudio();
  if (sailing !== null) {
    sailing.fast = !sailing.fast;
    sfxSelect();
    return;
  }
  const boat = queue[selectedBoatIdx];
  if (!boat) return;
  aimedGateCol = gateCol;
  const result = simulateLaunch(grid, boat, gateCol);
  queue.splice(selectedBoatIdx, 1);
  if (selectedBoatIdx >= queue.length) selectedBoatIdx = Math.max(0, queue.length - 1);
  sailing = {
    result,
    voyageIdx: 0,
    stepIdx: 0,
    stepAge: 0,
    phase: 'step',
    fast: false,
    lastPlayedStep: -1,
  };
  inspected = null;
  previewDirty = true;
  sfxLaunch();
  updateHud();
}

function finishVoyageOutcome(v: VoyageTrace): void {
  const c = cellCenter(clamp(v.exitCol, 0, 4), clamp(v.exitRow, 0, ROWS - 1));
  const { streak, bonus } = updateStreak(crossingStreak, v.outcome);
  crossingStreak = streak;
  if (v.outcome === 'safe') {
    savedBoats.push(v.boat);
    crossingStreakBonus += bonus;
    const vipAdd = v.boat.vip ? SCORE_VIP_BONUS : 0;
    if (v.boat.vip) crossingSavedVip += 1;
    const gained = SCORE_SAFE_BOAT + bonus + vipAdd;
    crossingScore += gained;
    sfxSafe(streak);
    spawnPopup(t('SAFE! +{n}', { n: gained }), c.x, 82, '#8fd14f', 1.1);
    if (v.boat.vip) {
      spawnPopup(t('VIP +{n}', { n: vipAdd }), c.x, 66, '#ffd257', 1.2);
      setMood('kiss', 1.8);
    } else {
      setMood('cheer', 1.0);
    }
    spawnRing(c.x, 96, '#8fd14f', 24, 0.45);
  } else if (v.outcome === 'parked') {
    sfxAnchor();
    spawnPopup(t('HELD!'), c.x, c.y, '#ffd770', 0.9);
  } else {
    lostBoats.push(v.boat);
    sfxWhirlpool();
    shake = 1;
    spawnPopup(t('WHOOSH!'), c.x, c.y, '#ff7a6a', 1.0);
    setMood('gasp', 1.2);
  }
}

function finishCrossing(): void {
  const stranded = countAnchored(grid);
  const breakdown = scoreCrossing({
    totalBoats: crossing.boats.length,
    saved: savedBoats.length,
    savedVip: crossingSavedVip,
    lost: lostBoats.length,
    stranded,
    streakBonus: crossingStreakBonus,
    photosSnapped: crossingPhotos,
    shiftsLeft,
    elapsedSecs: crossingElapsed,
  });

  const scaledTotal = Math.round(breakdown.total * level.m);
  totalScore = Math.min(MAX_SCORE, totalScore + scaledTotal);
  totalSaved += savedBoats.length;
  totalBoatsRun += crossing.boats.length;
  crossingScore = 0;

  if (breakdown.passed) {
    crossingsCleared += 1;
    reportProgress(crossingsCleared, levelCrossings.length);
    sfxStageClear();
    setMood(breakdown.perfectBonus > 0 ? 'kiss' : 'cheer', 4);
  } else {
    sfxGameOver();
    setMood('gasp', 4);
  }

  tallyHeadEl.textContent = breakdown.passed ? t('CROSSING CLEAR!') : t('SWEPT AWAY!');
  tallyRowsEl.replaceChildren();
  const addRow = (label: string, val: string): void => {
    const div = document.createElement('div');
    const a = document.createElement('span');
    a.textContent = label;
    const b = document.createElement('span');
    b.textContent = val;
    div.appendChild(a);
    div.appendChild(b);
    tallyRowsEl.appendChild(div);
  };
  addRow(
    t('BOATS SAVED {a}/{b}', { a: savedBoats.length, b: crossing.boats.length }),
    `+${String(breakdown.safeBase)}`,
  );
  if (breakdown.vipBonus > 0) addRow(t('VIP BONUS'), `+${String(breakdown.vipBonus)}`);
  if (breakdown.streakBonus > 0) addRow(t('STREAK BONUS'), `+${String(breakdown.streakBonus)}`);
  if (crossingPhotos > 0) {
    addRow(t('PHOTO BUOYS x{n}', { n: crossingPhotos }), `+${String(breakdown.photoBonus)}`);
  }
  if (breakdown.perfectBonus > 0) {
    addRow(t('PERFECT CROSSING!'), `+${String(breakdown.perfectBonus)}`);
  }
  if (breakdown.tideBonus > 0) {
    addRow(t('UNUSED TIDE SHIFT x{n}', { n: shiftsLeft }), `+${String(breakdown.tideBonus)}`);
  }
  if (breakdown.speedBonus > 0) addRow(t('SPEED BONUS'), `+${String(breakdown.speedBonus)}`);

  tallyTotalEl.textContent = `+${String(scaledTotal)}`;
  const hasMore = breakdown.passed && crossingIndex + 1 < levelCrossings.length;
  nextBtn.textContent = hasMore ? t('NEXT CROSSING') : t('SEE VOYAGE LOG');
  nextBtn.dataset['more'] = hasMore ? '1' : '0';
  showOverlay('tally');
  updateHud();
}

function showGameOver(): void {
  const bestBefore = bestStore.read();
  const finalScore = Math.round(totalScore);
  if (finalScore > bestBefore) bestStore.save(finalScore);
  const bestShown = Math.max(bestBefore, finalScore);
  reportScore(finalScore);

  const wonAll = crossingsCleared >= levelCrossings.length;
  verdictEl.textContent = wonAll
    ? t('ONARUTO MASTER!')
    : crossingsCleared >= 3
      ? t('SAFE HARBOR!')
      : t('TRY AGAIN');
  finalEl.textContent = String(finalScore);
  rankEl.textContent =
    totalSaved >= Math.round(totalBoatsRun * 0.95) && wonAll
      ? t('WHIRLPOOL CAPTAIN')
      : crossingsCleared >= 4
        ? t('AWAJI NAVIGATOR')
        : crossingsCleared >= 2
          ? t('GLASS-FLOOR SCOUT')
          : t('DRIFTED OUT TO SEA');
  storyEl.textContent = wonAll
    ? t(
        'Ariel & Arielle waved from the Onaruto Bridge as your final bubble boat cleared the Naruto whirlpools!',
      )
    : t(
        'The roaring Naruto tide spun a few boats out—adjust your launch order and try the crossing again!',
      );
  statsEl.textContent = t('CROSSINGS {c}/{of} · SAVED {s}/{t} · BEST {b}', {
    c: crossingsCleared,
    of: levelCrossings.length,
    s: totalSaved,
    t: totalBoatsRun,
    b: bestShown,
  });
  modeEl.textContent = levelLabel({ n: t(level.n), m: level.m });
  showOverlay('over');
}

function updateSailing(dt: number): void {
  const s = sailing;
  if (!s) return;
  const speed = s.fast ? FAST_MULT : 1;
  s.stepAge += dt * speed;

  const v = s.result.voyages[s.voyageIdx];
  if (!v) {
    grid = s.result.nextGrid;
    sailing = null;
    previewDirty = true;
    updateHud();
    if (queue.length === 0) finishCrossing();
    return;
  }

  if (s.phase === 'step') {
    if (s.stepIdx < v.steps.length) {
      if (s.lastPlayedStep !== s.stepIdx) {
        s.lastPlayedStep = s.stepIdx;
        const step = v.steps[s.stepIdx];
        if (step) {
          const p = cellCenter(step.col, step.row);
          if (step.events.length === 0) sfxStep();
          for (const ev of step.events) {
            switch (ev) {
              case 'turn':
                sfxTurn();
                break;
              case 'flip':
                sfxFlip();
                spawnRing(p.x, p.y, '#9fe9ff', 22, 0.38);
                spawnPopup(t('FLIP!'), p.x, p.y - 10, '#9fe9ff', 0.7);
                break;
              case 'traitMatch':
                spawnRing(p.x, p.y, '#ffd257', 20, 0.35);
                break;
              case 'bell':
                sfxBell();
                spawnRing(p.x, p.y, step.switchColor === 'amber' ? '#ffd770' : '#ff96a1', 38, 0.55);
                spawnPopup(t('BELL!'), p.x, p.y - 12, '#ffd257', 0.8);
                break;
              case 'anchorHold':
                spawnRing(p.x, p.y, '#ffd770', 22, 0.45);
                break;
              case 'bumpPush':
                sfxBump();
                spawnRing(p.x, p.y, '#ffffff', 26, 0.45);
                spawnPopup(t('BUMP!'), p.x, p.y - 12, '#fff4de', 0.8);
                break;
              case 'photo':
                crossingPhotos += 1;
                crossingScore += SCORE_PHOTO;
                sfxPhoto();
                spawnRing(p.x, p.y, '#ffffff', 34, 0.45);
                spawnPopup(t('SNAP! +{n}', { n: SCORE_PHOTO }), p.x, p.y - 12, '#ffd257', 1.0);
                break;
            }
          }
        }
      }
      if (s.stepAge >= STEP_SECS) {
        s.stepAge -= STEP_SECS;
        s.stepIdx += 1;
      }
      return;
    }
    s.stepAge = 0;
    s.phase = v.outcome === 'whirlpool' ? 'sink' : 'exit';
    return;
  }

  const targetDur = s.phase === 'sink' ? SINK_SECS : EXIT_SECS;
  if (s.stepAge >= targetDur) {
    finishVoyageOutcome(v);
    s.voyageIdx += 1;
    s.stepIdx = 0;
    s.stepAge = 0;
    s.phase = 'step';
    s.lastPlayedStep = -1;
    updateHud();
    if (s.voyageIdx >= s.result.voyages.length) {
      grid = s.result.nextGrid;
      sailing = null;
      previewDirty = true;
      updateHud();
      if (queue.length === 0) finishCrossing();
    }
  }
}

function buildActiveBoat(): ActiveBoatDraw | null {
  const s = sailing;
  if (!s) return null;
  const v = s.result.voyages[s.voyageIdx];
  if (!v) return null;
  const lastStep = v.steps[Math.max(0, v.steps.length - 1)];

  if (s.phase === 'step') {
    const step = v.steps[s.stepIdx];
    if (!step) return null;
    const p = cellCenter(step.col, step.row);
    const tNorm = clamp(s.stepAge / STEP_SECS, 0, 1);
    const prevStep = s.stepIdx > 0 ? v.steps[s.stepIdx - 1] : undefined;
    const prevPos = prevStep
      ? cellCenter(prevStep.col, prevStep.row)
      : v.fromAnchor
        ? cellCenter(v.startCol, v.startRow)
        : { x: p.x, y: p.y + 34 };
    const bob = Math.sin(time * 9) * 1.4;
    return {
      boat: v.boat,
      x: lerp(prevPos.x, p.x, tNorm),
      y: lerp(prevPos.y, p.y, tNorm) + bob,
      dir: tNorm < 0.5 ? step.dir : step.outDir,
      scale: 1,
      angleOffset: Math.sin(time * 6) * 0.06,
      alpha: 1,
    };
  }

  const base = lastStep
    ? cellCenter(lastStep.col, lastStep.row)
    : cellCenter(v.startCol, v.startRow);
  const outDir = lastStep ? lastStep.outDir : v.startDir;
  if (s.phase === 'sink') {
    const p = clamp(s.stepAge / SINK_SECS, 0, 1);
    return {
      boat: v.boat,
      x: base.x,
      y: base.y,
      dir: outDir,
      scale: Math.max(0.1, 1 - p * 0.85),
      angleOffset: p * Math.PI * 3.2,
      alpha: 1 - p * 0.85,
    };
  }
  const p = clamp(s.stepAge / EXIT_SECS, 0, 1);
  if (v.outcome === 'parked') {
    return {
      boat: v.boat,
      x: base.x,
      y: base.y,
      dir: outDir,
      scale: 0.9,
      angleOffset: 0,
      alpha: 1 - p * 0.5,
    };
  }
  const { dc, dr } = dirDelta(outDir);
  return {
    boat: v.boat,
    x: base.x + dc * 48 * p,
    y: base.y + dr * 48 * p,
    dir: outDir,
    scale: 1 - p * 0.15,
    angleOffset: 0,
    alpha: 1 - p * 0.6,
  };
}

function update(dt: number): void {
  time += dt;
  if (tideFlash > 0) tideFlash = Math.max(0, tideFlash - dt * 2.4);
  if (shake > 0) shake = Math.max(0, shake - dt * 3.2);
  if (coupleMoodTtl > 0) {
    coupleMoodTtl -= dt;
    if (coupleMoodTtl <= 0) coupleMood = 'idle';
  }
  if (inspected) {
    inspected.ttl -= dt;
    if (inspected.ttl <= 0) inspected = null;
  }

  popups = popups.map((p) => ({ ...p, age: p.age + dt })).filter((p) => p.age < p.maxAge);
  rings = rings.map((r) => ({ ...r, age: r.age + dt })).filter((r) => r.age < r.maxAge);

  if (screen === 'play') {
    crossingElapsed += dt;
    updateSailing(dt);
    updateHud();
  }
  if (previewDirty) recomputePreview();
}

function draw(): void {
  const dragged = dragBoatIdx !== null ? queue[dragBoatIdx] : undefined;
  const dragBoat = dragged ? { boat: dragged, x: dragPos.x, y: dragPos.y } : null;

  renderFrame(ctx, {
    time,
    crossingIndex,
    crossingCount: levelCrossings.length,
    crossing,
    grid,
    queue,
    savedBoats,
    selectedBoatIdx,
    aimedGateCol,
    preview: cachedPreview,
    activeBoat: buildActiveBoat(),
    dragBoat,
    inspected,
    popups,
    rings,
    coupleMood,
    tideFlash,
    isSailing: sailing !== null,
    shake,
  });
}

/* ---------- input ---------- */

canvas.addEventListener('pointerdown', (e) => {
  if (screen !== 'play') return;
  unlockAudio();
  if (sailing !== null) {
    sailing.fast = !sailing.fast;
    sfxSelect();
    return;
  }
  const pt = worldPoint(canvas, e, WORLD_W, WORLD_H);

  // 1. Boat queue selection / drag start
  for (const qb of queueBoxes(queue)) {
    if (pt.x >= qb.x && pt.x <= qb.x + qb.w && pt.y >= qb.y && pt.y <= qb.y + qb.h) {
      selectedBoatIdx = qb.boatIndex;
      dragBoatIdx = qb.boatIndex;
      dragPos = { x: pt.x, y: pt.y };
      inspected = null;
      previewDirty = true;
      sfxSelect();
      return;
    }
  }

  // 2. Launch gates (1st tap aims, 2nd tap launches!)
  for (const gb of gateBoxes(crossing.gates)) {
    if (pt.x >= gb.x && pt.x <= gb.x + gb.w && pt.y >= gb.y && pt.y <= gb.y + gb.h) {
      if (aimedGateCol === gb.gateCol) {
        launchSelected(gb.gateCol);
      } else {
        aimedGateCol = gb.gateCol;
        previewDirty = true;
        sfxAim();
      }
      return;
    }
  }

  // 3. Grid tile inspector
  const cell = gridCellAt(pt.x, pt.y);
  if (cell) {
    const tile = tileAt(grid, cell.col, cell.row);
    if (tile) {
      inspected = { col: cell.col, row: cell.row, text: describeTile(tile), ttl: 3.4 };
      sfxAim();
    }
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (dragBoatIdx === null) return;
  dragPos = worldPoint(canvas, e, WORLD_W, WORLD_H);
  // Dynamically preview closest gate while dragging
  const gates = gateBoxes(crossing.gates);
  let bestGate = aimedGateCol;
  let bestDist = Infinity;
  for (const gb of gates) {
    const dx = Math.abs(dragPos.x - (gb.x + gb.w / 2));
    if (dx < bestDist) {
      bestDist = dx;
      bestGate = gb.gateCol;
    }
  }
  if (bestGate !== aimedGateCol) {
    aimedGateCol = bestGate;
    previewDirty = true;
  }
});

const finishDrag = (e: PointerEvent): void => {
  if (dragBoatIdx === null) return;
  const pt = worldPoint(canvas, e, WORLD_W, WORLD_H);
  const droppedIdx = dragBoatIdx;
  dragBoatIdx = null;
  if (pt.y < 385 && screen === 'play' && sailing === null) {
    selectedBoatIdx = droppedIdx;
    for (const gb of gateBoxes(crossing.gates)) {
      if (pt.x >= gb.x - 10 && pt.x <= gb.x + gb.w + 10) {
        launchSelected(gb.gateCol);
        return;
      }
    }
  }
};
canvas.addEventListener('pointerup', finishDrag);
canvas.addEventListener('pointercancel', finishDrag);

launchBtn.addEventListener('click', () => {
  launchSelected(aimedGateCol);
});
shiftBtn.addEventListener('click', triggerTideShift);
guideBtn.addEventListener('click', () => {
  if (screen === 'play') showOverlay('guide');
  else if (screen === 'guide') showOverlay('play');
});
guideCloseBtn.addEventListener('click', () => {
  showOverlay('play');
});
nextBtn.addEventListener('click', () => {
  unlockAudio();
  if (nextBtn.dataset['more'] === '1') {
    loadCrossing(crossingIndex + 1);
    showOverlay('play');
    sfxSelect();
  } else {
    showGameOver();
  }
});
againBtn.addEventListener('click', () => {
  startRun(level);
});
levelsBtn.addEventListener('click', () => {
  showOverlay('title');
});

onLevelPick(LEVELS, (picked) => {
  startRun(picked);
});

addEventListener('keydown', (e) => {
  if (e.key === 'm' || e.key === 'M') {
    toggleMute();
    return;
  }
  if (screen === 'guide') {
    if (e.key === 'Escape' || e.key === 'g' || e.key === 'G' || e.key === ' ') {
      showOverlay('play');
    }
    return;
  }
  if (screen !== 'play') return;
  if (e.key === 'g' || e.key === 'G') {
    showOverlay('guide');
    return;
  }
  if (e.key === 's' || e.key === 'S') {
    triggerTideShift();
    return;
  }
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    launchSelected(aimedGateCol);
    return;
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const idx = crossing.gates.indexOf(aimedGateCol);
    const delta = e.key === 'ArrowLeft' ? -1 : 1;
    const nextIdx = (idx + delta + crossing.gates.length) % crossing.gates.length;
    aimedGateCol = crossing.gates[nextIdx] ?? aimedGateCol;
    previewDirty = true;
    sfxAim();
    return;
  }
  const num = Number(e.key);
  if (num >= 1 && num <= queue.length) {
    selectedBoatIdx = num - 1;
    previewDirty = true;
    sfxSelect();
  }
});

// Initialize HUD and start the deterministic frame loop.
updateHud();
startLoop(update, draw, { pauseWhenHidden: true });
