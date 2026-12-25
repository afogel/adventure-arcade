/**
 * Pure, deterministic game rules for Shokkenki! (Tokyo Ramen Ticket Vending Slot Machine).
 *
 * Keeps all state transitions, payline & cascade evaluation, obstacle clearing,
 * 3-pot metamorphic Broth Link (Hold & Spin + expanding 5x6 grid + Tama-chan Dashi Orbs +
 * Oomori 2x splits + Kaedama extra spins), and bankable Tama Toss logic
 * completely independent of DOM/Canvas so unit tests and seeded replays verify every rule.
 */
import {
  BASE_ROWS,
  COLS,
  JACKPOTS,
  MAX_HOLDS,
  MAX_ROWS,
  PAYLINES,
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
import { STAGES, type ObstacleKind, type StageDef, type StageGoal } from './stages';

export interface Cell {
  symbol: SymbolId;
  /** Multiplier badge on this tile (1 normally; 2 or 3 on forged Golden Tickets). */
  mult: number;
  /** True when split into an Oomori double-topping tile (counts 2x toward orders & pays). */
  double: boolean;
  /** Active vending-machine blocker on this slot, if any. */
  obstacle: ObstacleKind | null;
}

export interface GoalProgress {
  goal: StageGoal;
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

export interface ForgedWild {
  row: number;
  col: number;
  mult: number;
}

export interface CascadeStep {
  chain: number;
  /** Board snapshot right before clearing this cascade step. */
  before: Cell[][];
  hits: LineHit[];
  clearedCells: (readonly [number, number])[];
  clearedObstacles: ClearedObstacle[];
  forgedWilds: ForgedWild[];
  points: number;
  /** Board snapshot after gravity refill for this step. */
  after: Cell[][];
}

export interface PotFeed {
  row: number;
  col: number;
  pot: PotColor;
  amount: number;
}

export interface SpinOutcome {
  /** Columns that actually spun (not held). */
  spunCols: number[];
  /** Board right when all 5 reels finish landing (before cascades). */
  landedGrid: Cell[][];
  /** Bonus symbols that arc up into the 3 pots on landing. */
  potFeeds: PotFeed[];
  /** Sequence of cascade clears (0 if dry pull). */
  cascades: CascadeStep[];
  /** Points earned across cascades + scatter feeds. */
  totalPoints: number;
  /** Steam obstacle spawned on a dry pull (stages 4 & 6). */
  steamSpawned: readonly [number, number] | null;
  /** Which pots popped into Broth Link (empty if bonus did not trigger). */
  triggeredPots: PotColor[];
  /** True if stage goals became fully complete on this pull. */
  stageCleared: boolean;
  /** True if pulls reached 0 without clearing the stage and no bonus triggered. */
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
  cascades: CascadeStep[];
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
  stagePoints = 0;
  bestChain = 0;
  totalBonuses = 0;
  goals: GoalProgress[] = [];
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
    this.stagePoints = 0;
    this.bonus = null;
    this.holds = Array.from({ length: COLS }, () => false);
    this.goals = def.goals.map((goal) => ({ goal, current: 0 }));
    this.pots = {
      red: def.startPots[0],
      blue: def.startPots[1],
      gold: def.startPots[2],
    };
    this.tamaMeter = Math.min(this.tamaMeter, 40);
    this.grid = this.makeInitialGrid(def);
  }

  /** Build a lively opening shokkenki board with stage obstacles and clear HOLD synergy. */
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

    // Ensure at least one exciting pair on columns 0-1 so the player immediately sees HOLD synergy.
    const featuredSym: SymbolId = def.featured[0] ?? 'shoyu';
    const midRow = g[1];
    const c0 = midRow?.[0];
    const c1 = midRow?.[1];
    if (c0?.obstacle === null && c1?.obstacle === null) {
      c0.symbol = featuredSym;
      c1.symbol = featuredSym;
      const c2 = midRow?.[2];
      if (c2?.symbol === featuredSym) {
        c2.symbol = def.featured[1] ?? 'egg';
      }
    }
    return g;
  }

  /** Weighted symbol roller tuned for crisp payline hits, cascades, and frequent pot teases. */
  rollSymbol(col: number, avoidSpecials = false): SymbolId {
    const def = this.stage;
    const needed = this.neededSymbols();

    if (!avoidSpecials) {
      const specialRoll = this.rng();
      const wildChance = col >= 1 && col <= 3 ? 0.055 : 0.025;
      if (specialRoll < wildChance) return 'ticket';
      if (specialRoll < wildChance + 0.05) return 'orb';
      if (specialRoll < wildChance + 0.095) return 'gem';
      if (specialRoll < wildChance + 0.14) return 'coin';
    }

    const weights: { sym: RegularSymbol; w: number }[] = [];
    let total = 0;
    for (const sym of REGULAR_SYMBOLS) {
      let w = 10;
      if (def.featured.includes(sym)) w += 7;
      if (needed.includes(sym)) w += 6;
      weights.push({ sym, w });
      total += w;
    }

    let pick = this.rng() * total;
    for (const entry of weights) {
      pick -= entry.w;
      if (pick <= 0) return entry.sym;
    }
    return REGULAR_SYMBOLS[0] ?? 'shoyu';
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

  /** Returns regular symbols still needed for incomplete stage order goals. */
  neededSymbols(): RegularSymbol[] {
    const out: RegularSymbol[] = [];
    for (const g of this.goals) {
      if (g.goal.kind === 'symbol' && g.goal.symbol !== undefined && g.current < g.goal.target) {
        out.push(g.goal.symbol);
      }
    }
    return out;
  }

  isStageCleared(): boolean {
    return this.goals.every((g) => g.current >= g.goal.target);
  }

  private addPoints(pts: number): void {
    if (pts <= 0) return;
    this.score += pts;
    this.stagePoints += pts;
    for (const gp of this.goals) {
      if (gp.goal.kind === 'points') {
        gp.current = Math.min(gp.goal.target, this.stagePoints);
      }
    }
  }

  private recordSymbolServed(sym: SymbolId, count: number): void {
    if (count <= 0) return;
    for (const gp of this.goals) {
      if (gp.goal.kind === 'symbol' && gp.goal.symbol === sym) {
        gp.current = Math.min(gp.goal.target, gp.current + count);
      }
    }
  }

  private recordObstacleCleared(kind: ObstacleKind): void {
    for (const gp of this.goals) {
      if (gp.goal.kind === 'obstacle' && gp.goal.obstacle === kind) {
        gp.current = Math.min(gp.goal.target, gp.current + 1);
      }
    }
  }

  /** Execute one base-game Shokkenki pull (consumes 1 pull, evaluates cascades & pot pops). */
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
        const newSym = this.rollSymbol(c, false);
        cell.symbol = newSym;
        cell.mult = 1;
        cell.double = false;
      }
    }

    this.clearHolds();

    // Gentle pity nudge on final 2 pulls so late-stage clutch moments stay exciting.
    if (this.pullsLeft <= 2 && this.findPaylineHits(this.grid).length === 0) {
      const targetSym = this.neededSymbols()[0] ?? this.stage.featured[0] ?? 'shoyu';
      let canNudge = true;
      for (let c = 0; c < 3; c += 1) {
        const cell = this.grid[1]?.[c];
        if (!cell || cell.obstacle === 'soldout') canNudge = false;
      }
      if (canNudge && this.rng() < 0.55) {
        for (let c = 0; c < 3; c += 1) {
          const cell = this.grid[1]?.[c];
          if (cell) cell.symbol = targetSym;
        }
      }
    }

    const landedGrid = cloneGrid(this.grid);

    // 1) Collect pot feeds from bonus symbols that landed on the reels
    const potFeeds: PotFeed[] = [];
    let totalPoints = 0;
    let bonusSymbolsLanded = 0;
    for (let r = 0; r < BASE_ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = this.grid[r]?.[c];
        if (!cell || cell.obstacle === 'soldout') continue;
        const meta = SYMBOL_MAP[cell.symbol];
        if (meta.pot !== undefined) {
          bonusSymbolsLanded += 1;
          const gain = Math.round((20 + Math.floor(this.rng() * 10)) * this.level.potRate);
          this.pots[meta.pot] = Math.min(POT_MAX, this.pots[meta.pot] + gain);
          potFeeds.push({ row: r, col: c, pot: meta.pot, amount: gain });
          totalPoints += 45;
          this.tamaMeter = Math.min(TAMA_METER_MAX, this.tamaMeter + 7);
        }
      }
    }
    if (bonusSymbolsLanded >= 3) {
      totalPoints += bonusSymbolsLanded * 70;
    }
    this.addPoints(totalPoints);

    // 2) Resolve payline wins + cascading gravity refills
    const cascades = this.resolveCascades(true);
    for (const step of cascades) {
      totalPoints += step.points;
    }

    // 3) Dry pull steam spread on steamSpreads stages
    let steamSpawned: readonly [number, number] | null = null;
    if (cascades.length === 0 && bonusSymbolsLanded === 0 && this.stage.steamSpreads) {
      steamSpawned = this.spreadSteam();
    }

    // 4) Check for 3-Pot Metamorphic BROTH LINK trigger!
    const triggeredPots = this.isStageCleared()
      ? []
      : this.checkPotTrigger(potFeeds, bonusSymbolsLanded);
    if (triggeredPots.length > 0) {
      this.startBrothLink(triggeredPots);
    }

    const stageCleared = this.isStageCleared();
    const outOfPulls = !stageCleared && this.pullsLeft <= 0 && triggeredPots.length === 0;

    return {
      spunCols,
      landedGrid,
      potFeeds,
      cascades,
      totalPoints,
      steamSpawned,
      triggeredPots,
      stageCleared,
      outOfPulls,
    };
  }

  /**
   * Bankable power-up: TAMA TOSS!
   * Consumes the full Tama-chan Meter, tosses 3-4 glowing Golden Dashi Orbs onto the cabinet
   * to smash obstacles, plant Golden Wild Tickets & needed bowls, charge Red Pot,
   * and trigger a free cascade!
   */
  fireTamaToss(): TamaTossOutcome | null {
    if (!this.tamaReady || this.isStageCleared()) return null;
    this.tamaMeter = 0;

    const targets: TamaTossTarget[] = [];
    const chosen = new Set<string>();
    const needed = this.neededSymbols()[0] ?? this.stage.featured[0] ?? 'shoyu';

    // 1) First prioritize smashing up to 2 obstacles (soldout / frost / steam)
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
      this.recordObstacleCleared(obs);
      cell.symbol = 'ticket';
      cell.mult = 2;
      chosen.add(keyOf(r, c));
      targets.push({ row: r, col: c, action: 'smash', newSymbol: 'ticket' });
    }

    // 2) Guarantee a spicy center-row synergy (up to 4 total Dashi Orbs)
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
      if (cell.obstacle !== null) {
        this.recordObstacleCleared(cell.obstacle);
        cell.obstacle = null;
      }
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
    const cascades = this.resolveCascades(false);
    let totalPoints = 150;
    this.addPoints(150);
    for (const step of cascades) {
      totalPoints += step.points;
    }

    const triggeredPots = this.isStageCleared()
      ? []
      : this.checkPotTrigger([{ row: 1, col: 2, pot: 'red', amount: 28 }], 1);
    if (triggeredPots.length > 0) {
      this.startBrothLink(triggeredPots);
    }

    return {
      targets,
      gridAfterThrow,
      cascades,
      totalPoints,
      triggeredPots,
      stageCleared: this.isStageCleared(),
    };
  }

  /** Evaluate all 9 paylines on a 5x3 grid. */
  findPaylineHits(grid: Cell[][]): LineHit[] {
    const hits: LineHit[] = [];

    for (let li = 0; li < PAYLINES.length; li += 1) {
      const line = PAYLINES[li];
      if (!line) continue;

      let baseSym: RegularSymbol | null = null;
      const matched: [number, number][] = [];
      let multProduct = 1;
      let doubleBonus = 0;

      for (let c = 0; c < COLS; c += 1) {
        const r = line[c] ?? 0;
        const cell = grid[r]?.[c];
        if (!cell || cell.obstacle === 'soldout') break;

        const meta = SYMBOL_MAP[cell.symbol];
        if (meta.isWild) {
          matched.push([r, c]);
          multProduct *= Math.max(1, cell.mult);
          if (cell.double) doubleBonus += 1;
          continue;
        }
        if (meta.pot !== undefined) break;

        const reg = cell.symbol as RegularSymbol;
        if (baseSym === null) {
          baseSym = reg;
          matched.push([r, c]);
          multProduct *= Math.max(1, cell.mult);
          if (cell.double) doubleBonus += 1;
        } else if (reg === baseSym) {
          matched.push([r, c]);
          multProduct *= Math.max(1, cell.mult);
          if (cell.double) doubleBonus += 1;
        } else {
          break;
        }
      }

      if (matched.length >= 3) {
        const sym: RegularSymbol = baseSym ?? this.stage.featured[0] ?? 'tantan';
        const meta = SYMBOL_MAP[sym];
        const countFactor = matched.length === 3 ? 1 : matched.length === 4 ? 2.4 : 5.5;
        const doubleFactor = 1 + doubleBonus * 0.5;
        const pts = Math.round(meta.pay3 * countFactor * multProduct * doubleFactor);
        hits.push({
          lineIndex: li,
          symbol: sym,
          count: matched.length,
          cells: matched,
          multiplier: multProduct,
          points: pts,
        });
      }
    }

    return hits;
  }

  /** Run cascading clears + gravity refills until no more paylines hit. */
  private resolveCascades(chargeMeter = true): CascadeStep[] {
    const steps: CascadeStep[] = [];
    const maxCascades = 6;

    for (let chain = 1; chain <= maxCascades; chain += 1) {
      const hits = this.findPaylineHits(this.grid);
      if (hits.length === 0) break;

      const before = cloneGrid(this.grid);
      const chainMult = 1 + (chain - 1) * 0.5;
      if (chain > this.bestChain) this.bestChain = chain;

      const poppedMap = new Map<string, [number, number]>();
      const servedCounts = new Map<SymbolId, number>();
      let stepPoints = 0;

      for (const hit of hits) {
        stepPoints += Math.round(hit.points * chainMult);
        for (const [r, c] of hit.cells) {
          const k = keyOf(r, c);
          if (!poppedMap.has(k)) {
            poppedMap.set(k, [r, c]);
            const cell = this.grid[r]?.[c];
            if (cell) {
              const qty = cell.double ? 2 : 1;
              const targetSym = cell.symbol === 'ticket' ? hit.symbol : cell.symbol;
              servedCounts.set(targetSym, (servedCounts.get(targetSym) ?? 0) + qty);
            }
          }
        }
      }

      for (const [sym, qty] of servedCounts.entries()) {
        this.recordSymbolServed(sym, qty);
      }

      const clearedObstacles: ClearedObstacle[] = [];
      const crackedKeys = new Set<string>();
      const dirs: readonly [number, number][] = [
        [0, 0],
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [r, c] of poppedMap.values()) {
        for (const [dr, dc] of dirs) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr >= BASE_ROWS || nc < 0 || nc >= COLS) continue;
          const nk = keyOf(nr, nc);
          if (crackedKeys.has(nk)) continue;
          const target = this.grid[nr]?.[nc];
          if (target && target.obstacle !== null) {
            const obs = target.obstacle;
            target.obstacle = null;
            crackedKeys.add(nk);
            clearedObstacles.push({ row: nr, col: nc, kind: obs });
            this.recordObstacleCleared(obs);
            stepPoints += 80;
            if (obs === 'frost') {
              this.pots.red = Math.min(POT_MAX, this.pots.red + 16);
            }
          }
        }
      }

      const forgedWilds: ForgedWild[] = [];
      const forgedSet = new Set<string>();
      const bestHit = hits.reduce((a, b) => (b.count > a.count ? b : a));
      if (bestHit.count >= 4 || chain >= 2) {
        const anchor = bestHit.cells[Math.floor(bestHit.cells.length / 2)];
        if (anchor) {
          const [fr, fc] = anchor;
          const mult = bestHit.count >= 5 || chain >= 3 ? 3 : 2;
          forgedSet.add(keyOf(fr, fc));
          forgedWilds.push({ row: fr, col: fc, mult });
        }
      }

      if (chargeMeter) {
        this.tamaMeter = Math.min(TAMA_METER_MAX, this.tamaMeter + 18 + (chain - 1) * 14);
      }
      this.addPoints(stepPoints);

      for (let c = 0; c < COLS; c += 1) {
        const kept: { symbol: SymbolId; mult: number; double: boolean }[] = [];
        for (let r = BASE_ROWS - 1; r >= 0; r -= 1) {
          const k = keyOf(r, c);
          const cell = this.grid[r]?.[c];
          if (!cell) continue;
          if (forgedSet.has(k)) {
            const fw = forgedWilds.find((w) => w.row === r && w.col === c);
            kept.push({ symbol: 'ticket', mult: fw?.mult ?? 2, double: false });
          } else if (!poppedMap.has(k)) {
            kept.push({ symbol: cell.symbol, mult: cell.mult, double: cell.double });
          }
        }
        while (kept.length < BASE_ROWS) {
          const sym = this.rollSymbol(c, chain >= 3);
          kept.push({ symbol: sym, mult: 1, double: false });
        }
        for (let r = BASE_ROWS - 1; r >= 0; r -= 1) {
          const item = kept[BASE_ROWS - 1 - r];
          const cell = this.grid[r]?.[c];
          if (item && cell) {
            cell.symbol = item.symbol;
            cell.mult = item.mult;
            cell.double = item.double;
          }
        }
      }

      steps.push({
        chain,
        before,
        hits,
        clearedCells: Array.from(poppedMap.values()),
        clearedObstacles,
        forgedWilds,
        points: stepPoints,
        after: cloneGrid(this.grid),
      });
    }

    return steps;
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

  /**
   * 3-Pot metamorphic trigger logic!
   * Any pot at 100% ALWAYS pops; pots >= POT_HOT (65%) can pop early ("LUCK HAS ARRIVED!").
   * When any pot pops, other hot pots can join in for DOUBLE / TRIPLE BROTH LINK!
   */
  private checkPotTrigger(feeds: PotFeed[], bonusSymbolsLanded: number): PotColor[] {
    const fedPots = new Set<PotColor>(feeds.map((f) => f.pot));
    const popped = new Set<PotColor>();
    const allColors: readonly PotColor[] = ['red', 'blue', 'gold'];

    for (const color of allColors) {
      if (this.pots[color] >= POT_MAX) {
        popped.add(color);
      } else if (fedPots.has(color) && this.pots[color] >= POT_HOT) {
        const earlyChance = ((this.pots[color] - POT_HOT) / (POT_MAX - POT_HOT)) * 0.45 + 0.14;
        if (this.rng() < earlyChance) {
          popped.add(color);
        }
      }
    }

    if (bonusSymbolsLanded >= 4 && popped.size === 0) {
      for (const color of fedPots) popped.add(color);
    }

    if (popped.size === 0) return [];

    for (const color of allColors) {
      if (popped.has(color)) continue;
      if (this.pots[color] >= 85 || (this.pots[color] >= POT_HOT && this.rng() < 0.55)) {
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

    // TAMA-CHAN FEATURE (Red Pot): Tokyo's lucky mascot tosses 1-2 Golden Dashi Orbs onto the board!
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

    if (needed.length > 0 && roll < 0.68) {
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
          this.recordObstacleCleared(cell.obstacle);
          cell.obstacle = null;
          cleared += 1;
        }
      }
    }

    this.addPoints(b.totalWon);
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
