/** A long game's save as the arcade keeps it: its shape, and checking what a device sent. */

/** A long game's progress, as the game's save slot (src/games/engine/save.ts) keeps it. */
export interface GameSave {
  v: number;
  at: string;
  progress: number;
  data: unknown;
}

/** A save's JSON can be no longer than this (the engine's MAX_SAVE_SIZE). */
export const MAX_SAVE_SIZE = 32_000;

/**
 * What a device sent, as a save: null unless it has a version, a time and some data, and is
 * small enough to keep. A time in the future (a phone with the wrong clock) counts as now, so
 * that it can't shut out every later save.
 */
export function cleanSave(raw: unknown, now = Date.now()): GameSave | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const { v, at, progress, data } = Object.fromEntries(Object.entries(raw));
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < 0) return null;
  const when = typeof at === 'string' ? Date.parse(at) : Number.NaN;
  if (Number.isNaN(when) || data === undefined) return null;
  if (JSON.stringify(data).length > MAX_SAVE_SIZE) return null;
  const share = typeof progress === 'number' && Number.isFinite(progress) ? progress : 0;
  return {
    v,
    at: new Date(Math.min(when, now)).toISOString(),
    progress: Math.min(1, Math.max(0, share)),
    data,
  };
}
