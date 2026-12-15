/** Messages as the arcade keeps and shows them: their shape, and checking what was typed. */

/**
 * The kinds of thread. Only announcements exist so far; a direct message ('dm') or a forum
 * topic ('topic') is a new entry here and its own rules for who may write in it.
 */
export const THREAD_KINDS = ['announcement'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];

export function isThreadKind(value: unknown): value is ThreadKind {
  return THREAD_KINDS.some((kind) => kind === value);
}

/** An answer under a message: the player's own, or the arcade's back to them. */
export interface InboxReply {
  id: string;
  /** Written by the player whose inbox this is. */
  mine: boolean;
  body: string;
  sentAt: string;
}

/**
 * A thread as a player's inbox lists it: the message that opened it, what has been said since
 * between this player and the arcade, and whether they have read all of it.
 */
export interface InboxItem {
  id: string;
  kind: ThreadKind;
  subject: string;
  body: string;
  /** Who wrote the opening message: null is the arcade itself. */
  from: { name: string; avatar: string } | null;
  sentAt: string;
  read: boolean;
  replies: InboxReply[];
}

export const SUBJECT_MAX = 60;
export const BODY_MAX = 1000;
/** A player's answer is shorter than an announcement. */
export const REPLY_MAX = 500;
/** The inbox shows this many threads, newest first. */
export const INBOX_SIZE = 50;

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** How long a person would say the text is: an emoji or a hangul syllable counts as one. */
function length(text: string): number {
  return [...graphemes.segment(text)].length;
}

/** One line, trimmed, with no control characters. Null when empty or too long. */
export function cleanSubject(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const subject = raw
    .replace(/\p{Cc}/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  const size = length(subject);
  return size >= 1 && size <= SUBJECT_MAX ? subject : null;
}

/**
 * A message's text: line breaks are kept (at most one empty line in a row), other control
 * characters go. Null when empty or too long.
 */
export function cleanBody(raw: unknown, max = BODY_MAX): string | null {
  if (typeof raw !== 'string') return null;
  const body = raw
    .replace(/\r\n?/gu, '\n')
    .replace(/[^\P{Cc}\n]/gu, '')
    .replace(/[^\S\n]+$/gmu, '')
    .replace(/\n{3,}/gu, '\n\n')
    .trim();
  const size = length(body);
  return size >= 1 && size <= max ? body : null;
}

/** The ids in a list a device or a form sent: strings only, no repeats, at most `max`. */
export function cleanIds(raw: unknown, max: number): string[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set<string>();
  for (const value of raw) {
    if (typeof value === 'string' && value !== '' && value.length <= 64) ids.add(value);
    if (ids.size >= max) break;
  }
  return [...ids];
}

/** Anything that came from JSON as a plain record (empty if it isn't an object). */
function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return {};
  return Object.fromEntries(Object.entries(value));
}

/** What a device kept of its inbox, read back: anything that isn't a whole item is dropped. */
export function cleanInbox(raw: unknown): InboxItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((value: unknown): InboxItem[] => {
    const { id, kind, subject, body, from, sentAt, read, replies } = record(value);
    if (
      typeof id !== 'string' ||
      !isThreadKind(kind) ||
      typeof subject !== 'string' ||
      typeof body !== 'string' ||
      typeof sentAt !== 'string' ||
      typeof read !== 'boolean'
    ) {
      return [];
    }
    const { name, avatar } = record(from);
    const sender = typeof name === 'string' && typeof avatar === 'string' ? { name, avatar } : null;
    return [
      { id, kind, subject, body, from: sender, sentAt, read, replies: cleanReplies(replies) },
    ];
  });
}

/** The answers in a kept inbox item. A copy kept before there were answers has none. */
function cleanReplies(raw: unknown): InboxReply[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((value: unknown): InboxReply[] => {
    const { id, mine, body, sentAt } = record(value);
    return typeof id === 'string' &&
      typeof mine === 'boolean' &&
      typeof body === 'string' &&
      typeof sentAt === 'string'
      ? [{ id, mine, body, sentAt }]
      : [];
  });
}
