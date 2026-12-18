/** Filtering, grouping, sorting, and scheduling helpers for the backoffice games list. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DEFAULT_FILTER,
  DEFAULT_SORT,
  compareGames,
  groupOf,
  isFilterTab,
  isSortMode,
  matchesFilter,
  matchesQuery,
  schedulePreset,
  shouldShowGroupHeaders,
  toLocalInputValue,
  viewOf,
  type SortableGame,
} from '../../src/lib/backoffice-games';

const makeGame = (overrides: Partial<SortableGame>): SortableGame => ({
  view: 'hidden',
  group: 'hidden',
  order: 0,
  title: 'Sample',
  stop: 'Tokyo',
  country: 'japan',
  plays: 0,
  date: '',
  ...overrides,
});

await test('defaults hide released games and organise by status', () => {
  assert.equal(DEFAULT_FILTER, 'unreleased');
  assert.equal(DEFAULT_SORT, 'status');
  assert.equal(matchesFilter('coming_soon', DEFAULT_FILTER), true);
  assert.equal(matchesFilter('hidden', DEFAULT_FILTER), true);
  assert.equal(matchesFilter('released', DEFAULT_FILTER), false);
  assert.equal(matchesFilter('retired', DEFAULT_FILTER), false);
  assert.equal(matchesFilter('released', 'released'), true);
  assert.equal(matchesFilter('released', 'all'), true);
  assert.equal(matchesFilter('retired', 'retired'), true);
});

await test('viewOf and groupOf separate scheduled coming-soon games from undated ones', () => {
  assert.equal(viewOf('coming_soon', 'soon'), 'coming_soon');
  assert.equal(groupOf('coming_soon', 'soon', '2026-12-20T00:00:00.000Z'), 'scheduled');
  assert.equal(groupOf('coming_soon', 'soon', null), 'coming_soon');
  assert.equal(groupOf('released', 'soon', '2026-12-20T00:00:00.000Z'), 'scheduled');
  assert.equal(groupOf('released', 'live', '2026-12-04T00:00:00.000Z'), 'released');
  assert.equal(groupOf('coming_soon', 'live', '2026-12-04T00:00:00.000Z'), 'released');
  assert.equal(groupOf('hidden', 'hidden', null), 'hidden');
  assert.equal(groupOf('retired', 'hidden', null), 'retired');
});

await test('status sort puts scheduled soonest-first, then undated coming soon, hidden, released newest-first, retired', () => {
  const games = [
    makeGame({
      title: 'Retired One',
      view: 'retired',
      group: 'retired',
      order: 1,
    }),
    makeGame({
      title: 'Older Release',
      view: 'released',
      group: 'released',
      order: 2,
      date: '2026-12-01T00:00:00.000Z',
    }),
    makeGame({
      title: 'Newer Release',
      view: 'released',
      group: 'released',
      order: 3,
      date: '2026-12-10T00:00:00.000Z',
    }),
    makeGame({
      title: 'Hidden Old',
      view: 'hidden',
      group: 'hidden',
      order: 4,
    }),
    makeGame({
      title: 'Hidden New',
      view: 'hidden',
      group: 'hidden',
      order: 8,
    }),
    makeGame({
      title: 'Soon No Date',
      view: 'coming_soon',
      group: 'coming_soon',
      order: 5,
    }),
    makeGame({
      title: 'Opens Later',
      view: 'coming_soon',
      group: 'scheduled',
      order: 6,
      date: '2026-12-25T00:00:00.000Z',
    }),
    makeGame({
      title: 'Opens Next',
      view: 'coming_soon',
      group: 'scheduled',
      order: 7,
      date: '2026-12-19T00:00:00.000Z',
    }),
  ];

  const sorted = games.toSorted((a, b) => compareGames(a, b, 'status')).map((g) => g.title);
  assert.deepEqual(sorted, [
    'Opens Next',
    'Opens Later',
    'Soon No Date',
    'Hidden New',
    'Hidden Old',
    'Newer Release',
    'Older Release',
    'Retired One',
  ]);
});

await test('date sort orders upcoming soonest-first, then released newest-first, then undated', () => {
  const games = [
    makeGame({ title: 'Undated', order: 10 }),
    makeGame({
      title: 'Released Old',
      view: 'released',
      group: 'released',
      order: 1,
      date: '2026-12-02T00:00:00.000Z',
    }),
    makeGame({
      title: 'Released New',
      view: 'released',
      group: 'released',
      order: 2,
      date: '2026-12-15T00:00:00.000Z',
    }),
    makeGame({
      title: 'Scheduled Far',
      view: 'coming_soon',
      group: 'scheduled',
      order: 3,
      date: '2026-12-28T00:00:00.000Z',
    }),
    makeGame({
      title: 'Scheduled Near',
      view: 'coming_soon',
      group: 'scheduled',
      order: 4,
      date: '2026-12-20T00:00:00.000Z',
    }),
  ];

  const sorted = games.toSorted((a, b) => compareGames(a, b, 'date')).map((g) => g.title);
  assert.deepEqual(sorted, [
    'Scheduled Near',
    'Scheduled Far',
    'Released New',
    'Released Old',
    'Undated',
  ]);
});

await test('stop, title, newest, and plays sorts work predictably', () => {
  const games = [
    makeGame({ title: 'Beta', stop: 'Tokyo', country: 'japan', order: 1, plays: 5 }),
    makeGame({ title: 'Alpha', stop: 'Kyoto', country: 'japan', order: 3, plays: 20 }),
    makeGame({ title: 'Gamma', stop: 'Busan', country: 'korea', order: 2, plays: 10 }),
  ];

  assert.deepEqual(
    games.toSorted((a, b) => compareGames(a, b, 'stop')).map((g) => g.title),
    ['Alpha', 'Beta', 'Gamma'],
  );
  assert.deepEqual(
    games.toSorted((a, b) => compareGames(a, b, 'title')).map((g) => g.title),
    ['Alpha', 'Beta', 'Gamma'],
  );
  assert.deepEqual(
    games.toSorted((a, b) => compareGames(a, b, 'newest')).map((g) => g.title),
    ['Alpha', 'Gamma', 'Beta'],
  );
  assert.deepEqual(
    games.toSorted((a, b) => compareGames(a, b, 'plays')).map((g) => g.title),
    ['Alpha', 'Gamma', 'Beta'],
  );
});

await test('group headers show for unreleased/all status views, multi-bucket coming soon, and stop mode', () => {
  assert.equal(shouldShowGroupHeaders('unreleased', 'status', 1), true);
  assert.equal(shouldShowGroupHeaders('all', 'status', 1), true);
  assert.equal(shouldShowGroupHeaders('coming_soon', 'status', 2), true);
  assert.equal(shouldShowGroupHeaders('coming_soon', 'status', 1), false);
  assert.equal(shouldShowGroupHeaders('released', 'status', 1), false);
  assert.equal(shouldShowGroupHeaders('released', 'stop', 1), true);
  assert.equal(shouldShowGroupHeaders('unreleased', 'title', 3), false);
  assert.equal(shouldShowGroupHeaders('unreleased', 'status', 0), false);
});

await test('query matching, type guards, and schedule presets', () => {
  assert.equal(matchesQuery('signsekai! サインセカイ！ osaka signsekai', 'osaka sign'), true);
  assert.equal(matchesQuery('signsekai! osaka', 'kyoto'), false);
  assert.equal(matchesQuery('anything', '   '), true);

  assert.equal(isFilterTab('unreleased'), true);
  assert.equal(isFilterTab('bogus'), false);
  assert.equal(isSortMode('stop'), true);
  assert.equal(isSortMode('bogus'), false);

  const base = new Date(2026, 11, 18, 14, 30, 0, 0);
  const tomorrow = schedulePreset(base, 1, 9);
  assert.equal(tomorrow.local, '2026-12-19T09:00');
  assert.equal(toLocalInputValue(new Date(tomorrow.iso)), '2026-12-19T09:00');
});
