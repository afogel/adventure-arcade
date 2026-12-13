import { env } from 'cloudflare:workers';

import type { PlayReport } from './play-report';

/** Where a visit came from, as Cloudflare places it. */
export interface Place {
  country: string | null;
  region: string | null;
  city: string | null;
}

/** Records a visit, or grows the one already recorded under the same id. */
export async function recordPlay(
  report: PlayReport,
  playerId: string | null,
  place: Place,
): Promise<void> {
  const now = new Date().toISOString();
  // Counts only grow, so a late or repeated send never undoes a newer one. Where and how the
  // visit happened is kept from its first send. An id can't be moved to another game.
  await env.DB.prepare(
    `INSERT INTO plays (id, game_slug, player_id, started_at, updated_at, engaged, rounds, best,
                        seconds, level, level_name, stage, stages, country, region, city, device,
                        app, lang, local_hour, errors)
     VALUES (?1, ?2, ?3, ?4, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18, ?19,
             ?20)
     ON CONFLICT (id) DO UPDATE SET
       player_id = COALESCE(plays.player_id, excluded.player_id),
       updated_at = excluded.updated_at,
       engaged = MAX(plays.engaged, excluded.engaged),
       rounds = MAX(plays.rounds, excluded.rounds),
       best = NULLIF(MAX(COALESCE(plays.best, -1), COALESCE(excluded.best, -1)), -1),
       seconds = MAX(plays.seconds, excluded.seconds),
       level = COALESCE(excluded.level, plays.level),
       level_name = COALESCE(excluded.level_name, plays.level_name),
       stage = NULLIF(MAX(COALESCE(plays.stage, -1), COALESCE(excluded.stage, -1)), -1),
       stages = COALESCE(plays.stages, excluded.stages),
       device = COALESCE(plays.device, excluded.device),
       app = COALESCE(plays.app, excluded.app),
       lang = COALESCE(plays.lang, excluded.lang),
       local_hour = COALESCE(plays.local_hour, excluded.local_hour),
       errors = MAX(plays.errors, excluded.errors)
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
      report.level,
      report.levelName,
      report.stage,
      report.stages,
      place.country,
      place.region,
      place.city,
      report.device,
      report.app === null ? null : Number(report.app),
      report.lang,
      report.hour,
      report.errors,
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
  /** Visits where the game threw an error nothing caught. */
  crashed: number;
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
  crashed: number;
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
              COUNT(DISTINCT player_id) AS players, SUM(errors > 0) AS crashed,
              MAX(updated_at) AS lastAt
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
      crashed: play?.crashed ?? 0,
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

/** Ways to slice the visits. Each is a fixed SQL expression: nothing from the request is spliced in. */
export const SLICES = {
  game: { label: 'Game', key: 'p.game_slug' },
  player: { label: 'Player', key: "COALESCE(p.player_id, '')" },
  // Each game has its own difficulties, so they're kept apart: "kaizoom|1".
  level: { label: 'Difficulty', key: "COALESCE(p.game_slug || '|' || p.level, '')" },
  // Each game measures progress its own way, so games are kept apart: "kaizoom|3/5".
  stage: {
    label: 'Furthest stage',
    key: "COALESCE(p.game_slug || '|' || p.stage || '/' || p.stages, '')",
  },
  again: { label: 'Rounds in one visit', key: 'MIN(p.rounds, 5)' },
  country: { label: 'Country', key: "COALESCE(p.country, '')" },
  city: { label: 'City', key: "COALESCE(p.country || '|' || p.city, p.country, '')" },
  device: { label: 'Device', key: "COALESCE(p.device, '')" },
  app: { label: 'App or browser', key: "COALESCE(p.app, '')" },
  lang: { label: 'Language', key: "COALESCE(p.lang, '')" },
  hour: { label: 'Hour (their clock)', key: "COALESCE(p.local_hour, '')" },
} as const;
export type Slice = keyof typeof SLICES;

export function isSlice(value: unknown): value is Slice {
  return typeof value === 'string' && Object.hasOwn(SLICES, value);
}

export interface SliceRow {
  key: string;
  /** A name to show when the key alone isn't one (a player's name, a difficulty's name). */
  name: string | null;
  visits: number;
  engaged: number;
  finished: number;
  rounds: number;
  seconds: number;
  players: number;
  games: number;
  best: number | null;
  /** Visits where the game threw an error nothing caught. */
  crashed: number;
}

/** Visits from `since` on (all time when null), for one game or all (''), split by `slice`. */
export async function sliceBy(
  slice: Slice,
  since: string | null,
  game: string,
): Promise<SliceRow[]> {
  const name =
    slice === 'player'
      ? "MAX(pl.avatar || ' ' || pl.name)"
      : // Names come in the player's language; MIN favours the Latin one.
        slice === 'level'
        ? 'MIN(p.level_name)'
        : 'NULL';
  const { results } = await env.DB.prepare(
    `SELECT CAST(${SLICES[slice].key} AS TEXT) AS key, ${name} AS name, COUNT(*) AS visits,
            SUM(p.engaged) AS engaged, SUM(p.rounds > 0) AS finished, SUM(p.rounds) AS rounds,
            SUM(p.seconds) AS seconds, COUNT(DISTINCT p.player_id) AS players,
            COUNT(DISTINCT p.game_slug) AS games, MAX(p.best) AS best,
            SUM(p.errors > 0) AS crashed
     FROM plays p LEFT JOIN players pl ON pl.id = p.player_id
     WHERE p.started_at >= ?1 AND (?2 = '' OR p.game_slug = ?2)
     GROUP BY 1 ORDER BY seconds DESC, visits DESC`,
  )
    .bind(since ?? '', game)
    .all<SliceRow>();
  return results;
}

/** How far visits get: opened, touched, picked a difficulty, finished a round, played again. */
export interface Funnel {
  opened: number;
  touched: number;
  picked: number;
  finished: number;
  again: number;
}

export async function funnel(since: string | null, game: string): Promise<Funnel> {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS opened, COALESCE(SUM(engaged), 0) AS touched,
            COALESCE(SUM(level IS NOT NULL), 0) AS picked,
            COALESCE(SUM(rounds > 0), 0) AS finished, COALESCE(SUM(rounds > 1), 0) AS again
     FROM plays WHERE started_at >= ?1 AND (?2 = '' OR game_slug = ?2)`,
  )
    .bind(since ?? '', game)
    .first<Funnel>();
  return row ?? { opened: 0, touched: 0, picked: 0, finished: 0, again: 0 };
}
