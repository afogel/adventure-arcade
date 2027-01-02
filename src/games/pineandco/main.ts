/**
 * Pine & Co: Seoul Rush — Spatial Head-to-Head Bartender Tournament Game.
 *
 * Key mechanics:
 *   - 7 in-game hours (7:00 PM -> 2:00 AM, real Pine & Co opening hours) until reconciliation.
 *   - Reservations last ~1 in-game hour (+/- 10 min); guests leave when their time expires.
 *   - Move your bartender avatar around the mirrored ㅍ-shaped bar floor (WASD/Arrows or click).
 *   - Balance Drinks (Rotovap Lab), Food (Kitchen Pass), Games (Gacha/QR wall), and Chatting.
 *   - Bigger spenders (`$` / `$$` / `$$$`) yield bigger Profit (₩) & Tournament Points.
 *   - Take Geonbae shots with guests to convince them to play games, while managing your Buzz meter
 *     (visit Water station to sober up before getting wobbly!).
 *   - Update the middle 6x22 split-flap board in honor of a guest ONLY on request, ONCE per hour.
 *   - Live 1v1 uses `engine/h2h.ts` (Cloudflare SQLite Durable Object + WebRTC DataChannel).
 *   - Bot mode uses `bot-ai.ts` (utility heuristic AI evaluating buzz, spend tier, urgency, board).
 */
import { leaveGame, reportPlaying, reportScore } from '../engine/arcade';
import { cutscene, type CutscenePage } from '../engine/cutscene';
import {
  HeadToHeadClient,
  createSeededRng,
  type H2HGameEvent,
  type H2HLobbyEntry,
  type H2HRoom,
} from '../engine/h2h';
import { ASSETS } from './assets.js';
import { botSpeedMultiplier, chooseBotAction, type BotDifficulty } from './bot-ai';

type CarryItem = 'drink' | 'food' | 'game' | null;

interface DrinkItem {
  id: string;
  name: string;
  kr: string;
  priceKrw: number;
  igChance: number;
}

interface FoodItem {
  id: string;
  name: string;
  priceKrw: number;
}

interface PatronDef {
  id: string;
  name: string;
  sprite: string;
  spendTier: 1 | 2 | 3;
}

interface Seat {
  isVip: boolean;
  vipRound: number; // 1..3 for Ariel & Arielle's multi-need 1.5-hour stay
  needsBriefing: boolean;
  lampRed: boolean;
  patron: PatronDef;
  partyMembers: PatronDef[]; // 2 or 3 guests occupying 2 or 3 bar stools
  seatIndices: number[]; // indices into BAR_STOOLS (12 total real bar stools!)
  phase: 'entering' | 'seated' | 'leaving';
  entryT: number; // 0..1 progress from checkered vestibule to stools
  sipTimer: number; // >0 plays drinking Flow sprite
  drink: DrinkItem | null;
  food: FoodItem | null;
  wantsGame: boolean;
  gameConvinced: boolean;
  wantsBoardHonor: boolean;
  reservationSec: number; // ~1 in-game hour (+/- variance), 1.5 hrs for Ariel & Arielle
  maxReservationSec: number;
  servedCount: number;
  totalNeeds: number;
  satisfiedFlash: number; // >0 flashes emerald satisfaction border
  satisfiedDone: boolean; // all items for this group fulfilled
}

// 7 in-game hours (7:00 PM -> 2:00 AM). Each in-game hour = 24 real seconds (~168s total shift).
const TOTAL_GAME_HOURS = 7;
const REAL_SECS_PER_GAME_HOUR = 24;
const TOTAL_SHIFT_REAL_SECS = TOTAL_GAME_HOURS * REAL_SECS_PER_GAME_HOUR;
const VIP_STAY_HOURS = 1.5;
const VIP_MAX_ROUNDS = 3;
// Slows patron departure countdown (~38-54s regular, ~66s VIP) so players can juggle demands cleanly.
const PATRON_PATIENCE_MULT = 1.85;

const DEFAULT_DRINK: DrinkItem = {
  id: 'nuruk',
  name: 'Nuruk',
  kr: '누룩',
  priceKrw: 26_000,
  igChance: 0.9,
};

const DRINKS: DrinkItem[] = [
  DEFAULT_DRINK,
  { id: 'any-love-corn', name: 'Any Love Corn', kr: '옥수수', priceKrw: 26_000, igChance: 0.85 },
  { id: 'kimchi', name: 'Kimchi Cocktail', kr: '김치', priceKrw: 26_000, igChance: 0.7 },
  { id: 'soboro', name: 'Soboro', kr: '소보로', priceKrw: 25_000, igChance: 0.5 },
  { id: 'bada', name: 'Bada', kr: '바다', priceKrw: 26_000, igChance: 0.75 },
  { id: 'hop-tini', name: 'Hop-Tini', kr: '홉티니', priceKrw: 26_000, igChance: 0.45 },
  { id: 'omija', name: 'Omija Royal', kr: '오미자', priceKrw: 120_000, igChance: 1.0 },
];

const FOOD_MENU: FoodItem[] = [
  { id: 'snacks', name: 'Corn & Purple Chips', priceKrw: 12_000 },
  { id: 'ramen', name: 'Late-Night Ramen', priceKrw: 20_000 },
  { id: 'skewers', name: 'Sake Skewers', priceKrw: 25_000 },
  { id: 'mushrooms', name: 'Charred Mushroom Skewers', priceKrw: 28_000 },
];

const DEFAULT_PATRON: PatronDef = {
  id: 'seoyun',
  name: 'Seo-yun',
  sprite: ASSETS.patronSeoyun,
  spendTier: 2,
};

const PATRONS: PatronDef[] = [
  DEFAULT_PATRON,
  { id: 'junho', name: 'Jun-ho', sprite: ASSETS.patronJunho, spendTier: 2 },
  { id: 'leo', name: 'Leo', sprite: ASSETS.patronLeo, spendTier: 1 },
  { id: 'taeyang', name: 'Tae-yang', sprite: ASSETS.patronTaeyang, spendTier: 3 },
];

// Checkered vestibule doorway at bottom-right of Pine & Co map
const ENTRANCE_POS = { x: 90, y: 89 };

// All 12 real bar stools around the matte-charcoal ㅍ counter
const BAR_STOOLS: readonly { x: number; y: number }[] = [
  // Left wing (3 stools: 0, 1, 2)
  { x: 26, y: 61 },
  { x: 26, y: 69 },
  { x: 26, y: 77 },
  // Front bottom counter (6 stools: 3, 4, 5, 6, 7, 8)
  { x: 35, y: 86 },
  { x: 41, y: 86 },
  { x: 47, y: 86 },
  { x: 53, y: 86 },
  { x: 59, y: 86 },
  { x: 65, y: 86 },
  // Right wing (3 stools: 9, 10, 11)
  { x: 74, y: 61 },
  { x: 74, y: 69 },
  { x: 74, y: 77 },
];

// Zone centers for up to 3 active parties (each occupying 2 or 3 adjacent stools; max 12 patrons!)
const PARTY_ZONES: readonly number[][] = [
  [0, 1, 2], // Left wing (group of 2–3)
  [4, 5, 6], // Front center (Ariel & Arielle VIP pair sits on 4 & 5!)
  [9, 10, 11], // Right wing (group of 2–3)
];

const SEAT_POS: readonly { x: number; y: number }[] = [
  { x: 26, y: 69 },
  { x: 50, y: 84 },
  { x: 74, y: 69 },
];

const RAINBOW = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];

const BRIEFINGS = [
  {
    q: '“Just made it down the candlelit stairs with our bags — where do they go?”',
    ok: 'Tuck them in the coat room & take the front seats.',
    bad: 'Leave them in the narrow doorway.',
    tip: 'Big blue suitcase, duffle & backpacks go in the coat room so the aisle stays clear.',
  },
  {
    q: '“First night in Seoul. What’s Geonbae (건배)?”',
    ok: '“Cheers!” — clink glasses and take a shot.',
    bad: '“Check, please.”',
    tip: 'A shot hits the Golden Buzz zone (45–79%) for extra charisma — just stay under 85%.',
  },
  {
    q: '“Can you put HAPPY HONEYMOON ARIELS on the split-flap board?”',
    ok: 'Yes — once per hour, on guest request.',
    bad: 'No, the board never moves.',
    tip: 'Honor one sign request each in-game hour for high IG & compliment points.',
  },
];

const DEFAULT_BRIEFING = {
  q: '“Just made it down the candlelit stairs with our bags — where do they go?”',
  ok: 'Tuck them in the coat room & take the front seats.',
  bad: 'Leave them in the narrow doorway.',
  tip: 'Big blue suitcase, duffle & backpacks go in the coat room so the aisle stays clear.',
};

const BOT_NAMES: Record<BotDifficulty, string> = {
  easy: 'Rookie Min',
  normal: 'Bartender Patt',
  pro: 'Master Joe',
};

const POINTS_PER_1K_KRW = 10;
const POINTS_PER_IG = 160;
const POINTS_PER_COMP = 120;

function byId(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

function byInput(id: string): HTMLInputElement {
  return byId(id) as HTMLInputElement;
}

function byButton(id: string): HTMLButtonElement {
  return byId(id) as HTMLButtonElement;
}

function byImage(id: string): HTMLImageElement {
  return byId(id) as HTMLImageElement;
}

function formatKrw(amount: number): string {
  return `₩${amount.toLocaleString('en-US')}`;
}

function formatClock(elapsedRealSecs: number): { label: string; hourIndex: number } {
  const totalMinutes = Math.min(
    TOTAL_GAME_HOURS * 60,
    Math.floor((elapsedRealSecs / REAL_SECS_PER_GAME_HOUR) * 60),
  );
  const hourOffset = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const hour24 = (19 + hourOffset) % 24;
  const ampm = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return {
    label: `${String(hour12)}:${String(Math.floor(mins / 5) * 5).padStart(2, '0')} ${ampm}`,
    hourIndex: hourOffset,
  };
}

class SplitFlapBoard {
  private readonly cols = 22;
  private readonly rows = 6;
  private readonly tiles: HTMLDivElement[] = [];
  private timers: number[] = [];

  constructor(container: HTMLElement) {
    container.innerHTML = '';
    for (let r = 0; r < this.rows; r += 1) {
      for (let c = 0; c < this.cols; c += 1) {
        const tile = document.createElement('div');
        tile.className = 'flap-tile';
        const isBorder = r === 0 || r === this.rows - 1 || c === 0 || c === this.cols - 1;
        if (isBorder) {
          tile.style.background = RAINBOW[(r * 5 + c) % RAINBOW.length] ?? '#f59e0b';
        }
        container.appendChild(tile);
        this.tiles.push(tile);
      }
    }
  }

  private centerRow(text: string): string {
    const clean = text
      .toUpperCase()
      .replace(/[^A-Z0-9&!+:' -]/g, '')
      .slice(0, 20);
    const pad = Math.max(0, Math.floor((20 - clean.length) / 2));
    return (' '.repeat(pad) + clean).padEnd(20, ' ');
  }

  setMessage(l1: string, l2: string, l3: string, animate = true): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    const lines = [this.centerRow(l1), this.centerRow(l2), this.centerRow(l3)];
    [2, 3, 4].forEach((r, idx) => {
      const target = lines[idx] ?? ' '.repeat(20);
      for (let c = 1; c <= 20; c += 1) {
        const tile = this.tiles[r * this.cols + c];
        if (!tile) continue;
        const ch = target[c - 1] ?? ' ';
        if (!animate || tile.textContent === ch) {
          tile.textContent = ch;
          continue;
        }
        const tid = window.setTimeout(
          () => {
            tile.classList.remove('flipping');
            void tile.getBoundingClientRect();
            tile.classList.add('flipping');
            tile.textContent = ch;
          },
          (idx * 6 + c) * 20,
        );
        this.timers.push(tid);
      }
    });
  }
}

// Init art assets from Google Flow + transparent pixel-art sprites
const bgLayer = byId('bg-layer');
bgLayer.style.backgroundImage = `url('${ASSETS.barBg}')`;
byId('bar-floor').style.backgroundImage = `url('${ASSETS.barBg}')`;
byImage('modal-vip-img').src = ASSETS.vipPair;
byImage('sprite-me').src = ASSETS.bartenderMe;
byImage('sprite-rival').src = ASSETS.bartenderRival;

const board = new SplitFlapBoard(byId('flap-grid'));
board.setMessage('WELCOME TO PINE&CO', '7PM - 2AM SHIFT', 'GANGNAM SEOUL', false);

const state = {
  mode: 'bot' as 'bot' | 'pvp',
  botTier: 'normal' as BotDifficulty,
  playerName: 'Bartender',
  rivalName: BOT_NAMES.normal,
  running: false,
  pausedModal: false,
  rng: createSeededRng(1001),

  // 7 in-game hour clock
  elapsedSec: 0,
  currentHour: 0,
  boardUpdatedInHour: -1,

  // Player state & avatar position
  x: 38,
  y: 44,
  targetX: 38,
  targetY: 44,
  carrying: null as CarryItem,
  buzz: 0, // 0..100 drink meter
  profitKrw: 0,
  igPosts: 0,
  compliments: 0,
  streak: 0,
  bestStreak: 0,

  // Rival bot state (smooth walking toward target!)
  rivalX: 66,
  rivalY: 42,
  rivalTargetX: 66,
  rivalTargetY: 42,
  rivalBuzz: 0,
  rivalBoardHour: -1,
  rivalScore: 0,
  rivalLastSeatIdx: null as number | null,
  rivalTask: null as {
    action: 'water' | 'board' | 'drink' | 'food' | 'game' | 'shot';
    seatIdx: number | null;
    phase: 'walk_station' | 'craft' | 'walk_seat';
    craftSec: number;
    craftMax: number;
    label: string;
  } | null,
  botCooldown: 1.4,

  // Active player task & selected party for crisp per-patron CTAs
  selectedSeatIdx: null as number | null,
  activeTask: null as {
    kind: 'drink' | 'food' | 'game' | 'shot' | 'chat';
    seatIdx: number;
    phase: 'walk_station' | 'craft' | 'walk_seat';
    craftSec: number;
    craftMax: number;
    label: string;
  } | null,
  lastDustMs: 0,
  coachStep: 0, // 0=tap guest, 1=pick order, 2=watching auto-serve, 3=graduated
  nextGoAction: null as (() => void) | null,

  seats: [null, null, null] as (Seat | null)[],
  vipSpawned: false,
  vipMultiplier: 1,
  vipServedCount: 0,
  achievements: new Set<string>(),
  keys: new Set<string>(),
  selfReady: false,

  rafId: 0,
  lastFrameMs: 0,
  syncId: 0,
};

function computeScore(): number {
  return (
    Math.floor(state.profitKrw / 1000) * POINTS_PER_1K_KRW +
    state.igPosts * POINTS_PER_IG +
    state.compliments * POINTS_PER_COMP
  );
}

function showScreen(name: 'home' | 'lobby' | 'game' | 'results'): void {
  for (const s of ['home', 'lobby', 'game', 'results'] as const) {
    byId(`screen-${s}`).classList.toggle('active', s === name);
  }
  bgLayer.style.backgroundImage =
    name === 'lobby' ? `url('${ASSETS.waitingBg}')` : `url('${ASSETS.barBg}')`;
}

function toast(text: string): void {
  const wrap = byId('toast-wrap');
  wrap.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  wrap.appendChild(el);
  window.setTimeout(() => {
    if (el.parentElement === wrap) el.remove();
  }, 1500);
}

function unlockAchievement(id: string, l1: string, l2: string, l3: string): void {
  if (state.achievements.has(id)) return;
  state.achievements.add(id);
  board.setMessage(l1, l2, l3, true);
  toast(`🏆 ${l2}`);
}

const h2h = new HeadToHeadClient({
  game: 'pineandco',
  handlers: {
    onQuotaAlert: (quota) => {
      const el = byId('lobby-err');
      el.hidden = false;
      el.textContent = quota.message;
      toast(quota.message);
    },
    onLobby: (rooms: H2HLobbyEntry[]) => {
      const box = byId('open-rooms');
      if (rooms.length === 0) {
        box.textContent = 'No open rooms yet — create one!';
        return;
      }
      box.innerHTML = '';
      for (const r of rooms) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn';
        btn.style.width = '100%';
        btn.style.marginBottom = '6px';
        btn.textContent = `${r.code} · ${r.hostName} (${String(r.playerCount)}/2)`;
        btn.addEventListener('click', () => {
          h2h.joinRoom(r.code, getName());
        });
        box.appendChild(btn);
      }
    },
    onRoom: (room: H2HRoom) => {
      renderRoom(room);
    },
    onError: (err: string) => {
      const el = byId('lobby-err');
      el.hidden = false;
      el.textContent = err;
    },
    onRtcState: (s) => {
      byId('rtc-note').textContent =
        s === 'connected'
          ? 'WebRTC P2P direct link: CONNECTED'
          : s === 'connecting'
            ? 'Negotiating WebRTC link...'
            : s === 'fallback'
              ? 'Live Durable Object relay active'
              : 'WebRTC link: waiting for second bartender';
    },
    onMatchStart: (msg) => {
      state.mode = 'pvp';
      state.rng = createSeededRng(msg.seed);
      const other = msg.room.players.find((p) => p.id !== h2h.selfId);
      state.rivalName = other?.name ?? 'Rival';
      startMatch();
    },
    onGameEvent: (evt: H2HGameEvent) => {
      if (typeof evt.score === 'number') state.rivalScore = evt.score;
      if (evt.kind === 'shot') toast(`🥂 ${state.rivalName}: GEONBAE!`);
      updateHud();
    },
    onRoomLeft: () => {
      byId('lobby-join').hidden = false;
      byId('lobby-room').hidden = true;
    },
  },
});

function getName(): string {
  return byInput('player-name').value.trim().slice(0, 18) || 'Bartender';
}

function renderRoom(room: H2HRoom): void {
  byId('lobby-join').hidden = true;
  byId('lobby-room').hidden = false;
  byId('room-code').textContent = room.code;
  [0, 1].forEach((idx) => {
    const p = room.players[idx];
    const slot = byId(`slot-${String(idx)}`);
    slot.classList.toggle('ready', Boolean(p?.ready));
    byId(`slot-${String(idx)}-name`).textContent = p ? p.name : 'Waiting...';
    byId(`slot-${String(idx)}-st`).textContent = p
      ? p.ready
        ? 'READY'
        : 'Apron on'
      : 'Share code';
    if (p?.id === h2h.selfId) state.selfReady = p.ready;
  });
  const readyBtn = byButton('btn-ready');
  readyBtn.disabled = room.players.length < 2;
  readyBtn.textContent = state.selfReady ? 'Cancel Ready' : 'Ready to Pour';
}

function spawnPatron(idx: number, instant = false): void {
  const zone = PARTY_ZONES[idx] ?? [0, 1];
  const groupSize = state.rng() < 0.55 ? 2 : 3;
  const seatIndices = zone.slice(0, groupSize);
  const partyMembers: PatronDef[] = [];
  for (let i = 0; i < groupSize; i += 1) {
    const picked = PATRONS[Math.floor(state.rng() * PATRONS.length)] ?? DEFAULT_PATRON;
    partyMembers.push(picked);
  }
  const lead = partyMembers[0] ?? DEFAULT_PATRON;
  const drink =
    lead.spendTier === 3 && state.rng() < 0.45
      ? (DRINKS[6] ?? DEFAULT_DRINK)
      : (DRINKS[Math.floor(state.rng() * DRINKS.length)] ?? DEFAULT_DRINK);
  const food =
    state.rng() < 0.65 ? (FOOD_MENU[Math.floor(state.rng() * FOOD_MENU.length)] ?? null) : null;
  const wantsGame = state.rng() < 0.6;
  const wantsBoardHonor = lead.spendTier >= 2 && state.rng() < 0.45;
  // Reservation lasts ~1 in-game hour (+/- ~15%)
  const maxRes = REAL_SECS_PER_GAME_HOUR * (0.85 + state.rng() * 0.35);

  state.seats[idx] = {
    isVip: false,
    vipRound: 0,
    needsBriefing: false,
    lampRed: state.rng() < 0.55,
    patron: {
      ...lead,
      name: `${lead.name} (${String(groupSize)})`,
    },
    partyMembers,
    seatIndices,
    phase: instant ? 'seated' : 'entering',
    entryT: instant ? 1 : 0,
    sipTimer: 0,
    drink,
    food,
    wantsGame,
    gameConvinced: state.rng() < 0.3,
    wantsBoardHonor,
    reservationSec: maxRes,
    maxReservationSec: maxRes,
    servedCount: 0,
    totalNeeds: 1 + (food ? 1 : 0) + (wantsGame ? 1 : 0),
    satisfiedFlash: 0,
    satisfiedDone: false,
  };
}

function boostVipMultiplier(reason: string): number {
  state.vipServedCount += 1;
  state.vipMultiplier = Math.min(
    2,
    Number((1 + Math.min(4, state.vipServedCount) * 0.25).toFixed(2)),
  );
  toast(`✈️ VIP ${reason}! ×${String(state.vipMultiplier)} multiplier!`);
  return state.vipMultiplier;
}

function queueNextVipRound(seat: Seat): boolean {
  if (seat.vipRound >= VIP_MAX_ROUNDS || seat.reservationSec < 4) return false;
  seat.vipRound += 1;
  seat.lampRed = true;
  if (seat.vipRound === 2) {
    seat.drink = DRINKS[1] ?? DEFAULT_DRINK; // Any Love Corn
    seat.food = FOOD_MENU[1] ?? null; // Late-Night Ramen
    seat.wantsGame = true;
    seat.gameConvinced = false;
    seat.servedCount = 0;
    seat.totalNeeds = 3;
    byId('ticker').textContent =
      '✈️ Ariel & Arielle flipped their lamp RED — Round 2: Corn cocktail, ramen & another game!';
  } else {
    seat.drink = DRINKS[6] ?? DEFAULT_DRINK; // Omija Royal signature bottle
    seat.food = FOOD_MENU[3] ?? null; // Charred Mushroom Skewers
    seat.wantsGame = false;
    seat.wantsBoardHonor = true;
    seat.servedCount = 0;
    seat.totalNeeds = 2;
    byId('ticker').textContent = 'VIP Final Round: Omija Royal & Mushroom Skewers before checkout.';
  }
  return true;
}

function spawnVip(): void {
  state.vipSpawned = true;
  const idx = 1; // Center counter zone (2 adjacent stools: 4 & 5!)
  const maxRes = REAL_SECS_PER_GAME_HOUR * VIP_STAY_HOURS * PATRON_PATIENCE_MULT;
  state.seats[idx] = {
    isVip: true,
    vipRound: 1,
    needsBriefing: true,
    lampRed: true,
    patron: { id: 'ariels', name: 'Ariel & Arielle', sprite: ASSETS.patronArielle, spendTier: 3 },
    partyMembers: [
      { id: 'arielle', name: 'Arielle', sprite: ASSETS.patronArielle, spendTier: 3 },
      { id: 'ariel', name: 'Ariel', sprite: ASSETS.patronAriel, spendTier: 3 },
    ],
    seatIndices: [4, 5],
    phase: 'entering',
    entryT: 0,
    sipTimer: 0,
    drink: DEFAULT_DRINK,
    food: FOOD_MENU[2] ?? null,
    wantsGame: true,
    gameConvinced: false,
    wantsBoardHonor: true,
    reservationSec: maxRes,
    maxReservationSec: maxRes,
    servedCount: 0,
    totalNeeds: 3,
    satisfiedFlash: 0,
    satisfiedDone: false,
  };
  byId('ticker').textContent =
    '✈️ Ariel & Arielle (1.5 hr VIP stay) rolled in with suitcases! Serve them for a ×1.25–2× multiplier!';
  toast('✈️ Ariel & Arielle Arrived! (1.5 hr VIP)');
  renderSeats();
}

function setCarry(item: CarryItem): void {
  state.carrying = item;
  const badge = byId('carry-badge');
  const dropBtn = byButton('btn-drop');
  const meImg = byImage('sprite-me');
  if (item === null) {
    badge.hidden = true;
    dropBtn.hidden = true;
    meImg.src = ASSETS.bartenderMe;
  } else {
    badge.hidden = false;
    dropBtn.hidden = false;
    badge.textContent = item === 'drink' ? '🍸 DRINK' : item === 'food' ? '🍢 FOOD' : '🎰 GACHA/QR';
    meImg.src =
      item === 'drink'
        ? ASSETS.bartenderGarnish
        : item === 'food'
          ? ASSETS.bartenderTray
          : ASSETS.bartenderMe;
  }
  byId('st-drink').classList.toggle('active-carry', item === 'drink');
  byId('st-food').classList.toggle('active-carry', item === 'food');
  byId('st-gacha').classList.toggle('active-carry', item === 'game');
}

function walkTo(x: number, y: number): void {
  state.targetX = Math.max(8, Math.min(90, x));
  state.targetY = Math.max(22, Math.min(58, y));
}

function spawnDust(x: number, y: number): void {
  const layer = document.getElementById('fx-layer');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = 'dust-puff';
  el.style.left = `${String(x)}%`;
  el.style.top = `${String(y)}%`;
  layer.appendChild(el);
  window.setTimeout(() => {
    el.remove();
  }, 430);
}

function updateCraftBar(visible: boolean, label = '', pct = 0): void {
  const wrap = byId('craft-wrap');
  wrap.hidden = !visible;
  if (!visible) return;
  byId('craft-lbl').textContent = label;
  byId('craft-fill').style.width = `${String(Math.max(0, Math.min(100, pct)))}%`;
}

let igSnapTimer = 0;
let igSnapCycle = 0;
let igLastFlashMs = 0;
const igReel: { src: string; caption: string }[] = [];

function showIgSnapshot(patronId: string, caption: string, variantIdx?: number): void {
  const snaps = ASSETS.igSnaps as Record<string, readonly string[]>;
  const list = snaps[patronId] ?? snaps.ariels ?? [];
  if (list.length === 0) return;
  const pick =
    variantIdx !== undefined
      ? Math.abs(variantIdx) % list.length
      : (igSnapCycle += 1) % list.length;
  const src = list[pick];
  if (src === undefined || src === '') return;

  // Always save your own IG post into the post-match Polaroid gallery reel!
  if (igReel.length < 18) igReel.push({ src, caption });

  const now = performance.now();
  const isPvp = state.mode === 'pvp';
  // Throttle live H2H corner stickers so back-to-back IG shots don't strobe mid-race
  if (isPvp && now - igLastFlashMs < 3500) return;
  igLastFlashMs = now;

  const box = byId('ig-snap');
  box.classList.toggle('h2h-mini', isPvp);
  byImage('ig-snap-img').src = src;
  byId('ig-snap-cap').textContent = caption;
  // Restart keyframe animation cleanly
  box.hidden = true;
  box.getBoundingClientRect();
  box.hidden = false;
  window.clearTimeout(igSnapTimer);
  igSnapTimer = window.setTimeout(
    () => {
      box.hidden = true;
    },
    isPvp ? 880 : 1280,
  );
}

function getStreakMult(): number {
  if (state.streak >= 7) return 2;
  if (state.streak >= 5) return 1.5;
  if (state.streak >= 3) return 1.25;
  return 1;
}

function getHourSpecial(hourIdx: number): { id: 'ig' | 'vip' | 'lastcall' | null; label: string } {
  if (hourIdx === 2) return { id: 'ig', label: '9PM IG RUSH' };
  if (hourIdx === 4) return { id: 'vip', label: '11PM HIGH ROLLERS' };
  if (hourIdx === 6) return { id: 'lastcall', label: '1AM LAST CALL' };
  return { id: null, label: '' };
}

function completePartyDelivery(
  kind: 'drink' | 'food' | 'game' | 'shot' | 'chat',
  idx: number,
): void {
  const seat = state.seats[idx];
  if (!seat || seat.phase === 'leaving') return;
  if (state.coachStep < 3) state.coachStep = 3;
  const pos = SEAT_POS[idx] ?? { x: 50, y: 74 };
  const spendMult = 1 + (seat.patron.spendTier - 1) * 0.25;
  const inGoldenBuzz = state.buzz >= 45 && state.buzz < 80;
  const tipsyBonus = inGoldenBuzz ? 1 : 0;
  const special = getHourSpecial(state.currentHour);

  // Instant speed-of-service tier
  const ratio = seat.maxReservationSec > 0 ? seat.reservationSec / seat.maxReservationSec : 0;
  const speedBase = ratio >= 0.65 ? 1.3 : ratio >= 0.35 ? 1.1 : 1.0;
  const speedMult = special.id === 'lastcall' && ratio >= 0.5 ? speedBase * 1.25 : speedBase;
  const speedTag = ratio >= 0.65 ? 'FAST ' : '';

  if (kind === 'drink' || kind === 'food' || kind === 'game') {
    state.streak += 1;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
  }
  const streakMult = getStreakMult();
  const streakTag = streakMult > 1 ? ` ×${String(streakMult)}` : '';

  if (seat.lampRed) {
    seat.lampRed = false;
    state.compliments += 1;
    spawnFloatFx(pos.x, pos.y - 12, 'LAMP +1 COMP');
  }

  if (kind === 'drink' && seat.drink) {
    const drinkName = seat.drink.name;
    const vipMult = seat.isVip ? boostVipMultiplier('Drink') : 1;
    const hourMult = special.id === 'vip' && seat.isVip ? 1.3 : 1;
    const rev = Math.round(
      seat.drink.priceKrw * spendMult * vipMult * speedMult * streakMult * hourMult,
    );
    state.profitKrw += rev;
    const igBonusChance = seat.drink.igChance + (inGoldenBuzz ? 0.15 : 0);
    if (state.rng() < igBonusChance) {
      state.igPosts += special.id === 'ig' ? 2 : 1;
      showIgSnapshot(seat.patron.id, `📸 ${drinkName}`, 0);
    }
    seat.drink = null;
    seat.sipTimer = 2.4;
    seat.servedCount = Math.min(seat.totalNeeds, seat.servedCount + 1);
    seat.satisfiedFlash = 1.6;
    setCarry(null);
    spawnFloatFx(
      pos.x,
      pos.y - 16,
      `${speedTag}+${formatKrw(rev)}${streakTag} (${String(seat.servedCount)}/${String(seat.totalNeeds)})`,
    );
  } else if (kind === 'food' && seat.food) {
    const vipMult = seat.isVip ? boostVipMultiplier('Food') : 1;
    const hourMult = special.id === 'vip' ? 1.3 : 1;
    const rev = Math.round(
      seat.food.priceKrw * spendMult * vipMult * speedMult * streakMult * hourMult,
    );
    state.profitKrw += rev;
    state.compliments += 1 + tipsyBonus;
    seat.food = null;
    seat.servedCount = Math.min(seat.totalNeeds, seat.servedCount + 1);
    seat.satisfiedFlash = 1.6;
    setCarry(null);
    spawnFloatFx(
      pos.x,
      pos.y - 16,
      `${speedTag}+${formatKrw(rev)}${streakTag} (${String(seat.servedCount)}/${String(seat.totalNeeds)})`,
    );
  } else if (kind === 'game' && seat.wantsGame && seat.gameConvinced) {
    const vipMult = seat.isVip ? boostVipMultiplier('Game') : 1;
    state.igPosts += seat.isVip ? Math.ceil(vipMult) : 1;
    showIgSnapshot(seat.patron.id, '📸 GAME TIME!', 2);
    state.compliments += 1 + tipsyBonus + (ratio >= 0.65 ? 1 : 0);
    seat.wantsGame = false;
    seat.servedCount = Math.min(seat.totalNeeds, seat.servedCount + 1);
    seat.satisfiedFlash = 1.6;
    setCarry(null);
    spawnFloatFx(
      pos.x,
      pos.y - 16,
      `${speedTag}+IG +COMP${streakTag} (${String(seat.servedCount)}/${String(seat.totalNeeds)})`,
    );
  } else if (kind === 'shot') {
    if (state.buzz >= 90) {
      toast('Too buzzed! Tap 💧 WATER first!');
      return;
    }
    state.buzz = Math.min(100, state.buzz + 26);
    state.compliments += 1;
    if (seat.isVip) {
      boostVipMultiplier('Geonbae');
      state.igPosts += 1;
      showIgSnapshot(seat.patron.id, '📸 GEONBAE!', 2);
    }
    if (seat.wantsGame) {
      seat.gameConvinced = true;
      seat.satisfiedFlash = 1.2;
      spawnFloatFx(pos.x, pos.y - 16, '🥂 GAME UNLOCKED!');
    } else {
      spawnFloatFx(pos.x, pos.y - 16, '🥂 GEONBAE +1💬');
    }
    const meImg = byImage('sprite-me');
    meImg.src = ASSETS.bartenderToast;
    window.setTimeout(() => {
      if (!state.activeTask) meImg.src = ASSETS.bartenderMe;
    }, 850);
  } else if (kind === 'chat') {
    state.compliments += 1 + tipsyBonus;
    seat.satisfiedFlash = 1.0;
    spawnFloatFx(pos.x, pos.y - 16, '💬 +1 COMP');
  }

  const allServed = !seat.drink && !seat.food && !seat.wantsGame;
  if (allServed && seat.isVip) {
    if (queueNextVipRound(seat)) {
      toast(`✈️ Ariel & Arielle Round ${String(seat.vipRound)}/${String(VIP_MAX_ROUNDS)}!`);
    } else {
      state.igPosts += 2;
      state.compliments += 2;
      seat.satisfiedDone = true;
      seat.satisfiedFlash = 2.0;
      unlockAchievement(
        'vip-done',
        'HONEYMOON VIP',
        'ARIELS HAPPY!',
        `X${String(state.vipMultiplier)} BONUS!`,
      );
      seat.phase = 'leaving';
    }
  } else if (allServed && !seat.satisfiedDone) {
    seat.satisfiedDone = true;
    seat.satisfiedFlash = 2.4;
    state.compliments += ratio >= 0.65 ? 2 : 1;
    seat.reservationSec = Math.min(seat.reservationSec, 4.2);
    spawnFloatFx(
      pos.x,
      pos.y - 24,
      ratio >= 0.65 ? '🎉 SATISFIED FAST! +2💬' : '✅ SATISFIED! +1💬',
    );
    toast(`✅ ${seat.patron.name} satisfied! Clearing seats for next group.`);
  }

  if (state.mode === 'pvp') h2h.sendGameEvent({ kind: 'sync', score: computeScore() });
  renderPatronCta();
  updateHud();
  renderSeats();
}

function startPartyTask(kind: 'drink' | 'food' | 'game' | 'shot' | 'chat', seatIdx: number): void {
  const seat = state.seats[seatIdx];
  if (!seat || seat.phase === 'leaving') return;
  state.selectedSeatIdx = seatIdx;

  if (kind === 'shot' || kind === 'chat') {
    const pos = SEAT_POS[seatIdx] ?? { x: 50, y: 74 };
    state.activeTask = {
      kind,
      seatIdx,
      phase: 'walk_seat',
      craftSec: 0,
      craftMax: 0.5,
      label: kind === 'shot' ? 'TOAST!' : 'CHAT!',
    };
    walkTo(pos.x, 54);
    renderPatronCta();
    return;
  }

  const station =
    kind === 'drink'
      ? { x: 38, y: 32, lbl: 'MIXING...' }
      : kind === 'food'
        ? { x: 63, y: 32, lbl: 'PLATING...' }
        : { x: 20, y: 72, lbl: 'GRABBING...' };

  // Skip station walk if already carrying that item!
  if (state.carrying === kind) {
    const pos = SEAT_POS[seatIdx] ?? { x: 50, y: 74 };
    state.activeTask = {
      kind,
      seatIdx,
      phase: 'walk_seat',
      craftSec: 0,
      craftMax: 0.6,
      label: station.lbl,
    };
    walkTo(pos.x, 54);
  } else {
    state.activeTask = {
      kind,
      seatIdx,
      phase: 'walk_station',
      craftSec: 0,
      craftMax: 0.6,
      label: station.lbl,
    };
    walkTo(station.x, station.y);
  }
  renderPatronCta();
}

function renderPatronCta(): void {
  const box = byId('patron-cta');
  const nextBar = byId('next-action-bar');
  const idx = state.selectedSeatIdx;
  const seat = idx !== null ? (state.seats[idx] ?? null) : null;
  if (!seat || idx === null || seat.phase === 'leaving') {
    box.hidden = true;
    nextBar.hidden = false;
    return;
  }

  if (state.coachStep === 0) state.coachStep = 1;
  box.innerHTML = '';
  box.hidden = false;
  nextBar.hidden = true;

  const ratio = seat.maxReservationSec > 0 ? seat.reservationSec / seat.maxReservationSec : 0;
  const secsLeft = Math.max(0, Math.ceil(seat.reservationSec));
  const speedHint = ratio >= 0.65 ? ' · ⚡ +30%' : ratio >= 0.35 ? ' · +10%' : ' · HURRY!';
  const title = document.createElement('span');
  title.className = 'cta-title';
  title.textContent = seat.satisfiedDone
    ? `${seat.patron.name}: ✓ SATISFIED!`
    : `${seat.patron.name}: ${String(seat.servedCount)}/${String(seat.totalNeeds)} · ${String(secsLeft)}s${speedHint}`;
  box.appendChild(title);

  const addBtn = (label: string, amber: boolean, onClick: () => void): void => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = amber ? 'btn btn-amber' : 'btn';
    b.textContent = label;
    b.addEventListener('click', onClick);
    box.appendChild(b);
  };

  if (seat.needsBriefing) {
    addBtn('🧳 Seat & Brief VIPs', true, () => {
      openVipModal(idx);
    });
    return;
  }

  if (seat.drink) {
    addBtn(`🍸 Make ${seat.drink.name} (${formatKrw(seat.drink.priceKrw)})`, true, () => {
      startPartyTask('drink', idx);
    });
  }
  if (seat.food) {
    addBtn(`🍢 Get ${seat.food.name}`, !seat.drink, () => {
      startPartyTask('food', idx);
    });
  }
  if (seat.wantsGame) {
    if (!seat.gameConvinced) {
      addBtn('🥂 Shot (Unlock 📱)', true, () => {
        startPartyTask('shot', idx);
      });
    } else {
      addBtn('📱 Start Game (+📸)', true, () => {
        startPartyTask('game', idx);
      });
    }
  }
  if (seat.wantsBoardHonor && state.boardUpdatedInHour !== state.currentHour) {
    addBtn('📋 Update Sign (+2📸)', true, () => {
      tryHonorBoard();
    });
  }
  addBtn('💬 Chat (+1)', false, () => {
    startPartyTask('chat', idx);
  });
}

function tryInteractSeat(idx: number): void {
  const seat = state.seats[idx];
  if (!seat || seat.phase === 'leaving') return;
  state.selectedSeatIdx = idx;

  if (seat.isVip && seat.needsBriefing) {
    const pos = SEAT_POS[idx] ?? { x: 50, y: 74 };
    walkTo(pos.x, 54);
    openVipModal(idx);
    return;
  }

  // If carrying something this party needs, walk straight over & auto-deliver on arrival!
  if (state.carrying === 'drink' && seat.drink) {
    startPartyTask('drink', idx);
    return;
  }
  if (state.carrying === 'food' && seat.food) {
    startPartyTask('food', idx);
    return;
  }
  if (state.carrying === 'game' && seat.wantsGame && seat.gameConvinced) {
    startPartyTask('game', idx);
    return;
  }

  // Otherwise show the crystal-clear one-tap CTA drawer for this patron!
  renderPatronCta();
  updateHud();
  renderSeats();
}

function tryHonorBoard(): void {
  if (state.boardUpdatedInHour === state.currentHour) {
    toast('Sign already updated this hour! Wait for next hour.');
    return;
  }
  const reqSeat = state.seats.find((s) => s !== null && s.wantsBoardHonor && !s.needsBriefing);
  if (!reqSeat) {
    toast('No guest is currently requesting a sign update!');
    return;
  }
  reqSeat.wantsBoardHonor = false;
  state.boardUpdatedInHour = state.currentHour;
  if (reqSeat.isVip) {
    const vipMult = boostVipMultiplier('Sign');
    state.igPosts += Math.ceil(2 * vipMult);
    state.compliments += Math.ceil(2 * vipMult);
    board.setMessage('WELCOME TO PINE&CO', 'HAPPY HONEYMOON', 'ARIELS', true);
  } else {
    state.igPosts += 2;
    state.compliments += 2;
    board.setMessage('CHEERS TO', reqSeat.patron.name, 'GANGNAM NIGHTS', true);
    toast('📋 Split-flap board updated! +2📸 +2💬');
  }
  updateHud();
  renderSeats();
}

function takeShotWithGuest(): void {
  if (!state.running || state.pausedModal) return;
  if (state.buzz >= 90) {
    toast('Too buzzed! Walk to 💧 WATER to sober up first!');
    return;
  }
  // Find nearest guest
  let nearestIdx = 0;
  let bestDist = Infinity;
  SEAT_POS.forEach((p, idx) => {
    const d = Math.hypot(state.x - p.x, state.y - p.y);
    if (d < bestDist && state.seats[idx]) {
      bestDist = d;
      nearestIdx = idx;
    }
  });
  const seat = state.seats[nearestIdx];
  if (!seat) return;

  state.buzz = Math.min(100, state.buzz + 26);
  state.compliments += 1;
  if (seat.isVip) {
    boostVipMultiplier('Geonbae');
    state.igPosts += 1;
  }
  if (seat.wantsGame) {
    seat.gameConvinced = true;
    toast(`🥂 Geonbae! ${seat.patron.name} is DOWN to play games!`);
  } else if (!seat.isVip) {
    toast(`🥂 Geonbae! +1💬 (Buzz ${String(Math.round(state.buzz))}%)`);
  }

  const meImg = byImage('sprite-me');
  meImg.src = ASSETS.bartenderToast;
  window.setTimeout(() => {
    meImg.src =
      state.carrying === 'drink'
        ? ASSETS.bartenderGarnish
        : state.carrying === 'food'
          ? ASSETS.bartenderTray
          : ASSETS.bartenderMe;
  }, 900);

  if (state.mode === 'pvp') h2h.sendGameEvent({ kind: 'shot', score: computeScore() });
  updateHud();
  renderSeats();
}

function spawnFloatFx(x: number, y: number, text: string): void {
  const layer = document.getElementById('fx-layer');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = 'float-fx';
  el.style.left = `${String(x)}%`;
  el.style.top = `${String(y)}%`;
  el.textContent = text;
  layer.appendChild(el);
  window.setTimeout(() => {
    el.remove();
  }, 1150);
}

function updateGuidance(): void {
  const stDrink = byId('st-drink');
  const stFood = byId('st-food');
  const stGacha = byId('st-gacha');
  const stWater = byId('st-water');
  const flap = byId('flap-wrap');
  const shotBtn = byId('btn-shot');
  const coachPill = byId('coach-pill');
  const nextBtn = byId('btn-next-go');
  const ticker = byId('ticker');

  const allStations = [stDrink, stFood, stGacha, stWater];
  for (const el of [...allStations, flap, shotBtn]) {
    el.classList.remove('next-step');
  }
  for (const el of allStations) {
    el.classList.toggle('quiet', state.coachStep < 3);
  }

  state.nextGoAction = null;
  nextBtn.hidden = true;

  const indexedSeats = state.seats
    .map((s, idx) => (s && s.phase !== 'leaving' ? { s, idx } : null))
    .filter((x): x is { s: Seat; idx: number } => x !== null)
    .sort((a, b) => a.s.reservationSec - b.s.reservationSec);

  // 3-step first-play coach teaches the entire loop by doing (zero walls of text!)
  if (state.coachStep < 3) {
    coachPill.hidden = false;
    coachPill.textContent = `${String(state.coachStep + 1)}/3`;
    if (state.coachStep === 0) {
      const target = indexedSeats[0];
      ticker.textContent = 'Tap a guest pill to see their order!';
      if (target) {
        nextBtn.hidden = false;
        nextBtn.textContent = `TAP ${target.s.patron.name.split(' ')[0] ?? 'GUEST'} →`;
        state.nextGoAction = () => {
          tryInteractSeat(target.idx);
        };
      }
      return;
    }
    if (state.coachStep === 1) {
      ticker.textContent = 'Pick an order button below!';
      return;
    }
    ticker.textContent = 'Auto-serving! Faster = +30% bonus';
    return;
  }

  coachPill.hidden = true;
  const needsSign =
    state.boardUpdatedInHour !== state.currentHour
      ? indexedSeats.find((x) => x.s.wantsBoardHonor && !x.s.needsBriefing)
      : undefined;
  const vipBrief = indexedSeats.find((x) => x.s.needsBriefing);
  const carryMatch =
    state.carrying !== null
      ? indexedSeats.find(
          (x) =>
            (state.carrying === 'drink' && x.s.drink !== null) ||
            (state.carrying === 'food' && x.s.food !== null) ||
            (state.carrying === 'game' && x.s.wantsGame && x.s.gameConvinced),
        )
      : undefined;
  const urgentDrink = indexedSeats.find((x) => x.s.drink !== null);
  const urgentFood = indexedSeats.find((x) => x.s.food !== null);
  const urgentShot = indexedSeats.find((x) => x.s.wantsGame && !x.s.gameConvinced);
  const urgentGame = indexedSeats.find((x) => x.s.wantsGame && x.s.gameConvinced);

  if (state.buzz >= 85) {
    stWater.classList.add('next-step');
    stWater.classList.remove('quiet');
    ticker.textContent = 'Too buzzed! Sober up first.';
    nextBtn.hidden = false;
    nextBtn.textContent = '💧 WATER';
    state.nextGoAction = () => {
      stWater.click();
    };
  } else if (carryMatch) {
    const icon = state.carrying === 'drink' ? '🍸' : state.carrying === 'food' ? '🍢' : '📱';
    ticker.textContent = `Deliver ${icon} to ${carryMatch.s.patron.name}`;
    nextBtn.hidden = false;
    nextBtn.textContent = `SERVE ${icon} →`;
    state.nextGoAction = () => {
      tryInteractSeat(carryMatch.idx);
    };
  } else if (vipBrief) {
    ticker.textContent = 'Ariel & Arielle arrived (VIP ×2)!';
    nextBtn.hidden = false;
    nextBtn.textContent = '🧳 SEAT VIP';
    state.nextGoAction = () => {
      openVipModal(vipBrief.idx);
    };
  } else if (needsSign) {
    flap.classList.add('next-step');
    ticker.textContent = `${needsSign.s.patron.name} wants the sign (+2📸)`;
    nextBtn.hidden = false;
    nextBtn.textContent = '📋 SIGN';
    state.nextGoAction = () => {
      tryHonorBoard();
    };
  } else if (urgentDrink) {
    stDrink.classList.add('next-step');
    stDrink.classList.remove('quiet');
    ticker.textContent = `Next: ${urgentDrink.s.drink?.name ?? 'Drink'} for ${urgentDrink.s.patron.name}`;
    nextBtn.hidden = false;
    nextBtn.textContent = '🍸 SERVE →';
    state.nextGoAction = () => {
      startPartyTask('drink', urgentDrink.idx);
    };
  } else if (urgentFood) {
    stFood.classList.add('next-step');
    stFood.classList.remove('quiet');
    ticker.textContent = `Next: ${urgentFood.s.food?.name ?? 'Food'} for ${urgentFood.s.patron.name}`;
    nextBtn.hidden = false;
    nextBtn.textContent = '🍢 SERVE →';
    state.nextGoAction = () => {
      startPartyTask('food', urgentFood.idx);
    };
  } else if (urgentGame) {
    stGacha.classList.add('next-step');
    stGacha.classList.remove('quiet');
    ticker.textContent = `Next: Game for ${urgentGame.s.patron.name} (+📸)`;
    nextBtn.hidden = false;
    nextBtn.textContent = '📱 PLAY →';
    state.nextGoAction = () => {
      startPartyTask('game', urgentGame.idx);
    };
  } else if (urgentShot) {
    shotBtn.classList.add('next-step');
    ticker.textContent = `Next: Shot unlocks game for ${urgentShot.s.patron.name}`;
    nextBtn.hidden = false;
    nextBtn.textContent = '🥂 SHOT →';
    state.nextGoAction = () => {
      startPartyTask('shot', urgentShot.idx);
    };
  } else {
    ticker.textContent = 'All guests happy — waiting for next group!';
  }
}

function patronActionSprite(seat: Seat, member: PatronDef, memberIdx: number): string {
  if (seat.isVip) return member.sprite; // Always preserve Ariel & Arielle's likeness!
  if (seat.phase === 'entering' || seat.phase === 'leaving') return ASSETS.patronWalk;
  if (memberIdx === 0) {
    if (seat.sipTimer > 0) return ASSETS.patronDrink;
    if (seat.lampRed) return ASSETS.patronFlipLamp;
    if (seat.wantsGame && seat.gameConvinced) return ASSETS.patronPhoneGame;
  }
  return member.sprite;
}

function syncWalkingGuests(nowMs: number): void {
  const stride = Math.floor(nowMs / 170) % 2 === 0;
  const nodes = document.querySelectorAll<HTMLDivElement>('#seat-layer .stool-guest');
  for (const wrap of nodes) {
    const idx = Number(wrap.dataset.seat);
    const mIdx = Number(wrap.dataset.member);
    const seat = state.seats[idx];
    if (!seat || seat.phase === 'seated') continue;
    const pos = SEAT_POS[idx] ?? { x: 50, y: 74 };
    const stoolIdx = seat.seatIndices[mIdx] ?? 0;
    const stool = BAR_STOOLS[stoolIdx] ?? pos;
    const t = Math.max(0, Math.min(1, seat.entryT));
    const drawX = ENTRANCE_POS.x + (stool.x - ENTRANCE_POS.x) * t;
    const drawY = ENTRANCE_POS.y + (stool.y - ENTRANCE_POS.y) * t;
    wrap.style.left = `${String(drawX)}%`;
    wrap.style.top = `${String(drawY)}%`;
    if (!seat.isVip) {
      const img = wrap.querySelector('img');
      if (img) {
        const desired = stride ? ASSETS.patronWalk : ASSETS.patronWalk2;
        if (img.src !== desired) img.src = desired;
        img.style.transform = seat.phase === 'entering' ? 'scaleX(-1)' : 'scaleX(1)';
      }
    }
  }
}

function renderSeats(): void {
  const layer = byId('seat-layer');
  layer.innerHTML = '';
  state.seats.forEach((seat, idx) => {
    if (!seat) return;
    const pos = SEAT_POS[idx] ?? { x: 50, y: 74 };

    // 1. Render each individual guest sprite on their own real BAR_STOOLS position (up to 12 seated!)
    seat.partyMembers.forEach((member, mIdx) => {
      const stoolIdx = seat.seatIndices[mIdx] ?? 0;
      const stool = BAR_STOOLS[stoolIdx] ?? pos;
      const t = Math.max(0, Math.min(1, seat.entryT));
      const drawX =
        seat.phase === 'seated' ? stool.x : ENTRANCE_POS.x + (stool.x - ENTRANCE_POS.x) * t;
      const drawY =
        seat.phase === 'seated' ? stool.y : ENTRANCE_POS.y + (stool.y - ENTRANCE_POS.y) * t;

      const wrap = document.createElement('div');
      wrap.dataset.seat = String(idx);
      wrap.dataset.member = String(mIdx);
      wrap.className =
        'stool-guest' +
        (seat.phase !== 'seated' ? ' walking' : '') +
        (seat.sipTimer > 0 ? ' sipping' : '') +
        (seat.isVip ? ' vip' : '');
      wrap.style.left = `${String(drawX)}%`;
      wrap.style.top = `${String(drawY)}%`;

      const img = document.createElement('img');
      img.src = patronActionSprite(seat, member, mIdx);
      img.alt = member.name;
      if (seat.phase === 'entering' && drawX > stool.x) img.style.transform = 'scaleX(-1)';
      if (seat.phase === 'leaving' && drawX < ENTRANCE_POS.x) img.style.transform = 'scaleX(1)';
      wrap.appendChild(img);
      wrap.addEventListener('click', (e) => {
        e.stopPropagation();
        tryInteractSeat(idx);
      });
      layer.appendChild(wrap);
    });

    // 2. Render ONE compact party tag per group (keeps 12-seat bar clean with zero pill overlap!)
    if (seat.phase === 'leaving') return;
    const isNextTarget =
      seat.needsBriefing ||
      (state.carrying === 'drink' && seat.drink !== null) ||
      (state.carrying === 'food' && seat.food !== null) ||
      (state.carrying === 'game' && seat.wantsGame && seat.gameConvinced);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'seat-node party-tag' +
      (seat.isVip ? ' vip' : '') +
      (seat.lampRed ? ' alert' : '') +
      (state.selectedSeatIdx === idx ? ' selected' : '') +
      (seat.satisfiedFlash > 0 || seat.satisfiedDone ? ' satisfied' : '') +
      (isNextTarget ? ' next-step' : '');
    btn.style.left = `${String(pos.x)}%`;
    btn.style.top = `${String(pos.y - 11)}%`;

    const pct = Math.max(0, Math.min(100, (seat.reservationSec / seat.maxReservationSec) * 100));
    const patClass = pct >= 60 ? '' : pct >= 30 ? ' mid' : ' low';
    const dot = seat.lampRed ? '<span class="table-lamp red"></span>' : '';

    let actionLabel = '🍸 MIX';
    if (seat.needsBriefing) actionLabel = '🧳 VIP';
    else if (seat.satisfiedDone) actionLabel = '✓ DONE';
    else if (seat.wantsBoardHonor && state.boardUpdatedInHour !== state.currentHour) {
      actionLabel = '📋 SIGN';
    } else if (seat.drink) actionLabel = '🍸 MIX';
    else if (seat.food) actionLabel = '🍢 FOOD';
    else if (seat.wantsGame && !seat.gameConvinced) actionLabel = '🥂 SHOT';
    else if (seat.wantsGame) actionLabel = '📱 GAME';

    const countLabel = seat.satisfiedDone
      ? '✓'
      : `${String(seat.servedCount)}/${String(seat.totalNeeds)}`;

    btn.innerHTML = `
      <div class="party-pill">
        <div class="party-pill-top">
          <span class="p-act">${dot}${actionLabel}</span>
          <span class="p-cnt">${countLabel}</span>
        </div>
        <div class="party-pill-bar"><div class="party-pill-fill${patClass}" style="width:${String(pct)}%"></div></div>
      </div>
    `;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      tryInteractSeat(idx);
    });
    layer.appendChild(btn);
  });
}

function openVipModal(idx: number): void {
  state.pausedModal = true;
  const q = BRIEFINGS[Math.floor(state.rng() * BRIEFINGS.length)] ?? DEFAULT_BRIEFING;
  byId('vip-q').textContent = q.q;
  byId('vip-tip').hidden = true;
  const opts = byId('vip-opts');
  opts.innerHTML = '';

  for (const ch of [
    { label: q.ok, good: true },
    { label: q.bad, good: false },
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.style.textAlign = 'left';
    b.textContent = ch.label;
    b.addEventListener('click', () => {
      if (ch.good) {
        state.compliments += 2;
        state.igPosts += 1;
        showIgSnapshot('ariels', '📸 FRESH FROM ICN!', 1);
        unlockAchievement('korea-guide', 'KOREA GUIDE', 'ARIELS SEATED!', '+1 IG +2 COMP');
        spawnFloatFx(50, 74, '+1📸 +2💬');
      }
      byId('vip-tip').textContent = q.tip;
      byId('vip-tip').hidden = false;
      opts.innerHTML = '';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn btn-amber';
      go.textContent = 'Start Serving Ariel & Arielle →';
      go.addEventListener('click', () => {
        byId('vip-modal').hidden = true;
        state.pausedModal = false;
        const s = state.seats[idx];
        if (s) s.needsBriefing = false;
        updateHud();
        renderSeats();
      });
      opts.appendChild(go);
    });
    opts.appendChild(b);
  }
  byId('vip-modal').hidden = false;
}

function updateHud(): void {
  const myScore = computeScore();
  const rivalScore = state.rivalScore;
  byId('hud-me-score').textContent = `${String(myScore)} pts`;
  byId('hud-rival-score').textContent = `${String(rivalScore)} pts`;
  byId('rew-profit').textContent = formatKrw(state.profitKrw);
  byId('rew-ig').textContent = String(state.igPosts);
  byId('rew-comp').textContent = String(state.compliments);
  byId('rew-buzz').textContent = `${String(Math.round(state.buzz))}%`;

  const total = Math.max(1, myScore + rivalScore);
  const myPct =
    myScore === 0 && rivalScore === 0 ? 50 : Math.max(8, Math.min(92, (myScore / total) * 100));
  byId('h2h-bar-me').style.width = `${String(myPct)}%`;
  byId('h2h-bar-rival').style.width = `${String(100 - myPct)}%`;

  const deltaEl = byId('hud-delta');
  const diff = myScore - rivalScore;
  if (diff > 0) {
    deltaEl.textContent = `+${String(diff)} LEAD`;
    deltaEl.className = 'hud-delta lead';
  } else if (diff < 0) {
    deltaEl.textContent = `${String(diff)} TRAIL`;
    deltaEl.className = 'hud-delta behind';
  } else {
    deltaEl.textContent = 'TIED';
    deltaEl.className = 'hud-delta tied';
  }

  const buzzPill = byId('buzz-pill');
  buzzPill.classList.toggle('sweet', state.buzz >= 45 && state.buzz < 80);
  buzzPill.classList.toggle('warn', state.buzz >= 80 && state.buzz < 85);
  buzzPill.classList.toggle('danger', state.buzz >= 85);
  byId('avatar-me').classList.toggle('wobble', state.buzz >= 85);

  const streakMult = getStreakMult();
  const streakPill = byId('streak-pill');
  streakPill.hidden = state.streak < 2;
  if (state.streak >= 2) {
    byId('rew-streak').textContent = `×${String(streakMult)}`;
    streakPill.classList.toggle('sweet', streakMult >= 1.25);
  }

  const clock = formatClock(state.elapsedSec);
  byId('hud-timer').textContent = clock.label;
  const cd = byId('board-cd');
  if (state.boardUpdatedInHour === state.currentHour) {
    cd.textContent = 'SIGN: USED';
    cd.style.color = 'var(--amber)';
  } else {
    cd.textContent = 'SIGN: READY';
    cd.style.color = 'var(--green)';
  }

  updateGuidance();
}

function rivalSeatNeedStillOpen(
  action: 'water' | 'board' | 'drink' | 'food' | 'game' | 'shot',
  seatIdx: number | null,
): boolean {
  if (action === 'water') return true;
  if (seatIdx === null) return false;
  const seat = state.seats[seatIdx];
  if (seat?.phase !== 'seated' || seat.needsBriefing) return false;
  if (action === 'drink') return seat.drink !== null;
  if (action === 'food') return seat.food !== null;
  if (action === 'game') return seat.wantsGame && seat.gameConvinced;
  if (action === 'shot') return seat.wantsGame && !seat.gameConvinced;
  return seat.wantsBoardHonor && state.rivalBoardHour !== state.currentHour;
}

function completeRivalDelivery(
  action: 'water' | 'board' | 'drink' | 'food' | 'game' | 'shot',
  seatIdx: number | null,
): void {
  const mult = botSpeedMultiplier(state.botTier);
  if (action === 'water') {
    state.rivalBuzz = Math.max(0, state.rivalBuzz - 45);
    spawnFloatFx(state.rivalX, state.rivalY - 8, 'RIVAL 💧');
    return;
  }

  if (seatIdx === null) return;
  const seat = state.seats[seatIdx];
  if (seat?.phase !== 'seated' || seat.needsBriefing) return;
  const pos = SEAT_POS[seatIdx] ?? { x: 50, y: 74 };
  const sRatio = seat.maxReservationSec > 0 ? seat.reservationSec / seat.maxReservationSec : 0.5;
  const sSpend = 1 + (seat.patron.spendTier - 1) * 0.25;
  const sVip = seat.isVip ? 1.35 : 1;
  const sFast = sRatio >= 0.65 ? 1.25 : sRatio >= 0.35 ? 1.1 : 1;

  if (seat.lampRed) seat.lampRed = false;

  if (action === 'board' && seat.wantsBoardHonor && state.rivalBoardHour !== state.currentHour) {
    state.rivalBoardHour = state.currentHour;
    seat.wantsBoardHonor = false;
    state.rivalScore += Math.round(340 * sVip * mult);
    spawnFloatFx(pos.x, pos.y - 16, 'RIVAL 📋!');
  } else if (action === 'shot' && seat.wantsGame && !seat.gameConvinced) {
    state.rivalBuzz = Math.min(100, state.rivalBuzz + 24);
    seat.gameConvinced = true;
    seat.satisfiedFlash = 1.0;
    state.rivalScore += Math.round(140 * sVip * mult);
    spawnFloatFx(pos.x, pos.y - 16, 'RIVAL 🥂!');
  } else if (action === 'game' && seat.wantsGame && seat.gameConvinced) {
    seat.wantsGame = false;
    seat.servedCount = Math.min(seat.totalNeeds, seat.servedCount + 1);
    seat.satisfiedFlash = 1.2;
    state.rivalScore += Math.round(250 * sSpend * sVip * sFast * mult);
    spawnFloatFx(
      pos.x,
      pos.y - 16,
      `RIVAL 📱 (${String(seat.servedCount)}/${String(seat.totalNeeds)})`,
    );
  } else if (action === 'drink' && seat.drink) {
    const pricePts = Math.round((seat.drink.priceKrw / 1000) * 9);
    seat.drink = null;
    seat.sipTimer = 2.0;
    seat.servedCount = Math.min(seat.totalNeeds, seat.servedCount + 1);
    seat.satisfiedFlash = 1.2;
    state.rivalScore += Math.min(480, Math.round(pricePts * sSpend * sVip * sFast * mult));
    spawnFloatFx(
      pos.x,
      pos.y - 16,
      `RIVAL 🍸 (${String(seat.servedCount)}/${String(seat.totalNeeds)})`,
    );
  } else if (action === 'food' && seat.food) {
    const pricePts = Math.round((seat.food.priceKrw / 1000) * 8 + 70);
    seat.food = null;
    seat.servedCount = Math.min(seat.totalNeeds, seat.servedCount + 1);
    seat.satisfiedFlash = 1.2;
    state.rivalScore += Math.min(360, Math.round(pricePts * sSpend * sVip * sFast * mult));
    spawnFloatFx(
      pos.x,
      pos.y - 16,
      `RIVAL 🍢 (${String(seat.servedCount)}/${String(seat.totalNeeds)})`,
    );
  }

  const allServed = !seat.drink && !seat.food && !seat.wantsGame;
  if (allServed && seat.isVip) {
    if (queueNextVipRound(seat)) {
      toast(`✈️ Rival finished Round ${String(seat.vipRound - 1)} for Ariel & Arielle!`);
    } else {
      seat.satisfiedDone = true;
      seat.phase = 'leaving';
    }
  } else if (allServed && !seat.satisfiedDone) {
    seat.satisfiedDone = true;
    seat.satisfiedFlash = 1.8;
    seat.reservationSec = Math.min(seat.reservationSec, 4.2);
  }

  if (state.selectedSeatIdx === seatIdx) renderPatronCta();
  renderSeats();
}

function tickBotAi(dt: number): void {
  const intentEl = byId('rival-intent');
  const task = state.rivalTask;

  // Advance active rival task: walk_station -> craft -> walk_seat -> serve patron!
  if (task) {
    if (!rivalSeatNeedStillOpen(task.action, task.seatIdx)) {
      state.rivalTask = null;
      state.botCooldown = 0.25;
      intentEl.hidden = true;
      return;
    }

    const d = Math.hypot(state.rivalTargetX - state.rivalX, state.rivalTargetY - state.rivalY);
    if (task.phase === 'walk_station') {
      intentEl.hidden = false;
      intentEl.textContent = task.label;
      if (d < 1.8) {
        task.phase = 'craft';
        task.craftSec = 0;
      }
      return;
    }

    if (task.phase === 'craft') {
      intentEl.hidden = false;
      intentEl.textContent = task.label;
      task.craftSec += dt;
      if (task.craftSec >= task.craftMax) {
        if (task.action === 'water' || task.action === 'board') {
          completeRivalDelivery(task.action, task.seatIdx);
          state.rivalTask = null;
          state.botCooldown = 0.85 / botSpeedMultiplier(state.botTier);
          intentEl.hidden = true;
        } else if (task.seatIdx !== null) {
          task.phase = 'walk_seat';
          const pos = SEAT_POS[task.seatIdx] ?? { x: 50, y: 74 };
          state.rivalTargetX = Math.max(8, Math.min(90, pos.x));
          state.rivalTargetY = 54;
          intentEl.textContent = '→ SERVE';
        }
      }
      return;
    }

    // phase === 'walk_seat'
    intentEl.hidden = false;
    intentEl.textContent = task.action === 'shot' ? 'SHOT!' : '→ SERVE';
    if (d < 1.8) {
      const { action, seatIdx } = task;
      state.rivalTask = null;
      state.botCooldown = 0.7 / botSpeedMultiplier(state.botTier);
      intentEl.hidden = true;
      completeRivalDelivery(action, seatIdx);
    }
    return;
  }

  state.botCooldown -= dt;
  if (state.botCooldown > 0) return;

  const decision = chooseBotAction({
    difficulty: state.botTier,
    buzz: state.rivalBuzz,
    boardUpdatedThisHour: state.rivalBoardHour === state.currentHour,
    rivalX: state.rivalX,
    rivalY: state.rivalY,
    lastSeatIdx: state.rivalLastSeatIdx,
    seats: state.seats
      .map((s, idx) =>
        s?.phase === 'seated'
          ? {
              idx,
              isVip: s.isVip,
              needsBriefing: s.needsBriefing,
              spendTier: s.patron.spendTier,
              remainingRatio: s.reservationSec / s.maxReservationSec,
              needsDrink: s.drink !== null,
              needsFood: s.food !== null,
              needsGame: s.wantsGame,
              wantsBoardHonor: s.wantsBoardHonor,
              gameConvinced: s.gameConvinced,
              drinkPriceKrw: s.drink?.priceKrw ?? 26_000,
              foodPriceKrw: s.food?.priceKrw ?? 20_000,
              x: (SEAT_POS[idx] ?? { x: 50 }).x,
              y: 54,
            }
          : null,
      )
      .filter((x): x is NonNullable<typeof x> => x !== null),
  });

  if (decision.action === 'idle') {
    intentEl.hidden = true;
    state.botCooldown = 0.4;
    return;
  }

  const mult = botSpeedMultiplier(state.botTier);
  state.rivalLastSeatIdx = decision.seatIdx;
  state.rivalTargetX = Math.max(8, Math.min(90, decision.targetX));
  state.rivalTargetY = Math.max(22, Math.min(58, decision.targetY));
  intentEl.hidden = false;
  intentEl.textContent = decision.intentLabel;

  state.rivalTask = {
    action: decision.action,
    seatIdx: decision.seatIdx,
    phase: decision.action === 'shot' ? 'walk_seat' : 'walk_station',
    craftSec: 0,
    craftMax: (decision.action === 'water' ? 0.55 : 0.75) / mult,
    label: decision.intentLabel,
  };
}

function gameFrame(nowMs: number): void {
  if (!state.running) return;
  const dt = Math.min(0.1, Math.max(0, (nowMs - state.lastFrameMs) / 1000));
  state.lastFrameMs = nowMs;

  if (!state.pausedModal) {
    state.elapsedSec += dt;
    const clock = formatClock(state.elapsedSec);
    if (clock.hourIndex > state.currentHour) {
      state.currentHour = clock.hourIndex;
      const sp = getHourSpecial(clock.hourIndex);
      if (sp.id !== null) {
        toast(`${sp.label} — sign update unlocked.`);
        board.setMessage('PINE & CO SPECIAL', sp.label, 'GANGNAM SEOUL', true);
      } else {
        toast(`${clock.label} — new hour. Sign update unlocked.`);
      }
    }
    if (!state.vipSpawned && state.elapsedSec >= 18) spawnVip();

    // Passive gentle sobering over time
    state.buzz = Math.max(0, state.buzz - dt * 1.4);

    // Move player avatar (WASD / Arrows override target & cancel auto-task)
    let dx = 0;
    let dy = 0;
    if (state.keys.has('ArrowLeft') || state.keys.has('KeyA')) dx -= 1;
    if (state.keys.has('ArrowRight') || state.keys.has('KeyD')) dx += 1;
    if (state.keys.has('ArrowUp') || state.keys.has('KeyW')) dy -= 1;
    if (state.keys.has('ArrowDown') || state.keys.has('KeyS')) dy += 1;

    const speed = state.buzz >= 85 ? 16 : state.buzz >= 60 ? 28 : 38;
    let isWalking = false;
    let moveDx = 0;
    if (dx !== 0 || dy !== 0) {
      if (state.activeTask) {
        state.activeTask = null;
        updateCraftBar(false);
      }
      moveDx = dx;
      isWalking = true;
      state.x = Math.max(8, Math.min(90, state.x + dx * speed * dt));
      state.y = Math.max(22, Math.min(58, state.y + dy * speed * dt));
      state.targetX = state.x;
      state.targetY = state.y;
    } else if (state.activeTask?.phase !== 'craft') {
      const tx = state.targetX - state.x;
      const ty = state.targetY - state.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 0.6) {
        moveDx = tx;
        isWalking = true;
        const step = Math.min(dist, speed * dt);
        state.x += (tx / dist) * step;
        state.y += (ty / dist) * step;
      }
    }

    // Advance auto walk → craft → deliver task loop
    const task = state.activeTask;
    if (task) {
      const seat = state.seats[task.seatIdx];
      if (!seat || seat.phase === 'leaving') {
        state.activeTask = null;
        updateCraftBar(false);
        // Keep whatever you're carrying so you can serve another guest immediately!
        if (state.carrying !== null) {
          const otherNeeds = state.seats.some(
            (s) =>
              s !== null &&
              s.phase === 'seated' &&
              ((state.carrying === 'drink' && s.drink !== null) ||
                (state.carrying === 'food' && s.food !== null) ||
                (state.carrying === 'game' && s.wantsGame && s.gameConvinced)),
          );
          const itemIcon =
            state.carrying === 'drink' ? '🍸' : state.carrying === 'food' ? '🍢' : '📱';
          toast(
            otherNeeds
              ? `Guest left! Tap another glowing guest for your ${itemIcon}!`
              : `Guest left! Hold your ${itemIcon} for the next group (or DROP).`,
          );
          renderSeats();
        }
      } else if (task.phase === 'walk_station') {
        const d = Math.hypot(state.targetX - state.x, state.targetY - state.y);
        if (d < 1.5) {
          task.phase = 'craft';
          task.craftSec = 0;
          updateCraftBar(true, task.label, 0);
          const meImg = byImage('sprite-me');
          meImg.src = task.kind === 'food' ? ASSETS.bartenderTray : ASSETS.bartenderShake;
        }
      } else if (task.phase === 'craft') {
        task.craftSec += dt;
        updateCraftBar(true, task.label, (task.craftSec / task.craftMax) * 100);
        if (task.craftSec >= task.craftMax) {
          updateCraftBar(false);
          if (task.kind === 'drink' || task.kind === 'food' || task.kind === 'game') {
            setCarry(task.kind);
          }
          task.phase = 'walk_seat';
          const pos = SEAT_POS[task.seatIdx] ?? { x: 50, y: 74 };
          walkTo(pos.x, 54);
        }
      } else {
        const d = Math.hypot(state.targetX - state.x, state.targetY - state.y);
        if (d < 1.5) {
          const { kind, seatIdx } = task;
          state.activeTask = null;
          updateCraftBar(false);
          completePartyDelivery(kind, seatIdx);
        }
      }
    }

    const meEl = byId('avatar-me');
    meEl.style.left = `${String(state.x)}%`;
    meEl.style.top = `${String(state.y)}%`;
    meEl.classList.toggle('walking', isWalking);
    if (moveDx < -0.1) meEl.classList.add('facing-left');
    else if (moveDx > 0.1) meEl.classList.remove('facing-left');

    // Swap distinct alternating walk stride frames while moving (even when carrying)
    if (isWalking && state.activeTask?.phase !== 'craft') {
      const stride = Math.floor(nowMs / 160) % 2 === 0;
      const desired = stride ? ASSETS.bartenderWalk1 : ASSETS.bartenderWalk2;
      const meImg = byImage('sprite-me');
      if (meImg.src !== desired) meImg.src = desired;
      if (nowMs - state.lastDustMs > 180) {
        state.lastDustMs = nowMs;
        spawnDust(state.x, state.y + 4);
      }
    } else if (!isWalking && state.activeTask?.phase !== 'craft') {
      const meImg = byImage('sprite-me');
      const idleSrc =
        state.carrying === 'drink'
          ? ASSETS.bartenderGarnish
          : state.carrying === 'food'
            ? ASSETS.bartenderTray
            : ASSETS.bartenderMe;
      if (meImg.src === ASSETS.bartenderWalk1 || meImg.src === ASSETS.bartenderWalk2) {
        meImg.src = idleSrc;
      }
    }

    // Smoothly walk rival bot toward its target
    const rtx = state.rivalTargetX - state.rivalX;
    const rty = state.rivalTargetY - state.rivalY;
    const rDist = Math.hypot(rtx, rty);
    const rivalEl = byId('avatar-rival');
    if (rDist > 0.6) {
      const rSpeed = 24 * botSpeedMultiplier(state.botTier);
      const rStep = Math.min(rDist, rSpeed * dt);
      state.rivalX += (rtx / rDist) * rStep;
      state.rivalY += (rty / rDist) * rStep;
      rivalEl.style.left = `${String(state.rivalX)}%`;
      rivalEl.style.top = `${String(state.rivalY)}%`;
      rivalEl.classList.add('walking');
      if (rtx < -0.1) rivalEl.classList.add('facing-left');
      else if (rtx > 0.1) rivalEl.classList.remove('facing-left');
    } else {
      rivalEl.classList.remove('walking');
    }

    // Walk parties in/out in-place (keeps CSS/stride animations alive!)
    let seatsDirty = false;
    let hasWalkingGuests = false;
    for (let i = 0; i < state.seats.length; i += 1) {
      const s = state.seats[i];
      if (!s) continue;
      if (s.sipTimer > 0) {
        s.sipTimer = Math.max(0, s.sipTimer - dt);
        if (s.sipTimer === 0) seatsDirty = true;
      }
      if (s.satisfiedFlash > 0) {
        s.satisfiedFlash = Math.max(0, s.satisfiedFlash - dt);
        if (s.satisfiedFlash === 0) seatsDirty = true;
      }
      if (s.phase === 'entering') {
        s.entryT = Math.min(1, s.entryT + dt * 0.65);
        hasWalkingGuests = true;
        if (s.entryT >= 1) {
          s.phase = 'seated';
          seatsDirty = true;
        }
        continue;
      }
      if (s.phase === 'leaving') {
        s.entryT = Math.max(0, s.entryT - dt * 0.75);
        hasWalkingGuests = true;
        if (s.entryT <= 0) {
          if (state.selectedSeatIdx === i) {
            state.selectedSeatIdx = null;
            renderPatronCta();
          }
          spawnPatron(i);
          seatsDirty = true;
        }
        continue;
      }
      const prevWholeSec = Math.ceil(s.reservationSec);
      s.reservationSec -= dt;
      if (Math.ceil(s.reservationSec) !== prevWholeSec) seatsDirty = true;
      if (s.reservationSec < s.maxReservationSec * 0.45 && !s.lampRed && !s.satisfiedDone) {
        s.lampRed = true;
        seatsDirty = true;
      }
      if (s.reservationSec <= 0) {
        if (!s.satisfiedDone && state.streak > 0) {
          toast(`${s.patron.name} left unserved — streak reset.`);
          state.streak = 0;
        } else {
          toast(`${s.patron.name} heading out.`);
        }
        s.phase = 'leaving';
        if (state.selectedSeatIdx === i) {
          state.selectedSeatIdx = null;
          renderPatronCta();
        }
        seatsDirty = true;
      }
    }
    if (seatsDirty) renderSeats();
    else if (hasWalkingGuests) syncWalkingGuests(nowMs);

    if (state.mode === 'bot') tickBotAi(dt);

    if (state.elapsedSec >= TOTAL_SHIFT_REAL_SECS) {
      finishMatch();
      return;
    }
    updateHud();
  }

  state.rafId = requestAnimationFrame(gameFrame);
}

function startMatch(): void {
  cancelAnimationFrame(state.rafId);
  window.clearInterval(state.syncId);
  state.playerName = getName();
  state.running = true;
  state.pausedModal = false;
  state.elapsedSec = 0;
  state.currentHour = 0;
  state.boardUpdatedInHour = -1;
  state.x = 38;
  state.y = 44;
  state.targetX = 38;
  state.targetY = 44;
  state.buzz = 0;
  state.profitKrw = 0;
  state.igPosts = 0;
  state.compliments = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.rivalBuzz = 0;
  state.rivalBoardHour = -1;
  state.rivalScore = 0;
  state.rivalLastSeatIdx = null;
  state.rivalTask = null;
  state.botCooldown = 1.4;
  byId('rival-intent').hidden = true;
  state.rivalTargetX = 66;
  state.rivalTargetY = 42;
  state.selectedSeatIdx = null;
  state.activeTask = null;
  state.lastDustMs = 0;
  state.vipSpawned = false;
  state.vipMultiplier = 1;
  state.vipServedCount = 0;
  state.achievements.clear();
  igReel.length = 0;
  igLastFlashMs = 0;
  byId('res-ig-wrap').hidden = true;
  byId('ig-snap').hidden = true;
  setCarry(null);
  updateCraftBar(false);
  renderPatronCta();

  byId('hud-me-name').textContent = state.playerName;
  byId('hud-rival-name').textContent =
    state.mode === 'bot' ? BOT_NAMES[state.botTier] : state.rivalName;
  board.setMessage('WELCOME TO PINE&CO', '7PM - 2AM SHIFT', 'GANGNAM SEOUL', true);

  spawnPatron(0, true);
  spawnPatron(1, true);
  spawnPatron(2, true);
  renderSeats();
  updateHud();
  showScreen('game');
  reportPlaying(true);

  if (state.mode === 'pvp') {
    state.syncId = window.setInterval(() => {
      if (state.running) h2h.sendGameEvent({ kind: 'sync', score: computeScore() });
    }, 900);
  }
  state.lastFrameMs = performance.now();
  state.rafId = requestAnimationFrame(gameFrame);
}

function finishMatch(): void {
  state.running = false;
  cancelAnimationFrame(state.rafId);
  window.clearInterval(state.syncId);
  reportPlaying(false);
  const myScore = computeScore();
  reportScore(myScore);
  const won = myScore >= state.rivalScore;
  if (won) unlockAchievement('champ', '2AM RECONCILE', 'TOURNAMENT WIN', 'GEONBAE!');
  byId('res-title').textContent = won ? '2:00 AM — You Won!' : `2:00 AM — ${state.rivalName} Wins!`;
  byId('res-me-name').textContent = state.playerName;
  byId('res-me-score').textContent = `${String(myScore)} pts`;
  byId('res-rival-name').textContent =
    state.mode === 'bot' ? BOT_NAMES[state.botTier] : state.rivalName;
  byId('res-rival-score').textContent = `${String(state.rivalScore)} pts`;
  byId('res-breakdown').textContent =
    `Profit ${formatKrw(state.profitKrw)} · ${String(state.igPosts)} IG · ${String(state.compliments)} Comp · VIP ×${String(state.vipMultiplier)}`;
  byId('res-ach').textContent = `Achievements unlocked: ${String(state.achievements.size)}`;

  const reelWrap = byId('res-ig-wrap');
  const reel = byId('res-ig-reel');
  reel.innerHTML = '';
  if (igReel.length > 0) {
    byId('res-ig-count').textContent =
      `📸 Your Shift Reel (${String(igReel.length)} shot${igReel.length === 1 ? '' : 's'})`;
    for (const item of igReel) {
      const card = document.createElement('div');
      card.className = 'res-polaroid';
      const img = document.createElement('img');
      img.src = item.src;
      img.alt = item.caption;
      const cap = document.createElement('span');
      cap.textContent = item.caption.replace(/^📸\s*/, '');
      card.appendChild(img);
      card.appendChild(cap);
      reel.appendChild(card);
    }
    reelWrap.hidden = false;
  } else {
    reelWrap.hidden = true;
  }

  showScreen('results');
}

// Event bindings
document.querySelectorAll<HTMLButtonElement>('.tier-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tier-btn').forEach((b) => {
      b.classList.remove('active');
    });
    btn.classList.add('active');
    const tier = btn.dataset.bot as BotDifficulty | undefined;
    if (tier && tier in BOT_NAMES) state.botTier = tier;
  });
});

byId('btn-play-bot').addEventListener('click', () => {
  state.mode = 'bot';
  state.rivalName = BOT_NAMES[state.botTier];
  state.rng = createSeededRng(Date.now() & 0xfffff);
  startMatch();
});

byId('btn-open-lobby').addEventListener('click', () => {
  byId('lobby-err').hidden = true;
  h2h.listRooms();
  showScreen('lobby');
});

byId('btn-lobby-back').addEventListener('click', () => {
  h2h.leaveRoom();
  showScreen('home');
});

byId('btn-create-room').addEventListener('click', () => {
  h2h.createRoom(getName());
});
byId('btn-join-room').addEventListener('click', () => {
  h2h.joinRoom(byInput('join-code').value, getName());
});
byId('btn-leave-room').addEventListener('click', () => {
  h2h.leaveRoom();
});
byId('btn-ready').addEventListener('click', () => {
  state.selfReady = !state.selfReady;
  h2h.setReady(state.selfReady);
});

// Station interactions (single split-flap board is tapped directly at top center!)
byId('st-drink').addEventListener('click', (e) => {
  e.stopPropagation();
  state.activeTask = null;
  updateCraftBar(false);
  walkTo(38, 32);
  setCarry('drink');
  const meImg = byImage('sprite-me');
  meImg.src = ASSETS.bartenderShake;
  window.setTimeout(() => {
    if (state.carrying === 'drink' && !state.activeTask) meImg.src = ASSETS.bartenderGarnish;
  }, 550);
  spawnFloatFx(38, 22, '🍸 MIXED!');
  updateHud();
  renderSeats();
});
byId('st-food').addEventListener('click', (e) => {
  e.stopPropagation();
  state.activeTask = null;
  updateCraftBar(false);
  walkTo(63, 32);
  setCarry('food');
  spawnFloatFx(63, 22, '🍢 READY!');
  updateHud();
  renderSeats();
});
byId('st-gacha').addEventListener('click', (e) => {
  e.stopPropagation();
  state.activeTask = null;
  updateCraftBar(false);
  walkTo(20, 72);
  setCarry('game');
  spawnFloatFx(14, 72, '🎰 GAME!');
  updateHud();
  renderSeats();
});
byId('st-water').addEventListener('click', (e) => {
  e.stopPropagation();
  state.activeTask = null;
  updateCraftBar(false);
  walkTo(53, 36);
  state.buzz = Math.max(0, state.buzz - 40);
  spawnFloatFx(53, 28, '💧 SOBERED!');
  updateHud();
});
byId('flap-wrap').addEventListener('click', () => {
  if (state.running) tryHonorBoard();
});

byId('bar-floor').addEventListener('click', (e) => {
  const rect = byId('bar-floor').getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * 100;
  const py = ((e.clientY - rect.top) / rect.height) * 100;
  state.activeTask = null;
  updateCraftBar(false);
  walkTo(px, py);
});

byId('btn-shot').addEventListener('click', takeShotWithGuest);
byId('btn-next-go').addEventListener('click', () => {
  const fn = state.nextGoAction;
  if (fn) fn();
});
byId('btn-drop').addEventListener('click', () => {
  state.activeTask = null;
  updateCraftBar(false);
  setCarry(null);
});

byId('btn-rematch').addEventListener('click', () => {
  if (state.mode === 'pvp' && h2h.room) {
    showScreen('lobby');
    h2h.requestRematch();
  } else {
    state.rng = createSeededRng(Date.now() & 0xfffff);
    startMatch();
  }
});

byId('btn-home').addEventListener('click', () => {
  showScreen('home');
});
byId('btn-leave-arcade').addEventListener('click', () => {
  leaveGame();
});

const INTRO_PAGES: readonly CutscenePage[] = [
  {
    place: 'GANGNAM CURB · STRAIGHT FROM ICN',
    name: 'CAB DROP-OFF',
    story:
      'After a 1-hour flight delay, we grab a cab straight to Pine & Co — unloading our big blue suitcase, duffle & two backpacks.',
    picture: ASSETS.cutscenes.cabDropoff,
    pan: [32, 62],
  },
  {
    place: 'SEOLLEUNG-RO 157-GIL · ENTRY',
    name: 'NARROW ENTRYWAY',
    story:
      'Squeezing carefully through the narrow doorway, dragging the big blue suitcase and duffle behind us.',
    picture: ASSETS.cutscenes.narrowEntry,
    pan: [45, 58],
  },
  {
    place: 'DESCENDING TO B1 · CANDLELIGHT',
    name: 'CANDLELIT STAIRS',
    story:
      'A narrow flight of dark concrete stairs, elegantly lit with a warm candle every few steps.',
    picture: ASSETS.cutscenes.candleStairs,
    pan: [36, 62],
  },
  {
    place: 'PINE & CO · COAT ROOM',
    name: 'SAFE & SOUND!',
    story:
      'Apologetically stashing our big blue suitcase, duffle & two backpacks in the coat room — time to enjoy our reservation!',
    picture: ASSETS.cutscenes.coatRoom,
    pan: [34, 68],
  },
];

let introRaf = 0;
let introLastMs = 0;
let startAfterIntro = false;

const introCutscene = cutscene({
  pages: INTRO_PAGES,
  label: 'Ariel and Arielle racing to Pine & Co despite a 1-hour flight delay',
  onEnd: () => {
    cancelAnimationFrame(introRaf);
    if (startAfterIntro) {
      startAfterIntro = false;
      state.mode = 'bot';
      state.rivalName = BOT_NAMES[state.botTier];
      state.rng = createSeededRng(Date.now() & 0xfffff);
      startMatch();
    }
  },
});

function tickIntro(nowMs: number): void {
  if (!introCutscene.showing) return;
  const dt = Math.min(0.1, Math.max(0, (nowMs - introLastMs) / 1000));
  introLastMs = nowMs;
  introCutscene.update(dt);
  introRaf = requestAnimationFrame(tickIntro);
}

function playIntro(startMatchOnEnd: boolean): void {
  startAfterIntro = startMatchOnEnd;
  introCutscene.start(0);
  introLastMs = performance.now();
  cancelAnimationFrame(introRaf);
  introRaf = requestAnimationFrame(tickIntro);
}

byId('btn-watch-intro').addEventListener('click', () => {
  playIntro(false);
});

window.addEventListener('keydown', (e) => {
  if (introCutscene.showing) {
    if (e.code === 'Escape') {
      e.preventDefault();
      introCutscene.skip();
    } else if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      introCutscene.tap();
    }
    return;
  }
  state.keys.add(e.code);
});
window.addEventListener('keyup', (e) => {
  state.keys.delete(e.code);
});
