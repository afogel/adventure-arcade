/**
 * Pure definitions, validation, sorting and grouping for backoffice analytics slices. Kept apart
 * from the D1 database queries in `plays.ts` so the slicing logic can be tested on its own.
 */

/** Ways to slice the visits. Each is a fixed SQL expression: nothing from the request is spliced in. */
export const SLICES = {
  day: { label: 'Day', key: 'substr(p.started_at, 1, 10)' },
  game: { label: 'Game', key: 'p.game_slug' },
  player: { label: 'Player', key: "COALESCE(p.player_id, '')" },
  // Each game has its own difficulties, so they're kept apart: "kaizoom|1".
  level: { label: 'Difficulty', key: "COALESCE(p.game_slug || '|' || p.level, '')" },
  // Each game measures progress its own way, so games are kept apart: "kaizoom|3/5".
  stage: {
    label: 'Furthest stage',
    key: "COALESCE(p.game_slug || '|' || p.stage || '/' || p.stages, '')",
  },
  again: { label: 'Rounds in one visit', key: 'MIN(p.rounds, 5)' },
  country: { label: 'Country', key: "COALESCE(p.country, '')" },
  city: { label: 'City', key: "COALESCE(p.country || '|' || p.city, p.country, '')" },
  device: { label: 'Device', key: "COALESCE(p.device, '')" },
  app: { label: 'App or browser', key: "COALESCE(p.app, '')" },
  lang: { label: 'Language', key: "COALESCE(p.lang, '')" },
  hour: { label: 'Hour (their clock)', key: "COALESCE(p.local_hour, '')" },
} as const;
export type Slice = keyof typeof SLICES;

export function isSlice(value: unknown): value is Slice {
  return typeof value === 'string' && Object.hasOwn(SLICES, value);
}

/**
 * Resolves the optional secondary ("then by") dimension.
 * Returns null when omitted, invalid, or the same as `primary`.
 */
export function resolveSubSlice(value: unknown, primary: Slice): Slice | null {
  return isSlice(value) && value !== primary ? value : null;
}

/** SQL expression for a slice's display name column, when the key alone isn't readable. */
export function sliceNameSql(slice: Slice): string {
  if (slice === 'player') return "MAX(pl.avatar || ' ' || pl.name)";
  // Names come in the player's language; MIN favours the Latin one.
  if (slice === 'level') return 'MIN(p.level_name)';
  return 'NULL';
}

export interface SliceRow {
  key: string;
  /** A name to show when the key alone isn't one (a player's name, a difficulty's name). */
  name: string | null;
  visits: number;
  engaged: number;
  finished: number;
  rounds: number;
  seconds: number;
  players: number;
  games: number;
  best: number | null;
  /** Visits where the game threw an error nothing caught. */
  crashed: number;
}

export interface SubSliceRow extends SliceRow {
  /** Key of the primary slice this subcategory row belongs to. */
  parentKey: string;
}

export interface SliceGroup {
  row: SliceRow;
  children: SliceRow[];
}

/** Slices with an ascending order of their own; days list newest first; the rest stay by time played. */
const ASCENDING_SLICES: readonly Slice[] = ['level', 'stage', 'again', 'hour'];

/** Orders rows naturally for the given slice (newest first for days, ascending for ordered slices). */
export function sortSliceRows<T extends SliceRow>(slice: Slice, rows: readonly T[]): T[] {
  if (slice === 'day') {
    return rows.toSorted((a, b) => {
      if (a.key === '' || b.key === '') return a.key === '' ? 1 : -1;
      return b.key.localeCompare(a.key);
    });
  }
  if (ASCENDING_SLICES.includes(slice)) {
    return rows.toSorted((a, b) => {
      if (a.key === '' || b.key === '') return a.key === '' ? 1 : -1;
      // "kaizoom|1" and "kaizoom|3/5" sort by game, then by number; "14" by its number.
      const [gameA, restA] = a.key.includes('|') ? a.key.split('|') : ['', a.key];
      const [gameB, restB] = b.key.includes('|') ? b.key.split('|') : ['', b.key];
      return (
        (gameA ?? '').localeCompare(gameB ?? '') ||
        parseFloat(restA ?? '') - parseFloat(restB ?? '')
      );
    });
  }
  return [...rows];
}

/** Pairs each ordered primary row with its ordered subcategory rows (empty when `secondary` is null). */
export function groupSubSlices(
  primary: Slice,
  parents: readonly SliceRow[],
  secondary: Slice | null,
  subs: readonly SubSliceRow[],
): SliceGroup[] {
  const orderedParents = sortSliceRows(primary, parents);
  if (secondary === null) {
    return orderedParents.map((row) => ({ row, children: [] }));
  }
  const byParent = new Map<string, SubSliceRow[]>();
  for (const sub of subs) {
    const bucket = byParent.get(sub.parentKey);
    if (bucket === undefined) byParent.set(sub.parentKey, [sub]);
    else bucket.push(sub);
  }
  return orderedParents.map((row) => ({
    row,
    children: sortSliceRows(secondary, byParent.get(row.key) ?? []),
  }));
}
