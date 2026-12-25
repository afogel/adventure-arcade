// hanoitori: pure board rules for the Towers-of-Hanoi yakitori cascade puzzle.
//
// Five vertical bamboo skewers (x = 0..4), each with SLOTS = 6 tiers (y = 0 bottom at the grill,
// y = 5 top tip). Every skewer is a gravity-compacted stack from y = 0 upward.
//
// Hanoi movement rule: lift the top movable cut of skewer `from` and drop it onto skewer `to`
// if `to` has space and either:
//   - `to` is empty or its top is a clamp (shelf), OR
//   - `fromTop.size <= toTop.size` (strict Hanoi smaller-on-larger OR equal-size stack), OR
//   - both are specials (multiplicative super-combo!), OR
//   - `fromTop` is a golden kushi landing on any cut (clears that cut everywhere!).
//
// Clear triggers (checked repeatedly after moves, blasts, gravity collapses, and fresh drops):
//   1. Hanoi Tower: 4 consecutive cuts [4, 3, 2, 1] bottom-to-top -> PERFECT KUSHI! (forges FAN)
//   2. Triple Stack: 3+ consecutive identical cuts -> SIZZLE! (forges TARE, or YUZU for 4+)

export const SKEWERS = 5;
export const SLOTS = 6;
export const CELLS = SKEWERS * SLOTS;

export type CutSize = 1 | 2 | 3 | 4;
export type Special = 'none' | 'tare' | 'fan' | 'yuzu' | 'gold';
export type PieceKind = 'cut' | 'clamp' | 'flare' | 'vip';

export interface Piece {
  id: number;
  kind: PieceKind;
  /** 1..4 for cuts (and tare/fan/yuzu specials); 0 for gold, clamp, flare, vip. */
  size: number;
  special: Special;
  /** Hit points for blockers (clamp: 1-2, flare: 1); 1 for others. */
  hp: number;
  /** Animated draw coordinates in board units (skewer x 0..4, tier y 0..5). */
  x: number;
  y: number;
  /** Seconds since becoming a special (for pop animation), or -1. */
  born: number;
}

export interface Cell {
  ash: number;
  piece: Piece | null;
}

export interface Burst {
  index: number;
  delay: number;
  piece: Piece | null;
  ash: boolean;
  blocker: 'clamp' | 'flare' | null;
  blockerGone: boolean;
  fired: Special;
}

export interface Shot {
  index: number;
  special: Special;
  delay: number;
  targets: number[];
}

export interface ClearGroup {
  kind: 'hanoi' | 'triple';
  cells: number[];
  size: number;
  special: Special;
}

export interface ClearResult {
  bursts: Burst[];
  shots: Shot[];
  made: { index: number; special: Special }[];
  hanoiCount: number;
  tripleCount: number;
}

export interface MoveHint {
  from: number;
  to: number;
  /** True when the hint is a double-tap detonation on skewer `from`. */
  detonate?: boolean;
}

export type Rng = () => number;

export function cellIndex(x: number, y: number): number {
  return y * SKEWERS + x;
}
export function cellX(index: number): number {
  return index % SKEWERS;
}
export function cellY(index: number): number {
  return Math.floor(index / SKEWERS);
}
function inside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < SKEWERS && y < SLOTS;
}

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export class GrillBoard {
  readonly cells: Cell[] = [];
  /** Remaining VIP dishes still waiting to drop from above when skewers refill. */
  vipsToCome = 0;
  /** Cut sizes the stage goal currently needs (used by golden kushi smart-targeting). */
  wantedCuts: number[] = [];
  private nextId = 1;
  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
    for (let i = 0; i < CELLS; i++) this.cells.push({ ash: 0, piece: null });
  }

  at(index: number): Cell {
    const cell = this.cells[index];
    if (!cell) throw new Error(`no cell ${String(index)}`);
    return cell;
  }

  cell(x: number, y: number): Cell | null {
    return inside(x, y) ? this.at(cellIndex(x, y)) : null;
  }

  private pick(n: number): number {
    return Math.floor(this.rng() * n);
  }

  newPiece(
    kind: PieceKind,
    size: number,
    x: number,
    y: number,
    special: Special = 'none',
    hp = 1,
  ): Piece {
    return { id: this.nextId++, kind, size, special, hp, x, y, born: -1 };
  }

  /** Number of occupied slots on skewer `x` (always compacted from y = 0 upward). */
  height(x: number): number {
    let h = 0;
    while (h < SLOTS && this.at(cellIndex(x, h)).piece !== null) h++;
    return h;
  }

  /** Index of the topmost piece on skewer `x`, or -1 when empty. */
  topIndex(x: number): number {
    const h = this.height(x);
    return h > 0 ? cellIndex(x, h - 1) : -1;
  }

  /** The topmost piece on skewer `x`, or null when empty. */
  topPiece(x: number): Piece | null {
    const idx = this.topIndex(x);
    return idx >= 0 ? this.at(idx).piece : null;
  }

  /** True when the top piece on skewer `x` can be lifted by the player. */
  canLift(x: number): boolean {
    const top = this.topPiece(x);
    return top !== null && top.kind === 'cut';
  }

  /**
   * Loads a stage layout (5 skewer strings bottom-to-top, optional ash layers).
   * Guarantees the initial board has no pre-completed clears while preserving the authored puzzle.
   */
  setup(
    skewers: readonly [string, string, string, string, string],
    ash?: readonly [string, string, string, string, string],
  ): void {
    for (let i = 0; i < CELLS; i++) {
      const c = this.at(i);
      c.ash = 0;
      c.piece = null;
    }
    for (let x = 0; x < SKEWERS; x++) {
      const spec = skewers[x] ?? '';
      let y = 0;
      for (const ch of spec) {
        if (y >= SLOTS) break;
        const cell = this.at(cellIndex(x, y));
        if (ch >= '1' && ch <= '4') {
          cell.piece = this.newPiece('cut', Number(ch), x, y);
        } else if (ch === 'c' || ch === 'C') {
          cell.piece = this.newPiece('clamp', 0, x, y, 'none', ch === 'C' ? 2 : 1);
        } else if (ch === 'f') {
          cell.piece = this.newPiece('flare', 0, x, y, 'none', 1);
        } else if (ch === 'v') {
          cell.piece = this.newPiece('vip', 0, x, y, 'none', 1);
        } else if (ch === 'T' || ch === 'F' || ch === 'Y' || ch === 'G') {
          const special: Special =
            ch === 'T' ? 'tare' : ch === 'F' ? 'fan' : ch === 'Y' ? 'yuzu' : 'gold';
          cell.piece = this.newPiece('cut', 0, x, y, special, 1);
        } else {
          continue;
        }
        y++;
      }
      const ashSpec = ash?.[x] ?? '';
      for (let ay = 0; ay < ashSpec.length && ay < SLOTS; ay++) {
        const ch = ashSpec[ay];
        if (ch === '1' || ch === '2') this.at(cellIndex(x, ay)).ash = Number(ch);
      }
    }
  }

  /* ---------- Hanoi movement rules ---------- */

  /**
   * True when the top cut/special of skewer `from` can legally move onto skewer `to`.
   * - Any Special (tare, fan, yuzu, gold) is WILD: drops onto any other special for a mega combo,
   *   or onto any skewer with space (not topped by a burning flare or VIP dish).
   * - Normal cuts follow Towers of Hanoi: empty skewer, clamp shelf, special shelf,
   *   or `fromTop.size <= toTop.size`.
   */
  canMove(from: number, to: number): boolean {
    if (from === to || from < 0 || to < 0 || from >= SKEWERS || to >= SKEWERS) return false;
    const src = this.topPiece(from);
    if (src?.kind !== 'cut') return false;
    const dst = this.topPiece(to);
    // Special + Special combo ignores height limit & size rules!
    if (src.special !== 'none' && dst?.kind === 'cut' && dst.special !== 'none') return true;
    // Golden Kushi onto any normal cut fires immediately!
    if (src.special === 'gold' && dst?.kind === 'cut') return true;
    if (this.height(to) >= SLOTS) return false;
    if (!dst) return true;
    if (dst.kind === 'clamp') return true;
    if (dst.kind !== 'cut') return false; // cannot stack on top of flare or VIP
    // Specials are wild-size tools: freely move onto any cut, and cuts can sit on a special
    if (src.special !== 'none' || dst.special !== 'none') return true;
    return src.size <= dst.size;
  }

  /**
   * Checks what kind of action moving `from` -> `to` produces:
   * - 'combo': two specials combined
   * - 'gold': golden kushi dropped onto a cut (blasts all of that cut size)
   * - 'move': regular Hanoi transfer
   * - 'invalid': illegal move
   */
  moveKind(from: number, to: number): 'combo' | 'gold' | 'move' | 'invalid' {
    if (!this.canMove(from, to)) return 'invalid';
    const src = this.topPiece(from);
    const dst = this.topPiece(to);
    if (src && src.special !== 'none' && dst?.kind === 'cut' && dst.special !== 'none') {
      return 'combo';
    }
    if (src?.special === 'gold' && dst?.kind === 'cut' && dst.size > 0) {
      return 'gold';
    }
    return 'move';
  }

  /**
   * Live preview of what happens if the player drops skewer `from` onto skewer `to`:
   * distinguishes immediate Hanoi (`4-3-2-1`) and Triple (`3 alike`) blasts from plain setup shifts.
   */
  previewDrop(
    from: number,
    to: number,
  ): 'invalid' | 'combo' | 'gold' | 'hanoi' | 'triple' | 'move' {
    const kind = this.moveKind(from, to);
    if (kind !== 'move') return kind;
    const srcIdx = this.topIndex(from);
    const dstY = this.height(to);
    if (srcIdx < 0 || dstY >= SLOTS) return 'invalid';
    const dstIdx = cellIndex(to, dstY);
    const moving = this.at(srcIdx).piece;
    this.at(srcIdx).piece = null;
    this.at(dstIdx).piece = moving;
    const groups = this.findClears();
    this.at(dstIdx).piece = null;
    this.at(srcIdx).piece = moving;
    if (groups.some((g) => g.kind === 'hanoi')) return 'hanoi';
    if (groups.length > 0) return 'triple';
    return 'move';
  }

  /**
   * If skewer `x` is 1 piece away from completing a Hanoi Tower (`4-3-2`) or a Triple (`s-s`),
   * returns the needed cut size so the UI can show a subtle `+1` / `+2` ghost slot!
   */
  neededNext(x: number): { kind: 'hanoi' | 'triple'; size: number } | null {
    const h = this.height(x);
    if (h < 2 || h >= SLOTS) return null;
    if (h >= 3) {
      const p0 = this.at(cellIndex(x, h - 3)).piece;
      const p1 = this.at(cellIndex(x, h - 2)).piece;
      const p2 = this.at(cellIndex(x, h - 1)).piece;
      if (
        p0?.kind === 'cut' &&
        p1?.kind === 'cut' &&
        p2?.kind === 'cut' &&
        p0.special === 'none' &&
        p1.special === 'none' &&
        p2.special === 'none' &&
        p0.size === 4 &&
        p1.size === 3 &&
        p2.size === 2
      ) {
        return { kind: 'hanoi', size: 1 };
      }
    }
    const a = this.at(cellIndex(x, h - 2)).piece;
    const b = this.at(cellIndex(x, h - 1)).piece;
    if (
      a?.kind === 'cut' &&
      b?.kind === 'cut' &&
      a.special === 'none' &&
      b.special === 'none' &&
      a.size > 0 &&
      a.size === b.size
    ) {
      return { kind: 'triple', size: a.size };
    }
    return null;
  }

  /** Performs a normal Hanoi piece transfer from skewer `from` to skewer `to`. Returns destination index. */
  move(from: number, to: number): number {
    const srcIdx = this.topIndex(from);
    if (srcIdx < 0) return -1;
    const piece = this.at(srcIdx).piece;
    const dstY = this.height(to);
    if (!piece || dstY >= SLOTS) return -1;
    const dstIdx = cellIndex(to, dstY);
    this.at(srcIdx).piece = null;
    this.at(dstIdx).piece = piece;
    return dstIdx;
  }

  /* ---------- clear detection (Hanoi Towers + Triple Stacks) ---------- */

  /**
   * Scans all 5 skewers for:
   *  1. Hanoi Towers: 4 consecutive normal cuts [4, 3, 2, 1] bottom-to-top -> FAN special.
   *  2. Triple Stacks: 3+ consecutive normal cuts of the same size -> TARE (3) or YUZU (4+).
   */
  findClears(): ClearGroup[] {
    const groups: ClearGroup[] = [];
    for (let x = 0; x < SKEWERS; x++) {
      const h = this.height(x);
      const used = new Set<number>();

      // 1. Prioritize Hanoi Towers [4, 3, 2, 1] bottom-to-top
      for (let y = 0; y + 3 < h; y++) {
        const p0 = this.at(cellIndex(x, y)).piece;
        const p1 = this.at(cellIndex(x, y + 1)).piece;
        const p2 = this.at(cellIndex(x, y + 2)).piece;
        const p3 = this.at(cellIndex(x, y + 3)).piece;
        if (
          p0?.kind === 'cut' &&
          p1?.kind === 'cut' &&
          p2?.kind === 'cut' &&
          p3?.kind === 'cut' &&
          p0.size === 4 &&
          p1.size === 3 &&
          p2.size === 2 &&
          p3.size === 1
        ) {
          const cells = [
            cellIndex(x, y),
            cellIndex(x, y + 1),
            cellIndex(x, y + 2),
            cellIndex(x, y + 3),
          ];
          if (cells.some((c) => used.has(c))) continue;
          for (const c of cells) used.add(c);
          groups.push({ kind: 'hanoi', cells, size: 4, special: 'fan' });
        }
      }

      // 2. Triple Stacks (3+ identical cut sizes stacked consecutively)
      let y = 0;
      while (y < h) {
        const idx = cellIndex(x, y);
        const p = this.at(idx).piece;
        if (used.has(idx) || p?.kind !== 'cut' || p.size <= 0) {
          y++;
          continue;
        }
        const cells = [idx];
        let k = y + 1;
        while (k < h) {
          const ki = cellIndex(x, k);
          const kp = this.at(ki).piece;
          if (used.has(ki) || kp?.kind !== 'cut' || kp.size !== p.size) break;
          cells.push(ki);
          k++;
        }
        if (cells.length >= 3) {
          for (const c of cells) used.add(c);
          groups.push({
            kind: 'triple',
            cells,
            size: p.size,
            special: cells.length >= 4 ? 'yuzu' : 'tare',
          });
        }
        y = k;
      }
    }
    return groups;
  }

  /* ---------- clearing, specials & multiplicative combos ---------- */

  private cutSizeHere(index: number): number {
    const p = this.at(index).piece;
    return p?.kind === 'cut' && p.size > 0 ? p.size : -1;
  }

  /** Picks the best cut size for a Golden Kushi (prefers stage-wanted cuts, else most common). */
  private bestGoldTargetSize(): number {
    const counts = [0, 0, 0, 0, 0];
    for (let i = 0; i < CELLS; i++) {
      const s = this.cutSizeHere(i);
      if (s >= 1 && s <= 4) counts[s] = (counts[s] ?? 0) + 1;
    }
    for (const want of this.wantedCuts) {
      if ((counts[want] ?? 0) > 0) return want;
    }
    let best = 4,
      bestN = -1;
    for (let s = 1; s <= 4; s++) {
      const n = counts[s] ?? 0;
      if (n > bestN) {
        bestN = n;
        best = s;
      }
    }
    return best;
  }

  /** Cells reached when a special fires at `index`. */
  private reach(index: number, special: Special, targetSize?: number): number[] {
    const x = cellX(index),
      y = cellY(index);
    const out: number[] = [];
    const seen = new Set<number>();
    const push = (px: number, py: number): void => {
      if (!inside(px, py)) return;
      const idx = cellIndex(px, py);
      if (seen.has(idx)) return;
      seen.add(idx);
      out.push(idx);
    };

    if (special === 'tare') {
      // Horizontal glaze wave across all 5 skewers at tier y
      for (let kx = 0; kx < SKEWERS; kx++) push(kx, y);
    } else if (special === 'fan') {
      // Vertical blast along entire skewer x + ember flare into neighbors at tier y
      for (let ky = 0; ky < SLOTS; ky++) push(x, ky);
      push(x - 1, y);
      push(x + 1, y);
    } else if (special === 'yuzu') {
      // 3x3 citrus blast centered at (x, y)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) push(x + dx, y + dy);
    } else if (special === 'gold') {
      const size =
        targetSize !== undefined && targetSize > 0 ? targetSize : this.bestGoldTargetSize();
      for (let i = 0; i < CELLS; i++) {
        if (this.cutSizeHere(i) === size) out.push(i);
      }
      // Also strike up to 2 hazards on the board so gold always feels heroic
      const hazards: number[] = [];
      for (let i = 0; i < CELLS; i++) {
        const p = this.at(i).piece;
        if (p && (p.kind === 'flare' || p.kind === 'clamp')) hazards.push(i);
      }
      for (let k = 0; k < 2 && hazards.length > 0; k++) {
        const hi = hazards.splice(this.pick(hazards.length), 1)[0];
        if (hi !== undefined && !out.includes(hi)) out.push(hi);
      }
    }
    return out;
  }

  private spreadDelay(from: number, to: number): number {
    return 0.032 * (Math.abs(cellX(from) - cellX(to)) + Math.abs(cellY(from) - cellY(to)));
  }

  /**
   * Executes a clear wave: bursts initial cells, wears down adjacent blockers for `matched`,
   * transforms `keep` slots into new specials, and recursively chain-fires any specials hit.
   */
  clear(
    start: readonly { index: number; delay: number }[],
    matched: readonly number[] = [],
    keep: readonly { index: number; special: Special; size: number }[] = [],
    firstShots: readonly Shot[] = [],
    hanoiCount = 0,
    tripleCount = 0,
  ): ClearResult {
    const result: ClearResult = {
      bursts: [],
      shots: [...firstShots],
      made: [],
      hanoiCount,
      tripleCount,
    };
    const seen = new Set<number>();
    const kept = new Map<number, { special: Special; size: number }>();
    for (const k of keep) kept.set(k.index, { special: k.special, size: k.size });
    const queue = start.map((s) => ({ ...s }));

    const hitBlocker = (index: number, delay: number): void => {
      const cell = this.at(index);
      const p = cell.piece;
      if (!p || (p.kind !== 'clamp' && p.kind !== 'flare')) return;
      const bkind = p.kind;
      p.hp--;
      const gone = p.hp <= 0;
      if (gone) cell.piece = null;
      const ash = cell.ash > 0;
      if (ash) cell.ash--;
      result.bursts.push({
        index,
        delay,
        piece: null,
        ash,
        blocker: bkind,
        blockerGone: gone,
        fired: 'none',
      });
    };

    // Orthogonal adjacency damage from matched clears (Hanoi / Triple)
    for (const index of matched) {
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = cellX(index) + dx,
          ny = cellY(index) + dy;
        if (!inside(nx, ny)) continue;
        const ni = cellIndex(nx, ny);
        const np = this.at(ni).piece;
        if (np && (np.kind === 'clamp' || np.kind === 'flare') && !seen.has(ni)) {
          seen.add(ni);
          hitBlocker(ni, 0.05);
        }
      }
    }

    while (queue.length > 0) {
      queue.sort((a, b) => a.delay - b.delay);
      const next = queue.shift();
      if (!next || seen.has(next.index)) continue;
      seen.add(next.index);
      const cell = this.at(next.index);
      const piece = cell.piece;

      if (!piece) {
        // Even an empty ash slot caught in a special blast gets scrubbed!
        if (cell.ash > 0) {
          cell.ash--;
          result.bursts.push({
            index: next.index,
            delay: next.delay,
            piece: null,
            ash: true,
            blocker: null,
            blockerGone: false,
            fired: 'none',
          });
        }
        continue;
      }

      if (piece.kind === 'clamp' || piece.kind === 'flare') {
        hitBlocker(next.index, next.delay);
        continue;
      }

      // VIP dishes are blast-proof (just like offering barrels!)
      if (piece.kind === 'vip') {
        if (cell.ash > 0) {
          cell.ash--;
          result.bursts.push({
            index: next.index,
            delay: next.delay,
            piece: null,
            ash: true,
            blocker: null,
            blockerGone: false,
            fired: 'none',
          });
        }
        continue;
      }

      const ash = cell.ash > 0;
      if (ash) cell.ash--;

      const becomes = kept.get(next.index);
      if (becomes !== undefined && piece.special === 'none') {
        piece.special = becomes.special;
        piece.size = 0;
        piece.born = 0;
        result.made.push({ index: next.index, special: becomes.special });
        if (ash) {
          result.bursts.push({
            index: next.index,
            delay: next.delay,
            piece: null,
            ash: true,
            blocker: null,
            blockerGone: false,
            fired: 'none',
          });
        }
        continue;
      }

      cell.piece = null;
      result.bursts.push({
        index: next.index,
        delay: next.delay,
        piece,
        ash,
        blocker: null,
        blockerGone: false,
        fired: piece.special,
      });

      if (piece.special !== 'none') {
        const targets = this.reach(next.index, piece.special);
        result.shots.push({
          index: next.index,
          special: piece.special,
          delay: next.delay,
          targets,
        });
        for (const t of targets) {
          queue.push({ index: t, delay: next.delay + 0.09 + this.spreadDelay(next.index, t) });
        }
      }
    }
    return result;
  }

  /** Clears all detected Hanoi Towers and Triple Stacks. Upgrades special when 2+ groups fire at once! */
  clearGroups(groups: readonly ClearGroup[], prefer: readonly number[] = []): ClearResult {
    const start: { index: number; delay: number }[] = [];
    const matched: number[] = [];
    const keep: { index: number; special: Special; size: number }[] = [];
    let hanoiCount = 0;
    let tripleCount = 0;
    const multiBonus = groups.length >= 2;

    for (const group of groups) {
      if (group.kind === 'hanoi') hanoiCount++;
      else tripleCount++;
      for (const idx of group.cells) {
        start.push({ index: idx, delay: 0 });
        matched.push(idx);
      }
      const plain = group.cells.filter((i) => this.at(i).piece?.special === 'none');
      const spot = plain.find((i) => prefer.includes(i)) ?? plain[0] ?? -1;
      if (spot >= 0) {
        const special: Special =
          multiBonus && group.kind === 'hanoi'
            ? 'gold'
            : multiBonus && group.special === 'tare'
              ? 'yuzu'
              : group.special;
        const size = group.kind === 'hanoi' ? 2 : group.size;
        keep.push({ index: spot, special, size });
      }
    }
    return this.clear(start, matched, keep, [], hanoiCount, tripleCount);
  }

  /** Fires a single special in place (double-tap). */
  clearSpecial(index: number): ClearResult {
    return this.clear([{ index, delay: 0 }]);
  }

  /** Fires a Golden Kushi dropped from `fromSkewer` onto `toSkewer` (targeting destination's cut size). */
  clearGoldOnCut(fromSkewer: number, toSkewer: number): ClearResult {
    const a = this.topIndex(fromSkewer);
    const b = this.topIndex(toSkewer);
    if (a < 0 || b < 0) return { bursts: [], shots: [], made: [], hanoiCount: 0, tripleCount: 0 };
    const gold = this.at(a).piece;
    const target = this.at(b).piece;
    if (!gold || !target) return { bursts: [], shots: [], made: [], hanoiCount: 0, tripleCount: 0 };
    const size = target.size > 0 ? target.size : this.bestGoldTargetSize();
    gold.special = 'none';
    const targets = this.reach(b, 'gold', size);
    const start: { index: number; delay: number }[] = [
      { index: a, delay: 0 },
      { index: b, delay: 0 },
    ];
    for (const t of targets) start.push({ index: t, delay: 0.1 + this.spreadDelay(b, t) });
    const shots: Shot[] = [{ index: b, special: 'gold', delay: 0, targets }];
    return this.clear(start, [], [], shots);
  }

  /**
   * Fires a multiplicative SUPER-COMBO when the special atop `fromSkewer` is dropped onto
   * the special atop `toSkewer`.
   */
  clearCombo(fromSkewer: number, toSkewer: number): ClearResult {
    const a = this.topIndex(fromSkewer);
    const b = this.topIndex(toSkewer);
    if (a < 0 || b < 0) return { bursts: [], shots: [], made: [], hanoiCount: 0, tripleCount: 0 };
    const pa = this.at(a).piece;
    const pb = this.at(b).piece;
    if (!pa || !pb) return { bursts: [], shots: [], made: [], hanoiCount: 0, tripleCount: 0 };

    const sa = pa.special;
    const sb = pb.special;
    pa.special = 'none';
    pb.special = 'none';

    const start: { index: number; delay: number }[] = [
      { index: a, delay: 0 },
      { index: b, delay: 0 },
    ];
    const shots: Shot[] = [];
    const shoot = (origin: number, special: Special, targets: number[], delay = 0): void => {
      shots.push({ index: origin, special, delay, targets });
      for (const t of targets)
        start.push({ index: t, delay: delay + 0.09 + this.spreadDelay(origin, t) });
    };

    const bx = cellX(b),
      by = cellY(b);

    if (sa === 'gold' || sb === 'gold') {
      const other = sa === 'gold' ? sb : sa;
      if (other === 'gold') {
        // Double Gold: OMOIDE SUPERNOVA — entire grill!
        const all = Array.from({ length: CELLS }, (_, i) => i);
        shoot(b, 'gold', all);
      } else {
        // Gold + Special: transform every piece of the target cut into `other` and chain-fire!
        const size = this.bestGoldTargetSize();
        const targets: number[] = [];
        for (let i = 0; i < CELLS; i++) {
          const p = this.at(i).piece;
          if (this.cutSizeHere(i) === size && p) {
            targets.push(i);
            if (p.special === 'none') p.special = other;
          }
        }
        shoot(b, 'gold', targets);
      }
    } else if (sa === 'tare' && sb === 'tare') {
      // Twin Tare: 3 full horizontal rows across all 5 skewers
      for (const dy of [-1, 0, 1]) {
        const ny = by + dy;
        if (ny < 0 || ny >= SLOTS) continue;
        const row = Array.from({ length: SKEWERS }, (_, kx) => cellIndex(kx, ny));
        shoot(cellIndex(bx, ny), 'tare', row, Math.abs(dy) * 0.07);
      }
    } else if (sa === 'fan' && sb === 'fan') {
      // Twin Typhoon: 3 full vertical skewers!
      for (const dx of [-1, 0, 1]) {
        const nx = bx + dx;
        if (nx < 0 || nx >= SKEWERS) continue;
        const col = Array.from({ length: SLOTS }, (_, ky) => cellIndex(nx, ky));
        shoot(cellIndex(nx, by), 'fan', col, Math.abs(dx) * 0.07);
      }
    } else if ((sa === 'tare' && sb === 'fan') || (sa === 'fan' && sb === 'tare')) {
      // Grand Cross-Sear: full skewer + 2 horizontal rows!
      const col = Array.from({ length: SLOTS }, (_, ky) => cellIndex(bx, ky));
      shoot(b, 'fan', col, 0);
      for (const dy of [0, by > 0 ? -1 : 1]) {
        const ny = by + dy;
        if (ny >= 0 && ny < SLOTS) {
          const row = Array.from({ length: SKEWERS }, (_, kx) => cellIndex(kx, ny));
          shoot(cellIndex(bx, ny), 'tare', row, 0.05);
        }
      }
    } else if (sa === 'yuzu' && sb === 'yuzu') {
      // Mega Yuzu Blast: 5x5 citrus inferno!
      const area: number[] = [];
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++)
          if (inside(bx + dx, by + dy)) area.push(cellIndex(bx + dx, by + dy));
      shoot(b, 'yuzu', area, 0);
    } else {
      // Yuzu + Tare/Fan: Citrus Cross-Blaze (3 rows + 3 cols around b!)
      for (const dy of [-1, 0, 1]) {
        if (inside(bx, by + dy)) {
          const row = Array.from({ length: SKEWERS }, (_, kx) => cellIndex(kx, by + dy));
          shoot(cellIndex(bx, by + dy), 'tare', row, 0.04);
        }
      }
      for (const dx of [-1, 0, 1]) {
        if (inside(bx + dx, by)) {
          const col = Array.from({ length: SLOTS }, (_, ky) => cellIndex(bx + dx, ky));
          shoot(cellIndex(bx + dx, by), 'fan', col, 0.04);
        }
      }
    }

    return this.clear(start, [], [], shots);
  }

  /* ---------- gravity collapse, VIP delivery & smart refill ---------- */

  /** Compacts every skewer downward from y = 0 so pieces drop smoothly into cleared gaps. */
  collapse(): boolean {
    let moved = false;
    for (let x = 0; x < SKEWERS; x++) {
      let write = 0;
      for (let y = 0; y < SLOTS; y++) {
        const p = this.at(cellIndex(x, y)).piece;
        if (!p) continue;
        if (y !== write) {
          this.at(cellIndex(x, write)).piece = p;
          this.at(cellIndex(x, y)).piece = null;
          moved = true;
        }
        write++;
      }
    }
    return moved;
  }

  /** Delivers any VIP dish that has reached tier 0 (the serving plate!). */
  deliverVips(): { index: number; piece: Piece }[] {
    const out: { index: number; piece: Piece }[] = [];
    for (let x = 0; x < SKEWERS; x++) {
      const idx = cellIndex(x, 0);
      const p = this.at(idx).piece;
      if (p?.kind === 'vip') {
        out.push({ index: idx, piece: p });
        this.at(idx).piece = null;
      }
    }
    return out;
  }

  /** Counts movable normal cuts currently on the grill. */
  cutCount(): number {
    let n = 0;
    for (const c of this.cells) if (c.piece?.kind === 'cut') n++;
    return n;
  }

  /**
   * Drops fresh cuts from above onto cleared skewers when total cuts run low (< 14) or a
   * cleared skewer has room and VIPs are waiting, while preserving Hanoi breathing room
   * (never fills all 5 skewers past 4 slots!).
   */
  refill(clearedSkewers: ReadonlySet<number>): number {
    let vipsDropped = 0;
    const targetTotal = 15;
    const candidates =
      clearedSkewers.size > 0
        ? Array.from(clearedSkewers)
        : Array.from({ length: SKEWERS }, (_, x) => x);

    // Ensure at least one VIP dish is on the board when VIPs are still owed
    const vipsOnBoard = this.count('vip');
    if (this.vipsToCome > 0 && vipsOnBoard < 2) {
      const spots = Array.from({ length: SKEWERS }, (_, x) => x).filter(
        (x) => this.height(x) >= 1 && this.height(x) <= SLOTS - 2,
      );
      const x = spots[this.pick(spots.length)];
      if (x !== undefined) {
        const y = this.height(x);
        this.at(cellIndex(x, y)).piece = this.newPiece('vip', 0, x, SLOTS + 1);
        this.vipsToCome--;
        vipsDropped++;
      }
    }

    // Balance cut distribution while keeping newly dropped cuts in tidy Hanoi order (<= top cut)
    const pickBalancedCut = (maxSize: number): CutSize => {
      const counts = [0, 0, 0, 0, 0];
      for (const c of this.cells) {
        if (c.piece?.kind === 'cut' && c.piece.size >= 1 && c.piece.size <= 4) {
          counts[c.piece.size] = (counts[c.piece.size] ?? 0) + 1;
        }
      }
      const cap = Math.max(1, Math.min(4, maxSize));
      const allowed = Array.from({ length: cap }, (_, i) => (i + 1) as CutSize);
      const weights = allowed.map((s) => Math.max(1, 7 - (counts[s] ?? 0)));
      const total = weights.reduce((a, b) => a + b, 0);
      let roll = this.rng() * total;
      for (let i = 0; i < allowed.length; i++) {
        roll -= weights[i] ?? 1;
        if (roll <= 0) return allowed[i] ?? 1;
      }
      return allowed[allowed.length - 1] ?? 1;
    };

    let guard = 0;
    while (this.cutCount() < targetTotal && guard < 20) {
      guard++;
      const open = candidates.filter((x) => this.height(x) < 4);
      const pool =
        open.length > 0
          ? open
          : Array.from({ length: SKEWERS }, (_, x) => x).filter((x) => this.height(x) < 4);
      if (pool.length === 0) break;
      // Pick the shortest skewer in pool (leaving space on tall stacks)
      pool.sort((a, b) => this.height(a) - this.height(b));
      const x = pool[0];
      if (x === undefined) break;
      const y = this.height(x);
      const top = this.topPiece(x);
      const maxSize = top?.kind === 'cut' && top.size > 0 ? top.size : 4;
      const size = pickBalancedCut(maxSize);
      this.at(cellIndex(x, y)).piece = this.newPiece('cut', size, x, SLOTS + 1 + guard * 0.2);
    }

    return vipsDropped;
  }

  /* ---------- hazards, gifts, hints & counting ---------- */

  /** Wild grease flare spreads onto a plain cut beside an existing flare. Returns cell index or -1. */
  spreadFlare(): number {
    const options: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      if (this.at(i).piece?.kind !== 'flare') continue;
      for (const [dx, dy] of NEIGHBOURS) {
        const nx = cellX(i) + dx,
          ny = cellY(i) + dy;
        if (!inside(nx, ny)) continue;
        const ni = cellIndex(nx, ny);
        const p = this.at(ni).piece;
        if (p?.kind === 'cut' && p.special === 'none') options.push(ni);
      }
    }
    const chosen = options[this.pick(options.length)];
    if (chosen === undefined) return -1;
    const x = cellX(chosen),
      y = cellY(chosen);
    this.at(chosen).piece = this.newPiece('flare', 0, x, y, 'none', 1);
    return chosen;
  }

  /** Turns `count` plain top-or-accessible cuts into bonus specials (KANPAI! or Chain Gift). */
  gift(count: number, forceGold = false): number[] {
    const plain: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      const p = this.at(i).piece;
      if (p?.kind === 'cut' && p.special === 'none') plain.push(i);
    }
    const out: number[] = [];
    const kinds: readonly Special[] = ['tare', 'fan', 'yuzu'];
    for (let n = 0; n < count && plain.length > 0; n++) {
      // Slightly prefer pieces near the top of their skewer so the player can combine them right away
      plain.sort((a, b) => cellY(b) - cellY(a));
      const topSlice = Math.min(plain.length, 6);
      const idx = plain.splice(this.pick(topSlice), 1)[0];
      if (idx === undefined) continue;
      const p = this.at(idx).piece;
      if (!p) continue;
      const special: Special = forceGold ? 'gold' : (kinds[this.pick(kinds.length)] ?? 'tare');
      p.special = special;
      p.size = 0;
      p.born = 0;
      out.push(idx);
    }
    return out;
  }

  /** Finds a helpful legal move (prefers Combo > immediate Hanoi > immediate Triple > legal shift). */
  hint(): MoveHint | null {
    const combos: MoveHint[] = [];
    const hanois: MoveHint[] = [];
    const triples: MoveHint[] = [];
    const shifts: MoveHint[] = [];

    for (let from = 0; from < SKEWERS; from++) {
      for (let to = 0; to < SKEWERS; to++) {
        const kind = this.moveKind(from, to);
        if (kind === 'invalid') continue;
        if (kind === 'combo' || kind === 'gold') {
          combos.push({ from, to });
          continue;
        }
        // Simulate normal transfer to see if it completes a Hanoi tower or triple
        const srcIdx = this.topIndex(from);
        const dstY = this.height(to);
        const dstIdx = cellIndex(to, dstY);
        const moving = this.at(srcIdx).piece;
        this.at(srcIdx).piece = null;
        this.at(dstIdx).piece = moving;
        const groups = this.findClears();
        this.at(dstIdx).piece = null;
        this.at(srcIdx).piece = moving;

        if (groups.some((g) => g.kind === 'hanoi')) hanois.push({ from, to });
        else if (groups.length > 0) triples.push({ from, to });
        else shifts.push({ from, to });
      }
    }

    if (combos.length > 0) return combos[this.pick(combos.length)] ?? null;
    if (hanois.length > 0) return hanois[this.pick(hanois.length)] ?? null;
    if (triples.length > 0) return triples[this.pick(triples.length)] ?? null;

    // Check if there's a standalone special on top that can be double-tapped
    for (let x = 0; x < SKEWERS; x++) {
      const top = this.topPiece(x);
      if (top?.kind === 'cut' && top.special !== 'none') return { from: x, to: x, detonate: true };
    }

    // Prefer a shift that stacks onto a strictly larger piece (building toward 4-3-2-1)
    const constructive = shifts.filter((m) => {
      const s = this.topPiece(m.from);
      const d = this.topPiece(m.to);
      return s !== null && d !== null && d.kind === 'cut' && s.size === d.size - 1;
    });
    const pool = constructive.length > 0 ? constructive : shifts;
    return pool[this.pick(pool.length)] ?? null;
  }

  /** Emergency shuffle when zero legal moves exist (extremely rare with 5 skewers). */
  shuffle(): void {
    const spots: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      const p = this.at(i).piece;
      if (p?.kind === 'cut' && p.special === 'none') spots.push(i);
    }
    for (let tries = 0; tries < 80; tries++) {
      for (const i of spots) {
        const p = this.at(i).piece;
        if (p) p.size = 1 + this.pick(4);
      }
      if (this.findClears().length === 0 && this.hint() !== null) return;
    }
  }

  count(what: 'ash' | 'clamp' | 'flare' | 'vip'): number {
    let n = 0;
    for (const c of this.cells) {
      if (what === 'ash') n += c.ash;
      else if (c.piece?.kind === what) n++;
    }
    return n;
  }
}
