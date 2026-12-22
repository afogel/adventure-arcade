/** Analytics slice definitions, validation, ordering and two-level grouping (lib/play-slices.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  SLICES,
  groupSubSlices,
  isSlice,
  resolveSubSlice,
  sliceNameSql,
  sortSliceRows,
  type SliceRow,
  type SubSliceRow,
} from '../../src/lib/play-slices';

function makeRow(key: string, overrides: Partial<SliceRow> = {}): SliceRow {
  return {
    key,
    name: null,
    visits: 1,
    engaged: 1,
    finished: 1,
    rounds: 1,
    seconds: 60,
    players: 1,
    games: 1,
    best: 100,
    crashed: 0,
    ...overrides,
  };
}

function makeSub(parentKey: string, key: string, overrides: Partial<SliceRow> = {}): SubSliceRow {
  return { ...makeRow(key, overrides), parentKey };
}

await test('day is a first-class slice alongside all other dimensions', () => {
  assert.ok(isSlice('day'));
  assert.ok(isSlice('player'));
  assert.ok(isSlice('game'));
  assert.ok(isSlice('hour'));
  assert.equal(Object.keys(SLICES)[0], 'day');
  assert.equal(isSlice('week'), false);
  assert.equal(isSlice(null), false);
  assert.equal(isSlice(undefined), false);
});

await test('resolveSubSlice rejects invalid values and self-slicing', () => {
  assert.equal(resolveSubSlice('player', 'day'), 'player');
  assert.equal(resolveSubSlice('game', 'day'), 'game');
  assert.equal(resolveSubSlice('day', 'player'), 'day');
  assert.equal(resolveSubSlice('day', 'day'), null);
  assert.equal(resolveSubSlice('player', 'player'), null);
  assert.equal(resolveSubSlice('', 'day'), null);
  assert.equal(resolveSubSlice('unknown', 'day'), null);
  assert.equal(resolveSubSlice(null, 'day'), null);
});

await test('sliceNameSql picks display-name SQL only for slices whose key is not human-readable', () => {
  assert.match(sliceNameSql('player'), /pl\.name/u);
  assert.match(sliceNameSql('level'), /p\.level_name/u);
  assert.equal(sliceNameSql('day'), 'NULL');
  assert.equal(sliceNameSql('game'), 'NULL');
  assert.equal(sliceNameSql('country'), 'NULL');
});

await test('sortSliceRows orders days newest-first, ordered slices ascending, and keeps SQL order for the rest', () => {
  const days = sortSliceRows('day', [
    makeRow('2026-12-19'),
    makeRow(''),
    makeRow('2026-12-22'),
    makeRow('2026-12-20'),
  ]);
  assert.deepEqual(
    days.map((row) => row.key),
    ['2026-12-22', '2026-12-20', '2026-12-19', ''],
  );

  const hours = sortSliceRows('hour', [makeRow('22'), makeRow(''), makeRow('3'), makeRow('10')]);
  assert.deepEqual(
    hours.map((row) => row.key),
    ['3', '10', '22', ''],
  );

  const stages = sortSliceRows('stage', [
    makeRow('kaizoom|10/10'),
    makeRow('aizomatch|2/5'),
    makeRow(''),
    makeRow('kaizoom|2/10'),
  ]);
  assert.deepEqual(
    stages.map((row) => row.key),
    ['aizomatch|2/5', 'kaizoom|2/10', 'kaizoom|10/10', ''],
  );

  const players = sortSliceRows('player', [
    makeRow('p-top', { seconds: 900 }),
    makeRow('p-mid', { seconds: 300 }),
    makeRow('', { seconds: 100 }),
  ]);
  assert.deepEqual(
    players.map((row) => row.key),
    ['p-top', 'p-mid', ''],
  );
});

await test('groupSubSlices pairs each day with its player breakdown in the right order', () => {
  const parents = [
    makeRow('2026-12-20', { seconds: 200 }),
    makeRow('2026-12-22', { seconds: 500 }),
    makeRow('2026-12-21', { seconds: 100 }),
  ];
  const subs = [
    makeSub('2026-12-22', 'ariel', { name: '🦊 Ariel', seconds: 350 }),
    makeSub('2026-12-22', 'arielle', { name: '🐱 Arielle', seconds: 150 }),
    makeSub('2026-12-20', '', { seconds: 200 }),
  ];

  const grouped = groupSubSlices('day', parents, 'player', subs);
  assert.deepEqual(
    grouped.map((group) => ({
      day: group.row.key,
      players: group.children.map((child) => child.key),
    })),
    [
      { day: '2026-12-22', players: ['ariel', 'arielle'] },
      { day: '2026-12-21', players: [] },
      { day: '2026-12-20', players: [''] },
    ],
  );
});

await test('groupSubSlices sorts secondary slices naturally too (e.g. day -> hour, player -> day)', () => {
  const dayParents = [makeRow('2026-12-21')];
  const hourSubs = [
    makeSub('2026-12-21', '19'),
    makeSub('2026-12-21', ''),
    makeSub('2026-12-21', '8'),
  ];
  const byDayHour = groupSubSlices('day', dayParents, 'hour', hourSubs);
  assert.deepEqual(
    byDayHour[0]?.children.map((child) => child.key),
    ['8', '19', ''],
  );

  const playerParents = [makeRow('ariel', { name: '🦊 Ariel' })];
  const daySubs = [makeSub('ariel', '2026-12-18'), makeSub('ariel', '2026-12-22')];
  const byPlayerDay = groupSubSlices('player', playerParents, 'day', daySubs);
  assert.deepEqual(
    byPlayerDay[0]?.children.map((child) => child.key),
    ['2026-12-22', '2026-12-18'],
  );

  const flat = groupSubSlices(
    'day',
    [makeRow('2026-12-20'), makeRow('2026-12-22')],
    null,
    subsOf(),
  );
  assert.deepEqual(
    flat.map((group) => ({ key: group.row.key, count: group.children.length })),
    [
      { key: '2026-12-22', count: 0 },
      { key: '2026-12-20', count: 0 },
    ],
  );
});

function subsOf(): SubSliceRow[] {
  return [makeSub('2026-12-22', 'ariel')];
}
