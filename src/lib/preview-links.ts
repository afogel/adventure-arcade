import { env } from 'cloudflare:workers';

import { sha256 } from './players';
import {
  cleanPreviewToken,
  expiresAtFor,
  generatePreviewToken,
  type PreviewTtl,
} from './preview-token';

export {
  DEFAULT_PREVIEW_TTL,
  LABEL_MAX,
  PREVIEW_PARAM,
  PREVIEW_TTLS,
  PREVIEW_TTL_LABELS,
  cabinetPreviewPath,
  cleanPreviewLabel,
  cleanPreviewToken,
  expiresAtFor,
  isExpired,
  isPreviewTtl,
  previewPath,
  previewUrl,
  type PreviewTtl,
} from './preview-token';

export interface PreviewLink {
  id: string;
  gameSlug: string;
  label: string;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  uses: number;
}

export interface CreatedPreviewLink extends PreviewLink {
  token: string;
}

/** Creates a new revocable preview link for one game, pruning expired rows along the way. */
export async function createPreviewLink(
  gameSlug: string,
  label: string,
  ttl: PreviewTtl,
): Promise<CreatedPreviewLink> {
  const id = crypto.randomUUID();
  const token = generatePreviewToken();
  const tokenHash = await sha256(token);
  const now = new Date();
  const createdAt = now.toISOString();
  const expiresAt = expiresAtFor(ttl, now);
  await env.DB.batch([
    env.DB.prepare(
      'DELETE FROM preview_links WHERE expires_at IS NOT NULL AND expires_at <= ?1',
    ).bind(createdAt),
    env.DB.prepare(
      `INSERT INTO preview_links (id, token_hash, game_slug, label, created_at, expires_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
    ).bind(id, tokenHash, gameSlug, label, createdAt, expiresAt),
  ]);
  return { id, gameSlug, label, createdAt, expiresAt, lastUsedAt: null, uses: 0, token };
}

/** All active (unexpired) preview links, newest first. */
export async function listPreviewLinks(): Promise<PreviewLink[]> {
  const now = new Date().toISOString();
  const { results } = await env.DB.prepare(
    `SELECT id, game_slug AS gameSlug, label, created_at AS createdAt,
            expires_at AS expiresAt, last_used_at AS lastUsedAt, uses
     FROM preview_links
     WHERE expires_at IS NULL OR expires_at > ?1
     ORDER BY created_at DESC`,
  )
    .bind(now)
    .all<PreviewLink>();
  return results;
}

/** Checks that a preview token is valid, unexpired, and scoped to `gameSlug`. */
export async function verifyPreviewToken(
  gameSlug: string,
  rawToken: string | null,
  options?: { recordUse?: boolean },
): Promise<boolean> {
  const token = cleanPreviewToken(rawToken);
  if (token === null) return false;
  const now = new Date().toISOString();
  const row = await env.DB.prepare(
    `SELECT id FROM preview_links
     WHERE token_hash = ?1 AND game_slug = ?2 AND (expires_at IS NULL OR expires_at > ?3)`,
  )
    .bind(await sha256(token), gameSlug, now)
    .first<{ id: string }>();
  if (row === null) return false;
  if (options?.recordUse === true) {
    await env.DB.prepare(
      'UPDATE preview_links SET last_used_at = ?1, uses = uses + 1 WHERE id = ?2',
    )
      .bind(now, row.id)
      .run();
  }
  return true;
}

/** Deletes a preview link by id. Returns false if it was already gone. */
export async function revokePreviewLink(id: string): Promise<boolean> {
  const result = await env.DB.prepare('DELETE FROM preview_links WHERE id = ?1').bind(id).run();
  return result.meta.changes > 0;
}
