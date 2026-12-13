import { env } from 'cloudflare:workers';

import type { PlayReport } from './play-report';

/** Records a visit, or grows the one already recorded under the same id. */
export async function recordPlay(report: PlayReport, playerId: string | null): Promise<void> {
  const now = new Date().toISOString();
  // Each number only grows, so a late or repeated send never undoes a newer one. An id can't be
  // moved to another game.
  await env.DB.prepare(
    `INSERT INTO plays (id, game_slug, player_id, started_at, updated_at, engaged, rounds, best, seconds)
     VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8)
     ON CONFLICT (id) DO UPDATE SET
       player_id = COALESCE(plays.player_id, excluded.player_id),
       updated_at = excluded.updated_at,
       engaged = MAX(plays.engaged, excluded.engaged),
       rounds = MAX(plays.rounds, excluded.rounds),
       best = NULLIF(MAX(COALESCE(plays.best, -1), COALESCE(excluded.best, -1)), -1),
       seconds = MAX(plays.seconds, excluded.seconds)
     WHERE plays.game_slug = excluded.game_slug`,
  )
    .bind(
      report.id,
      report.game,
      playerId,
      now,
      report.engaged ? 1 : 0,
      report.rounds,
      report.best,
      report.seconds,
    )
    .run();
}

/** One game's numbers over the chosen period. */
export interface GameUsage {
  gameSlug: string;
  /** Times the cabinet was opened. */
  visits: number;
  /** Visits where the game was touched at all. */
  engaged: number;
  /** Visits that got to at least one final score. */
  finished: number;
  /** Final scores reached, with a saved name or without. */
  rounds: number;
  /** Time with the game on screen and someone playing. */
  seconds: number;
  /** Players with a saved name among the visits. */
  players: number;
  lastAt: string | null;
  /** From the leaderboard: scores saved, who saved them, the top and the average. */
  saved: number;
  scorers: number;
  top: number | null;
  average: number | null;
}

export interface DayUsage {
  day: string;
  engaged: number;
  rounds: number;
  seconds: number;
}

export interface PlayerUsage {
  gameSlug: string;
  playerId: string;
  name: string;
  avatar: string;
  saved: number;
  best: number | null;
  seconds: number;
  lastAt: string;
}

export interface Usage {
  games: GameUsage[];
  days: DayUsage[];
  players: PlayerUsage[];
  /** When visits started being counted (null until the first one). */
  trackedSince: string | null;
}

interface PlayRow {
  gameSlug: string;
  visits: number;
  engaged: number;
  finished: number;
  rounds: number;
  seconds: number;
  players: number;
  lastAt: string | null;
}

interface ScoreRow {
  gameSlug: string;
  saved: number;
  scorers: number;
  top: number | null;
  average: number | null;
  lastAt: string | null;
}

/** Everything the analytics page shows, from `since` (ISO, UTC) on; all time when null. */
export async function usage(since: string | null): Promise<Usage> {
  const from = since ?? '';
  const [plays, scores, days, players, first] = await env.DB.batch([
    env.DB.prepare(
      `SELECT game_slug AS gameSlug, COUNT(*) AS visits, SUM(engaged) AS engaged,
              SUM(rounds > 0) AS finished, SUM(rounds) AS rounds, SUM(seconds) AS seconds,
              COUNT(DISTINCT player_id) AS players, MAX(updated_at) AS lastAt
       FROM plays WHERE started_at >= ?1 GROUP BY game_slug`,
    ).bind(from),
    env.DB.prepare(
      `SELECT game_slug AS gameSlug, COUNT(*) AS saved, COUNT(DISTINCT player_id) AS scorers,
              MAX(score) AS top, ROUND(AVG(score)) AS average, MAX(created_at) AS lastAt
       FROM scores WHERE created_at >= ?1 GROUP BY game_slug`,
    ).bind(from),
    env.DB.prepare(
      `SELECT substr(started_at, 1, 10) AS day, SUM(engaged) AS engaged, SUM(rounds) AS rounds,
              SUM(seconds) AS seconds
       FROM plays WHERE started_at >= ?1 GROUP BY day ORDER BY day`,
    ).bind(from),
    // Who plays each game: their saved scores, and their time from the visits they were
    // signed in for.
    env.DB.prepare(
      `SELECT x.gameSlug AS gameSlug, p.id AS playerId, p.name AS name, p.avatar AS avatar,
              SUM(x.saved) AS saved, MAX(x.best) AS best, SUM(x.seconds) AS seconds,
              MAX(x.lastAt) AS lastAt
       FROM (
         SELECT game_slug AS gameSlug, player_id AS playerId, COUNT(*) AS saved,
                MAX(score) AS best, 0 AS seconds, MAX(created_at) AS lastAt
         FROM scores WHERE created_at >= ?1 GROUP BY game_slug, player_id
         UNION ALL
         SELECT game_slug, player_id, 0, NULL, SUM(seconds), MAX(updated_at)
         FROM plays WHERE started_at >= ?1 AND player_id IS NOT NULL GROUP BY game_slug, player_id
       ) x JOIN players p ON p.id = x.playerId
       GROUP BY x.gameSlug, p.id ORDER BY seconds DESC, saved DESC`,
    ).bind(from),
    env.DB.prepare('SELECT MIN(started_at) AS since FROM plays'),
  ]);

  const playRows = (plays?.results ?? []) as PlayRow[];
  const scoreRows = (scores?.results ?? []) as ScoreRow[];
  const slugs = new Set([...playRows, ...scoreRows].map((row) => row.gameSlug));
  const games = [...slugs].map((gameSlug): GameUsage => {
    const play = playRows.find((row) => row.gameSlug === gameSlug);
    const score = scoreRows.find((row) => row.gameSlug === gameSlug);
    const lastAt = [play?.lastAt, score?.lastAt]
      .filter((at): at is string => typeof at === 'string')
      .sort()
      .at(-1);
    return {
      gameSlug,
      visits: play?.visits ?? 0,
      engaged: play?.engaged ?? 0,
      finished: play?.finished ?? 0,
      rounds: play?.rounds ?? 0,
      seconds: play?.seconds ?? 0,
      players: play?.players ?? 0,
      lastAt: lastAt ?? null,
      saved: score?.saved ?? 0,
      scorers: score?.scorers ?? 0,
      top: score?.top ?? null,
      average: score?.average ?? null,
    };
  });
  const firstRow = (first?.results ?? [])[0] as { since: string | null } | undefined;
  return {
    games,
    days: (days?.results ?? []) as DayUsage[],
    players: (players?.results ?? []) as PlayerUsage[],
    trackedSince: firstRow?.since ?? null,
  };
}
