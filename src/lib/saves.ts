import { env } from 'cloudflare:workers';

import type { GameSave } from './game-save';

export { MAX_SAVE_SIZE, cleanSave } from './game-save';
export type { GameSave } from './game-save';

interface Row {
  version: number;
  progress: number;
  data: string;
  savedAt: string;
}

function fromRow(row: Row | null): GameSave | null {
  if (row === null) return null;
  try {
    const data: unknown = JSON.parse(row.data);
    return { v: row.version, at: row.savedAt, progress: row.progress, data };
  } catch {
    return null;
  }
}

/** The player's save for a game, or null when they have none. */
export async function getSave(playerId: string, gameSlug: string): Promise<GameSave | null> {
  const row = await env.DB.prepare(
    `SELECT version, progress, data, saved_at AS savedAt FROM saves
     WHERE player_id = ?1 AND game_slug = ?2`,
  )
    .bind(playerId, gameSlug)
    .first<Row>();
  return fromRow(row);
}

/**
 * Keeps a save, unless the one already kept was saved later (on another device, while this one
 * was offline). Gives back the save that is kept now: the device carries on from that one.
 */
export async function putSave(
  playerId: string,
  gameSlug: string,
  save: GameSave,
): Promise<GameSave> {
  await env.DB.prepare(
    `INSERT INTO saves (player_id, game_slug, version, progress, data, saved_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
     ON CONFLICT (player_id, game_slug) DO UPDATE SET
       version = excluded.version, progress = excluded.progress, data = excluded.data,
       saved_at = excluded.saved_at, updated_at = excluded.updated_at
     WHERE excluded.saved_at > saves.saved_at`,
  )
    .bind(
      playerId,
      gameSlug,
      save.v,
      save.progress,
      JSON.stringify(save.data),
      save.at,
      new Date().toISOString(),
    )
    .run();
  return (await getSave(playerId, gameSlug)) ?? save;
}
