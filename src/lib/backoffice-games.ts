/**
 * Pure filtering, grouping, sorting, and scheduling helpers for the backoffice games list.
 * Shared between the server render, the browser script, and unit tests.
 */
import type { Phase, Status } from './games';

/** Which status bucket a game belongs to: what visitors see right now. */
export type GameView = 'released' | 'coming_soon' | 'hidden' | 'retired';

/** Filter tabs in the backoffice. `unreleased` is the default so released games stay out of the way. */
export type FilterTab = 'unreleased' | GameView | 'all';

/**
 * Organization bucket used by the default "By status" view: `coming_soon` splits into
 * `scheduled` (has an opening date) and `coming_soon` (on the shelf, no date yet).
 */
export type GameGroup = 'scheduled' | 'coming_soon' | 'hidden' | 'released' | 'retired';

/** Organization / sort options in the backoffice toolbar. */
export type SortMode = 'status' | 'date' | 'newest' | 'title' | 'stop' | 'plays';

export interface SortableGame {
  view: GameView;
  group: GameGroup;
  /** Index in `GAMES` (higher means more recently added to the registry). */
  order: number;
  title: string;
  stop: string;
  country: string;
  plays: number;
  /** ISO 8601 UTC timestamp, or empty string when undated. */
  date: string;
}

export const DEFAULT_FILTER: FilterTab = 'unreleased';
export const DEFAULT_SORT: SortMode = 'status';

export const FILTER_TABS: readonly { view: FilterTab; label: string }[] = [
  { view: 'unreleased', label: 'Unreleased' },
  { view: 'coming_soon', label: 'Coming soon' },
  { view: 'hidden', label: 'Hidden' },
  { view: 'released', label: 'Released' },
  { view: 'retired', label: 'Retired' },
  { view: 'all', label: 'All' },
];

export const GROUP_LABELS: Record<GameGroup, string> = {
  scheduled: 'Scheduled to open',
  coming_soon: 'Coming soon · no date',
  hidden: 'Hidden',
  released: 'Released',
  retired: 'Retired',
};

const GROUP_RANK: Record<GameGroup, number> = {
  scheduled: 0,
  coming_soon: 1,
  hidden: 2,
  released: 3,
  retired: 4,
};

export function isFilterTab(value: unknown): value is FilterTab {
  return FILTER_TABS.some((tab) => tab.view === value);
}

export function isSortMode(value: unknown): value is SortMode {
  return (
    value === 'status' ||
    value === 'date' ||
    value === 'newest' ||
    value === 'title' ||
    value === 'stop' ||
    value === 'plays'
  );
}

export function viewOf(status: Status, phase: Phase): GameView {
  if (phase === 'live') return 'released';
  if (phase === 'soon') return 'coming_soon';
  return status === 'retired' ? 'retired' : 'hidden';
}

export function groupOf(status: Status, phase: Phase, releasedAt: string | null): GameGroup {
  if (phase === 'live') return 'released';
  if (phase === 'soon') return releasedAt !== null ? 'scheduled' : 'coming_soon';
  return status === 'retired' ? 'retired' : 'hidden';
}

export function matchesFilter(view: GameView, filter: FilterTab): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'unreleased':
      return view === 'coming_soon' || view === 'hidden';
    case 'released':
    case 'coming_soon':
    case 'hidden':
    case 'retired':
      return view === filter;
  }
}

export function matchesQuery(searchable: string, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
  return words.every((word) => searchable.includes(word));
}

function compareTimeline(a: SortableGame, b: SortableGame): number {
  const aScheduled = a.group === 'scheduled' && a.date !== '';
  const bScheduled = b.group === 'scheduled' && b.date !== '';
  if (aScheduled !== bScheduled) return aScheduled ? -1 : 1;
  if (aScheduled && bScheduled) {
    return a.date.localeCompare(b.date) || b.order - a.order;
  }
  const aDated = a.date !== '';
  const bDated = b.date !== '';
  if (aDated !== bDated) return aDated ? -1 : 1;
  if (aDated && bDated) {
    return b.date.localeCompare(a.date) || b.order - a.order;
  }
  return b.order - a.order;
}

export function compareGames(a: SortableGame, b: SortableGame, mode: SortMode): number {
  switch (mode) {
    case 'status': {
      const rank = GROUP_RANK[a.group] - GROUP_RANK[b.group];
      if (rank !== 0) return rank;
      if (a.group === 'scheduled') {
        return a.date.localeCompare(b.date) || b.order - a.order;
      }
      if (a.group === 'released') {
        return (b.date || '0').localeCompare(a.date || '0') || b.order - a.order;
      }
      return b.order - a.order;
    }
    case 'date':
      return compareTimeline(a, b);
    case 'newest':
      return b.order - a.order;
    case 'title':
      return a.title.localeCompare(b.title);
    case 'stop':
      return (
        a.country.localeCompare(b.country) ||
        a.stop.localeCompare(b.stop) ||
        a.title.localeCompare(b.title)
      );
    case 'plays':
      return b.plays - a.plays || b.order - a.order;
  }
}

/** Whether to render section headings above groups for the current filter, sort, and group count. */
export function shouldShowGroupHeaders(
  filter: FilterTab,
  sort: SortMode,
  groupCount: number,
): boolean {
  if (sort === 'stop') return groupCount > 0;
  if (sort === 'status') {
    return groupCount > 0 && (filter === 'unreleased' || filter === 'all' || groupCount > 1);
  }
  return false;
}

/** Format a local Date as `YYYY-MM-DDTHH:MM` for `<input type="datetime-local">`. */
export function toLocalInputValue(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Compute a local `datetime-local` value and UTC ISO string `daysAhead` days from `now` at `hour`:00. */
export function schedulePreset(
  now: Date,
  daysAhead: number,
  hour = 9,
): { local: string; iso: string } {
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysAhead,
    hour,
    0,
    0,
    0,
  );
  return { local: toLocalInputValue(target), iso: target.toISOString() };
}
