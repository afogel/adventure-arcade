/**
 * What a cabinet page tells the arcade about a visit, for the backoffice analytics. Kept apart
 * from the database code so the rules can be tested on their own.
 */
import type { Lang } from '../i18n/lang';

export const DEVICES = ['phone', 'tablet', 'desktop'] as const;
export type Device = (typeof DEVICES)[number];

/** A visit as the device reports it. Every count only ever grows during a visit. */
export interface PlayReport {
  id: string;
  game: string;
  engaged: boolean;
  rounds: number;
  best: number | null;
  seconds: number;
  /** The difficulty last picked: its place in the game's list, and its (translated) name. */
  level: number | null;
  levelName: string | null;
  /** The furthest stage cleared, out of how many, for games that report stages. */
  stage: number | null;
  stages: number | null;
  device: Device | null;
  /** Opened from the home-screen app rather than a browser tab. */
  app: boolean | null;
  /** 0-23 on the player's own clock when the visit started. */
  hour: number | null;
  /** Errors the game threw that nothing caught. */
  errors: number;
  /** The arcade's language for this visitor; filled in by the server. */
  lang: Lang | null;
}

const ID = /^[\w-]{8,64}$/u;
/** Nobody plays one game for more than six hours in one go: anything longer is a stuck tab. */
export const MAX_SECONDS = 6 * 60 * 60;
export const MAX_ROUNDS = 500;
/** A game only passes on its first few errors (engine/arcade.ts), so more than this is noise. */
export const MAX_ERRORS = 99;

function count(raw: unknown, max: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.min(Math.floor(raw), max);
}

/** A whole number from 0 to `max`, or null. */
function whole(raw: unknown, max: number): number | null {
  return typeof raw === 'number' && Number.isSafeInteger(raw) && raw >= 0 && raw <= max
    ? raw
    : null;
}

/** A short name with no control characters, or null. */
function label(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const text = raw
    .replace(/\p{Cc}/gu, '')
    .trim()
    .slice(0, 24);
  return text === '' ? null : text;
}

/** Reads a report from a request body; null when it can't be one. `maxScore` caps `best`. */
export function cleanPlayReport(
  body: Record<string, unknown> | null,
  maxScore: number,
): PlayReport | null {
  const id = body?.['id'];
  const game = body?.['game'];
  if (typeof id !== 'string' || !ID.test(id) || typeof game !== 'string') return null;
  const best = body?.['best'];
  const rounds = count(body?.['rounds'], MAX_ROUNDS);
  return {
    id,
    game,
    // Finishing a round means the game was played, whatever the device says.
    engaged: body?.['engaged'] === true || rounds > 0,
    rounds,
    best:
      typeof best === 'number' && Number.isSafeInteger(best) && best >= 0 && best <= maxScore
        ? best
        : null,
    seconds: count(body?.['seconds'], MAX_SECONDS),
    level: whole(body?.['level'], 9),
    levelName: label(body?.['levelName']),
    stage: whole(body?.['stage'], 999),
    stages: whole(body?.['stages'], 999),
    device: DEVICES.find((device) => device === body?.['device']) ?? null,
    app: typeof body?.['app'] === 'boolean' ? body['app'] : null,
    hour: whole(body?.['hour'], 23),
    errors: count(body?.['errors'], MAX_ERRORS),
    lang: null,
  };
}

/** A share as a whole percentage ("42%"), or a dash when there is nothing to share out. */
export function percent(part: number, whole: number): string {
  return whole === 0 ? '–' : `${String(Math.round((part / whole) * 100))}%`;
}

/** A length of time for people: "45s", "12m", "3h 05m". */
export function duration(seconds: number): string {
  const total = Math.round(seconds);
  if (total < 60) return `${String(total)}s`;
  const minutes = Math.round(total / 60);
  if (minutes < 60) return `${String(minutes)}m`;
  return `${String(Math.floor(minutes / 60))}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** The UTC days from `days - 1` days before `today` through `today`, as YYYY-MM-DD. */
export function lastDays(today: Date, days: number): string[] {
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Array.from({ length: days }, (_, index) =>
    new Date(end - (days - 1 - index) * 86_400_000).toISOString().slice(0, 10),
  );
}
