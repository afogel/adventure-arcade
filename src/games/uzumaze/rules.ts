// Uzumaze!: pure simulation rules for the Naruto whirlpool current-grid puzzle.
// Zero DOM access so tests/engine/uzumaze.test.ts can unit-test every tile and solve every crossing.

export const COLS = 5;
export const ROWS = 6;
export const MAX_STEPS = 40;
export const MAX_VOYAGES = 16;

export type Dir = 'N' | 'E' | 'S' | 'W';
export type HullColor = 'red' | 'gold' | 'mint';
export type Charm = 'hat' | 'cam' | 'onion';
export type Propulsion = 'bubble' | 'jet';
export type Trait = HullColor | Charm | Propulsion;
export type SwitchColor = 'coral' | 'amber';

export interface Boat {
  readonly id: number;
  readonly color: HullColor;
  readonly charm: Charm;
  readonly prop: Propulsion;
  readonly vip?: true;
}

export interface HeldBoat {
  readonly boat: Boat;
  readonly enterDir: Dir;
}

export type Tile =
  | { kind: 'water' }
  | { kind: 'whirlpool' }
  | { kind: 'arrow'; dir: Dir }
  | { kind: 'flip'; dir: Dir; alt: Dir }
  | { kind: 'trait'; trait: Trait; dir: Dir }
  | { kind: 'switch'; color: SwitchColor }
  | { kind: 'colorArrow'; color: SwitchColor; dir: Dir; alt: Dir }
  | { kind: 'anchor'; color: SwitchColor; held: HeldBoat | null }
  | { kind: 'photo'; snapped: boolean };

export type VoyageOutcome = 'safe' | 'whirlpool' | 'out' | 'loop' | 'parked';

export type StepEvent =
  'turn' | 'flip' | 'traitMatch' | 'bell' | 'anchorHold' | 'bumpPush' | 'photo';

export interface VoyageStep {
  readonly col: number;
  readonly row: number;
  readonly dir: Dir;
  readonly outDir: Dir;
  readonly events: readonly StepEvent[];
  readonly switchColor?: SwitchColor;
  readonly freedBoatId?: number;
}

export interface VoyageTrace {
  readonly boat: Boat;
  readonly startCol: number;
  readonly startRow: number;
  readonly startDir: Dir;
  readonly fromAnchor: boolean;
  readonly steps: readonly VoyageStep[];
  readonly outcome: VoyageOutcome;
  readonly exitCol: number;
  readonly exitRow: number;
}

export interface LaunchResult {
  readonly nextGrid: Tile[][];
  readonly voyages: readonly VoyageTrace[];
  readonly savedBoats: readonly Boat[];
  readonly lostBoats: readonly Boat[];
  readonly saved: number;
  readonly lost: number;
  readonly photosSnapped: number;
  readonly flippedCount: number;
  readonly bellsRung: number;
  readonly bumps: number;
}

export interface PreviewPoint {
  readonly col: number;
  readonly row: number;
  readonly dir: Dir;
  readonly terminal?: VoyageOutcome;
}

export interface CrossingScoreInput {
  readonly totalBoats: number;
  readonly saved: number;
  readonly savedVip: number;
  readonly lost: number;
  readonly stranded: number;
  readonly streakBonus: number;
  readonly photosSnapped: number;
  readonly shiftsLeft: number;
  readonly elapsedSecs: number;
}

export interface CrossingScoreBreakdown {
  readonly passed: boolean;
  readonly safeBase: number;
  readonly vipBonus: number;
  readonly streakBonus: number;
  readonly photoBonus: number;
  readonly perfectBonus: number;
  readonly tideBonus: number;
  readonly speedBonus: number;
  readonly total: number;
}

export const SCORE_SAFE_BOAT = 400;
export const SCORE_VIP_BONUS = 200;
export const SCORE_STREAK_STEP = 100;
export const SCORE_STREAK_CAP = 400;
export const SCORE_PHOTO = 250;
export const SCORE_PERFECT = 1000;
export const SCORE_UNUSED_SHIFT = 300;
export const SCORE_SPEED_MAX = 500;
export const SCORE_SPEED_DECAY = 5;

export function dirDelta(dir: Dir): { readonly dc: number; readonly dr: number } {
  switch (dir) {
    case 'N':
      return { dc: 0, dr: -1 };
    case 'E':
      return { dc: 1, dr: 0 };
    case 'S':
      return { dc: 0, dr: 1 };
    case 'W':
      return { dc: -1, dr: 0 };
  }
}

export function boatHasTrait(boat: Boat, trait: Trait): boolean {
  switch (trait) {
    case 'red':
    case 'gold':
    case 'mint':
      return boat.color === trait;
    case 'hat':
    case 'cam':
    case 'onion':
      return boat.charm === trait;
    case 'bubble':
    case 'jet':
      return boat.prop === trait;
  }
}

export function cloneTile(tile: Tile): Tile {
  switch (tile.kind) {
    case 'water':
      return { kind: 'water' };
    case 'whirlpool':
      return { kind: 'whirlpool' };
    case 'arrow':
      return { kind: 'arrow', dir: tile.dir };
    case 'flip':
      return { kind: 'flip', dir: tile.dir, alt: tile.alt };
    case 'trait':
      return { kind: 'trait', trait: tile.trait, dir: tile.dir };
    case 'switch':
      return { kind: 'switch', color: tile.color };
    case 'colorArrow':
      return { kind: 'colorArrow', color: tile.color, dir: tile.dir, alt: tile.alt };
    case 'anchor':
      return {
        kind: 'anchor',
        color: tile.color,
        held: tile.held ? { boat: tile.held.boat, enterDir: tile.held.enterDir } : null,
      };
    case 'photo':
      return { kind: 'photo', snapped: tile.snapped };
  }
}

export function cloneGrid(grid: readonly (readonly Tile[])[]): Tile[][] {
  return grid.map((row) => row.map(cloneTile));
}

export function tileAt(
  grid: readonly (readonly Tile[])[],
  col: number,
  row: number,
): Tile | undefined {
  const r = grid[row];
  return r ? r[col] : undefined;
}

/** Counts how many boats are currently held in anchor eddies on the grid. */
export function countAnchored(grid: readonly (readonly Tile[])[]): number {
  let count = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile.kind === 'anchor' && tile.held !== null) count += 1;
    }
  }
  return count;
}

/** Flips every Flip-Flop current tile (dir <-> alt). Returns how many tiles flipped. */
export function applyTideShift(grid: Tile[][]): number {
  let flipped = 0;
  for (const row of grid) {
    for (const tile of row) {
      if (tile.kind === 'flip') {
        const prev = tile.dir;
        tile.dir = tile.alt;
        tile.alt = prev;
        flipped += 1;
      }
    }
  }
  return flipped;
}

/** Minimum boats saved required to pass a crossing. */
export function passThreshold(totalBoats: number): number {
  return Math.ceil(totalBoats * 0.6);
}

interface PendingRun {
  readonly boat: Boat;
  readonly startCol: number;
  readonly startRow: number;
  readonly startDir: Dir;
  readonly fromAnchor: boolean;
}

/**
 * Simulates launching `boat` into `gateCol` (entering row `ROWS - 1` heading `'N'`).
 * Never mutates the caller's `grid`. Resolves the primary boat plus any boats freed
 * by switches or bump-pushed out of anchor eddies in FIFO order.
 */
export function simulateLaunch(
  sourceGrid: readonly (readonly Tile[])[],
  boat: Boat,
  gateCol: number,
): LaunchResult {
  const grid = cloneGrid(sourceGrid);
  const voyages: VoyageTrace[] = [];
  const savedBoats: Boat[] = [];
  const lostBoats: Boat[] = [];
  let photosSnapped = 0;
  let flippedCount = 0;
  let bellsRung = 0;
  let bumps = 0;

  const queue: PendingRun[] = [
    { boat, startCol: gateCol, startRow: ROWS - 1, startDir: 'N', fromAnchor: false },
  ];

  while (queue.length > 0) {
    const run = queue.shift();
    if (!run) break;
    if (voyages.length >= MAX_VOYAGES) {
      voyages.push({
        boat: run.boat,
        startCol: run.startCol,
        startRow: run.startRow,
        startDir: run.startDir,
        fromAnchor: run.fromAnchor,
        steps: [],
        outcome: 'loop',
        exitCol: run.startCol,
        exitRow: run.startRow,
      });
      lostBoats.push(run.boat);
      continue;
    }
    let col = run.startCol;
    let row = run.startRow;
    let dir = run.startDir;
    const steps: VoyageStep[] = [];
    let outcome: VoyageOutcome = 'loop';
    let exitCol = col;
    let exitRow = row;

    if (run.fromAnchor) {
      const { dc, dr } = dirDelta(dir);
      col += dc;
      row += dr;
      if (row < 0) {
        outcome = 'safe';
        exitCol = col;
        exitRow = row;
      } else if (col < 0 || col >= COLS || row >= ROWS) {
        outcome = 'out';
        exitCol = col;
        exitRow = row;
      }
    }

    let stepCount = 0;
    while (outcome === 'loop' && stepCount < MAX_STEPS) {
      if (row < 0) {
        outcome = 'safe';
        exitCol = col;
        exitRow = row;
        break;
      }
      if (col < 0 || col >= COLS || row >= ROWS) {
        outcome = 'out';
        exitCol = col;
        exitRow = row;
        break;
      }

      const tile = tileAt(grid, col, row);
      if (!tile) {
        outcome = 'out';
        exitCol = col;
        exitRow = row;
        break;
      }

      const events: StepEvent[] = [];
      let switchColor: SwitchColor | undefined;
      let freedBoatId: number | undefined;
      const enterDir = dir;
      let outDir = dir;

      switch (tile.kind) {
        case 'water':
          break;
        case 'whirlpool':
          steps.push({ col, row, dir: enterDir, outDir: enterDir, events });
          outcome = 'whirlpool';
          exitCol = col;
          exitRow = row;
          break;
        case 'arrow':
          if (tile.dir !== dir) events.push('turn');
          outDir = tile.dir;
          break;
        case 'flip': {
          if (tile.dir !== dir) events.push('turn');
          outDir = tile.dir;
          const prev = tile.dir;
          tile.dir = tile.alt;
          tile.alt = prev;
          events.push('flip');
          flippedCount += 1;
          break;
        }
        case 'trait':
          if (boatHasTrait(run.boat, tile.trait)) {
            if (tile.dir !== dir) events.push('turn');
            events.push('traitMatch');
            outDir = tile.dir;
          }
          break;
        case 'switch': {
          events.push('bell');
          switchColor = tile.color;
          bellsRung += 1;
          for (let rr = 0; rr < grid.length; rr += 1) {
            const gRow = grid[rr];
            if (!gRow) continue;
            for (let cc = 0; cc < gRow.length; cc += 1) {
              const target = gRow[cc];
              if (!target) continue;
              if (target.kind === 'colorArrow' && target.color === tile.color) {
                const prev = target.dir;
                target.dir = target.alt;
                target.alt = prev;
              } else if (
                target.kind === 'anchor' &&
                target.color === tile.color &&
                target.held !== null
              ) {
                const freed = target.held;
                target.held = null;
                freedBoatId = freed.boat.id;
                queue.push({
                  boat: freed.boat,
                  startCol: cc,
                  startRow: rr,
                  startDir: freed.enterDir,
                  fromAnchor: true,
                });
              }
            }
          }
          break;
        }
        case 'colorArrow':
          if (tile.dir !== dir) events.push('turn');
          outDir = tile.dir;
          break;
        case 'anchor': {
          if (tile.held === null) {
            tile.held = { boat: run.boat, enterDir };
            events.push('anchorHold');
            steps.push({ col, row, dir: enterDir, outDir: enterDir, events });
            outcome = 'parked';
            exitCol = col;
            exitRow = row;
          } else {
            const bumped = tile.held;
            tile.held = { boat: run.boat, enterDir };
            events.push('bumpPush');
            freedBoatId = bumped.boat.id;
            bumps += 1;
            queue.push({
              boat: bumped.boat,
              startCol: col,
              startRow: row,
              startDir: enterDir,
              fromAnchor: true,
            });
            steps.push({ col, row, dir: enterDir, outDir: enterDir, events, freedBoatId });
            outcome = 'parked';
            exitCol = col;
            exitRow = row;
          }
          break;
        }
        case 'photo':
          if (!tile.snapped) {
            tile.snapped = true;
            photosSnapped += 1;
            events.push('photo');
          }
          break;
      }

      if (outcome !== 'loop') break;

      const step: VoyageStep = {
        col,
        row,
        dir: enterDir,
        outDir,
        events,
        ...(switchColor !== undefined ? { switchColor } : {}),
        ...(freedBoatId !== undefined ? { freedBoatId } : {}),
      };
      steps.push(step);
      dir = outDir;
      const { dc, dr } = dirDelta(dir);
      col += dc;
      row += dr;
      stepCount += 1;

      if (row < 0) {
        outcome = 'safe';
        exitCol = col;
        exitRow = row;
        break;
      }
      if (col < 0 || col >= COLS || row >= ROWS) {
        outcome = 'out';
        exitCol = col;
        exitRow = row;
        break;
      }
    }

    voyages.push({
      boat: run.boat,
      startCol: run.startCol,
      startRow: run.startRow,
      startDir: run.startDir,
      fromAnchor: run.fromAnchor,
      steps,
      outcome,
      exitCol,
      exitRow,
    });

    if (outcome === 'safe') savedBoats.push(run.boat);
    else if (outcome === 'whirlpool' || outcome === 'out' || outcome === 'loop') {
      lostBoats.push(run.boat);
    }
  }

  return {
    nextGrid: grid,
    voyages,
    savedBoats,
    lostBoats,
    saved: savedBoats.length,
    lost: lostBoats.length,
    photosSnapped,
    flippedCount,
    bellsRung,
    bumps,
  };
}

/**
 * Non-mutating sonar preview for mobile aim feedback.
 * Traces the primary boat up to `maxSteps` cells from `gateCol`.
 */
export function previewPath(
  sourceGrid: readonly (readonly Tile[])[],
  boat: Boat,
  gateCol: number,
  maxSteps: number,
): PreviewPoint[] {
  if (maxSteps <= 0) return [];
  const res = simulateLaunch(sourceGrid, boat, gateCol);
  const first = res.voyages[0];
  if (!first) return [];
  const out: PreviewPoint[] = [];
  const limit = Math.min(maxSteps, first.steps.length);
  for (let i = 0; i < limit; i += 1) {
    const step = first.steps[i];
    if (!step) continue;
    const isLast = i === first.steps.length - 1;
    out.push({
      col: step.col,
      row: step.row,
      dir: step.outDir,
      ...(isLast ? { terminal: first.outcome } : {}),
    });
  }
  return out;
}

/** Computes crossing breakdown and pass/fail status. */
export function scoreCrossing(input: CrossingScoreInput): CrossingScoreBreakdown {
  const passed = input.saved >= passThreshold(input.totalBoats);
  const safeBase = input.saved * SCORE_SAFE_BOAT;
  const vipBonus = input.savedVip * SCORE_VIP_BONUS;
  const photoBonus = input.photosSnapped * SCORE_PHOTO;
  const perfectBonus =
    input.saved === input.totalBoats && input.lost === 0 && input.stranded === 0
      ? SCORE_PERFECT
      : 0;
  const tideBonus = passed ? input.shiftsLeft * SCORE_UNUSED_SHIFT : 0;
  const speedBonus = passed
    ? Math.max(0, Math.round(SCORE_SPEED_MAX - input.elapsedSecs * SCORE_SPEED_DECAY))
    : 0;
  return {
    passed,
    safeBase,
    vipBonus,
    streakBonus: input.streakBonus,
    photoBonus,
    perfectBonus,
    tideBonus,
    speedBonus,
    total:
      safeBase +
      vipBonus +
      streakBonusOrZero(input.streakBonus) +
      photoBonus +
      perfectBonus +
      tideBonus +
      speedBonus,
  };
}

function streakBonusOrZero(v: number): number {
  return v > 0 ? v : 0;
}

/** Computes the next streak value and bonus earned for a single boat outcome. */
export function updateStreak(
  prevStreak: number,
  outcome: VoyageOutcome,
): { readonly streak: number; readonly bonus: number } {
  if (outcome === 'safe') {
    const streak = prevStreak + 1;
    return { streak, bonus: Math.min(SCORE_STREAK_CAP, prevStreak * SCORE_STREAK_STEP) };
  }
  if (outcome === 'parked') {
    return { streak: prevStreak, bonus: 0 };
  }
  return { streak: 0, bonus: 0 };
}

/** Canonical state key for solver deduplication. */
export function gridKey(grid: readonly (readonly Tile[])[]): string {
  let out = '';
  for (const row of grid) {
    for (const tile of row) {
      switch (tile.kind) {
        case 'water':
          out += '.';
          break;
        case 'whirlpool':
          out += 'W';
          break;
        case 'arrow':
          out += `a${tile.dir}`;
          break;
        case 'flip':
          out += `f${tile.dir}${tile.alt}`;
          break;
        case 'trait':
          out += `t${tile.trait}${tile.dir}`;
          break;
        case 'switch':
          out += `s${tile.color}`;
          break;
        case 'colorArrow':
          out += `c${tile.color}${tile.dir}${tile.alt}`;
          break;
        case 'anchor':
          out += `k${tile.color}${tile.held ? `${String(tile.held.boat.id)}${tile.held.enterDir}` : '_'}`;
          break;
        case 'photo':
          out += tile.snapped ? 'P' : 'p';
          break;
      }
      out += '|';
    }
  }
  return out;
}
