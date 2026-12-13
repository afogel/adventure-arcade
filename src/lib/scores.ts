import { env } from 'cloudflare:workers';

export type ScoreKind = 'play' | 'first' | 'best' | 'crown';

export interface BoardEntry {
  playerId: string;
  name: string;
  avatar: string;
  score: number;
  at: string;
  plays: number;
}

export interface FeedItem {
  id: number;
  gameSlug: string;
  score: number;
  kind: ScoreKind;
  at: string;
  name: string;
  avatar: string;
}

export interface Standing {
  playerId: string;
  name: string;
  avatar: string;
  gold: number;
  silver: number;
  bronze: number;
  points: number;
}

export interface SubmitResult {
  kind: ScoreKind;
  /** 1-based position of the player's best on this game's board. */
  rank: number;
  best: number;
  board: BoardEntry[];
}

const BOARD_SQL = `
  SELECT s.game_slug AS gameSlug, p.id AS playerId, p.name AS name, p.avatar AS avatar,
         MAX(s.score) AS score, s.created_at AS at, COUNT(*) AS plays
  FROM scores s JOIN players p ON p.id = s.player_id`;

/** Each player's best score on one game, best first. Ties go to whoever got there first. */
export async function getBoard(gameSlug: string, limit = 50): Promise<BoardEntry[]> {
  const { results } = await env.DB.prepare(
    `${BOARD_SQL} WHERE s.game_slug = ?1 GROUP BY p.id ORDER BY score DESC, at ASC LIMIT ?2`,
  )
    .bind(gameSlug, limit)
    .all<BoardEntry>();
  return results;
}

export async function getBoards(gameSlugs: readonly string[]): Promise<Map<string, BoardEntry[]>> {
  const boards = new Map<string, BoardEntry[]>(gameSlugs.map((slug) => [slug, []]));
  const { results } = await env.DB.prepare(
    `${BOARD_SQL} GROUP BY s.game_slug, p.id ORDER BY score DESC, at ASC`,
  ).all<BoardEntry & { gameSlug: string }>();
  for (const { gameSlug, ...entry } of results) {
    boards.get(gameSlug)?.push(entry);
  }
  return boards;
}

/** Family championship: 3 points for holding first place on a game, 2 for second, 1 for third. */
export function standings(boards: Iterable<BoardEntry[]>): Standing[] {
  const table = new Map<string, Standing>();
  for (const board of boards) {
    board.slice(0, 3).forEach((entry, place) => {
      const standing = table.get(entry.playerId) ?? {
        playerId: entry.playerId,
        name: entry.name,
        avatar: entry.avatar,
        gold: 0,
        silver: 0,
        bronze: 0,
        points: 0,
      };
      if (place === 0) standing.gold += 1;
      else if (place === 1) standing.silver += 1;
      else standing.bronze += 1;
      standing.points += 3 - place;
      table.set(entry.playerId, standing);
    });
  }
  return [...table.values()].sort((a, b) => b.points - a.points || b.gold - a.gold);
}

/** Recent moments worth telling the family about (not every single play). */
export async function getFeed(gameSlugs: readonly string[], limit = 12): Promise<FeedItem[]> {
  const { results } = await env.DB.prepare(
    `SELECT s.id AS id, s.game_slug AS gameSlug, s.score AS score, s.kind AS kind,
            s.created_at AS at, p.name AS name, p.avatar AS avatar
     FROM scores s JOIN players p ON p.id = s.player_id
     WHERE s.kind != 'play' ORDER BY s.id DESC LIMIT ?1`,
  )
    .bind(limit * 3)
    .all<FeedItem>();
  return results.filter((item) => gameSlugs.includes(item.gameSlug)).slice(0, limit);
}

export interface SubmitOptions {
  /** Device-made reference; a score sent twice with the same one is only counted once. */
  ref: string | null;
  /** When it was played (a score made offline arrives later). */
  at: string;
}

async function resultFor(
  gameSlug: string,
  playerId: string,
  kind: ScoreKind,
  score: number,
): Promise<SubmitResult> {
  const board = await getBoard(gameSlug);
  const index = board.findIndex((entry) => entry.playerId === playerId);
  return { kind, rank: index + 1, best: board[index]?.score ?? score, board };
}

export async function submitScore(
  gameSlug: string,
  playerId: string,
  score: number,
  { ref, at }: SubmitOptions,
): Promise<SubmitResult> {
  const findSent = async (): Promise<{ kind: ScoreKind; score: number } | null> =>
    ref === null
      ? null
      : env.DB.prepare('SELECT kind, score FROM scores WHERE player_id = ?1 AND client_ref = ?2')
          .bind(playerId, ref)
          .first<{ kind: ScoreKind; score: number }>();

  const sent = await findSent();
  if (sent !== null) return resultFor(gameSlug, playerId, sent.kind, sent.score);

  const before = await getBoard(gameSlug);
  const mine = before.find((entry) => entry.playerId === playerId);
  const top = before[0];

  let kind: ScoreKind = 'play';
  if (top === undefined || score > top.score) kind = 'crown';
  else if (mine === undefined) kind = 'first';
  else if (score > mine.score) kind = 'best';
  // Already wearing the crown and just beat your own record: that's a personal best, not news.
  if (kind === 'crown' && top?.playerId === playerId) kind = 'best';

  const { meta } = await env.DB.prepare(
    `INSERT INTO scores (game_slug, player_id, score, kind, created_at, client_ref)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6) ON CONFLICT DO NOTHING`,
  )
    .bind(gameSlug, playerId, score, kind, at, ref)
    .run();
  if (meta.changes === 0) {
    // Two copies raced each other in; the other one won.
    const winner = await findSent();
    if (winner !== null) return resultFor(gameSlug, playerId, winner.kind, winner.score);
  }
  return resultFor(gameSlug, playerId, kind, score);
}

export interface AdminScore extends FeedItem {
  playerId: string;
}

export async function recentScores(limit = 40): Promise<AdminScore[]> {
  const { results } = await env.DB.prepare(
    `SELECT s.id AS id, s.game_slug AS gameSlug, s.score AS score, s.kind AS kind,
            s.created_at AS at, p.name AS name, p.avatar AS avatar, p.id AS playerId
     FROM scores s JOIN players p ON p.id = s.player_id ORDER BY s.id DESC LIMIT ?1`,
  )
    .bind(limit)
    .all<AdminScore>();
  return results;
}

/** False when there was no such score. */
export async function deleteScore(id: number): Promise<boolean> {
  const { meta } = await env.DB.prepare('DELETE FROM scores WHERE id = ?1').bind(id).run();
  return meta.changes > 0;
}

export interface GameStats {
  gameSlug: string;
  plays: number;
  players: number;
}

export async function gameStats(): Promise<GameStats[]> {
  const { results } = await env.DB.prepare(
    `SELECT game_slug AS gameSlug, COUNT(*) AS plays, COUNT(DISTINCT player_id) AS players
     FROM scores GROUP BY game_slug`,
  ).all<GameStats>();
  return results;
}
