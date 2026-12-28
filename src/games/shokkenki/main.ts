/**
 * Shokkenki! — Zero-friction interactive game loop & animation sequencer.
 * - Drops straight into gameplay from the title screen (no extra stage modal!)
 * - Tap PULL! (or Space) mid-spin to instant SLAM-STOP reels like a real cabinet
 * - Sticky-Win Free Respins lock winning buttons IN PLACE and whirl unlocked buttons in place
 * - Auto-advances smoothly between Tokyo ramen shops after Kaedama spare-pull fireworks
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
import { BANNER_IMG, drawSymbol } from './art';
import {
  BASE_ROWS,
  COLS,
  H,
  JACKPOTS,
  LEVELS,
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
  upgradeSlotRect,
  type Floater,
  type Particle,
  type Projectile,
  type RenderState,
} from './render';
import {
  Cabinet,
  EXTRA_PULLS_COST,
  MAX_UPGRADES,
  REROLL_COST,
  UPGRADE_COST,
  type BonusSpinOutcome,
  type Cell,
  type PotFeed,
  type RespinStep,
  type SpinOutcome,
  type SynergyProc,
  type TamaTossOutcome,
} from './rules';
import { sfx } from './sfx';
import { STAGES } from './stages';
import { UPGRADE_MAP, type UpgradeId } from './upgrades';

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

const draftEl = byId('draft');
const draftSubEl = byId('draft-sub');
const draftCardsEl = byId('draft-cards');
const draftRerollBtn = buttonById('draft-reroll');
const draftPullsBtn = buttonById('draft-pulls');
const draftSkipBtn = buttonById('draft-skip');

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
  | 'idle'
  | 'spinning'
  | 'respinning'
  | 'synergy'
  | 'tama_toss'
  | 'bonus_intro'
  | 'bonus_idle'
  | 'bonus_spin'
  | 'bonus_done'
  | 'victory_lap'
  | 'draft'
  | 'over';

let mode: Mode = 'title';
let currentLevel: ShokkenkiLevel = LEVELS[0];
let cab = new Cabinet(currentLevel);

const pause = createPause({
  button: pauseBtn,
  overlay: pauseEl,
  resume: resumeBtn,
  leave: leaveBtn,
  canPause: () => mode !== 'title' && mode !== 'over' && mode !== 'draft',
});

let spinTimers = [0, 0, 0, 0, 0];
let spinStoppedFlags = [true, true, true, true, true];
let teaseCol = -1;
let teaseTickTimer = 0;

let pendingSpin: SpinOutcome | null = null;
let pendingTama: TamaTossOutcome | null = null;
let pendingBonusSpin: BonusSpinOutcome | null = null;
let respinQueue: RespinStep[] = [];
let synergyQueue: SynergyProc[] = [];
let synergyIndex = 0;
let respinSubPhase: 'whirl' | 'lock' = 'lock';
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
  respinningKeys: new Set<string>(),
  lockedKeys: new Set<string>(),
  teaseCol: -1,
  activeHits: [],
  bannerText: '',
  bannerColor: '#ffd84d',
  bannerTimer: 0,
  speechSpeaker: cab.stage.speaker,
  speechText: t(cab.stage.quote),
  castBounce: { ariel: 0, arielle: 0, chef: 0, tama: 0 },
  potPulse: { red: 0, blue: 0, gold: 0 },
  upgradePulse: {},
  projectiles,
  particles,
  floaters,
  bonusSpinning: false,
  showingBonus: false,
};

function cloneDisplayGrid(grid: Cell[][]): Cell[][] {
  return grid.map((row) => row.map((c) => ({ ...c })));
}

function showBanner(text: string, color = '#ffd84d', duration = 1.0): void {
  rs.bannerText = text;
  rs.bannerColor = color;
  rs.bannerTimer = duration;
}

function setSpeech(speaker: CastId, text: string): void {
  rs.speechSpeaker = speaker;
  rs.speechText = text;
  rs.castBounce[speaker] = 0.6;
}

function addFloater(x: number, y: number, text: string, color = '#ffd84d', size = 7): void {
  floaters.push({ x, y, text, color, size, life: 0.9, maxLife: 0.9 });
}

function spawnSparks(x: number, y: number, color: string, count = 8): void {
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
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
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
      life: 0.75 + Math.random() * 0.35,
      maxLife: 1.1,
      kind: 'ticket',
      rot: (Math.random() - 0.5) * 0.8,
      vrot: (Math.random() - 0.5) * 7,
    });
  }
}

function spawnFrostBurst(x: number, y: number, count = 10): void {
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
      life: 0.5 + Math.random() * 0.25,
      maxLife: 0.75,
      kind: 'frost',
      rot: 0,
      vrot: 0,
    });
  }
}

function firePotFeeds(feeds: readonly PotFeed[]): void {
  for (const feed of feeds) {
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
      duration: 0.3,
      kind: 'pot',
      color: feed.pot === 'red' ? '#ff6b6b' : feed.pot === 'blue' ? '#6dc4ff' : '#ffd84d',
      symbol: feed.pot === 'red' ? 'orb' : feed.pot === 'blue' ? 'gem' : 'coin',
    });
  }
}

function bumpShake(amount: number): void {
  if (prefersReducedMotion()) return;
  rs.shake = Math.min(1, Math.max(rs.shake, amount));
}

function syncHudAndDeck(): void {
  rs.showingBonus =
    mode === 'bonus_intro' ||
    mode === 'bonus_idle' ||
    mode === 'bonus_spin' ||
    mode === 'bonus_done';
  scoreEl.textContent =
    cab.wallet > 0
      ? `${t('WALLET')} ¥${cab.wallet.toLocaleString()}`
      : `¥${cab.score.toLocaleString()}`;
  shopHudEl.textContent = t('SHOP {n}/{of}', {
    n: cab.stageIndex + 1,
    of: cab.totalStages,
  });
  pullsValEl.textContent = rs.showingBonus ? t('FREE BONUS') : t('PULLS {n}', { n: cab.pullsLeft });
  pullsValEl.classList.toggle('low', cab.pullsLeft <= 2 && !rs.showingBonus);

  const showDeck = mode !== 'title' && mode !== 'over' && mode !== 'draft';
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
    pullSubEl.textContent = `${t('FREE BONUS')} · ${t('RESPINS {n}', { n: cab.bonus.respinsLeft })}`;
  } else if (mode === 'bonus_done' && cab.bonus !== null) {
    pullBtn.disabled = false;
    pullBtn.classList.add('collect-mode');
    pullMainEl.textContent = t('COLLECT!');
    pullSubEl.textContent = t('RETURN TO SLOT +¥{n}', { n: cab.bonus.totalWon.toLocaleString() });
  } else if (mode === 'spinning') {
    pullBtn.disabled = false;
    pullMainEl.textContent = t('STOP!');
    pullSubEl.textContent = t('SLAM STOP');
  } else if (mode === 'idle') {
    pullBtn.disabled = cab.pullsLeft <= 0;
    pullMainEl.textContent = t('PULL!');
    pullSubEl.textContent = cab.analyzeHolds().hint;
  } else {
    pullBtn.disabled = true;
    pullMainEl.textContent = rs.showingBonus
      ? t('BROTH LINK!')
      : mode === 'synergy'
        ? t('SYNERGY!')
        : t('LOCK & RESPIN!');
    pullSubEl.textContent = '';
  }
}

function enterCurrentShop(announce: boolean): void {
  mode = 'idle';
  titleEl.hidden = true;
  draftEl.hidden = true;
  overEl.hidden = true;
  rs.displayGrid = cloneDisplayGrid(cab.grid);
  rs.activeHits = [];
  rs.lockedKeys = new Set();
  rs.respinningKeys = new Set();
  rs.bonusSpinning = false;
  setSpeech(cab.stage.speaker, t(cab.stage.quote));
  if (announce) {
    showBanner(
      `${t('SHOP {n}/{of}', { n: cab.stageIndex + 1, of: cab.totalStages })} · ¥${cab.stage.tab.toLocaleString()}`,
      '#ffd84d',
      1.15,
    );
  }
  syncHudAndDeck();
}

function startRun(level: ShokkenkiLevel): void {
  unlockAudio();
  currentLevel = level;
  cab = new Cabinet(level);
  rs.upgradePulse = {};
  projectiles.length = 0;
  particles.length = 0;
  floaters.length = 0;
  sfx.start();
  reportPlaying(true);
  enterCurrentShop(true);
}

/** Instant slam-stop when the player taps PULL! / Space mid-spin! */
function slamStopSpin(): void {
  if (mode !== 'spinning' || pendingSpin === null) return;
  for (let c = 0; c < COLS; c += 1) {
    if (spinStoppedFlags[c] === false) {
      spinStoppedFlags[c] = true;
      spinTimers[c] = 0;
      const colFeeds = pendingSpin.potFeeds.filter((f) => f.col === c);
      if (colFeeds.length > 0) firePotFeeds(colFeeds);
    }
  }
  sfx.reelStop(COLS - 1, pendingSpin.potFeeds.length > 0);
  rs.teaseCol = -1;
  rs.displayGrid = cloneDisplayGrid(pendingSpin.landedGrid);
  startStickyRespinPlayback(pendingSpin.respins);
}

function handlePullAction(): void {
  unlockAudio();
  if (pause.paused) return;

  if (mode === 'spinning') {
    slamStopSpin();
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
  rs.lockedKeys = new Set();
  rs.respinningKeys = new Set();
  sfx.spin();

  const potIconCount = outcome.potFeeds.length;
  const bigHitLanding = outcome.respins[0]?.hits.some((h) => h.count >= 4) === true;
  const shouldTease = (potIconCount >= 2 || bigHitLanding) && outcome.spunCols.includes(COLS - 1);
  teaseCol = shouldTease ? COLS - 1 : -1;
  teaseTickTimer = 0;

  // Anticipation-rich reel-by-reel stop cadence (~1.05s, or ~1.55s with tease; slam-stoppable!)
  let spinSeq = 0;
  spinTimers = [0, 0, 0, 0, 0];
  spinStoppedFlags = [true, true, true, true, true];
  for (let c = 0; c < COLS; c += 1) {
    if (outcome.spunCols.includes(c)) {
      spinSeq += 1;
      const extra = c === teaseCol ? 0.48 : 0;
      spinTimers[c] = 0.34 + spinSeq * 0.145 + extra;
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
  phaseTimer = 0.38;
  sfx.orbThrow();
  bumpShake(0.6);
  showBanner(t('DASHI BLAST!'), '#ffd84d', 0.95);
  setSpeech('tama', t('DASHI BLAST!'));

  for (const tgt of outcome.targets) {
    const r = cellRect(tgt.row, tgt.col, BASE_ROWS);
    projectiles.push({
      fromX: 44,
      fromY: 108,
      toX: r.x + r.w / 2,
      toY: r.y + r.h / 2,
      t: 0,
      duration: 0.34,
      kind: 'orb',
      color: '#ffd84d',
      symbol: 'orb',
    });
  }
  syncHudAndDeck();
}

function startStickyRespinPlayback(steps: RespinStep[]): void {
  respinQueue = [...steps];
  const first = respinQueue[0];
  if (!first) {
    afterRespinsFinished();
    return;
  }
  mode = 'respinning';
  showRespinStepLock(first);
}

function showRespinStepLock(step: RespinStep): void {
  respinSubPhase = 'lock';
  phaseTimer = step.step === 1 ? 0.56 : 0.64;

  rs.displayGrid = cloneDisplayGrid(step.grid);
  rs.respinningKeys = new Set();
  rs.lockedKeys = new Set(step.lockedCells.map(([r, c]) => `${String(r)},${String(c)}`));
  rs.activeHits = step.hits;

  sfx.win(step.step);
  sfx.ticketPrint();
  spawnTickets(3 + step.step * 2);
  bumpShake(0.18 + step.step * 0.12);

  if (step.potFeeds.length > 0) firePotFeeds(step.potFeeds);

  if (step.step >= 2) {
    showBanner(t('RESPIN x{n}!', { n: step.step }), '#ffd84d', 0.85);
    setSpeech(step.step % 2 === 0 ? 'arielle' : 'ariel', t('RESPIN x{n}!', { n: step.step }));
  } else if (step.hits[0]) {
    const sym = SYMBOL_MAP[step.hits[0].symbol];
    setSpeech(
      step.hits[0].count >= 4 ? 'arielle' : 'ariel',
      `${t(sym.label)} ${t('LOCKED!')} +¥${step.stepPoints.toLocaleString()}`,
    );
  }

  for (const [r, c] of step.newlyLocked) {
    const rect = cellRect(r, c, BASE_ROWS);
    spawnSparks(rect.x + rect.w / 2, rect.y + rect.h / 2, '#ffd84d', 6);
  }

  for (const obs of step.clearedObstacles) {
    const rect = cellRect(obs.row, obs.col, BASE_ROWS);
    sfx.crack();
    if (obs.kind === 'frost') spawnFrostBurst(rect.x + rect.w / 2, rect.y + rect.h / 2, 10);
    else spawnSparks(rect.x + rect.w / 2, rect.y + rect.h / 2, '#ff6b6b', 10);
    addFloater(rect.x + rect.w / 2, rect.y + 8, '+¥100', '#7ef0ff', 6);
  }

  if (step.stampedWild !== null) {
    const rect = cellRect(step.stampedWild.row, step.stampedWild.col, BASE_ROWS);
    addFloater(
      rect.x + rect.w / 2,
      rect.y,
      `${String(step.stampedWild.mult)}X WILD!`,
      '#ffe878',
      7,
    );
  }

  addFloater(160, 244, `+¥${step.stepPoints.toLocaleString()}`, '#ffd84d', step.step >= 2 ? 10 : 8);
  rs.castBounce.ariel = 0.5;
  rs.castBounce.arielle = 0.5;
  syncHudAndDeck();
}

function playNextSynergyProc(): void {
  const proc = synergyQueue[synergyIndex];
  if (!proc) {
    finishTurnPostSynergy();
    return;
  }
  synergyIndex += 1;
  mode = 'synergy';
  phaseTimer = 0.44;
  rs.upgradePulse[proc.upgradeId] = 1;

  sfx.win(Math.min(5, synergyIndex + 1));
  bumpShake(0.26);
  spawnTickets(4);

  const anchor = proc.cells[0] ?? [1, 2];
  const rect = cellRect(anchor[0], anchor[1], BASE_ROWS);
  for (const [r, c] of proc.cells) {
    const cr = cellRect(r, c, BASE_ROWS);
    spawnSparks(cr.x + cr.w / 2, cr.y + cr.h / 2, '#6ee7b7', 5);
  }
  const msg = `${t(proc.tag)} +¥${proc.bonusYen.toLocaleString()}`;
  addFloater(rect.x + rect.w / 2, rect.y + rect.h / 2 - 4, msg, '#6ee7b7', 7);
  setSpeech(synergyIndex % 2 === 1 ? 'ariel' : 'arielle', msg);
  rs.castBounce.ariel = 0.5;
  rs.castBounce.arielle = 0.5;
  syncHudAndDeck();
}

function afterRespinsFinished(): void {
  rs.activeHits = [];
  rs.lockedKeys = new Set();
  rs.respinningKeys = new Set();
  rs.displayGrid = cloneDisplayGrid(cab.grid);

  const synergies = pendingSpin?.synergies ?? pendingTama?.synergies ?? [];
  if (synergies.length > 0) {
    synergyQueue = [...synergies];
    synergyIndex = 0;
    playNextSynergyProc();
    return;
  }
  finishTurnPostSynergy();
}

function finishTurnPostSynergy(): void {
  synergyQueue = [];
  synergyIndex = 0;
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
  phaseTimer = 1.35;
  sfx.potPop(pots.length);
  bumpShake(0.8);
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
        : t('BROTH LINK!');
  showBanner(`${t('FREE BONUS')}: ${headline}`, pots.length >= 3 ? '#ffe878' : '#ffd84d', 1.45);
  setSpeech('tama', t('TOP BOWLS POPPED! Free bonus — pulls paused!'));
  spawnTickets(12);
  syncHudAndDeck();
}

function triggerBonusSpin(): void {
  const outcome = cab.spinBrothLink();
  if (!outcome) return;

  pendingBonusSpin = outcome;
  mode = 'bonus_spin';
  rs.bonusSpinning = true;
  phaseTimer = 0.72;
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
        duration: 0.52,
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
      bumpShake(0.7);
      const jp = JACKPOTS[item.tile.tier];
      showBanner(`${jp.label} +${String(jp.value)}!`, jp.color, 1.0);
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
    showBanner(`GRAND +${String(JACKPOTS.grand.value)}!`, '#ffd84d', 1.4);
    spawnTickets(18);
  }

  if (out.finished) {
    mode = 'bonus_done';
    sfx.orderTick();
    showBanner(t('COLLECT +{n}', { n: out.payoutTotal }), '#6ee7b7', 1.2);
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
  phaseTimer = 0.45;
  const surplus = cab.bankSurplusYen();
  sfx.stageClear();
  reportProgress(cab.stageIndex + 1, cab.totalStages);
  showBanner(
    surplus > 0
      ? `${t('GOAL PAID!')} +¥${surplus.toLocaleString()} ${t('WALLET')}`
      : t('GOAL PAID!'),
    '#6ee7b7',
    1.15,
  );
  setSpeech('arielle', t('GOAL PAID!'));
  spawnTickets(14);
  rs.castBounce.ariel = 0.8;
  rs.castBounce.arielle = 0.8;
  rs.castBounce.chef = 0.8;
  syncHudAndDeck();
}

function renderUpgradeShop(): void {
  const nextStage = STAGES[cab.stageIndex + 1];
  const slotsText = `${String(cab.upgrades.length)}/${String(MAX_UPGRADES)}`;
  draftSubEl.textContent = nextStage
    ? `${t('WALLET')} ¥${cab.wallet.toLocaleString()} · ${t('SLOTS')} ${slotsText} · ${t('NEXT GOAL')} ¥${nextStage.tab.toLocaleString()}`
    : `${t('WALLET')} ¥${cab.wallet.toLocaleString()} · ${t('SLOTS')} ${slotsText}`;

  draftCardsEl.replaceChildren();
  const isFree = !cab.draftFreePicked;
  const slotsFull = cab.upgrades.length >= MAX_UPGRADES;

  cab.draftChoices.forEach((upId, idx) => {
    const def = UPGRADE_MAP[upId];
    const canPick = !slotsFull && (isFree || cab.wallet >= UPGRADE_COST);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'draft-card';
    btn.disabled = !canPick;
    btn.style.borderColor = def.accent;

    const iconCanvas = document.createElement('canvas');
    iconCanvas.width = 44;
    iconCanvas.height = 44;
    iconCanvas.className = 'draft-icon';
    const iconCtx = iconCanvas.getContext('2d');
    if (iconCtx) {
      drawSymbol(iconCtx, def.icon, 3, 3, 38);
    }

    const body = document.createElement('span');
    body.className = 'draft-body';

    const head = document.createElement('span');
    head.className = 'draft-head';

    const cat = document.createElement('span');
    cat.className = `draft-cat cat-${def.category.toLowerCase()}`;
    cat.textContent = `${String(idx + 1)} · ${t(def.category)}`;

    const name = document.createElement('span');
    name.className = 'draft-name';
    name.textContent = t(def.name);

    const price = document.createElement('span');
    price.className = isFree ? 'draft-price' : 'draft-price paid';
    price.textContent = isFree ? t('FREE') : `¥${String(UPGRADE_COST)}`;

    const desc = document.createElement('span');
    desc.className = 'draft-desc';
    desc.textContent = t(def.desc);

    head.appendChild(cat);
    head.appendChild(name);
    head.appendChild(price);
    body.appendChild(head);
    body.appendChild(desc);
    btn.appendChild(iconCanvas);
    btn.appendChild(body);
    btn.addEventListener('click', () => {
      pickDraftChoice(upId);
    });
    draftCardsEl.appendChild(btn);
  });

  draftRerollBtn.textContent = `${t('REROLL')} ¥${String(REROLL_COST)}`;
  draftRerollBtn.disabled = slotsFull || cab.wallet < REROLL_COST;

  draftPullsBtn.textContent = cab.draftPullsBought
    ? t('+2 PULLS READY!')
    : `${t('+2 PULLS')} ¥${String(EXTRA_PULLS_COST)}`;
  draftPullsBtn.disabled = cab.draftPullsBought || cab.wallet < EXTRA_PULLS_COST;

  if (cab.draftFreePicked) {
    draftSkipBtn.textContent = t('NEXT SHOP →');
    draftSkipBtn.classList.add('next-ready');
  } else {
    draftSkipBtn.textContent = t('SKIP (+¥500)');
    draftSkipBtn.classList.remove('next-ready');
  }
}

function openUpgradeDraft(): void {
  const choices = cab.prepareDraft();
  if (choices.length === 0 && !cab.canAffordAnyShopAction()) {
    cab.finishDraftAndAdvance();
    enterCurrentShop(true);
    return;
  }
  mode = 'draft';
  renderUpgradeShop();
  draftEl.hidden = false;
  syncHudAndDeck();
}

function leaveUpgradeShop(): void {
  cab.finishDraftAndAdvance();
  draftEl.hidden = true;
  enterCurrentShop(true);
}

function pickDraftChoice(id: UpgradeId): void {
  if (mode !== 'draft') return;
  unlockAudio();
  const res = cab.buyOrDraftUpgrade(id);
  if (res === null) {
    sfx.nope();
    return;
  }
  sfx.jackpot();
  rs.upgradePulse[id] = 1;
  if (cab.draftFreePicked && !cab.canAffordAnyShopAction()) {
    leaveUpgradeShop();
    return;
  }
  renderUpgradeShop();
  syncHudAndDeck();
}

function rerollDraftChoice(): void {
  if (mode !== 'draft') return;
  unlockAudio();
  if (!cab.rerollDraft()) {
    sfx.nope();
    return;
  }
  sfx.spin();
  renderUpgradeShop();
  syncHudAndDeck();
}

function buyExtraPullsChoice(): void {
  if (mode !== 'draft') return;
  unlockAudio();
  if (!cab.buyExtraPulls()) {
    sfx.nope();
    return;
  }
  sfx.orderTick();
  if (cab.draftFreePicked && !cab.canAffordAnyShopAction()) {
    leaveUpgradeShop();
    return;
  }
  renderUpgradeShop();
  syncHudAndDeck();
}

function skipOrContinueDraft(): void {
  if (mode !== 'draft') return;
  unlockAudio();
  sfx.orderTick();
  if (cab.draftFreePicked) {
    leaveUpgradeShop();
  } else {
    cab.skipDraft();
    draftEl.hidden = true;
    enterCurrentShop(true);
  }
}

function advanceAfterStageClear(): void {
  if (cab.isLastStage) {
    endRun(true);
    return;
  }
  openUpgradeDraft();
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
    overStoryEl.textContent = t('Ariel & Arielle crushed all 6 Tokyo ramen shop tabs!');
  } else {
    sfx.over();
    verdictEl.textContent = t('SHOP CLOSED!');
    overStoryEl.textContent = t('Ran out of pulls before paying the shop tab!');
  }

  finalEl.textContent = `¥${final.toLocaleString()}`;
  rankEl.textContent = isNewBest
    ? t('NEW BEST!')
    : `${t('BEST')}: ¥${Math.max(final, prevBest).toLocaleString()}`;
  overStatsEl.textContent = t('{u} UPGRADES · CHAIN x{n} · {b} BONUSES', {
    u: cab.upgrades.length,
    n: Math.max(1, cab.bestChain),
    b: cab.totalBonuses,
  });
  overModeEl.textContent = levelLabel(currentLevel, cab.score);

  deckEl.hidden = true;
  draftEl.hidden = true;
  pause.setAvailable(false);
  overEl.hidden = false;
}

function update(dt: number): void {
  if (pause.paused) return;

  rs.time += dt;
  rs.shake = Math.max(0, rs.shake - dt * 2.8);
  rs.bannerTimer = Math.max(0, rs.bannerTimer - dt);

  for (const id of ['ariel', 'arielle', 'chef', 'tama'] as const) {
    rs.castBounce[id] = Math.max(0, rs.castBounce[id] - dt * 1.8);
  }
  for (const p of ['red', 'blue', 'gold'] as const) {
    rs.potPulse[p] = Math.max(0, rs.potPulse[p] - dt * 2.4);
  }
  for (const upId of cab.upgrades) {
    const cur = rs.upgradePulse[upId];
    if (cur !== undefined && cur > 0) {
      rs.upgradePulse[upId] = Math.max(0, cur - dt * 2.2);
    }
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
          if (c === teaseCol && next < 0.55) {
            teaseTickTimer -= dt;
            if (teaseTickTimer <= 0) {
              teaseTickTimer = 0.085;
              sfx.teaseTick(Math.round((0.55 - next) * 14));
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
          const colFeeds = pendingSpin.potFeeds.filter((f) => f.col === c);
          sfx.reelStop(c, colFeeds.length > 0);
          if (colFeeds.length > 0) firePotFeeds(colFeeds);
        }
      }
    }

    if (!anySpinning) {
      rs.teaseCol = -1;
      rs.displayGrid = cloneDisplayGrid(pendingSpin.landedGrid);
      startStickyRespinPlayback(pendingSpin.respins);
    }
    return;
  }

  if (mode === 'tama_toss' && pendingTama !== null) {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      sfx.orbHit();
      rs.displayGrid = cloneDisplayGrid(pendingTama.gridAfterThrow);
      startStickyRespinPlayback(pendingTama.respins);
    }
    return;
  }

  if (mode === 'respinning') {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      if (respinSubPhase === 'lock') {
        respinQueue.shift();
        const nextStep = respinQueue[0];
        if (!nextStep) {
          afterRespinsFinished();
          return;
        }
        // Whirl ONLY the unlocked cells IN PLACE (zero drop-down!) before locking nextStep
        respinSubPhase = 'whirl';
        phaseTimer = 0.52;
        rs.respinningKeys = new Set(
          nextStep.spunCells.map(([r, c]) => `${String(r)},${String(c)}`),
        );
        sfx.spin();
      } else {
        const nextStep = respinQueue[0];
        if (!nextStep) {
          afterRespinsFinished();
          return;
        }
        showRespinStepLock(nextStep);
      }
    }
    return;
  }

  if (mode === 'synergy') {
    phaseTimer -= dt;
    if (phaseTimer <= 0) {
      playNextSynergyProc();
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
        addFloater(rx, ry, `${t('KAEDAMA BONUS!')} +¥${String(pts)}`, '#ffe878', 6);
        syncHudAndDeck();
        phaseTimer = 0.18;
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
  if (mode === 'spinning') {
    slamStopSpin();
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

  const pt = worldPoint(canvas, ev, W, H);

  // Tap any installed upgrade in the 5-slot shelf to read its full rule!
  for (let i = 0; i < cab.upgrades.length; i += 1) {
    const slot = upgradeSlotRect(i);
    if (
      pt.x >= slot.x - 1 &&
      pt.x <= slot.x + slot.w + 1 &&
      pt.y >= slot.y - 1 &&
      pt.y <= slot.y + slot.h + 1
    ) {
      const upId = cab.upgrades[i];
      if (upId !== undefined) {
        const def = UPGRADE_MAP[upId];
        rs.upgradePulse[upId] = 1;
        sfx.clack(true);
        setSpeech('chef', `${t(def.name)}: ${t(def.desc)}`);
      }
      return;
    }
  }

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
          topCell.y - 4,
          nowHeld ? t('HELD') : t('HOLD'),
          nowHeld ? '#ffd84d' : '#c8b8d8',
          5.5,
        );
        syncHudAndDeck();
      } else {
        sfx.nope();
        addFloater(
          hr.x + hr.w / 2,
          topCell.y - 4,
          t('HOLD MAX {n}', { n: cab.maxHolds }),
          '#ff7a7a',
          5.5,
        );
      }
      return;
    }
  }
});

pullBtn.addEventListener('click', handlePullAction);
tamaBtn.addEventListener('click', handleTamaToss);
draftRerollBtn.addEventListener('click', rerollDraftChoice);
draftPullsBtn.addEventListener('click', buyExtraPullsChoice);
draftSkipBtn.addEventListener('click', skipOrContinueDraft);
againBtn.addEventListener('click', () => {
  startRun(currentLevel);
});
levelsBtn.addEventListener('click', () => {
  overEl.hidden = true;
  draftEl.hidden = true;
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

  if (mode === 'draft') {
    if (k === '1' || k === '2' || k === '3') {
      const pick = cab.draftChoices[Number(k) - 1];
      if (pick !== undefined) {
        ev.preventDefault();
        pickDraftChoice(pick);
      }
    } else if (k === 'r') {
      ev.preventDefault();
      rerollDraftChoice();
    } else if (k === ' ' || k === 'enter') {
      ev.preventDefault();
      if (cab.draftFreePicked) {
        leaveUpgradeShop();
      } else {
        const first = cab.draftChoices[0];
        if (first !== undefined) pickDraftChoice(first);
      }
    }
    return;
  }

  if (k === ' ' || k === 'enter') {
    if (mode === 'title') {
      ev.preventDefault();
      startRun(LEVELS[0]);
    } else if (
      mode === 'idle' ||
      mode === 'spinning' ||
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
