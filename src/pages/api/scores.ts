import type { APIRoute } from 'astro';

import { getGame } from '../../lib/games';
import { fail, json, readObject } from '../../lib/http';
import { currentPlayer } from '../../lib/players';
import { submitScore } from '../../lib/scores';

const REF = /^[\w-]{8,64}$/u;
/** Offline scores are kept on the device for at most this long before they're sent. */
const MAX_AGE_MS = 60 * 86_400_000;

function cleanRef(raw: unknown): string | null {
  return typeof raw === 'string' && REF.test(raw) ? raw : null;
}

/** When the score was made: the device's word for it, within reason, else now. */
function playedAt(raw: unknown, releasedAt: string | null): string {
  const now = Date.now();
  const when = typeof raw === 'string' ? Date.parse(raw) : Number.NaN;
  const earliest = Math.max(now - MAX_AGE_MS, releasedAt === null ? 0 : Date.parse(releasedAt));
  if (Number.isNaN(when) || when > now || when < earliest) return new Date(now).toISOString();
  return new Date(when).toISOString();
}

export const POST: APIRoute = async ({ request }) => {
  const player = await currentPlayer(request);
  if (player === null) return fail(401, 'Save your name first.');

  const body = await readObject(request);
  const slug = body?.['game'];
  const score = body?.['score'];
  const game = await getGame(typeof slug === 'string' ? slug : undefined);
  if (game?.phase !== 'live') return fail(404, 'That game is not open yet.');
  if (
    typeof score !== 'number' ||
    !Number.isSafeInteger(score) ||
    score < 0 ||
    score > game.def.maxScore
  ) {
    return fail(400, 'That score does not look right.');
  }

  return json(
    await submitScore(game.def.slug, player.id, score, {
      ref: cleanRef(body?.['ref']),
      at: playedAt(body?.['playedAt'], game.releasedAt),
    }),
  );
};
