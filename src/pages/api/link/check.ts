import type { APIRoute } from 'astro';

import { fail, json, readObject } from '../../../lib/http';
import { WRONG_CODES, countHit, overLimit } from '../../../lib/limits';
import { cleanCode, peekLinkCode } from '../../../lib/players';

/** Whose code this is, so the device can ask "join Ariel?" before using it up. */
export const POST: APIRoute = async ({ request }) => {
  if (await overLimit(request, WRONG_CODES)) {
    return fail(429, 'Too many wrong codes. Wait a few minutes and try again.');
  }
  const code = cleanCode((await readObject(request))?.['code']);
  const player = code === null ? null : await peekLinkCode(code);
  if (player === null) {
    await countHit(request, WRONG_CODES);
    return fail(404, "That code didn't work. Codes last 10 minutes.");
  }
  return json({ player });
};
