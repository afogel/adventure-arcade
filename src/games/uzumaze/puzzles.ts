// Uzumaze!: 3 tide levels × 6 handcrafted Naruto Strait crossings (18 puzzles total).
// Every crossing is verified in tests/engine/uzumaze.test.ts to be:
//  1. 100% solvable with 0 Tide Shifts used and 0 boats left stranded in anchors.
//  2. Non-trivial: naively launching all boats in order from the first gate loses or strands >= 1 boat.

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
      id: 'c1-glass',
      name: 'GLASS FLOOR',
      subtitle: 'Matching trait badges steer your boat.',
      gates: [1, 3],
      boats: [
        boat(1, 'gold', 'onion', 'bubble'),
        boat(2, 'red', 'hat', 'jet'),
        boat(3, 'gold', 'cam', 'bubble'),
        boat(4, 'red', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [W(), W(), P(), W(), W()],
        [W(), V(), W(), V(), W()],
        [W(), W(), A('N'), W(), W()],
        [W(), T('red', 'E'), A('N'), W(), W()],
        [W(), W(), A('N'), T('gold', 'W'), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 'c2-flip',
      name: 'TIDAL FLIP',
      subtitle: 'Twin arrows swap each time a boat crosses.',
      gates: [1, 3],
      boats: [
        boat(1, 'gold', 'onion', 'jet'),
        boat(2, 'red', 'hat', 'bubble'),
        boat(3, 'gold', 'cam', 'bubble'),
        boat(4, 'red', 'onion', 'jet'),
      ],
      grid: gridOf([
        [W(), P(), W(), P(), W()],
        [W(), W(), V(), W(), W()],
        [V(), T('red', 'N'), F('W', 'E'), T('gold', 'N'), V()],
        [W(), V(), W(), V(), W()],
        [W(), T('red', 'E'), A('N'), T('gold', 'W'), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 'c3-bell',
      name: 'BUOY BELLS',
      subtitle: 'Coral bells flip every coral arrow.',
      gates: [1, 3],
      boats: [
        boat(1, 'gold', 'onion', 'bubble'),
        boat(2, 'mint', 'cam', 'jet'),
        boat(3, 'red', 'hat', 'bubble'),
        boat(4, 'gold', 'hat', 'bubble'),
      ],
      grid: gridOf([
        [P(), W(), W(), P(), W()],
        [W(), V(), W(), A('N'), W()],
        [S('coral'), W(), W(), W(), W()],
        [A('N'), W(), V(), C('coral', 'W', 'N'), W()],
        [A('N'), T('red', 'W'), W(), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 'c4-anchor',
      name: 'ANCHOR EDDY',
      subtitle: 'Hold a boat in the eddy, then ring the bell.',
      gates: [1, 3],
      boats: [
        boat(1, 'red', 'hat', 'bubble'),
        boat(2, 'gold', 'cam', 'bubble'),
        boat(3, 'mint', 'onion', 'jet'),
        boat(4, 'red', 'cam', 'bubble'),
      ],
      grid: gridOf([
        [W(), P(), W(), P(), W()],
        [W(), A('N'), W(), A('N'), W()],
        [W(), K('coral'), V(), W(), W()],
        [W(), W(), W(), S('coral'), W()],
        [W(), W(), W(), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 'c5-twin',
      name: 'TWIN VORTEX',
      subtitle: 'Weave flips, trait badges, and a buoy bell.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'bubble'),
        boat(2, 'gold', 'onion', 'bubble'),
        boat(3, 'red', 'hat', 'jet'),
        boat(4, 'red', 'onion', 'bubble'),
        boat(5, 'gold', 'cam', 'jet'),
      ],
      grid: gridOf([
        [W(), P(), W(), P(), W()],
        [W(), A('N'), V(), A('N'), W()],
        [V(), T('hat', 'N'), F('W', 'E'), T('onion', 'N'), C('coral', 'W', 'N')],
        [T('gold', 'E'), W(), S('coral'), W(), W()],
        [W(), W(), W(), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 'c6-onaruto',
      name: 'ONARUTO STRAIT',
      subtitle: 'Guide Ariel & Arielle safely under the bridge!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'red', 'hat', 'jet'),
        boat(2, 'mint', 'onion', 'bubble'),
        boat(3, 'gold', 'cam', 'bubble'),
        boat(4, 'red', 'onion', 'bubble', true),
        boat(5, 'mint', 'hat', 'bubble'),
      ],
      grid: gridOf([
        [W(), P(), W(), P(), W()],
        [W(), A('N'), A('W'), W(), A('N')],
        [V(), K('coral'), S('amber'), V(), C('amber', 'W', 'N')],
        [T('mint', 'E'), A('N'), S('coral'), W(), W()],
        [W(), W(), A('N'), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
  ],

  // ── SPRING TIDE (Level 1) ──────────────────────────────────────────────────
  [
    {
      id: 's1-glass',
      name: 'GLASS FLOOR',
      subtitle: 'Sort hull, charm, and bubble traits.',
      gates: [1, 3],
      boats: [
        boat(1, 'gold', 'hat', 'jet'),
        boat(2, 'red', 'onion', 'bubble'),
        boat(3, 'mint', 'cam', 'bubble'),
        boat(4, 'red', 'hat', 'jet'),
        boat(5, 'gold', 'cam', 'bubble'),
      ],
      grid: gridOf([
        [W(), W(), P(), W(), W()],
        [V(), V(), A('N'), V(), V()],
        [W(), T('red', 'E'), A('N'), T('cam', 'W'), W()],
        [W(), W(), W(), W(), W()],
        [W(), T('bubble', 'E'), A('N'), T('gold', 'W'), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 's2-flip',
      name: 'TIDAL FLIP',
      subtitle: 'Plan the order so every flip catches the next boat.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'bubble'),
        boat(2, 'red', 'onion', 'bubble'),
        boat(3, 'gold', 'hat', 'jet'),
        boat(4, 'red', 'cam', 'jet'),
        boat(5, 'mint', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [P(), W(), W(), W(), P()],
        [A('N'), W(), V(), W(), A('N')],
        [W(), T('bubble', 'W'), F('W', 'E'), T('jet', 'E'), W()],
        [W(), V(), W(), V(), W()],
        [T('red', 'E'), W(), A('N'), W(), T('hat', 'W')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 's3-bell',
      name: 'BUOY BELLS',
      subtitle: 'Ring both bells before the outer gates open.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'cam', 'bubble'),
        boat(2, 'red', 'hat', 'jet'),
        boat(3, 'mint', 'onion', 'bubble'),
        boat(4, 'gold', 'hat', 'bubble'),
        boat(5, 'red', 'onion', 'jet'),
      ],
      grid: gridOf([
        [P(), W(), W(), W(), P()],
        [W(), W(), V(), W(), W()],
        [C('coral', 'E', 'N'), V(), V(), V(), C('amber', 'W', 'N')],
        [W(), W(), A('E'), S('amber'), A('N')],
        [W(), W(), S('coral'), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 's4-anchor',
      name: 'ANCHOR EDDY',
      subtitle: 'Park both scouts, then ring the twin bells.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'red', 'hat', 'bubble'),
        boat(2, 'gold', 'onion', 'jet'),
        boat(3, 'mint', 'cam', 'bubble'),
        boat(4, 'gold', 'hat', 'bubble'),
        boat(5, 'red', 'cam', 'jet'),
      ],
      grid: gridOf([
        [P(), W(), W(), P(), P()],
        [K('coral'), W(), A('E'), A('N'), K('amber')],
        [W(), V(), S('amber'), V(), W()],
        [W(), W(), S('coral'), W(), W()],
        [W(), W(), A('N'), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 's5-twin',
      name: 'TWIN VORTEX',
      subtitle: 'Order the flips to park, ring, and clear the coral gate.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'bubble'),
        boat(2, 'red', 'hat', 'jet'),
        boat(3, 'gold', 'onion', 'bubble'),
        boat(4, 'red', 'onion', 'jet'),
        boat(5, 'mint', 'hat', 'bubble'),
        boat(6, 'gold', 'cam', 'bubble'),
      ],
      grid: gridOf([
        [P(), W(), W(), W(), P()],
        [A('N'), V(), W(), V(), A('N')],
        [A('N'), K('coral'), F('W', 'E'), C('coral', 'W', 'N'), W()],
        [V(), W(), A('N'), W(), S('coral')],
        [T('red', 'E'), A('N'), W(), T('gold', 'E'), A('N')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Spring Tide Finale: Dual switches, Dual anchors, Trait, VIP!
      id: 's6-onaruto',
      name: 'ONARUTO STRAIT',
      subtitle: 'Bring Ariel & Arielle through the spring current!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'onion', 'bubble'),
        boat(2, 'red', 'hat', 'jet'),
        boat(3, 'mint', 'cam', 'bubble'),
        boat(4, 'red', 'onion', 'bubble', true),
        boat(5, 'gold', 'hat', 'jet'),
        boat(6, 'mint', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [P(), W(), P(), W(), P()],
        [W(), C('coral', 'W', 'N'), A('W'), W(), C('amber', 'W', 'N')],
        [A('N'), K('coral'), A('N'), A('E'), A('N')],
        [T('mint', 'E'), A('N'), S('coral'), S('amber'), A('N')],
        [W(), W(), A('N'), A('N'), T('gold', 'W')],
        [W(), W(), W(), W(), W()],
      ]),
    },
  ],

  // ── KING TIDE (Level 2) ────────────────────────────────────────────────────
  [
    {
      // No sonar: red+bubble or jet routing across 3 gates
      id: 'k1-glass',
      name: 'GLASS FLOOR',
      subtitle: 'No sonar. Read every current badge carefully.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'red', 'hat', 'bubble'),
        boat(2, 'gold', 'cam', 'jet'),
        boat(3, 'mint', 'onion', 'bubble'),
        boat(4, 'red', 'onion', 'jet'),
        boat(5, 'gold', 'hat', 'bubble'),
        boat(6, 'mint', 'cam', 'jet'),
      ],
      grid: gridOf([
        [W(), P(), W(), P(), W()],
        [V(), A('N'), V(), A('N'), V()],
        [W(), A('N'), T('jet', 'E'), A('N'), W()],
        [W(), A('N'), T('bubble', 'W'), A('N'), W()],
        [T('red', 'E'), A('N'), A('N'), A('N'), T('mint', 'W')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Flip-flop ordering challenge with trait safety gates
      id: 'k2-flip',
      name: 'TIDAL FLIP',
      subtitle: 'Stacked flips punish rushing the wrong hull.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'onion', 'bubble'),
        boat(2, 'red', 'hat', 'jet'),
        boat(3, 'mint', 'cam', 'bubble'),
        boat(4, 'gold', 'hat', 'jet'),
        boat(5, 'red', 'onion', 'bubble'),
        boat(6, 'mint', 'hat', 'jet'),
      ],
      grid: gridOf([
        [W(), P(), W(), P(), W()],
        [V(), A('N'), V(), A('N'), V()],
        [W(), T('bubble', 'N'), F('W', 'E'), T('jet', 'N'), W()],
        [W(), V(), A('N'), V(), W()],
        [T('red', 'E'), A('N'), A('N'), A('N'), T('mint', 'W')],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 'k3-bell',
      name: 'BUOY BELLS',
      subtitle: 'Two bells, three gates, one safe sequence.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'bubble'),
        boat(2, 'red', 'onion', 'jet'),
        boat(3, 'gold', 'hat', 'bubble'),
        boat(4, 'mint', 'hat', 'jet'),
        boat(5, 'red', 'cam', 'bubble'),
        boat(6, 'gold', 'onion', 'jet'),
      ],
      grid: gridOf([
        [P(), W(), W(), W(), P()],
        [C('coral', 'E', 'N'), V(), V(), V(), C('amber', 'W', 'N')],
        [A('N'), W(), A('E'), W(), A('N')],
        [W(), W(), S('amber'), A('N'), A('N')],
        [W(), W(), S('coral'), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Hold in coral/amber eddies, release with twin bells cleanly (no loop!)
      id: 'k4-anchor',
      name: 'ANCHOR EDDY',
      subtitle: 'Hold, swap, and release before the tide peaks.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'red', 'cam', 'jet'),
        boat(2, 'gold', 'onion', 'bubble'),
        boat(3, 'mint', 'hat', 'bubble'),
        boat(4, 'red', 'hat', 'bubble'),
        boat(5, 'gold', 'cam', 'jet'),
        boat(6, 'mint', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [P(), W(), P(), W(), P()],
        [K('coral'), V(), A('N'), V(), K('amber')],
        [A('N'), W(), A('N'), W(), A('N')],
        [W(), V(), S('coral'), V(), W()],
        [W(), W(), S('amber'), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      // Dual anchors + Dual bells + Photo buoys (non-looping, non-trivial)
      id: 'k5-twin',
      name: 'TWIN VORTEX',
      subtitle: 'Master the bump-push and dual photo buoys.',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'gold', 'hat', 'bubble'),
        boat(2, 'red', 'onion', 'jet'),
        boat(3, 'mint', 'cam', 'bubble'),
        boat(4, 'red', 'hat', 'bubble'),
        boat(5, 'gold', 'cam', 'jet'),
        boat(6, 'mint', 'onion', 'bubble'),
      ],
      grid: gridOf([
        [P(), W(), P(), W(), P()],
        [A('N'), C('coral', 'W', 'N'), A('N'), C('amber', 'E', 'N'), A('N')],
        [V(), K('coral'), A('N'), K('amber'), V()],
        [T('red', 'E'), A('N'), S('coral'), A('N'), T('mint', 'W')],
        [W(), W(), S('amber'), W(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
    {
      id: 'k6-onaruto',
      name: 'ONARUTO STRAIT',
      subtitle: 'The king tide finale. Bring Ariel & Arielle home!',
      gates: [0, 2, 4],
      boats: [
        boat(1, 'mint', 'cam', 'jet'),
        boat(2, 'gold', 'onion', 'bubble'),
        boat(3, 'red', 'hat', 'jet'),
        boat(4, 'red', 'onion', 'bubble', true),
        boat(5, 'gold', 'cam', 'jet'),
        boat(6, 'mint', 'hat', 'bubble'),
        boat(7, 'red', 'cam', 'bubble'),
      ],
      grid: gridOf([
        [P(), W(), P(), W(), P()],
        [W(), C('coral', 'W', 'N'), V(), C('amber', 'E', 'N'), W()],
        [A('N'), K('coral'), S('amber'), K('amber'), A('N')],
        [T('jet', 'E'), W(), F('W', 'E'), W(), T('onion', 'W')],
        [W(), V(), S('coral'), V(), W()],
        [W(), W(), W(), W(), W()],
      ]),
    },
  ],
];
