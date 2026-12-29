/** Unit tests for the Pine & Co! heuristic bot AI (src/games/pineandco/bot-ai.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { chooseBotAction, type BotSeatView } from '../../src/games/pineandco/bot-ai';

function seat(overrides: Partial<BotSeatView> & { idx: number }): BotSeatView {
  return {
    isVip: false,
    spendTier: 1,
    remainingRatio: 0.7,
    needsDrink: false,
    needsFood: false,
    needsGame: false,
    wantsBoardHonor: false,
    gameConvinced: false,
    drinkPriceKrw: 26_000,
    foodPriceKrw: 20_000,
    ...overrides,
  };
}

void test('bot prioritizes water to sober up when buzz reaches threshold', () => {
  const decision = chooseBotAction({
    difficulty: 'normal',
    buzz: 78,
    boardUpdatedThisHour: false,
    seats: [seat({ idx: 0, isVip: true, wantsBoardHonor: true, needsDrink: true })],
  });
  assert.equal(decision.action, 'water');
});

void test('bot honors split-flap board request only when not yet used this hour', () => {
  const ready = chooseBotAction({
    difficulty: 'normal',
    buzz: 10,
    boardUpdatedThisHour: false,
    seats: [seat({ idx: 1, isVip: true, wantsBoardHonor: true, needsDrink: true })],
  });
  assert.equal(ready.action, 'board');

  const alreadyUsed = chooseBotAction({
    difficulty: 'normal',
    buzz: 10,
    boardUpdatedThisHour: true,
    seats: [seat({ idx: 1, isVip: true, wantsBoardHonor: true, needsDrink: true })],
  });
  assert.equal(alreadyUsed.action, 'drink');
});

void test('bot prioritizes bigger spenders ($$$ VIP) over casual ($) patrons', () => {
  const decision = chooseBotAction({
    difficulty: 'pro',
    buzz: 20,
    boardUpdatedThisHour: true,
    seats: [
      seat({ idx: 0, spendTier: 1, needsDrink: true, drinkPriceKrw: 25_000 }),
      seat({ idx: 2, spendTier: 3, isVip: true, needsDrink: true, drinkPriceKrw: 120_000 }),
    ],
  });
  assert.equal(decision.action, 'drink');
  assert.equal(decision.seatIdx, 2);
});
