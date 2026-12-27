/**
 * Pure, deterministic game rules for Shokkenki! (Tokyo Ramen Ticket Vending Slot Machine).
 *
 * Distinct from gravity match-3: ZERO drop-down! Every cell is a fixed mechanical backlit
 * vending button that spins in place. Winning paylines LOCK IN PLACE and automatically
 * trigger STICKY-WIN FREE RESPINS of the remaining unlocked buttons, growing 3-of-a-kind
 * into 4-of-a-kind, 5-of-a-kind, multi-line combos, and forged 2X/3X Golden Tickets!
 */
import {
  BASE_ROWS,
  COLS,
  JACKPOTS,
  MAX_HOLDS,
  MAX_ROWS,
  POT_HOT,
  POT_MAX,
  REGULAR_SYMBOLS,
  SYMBOL_MAP,
  TAMA_METER_MAX,
  type JackpotTier,
  type PotColor,
  type RegularSymbol,
  type ShokkenkiLevel,
  type SymbolId,
} from './config';
import { STAGES, type ObstacleKind, type OrderTarget, type StageDef } from './stages';

export interface Cell {
  symbol: SymbolId;
  /** Multiplier badge on this button (1 normally; 2 or 3 on stamped Golden Tickets). */
  mult: number;
  /** True when split into an Oomori double-topping button (counts 2x toward orders & pays). */
  double: boolean;
  /** Active vending-machine blocker on this glass slot, if any. */
  obstacle: ObstacleKind | null;
}

export interface OrderProgress {
  order: OrderTarget;
  current: number;
}

export interface LineHit {
  lineIndex: number;
  symbol: RegularSymbol;
  count: number;
  cells: readonly (readonly [number, number])[];
  multiplier: number;
  points: number;
}

export interface ClearedObstacle {
  row: number;
  col: number;
  kind: ObstacleKind;
}

export interface StampedWild {
  row: number;
  col: number;
  mult: number;
}

export interface PotFeed {
  row: number;
  col: number;
  pot: PotColor;
  amount: number;
}

/**
 * One beat of a Sticky-Win Respin chain!
 * Step 1 = initial landing lock; Step 2+ = unlocked cells spun IN PLACE and locked more tiles!
 */
export interface RespinStep {
  step: number;
  /** Board snapshot right as this respin lands. */
  grid: Cell[][];
  /** Which cell coordinates were locked as part of active winning paylines on this step. */
  lockedCells: (readonly [number, number])[];
  /** Newly locked coordinates added on this specific step (for crisp lock-in chime & pop). */
  newlyLocked: (readonly [number, number])[];
  /** Which cells spun in place to produce this step (empty on step 1 since columns spun). */
  spunCells: (readonly [number, number])[];
  /** Active payline wins on this step. */
  hits: LineHit[];
  /** Obstacles cracked adjacent to newly locked buttons. */
  clearedObstacles: ClearedObstacle[];
  /** Bonus symbols that zipped into the 3 top pots on this step. */
  potFeeds: PotFeed[];
  /** Golden Wild multiplier stamped in place when extending to 4+ or chain >= 2. */
  stampedWild: StampedWild | null;
  /** Cumulative payout value of the locked board at this beat. */
  stepPoints: number;
}

export interface SpinOutcome {
  /** Columns that spun on the initial pull (not held). */
  spunCols: number[];
  /** Board right when the initial 5 columns stop (before any sticky respins). */
  landedGrid: Cell[][];
  /** Initial pot feeds from bonus icons on the landing pull. */
  potFeeds: PotFeed[];
  /** Sequence of Sticky-Win Respin steps (empty if dry pull, 1+ if winning lines locked!). */
  respins: RespinStep[];
  /** Total points earned on this pull (final locked payout + scatter + obstacle bonuses). */
  totalPoints: number;
  /** Order progress added by this pull [arielAdded, arielleAdded]. */
  servedDelta: readonly [number, number];
  /** Steam obstacle spawned on a dry pull (stages 4 & 6). */
  steamSpawned: readonly [number, number] | null;
  /** Which pots popped into Broth Link (empty if bonus did not trigger). */
  triggeredPots: PotColor[];
  /** True if both Ariel & Arielle's orders are now complete. */
  stageCleared: boolean;
  /** True if pulls reached 0 without clearing the shop and no bonus triggered. */
  outOfPulls: boolean;
}

export interface TamaTossTarget {
  row: number;
  col: number;
  action: 'smash' | 'wild' | 'order';
  newSymbol: SymbolId;
}

export interface TamaTossOutcome {
  targets: TamaTossTarget[];
  gridAfterThrow: Cell[][];
  respins: RespinStep[];
  totalPoints: number;
  triggeredPots: PotColor[];
  stageCleared: boolean;
}

export interface BonusTile {
  kind: 'prize' | 'order' | 'jackpot' | 'extra_spin';
  symbol: SymbolId;
  value: number;
  tier?: JackpotTier;
  /** Blue Pot (Oomori 2X): split double tile worth 2x! */
  double: boolean;
  /** Number of times Tama-chan's Dashi Orbs boosted this locked tile. */
  boosts: number;
  /** Highlight flag for tiles newly locked on the latest respin. */
  fresh: boolean;
}

export interface BrothLinkState {
  activePots: PotColor[];
  rows: number;
  respinsLeft: number;
  spinsTaken: number;
  cells: (BonusTile | null)[][];
  totalWon: number;
  jackpotHit: JackpotTier | null;
  fullBoardGrand: boolean;
  finished: boolean;
}

export interface BonusSpinOutcome {
  lockedNew: { row: number; col: number; tile: BonusTile }[];
  tamaOrbs: { row: number; col: number; kind: 'new' | 'boost'; value: number }[];
  extraSpinsAdded: number;
  respinsLeft: number;
  finished: boolean;
  payoutTotal: number;
  grandAwarded: boolean;
  stageCleared: boolean;
}

export type Rng = () => number;

function cloneGrid(grid: Cell[][]): Cell[][] {
  return grid.map((row) => row.map((cell) => ({ ...cell })));
}

function keyOf(r: number, c: number): string {
  return `${String(r)},${String(c)}`;
}

export class Cabinet {
  readonly level: ShokkenkiLevel;
  readonly rng: Rng;

  stageIndex = 0;
  pullsLeft = 0;
  score = 0;
  bestChain = 0;
  totalBonuses = 0;
  orders: OrderProgress[] = [];
  grid: Cell[][] = [];
  holds: boolean[] = Array.from({ length: COLS }, () => false);
  pots: Record<PotColor, number> = { red: 0, blue: 0, gold: 0 };
  tamaMeter = 0;
  bonus: BrothLinkState | null = null;

  constructor(level: ShokkenkiLevel, rng: Rng = Math.random) {
    this.level = level;
    this.rng = rng;
    this.loadStage(0);
  }

  get stage(): StageDef {
    return STAGES[this.stageIndex] ?? STAGES[0];
  }

  get totalStages(): number {
    return STAGES.length;
  }

  get isLastStage(): boolean {
    return this.stageIndex >= STAGES.length - 1;
  }

  get finalScore(): number {
    return Math.round(this.score * this.level.m);
  }

  get holdCount(): number {
    let n = 0;
    for (const h of this.holds) {
      if (h) n += 1;
    }
    return n;
  }

  get tamaReady(): boolean {
    return this.tamaMeter >= TAMA_METER_MAX && this.bonus === null;
  }

  /** Load a ramen shop stage (0..STAGES.length - 1). */
  loadStage(index: number): void {
    const safeIndex = Math.max(0, Math.min(STAGES.length - 1, index));
    this.stageIndex = safeIndex;
    const def = this.stage;
    this.pullsLeft = Math.max(8, def.pulls + this.level.pullBonus);
    this.bonus = null;
    this.holds = Array.from({ length: COLS }, () => false);
    this.orders = def.orders.map((order) => ({ order, current: 0 }));
    this.pots = {
      red: def.startPots[0],
      blue: def.startPots[1],
      gold: def.startPots[2],
    };
    this.tamaMeter = Math.min(this.tamaMeter, 40);
    this.grid = this.makeInitialGrid(def);
  }

  /** Build a lively opening shokkenki board with stage obstacles and an obvious HOLD pair. */
  private makeInitialGrid(def: StageDef): Cell[][] {
    const obsMap = new Map<string, ObstacleKind>();
    for (const [r, c, kind] of def.obstacles) {
      obsMap.set(keyOf(r, c), kind);
    }

    const g: Cell[][] = [];
    for (let r = 0; r < BASE_ROWS; r += 1) {
      const row: Cell[] = [];
      for (let c = 0; c < COLS; c += 1) {
        const sym = this.rollSymbol(c, true);
        row.push({
          symbol: sym,
          mult: 1,
          double: false,
          obstacle: obsMap.get(keyOf(r, c)) ?? null,
        });
      }
      g.push(row);
    }

    // Seed an inviting pair of Ariel's craving on row 1 cols 0-1 so HOLD is immediately rewarding.
    const arielSym: SymbolId = def.orders[0].symbol;
    const midRow = g[1];
    const c0 = midRow?.[0];
    const c1 = midRow?.[1];
    if (c0?.obstacle === null && c1?.obstacle === null) {
      c0.symbol = arielSym;
      c1.symbol = arielSym;
      const c2 = midRow?.[2];
      if (c2?.symbol === arielSym) {
        c2.symbol = def.orders[1].symbol;
      }
    }
    return g;
  }

  /** Weighted symbol roller using a tight 5-symbol shop menu so matches & Sticky-Win locks pop often! */
  rollSymbol(col: number, avoidSpecials = false): SymbolId {
    const def = this.stage;
    const needed = this.neededSymbols();

    if (!avoidSpecials) {
      const specialRoll = this.rng();
      const wildChance = col >= 1 && col <= 3 ? 0.075 : 0.035;
      if (specialRoll < wildChance) return 'ticket';
      if (specialRoll < wildChance + 0.05) return 'orb';
      if (specialRoll < wildChance + 0.095) return 'gem';
      if (specialRoll < wildChance + 0.14) return 'coin';
    }

    // Tight 5-item menu per ramen shop: always includes Ariel's + Arielle's orders + 3 sides
    const menu: RegularSymbol[] = [def.orders[0].symbol, def.orders[1].symbol];
    for (const sym of def.featured) {
      if (!menu.includes(sym) && menu.length < 5) menu.push(sym);
    }
    for (const sym of REGULAR_SYMBOLS) {
      if (!menu.includes(sym) && menu.length < 5) menu.push(sym);
    }

    const weights: { sym: RegularSymbol; w: number }[] = [];
    let total = 0;
    for (const sym of menu) {
      let w = 10;
      if (needed.includes(sym)) w += 6;
      weights.push({ sym, w });
      total += w;
    }

    let pick = this.rng() * total;
    for (const entry of weights) {
      pick -= entry.w;
      if (pick <= 0) return entry.sym;
    }
    return menu[0] ?? 'shoyu';
  }

  /** Toggle HOLD on a reel column (0..COLS-1). Up to MAX_HOLDS columns can be held at once. */
  toggleHold(col: number): boolean {
    if (this.bonus !== null || col < 0 || col >= COLS) return false;
    const current = this.holds[col] ?? false;
    if (current) {
      this.holds[col] = false;
      return true;
    }
    if (this.holdCount >= MAX_HOLDS) return false;
    this.holds[col] = true;
    return true;
  }

  clearHolds(): void {
    for (let c = 0; c < COLS; c += 1) {
      this.holds[c] = false;
    }
  }

  /** Returns symbols still needed by Ariel or Arielle on the current order ticket. */
  neededSymbols(): RegularSymbol[] {
    const out: RegularSymbol[] = [];
    for (const op of this.orders) {
      if (op.current < op.order.target) {
        out.push(op.order.symbol);
      }
    }
    return out;
  }

  isStageCleared(): boolean {
    return this.orders.every((op) => op.current >= op.order.target);
  }

  private recordSymbolServed(sym: SymbolId, count: number): [number, number] {
    let d0 = 0;
    let d1 = 0;
    if (count <= 0) return [0, 0];
    const o0 = this.orders[0];
    const o1 = this.orders[1];
    if (o0?.order.symbol === sym && o0.current < o0.order.target) {
      const next = Math.min(o0.order.target, o0.current + count);
      d0 = next - o0.current;
      o0.current = next;
    }
    if (o1?.order.symbol === sym && o1.current < o1.order.target) {
      const next = Math.min(o1.order.target, o1.current + count);
      d1 = next - o1.current;
      o1.current = next;
    }
    return [d0, d1];
  }

  /** Collect pot feeds from bonus symbols on a given set of cells (or full board). */
  private collectPotFeeds(cellsToScan: readonly (readonly [number, number])[]): {
    feeds: PotFeed[];
    points: number;
  } {
    const feeds: PotFeed[] = [];
    let points = 0;
    for (const [r, c] of cellsToScan) {
      const cell = this.grid[r]?.[c];
      if (!cell || cell.obstacle === 'soldout') continue;
      const meta = SYMBOL_MAP[cell.symbol];
      if (meta.pot !== undefined) {
        const gain = Math.round((20 + Math.floor(this.rng() * 10)) * this.level.potRate);
        this.pots[meta.pot] = Math.min(POT_MAX, this.pots[meta.pot] + gain);
        feeds.push({ row: r, col: c, pot: meta.pot, amount: gain });
        points += 45;
        this.tamaMeter = Math.min(TAMA_METER_MAX, this.tamaMeter + 7);
      }
    }
    if (feeds.length >= 3) {
      points += feeds.length * 70;
    }
    return { feeds, points };
  }

  /** Execute one base-game Shokkenki pull with Sticky-Win Free Respins (ZERO gravity drops!). */
  spin(): SpinOutcome | null {
    if (this.bonus !== null || this.pullsLeft <= 0 || this.isStageCleared()) {
      return null;
    }

    this.pullsLeft -= 1;
    const spunCols: number[] = [];

    for (let c = 0; c < COLS; c += 1) {
      if (this.holds[c] === true) continue;
      spunCols.push(c);
      for (let r = 0; r < BASE_ROWS; r += 1) {
        const cell = this.grid[r]?.[c];
        if (!cell) continue;
        cell.symbol = this.rollSymbol(c, false);
        cell.mult = 1;
        cell.double = false;
      }
    }

    this.clearHolds();

    // Gentle clutch assist on final 2 pulls so late turns stay dramatic and fair.
    if (this.pullsLeft <= 2 && this.findPaylineHits(this.grid).length === 0) {
      const targetSym = this.neededSymbols()[0] ?? this.stage.orders[0].symbol;
      let canNudge = true;
      for (let c = 0; c < 3; c += 1) {
        const cell = this.grid[1]?.[c];
        if (!cell || cell.obstacle === 'soldout') canNudge = false;
      }
      if (canNudge && this.rng() < 0.6) {
        for (let c = 0; c < 3; c += 1) {
          const cell = this.grid[1]?.[c];
          if (cell) cell.symbol = targetSym;
        }
      }
    }

    const landedGrid = cloneGrid(this.grid);

    // 1) Initial pot feeds from the landing board
    const allCoords: [number, number][] = [];
    for (let r = 0; r < BASE_ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) allCoords.push([r, c]);
    }
    const initialPots = this.collectPotFeeds(allCoords);
    let totalPoints = initialPots.points;
    const allPotFeeds: PotFeed[] = [...initialPots.feeds];

    // 2) Sticky-Win Lock & Respin chain (NO falling/gravity!)
    const sticky = this.resolveStickyRespins(true);
    totalPoints += sticky.points;
    allPotFeeds.push(...sticky.potFeeds);
    this.score += totalPoints;

    // 3) Dry pull steam spread on steamSpreads stages
    let steamSpawned: readonly [number, number] | null = null;
    if (sticky.steps.length === 0 && initialPots.feeds.length === 0 && this.stage.steamSpreads) {
      steamSpawned = this.spreadSteam();
    }

    // 4) Check for 3-Pot Metamorphic BROTH LINK trigger!
    const triggeredPots = this.isStageCleared()
      ? []
      : this.checkPotTrigger(allPotFeeds, allPotFeeds.length);
    if (triggeredPots.length > 0) {
      this.startBrothLink(triggeredPots);
    }

    const stageCleared = this.isStageCleared();
    const outOfPulls = !stageCleared && this.pullsLeft <= 0 && triggeredPots.length === 0;

    return {
      spunCols,
      landedGrid,
      potFeeds: initialPots.feeds,
      respins: sticky.steps,
      totalPoints,
      servedDelta: sticky.servedDelta,
      steamSpawned,
      triggeredPots,
      stageCleared,
      outOfPulls,
    };
  }

  /**
   * Bankable power-up: TAMA TOSS!
   * Consumes the full Tama-chan Meter, tosses 3-4 glowing Golden Dashi Orbs onto the panel
   * to smash obstacles, stamp 2X Golden Wilds & needed order bowls, charge Red Pot,
   * and trigger a free Sticky-Win Respin chain!
   */
  fireTamaToss(): TamaTossOutcome | null {
    if (!this.tamaReady || this.isStageCleared()) return null;
    this.tamaMeter = 0;

    const targets: TamaTossTarget[] = [];
    const chosen = new Set<string>();
    const needed = this.neededSymbols()[0] ?? this.stage.orders[0].symbol;

    const obstacleCoords: [number, number][] = [];
    for (let r = 0; r < BASE_ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = this.grid[r]?.[c];
        if (cell && cell.obstacle !== null) {
          obstacleCoords.push([r, c]);
        }
      }
    }
    for (let i = 0; i < Math.min(2, obstacleCoords.length); i += 1) {
      const pair = obstacleCoords[i];
      if (!pair) continue;
      const [r, c] = pair;
      const cell = this.grid[r]?.[c];
      const obs = cell?.obstacle ?? null;
      if (!cell || obs === null) continue;
      cell.obstacle = null;
      cell.symbol = 'ticket';
      cell.mult = 2;
      chosen.add(keyOf(r, c));
      targets.push({ row: r, col: c, action: 'smash', newSymbol: 'ticket' });
    }

    const desiredSpots: [number, number, 'wild' | 'order'][] = [
      [1, 1, 'wild'],
      [1, 2, 'wild'],
      [1, 0, 'order'],
      [1, 3, 'order'],
    ];
    for (const [r, c, action] of desiredSpots) {
      if (targets.length >= 4) break;
      if (chosen.has(keyOf(r, c))) continue;
      const cell = this.grid[r]?.[c];
      if (!cell) continue;
      if (cell.obstacle !== null) cell.obstacle = null;
      if (action === 'wild') {
        cell.symbol = 'ticket';
        cell.mult = 2;
      } else {
        cell.symbol = needed;
        cell.double = true;
      }
      chosen.add(keyOf(r, c));
      targets.push({ row: r, col: c, action, newSymbol: cell.symbol });
    }

    this.pots.red = Math.min(POT_MAX, this.pots.red + 28);

    const gridAfterThrow = cloneGrid(this.grid);
    const sticky = this.resolveStickyRespins(false);
    const totalPoints = 150 + sticky.points;
    this.score += totalPoints;

    const allFeeds: PotFeed[] = [{ row: 1, col: 2, pot: 'red', amount: 28 }, ...sticky.potFeeds];
    const triggeredPots = this.isStageCleared()
      ? []
      : this.checkPotTrigger(allFeeds, allFeeds.length);
    if (triggeredPots.length > 0) {
      this.startBrothLink(triggeredPots);
    }

    return {
      targets,
      gridAfterThrow,
      respins: sticky.steps,
      totalPoints,
      triggeredPots,
      stageCleared: this.isStageCleared(),
    };
  }

  /**
   * Evaluate All-Ways Left-to-Right wins (Aristocrat Reel Power style):
   * Any regular symbol appearing in 3+ consecutive columns starting at Col 0
   * (with Golden Wild Tickets substituting in any column, skipping SOLD OUT flaps) wins!
   */
  findPaylineHits(grid: Cell[][]): LineHit[] {
    const hits: LineHit[] = [];

    for (let sIdx = 0; sIdx < REGULAR_SYMBOLS.length; sIdx += 1) {
      const sym = REGULAR_SYMBOLS[sIdx];
      if (!sym) continue;

      const matchedCells: [number, number][] = [];
      let colsMatched = 0;
      let ways = 1;
      let multProduct = 1;
      let doubleBonus = 0;
      let hasNonWild = false;

      for (let c = 0; c < COLS; c += 1) {
        const colMatches: [number, number, Cell][] = [];
        for (let r = 0; r < BASE_ROWS; r += 1) {
          const cell = grid[r]?.[c];
          if (!cell || cell.obstacle === 'soldout') continue;
          if (cell.symbol === sym || SYMBOL_MAP[cell.symbol].isWild) {
            colMatches.push([r, c, cell]);
            if (cell.symbol === sym) hasNonWild = true;
          }
        }
        if (colMatches.length === 0) break;

        colsMatched += 1;
        ways *= colMatches.length;
        for (const [r, col, cell] of colMatches) {
          matchedCells.push([r, col]);
          multProduct *= Math.max(1, cell.mult);
          if (cell.double) doubleBonus += 1;
        }
      }

      if (colsMatched >= 3 && hasNonWild) {
        const meta = SYMBOL_MAP[sym];
        const cappedMult = Math.min(16, multProduct);
        const countFactor = colsMatched === 3 ? 1 : colsMatched === 4 ? 2.4 : 5.5;
        const waysFactor = 1 + Math.min(8, ways - 1) * 0.2;
        const doubleFactor = 1 + doubleBonus * 0.5;
        const pts = Math.round(meta.pay3 * countFactor * waysFactor * cappedMult * doubleFactor);
        hits.push({
          lineIndex: sIdx,
          symbol: sym,
          count: colsMatched,
          cells: matchedCells,
          multiplier: cappedMult,
          points: pts,
        });
      }
    }

    return hits;
  }

  /**
   * STICKY-WIN LOCK & RESPIN ENGINE (zero drop-down!).
   * 1. Find all cells currently in winning paylines -> LOCK them in place.
   * 2. Spin ONLY the unlocked buttons IN PLACE on a free respin.
   * 3. If the new spin adds ANY new cell to a winning payline, lock it too & repeat (up to 4 respins)!
   * 4. Once no new winning cells attach, pay out the full grown board & serve Ariel/Arielle's bowls!
   */
  private resolveStickyRespins(chargeMeter: boolean): {
    steps: RespinStep[];
    points: number;
    potFeeds: PotFeed[];
    servedDelta: readonly [number, number];
  } {
    const initialHits = this.findPaylineHits(this.grid);
    if (initialHits.length === 0) {
      return { steps: [], points: 0, potFeeds: [], servedDelta: [0, 0] };
    }

    const steps: RespinStep[] = [];
    const lockedSet = new Set<string>();
    const extraPotFeeds: PotFeed[] = [];
    let obstaclePoints = 0;
    let potPoints = 0;
    let lastHits = initialHits;

    const dirs: readonly [number, number][] = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];

    const crackAround = (coords: readonly (readonly [number, number])[]): ClearedObstacle[] => {
      const cracked: ClearedObstacle[] = [];
      const seen = new Set<string>();
      for (const [r, c] of coords) {
        for (const [dr, dc] of dirs) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= BASE_ROWS || nc < 0 || nc >= COLS) continue;
          const nk = keyOf(nr, nc);
          if (seen.has(nk)) continue;
          const target = this.grid[nr]?.[nc];
          if (target && target.obstacle !== null) {
            const obs = target.obstacle;
            target.obstacle = null;
            seen.add(nk);
            cracked.push({ row: nr, col: nc, kind: obs });
            obstaclePoints += 80;
            if (obs === 'frost') {
              this.pots.red = Math.min(POT_MAX, this.pots.red + 18);
            }
          }
        }
      }
      return cracked;
    };

    const maxSteps = 4;
    for (let stepNum = 1; stepNum <= maxSteps; stepNum += 1) {
      const spunCells: [number, number][] = [];
      let stepPotFeeds: PotFeed[] = [];

      if (stepNum > 1) {
        // Spin ONLY unlocked cells IN PLACE (no falling!)
        for (let r = 0; r < BASE_ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            if (lockedSet.has(keyOf(r, c))) continue;
            const cell = this.grid[r]?.[c];
            if (!cell) continue;
            cell.symbol = this.rollSymbol(c, false);
            cell.mult = 1;
            cell.double = false;
            spunCells.push([r, c]);
          }
        }
        const potRes = this.collectPotFeeds(spunCells);
        stepPotFeeds = potRes.feeds;
        potPoints += potRes.points;
        extraPotFeeds.push(...stepPotFeeds);
      }

      const hits = this.findPaylineHits(this.grid);
      const newlyLocked: [number, number][] = [];
      for (const hit of hits) {
        for (const [r, c] of hit.cells) {
          const k = keyOf(r, c);
          if (!lockedSet.has(k)) {
            lockedSet.add(k);
            newlyLocked.push([r, c]);
          }
        }
      }

      // If respin 2+ attached zero new winning buttons, the sticky chain ends!
      if (stepNum > 1 && newlyLocked.length === 0) {
        break;
      }

      lastHits = hits;
      if (stepNum > this.bestChain) this.bestChain = stepNum;

      const clearedObstacles = crackAround(newlyLocked);

      // Stamp a 2X/3X Golden Ticket badge on 4+/5-of-a-kind or Respin x2+ (stays on board!)
      let stampedWild: StampedWild | null = null;
      const bestHit = hits.reduce((a, b) => (b.count > a.count ? b : a));
      if (stepNum >= 2 || bestHit.count >= 4) {
        const anchor = newlyLocked[0] ?? bestHit.cells[bestHit.cells.length - 1];
        if (anchor) {
          const [wr, wc] = anchor;
          const cell = this.grid[wr]?.[wc];
          if (cell && cell.mult < 3) {
            const mult = bestHit.count >= 5 || stepNum >= 3 ? 3 : 2;
            cell.symbol = 'ticket';
            cell.mult = mult;
            stampedWild = { row: wr, col: wc, mult };
          }
        }
      }

      if (chargeMeter) {
        this.tamaMeter = Math.min(TAMA_METER_MAX, this.tamaMeter + 18 + (stepNum - 1) * 14);
      }

      const chainMult = 1 + (stepNum - 1) * 0.4;
      const stepPoints = Math.round(hits.reduce((sum, h) => sum + h.points, 0) * chainMult);

      steps.push({
        step: stepNum,
        grid: cloneGrid(this.grid),
        lockedCells: Array.from(lockedSet).map((k) => {
          const [rStr, cStr] = k.split(',');
          return [Number(rStr), Number(cStr)] as const;
        }),
        newlyLocked,
        spunCells,
        hits,
        clearedObstacles,
        potFeeds: stepPotFeeds,
        stampedWild,
        stepPoints,
      });

      // If every single cell on the 5x3 board is already locked, full-house payout!
      if (lockedSet.size >= BASE_ROWS * COLS) break;
    }

    // Tally final grown winning lines toward Ariel & Arielle's orders!
    const servedCounts = new Map<SymbolId, number>();
    const countedKeys = new Set<string>();
    for (const hit of lastHits) {
      for (const [r, c] of hit.cells) {
        const k = keyOf(r, c);
        if (countedKeys.has(k)) continue;
        countedKeys.add(k);
        const cell = this.grid[r]?.[c];
        if (!cell) continue;
        const qty = cell.double ? 2 : 1;
        const targetSym = cell.symbol === 'ticket' ? hit.symbol : cell.symbol;
        servedCounts.set(targetSym, (servedCounts.get(targetSym) ?? 0) + qty);
      }
    }

    let d0 = 0;
    let d1 = 0;
    for (const [sym, qty] of servedCounts.entries()) {
      const [a, b] = this.recordSymbolServed(sym, qty);
      d0 += a;
      d1 += b;
    }

    const finalStepPoints = steps[steps.length - 1]?.stepPoints ?? 0;
    return {
      steps,
      points: finalStepPoints + obstaclePoints + potPoints,
      potFeeds: extraPotFeeds,
      servedDelta: [d0, d1],
    };
  }

  private spreadSteam(): readonly [number, number] | null {
    const open: [number, number][] = [];
    for (let r = 0; r < BASE_ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = this.grid[r]?.[c];
        if (cell?.obstacle === null) open.push([r, c]);
      }
    }
    if (open.length === 0) return null;
    const pick = open[Math.floor(this.rng() * open.length)];
    if (!pick) return null;
    const [r, c] = pick;
    const cell = this.grid[r]?.[c];
    if (cell) cell.obstacle = 'steam';
    return [r, c];
  }

  private checkPotTrigger(feeds: PotFeed[], bonusSymbolsLanded: number): PotColor[] {
    const fedPots = new Set<PotColor>(feeds.map((f) => f.pot));
    const popped = new Set<PotColor>();
    const allColors: readonly PotColor[] = ['red', 'blue', 'gold'];

    for (const color of allColors) {
      if (this.pots[color] >= POT_MAX) {
        popped.add(color);
      } else if (fedPots.has(color) && this.pots[color] >= POT_HOT + 10) {
        const earlyChance =
          ((this.pots[color] - (POT_HOT + 10)) / (POT_MAX - (POT_HOT + 10))) * 0.4 + 0.14;
        if (this.rng() < earlyChance) {
          popped.add(color);
        }
      }
    }

    if (bonusSymbolsLanded >= 5 && popped.size === 0) {
      for (const color of fedPots) popped.add(color);
    }

    if (popped.size === 0) return [];

    for (const color of allColors) {
      if (popped.has(color)) continue;
      if (this.pots[color] >= 88 || (this.pots[color] >= POT_HOT + 10 && this.rng() < 0.5)) {
        popped.add(color);
      }
    }

    return allColors.filter((c) => popped.has(c));
  }

  /** Initialize the BROTH LINK Hold-and-Spin bonus cabinet. */
  startBrothLink(activePots: PotColor[]): void {
    this.totalBonuses += 1;
    const hasRed = activePots.includes('red');
    const hasBlue = activePots.includes('blue');
    const rows = hasRed ? (activePots.length >= 2 ? MAX_ROWS : 5) : BASE_ROWS + 1;

    for (const p of activePots) {
      this.pots[p] = 15;
    }

    const cells: (BonusTile | null)[][] = Array.from({ length: rows }, () =>
      Array.from({ length: COLS }, () => null),
    );

    const seedCount = Math.min(5, 2 + activePots.length);
    const needed = this.neededSymbols();
    let totalWon = 0;

    for (let i = 0; i < seedCount; i += 1) {
      const r = rows - 1 - Math.floor(i / COLS);
      const c = (i * 2 + 1) % COLS;
      const rowArr = cells[r];
      if (!rowArr) continue;
      if (rowArr[c] !== null) continue;
      const isOrder = i < needed.length;
      const sym: SymbolId = isOrder ? (needed[i] ?? 'shoyu') : 'ticket';
      const val = isOrder ? 150 : 120 + Math.floor(this.rng() * 3) * 40;
      const dbl = hasBlue && this.rng() < 0.45;
      rowArr[c] = {
        kind: isOrder ? 'order' : 'prize',
        symbol: sym,
        value: val,
        double: dbl,
        boosts: 0,
        fresh: true,
      };
      totalWon += dbl ? val * 2 : val;
    }

    this.bonus = {
      activePots: [...activePots],
      rows,
      respinsLeft: activePots.includes('gold') ? 4 : 3,
      spinsTaken: 0,
      cells,
      totalWon,
      jackpotHit: null,
      fullBoardGrand: false,
      finished: false,
    };
  }

  /** Execute one Hold-and-Spin respin inside BROTH LINK. */
  spinBrothLink(): BonusSpinOutcome | null {
    const b = this.bonus;
    if (!b || b.finished) return null;

    b.spinsTaken += 1;
    b.respinsLeft = Math.max(0, b.respinsLeft - 1);

    for (let r = 0; r < b.rows; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const tile = b.cells[r]?.[c];
        if (tile) tile.fresh = false;
      }
    }

    const hasRed = b.activePots.includes('red');
    const hasBlue = b.activePots.includes('blue');
    const hasGold = b.activePots.includes('gold');

    const emptySlots: [number, number][] = [];
    for (let r = 0; r < b.rows; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (b.cells[r]?.[c] === null) emptySlots.push([r, c]);
      }
    }

    const lockedNew: { row: number; col: number; tile: BonusTile }[] = [];
    const tamaOrbs: { row: number; col: number; kind: 'new' | 'boost'; value: number }[] = [];
    let extraSpinsAdded = 0;
    const needed = this.neededSymbols();

    const lockProb = b.respinsLeft === 0 && b.spinsTaken <= 2 ? 0.24 : 0.16;
    for (const [r, c] of emptySlots) {
      if (this.rng() < lockProb) {
        const tile = this.makeBonusTile(hasBlue, hasGold, needed);
        const rowArr = b.cells[r];
        if (rowArr) {
          rowArr[c] = tile;
          lockedNew.push({ row: r, col: c, tile });
          if (tile.kind === 'extra_spin') {
            const add = this.rng() < 0.35 ? 2 : 1;
            extraSpinsAdded += add;
          }
          if (tile.tier !== undefined) {
            b.jackpotHit = tile.tier;
          }
        }
      }
    }

    if (hasRed && (this.rng() < 0.72 || lockedNew.length === 0)) {
      const throwCount = b.activePots.length >= 2 ? 2 : 1;
      for (let t = 0; t < throwCount; t += 1) {
        const remainingEmpty: [number, number][] = [];
        const lockedSpots: [number, number][] = [];
        for (let r = 0; r < b.rows; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            if (b.cells[r]?.[c] === null) remainingEmpty.push([r, c]);
            else lockedSpots.push([r, c]);
          }
        }
        if (remainingEmpty.length > 0 && this.rng() < 0.78) {
          const pick = remainingEmpty[Math.floor(this.rng() * remainingEmpty.length)];
          if (pick) {
            const [r, c] = pick;
            const tile = this.makeBonusTile(hasBlue, hasGold, needed, true);
            const rowArr = b.cells[r];
            if (rowArr) {
              rowArr[c] = tile;
              lockedNew.push({ row: r, col: c, tile });
              tamaOrbs.push({ row: r, col: c, kind: 'new', value: tile.value });
              if (tile.kind === 'extra_spin') extraSpinsAdded += 1;
              if (tile.tier !== undefined) b.jackpotHit = tile.tier;
            }
          }
        } else if (lockedSpots.length > 0) {
          const pick = lockedSpots[Math.floor(this.rng() * lockedSpots.length)];
          if (pick) {
            const [r, c] = pick;
            const tile = b.cells[r]?.[c];
            if (tile) {
              const boost = 120;
              tile.value += boost;
              tile.boosts += 1;
              tile.fresh = true;
              tamaOrbs.push({ row: r, col: c, kind: 'boost', value: boost });
            }
          }
        }
      }
    }

    if (lockedNew.length > 0) {
      b.respinsLeft = Math.max(b.respinsLeft, 3);
    }
    if (extraSpinsAdded > 0) {
      b.respinsLeft += extraSpinsAdded;
    }

    let filledCount = 0;
    let sum = 0;
    for (let r = 0; r < b.rows; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const tile = b.cells[r]?.[c];
        if (!tile) continue;
        filledCount += 1;
        sum += tile.double ? tile.value * 2 : tile.value;
      }
    }

    const totalSlots = b.rows * COLS;
    let grandAwarded = false;
    if (filledCount >= totalSlots) {
      grandAwarded = true;
      b.fullBoardGrand = true;
      b.jackpotHit = 'grand';
      sum += JACKPOTS.grand.value;
    }

    b.totalWon = sum;
    const finished = grandAwarded || b.respinsLeft <= 0 || b.spinsTaken >= 14;
    b.finished = finished;

    if (finished) {
      this.finalizeBrothLink();
    }

    return {
      lockedNew,
      tamaOrbs,
      extraSpinsAdded,
      respinsLeft: b.respinsLeft,
      finished,
      payoutTotal: b.totalWon,
      grandAwarded,
      stageCleared: this.isStageCleared(),
    };
  }

  private makeBonusTile(
    hasBlue: boolean,
    hasGold: boolean,
    needed: RegularSymbol[],
    fromTama = false,
  ): BonusTile {
    const roll = this.rng();
    const double = hasBlue && this.rng() < (fromTama ? 0.55 : 0.42);

    if (roll < (fromTama ? 0.14 : 0.08)) {
      const jpRoll = this.rng();
      const tier: JackpotTier = jpRoll < 0.08 ? 'major' : jpRoll < 0.38 ? 'minor' : 'mini';
      return {
        kind: 'jackpot',
        symbol: 'ticket',
        value: JACKPOTS[tier].value,
        tier,
        double,
        boosts: 0,
        fresh: true,
      };
    }

    if (hasGold && roll < 0.28) {
      return {
        kind: 'extra_spin',
        symbol: 'coin',
        value: 160,
        double,
        boosts: 0,
        fresh: true,
      };
    }

    if (needed.length > 0 && roll < 0.72) {
      const sym = needed[Math.floor(this.rng() * needed.length)] ?? 'shoyu';
      return {
        kind: 'order',
        symbol: sym,
        value: 140 + Math.floor(this.rng() * 3) * 40,
        double,
        boosts: 0,
        fresh: true,
      };
    }

    const values = [100, 140, 180, 240, 320];
    const val = values[Math.floor(this.rng() * values.length)] ?? 140;
    return {
      kind: 'prize',
      symbol: fromTama ? 'orb' : 'ticket',
      value: val,
      double,
      boosts: 0,
      fresh: true,
    };
  }

  private finalizeBrothLink(): void {
    const b = this.bonus;
    if (!b) return;

    for (let r = 0; r < b.rows; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const tile = b.cells[r]?.[c];
        if (!tile) continue;
        if (tile.kind === 'order') {
          this.recordSymbolServed(tile.symbol, tile.double ? 2 : 1);
        }
      }
    }

    let cleared = 0;
    for (let r = 0; r < BASE_ROWS && cleared < 2; r += 1) {
      for (let c = 0; c < COLS && cleared < 2; c += 1) {
        const cell = this.grid[r]?.[c];
        if (cell && cell.obstacle !== null) {
          cell.obstacle = null;
          cleared += 1;
        }
      }
    }

    this.score += b.totalWon;
    this.tamaMeter = Math.min(TAMA_METER_MAX, this.tamaMeter + 25);
  }

  closeBrothLink(): void {
    if (this.bonus?.finished === true) {
      this.bonus = null;
    }
  }

  /** Victory Lap: turn 1 spare pull into a +350 Kaedama Firework bonus. */
  consumeSparePull(): number {
    if (this.pullsLeft <= 0) return 0;
    this.pullsLeft -= 1;
    const pts = 350;
    this.score += pts;
    return pts;
  }
}
