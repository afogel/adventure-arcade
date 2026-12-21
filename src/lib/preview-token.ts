/** Pure helpers for shareable per-game preview tokens, URLs, labels, and expiry. */

export const PREVIEW_PARAM = 'preview';
/** 24 random bytes encode to 32 unpadded base64url characters (192 bits of entropy). */
export const TOKEN_BYTES = 24;
export const LABEL_MAX = 40;

const TOKEN_SHAPE = /^[A-Za-z0-9_-]{32}$/u;

export const PREVIEW_TTLS = ['24h', '3d', '7d', '30d', 'never'] as const;
export type PreviewTtl = (typeof PREVIEW_TTLS)[number];
export const DEFAULT_PREVIEW_TTL: PreviewTtl = '7d';

export const PREVIEW_TTL_LABELS: Readonly<Record<PreviewTtl, string>> = {
  '24h': '24 hours',
  '3d': '3 days',
  '7d': '7 days',
  '30d': '30 days',
  never: 'No expiry',
};

const TTL_MS: Readonly<Record<Exclude<PreviewTtl, 'never'>, number>> = {
  '24h': 24 * 60 * 60_000,
  '3d': 3 * 24 * 60 * 60_000,
  '7d': 7 * 24 * 60 * 60_000,
  '30d': 30 * 24 * 60 * 60_000,
};

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function isPreviewTtl(value: unknown): value is PreviewTtl {
  return PREVIEW_TTLS.some((ttl) => ttl === value);
}

export function expiresAtFor(ttl: PreviewTtl, now = new Date()): string | null {
  if (ttl === 'never') return null;
  return new Date(now.getTime() + TTL_MS[ttl]).toISOString();
}

export function encodeBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

export function generatePreviewToken(): string {
  return encodeBase64Url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
}

export function cleanPreviewToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  return TOKEN_SHAPE.test(raw) ? raw : null;
}

/**
 * Strips control characters, collapses whitespace, and checks grapheme length.
 * Empty string is valid because labels are optional; null means too long.
 */
export function cleanPreviewLabel(raw: unknown): string | null {
  if (typeof raw !== 'string') return '';
  const label = raw
    .replace(/\s+/gu, ' ')
    .replace(/\p{Cc}/gu, '')
    .trim();
  return [...graphemes.segment(label)].length <= LABEL_MAX ? label : null;
}

export function previewPath(slug: string, token: string): string {
  return `/play/${slug}?${PREVIEW_PARAM}=${token}`;
}

export function cabinetPreviewPath(slug: string, token: string): string {
  return `/cabinet/${slug}?${PREVIEW_PARAM}=${token}`;
}

export function previewUrl(origin: string, slug: string, token: string): string {
  return `${origin}${previewPath(slug, token)}`;
}

export function isExpired(expiresAt: string | null, nowIso: string): boolean {
  return expiresAt !== null && expiresAt <= nowIso;
}
