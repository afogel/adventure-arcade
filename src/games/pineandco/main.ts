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
import {
  HeadToHeadClient,
  createSeededRng,
  type H2HGameEvent,
  type H2HLobbyEntry,
  type H2HRoom,
} from '../engine/h2h';
import { ASSETS } from './assets.js';
import { botSpeedMultiplier, chooseBotAction, type BotDifficulty } from './bot-ai';
import { t } from './i18n';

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
  drink: DrinkItem | null;
  food: FoodItem | null;
  wantsGame: boolean;
  gameConvinced: boolean;
  wantsBoardHonor: boolean;
  reservationSec: number; // ~1 in-game hour (+/- variance), 1.5 hrs for Ariel & Arielle
  maxReservationSec: number;
}

// 7 in-game hours (7:00 PM -> 2:00 AM). Each in-game hour = 24 real seconds (~168s total shift).
const TOTAL_GAME_HOURS = 7;
const REAL_SECS_PER_GAME_HOUR = 24;
const TOTAL_SHIFT_REAL_SECS = TOTAL_GAME_HOURS * REAL_SECS_PER_GAME_HOUR;
const VIP_STAY_HOURS = 1.5;
const VIP_MAX_ROUNDS = 3;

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
  { id: 'pork', name: 'Pork Cheek Steak', priceKrw: 30_000 },
];

const DEFAULT_PATRON: PatronDef = {
  id: 'minji',
  name: 'Min-ji',
  sprite: ASSETS.patronMinji,
  spendTier: 1,
};

const PATRONS: PatronDef[] = [
  DEFAULT_PATRON,
  { id: 'hyun', name: 'Hyun-woo', sprite: ASSETS.patronHyun, spendTier: 2 },
  { id: 'hana', name: 'Hana', sprite: ASSETS.patronHana, spendTier: 2 },
  { id: 'seoyun', name: 'Seo-yun', sprite: ASSETS.patronSeoyun, spendTier: 2 },
  { id: 'junho', name: 'Jun-ho', sprite: ASSETS.patronJunho, spendTier: 2 },
  { id: 'leo', name: 'Leo', sprite: ASSETS.patronLeo, spendTier: 1 },
  { id: 'taeyang', name: 'Tae-yang', sprite: ASSETS.patronTaeyang, spendTier: 3 },
];

const SEAT_POS: readonly { x: number; y: number }[] = [
  { x: 29.5, y: 58 },
  { x: 49, y: 80 },
  { x: 70.5, y: 58 },
];

const RAINBOW = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];

const BRIEFINGS = [
  {
    q: '“We just landed with suitcases — where should we sit?”',
    ok: 'Check bags by the checkered door & sit at the ㅍ counter!',
    bad: 'Leave them blocking the dark stairwell.',
    tip: 'Suitcases stay by the checkered vestibule; guests sit along the P-shaped counter.',
  },
  {
    q: '“Fresh to Korea! What does Geonbae (건배) mean?”',
    ok: '“Cheers!” — clink glasses & take a shot together!',
    bad: '“Time to fly back home!”',
    tip: 'Sharing a Geonbae shot convinces guests to play bar games — just watch your buzz!',
  },
  {
    q: '“Could you put HAPPY HONEYMOON ARIELS on that middle board?”',
    ok: 'Yes! Walk up to the SIGN station (once per in-game hour).',
    bad: 'We never change the board.',
    tip: 'Guests can request a sign update — you can honor one request every in-game hour!',
  },
];

const DEFAULT_BRIEFING = {
  q: '“We just landed with suitcases — where should we sit?”',
  ok: 'Check bags by the checkered door & sit at the ㅍ counter!',
  bad: 'Leave them blocking the dark stairwell.',
  tip: 'Suitcases stay by the checkered vestibule; guests sit along the P-shaped counter.',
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
byImage('img-nuruk').src = ASSETS.nurukFlame;
byImage('img-vip').src = ASSETS.vipPair;
byImage('img-bartender').src = ASSETS.bartender;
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

  // Rival bot state
  rivalX: 66,
  rivalY: 42,
  rivalBuzz: 0,
  rivalBoardHour: -1,
  rivalScore: 0,
  botCooldown: 2.2,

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

function spawnPatron(idx: number): void {
  const patron = PATRONS[Math.floor(state.rng() * PATRONS.length)] ?? DEFAULT_PATRON;
  const drink =
    patron.spendTier === 3 && state.rng() < 0.45
      ? (DRINKS[6] ?? DEFAULT_DRINK)
      : (DRINKS[Math.floor(state.rng() * DRINKS.length)] ?? DEFAULT_DRINK);
  const food =
    state.rng() < 0.65 ? (FOOD_MENU[Math.floor(state.rng() * FOOD_MENU.length)] ?? null) : null;
  const wantsGame = state.rng() < 0.6;
  const wantsBoardHonor = patron.spendTier >= 2 && state.rng() < 0.45;
  // Reservation lasts ~1 in-game hour (+/- ~15%)
  const maxRes = REAL_SECS_PER_GAME_HOUR * (0.85 + state.rng() * 0.35);

  state.seats[idx] = {
    isVip: false,
    vipRound: 0,
    needsBriefing: false,
    lampRed: state.rng() < 0.55,
    patron,
    drink,
    food,
    wantsGame,
    gameConvinced: state.rng() < 0.3,
    wantsBoardHonor,
    reservationSec: maxRes,
    maxReservationSec: maxRes,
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
    byId('ticker').textContent =
      '✈️ Ariel & Arielle flipped their lamp RED — Round 2: Corn cocktail, ramen & another game!';
  } else {
    seat.drink = DRINKS[6] ?? DEFAULT_DRINK; // Omija Royal signature bottle
    seat.food = FOOD_MENU[3] ?? null; // Pork Cheek Steak
    seat.wantsGame = false;
    seat.wantsBoardHonor = true;
    byId('ticker').textContent =
      '✈️ Ariel & Arielle flipped their lamp RED — Final round: Omija Royal & Pork Cheek before checkout!';
  }
  return true;
}

function spawnVip(): void {
  state.vipSpawned = true;
  const idx = 1; // Center counter seat right under the split-flap board!
  const maxRes = REAL_SECS_PER_GAME_HOUR * VIP_STAY_HOURS;
  state.seats[idx] = {
    isVip: true,
    vipRound: 1,
    needsBriefing: true,
    lampRed: true,
    patron: { id: 'ariels', name: 'Ariel & Arielle', sprite: ASSETS.patronArielle, spendTier: 3 },
    drink: DEFAULT_DRINK,
    food: FOOD_MENU[2] ?? null,
    wantsGame: true,
    gameConvinced: false,
    wantsBoardHonor: true,
    reservationSec: maxRes,
    maxReservationSec: maxRes,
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

function tryInteractSeat(idx: number): void {
  const seat = state.seats[idx];
  if (!seat) return;
  const pos = SEAT_POS[idx] ?? { x: 50, y: 74 };
  walkTo(pos.x, 54);

  if (seat.isVip && seat.needsBriefing) {
    openVipModal(idx);
    return;
  }

  // Flip red service lamp back upright to amber when you visit!
  if (seat.lampRed) {
    seat.lampRed = false;
    state.compliments += 1;
    toast(`Lamp flipped! +1💬`);
  }

  const spendMult = 1 + (seat.patron.spendTier - 1) * 0.25;
  const tipsyBonus = state.buzz >= 60 && state.buzz < 85 ? 1 : 0;

  if (state.carrying === 'drink' && seat.drink) {
    const vipMult = seat.isVip ? boostVipMultiplier('Drink') : 1;
    const rev = Math.round(seat.drink.priceKrw * spendMult * vipMult);
    state.profitKrw += rev;
    if (state.rng() < seat.drink.igChance) state.igPosts += 1;
    seat.drink = null;
    setCarry(null);
    if (!seat.isVip) toast(`🍸 Served! +${formatKrw(rev)}`);
  } else if (state.carrying === 'food' && seat.food) {
    const vipMult = seat.isVip ? boostVipMultiplier('Food') : 1;
    const rev = Math.round(seat.food.priceKrw * spendMult * vipMult);
    state.profitKrw += rev;
    state.compliments += 1 + tipsyBonus;
    seat.food = null;
    setCarry(null);
    if (!seat.isVip) toast(`🍢 Food! +${formatKrw(rev)} +💬`);
  } else if (state.carrying === 'game' && seat.wantsGame) {
    if (!seat.gameConvinced) {
      toast('Take a Geonbae shot with them first to convince them to play!');
      return;
    }
    const vipMult = seat.isVip ? boostVipMultiplier('Game') : 1;
    state.igPosts += seat.isVip ? Math.ceil(vipMult) : 1;
    state.compliments += 1 + tipsyBonus;
    seat.wantsGame = false;
    setCarry(null);
    if (!seat.isVip) toast(`🎰 Game played! +📸 +💬`);
  } else if (seat.drink === null && seat.food === null && !seat.wantsGame) {
    if (seat.isVip && queueNextVipRound(seat)) {
      toast(`✈️ Ariel & Arielle Round ${String(seat.vipRound)}/${String(VIP_MAX_ROUNDS)}!`);
    } else {
      spawnPatron(idx);
    }
  } else {
    byId('ticker').textContent =
      seat.wantsGame && !seat.gameConvinced
        ? `${seat.patron.name}: Take a shot with them to convince them to play!`
        : `Pick up ${seat.drink ? 'Drink (Rotovap)' : seat.food ? 'Food (Kitchen)' : 'Game (Gacha)'} & deliver to ${seat.patron.name}!`;
  }

  if (seat.isVip && !seat.drink && !seat.food && !seat.wantsGame) {
    if (queueNextVipRound(seat)) {
      toast(`✈️ Ariel & Arielle Round ${String(seat.vipRound)}/${String(VIP_MAX_ROUNDS)}!`);
    } else {
      state.igPosts += 2;
      state.compliments += 2;
      unlockAchievement(
        'vip-done',
        'HONEYMOON VIP',
        'ARIELS HAPPY!',
        `X${String(state.vipMultiplier)} BONUS!`,
      );
      spawnPatron(idx);
    }
  }

  if (state.mode === 'pvp') h2h.sendGameEvent({ kind: 'sync', score: computeScore() });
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

function renderSeats(): void {
  const layer = byId('seat-layer');
  layer.innerHTML = '';
  state.seats.forEach((seat, idx) => {
    if (!seat) return;
    const pos = SEAT_POS[idx] ?? { x: 50, y: 74 };
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'seat-node' + (seat.isVip ? ' vip' : '');
    btn.style.left = `${String(pos.x)}%`;
    btn.style.top = `${String(pos.y)}%`;

    const spendLabel = seat.isVip
      ? `R${String(seat.vipRound)}/${String(VIP_MAX_ROUNDS)} ×${String(state.vipMultiplier)}`
      : '$'.repeat(seat.patron.spendTier);
    const pct = Math.max(0, Math.min(100, (seat.reservationSec / seat.maxReservationSec) * 100));
    const chips: string[] = [];
    if (seat.needsBriefing) chips.push('<span class="chip r">🧳 Seat</span>');
    if (seat.wantsBoardHonor && state.boardUpdatedInHour !== state.currentHour) {
      chips.push('<span class="chip r">📋 Sign</span>');
    }
    if (seat.drink) chips.push(`<span class="chip d">🍸</span>`);
    if (seat.food) chips.push(`<span class="chip f">🍢</span>`);
    if (seat.wantsGame) {
      chips.push(`<span class="chip c">${seat.gameConvinced ? '🎰 OK' : '🎰 Shot?'}</span>`);
    }

    const sprites = seat.isVip
      ? `<img src="${ASSETS.patronArielle}" alt="Arielle" /><img src="${ASSETS.patronAriel}" alt="Ariel" />`
      : `<img src="${seat.patron.sprite}" alt="${seat.patron.name}" />`;

    btn.innerHTML = `
      <div class="seat-head">
        <span><span class="${seat.lampRed ? 'table-lamp red' : 'table-lamp'}"></span> ${seat.patron.name}</span>
        <span style="color:var(--amber-hot)">${spendLabel}</span>
      </div>
      <div class="seat-sprites">${sprites}</div>
      <div class="need-row">${chips.join('')}</div>
      <div class="patience"><div class="patience-fill" style="width:${String(pct)}%"></div></div>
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
  byId('hud-me-score').textContent = `${String(myScore)} pts`;
  byId('hud-rival-score').textContent = `${String(state.rivalScore)} pts`;
  byId('rew-profit').textContent = formatKrw(state.profitKrw);
  byId('rew-ig').textContent = String(state.igPosts);
  byId('rew-comp').textContent = String(state.compliments);
  byId('rew-buzz').textContent = `${String(Math.round(state.buzz))}%`;

  const buzzPill = byId('buzz-pill');
  buzzPill.classList.toggle('warn', state.buzz >= 60 && state.buzz < 85);
  buzzPill.classList.toggle('danger', state.buzz >= 85);
  byId('avatar-me').classList.toggle('wobble', state.buzz >= 85);

  const clock = formatClock(state.elapsedSec);
  byId('hud-timer').textContent = clock.label;
  const cd = byId('board-cd');
  if (state.boardUpdatedInHour === state.currentHour) {
    cd.textContent = 'SIGN: USED THIS HOUR';
    cd.style.color = 'var(--amber)';
  } else {
    cd.textContent = 'SIGN: READY ON REQUEST';
    cd.style.color = 'var(--green)';
  }
}

function tickBotAi(dt: number): void {
  state.botCooldown -= dt;
  if (state.botCooldown > 0) return;

  const decision = chooseBotAction({
    difficulty: state.botTier,
    buzz: state.rivalBuzz,
    boardUpdatedThisHour: state.rivalBoardHour === state.currentHour,
    seats: state.seats
      .map((s, idx) =>
        s
          ? {
              idx,
              isVip: s.isVip,
              spendTier: s.patron.spendTier,
              remainingRatio: s.reservationSec / s.maxReservationSec,
              needsDrink: s.drink !== null,
              needsFood: s.food !== null,
              needsGame: s.wantsGame,
              wantsBoardHonor: s.wantsBoardHonor,
              gameConvinced: s.gameConvinced,
              drinkPriceKrw: s.drink?.priceKrw ?? 26_000,
              foodPriceKrw: s.food?.priceKrw ?? 20_000,
            }
          : null,
      )
      .filter((x): x is NonNullable<typeof x> => x !== null),
  });

  const prevRivalX = state.rivalX;
  state.rivalX = decision.targetX;
  state.rivalY = decision.targetY;
  const rivalEl = byId('avatar-rival');
  rivalEl.style.left = `${String(state.rivalX)}%`;
  rivalEl.style.top = `${String(state.rivalY)}%`;
  if (Math.abs(state.rivalX - prevRivalX) > 0.5) {
    rivalEl.classList.toggle('facing-left', state.rivalX < prevRivalX);
  }
  rivalEl.classList.add('walking');
  window.setTimeout(() => {
    rivalEl.classList.remove('walking');
  }, 450);

  const mult = botSpeedMultiplier(state.botTier);
  if (decision.action === 'water') {
    state.rivalBuzz = Math.max(0, state.rivalBuzz - 42);
  } else if (decision.action === 'board') {
    state.rivalBoardHour = state.currentHour;
    state.rivalScore += Math.round(320 * mult);
  } else if (decision.action === 'shot') {
    state.rivalBuzz = Math.min(100, state.rivalBuzz + 24);
    state.rivalScore += Math.round(140 * mult);
  } else if (decision.action === 'game') {
    state.rivalScore += Math.round(240 * mult);
  } else if (decision.action === 'drink' || decision.action === 'food') {
    state.rivalScore += Math.round(220 * mult);
  }
  state.botCooldown = 3.2 / mult;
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
      toast(`🕒 ${clock.label} — new hour! Sign update unlocked.`);
    }
    if (!state.vipSpawned && state.elapsedSec >= 18) spawnVip();

    // Passive gentle sobering over time
    state.buzz = Math.max(0, state.buzz - dt * 1.4);

    // Move player avatar (WASD / Arrows override target)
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
      moveDx = dx;
      isWalking = true;
      state.x = Math.max(8, Math.min(90, state.x + dx * speed * dt));
      state.y = Math.max(22, Math.min(58, state.y + dy * speed * dt));
      state.targetX = state.x;
      state.targetY = state.y;
    } else {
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

    const meEl = byId('avatar-me');
    meEl.style.left = `${String(state.x)}%`;
    meEl.style.top = `${String(state.y)}%`;
    meEl.classList.toggle('walking', isWalking);
    if (moveDx < -0.1) meEl.classList.add('facing-left');
    else if (moveDx > 0.1) meEl.classList.remove('facing-left');

    // Reservation countdown (~1 in-game hour per party)
    let seatsDirty = false;
    for (let i = 0; i < state.seats.length; i += 1) {
      const s = state.seats[i];
      if (!s) continue;
      s.reservationSec -= dt;
      if (s.reservationSec < s.maxReservationSec * 0.45 && !s.lampRed) {
        s.lampRed = true;
        seatsDirty = true;
      }
      if (s.reservationSec <= 0) {
        toast(`${s.patron.name}'s 1-hour reservation ended!`);
        spawnPatron(i);
        seatsDirty = true;
      }
    }
    if (seatsDirty) renderSeats();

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
  state.rivalBuzz = 0;
  state.rivalBoardHour = -1;
  state.rivalScore = 0;
  state.vipSpawned = false;
  state.vipMultiplier = 1;
  state.vipServedCount = 0;
  state.achievements.clear();
  setCarry(null);

  byId('hud-me-name').textContent = state.playerName;
  byId('hud-rival-name').textContent =
    state.mode === 'bot' ? BOT_NAMES[state.botTier] : state.rivalName;
  byId('hud-mode').textContent = state.mode === 'bot' ? t('VS BOT') : t('LIVE 1V1');
  board.setMessage('WELCOME TO PINE&CO', '7PM - 2AM SHIFT', 'GANGNAM SEOUL', true);

  spawnPatron(0);
  spawnPatron(1);
  spawnPatron(2);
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

// Station interactions
byId('st-drink').addEventListener('click', (e) => {
  e.stopPropagation();
  walkTo(18, 26);
  setCarry('drink');
  const meImg = byImage('sprite-me');
  meImg.src = ASSETS.bartenderShake;
  window.setTimeout(() => {
    if (state.carrying === 'drink') meImg.src = ASSETS.bartenderGarnish;
  }, 550);
  toast('Shook & picked up Drink! Walk to a guest.');
});
byId('st-food').addEventListener('click', (e) => {
  e.stopPropagation();
  walkTo(80, 26);
  setCarry('food');
  toast('Picked up Food! Walk to a guest.');
});
byId('st-gacha').addEventListener('click', (e) => {
  e.stopPropagation();
  walkTo(14, 47);
  setCarry('game');
  toast('Grabbed Gacha/QR Game! Walk to a convinced guest.');
});
byId('st-water').addEventListener('click', (e) => {
  e.stopPropagation();
  walkTo(36, 26);
  state.buzz = Math.max(0, state.buzz - 40);
  toast(`💧 Drank water! Buzz now ${String(Math.round(state.buzz))}%`);
  updateHud();
});
byId('st-board').addEventListener('click', (e) => {
  e.stopPropagation();
  walkTo(56, 26);
  tryHonorBoard();
});
byId('flap-wrap').addEventListener('click', () => {
  if (state.running) tryHonorBoard();
});

byId('bar-floor').addEventListener('click', (e) => {
  const rect = byId('bar-floor').getBoundingClientRect();
  const px = ((e.clientX - rect.left) / rect.width) * 100;
  const py = ((e.clientY - rect.top) / rect.height) * 100;
  walkTo(px, py);
});

byId('btn-shot').addEventListener('click', takeShotWithGuest);
byId('btn-drop').addEventListener('click', () => {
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

window.addEventListener('keydown', (e) => {
  state.keys.add(e.code);
});
window.addEventListener('keyup', (e) => {
  state.keys.delete(e.code);
});
