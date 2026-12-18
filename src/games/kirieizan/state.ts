// Pure deterministic state & simulation for Kirieizan (zero DOM or WebAudio imports).

import { clamp, lerp } from '../engine/draw';
import {
  CHAPTERS,
  CHAPTER_COUNT,
  CHAPTER_W,
  HOTSPOTS,
  MAX_SCORE,
  TRAIL_LEN,
  WORLD_W,
  seeded,
} from './config';
import type { DeerPhase, SoundEvent } from './config';
import { clarityAt, createFogField, pulseFog, sweepFog, updateFogField } from './fog';
import type { FogField } from './fog';

export type Mode = 'title' | 'hike' | 'over';
export type CoinDenom = 1 | 5 | 10 | 50 | 100;

export interface Ripple {
  x: number;
  y: number;
  age: number;
}

export interface Wisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
}

export interface CoinArc {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
  denom: CoinDenom;
  fingertip: boolean;
}

export interface PlacedCoin {
  x: number;
  y: number;
  denom: CoinDenom;
}

export interface BellWave {
  x: number;
  y: number;
  age: number;
}

export interface StepInput {
  /** -1 left, 0 still, 1 right */
  walkDir: -1 | 0 | 1;
  /** True while holding breath in the Cedar Cathedral (or pressing Space). */
  holdBreath: boolean;
  reduceMotion: boolean;
}

export interface GameState {
  mode: Mode;
  clock: number;
  hikeTime: number;
  hikerX: number;
  hikerVx: number;
  facing: 1 | -1;
  camX: number;
  walkCycle: number;
  stepAccum: number;
  autoStroll: boolean;
  pausedStops: boolean[];
  stopPauseTimer: number;
  touchedAt: number;
  chapter: number;
  highestChapter: number;
  fog: FogField;
  caption: { text: string; timer: number } | null;
  flashTimer: number;
  snapshots: number;
  autoSnappedChapters: boolean[];

  // Chapter 1: Ridge
  ridgeRevealed: boolean;
  puddleRipples: Ripple[];
  puddleCount: number;
  kissTimer: number;
  kissCount: number;

  // Chapter 2: Stele
  lanternLit: boolean;
  lanternGlow: number;
  steleBlessed: boolean;
  steleShimmer: number;

  // Chapter 3: Gorinto Grove
  gorintoLit: boolean[];
  wisps: Wisp[];

  // Chapter 4: Cedar Cathedral
  breath: number;
  breathFull: boolean;
  cathedralBreaths: number;
  photoPoseTimer: number;
  needles: Wisp[];

  // Chapter 5: Enryaku-ji
  pagodaRevealed: boolean;
  bellWaves: BellWave[];
  bellSwing: number;
  bellRings: number;

  // Chapter 6: Praying Stone Monk
  coinArcs: CoinArc[];
  lapCoins: PlacedCoin[];
  fingertipCoin: boolean;

  // Chapter 7: Break in the Clouds, Stupas, Wild Deer
  cloudBreak: boolean;
  stupasBlessed: boolean;
  stupasGlow: number;
  celebrateTimer: number;
  deerPhase: DeerPhase;
  deerX: number;
  deerTimer: number;
  deerStep: number;

  /** Deterministic PRNG counter for subtle particle variations. */
  rngCalls: number;
}

const WALK_SPEED = 42;
const AUTO_SPEED = 24;
const MIN_HIKER_X = 64;
const MAX_HIKER_X = TRAIL_LEN - 76; // 3284
const REST_SECONDS = 11;
const STOP_PAUSE_SECONDS = 4.5;
const MAX_LAP_COINS = 16;
const COIN_DENOMS: readonly CoinDenom[] = [10, 5, 100, 1, 5, 50, 10, 5];

function nextRand(state: GameState): number {
  state.rngCalls += 1;
  const r = seeded(7717 + state.rngCalls * 97);
  return r();
}

export function createState(): GameState {
  const startX = 128;
  return {
    mode: 'title',
    clock: 0,
    hikeTime: 0,
    hikerX: startX,
    hikerVx: 0,
    facing: 1,
    camX: 0,
    walkCycle: 0,
    stepAccum: 0,
    autoStroll: false,
    pausedStops: Array.from({ length: CHAPTER_COUNT }, () => false),
    stopPauseTimer: 0,
    touchedAt: 0,
    chapter: 0,
    highestChapter: 1,
    fog: createFogField(),
    caption: null,
    flashTimer: 0,
    snapshots: 0,
    autoSnappedChapters: Array.from({ length: CHAPTER_COUNT }, () => false),

    ridgeRevealed: false,
    puddleRipples: [],
    puddleCount: 0,
    kissTimer: 0,
    kissCount: 0,

    lanternLit: false,
    lanternGlow: 0,
    steleBlessed: false,
    steleShimmer: 0,

    gorintoLit: [false, false, false, false, false],
    wisps: [],

    breath: 0,
    breathFull: false,
    cathedralBreaths: 0,
    photoPoseTimer: 0,
    needles: [],

    pagodaRevealed: false,
    bellWaves: [],
    bellSwing: 0,
    bellRings: 0,

    coinArcs: [],
    lapCoins: [],
    fingertipCoin: false,

    cloudBreak: false,
    stupasBlessed: false,
    stupasGlow: 0,
    celebrateTimer: 0,
    deerPhase: 'hidden',
    deerX: 3315,
    deerTimer: 0,
    deerStep: 0,

    rngCalls: 0,
  };
}

export function startHike(state: GameState): void {
  const fresh = createState();
  Object.assign(state, fresh);
  state.mode = 'hike';
  state.touchedAt = state.clock;
  state.autoStroll = true;
}

export function chapterForX(worldX: number): number {
  return clamp(Math.floor(worldX / CHAPTER_W), 0, CHAPTER_COUNT - 1);
}

function setCaption(state: GameState, text: string): void {
  state.caption = { text, timer: 4.5 };
}

function spawnWisps(state: GameState, x: number, y: number, count: number, color: string): void {
  for (let i = 0; i < count; i++) {
    if (state.wisps.length >= 64) state.wisps.shift();
    const r1 = nextRand(state);
    const r2 = nextRand(state);
    state.wisps.push({
      x: x + (r1 - 0.5) * 14,
      y: y + (r2 - 0.5) * 8,
      vx: (r2 - 0.5) * 8,
      vy: -9 - r1 * 11,
      age: 0,
      life: 1.4 + r2 * 1.1,
      color,
    });
  }
}

export function momentsFound(state: GameState): number {
  let found = 0;
  if (state.ridgeRevealed) found++;
  if (state.puddleCount > 0) found++;
  if (state.kissCount > 0) found++;
  if (state.lanternLit) found++;
  if (state.steleBlessed) found++;
  if (state.gorintoLit.some(Boolean)) found++;
  if (state.cathedralBreaths > 0) found++;
  if (state.pagodaRevealed) found++;
  if (state.bellRings > 0) found++;
  if (state.lapCoins.length > 0) found++;
  if (state.fingertipCoin) found++;
  if (state.cloudBreak || state.stupasBlessed) found++;
  if (state.deerPhase !== 'hidden') found++;
  return found;
}

export const TOTAL_MOMENTS = 13;

export function computeScore(state: GameState): number {
  const moments = momentsFound(state);
  const gorintos = state.gorintoLit.filter(Boolean).length;
  const coins = state.lapCoins.length;
  const raw =
    state.highestChapter * 4000 +
    moments * 8500 +
    gorintos * 1200 +
    coins * 350 +
    state.snapshots * 1500 +
    (state.fingertipCoin ? 6000 : 0) +
    (state.deerPhase !== 'hidden' ? 8000 : 0);
  return clamp(Math.round(raw), 0, MAX_SCORE);
}

/** Triggers a fog-clearing brush stroke in world pixels; returns emitted sound events. */
export function brushFogAt(
  state: GameState,
  worldX: number,
  worldY: number,
  dx: number,
  dy: number,
): SoundEvent[] {
  const events: SoundEvent[] = [];
  if (state.mode !== 'hike') return events;
  state.touchedAt = state.clock;

  const cleared = sweepFog(state.fog, worldX, worldY, dx, dy, 46);
  if (cleared > 0.25) {
    events.push({ kind: 'fogBrush', intensity: clamp(cleared / 8, 0.1, 1) });
    if (cleared > 1.2) spawnWisps(state, worldX, worldY, 1, 'rgba(232,240,248,0.85)');
  }

  // Check fog-reveal landmarks!
  if (!state.ridgeRevealed && state.chapter === 0) {
    if (clarityAt(state.fog, HOTSPOTS.ridgeValley.x, HOTSPOTS.ridgeValley.y, 34) > 0.38) {
      state.ridgeRevealed = true;
      setCaption(state, 'A pale ridge answers from behind the cloud.');
    }
  }
  if (!state.pagodaRevealed && Math.abs(worldX - HOTSPOTS.enryakujiPagoda.x) < 110) {
    if (clarityAt(state.fog, HOTSPOTS.enryakujiPagoda.x, HOTSPOTS.enryakujiPagoda.y, 36) > 0.34) {
      state.pagodaRevealed = true;
      setCaption(state, 'The East Pagoda steps clear of the veil.');
      events.push({ kind: 'pagodaReveal' });
    }
  }
  if (!state.cloudBreak && Math.abs(worldX - HOTSPOTS.terraceValley.x) < 95) {
    if (clarityAt(state.fog, HOTSPOTS.terraceValley.x, HOTSPOTS.terraceValley.y, 34) > 0.35) {
      state.cloudBreak = true;
      setCaption(state, 'The clouds break over the green valley!');
      events.push({ kind: 'cloudBreak' });
    }
  }

  // Brushing near a Gorinto pagoda also wakes moss shimmer gently
  HOTSPOTS.gorintos.forEach((g, idx) => {
    if (state.gorintoLit[idx] !== true && Math.hypot(worldX - g.x, worldY - g.y) < 22) {
      state.gorintoLit[idx] = true;
      spawnWisps(state, g.x, g.y - 8, 5, 'rgba(176,242,158,0.9)');
      setCaption(state, 'Five rings chime quietly through the moss.');
      events.push({ kind: 'gorinto', index: idx });
    }
  });

  // Gentle curiosity wake-up if brushing near the red autumn brush in Ch 7
  if (
    state.deerPhase === 'hidden' &&
    Math.hypot(worldX - HOTSPOTS.terraceBrush.x, worldY - HOTSPOTS.terraceBrush.y) < 58
  ) {
    awakenDeer(state, events);
  }

  return events;
}

function awakenDeer(state: GameState, events: SoundEvent[]): void {
  if (state.deerPhase !== 'hidden') return;
  state.deerPhase = 'emerging';
  state.deerX = 3322;
  state.deerTimer = 0;
  setCaption(state, 'Shh... a mother deer and her fawn stepped out of the brush.');
  events.push({ kind: 'deer' });
}

function tossCoin(state: GameState, tapX: number, tapY: number): void {
  const active = state.coinArcs.length;
  if (active >= 4) return;
  const totalCount = state.lapCoins.length + active;
  const shouldFingertip =
    !state.fingertipCoin &&
    (totalCount === 4 || Math.hypot(tapX - HOTSPOTS.monkHands.x, tapY - HOTSPOTS.monkHands.y) < 20);
  const denom: CoinDenom = shouldFingertip
    ? 5
    : (COIN_DENOMS[totalCount % COIN_DENOMS.length] ?? 5);

  const rx = nextRand(state);
  const ry = nextRand(state);
  const targetX = shouldFingertip ? HOTSPOTS.monkHands.x : HOTSPOTS.monkLap.x + (rx - 0.5) * 24;
  const targetY = shouldFingertip ? HOTSPOTS.monkHands.y - 4 : HOTSPOTS.monkLap.y + (ry - 0.5) * 10;

  state.coinArcs.push({
    x0: clamp(state.hikerX + 12, HOTSPOTS.monkStatue.x - 90, HOTSPOTS.monkStatue.x + 90),
    y0: 196,
    x1: targetX,
    y1: targetY,
    t: 0,
    dur: shouldFingertip ? 0.82 : 0.55,
    denom,
    fingertip: shouldFingertip,
  });
}

/** Handles a direct tap in world coordinates `(worldX, worldY)`; returns emitted sound events. */
export function tapWorldAt(state: GameState, worldX: number, worldY: number): SoundEvent[] {
  const events: SoundEvent[] = [];
  if (state.mode !== 'hike') return events;
  state.touchedAt = state.clock;

  // Tapping Ariel & Arielle in Chapter 1 shares a misty kiss; anywhere else gives a warm pause!
  if (Math.abs(worldX - state.hikerX) < 24 && Math.abs(worldY - 212) < 28) {
    state.kissTimer = 2.6;
    state.kissCount += 1;
    state.hikerVx = 0;
    spawnWisps(state, state.hikerX, 188, 6, 'rgba(255,204,218,0.92)');
    setCaption(state, 'Warmth in the cold air.');
    events.push({ kind: 'kiss' });
    return events;
  }

  // Chapter 1: Puddle
  if (Math.hypot(worldX - HOTSPOTS.ridgePuddle.x, worldY - HOTSPOTS.ridgePuddle.y) < 42) {
    if (state.puddleRipples.length < 8) {
      state.puddleRipples.push({ x: worldX, y: clamp(worldY, 198, 214), age: 0 });
    }
    state.puddleCount += 1;
    setCaption(state, 'The rain puddle holds the white sky.');
    events.push({ kind: 'puddle' });
    return events;
  }

  // Chapter 2: Stone Lantern & Guardian Stele
  if (Math.hypot(worldX - HOTSPOTS.steleLantern.x, worldY - HOTSPOTS.steleLantern.y) < 42) {
    state.lanternLit = true;
    pulseFog(state.fog, HOTSPOTS.steleLantern.x, HOTSPOTS.steleLantern.y, 70, 0.72);
    spawnWisps(
      state,
      HOTSPOTS.steleLantern.x,
      HOTSPOTS.steleLantern.y - 6,
      5,
      'rgba(255,212,130,0.95)',
    );
    setCaption(state, 'A soft amber flame wakes inside the mossy stone.');
    events.push({ kind: 'lantern' });
    return events;
  }
  if (Math.hypot(worldX - HOTSPOTS.steleStone.x, worldY - HOTSPOTS.steleStone.y) < 52) {
    state.steleBlessed = true;
    state.steleShimmer = 2.4;
    spawnWisps(state, HOTSPOTS.steleSakaki.x, HOTSPOTS.steleSakaki.y, 6, 'rgba(170,236,158,0.9)');
    setCaption(state, 'Fresh dew glints on the sakaki leaves.');
    events.push({ kind: 'stele' });
    return events;
  }

  // Chapter 3: Five Gorinto Pagodas
  for (const [idx, g] of HOTSPOTS.gorintos.entries()) {
    if (Math.hypot(worldX - g.x, worldY - g.y) < 34) {
      state.gorintoLit[idx] = true;
      pulseFog(state.fog, g.x, g.y, 44, 0.6);
      spawnWisps(state, g.x, g.y - 10, 6, 'rgba(176,242,158,0.95)');
      setCaption(state, 'Five rings chime quietly through the moss.');
      events.push({ kind: 'gorinto', index: idx });
      return events;
    }
  }

  // Chapter 5: Enryaku-ji Temple Bell & Pagoda
  if (
    Math.hypot(worldX - HOTSPOTS.enryakujiBell.x, worldY - HOTSPOTS.enryakujiBell.y) < 56 ||
    Math.hypot(worldX - HOTSPOTS.enryakujiPagoda.x, worldY - HOTSPOTS.enryakujiPagoda.y) < 68
  ) {
    state.bellRings += 1;
    state.bellSwing = 1;
    state.bellWaves.push({ x: HOTSPOTS.enryakujiBell.x, y: HOTSPOTS.enryakujiBell.y, age: 0 });
    if (state.bellWaves.length > 5) state.bellWaves.shift();
    pulseFog(state.fog, HOTSPOTS.enryakujiPagoda.x, HOTSPOTS.enryakujiPagoda.y, 130, 0.88);
    if (!state.pagodaRevealed) state.pagodaRevealed = true;
    setCaption(state, 'One long bronze bell rolls across the valley.');
    events.push({ kind: 'bell' });
    return events;
  }

  // Chapter 6: Praying Stone Monk (coins onto lap + 5th onto praying fingertips)
  if (Math.hypot(worldX - HOTSPOTS.monkStatue.x, worldY - HOTSPOTS.monkStatue.y) < 64) {
    tossCoin(state, worldX, worldY);
    return events;
  }

  // Chapter 7: Six Stupas, Cloud Break, Wild Deer
  if (Math.hypot(worldX - HOTSPOTS.terraceStupas.x, worldY - HOTSPOTS.terraceStupas.y) < 76) {
    state.stupasBlessed = true;
    state.stupasGlow = 2.8;
    state.celebrateTimer = 3.2;
    spawnWisps(state, HOTSPOTS.terraceStupas.x, 128, 8, 'rgba(255,226,148,0.95)');
    setCaption(state, 'Six stupas — and a quiet cheer into the sky!');
    events.push({ kind: 'celebrate' });
    return events;
  }
  if (Math.hypot(worldX - HOTSPOTS.terraceBrush.x, worldY - HOTSPOTS.terraceBrush.y) < 66) {
    awakenDeer(state, events);
    return events;
  }

  // Any gentle tap on the mist still parts a soft circle there
  const cleared = sweepFog(state.fog, worldX, worldY, 0, -10, 32);
  if (cleared > 0.2) events.push({ kind: 'fogBrush', intensity: 0.4 });
  return events;
}

/** Triggers a contextual landmark moment for the current chapter (e.g., on Enter key). */
export function triggerContextAction(state: GameState): SoundEvent[] {
  const ch = state.chapter;
  if (ch === 0) return tapWorldAt(state, HOTSPOTS.ridgePuddle.x, HOTSPOTS.ridgePuddle.y);
  if (ch === 1) {
    return tapWorldAt(
      state,
      state.lanternLit ? HOTSPOTS.steleStone.x : HOTSPOTS.steleLantern.x,
      state.lanternLit ? HOTSPOTS.steleStone.y : HOTSPOTS.steleLantern.y,
    );
  }
  if (ch === 2) {
    const nextIdx = state.gorintoLit.findIndex((lit) => !lit);
    const target = HOTSPOTS.gorintos[nextIdx === -1 ? 0 : nextIdx];
    return target ? tapWorldAt(state, target.x, target.y) : [];
  }
  if (ch === 3) {
    state.photoPoseTimer = 2.4;
    return brushFogAt(state, HOTSPOTS.cathedralAisle.x, HOTSPOTS.cathedralAisle.y, 18, -12);
  }
  if (ch === 4) return tapWorldAt(state, HOTSPOTS.enryakujiBell.x, HOTSPOTS.enryakujiBell.y);
  if (ch === 5) return tapWorldAt(state, HOTSPOTS.monkLap.x, HOTSPOTS.monkLap.y);
  const tapBrush = state.stupasBlessed && state.deerPhase === 'hidden';
  return tapWorldAt(
    state,
    tapBrush ? HOTSPOTS.terraceBrush.x : HOTSPOTS.terraceStupas.x,
    tapBrush ? HOTSPOTS.terraceBrush.y : HOTSPOTS.terraceStupas.y,
  );
}

/** Marks a snapshot flash and increments saved count. */
export function recordSnapshot(state: GameState): SoundEvent[] {
  state.flashTimer = 0.36;
  state.snapshots = Math.min(4, state.snapshots + 1);
  setCaption(state, 'Keepsake snapshot saved!');
  return [{ kind: 'shutter' }];
}

/** Advances the entire simulation by `dt` seconds. Returns emitted sound events. */
export function stepState(state: GameState, dt: number, input: StepInput): SoundEvent[] {
  const events: SoundEvent[] = [];
  state.clock += dt;

  // Title background ambient drift
  if (state.mode !== 'hike') {
    updateFogField(state.fog, dt, input.reduceMotion);
    if (state.mode === 'title') {
      state.camX = input.reduceMotion ? 1920 : 1850 + Math.sin(state.clock * 0.08) * 160;
    }
    return events;
  }

  state.hikeTime += dt;
  updateFogField(state.fog, dt, input.reduceMotion);

  if (state.flashTimer > 0) state.flashTimer = Math.max(0, state.flashTimer - dt);
  if (state.kissTimer > 0) state.kissTimer = Math.max(0, state.kissTimer - dt);
  if (state.steleShimmer > 0) state.steleShimmer = Math.max(0, state.steleShimmer - dt);
  if (state.photoPoseTimer > 0) state.photoPoseTimer = Math.max(0, state.photoPoseTimer - dt);
  if (state.stupasGlow > 0) state.stupasGlow = Math.max(0, state.stupasGlow - dt);
  if (state.celebrateTimer > 0) state.celebrateTimer = Math.max(0, state.celebrateTimer - dt);
  if (state.bellSwing > 0) state.bellSwing = Math.max(0, state.bellSwing - dt * 0.45);
  if (state.caption) {
    state.caption.timer -= dt;
    if (state.caption.timer <= 0) state.caption = null;
  }

  // Warm lantern glow ease
  const targetGlow = state.lanternLit ? 1 : 0;
  state.lanternGlow = lerp(state.lanternGlow, targetGlow, 1 - Math.exp(-dt * 2.4));

  // Ripples & bell waves
  for (const r of state.puddleRipples) r.age += dt;
  while (state.puddleRipples.length > 0 && (state.puddleRipples[0]?.age ?? 0) > 2.4) {
    state.puddleRipples.shift();
  }
  for (const w of state.bellWaves) w.age += dt;
  while (state.bellWaves.length > 0 && (state.bellWaves[0]?.age ?? 0) > 2.8) {
    state.bellWaves.shift();
  }

  // Floating wisps & falling cedar needles
  for (const w of state.wisps) {
    w.age += dt;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
  }
  while (state.wisps.length > 0 && (state.wisps[0]?.age ?? 0) >= (state.wisps[0]?.life ?? 0)) {
    state.wisps.shift();
  }

  // Cathedral cedar needles floating gently when breathing or strolling Ch 4
  if (state.chapter === 3 && !input.reduceMotion && state.needles.length < 18) {
    const roll = nextRand(state);
    if (roll < dt * (2.5 + state.breath * 7)) {
      const rx = nextRand(state);
      const ry = nextRand(state);
      state.needles.push({
        x: state.camX + rx * WORLD_W,
        y: -4,
        vx: -6 + ry * 12,
        vy: 14 + rx * 14,
        age: 0,
        life: 6.5,
        color: 'rgba(182,102,48,0.85)',
      });
    }
  }
  for (const n of state.needles) {
    n.age += dt;
    n.x += (n.vx + Math.sin(state.clock * 1.4 + n.y * 0.08) * 5) * dt;
    n.y += n.vy * dt;
  }
  while (
    state.needles.length > 0 &&
    ((state.needles[0]?.age ?? 0) >= (state.needles[0]?.life ?? 0) ||
      (state.needles[0]?.y ?? 0) > 250)
  ) {
    state.needles.shift();
  }

  // Cathedral Mountain Breath (hold anywhere in Ch 4 or Space)
  if (state.chapter === 3 && input.holdBreath) {
    if (state.breath < 0.05) events.push({ kind: 'breathIn' });
    state.breath = clamp(state.breath + dt / 3.2, 0, 1);
    state.touchedAt = state.clock;
    if (state.breath >= 0.88) state.breathFull = true;
    state.photoPoseTimer = 1.6;
    pulseFog(
      state.fog,
      HOTSPOTS.cathedralAisle.x,
      HOTSPOTS.cathedralAisle.y,
      120,
      0.72 * state.breath,
    );
  } else if (state.breath > 0) {
    if (state.breathFull && state.breath > 0.85) events.push({ kind: 'breathOut' });
    state.breath = clamp(state.breath - dt / 4.2, 0, 1);
    if (state.breathFull && state.breath <= 0.14) {
      state.breathFull = false;
      state.cathedralBreaths += 1;
      setCaption(state, 'Deep breath of cold mountain cedar.');
      events.push({ kind: 'breathComplete' });
    }
  }

  // Monk coin toss arcs landing
  const stillFlying: CoinArc[] = [];
  for (const arc of state.coinArcs) {
    arc.t += dt / arc.dur;
    if (arc.t >= 1) {
      if (arc.fingertip) {
        state.fingertipCoin = true;
        setCaption(state, 'A brass five-yen coin balances at his fingertips!');
        events.push({ kind: 'coin', fingertip: true });
      } else {
        if (state.lapCoins.length >= MAX_LAP_COINS) state.lapCoins.shift();
        state.lapCoins.push({ x: arc.x1, y: arc.y1, denom: arc.denom });
        setCaption(state, 'Coins gather gently in his mossy lap.');
        events.push({ kind: 'coin', fingertip: false });
      }
    } else {
      stillFlying.push(arc);
    }
  }
  state.coinArcs = stillFlying;

  // Walking & Auto-stroll movement
  const resting = state.clock - state.touchedAt > REST_SECONDS;
  let targetVx = 0;
  if (input.walkDir !== 0) {
    targetVx = input.walkDir * WALK_SPEED;
    state.facing = input.walkDir;
    state.stopPauseTimer = 0;
  } else if (
    (state.autoStroll || resting) &&
    state.kissTimer <= 0 &&
    state.celebrateTimer <= 0 &&
    state.breath < 0.08 &&
    state.hikerX < MAX_HIKER_X - 24
  ) {
    if (state.stopPauseTimer > 0) {
      state.stopPauseTimer = Math.max(0, state.stopPauseTimer - dt);
    } else {
      // Check if we reached the current chapter's unpaused scenic stop
      const chSpec = CHAPTERS[state.chapter];
      if (chSpec && state.pausedStops[state.chapter] !== true && state.hikerX >= chSpec.stopX - 3) {
        state.pausedStops[state.chapter] = true;
        state.stopPauseTimer = STOP_PAUSE_SECONDS;
      } else {
        targetVx = AUTO_SPEED;
        state.facing = 1;
      }
    }
  }

  state.hikerVx = lerp(state.hikerVx, targetVx, 1 - Math.exp(-dt * 7.5));
  state.hikerX = clamp(state.hikerX + state.hikerVx * dt, MIN_HIKER_X, MAX_HIKER_X);

  const speed = Math.abs(state.hikerVx);
  if (speed > 2) {
    state.walkCycle += (speed / WALK_SPEED) * dt * 6.5;
    state.stepAccum += speed * dt;
    if (state.stepAccum >= 26) {
      state.stepAccum -= 26;
      const ground = CHAPTERS[state.chapter]?.ground ?? 'moss';
      events.push({ kind: 'step', ground });
    }
  }

  // Update active chapter & highest reached
  state.chapter = chapterForX(state.hikerX);
  if (state.chapter + 1 > state.highestChapter) {
    state.highestChapter = state.chapter + 1;
  }

  // Gentle deer awakening when approaching the brush in Chapter 7
  if (state.chapter === 6 && state.deerPhase === 'hidden' && state.hikerX >= 3110) {
    awakenDeer(state, events);
  }
  if (state.deerPhase === 'emerging') {
    state.deerTimer += dt;
    state.deerX = Math.max(HOTSPOTS.deerHome.x, state.deerX - 18 * dt);
    state.deerStep += dt * 4.2;
    if (state.deerX <= HOTSPOTS.deerHome.x + 0.5) {
      state.deerPhase = 'watching';
      state.deerTimer = 0;
    }
  } else if (state.deerPhase === 'watching') {
    state.deerTimer += dt;
  }

  // Smooth camera tracking with scenic chapter framing
  const followCam = clamp(state.hikerX - WORLD_W * 0.36, 0, TRAIL_LEN - WORLD_W);
  const chStart = state.chapter * CHAPTER_W;
  const localX = state.hikerX - chStart;
  const inT = clamp((localX - 20) / 90, 0, 1);
  const outT = clamp((455 - localX) / 95, 0, 1);
  const sIn = inT * inT * (3 - 2 * inT);
  const sOut = outT * outT * (3 - 2 * outT);
  const frameWeight = Math.min(sIn, sOut);
  const desiredCam = clamp(lerp(followCam, chStart, frameWeight), 0, TRAIL_LEN - WORLD_W);
  state.camX = lerp(state.camX, desiredCam, 1 - Math.exp(-dt * 4.2));

  return events;
}
