/** The rules for what a device may report about something going wrong (lib/client-error.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cleanClientError } from '../../src/lib/client-error';

const ORIGIN = 'https://arcade.example';

await test('a report needs a known kind, a short name and a message', () => {
  assert.equal(cleanClientError(null, ORIGIN), null);
  assert.equal(cleanClientError({ kind: 'crash', where: 'kaizoom' }, ORIGIN), null);
  assert.equal(cleanClientError({ kind: 'boom', where: 'kaizoom', message: 'x' }, ORIGIN), null);
  assert.equal(cleanClientError({ kind: 'crash', where: 'no spaces', message: 'x' }, ORIGIN), null);
  assert.equal(cleanClientError({ kind: 'crash', where: 'kaizoom', message: '  ' }, ORIGIN), null);
  assert.deepEqual(
    cleanClientError({ kind: 'action', where: 'score.save', message: 'Garbled' }, ORIGIN),
    {
      kind: 'action',
      where: 'score.save',
      message: 'Garbled',
      source: null,
      line: null,
      column: null,
      stack: null,
      page: null,
    },
  );
});

await test('text is trimmed, capped and stripped of control characters, new lines kept', () => {
  const report = cleanClientError(
    {
      kind: 'crash',
      where: 'kaizoom',
      message: `TypeError: x\u0007 ${'y'.repeat(400)}`,
      stack: 'at a (x.js:1:2)\nat b (y.js:3:4)',
    },
    ORIGIN,
  );
  assert.ok(report);
  assert.equal(report.message.length, 300);
  assert.ok(report.message.startsWith('TypeError: x y'));
  assert.equal(report.stack, 'at a (x.js:1:2)\nat b (y.js:3:4)');
});

await test('scripts from elsewhere and query strings are not kept', () => {
  const report = cleanClientError(
    {
      kind: 'crash',
      where: 'shell',
      message: 'Script error.',
      source: 'https://tracker.example/t.js?id=secret',
      page: '/play/kaizoom?token=abc#top',
      line: 12,
      column: -1,
    },
    ORIGIN,
  );
  assert.ok(report);
  assert.equal(report.source, 'elsewhere');
  assert.equal(report.page, '/play/kaizoom');
  assert.equal(report.line, 12);
  assert.equal(report.column, null);
  const own = cleanClientError(
    { kind: 'crash', where: 'shell', message: 'x', source: `${ORIGIN}/_astro/a.js?v=1` },
    ORIGIN,
  );
  assert.equal(own?.source, '/_astro/a.js');
});
