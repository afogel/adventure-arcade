// Uzumaze!: 3 tide levels × 6 handcrafted Naruto Strait crossings (18 puzzles total).
// Every crossing is verified in tests/engine/uzumaze.test.ts with strict anti-cheese proofs:
//  1. 100% solvable with 0 Tide Shifts used and 0 boats left stranded in anchors.
//  2. Zero single-gate cheese: launching all boats from ANY single gate fails.
//  3. Sequence matters (Crossings 2-6): launching in default queue order fails.
//  4. Required mechanics are mathematically unavoidable (flip, trade-off bell, anchor, bump-push).

import type { Boat, Dir, SwitchColor, Tile, Trait } from './rules';
import { COLS, ROWS } from './rules';

export interface LevelDef {
  readonly index: number;
  readonly n: string;
  readonly m: number;
  readonly shifts: number;
  readonly previewSteps: number;
  readonly sub: string;
}

export interface CrossingDef {
  readonly id: string;
  readonly name: string;
  readonly subtitle: string;
  readonly gates: readonly number[];
  readonly boats: readonly Boat[];
  readonly grid: readonly (readonly Tile[])[];
}

export const LEVELS: readonly LevelDef[] = [
  { index: 0, n: 'CALM TIDE', m: 1, shifts: 2, previewSteps: 4, sub: '4-step sonar' },
  { index: 1, n: 'SPRING TIDE', m: 1.5, shifts: 1, previewSteps: 2, sub: '2-step sonar' },
  { index: 2, n: 'KING TIDE', m: 2, shifts: 1, previewSteps: 0, sub: 'pure logic' },
];

const W = (): Tile => ({ kind: 'water' });
const V = (): Tile => ({ kind: 'whirlpool' });
const A = (dir: Dir): Tile => ({ kind: 'arrow', dir });
const F = (dir: Dir, alt: Dir): Tile => ({ kind: 'flip', dir, alt });
const T = (trait: Trait, dir: Dir): Tile => ({ kind: 'trait', trait, dir });
const S = (color: SwitchColor): Tile => ({ kind: 'switch', color });
const C = (color: SwitchColor, dir: Dir, alt: Dir): Tile => ({
  kind: 'colorArrow',
  color,
  dir,
  alt,
});
const K = (color: SwitchColor): Tile => ({ kind: 'anchor', color, held: null });
const P = (): Tile => ({ kind: 'photo', snapped: false });

function gridOf(rows: readonly (readonly Tile[])[]): Tile[][] {
  if (rows.length !== ROWS)
    throw new Error(`Expected ${String(ROWS)} rows, got ${String(rows.length)}`);
  for (const row of rows) {
    if (row.length !== COLS)
      throw new Error(`Expected ${String(COLS)} cols, got ${String(row.length)}`);
  }
  return rows.map((r) => [...r]);
}

function boat(
  id: number,
  color: Boat['color'],
  charm: Boat['charm'],
  prop: Boat['prop'],
  vip?: true,
): Boat {
  return vip ? { id, color, charm, prop, vip: true } : { id, color, charm, prop };
}

/** 6 crossings per difficulty level (indices 0=CALM, 1=SPRING, 2=KING). */
export const CROSSINGS: readonly (readonly CrossingDef[])[] = [
  // ── CALM TIDE (Level 0) ────────────────────────────────────────────────────
  [
    {
      // Crossing 1: Pure trait sort across 2 gates + optional Gate 4 greedy onion photo detour
      id: 'c1-glass',
      name: 'GLASS FLOOR',
      subtitle: 'Matching trait badges steer your boat.',
      gates: [1, 3, 4],
      boats: [
        boat(1, 'gold', 'onion', 'bubble'),
        boat(2, 'red', 'hat', 'jet'),
        boat(3, 'gold', 'cam', 'bubble'),
        boat(4, 'red', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [W(), W(), W(), W(), W()],
        [W(), V(), W(), V(), V()],
        [W(), W(), A('N'), A('W'), T('onion', 'W')],
        [W(), T('red', 'E'), A('N'), V(), P()],
        [W(), W(), A('N'), T('gold', 'W'), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 2: Flip arrow — mandatory flip + mandatory reorder + parity-breaking Gate 0 photo detour
      id: 'c2-flip',
      name: 'TIDAL FLIP',
      subtitle: 'Reorder boats so each flip catches the next.',
      gates: [0, 1, 3],
      boats: [
        boat(1, 'gold', 'onion', 'jet'),
        boat(2, 'red', 'hat', 'bubble'),
        boat(3, 'gold', 'cam', 'bubble'),
        boat(4, 'red', 'onion', 'jet'),
      ],
      grid: gridOf([
        [W(), W(), W(), W(), W()],
        [W(), W(), V(), W(), W()],
        [P(), T('red', 'N'), F('W', 'E'), T('gold', 'N'), V()],
        [T('onion', 'W'), V(), W(), V(), W()],
        [T('gold', 'W'), T('red', 'E'), A('N'), T('gold', 'W'), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 3: Trade-off Coral Bell + 2-buoy LIVE mid-voyage Tide Shift detour on mint scout!
      // Gate 0 (red ONLY, open BEFORE bell): closes when S('coral') flips C('coral','N','E') into V(1,2)!
      // Gate 2 (mint ONLY scout): turns E into (3,4)F('N','S') -> S('coral') -> (3,1)F('N','W')!
      // Pre-launch shift kills mint South at (3,4); LIVE shift after (3,4) snaps both P(2,1) & P(1,0)!
      // Gate 4 (gold ONLY, closed BEFORE bell): opens when S('coral') flips C('coral','E','N') away from edge!
      id: 'c3-bell',
      name: 'BUOY BELLS',
      subtitle: 'Batch left first! The bell opens right and shuts left.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'cam', 'bubble'),
        boat(2, 'mint', 'onion', 'jet'),
        boat(3, 'red', 'hat', 'bubble'),
        boat(4, 'gold', 'hat', 'bubble'),
        boat(5, 'red', 'cam', 'jet'),
      ],
      grid: gridOf([
        [W(), P(), W(), W(), W()],
        [A('N'), A('N'), P(), F('N', 'W'), A('N')],
        [C('coral', 'N', 'E'), V(), W(), S('coral'), C('coral', 'E', 'N')],
        [T('mint', 'W'), W(), V(), A('N'), T('mint', 'E')],
        [T('gold', 'W'), V(), T('mint', 'E'), F('N', 'S'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 4: Anchor Eddy — park red FIRST, then scarce mint scout rings S('coral') (live shift for 2 photos!)
      id: 'c4-anchor',
      name: 'ANCHOR EDDY',
      subtitle: 'Park trapped boats first, then ring the bell to free them.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'onion', 'jet'),
        boat(2, 'gold', 'cam', 'bubble'),
        boat(3, 'red', 'hat', 'bubble'),
        boat(4, 'red', 'cam', 'jet'),
        boat(5, 'gold', 'hat', 'bubble'),
      ],
      grid: gridOf([
        [W(), P(), W(), W(), W()],
        [A('N'), A('N'), P(), F('N', 'W'), A('N')],
        [K('coral'), V(), W(), S('coral'), C('coral', 'E', 'N')],
        [T('mint', 'W'), W(), V(), A('N'), T('mint', 'E')],
        [T('gold', 'W'), V(), T('mint', 'E'), F('N', 'S'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 5: MANDATORY SIDEWAYS BUMP-PUSH + LIVE mid-voyage Tide Shift detour on lone mint!
      id: 'c5-twin',
      name: 'TWIN VORTEX',
      subtitle: 'Parked boat faces the vortex—bump it sideways to rescue!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'onion', 'jet'),
        boat(2, 'gold', 'cam', 'bubble'),
        boat(3, 'red', 'hat', 'bubble'),
        boat(4, 'gold', 'hat', 'jet'),
      ],
      grid: gridOf([
        [W(), A('N'), P(), W(), F('N', 'W')],
        [V(), W(), V(), A('N'), A('N')],
        [A('E'), W(), K('coral'), A('N'), S('coral')],
        [T('mint', 'W'), W(), T('gold', 'W'), W(), T('gold', 'E')],
        [T('red', 'W'), V(), T('mint', 'E'), V(), T('red', 'E')],
        [W(), W(), W(), W(), F('N', 'E')],
      ]),
    },
    {
      // Crossing 6: Calm Finale — Trade-off bell + Anchor + LIVE shift crossover photo + VIP boat!
      id: 'c6-onaruto',
      name: 'ONARUTO STRAIT',
      subtitle: 'Batch, park, and ring to guide Ariel & Arielle home!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'jet'),
        boat(2, 'gold', 'onion', 'bubble'),
        boat(3, 'red', 'onion', 'bubble', true),
        boat(4, 'red', 'hat', 'jet'),
        boat(5, 'gold', 'cam', 'jet'),
      ],
      grid: gridOf([
        [W(), P(), W(), W(), W()],
        [A('N'), A('N'), W(), F('N', 'W'), A('N')],
        [C('coral', 'N', 'E'), V(), K('coral'), S('coral'), C('coral', 'E', 'N')],
        [T('mint', 'W'), W(), T('jet', 'W'), A('N'), T('onion', 'E')],
        [T('gold', 'W'), V(), T('mint', 'E'), F('N', 'S'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
  ],

  // ── SPRING TIDE (Level 1) ──────────────────────────────────────────────────
  [
    {
      // Crossing 1: 3-gate overlapping trait sort — zero single-gate cheese
      id: 's1-glass',
      name: 'GLASS FLOOR',
      subtitle: 'Every gate has a trap—pick each boat’s safe lane.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'red', 'onion', 'bubble'),
        boat(2, 'gold', 'hat', 'jet'),
        boat(3, 'mint', 'cam', 'bubble'),
        boat(4, 'red', 'cam', 'jet'),
        boat(5, 'gold', 'hat', 'bubble'),
      ],
      grid: gridOf([
        [W(), W(), W(), W(), V()],
        [V(), A('N'), V(), A('N'), T('cam', 'W')],
        [W(), A('N'), V(), A('N'), P()],
        [W(), A('N'), T('cam', 'E'), A('N'), W()],
        [T('red', 'E'), A('N'), T('hat', 'W'), A('N'), T('mint', 'W')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 2: Flip arrow with trait gates — mandatory reorder + flip + Gate 0 greedy cam bypass
      id: 's2-flip',
      name: 'TIDAL FLIP',
      subtitle: 'Order bubble and jet boats to match the flip arrow.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'hat', 'jet'),
        boat(2, 'red', 'onion', 'bubble'),
        boat(3, 'mint', 'cam', 'bubble'),
        boat(4, 'red', 'cam', 'jet'),
        boat(5, 'mint', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [W(), W(), W(), W(), W()],
        [W(), A('N'), V(), A('N'), W()],
        [P(), T('bubble', 'N'), F('W', 'E'), T('jet', 'N'), V()],
        [T('onion', 'E'), A('E'), A('N'), A('W'), A('W')],
        [T('jet', 'W'), V(), T('hat', 'W'), V(), T('bubble', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 3: Trade-off Coral bell + 2-buoy LIVE mid-voyage Tide Shift detour!
      id: 's3-bell',
      name: 'BUOY BELLS',
      subtitle: 'Batch before ringing—one bell swaps the whole strait!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'cam', 'bubble'),
        boat(2, 'mint', 'onion', 'jet'),
        boat(3, 'red', 'hat', 'bubble'),
        boat(4, 'gold', 'hat', 'jet'),
        boat(5, 'red', 'cam', 'bubble'),
        boat(6, 'gold', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [W(), P(), W(), W(), W()],
        [A('N'), A('N'), P(), F('N', 'W'), A('N')],
        [C('coral', 'N', 'E'), V(), W(), S('coral'), C('coral', 'E', 'N')],
        [T('mint', 'W'), W(), V(), A('N'), T('mint', 'E')],
        [T('gold', 'W'), V(), T('mint', 'E'), F('N', 'S'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 4: Dual Anchor Eddy + 2-buoy LIVE mid-voyage Tide Shift detour on mint scout!
      id: 's4-anchor',
      name: 'ANCHOR EDDY',
      subtitle: 'Park trapped boats first, then ring the bell to free them.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'onion', 'jet'),
        boat(2, 'red', 'hat', 'bubble'),
        boat(3, 'gold', 'cam', 'bubble'),
        boat(4, 'red', 'cam', 'jet'),
        boat(5, 'gold', 'hat', 'bubble'),
      ],
      grid: gridOf([
        [W(), P(), W(), W(), W()],
        [A('N'), A('N'), P(), F('N', 'W'), A('N')],
        [K('coral'), V(), W(), S('amber'), K('amber')],
        [T('mint', 'W'), W(), V(), S('coral'), T('mint', 'E')],
        [T('gold', 'W'), V(), T('mint', 'E'), F('N', 'S'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 5: DOUBLE BUMP-PUSH RESCUE + Coral-paced Tide Shift photo detour!
      id: 's5-twin',
      name: 'TWIN VORTEX',
      subtitle: 'Bump red sideways past the vortex, then ring the scout bell!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'onion', 'jet'),
        boat(2, 'gold', 'cam', 'bubble'),
        boat(3, 'red', 'hat', 'bubble'),
        boat(4, 'mint', 'cam', 'jet'),
        boat(5, 'red', 'onion', 'bubble'),
        boat(6, 'gold', 'hat', 'jet'),
      ],
      grid: gridOf([
        [W(), A('N'), P(), W(), F('N', 'W')],
        [V(), W(), V(), A('N'), C('coral', 'W', 'N')],
        [A('E'), W(), K('coral'), A('N'), S('coral')],
        [T('mint', 'W'), W(), T('gold', 'W'), W(), T('gold', 'E')],
        [T('red', 'W'), V(), T('mint', 'E'), V(), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 6: Spring Finale — DOUBLE BUMP-PUSH + Coral-paced Tide Shift photo + VIP rescue!
      id: 's6-onaruto',
      name: 'ONARUTO STRAIT',
      subtitle: 'Bump, ring, and escort Ariel & Arielle through spring tide!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'onion', 'jet'),
        boat(2, 'gold', 'hat', 'bubble'),
        boat(3, 'red', 'onion', 'bubble', true),
        boat(4, 'mint', 'cam', 'jet'),
        boat(5, 'red', 'hat', 'jet'),
        boat(6, 'gold', 'cam', 'bubble'),
      ],
      grid: gridOf([
        [W(), A('N'), P(), W(), F('N', 'W')],
        [V(), W(), V(), A('N'), C('coral', 'W', 'N')],
        [A('E'), W(), K('coral'), A('N'), S('coral')],
        [T('mint', 'W'), W(), T('gold', 'W'), W(), T('gold', 'E')],
        [T('red', 'W'), V(), T('mint', 'E'), V(), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
  ],

  // ── KING TIDE (Level 2) ────────────────────────────────────────────────────
  [
    {
      // Crossing 1: Cascading multi-trait traps across 3 gates — NO sonar!
      // Gate 0: red && !jet; Gate 2: jet && !mint; Gate 4: mint!
      id: 'k1-glass',
      name: 'GLASS FLOOR',
      subtitle: 'Stacked trait traps—read every badge with no sonar.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'red', 'hat', 'bubble'),
        boat(2, 'gold', 'cam', 'jet'),
        boat(3, 'mint', 'onion', 'bubble'),
        boat(4, 'red', 'onion', 'jet'),
        boat(5, 'red', 'cam', 'bubble'),
        boat(6, 'mint', 'cam', 'jet'),
      ],
      grid: gridOf([
        [V(), W(), W(), W(), W()],
        [T('cam', 'E'), A('N'), V(), A('N'), A('N')],
        [P(), A('N'), V(), A('N'), A('N')],
        [T('gold', 'W'), T('jet', 'E'), W(), T('mint', 'W'), T('gold', 'E')],
        [T('red', 'E'), A('N'), T('jet', 'E'), A('N'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 2: King Tide Flip — stacked alternating order puzzle + Gate 4 greedy mint bypass
      id: 'k2-flip',
      name: 'TIDAL FLIP',
      subtitle: 'No sonar—track every flip in your head!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'red', 'hat', 'jet'),
        boat(2, 'gold', 'onion', 'bubble'),
        boat(3, 'mint', 'hat', 'jet'),
        boat(4, 'mint', 'cam', 'bubble'),
        boat(5, 'gold', 'hat', 'jet'),
        boat(6, 'red', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [W(), W(), W(), W(), W()],
        [W(), A('N'), V(), A('N'), T('gold', 'E')],
        [V(), T('bubble', 'N'), F('W', 'E'), T('jet', 'N'), P()],
        [A('E'), A('E'), A('N'), A('W'), T('red', 'W')],
        [T('jet', 'W'), V(), T('cam', 'E'), V(), T('bubble', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 3: King Tide Trade-Off Bells + 2-buoy LIVE mid-voyage Tide Shift detour!
      id: 'k3-bell',
      name: 'BUOY BELLS',
      subtitle: 'One bell opens Gate 5 and slams Gate 1 shut.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'onion', 'jet'),
        boat(2, 'mint', 'cam', 'bubble'),
        boat(3, 'red', 'hat', 'bubble'),
        boat(4, 'gold', 'hat', 'bubble'),
        boat(5, 'red', 'cam', 'jet'),
        boat(6, 'gold', 'cam', 'bubble'),
      ],
      grid: gridOf([
        [W(), P(), W(), W(), W()],
        [A('N'), A('N'), P(), F('N', 'W'), A('N')],
        [C('coral', 'N', 'E'), V(), W(), S('coral'), C('coral', 'E', 'N')],
        [T('mint', 'W'), W(), V(), A('N'), T('mint', 'E')],
        [T('gold', 'W'), V(), T('mint', 'E'), F('N', 'S'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 4: Dual Anchor Eddy + 2-buoy LIVE mid-voyage Tide Shift detour!
      id: 'k4-anchor',
      name: 'ANCHOR EDDY',
      subtitle: 'Park both fleets before the sole scout rings the bell!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'jet'),
        boat(2, 'red', 'hat', 'bubble'),
        boat(3, 'gold', 'onion', 'bubble'),
        boat(4, 'red', 'cam', 'jet'),
        boat(5, 'gold', 'hat', 'bubble'),
        boat(6, 'red', 'onion', 'jet'),
      ],
      grid: gridOf([
        [W(), P(), W(), W(), W()],
        [A('N'), A('N'), P(), F('N', 'W'), A('N')],
        [K('coral'), V(), W(), S('amber'), K('amber')],
        [T('mint', 'W'), W(), V(), S('coral'), T('mint', 'E')],
        [T('gold', 'W'), V(), T('mint', 'E'), F('N', 'S'), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 5: King Tide DOUBLE BUMP-PUSH + Coral-paced Tide Shift photo!
      id: 'k5-twin',
      name: 'TWIN VORTEX',
      subtitle: 'Chain bump-pushes past twin vortexes with no sonar!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'jet'),
        boat(2, 'gold', 'hat', 'bubble'),
        boat(3, 'red', 'onion', 'jet'),
        boat(4, 'mint', 'onion', 'bubble'),
        boat(5, 'red', 'hat', 'bubble'),
        boat(6, 'gold', 'cam', 'jet'),
      ],
      grid: gridOf([
        [W(), A('N'), P(), W(), F('N', 'W')],
        [V(), W(), V(), A('N'), C('coral', 'W', 'N')],
        [A('E'), W(), K('coral'), A('N'), S('coral')],
        [T('mint', 'W'), W(), T('gold', 'W'), W(), T('gold', 'E')],
        [T('red', 'W'), V(), T('mint', 'E'), V(), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Crossing 6: King Tide Grand Finale — FLIP-PACED DOUBLE BUMP-PUSH + Tide Shift photo + VIP rescue!
      id: 'k6-onaruto',
      name: 'ONARUTO STRAIT',
      subtitle: 'King tide finale: bump, toggle, and bring Ariel & Arielle home!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'hat', 'bubble'),
        boat(2, 'gold', 'onion', 'bubble'),
        boat(3, 'red', 'onion', 'bubble', true),
        boat(4, 'gold', 'cam', 'jet'),
        boat(5, 'mint', 'cam', 'jet'),
        boat(6, 'red', 'hat', 'jet'),
        boat(7, 'gold', 'onion', 'jet'),
      ],
      grid: gridOf([
        [W(), A('N'), P(), W(), F('N', 'W')],
        [A('N'), W(), V(), A('N'), C('coral', 'N', 'W')],
        [F('E', 'N'), W(), K('coral'), A('N'), S('coral')],
        [T('mint', 'W'), W(), T('gold', 'W'), W(), T('gold', 'E')],
        [T('red', 'W'), V(), T('mint', 'E'), V(), T('red', 'E')],
        [W(), W(), W(), W(), W()],
      ]),
    },
  ],
];
