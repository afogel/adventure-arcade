// hanoitori: Towers-of-Hanoi yakitori cascade puzzle in Omoide Yokocho with Ariel & Arielle.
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
import { clamp, lerp, pixelPainter, prefersReducedMotion, textPainter } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import {
  backdropImg,
  castIconUri,
  coverUri,
  cutAtlasCol,
  drawCast,
  drawSprite,
  specialAtlasCol,
  spriteIconUri,
  type CastKey,
} from './art';
import {
  BIG_MOVE,
  BURST_TIME,
  CHAIN_GIFT,
  CHAIN_GOLD,
  CHAIN_NAMES,
  GRILL_BOTTOM,
  HEIGHT,
  HINT_AFTER,
  KANPAI_FULL,
  KANPAI_GIFTS,
  MAX_SCORE,
  METER_Y,
  MOODS,
  POINTS,
  RANKS,
  SCALE,
  SKEWER_STEP,
  SKEWER_X0,
  SLOT_H,
  SPARE_TRAYS,
  STRIP_Y,
  WIDTH,
} from './config';
import { t } from './i18n';
import {
  cellIndex,
  cellX,
  cellY,
  GrillBoard,
  SKEWERS,
  SLOTS,
  type Burst,
  type ClearResult,
  type MoveHint,
  type Piece,
  type Special,
} from './rules';
import { sfx } from './sfx';
import {
  CUT_NAMES,
  LEVELS,
  RETELL,
  STAGES,
  WON,
  type GoalSpec,
  type Level,
  type Stage,
} from './stages';

/* ---------- DOM & canvas setup ---------- */

const canvas = canvasById('game');
const ctx = context2d(canvas);
ctx.scale(SCALE, SCALE);
ctx.imageSmoothingEnabled = false;

const px = pixelPainter(ctx);
const txt = textPainter(ctx);
const reduceMotion = prefersReducedMotion();

function imgById(id: string): HTMLImageElement {
  const el = byId(id);
  if (!(el instanceof HTMLImageElement)) throw new Error(`#${id} is not an <img>`);
  return el;
}

const elScore = byId('score');
const elCoach = byId('coach');
const elKanpai = buttonById('kanpai');
const elKanpaiNote = byId('kanpai-note');
const elTitle = byId('title');
const elBanner = imgById('banner');
const elStageCard = byId('stage-card');
const elStageProgress = byId('stage-progress');
const elStagePortrait = imgById('stage-portrait');
const elStageStep = byId('stage-step');
const elStageName = byId('stage-name');
const elStageStory = byId('stage-story');
const elStageGoal = byId('stage-goal');
const elStageGo = buttonById('stage-go');
const elOver = byId('over');
const elOverTitle = byId('over-title');
const elRank = byId('rank');
const elFinal = byId('final');
const elBestLine = byId('bestline');
const elBreakdown = byId('breakdown');
const elStory = byId('story');
const elAgain = buttonById('again');
const elMenu = buttonById('menu');
const elMute = buttonById('mute');
const elPause = buttonById('pause');
const elPauseOverlay = byId('pause-overlay');
const elResume = buttonById('resume-btn');
const elLeave = buttonById('leave-btn');

const best = bestScore('hanoitori.best');
muteButton(elMute);

/* ---------- title banner & legend icons ---------- */

elBanner.src = coverUri;
function wireLegendIcons(): void {
  const map: readonly [string, number, number][] = [
    ['ico-fan', 1, 1],
    ['ico-tare', 0, 1],
    ['ico-yuzu', 2, 1],
    ['ico-gold', 3, 1],
  ];
  for (const [id, col, row] of map) {
    const el = imgById(id);
    const uri = spriteIconUri(col, row);
    if (uri) el.src = uri;
  }
}
if (document.readyState === 'complete') wireLegendIcons();
window.addEventListener('load', wireLegendIcons);

/* ---------- coordinate helpers ---------- */

function skewerX(x: number): number {
  return SKEWER_X0 + x * SKEWER_STEP;
}

function slotY(y: number): number {
  return GRILL_BOTTOM - y * SLOT_H - SLOT_H / 2;
}

function cellCenter(index: number): { x: number; y: number } {
  return { x: skewerX(cellX(index)), y: slotY(cellY(index)) };
}

function skewerFromWorldX(wx: number): number {
  const x = Math.round((wx - SKEWER_X0) / SKEWER_STEP);
  return x >= 0 && x < SKEWERS ? x : -1;
}

/* ---------- game state ---------- */

type Phase = 'title' | 'intro' | 'play' | 'over';
type Step = 'idle' | 'burst' | 'fall' | 'wait';

interface GoalState {
  spec: GoalSpec;
  total: number;
  left: number;
  pulse: number;
}

interface BurstAnim extends Burst {
  age: number;
  scored: boolean;
}

interface ShotFx {
  special: Special;
  x: number;
  y: number;
  targets: { x: number; y: number }[];
  delay: number;
  age: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  life: number;
}

interface Popup {
  text: string;
  x: number;
  y: number;
  color: string;
  size: number;
  age: number;
  life: number;
}

interface Banner {
  text: string;
  color: string;
  size: number;
  age: number;
  life: number;
}

interface Ember {
  x: number;
  y: number;
  vy: number;
  phase: number;
  size: number;
}

const board = new GrillBoard(() => Math.random());

let phase: Phase = 'title';
let step: Step = 'idle';
let level: Level = LEVELS[0];
let stageIndex = 0;
let score = 0;
let moves = 0;
let trays = SPARE_TRAYS;
let kanpai = 0;
let goals: GoalState[] = [];

// Run stats
let clearedStages = 0;
let totalHanoi = 0;
let bestChain = 0;

// Turn & chain state
let chain = 0;
let stageTurns = 0;
let playerMove = false;
let moveBurst = 0;
let flareClearedThisTurn = false;
let clearedSkewers = new Set<number>();
let preferSpots: number[] = [];
let finale = false;
let spareLeft = 0;
let waitTimer = 0;

// Input state
let selected = -1;
let dragging = false;
let dragWorldX = 0;
let dragWorldY = 0;
let pointerStartX = 0;
let pointerStartY = 0;
let pointerDownSkewer = -1;

// Feedback & animation
let clock = 0;
let idleTime = 0;
let hint: MoveHint | null = null;
let shake = 0;
let flashLeft = 0;
let freezeLeft = 0;
let coachTimer = 0;
let activeCast: CastKey = 'couple';
let castReactTimer = 0;
let castBounce = 0;

let bursts: BurstAnim[] = [];
let shots: ShotFx[] = [];
const particles: Particle[] = [];
let popups: Popup[] = [];
let banner: Banner | null = null;

const embers: Ember[] = Array.from({ length: 24 }, (_, i) => ({
  x: 18 + ((i * 37) % (WIDTH - 36)),
  y: 356 + ((i * 19) % 24),
  vy: 14 + (i % 5) * 6,
  phase: i * 0.7,
  size: i % 3 === 0 ? 2 : 1.5,
}));

const pause = createPause({
  button: elPause,
  overlay: elPauseOverlay,
  resume: elResume,
  leave: elLeave,
  canPause: () => phase === 'play',
});

/* ---------- HUD & helper utilities ---------- */

function currentStage(): Stage {
  return STAGES[stageIndex] ?? STAGES[0];
}

function addScore(pts: number): void {
  score = Math.min(MAX_SCORE, score + Math.round(pts));
  elScore.textContent = String(score);
}

function setCoach(text: string, seconds = 2.6): void {
  elCoach.textContent = text;
  elCoach.hidden = false;
  coachTimer = seconds;
}

function updateKanpaiButton(): void {
  const ready = kanpai >= KANPAI_FULL && phase === 'play' && !finale;
  elKanpai.disabled = !ready;
  elKanpai.classList.toggle('ready', ready);
  elKanpaiNote.textContent = ready
    ? t('tap: {n} free specials', { n: KANPAI_GIFTS })
    : t('towers and chains fill the mug');
}

function chargeKanpai(by: number): void {
  const was = kanpai;
  kanpai = Math.min(KANPAI_FULL, kanpai + by);
  if (was < KANPAI_FULL && kanpai >= KANPAI_FULL) {
    sfx.cupFull();
    setCoach(t('The mug is full! Tap KANPAI! for free specials.'), 3.6);
  }
  updateKanpaiButton();
}

function triggerCast(who: CastKey, seconds = 1.6): void {
  activeCast = who;
  castReactTimer = seconds;
  castBounce = 1;
}

function announce(text: string, size = 13, color = '#ffd257', life = 0.95): void {
  banner = { text, color, size, age: 0, life };
}

function jolt(strength: number, pauseSec = 0.08): void {
  if (!reduceMotion) {
    shake = Math.max(shake, strength);
    flashLeft = Math.max(flashLeft, 0.16);
    freezeLeft = Math.max(freezeLeft, pauseSec);
  }
}

function spawnParticles(x: number, y: number, color: string, count: number): void {
  if (reduceMotion) return;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 28 + Math.random() * 82;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 24,
      color,
      size: 1.5 + Math.random() * 2,
      age: 0,
      life: 0.32 + Math.random() * 0.28,
    });
  }
}

function addPopup(text: string, x: number, y: number, color = '#fff4df', size = 6): void {
  popups.push({ text, x, y, color, size, age: 0, life: 0.9 });
}

function specialName(s: Special): string {
  if (s === 'tare') return t('TARE BRUSH');
  if (s === 'fan') return t('BAMBOO FAN');
  if (s === 'yuzu') return t('YUZU BOMB');
  if (s === 'gold') return t('GOLDEN KUSHI');
  return '';
}

function comboName(a: Special, b: Special): string {
  if (a === 'gold' && b === 'gold') return t('OMOIDE SUPERNOVA!');
  if (a === 'gold' || b === 'gold') return t('GOLDEN BLAZE!');
  if (a === 'tare' && b === 'tare') return t('TRIPLE GLAZE!');
  if (a === 'fan' && b === 'fan') return t('TWIN TYPHOON!');
  if ((a === 'tare' && b === 'fan') || (a === 'fan' && b === 'tare')) return t('GRAND CROSS-SEAR!');
  if (a === 'yuzu' && b === 'yuzu') return t('MEGA YUZU!');
  return t('CITRUS INFERNO!');
}

/* ---------- goals tracking ---------- */

function syncBoardGoals(): void {
  const wanted: number[] = [];
  for (const g of goals) {
    const prev = g.left;
    if (g.spec.type === 'ash') g.left = board.count('ash');
    else if (g.spec.type === 'flare') g.left = board.count('flare');
    else if (g.spec.type === 'clamp') g.left = board.count('clamp');
    else if (g.spec.type === 'cut' && g.left > 0) wanted.push(g.spec.size);
    if (g.left > g.total) g.total = g.left;
    if (g.left < prev) g.pulse = 1;
  }
  board.wantedCuts = wanted;
}

function decrementGoal(type: 'hanoi' | 'specials' | 'vip'): void {
  for (const g of goals) {
    if (g.spec.type === type && g.left > 0) {
      g.left--;
      g.pulse = 1;
      const done = g.total - g.left;
      addPopup(`${t('GOAL')} ${String(done)}/${String(g.total)}`, WIDTH / 2, 182, '#b8ff85', 6);
    }
  }
}

function decrementCutGoal(size: number): void {
  for (const g of goals) {
    if (g.spec.type === 'cut' && g.spec.size === size && g.left > 0) {
      g.left--;
      g.pulse = 1;
    }
  }
}

function stageCleared(): boolean {
  syncBoardGoals();
  return goals.every((g) => g.left <= 0);
}

/* ---------- stage lifecycle ---------- */

function buildGoals(stage: Stage): GoalState[] {
  let vipsNeeded = 0;
  const list = stage.goals.map((spec): GoalState => {
    if (spec.type === 'hanoi' || spec.type === 'cut' || spec.type === 'specials') {
      const need = Math.max(1, Math.round(spec.need * level.goals));
      return { spec, total: need, left: need, pulse: 0 };
    }
    if (spec.type === 'vip') {
      vipsNeeded = spec.need;
      return { spec, total: spec.need, left: spec.need, pulse: 0 };
    }
    const init =
      spec.type === 'ash'
        ? board.count('ash')
        : spec.type === 'flare'
          ? board.count('flare')
          : board.count('clamp');
    return { spec, total: Math.max(1, init), left: init, pulse: 0 };
  });
  const existingVips = board.count('vip');
  board.vipsToCome = Math.max(0, vipsNeeded - existingVips);
  return list;
}

function loadStage(index: number): void {
  stageIndex = index;
  const stage = currentStage();
  board.setup(stage.skewers, stage.ash);
  goals = buildGoals(stage);
  syncBoardGoals();
  moves = Math.max(8, Math.round(stage.moves * level.moves));
  step = 'idle';
  chain = 0;
  stageTurns = 0;
  selected = -1;
  dragging = false;
  finale = false;
  spareLeft = 0;
  idleTime = 0;
  hint = null;
  bursts = [];
  shots = [];
  popups = [];
  banner = null;
  activeCast = stage.speaker;
  castReactTimer = 0;
  updateKanpaiButton();
}

function showStageCard(index: number, retell = false): void {
  loadStage(index);
  phase = 'intro';
  pause.setAvailable(false);
  elCoach.hidden = true;
  elKanpai.hidden = true;
  elTitle.hidden = true;
  elOver.hidden = true;

  const stage = currentStage();
  elStageProgress.innerHTML = STAGES.map((_, i) => {
    const cls = i < stageIndex ? 'pip done' : i === stageIndex ? 'pip now' : 'pip';
    return `<span class="${cls}"></span>`;
  }).join('');

  const pUri = castIconUri(stage.speaker);
  if (pUri) elStagePortrait.src = pUri;

  elStageStep.textContent = retell
    ? t('ROUND COOLED - {n} SPARE LEFT', { n: trays })
    : t('STAGE {n} OF {all} - {mood}', {
        n: stageIndex + 1,
        all: STAGES.length,
        mood: t(stage.mood),
      });
  elStageName.textContent = stage.name;
  elStageStory.textContent = retell ? stage.lost + RETELL : stage.story;
  elStageGoal.textContent = stage.goalText;
  elStageCard.hidden = false;
}

function beginPlay(): void {
  elStageCard.hidden = true;
  phase = 'play';
  pause.setAvailable(true);
  reportPlaying(true);
  elKanpai.hidden = false;
  updateKanpaiButton();
  setCoach(currentStage().tip, 4.5);
  sfx.start();
}

function startRun(picked: Level): void {
  unlockAudio();
  level = picked;
  score = 0;
  elScore.textContent = '0';
  trays = SPARE_TRAYS;
  kanpai = 0;
  clearedStages = 0;
  totalHanoi = 0;
  bestChain = 0;
  wireLegendIcons();
  showStageCard(0, false);
}

function finishGame(won: boolean): void {
  phase = 'over';
  pause.setAvailable(false);
  reportPlaying(false);
  elCoach.hidden = true;
  elKanpai.hidden = true;
  if (won) {
    addScore(trays * POINTS.batch);
    sfx.win();
  } else {
    sfx.over();
  }

  const finalScore = Math.min(MAX_SCORE, Math.round(score * level.m));
  const prevBest = best.read();
  const isNewBest = finalScore > prevBest;
  if (isNewBest) best.save(finalScore);
  reportScore(finalScore);

  const rankIndex = clamp(won ? RANKS.length - 1 : clearedStages, 0, RANKS.length - 1);
  elOverTitle.textContent = won ? t('YAKITORI MASTER') : t('OUT OF MOVES');
  elRank.textContent = RANKS[rankIndex] ?? RANKS[0];
  elFinal.textContent = String(finalScore);
  elBestLine.textContent =
    levelLabel(level, score) +
    (isNewBest ? t(' - NEW BEST!') : prevBest > 0 ? t(' - BEST {n}', { n: prevBest }) : '');

  const summary = t('{cleared} of {all} rounds, {hanoi} Hanoi skewers, best chain x{chain}', {
    cleared: clearedStages,
    all: STAGES.length,
    hanoi: totalHanoi,
    chain: Math.max(1, bestChain),
  });
  const spareBonus =
    won && trays > 0
      ? t(', {n} spare trays +{points}', { n: trays, points: trays * POINTS.batch })
      : '';
  elBreakdown.textContent = summary + spareBonus;
  elStory.textContent = won ? WON : currentStage().lost;
  elOver.hidden = false;
}

/* ---------- turn & cascade execution ---------- */

function queueClearResult(res: ClearResult, isCombo = false): void {
  if (res.bursts.length === 0 && res.made.length === 0) {
    finishCascadeStep();
    return;
  }
  chain++;
  if (chain > bestChain) bestChain = chain;

  for (let i = 0; i < res.hanoiCount; i++) {
    totalHanoi++;
    decrementGoal('hanoi');
    addScore(POINTS.hanoi * chain);
    chargeKanpai(10);
  }
  if (res.tripleCount > 0) {
    addScore(POINTS.triple * res.tripleCount * chain);
    chargeKanpai(5 * res.tripleCount);
  }
  if (isCombo) {
    addScore(POINTS.combo);
    chargeKanpai(12);
  }

  // Announce big chains or Hanoi completions
  if (res.hanoiCount > 0) {
    triggerCast('couple', 2.0);
    if (!isCombo) announce(t('PERFECT KUSHI!'), 12, '#ffd257', 0.9);
    jolt(4.5, 0.08);
  } else if (chain >= 2) {
    const label = CHAIN_NAMES[clamp(chain - 2, 0, CHAIN_NAMES.length - 1)] ?? CHAIN_NAMES[0];
    announce(`${label} x${String(chain)}`, 12, '#ff9a3c', 0.85);
    triggerCast('couple', 1.6);
    jolt(3 + Math.min(4, chain), 0.06);
  }

  sfx.clear(chain, res.hanoiCount > 0);
  if (res.made.length > 0) {
    sfx.made();
    for (const m of res.made) {
      const c = cellCenter(m.index);
      addPopup(specialName(m.special), c.x, c.y - 10, '#ffd257', 6);
      spawnParticles(c.x, c.y, '#ffd257', 10);
    }
  }

  for (const s of res.shots) {
    shots.push({
      special: s.special,
      ...cellCenter(s.index),
      targets: s.targets.map((ti) => cellCenter(ti)),
      delay: s.delay,
      age: 0,
    });
  }

  bursts = res.bursts.map((b) => ({ ...b, age: 0, scored: false }));
  for (const b of res.bursts) {
    clearedSkewers.add(cellX(b.index));
  }
  step = 'burst';
}

function applyBurstScore(b: BurstAnim): void {
  const c = cellCenter(b.index);
  if (b.piece?.kind === 'cut') {
    moveBurst++;
    const pts = POINTS.cut * Math.max(1, chain);
    addScore(pts);
    if (b.piece.size >= 1 && b.piece.size <= 4) decrementCutGoal(b.piece.size);
    const cutColors = ['#ffd257', '#7de35b', '#e2f5b0', '#e8683a', '#c46b28'];
    spawnParticles(c.x, c.y, cutColors[b.piece.size] ?? '#ffd257', 7);
    if (moveBurst <= 6 || b.fired !== 'none') addPopup(`+${String(pts)}`, c.x, c.y, '#fff4df', 5);
  }
  if (b.fired !== 'none') {
    decrementGoal('specials');
    addScore(POINTS.special * Math.max(1, chain));
    chargeKanpai(6);
    sfx.fire(b.fired);
    jolt(b.fired === 'gold' || b.fired === 'yuzu' ? 6 : 4, 0.06);
  }
  if (b.ash) {
    addScore(POINTS.ash);
    spawnParticles(c.x, c.y, '#d6cfc4', 6);
  }
  if (b.blocker) {
    addScore(POINTS.blocker);
    sfx.crack();
    if (b.blocker === 'flare') flareClearedThisTurn = true;
    triggerCast('chef', 1.3);
    spawnParticles(c.x, c.y, b.blocker === 'flare' ? '#ff6a2b' : '#c89b62', 9);
  }
}

function enterFallPhase(): void {
  board.collapse();

  // Check VIP deliveries at tier 0!
  const delivered = board.deliverVips();
  if (delivered.length > 0) {
    for (const d of delivered) {
      const c = cellCenter(d.index);
      decrementGoal('vip');
      addScore(POINTS.vip);
      chargeKanpai(10);
      sfx.deliver();
      triggerCast('couple', 2.0);
      addPopup(t('VIP SERVED!'), c.x, c.y - 12, '#ffd257', 7);
      spawnParticles(c.x, c.y, '#ffd257', 16);
      clearedSkewers.add(cellX(d.index));
    }
    board.collapse();
  }

  // Refill cleared skewers (only when something actually cleared in this cascade)
  if (clearedSkewers.size > 0) {
    board.refill(clearedSkewers);
  }

  syncBoardGoals();
  step = 'fall';
}

function finishCascadeStep(): void {
  // Check for secondary Hanoi Towers / Triple Stacks after collapse & refill
  const groups = board.findClears();
  if (groups.length > 0) {
    queueClearResult(board.clearGroups(groups, preferSpots));
    preferSpots = [];
    return;
  }

  // Chain gift bonus on long chains!
  if (!finale && chain >= CHAIN_GIFT) {
    const gifted = board.gift(1, chain >= CHAIN_GOLD);
    for (const idx of gifted) {
      const c = cellCenter(idx);
      addPopup(t('BONUS!'), c.x, c.y - 10, '#ffd257', 6);
      spawnParticles(c.x, c.y, '#ffd257', 12);
      sfx.made();
    }
  }

  // Big-move celebratory bonus!
  if (playerMove && moveBurst >= BIG_MOVE) {
    const bonus = moveBurst * 18;
    addScore(bonus);
    addPopup(t('{n} SEARED! +{bonus}', { n: moveBurst, bonus }), WIDTH / 2, 220, '#9ef06e', 7);
    sfx.kanpai();
  }

  syncBoardGoals();

  // Finale spare-move fireworks
  if (finale) {
    if (spareLeft > 0) {
      fireNextSpare();
      return;
    }
    completeCurrentStage();
    return;
  }

  // Did the player win the stage?
  if (stageCleared()) {
    startStageFinale();
    return;
  }

  // Spreading grease flare hazard: if flares exist and none were extinguished this turn
  if (playerMove && board.count('flare') > 0 && !flareClearedThisTurn) {
    const spreadAt = board.spreadFlare();
    if (spreadAt >= 0) {
      sfx.flare();
      const c = cellCenter(spreadAt);
      spawnParticles(c.x, c.y, '#ff5522', 10);
      setCoach(t('A grease flare spread! Extinguish one every turn.'), 3.2);
      syncBoardGoals();
    }
  }

  // Out of moves?
  if (moves <= 0) {
    handleStageLost();
    return;
  }

  // Check if any legal moves exist; shuffle if somehow jammed
  if (board.hint() === null) {
    board.shuffle();
    setCoach(t('Grill jammed: fresh cuts tossed on!'), 2.8);
  }

  step = 'idle';
  playerMove = false;
  chain = 0;
  moveBurst = 0;
  flareClearedThisTurn = false;
  clearedSkewers = new Set<number>();
  preferSpots = [];
  idleTime = 0;
  hint = null;
  updateKanpaiButton();
}

function startStageFinale(): void {
  finale = true;
  spareLeft = moves;
  moves = 0;
  addScore(POINTS.stage);
  sfx.stage();
  announce(t('STAGE CLEAR!'), 14, '#ffd257', 1.2);
  triggerCast('couple', 2.4);
  updateKanpaiButton();

  if (spareLeft > 0) {
    waitTimer = 0.45;
    step = 'wait';
  } else {
    waitTimer = 0.9;
    step = 'wait';
  }
}

function fireNextSpare(): void {
  spareLeft--;
  addScore(POINTS.spare);
  sfx.spare(spareLeft);
  const gifted = board.gift(1, false);
  const idx = gifted[0];
  if (idx !== undefined) {
    const res = board.clearSpecial(idx);
    chain = 0;
    queueClearResult(res);
  } else {
    waitTimer = 0.25;
    step = 'wait';
  }
}

function completeCurrentStage(): void {
  clearedStages = Math.max(clearedStages, stageIndex + 1);
  reportProgress(clearedStages, STAGES.length);
  if (stageIndex + 1 < STAGES.length) {
    showStageCard(stageIndex + 1, false);
  } else {
    finishGame(true);
  }
}

function handleStageLost(): void {
  if (trays > 0) {
    trays--;
    showStageCard(stageIndex, true);
  } else {
    finishGame(false);
  }
}

/* ---------- player actions ---------- */

function beginTurn(): void {
  moves = Math.max(0, moves - 1);
  stageTurns++;
  if (stageIndex === 0 && stageTurns === 1) {
    elCoach.hidden = true;
    coachTimer = 0;
  }
  playerMove = true;
  chain = 0;
  moveBurst = 0;
  flareClearedThisTurn = false;
  clearedSkewers = new Set<number>();
  preferSpots = [];
  idleTime = 0;
  hint = null;
  selected = -1;
  dragging = false;
}

function executeSkewerAction(from: number, to: number): void {
  if (phase !== 'play' || step !== 'idle' || pause.paused) return;

  // Double-tap on a special fires it in place
  if (from === to) {
    const topIdx = board.topIndex(from);
    const top = board.topPiece(from);
    if (topIdx >= 0 && top?.kind === 'cut' && top.special !== 'none') {
      beginTurn();
      const res = board.clearSpecial(topIdx);
      queueClearResult(res);
    } else {
      selected = -1;
      sfx.pick();
    }
    return;
  }

  const kind = board.moveKind(from, to);
  if (kind === 'invalid') {
    sfx.nope();
    setCoach(t('Smaller or equal cuts only!'), 2.0);
    selected = -1;
    return;
  }

  beginTurn();

  if (kind === 'combo') {
    const pa = board.topPiece(from);
    const pb = board.topPiece(to);
    if (pa && pb) {
      announce(comboName(pa.special, pb.special), 12, '#ffe066', 1.15);
      jolt(7, 0.12);
      triggerCast('couple', 2.2);
      const res = board.clearCombo(from, to);
      queueClearResult(res, true);
      return;
    }
  }

  if (kind === 'gold') {
    announce(t('GOLDEN BLAZE!'), 12, '#ffe066', 1.0);
    jolt(6, 0.1);
    triggerCast('couple', 2.0);
    const res = board.clearGoldOnCut(from, to);
    queueClearResult(res, true);
    return;
  }

  // Regular Hanoi transfer
  const dstIdx = board.move(from, to);
  sfx.drop();
  if (dstIdx >= 0) {
    preferSpots = [dstIdx];
    const groups = board.findClears();
    if (groups.length > 0) {
      queueClearResult(board.clearGroups(groups, preferSpots));
      return;
    }
  }

  // Even a setup transfer still runs post-turn checks (flare spread / out of moves)
  finishCascadeStep();
}

function fireKanpai(): void {
  if (phase !== 'play' || step !== 'idle' || kanpai < KANPAI_FULL || finale || pause.paused) return;
  kanpai = 0;
  updateKanpaiButton();
  sfx.kanpai();
  announce(t('KANPAI!'), 15, '#ffd257', 1.05);
  triggerCast('couple', 2.2);
  jolt(4, 0.06);
  const gifted = board.gift(KANPAI_GIFTS, false);
  for (const idx of gifted) {
    const c = cellCenter(idx);
    const p = board.at(idx).piece;
    if (p) addPopup(specialName(p.special), c.x, c.y - 10, '#ffd257', 6);
    spawnParticles(c.x, c.y, '#ffd257', 12);
  }
}

/* ---------- pointer & keyboard controls ---------- */

canvas.addEventListener('pointerdown', (e) => {
  if (phase !== 'play' || step !== 'idle' || pause.paused) return;
  unlockAudio();
  const pt = worldPoint(canvas, e, WIDTH, HEIGHT);
  const sk = skewerFromWorldX(pt.x);
  if (sk < 0 || pt.y < 76 || pt.y > 382) return;

  pointerStartX = pt.x;
  pointerStartY = pt.y;
  dragWorldX = pt.x;
  dragWorldY = pt.y;
  pointerDownSkewer = sk;

  if (selected >= 0) {
    // Second tap: attempt move or double-tap detonate
    executeSkewerAction(selected, sk);
    pointerDownSkewer = -1;
    return;
  }

  if (board.canLift(sk)) {
    selected = sk;
    dragging = false;
    sfx.pick();
    const top = board.topPiece(sk);
    if (top && top.special !== 'none') {
      setCoach(t('Tap again to fire, or drop on another SPECIAL for a combo!'), 2.8);
    } else if (stageIndex === 0 && stageTurns === 0 && sk === 1) {
      setCoach(t('Drop on skewer 1 to finish 4-3-2-1 PERFECT KUSHI!'), 3.2);
    }
    canvas.setPointerCapture(e.pointerId);
  } else {
    sfx.nope();
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (pointerDownSkewer < 0 || selected < 0 || phase !== 'play' || step !== 'idle') return;
  const pt = worldPoint(canvas, e, WIDTH, HEIGHT);
  dragWorldX = pt.x;
  dragWorldY = pt.y;
  if (Math.hypot(pt.x - pointerStartX, pt.y - pointerStartY) > 10) {
    dragging = true;
  }
});

canvas.addEventListener('pointerup', (e) => {
  if (pointerDownSkewer < 0) return;
  const pt = worldPoint(canvas, e, WIDTH, HEIGHT);
  const targetSk = skewerFromWorldX(pt.x);
  const wasDrag = dragging;
  dragging = false;
  const srcSk = pointerDownSkewer;
  pointerDownSkewer = -1;
  if (wasDrag && targetSk >= 0 && targetSk !== srcSk) {
    executeSkewerAction(srcSk, targetSk);
  }
});

canvas.addEventListener('pointercancel', () => {
  dragging = false;
  pointerDownSkewer = -1;
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
    if (phase === 'play') pause.toggle();
    return;
  }
  if (phase !== 'play' || step !== 'idle' || pause.paused) return;
  if (e.key >= '1' && e.key <= '5') {
    const sk = Number(e.key) - 1;
    if (selected < 0) {
      if (board.canLift(sk)) {
        selected = sk;
        sfx.pick();
      } else {
        sfx.nope();
      }
    } else {
      executeSkewerAction(selected, sk);
    }
  } else if (e.key === 'k' || e.key === 'K') {
    fireKanpai();
  }
});

elStageGo.addEventListener('click', () => {
  unlockAudio();
  beginPlay();
});
elKanpai.addEventListener('click', () => {
  unlockAudio();
  fireKanpai();
});
elAgain.addEventListener('click', () => {
  startRun(level);
});
elMenu.addEventListener('click', () => {
  elOver.hidden = true;
  elTitle.hidden = false;
  phase = 'title';
});
onLevelPick(LEVELS, startRun);

/* ---------- update loop ---------- */

function update(dt: number): void {
  if (pause.paused) return;
  clock += dt;

  // Ambient rising charcoal embers
  for (const em of embers) {
    em.y -= em.vy * dt;
    if (em.y < 110) {
      em.y = 358 + Math.random() * 18;
      em.x = 18 + Math.random() * (WIDTH - 36);
    }
  }

  if (shake > 0) shake = Math.max(0, shake - dt * 18);
  if (flashLeft > 0) flashLeft = Math.max(0, flashLeft - dt);
  if (castReactTimer > 0) {
    castReactTimer -= dt;
    if (castReactTimer <= 0 && phase === 'play') activeCast = currentStage().speaker;
  }
  if (castBounce > 0) castBounce = Math.max(0, castBounce - dt * 4);
  for (const g of goals) {
    if (g.pulse > 0) g.pulse = Math.max(0, g.pulse - dt * 2.2);
  }

  if (coachTimer > 0) {
    coachTimer -= dt;
    if (coachTimer <= 0 && phase === 'play') elCoach.hidden = true;
  }

  // Update visual particles, popups, shots, banner
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (!p) continue;
    p.age += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 170 * dt;
    if (p.age >= p.life) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i];
    if (!p) continue;
    p.age += dt;
    p.y -= 24 * dt;
    if (p.age >= p.life) popups.splice(i, 1);
  }
  for (let i = shots.length - 1; i >= 0; i--) {
    const s = shots[i];
    if (!s) continue;
    s.age += dt;
    if (s.age > s.delay + 0.34) shots.splice(i, 1);
  }
  if (banner) {
    banner.age += dt;
    if (banner.age >= banner.life) banner = null;
  }

  if (phase !== 'play') return;

  // Brief hitstop on mega blasts
  if (freezeLeft > 0) {
    freezeLeft -= dt;
    return;
  }

  // Ease every piece smoothly toward its logical (x, y)
  let stillMoving = false;
  for (let i = 0; i < board.cells.length; i++) {
    const p = board.cells[i]?.piece;
    if (!p) continue;
    const tx = cellX(i),
      ty = cellY(i);
    if (p.born >= 0) p.born = Math.min(1, p.born + dt * 3.5);
    const rate = Math.min(1, dt * 16);
    if (Math.abs(p.x - tx) > 0.015 || Math.abs(p.y - ty) > 0.015) {
      p.x = lerp(p.x, tx, rate);
      p.y = lerp(p.y, ty, rate);
      if (Math.abs(p.x - tx) < 0.02) p.x = tx;
      if (Math.abs(p.y - ty) < 0.02) p.y = ty;
      stillMoving = true;
    }
  }

  if (step === 'burst') {
    let allDone = true;
    for (const b of bursts) {
      b.age += dt;
      if (!b.scored && b.age >= b.delay) {
        b.scored = true;
        applyBurstScore(b);
      }
      if (b.age < b.delay + BURST_TIME) allDone = false;
    }
    if (allDone) {
      bursts = [];
      enterFallPhase();
    }
  } else if (step === 'fall') {
    if (!stillMoving) finishCascadeStep();
  } else if (step === 'wait') {
    waitTimer -= dt;
    if (waitTimer <= 0) {
      if (finale) {
        if (spareLeft > 0) fireNextSpare();
        else completeCurrentStage();
      } else {
        step = 'idle';
      }
    }
  } else {
    // Idle: show gentle move hint after HINT_AFTER seconds
    idleTime += dt;
    if (idleTime >= HINT_AFTER && hint === null) {
      hint = board.hint();
    }
  }
}

/* ---------- rendering ---------- */

/** Visual width & height in world pixels for each Hanoi cut size (4 widest -> 1 narrowest). */
function cutDimensions(size: number): { w: number; h: number } {
  if (size === 4) return { w: 50, h: 33 };
  if (size === 3) return { w: 41, h: 32 };
  if (size === 2) return { w: 34, h: 29 };
  return { w: 28, h: 27 };
}

function drawPiece(p: Piece, cx: number, cy: number, lifted = false, scaleBoost = 1): void {
  const pop = p.born >= 0 && p.born < 1 ? 1 + Math.sin(p.born * Math.PI) * 0.24 : 1;
  const sc = pop * scaleBoost * (lifted ? 1.08 : 1);

  if (p.kind === 'clamp') {
    const w = 48 * sc,
      h = 22 * sc;
    px('#261209', cx - w / 2 - 1, cy - h / 2 - 1, w + 2, h + 2);
    px(p.hp >= 2 ? '#b88246' : '#8f5e30', cx - w / 2, cy - h / 2, w, h);
    px('#e5ba7d', cx - w / 2 + 2, cy - h / 2 + 2, w - 4, 4);
    // Bamboo lashing straps
    px('#4a2410', cx - 14, cy - h / 2, 4, h);
    px('#4a2410', cx + 10, cy - h / 2, 4, h);
    if (p.hp === 1) {
      // Crack line
      px('#1e0d06', cx - 3, cy - h / 2 + 2, 2, 8);
      px('#1e0d06', cx - 1, cy - 2, 3, 6);
      px('#1e0d06', cx + 1, cy + 3, 2, 7);
    }
    return;
  }

  if (p.kind === 'flare') {
    const flicker = Math.sin(clock * 14 + p.id) * 2.5;
    const r = 16 * sc;
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#ff3d1f';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff9a2e';
    ctx.beginPath();
    ctx.arc(cx + flicker * 0.4, cy - 2 + flicker * 0.3, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff08a';
    ctx.beginPath();
    ctx.arc(cx - flicker * 0.3, cy + 1, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (p.kind === 'vip') {
    // Golden aura behind VIP egg dish
    ctx.save();
    ctx.globalAlpha = 0.25 + Math.sin(clock * 6 + p.id) * 0.12;
    ctx.fillStyle = '#ffd257';
    ctx.beginPath();
    ctx.arc(cx, cy, 20 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawSprite(ctx, 3, 1, cx, cy - 1, 38 * sc, 38 * sc);
    return;
  }

  // Normal cut or special cut
  if (p.special !== 'none') {
    const pulse = 0.3 + Math.sin(clock * 7 + p.id) * 0.15;
    const aura =
      p.special === 'tare'
        ? '#ffb84d'
        : p.special === 'fan'
          ? '#ff5a36'
          : p.special === 'yuzu'
            ? '#ffe84d'
            : '#fff4a3';
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, 21 * sc, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (p.special === 'gold') {
      drawSprite(ctx, 3, 1, cx, cy, 38 * sc, 38 * sc);
      txt('★', cx, cy - 18 * sc, '#fff7a8', 7, 'center');
    } else {
      const col = specialAtlasCol(p.special);
      drawSprite(ctx, col, 1, cx, cy, 38 * sc, 38 * sc);
    }
    return;
  }

  // Regular yakitori cut drawn with unmistakable Towers-of-Hanoi graduated disc platforms
  const dim = cutDimensions(p.size);
  const w = dim.w * sc;
  const h = dim.h * sc;
  const discW = (p.size === 4 ? 52 : p.size === 3 ? 42 : p.size === 2 ? 32 : 24) * sc;
  const discColor =
    p.size === 4 ? '#9e4c19' : p.size === 3 ? '#b52f20' : p.size === 2 ? '#59822e' : '#258734';
  const discTop =
    p.size === 4 ? '#e89448' : p.size === 3 ? '#ff7456' : p.size === 2 ? '#a5d46c' : '#6be672';

  // Hanoi graduated width platform underneath the food cut
  px('#1a0b05', cx - discW / 2 - 1, cy + 5 * sc, discW + 2, 10 * sc);
  px(discColor, cx - discW / 2, cy + 6 * sc, discW, 8 * sc);
  px(discTop, cx - discW / 2, cy + 6 * sc, discW, 2 * sc);

  drawSprite(ctx, cutAtlasCol(p.size), 0, cx, cy - 2 * sc, w, h);

  // Crisp centered Hanoi number (4..1) on the disc platform
  txt(String(p.size), cx, cy + 7.5 * sc, '#fff8e6', 5, 'center');
}

function goalActionLabel(spec: GoalSpec, full: boolean): string {
  if (spec.type === 'hanoi') return full ? t('BUILD 4-3-2-1') : '4-3-2-1';
  if (spec.type === 'cut') return CUT_NAMES[spec.size];
  if (spec.type === 'ash') return full ? t('SCRUB ASH') : t('ASH');
  if (spec.type === 'flare') return full ? t('PUT OUT FLARE') : t('FLARE');
  if (spec.type === 'clamp') return full ? t('BREAK CLAMPS') : t('CLAMP');
  if (spec.type === 'specials') return full ? t('FIRE SPECIALS') : t('SPECIALS');
  return full ? t('DROP VIP DISH') : t('VIP');
}

function drawStageStrip(): void {
  const stage = currentStage();
  px('#1b0d08ee', 6, STRIP_Y, WIDTH - 12, 42);
  px('#ffd25788', 6, STRIP_Y, WIDTH - 12, 1.5);
  px('#ffd25766', 6, STRIP_Y + 40.5, WIDTH - 12, 1.5);

  // Stage name + moves counter
  txt(stage.name, 12, STRIP_Y + 4, '#ffd257', 6, 'left');

  const movesUrgent = moves <= 4 && phase === 'play' && !finale;
  const moveColor = movesUrgent && Math.floor(clock * 5) % 2 === 0 ? '#ff5b45' : '#fff4df';
  txt(`${t('MOVES')}:${String(moves)}`, 264, STRIP_Y + 4, moveColor, 6, 'right');

  // Explicit GOAL badge + progress bar(s) on second row of strip
  const goalRowY = STRIP_Y + 18;
  px('#ffd257', 12, goalRowY, 32, 17);
  txt(t('GOAL'), 28, goalRowY + 6, '#1a0b05', 5, 'center');

  if (goals.length === 1 && goals[0]) {
    const g = goals[0];
    const doneCount = Math.max(0, g.total - g.left);
    const done = g.left <= 0;
    const pct = clamp(doneCount / Math.max(1, g.total), 0, 1);
    const barX = 48;
    const barW = 216;
    const flash = g.pulse > 0;
    px(done ? '#234a26' : flash ? '#594218' : '#331a12', barX, goalRowY, barW, 17);
    if (pct > 0) {
      px(done ? '#63b845' : '#d98a2b', barX + 1, goalRowY + 1, Math.round((barW - 2) * pct), 15);
    }
    px(done ? '#b8ff85' : flash ? '#ffe866' : '#ffd25799', barX, goalRowY, barW, 1);
    px(done ? '#b8ff85' : '#ffd25766', barX, goalRowY + 16, barW, 1);

    const label = goalActionLabel(g.spec, true);
    const countText = done
      ? `${String(g.total)}/${String(g.total)} ✓`
      : `${String(doneCount)}/${String(g.total)}`;
    txt(label, barX + 6, goalRowY + 6, '#fff8e6', 5, 'left');
    txt(countText, barX + barW - 6, goalRowY + 6, done ? '#d8ffad' : '#ffd257', 5.5, 'right');
  } else {
    let gx = 48;
    for (const g of goals) {
      const doneCount = Math.max(0, g.total - g.left);
      const done = g.left <= 0;
      const label = goalActionLabel(g.spec, false);
      const text = done ? `${label} ✓` : `${label} ${String(doneCount)}/${String(g.total)}`;
      const chipW = Math.max(54, text.length * 4.8 + 8);
      px(done ? '#234a26' : g.pulse > 0 ? '#594218' : '#381d14', gx, goalRowY, chipW, 17);
      px(done ? '#8fd14f' : '#ffb88c88', gx, goalRowY, chipW, 1);
      txt(text, gx + 4, goalRowY + 6, done ? '#b8ff85' : '#fff4df', 4.5, 'left');
      gx += chipW + 4;
    }
  }

  // Live reactive Ariel / Arielle / Chef portrait on the right of the strip!
  const pxBox = WIDTH - 48;
  const pyBox = STRIP_Y + 3 - Math.sin(castBounce * Math.PI) * 3;
  px('#2f1911', pxBox - 1, pyBox - 1, 38, 38);
  px('#ffd257', pxBox - 1, pyBox - 1, 38, 1.5);
  drawCast(ctx, activeCast, pxBox, pyBox, 36, 36);
}

function drawHanoiKeyBar(): void {
  const y = 76;
  px('#190c08dc', 10, y, WIDTH - 20, 22);
  px('#fff4df33', 10, y + 21, WIDTH - 20, 1);
  // Compact visual recipe bar showing BOTH clear rules at all times
  const items: readonly [number, number][] = [
    [4, 28],
    [3, 64],
    [2, 98],
    [1, 130],
  ];
  for (let i = 0; i < items.length; i++) {
    const entry = items[i];
    if (!entry) continue;
    const [sz, cx] = entry;
    drawSprite(ctx, cutAtlasCol(sz), 0, cx, y + 11, 12 + sz * 2, 13);
    txt(String(sz), cx - 12, y + 8, '#ffd257', 4.5, 'center');
    if (i < items.length - 1) txt('>', cx + 12, y + 8, '#ffb88c', 4.5, 'center');
  }
  txt('=FAN', 162, y + 8, '#ff7a45', 5, 'center');
  px('#fff4df33', 194, y + 4, 1, 14);
  txt('3x SAME=TARE', 252, y + 8, '#ffd257', 5, 'center');
}

function drawGrillAndSkewers(): void {
  const mood = MOODS[currentStage().mood];

  // Subtle dark scrim behind grill playfield so cuts and bamboo stand out sharply
  px('#12080698', 8, 102, WIDTH - 16, 276);

  // Glowing binchotan charcoal pit at bottom of skewers
  const pulse = 0.72 + Math.sin(clock * 4) * 0.14;
  ctx.save();
  const grad = ctx.createLinearGradient(0, GRILL_BOTTOM - 8, 0, GRILL_BOTTOM + 24);
  grad.addColorStop(0, '#00000000');
  grad.addColorStop(0.5, `${mood.glow}aa`);
  grad.addColorStop(1, '#2a0c06ee');
  ctx.fillStyle = grad;
  ctx.globalAlpha = pulse;
  ctx.fillRect(10, GRILL_BOTTOM - 8, WIDTH - 20, 32);
  ctx.restore();

  // Metal grill grate bars
  px('#3b2c28', 10, GRILL_BOTTOM + 1, WIDTH - 20, 4);
  px('#6c564e', 10, GRILL_BOTTOM + 1, WIDTH - 20, 1.5);

  // Rising charcoal embers
  for (const em of embers) {
    const alpha = clamp((em.y - 115) / 230, 0, 0.7);
    ctx.save();
    ctx.globalAlpha = alpha;
    px(
      em.size > 1.7 ? '#ffd257' : mood.glow,
      em.x + Math.sin(clock * 3 + em.phase) * 3,
      em.y,
      em.size,
      em.size,
    );
    ctx.restore();
  }

  const hasVipGoal = goals.some((g) => g.spec.type === 'vip');
  const guidedTurn1 = phase === 'play' && step === 'idle' && stageIndex === 0 && stageTurns === 0;
  const selectedTop = selected >= 0 ? board.topPiece(selected) : null;

  // Draw the 5 vertical bamboo skewers, ash layers, live drop previews, and ready slots
  for (let x = 0; x < SKEWERS; x++) {
    const sx = skewerX(x);
    const isSelected = selected === x && phase === 'play' && step === 'idle';
    const isHintFrom = hint !== null && hint.from === x && selected < 0;
    const isHintTo = hint !== null && hint.to === x && hint.detonate !== true;

    // Live drop outcome preview when another skewer is selected
    const dropOutcome =
      selected >= 0 && selected !== x && phase === 'play' && step === 'idle'
        ? board.previewDrop(selected, x)
        : null;

    if (isSelected) {
      px('#ffd2572e', sx - 25, 114, 50, GRILL_BOTTOM - 114);
    } else if (dropOutcome === 'hanoi' || dropOutcome === 'combo' || dropOutcome === 'gold') {
      px('#ffe85444', sx - 25, 114, 50, GRILL_BOTTOM - 114);
    } else if (dropOutcome === 'triple') {
      px('#ff923438', sx - 25, 114, 50, GRILL_BOTTOM - 114);
    } else if (dropOutcome === 'move') {
      px('#8fd14f20', sx - 25, 114, 50, GRILL_BOTTOM - 114);
    } else if (dropOutcome === 'invalid') {
      px('#0a040344', sx - 25, 114, 50, GRILL_BOTTOM - 114);
    }

    // Bamboo skewer shaft (tapered tip at top, thicker grip handle at bottom)
    px('#4a2d15', sx - 3, 118, 6, GRILL_BOTTOM - 114);
    px('#e8c488', sx - 2, 118, 4, GRILL_BOTTOM - 116);
    px('#fff0cc', sx - 1, 120, 1.5, GRILL_BOTTOM - 120);
    // Pointed bamboo tip
    px('#e8c488', sx - 1, 113, 2, 5);
    // Serving plate base at tier 0 (gold rim on VIP stages!)
    px(hasVipGoal ? '#ffd257' : '#63412b', sx - 22, GRILL_BOTTOM - 1, 44, 5);
    px(hasVipGoal ? '#b8251e' : '#3a2215', sx - 20, GRILL_BOTTOM, 40, 3);

    // Ash crusts on slots
    for (let y = 0; y < SLOTS; y++) {
      const ash = board.at(cellIndex(x, y)).ash;
      if (ash <= 0) continue;
      const cy = slotY(y);
      px(ash >= 2 ? '#cbc6bdcc' : '#9c968d99', sx - 23, cy - 14, 46, 28);
      px('#fff8eeaa', sx - 23, cy - 14, 46, 2);
      if (ash >= 2) px('#6e6861aa', sx - 19, cy - 10, 38, 20);
    }

    // Ready-to-finish ghost slot badge (+1 for 4-3-2, or +2/+3/+4 for pairs) when idle!
    if (phase === 'play' && step === 'idle' && selected < 0) {
      const need = board.neededNext(x);
      if (need !== null) {
        const ny = slotY(board.height(x));
        const glow = 0.55 + Math.sin(clock * 6 + x) * 0.25;
        ctx.save();
        ctx.globalAlpha = glow;
        ctx.strokeStyle = need.kind === 'hanoi' ? '#ffd257' : '#ff9a3c';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(sx - 15, ny - 11, 30, 22);
        ctx.setLineDash([]);
        txt(
          `+${String(need.size)}`,
          sx,
          ny - 3,
          need.kind === 'hanoi' ? '#ffd257' : '#ffb86c',
          6,
          'center',
        );
        ctx.restore();
      }
    }

    // Translucent landing ghost preview when lifting a piece onto a clearing skewer!
    if (
      (dropOutcome === 'hanoi' || dropOutcome === 'triple') &&
      selectedTop !== null &&
      board.height(x) < SLOTS
    ) {
      const ny = slotY(board.height(x));
      ctx.save();
      ctx.globalAlpha = 0.48 + Math.sin(clock * 10) * 0.14;
      drawPiece(selectedTop, sx, ny);
      ctx.restore();
    }

    // Destination / guided / hint indicators above tip
    if (isSelected && selectedTop && selectedTop.special !== 'none') {
      const bob = Math.sin(clock * 9) * 2;
      txt('TAP=FIRE', sx, 102 + bob, '#ffe854', 4.5, 'center');
    } else if (dropOutcome === 'combo' || dropOutcome === 'gold') {
      const bob = Math.sin(clock * 10) * 2.5;
      txt('★COMBO', sx, 102 + bob, '#ffe854', 5, 'center');
    } else if (dropOutcome === 'hanoi') {
      const bob = Math.sin(clock * 10) * 2.5;
      txt('★KUSHI!', sx, 102 + bob, '#ffd257', 5, 'center');
    } else if (dropOutcome === 'triple') {
      const bob = Math.sin(clock * 10) * 2.5;
      txt('3x TARE', sx, 102 + bob, '#ff9a3c', 5, 'center');
    } else if (dropOutcome === 'move') {
      const bob = Math.sin(clock * 8) * 2;
      txt('▼', sx, 104 + bob, '#9ef06e', 6, 'center');
    } else if (dropOutcome === 'invalid') {
      txt('✕', sx, 104, '#ff6a5588', 5, 'center');
    } else if (guidedTurn1 && selected < 0 && x === 1) {
      const bob = Math.sin(clock * 8) * 2.5;
      txt('▲TAP', sx, 102 + bob, '#ffd257', 5.5, 'center');
    } else if (isHintFrom && hint !== null) {
      const bob = Math.sin(clock * 7) * 2;
      txt(hint.detonate === true ? '★TAP' : '▲', sx, 104 + bob, '#ffd257', 6, 'center');
    } else if (isHintTo && hint !== null && selected === hint.from) {
      const bob = Math.sin(clock * 7) * 2;
      txt('▼', sx, 104 + bob, '#ffd257', 6, 'center');
    }

    // Skewer number footer (1..5)
    txt(String(x + 1), sx, GRILL_BOTTOM + 7, '#ffb88c99', 5, 'center');
  }

  // Draw all seated pieces
  let liftedPiece: Piece | null = null;
  let liftedX = 0;
  let liftedY = 0;

  for (let i = 0; i < board.cells.length; i++) {
    const p = board.cells[i]?.piece;
    if (!p) continue;
    const x = cellX(i);
    const isTopSelected = selected === x && i === board.topIndex(x) && step === 'idle';
    if (isTopSelected) {
      liftedPiece = p;
      liftedX = dragging ? clamp(dragWorldX, 24, WIDTH - 24) : skewerX(x);
      liftedY = dragging
        ? clamp(dragWorldY - 12, 92, GRILL_BOTTOM)
        : 118 + Math.sin(clock * 8) * 2.5;
      continue;
    }
    drawPiece(p, skewerX(p.x), slotY(p.y));
  }

  // Draw bursting pieces shrinking/flashing out
  for (const b of bursts) {
    if (!b.piece || b.age < b.delay) continue;
    const tNorm = clamp((b.age - b.delay) / BURST_TIME, 0, 1);
    const c = cellCenter(b.index);
    ctx.save();
    ctx.globalAlpha = 1 - tNorm;
    drawPiece(b.piece, c.x, c.y, false, 1 + tNorm * 0.45);
    ctx.restore();
  }

  // Draw lifted piece on top of everything
  if (liftedPiece) {
    ctx.save();
    ctx.globalAlpha = 0.25;
    ctx.fillStyle = '#ffd257';
    ctx.beginPath();
    ctx.arc(liftedX, liftedY, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawPiece(liftedPiece, liftedX, liftedY, true);
  }
}

function drawShotsAndFx(): void {
  // Special shot beams, rings & bolts
  for (const s of shots) {
    if (s.age < s.delay) continue;
    const p = clamp((s.age - s.delay) / 0.3, 0, 1);
    ctx.save();
    ctx.globalAlpha = 1 - p;
    if (s.special === 'tare') {
      // Horizontal golden glaze wave across all 5 skewers
      const h = (1 - p) * 16 + 4;
      px('#ffae33', 12, s.y - h / 2, WIDTH - 24, h);
      px('#fff4b8', 12, s.y - h / 4, WIDTH - 24, h / 2);
    } else if (s.special === 'fan') {
      // Vertical ember wind blast up the whole skewer
      const w = (1 - p) * 22 + 6;
      px('#ff5229', s.x - w / 2, 110, w, GRILL_BOTTOM - 108);
      px('#ffd257', s.x - w / 4, 110, w / 2, GRILL_BOTTOM - 108);
    } else if (s.special === 'yuzu') {
      // Expanding yellow citrus shockwave ring
      ctx.strokeStyle = '#ffe94d';
      ctx.lineWidth = 5 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 12 + p * 64, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.special === 'gold') {
      // Golden lightning bolts to every target
      ctx.strokeStyle = '#fff18c';
      ctx.lineWidth = 2.5;
      for (const target of s.targets) {
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo((s.x + target.x) / 2 + (Math.random() - 0.5) * 12, (s.y + target.y) / 2);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Particles
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    px(p.color, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }

  // Floating score/callout popups
  for (const p of popups) {
    ctx.save();
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    txt(p.text, p.x, p.y, p.color, p.size, 'center');
    ctx.restore();
  }

  // Center big announcement banner
  if (banner) {
    const p = clamp(banner.age / banner.life, 0, 1);
    const alpha = p < 0.15 ? p / 0.15 : p > 0.7 ? (1 - p) / 0.3 : 1;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    px('#160906cc', 18, 206, WIDTH - 36, 30);
    px('#ffd257', 18, 206, WIDTH - 36, 1.5);
    px('#ffd257', 18, 234.5, WIDTH - 36, 1.5);
    txt(banner.text, WIDTH / 2, 215, banner.color, banner.size, 'center');
    ctx.restore();
  }
}

function drawKanpaiMeter(): void {
  const x = 14,
    w = WIDTH - 28,
    h = 11;
  px('#1b0d08ee', x - 1, METER_Y - 1, w + 2, h + 2);
  px('#fff4df55', x - 1, METER_Y - 1, w + 2, 1);
  const fill = clamp(kanpai / KANPAI_FULL, 0, 1);
  if (fill > 0) {
    const fw = Math.max(2, Math.round(w * fill));
    const ready = fill >= 1;
    px(ready && Math.floor(clock * 8) % 2 === 0 ? '#fff2a6' : '#f2ad2c', x, METER_Y, fw, h);
    px('#fff6d1aa', x, METER_Y, fw, 3);
  }
  txt(
    fill >= 1 ? t('KANPAI!') : `${String(Math.round(fill * 100))}%`,
    WIDTH / 2,
    METER_Y + 3,
    fill >= 1 ? '#1c0d06' : '#fff4df',
    5,
    'center',
  );
}

function draw(): void {
  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake * 2, (Math.random() - 0.5) * shake * 2);
  }

  // Backdrop scene
  if (backdropImg.complete && backdropImg.naturalWidth > 0) {
    ctx.drawImage(backdropImg, 0, 0, WIDTH, HEIGHT);
  } else {
    px('#1a0f0c', 0, 0, WIDTH, HEIGHT);
  }

  if (phase === 'play' || phase === 'intro' || phase === 'over') {
    drawStageStrip();
    drawHanoiKeyBar();
    drawGrillAndSkewers();
    drawKanpaiMeter();
    drawShotsAndFx();
  }

  if (flashLeft > 0) {
    ctx.save();
    ctx.globalAlpha = clamp(flashLeft / 0.18, 0, 0.4);
    px('#ffe6a8', 0, 0, WIDTH, HEIGHT);
    ctx.restore();
  }

  ctx.restore();
}

startLoop(update, draw);
