import type { BoardEntry, SubmitResult } from '../lib/scores';
import { pageLang, shellT } from '../i18n/shell';
import { reportError } from './report';

/** The player saved on this device. There are no accounts: the token is the whole identity. */
export interface StoredPlayer {
  id: string;
  name: string;
  avatar: string;
  token: string;
}

const PLAYER_KEY = 'arcade.player';
const BESTS_KEY = 'arcade.bests';
const QUEUE_KEY = 'arcade.queue';
export const PLAYER_EVENT = 'arcade:player';
export const OPEN_EVENT = 'arcade:open-profile';
/** Fired after queued scores reach the arcade (detail: how many) or the queue changes. */
export const SYNC_EVENT = 'arcade:sync';

/** Narrows anything that came from JSON to a plain record (empty if it isn't an object). */
export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return {};
  return Object.fromEntries(Object.entries(value));
}

function read(key: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return asRecord(parsed);
  } catch {
    return {};
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private mode or full storage: the arcade still works, it just won't remember.
  }
}

export function getPlayer(): StoredPlayer | null {
  const { id, name, avatar, token } = read(PLAYER_KEY);
  if (
    typeof id !== 'string' ||
    typeof name !== 'string' ||
    typeof avatar !== 'string' ||
    typeof token !== 'string'
  ) {
    return null;
  }
  return { id, name, avatar, token };
}

/** Best scores made on this device, kept so they can be posted once a name is saved. */
export function getBests(): Map<string, number> {
  const bests = new Map<string, number>();
  for (const [slug, score] of Object.entries(read(BESTS_KEY))) {
    if (typeof score === 'number') bests.set(slug, score);
  }
  return bests;
}

export function rememberBest(slug: string, score: number): void {
  const bests = getBests();
  if (score > (bests.get(slug) ?? 0)) {
    bests.set(slug, score);
    write(BESTS_KEY, Object.fromEntries(bests));
  }
}

async function post(path: string, body: unknown, token: string | null): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });
}

function isBoard(value: unknown): value is BoardEntry[] {
  return Array.isArray(value);
}

/** A score made while signed in, waiting on this device until it reaches the arcade. */
export interface QueuedScore {
  ref: string;
  slug: string;
  score: number;
  playedAt: string;
  /** Times the arcade had a problem (5xx, a garbled answer) with it. Being offline doesn't count. */
  tries: number;
}

/** After this many problems on the arcade's side, a queued score is given up on (and reported). */
const MAX_TRIES = 5;

export function getQueue(): QueuedScore[] {
  const { items } = read(QUEUE_KEY);
  if (!Array.isArray(items)) return [];
  return items.flatMap((item: unknown) => {
    const { ref, slug, score, playedAt, tries } = asRecord(item);
    return typeof ref === 'string' &&
      typeof slug === 'string' &&
      typeof score === 'number' &&
      typeof playedAt === 'string'
      ? [{ ref, slug, score, playedAt, tries: typeof tries === 'number' ? tries : 0 }]
      : [];
  });
}

function writeQueue(items: readonly QueuedScore[]): void {
  write(QUEUE_KEY, { items });
}

function dropFromQueue(ref: string): void {
  writeQueue(getQueue().filter((item) => item.ref !== ref));
}

/** Keeps a score on the device first, so it survives no signal, a closed tab or a flat battery. */
export function queueScore(slug: string, score: number): QueuedScore {
  const item = {
    ref: crypto.randomUUID(),
    slug,
    score,
    playedAt: new Date().toISOString(),
    tries: 0,
  };
  writeQueue([...getQueue(), item]);
  document.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: 0 }));
  return item;
}

/**
 * `offline`: couldn't reach the arcade, try later. `failed`: reached it, but it had a problem
 * (a 5xx or a garbled answer), try later. `rejected`: the arcade said no for good.
 */
type SendResult = SubmitResult | 'offline' | 'failed' | 'rejected';

async function send(item: QueuedScore, token: string): Promise<SendResult> {
  let response: Response;
  const { ref, slug, score, playedAt } = item;
  try {
    response = await post('/api/scores', { game: slug, ref, score, playedAt }, token);
  } catch {
    return 'offline';
  }
  // 4xx: unknown game, retired game, bad score or a removed player. Retrying won't help.
  // (The arcade logs each of these itself.)
  if (response.status >= 400 && response.status < 500) return 'rejected';
  // The arcade logs its own 5xx too; the device only has to keep the score and try later.
  if (!response.ok) return 'failed';
  try {
    const { kind, rank, best, board } = asRecord(await response.json());
    if (
      (kind !== 'play' && kind !== 'first' && kind !== 'best' && kind !== 'crown') ||
      typeof rank !== 'number' ||
      typeof best !== 'number' ||
      !isBoard(board)
    ) {
      return garbled('score.save', 'unexpected answer');
    }
    return { kind, rank, best, board };
  } catch {
    return garbled('score.save', 'answer was not JSON');
  }
}

/**
 * The arcade answered OK but not in a way this page understands: the server can't see that, so
 * it is reported from here. A sent score is safe to send again (its ref is only counted once).
 */
function garbled(action: string, what: string): 'failed' {
  reportError({ kind: 'action', where: action, message: `Garbled answer: ${what}` });
  return 'failed';
}

let flushing: Promise<Map<string, SendResult>> | null = null;

/**
 * Sends every queued score, oldest first, stopping at the first one that can't get through.
 * Returns what happened to each score that was tried, by its ref.
 */
export async function flushQueue(): Promise<Map<string, SendResult>> {
  flushing ??= (async () => {
    const results = new Map<string, SendResult>();
    const token = getPlayer()?.token;
    if (token === undefined) return results;
    let sent = 0;
    for (const item of getQueue()) {
      const result = await send(item, token);
      results.set(item.ref, result);
      if (result === 'offline') break;
      if (result === 'failed') {
        // The arcade is having trouble: leave the rest for later rather than pile on.
        if (item.tries + 1 >= MAX_TRIES) {
          dropFromQueue(item.ref);
          reportError({
            kind: 'action',
            where: 'score.sync',
            message: `Gave up on a ${item.slug} score after ${String(MAX_TRIES)} tries`,
          });
        } else {
          writeQueue(
            getQueue().map((kept) =>
              kept.ref === item.ref ? { ...kept, tries: kept.tries + 1 } : kept,
            ),
          );
        }
        break;
      }
      dropFromQueue(item.ref);
      if (result !== 'rejected') sent += 1;
    }
    document.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: sent }));
    return results;
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Queues a score and tries to send it straight away. */
export async function postScore(slug: string, score: number): Promise<SendResult> {
  if (getPlayer() === null) return 'rejected';
  const item = queueScore(slug, score);
  const results = await flushQueue();
  // Not tried: an earlier score stopped the queue (offline, or the arcade having trouble), and
  // the same goes for this one.
  return results.get(item.ref) ?? [...results.values()].at(-1) ?? 'offline';
}

export async function fetchBoard(slug: string): Promise<BoardEntry[] | null> {
  try {
    const response = await fetch(`/api/leaderboard/${slug}`);
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const { board } = asRecord(data);
    return isBoard(board) ? board : null;
  } catch {
    return null;
  }
}

/** The page's words for the arcade's messages (the API answers in English). */
function t(english: string): string {
  return shellT(pageLang())(english);
}

/** Creates the player (first time) or renames them. Returns an error message to show, or null. */
export async function saveProfile(name: string, avatar: string): Promise<string | null> {
  const existing = getPlayer();
  let response: Response;
  try {
    response = await post('/api/player', { name, avatar }, existing?.token ?? null);
  } catch {
    return navigator.onLine
      ? t('Could not reach the arcade. Try again?')
      : t("You're offline. Save your name once you're back online; your scores are kept.");
  }
  if (!response.ok) return problem(response);
  const data = await readAnswer(response, 'player.save');
  if (data === null) return t('Something went wrong.');

  const saved = asRecord(data['player']);
  const token = typeof data['token'] === 'string' ? data['token'] : existing?.token;
  if (
    typeof saved['id'] !== 'string' ||
    typeof saved['name'] !== 'string' ||
    typeof saved['avatar'] !== 'string' ||
    token === undefined
  ) {
    garbled('player.save', 'no player in it');
    return t('Something went wrong.');
  }
  write(PLAYER_KEY, { id: saved['id'], name: saved['name'], avatar: saved['avatar'], token });

  if (existing === null) {
    // First time on the board: bring along the scores already made on this device.
    for (const [slug, score] of getBests()) queueScore(slug, score);
    await flushQueue();
  }
  document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
  return null;
}

function savePlayerLocally(player: Record<string, unknown>, token: string): StoredPlayer | null {
  const { id, name, avatar } = player;
  if (typeof id !== 'string' || typeof name !== 'string' || typeof avatar !== 'string') return null;
  const stored = { id, name, avatar, token };
  write(PLAYER_KEY, stored);
  return stored;
}

/**
 * Checks this device's player with the arcade: picks up a new name if they were merged into
 * another player elsewhere, and forgets a player that was removed, so the badge asks again
 * instead of quietly losing every score. Offline, nothing changes.
 */
export async function refreshPlayer(): Promise<void> {
  const existing = getPlayer();
  if (existing === null) return;
  let response: Response;
  try {
    response = await fetch('/api/player', {
      headers: { authorization: `Bearer ${existing.token}` },
    });
  } catch {
    return;
  }
  if (response.status === 401) {
    try {
      localStorage.removeItem(PLAYER_KEY);
    } catch {
      /* storage is off: nothing was kept anyway */
    }
    document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
    return;
  }
  if (!response.ok) return;
  try {
    const player = asRecord(asRecord(await response.json())['player']);
    if (
      player['id'] !== existing.id ||
      player['name'] !== existing.name ||
      player['avatar'] !== existing.avatar
    ) {
      if (savePlayerLocally(player, existing.token) !== null) {
        document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
      }
    }
  } catch {
    /* a garbled answer: try again next visit */
  }
}

/** The arcade's error message, in the page's words, or a fallback for a lost connection. */
async function problem(response: Response | null): Promise<string> {
  if (response === null) {
    return navigator.onLine
      ? t('Could not reach the arcade. Try again?')
      : t("You're offline. Try again once you're back online.");
  }
  try {
    const { error } = asRecord(await response.json());
    return t(typeof error === 'string' ? error : 'Something went wrong.');
  } catch {
    return t('Something went wrong.');
  }
}

/** A successful answer's JSON, or null (reported) when it isn't JSON at all. */
async function readAnswer(
  response: Response,
  action: string,
): Promise<Record<string, unknown> | null> {
  try {
    return asRecord(await response.json());
  } catch {
    garbled(action, 'answer was not JSON');
    return null;
  }
}

async function tryPost(
  path: string,
  body: unknown,
  token: string | null,
): Promise<Response | null> {
  try {
    return await post(path, body, token);
  } catch {
    return null;
  }
}

/** A code to type on another device. */
export async function makeLinkCode(): Promise<{ code: string; expiresAt: string } | string> {
  const token = getPlayer()?.token;
  if (token === undefined) return t('Save your name first.');
  const response = await tryPost('/api/link', {}, token);
  if (response?.ok !== true) return problem(response);
  const data = await readAnswer(response, 'link.make');
  if (data === null) return t('Something went wrong.');
  const { code, expiresAt } = data;
  if (typeof code === 'string' && typeof expiresAt === 'string') return { code, expiresAt };
  garbled('link.make', 'no code in it');
  return t('Something went wrong.');
}

export interface LinkTarget {
  name: string;
  avatar: string;
  /** Already this device's player: nothing to merge. */
  same: boolean;
}

/** Whose code it is, before using it. Returns an error message to show if it didn't work. */
export async function checkLinkCode(code: string): Promise<LinkTarget | string> {
  const response = await tryPost('/api/link/check', { code }, null);
  if (response?.ok !== true) return problem(response);
  const data = await readAnswer(response, 'link.check');
  if (data === null) return t('Something went wrong.');
  const { id, name, avatar } = asRecord(data['player']);
  if (typeof id !== 'string' || typeof name !== 'string' || typeof avatar !== 'string') {
    garbled('link.check', 'no player in it');
    return t('Something went wrong.');
  }
  return { name, avatar, same: getPlayer()?.id === id };
}

/**
 * Uses a code: this device plays as that player from now on. Whatever this device had (a
 * different name, or scores made before any name was saved) goes along. Returns an error, or null.
 */
export async function useLinkCode(code: string): Promise<string | null> {
  const existing = getPlayer();
  const response = await tryPost('/api/link/claim', { code }, existing?.token ?? null);
  if (response?.ok !== true) return problem(response);
  const data = await readAnswer(response, 'link.join');
  if (data === null) return t('Something went wrong.');
  const token = data['token'];
  if (typeof token !== 'string' || savePlayerLocally(asRecord(data['player']), token) === null) {
    garbled('link.join', 'no player in it');
    return t('Something went wrong.');
  }
  if (existing === null) {
    // Scores made here before any name was saved: bring them along, as a first save would.
    for (const [slug, score] of getBests()) queueScore(slug, score);
  }
  await flushQueue();
  document.dispatchEvent(new CustomEvent(PLAYER_EVENT));
  return null;
}

export function openProfile(): void {
  document.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

/** Marks the rows that belong to the player on this device. */
export function highlightMe(root: Document | HTMLElement = document): void {
  const me = getPlayer()?.id;
  for (const row of root.querySelectorAll<HTMLElement>('[data-player]')) {
    row.classList.toggle('me', row.dataset['player'] === me);
  }
}

export function renderBoard(list: HTMLOListElement, board: readonly BoardEntry[]): void {
  const rows = board.map((entry, index) => {
    const row = document.createElement('li');
    row.dataset['player'] = entry.playerId;
    const cells: [string, string][] = [
      ['rank', index === 0 ? '👑' : `#${String(index + 1)}`],
      ['avatar', entry.avatar],
      ['name', entry.name],
      ['score', entry.score.toLocaleString('en-US')],
    ];
    for (const [className, text] of cells) {
      const cell = document.createElement('span');
      cell.className = className;
      cell.textContent = text;
      row.appendChild(cell);
    }
    return row;
  });
  list.replaceChildren(...rows);
  list.hidden = rows.length === 0;
  highlightMe(list);
}
