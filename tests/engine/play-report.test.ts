/** The rules for what a cabinet page may report about a visit (lib/play-report.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  MAX_ROUNDS,
  MAX_SECONDS,
  cleanPlayReport,
  duration,
  lastDays,
  percent,
} from '../../src/lib/play-report';

const visit = { id: 'abcdef12-3456', game: 'kaizoom' };

await test('a report needs a sensible id and a game', () => {
  assert.equal(cleanPlayReport(null, 100), null);
  assert.equal(cleanPlayReport({ game: 'kaizoom' }, 100), null);
  assert.equal(cleanPlayReport({ id: 'short', game: 'kaizoom' }, 100), null);
  assert.equal(cleanPlayReport({ id: 'has spaces in it', game: 'kaizoom' }, 100), null);
  assert.equal(cleanPlayReport({ id: 'abcdef12-3456' }, 100), null);
  assert.deepEqual(cleanPlayReport(visit, 100), {
    ...visit,
    engaged: false,
    rounds: 0,
    best: null,
    seconds: 0,
  });
});

await test('numbers are whole, never negative and capped', () => {
  const report = cleanPlayReport(
    { ...visit, engaged: true, rounds: 2.7, seconds: 1e9, best: 50 },
    100,
  );
  assert.ok(report);
  assert.equal(report.rounds, 2);
  assert.equal(report.seconds, MAX_SECONDS);
  assert.equal(report.best, 50);
  assert.equal(cleanPlayReport({ ...visit, rounds: 1e9 }, 100)?.rounds, MAX_ROUNDS);
  assert.equal(cleanPlayReport({ ...visit, rounds: -3, seconds: 'lots' }, 100)?.rounds, 0);
  assert.equal(cleanPlayReport({ ...visit, seconds: Number.NaN }, 100)?.seconds, 0);
});

await test('a best above the game’s maximum, or not a whole number, is dropped', () => {
  assert.equal(cleanPlayReport({ ...visit, best: 101 }, 100)?.best, null);
  assert.equal(cleanPlayReport({ ...visit, best: 1.5 }, 100)?.best, null);
  assert.equal(cleanPlayReport({ ...visit, best: -1 }, 100)?.best, null);
  assert.equal(cleanPlayReport({ ...visit, best: 0 }, 100)?.best, 0);
});

await test('finishing a round counts as playing', () => {
  assert.equal(cleanPlayReport({ ...visit, rounds: 1 }, 100)?.engaged, true);
  assert.equal(cleanPlayReport({ ...visit, engaged: 'yes' }, 100)?.engaged, false);
});

await test('percent and duration read well', () => {
  assert.equal(percent(1, 3), '33%');
  assert.equal(percent(0, 0), '–');
  assert.equal(duration(0), '0s');
  assert.equal(duration(45), '45s');
  assert.equal(duration(600), '10m');
  assert.equal(duration(3 * 3600 + 5 * 60), '3h 05m');
});

await test('lastDays lists UTC days ending today', () => {
  assert.deepEqual(lastDays(new Date('2026-03-02T23:30:00Z'), 3), [
    '2026-02-28',
    '2026-03-01',
    '2026-03-02',
  ]);
});
