/**
 * Shokkenki! — Main interactive game loop, animation sequencer, and input handler.
 * Wires the pure Cabinet rules engine to the 640x960 canvas, synthesized audio,
 * touch/click HOLD & PULL controls, keyboard shortcuts, and arcade leaderboard hooks.
 */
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
import { clamp, prefersReducedMotion } from '../engine/draw';
import { worldPoint } from '../engine/input';
import { startLoop } from '../engine/loop';
import { createPause } from '../engine/pause';
import { BANNER_IMG } from './art';
import {
  BASE_ROWS,
  COLS,
  H,
  JACKPOTS,
  LEVELS,
  MAX_HOLDS,
  SCALE,
  SYMBOL_MAP,
  TAMA_METER_MAX,
  W,
  type CastId,
  type PotColor,
  type ShokkenkiLevel,
} from './config';
import { t } from './i18n';
import {
  cellRect,
  holdRect,
  potCenter,
  renderFrame,
  type Floater,
  type Particle,
  type Projectile,
  type RenderState,
} from './render';
import {
  Cabinet,
  type BonusSpinOutcome,
  type CascadeStep,
  type Cell,
  type SpinOutcome,
  type TamaTossOutcome,
} from './rules';
import { sfx } from './sfx';

const canvas = canvasById('game');
const ctx = context2d(canvas);

const scoreEl = byId('score');
const shopHudEl = byId('shop-hud');
const pullsValEl = byId('pulls-val');
const deckEl = byId('deck');
const pullBtn = buttonById('pull');
const pullMainEl = byId('pull-main');
const pullSubEl = byId('pull-sub');
const tamaBtn = buttonById('tama-btn');
const tamaFillEl = byId('tama-fill');
const tamaLabelEl = byId('tama-label');
const tamaSubEl = byId('tama-sub');

const titleEl = byId('title');
const bannerNode = byId('banner');
if (!(bannerNode instanceof HTMLImageElement)) throw new Error('missing #banner image');
const bannerEl = bannerNode;

const cardEl = byId('card');
const cardStepEl = byId('card-step');
const cardNameEl = byId('card-name');
const cardBlurbEl = byId('card-blurb');
const cardGoalEl = byId('card-goal');
const goBtn = buttonById('go');

const overEl = byId('over');
const verdictEl = byId('verdict');
const finalEl = byId('final');
const rankEl = byId('rank');
const overStoryEl = byId('over-story');
const overStatsEl = byId('over-stats');
const overModeEl = byId('over-mode');
const againBtn = buttonById('again');
const levelsBtn = buttonById('levels');

const muteBtn = buttonById('mute');
const pauseBtn = buttonById('pause-btn');
const pauseEl = byId('pause');
const resumeBtn = buttonById('resume');
const leaveBtn = buttonById('leave');

bannerEl.src = BANNER_IMG;

const toggleMute = muteButton(muteBtn);
const best = bestScore('shokkenki.best');

type Mode =
  | 'title'
  | 'card'
  | 'idle'
  | 'spinning'
  | 'cascading'
  | 'tama_toss'
  | 'bonus_intro'
  | 'bonus_idle'
  | 'bonus_spin'
  | 'bonus_done'
  | 'victory_lap'
  | 'over';

let mode: Mode = 'title';
let currentLevel: ShokkenkiLevel = LEVELS[0];
let cab = new Cabinet(currentLevel);

const pause = createPause({
  button: pauseBtn,
  overlay: pauseEl,
  resume: resumeBtn,
  leave: leaveBtn,
  canPause: () => mode !== 'title' && mode !== 'over' && mode !== 'card',
});

let spinTimers = [0, 0, 0, 0, 0];
let spinStoppedFlags = [true, true, true, true, true];
let teaseCol = -1;
let teaseTickTimer = 0;

let pendingSpin: SpinOutcome | null = null;
let pendingTama: TamaTossOutcome | null = null;
let pendingBonusSpin: BonusSpinOutcome | null = null;
let cascadeQueue: CascadeStep[] = [];
let cascadePhase: 'highlight' | 'drop' = 'highlight';
let phaseTimer = 0;
let spareCount = 0;

const projectiles: Projectile[] = [];
const particles: Particle[] = [];
const floaters: Floater[] = [];

const rs: RenderState = {
  time: 0,
  shake: 0,
  displayGrid: cloneDisplayGrid(cab.grid),
  spinTimers,
  teaseCol: -1,
  activeHits: [],
  hitPulse: 0,
  poppingKeys: new Set<string>(),
  bannerText: '',
  bannerColor: '#ffd84d',
  bannerTimer: 0,
  speechSpeaker: cab.stage.speaker,
  speechText: t(cab.stage.quote),
  castBounce: { ariel: 0, arielle: 0, chef: 0, tama: 0 },
  potPulse: { red: 0, blue: 0, gold: 0 },
  projectiles,
  particles,
  floaters,
  bonusSpinning: false,
};

function cloneDisplayGrid(grid: Cell[][]): Cell[][] {
  return grid.map((row) => row.map((c) => ({ ...c })));
}

function showBanner(text: string, color = '#ffd84d', duration = 1.25): void {
  rs.bannerText = text;
  rs.bannerColor = color;
  rs.bannerTimer = duration;
}

function setSpeech(speaker: CastId, text: string): void {
  rs.speechSpeaker = speaker;
  rs.speechText = text;
  rs.castBounce[speaker] = 0.65;
}

function addFloater(x: number, y: number, text: string, color = '#ffd84d', size = 7): void {
  floaters.push({ x, y, text, color, size, life: 1.05, maxLife: 1.05 });
}

function spawnSparks(x: number, y: number, color: string, count = 10): void {
  if (prefersReducedMotion()) return;
  for (let i = 0; i < count; i += 1) {
    const ang = (Math.PI * 2 * i) / count + Math.random() * 0.5;
    const spd = 28 + Math.random() * 58;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 16,
      size: 2.5 + Math.random() * 2.5,
      color,
      life: 0.55 + Math.random() * 0.3,
      maxLife: 0.85,
      kind: 'spark',
      rot: 0,
      vrot: 0,
    });
  }
}

function spawnTickets(count = 6): void {
  if (prefersReducedMotion()) return;
  for (let i = 0; i < count; i += 1) {
    particles.push({
      x: 160 + (Math.random() - 0.5) * 56,
      y: 368,
      vx: (Math.random() - 0.5) * 85,
      vy: 28 + Math.random() * 55,
      size: 5 + Math.random() * 2,
      color: '#ffd84d',
      life: 0.9 + Math.random() * 0.4,
      maxLife: 1.3,
      kind: 'ticket',
      rot: (Math.random() - 0.5) * 0.8,
      vrot: (Math.random() - 0.5) * 7,
    });
  }
}

function spawnFrostBurst(x: number, y: number, count = 12): void {
  if (prefersReducedMotion()) return;
  for (let i = 0; i < count; i += 1) {
    const ang = Math.random() * Math.PI * 2;
    const spd = 22 + Math.random() * 55;
    particles.push({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 12,
      size: 2 + Math.random() * 2.4,
      color: '#d8f6ff',
      life: 0.6 + Math.random() * 0.3,
      maxLife: 0.9,
      kind: 'frost',
      rot: 0,
      vrot: 0,
    });
  }
}

function bumpShake(amount: number): void {
  if (prefersReducedMotion()) return;
  rs.shake = Math.min(1, Math.max(rs.shake, amount));
}

function syncHudAndDeck(): void {
  scoreEl.textContent = String(cab.score).padStart(6, '0');
  shopHudEl.textContent = t('SHOP {n}/{of}', {
    n: cab.stageIndex + 1,
    of: cab.totalStages,
  });
  pullsValEl.textContent = t('PULLS {n}', { n: cab.pullsLeft });
  pullsValEl.classList.toggle('low', cab.pullsLeft <= 3 && cab.bonus === null);

  const showDeck = mode !== 'title' && mode !== 'card' && mode !== 'over';
  deckEl.hidden = !showDeck;
  pause.setAvailable(showDeck);

  const pct = Math.round(clamp((cab.tamaMeter / TAMA_METER_MAX) * 100, 0, 100));
  tamaFillEl.style.height = `${String(pct)}%`;
  const canTama = mode === 'idle' && cab.tamaReady;
  tamaBtn.disabled = !canTama;
  tamaBtn.classList.toggle('ready', canTama);
  tamaLabelEl.textContent = canTama ? t('TAMA TOSS!') : t('TAMA-CHAN');
  tamaSubEl.textContent = canTama ? t('DASHI BLAST!') : t('TAMA {n}%', { n: pct });

  pullBtn.classList.remove('bonus-mode', 'collect-mode');
  if (mode === 'bonus_idle' && cab.bonus !== null) {
    pullBtn.disabled = false;
    pullBtn.classList.add('bonus-mode');
    pullMainEl.textContent = t('SPIN BONUS');
    pullSubEl.textContent = t('RESPINS {n}', { n: cab.bonus.respinsLeft });
  } else if (mode === 'bonus_done' && cab.bonus !== null) {
    pullBtn.disabled = false;
    pullBtn.classList.add('collect-mode');
    pullMainEl.textContent = t('COLLECT!');
    pullSubEl.textContent = t('COLLECT +{n}', { n: cab.bonus.totalWon });
  } else if (mode === 'idle') {
    pullBtn.disabled = cab.pullsLeft <= 0;
    pullMainEl.textContent = t('PULL!');
    const holds = cab.holdCount;
    pullSubEl.textContent =
      holds >= MAX_HOLDS ? t('HOLD MAX 2') : `${t('HOLD')} ${String(holds)}/${String(MAX_HOLDS)}`;
  } else {
    pullBtn.disabled = true;
    pullMainEl.textContent = cab.bonus !== null ? t('BROTH LINK!') : t('PULL');
    pullSubEl.textContent = '';
  }
}

function describeGoalList(): string {
  return cab.stage.goals
    .map((g) => {
      if (g.kind === 'symbol' && g.symbol !== undefined) {
        return `${String(g.target)}x ${t(SYMBOL_MAP[g.symbol].label)}`;
      }
      if (g.kind === 'obstacle') {
        return g.obstacle === 'soldout'
          ? `${String(g.target)}x ${t('CLEAR SOLD OUT')}`
          : `${String(g.target)}x ${t('CRACK FROST')}`;
      }
      return t('SCORE {n}', { n: g.target });
    })
    .join(' · ');
}

function showStageCard(): void {
  mode = 'card';
  titleEl.hidden = true;
  overEl.hidden = true;
  cardEl.hidden = false;

  const def = cab.stage;
  cardStepEl.textContent = `${t('SHOP {n}/{of}', {
    n: cab.stageIndex + 1,
    of: cab.totalStages,
  })} · ${def.district}`;
  cardNameEl.textContent = t(def.shop);
  cardBlurbEl.textContent = t(def.blurb);
  cardGoalEl.textContent = `${describeGoalList()} (${t('PULLS {n}', { n: cab.pullsLeft })})`;
  goBtn.textContent = cab.stageIndex === 0 ? t('ITADAKIMASU!') : t('NEXT SHOP');

  rs.displayGrid = cloneDisplayGrid(cab.grid);
  rs.activeHits = [];
  rs.poppingKeys = new Set();
  rs.bonusSpinning = false;
  setSpeech(def.speaker, t(def.quote));
  syncHudAndDeck();
}

function startRun(level: ShokkenkiLevel): void {
  unlockAudio();
  currentLevel = level;
  cab = new Cabinet(level);
  projectiles.length = 0;
  particles.length = 0;
  floaters.length = 0;
  sfx.start();
  reportPlaying(true);
  showStageCard();
}

function beginStagePlay(): void {
  unlockAudio();
  cardEl.hidden = true;
  mode = 'idle';
  sfx.clack(true);
  setSpeech(cab.stage.speaker, t(cab.stage.quote));
  syncHudAndDeck();
}

function handlePullAction(): void {
  unlockAudio();
  if (pause.paused) return;

  if (mode === 'card') {
    beginStagePlay();
    return;
  }

  if (mode === 'bonus_idle') {
    triggerBonusSpin();
    return;
  }

  if (mode === 'bonus_done') {
    finishBonusCollect();
    return;
  }

  if (mode !== 'idle') return;

  const outcome = cab.spin();
  if (!outcome) {
    sfx.nope();
    return;
  }

  pendingSpin = outcome;
  mode = 'spinning';
  rs.activeHits = [];
  rs.poppingKeys = new Set();
  sfx.spin();

  const potIconCount = outcome.potFeeds.length;
  const shouldTease = potIconCount >= 2 && outcome.spunCols.includes(COLS - 1);
  teaseCol = shouldTease ? COLS - 1 : -1;
  teaseTickTimer = 0;

  let spinSeq = 0;
  spinTimers = [0, 0, 0, 0, 0];
  spinStoppedFlags = [true, true, true, true, true];
  for (let c = 0; c < COLS; c += 1) {
    if (outcome.spunCols.includes(c)) {
      spinSeq += 1;
      const extra = c === teaseCol ? 0.32 : 0;
      spinTimers[c] = 0.22 + spinSeq * 0.1 + extra;
      spinStoppedFlags[c] = false;
    }
  }
  rs.spinTimers = spinTimers;
  rs.teaseCol = teaseCol;
  syncHudAndDeck();
}

function handleTamaToss(): void {
  unlockAudio();
  if (pause.paused || mode !== 'idle' || !cab.tamaReady) return;

  const outcome = cab.fireTamaToss();
  if (!outcome) return;

  pendingTama = outcome;
  mode = 'tama_toss';
  phaseTimer = 0.48;
  sfx.orbThrow();
  bumpShake(0.65);
  showBanner(t('DASHI BLAST!'), '#ffd84d', 1.1);
  setSpeech('tama', t('DASHI BLAST!'));

  for (const tgt of outcome.targets) {
    const r = cellRect(tgt.row, tgt.col, BASE_ROWS);
    projectiles.push({
      fromX: 44,
      fromY: 108,
      toX: r.x + r.w / 2,
      toY: r.y + r.h / 2,
      t: 0,
      duration: 0.42,
      kind: 'orb',
      color: '#ffd84d',
      symbol: 'orb',
    });
  }
  syncHudAndDeck();
}

function startCascadePlayback(steps: CascadeStep[]): void {
  cascadeQueue = [...steps];
  if (cascadeQueue.length === 0) {
    afterCascadesFinished();
    return;
  }
  mode = 'cascading';
  beginNextCascadeHighlight();
}

function beginNextCascadeHighlight(): void {
  const step = cascadeQueue[0];
  if (!step) {
    afterCascadesFinished();
    return;
  }
  cascadePhase = 'highlight';
  phaseTimer = 0.46;
  rs.displayGrid = cloneDisplayGrid(step.before);
  rs.activeHits = step.hits;
  rs.poppingKeys = new Set(step.clearedCells.map(([r, c]) => `${String(r)},${String(c)}`));

  sfx.win(step.chain);
  sfx.ticketPrint();
  spawnTickets(4 + step.chain * 2);
  bumpShake(0.22 + step.chain * 0.14);

  if (step.chain >= 2) {
    showBanner(t('CASCADE x{n}!', { n: step.chain }), '#ffd84d', 0.95);
    setSpeech(step.chain % 2 === 0 ? 'arielle' : 'ariel', t('CASCADE x{n}!', { n: step.chain }));
  } else if (step.hits[0]) {
    const sym = SYMBOL_MAP[step.hits[0].symbol];
    setSpeech(
      step.hits[0].count >= 4 ? 'arielle' : 'ariel',
      `${t(sym.label)} +${String(step.points)}!`,
    );
  }

  for (const [r, c] of step.clearedCells) {
    const rect = cellRect(r, c, BASE_ROWS);
    spawnSparks(rect.x + rect.w / 2, rect.y + rect.h / 2, '#ffd84d', 6);
  }

  for (const obs of step.clearedObstacles) {
    const rect = cellRect(obs.row, obs.col, BASE_ROWS);
    sfx.crack();
    if (obs.kind === 'frost') spawnFrostBurst(rect.x + rect.w / 2, rect.y + rect.h / 2, 10);
    else spawnSparks(rect.x + rect.w / 2, rect.y + rect.h / 2, '#ff6b6b', 10);
    addFloater(rect.x + rect.w / 2, rect.y + 8, '+80', '#7ef0ff', 6);
  }

  if (step.forgedWilds.length > 0) {
    addFloater(160, 215, t('WILD FORGED!'), '#ffe878', 7);
  }

  addFloater(160, 244, `+${String(step.points)}`, '#ffd84d', step.chain >= 2 ? 10 : 8);
  rs.castBounce.ariel = 0.55;
  rs.castBounce.arielle = 0.55;
  syncHudAndDeck();
}

function afterCascadesFinished(): void {
  rs.activeHits = [];
  rs.poppingKeys = new Set();
  rs.displayGrid = cloneDisplayGrid(cab.grid);

  const triggeredPots = pendingSpin?.triggeredPots ?? pendingTama?.triggeredPots ?? [];
  const steamSpawned = pendingSpin?.steamSpawned ?? null;

  pendingSpin = null;
  pendingTama = null;

  if (steamSpawned !== null) {
    const [sr, sc] = steamSpawned;
    const rect = cellRect(sr, sc, BASE_ROWS);
    sfx.steam();
    addFloater(rect.x + rect.w / 2, rect.y + rect.h / 2, t('STEAM'), '#dce6f5', 6);
  }

  if (cab.isStageCleared()) {
    enterVictoryLap();
    return;
  }

  if (triggeredPots.length > 0 && cab.bonus !== null) {
    enterBrothLink(triggeredPots);
    return;
  }

  if (cab.pullsLeft <= 0) {
    endRun(false);
    return;
  }

  mode = 'idle';
  syncHudAndDeck();
}

function enterBrothLink(pots: readonly PotColor[]): void {
  mode = 'bonus_intro';
  phaseTimer = 1.15;
  sfx.potPop(pots.length);
  bumpShake(0.85);
  for (const p of pots) {
    rs.potPulse[p] = 1;
    const ctr = potCenter(p);
    spawnSparks(ctr.x, ctr.y, '#ffd84d', 14);
  }
  const headline =
    pots.length >= 3
      ? t('TRIPLE MEGA LINK!')
      : pots.length === 2
        ? t('DOUBLE LINK!')
        : t('LUCK HAS ARRIVED!');
  showBanner(headline, pots.length >= 3 ? '#ffe878' : '#ffd84d', 1.45);
  setSpeech('tama', headline);
  spawnTickets(12);
  syncHudAndDeck();
}

function triggerBonusSpin(): void {
  const outcome = cab.spinBrothLink();
  if (!outcome) return;

  pendingBonusSpin = outcome;
  mode = 'bonus_spin';
  rs.bonusSpinning = true;
  phaseTimer = 0.52;
  sfx.spin();

  if (outcome.tamaOrbs.length > 0 && cab.bonus !== null) {
    sfx.orbThrow();
    setSpeech('tama', t('DASHI BLAST!'));
    for (const orb of outcome.tamaOrbs) {
      const rect = cellRect(orb.row, orb.col, cab.bonus.rows);
      projectiles.push({
        fromX: 44,
        fromY: 108,
        toX: rect.x + rect.w / 2,
        toY: rect.y + rect.h / 2,
        t: 0,
        duration: 0.45,
        kind: 'orb',
        color: '#ffd84d',
        symbol: 'orb',
      });
    }
  }
  syncHudAndDeck();
}

function resolveBonusSpinLanding(): void {
  const out = pendingBonusSpin;
  pendingBonusSpin = null;
  rs.bonusSpinning = false;

  const b = cab.bonus;
  if (!out || !b) {
    mode = 'idle';
    syncHudAndDeck();
    return;
  }

  let lockedCount = 0;
  for (const item of out.lockedNew) {
    lockedCount += 1;
    const rect = cellRect(item.row, item.col, b.rows);
    spawnSparks(rect.x + rect.w / 2, rect.y + rect.h / 2, '#ffd84d', 8);
    if (item.tile.tier !== undefined) {
      sfx.jackpot();
      bumpShake(0.75);
      const jp = JACKPOTS[item.tile.tier];
      showBanner(`${jp.label} +${String(jp.value)}!`, jp.color, 1.25);
    }
  }

  for (const orb of out.tamaOrbs) {
    const rect = cellRect(orb.row, orb.col, b.rows);
    sfx.orbHit();
    spawnSparks(rect.x + rect.w / 2, rect.y + rect.h / 2, '#ffe066', 10);
    addFloater(rect.x + rect.w / 2, rect.y + 6, `+${String(orb.value)}`, '#ffe878', 7);
  }

  if (lockedCount > 0) {
    sfx.lockPrize(lockedCount);
    spawnTickets(Math.min(10, lockedCount * 2));
    rs.castBounce.ariel = 0.5;
    rs.castBounce.arielle = 0.5;
  }

  if (out.extraSpinsAdded > 0) {
    addFloater(160, 195, `+${String(out.extraSpinsAdded)} SPIN!`, '#ffe878', 8);
  }

  if (out.grandAwarded) {
    sfx.jackpot();
    bumpShake(1);
    showBanner(`GRAND +${String(JACKPOTS.grand.value)}!`, '#ffd84d', 1.8);
    spawnTickets(18);
  }

  if (out.finished) {
    mode = 'bonus_done';
    sfx.orderTick();
    showBanner(t('COLLECT +{n}', { n: out.payoutTotal }), '#6ee7b7', 1.6);
    setSpeech('arielle', t('COLLECT +{n}', { n: out.payoutTotal }));
  } else {
    mode = 'bonus_idle';
  }
  syncHudAndDeck();
}

function finishBonusCollect(): void {
  sfx.stageClear();
  spawnTickets(12);
  cab.closeBrothLink();
  rs.displayGrid = cloneDisplayGrid(cab.grid);

  if (cab.isStageCleared()) {
    enterVictoryLap();
    return;
  }
  if (cab.pullsLeft <= 0) {
    endRun(false);
    return;
  }
  mode = 'idle';
  setSpeech('ariel', t(cab.stage.shop));
  syncHudAndDeck();
}

function enterVictoryLap(): void {
  mode = 'victory_lap';
  spareCount = 0;
  phaseTimer = 0.55;
  sfx.stageClear();
  reportProgress(cab.stageIndex + 1, cab.totalStages);
  showBanner(t('ORDER COMPLETE!'), '#6ee7b7', 1.3);
  setSpeech('arielle', t('ORDER COMPLETE!'));
  spawnTickets(14);
  rs.castBounce.ariel = 0.8;
  rs.castBounce.arielle = 0.8;
  rs.castBounce.chef = 0.8;
  syncHudAndDeck();
}

function advanceAfterStageClear(): void {
  if (cab.isLastStage) {
    endRun(true);
    return;
  }
  cab.loadStage(cab.stageIndex + 1);
  showStageCard();
}

function endRun(won: boolean): void {
  mode = 'over';
  reportPlaying(false);
  const final = cab.finalScore;
  const prevBest = best.read();
  const isNewBest = final > prevBest;
  if (isNewBest) best.save(final);
  reportScore(final);

  if (won) {
    sfx.grandWin();
    verdictEl.textContent = t('GRAND FEAST!');
    overStoryEl.textContent = t('Ariel & Arielle slurped every last bowl across Tokyo!');
  } else {
    sfx.over();
    verdictEl.textContent = t('SHOP CLOSED!');
    overStoryEl.textContent = t('Out of yen coins before the last ticket printed!');
  }

  finalEl.textContent = String(final);
  rankEl.textContent = isNewBest
    ? t('NEW BEST!')
    : `${t('BEST')}: ${String(Math.max(final, prevBest))}`;
  overStatsEl.textContent = t('BEST CHAIN x{n} · {b} BONUSES', {
    n: Math.max(1, cab.bestChain),
    b: cab.totalBonuses,
  });
  overModeEl.textContent = levelLabel(currentLevel, cab.score);

  deckEl.hidden = true;
  pause.setAvailable(false);
  overEl.hidden = false;
}

function update(dt: number): void {
  if (pause.paused) return;

  rs.time += dt;
  rs.shake = Math.max(0, rs.shake - dt * 2.6);
  rs.bannerTimer = Math.max(0, rs.bannerTimer - dt);

  for (const id of ['ariel', 'arielle', 'chef', 'tama'] as const) {
    rs.castBounce[id] = Math.max(0, rs.castBounce[id] - dt * 1.8);
  }
  for (const p of ['red', 'blue', 'gold'] as const) {
    rs.potPulse[p] = Math.max(0, rs.potPulse[p] - dt * 2.4);
  }

  for (let i = projectiles.length - 1; i >= 0; i -= 1) {
    const pr = projectiles[i];
    if (!pr) continue;
    pr.t += dt;
    if (pr.t >= pr.duration) {
      spawnSparks(pr.toX, pr.toY, pr.color, pr.kind === 'orb' ? 10 : 6);
      projectiles.splice(i, 1);
    }
  }

  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const pt = particles[i];
    if (!pt) continue;
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += (pt.kind === 'ticket' ? 42 : 95) * dt;
    pt.rot += pt.vrot * dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    const fl = floaters[i];
    if (!fl) continue;
    fl.life -= dt;
    if (fl.life <= 0) floaters.splice(i, 1);
  }

  if (mode === 'spinning' && pendingSpin !== null) {
    let anySpinning = false;
    for (let c = 0; c < COLS; c += 1) {
      const rem = spinTimers[c] ?? 0;
      if (rem > 0) {
        const next = Math.max(0, rem - dt);
        spinTimers[c] = next;
        if (next > 0) {
          anySpinning = true;
          if (c === teaseCol && next < 0.36) {
            teaseTickTimer -= dt;
            if (teaseTickTimer <= 0) {
              teaseTickTimer = 0.085;
              sfx.teaseTick(Math.round((0.36 - next) * 20));
            }
          }
        } else if (spinStoppedFlags[c] === false) {
          spinStoppedFlags[c] = true;
          for (let r = 0; r < BASE_ROWS; r += 1) {
            const src = pendingSpin.landedGrid[r]?.[c];
            const dst = rs.displayGrid[r]?.[c];
            if (src && dst) {
              dst.symbol = src.symbol;
              dst.mult = src.mult;
              dst.double = src.double;
              dst.obstacle = src.obstacle;
            }
          }
          const colHasBonus = pendingSpin.potFeeds.some((f) => f.col === c);
          sfx.reelStop(c, colHasBonus);
          if (colHasBonus) {
            for (const feed of pendingSpin.potFeeds) {
              if (feed.col !== c) continue;
              const rect = cellRect(feed.row, feed.col, BASE_ROWS);
              const dst = potCenter(feed.pot);
              const potIdx = feed.pot === 'red' ? 0 : feed.pot === 'blue' ? 1 : 2;
              sfx.potFeed(potIdx);
              rs.potPulse[feed.pot] = 0.9;
              projectiles.push({
                fromX: rect.x + rect.w / 2,
                fromY: rect.y + rect.h / 2,
                toX: dst.x,
                toY: dst.y,
                t: 0,
                duration: 0.36,
                kind: 'pot',
                color: feed.pot === 'red' ? '#ff6b6b' : feed.pot === 'blue' ? '#6dc4ff' : '#ffd84d',
                symbol: feed.pot === 'red' ? 'orb' : feed.pot === 'blue' ? 'gem' : 'coin',
              });
            }
          }
        }
      }
    }

    if (!anySpinning) {
      rs.teaseCol = -1;
      rs.displayGrid = cloneDisplayGrid(pendingSpin.landedGrid);
      startCascadePlayback(pendingSpin.cascades);
    }
    return;
  }

  if (mode === 'tama_toss' && pendingTama !== null) {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      sfx.orbHit();
      rs.displayGrid = cloneDisplayGrid(pendingTama.gridAfterThrow);
      startCascadePlayback(pendingTama.cascades);
    }
    return;
  }

  if (mode === 'cascading') {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      const step = cascadeQueue[0];
      if (!step) {
        afterCascadesFinished();
        return;
      }
      if (cascadePhase === 'highlight') {
        cascadePhase = 'drop';
        phaseTimer = 0.24;
        rs.activeHits = [];
        rs.poppingKeys = new Set();
        rs.displayGrid = cloneDisplayGrid(step.after);
      } else {
        cascadeQueue.shift();
        beginNextCascadeHighlight();
      }
    }
    return;
  }

  if (mode === 'bonus_intro') {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      mode = 'bonus_idle';
      syncHudAndDeck();
    }
    return;
  }

  if (mode === 'bonus_spin') {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      resolveBonusSpinLanding();
    }
    return;
  }

  if (mode === 'victory_lap') {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      if (cab.pullsLeft > 0) {
        const pts = cab.consumeSparePull();
        spareCount += 1;
        sfx.spare(spareCount);
        spawnTickets(3);
        const rx = 50 + ((spareCount * 53) % 220);
        const ry = 185 + ((spareCount * 37) % 120);
        spawnSparks(rx, ry, '#ffd84d', 10);
        addFloater(rx, ry, `${t('KAEDAMA BONUS!')} +${String(pts)}`, '#ffe878', 6);
        syncHudAndDeck();
        phaseTimer = 0.24;
      } else {
        advanceAfterStageClear();
      }
    }
  }
}

function draw(): void {
  ctx.save();
  ctx.scale(SCALE, SCALE);
  renderFrame(ctx, cab, rs);
  ctx.restore();
}

canvas.addEventListener('pointerdown', (ev) => {
  unlockAudio();
  if (pause.paused) return;

  if (mode === 'bonus_idle') {
    triggerBonusSpin();
    return;
  }
  if (mode === 'bonus_done') {
    finishBonusCollect();
    return;
  }
  if (mode !== 'idle') return;

  const pt = worldPoint(canvas, ev, W, H);

  for (let c = 0; c < COLS; c += 1) {
    const hr = holdRect(c);
    const topCell = cellRect(0, c, BASE_ROWS);
    const inColX = pt.x >= topCell.x - 2 && pt.x <= topCell.x + topCell.w + 2;
    const inColY = pt.y >= topCell.y - 2 && pt.y <= hr.y + hr.h + 4;
    if (inColX && inColY) {
      const toggled = cab.toggleHold(c);
      if (toggled) {
        const nowHeld = cab.holds[c] === true;
        sfx.clack(nowHeld);
        addFloater(
          hr.x + hr.w / 2,
          hr.y - 4,
          nowHeld ? t('HELD') : t('HOLD'),
          nowHeld ? '#ffd84d' : '#c8b8d8',
          6,
        );
        syncHudAndDeck();
      } else {
        sfx.nope();
        addFloater(hr.x + hr.w / 2, hr.y - 4, t('HOLD MAX 2'), '#ff7a7a', 5.5);
      }
      return;
    }
  }
});

pullBtn.addEventListener('click', handlePullAction);
tamaBtn.addEventListener('click', handleTamaToss);
goBtn.addEventListener('click', beginStagePlay);
cardEl.addEventListener('click', (ev) => {
  if (ev.target === cardEl) beginStagePlay();
});
againBtn.addEventListener('click', () => {
  startRun(currentLevel);
});
levelsBtn.addEventListener('click', () => {
  overEl.hidden = true;
  titleEl.hidden = false;
  mode = 'title';
  syncHudAndDeck();
});

onLevelPick(LEVELS, (lvl) => {
  startRun(lvl);
});

addEventListener('keydown', (ev) => {
  if (ev.repeat) return;
  const k = ev.key.toLowerCase();

  if (k === 'm') {
    toggleMute();
    return;
  }
  if (k === 'p' || k === 'escape') {
    pause.toggle();
    return;
  }
  if (pause.paused) return;

  if (k === ' ' || k === 'enter') {
    if (mode === 'title') {
      ev.preventDefault();
      startRun(LEVELS[0]);
    } else if (
      mode === 'card' ||
      mode === 'idle' ||
      mode === 'bonus_idle' ||
      mode === 'bonus_done'
    ) {
      ev.preventDefault();
      handlePullAction();
    } else if (mode === 'over') {
      ev.preventDefault();
      startRun(currentLevel);
    }
    return;
  }

  if (k === 't' && mode === 'idle' && cab.tamaReady) {
    ev.preventDefault();
    handleTamaToss();
    return;
  }

  if (mode === 'idle' && k >= '1' && k <= '5') {
    const col = Number(k) - 1;
    const toggled = cab.toggleHold(col);
    if (toggled) {
      sfx.clack(cab.holds[col] === true);
      syncHudAndDeck();
    } else {
      sfx.nope();
    }
  }
});

syncHudAndDeck();
startLoop(update, draw);
