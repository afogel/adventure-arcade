/**
 * What a device may tell the arcade about something that went wrong on it: a game or a page
 * that crashed, or an action (saving a score, joining with a code) that failed in a way only the
 * device could see. Kept apart from the endpoint so the rules can be tested on their own.
 */

export const CLIENT_ERROR_KINDS = ['crash', 'action'] as const;
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

export interface ClientError {
  kind: ClientErrorKind;
  /** A crash: the game's slug, or `shell` for the arcade's own pages. An action: its name. */
  where: string;
  message: string;
  /** For a crash: the script and the line and column in it. */
  source: string | null;
  line: number | null;
  column: number | null;
  stack: string | null;
  /** The page it happened on (path only). */
  page: string | null;
}

/** Plain text of at most `max` characters, with no control characters but new lines. */
function text(raw: unknown, max: number): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[^\P{Cc}\n]/gu, '')
    .trim()
    .slice(0, max);
  return cleaned === '' ? null : cleaned;
}

/** A short name: letters, digits, dots, dashes and underscores. */
function name(raw: unknown): string | null {
  return typeof raw === 'string' && /^[\w.-]{1,40}$/u.test(raw) ? raw : null;
}

function whole(raw: unknown): number | null {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0 && raw < 10_000_000
    ? raw
    : null;
}

/** A path on this site, without its query string (which could carry anything). */
function path(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null;
  return text(raw.split(/[?#]/u)[0], 120);
}

/** A script's address, kept only when it's on this site (or inline in the page). */
function script(raw: unknown, origin: string): string | null {
  if (typeof raw !== 'string' || raw === '') return null;
  try {
    const url = new URL(raw, origin);
    return url.origin === origin ? text(url.pathname, 120) : 'elsewhere';
  } catch {
    return null;
  }
}

/** Reads a report from a request body; null when it can't be one. */
export function cleanClientError(
  body: Record<string, unknown> | null,
  origin: string,
): ClientError | null {
  const kind = CLIENT_ERROR_KINDS.find((known) => known === body?.['kind']);
  const where = name(body?.['where']);
  const message = text(body?.['message'], 300);
  if (kind === undefined || where === null || message === null) return null;
  return {
    kind,
    where,
    message,
    source: script(body?.['source'], origin),
    line: whole(body?.['line']),
    column: whole(body?.['column']),
    stack: text(body?.['stack'], 2000),
    page: path(body?.['page']),
  };
}
