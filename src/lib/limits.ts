import { env } from 'cloudflare:workers';

import { sha256 } from './players';

/** How often something may happen from one network before the arcade says "slow down". */
export interface Limit {
  bucket: string;
  max: number;
  windowMs: number;
}

/** Wrong link codes: plenty for typos, hopeless for guessing a 6-letter code. */
export const WRONG_CODES: Limit = { bucket: 'wrong-code', max: 10, windowMs: 10 * 60_000 };
/** New names: a whole family on one wifi can join, a script can't fill the board. */
export const NEW_NAMES: Limit = { bucket: 'new-name', max: 5, windowMs: 60 * 60_000 };
/** Error reports from devices: plenty for a family's crashes, not enough to flood the logs. */
export const ERROR_REPORTS: Limit = { bucket: 'error-report', max: 30, windowMs: 10 * 60_000 };
/** Wrong backoffice passcodes: enough for typos, far too few to guess one. */
export const WRONG_PASSCODES: Limit = { bucket: 'wrong-passcode', max: 10, windowMs: 15 * 60_000 };
/** Answers to messages: a chat's worth, not a flood. */
export const REPLIES: Limit = { bucket: 'reply', max: 20, windowMs: 10 * 60_000 };

async function keyFor(request: Request): Promise<string> {
  // Cloudflare sets this; locally there is no such header and everyone is "local".
  return sha256(request.headers.get('cf-connecting-ip') ?? 'local');
}

export async function overLimit(
  request: Request,
  { bucket, max, windowMs }: Limit,
): Promise<boolean> {
  const since = new Date(Date.now() - windowMs).toISOString();
  const row = await env.DB.prepare(
    'SELECT COUNT(*) AS hits FROM rate_hits WHERE bucket = ?1 AND key_hash = ?2 AND at > ?3',
  )
    .bind(bucket, await keyFor(request), since)
    .first<{ hits: number }>();
  return (row?.hits ?? 0) >= max;
}

export async function countHit(request: Request, { bucket }: Limit): Promise<void> {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
  await env.DB.batch([
    env.DB.prepare('INSERT INTO rate_hits (bucket, key_hash, at) VALUES (?1, ?2, ?3)').bind(
      bucket,
      await keyFor(request),
      now.toISOString(),
    ),
    // Nothing here matters after a day.
    env.DB.prepare('DELETE FROM rate_hits WHERE at < ?1').bind(dayAgo),
  ]);
}
