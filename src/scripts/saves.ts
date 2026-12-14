/**
 * Long games' progress, kept with the player's name so their other devices can carry on.
 *
 * A game hands its save to the cabinet page (src/games/engine/save.ts), which calls `pushSave`.
 * The save waits on the device under its game until it has reached the arcade: with no name
 * saved yet, or no signal, it goes later (`flushSaves`, on reconnecting and when a name is
 * saved or a device is linked). Only the latest save of each game is ever waiting.
 */
import type { GameSave } from '../lib/saves';
import { asRecord, getPlayer } from './player';

const WAITING_KEY = 'arcade.saves';

function isSave(value: unknown): value is GameSave {
  const { v, at, data } = asRecord(value);
  return typeof v === 'number' && typeof at === 'string' && data !== undefined;
}

function readWaiting(): Map<string, GameSave> {
  const waiting = new Map<string, GameSave>();
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(WAITING_KEY) ?? 'null');
    for (const [slug, save] of Object.entries(asRecord(parsed))) {
      if (isSave(save)) waiting.set(slug, save);
    }
  } catch {
    /* nothing waiting that can be read */
  }
  return waiting;
}

function writeWaiting(waiting: Map<string, GameSave>): void {
  try {
    if (waiting.size === 0) localStorage.removeItem(WAITING_KEY);
    else localStorage.setItem(WAITING_KEY, JSON.stringify(Object.fromEntries(waiting)));
  } catch {
    /* private mode: the game's own copy on the device is still there */
  }
}

/** Sends one save. True when the arcade has answered for it, either way. */
async function send(slug: string, save: GameSave, token: string): Promise<boolean> {
  try {
    const response = await fetch(`/api/saves/${slug}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ save }),
    });
    // refused for good (too big, no such game, a name that is gone): trying again won't help
    return response.ok || (response.status >= 400 && response.status < 500);
  } catch {
    return false;
  }
}

/** Sends every save that is waiting. */
export async function flushSaves(): Promise<void> {
  const token = getPlayer()?.token;
  if (token === undefined) return;
  for (const [slug, save] of readWaiting()) {
    if (!(await send(slug, save, token))) return;
    // only if nothing newer was saved while this one was on its way
    const waiting = readWaiting();
    if (waiting.get(slug)?.at === save.at) {
      waiting.delete(slug);
      writeWaiting(waiting);
    }
  }
}

/** Keeps a game's save to send, and tries to send it now. */
export function pushSave(slug: string, save: unknown): void {
  if (!isSave(save)) return;
  const waiting = readWaiting();
  waiting.set(slug, save);
  writeWaiting(waiting);
  void flushSaves();
}

/**
 * The save to carry on from, as far as the arcade knows: the one kept with the player's name,
 * or the one still waiting on this device if that is later. Null when there is neither, no name
 * is saved, or the arcade can't be reached.
 */
export async function pullSave(slug: string): Promise<GameSave | null> {
  const waiting = readWaiting().get(slug) ?? null;
  const token = getPlayer()?.token;
  if (token === undefined) return waiting;
  try {
    const response = await fetch(`/api/saves/${slug}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!response.ok) return waiting;
    const { save } = asRecord(await response.json());
    if (!isSave(save)) return waiting;
    return waiting !== null && Date.parse(waiting.at) > Date.parse(save.at) ? waiting : save;
  } catch {
    return waiting;
  }
}
