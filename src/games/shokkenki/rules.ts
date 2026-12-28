/**
 * Pure simulation engine for Shokkenki! (Ramen Machine-Builder).
 * - Zero DOM dependencies so it is deterministically unit-testable.
 * - NO drop-down gravity (distinct from Sakescade): winning buttons LOCK IN PLACE
 *   and unlocked slots spin mechanically IN PLACE on automatic free Sticky-Win Respins.
 * - Unified goal: hit each Tokyo ramen shop's escalating Yen Tab (¥) within its pull budget,
 *   then draft 1 of 3 permanent Machine Upgrades to build a high-synergy combo engine.
 * - Every payout — All-Ways wins, installed synergies, Tama Toss, and the 5x6 Broth Link
 *   FREE BONUS — feeds real ¥ directly into the active shop's Yen Tab!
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
  type ShokkenkiLevel,
  type SymbolId,
} from './config';
import { STAGES, type ObstacleKind, type StageDef } from './stages';
import { UPGRADES, UPGRADE_MAP, type UpgradeCategory, type UpgradeId } from './upgrades';

export interface Cell {
  symbol: SymbolId;
  /** Wild / stamp multiplier (1 normal, 2 or 3 on stamped Golden Ticket wilds). */
  mult: number;
  /** True when boosted by Oomori / double effect. */
  double: boolean;
  /** Mechanical cabinet obstacle sitting on this button, if any. */
  obstacle: ObstacleKind | null;
}

export interface LineHit {
  lineIndex: number;
  symbol: SymbolId;
  count: number;
  cells: readonly (readonly [number, number])[];
  multiplier: number;
  /** Yen earned by this All-Ways hit (already includes Shop Special +50% if applicable). */
  points: number;
  isSpecial: boolean;
}

export interface ClearedObstacle {
  row: number;
  col: number;
  kind: ObstacleKind;
}

export interface PotFeed {
  row: number;
  col: number;
  pot: PotColor;
  amount: number;
}

export interface StampedWild {
  row: number;
  col: number;
  mult: number;
}

/** One visible machine-upgrade synergy trigger firing on the cabinet! */
export interface SynergyProc {
  upgradeId: UpgradeId;
  tag: string;
  bonusYen: number;
  cells: readonly (readonly [number, number])[];
}

/**
 * One step of a Sticky-Win Lock & Respin chain (NO drop-down gravity!).
 * Winning buttons stay locked in their exact slots; unlocked buttons spin IN PLACE.
 */
export interface RespinStep {
  step: number;
  grid: Cell[][];
  lockedCells: readonly (readonly [number, number])[];
  newlyLocked: readonly (readonly [number, number])[];
  spunCells: readonly (readonly [number, number])[];
  hits: readonly LineHit[];
  clearedObstacles: readonly ClearedObstacle[];
  potFeeds: readonly PotFeed[];
  stampedWild: StampedWild | null;
  stepPoints: number;
}

export interface SpinOutcome {
  spunCols: readonly number[];
  landedGrid: Cell[][];
  potFeeds: readonly PotFeed[];
  respins: RespinStep[];
  synergies: readonly SynergyProc[];
  totalPoints: number;
  steamSpawned: readonly [number, number] | null;
  triggeredPots: readonly PotColor[];
  stageCleared: boolean;
  outOfPulls: boolean;
}

export interface TamaTossTarget {
  row: number;
  col: number;
  action: 'smash' | 'wild' | 'special';
  symbol: SymbolId;
}

export interface TamaTossOutcome {
  targets: readonly TamaTossTarget[];
  gridAfterThrow: Cell[][];
  respins: RespinStep[];
  synergies: readonly SynergyProc[];
  totalPoints: number;
  triggeredPots: readonly PotColor[];
  stageCleared: boolean;
}

export interface BonusTile {
  kind: 'prize' | 'jackpot' | 'extra_spin';
  symbol: SymbolId;
  value: number;
  tier?: JackpotTier;
  double: boolean;
  fresh: boolean;
}

export interface BrothLinkState {
  activePots: readonly PotColor[];
  rows: number;
  respinsLeft: number;
  maxRespins: number;
  cells: (BonusTile | null)[][];
  totalWon: number;
  finished: boolean;
  jackpotHit: JackpotTier | null;
  /** Payout multiplier from installed BROTH TURBO upgrade (1 or 1.6). */
  yenMult: number;
}

export interface BonusSpinOutcome {
  lockedNew: readonly { row: number; col: number; tile: BonusTile }[];
  tamaOrbs: readonly { row: number; col: number; value: number }[];
  extraSpinsAdded: number;
  grandAwarded: boolean;
  finished: boolean;
  payoutTotal: number;
}

function cloneGrid(grid: Cell[][]): Cell[][] {
  return grid.map((row) => row.map((c) => ({ ...c })));
}

function keyOf(r: number, c: number): string {
  return `${String(r)},${String(c)}`;
}

const BASE_WEIGHTS: Readonly<Record<SymbolId, number>> = {
  shoyu: 16,
  miso: 15,
  yuzu: 13,
  tantan: 13,
  egg: 15,
  nori: 13,
  menma: 13,
  gyoza: 14,
  ticket: 5,
  orb: 4.5,
  gem: 4,
  coin: 4,
};

export const MAX_UPGRADES = 5;
export const UPGRADE_COST = 700;
export const REROLL_COST = 300;
export const EXTRA_PULLS_COST = 450;

export interface HoldAnalysis {
  /** Concise tactical hint / live payout readout for the PULL! button & ticket. */
  hint: string;
  /** Highlighted cell badges ("EGG 2X") currently active on the board before pulling. */
  boostedCells: ReadonlyMap<string, string>;
  /** Columns recommended to HOLD when the player hasn't held anything yet. */
  suggestedCols: readonly number[];
}

export class Cabinet {
  readonly level: ShokkenkiLevel;
  private readonly rng: () => number;

  stageIndex = 0;
  /** Cumulative Yen earned across the whole Tokyo run (final leaderboard score). */
  score = 0;
  /** Yen earned inside the current shop toward `stage.tab`. */
  shopYen = 0;
  /** Spendable surplus Yen (overflow past tabs + spare-pull tips) for the Upgrade Shop! */
  wallet = 0;
  pullsLeft = 0;
  bestChain = 0;
  totalBonuses = 0;
  tamaMeter = 0;

  /** Permanently installed Ramen Machine Upgrades (max 5). */
  upgrades: UpgradeId[] = [];
  /** Current 3-card Upgrade Shop choices offered between shops (empty during play). */
  draftChoices: UpgradeId[] = [];
  draftFreePicked = false;
  draftPullsBought = false;
  private nextShopExtraPulls = 0;
  private surplusBanked = false;

  pots: Record<PotColor, number> = { red: 35, blue: 25, gold: 25 };
  holds: boolean[] = Array.from({ length: COLS }, () => false);
  grid: Cell[][] = [];
  bonus: BrothLinkState | null = null;

  constructor(level: ShokkenkiLevel, rng: () => number = Math.random) {
    this.level = level;
    this.rng = rng;
    this.loadStage(0);
  }

  get stage(): StageDef {
    return STAGES[this.stageIndex] ?? STAGES[STAGES.length - 1] ?? STAGES[0];
  }

  get totalStages(): number {
    return STAGES.length;
  }

  get isLastStage(): boolean {
    return this.stageIndex >= STAGES.length - 1;
  }

  get maxHolds(): number {
    return this.hasUpgrade('clutch_hold') ? 3 : MAX_HOLDS;
  }

  get holdCount(): number {
    let n = 0;
    for (const h of this.holds) if (h) n += 1;
    return n;
  }

  get tamaReady(): boolean {
    return this.tamaMeter >= TAMA_METER_MAX && this.bonus === null;
  }

  get finalScore(): number {
    return Math.round(this.score * this.level.m);
  }

  hasUpgrade(id: UpgradeId): boolean {
    return this.upgrades.includes(id);
  }

  isHotSlot(r: number, c: number): boolean {
    for (const [hr, hc] of this.stage.hotSlots) {
      if (hr === r && hc === c) return true;
    }
    return false;
  }

  loadStage(index: number): void {
    this.stageIndex = Math.max(0, Math.min(STAGES.length - 1, index));
    const st = this.stage;
    const kaedamaBonus = this.hasUpgrade('kaedama_refill') ? 2 : 0;
    this.shopYen = 0;
    this.surplusBanked = false;
    this.pullsLeft = Math.max(
      5,
      st.pulls + this.level.pullBonus + kaedamaBonus + this.nextShopExtraPulls,
    );
    this.nextShopExtraPulls = 0;
    this.holds = Array.from({ length: COLS }, () => false);
    this.bonus = null;
    this.draftChoices = [];
    this.draftFreePicked = false;
    this.draftPullsBought = false;

    if (this.hasUpgrade('broth_turbo')) {
      this.pots.red = Math.max(this.pots.red, 55);
      this.pots.blue = Math.max(this.pots.blue, 55);
      this.pots.gold = Math.max(this.pots.gold, 55);
    } else if (index === 0) {
      this.pots = { red: 35, blue: 25, gold: 25 };
    }

    this.grid = Array.from({ length: BASE_ROWS }, () =>
      Array.from({ length: COLS }, (_, c) => ({
        symbol: this.rollSymbol(c, true),
        mult: 1,
        double: false,
        obstacle: null,
      })),
    );

    for (const ob of st.obstacles) {
      const cell = this.grid[ob.row]?.[ob.col];
      if (cell) cell.obstacle = ob.kind;
    }

    // Seed an inviting starting board (no instant win, but strong 2-reel HOLD setups!)
    for (let guard = 0; guard < 10 && this.findPaylineHits(this.grid).length > 0; guard += 1) {
      const mid = this.grid[1]?.[2];
      if (mid) mid.symbol = this.rollSymbol(2, true);
    }
    const r1 = this.grid[1];
    if (r1?.[0] && r1[1] && r1[0].obstacle === null && r1[1].obstacle === null) {
      r1[0].symbol = st.special;
      r1[1].symbol = st.special;
      if (r1[2]?.symbol === st.special) {
        r1[2].symbol = st.special === 'egg' ? 'nori' : 'egg';
      }
    }
  }

  /** Toggle HOLD on a reel column (up to maxHolds = 2, or 3 with 3-REEL HOLD upgrade). */
  toggleHold(col: number): boolean {
    if (col < 0 || col >= COLS || this.bonus !== null) return false;
    if (this.holds[col] === true) {
      this.holds[col] = false;
      return true;
    }
    if (this.holdCount >= this.maxHolds) return false;
    this.holds[col] = true;
    return true;
  }

  clearHolds(): void {
    for (let c = 0; c < COLS; c += 1) this.holds[c] = false;
  }

  /** Roll a symbol using the shokkenki's live custom button pool (base + shop special + installed upgrades!). */
  rollSymbol(col: number, opening = false): SymbolId {
    const weights: Partial<Record<SymbolId, number>> = { ...BASE_WEIGHTS };
    const special = this.stage.special;
    weights[special] = (weights[special] ?? 14) + 9;

    for (const upId of this.upgrades) {
      const def = UPGRADE_MAP[upId];
      if (!def.poolBoost) continue;
      for (const boost of def.poolBoost) {
        weights[boost.symbol] = (weights[boost.symbol] ?? 10) + boost.weight;
      }
    }

    if (opening) {
      weights.ticket = 0;
      weights.orb = 0;
      weights.gem = 0;
      weights.coin = 0;
    } else if (col === 0) {
      // Keep column 0 focused on readable regular symbols & wilds for clean All-Ways starts
      weights.orb = (weights.orb ?? 4) * 0.6;
      weights.gem = (weights.gem ?? 4) * 0.6;
      weights.coin = (weights.coin ?? 4) * 0.6;
    }

    const entries = Object.entries(weights) as [SymbolId, number][];
    let total = 0;
    for (const [, w] of entries) total += Math.max(0, w);

    let r = this.rng() * total;
    for (const [sym, w] of entries) {
      const ww = Math.max(0, w);
      r -= ww;
      if (r <= 0) return sym;
    }
    return special;
  }

  isStageCleared(): boolean {
    return this.shopYen >= this.stage.tab;
  }

  /** Bank surplus Yen earned above this shop's tab into the spendable Upgrade Wallet (once per shop). */
  bankSurplusYen(): number {
    if (this.surplusBanked || !this.isStageCleared()) return 0;
    this.surplusBanked = true;
    const surplus = Math.max(0, this.shopYen - this.stage.tab);
    this.wallet += surplus;
    return surplus;
  }

  /** True if the player can still afford a reroll, extra upgrade, or +2 pulls in the Upgrade Shop. */
  canAffordAnyShopAction(): boolean {
    const canMoreUpgrades = this.upgrades.length < MAX_UPGRADES;
    const canBuyUpgrade =
      canMoreUpgrades && this.draftChoices.length > 0 && this.wallet >= UPGRADE_COST;
    const canReroll = canMoreUpgrades && this.wallet >= REROLL_COST;
    const canBuyPulls = !this.draftPullsBought && this.wallet >= EXTRA_PULLS_COST;
    return canBuyUpgrade || canReroll || canBuyPulls;
  }

  /** Build 3 distinct unowned upgrade choices for the between-shop Upgrade Shop. */
  prepareDraft(): readonly UpgradeId[] {
    this.bankSurplusYen();
    this.draftFreePicked = false;
    this.draftPullsBought = false;
    return this.rollDraftChoices();
  }

  private rollDraftChoices(): readonly UpgradeId[] {
    const unowned = UPGRADES.filter((u) => !this.hasUpgrade(u.id));
    if (unowned.length <= 3) {
      this.draftChoices = unowned.map((u) => u.id);
      return this.draftChoices;
    }

    const pickOne = (pool: typeof unowned, chosen: Set<UpgradeId>): UpgradeId | null => {
      const avail = pool.filter((u) => !chosen.has(u.id));
      if (avail.length === 0) return null;
      const pick = avail[Math.floor(this.rng() * avail.length)];
      if (!pick) return null;
      chosen.add(pick.id);
      return pick.id;
    };

    const chosen = new Set<UpgradeId>();
    const cats: readonly UpgradeCategory[] = ['BROTH', 'TOPPING', 'MACHINE'];
    const result: UpgradeId[] = [];

    for (const cat of cats) {
      const id = pickOne(
        unowned.filter((u) => u.category === cat),
        chosen,
      );
      if (id !== null) result.push(id);
    }
    while (result.length < 3) {
      const id = pickOne(unowned, chosen);
      if (id === null) break;
      result.push(id);
    }

    this.draftChoices = result;
    return this.draftChoices;
  }

  /** Spend ¥300 from Wallet to reroll 3 fresh upgrade choices in the Upgrade Shop! */
  rerollDraft(): boolean {
    if (this.wallet < REROLL_COST || this.upgrades.length >= MAX_UPGRADES) return false;
    this.wallet -= REROLL_COST;
    this.rollDraftChoices();
    return true;
  }

  /** Spend ¥450 from Wallet to start the next shop with +2 extra pulls! */
  buyExtraPulls(): boolean {
    if (this.draftPullsBought || this.wallet < EXTRA_PULLS_COST) return false;
    this.wallet -= EXTRA_PULLS_COST;
    this.draftPullsBought = true;
    this.nextShopExtraPulls += 2;
    return true;
  }

  /**
   * Take an upgrade in the Upgrade Shop:
   * - First pick per shop is FREE (`draftFreePicked = true`).
   * - Additional picks cost `UPGRADE_COST` (¥700) from `wallet` if you have open slots (< 5).
   * Does NOT advance the stage; call `finishDraftAndAdvance()` when leaving the shop.
   */
  buyOrDraftUpgrade(id: UpgradeId): 'free' | 'bought' | null {
    if (this.hasUpgrade(id) || this.upgrades.length >= MAX_UPGRADES) return null;
    if (!this.draftFreePicked) {
      this.draftFreePicked = true;
      this.upgrades.push(id);
      this.draftChoices = this.draftChoices.filter((c) => c !== id);
      return 'free';
    }
    if (this.wallet < UPGRADE_COST) return null;
    this.wallet -= UPGRADE_COST;
    this.upgrades.push(id);
    this.draftChoices = this.draftChoices.filter((c) => c !== id);
    return 'bought';
  }

  /** Leave the Upgrade Shop and start the next Tokyo ramen shop! */
  finishDraftAndAdvance(): void {
    this.draftChoices = [];
    if (!this.isLastStage) {
      this.loadStage(this.stageIndex + 1);
    }
  }

  /** Convenience helper: install an upgrade and immediately advance to the next shop. */
  installUpgrade(id: UpgradeId): boolean {
    if (this.hasUpgrade(id) || this.upgrades.length >= MAX_UPGRADES) return false;
    this.upgrades.push(id);
    this.finishDraftAndAdvance();
    return true;
  }

  /** Skip the free upgrade to collect +¥500 straight into Wallet & Score, then advance. */
  skipDraft(): number {
    const tip = 500;
    this.score += tip;
    this.wallet += tip;
    this.finishDraftAndAdvance();
    return tip;
  }

  /**
   * Real-time tactical board analyzer for player clarity & HOLD strategy!
   * Inspects live board, HOT 2X slots, active synergies (e.g. SOFT AJITAMA), and held columns.
   */
  analyzeHolds(): HoldAnalysis {
    const boostedCells = new Map<string, string>();
    const special = this.stage.special;

    // Highlight live SOFT AJITAMA adjacency boosts right on the board before pulling!
    if (this.hasUpgrade('soft_ajitama')) {
      const dirs: readonly [number, number][] = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (let r = 0; r < BASE_ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const cell = this.grid[r]?.[c];
          if (!cell || cell.obstacle === 'soldout' || !SYMBOL_MAP[cell.symbol].isBowl) continue;
          for (const [dr, dc] of dirs) {
            const nb = this.grid[r + dr]?.[c + dc];
            if (nb && nb.obstacle !== 'soldout' && nb.symbol === 'egg') {
              boostedCells.set(keyOf(r, c), 'EGG 2X');
              break;
            }
          }
        }
      }
    }

    const colHasSym = (c: number, sym: SymbolId): boolean => {
      for (let r = 0; r < BASE_ROWS; r += 1) {
        const cell = this.grid[r]?.[c];
        if (!cell || cell.obstacle === 'soldout') continue;
        if (cell.symbol === sym || SYMBOL_MAP[cell.symbol].isWild) return true;
      }
      return false;
    };

    const colHasHot = (c: number, sym: SymbolId): boolean => {
      for (let r = 0; r < BASE_ROWS; r += 1) {
        const cell = this.grid[r]?.[c];
        if (!cell || cell.obstacle === 'soldout') continue;
        if ((cell.symbol === sym || SYMBOL_MAP[cell.symbol].isWild) && this.isHotSlot(r, c)) {
          return true;
        }
      }
      return false;
    };

    const colFullyBlocked = (c: number): boolean => {
      for (let r = 0; r < BASE_ROWS; r += 1) {
        if (this.grid[r]?.[c]?.obstacle !== 'soldout') return false;
      }
      return true;
    };

    // Find best 2-col or 3-col left-to-right setup currently on the board
    let bestSym: SymbolId | null = null;
    let bestScore = -1;
    let bestPrefix = 0;

    for (const sym of REGULAR_SYMBOLS) {
      if (!colHasSym(0, sym)) continue;
      let prefix = 1;
      for (let c = 1; c < COLS; c += 1) {
        if (colHasSym(c, sym)) prefix += 1;
        else break;
      }
      if (prefix < 2) continue;
      const specMult = sym === special ? 1.5 : 1;
      const hotMult = colHasHot(0, sym) || colHasHot(1, sym) ? 2 : 1;
      const sc = SYMBOL_MAP[sym].pay3 * prefix * specMult * hotMult;
      if (sc > bestScore) {
        bestScore = sc;
        bestSym = sym;
        bestPrefix = prefix;
      }
    }

    const heldCols: number[] = [];
    for (let c = 0; c < COLS; c += 1) {
      if (this.holds[c] === true) heldCols.push(c);
    }

    if (heldCols.length === 0) {
      if (bestSym !== null && bestPrefix >= 2) {
        const lbl = SYMBOL_MAP[bestSym].shortLabel;
        const suffix = bestSym === special ? ' 1.5X' : '';
        return {
          hint: `TIP: HOLD 1+2 (${lbl}${suffix})`,
          boostedCells,
          suggestedCols: [0, 1],
        };
      }
      // Otherwise suggest holding whichever column has a HOT 2X slot or Shop Special
      const firstHot = this.stage.hotSlots[0];
      if (firstHot) {
        const hc = firstHot[1];
        return {
          hint: `TIP: HOLD COL ${String(hc + 1)} (HOT 2X)`,
          boostedCells,
          suggestedCols: [hc],
        };
      }
      return {
        hint: 'TAP REELS TO HOLD',
        boostedCells,
        suggestedCols: [],
      };
    }

    // Check if held columns alone already guarantee a 3+ reel All-Ways match!
    const heldPrefix = heldCols.includes(0) && heldCols.includes(1);
    if (heldPrefix && heldCols.includes(2)) {
      const hits = this.findPaylineHits(this.grid);
      const top = hits[0];
      if (top) {
        return {
          hint: `LOCKED ${SYMBOL_MAP[top.symbol].shortLabel} · EST +¥${top.points.toLocaleString()}!`,
          boostedCells,
          suggestedCols: [],
        };
      }
    }

    if (heldPrefix && bestSym !== null) {
      if (colFullyBlocked(2)) {
        return {
          hint: 'COL 3 SOLD OUT · USE TAMA!',
          boostedCells,
          suggestedCols: [],
        };
      }
      const lbl = SYMBOL_MAP[bestSym].shortLabel;
      const hotBonus = colHasHot(0, bestSym) || colHasHot(1, bestSym) ? ' (HOT 2X!)' : '!';
      return {
        hint: `${lbl} x2 HELD · HIT COL 3${hotBonus}`,
        boostedCells,
        suggestedCols: [],
      };
    }

    return {
      hint: `HELD ${String(heldCols.length)}/${String(this.maxHolds)} · MATCH LEFT->RIGHT`,
      boostedCells,
      suggestedCols: [],
    };
  }

  /** Collect pot feeds from bonus symbols on a given set of cells (or full board). */
  private collectPotFeeds(cellsToScan: readonly (readonly [number, number])[]): {
    feeds: PotFeed[];
    yen: number;
  } {
    const feeds: PotFeed[] = [];
    let yen = 0;
    for (const [r, c] of cellsToScan) {
      const cell = this.grid[r]?.[c];
      if (!cell || cell.obstacle === 'soldout') continue;
      const pot = SYMBOL_MAP[cell.symbol].pot;
      if (!pot) continue;
      const amt = Math.round((16 + this.rng() * 9) * this.level.potRate);
      this.pots[pot] = Math.min(POT_MAX, this.pots[pot] + amt);
      feeds.push({ row: r, col: c, pot, amount: amt });
      yen += 90;
    }
    return { feeds, yen };
  }

  /**
   * Execute one shokkenki PULL:
   * - Held reels keep their exact buttons; unheld reels spin IN PLACE.
   * - Winning combinations trigger Sticky-Win Lock & Free-Respin (NO drop-down!).
   * - Every installed Machine Upgrade fires visible synergy procs to amplify your ¥ payout!
   */
  spin(): SpinOutcome | null {
    if (this.bonus !== null || this.pullsLeft <= 0 || this.isStageCleared()) return null;

    this.pullsLeft -= 1;
    const heldCountAtPull = this.holdCount;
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

    const landedGrid = cloneGrid(this.grid);

    // 1) Pot feeds from landing board
    const allCoords: [number, number][] = [];
    for (let r = 0; r < BASE_ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) allCoords.push([r, c]);
    }
    const initialPots = this.collectPotFeeds(allCoords);
    let totalYen = initialPots.yen;
    const allPotFeeds: PotFeed[] = [...initialPots.feeds];

    // 2) Sticky-Win Lock & Respin chain (NO falling/gravity!)
    const sticky = this.resolveStickyRespins(true);
    totalYen += sticky.yen;
    allPotFeeds.push(...sticky.potFeeds);

    // 3) Evaluate installed Ramen Machine Upgrade synergies!
    const synergies = this.evaluateSynergies(
      sticky.lastHits,
      sticky.lockedKeys,
      sticky.obstaclesCleared,
      sticky.yen,
      heldCountAtPull,
    );
    for (const proc of synergies) {
      totalYen += proc.bonusYen;
    }

    this.shopYen += totalYen;
    this.score += totalYen;

    // 4) Dry pull steam spread on steamSpreads stages
    let steamSpawned: readonly [number, number] | null = null;
    if (sticky.steps.length === 0 && initialPots.feeds.length === 0 && this.stage.steamSpreads) {
      steamSpawned = this.spreadSteam();
    }

    // 5) Check for 3-Pot Metamorphic BROTH LINK trigger (pays real ¥ into the shop tab!)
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
      synergies,
      totalPoints: totalYen,
      steamSpawned,
      triggeredPots,
      stageCleared,
      outOfPulls,
    };
  }

  /**
   * Bankable power-up: TAMA TOSS!
   * Smashes obstacles, stamps 2X/3X Golden Wilds & shop specials, charges Red Pot,
   * triggers a free Sticky-Win Respin chain, and pays real ¥ straight into the shop tab!
   */
  fireTamaToss(): TamaTossOutcome | null {
    if (!this.tamaReady || this.isStageCleared()) return null;
    this.tamaMeter = 0;

    const targets: TamaTossTarget[] = [];
    const chosen = new Set<string>();
    const special = this.stage.special;
    const wildMult = this.hasUpgrade('golden_printer') ? 3 : 2;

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
      if (!cell) continue;
      cell.obstacle = null;
      cell.symbol = 'ticket';
      cell.mult = wildMult;
      chosen.add(keyOf(r, c));
      targets.push({ row: r, col: c, action: 'smash', symbol: 'ticket' });
    }

    const candidates: [number, number][] = [
      [1, 1],
      [1, 2],
      [1, 0],
      [1, 3],
      [0, 1],
      [2, 2],
    ];
    for (const [r, c] of candidates) {
      if (targets.length >= 4) break;
      const k = keyOf(r, c);
      if (chosen.has(k)) continue;
      const cell = this.grid[r]?.[c];
      if (!cell) continue;
      const isWild = targets.length < 2;
      cell.obstacle = null;
      cell.symbol = isWild ? 'ticket' : special;
      cell.mult = isWild ? wildMult : 1;
      chosen.add(k);
      targets.push({
        row: r,
        col: c,
        action: isWild ? 'wild' : 'special',
        symbol: cell.symbol,
      });
    }

    this.pots.red = Math.min(POT_MAX, this.pots.red + 24);
    const gridAfterThrow = cloneGrid(this.grid);
    const sticky = this.resolveStickyRespins(false);

    const synergies = this.evaluateSynergies(
      sticky.lastHits,
      sticky.lockedKeys,
      sticky.obstaclesCleared + targets.filter((t) => t.action === 'smash').length,
      sticky.yen,
      0,
    );

    const tamaBonus = this.hasUpgrade('tama_bell') ? 500 : 180;
    let totalYen = tamaBonus + sticky.yen;
    for (const proc of synergies) totalYen += proc.bonusYen;

    this.shopYen += totalYen;
    this.score += totalYen;

    const triggeredPots = this.isStageCleared()
      ? []
      : this.checkPotTrigger(
          [{ row: 1, col: 2, pot: 'red', amount: 24 }, ...sticky.potFeeds],
          sticky.potFeeds.length + 1,
        );
    if (triggeredPots.length > 0) {
      this.startBrothLink(triggeredPots);
    }

    return {
      targets,
      gridAfterThrow,
      respins: sticky.steps,
      synergies,
      totalPoints: totalYen,
      triggeredPots,
      stageCleared: this.isStageCleared(),
    };
  }

  /**
   * Evaluate All-Ways Left-to-Right hits across the 5x3 shokkenki panel!
   * Any regular symbol appearing in 3+ consecutive columns starting at Col 0 wins
   * (skipping SOLD OUT flaps; Golden Ticket Wilds substitute and multiply!).
   */
  findPaylineHits(grid: Cell[][]): LineHit[] {
    const hits: LineHit[] = [];
    const special = this.stage.special;

    for (let sIdx = 0; sIdx < REGULAR_SYMBOLS.length; sIdx += 1) {
      const sym = REGULAR_SYMBOLS[sIdx];
      if (!sym) continue;

      let colsMatched = 0;
      let ways = 1;
      let multProduct = 1;
      let doubleBonus = 0;
      let hasNonWild = false;
      const matchedCells: [number, number][] = [];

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
          if (this.isHotSlot(r, col)) multProduct *= 2;
          if (cell.double) doubleBonus += 1;
        }
      }

      if (colsMatched >= 3 && hasNonWild) {
        const meta = SYMBOL_MAP[sym];
        const isSpecial = sym === special;
        const maxMult = this.hasUpgrade('golden_printer') ? 8 : 6;
        const cappedMult = Math.min(maxMult, multProduct);
        const countFactor = colsMatched === 3 ? 1 : colsMatched === 4 ? 1.8 : 3.0;
        const waysFactor = 1 + Math.min(4, ways - 1) * 0.15;
        const doubleFactor = 1 + doubleBonus * 0.4;
        const specialFactor = isSpecial ? 1.5 : 1;
        const yen = Math.round(
          meta.pay3 * countFactor * waysFactor * cappedMult * doubleFactor * specialFactor,
        );
        hits.push({
          lineIndex: sIdx,
          symbol: sym,
          count: colsMatched,
          cells: matchedCells,
          multiplier: cappedMult,
          points: yen,
          isSpecial,
        });
      }
    }

    return hits;
  }

  /**
   * STICKY-WIN LOCK & RESPIN ENGINE (zero drop-down!).
   * Winning buttons LOCK IN PLACE while unlocked buttons spin IN PLACE on free respins.
   */
  private resolveStickyRespins(chargeMeter: boolean): {
    steps: RespinStep[];
    yen: number;
    potFeeds: PotFeed[];
    lastHits: readonly LineHit[];
    lockedKeys: ReadonlySet<string>;
    obstaclesCleared: number;
  } {
    const initialHits = this.findPaylineHits(this.grid);
    if (initialHits.length === 0) {
      return {
        steps: [],
        yen: 0,
        potFeeds: [],
        lastHits: [],
        lockedKeys: new Set(),
        obstaclesCleared: 0,
      };
    }

    const steps: RespinStep[] = [];
    const lockedSet = new Set<string>();
    const extraPotFeeds: PotFeed[] = [];
    let obstacleYen = 0;
    let obstaclesCleared = 0;
    let potYen = 0;
    let wildsStamped = 0;
    let lastHits: LineHit[] = initialHits;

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
            obstaclesCleared += 1;
            obstacleYen += 100;
            if (obs === 'frost') {
              this.pots.red = Math.min(POT_MAX, this.pots.red + 18);
            }
          }
        }
      }
      return cracked;
    };

    const omakaseBoost = this.hasUpgrade('chef_omakase') ? 0.6 : 0;
    const tamaRate = this.hasUpgrade('tama_bell') ? 2 : 1;
    const maxWildStamps = this.hasUpgrade('golden_printer') ? 2 : 1;
    const maxSteps = 4;

    for (let stepNum = 1; stepNum <= maxSteps; stepNum += 1) {
      const spunCells: [number, number][] = [];
      let stepPotFeeds: PotFeed[] = [];

      if (stepNum > 1) {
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
        potYen += potRes.yen;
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

      if (stepNum > 1 && newlyLocked.length === 0) break;

      lastHits = hits;
      if (stepNum > this.bestChain) this.bestChain = stepNum;

      const clearedObstacles = crackAround(newlyLocked);

      let stampedWild: StampedWild | null = null;
      const bestHit = hits.reduce((a, b) => (b.count > a.count ? b : a));
      if (wildsStamped < maxWildStamps && (stepNum >= 2 || bestHit.count >= 4)) {
        const anchor = newlyLocked[0] ?? bestHit.cells[bestHit.cells.length - 1];
        if (anchor) {
          const [wr, wc] = anchor;
          const cell = this.grid[wr]?.[wc];
          if (cell && cell.mult < 3) {
            const mult = this.hasUpgrade('golden_printer') ? 3 : 2;
            cell.symbol = 'ticket';
            cell.mult = mult;
            wildsStamped += 1;
            stampedWild = { row: wr, col: wc, mult };
          }
        }
      }

      if (chargeMeter) {
        this.tamaMeter = Math.min(
          TAMA_METER_MAX,
          this.tamaMeter + (18 + (stepNum - 1) * 14) * tamaRate,
        );
      }

      const chainMult = 1 + (stepNum - 1) * (0.4 + omakaseBoost);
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

      if (lockedSet.size >= BASE_ROWS * COLS) break;
    }

    const finalStepYen = steps[steps.length - 1]?.stepPoints ?? 0;
    return {
      steps,
      yen: finalStepYen + obstacleYen + potYen,
      potFeeds: extraPotFeeds,
      lastHits,
      lockedKeys: lockedSet,
      obstaclesCleared,
    };
  }

  /**
   * Fire every installed Machine Upgrade that matches this spin's board state!
   * Returns structured SynergyProcs so the renderer can flash each combo right on the board.
   */
  private evaluateSynergies(
    hits: readonly LineHit[],
    lockedKeys: ReadonlySet<string>,
    obstaclesCleared: number,
    baseWinYen: number,
    heldCountAtPull: number,
  ): SynergyProc[] {
    if (this.upgrades.length === 0) return [];
    const procs: SynergyProc[] = [];

    const cellsOf = (sym: SymbolId): [number, number][] => {
      const out: [number, number][] = [];
      for (let r = 0; r < BASE_ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          const cell = this.grid[r]?.[c];
          if (cell && cell.obstacle !== 'soldout' && cell.symbol === sym) out.push([r, c]);
        }
      }
      return out;
    };

    const hitBySym = (sym: SymbolId): LineHit | undefined => hits.find((h) => h.symbol === sym);

    // 1. 3-REEL HOLD bonus fires even on non-winning pulls if you locked 3 reels!
    if (this.hasUpgrade('clutch_hold') && heldCountAtPull >= 3) {
      procs.push({
        upgradeId: 'clutch_hold',
        tag: UPGRADE_MAP.clutch_hold.procTag,
        bonusYen: 250,
        cells: [[1, 2]],
      });
    }

    if (hits.length === 0) return procs;

    // 2. DOUBLE SHOYU: +¥120 per other Shoyu on board
    if (this.hasUpgrade('double_shoyu')) {
      const shoyuCells = cellsOf('shoyu');
      if (shoyuCells.length >= 2 && hitBySym('shoyu') !== undefined) {
        const bonus = Math.max(240, 120 * shoyuCells.length * (shoyuCells.length - 1));
        procs.push({
          upgradeId: 'double_shoyu',
          tag: UPGRADE_MAP.double_shoyu.procTag,
          bonusYen: bonus,
          cells: shoyuCells,
        });
      }
    }

    // 3. BUTTER CORN: Miso wins pay +60% & boost adjacent bowls +¥180
    if (this.hasUpgrade('hokkaido_butter')) {
      const misoHit = hitBySym('miso');
      if (misoHit) {
        const misoCells = cellsOf('miso');
        let adjBowls = 0;
        const seen = new Set<string>();
        const dirs: readonly [number, number][] = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];
        for (const [r, c] of misoCells) {
          for (const [dr, dc] of dirs) {
            const nr = r + dr;
            const nc = c + dc;
            const k = keyOf(nr, nc);
            if (seen.has(k)) continue;
            const nb = this.grid[nr]?.[nc];
            if (nb && nb.symbol !== 'miso' && SYMBOL_MAP[nb.symbol].isBowl) {
              seen.add(k);
              adjBowls += 1;
            }
          }
        }
        const bonus = Math.round(misoHit.points * 0.6) + adjBowls * 180;
        procs.push({
          upgradeId: 'hokkaido_butter',
          tag: UPGRADE_MAP.hokkaido_butter.procTag,
          bonusYen: bonus,
          cells: misoCells,
        });
      }
    }

    // 4. YUZU ZEST: Yuzu wins charge all 3 bowls +12% & pay +¥220 per hot bowl
    if (this.hasUpgrade('yuzu_zest')) {
      const yuzuHit = hitBySym('yuzu');
      if (yuzuHit) {
        this.pots.red = Math.min(POT_MAX, this.pots.red + 12);
        this.pots.blue = Math.min(POT_MAX, this.pots.blue + 12);
        this.pots.gold = Math.min(POT_MAX, this.pots.gold + 12);
        const charged =
          (this.pots.red >= 50 ? 1 : 0) +
          (this.pots.blue >= 50 ? 1 : 0) +
          (this.pots.gold >= 50 ? 1 : 0);
        procs.push({
          upgradeId: 'yuzu_zest',
          tag: UPGRADE_MAP.yuzu_zest.procTag,
          bonusYen: Math.max(220, charged * 220),
          cells: yuzuHit.cells,
        });
      }
    }

    // 5. CHILI OIL 2X: Tantan pays 2x (+100%) & +¥300 per cleared obstacle
    if (this.hasUpgrade('chili_overdrive')) {
      const tantanHit = hitBySym('tantan');
      if (tantanHit || obstaclesCleared > 0) {
        const bonus = (tantanHit ? tantanHit.points : 0) + obstaclesCleared * 300;
        if (bonus > 0) {
          procs.push({
            upgradeId: 'chili_overdrive',
            tag: UPGRADE_MAP.chili_overdrive.procTag,
            bonusYen: bonus,
            cells: tantanHit ? tantanHit.cells : [[1, 2]],
          });
        }
      }
    }

    // 6. SOFT AJITAMA: Every Egg DOUBLES adjacent Ramen bowls!
    if (this.hasUpgrade('soft_ajitama')) {
      const eggs = cellsOf('egg');
      const boostedBowls = new Set<string>();
      const affected: [number, number][] = [];
      const dirs: readonly [number, number][] = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [r, c] of eggs) {
        for (const [dr, dc] of dirs) {
          const nr = r + dr;
          const nc = c + dc;
          const k = keyOf(nr, nc);
          if (boostedBowls.has(k)) continue;
          const nb = this.grid[nr]?.[nc];
          if (nb && SYMBOL_MAP[nb.symbol].isBowl) {
            boostedBowls.add(k);
            affected.push([nr, nc]);
          }
        }
      }
      if (boostedBowls.size > 0) {
        const bonus = Math.min(
          Math.max(400, baseWinYen * 2),
          boostedBowls.size * 240 + Math.round(baseWinYen * 0.25 * Math.min(4, boostedBowls.size)),
        );
        procs.push({
          upgradeId: 'soft_ajitama',
          tag: UPGRADE_MAP.soft_ajitama.procTag,
          bonusYen: bonus,
          cells: [...eggs, ...affected],
        });
      }
    }

    // 7. GYOZA FEAST: Each Gyoza pays +¥110 per unique symbol on board!
    if (this.hasUpgrade('gyoza_platter')) {
      const gyozas = cellsOf('gyoza');
      if (gyozas.length > 0) {
        const uniqueSyms = new Set<SymbolId>();
        for (let r = 0; r < BASE_ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const cell = this.grid[r]?.[c];
            if (cell) uniqueSyms.add(cell.symbol);
          }
        }
        procs.push({
          upgradeId: 'gyoza_platter',
          tag: UPGRADE_MAP.gyoza_platter.procTag,
          bonusYen: gyozas.length * uniqueSyms.size * 110,
          cells: gyozas,
        });
      }
    }

    // 8. NORI WRAP: Nori wins RETRIGGER (2X) & +¥350 chain bonus!
    if (this.hasUpgrade('nori_wrap')) {
      const noriHit = hitBySym('nori');
      if (noriHit) {
        procs.push({
          upgradeId: 'nori_wrap',
          tag: UPGRADE_MAP.nori_wrap.procTag,
          bonusYen: noriHit.points + 350,
          cells: noriHit.cells,
        });
      }
    }

    // 9. MENMA RUSH: Every Menma pays +¥160 per locked winning tile!
    if (this.hasUpgrade('menma_rush')) {
      const menmas = cellsOf('menma');
      if (menmas.length > 0 && lockedKeys.size > 0) {
        const bonus = Math.min(3600, menmas.length * lockedKeys.size * 160);
        procs.push({
          upgradeId: 'menma_rush',
          tag: UPGRADE_MAP.menma_rush.procTag,
          bonusYen: bonus,
          cells: menmas,
        });
      }
    }

    // 10. GOLD PRINTER: Every Golden Ticket Wild pays +¥250 extra!
    if (this.hasUpgrade('golden_printer')) {
      const wilds = cellsOf('ticket');
      if (wilds.length > 0) {
        procs.push({
          upgradeId: 'golden_printer',
          tag: UPGRADE_MAP.golden_printer.procTag,
          bonusYen: wilds.length * 250,
          cells: wilds,
        });
      }
    }

    return procs;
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

  /** Initialize the BROTH LINK Hold-and-Spin FREE BONUS cabinet (pays real ¥ into shop tab!). */
  startBrothLink(activePots: PotColor[]): void {
    this.totalBonuses += 1;
    const hasRed = activePots.includes('red');
    const hasBlue = activePots.includes('blue');
    const rows = hasRed ? (activePots.length >= 2 ? MAX_ROWS : 5) : BASE_ROWS + 1;
    const yenMult = this.hasUpgrade('broth_turbo') ? 1.6 : 1;

    for (const p of activePots) {
      this.pots[p] = this.hasUpgrade('broth_turbo') ? 35 : 15;
    }

    const cells: (BonusTile | null)[][] = Array.from({ length: rows }, () =>
      Array.from({ length: COLS }, () => null),
    );

    const seedCount = Math.min(5, 2 + activePots.length);
    let totalWon = 0;

    for (let i = 0; i < seedCount; i += 1) {
      const r = rows - 1 - Math.floor(i / COLS);
      const c = (i * 2 + 1) % COLS;
      const rowArr = cells[r];
      if (rowArr?.[c] !== null) continue;
      const val = Math.round((150 + Math.floor(this.rng() * 3) * 50) * yenMult);
      const dbl = hasBlue && this.rng() < 0.45;
      rowArr[c] = {
        kind: 'prize',
        symbol: i === 0 ? this.stage.special : 'ticket',
        value: val,
        double: dbl,
        fresh: true,
      };
      totalWon += dbl ? val * 2 : val;
    }

    const maxRespins = activePots.includes('gold') ? 4 : 3;
    this.bonus = {
      activePots: [...activePots],
      rows,
      respinsLeft: maxRespins,
      maxRespins,
      cells,
      totalWon,
      finished: false,
      jackpotHit: null,
      yenMult,
    };
  }

  /** Play one Hold-and-Spin round inside BROTH LINK. */
  spinBrothLink(): BonusSpinOutcome | null {
    const b = this.bonus;
    if (!b || b.finished) return null;

    for (let r = 0; r < b.rows; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cell = b.cells[r]?.[c];
        if (cell) cell.fresh = false;
      }
    }

    const hasRed = b.activePots.includes('red');
    const hasBlue = b.activePots.includes('blue');
    const hasGold = b.activePots.includes('gold');

    const empty: [number, number][] = [];
    for (let r = 0; r < b.rows; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if ((b.cells[r]?.[c] ?? null) === null) empty.push([r, c]);
      }
    }

    const lockedNew: { row: number; col: number; tile: BonusTile }[] = [];
    const tamaOrbs: { row: number; col: number; value: number }[] = [];
    let extraSpinsAdded = 0;

    const landChance =
      empty.length <= 4 ? 0.14 : Math.min(0.28, 0.16 + b.activePots.length * 0.035);

    for (const [r, c] of empty) {
      if (this.rng() >= landChance) continue;
      const roll = this.rng();
      let tile: BonusTile;

      if (hasGold && roll < 0.16) {
        tile = {
          kind: 'extra_spin',
          symbol: 'coin',
          value: Math.round(180 * b.yenMult),
          double: hasBlue && this.rng() < 0.4,
          fresh: true,
        };
        extraSpinsAdded += 1;
      } else if (roll < 0.3) {
        const tier: JackpotTier = roll < 0.2 ? 'mini' : roll < 0.27 ? 'minor' : 'major';
        tile = {
          kind: 'jackpot',
          symbol: 'ticket',
          value: Math.round(JACKPOTS[tier].value * b.yenMult),
          tier,
          double: hasBlue && this.rng() < 0.35,
          fresh: true,
        };
        b.jackpotHit = tier;
      } else {
        const val = Math.round((150 + Math.floor(this.rng() * 5) * 45) * b.yenMult);
        tile = {
          kind: 'prize',
          symbol: this.rng() < 0.45 ? this.stage.special : 'ticket',
          value: val,
          double: hasBlue && this.rng() < 0.45,
          fresh: true,
        };
      }

      const rowArr = b.cells[r];
      if (rowArr) rowArr[c] = tile;
      lockedNew.push({ row: r, col: c, tile });
    }

    if (hasRed && lockedNew.length > 0 && this.rng() < 0.72) {
      const remaining: [number, number][] = [];
      for (let r = 0; r < b.rows; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          if ((b.cells[r]?.[c] ?? null) === null) remaining.push([r, c]);
        }
      }
      const orbCount = Math.min(remaining.length, 1 + Math.floor(this.rng() * 2));
      for (let i = 0; i < orbCount; i += 1) {
        const pickIdx = Math.floor(this.rng() * remaining.length);
        const pick = remaining.splice(pickIdx, 1)[0];
        if (!pick) break;
        const [r, c] = pick;
        const val = Math.round((180 + Math.floor(this.rng() * 3) * 60) * b.yenMult);
        const tile: BonusTile = {
          kind: 'prize',
          symbol: 'orb',
          value: val,
          double: hasBlue && this.rng() < 0.5,
          fresh: true,
        };
        const rowArr = b.cells[r];
        if (rowArr) rowArr[c] = tile;
        lockedNew.push({ row: r, col: c, tile });
        tamaOrbs.push({ row: r, col: c, value: tile.double ? val * 2 : val });
      }
    }

    if (lockedNew.length > 0) {
      b.respinsLeft = b.maxRespins + extraSpinsAdded;
    } else {
      b.respinsLeft = Math.max(0, b.respinsLeft - 1);
    }

    let filled = 0;
    let sum = 0;
    for (let r = 0; r < b.rows; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const tile = b.cells[r]?.[c];
        if (!tile) continue;
        filled += 1;
        sum += tile.double ? tile.value * 2 : tile.value;
      }
    }

    const totalSlots = b.rows * COLS;
    let grandAwarded = false;
    if (filled >= totalSlots) {
      grandAwarded = true;
      b.jackpotHit = 'grand';
      sum += Math.round(JACKPOTS.grand.value * b.yenMult);
      b.respinsLeft = 0;
    }

    b.totalWon = sum;
    if (b.respinsLeft <= 0) {
      b.finished = true;
      // Broth Link pays REAL ¥ directly into both the current Shop Tab AND cumulative score!
      this.shopYen += b.totalWon;
      this.score += b.totalWon;
    }

    return {
      lockedNew,
      tamaOrbs,
      extraSpinsAdded,
      grandAwarded,
      finished: b.finished,
      payoutTotal: b.totalWon,
    };
  }

  closeBrothLink(): void {
    this.bonus = null;
  }

  /** Victory Lap: convert one leftover pull into Kaedama Bonus Yen Tip (straight to Wallet & Score)! */
  consumeSparePull(): number {
    if (this.pullsLeft <= 0) return 0;
    this.pullsLeft -= 1;
    const bonus = this.hasUpgrade('kaedama_refill') ? 450 : 350;
    this.score += bonus;
    this.wallet += bonus;
    return bonus;
  }
}
