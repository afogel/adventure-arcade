/**
 * Pine & Co: Seoul Rush — Head-to-head bartender tournament game for Gangnam's Pine & Co.
 *
 * Balance 4 time-gated tasks per customer:
 *   1. Drinks   -> Profit (₩) + Instagram posts (flaming/photogenic pours)
 *   2. Food     -> Profit (₩) + Compliments
 *   3. Requests -> Red flip-lamp, Pine Gacha, PLAY OUR MENU QR, luggage seating -> IG + Compliments
 *   4. Chatting -> Warm hospitality, Korea tips for Ariel & Arielle -> Compliments + Shot charge
 *
 * Uses the shared engine `arcade.ts` for scores and `h2h.ts` (Cloudflare SQLite Durable Object
 * signaling + direct WebRTC DataChannel) for live 1v1 races with free-plan quota alerts.
 */
import { leaveGame, reportPlaying, reportScore } from '../engine/arcade';
import {
  HeadToHeadClient,
  createSeededRng,
  type H2HGameEvent,
  type H2HLobbyEntry,
  type H2HRoom,
} from '../engine/h2h';
import { ASSETS } from './assets.js';
import { t } from './i18n';

interface DrinkItem {
  id: string;
  name: string;
  kr: string;
  priceKrw: number;
  timeSec: number;
  igChance: number;
}

interface FoodItem {
  id: string;
  name: string;
  priceKrw: number;
  timeSec: number;
}

interface RequestItem {
  id: string;
  name: string;
  timeSec: number;
  igBonus: number;
  compBonus: number;
}

interface Patron {
  id: string;
  name: string;
  avatar: string;
  patience: number;
}

interface SeatTask {
  drink: DrinkItem | null;
  food: FoodItem | null;
  request: RequestItem | null;
  wantsChat: boolean;
}

interface Seat {
  isVip: boolean;
  needsBriefing: boolean;
  lampRed: boolean;
  patron: Patron;
  tasks: SeatTask;
  maxPatience: number;
  patienceLeft: number;
}

interface ActiveTask {
  seatIdx: number;
  kind: 'drink' | 'food' | 'request' | 'chat';
  label: string;
  durationSec: number;
  elapsedSec: number;
}

const DEFAULT_DRINK: DrinkItem = {
  id: 'nuruk',
  name: 'Nuruk',
  kr: '누룩',
  priceKrw: 26_000,
  timeSec: 2.8,
  igChance: 0.9,
};

const DRINKS: DrinkItem[] = [
  DEFAULT_DRINK,
  {
    id: 'any-love-corn',
    name: 'Any Love Corn',
    kr: '옥수수',
    priceKrw: 26_000,
    timeSec: 2.4,
    igChance: 0.85,
  },
  {
    id: 'kimchi',
    name: 'Kimchi Cocktail',
    kr: '김치',
    priceKrw: 26_000,
    timeSec: 2.6,
    igChance: 0.7,
  },
  { id: 'soboro', name: 'Soboro', kr: '소보로', priceKrw: 25_000, timeSec: 2.2, igChance: 0.5 },
  { id: 'bada', name: 'Bada', kr: '바다', priceKrw: 26_000, timeSec: 2.5, igChance: 0.75 },
  {
    id: 'hop-tini',
    name: 'Hop-Tini',
    kr: '홉티니',
    priceKrw: 26_000,
    timeSec: 2.0,
    igChance: 0.45,
  },
  { id: 'yogurt', name: 'Yogurt', kr: '요거트', priceKrw: 26_000, timeSec: 2.1, igChance: 0.5 },
  {
    id: 'omija',
    name: 'Omija Royal',
    kr: '오미자',
    priceKrw: 120_000,
    timeSec: 3.8,
    igChance: 1.0,
  },
];

const FOOD_MENU: FoodItem[] = [
  { id: 'snacks', name: 'Puffed Corn & Chips', priceKrw: 12_000, timeSec: 1.5 },
  { id: 'ramen', name: 'Late-Night Ramen', priceKrw: 20_000, timeSec: 2.6 },
  { id: 'skewers', name: 'Sake Chicken Skewers', priceKrw: 25_000, timeSec: 2.9 },
  { id: 'pork', name: 'Pork Cheek Steak', priceKrw: 30_000, timeSec: 3.2 },
];

const REQUESTS: RequestItem[] = [
  { id: 'lamp', name: 'Flip Red Lamp', timeSec: 1.1, igBonus: 0, compBonus: 1 },
  { id: 'gacha', name: 'Pine Gacha Spin', timeSec: 1.8, igBonus: 1, compBonus: 1 },
  { id: 'qr', name: 'PLAY OUR MENU QR', timeSec: 1.6, igBonus: 1, compBonus: 1 },
  { id: 'sorbet', name: 'Welcome Wine Sorbet', timeSec: 1.4, igBonus: 1, compBonus: 2 },
];

const DEFAULT_PATRON: Patron = { id: 'minji', name: 'Min-ji', avatar: '👩🏻‍💼', patience: 40 };

const PATRONS: Patron[] = [
  DEFAULT_PATRON,
  { id: 'hyun', name: 'Hyun-woo', avatar: '🧑🏻‍🎨', patience: 38 },
  { id: 'hana', name: 'Hana', avatar: '👩🏻', patience: 42 },
  { id: 'juno', name: 'Juno', avatar: '🧔🏻', patience: 37 },
  { id: 'sora', name: 'Sora', avatar: '👩🏻‍🎤', patience: 39 },
];

const DEFAULT_BRIEFING = {
  q: '“We just landed with suitcases — where should we sit?”',
  ok: 'Stash bags in the checkered vestibule & sit at the ㅍ counter!',
  bad: 'Leave them blocking the dark stairwell.',
  tip: 'Luggage goes in the checkered vestibule; guests sit along the P-shaped counter.',
};

const BRIEFINGS = [
  DEFAULT_BRIEFING,
  {
    q: '“Fresh to Korea! What does Geonbae (건배) mean?”',
    ok: '“Cheers!” — clink glasses & sip together!',
    bad: '“Call us a taxi back to Incheon!”',
    tip: 'Say Geonbae! (건배) whenever you share a shot with the counter.',
  },
  {
    q: '“Why did that table flip their lamp upside-down so it glows red?”',
    ok: 'That’s how you ask for service at Pine & Co!',
    bad: 'The power went out in Gangnam.',
    tip: 'Guests flip their glowing amber lamp upside-down to red to summon a bartender!',
  },
];

const RAINBOW = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];

const BOTS = {
  easy: { name: 'Rookie Min', interval: 4200, minPts: 140, maxPts: 240 },
  normal: { name: 'Bartender Patt', interval: 3100, minPts: 210, maxPts: 340 },
  pro: { name: 'Master Joe', interval: 2400, minPts: 280, maxPts: 420 },
} as const;

type BotTier = keyof typeof BOTS;

// Conversion rules: Profit (₩), Instagram posts, and Compliments -> Tournament Points
const POINTS_PER_1K_KRW = 10;
const POINTS_PER_IG = 160;
const POINTS_PER_COMPLIMENT = 120;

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

  setMessage(line1: string, line2: string, line3: string, animate = true): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    const lines = [this.centerRow(line1), this.centerRow(line2), this.centerRow(line3)];
    const innerRows = [2, 3, 4];

    innerRows.forEach((r, idx) => {
      const target = lines[idx] ?? ' '.repeat(20);
      for (let c = 1; c <= 20; c += 1) {
        const tile = this.tiles[r * this.cols + c];
        if (!tile) continue;
        const ch = target[c - 1] ?? ' ';
        if (!animate || tile.textContent === ch) {
          tile.textContent = ch;
          continue;
        }
        const delay = (idx * 8 + c) * 24;
        const tId = window.setTimeout(() => {
          tile.classList.remove('flipping');
          void tile.getBoundingClientRect();
          tile.classList.add('flipping');
          tile.textContent = ch;
        }, delay);
        this.timers.push(tId);
      }
    });
  }
}

const bgLayer = byId('bg-layer');
bgLayer.style.backgroundImage = `url('${ASSETS.barBg}')`;
byImage('img-nuruk').src = ASSETS.nurukFlame;
byImage('img-vip').src = ASSETS.vipPair;
byImage('img-bartender').src = ASSETS.bartender;
byImage('modal-vip-img').src = ASSETS.vipPair;

const board = new SplitFlapBoard(byId('flap-grid'));
board.setMessage('WELCOME TO PINE&CO', 'HAPPY HONEYMOON', 'ARIELS', false);

const state = {
  mode: 'bot' as 'bot' | 'pvp',
  botTier: 'normal' as BotTier,
  playerName: 'Bartender',
  rivalName: 'Bartender Patt',
  duration: 120,
  timeLeft: 120,
  running: false,
  pausedModal: false,
  rng: createSeededRng(1001),

  // Tournament reward currencies -> total points
  profitKrw: 0,
  igPosts: 0,
  compliments: 0,
  rivalScore: 0,
  shotCharge: 35,

  seats: [null, null, null] as (Seat | null)[],
  selectedSeat: 0 as number | null,
  activeTask: null as ActiveTask | null,
  vipSpawned: false,
  vipCompleted: false,

  tickId: 0,
  botId: 0,
  syncId: 0,
  achievements: new Set<string>(),
  selfReady: false,
};

function computeScore(): number {
  return (
    Math.floor(state.profitKrw / 1000) * POINTS_PER_1K_KRW +
    state.igPosts * POINTS_PER_IG +
    state.compliments * POINTS_PER_COMPLIMENT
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
        btn.className = 'btn btn-sm';
        btn.style.margin = '0 0 6px';
        btn.style.width = '100%';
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
      const note = byId('rtc-note');
      note.textContent =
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
      state.duration = msg.matchDuration;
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

function spawnPatron(idx: number): void {
  const patron = PATRONS[Math.floor(state.rng() * PATRONS.length)] ?? DEFAULT_PATRON;
  const drink = DRINKS[Math.floor(state.rng() * DRINKS.length)] ?? DEFAULT_DRINK;
  const food =
    state.rng() < 0.65 ? (FOOD_MENU[Math.floor(state.rng() * FOOD_MENU.length)] ?? null) : null;
  const request =
    state.rng() < 0.6 ? (REQUESTS[Math.floor(state.rng() * REQUESTS.length)] ?? null) : null;
  const wantsChat = state.rng() < 0.7;

  state.seats[idx] = {
    isVip: false,
    needsBriefing: false,
    lampRed: request?.id === 'lamp' || state.rng() < 0.45,
    patron,
    tasks: { drink, food, request, wantsChat },
    maxPatience: patron.patience,
    patienceLeft: patron.patience,
  };
}

function spawnVip(): void {
  state.vipSpawned = true;
  const emptyIdx = state.seats.findIndex((s) => s === null);
  const idx = emptyIdx === -1 ? 2 : emptyIdx;
  state.seats[idx] = {
    isVip: true,
    needsBriefing: true,
    lampRed: true,
    patron: { id: 'ariels', name: 'Ariel & Arielle', avatar: '🧳', patience: 56 },
    tasks: {
      drink: DEFAULT_DRINK,
      food: FOOD_MENU[2] ?? null, // Sake Chicken Skewers
      request: REQUESTS[3] ?? null, // Welcome Wine Sorbet
      wantsChat: true,
    },
    maxPatience: 56,
    patienceLeft: 56,
  };
  unlockAchievement('vip-arrive', 'VIP ARRIVAL', 'HAPPY HONEYMOON', 'ARIELS HAVE LANDED');
  byId('ticker').textContent =
    '✈️ Ariel & Arielle arrived with suitcases! Tap them to seat & explain Korea!';
  renderSeats();
}

function isSeatComplete(seat: Seat): boolean {
  return (
    !seat.needsBriefing &&
    seat.tasks.drink === null &&
    seat.tasks.food === null &&
    seat.tasks.request === null &&
    !seat.tasks.wantsChat
  );
}

function startTask(kind: ActiveTask['kind']): void {
  if (!state.running || state.pausedModal || state.activeTask !== null) return;
  const idx = state.selectedSeat;
  if (idx === null) return;
  const seat = state.seats[idx];
  if (!seat || seat.needsBriefing) return;

  if (kind === 'drink' && seat.tasks.drink) {
    state.activeTask = {
      seatIdx: idx,
      kind,
      label: `🍸 Pouring ${seat.tasks.drink.name}...`,
      durationSec: seat.tasks.drink.timeSec,
      elapsedSec: 0,
    };
  } else if (kind === 'food' && seat.tasks.food) {
    state.activeTask = {
      seatIdx: idx,
      kind,
      label: `🍢 Plating ${seat.tasks.food.name}...`,
      durationSec: seat.tasks.food.timeSec,
      elapsedSec: 0,
    };
  } else if (kind === 'request' && seat.tasks.request) {
    state.activeTask = {
      seatIdx: idx,
      kind,
      label: `🔴 ${seat.tasks.request.name}...`,
      durationSec: seat.tasks.request.timeSec,
      elapsedSec: 0,
    };
  } else if (kind === 'chat' && seat.tasks.wantsChat) {
    state.activeTask = {
      seatIdx: idx,
      kind,
      label: `💬 Chatting with ${seat.patron.name}...`,
      durationSec: 1.7,
      elapsedSec: 0,
    };
  }
  renderActionDock();
}

function completeActiveTask(): void {
  const task = state.activeTask;
  state.activeTask = null;
  byId('busy-bar').hidden = true;
  if (!task) return;

  const seat = state.seats[task.seatIdx];
  if (!seat) return;

  if (task.kind === 'drink' && seat.tasks.drink) {
    const d = seat.tasks.drink;
    state.profitKrw += d.priceKrw;
    const gotIg = state.rng() < d.igChance;
    if (gotIg) state.igPosts += 1;
    seat.tasks.drink = null;
    toast(`🍸 ${d.name}: +${formatKrw(d.priceKrw)}${gotIg ? ' +📸' : ''}`);
    if (state.profitKrw >= 100_000) {
      unlockAchievement('profit-100k', 'PROFIT GOAL', '100K KRW NIGHT', 'BUSINESS BOOMING');
    }
  } else if (task.kind === 'food' && seat.tasks.food) {
    const f = seat.tasks.food;
    state.profitKrw += f.priceKrw;
    state.compliments += 1;
    seat.tasks.food = null;
    toast(`🍢 ${f.name}: +${formatKrw(f.priceKrw)} +💬`);
  } else if (task.kind === 'request' && seat.tasks.request) {
    const req = seat.tasks.request;
    seat.lampRed = false;
    state.igPosts += req.igBonus;
    state.compliments += req.compBonus;
    seat.tasks.request = null;
    toast(`✅ ${req.name} done! +${String(req.compBonus)}💬`);
    if (state.igPosts >= 3) {
      unlockAchievement('ig-viral', 'GOING VIRAL', '3+ IG POSTS', 'GANGNAM FAMOUS');
    }
  } else if (task.kind === 'chat' && seat.tasks.wantsChat) {
    seat.tasks.wantsChat = false;
    state.compliments += seat.isVip ? 2 : 1;
    state.shotCharge = Math.min(100, state.shotCharge + 35);
    seat.patienceLeft = Math.min(seat.maxPatience, seat.patienceLeft + 10);
    toast(`💬 Loved the chat! +${seat.isVip ? '2' : '1'} compliments`);
    if (state.compliments >= 5) {
      unlockAchievement('top-host', 'HOSPITALITY', '5 COMPLIMENTS', 'BEST BARTENDER');
    }
  }

  if (isSeatComplete(seat)) {
    if (seat.isVip) {
      state.vipCompleted = true;
      state.igPosts += 2;
      state.compliments += 2;
      unlockAchievement('vip-done', 'HONEYMOON VIP', 'ARIELS HAPPY!', '2 IG + 2 COMP!');
    } else {
      state.compliments += 1;
      byId('ticker').textContent = `${seat.patron.name} left smiling! New guest seated.`;
    }
    spawnPatron(task.seatIdx);
  }

  if (state.mode === 'pvp') {
    h2h.sendGameEvent({ kind: 'sync', score: computeScore() });
  }
  updateHud();
  renderSeats();
  renderActionDock();
}

function renderSeats(): void {
  const el = byId('seats');
  el.innerHTML = '';
  state.seats.forEach((seat, idx) => {
    if (!seat) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'patron-card' + (state.selectedSeat === idx ? ' selected' : '') + (seat.isVip ? ' vip' : '');
    const pct = Math.max(0, Math.min(100, (seat.patienceLeft / seat.maxPatience) * 100));
    const chips: string[] = [];
    if (seat.needsBriefing) chips.push('<span class="need-chip req">🧳 Seat &amp; Explain</span>');
    if (seat.tasks.drink) {
      chips.push(`<span class="need-chip drink">🍸 ${seat.tasks.drink.name}</span>`);
    }
    if (seat.tasks.food) {
      chips.push(`<span class="need-chip food">🍢 ${seat.tasks.food.name}</span>`);
    }
    if (seat.tasks.request) {
      chips.push(`<span class="need-chip req">🔴 ${seat.tasks.request.name}</span>`);
    }
    if (seat.tasks.wantsChat) chips.push('<span class="need-chip chat">💬 Chat</span>');

    btn.innerHTML = `
      <div class="patron-top">
        <span class="lamp-indicator">
          <span class="${seat.lampRed ? 'table-lamp red' : 'table-lamp'}"></span>
          ${seat.patron.avatar} ${seat.patron.name}
        </span>
        <span style="font-size:10px;color:var(--muted)">${String(Math.ceil(seat.patienceLeft))}s</span>
      </div>
      <div class="need-chips">${chips.join('')}</div>
      <div class="patience"><div class="patience-fill" style="width:${String(pct)}%"></div></div>
    `;
    btn.addEventListener('click', () => {
      if (seat.isVip && seat.needsBriefing) {
        openVipModal(idx);
        return;
      }
      state.selectedSeat = idx;
      renderSeats();
      renderActionDock();
    });
    el.appendChild(btn);
  });
}

function renderActionDock(): void {
  const seat = state.selectedSeat !== null ? state.seats[state.selectedSeat] : null;
  const busy = state.activeTask !== null;

  if (!seat || seat.needsBriefing) {
    byId('sel-tag').textContent = 'SELECT A GUEST';
    byId('sel-name').textContent = 'Tap a Patron Seat';
    byButton('act-drink').disabled = true;
    byButton('act-food').disabled = true;
    byButton('act-req').disabled = true;
    byButton('act-chat').disabled = true;
  } else {
    byId('sel-tag').textContent = seat.isVip ? 'VIP ARRIVAL' : 'ACTIVE TABLE';
    byId('sel-name').textContent = `${seat.patron.avatar} ${seat.patron.name}`;

    const d = seat.tasks.drink;
    byButton('act-drink').disabled = busy || d === null;
    byId('act-drink-meta').textContent = d
      ? `${d.name} · ${formatKrw(d.priceKrw)} · ${String(d.timeSec)}s`
      : 'Served ✓';

    const f = seat.tasks.food;
    byButton('act-food').disabled = busy || f === null;
    byId('act-food-meta').textContent = f
      ? `${f.name} · ${formatKrw(f.priceKrw)} · ${String(f.timeSec)}s`
      : 'Served ✓';

    const r = seat.tasks.request;
    byButton('act-req').disabled = busy || r === null;
    byId('act-req-meta').textContent = r ? `${r.name} · ${String(r.timeSec)}s` : 'Done ✓';

    byButton('act-chat').disabled = busy || !seat.tasks.wantsChat;
    byId('act-chat-meta').textContent = seat.tasks.wantsChat ? '1.7s · +Compliment' : 'Chatted ✓';
  }

  byButton('btn-shot').disabled = !state.running || state.shotCharge < 100 || busy;
  byId('shot-pct').textContent = `${String(Math.floor(state.shotCharge))}%`;
}

function openVipModal(idx: number): void {
  state.pausedModal = true;
  const q = BRIEFINGS[Math.floor(state.rng() * BRIEFINGS.length)] ?? DEFAULT_BRIEFING;
  byId('vip-q').textContent = q.q;
  byId('vip-tip').hidden = true;
  const opts = byId('vip-opts');
  opts.innerHTML = '';

  const choices = [
    { label: q.ok, good: true },
    { label: q.bad, good: false },
  ];
  for (const ch of choices) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.style.textAlign = 'left';
    b.textContent = ch.label;
    b.addEventListener('click', () => {
      if (ch.good) {
        state.compliments += 2;
        state.igPosts += 1;
        state.shotCharge = Math.min(100, state.shotCharge + 35);
        unlockAchievement('korea-guide', 'KOREA GUIDE', 'ARIELS SEATED!', '+1 IG +2 COMP');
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
        state.selectedSeat = idx;
        updateHud();
        renderSeats();
        renderActionDock();
      });
      opts.appendChild(go);
    });
    opts.appendChild(b);
  }
  byId('vip-modal').hidden = false;
}

function updateHud(): void {
  const myScore = computeScore();
  byId('hud-me-score').textContent = `${String(myScore)} pts`;
  byId('hud-rival-score').textContent = `${String(state.rivalScore)} pts`;
  byId('rew-profit').textContent = formatKrw(state.profitKrw);
  byId('rew-ig').textContent = String(state.igPosts);
  byId('rew-comp').textContent = String(state.compliments);

  const s = Math.max(0, Math.ceil(state.timeLeft));
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  byId('hud-timer').textContent = `${mins}:${secs}`;
  const max = Math.max(1500, myScore, state.rivalScore);
  byId('hud-me-bar').style.width = `${String(Math.min(100, (myScore / max) * 100))}%`;
  byId('hud-rival-bar').style.width = `${String(Math.min(100, (state.rivalScore / max) * 100))}%`;
}

function stopLoops(): void {
  window.clearInterval(state.tickId);
  window.clearTimeout(state.botId);
  window.clearInterval(state.syncId);
}

function startMatch(): void {
  stopLoops();
  state.playerName = getName();
  state.timeLeft = state.duration;
  state.running = true;
  state.pausedModal = false;
  state.profitKrw = 0;
  state.igPosts = 0;
  state.compliments = 0;
  state.rivalScore = 0;
  state.shotCharge = 35;
  state.vipSpawned = false;
  state.vipCompleted = false;
  state.activeTask = null;
  state.achievements.clear();
  byId('busy-bar').hidden = true;
  byId('hud-me-name').textContent = state.playerName;
  byId('hud-rival-name').textContent =
    state.mode === 'bot' ? BOTS[state.botTier].name : state.rivalName;
  byId('hud-mode').textContent = state.mode === 'bot' ? t('VS BOT') : t('LIVE 1V1');
  board.setMessage('WELCOME TO PINE&CO', 'HAPPY HONEYMOON', 'ARIELS', true);

  spawnPatron(0);
  spawnPatron(1);
  spawnPatron(2);
  state.selectedSeat = 0;
  renderSeats();
  renderActionDock();
  updateHud();
  showScreen('game');
  reportPlaying(true);

  const dt = 0.1;
  state.tickId = window.setInterval(() => {
    if (!state.running) return;
    state.timeLeft -= dt;

    if (!state.vipSpawned && state.timeLeft <= state.duration - 18) spawnVip();

    if (!state.pausedModal) {
      if (state.activeTask !== null) {
        state.activeTask.elapsedSec += dt;
        const pct = Math.min(
          100,
          (state.activeTask.elapsedSec / state.activeTask.durationSec) * 100,
        );
        const rem = Math.max(0, state.activeTask.durationSec - state.activeTask.elapsedSec);
        byId('busy-bar').hidden = false;
        byId('busy-label').textContent = state.activeTask.label;
        byId('busy-time').textContent = `${rem.toFixed(1)}s`;
        byId('busy-fill').style.width = `${String(pct)}%`;
        if (state.activeTask.elapsedSec >= state.activeTask.durationSec) {
          completeActiveTask();
        }
      }

      state.seats.forEach((s, i) => {
        if (!s) return;
        s.patienceLeft -= dt;
        if (s.patienceLeft < s.maxPatience * 0.5) s.lampRed = true;
        if (s.patienceLeft <= 0) {
          if (s.isVip) s.patienceLeft = 20;
          else spawnPatron(i);
        }
      });
    }

    if (state.timeLeft <= 0) {
      finishMatch();
      return;
    }
    updateHud();
    renderSeats();
  }, 100);

  if (state.mode === 'bot') scheduleBot();
  else {
    state.syncId = window.setInterval(() => {
      if (state.running) h2h.sendGameEvent({ kind: 'sync', score: computeScore() });
    }, 900);
  }
}

function scheduleBot(): void {
  const bot = BOTS[state.botTier];
  state.botId = window.setTimeout(() => {
    if (!state.running) return;
    const gain = Math.round(bot.minPts + state.rng() * (bot.maxPts - bot.minPts));
    state.rivalScore += gain;
    updateHud();
    scheduleBot();
  }, bot.interval);
}

function finishMatch(): void {
  state.running = false;
  stopLoops();
  reportPlaying(false);
  const myScore = computeScore();
  reportScore(myScore);
  const won = myScore >= state.rivalScore;
  if (won) unlockAchievement('champ', 'CHAMPION', 'TOURNAMENT WIN', 'GEONBAE!');
  byId('res-title').textContent = won ? 'You Won the Round!' : `${state.rivalName} Wins!`;
  byId('res-me-name').textContent = state.playerName;
  byId('res-me-score').textContent = `${String(myScore)} pts`;
  byId('res-rival-name').textContent =
    state.mode === 'bot' ? BOTS[state.botTier].name : state.rivalName;
  byId('res-rival-score').textContent = `${String(state.rivalScore)} pts`;
  byId('res-profit').textContent = `💰 ${formatKrw(state.profitKrw)}`;
  byId('res-ig').textContent = `📸 ${String(state.igPosts)} IG Posts`;
  byId('res-comp').textContent = `💬 ${String(state.compliments)} Compliments`;
  byId('res-ach').textContent = `Achievements unlocked: ${String(state.achievements.size)}`;
  showScreen('results');
}

// Event bindings
document.querySelectorAll<HTMLButtonElement>('.tier-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tier-btn').forEach((b) => {
      b.classList.remove('active');
    });
    btn.classList.add('active');
    const tier = btn.dataset.bot as BotTier | undefined;
    if (tier && tier in BOTS) state.botTier = tier;
  });
});

byId('btn-play-bot').addEventListener('click', () => {
  state.mode = 'bot';
  state.rivalName = BOTS[state.botTier].name;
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

byId('act-drink').addEventListener('click', () => {
  startTask('drink');
});
byId('act-food').addEventListener('click', () => {
  startTask('food');
});
byId('act-req').addEventListener('click', () => {
  startTask('request');
});
byId('act-chat').addEventListener('click', () => {
  startTask('chat');
});

byId('btn-shot').addEventListener('click', () => {
  if (!state.running || state.shotCharge < 100 || state.activeTask !== null) return;
  state.shotCharge = 0;
  state.igPosts += 1;
  state.compliments += 1;
  unlockAchievement('geonbae', 'GEONBAE!', 'SHOT WITH GUEST', '+1 IG +1 COMP');
  if (state.mode === 'pvp') h2h.sendGameEvent({ kind: 'shot', score: computeScore() });
  updateHud();
  renderActionDock();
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
