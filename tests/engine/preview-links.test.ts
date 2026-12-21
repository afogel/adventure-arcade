/** Pure helpers for shareable per-game preview links (lib/preview-token.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  LABEL_MAX,
  PREVIEW_TTLS,
  cabinetPreviewPath,
  cleanPreviewLabel,
  cleanPreviewToken,
  encodeBase64Url,
  expiresAtFor,
  generatePreviewToken,
  isExpired,
  isPreviewTtl,
  previewPath,
  previewUrl,
} from '../../src/lib/preview-token';

await test('generatePreviewToken produces distinct 32-char URL-safe tokens', () => {
  const first = generatePreviewToken();
  const second = generatePreviewToken();
  assert.equal(first.length, 32);
  assert.equal(second.length, 32);
  assert.equal(cleanPreviewToken(first), first);
  assert.equal(cleanPreviewToken(second), second);
  assert.notEqual(first, second);
  assert.match(first, /^[A-Za-z0-9_-]{32}$/u);
});

await test('encodeBase64Url produces unpadded URL-safe base64', () => {
  const bytes = new Uint8Array(24).fill(0xff);
  const encoded = encodeBase64Url(bytes);
  assert.equal(encoded.length, 32);
  assert.doesNotMatch(encoded, /[+/=]/u);
  assert.equal(cleanPreviewToken(encoded), encoded);
});

await test('cleanPreviewToken rejects invalid lengths, characters, whitespace, and non-strings', () => {
  const valid = 'a'.repeat(32);
  assert.equal(cleanPreviewToken(valid), valid);
  assert.equal(cleanPreviewToken('a'.repeat(31)), null);
  assert.equal(cleanPreviewToken('a'.repeat(33)), null);
  assert.equal(cleanPreviewToken(`${'a'.repeat(31)}+`), null);
  assert.equal(cleanPreviewToken(`${'a'.repeat(31)}/`), null);
  assert.equal(cleanPreviewToken(`${'a'.repeat(31)}=`), null);
  assert.equal(cleanPreviewToken(` ${valid}`), null);
  assert.equal(cleanPreviewToken(123), null);
  assert.equal(cleanPreviewToken(null), null);
  assert.equal(cleanPreviewToken(undefined), null);
});

await test('cleanPreviewLabel cleans whitespace/control chars and measures graphemes', () => {
  assert.equal(cleanPreviewLabel('  For\nMom\t& Dad  '), 'For Mom & Dad');
  assert.equal(cleanPreviewLabel('a\u0000b\u0007c'), 'abc');
  assert.equal(cleanPreviewLabel('   '), '');
  assert.equal(cleanPreviewLabel(null), '');
  assert.equal(cleanPreviewLabel(undefined), '');
  assert.equal(cleanPreviewLabel('🎉'.repeat(LABEL_MAX)), '🎉'.repeat(LABEL_MAX));
  assert.equal(cleanPreviewLabel('🎉'.repeat(LABEL_MAX + 1)), null);
  assert.equal(cleanPreviewLabel('한'.repeat(LABEL_MAX)), '한'.repeat(LABEL_MAX));
  assert.equal(cleanPreviewLabel('한'.repeat(LABEL_MAX + 1)), null);
});

await test('TTL guards, expiry calculation, and isExpired work accurately', () => {
  for (const ttl of PREVIEW_TTLS) {
    assert.equal(isPreviewTtl(ttl), true);
  }
  assert.equal(isPreviewTtl('1y'), false);
  assert.equal(isPreviewTtl(null), false);

  const now = new Date('2026-12-21T10:00:00.000Z');
  assert.equal(expiresAtFor('24h', now), '2026-12-22T10:00:00.000Z');
  assert.equal(expiresAtFor('3d', now), '2026-12-24T10:00:00.000Z');
  assert.equal(expiresAtFor('7d', now), '2026-12-28T10:00:00.000Z');
  assert.equal(expiresAtFor('30d', now), '2027-01-20T10:00:00.000Z');
  assert.equal(expiresAtFor('never', now), null);

  assert.equal(isExpired(null, '2099-01-01T00:00:00.000Z'), false);
  assert.equal(isExpired('2026-12-21T10:00:00.000Z', '2026-12-21T09:59:59.999Z'), false);
  assert.equal(isExpired('2026-12-21T10:00:00.000Z', '2026-12-21T10:00:00.000Z'), true);
  assert.equal(isExpired('2026-12-21T10:00:00.000Z', '2026-12-21T10:00:00.001Z'), true);
});

await test('previewPath, cabinetPreviewPath, and previewUrl format correctly', () => {
  const token = 'AbC_123-'.repeat(4);
  assert.equal(previewPath('narumble', token), `/play/narumble?preview=${token}`);
  assert.equal(cabinetPreviewPath('narumble', token), `/cabinet/narumble?preview=${token}`);
  assert.equal(
    previewUrl('https://arcade.example.com', 'narumble', token),
    `https://arcade.example.com/play/narumble?preview=${token}`,
  );
});
