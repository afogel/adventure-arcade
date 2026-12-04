import { env } from 'cloudflare:workers';

import { AVATARS } from './avatars';

export interface Player {
  id: string;
  name: string;
  avatar: string;
}

export interface AdminPlayer extends Player {
  createdAt: string;
  plays: number;
}

export const NAME_MAX = 14;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Trims, collapses whitespace and drops control characters. Returns null if nothing usable is left. */
export function cleanName(raw: string): string | null {
  const name = raw
    .replace(/\p{Cc}/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();
  // Count what a person would call characters, so an emoji or a hangul syllable is one.
  const length = [...graphemes.segment(name)].length;
  return length >= 1 && length <= NAME_MAX ? name : null;
}

export function cleanAvatar(raw: unknown): string {
  return AVATARS.find((avatar) => avatar === raw) ?? AVATARS[0];
}

function bearer(request: Request): string | null {
  const header = request.headers.get('authorization') ?? '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

/** The player this request's token belongs to, if any. */
export async function currentPlayer(request: Request): Promise<Player | null> {
  const token = bearer(request);
  if (token === null || token === '') return null;
  return env.DB.prepare('SELECT id, name, avatar FROM players WHERE token_hash = ?1')
    .bind(await sha256(token))
    .first<Player>();
}

async function nameTaken(name: string, exceptId: string | null): Promise<boolean> {
  const row = await env.DB.prepare('SELECT id FROM players WHERE name_key = ?1')
    .bind(name.toLowerCase())
    .first<{ id: string }>();
  return row !== null && row.id !== exceptId;
}

export type SaveResult =
  { ok: true; player: Player; token: string | null } | { ok: false; reason: 'taken' };

/** Creates a player, or renames the existing one. A new token is only issued on creation. */
export async function savePlayer(
  existing: Player | null,
  name: string,
  avatar: string,
): Promise<SaveResult> {
  if (await nameTaken(name, existing?.id ?? null)) return { ok: false, reason: 'taken' };

  if (existing !== null) {
    await env.DB.prepare('UPDATE players SET name = ?1, name_key = ?2, avatar = ?3 WHERE id = ?4')
      .bind(name, name.toLowerCase(), avatar, existing.id)
      .run();
    return { ok: true, player: { id: existing.id, name, avatar }, token: null };
  }

  const id = crypto.randomUUID();
  const token = `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');
  await env.DB.prepare(
    `INSERT INTO players (id, name, name_key, avatar, token_hash, created_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
  )
    .bind(id, name, name.toLowerCase(), avatar, await sha256(token), new Date().toISOString())
    .run();
  return { ok: true, player: { id, name, avatar }, token };
}

export async function listPlayers(): Promise<AdminPlayer[]> {
  const { results } = await env.DB.prepare(
    `SELECT p.id AS id, p.name AS name, p.avatar AS avatar, p.created_at AS createdAt,
            COUNT(s.id) AS plays
     FROM players p LEFT JOIN scores s ON s.player_id = p.id
     GROUP BY p.id ORDER BY p.created_at DESC`,
  ).all<AdminPlayer>();
  return results;
}

export async function deletePlayer(id: string): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM scores WHERE player_id = ?1').bind(id),
    env.DB.prepare('DELETE FROM players WHERE id = ?1').bind(id),
  ]);
}
