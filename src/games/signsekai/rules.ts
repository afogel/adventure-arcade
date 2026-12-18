// signsekai: pure simulation rules — 8-night Osaka street-food & 3D signage management.
// Free of DOM, Canvas, and i18n imports so Node tests run directly.

import {
  BASE_CAPACITY,
  BASE_COGS,
  BASE_SERVE_TIME,
  BASE_STALL_ATTN,
  BASE_TASTE,
  COMBO_WINDOW,
  DEAL_IDS,
  DEALS,
  DEFAULT_PRICE_INDEX,
  FEVER_DURATION,
  FEVER_FULL,
  FOOD_IDS,
  FOODS,
  LEVELS,
  NIGHT_DURATION,
  nightScript,
  PRICE_TIERS,
  SIGN_IDS,
  SIGNS,
  TOTAL_NIGHTS,
  WALK_BY_WEIGHT,
  type DealId,
  type FoodId,
  type GameLevel,
  type NightGoalKind,
  type SignId,
} from './catalog';

export type ScreenPhase = 'title' | 'night' | 'ledger' | 'won' | 'lost';
export type ShopperKind = 'tourist' | 'local' | 'vip';
export type ShopperStage = 'stroll' | 'queue' | 'eating' | 'rival' | 'leave';
export type ShopperMood = 'neutral' | 'happy' | 'viral' | 'pricey' | 'trap' | 'impatient' | 'lured';
export type ValueVibe = 'bargain' | 'fair' | 'steep' | 'ripoff';

export interface TickerMsg {
  key: string;
  vars?: Readonly<Record<string, string | number>>;
}

export type GameEvent =
  | { kind: 'cash'; x: number; y: number; amount: number; viral: boolean }
  | { kind: 'popup'; x: number; y: number; key: string; tone: 'good' | 'warn' | 'bad' | 'gold' }
  | { kind: 'sfx'; id: SfxId; combo?: number }
  | {
      kind: 'banner';
      key: string;
      vars?: Readonly<Record<string, string | number>>;
      tone: 'gold' | 'cyan' | 'green' | 'pink';
      jolt: number;
    };

export type SfxId =
  | 'cash'
  | 'upgrade'
  | 'deal'
  | 'callout'
  | 'billiken'
  | 'rival_ad'
  | 'counter_ad'
  | 'viral'
  | 'trap'
  | 'price'
  | 'night_clear'
  | 'game_over'
  | 'fever_ready'
  | 'fever'
  | 'hook'
  | 'shoo'
  | 'sizzle'
  | 'goal'
  | 'combo_drop';

export interface Shopper {
  id: number;
  kind: ShopperKind;
  x: number;
  y: number;
  vx: number;
  dir: 1 | -1;
  targetX: number;
  targetSide: 'player' | 'left' | 'right' | 'pass';
  stage: ShopperStage;
  mood: ShopperMood;
  waitTimer: number;
  maxWait: number;
  eatTimer: number;
  walkPhase: number;
  hooked: boolean;
}

export interface RivalState {
  side: 'left' | 'right';
  nameKey: 'DARUMA KATSU' | 'SHOWA YAKINIKU';
  open: boolean;
  signLevel: 0 | 1 | 2 | 3;
  basePull: number;
  adTimer: number;
  adCooldown: number;
  adStrength: number;
  toutActive: boolean;
  toutX: number;
  toutStun: number;
}

export interface NightSummary {
  night: number;
  served: number;
  revenue: number;
  cogs: number;
  rent: number;
  upkeep: number;
  netProfit: number;
  sharePct: number;
  cashAfter: number;
  goalBonus: number;
  goalMet: boolean;
  maxCombo: number;
}

export interface ShopStats {
  taste: number;
  cogs: number;
  capacity: number;
  serveTime: number;
  signAttention: number;
  signUpkeep: number;
  expectedTaste: number;
  touristTrapActive: boolean;
  adResist: number;
  tipMultiplier: number;
  fairValue: number;
  effectivePrice: number;
  platePrice: number;
  plateMargin: number;
  synergies: readonly string[];
  playerPull: number;
  leftPull: number;
  rightPull: number;
  walkWeight: number;
  sharePct: number;
  rent: number;
  fixedCost: number;
  valueVibe: ValueVibe;
  localBonus: number;
  touristBonus: number;
  vipBonus: number;
}

export type TimedDealId = Exclude<DealId, 'drink_combo'>;

export interface GameState {
  levelIndex: number;
  level: GameLevel;
  phase: ScreenPhase;
  night: number;
  nightClock: number;
  animClock: number;
  cash: number;
  totalProfit: number;
  totalServed: number;
  hotspot: number;
  peakHotspot: number;
  priceIndex: number;
  signs: Record<SignId, 0 | 1 | 2>;
  foods: Record<FoodId, boolean>;
  drinkCombo: boolean;
  dealTimers: Record<TimedDealId, number>;
  viralTimer: number;
  calloutCooldown: number;
  calloutPulse: number;
  billikenCooldown: number;
  billikenPulse: number;
  serveClock: number;
  combo: number;
  comboTimer: number;
  bestCombo: number;
  nightBestCombo: number;
  fever: number;
  feverTimer: number;
  feverCount: number;
  sizzleCooldown: number;
  nightVipServed: number;
  nightGoalDone: boolean;
  nightGoalBonus: number;
  nightGoalsCleared: number;
  leftRival: RivalState;
  rightRival: RivalState;
  shoppers: Shopper[];
  nextShopperId: number;
  spawnAccum: number;
  nightServed: number;
  nightRevenue: number;
  nightCogs: number;
  shareSamplesSum: number;
  shareSamplesCount: number;
  lastLedger: NightSummary | null;
  ticker: TickerMsg;
  events: GameEvent[];
}

function makeRivalsForNight(night: number): { left: RivalState; right: RivalState } {
  const sc = nightScript(night);
  return {
    left: {
      side: 'left',
      nameKey: 'DARUMA KATSU',
      open: sc.leftOpen,
      signLevel: sc.leftLevel,
      basePull: sc.leftBasePull,
      adTimer: 0,
      adCooldown: sc.leftAdInterval > 0 ? Math.min(5.5, sc.leftAdInterval * 0.55) : 0,
      adStrength: 28,
      toutActive: sc.leftAdInterval > 0,
      toutX: 74,
      toutStun: 0,
    },
    right: {
      side: 'right',
      nameKey: 'SHOWA YAKINIKU',
      open: sc.rightOpen,
      signLevel: sc.rightLevel,
      basePull: sc.rightBasePull,
      adTimer: 0,
      adCooldown: sc.rightAdInterval > 0 ? Math.min(6.5, sc.rightAdInterval * 0.6) : 0,
      adStrength: 30,
      toutActive: sc.rightAdInterval > 0,
      toutX: 246,
      toutStun: 0,
    },
  };
}

export function createGame(levelIndex: number, rng: () => number): GameState {
  const safeIndex = Math.max(0, Math.min(LEVELS.length - 1, levelIndex));
  const level = LEVELS[safeIndex] ?? LEVELS[1];
  const rivals = makeRivalsForNight(1);
  const state: GameState = {
    levelIndex: safeIndex,
    level,
    phase: 'night',
    night: 1,
    nightClock: 0,
    animClock: 0,
    cash: level.startCash,
    totalProfit: 0,
    totalServed: 0,
    hotspot: 22,
    peakHotspot: 22,
    priceIndex: DEFAULT_PRICE_INDEX,
    signs: {
      lanterns: 0,
      tako_king: 0,
      kanji_board: 0,
      billiken: 0,
      octopus: 0,
      nebuta: 0,
    },
    foods: {
      fresh_tako: false,
      kushikatsu: false,
      griddle_pro: false,
      okonomiyaki: false,
      flame_wings: false,
      master_sauce: false,
    },
    drinkCombo: false,
    dealTimers: {
      samples: 0,
      happy_hour: 0,
      lucky_stamp: 0,
      counter_ad: 0,
    },
    viralTimer: 0,
    calloutCooldown: 0,
    calloutPulse: 0,
    billikenCooldown: 0,
    billikenPulse: 0,
    serveClock: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    nightBestCombo: 0,
    fever: 0,
    feverTimer: 0,
    feverCount: 0,
    sizzleCooldown: 0,
    nightVipServed: 0,
    nightGoalDone: false,
    nightGoalBonus: 0,
    nightGoalsCleared: 0,
    leftRival: rivals.left,
    rightRival: rivals.right,
    shoppers: [],
    nextShopperId: 1,
    spawnAccum: 0.45,
    nightServed: 0,
    nightRevenue: 0,
    nightCogs: 0,
    shareSamplesSum: 0,
    shareSamplesCount: 0,
    lastLedger: null,
    ticker: { key: 'STALL OPEN! TAP CANVAS TO SHOUT!' },
    events: [],
  };
  seedInitialCrowd(state, rng);
  return state;
}

function addFever(state: GameState, amount: number): void {
  if (state.feverTimer > 0 || amount <= 0) return;
  const was = state.fever;
  state.fever = Math.min(FEVER_FULL, state.fever + amount);
  if (was < FEVER_FULL && state.fever >= FEVER_FULL) {
    state.ticker = { key: 'FEVER FULL! TAP MATSURI FEVER!' };
    state.events.push({ kind: 'sfx', id: 'fever_ready' });
    state.events.push({ kind: 'banner', key: 'FEVER READY!', tone: 'pink', jolt: 4 });
  }
}

export function nightGoalProgress(
  state: GameState,
  stats: ShopStats,
): { current: number; target: number; kind: NightGoalKind; bonus: number; done: boolean } {
  const sc = nightScript(state.night);
  let current = 0;
  switch (sc.goalKind) {
    case 'serve':
      current = state.nightServed;
      break;
    case 'share':
      current = stats.sharePct;
      break;
    case 'combo':
      current = state.nightBestCombo;
      break;
    case 'vip':
      current = state.nightVipServed;
      break;
  }
  return {
    current,
    target: sc.goalTarget,
    kind: sc.goalKind,
    bonus: sc.goalBonus,
    done: state.nightGoalDone,
  };
}

function checkNightGoal(state: GameState, stats: ShopStats): void {
  if (state.nightGoalDone) return;
  const prog = nightGoalProgress(state, stats);
  if (prog.current < prog.target) return;
  state.nightGoalDone = true;
  state.nightGoalBonus = prog.bonus;
  state.nightGoalsCleared += 1;
  state.cash += prog.bonus;
  state.nightRevenue += prog.bonus;
  state.hotspot = Math.min(100, state.hotspot + 8);
  state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);
  addFever(state, 10);
  state.ticker = { key: 'NIGHT GOAL CLEAR! +¥{n}', vars: { n: prog.bonus } };
  state.events.push({ kind: 'sfx', id: 'goal' });
  state.events.push({ kind: 'cash', x: 160, y: 124, amount: prog.bonus, viral: true });
  state.events.push({
    kind: 'banner',
    key: 'GOAL CLEAR! +¥{n}',
    vars: { n: prog.bonus },
    tone: 'green',
    jolt: 5,
  });
}

export function computeRivalPull(rival: RivalState, state: GameState, resist: number): number {
  if (!rival.open) return 0;
  const counterSuppress = state.dealTimers.counter_ad > 0 ? 0.55 : 1;
  const stunSuppress = rival.toutStun > 0 ? 0.75 : 1;
  const feverSuppress = state.feverTimer > 0 ? 0.45 : 1;
  const adAdd =
    rival.adTimer > 0 && state.dealTimers.counter_ad <= 0 ? rival.adStrength * (1 - resist) : 0;
  return (
    (rival.basePull * state.level.rivalScale + adAdd) *
    counterSuppress *
    stunSuppress *
    feverSuppress
  );
}

export function computeShopStats(state: GameState): ShopStats {
  let taste = BASE_TASTE;
  let cogs = BASE_COGS + (state.drinkCombo ? 80 : 0);
  let capacity = BASE_CAPACITY;
  let speedMult = 1;
  let valueBonusSum = 0;
  let localBonus = 0;
  let vipBonus = 0;

  for (const id of FOOD_IDS) {
    if (!state.foods[id]) continue;
    const def = FOODS[id];
    taste += def.taste;
    cogs += def.cogs;
    valueBonusSum += def.valueBonus;
    speedMult *= def.speedMult;
    capacity += def.capacity;
    localBonus += def.localPullBonus;
    vipBonus += def.vipBonus;
  }

  let signAttention = 0;
  let signUpkeep = 0;
  let touristBonus = 0;
  let hypeBonus = 0;
  let adResist = 0;

  for (const id of SIGN_IDS) {
    const lv = state.signs[id];
    if (lv === 0) continue;
    const def = SIGNS[id];
    signAttention += lv === 1 ? def.attnLv1 : def.attnLv2;
    signUpkeep += lv === 1 ? def.upkeepLv1 : def.upkeepLv2;
    const lvScale = lv === 2 ? 1.35 : 1;
    touristBonus += def.touristBonus * lvScale;
    localBonus += def.localBonus * lvScale;
    hypeBonus += def.hypeBonus * (lv === 2 ? 1.4 : 1);
    if (def.adResist > 0) {
      adResist = Math.max(adResist, lv === 2 ? 0.55 : def.adResist);
    }
  }

  const synergies: string[] = [];
  if (state.signs.lanterns >= 1 && state.signs.tako_king >= 1) {
    signAttention += 10;
    synergies.push('NEON CORNER');
  }
  if (state.signs.octopus >= 1 && state.signs.nebuta >= 1) {
    signAttention += 25;
    synergies.push('SHINSEKAI ICON');
  }
  const osakaSoul = state.signs.billiken >= 1 && state.foods.fresh_tako && state.foods.kushikatsu;
  if (osakaSoul) {
    synergies.push('OSAKA SOUL');
  }

  const inFever = state.feverTimer > 0;
  if (inFever) {
    speedMult *= 1.4;
  }

  const tipMultiplier = (1 + hypeBonus + (osakaSoul ? 0.1 : 0)) * (inFever ? 1.5 : 1);
  const expectedTaste = Math.min(5, 1 + Math.floor(signAttention / 56));
  const touristTrapActive =
    signAttention >= 50 && taste < expectedTaste && !state.foods.master_sauce;

  const dealPull =
    (state.dealTimers.samples > 0 ? 30 + taste * 8 : 0) +
    (state.dealTimers.happy_hour > 0 ? 25 : 0) +
    (state.dealTimers.counter_ad > 0 ? 42 : 0);
  const viralPull = state.viralTimer > 0 ? (state.foods.master_sauce ? 68 : 40) : 0;
  const calloutPull = state.calloutPulse > 0 ? 26 : 0;
  const hotspotPull = Math.round(state.hotspot * 0.65);
  const feverPull = inFever ? 75 : 0;

  const playerPull =
    BASE_STALL_ATTN + signAttention + hotspotPull + dealPull + viralPull + calloutPull + feverPull;
  const leftPull = computeRivalPull(state.leftRival, state, adResist);
  const rightPull = computeRivalPull(state.rightRival, state, adResist);

  const denom = playerPull + leftPull + rightPull + WALK_BY_WEIGHT;
  const sharePct = denom > 0 ? Math.round((playerPull / denom) * 100) : 0;

  const tierPrice = PRICE_TIERS[state.priceIndex] ?? PRICE_TIERS[DEFAULT_PRICE_INDEX];
  const effectivePrice = Math.max(250, tierPrice - (state.dealTimers.happy_hour > 0 ? 200 : 0));
  const plateMargin = effectivePrice + (state.drinkCombo ? 240 : 0) - cogs;
  const fairValue = 540 + (taste - 1) * 175 + valueBonusSum * 0.35 + (state.hotspot >= 60 ? 80 : 0);

  const ratio = effectivePrice / fairValue;
  const valueVibe: ValueVibe =
    ratio <= 0.85 ? 'bargain' : ratio <= 1.16 ? 'fair' : ratio <= 1.38 ? 'steep' : 'ripoff';

  const rent = state.level.baseRent + (state.night - 1) * state.level.rentStep;

  return {
    taste,
    cogs,
    capacity,
    serveTime: BASE_SERVE_TIME / speedMult,
    signAttention,
    signUpkeep,
    expectedTaste,
    touristTrapActive,
    adResist,
    tipMultiplier,
    fairValue,
    effectivePrice,
    platePrice: tierPrice,
    plateMargin,
    synergies,
    playerPull,
    leftPull,
    rightPull,
    walkWeight: WALK_BY_WEIGHT,
    sharePct,
    rent,
    fixedCost: rent + signUpkeep,
    valueVibe,
    localBonus,
    touristBonus,
    vipBonus,
  };
}

export function signNextCost(state: GameState, id: SignId): number | null {
  const lv = state.signs[id];
  const def = SIGNS[id];
  if (lv === 0) return def.cost;
  if (lv === 1) return def.upgradeCost;
  return null;
}

export function buySign(state: GameState, id: SignId): boolean {
  if (state.phase !== 'night') return false;
  const lv = state.signs[id];
  const cost = signNextCost(state, id);
  if (cost === null || state.cash < cost) return false;
  state.cash -= cost;
  const nextLv = lv === 0 ? 1 : 2;
  state.signs[id] = nextLv;
  state.hotspot = Math.min(100, state.hotspot + (nextLv === 1 ? 4 : 6));
  state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);
  const def = SIGNS[id];
  state.ticker = {
    key: nextLv === 1 ? 'BOUGHT {name}!' : 'UPGRADED {name} TO LV2!',
    vars: { name: def.short },
  };
  state.events.push({ kind: 'sfx', id: 'upgrade' });
  state.events.push({
    kind: 'popup',
    x: 160,
    y: 108,
    key: nextLv === 1 ? def.short : `${def.short} LV2`,
    tone: 'gold',
  });
  if (nextLv === 2 || id === 'octopus' || id === 'nebuta' || id === 'billiken') {
    state.events.push({
      kind: 'banner',
      key: nextLv === 2 ? 'UPGRADED {name} TO LV2!' : 'BOUGHT {name}!',
      vars: { name: def.short },
      tone: 'gold',
      jolt: nextLv === 2 || id === 'nebuta' ? 5 : 3,
    });
  }
  addFever(state, nextLv === 2 ? 6 : 4);
  return true;
}

export function buyFood(state: GameState, id: FoodId): boolean {
  if (state.phase !== 'night' || state.foods[id]) return false;
  const def = FOODS[id];
  if (state.cash < def.cost) return false;
  state.cash -= def.cost;
  state.foods[id] = true;
  state.hotspot = Math.min(100, state.hotspot + 5);
  state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);
  state.ticker = { key: 'BOUGHT {name}!', vars: { name: def.short } };
  state.events.push({ kind: 'sfx', id: 'upgrade' });
  state.events.push({ kind: 'popup', x: 160, y: 126, key: def.short, tone: 'good' });
  if (id === 'master_sauce') {
    state.events.push({
      kind: 'banner',
      key: 'BOUGHT {name}!',
      vars: { name: def.short },
      tone: 'gold',
      jolt: 5,
    });
  }
  addFever(state, 4);
  return true;
}

export function triggerDeal(state: GameState, id: DealId): boolean {
  if (state.phase !== 'night') return false;
  const def = DEALS[id];
  if (id === 'drink_combo') {
    if (state.drinkCombo || state.cash < def.cost) return false;
    state.cash -= def.cost;
    state.drinkCombo = true;
    state.hotspot = Math.min(100, state.hotspot + 4);
    state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);
    state.ticker = { key: 'BOUGHT {name}!', vars: { name: def.short } };
    state.events.push({ kind: 'sfx', id: 'deal' });
    state.events.push({ kind: 'popup', x: 160, y: 124, key: def.short, tone: 'gold' });
    addFever(state, 4);
    return true;
  }

  const timedId: TimedDealId = id;
  if (state.dealTimers[timedId] > 0 || state.cash < def.cost) return false;
  state.cash -= def.cost;
  state.dealTimers[timedId] = def.duration;

  if (timedId === 'counter_ad') {
    const crushed = state.leftRival.adTimer > 0 || state.rightRival.adTimer > 0;
    state.leftRival.adTimer = 0;
    state.rightRival.adTimer = 0;
    state.hotspot = Math.min(100, state.hotspot + (crushed ? 10 : 4));
    state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);
    state.ticker = crushed
      ? { key: 'COUNTER BLITZ CRUSHED RIVAL ADS!' }
      : { key: 'ACTIVATED {name}!', vars: { name: def.short } };
    state.events.push({ kind: 'sfx', id: 'counter_ad' });
    state.events.push({ kind: 'popup', x: 160, y: 112, key: def.short, tone: 'gold' });
    if (crushed) {
      state.events.push({ kind: 'banner', key: 'COUNTER BLITZ!', tone: 'cyan', jolt: 6 });
      addFever(state, 6);
    } else {
      addFever(state, 3);
    }
    return true;
  }

  state.ticker = { key: 'ACTIVATED {name}!', vars: { name: def.short } };
  state.events.push({ kind: 'sfx', id: 'deal' });
  state.events.push({ kind: 'popup', x: 160, y: 118, key: def.short, tone: 'gold' });
  addFever(state, 3);
  return true;
}

export function adjustPrice(state: GameState, delta: -1 | 1): boolean {
  if (state.phase !== 'night') return false;
  const next = Math.max(0, Math.min(PRICE_TIERS.length - 1, state.priceIndex + delta));
  if (next === state.priceIndex) return false;
  state.priceIndex = next;
  state.events.push({ kind: 'sfx', id: 'price' });
  return true;
}

export function triggerCallout(state: GameState): boolean {
  if (state.phase !== 'night' || state.calloutCooldown > 0) return false;
  state.calloutCooldown = 3.0;
  state.calloutPulse = 1.8;
  state.ticker = { key: 'IRASSHAIMASE! +26 PULL!' };
  state.events.push({ kind: 'sfx', id: 'callout' });
  state.events.push({ kind: 'popup', x: 160, y: 122, key: 'SHOUT!', tone: 'gold' });
  addFever(state, 3);
  // Rally up to 3 uncommitted passersby within range toward our stall
  let rallied = 0;
  for (const s of state.shoppers) {
    if (rallied >= 3) break;
    if (s.stage === 'stroll' && s.targetSide === 'pass' && s.x >= 56 && s.x <= 264) {
      s.targetSide = 'player';
      s.targetX = 136 + ((s.id * 17) % 48);
      s.hooked = true;
      rallied += 1;
    }
  }
  return true;
}

export function rubBilliken(state: GameState): boolean {
  if (state.phase !== 'night' || state.signs.billiken < 1 || state.billikenCooldown > 0) {
    return false;
  }
  state.billikenCooldown = 5.0;
  state.billikenPulse = 1.5;
  state.cash += 60;
  state.nightRevenue += 60;
  state.hotspot = Math.min(100, state.hotspot + 6);
  state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);
  if (state.combo > 0) {
    state.comboTimer = Math.max(state.comboTimer, COMBO_WINDOW);
  }
  addFever(state, 4);
  state.ticker = { key: 'BILLIKEN RUBBED! +6 HYPE +¥60' };
  state.events.push({ kind: 'sfx', id: 'billiken' });
  state.events.push({ kind: 'popup', x: 204, y: 146, key: 'RUB! +¥60', tone: 'gold' });
  return true;
}

export function sizzleGriddle(state: GameState, x = 160): boolean {
  if (state.phase !== 'night' || state.sizzleCooldown > 0) return false;
  const hasQueue = state.shoppers.some((s) => s.stage === 'queue');
  if (!hasQueue) return false;
  const stats = computeShopStats(state);
  state.sizzleCooldown = 0.35;
  state.serveClock += stats.serveTime * 0.28;
  state.events.push({ kind: 'sfx', id: 'sizzle' });
  state.events.push({ kind: 'popup', x, y: 144, key: 'SIZZLE!', tone: 'gold' });
  return true;
}

export function triggerFever(state: GameState, rng: () => number): boolean {
  if (state.phase !== 'night' || state.fever < FEVER_FULL || state.feverTimer > 0) {
    return false;
  }
  state.fever = 0;
  state.feverTimer = FEVER_DURATION;
  state.feverCount += 1;
  if (state.combo > 0) {
    state.comboTimer = Math.max(state.comboTimer, 6.0);
  }
  state.leftRival.adTimer = 0;
  state.rightRival.adTimer = 0;
  if (state.leftRival.toutActive)
    state.leftRival.toutStun = Math.max(state.leftRival.toutStun, 3.0);
  if (state.rightRival.toutActive) {
    state.rightRival.toutStun = Math.max(state.rightRival.toutStun, 3.0);
  }

  const stats = computeShopStats(state);
  const festivalSpawns: readonly { kind: ShopperKind; x: number }[] = [
    { kind: 'vip', x: 24 },
    { kind: 'tourist', x: 296 },
    { kind: 'tourist', x: 52 },
  ];
  for (const spec of festivalSpawns) {
    if (state.shoppers.length < 28) {
      pushShopper(state, stats, rng, {
        initX: spec.x,
        forcedKind: spec.kind,
        forcePlayer: true,
        hooked: true,
      });
    }
  }

  state.ticker = { key: 'MATSURI FEVER!! 2X SPEED & TIPS!' };
  state.events.push({ kind: 'sfx', id: 'fever' });
  state.events.push({ kind: 'banner', key: 'MATSURI FEVER!!', tone: 'pink', jolt: 9 });
  return true;
}

export function tapStreet(
  state: GameState,
  x: number,
  y: number,
  rng: () => number,
): 'billiken' | 'shoo' | 'hook' | 'sizzle' | 'callout' | 'none' {
  if (state.phase !== 'night') return 'none';

  // 1) Golden Billiken curb rub
  if (
    state.signs.billiken >= 1 &&
    state.billikenCooldown <= 0 &&
    x >= 196 &&
    x <= 242 &&
    y >= 136 &&
    y <= 184
  ) {
    if (rubBilliken(state)) return 'billiken';
  }

  // 2) Shoo open rival's megaphone tout
  for (const rival of [state.leftRival, state.rightRival]) {
    if (!rival.open || !rival.toutActive || rival.toutStun > 0) continue;
    if (Math.hypot(x - rival.toutX, y - 168) <= 24) {
      const wasAd = rival.adTimer > 0;
      rival.toutStun = 3.0;
      rival.adTimer = Math.max(0, rival.adTimer - 2.5);
      state.cash += 80;
      state.nightRevenue += 80;
      state.hotspot = Math.min(100, state.hotspot + 5);
      state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);
      if (state.combo > 0) {
        state.comboTimer += 1.0;
      }
      addFever(state, 5);
      state.ticker = { key: 'SHOOED RIVAL TOUT! +¥80' };
      state.events.push({ kind: 'sfx', id: 'shoo' });
      state.events.push({ kind: 'popup', x: rival.toutX, y: 150, key: 'SHOO! +¥80', tone: 'gold' });
      if (wasAd) {
        state.events.push({ kind: 'banner', key: 'OUT-SHOUTED!', tone: 'gold', jolt: 4 });
      }
      return 'shoo';
    }
  }

  // 3) Hook / steal nearest strolling shopper not already headed to our stall
  let nearest: Shopper | null = null;
  let bestDist = 24;
  for (const s of state.shoppers) {
    if (s.stage !== 'stroll' || s.targetSide === 'player') continue;
    const dist = Math.hypot(x - s.x, y - (s.y - 13));
    if (dist <= bestDist) {
      bestDist = dist;
      nearest = s;
    }
  }
  if (nearest !== null) {
    const wasRival = nearest.targetSide === 'left' || nearest.targetSide === 'right';
    nearest.targetSide = 'player';
    nearest.targetX = 124 + ((nearest.id * 17) % 72);
    nearest.hooked = true;
    nearest.vx = Math.max(nearest.vx, 50 + rng() * 10);
    addFever(state, wasRival || nearest.kind === 'vip' ? 4 : 2);
    state.events.push({ kind: 'sfx', id: 'hook' });
    state.events.push({
      kind: 'popup',
      x: nearest.x,
      y: nearest.y - 26,
      key: wasRival ? 'STEAL!' : 'HOOKED!',
      tone: 'gold',
    });
    return 'hook';
  }

  // 4) Tap the central griddle/counter to speed-cook the queue
  if (x >= 96 && x <= 224 && y >= 118 && y <= 178) {
    if (sizzleGriddle(state, x)) return 'sizzle';
  }

  // 5) Fallback: shout callout across the street
  if (triggerCallout(state)) return 'callout';
  return 'none';
}

function chooseTarget(
  kind: ShopperKind,
  stats: ShopStats,
  state: GameState,
  rng: () => number,
): 'player' | 'left' | 'right' | 'pass' {
  let playerWeight = stats.playerPull;
  if (kind === 'tourist') {
    playerWeight *= 1 + stats.touristBonus + (state.dealTimers.lucky_stamp > 0 ? 0.35 : 0);
  } else if (kind === 'local') {
    playerWeight *= 1 + stats.localBonus;
  } else {
    playerWeight *= 1 + stats.touristBonus * 0.6 + stats.localBonus * 0.4 + stats.vipBonus;
  }
  // Value nudge on attraction
  if (stats.valueVibe === 'bargain') playerWeight *= 1.18;
  else if (stats.valueVibe === 'steep') playerWeight *= 0.85;
  else if (stats.valueVibe === 'ripoff') playerWeight *= 0.6;

  const leftWeight = stats.leftPull;
  const rightWeight = stats.rightPull;
  const passWeight = stats.walkWeight;
  const total = playerWeight + leftWeight + rightWeight + passWeight;
  if (total <= 0) return 'pass';

  let roll = rng() * total;
  if (roll < playerWeight) return 'player';
  roll -= playerWeight;
  if (roll < leftWeight) return 'left';
  roll -= leftWeight;
  if (roll < rightWeight) return 'right';
  return 'pass';
}

function pushShopper(
  state: GameState,
  stats: ShopStats,
  rng: () => number,
  opts?: { initX?: number; forcedKind?: ShopperKind; forcePlayer?: boolean; hooked?: boolean },
): void {
  const sc = nightScript(state.night);
  const fromLeft = opts?.initX !== undefined ? opts.initX < 160 : rng() < 0.5;
  const dir: 1 | -1 = fromLeft ? 1 : -1;
  const x = opts?.initX ?? (fromLeft ? -10 : 330);
  const y = 181 + rng() * 19;

  let kind: ShopperKind = 'local';
  if (opts?.forcedKind !== undefined) {
    kind = opts.forcedKind;
  } else {
    const vipChance = sc.vipChance + (state.hotspot >= 50 ? 0.08 : 0) + stats.vipBonus * 0.08;
    const touristRate = Math.min(
      0.84,
      sc.touristShare * (state.dealTimers.lucky_stamp > 0 ? 1.35 : 1),
    );
    const kindRoll = rng();
    if (kindRoll < vipChance) kind = 'vip';
    else if (kindRoll < vipChance + touristRate * (1 - vipChance)) kind = 'tourist';
  }

  const targetSide = opts?.forcePlayer === true ? 'player' : chooseTarget(kind, stats, state, rng);
  let targetX = dir > 0 ? 340 : -20;
  if (targetSide === 'player') {
    targetX = 124 + rng() * 72;
  } else if (targetSide === 'left') {
    targetX = 32 + rng() * 34;
  } else if (targetSide === 'right') {
    targetX = 252 + rng() * 34;
  }

  state.shoppers.push({
    id: state.nextShopperId,
    kind,
    x,
    y,
    vx: (opts?.hooked === true ? 52 : 40) + rng() * 14,
    dir,
    targetX,
    targetSide,
    stage: 'stroll',
    mood: 'neutral',
    waitTimer: 0,
    maxWait: (4.4 + rng() * 1.4) * state.level.patienceMult,
    eatTimer: 0,
    walkPhase: rng() * Math.PI * 2,
    hooked: opts?.hooked ?? false,
  });
  state.nextShopperId += 1;
}

function spawnShopper(state: GameState, stats: ShopStats, rng: () => number, initX?: number): void {
  pushShopper(state, stats, rng, initX !== undefined ? { initX } : undefined);
}

function seedInitialCrowd(state: GameState, rng: () => number): void {
  const stats = computeShopStats(state);
  spawnShopper(state, stats, rng, 56);
  spawnShopper(state, stats, rng, 258);
}

function maxWillingFor(kind: ShopperKind, stats: ShopStats, state: GameState): number {
  const base = kind === 'vip' ? 280 : kind === 'tourist' ? 140 : 60;
  const raw = stats.fairValue + base;
  return state.dealTimers.happy_hour > 0 ? raw + 80 : raw;
}

function dropCombo(state: GameState): void {
  if (state.combo >= 3) {
    state.events.push({ kind: 'sfx', id: 'combo_drop' });
  }
  state.combo = 0;
  state.comboTimer = 0;
}

function comboBannerFor(combo: number): { key: string; jolt: number } | null {
  if (combo === 3) return { key: 'SIZZLING! x{n}', jolt: 2 };
  if (combo === 5) return { key: 'HOT STREAK! x{n}', jolt: 4 };
  if (combo === 8) return { key: 'PACKED HOUSE! x{n}', jolt: 6 };
  if (combo === 12) return { key: 'OSAKA RUSH! x{n}', jolt: 7 };
  if (combo >= 16 && combo % 4 === 0) return { key: 'SIGNSEKAI!! x{n}', jolt: 9 };
  return null;
}

function serveCustomer(
  state: GameState,
  shopper: Shopper,
  stats: ShopStats,
  rng: () => number,
): void {
  const trapChance = stats.touristTrapActive
    ? Math.min(0.65, 0.25 + (stats.expectedTaste - stats.taste) * 0.2)
    : 0;
  const trapped = trapChance > 0 && rng() < trapChance;

  if (trapped) {
    dropCombo(state);
    state.cash += stats.effectivePrice + (state.drinkCombo ? 240 : 0) - stats.cogs;
    state.nightServed += 1;
    state.totalServed += 1;
    state.nightRevenue += stats.effectivePrice + (state.drinkCombo ? 240 : 0);
    state.nightCogs += stats.cogs;
    shopper.stage = 'eating';
    shopper.eatTimer = 0.85;
    shopper.mood = 'trap';
    state.hotspot = Math.max(0, state.hotspot - 8);
    state.ticker = { key: 'TOURIST TRAP! UPGRADE FOOD QUALITY!' };
    state.events.push({ kind: 'sfx', id: 'trap' });
    state.events.push({ kind: 'popup', x: shopper.x, y: 158, key: 'TRAP!', tone: 'bad' });
    return;
  }

  state.combo += 1;
  state.comboTimer = state.feverTimer > 0 ? Math.max(COMBO_WINDOW, 6.0) : COMBO_WINDOW;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  state.nightBestCombo = Math.max(state.nightBestCombo, state.combo);

  const comboTipMult = 1 + Math.min(1.0, (state.combo - 1) * 0.1);
  const comboSpend = state.drinkCombo ? 240 : 0;
  const baseTip =
    Math.round((state.hotspot / 100) * 90) +
    (shopper.kind === 'vip' ? 160 : shopper.kind === 'tourist' ? 45 : 20) +
    (state.dealTimers.lucky_stamp > 0 ? (state.signs.billiken >= 1 ? 180 : 120) : 0);
  const tips = Math.round(baseTip * stats.tipMultiplier * comboTipMult);

  const plateRev = stats.effectivePrice + comboSpend + tips;
  state.cash += plateRev - stats.cogs;
  state.nightServed += 1;
  state.totalServed += 1;
  state.nightRevenue += plateRev;
  state.nightCogs += stats.cogs;
  if (shopper.kind === 'vip') {
    state.nightVipServed += 1;
  }

  shopper.stage = 'eating';
  shopper.eatTimer = 0.85;

  const happyGain =
    (shopper.kind === 'vip' ? 12 : shopper.kind === 'tourist' ? 4 : 3) *
    (state.dealTimers.happy_hour > 0 ? 1.5 : 1) *
    (stats.valueVibe === 'bargain' ? 1.25 : 1);
  state.hotspot = Math.min(100, Math.round(state.hotspot + happyGain));
  state.peakHotspot = Math.max(state.peakHotspot, state.hotspot);

  addFever(state, (shopper.kind === 'vip' ? 6 : 2) + Math.min(2, Math.floor(state.combo / 4)));

  const milestone = comboBannerFor(state.combo);
  if (milestone !== null) {
    addFever(state, 3);
    state.events.push({
      kind: 'banner',
      key: milestone.key,
      vars: { n: state.combo },
      tone: 'gold',
      jolt: milestone.jolt,
    });
  }

  if (shopper.kind === 'vip') {
    shopper.mood = 'viral';
    state.viralTimer = state.foods.master_sauce ? 7.5 : 5.5;
    state.ticker = { key: 'VIP VIRAL RUSH!! +40 PULL!' };
    state.events.push({ kind: 'sfx', id: 'viral', combo: state.combo });
    state.events.push({ kind: 'cash', x: shopper.x, y: 154, amount: plateRev, viral: true });
    state.events.push({ kind: 'popup', x: shopper.x, y: 144, key: 'VIRAL!', tone: 'gold' });
    state.events.push({ kind: 'banner', key: 'VIP VIRAL RUSH!', tone: 'cyan', jolt: 5 });
  } else {
    shopper.mood = 'happy';
    state.events.push({ kind: 'sfx', id: 'cash', combo: state.combo });
    state.events.push({ kind: 'cash', x: shopper.x, y: 156, amount: plateRev, viral: false });
    if (stats.taste >= 4 && rng() < 0.45) {
      state.events.push({ kind: 'popup', x: shopper.x, y: 146, key: 'UMAI!', tone: 'good' });
    }
  }

  checkNightGoal(state, stats);
}

function stepRival(rival: RivalState, adInterval: number, state: GameState, dt: number): void {
  if (!rival.open) return;
  if (rival.toutStun > 0) {
    rival.toutStun = Math.max(0, rival.toutStun - dt);
  }
  if (rival.adTimer > 0) {
    rival.adTimer = Math.max(0, rival.adTimer - dt);
  }
  if (adInterval > 0) {
    if (rival.adTimer <= 0) {
      rival.adCooldown -= dt;
      if (rival.adCooldown <= 0) {
        rival.adCooldown = adInterval;
        if (state.dealTimers.counter_ad <= 0 && state.feverTimer <= 0) {
          rival.adTimer = 5.5;
          state.hotspot = Math.max(0, state.hotspot - (state.signs.nebuta >= 1 ? 2 : 5));
          state.ticker = {
            key: rival.side === 'left' ? 'DARUMA LAUNCHES FLYER AD!' : 'SHOWA BLASTS NEON BLITZ!',
          };
          state.events.push({ kind: 'sfx', id: 'rival_ad' });
        }
      }
    }
  }
  if (rival.toutActive && rival.toutStun <= 0) {
    const base = rival.side === 'left' ? 76 : 244;
    const sweep = Math.sin(state.animClock * 2.1 + (rival.side === 'left' ? 0 : 1.7)) * 18;
    rival.toutX = base + sweep;
  }
}

function settleNight(state: GameState, stats: ShopStats): void {
  state.cash -= stats.rent + stats.signUpkeep;
  const netProfit = state.nightRevenue - state.nightCogs - stats.rent - stats.signUpkeep;
  state.totalProfit += netProfit;
  const avgShare =
    state.shareSamplesCount > 0
      ? Math.round(state.shareSamplesSum / state.shareSamplesCount)
      : stats.sharePct;

  state.lastLedger = {
    night: state.night,
    served: state.nightServed,
    revenue: state.nightRevenue,
    cogs: state.nightCogs,
    rent: stats.rent,
    upkeep: stats.signUpkeep,
    netProfit,
    sharePct: avgShare,
    cashAfter: state.cash,
    goalBonus: state.nightGoalBonus,
    goalMet: state.nightGoalDone,
    maxCombo: state.nightBestCombo,
  };

  if (state.cash < 0) {
    state.phase = 'lost';
    state.events.push({ kind: 'sfx', id: 'game_over' });
  } else if (state.night >= TOTAL_NIGHTS) {
    state.phase = 'won';
    state.events.push({ kind: 'sfx', id: 'night_clear' });
  } else {
    state.phase = 'ledger';
    state.events.push({ kind: 'sfx', id: 'night_clear' });
  }
}

export function stepNight(state: GameState, dt: number, rng: () => number): void {
  state.animClock += dt;
  if (state.phase !== 'night') return;

  state.nightClock = Math.min(NIGHT_DURATION, state.nightClock + dt);
  if (state.calloutCooldown > 0) state.calloutCooldown = Math.max(0, state.calloutCooldown - dt);
  if (state.calloutPulse > 0) state.calloutPulse = Math.max(0, state.calloutPulse - dt);
  if (state.billikenCooldown > 0) {
    state.billikenCooldown = Math.max(0, state.billikenCooldown - dt);
  }
  if (state.billikenPulse > 0) state.billikenPulse = Math.max(0, state.billikenPulse - dt);
  if (state.viralTimer > 0) state.viralTimer = Math.max(0, state.viralTimer - dt);
  if (state.feverTimer > 0) state.feverTimer = Math.max(0, state.feverTimer - dt);
  if (state.sizzleCooldown > 0) state.sizzleCooldown = Math.max(0, state.sizzleCooldown - dt);

  if (state.combo > 0) {
    state.comboTimer -= dt;
    if (state.comboTimer <= 0) {
      dropCombo(state);
    }
  }

  for (const id of DEAL_IDS) {
    if (id === 'drink_combo') continue;
    if (state.dealTimers[id] > 0) {
      state.dealTimers[id] = Math.max(0, state.dealTimers[id] - dt);
    }
  }

  const sc = nightScript(state.night);
  stepRival(state.leftRival, sc.leftAdInterval, state, dt);
  stepRival(state.rightRival, sc.rightAdInterval, state, dt);

  const stats = computeShopStats(state);
  state.shareSamplesSum += stats.sharePct;
  state.shareSamplesCount += 1;
  checkNightGoal(state, stats);

  // Spawn pedestrians steadily based on night pace + hotspot buzz + lucky raffle + Matsuri Fever
  const spawnMult =
    (1 + (state.hotspot >= 60 ? 0.16 : 0) + (state.dealTimers.lucky_stamp > 0 ? 0.25 : 0)) *
    (state.feverTimer > 0 ? 1.55 : 1);
  state.spawnAccum += dt * sc.spawnRate * spawnMult;
  while (state.spawnAccum >= 1) {
    state.spawnAccum -= 1;
    if (state.shoppers.length < 24) {
      spawnShopper(state, stats, rng);
    }
  }

  // Update all shoppers
  let queueCount = 0;
  for (const s of state.shoppers) {
    if (s.stage === 'queue') queueCount += 1;
  }

  for (const s of state.shoppers) {
    s.walkPhase += dt * 9;
    if (s.stage === 'stroll') {
      const step = s.vx * dt;
      if (s.targetSide === 'pass') {
        s.x += s.dir * step;
      } else {
        const diff = s.targetX - s.x;
        if (Math.abs(diff) <= step + 1) {
          s.x = s.targetX;
          if (s.targetSide === 'player') {
            const maxWilling = maxWillingFor(s.kind, stats, state);
            if (stats.effectivePrice > maxWilling * (0.94 + rng() * 0.16)) {
              // Balk at steep/ripoff pricing
              s.stage = 'leave';
              s.mood = 'pricey';
              s.dir = rng() < 0.5 ? -1 : 1;
              state.hotspot = Math.max(0, state.hotspot - 2);
              dropCombo(state);
              state.events.push({
                kind: 'popup',
                x: s.x,
                y: 160,
                key: 'TOO PRICEY!',
                tone: 'warn',
              });
            } else if (queueCount >= stats.capacity + 2) {
              s.stage = 'leave';
              s.mood = 'impatient';
              s.dir = rng() < 0.5 ? -1 : 1;
              dropCombo(state);
            } else {
              s.stage = 'queue';
              s.waitTimer = 0;
              queueCount += 1;
            }
          } else {
            s.stage = 'rival';
            s.mood = 'lured';
            s.eatTimer = 0.75;
          }
        } else {
          s.dir = diff > 0 ? 1 : -1;
          s.x += s.dir * step;
        }
      }
    } else if (s.stage === 'queue') {
      s.waitTimer += dt;
      if (s.waitTimer >= s.maxWait) {
        s.stage = 'leave';
        s.mood = 'impatient';
        s.dir = rng() < 0.5 ? -1 : 1;
        state.hotspot = Math.max(0, state.hotspot - 3);
        dropCombo(state);
      }
    } else if (s.stage === 'eating' || s.stage === 'rival') {
      s.eatTimer -= dt;
      if (s.eatTimer <= 0) {
        s.stage = 'leave';
        s.dir = s.x < 160 ? -1 : 1;
      }
    } else {
      s.x += s.dir * (s.vx * 1.15) * dt;
    }
  }

  // Serve from front of queue at griddle cadence
  const queued = state.shoppers.filter((s) => s.stage === 'queue');
  if (queued.length > 0) {
    state.serveClock += dt;
    if (state.serveClock >= stats.serveTime) {
      state.serveClock -= stats.serveTime;
      const first = queued[0];
      if (first !== undefined) {
        serveCustomer(state, first, stats, rng);
      }
    }
  } else {
    state.serveClock = Math.min(state.serveClock + dt * 0.5, stats.serveTime * 0.8);
  }

  // Prune shoppers that walked off-screen
  state.shoppers = state.shoppers.filter((s) => !(s.stage === 'leave' && (s.x < -28 || s.x > 348)));

  if (state.nightClock >= NIGHT_DURATION) {
    settleNight(state, stats);
  }
}

export function advanceNight(state: GameState, rng: () => number): boolean {
  if (state.phase !== 'ledger') return false;
  if (state.night >= TOTAL_NIGHTS) return false;
  state.night += 1;
  state.nightClock = 0;
  state.nightServed = 0;
  state.nightRevenue = 0;
  state.nightCogs = 0;
  state.nightVipServed = 0;
  state.nightBestCombo = 0;
  state.nightGoalDone = false;
  state.nightGoalBonus = 0;
  state.combo = 0;
  state.comboTimer = 0;
  state.feverTimer = 0;
  state.sizzleCooldown = 0;
  state.shareSamplesSum = 0;
  state.shareSamplesCount = 0;
  state.serveClock = 0;
  state.viralTimer = 0;
  state.calloutCooldown = 0;
  state.calloutPulse = 0;
  state.billikenCooldown = 0;
  state.billikenPulse = 0;
  state.dealTimers = {
    samples: 0,
    happy_hour: 0,
    lucky_stamp: 0,
    counter_ad: 0,
  };
  const rivals = makeRivalsForNight(state.night);
  state.leftRival = rivals.left;
  state.rightRival = rivals.right;
  state.shoppers = [];
  state.spawnAccum = 0.4;
  state.phase = 'night';
  const sc = nightScript(state.night);
  state.ticker = { key: sc.hint };
  seedInitialCrowd(state, rng);
  return true;
}

export function baseScoreOf(state: GameState): number {
  const winBonus = state.phase === 'won' ? 5000 : 0;
  const raw =
    Math.max(0, state.totalProfit) * 0.1 +
    Math.max(0, state.cash) * 0.05 +
    state.peakHotspot * 30 +
    state.totalServed * 35 +
    state.bestCombo * 120 +
    state.nightGoalsCleared * 500 +
    state.feverCount * 450 +
    winBonus;
  return Math.max(0, Math.round(raw));
}

export function finalScore(state: GameState): number {
  const scaled = Math.round(baseScoreOf(state) * state.level.m);
  return Math.max(0, Math.min(200_000, scaled));
}

export function rankFor(state: GameState): string {
  if (state.phase !== 'won') return 'OUT-SHOUTED';
  const score = finalScore(state);
  if (score >= 130_000) return 'OSAKA SIGN EMPEROR';
  if (score >= 80_000) return 'SHINSEKAI HITMAKER';
  if (score >= 42_000) return 'NEON STALL KEEPER';
  return 'ALLEY SURVIVOR';
}
