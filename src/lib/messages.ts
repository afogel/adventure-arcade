import { env } from 'cloudflare:workers';

import { INBOX_SIZE, cleanIds, isThreadKind, type InboxItem } from './message-text';

export {
  BODY_MAX,
  INBOX_SIZE,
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

interface InboxRow {
  id: string;
  kind: string;
  subject: string;
  body: string | null;
  senderName: string | null;
  senderAvatar: string | null;
  sentAt: string;
  read: number;
}

/** The player's inbox: each thread with its newest message, newest first. */
export async function getInbox(playerId: string): Promise<InboxItem[]> {
  const { results } = await env.DB.prepare(
    `SELECT t.id AS id, t.kind AS kind, t.subject AS subject, m.body AS body,
            p.name AS senderName, p.avatar AS senderAvatar, t.last_message_at AS sentAt,
            (r.read_at IS NOT NULL AND r.read_at >= t.last_message_at) AS read
     FROM threads t
     LEFT JOIN messages m ON m.id = (
       SELECT id FROM messages WHERE thread_id = t.id ORDER BY created_at DESC, id DESC LIMIT 1
     )
     LEFT JOIN players p ON p.id = m.sender_id
     LEFT JOIN thread_reads r ON r.thread_id = t.id AND r.player_id = ?1
     WHERE ${VISIBLE}
     ORDER BY t.last_message_at DESC, t.id DESC LIMIT ?2`,
  )
    .bind(playerId, INBOX_SIZE)
    .all<InboxRow>();
  return results.flatMap((row): InboxItem[] => {
    // A kind this version of the arcade doesn't know how to show (a newer one, rolled back).
    if (!isThreadKind(row.kind) || row.body === null) return [];
    const from =
      row.senderName === null || row.senderAvatar === null
        ? null
        : { name: row.senderName, avatar: row.senderAvatar };
    const { id, kind, subject, body, sentAt } = row;
    return [{ id, kind, subject, body, from, sentAt, read: row.read === 1 }];
  });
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
}

interface SentRow {
  id: string;
  subject: string;
  body: string | null;
  sentAt: string;
  audience: string;
  reach: number;
  read: number;
}

/** The announcements sent so far, newest first. */
export async function listAnnouncements(limit = 100): Promise<SentAnnouncement[]> {
  const { results } = await env.DB.prepare(
    `SELECT t.id AS id, t.subject AS subject, t.created_at AS sentAt, t.audience AS audience,
            (SELECT body FROM messages WHERE thread_id = t.id ORDER BY created_at, id LIMIT 1)
              AS body,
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
  const members = await env.DB.prepare(
    `SELECT tm.thread_id AS threadId, p.name AS name, p.avatar AS avatar
     FROM thread_members tm JOIN players p ON p.id = tm.player_id
     WHERE tm.thread_id IN (SELECT value FROM json_each(?1))
     ORDER BY p.name_key`,
  )
    .bind(JSON.stringify(results.map((row) => row.id)))
    .all<{ threadId: string; name: string; avatar: string }>();
  return results.map((row) => ({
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
  ];
}
