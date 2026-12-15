import { env } from 'cloudflare:workers';

import { AVATARS } from './avatars';
import { forgetPlayerSteps, movePlayerSteps } from './messages';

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

export async function sha256(text: string): Promise<string> {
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
  return env.DB.prepare(
    `SELECT p.id AS id, p.name AS name, p.avatar AS avatar
     FROM player_tokens t JOIN players p ON p.id = t.player_id WHERE t.token_hash = ?1`,
  )
    .bind(await sha256(token))
    .first<Player>();
}

async function nameTaken(name: string, exceptId: string | null): Promise<boolean> {
  const row = await env.DB.prepare('SELECT id FROM players WHERE name_key = ?1')
    .bind(name.toLowerCase())
    .first<{ id: string }>();
  return row !== null && row.id !== exceptId;
}

function newToken(): string {
  return `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');
}

function addToken(playerId: string, tokenHash: string, now: string): D1PreparedStatement {
  return env.DB.prepare(
    'INSERT INTO player_tokens (token_hash, player_id, created_at) VALUES (?1, ?2, ?3)',
  ).bind(tokenHash, playerId, now);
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
  const token = newToken();
  const tokenHash = await sha256(token);
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO players (id, name, name_key, avatar, token_hash, created_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6)`,
    ).bind(id, name, name.toLowerCase(), avatar, tokenHash, now),
    addToken(id, tokenHash, now),
  ]);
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

/** Removes a player and everything of theirs. False when there was no such player. */
export async function deletePlayer(id: string): Promise<boolean> {
  const steps = [
    env.DB.prepare('DELETE FROM scores WHERE player_id = ?1').bind(id),
    env.DB.prepare('DELETE FROM player_tokens WHERE player_id = ?1').bind(id),
    env.DB.prepare('DELETE FROM link_codes WHERE player_id = ?1').bind(id),
  ];
  if (await hasTable('saves')) {
    steps.push(env.DB.prepare('DELETE FROM saves WHERE player_id = ?1').bind(id));
  }
  if (await hasTable('threads')) steps.push(...forgetPlayerSteps(id));
  steps.push(env.DB.prepare('DELETE FROM players WHERE id = ?1').bind(id));
  const results = await env.DB.batch(steps);
  return (results.at(-1)?.meta.changes ?? 0) > 0;
}

async function hasTable(name: string): Promise<boolean> {
  const row = await env.DB.prepare(
    "SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?1",
  )
    .bind(name)
    .first<{ found: number }>();
  return row !== null;
}

/**
 * Folds one player into another: their scores, their devices and their playtime move over,
 * and `fromId` is gone. Used when someone ended up with a different name on each device.
 */
export async function mergePlayers(fromId: string, intoId: string): Promise<boolean> {
  if (fromId === intoId) return false;
  const { results } = await env.DB.prepare('SELECT id FROM players WHERE id IN (?1, ?2)')
    .bind(fromId, intoId)
    .all<{ id: string }>();
  if (results.length !== 2) return false;

  const steps = [
    // A score's device reference only has to be unique per player; in the rare clash, it's the
    // same score sent from both names, so the copy that can't move is dropped.
    env.DB.prepare('UPDATE OR IGNORE scores SET player_id = ?2 WHERE player_id = ?1').bind(
      fromId,
      intoId,
    ),
    env.DB.prepare('DELETE FROM scores WHERE player_id = ?1').bind(fromId),
    env.DB.prepare('UPDATE player_tokens SET player_id = ?2 WHERE player_id = ?1').bind(
      fromId,
      intoId,
    ),
    env.DB.prepare('DELETE FROM link_codes WHERE player_id = ?1').bind(fromId),
  ];
  // Playtime (the backoffice analytics) follows the player too, once that table exists.
  if (await hasTable('plays')) {
    steps.push(
      env.DB.prepare('UPDATE plays SET player_id = ?2 WHERE player_id = ?1').bind(fromId, intoId),
    );
  }
  // A long game's progress follows too. Where both names have a save for the same game, the one
  // being kept keeps its own.
  if (await hasTable('saves')) {
    steps.push(
      env.DB.prepare('UPDATE OR IGNORE saves SET player_id = ?2 WHERE player_id = ?1').bind(
        fromId,
        intoId,
      ),
      env.DB.prepare('DELETE FROM saves WHERE player_id = ?1').bind(fromId),
    );
  }
  // So do the messages they were sent, and what they had read.
  if (await hasTable('threads')) steps.push(...movePlayerSteps(fromId, intoId));
  steps.push(env.DB.prepare('DELETE FROM players WHERE id = ?1').bind(fromId));
  await env.DB.batch(steps);
  return true;
}

/** Letters and digits that can't be mistaken for each other (no 0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE_LENGTH = 6;
const CODE_SHAPE = /^[A-HJKMNP-Z2-9]{6}$/u;
const CODE_MINUTES = 10;

/** Uppercases and drops spaces and dashes, so "abc-123" and "ABC 123" are the same code. */
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/gu, '');
  return CODE_SHAPE.test(code) ? code : null;
}

function randomCode(): string {
  let code = '';
  while (code.length < CODE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(CODE_LENGTH))) {
      // Skip the top few byte values so every letter is equally likely.
      if (byte < 256 - (256 % CODE_ALPHABET.length) && code.length < CODE_LENGTH) {
        code += CODE_ALPHABET.charAt(byte % CODE_ALPHABET.length);
      }
    }
  }
  return code;
}

/** A fresh code for signing in on another device. Any earlier code of this player stops working. */
export async function createLinkCode(
  playerId: string,
): Promise<{ code: string; expiresAt: string }> {
  const code = randomCode();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + CODE_MINUTES * 60_000).toISOString();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM link_codes WHERE player_id = ?1 OR expires_at < ?2').bind(
      playerId,
      now.toISOString(),
    ),
    env.DB.prepare(
      'INSERT INTO link_codes (code_hash, player_id, expires_at) VALUES (?1, ?2, ?3)',
    ).bind(await sha256(code), playerId, expiresAt),
  ]);
  return { code, expiresAt };
}

/** Who a code belongs to, without using it up. */
export async function peekLinkCode(code: string): Promise<Player | null> {
  return env.DB.prepare(
    `SELECT p.id AS id, p.name AS name, p.avatar AS avatar
     FROM link_codes c JOIN players p ON p.id = c.player_id
     WHERE c.code_hash = ?1 AND c.expires_at > ?2`,
  )
    .bind(await sha256(code), new Date().toISOString())
    .first<Player>();
}

export interface ClaimResult {
  player: Player;
  token: string;
  /** The player this device had before, now folded into `player`. */
  merged: Player | null;
}

/**
 * Uses up a code: this device gets its own token for the code's player. If the device already
 * had a different player, that one is merged in, so nothing played here is lost.
 */
export async function claimLinkCode(
  code: string,
  current: Player | null,
): Promise<ClaimResult | null> {
  const row = await env.DB.prepare(
    'DELETE FROM link_codes WHERE code_hash = ?1 AND expires_at > ?2 RETURNING player_id AS playerId',
  )
    .bind(await sha256(code), new Date().toISOString())
    .first<{ playerId: string }>();
  if (row === null) return null;

  const player = await env.DB.prepare('SELECT id, name, avatar FROM players WHERE id = ?1')
    .bind(row.playerId)
    .first<Player>();
  if (player === null) return null;

  let merged: Player | null = null;
  if (current !== null && current.id !== player.id && (await mergePlayers(current.id, player.id))) {
    merged = current;
  }
  const token = newToken();
  await addToken(player.id, await sha256(token), new Date().toISOString()).run();
  return { player, token, merged };
}

/** Names saved more than `days` ago that never played: frees them up for someone who will. */
export async function removeUnusedPlayers(days: number): Promise<number> {
  const before = new Date(Date.now() - days * 86_400_000).toISOString();
  const { results } = await env.DB.prepare(
    `SELECT id FROM players p
     WHERE p.created_at < ?1 AND NOT EXISTS (SELECT 1 FROM scores s WHERE s.player_id = p.id)`,
  )
    .bind(before)
    .all<{ id: string }>();
  for (const { id } of results) await deletePlayer(id);
  return results.length;
}
