/**
 * Basic heuristic AI for Pine & Co! bot contestants (`Rookie Min`, `Bartender Patt`, `Master Joe`).
 *
 * The AI evaluates the current bar state (its own buzz/drink meter, the once-per-in-game-hour
 * split-flap board availability, customer spend tier `$`/`$$`/`$$$`, and remaining reservation
 * urgency) and picks the highest-utility action + target position on the P-shaped bar floor.
 */

export type BotDifficulty = 'easy' | 'normal' | 'pro';

export type BotActionKind = 'water' | 'board' | 'drink' | 'food' | 'game' | 'shot' | 'idle';

export interface BotSeatView {
  idx: number;
  isVip: boolean;
  spendTier: 1 | 2 | 3;
  remainingRatio: number; // 0 (leaving now) .. 1 (just seated)
  needsDrink: boolean;
  needsFood: boolean;
  needsGame: boolean;
  wantsBoardHonor: boolean;
  gameConvinced: boolean;
  drinkPriceKrw: number;
  foodPriceKrw: number;
}

export interface BotStateView {
  difficulty: BotDifficulty;
  buzz: number; // 0..100
  boardUpdatedThisHour: boolean;
  seats: BotSeatView[];
}

export interface BotDecision {
  action: BotActionKind;
  seatIdx: number | null;
  targetX: number;
  targetY: number;
  utility: number;
}

const SEAT_COORDS: readonly { x: number; y: number }[] = [
  { x: 22, y: 54 },
  { x: 50, y: 54 },
  { x: 78, y: 54 },
];

const STATION_COORDS = {
  drink: { x: 18, y: 26 },
  water: { x: 36, y: 26 },
  board: { x: 56, y: 26 },
  food: { x: 80, y: 26 },
  gacha: { x: 14, y: 47 },
} as const;

const DIFFICULTY_WEIGHTS: Record<
  BotDifficulty,
  { soberThreshold: number; spendBias: number; gameShotThreshold: number; speedMult: number }
> = {
  easy: { soberThreshold: 60, spendBias: 0.7, gameShotThreshold: 40, speedMult: 0.72 },
  normal: { soberThreshold: 72, spendBias: 1.0, gameShotThreshold: 55, speedMult: 1.0 },
  pro: { soberThreshold: 80, spendBias: 1.35, gameShotThreshold: 60, speedMult: 1.28 },
};

export function botSpeedMultiplier(difficulty: BotDifficulty): number {
  return DIFFICULTY_WEIGHTS[difficulty].speedMult;
}

/**
 * Picks the next best action for the rival bartender bot using a utility heuristic.
 */
export function chooseBotAction(view: BotStateView): BotDecision {
  const w = DIFFICULTY_WEIGHTS[view.difficulty];

  // 1. Always sober up before getting over-served / wobbly.
  if (view.buzz >= w.soberThreshold) {
    return {
      action: 'water',
      seatIdx: null,
      targetX: STATION_COORDS.water.x,
      targetY: STATION_COORDS.water.y,
      utility: 1000,
    };
  }

  let best: BotDecision = {
    action: 'idle',
    seatIdx: null,
    targetX: 66,
    targetY: 42,
    utility: 0,
  };

  const consider = (candidate: BotDecision): void => {
    if (candidate.utility > best.utility) best = candidate;
  };

  for (const seat of view.seats) {
    const pos = SEAT_COORDS[seat.idx] ?? { x: 50, y: 54 };
    const urgency = 1 + (1 - Math.max(0, Math.min(1, seat.remainingRatio))) * 0.9;
    const vipMult = seat.isVip ? 1.45 : 1.0;
    const spendMult = 1 + (seat.spendTier - 1) * 0.35 * w.spendBias;

    // 2. Honoring a guest on the split-flap board is rare (once per game hour) and high value.
    if (seat.wantsBoardHonor && !view.boardUpdatedThisHour) {
      consider({
        action: 'board',
        seatIdx: seat.idx,
        targetX: STATION_COORDS.board.x,
        targetY: STATION_COORDS.board.y,
        utility: 460 * vipMult * urgency,
      });
    }

    // 3. Drink orders scale directly with spend tier and price (₩).
    if (seat.needsDrink) {
      const base = (seat.drinkPriceKrw / 1000) * 10;
      consider({
        action: 'drink',
        seatIdx: seat.idx,
        targetX: STATION_COORDS.drink.x,
        targetY: STATION_COORDS.drink.y,
        utility: base * spendMult * vipMult * urgency,
      });
    }

    // 4. Food orders bring profit + compliments.
    if (seat.needsFood) {
      const base = (seat.foodPriceKrw / 1000) * 8 + 90;
      consider({
        action: 'food',
        seatIdx: seat.idx,
        targetX: STATION_COORDS.food.x,
        targetY: STATION_COORDS.food.y,
        utility: base * spendMult * vipMult * urgency,
      });
    }

    // 5. Game requests: if guest isn't convinced yet and bot isn't too buzzed, take a shot!
    if (seat.needsGame) {
      if (seat.gameConvinced) {
        consider({
          action: 'game',
          seatIdx: seat.idx,
          targetX: STATION_COORDS.gacha.x,
          targetY: STATION_COORDS.gacha.y,
          utility: 260 * spendMult * vipMult * urgency,
        });
      } else if (view.buzz <= w.gameShotThreshold) {
        consider({
          action: 'shot',
          seatIdx: seat.idx,
          targetX: pos.x,
          targetY: pos.y,
          utility: 230 * spendMult * vipMult,
        });
      }
    }
  }

  return best;
}
