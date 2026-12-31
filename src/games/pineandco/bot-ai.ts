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
  needsBriefing?: boolean;
  spendTier: 1 | 2 | 3;
  remainingRatio: number; // 0 (leaving now) .. 1 (just seated)
  needsDrink: boolean;
  needsFood: boolean;
  needsGame: boolean;
  wantsBoardHonor: boolean;
  gameConvinced: boolean;
  drinkPriceKrw: number;
  foodPriceKrw: number;
  x?: number;
  y?: number;
}

export interface BotStateView {
  difficulty: BotDifficulty;
  buzz: number; // 0..100
  boardUpdatedThisHour: boolean;
  rivalX?: number;
  rivalY?: number;
  lastSeatIdx?: number | null;
  seats: BotSeatView[];
}

export interface BotDecision {
  action: BotActionKind;
  seatIdx: number | null;
  targetX: number;
  targetY: number;
  utility: number;
  intentLabel: string;
}

const SEAT_COORDS: readonly { x: number; y: number }[] = [
  { x: 28, y: 54 },
  { x: 50, y: 54 },
  { x: 72, y: 54 },
];

// Real 16-bit matte-charcoal Pine & Co floor coordinates (matches main.ts).
const STATION_COORDS = {
  drink: { x: 38, y: 32 },
  water: { x: 53, y: 36 },
  board: { x: 50, y: 24 },
  food: { x: 63, y: 32 },
  gacha: { x: 20, y: 58 },
} as const;

const DIFFICULTY_WEIGHTS: Record<
  BotDifficulty,
  {
    soberThreshold: number;
    spendBias: number;
    gameShotThreshold: number;
    speedMult: number;
    distWeight: number;
    fastBonusAware: number;
  }
> = {
  easy: {
    soberThreshold: 60,
    spendBias: 0.7,
    gameShotThreshold: 40,
    speedMult: 0.76,
    distWeight: 0.9,
    fastBonusAware: 0.2,
  },
  normal: {
    soberThreshold: 72,
    spendBias: 1.05,
    gameShotThreshold: 55,
    speedMult: 1.08,
    distWeight: 1.35,
    fastBonusAware: 0.6,
  },
  pro: {
    soberThreshold: 82,
    spendBias: 1.4,
    gameShotThreshold: 66,
    speedMult: 1.38,
    distWeight: 1.8,
    fastBonusAware: 1.0,
  },
};

export function botSpeedMultiplier(difficulty: BotDifficulty): number {
  return DIFFICULTY_WEIGHTS[difficulty].speedMult;
}

/**
 * Picks the next best action for the rival bartender bot using a distance-,
 * urgency-, VIP-, and speed-bonus-aware utility heuristic.
 */
export function chooseBotAction(view: BotStateView): BotDecision {
  const w = DIFFICULTY_WEIGHTS[view.difficulty];
  const rx = view.rivalX ?? 66;
  const ry = view.rivalY ?? 42;

  // 1. Sober up before getting over-served / slowed down.
  if (view.buzz >= w.soberThreshold) {
    return {
      action: 'water',
      seatIdx: null,
      targetX: STATION_COORDS.water.x,
      targetY: STATION_COORDS.water.y,
      utility: 1000,
      intentLabel: 'WATER',
    };
  }

  let best: BotDecision = {
    action: 'idle',
    seatIdx: null,
    targetX: 66,
    targetY: 42,
    utility: 0,
    intentLabel: 'SCAN',
  };

  const consider = (candidate: BotDecision): void => {
    if (candidate.utility > best.utility) best = candidate;
  };

  const distFactor = (tx: number, ty: number): number => {
    const dist = Math.hypot(tx - rx, ty - ry);
    return Math.max(0.68, 1 - (dist / 120) * 0.25 * w.distWeight);
  };

  for (const seat of view.seats) {
    if (seat.needsBriefing === true) continue;
    const pos =
      seat.x !== undefined && seat.y !== undefined
        ? { x: seat.x, y: seat.y }
        : (SEAT_COORDS[seat.idx] ?? { x: 50, y: 54 });

    const ratio = Math.max(0, Math.min(1, seat.remainingRatio));
    // Strong urgency for red-lamp tables, plus awareness of fast-service bonus window (>= 0.65).
    const urgency =
      ratio < 0.35 ? 1.75 : ratio >= 0.65 ? 1 + 0.35 * w.fastBonusAware : 1 + (1 - ratio) * 0.85;
    const vipMult = seat.isVip ? 1.55 : 1.0;
    const spendMult = 1 + (seat.spendTier - 1) * 0.38 * w.spendBias;
    const rotateFactor = view.lastSeatIdx === seat.idx ? 0.86 : 1.0;

    // 2. Honoring a guest on the split-flap board is once per game hour and huge value.
    if (seat.wantsBoardHonor && !view.boardUpdatedThisHour) {
      consider({
        action: 'board',
        seatIdx: seat.idx,
        targetX: STATION_COORDS.board.x,
        targetY: STATION_COORDS.board.y,
        utility:
          490 * vipMult * urgency * distFactor(STATION_COORDS.board.x, STATION_COORDS.board.y),
        intentLabel: 'SIGN',
      });
    }

    // 3. Drink orders scale directly with spend tier and price (₩).
    if (seat.needsDrink) {
      const base = (seat.drinkPriceKrw / 1000) * 11.5;
      consider({
        action: 'drink',
        seatIdx: seat.idx,
        targetX: STATION_COORDS.drink.x,
        targetY: STATION_COORDS.drink.y,
        utility:
          base *
          spendMult *
          vipMult *
          urgency *
          rotateFactor *
          distFactor(STATION_COORDS.drink.x, STATION_COORDS.drink.y),
        intentLabel: 'MIXING',
      });
    }

    // 4. Food orders bring profit + compliments.
    if (seat.needsFood) {
      const base = (seat.foodPriceKrw / 1000) * 8.5 + 105;
      consider({
        action: 'food',
        seatIdx: seat.idx,
        targetX: STATION_COORDS.food.x,
        targetY: STATION_COORDS.food.y,
        utility:
          base *
          spendMult *
          vipMult *
          urgency *
          rotateFactor *
          distFactor(STATION_COORDS.food.x, STATION_COORDS.food.y),
        intentLabel: 'PLATING',
      });
    }

    // 5. Game requests: take a shot if not convinced yet and sober enough, else grab the game.
    if (seat.needsGame) {
      if (seat.gameConvinced) {
        consider({
          action: 'game',
          seatIdx: seat.idx,
          targetX: STATION_COORDS.gacha.x,
          targetY: STATION_COORDS.gacha.y,
          utility:
            290 *
            spendMult *
            vipMult *
            urgency *
            rotateFactor *
            distFactor(STATION_COORDS.gacha.x, STATION_COORDS.gacha.y),
          intentLabel: 'GAME',
        });
      } else if (view.buzz <= w.gameShotThreshold) {
        consider({
          action: 'shot',
          seatIdx: seat.idx,
          targetX: pos.x,
          targetY: Math.min(56, pos.y),
          utility:
            255 * spendMult * vipMult * rotateFactor * distFactor(pos.x, Math.min(56, pos.y)),
          intentLabel: 'SHOT!',
        });
      }
    }
  }

  return best;
}
