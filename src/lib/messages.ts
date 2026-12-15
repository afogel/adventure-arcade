import { env } from 'cloudflare:workers';

import { INBOX_SIZE, cleanIds, isThreadKind, type InboxItem } from './message-text';

export {
  BODY_MAX,
  INBOX_SIZE,
  REPLY_MAX,
  SUBJECT_MAX,
  cleanBody,
  cleanIds,
  cleanSubject,
} from './message-text';
export type { InboxItem, ThreadKind } from './message-text';

/**
 * Which threads a player (?1) may see: the ones they are a member of, and the ones for everyone
 * that were sent since they joined, so a new name doesn't start with a pile of old news.
 */
const VISIBLE = `(
  (t.audience = 'everyone' AND t.created_at >= (SELECT created_at FROM players WHERE id = ?1))
  OR EXISTS (SELECT 1 FROM thread_members tm WHERE tm.thread_id = t.id AND tm.player_id = ?1)
)`;

/** What a player (?1) may read in a thread: what is for everyone in it, and their own side. */
const MINE = `(m.with_player_id IS NULL OR m.with_player_id = ?1)`;
/** The messages a player (?1) wrote themselves, which are never news to them. */
const BY_ME = `(m.sender_kind = 'player' AND m.sender_id = ?1)`;

interface InboxRow {
  id: string;
  kind: string;
  subject: string;
  /** When the newest message someone else wrote to them in it was sent. */
  latest: string | null;
  readAt: string | null;
}

interface MessageRow {
  id: string;
  threadId: string;
  senderKind: string;
  senderId: string | null;
  senderName: string | null;
  senderAvatar: string | null;
  side: string | null;
  body: string;
  sentAt: string;
}

/**
 * The player's inbox: each thread with the message that opened it and what has been said since
 * between them and the arcade. The thread with the newest word for them comes first.
 */
export async function getInbox(playerId: string): Promise<InboxItem[]> {
  const { results } = await env.DB.prepare(
    `SELECT t.id AS id, t.kind AS kind, t.subject AS subject, r.read_at AS readAt,
            (SELECT MAX(m.created_at) FROM messages m
             WHERE m.thread_id = t.id AND ${MINE} AND NOT ${BY_ME}) AS latest
     FROM threads t
     LEFT JOIN thread_reads r ON r.thread_id = t.id AND r.player_id = ?1
     WHERE ${VISIBLE}
     ORDER BY latest DESC, t.id DESC LIMIT ?2`,
  )
    .bind(playerId, INBOX_SIZE)
    .all<InboxRow>();
  const said = await env.DB.prepare(
    `SELECT m.id AS id, m.thread_id AS threadId, m.sender_kind AS senderKind,
            m.sender_id AS senderId, p.name AS senderName, p.avatar AS senderAvatar,
            m.with_player_id AS side, m.body AS body, m.created_at AS sentAt
     FROM messages m LEFT JOIN players p ON p.id = m.sender_id
     WHERE m.thread_id IN (SELECT value FROM json_each(?2)) AND ${MINE}
     ORDER BY m.created_at, m.id`,
  )
    .bind(playerId, JSON.stringify(results.map((row) => row.id)))
    .all<MessageRow>();

  return results.flatMap((row): InboxItem[] => {
    const messages = said.results.filter((message) => message.threadId === row.id);
    const opening = messages.find((message) => message.side === null);
    // A kind this version of the arcade doesn't know how to show (a newer one, rolled back).
    if (!isThreadKind(row.kind) || opening === undefined) return [];
    const from =
      opening.senderName === null || opening.senderAvatar === null
        ? null
        : { name: opening.senderName, avatar: opening.senderAvatar };
    return [
      {
        id: row.id,
        kind: row.kind,
        subject: row.subject,
        body: opening.body,
        from,
        sentAt: opening.sentAt,
        read: row.readAt !== null && (row.latest === null || row.readAt >= row.latest),
        replies: messages
          .filter((message) => message.side !== null)
          .map(({ id, senderKind, senderId, body, sentAt }) => ({
            id,
            mine: senderKind === 'player' && senderId === playerId,
            body,
            sentAt,
          })),
      },
    ];
  });
}

/**
 * Keeps a player's answer to a thread in their inbox. It is between them and the arcade: nobody
 * else the thread was sent to sees it. False when the thread isn't theirs to see (or is gone).
 */
export async function sendReply(
  playerId: string,
  threadId: string,
  body: string,
): Promise<boolean> {
  const result = await env.DB.prepare(
    `INSERT INTO messages (id, thread_id, sender_kind, sender_id, with_player_id, body, created_at)
     SELECT ?3, t.id, 'player', ?1, ?1, ?4, ?5 FROM threads t WHERE t.id = ?2 AND ${VISIBLE}`,
  )
    .bind(playerId, threadId, crypto.randomUUID(), body, new Date().toISOString())
    .run();
  return result.meta.changes > 0;
}

/**
 * The arcade's answer back to a player who answered a thread. False when they never did (or
 * they, or the thread, are gone): the arcade doesn't open a side conversation by itself.
 */
export async function answerPlayer(
  threadId: string,
  playerId: string,
  body: string,
): Promise<boolean> {
  const result = await env.DB.prepare(
    `INSERT INTO messages (id, thread_id, sender_kind, sender_id, with_player_id, body, created_at)
     SELECT ?3, ?1, 'arcade', NULL, ?2, ?4, ?5
     WHERE EXISTS (SELECT 1 FROM messages WHERE thread_id = ?1 AND with_player_id = ?2)`,
  )
    .bind(threadId, playerId, crypto.randomUUID(), body, new Date().toISOString())
    .run();
  return result.meta.changes > 0;
}

/** Takes one answer out of a thread. False when it was already gone. */
export async function deleteReply(messageId: string): Promise<boolean> {
  const result = await env.DB.prepare(
    'DELETE FROM messages WHERE id = ?1 AND with_player_id IS NOT NULL',
  )
    .bind(messageId)
    .run();
  return result.meta.changes > 0;
}

/** Notes that the player has read these threads. Ones that aren't theirs to see are skipped. */
export async function markRead(playerId: string, threadIds: readonly string[]): Promise<void> {
  const ids = cleanIds(threadIds, INBOX_SIZE);
  if (ids.length === 0) return;
  await env.DB.prepare(
    `INSERT INTO thread_reads (thread_id, player_id, read_at)
     SELECT t.id, ?1, ?3 FROM threads t
     WHERE t.id IN (SELECT value FROM json_each(?2)) AND ${VISIBLE}
     ON CONFLICT (thread_id, player_id) DO UPDATE SET read_at = excluded.read_at`,
  )
    .bind(playerId, JSON.stringify(ids), new Date().toISOString())
    .run();
}

/** Who an announcement goes to: every player, or the ones with these ids. */
export type Recipients = 'everyone' | readonly string[];

/** The most players one announcement can be addressed to by name; past that, send to everyone. */
export const RECIPIENTS_MAX = 200;

/**
 * Sends an announcement from the arcade. Gives back how many players it reached, or null when
 * it went to nobody (the chosen players were all gone), in which case nothing is kept.
 */
export async function sendAnnouncement(
  subject: string,
  body: string,
  to: Recipients,
): Promise<number | null> {
  const ids = to === 'everyone' ? [] : cleanIds(to, RECIPIENTS_MAX);
  const reached = await env.DB.prepare(
    to === 'everyone'
      ? 'SELECT COUNT(*) AS n FROM players'
      : 'SELECT COUNT(*) AS n FROM players WHERE id IN (SELECT value FROM json_each(?1))',
  )
    .bind(...(to === 'everyone' ? [] : [JSON.stringify(ids)]))
    .first<{ n: number }>();
  const count = reached?.n ?? 0;
  if (to !== 'everyone' && count === 0) return null;

  const threadId = crypto.randomUUID();
  const now = new Date().toISOString();
  const steps = [
    env.DB.prepare(
      `INSERT INTO threads (id, kind, audience, subject, created_at, last_message_at)
       VALUES (?1, 'announcement', ?2, ?3, ?4, ?4)`,
    ).bind(threadId, to === 'everyone' ? 'everyone' : 'members', subject, now),
    env.DB.prepare(
      `INSERT INTO messages (id, thread_id, sender_kind, sender_id, body, created_at)
       VALUES (?1, ?2, 'arcade', NULL, ?3, ?4)`,
    ).bind(crypto.randomUUID(), threadId, body, now),
  ];
  if (to !== 'everyone') {
    steps.push(
      env.DB.prepare(
        `INSERT INTO thread_members (thread_id, player_id)
         SELECT ?1, id FROM players WHERE id IN (SELECT value FROM json_each(?2))`,
      ).bind(threadId, JSON.stringify(ids)),
    );
  }
  await env.DB.batch(steps);
  return count;
}

/** An announcement as the backoffice lists it. */
export interface SentAnnouncement {
  id: string;
  subject: string;
  body: string;
  sentAt: string;
  everyone: boolean;
  /** The chosen players, when it wasn't for everyone. */
  recipients: { name: string; avatar: string }[];
  /** How many players can see it, and how many of them have opened it. */
  reach: number;
  read: number;
  /** What players answered, and what the arcade answered them: one conversation per player. */
  conversations: Conversation[];
}

/** What one player and the arcade have said to each other under an announcement. */
export interface Conversation {
  player: { id: string; name: string; avatar: string };
  messages: {
    id: string;
    fromPlayer: boolean;
    body: string;
    sentAt: string;
    /** An answer from the player that the backoffice hasn't shown before. */
    fresh: boolean;
  }[];
}

interface SentRow {
  id: string;
  subject: string;
  body: string | null;
  sentAt: string;
  audience: string;
  arcadeReadAt: string | null;
  reach: number;
  read: number;
}

interface SideRow {
  id: string;
  threadId: string;
  playerId: string;
  name: string;
  avatar: string;
  fromPlayer: number;
  body: string;
  sentAt: string;
}

/** The announcements sent so far, newest first. */
export async function listAnnouncements(limit = 100): Promise<SentAnnouncement[]> {
  const { results } = await env.DB.prepare(
    `SELECT t.id AS id, t.subject AS subject, t.created_at AS sentAt, t.audience AS audience,
            t.arcade_read_at AS arcadeReadAt,
            (SELECT body FROM messages WHERE thread_id = t.id AND with_player_id IS NULL
             ORDER BY created_at, id LIMIT 1) AS body,
            CASE t.audience
              WHEN 'everyone' THEN (SELECT COUNT(*) FROM players WHERE created_at <= t.created_at)
              ELSE (SELECT COUNT(*) FROM thread_members WHERE thread_id = t.id)
            END AS reach,
            (SELECT COUNT(*) FROM thread_reads WHERE thread_id = t.id) AS read
     FROM threads t WHERE t.kind = 'announcement'
     ORDER BY t.created_at DESC, t.id DESC LIMIT ?1`,
  )
    .bind(limit)
    .all<SentRow>();
  const ids = JSON.stringify(results.map((row) => row.id));
  const members = await env.DB.prepare(
    `SELECT tm.thread_id AS threadId, p.name AS name, p.avatar AS avatar
     FROM thread_members tm JOIN players p ON p.id = tm.player_id
     WHERE tm.thread_id IN (SELECT value FROM json_each(?1))
     ORDER BY p.name_key`,
  )
    .bind(ids)
    .all<{ threadId: string; name: string; avatar: string }>();
  const sides = await env.DB.prepare(
    `SELECT m.id AS id, m.thread_id AS threadId, p.id AS playerId, p.name AS name,
            p.avatar AS avatar, (m.sender_kind = 'player') AS fromPlayer, m.body AS body,
            m.created_at AS sentAt
     FROM messages m JOIN players p ON p.id = m.with_player_id
     WHERE m.thread_id IN (SELECT value FROM json_each(?1))
     ORDER BY m.created_at, m.id`,
  )
    .bind(ids)
    .all<SideRow>();
  const conversationsOf = (row: SentRow): Conversation[] => {
    const byPlayer = new Map<string, Conversation>();
    for (const side of sides.results) {
      if (side.threadId !== row.id) continue;
      const { playerId: id, name, avatar } = side;
      const conversation = byPlayer.get(id) ?? { player: { id, name, avatar }, messages: [] };
      byPlayer.set(id, conversation);
      const fromPlayer = side.fromPlayer === 1;
      conversation.messages.push({
        id: side.id,
        fromPlayer,
        body: side.body,
        sentAt: side.sentAt,
        fresh: fromPlayer && (row.arcadeReadAt === null || side.sentAt > row.arcadeReadAt),
      });
    }
    // The conversation with the newest word in it first.
    return [...byPlayer.values()].sort((a, b) =>
      (b.messages.at(-1)?.sentAt ?? '').localeCompare(a.messages.at(-1)?.sentAt ?? ''),
    );
  };
  return results.map((row) => ({
    conversations: conversationsOf(row),
    id: row.id,
    subject: row.subject,
    body: row.body ?? '',
    sentAt: row.sentAt,
    everyone: row.audience === 'everyone',
    recipients: members.results
      .filter((member) => member.threadId === row.id)
      .map(({ name, avatar }) => ({ name, avatar })),
    reach: row.reach,
    read: row.read,
  }));
}

/** How many answers from players the backoffice hasn't shown yet. */
export async function countFreshReplies(): Promise<number> {
  const row = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM messages m JOIN threads t ON t.id = m.thread_id
     WHERE m.sender_kind = 'player' AND m.with_player_id IS NOT NULL
       AND (t.arcade_read_at IS NULL OR m.created_at > t.arcade_read_at)`,
  ).first<{ n: number }>();
  return row?.n ?? 0;
}

/** Notes that the backoffice has shown every answer sent up to `at`. */
export async function markRepliesSeen(at: string): Promise<void> {
  await env.DB.prepare(
    `UPDATE threads SET arcade_read_at = ?1
     WHERE EXISTS (
       SELECT 1 FROM messages m
       WHERE m.thread_id = threads.id AND m.sender_kind = 'player'
         AND m.with_player_id IS NOT NULL AND m.created_at <= ?1
         AND (threads.arcade_read_at IS NULL OR m.created_at > threads.arcade_read_at)
     )`,
  )
    .bind(at)
    .run();
}

/** Takes a thread and everything in it out of every inbox. False when it was already gone. */
export async function deleteThread(id: string): Promise<boolean> {
  const results = await env.DB.batch([
    env.DB.prepare('DELETE FROM thread_reads WHERE thread_id = ?1').bind(id),
    env.DB.prepare('DELETE FROM thread_members WHERE thread_id = ?1').bind(id),
    env.DB.prepare('DELETE FROM messages WHERE thread_id = ?1').bind(id),
    env.DB.prepare('DELETE FROM threads WHERE id = ?1').bind(id),
  ]);
  return (results.at(-1)?.meta.changes ?? 0) > 0;
}

/** What removing a player does to their messages: see `deletePlayer` in players.ts. */
export function forgetPlayerSteps(id: string): D1PreparedStatement[] {
  return [
    env.DB.prepare('DELETE FROM thread_reads WHERE player_id = ?1').bind(id),
    env.DB.prepare('DELETE FROM thread_members WHERE player_id = ?1').bind(id),
    // What they and the arcade said to each other goes with them.
    env.DB.prepare('DELETE FROM messages WHERE with_player_id = ?1').bind(id),
    env.DB.prepare('UPDATE messages SET sender_id = NULL WHERE sender_id = ?1').bind(id),
    // A thread for chosen players with none of them left is in nobody's inbox.
    env.DB.prepare(
      `DELETE FROM threads WHERE audience = 'members'
       AND NOT EXISTS (SELECT 1 FROM thread_members tm WHERE tm.thread_id = threads.id)`,
    ),
  ];
}

/**
 * What merging one player into another does to their messages: see `mergePlayers` in
 * players.ts. Where both were sent the same thread, the one being kept keeps their own place
 * in it.
 */
export function movePlayerSteps(fromId: string, intoId: string): D1PreparedStatement[] {
  return [
    env.DB.prepare('UPDATE OR IGNORE thread_members SET player_id = ?2 WHERE player_id = ?1').bind(
      fromId,
      intoId,
    ),
    env.DB.prepare('DELETE FROM thread_members WHERE player_id = ?1').bind(fromId),
    env.DB.prepare('UPDATE OR IGNORE thread_reads SET player_id = ?2 WHERE player_id = ?1').bind(
      fromId,
      intoId,
    ),
    env.DB.prepare('DELETE FROM thread_reads WHERE player_id = ?1').bind(fromId),
    env.DB.prepare('UPDATE messages SET sender_id = ?2 WHERE sender_id = ?1').bind(fromId, intoId),
    env.DB.prepare('UPDATE messages SET with_player_id = ?2 WHERE with_player_id = ?1').bind(
      fromId,
      intoId,
    ),
  ];
}
