import { env } from 'cloudflare:workers';

import { GAMES, type GameDef } from '../games/registry';

export const STATUSES = ['development', 'released', 'retired'] as const;
export type Status = (typeof STATUSES)[number];

/** What a visitor sees: a released game is only `live` once its release time has passed. */
export type Phase = 'live' | 'scheduled' | 'development' | 'retired';

export interface GameState {
  def: GameDef;
  status: Status;
  releasedAt: string | null;
  phase: Phase;
}

interface GameRow {
  slug: string;
  status: Status;
  released_at: string | null;
}

export function isStatus(value: unknown): value is Status {
  return STATUSES.some((status) => status === value);
}

function phaseOf(status: Status, releasedAt: string | null, now: string): Phase {
  if (status !== 'released') return status;
  return releasedAt !== null && releasedAt > now ? 'scheduled' : 'live';
}

export async function listGames(): Promise<GameState[]> {
  const { results } = await env.DB.prepare(
    'SELECT slug, status, released_at FROM games',
  ).all<GameRow>();
  const now = new Date().toISOString();
  return GAMES.map((def) => {
    const row = results.find((candidate) => candidate.slug === def.slug);
    const status = row?.status ?? 'development';
    const releasedAt = row?.released_at ?? null;
    return { def, status, releasedAt, phase: phaseOf(status, releasedAt, now) };
  });
}

export async function getGame(slug: string | undefined): Promise<GameState | undefined> {
  const games = await listGames();
  return games.find((game) => game.def.slug === slug);
}

export async function saveGame(
  slug: string,
  status: Status,
  releasedAt: string | null,
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO games (slug, status, released_at, updated_at) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (slug) DO UPDATE SET status = ?2, released_at = ?3, updated_at = ?4`,
  )
    .bind(slug, status, releasedAt, new Date().toISOString())
    .run();
}
