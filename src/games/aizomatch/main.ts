// Aizomatch!: Bando Shoten Awa indigo shibori dyeing puzzle for Adventure Arcade.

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
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import {
  SCALE,
  WORLD_H,
  WORLD_W,
  drawKeepsakeGallery,
  drawRevealComparison,
  extractSpriteDataUri,
  foldSpriteCol,
  hitTestBench,
  hitTestSwatch,
  hitTestVat,
  iconsImg,
  renderScene,
  toolSpriteCol,
  toolsImg,
} from './art';
import type { DipAnimState, SenseiMood, SwatchEntry } from './art';
import { t } from './i18n';
import { LEVELS, ORDERS } from './puzzles';
import type { LevelDef, OrderDef } from './puzzles';
import {
  ALL_DIPS,
  ALL_FOLDS,
  ALL_TOOLS,
  MAX_SCORE,
  evaluateMatch,
  rankForScore,
  scoreOrder,
  toggleTool,
} from './rules';
import type { DipKind, FoldKind, MatchBreakdown, Recipe, ToolKind } from './rules';
import {
  sfxBand,
  sfxClear,
  sfxDipPick,
  sfxFold,
  sfxGood,
  sfxMiss,
  sfxOxidize,
  sfxPerfect,
  sfxPlunge,
  sfxRibbon,
  sfxString,
  sfxSwatchPin,
  sfxTube,
} from './sfx';

type Screen = 'title' | 'play' | 'guide' | 'reveal' | 'over';

const DIP_SECS = 0.55;
const OXIDIZE_SECS = 0.78;
const UNFOLD_SECS = 0.45;

const canvas = canvasById('game');
const ctx = context2d(canvas);
canvas.width = WORLD_W * SCALE;
canvas.height = WORLD_H * SCALE;
ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);

const scoreEl = byId('score');
const hankoEl = byId('hanko');
const livesEl = byId('lives');
const controlsEl = byId('controls');
const titleOverlay = byId('title');
const guideOverlay = byId('guide');
const guideCloseBtn = buttonById('guideclose');
const revealOverlay = byId('reveal');
const revealHeadEl = byId('revealhead');
const revealCanvas = canvasById('revealcanvas');
const revealPctEl = byId('revealpct');
const revealChecksEl = byId('revealchecks');
const chkFoldEl = byId('chkfold');
const chkToolsEl = byId('chktools');
const chkDipEl = byId('chkdip');
const revealHintEl = byId('revealhint');
const revealRowsEl = byId('revealrows');
const nextBtn = buttonById('nextbtn');
const overOverlay = byId('over');
const verdictEl = byId('verdict');
const finalEl = byId('final');
const rankEl = byId('rank');
const galleryCanvas = canvasById('gallerycanvas');
const storyEl = byId('story');
const statsEl = byId('stats');
const modeEl = byId('mode');
const againBtn = buttonById('again');
const levelsBtn = buttonById('levels');
const labBtn = buttonById('labbtn');
const swatchBtn = buttonById('swatchbtn');
const swatchLabelEl = byId('swatchlabel');
const swatchCountEl = byId('swatchcount');
const dyeBtn = buttonById('dyebtn');
const guideBtn = buttonById('guidebtn');

muteButton(buttonById('mute'));
const bestStore = bestScore('aizomatch.best');

const defaultLevel: LevelDef = LEVELS[0] ?? {
  index: 0,
  n: 'APPRENTICE',
  m: 1,
  swatches: 4,
  lives: 3,
  showChecks: true,
  sub: '4 swatches',
};
const defaultOrders: readonly OrderDef[] = ORDERS[0] ?? [];
const defaultOrder: OrderDef = defaultOrders[0] ?? {
  id: 'fallback',
  name: 'FIRST MOON',
  recipe: { fold: 'flat', tools: ['tube'], dip: 'indigo' },
  senseiIntro: 'Crisp white moons mean plastic film tubes.',
};

let screen: Screen = 'title';
let labMode = false;
const pause = createPause({
  button: buttonById('pause'),
  overlay: byId('paused'),
  resume: buttonById('resume'),
  leave: buttonById('leave'),
  canPause: () => screen === 'play',
  managePlaying: false,
  onChange: (paused) => {
    reportPlaying(!paused && !labMode);
  },
});
let time = 0;
let level: LevelDef = defaultLevel;
let orderList: readonly OrderDef[] = defaultOrders;
let orderIndex = 0;
let order: OrderDef = defaultOrder;
let current: Recipe = { fold: 'flat', tools: [], dip: 'indigo' };
let lastLabDye: Recipe | null = null;
let swatches: SwatchEntry[] = [];
let swatchesLeft = level.swatches;
let lives = level.lives;
let streak = 0;
let totalScore = 0;
let ordersCleared = 0;
let orderElapsed = 0;
let bounce = 0;
let mood: SenseiMood = 'teach';
let message = '';
let dyedGallery: Recipe[] = [];
let dipAnim: DipAnimState | null = null;
let dipClock = 0;
let oxidizedCuePlayed = false;
let lastReveal: { readonly passed: boolean; readonly finished: boolean } | null = null;

function padScore(val: number): string {
  return String(Math.max(0, Math.round(val))).padStart(6, '0');
}

function hydrateButtonSprites(): void {
  if (toolsImg.complete && toolsImg.naturalWidth >= 256) {
    for (const tool of ALL_TOOLS) {
      const uri = extractSpriteDataUri(toolsImg, toolSpriteCol(tool), 64);
      if (uri === null) continue;
      const imgEl = document.querySelector<HTMLImageElement>(`[data-tool-icon="${tool}"]`);
      const fbEl = document.querySelector<HTMLElement>(`[data-tool-fallback="${tool}"]`);
      if (imgEl) {
        imgEl.src = uri;
        imgEl.hidden = false;
      }
      if (fbEl) {
        fbEl.hidden = true;
      }
    }
  }
  if (iconsImg.complete && iconsImg.naturalWidth >= 256) {
    for (const fold of ALL_FOLDS) {
      const uri = extractSpriteDataUri(iconsImg, foldSpriteCol(fold), 64);
      if (uri === null) continue;
      const imgEl = document.querySelector<HTMLImageElement>(`[data-fold-icon="${fold}"]`);
      if (imgEl) {
        imgEl.src = uri;
        imgEl.hidden = false;
      }
    }
  }
}

toolsImg.addEventListener('load', hydrateButtonSprites);
iconsImg.addEventListener('load', hydrateButtonSprites);
hydrateButtonSprites();

function showScreen(next: Screen): void {
  screen = next;
  titleOverlay.hidden = next !== 'title';
  guideOverlay.hidden = next !== 'guide';
  revealOverlay.hidden = next !== 'reveal';
  overOverlay.hidden = next !== 'over';
  controlsEl.hidden = next !== 'play';
  pause.setAvailable(next === 'play');
  reportPlaying(next === 'play' && !labMode);
}

function syncControls(): void {
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.fold-btn')) {
    const f = btn.dataset['fold'];
    btn.setAttribute('aria-pressed', f === current.fold ? 'true' : 'false');
  }
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.dip-btn')) {
    const d = btn.dataset['dip'];
    btn.setAttribute('aria-pressed', d === current.dip ? 'true' : 'false');
  }
  const active = new Set<ToolKind>(current.tools);
  for (const btn of document.querySelectorAll<HTMLButtonElement>('.tool-btn')) {
    const tool = btn.dataset['tool'] as ToolKind | undefined;
    btn.setAttribute('aria-pressed', tool !== undefined && active.has(tool) ? 'true' : 'false');
  }

  if (labMode) {
    swatchLabelEl.textContent = t('CLEAR');
    swatchCountEl.textContent = t('FREE LAB');
    swatchBtn.classList.remove('empty');
    guideBtn.textContent = t('MENU');
  } else {
    swatchLabelEl.textContent = t('TEST SWATCH');
    swatchCountEl.textContent = t('LEFT {n}', { n: swatchesLeft });
    swatchBtn.classList.toggle('empty', swatchesLeft <= 0);
    guideBtn.textContent = t('KEY');
  }
  dyeBtn.textContent = t('DYE CLOTH!');
}

function updateHud(): void {
  hankoEl.classList.toggle('glow', !labMode && streak > 0);
  if (labMode) {
    scoreEl.textContent = t('FREE LAB');
    livesEl.innerHTML = '';
    const pill = document.createElement('span');
    pill.className = 'lab-pill';
    pill.textContent = t('SWATCHES: FREE');
    livesEl.appendChild(pill);
    return;
  }
  scoreEl.textContent = padScore(totalScore);
  livesEl.innerHTML = '';
  for (let i = 0; i < level.lives; i += 1) {
    const pip = document.createElement('span');
    pip.className = i < lives ? 'cloth-pip' : 'cloth-pip used';
    pip.setAttribute('aria-hidden', 'true');
    livesEl.appendChild(pip);
  }
}

function loadOrder(idx: number): void {
  const next = orderList[idx] ?? orderList[0];
  if (!next) return;
  orderIndex = idx;
  order = next;
  current = { fold: 'flat', tools: [], dip: 'indigo' };
  swatches = [];
  swatchesLeft = level.swatches;
  orderElapsed = 0;
  dipAnim = null;
  mood = order.keepsake !== undefined ? 'couple' : 'teach';
  message = t(order.senseiIntro);
  syncControls();
  updateHud();
}

function startGame(selected: LevelDef): void {
  unlockAudio();
  labMode = false;
  level = selected;
  orderList = ORDERS[selected.index] ?? defaultOrders;
  lives = selected.lives;
  streak = 0;
  totalScore = 0;
  ordersCleared = 0;
  dyedGallery = [];
  lastReveal = null;
  loadOrder(0);
  showScreen('play');
}

function startFreeLab(): void {
  unlockAudio();
  labMode = true;
  current = { fold: 'diagonal', tools: ['string'], dip: 'ombre' };
  lastLabDye = null;
  swatches = [];
  dipAnim = null;
  mood = 'teach';
  message = t('TEST LAB READY');
  syncControls();
  updateHud();
  showScreen('play');
}

function playToolSfx(tool: ToolKind, on: boolean): void {
  if (tool === 'tube') sfxTube(on);
  else if (tool === 'ribbon') sfxRibbon(on);
  else if (tool === 'band') sfxBand(on);
  else sfxString(on);
}

function onSelectFold(fold: FoldKind): void {
  if (screen !== 'play' || dipAnim !== null) return;
  unlockAudio();
  current = { ...current, fold };
  bounce = 1;
  sfxFold();
  syncControls();
}

function onSelectDip(dip: DipKind): void {
  if (screen !== 'play' || dipAnim !== null) return;
  unlockAudio();
  current = { ...current, dip };
  bounce = 0.7;
  sfxDipPick();
  syncControls();
}

function onToggleTool(tool: ToolKind): void {
  if (screen !== 'play' || dipAnim !== null) return;
  unlockAudio();
  const wasOn = current.tools.includes(tool);
  current = { ...current, tools: toggleTool(current.tools, tool) };
  bounce = 1;
  playToolSfx(tool, !wasOn);
  syncControls();
}

function onSwatchOrClear(): void {
  if (screen !== 'play' || dipAnim !== null) return;
  unlockAudio();
  if (labMode) {
    current = { ...current, tools: [] };
    message = t('BENCH CLEARED');
    sfxFold();
    syncControls();
    return;
  }
  if (swatchesLeft <= 0) {
    message = t('NO SWATCHES LEFT');
    mood = 'hmm';
    sfxMiss();
    return;
  }
  swatchesLeft -= 1;
  const check = evaluateMatch(order.recipe, current);
  const entry: SwatchEntry = {
    recipe: { fold: current.fold, tools: [...current.tools], dip: current.dip },
    matchPct: check.matchPct,
  };
  swatches = [entry, ...swatches].slice(0, 2);
  message = level.showChecks
    ? `${t(check.hintKey)} (${String(check.matchPct)}%)`
    : `${t('SWATCH PINNED!')} ${String(check.matchPct)}%`;
  mood = check.matchPct >= 75 ? 'nod' : 'hmm';
  bounce = 0.8;
  sfxSwatchPin();
  syncControls();
  updateHud();
}

function onDyeCloth(): void {
  if (screen !== 'play' || dipAnim !== null) return;
  unlockAudio();
  dipClock = 0;
  oxidizedCuePlayed = false;
  dipAnim = {
    phase: 'dip',
    progress: 0,
    recipe: { fold: current.fold, tools: [...current.tools], dip: current.dip },
  };
  message = t('DIPPING...');
  mood = 'hmm';
  sfxPlunge();
}

function appendRevealRow(label: string, val: string): void {
  const row = document.createElement('div');
  const k = document.createElement('span');
  k.textContent = label;
  const v = document.createElement('span');
  v.textContent = val;
  row.appendChild(k);
  row.appendChild(v);
  revealRowsEl.appendChild(row);
}

function setCheckPill(el: HTMLElement, label: string, ok: boolean): void {
  el.textContent = `${ok ? 'OK' : 'X'} ${label}`;
  el.classList.toggle('ok', ok);
  el.classList.toggle('bad', !ok);
}

function finishWorkshop(): void {
  const won = ordersCleared === orderList.length;
  const finalScore = Math.min(MAX_SCORE, Math.round(totalScore));
  const prevBest = bestStore.read();
  if (finalScore > prevBest) bestStore.save(finalScore);
  const best = Math.max(prevBest, finalScore);

  verdictEl.textContent = won ? t('WORKSHOP COMPLETE!') : t('OUT OF CLOTH!');
  finalEl.textContent = String(finalScore);
  rankEl.textContent = t(rankForScore(finalScore, ordersCleared, orderList.length));
  storyEl.textContent = t(won ? 'STORY_WIN' : 'STORY_LOSE');
  statsEl.textContent = t('ORDERS {a}/{b} · BEST {best}', {
    a: ordersCleared,
    b: orderList.length,
    best,
  });
  modeEl.textContent = levelLabel(level);

  drawKeepsakeGallery(galleryCanvas, dyedGallery);
  reportScore(finalScore);
  if (won) sfxClear();
  else sfxMiss();
  showScreen('over');
}

function showOrderReveal(attempt: Recipe, res: MatchBreakdown): void {
  drawRevealComparison(revealCanvas, order.recipe, attempt);
  revealPctEl.textContent = `${String(res.matchPct)}%`;
  revealHintEl.textContent = t(res.hintKey);

  revealChecksEl.hidden = !level.showChecks;
  if (level.showChecks) {
    setCheckPill(chkFoldEl, t('FOLD'), res.foldOk);
    setCheckPill(chkToolsEl, t('TOOLS'), res.toolsOk);
    setCheckPill(chkDipEl, t('DIP'), res.dipOk);
  }

  revealRowsEl.innerHTML = '';
  let finished: boolean;

  if (res.passed) {
    revealHeadEl.textContent = res.exact ? t('PERFECT MATCH!') : t('GREAT DYE!');
    streak = res.exact ? streak + 1 : 0;
    const pts = scoreOrder({
      targetToolsCount: order.recipe.tools.length,
      matchPct: res.matchPct,
      exact: res.exact,
      passed: true,
      swatchesLeft,
      elapsedSecs: orderElapsed,
      streak,
    });
    const gained = Math.round(pts.total * level.m);
    totalScore = Math.min(MAX_SCORE, totalScore + gained);
    ordersCleared += 1;
    dyedGallery.push(attempt);
    reportProgress(ordersCleared, orderList.length);

    appendRevealRow(t('BASE'), `+${String(pts.base)}`);
    if (pts.perfectBonus > 0) appendRevealRow(t('PERFECT BONUS'), `+${String(pts.perfectBonus)}`);
    if (pts.swatchBonus > 0) appendRevealRow(t('UNUSED SWATCHES'), `+${String(pts.swatchBonus)}`);
    if (pts.speedBonus > 0) appendRevealRow(t('SPEED BONUS'), `+${String(pts.speedBonus)}`);
    if (pts.streakBonus > 0) appendRevealRow(t('STREAK BONUS'), `+${String(pts.streakBonus)}`);

    finished = orderIndex + 1 >= orderList.length;
    nextBtn.textContent = finished ? t('SEE KEEPSAKES') : t('NEXT ORDER');
    mood = res.exact ? 'nod' : 'teach';
    if (res.exact) sfxPerfect();
    else sfxGood();
  } else {
    revealHeadEl.textContent = t('NOT QUITE!');
    streak = 0;
    lives -= 1;
    finished = lives <= 0;
    nextBtn.textContent = finished ? t('SEE KEEPSAKES') : t('TRY AGAIN');
    mood = 'hmm';
    sfxMiss();
  }

  lastReveal = { passed: res.passed, finished };
  updateHud();
  showScreen('reveal');
}

function advanceFromReveal(): void {
  if (lastReveal === null) {
    showScreen('play');
    return;
  }
  const { passed, finished } = lastReveal;
  lastReveal = null;
  if (finished) {
    finishWorkshop();
    return;
  }
  if (passed) {
    loadOrder(orderIndex + 1);
  } else {
    dipAnim = null;
    message = t(order.senseiIntro);
    mood = 'teach';
    syncControls();
    updateHud();
  }
  showScreen('play');
}

function onDipComplete(attempt: Recipe): void {
  dipAnim = null;
  if (labMode) {
    lastLabDye = attempt;
    const entry: SwatchEntry = { recipe: attempt, matchPct: null };
    swatches = [entry, ...swatches].slice(0, 2);
    message = t('TEST LAB READY');
    mood = 'nod';
    sfxGood();
    return;
  }
  const result = evaluateMatch(order.recipe, attempt);
  showOrderReveal(attempt, result);
}

/* ---------------- Event wiring ---------------- */

onLevelPick(LEVELS, (picked) => {
  startGame(picked);
});

labBtn.addEventListener('click', startFreeLab);

for (const btn of document.querySelectorAll<HTMLButtonElement>('.fold-btn')) {
  btn.addEventListener('click', () => {
    const f = btn.dataset['fold'] as FoldKind | undefined;
    if (f !== undefined && ALL_FOLDS.includes(f)) onSelectFold(f);
  });
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('.dip-btn')) {
  btn.addEventListener('click', () => {
    const d = btn.dataset['dip'] as DipKind | undefined;
    if (d !== undefined && ALL_DIPS.includes(d)) onSelectDip(d);
  });
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('.tool-btn')) {
  btn.addEventListener('click', () => {
    const tool = btn.dataset['tool'] as ToolKind | undefined;
    if (tool !== undefined && ALL_TOOLS.includes(tool)) onToggleTool(tool);
  });
}

swatchBtn.addEventListener('click', onSwatchOrClear);
dyeBtn.addEventListener('click', onDyeCloth);

guideBtn.addEventListener('click', () => {
  unlockAudio();
  if (labMode) {
    labMode = false;
    showScreen('title');
  } else {
    showScreen('guide');
  }
});

guideCloseBtn.addEventListener('click', () => {
  showScreen('play');
});

nextBtn.addEventListener('click', advanceFromReveal);

againBtn.addEventListener('click', () => {
  startGame(level);
});

levelsBtn.addEventListener('click', () => {
  labMode = false;
  showScreen('title');
});

canvas.addEventListener('pointerdown', (e) => {
  if (pause.paused || screen !== 'play' || dipAnim !== null) return;
  const pt = worldPoint(canvas, e, WORLD_W, WORLD_H);
  if (hitTestVat(pt.x, pt.y)) {
    onDyeCloth();
    return;
  }
  const hitSw = hitTestSwatch(pt.x, pt.y, swatches.length);
  if (hitSw !== null) {
    const entry = swatches[hitSw];
    if (entry) {
      current = {
        fold: entry.recipe.fold,
        tools: [...entry.recipe.tools],
        dip: entry.recipe.dip,
      };
      bounce = 0.9;
      message = t('SWATCH RELOADED');
      sfxFold();
      syncControls();
    }
    return;
  }
  if (hitTestBench(pt.x, pt.y)) {
    const idx = ALL_FOLDS.indexOf(current.fold);
    const next = ALL_FOLDS[(idx + 1) % ALL_FOLDS.length] ?? 'flat';
    onSelectFold(next);
  }
});

addEventListener('keydown', (e) => {
  if (pause.paused) {
    if (e.key === 'Escape') {
      e.preventDefault();
      pause.setPaused(false);
    }
    return;
  }
  if (screen === 'guide') {
    if (e.key === 'Escape' || e.key === 'g' || e.key === 'G') showScreen('play');
    return;
  }
  if (screen === 'reveal') {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      advanceFromReveal();
    }
    return;
  }
  if (screen === 'play' && e.key === 'Escape') {
    e.preventDefault();
    pause.setPaused(true);
    return;
  }
  if (screen !== 'play' || dipAnim !== null) return;

  if (e.key === '1') onToggleTool('tube');
  else if (e.key === '2') onToggleTool('ribbon');
  else if (e.key === '3') onToggleTool('band');
  else if (e.key === '4') onToggleTool('string');
  else if (e.key === 'f' || e.key === 'F') {
    const idx = ALL_FOLDS.indexOf(current.fold);
    const next = ALL_FOLDS[(idx + 1) % ALL_FOLDS.length] ?? 'flat';
    onSelectFold(next);
  } else if (e.key === 'd' || e.key === 'D') {
    const idx = ALL_DIPS.indexOf(current.dip);
    const next = ALL_DIPS[(idx + 1) % ALL_DIPS.length] ?? 'indigo';
    onSelectDip(next);
  } else if (e.key === 't' || e.key === 'T') {
    onSwatchOrClear();
  } else if (e.key === 'g' || e.key === 'G') {
    showScreen('guide');
  } else if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    onDyeCloth();
  }
});

/* ---------------- Frame loop ---------------- */

function update(dt: number): void {
  if (pause.paused) return;
  time += dt;
  bounce = Math.max(0, bounce - dt * 5.2);

  if (screen === 'play' && !labMode && dipAnim === null) {
    orderElapsed += dt;
  }

  if (dipAnim !== null) {
    dipClock += dt;
    const total = DIP_SECS + OXIDIZE_SECS + UNFOLD_SECS;
    if (dipClock < DIP_SECS) {
      dipAnim = { ...dipAnim, phase: 'dip', progress: dipClock / DIP_SECS };
    } else if (dipClock < DIP_SECS + OXIDIZE_SECS) {
      if (!oxidizedCuePlayed) {
        oxidizedCuePlayed = true;
        message = t('OXIDIZING...');
        sfxOxidize();
      }
      dipAnim = {
        ...dipAnim,
        phase: 'oxidize',
        progress: (dipClock - DIP_SECS) / OXIDIZE_SECS,
      };
    } else if (dipClock < total) {
      message = t('UNFOLDING...');
      dipAnim = {
        ...dipAnim,
        phase: 'unfold',
        progress: (dipClock - DIP_SECS - OXIDIZE_SECS) / UNFOLD_SECS,
      };
    } else {
      const done = dipAnim.recipe;
      onDipComplete(done);
    }
  }
}

function draw(): void {
  const orderLabel = labMode
    ? t('FREE LAB')
    : t('ORDER {n}/{of}', { n: orderIndex + 1, of: orderList.length });
  renderScene(ctx, {
    time,
    labMode,
    target: order.recipe,
    current,
    lastLabDye,
    swatches,
    mood,
    message: message.length > 0 ? message : t('TAP BENCH OR VAT'),
    orderLabel,
    bounce,
    dipAnim,
  });
}

// Initial idle frame & title state
syncControls();
updateHud();
message = t(order.senseiIntro);
showScreen('title');
startLoop(update, draw);
