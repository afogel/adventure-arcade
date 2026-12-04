import type { BoardEntry, SubmitResult } from '../lib/scores';

/** The player saved on this device. There are no accounts: the token is the whole identity. */
export interface StoredPlayer {
  id: string;
  name: string;
  avatar: string;
  token: string;
}

const PLAYER_KEY = 'arcade.player';
const BESTS_KEY = 'arcade.bests';
export const PLAYER_EVENT = 'arcade:player';
export const OPEN_EVENT = 'arcade:open-profile';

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

export async function postScore(slug: string, score: number): Promise<SubmitResult | null> {
  const player = getPlayer();
  if (player === null) return null;
  try {
    const response = await post('/api/scores', { game: slug, score }, player.token);
    if (!response.ok) return null;
    const data: unknown = await response.json();
    const { kind, rank, best, board } = asRecord(data);
    if (
      (kind !== 'play' && kind !== 'first' && kind !== 'best' && kind !== 'crown') ||
      typeof rank !== 'number' ||
      typeof best !== 'number' ||
      !isBoard(board)
    ) {
      return null;
    }
    return { kind, rank, best, board };
  } catch {
    return null;
  }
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

/** Creates the player (first time) or renames them. Returns an error message to show, or null. */
export async function saveProfile(name: string, avatar: string): Promise<string | null> {
  const existing = getPlayer();
  let data: Record<string, unknown>;
  try {
    const response = await post('/api/player', { name, avatar }, existing?.token ?? null);
    const body: unknown = await response.json();
    data = asRecord(body);
    if (!response.ok) {
      return typeof data['error'] === 'string' ? data['error'] : 'Something went wrong.';
    }
  } catch {
    return 'Could not reach the arcade. Try again?';
  }

  const saved = asRecord(data['player']);
  const token = typeof data['token'] === 'string' ? data['token'] : existing?.token;
  if (
    typeof saved['id'] !== 'string' ||
    typeof saved['name'] !== 'string' ||
    typeof saved['avatar'] !== 'string' ||
    token === undefined
  ) {
    return 'Something went wrong.';
  }
  write(PLAYER_KEY, { id: saved['id'], name: saved['name'], avatar: saved['avatar'], token });

  if (existing === null) {
    // First time on the board: bring along the scores already made on this device.
    await Promise.all([...getBests()].map(async ([slug, score]) => postScore(slug, score)));
  }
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
