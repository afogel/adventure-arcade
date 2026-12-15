/** Checking what was typed as a message, and what a device kept of its inbox (lib/message-text.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  BODY_MAX,
  REPLY_MAX,
  SUBJECT_MAX,
  cleanBody,
  cleanIds,
  cleanInbox,
  cleanSubject,
  isThreadKind,
} from '../../src/lib/message-text';

await test('a subject is one trimmed line', () => {
  assert.equal(cleanSubject('  New game\n out\ttoday  '), 'New game out today');
  assert.equal(cleanSubject(''), null);
  assert.equal(cleanSubject('   '), null);
  assert.equal(cleanSubject(7), null);
});

await test('a subject is measured in what a person would call characters', () => {
  assert.equal(cleanSubject('🎉'.repeat(SUBJECT_MAX)), '🎉'.repeat(SUBJECT_MAX));
  assert.equal(cleanSubject('한'.repeat(SUBJECT_MAX + 1)), null);
});

await test('a body keeps its line breaks, but not runs of empty lines or control characters', () => {
  assert.equal(cleanBody('Hello\r\nthere\r\n\r\n\r\n\r\nbye  \n'), 'Hello\nthere\n\nbye');
  assert.equal(cleanBody('a\u0000b\u0007c'), 'abc');
  assert.equal(cleanBody('  \n \n'), null);
  assert.equal(cleanBody(undefined), null);
});

await test('a body has a longest length', () => {
  assert.equal(cleanBody('x'.repeat(BODY_MAX))?.length, BODY_MAX);
  assert.equal(cleanBody('x'.repeat(BODY_MAX + 1)), null);
});

await test('ids are strings, once each, and no more than asked for', () => {
  assert.deepEqual(cleanIds(['a', 'b', 'a', 3, '', null, 'c'], 10), ['a', 'b', 'c']);
  assert.deepEqual(cleanIds(['a', 'b', 'c'], 2), ['a', 'b']);
  assert.deepEqual(cleanIds('a', 10), []);
  assert.deepEqual(cleanIds(['x'.repeat(65)], 10), []);
});

await test('only announcements exist so far', () => {
  assert.equal(isThreadKind('announcement'), true);
  assert.equal(isThreadKind('dm'), false);
});

await test('a kept inbox is read back whole or not at all, item by item', () => {
  const good = {
    id: 't1',
    kind: 'announcement',
    subject: 'Hi',
    body: 'There',
    from: null,
    sentAt: '2026-12-15T00:00:00.000Z',
    read: false,
    replies: [],
  };
  const fromPlayer = { ...good, id: 't2', from: { name: 'Ari', avatar: '🦊', extra: 1 } };
  assert.deepEqual(
    cleanInbox([good, fromPlayer, { ...good, kind: 'dm' }, { ...good, read: 'no' }, null, 'x']),
    [good, { ...good, id: 't2', from: { name: 'Ari', avatar: '🦊' } }],
  );
  assert.deepEqual(cleanInbox({ messages: [good] }), []);
});

await test('a kept inbox keeps its replies, and one kept before there were replies has none', () => {
  const old = {
    id: 't1',
    kind: 'announcement',
    subject: 'Hi',
    body: 'There',
    from: null,
    sentAt: '2026-12-15T00:00:00.000Z',
    read: true,
  };
  assert.deepEqual(cleanInbox([old]), [{ ...old, replies: [] }]);
  const reply = { id: 'm2', mine: true, body: 'Thanks!', sentAt: '2026-12-15T01:00:00.000Z' };
  assert.deepEqual(
    cleanInbox([{ ...old, replies: [reply, { ...reply, mine: 'yes' }, null, { ...reply, x: 1 }] }]),
    [{ ...old, replies: [reply, reply] }],
  );
});

await test('a reply has its own, shorter, longest length', () => {
  assert.equal(cleanBody('x'.repeat(REPLY_MAX), REPLY_MAX)?.length, REPLY_MAX);
  assert.equal(cleanBody('x'.repeat(REPLY_MAX + 1), REPLY_MAX), null);
});
