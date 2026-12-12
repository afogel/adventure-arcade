// sakescade: the rules of the board, with no drawing and no clock in them.
//
// The board is COLS x ROWS cells. A cell can be a hole in the board, hold a blocker (a straw
// blanket or a patch of wild yeast), carry rice husk to polish away, and hold one tile. Tiles are
// little sake barrels in a few label colours, the specials made by bigger matches, and the big
// offering barrels that have to be rolled to the bottom. main.ts animates what happens here.

export const COLS = 8;
export const ROWS = 8;
export const CELLS = COLS * ROWS;

/** hoopH clears its row, hoopV its column, masu a big blast, tokkuri pours on what the goal needs, mallet a whole colour. */
export type Special = 'none' | 'hoopH' | 'hoopV' | 'masu' | 'tokkuri' | 'mallet';
export type BlockKind = 'straw' | 'yeast';
export type Axis = 'row' | 'col';
/** A move: a row or column, and how many places to roll it (right or down for a positive `by`). */
export interface Roll {
  axis: Axis;
  n: number;
  by: number;
}

export interface Tile {
  id: number;
  /** A label colour 0..5, or -1 for a mallet or an offering barrel. */
  color: number;
  special: Special;
  /** An offering barrel: never matches, never bursts, has to reach the bottom. */
  barrel: boolean;
  /** Where it is drawn, in cells. main.ts eases these toward the tile's cell. */
  x: number;
  y: number;
  /** Seconds since it turned into a special (for the pop), or -1. */
  born: number;
}

export interface Cell {
  hole: boolean;
  husk: number;
  block: { kind: BlockKind; hp: number } | null;
  tile: Tile | null;
}

/** One thing a clear did, for main.ts to animate and score. `delay` staggers a blast outward. */
export interface Burst {
  index: number;
  delay: number;
  tile: Tile | null;
  /** What else went at this cell. */
  husk: boolean;
  block: BlockKind | null;
  blockGone: boolean;
  /** The special this tile fired as it went. */
  fired: Special;
}

/** A special fired during a clear: where, which, and what it reached (for streaks and bolts). */
export interface Shot {
  index: number;
  special: Special;
  delay: number;
  targets: number[];
}

export interface ClearResult {
  bursts: Burst[];
  shots: Shot[];
  /** Tiles that turned into a special instead of bursting. */
  made: { index: number; special: Special }[];
}

/** A group of matched tiles and the special it earns. */
export interface Match {
  cells: number[];
  color: number;
  special: Special;
}

export type Rng = () => number;

export function cellIndex(x: number, y: number): number {
  return y * COLS + x;
}
export function cellX(index: number): number {
  return index % COLS;
}
export function cellY(index: number): number {
  return Math.floor(index / COLS);
}
function inside(x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < COLS && y < ROWS;
}

const NEIGHBOURS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export class Board {
  readonly cells: Cell[] = [];
  colors = 5;
  /** Offering barrels still to come in from the top. */
  barrelsToCome = 0;
  /** What a tokkuri should aim for first: a label colour the stage collects, or -1. */
  wanted: number[] = [];
  private nextId = 1;
  private readonly rng: Rng;

  constructor(rng: Rng) {
    this.rng = rng;
    for (let i = 0; i < CELLS; i++)
      this.cells.push({ hole: false, husk: 0, block: null, tile: null });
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

  newTile(color: number, x: number, y: number, special: Special = 'none', barrel = false): Tile {
    return { id: this.nextId++, color, special, barrel, x, y, born: -1 };
  }

  /**
   * Lays out a stage. One character per cell: `.` a tile, `#` a hole, `h`/`H` one or two layers of
   * husk, `s`/`S` a straw blanket of one or two layers, `y` wild yeast, `b` an offering barrel.
   */
  setup(layout: readonly string[], colors: number): void {
    this.colors = colors;
    for (let y = 0; y < ROWS; y++) {
      const row = layout[y] ?? '';
      for (let x = 0; x < COLS; x++) {
        const c = row[x] ?? '.';
        const cell = this.at(cellIndex(x, y));
        cell.hole = c === '#';
        cell.husk = c === 'h' ? 1 : c === 'H' ? 2 : 0;
        cell.block =
          c === 's'
            ? { kind: 'straw', hp: 1 }
            : c === 'S'
              ? { kind: 'straw', hp: 2 }
              : c === 'y'
                ? { kind: 'yeast', hp: 1 }
                : null;
        cell.tile = null;
        if (c === 'b') cell.tile = this.newTile(-1, x, y, 'none', true);
      }
    }
    // fill with colours that match nothing yet, then make sure there is something to play
    for (let tries = 0; tries < 50; tries++) {
      for (let i = 0; i < CELLS; i++) {
        const cell = this.at(i);
        if (cell.hole || cell.block || cell.tile?.barrel === true) continue;
        const x = cellX(i),
          y = cellY(i);
        let color = this.pick(colors);
        for (let n = 0; n < 12 && this.wouldMatch(x, y, color); n++) color = this.pick(colors);
        cell.tile = this.newTile(color, x, y);
      }
      if (this.hint()) return;
    }
  }

  private colorAt(x: number, y: number): number {
    const tile = this.cell(x, y)?.tile;
    return tile && !tile.barrel ? tile.color : -1;
  }

  /** While filling the board top-left to bottom-right: would `color` at x,y finish a match? */
  private wouldMatch(x: number, y: number, color: number): boolean {
    const c = (dx: number, dy: number): boolean => this.colorAt(x + dx, y + dy) === color;
    return (c(-1, 0) && c(-2, 0)) || (c(0, -1) && c(0, -2)) || (c(-1, 0) && c(0, -1) && c(-1, -1));
  }

  /** Does the tile here roll with its shelf? */
  movable(index: number): boolean {
    const cell = this.cells[index];
    return !!cell && !cell.hole && !cell.block && !!cell.tile;
  }

  /* ---------- matches ---------- */

  /**
   * Every group of matched tiles on the board: runs of three or more, and 2x2 squares. Shapes
   * that share a tile count as one group.
   */
  matches(): Match[] {
    const color = (x: number, y: number): number => {
      const cell = this.cell(x, y);
      if (!cell || cell.hole || cell.block) return -1;
      return this.colorAt(x, y);
    };
    const group = new Int32Array(CELLS).fill(-1);
    const parent: number[] = [];
    const find = (a: number): number => {
      let root = a;
      while (parent[root] !== root) root = parent[root] ?? root;
      return root;
    };
    interface Shape {
      cells: number[];
      line: number; // the longest run in it
      horizontal: boolean;
      vertical: boolean;
      square: boolean;
    }
    const shapes: Shape[] = [];
    const add = (cells: number[], line: number, dir: 'h' | 'v' | 'sq'): void => {
      const id = parent.length;
      parent.push(id);
      shapes.push({
        cells,
        line,
        horizontal: dir === 'h',
        vertical: dir === 'v',
        square: dir === 'sq',
      });
      for (const i of cells) {
        const old = group[i] ?? -1;
        if (old !== -1) parent[find(old)] = find(id);
        group[i] = id;
      }
    };
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const c = color(x, y);
        if (c < 0) continue;
        if (color(x - 1, y) !== c) {
          let n = 1;
          while (color(x + n, y) === c) n++;
          if (n >= 3)
            add(
              Array.from({ length: n }, (_, k) => cellIndex(x + k, y)),
              n,
              'h',
            );
        }
        if (color(x, y - 1) !== c) {
          let n = 1;
          while (color(x, y + n) === c) n++;
          if (n >= 3)
            add(
              Array.from({ length: n }, (_, k) => cellIndex(x, y + k)),
              n,
              'v',
            );
        }
        if (color(x + 1, y) === c && color(x, y + 1) === c && color(x + 1, y + 1) === c)
          add(
            [cellIndex(x, y), cellIndex(x + 1, y), cellIndex(x, y + 1), cellIndex(x + 1, y + 1)],
            2,
            'sq',
          );
      }
    }
    const merged = new Map<number, Shape>();
    shapes.forEach((shape, id) => {
      const root = find(id);
      const into = merged.get(root);
      if (!into) {
        merged.set(root, { ...shape, cells: [...shape.cells] });
        return;
      }
      for (const i of shape.cells) if (!into.cells.includes(i)) into.cells.push(i);
      // the longest run decides whether a hoop lies along the row or the column
      if (shape.line > into.line) into.line = shape.line;
      into.horizontal ||= shape.horizontal;
      into.vertical ||= shape.vertical;
      into.square ||= shape.square;
    });
    const result: Match[] = [];
    for (const shape of merged.values()) {
      const first = shape.cells[0] ?? 0;
      let special: Special = 'none';
      if (shape.line >= 5) special = 'mallet';
      else if (shape.horizontal && shape.vertical) special = 'masu';
      else if (shape.line === 4) special = shape.horizontal ? 'hoopH' : 'hoopV';
      else if (shape.square) special = 'tokkuri';
      result.push({ cells: shape.cells, color: this.colorAt(cellX(first), cellY(first)), special });
    }
    return result;
  }

  /* ---------- rolling a shelf ---------- */

  adjacent(a: number, b: number): boolean {
    return Math.abs(cellX(a) - cellX(b)) + Math.abs(cellY(a) - cellY(b)) === 1;
  }

  private swapTiles(a: number, b: number): void {
    const ca = this.at(a),
      cb = this.at(b);
    const t = ca.tile;
    ca.tile = cb.tile;
    cb.tile = t;
  }

  /**
   * The cells of a row or column whose barrels roll, in order (left to right, or top to bottom).
   * Holes and blocked cells stay put, and the barrels roll past them.
   */
  line(axis: Axis, n: number): number[] {
    const out: number[] = [];
    for (let k = 0; k < (axis === 'row' ? COLS : ROWS); k++) {
      const index = axis === 'row' ? cellIndex(k, n) : cellIndex(n, k);
      if (this.movable(index)) out.push(index);
    }
    return out;
  }

  /**
   * Rolls a whole row (right for a positive `by`) or column (down) that many places. Barrels that
   * roll off one end come back on at the other. Their drawn places are left for main.ts.
   */
  roll(axis: Axis, n: number, by: number): void {
    const cells = this.line(axis, n);
    const count = cells.length;
    if (count < 2) return;
    const tiles = cells.map((index) => this.at(index).tile);
    cells.forEach((index, slot) => {
      this.at(index).tile = tiles[(((slot - by) % count) + count) % count] ?? null;
    });
  }

  /** Would rolling this shelf that far line anything up? */
  canRoll(axis: Axis, n: number, by: number): boolean {
    const count = this.line(axis, n).length;
    if (count < 2 || by % count === 0) return false;
    this.roll(axis, n, by);
    const found = this.matches().length > 0;
    this.roll(axis, n, -by);
    return found;
  }

  /** Two specials side by side go off together. The neighbour of the special at `index` to use. */
  partner(index: number): number {
    const rank: Special[] = ['none', 'hoopH', 'hoopV', 'masu', 'tokkuri', 'mallet'];
    let best = -1,
      bestRank = 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const x = cellX(index) + dx,
        y = cellY(index) + dy;
      if (!inside(x, y)) continue;
      const other = cellIndex(x, y);
      const tile = this.at(other).tile;
      if (!this.movable(other) || !tile || tile.barrel) continue;
      const r = rank.indexOf(tile.special);
      if (r > bestRank) {
        bestRank = r;
        best = other;
      }
    }
    return best;
  }

  /** A roll that lines something up, picked at random so the hint is not always the top one. */
  hint(): Roll | null {
    const found: Roll[] = [];
    for (const axis of ['row', 'col'] as const)
      for (let n = 0; n < (axis === 'row' ? ROWS : COLS); n++) {
        const count = this.line(axis, n).length;
        // the shortest way round: one to the left is the same roll as seven to the right
        for (let by = 1; by < count; by++)
          if (this.canRoll(axis, n, by))
            found.push({ axis, n, by: by > count / 2 ? by - count : by });
      }
    // short rolls are the ones a player can see, so hint those first
    const short = found.filter((roll) => Math.abs(roll.by) === 1);
    const from = short.length > 0 ? short : found;
    return from[this.pick(from.length)] ?? null;
  }

  /** Deals the plain tiles out again until there is a move and nothing already matched. */
  shuffle(): void {
    const spots: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      const tile = this.at(i).tile;
      if (this.movable(i) && tile && !tile.barrel) spots.push(i);
    }
    for (let tries = 0; tries < 200; tries++) {
      for (let i = spots.length - 1; i > 0; i--) {
        const a = spots[i] ?? 0,
          b = spots[this.pick(i + 1)] ?? 0;
        this.swapTiles(a, b);
      }
      if (this.matches().length === 0 && this.hint()) return;
    }
    // a board this stubborn gets new colours instead
    for (const i of spots) {
      const tile = this.at(i).tile;
      if (tile?.special === 'none') tile.color = this.pick(this.colors);
    }
  }

  /* ---------- clearing ---------- */

  /** The cells a special reaches when it goes off at `index`. */
  private reach(index: number, special: Special, power = 0): number[] {
    const x = cellX(index),
      y = cellY(index);
    const out: number[] = [];
    const push = (px: number, py: number): void => {
      if (inside(px, py)) out.push(cellIndex(px, py));
    };
    if (special === 'hoopH') for (let k = 0; k < COLS; k++) push(k, y);
    else if (special === 'hoopV') for (let k = 0; k < ROWS; k++) push(x, k);
    else if (special === 'masu') {
      // a 5x5 with the corners off; two together, a 7x7
      const r = 2 + power;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++)
          if (power > 0 || Math.abs(dx) + Math.abs(dy) < 2 * r) push(x + dx, y + dy);
    } else if (special === 'tokkuri') {
      for (const [dx, dy] of NEIGHBOURS) push(x + dx, y + dy);
      out.push(...this.pourTargets(3 + power, new Set([index, ...out])));
    } else if (special === 'mallet') {
      const color = this.commonColor();
      for (let i = 0; i < CELLS; i++) if (this.colorHere(i) === color) out.push(i);
    }
    return out;
  }

  private colorHere(index: number): number {
    const cell = this.at(index);
    if (cell.hole || cell.block || !cell.tile || cell.tile.barrel) return -1;
    return cell.tile.color;
  }

  /** The colour with the most tiles on the board. */
  private commonColor(): number {
    const counts = new Array<number>(6).fill(0);
    for (let i = 0; i < CELLS; i++) {
      const c = this.colorHere(i);
      if (c >= 0) counts[c] = (counts[c] ?? 0) + 1;
    }
    return counts.indexOf(Math.max(...counts));
  }

  /**
   * Where a tokkuri pours: on what the stage still needs. Wild yeast first, then straw, husk, the
   * tile under an offering barrel, a wanted colour, and after that anything.
   */
  pourTargets(count: number, not: Set<number>): number[] {
    const ranked: { index: number; rank: number }[] = [];
    for (let i = 0; i < CELLS; i++) {
      const cell = this.at(i);
      if (cell.hole || not.has(i)) continue;
      let rank = 9;
      if (cell.block?.kind === 'yeast') rank = 0;
      else if (cell.block) rank = 1;
      else if (!cell.tile || cell.tile.barrel) continue;
      else if (cell.husk > 0) rank = 2;
      else if (this.cell(cellX(i), cellY(i) - 1)?.tile?.barrel === true) rank = 3;
      else if (this.wanted.includes(cell.tile.color)) rank = 4;
      ranked.push({ index: i, rank: rank + this.rng() * 0.9 });
    }
    ranked.sort((a, b) => a.rank - b.rank);
    return ranked.slice(0, count).map((r) => r.index);
  }

  /**
   * Bursts cells, and everything the specials among them set off. `start` is what goes first.
   * `matched` are tiles cleared by a match, which also wear down the blockers beside them.
   * `keep` are cells whose tile turns into a special instead of bursting.
   */
  clear(
    start: readonly { index: number; delay: number }[],
    matched: readonly number[] = [],
    keep: readonly { index: number; special: Special }[] = [],
    firstShots: readonly Shot[] = [],
  ): ClearResult {
    const result: ClearResult = { bursts: [], shots: [...firstShots], made: [] };
    const seen = new Set<number>();
    const kept = new Map<number, Special>();
    for (const k of keep) kept.set(k.index, k.special);
    const queue = start.map((s) => ({ ...s }));
    const hitBlock = (index: number, delay: number): void => {
      const cell = this.at(index);
      if (!cell.block) return;
      const kind = cell.block.kind;
      cell.block.hp--;
      const gone = cell.block.hp <= 0;
      if (gone) cell.block = null;
      result.bursts.push({
        index,
        delay,
        tile: null,
        husk: false,
        block: kind,
        blockGone: gone,
        fired: 'none',
      });
    };
    for (const index of matched) {
      for (const [dx, dy] of NEIGHBOURS) {
        const x = cellX(index) + dx,
          y = cellY(index) + dy;
        if (!inside(x, y)) continue;
        const n = cellIndex(x, y);
        if (this.at(n).block && !seen.has(n)) {
          seen.add(n);
          hitBlock(n, 0.05);
        }
      }
    }
    while (queue.length) {
      queue.sort((a, b) => a.delay - b.delay);
      const next = queue.shift();
      if (!next || seen.has(next.index)) continue;
      seen.add(next.index);
      const cell = this.at(next.index);
      if (cell.hole) continue;
      if (cell.block) {
        hitBlock(next.index, next.delay);
        continue;
      }
      const tile = cell.tile;
      if (!tile || tile.barrel) continue;
      const husk = cell.husk > 0;
      if (husk) cell.husk--;
      const becomes = kept.get(next.index);
      if (becomes !== undefined && tile.special === 'none') {
        tile.special = becomes;
        if (becomes === 'mallet') tile.color = -1;
        tile.born = 0;
        result.made.push({ index: next.index, special: becomes });
        if (husk)
          result.bursts.push({
            index: next.index,
            delay: next.delay,
            tile: null,
            husk,
            block: null,
            blockGone: false,
            fired: 'none',
          });
        continue;
      }
      cell.tile = null;
      result.bursts.push({
        index: next.index,
        delay: next.delay,
        tile,
        husk,
        block: null,
        blockGone: false,
        fired: tile.special,
      });
      if (tile.special !== 'none') {
        const targets = this.reach(next.index, tile.special);
        result.shots.push({
          index: next.index,
          special: tile.special,
          delay: next.delay,
          targets,
        });
        for (const t of targets)
          queue.push({ index: t, delay: next.delay + 0.1 + this.spread(next.index, t) });
      }
    }
    return result;
  }

  /** How much later a blast reaches `to` than it left `from`: it sweeps outward. */
  private spread(from: number, to: number): number {
    return 0.03 * (Math.abs(cellX(from) - cellX(to)) + Math.abs(cellY(from) - cellY(to)));
  }

  /** Clears every match on the board. `prefer`: where a new special should appear if it can. */
  clearMatches(found: readonly Match[], prefer: readonly number[] = []): ClearResult {
    const start: { index: number; delay: number }[] = [];
    const matched: number[] = [];
    const keep: { index: number; special: Special }[] = [];
    for (const match of found) {
      for (const index of match.cells) {
        start.push({ index, delay: 0 });
        matched.push(index);
      }
      if (match.special === 'none') continue;
      const plain = match.cells.filter((i) => this.at(i).tile?.special === 'none');
      const spot =
        plain.find((i) => prefer.includes(i)) ?? plain[Math.floor(plain.length / 2)] ?? -1;
      if (spot >= 0) keep.push({ index: spot, special: match.special });
    }
    return this.clear(start, matched, keep);
  }

  /** Two specials set off side by side (see partner): the big ones. `b` is where it goes off. */
  clearCombo(a: number, b: number): ClearResult {
    const ta = this.at(a).tile,
      tb = this.at(b).tile;
    if (!ta || !tb) return { bursts: [], shots: [], made: [] };
    const start: { index: number; delay: number }[] = [];
    const shots: Shot[] = [];
    const go = (index: number, delay: number): void => {
      start.push({ index, delay });
    };
    const defuse = (tile: Tile): void => {
      tile.special = 'none';
      if (tile.color < 0) tile.color = this.commonColor();
    };
    go(a, 0);
    go(b, 0);
    const sa = ta.special,
      sb = tb.special;
    const hoop = (s: Special): boolean => s === 'hoopH' || s === 'hoopV';
    const shoot = (index: number, special: Special, targets: number[], delay = 0): void => {
      shots.push({ index, special, delay, targets });
      for (const t of targets) go(t, delay + 0.1 + this.spread(index, t));
    };
    if (sa === 'mallet' || sb === 'mallet') {
      const other = sa === 'mallet' ? tb : ta;
      const targets: number[] = [];
      if (other.special === 'mallet') {
        // two mallets: the whole board
        for (let i = 0; i < CELLS; i++) targets.push(i);
      } else {
        // every tile of the other's colour goes, and goes off as the other's special if it has one
        const color = other.color;
        const as = other.special;
        for (let i = 0; i < CELLS; i++) {
          const tile = this.at(i).tile;
          if (this.colorHere(i) !== color || !tile) continue;
          targets.push(i);
          if (as !== 'none' && tile.special === 'none')
            tile.special = hoop(as) ? (this.rng() < 0.5 ? 'hoopH' : 'hoopV') : as;
        }
      }
      defuse(ta.special === 'mallet' ? ta : tb);
      if (other.special === 'mallet') defuse(other);
      shoot(b, 'mallet', targets);
    } else if (sa === 'tokkuri' || sb === 'tokkuri') {
      // a tokkuri carries the other special to what the stage needs
      const other = sa === 'tokkuri' ? sb : sa;
      const count = other === 'tokkuri' ? 7 : 3;
      const targets = this.pourTargets(count, new Set([a, b]));
      defuse(ta);
      defuse(tb);
      if (other === 'tokkuri') shoot(b, 'tokkuri', targets);
      else {
        shots.push({ index: b, special: 'tokkuri', delay: 0, targets });
        for (const t of targets) {
          const special: Special = hoop(other) ? (this.rng() < 0.5 ? 'hoopH' : 'hoopV') : other;
          shoot(t, special, this.reach(t, special), 0.25);
          go(t, 0.25);
        }
      }
    } else if (hoop(sa) && hoop(sb)) {
      defuse(ta);
      defuse(tb);
      shoot(b, 'hoopH', this.reach(b, 'hoopH'));
      shoot(b, 'hoopV', this.reach(b, 'hoopV'));
    } else if (sa === 'masu' && sb === 'masu') {
      defuse(ta);
      defuse(tb);
      shoot(b, 'masu', this.reach(b, 'masu', 1));
    } else {
      // hoop and masu: three rows and three columns
      defuse(ta);
      defuse(tb);
      const x = cellX(b),
        y = cellY(b);
      for (let d = -1; d <= 1; d++) {
        if (inside(x, y + d))
          shoot(cellIndex(x, y + d), 'hoopH', this.reach(cellIndex(x, y + d), 'hoopH'));
        if (inside(x + d, y))
          shoot(cellIndex(x + d, y), 'hoopV', this.reach(cellIndex(x + d, y), 'hoopV'));
      }
    }
    return this.clear(start, [], [], shots);
  }

  /** Sets off the special at `index` where it stands. */
  clearSpecial(index: number): ClearResult {
    return this.clear([{ index, delay: 0 }]);
  }

  /* ---------- gravity ---------- */

  /** True when nothing can ever fall into this cell from straight above. */
  private topOfColumn(x: number, y: number): boolean {
    for (let k = y - 1; k >= 0; k--) if (!this.at(cellIndex(x, k)).hole) return false;
    return true;
  }

  /** The cell a tile would fall from into x,y: the first one above that is not a hole. */
  private above(x: number, y: number): number {
    for (let k = y - 1; k >= 0; k--) if (!this.at(cellIndex(x, k)).hole) return cellIndex(x, k);
    return -1;
  }

  /**
   * Lets everything fall and fills the board from the top. Tiles slide diagonally round blockers.
   * Only the cells change here; each tile's drawn place is left behind, so main.ts sees it fall.
   * Returns how many offering barrels came in.
   */
  settle(): number {
    const spawned = new Array<number>(COLS).fill(0);
    let barrels = 0;
    const open = (i: number): boolean => {
      const cell = this.at(i);
      return !cell.hole && !cell.block && !cell.tile;
    };
    const straight = (): boolean => {
      let moved = false;
      for (let y = ROWS - 1; y >= 0; y--) {
        for (let x = 0; x < COLS; x++) {
          const i = cellIndex(x, y);
          if (!open(i)) continue;
          const cell = this.at(i);
          if (this.topOfColumn(x, y)) {
            const n = (spawned[x] = (spawned[x] ?? 0) + 1);
            const barrel = this.barrelsToCome > 0 && this.rng() < 0.3;
            if (barrel) {
              this.barrelsToCome--;
              barrels++;
            }
            cell.tile = this.newTile(
              barrel ? -1 : this.pick(this.colors),
              x,
              y - n,
              'none',
              barrel,
            );
            moved = true;
            continue;
          }
          const from = this.above(x, y);
          if (from >= 0 && this.movable(from)) {
            cell.tile = this.at(from).tile;
            this.at(from).tile = null;
            moved = true;
          }
        }
      }
      return moved;
    };
    const diagonal = (): boolean => {
      for (let y = ROWS - 1; y >= 1; y--) {
        for (let x = 0; x < COLS; x++) {
          const i = cellIndex(x, y);
          if (!open(i)) continue;
          // straight() has finished, so nothing can reach this cell from above: feed it from the side
          for (const dx of this.rng() < 0.5 ? [-1, 1] : [1, -1]) {
            const side = inside(x + dx, y - 1) ? cellIndex(x + dx, y - 1) : -1;
            if (side >= 0 && this.movable(side)) {
              this.at(i).tile = this.at(side).tile;
              this.at(side).tile = null;
              return true;
            }
          }
        }
      }
      return false;
    };
    for (let guard = 0; guard < 400; guard++) {
      while (straight());
      if (!diagonal()) break;
    }
    return barrels;
  }

  /** The lowest cell of each column: where an offering barrel is delivered. */
  exits(): number[] {
    const out: number[] = [];
    for (let x = 0; x < COLS; x++)
      for (let y = ROWS - 1; y >= 0; y--)
        if (!this.at(cellIndex(x, y)).hole) {
          out.push(cellIndex(x, y));
          break;
        }
    return out;
  }

  /** Takes the offering barrels that have reached the bottom off the board. */
  deliver(): { index: number; tile: Tile }[] {
    const out: { index: number; tile: Tile }[] = [];
    for (const index of this.exits()) {
      const cell = this.at(index);
      if (cell.tile?.barrel === true) {
        out.push({ index, tile: cell.tile });
        cell.tile = null;
      }
    }
    return out;
  }

  /** Wild yeast creeps onto one plain tile beside it. Returns where, or -1 if it had no room. */
  spreadYeast(): number {
    const options: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      if (this.at(i).block?.kind !== 'yeast') continue;
      for (const [dx, dy] of NEIGHBOURS) {
        const x = cellX(i) + dx,
          y = cellY(i) + dy;
        if (!inside(x, y)) continue;
        const n = cellIndex(x, y);
        const tile = this.at(n).tile;
        if (this.movable(n) && tile && !tile.barrel && tile.special === 'none') options.push(n);
      }
    }
    const index = options[this.pick(options.length)];
    if (index === undefined) return -1;
    const cell = this.at(index);
    cell.tile = null;
    cell.block = { kind: 'yeast', hp: 1 };
    return index;
  }

  /** Turns a few plain tiles into specials (the KANPAI! round). Returns where. */
  gift(count: number): number[] {
    const plain: number[] = [];
    for (let i = 0; i < CELLS; i++) {
      const tile = this.at(i).tile;
      if (this.movable(i) && tile && !tile.barrel && tile.special === 'none') plain.push(i);
    }
    const out: number[] = [];
    const kinds: readonly Special[] = ['hoopH', 'hoopV', 'masu', 'tokkuri'];
    for (let n = 0; n < count && plain.length; n++) {
      const index = plain.splice(this.pick(plain.length), 1)[0] ?? 0;
      const tile = this.at(index).tile;
      if (!tile) continue;
      tile.special = kinds[this.pick(kinds.length)] ?? 'masu';
      tile.born = 0;
      out.push(index);
    }
    return out;
  }

  /* ---------- counting, for the goals ---------- */

  count(what: 'husk' | BlockKind | 'barrel'): number {
    let n = 0;
    for (const cell of this.cells) {
      if (cell.hole) continue;
      if (what === 'husk') n += cell.husk;
      else if (what === 'barrel') n += cell.tile?.barrel === true ? 1 : 0;
      else if (cell.block?.kind === what) n++;
    }
    return n;
  }
}
