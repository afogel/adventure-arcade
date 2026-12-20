/** Signsekai!'s catalog, signage/food/pricing/rival economy, balance curves, and i18n parity. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEAL_IDS,
  DEALS,
  FEVER_FULL,
  FOOD_IDS,
  FOODS,
  LEVELS,
  NIGHT_DURATION,
  NIGHT_SCRIPTS,
  PRICE_TIERS,
  SIGN_IDS,
  SIGNS,
  TOTAL_NIGHTS,
} from '../../src/games/signsekai/catalog';
import { DICTS } from '../../src/games/signsekai/i18n';
import {
  adjustPrice,
  advanceNight,
  buyFood,
  buySign,
  computeShopStats,
  createGame,
  finalScore,
  type GameState,
  hasChoice,
  nightGoalProgress,
  rankFor,
  rubBilliken,
  signNextCost,
  sizzleGriddle,
  stepNight,
  tapStreet,
  triggerCallout,
  triggerDeal,
  triggerFever,
} from '../../src/games/signsekai/rules';
import { epilogueFor, twistForNight } from '../../src/games/signsekai/story';

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{[a-z]+\}/gu)].map((m) => m[0]).sort();
}

function simulateBalanced(levelIndex: number, seed: number): GameState {
  const rng = seeded(seed);
  const state = createGame(levelIndex, rng);
  const dt = 0.1;

  for (let n = 1; n <= TOTAL_NIGHTS; n += 1) {
    while (state.phase === 'night') {
      const stats = computeShopStats(state);
      const reserve = stats.fixedCost + 120;

      // Prioritize early food taste so shoppers pay full price and signs never trigger Tourist Trap
      if (stats.touristTrapActive || (stats.taste < 3 && state.cash >= 550 + reserve)) {
        for (const fid of FOOD_IDS) {
          if (!state.foods[fid] && state.cash - FOODS[fid].cost >= reserve) {
            buyFood(state, fid);
            break;
          }
        }
      }

      // Buy & upgrade signs while keeping rent + new sign upkeep reserve
      if (!computeShopStats(state).touristTrapActive) {
        for (const sid of SIGN_IDS) {
          const cost = signNextCost(state, sid);
          const lv = state.signs[sid];
          const extraUpkeep =
            lv === 0 ? SIGNS[sid].upkeepLv1 : SIGNS[sid].upkeepLv2 - SIGNS[sid].upkeepLv1;
          if (cost !== null && state.cash - cost >= reserve + extraUpkeep) {
            if (buySign(state, sid)) break;
          }
        }
      }

      // Buy remaining food upgrades & beer combo when comfortably above reserve
      for (const fid of FOOD_IDS) {
        if (!state.foods[fid] && state.cash - FOODS[fid].cost >= reserve + 250) {
          buyFood(state, fid);
          break;
        }
      }
      if (!state.drinkCombo && state.cash - DEALS.drink_combo.cost >= reserve + 350) {
        triggerDeal(state, 'drink_combo');
      }

      // Counter rival attack ads aggressively
      const underAttack =
        (state.leftRival.adTimer > 0 || state.rightRival.adTimer > 0) &&
        state.dealTimers.counter_ad <= 0;
      if (underAttack && state.cash - DEALS.counter_ad.cost >= reserve) {
        triggerDeal(state, 'counter_ad');
      }

      // Run Lucky Raffle when festival/tourists are surging
      if (
        state.night >= 4 &&
        state.dealTimers.lucky_stamp <= 0 &&
        state.cash - DEALS.lucky_stamp.cost >= reserve + 450
      ) {
        triggerDeal(state, 'lucky_stamp');
      }

      // Adjust price upward when fairValue supports it, or drop if steep
      const afterBuy = computeShopStats(state);
      if (afterBuy.valueVibe === 'bargain' && state.priceIndex < PRICE_TIERS.length - 1) {
        adjustPrice(state, 1);
      } else if (afterBuy.valueVibe === 'ripoff' && state.priceIndex > 0) {
        adjustPrice(state, -1);
      }

      if (state.fever >= FEVER_FULL) triggerFever(state, rng);
      if (state.calloutCooldown <= 0) triggerCallout(state);
      if (state.signs.billiken >= 1 && state.billikenCooldown <= 0) rubBilliken(state);
      sizzleGriddle(state);

      stepNight(state, dt, rng);
    }

    if (state.phase === 'ledger') {
      advanceNight(state, rng);
    } else {
      break;
    }
  }
  return state;
}

function simulatePassive(levelIndex: number, seed: number): GameState {
  const rng = seeded(seed);
  const state = createGame(levelIndex, rng);
  const dt = 0.1;
  for (let n = 1; n <= TOTAL_NIGHTS; n += 1) {
    while (state.phase === 'night') {
      stepNight(state, dt, rng);
    }
    if (state.phase === 'ledger') {
      advanceNight(state, rng);
    } else {
      break;
    }
  }
  return state;
}

function simulateSignSpam(levelIndex: number, seed: number): GameState {
  const rng = seeded(seed);
  const state = createGame(levelIndex, rng);
  const dt = 0.1;
  for (let n = 1; n <= TOTAL_NIGHTS; n += 1) {
    while (state.phase === 'night') {
      const stats = computeShopStats(state);
      const reserve = stats.fixedCost + 120;
      for (const sid of SIGN_IDS) {
        const cost = signNextCost(state, sid);
        if (cost !== null && state.cash - cost >= reserve && buySign(state, sid)) break;
      }
      stepNight(state, dt, rng);
    }
    if (state.phase === 'ledger') {
      advanceNight(state, rng);
    } else {
      break;
    }
  }
  return state;
}

await test('catalog tables cover 8 nights, 6 signs, 6 foods, 5 deals, and 3 levels', () => {
  assert.equal(LEVELS.length, 3);
  assert.equal(SIGN_IDS.length, 6);
  assert.equal(FOOD_IDS.length, 6);
  assert.equal(DEAL_IDS.length, 5);
  assert.equal(NIGHT_SCRIPTS.length, TOTAL_NIGHTS);
  for (const id of SIGN_IDS) {
    const def = SIGNS[id];
    assert.ok(def.attnLv2 > def.attnLv1);
    assert.ok(def.upkeepLv2 > def.upkeepLv1);
  }
  for (const id of FOOD_IDS) {
    assert.ok(FOODS[id].cost > 0);
  }
  for (const id of DEAL_IDS) {
    assert.ok(DEALS[id].cost > 0);
  }
});

await test('buying and upgrading signs increases attention, upkeep, and unlocks synergies', () => {
  const state = createGame(1, seeded(11));
  state.cash = 10_000;
  assert.equal(buySign(state, 'lanterns'), true);
  assert.equal(state.signs.lanterns, 1);
  assert.equal(buySign(state, 'tako_king'), true);
  const stats = computeShopStats(state);
  assert.ok(stats.synergies.includes('NEON CORNER'));
  assert.equal(stats.signAttention, SIGNS.lanterns.attnLv1 + SIGNS.tako_king.attnLv1 + 10);
  assert.equal(buySign(state, 'lanterns'), true);
  assert.equal(state.signs.lanterns, 2);
  // Cannot upgrade past LV2
  assert.equal(buySign(state, 'lanterns'), false);
});

await test('sign spam without food triggers Tourist Trap and food upgrades clear it', () => {
  const state = createGame(1, seeded(22));
  state.cash = 10_000;
  assert.equal(computeShopStats(state).touristTrapActive, false);
  buySign(state, 'octopus');
  const trapped = computeShopStats(state);
  assert.equal(trapped.touristTrapActive, true);
  buyFood(state, 'fresh_tako');
  const balanced = computeShopStats(state);
  assert.equal(balanced.touristTrapActive, false);
  assert.ok(balanced.taste > trapped.taste);
  assert.ok(balanced.fairValue > trapped.fairValue);
});

await test('deals activate, drink combo persists, and counter_ad neutralizes rival blitz', () => {
  const state = createGame(1, seeded(33));
  state.cash = 5000;
  state.leftRival.open = true;
  state.leftRival.adTimer = 5;
  assert.equal(triggerDeal(state, 'counter_ad'), true);
  assert.equal(state.leftRival.adTimer, 0);
  assert.ok(state.dealTimers.counter_ad > 0);

  assert.equal(triggerDeal(state, 'drink_combo'), true);
  assert.equal(state.drinkCombo, true);
  assert.equal(triggerDeal(state, 'drink_combo'), false);
  const stats = computeShopStats(state);
  assert.equal(stats.plateMargin, stats.effectivePrice + 240 - stats.cogs);
});

await test('callout and Billiken foot rub respect cooldowns and advanceNight resets timed deals', () => {
  const state = createGame(1, seeded(44));
  state.cash = 10_000;
  assert.equal(rubBilliken(state), false);
  buySign(state, 'billiken');
  const cashBefore = state.cash;
  assert.equal(rubBilliken(state), true);
  assert.equal(state.cash, cashBefore + 60);
  assert.equal(rubBilliken(state), false);

  assert.equal(triggerCallout(state), true);
  assert.equal(triggerCallout(state), false);
  assert.equal(adjustPrice(state, 1), true);
  assert.equal(adjustPrice(state, -1), true);

  // Advance through night 1 to ledger, then open night 2
  const rng = seeded(45);
  for (let i = 0; i < NIGHT_DURATION * 10 + 5; i += 1) {
    if (state.phase === 'night') stepNight(state, 0.1, rng);
  }
  assert.equal(state.phase, 'ledger');
  assert.equal(advanceNight(state, rng), true);
  assert.equal(state.night, 2);
  assert.equal(state.leftRival.open, true);
});

await test('combos scale tips, emit milestone banners, and reset on tourist trap or timeout', () => {
  const rng = seeded(101);
  const state = createGame(1, rng);
  state.cash = 10_000;
  buyFood(state, 'fresh_tako');
  buyFood(state, 'griddle_pro');
  state.shoppers = [];
  for (let i = 0; i < 3; i += 1) {
    state.shoppers.push({
      id: 90 + i,
      kind: 'tourist',
      x: 150 + i * 10,
      y: 185,
      vx: 42,
      dir: 1,
      targetX: 150,
      targetSide: 'player',
      stage: 'queue',
      mood: 'neutral',
      waitTimer: 0,
      maxWait: 10,
      eatTimer: 0,
      walkPhase: 0,
      hooked: false,
    });
  }

  for (let step = 0; step < 50 && state.combo < 3; step += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.combo, 3);
  assert.equal(state.bestCombo, 3);
  assert.ok(
    state.events.some((ev) => ev.kind === 'banner' && ev.key === 'SIZZLING! x{n}'),
    'should emit SIZZLING! x{n} banner at combo 3',
  );

  // Letting combo timer expire resets active combo cleanly
  for (let step = 0; step < 55; step += 1) {
    state.shoppers = [];
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.combo, 0);
  assert.ok(
    state.events.some((ev) => ev.kind === 'sfx' && ev.id === 'combo_drop'),
    'should emit combo_drop SFX when losing >=3 combo',
  );
});

await test('tapStreet handles Billiken rub, tout shoo, shopper steal, griddle sizzle, and callout', () => {
  const rng = seeded(202);
  const state = createGame(1, rng);
  state.cash = 10_000;
  buySign(state, 'billiken');
  state.leftRival.open = true;
  state.leftRival.toutActive = true;
  state.leftRival.toutX = 74;
  state.leftRival.adTimer = 4;

  // 1) Billiken rub
  const beforeBilliken = state.cash;
  assert.equal(tapStreet(state, 215, 160, rng), 'billiken');
  assert.equal(state.cash, beforeBilliken + 60);

  // 2) Rival tout shoo
  const beforeShoo = state.cash;
  assert.equal(tapStreet(state, 74, 168, rng), 'shoo');
  assert.equal(state.cash, beforeShoo + 80);
  assert.equal(state.leftRival.toutStun, 3.0);
  assert.ok(state.leftRival.adTimer < 4);

  // 3) Steal rival-bound strolling shopper
  state.shoppers = [
    {
      id: 500,
      kind: 'tourist',
      x: 138,
      y: 190,
      vx: 40,
      dir: -1,
      targetX: 48,
      targetSide: 'left',
      stage: 'stroll',
      mood: 'neutral',
      waitTimer: 0,
      maxWait: 5,
      eatTimer: 0,
      walkPhase: 0,
      hooked: false,
    },
  ];
  assert.equal(tapStreet(state, 138, 177, rng), 'hook');
  assert.equal(state.shoppers[0]?.targetSide, 'player');
  assert.equal(state.shoppers[0].hooked, true);

  // 4) Griddle sizzle speeds queued serving
  state.shoppers.push({
    id: 501,
    kind: 'local',
    x: 160,
    y: 185,
    vx: 40,
    dir: 1,
    targetX: 160,
    targetSide: 'player',
    stage: 'queue',
    mood: 'neutral',
    waitTimer: 0,
    maxWait: 8,
    eatTimer: 0,
    walkPhase: 0,
    hooked: false,
  });
  const serveBefore = state.serveClock;
  assert.equal(tapStreet(state, 160, 148, rng), 'sizzle');
  assert.ok(state.serveClock > serveBefore);

  // 5) Fallback callout on empty curb
  assert.equal(tapStreet(state, 20, 40, rng), 'callout');
});

await test('triggerFever launches Matsuri Fever, persists gauge across nights, and awards goal bonuses', () => {
  const rng = seeded(303);
  const state = createGame(1, rng);
  state.cash = 10_000;
  buyFood(state, 'fresh_tako');
  buyFood(state, 'griddle_pro');

  state.leftRival.open = true;
  state.leftRival.adTimer = 4;
  state.leftRival.toutActive = true;
  state.fever = FEVER_FULL;
  const pullBefore = computeShopStats(state).playerPull;
  const speedBefore = computeShopStats(state).serveTime;

  assert.equal(triggerFever(state, rng), true);
  assert.equal(state.fever, 0);
  assert.ok(state.feverTimer > 0);
  assert.equal(state.feverCount, 1);
  assert.equal(state.leftRival.adTimer, 0);
  assert.equal(state.leftRival.toutStun, 3.0);
  const statsDuring = computeShopStats(state);
  assert.ok(statsDuring.playerPull > pullBefore);
  assert.ok(statsDuring.serveTime < speedBefore);

  // Complete Night 1 serve goal (6 serves -> +¥350 bonus)
  for (let i = 0; i < 7; i += 1) {
    state.shoppers.push({
      id: 700 + i,
      kind: 'tourist',
      x: 155,
      y: 185,
      vx: 45,
      dir: 1,
      targetX: 155,
      targetSide: 'player',
      stage: 'queue',
      mood: 'neutral',
      waitTimer: 0,
      maxWait: 10,
      eatTimer: 0,
      walkPhase: 0,
      hooked: true,
    });
  }
  while (state.phase === 'night') {
    stepNight(state, 0.1, rng);
  }
  const settledStats = computeShopStats(state);
  assert.equal(nightGoalProgress(state, settledStats).done, true);
  assert.equal(state.nightGoalDone, true);
  assert.equal(state.nightGoalBonus, 350);
  assert.equal(state.lastLedger?.goalMet, true);
  assert.equal(state.lastLedger.goalBonus, 350);

  // Verify Fever charge persists across advanceNight while feverTimer/goal reset
  state.fever = 42;
  assert.equal(advanceNight(state, rng), true);
  assert.equal(state.fever, 42);
  assert.equal(state.feverTimer, 0);
  assert.equal(state.nightGoalDone, false);
});

await test('balanced strategy outperforms passive and sign-spam runs across all difficulty levels', () => {
  const balScores: number[] = [];
  for (const levelIdx of [0, 1, 2]) {
    const bal = simulateBalanced(levelIdx, 700 + levelIdx);
    const pas = simulatePassive(levelIdx, 700 + levelIdx);
    const spam = simulateSignSpam(levelIdx, 700 + levelIdx);

    assert.equal(bal.phase, 'won', `level ${String(levelIdx)} balanced should win`);
    assert.ok(bal.totalProfit > 0, `level ${String(levelIdx)} balanced profit positive`);
    const balScore = finalScore(bal);
    const pasScore = finalScore(pas);
    const spamScore = finalScore(spam);
    balScores.push(balScore);
    assert.ok(balScore > 0 && balScore < 200_000, `score=${String(balScore)}`);
    assert.ok(
      pas.phase === 'lost' || pasScore < balScore * 0.35,
      `level ${String(levelIdx)}: passive (${String(pasScore)}, ${pas.phase}) should lose or <0.35x balanced (${String(balScore)})`,
    );
    assert.ok(
      balScore > spamScore * 1.5,
      `level ${String(levelIdx)}: balanced (${String(balScore)}) should crush sign-spam (${String(spamScore)})`,
    );
    assert.ok(rankFor(bal).length > 0);
  }
  assert.ok(
    (balScores[0] ?? 0) < (balScores[2] ?? 0),
    `difficulty scaling: lvl0 (${String(balScores[0])}) < lvl2 (${String(balScores[2])})`,
  );
});

function finishNight(state: GameState, rng: () => number): void {
  while (state.phase === 'night') stepNight(state, 0.1, rng);
}

await test('mid-night twists trigger at 9.5s and branching dilemmas reshape Nights 3-8', () => {
  const rng = seeded(808);
  const state = createGame(1, rng);
  state.cash = 20_000;
  buyFood(state, 'fresh_tako');
  buyFood(state, 'kushikatsu');

  // Night 1: tour_bus twist spawns crowd at 9.5s
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'tour_bus');
  assert.ok(state.events.some((e) => e.kind === 'sfx' && e.id === 'twist'));
  finishNight(state, rng);
  assert.equal(state.phase, 'ledger');

  // Night 2: downpour twist boosts tip multiplier
  assert.equal(advanceNight(state, rng), true);
  assert.equal(state.night, 2);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'downpour');
  finishNight(state, rng);

  // Dilemma #1: bribe_kenji -> kenji_flips on N3 & Daruma rage on N4
  assert.equal(advanceNight(state, rng, 'bribe_kenji'), true);
  assert.equal(hasChoice(state, 'bribe_kenji'), true);
  assert.equal(twistForNight(3, state.storyChoices), 'kenji_flips');
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'kenji_flips');
  assert.equal(state.leftRival.toutStun, 5.5);
  finishNight(state, rng);

  // Night 4: secret_critic twist & Daruma rage; serve VIP for +¥600 CRITIC AWARD
  assert.equal(advanceNight(state, rng), true);
  assert.equal(state.leftRival.adCooldown, 3.5);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'secret_critic');
  assert.equal(state.criticPending, true);
  state.shoppers = [
    {
      id: 999,
      kind: 'vip',
      x: 155,
      y: 185,
      vx: 45,
      dir: 1,
      targetX: 155,
      targetSide: 'player',
      stage: 'queue',
      mood: 'neutral',
      waitTimer: 0,
      maxWait: 10,
      eatTimer: 0,
      walkPhase: 0,
      hooked: true,
    },
  ];
  state.serveClock = 10;
  stepNight(state, 0.1, rng);
  assert.equal(state.criticPending, false);
  assert.ok(state.events.some((e) => e.kind === 'banner' && e.key === 'CRITIC AWARD! +¥600'));
  finishNight(state, rng);

  // Dilemma #2: showa_deal -> +¥900 now, showa_backstab on N5, counter_ad exposes her (+¥700)
  const preDealCash = state.cash;
  assert.equal(advanceNight(state, rng, 'showa_deal'), true);
  assert.equal(state.cash, preDealCash + 900);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'showa_backstab');
  assert.equal(state.backstabActive, true);
  const preExposeCash = state.cash;
  assert.equal(triggerDeal(state, 'counter_ad'), true);
  assert.equal(state.backstabActive, false);
  assert.equal(state.cash, preExposeCash - DEALS.counter_ad.cost + 700);
  assert.ok(state.events.some((e) => e.kind === 'banner' && e.key === 'SHOWA EXPOSED! +¥700'));
  finishNight(state, rng);

  // Night 6: neon_overdrive
  assert.equal(advanceNight(state, rng), true);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'neon_overdrive');
  finishNight(state, rng);

  // Dilemma #3: daruma_pact -> darumaAllied on N7 & daruma_ally twist
  assert.equal(advanceNight(state, rng, 'daruma_pact'), true);
  assert.equal(state.darumaAllied, true);
  assert.equal(state.leftRival.toutActive, false);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'daruma_ally');
  finishNight(state, rng);

  // Night 8: live_tv finale twist
  assert.equal(advanceNight(state, rng), true);
  assert.equal(state.darumaAllied, false);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) {
    stepNight(state, 0.1, rng);
  }
  assert.equal(state.activeTwist, 'live_tv');

  // Epilogue variants match branching paths
  assert.equal(
    epilogueFor(['bribe_kenji', 'showa_deal'], true),
    'EPILOGUE: DOTONBORI HUSTLERS—OUTSCHEMED SHOWA!',
  );
  assert.equal(
    epilogueFor(['warn_daruma', 'stay_indie', 'solo_king'], true),
    'EPILOGUE: LONE DRAGONS—OUT-SHOUTED BOTH RIVALS!',
  );
  assert.equal(
    epilogueFor(['warn_daruma', 'stay_indie', 'daruma_pact'], true),
    'EPILOGUE: SHINSEKAI FOLK HEROES & DARUMA ALLIES!',
  );
  assert.equal(epilogueFor(['showa_deal'], false), 'EPILOGUE: SHOWA BOUGHT YOUR LEASE—REMATCH?');
});

await test('alternate dilemma path triggers blackout, locals_rally, and cartel_blitz bonus', () => {
  const rng = seeded(909);
  const state = createGame(1, rng);
  state.cash = 25_000;
  buyFood(state, 'fresh_tako');
  buyFood(state, 'kushikatsu');
  state.night = 2;
  state.phase = 'ledger';
  assert.equal(advanceNight(state, rng, 'warn_daruma'), true);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) stepNight(state, 0.1, rng);
  assert.equal(state.activeTwist, 'blackout');

  state.night = 4;
  state.phase = 'ledger';
  assert.equal(advanceNight(state, rng, 'stay_indie'), true);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) stepNight(state, 0.1, rng);
  assert.equal(state.activeTwist, 'locals_rally');

  state.night = 6;
  state.phase = 'ledger';
  assert.equal(advanceNight(state, rng, 'solo_king'), true);
  assert.equal(state.darumaAllied, false);
  for (let i = 0; i < 100 && !state.twistTriggered; i += 1) stepNight(state, 0.1, rng);
  assert.equal(state.activeTwist, 'cartel_blitz');
  assert.equal(state.cartelActive, true);
  const before = state.cash;
  assert.equal(triggerDeal(state, 'counter_ad'), true);
  assert.equal(state.cartelActive, false);
  assert.equal(state.cash, before - DEALS.counter_ad.cost + 900);
});

await test('i18n dictionaries stay aligned with matching non-empty keys and placeholders', () => {
  const jaKeys = Object.keys(DICTS.ja).sort();
  const koKeys = Object.keys(DICTS.ko).sort();
  const heKeys = Object.keys(DICTS.he).sort();
  assert.deepEqual(koKeys, jaKeys, 'ko keys match ja keys');
  assert.deepEqual(heKeys, jaKeys, 'he keys match ja keys');
  for (const key of jaKeys) {
    const expected = placeholdersOf(key);
    for (const [lang, dict] of Object.entries(DICTS)) {
      const val = (dict as Record<string, string>)[key] ?? '';
      assert.ok(val.trim().length > 0, `${lang} missing translation for "${key}"`);
      assert.deepEqual(
        placeholdersOf(val),
        expected,
        `${lang} placeholder mismatch for "${key}": "${val}"`,
      );
    }
  }
});
