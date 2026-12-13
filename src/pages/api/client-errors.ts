import type { APIRoute } from 'astro';

import { cleanClientError } from '../../lib/client-error';
import { fail, readObject } from '../../lib/http';
import { ERROR_REPORTS, countHit, overLimit } from '../../lib/limits';
import { logFailed } from '../../lib/log';

/**
 * A device reports something that went wrong on it (scripts/report.ts): a game or page that
 * crashed, or an action that failed in a way only the device could see. It goes to the
 * Cloudflare logs as an error, so Workers Issues groups it and alerts on it. Nothing is stored.
 */
export const POST: APIRoute = async ({ request, url }) => {
  if (await overLimit(request, ERROR_REPORTS)) return fail(429, 'Too many reports.');
  const report = cleanClientError(await readObject(request), url.origin);
  if (report === null) return fail(400, 'That does not look like an error report.');
  await countHit(request, ERROR_REPORTS);
  logFailed(`client-${report.kind}`, {
    ...report,
    browser: request.headers.get('user-agent')?.slice(0, 200) ?? null,
  });
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
