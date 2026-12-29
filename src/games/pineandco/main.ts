/**
 * Pine & Co: Seoul Rush — Head-to-head bartender game for Gangnam's Pine & Co speakeasy.
 * Uses the shared engine `arcade.ts` for scores/navigation and `h2h.ts` for live WebRTC 1v1 races.
 * Features the authentic 6x22 rainbow-bordered mechanical split-flap board that animates whenever
 * a new achievement is unlocked, plus the iconic flip-lamp service light (guests turn the amber
 * lamp upside-down to RED when asking for service).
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

interface Ingredient {
  id: string;
  name: string;
  kr: string;
  icon: string;
}

interface Drink {
  id: string;
  name: string;
  kr: string;
  price: string;
  points: number;
  method: 'flame' | 'shake' | 'stir';
  ingredients: [string, string, string];
  tag: string;
  note: string;
}

interface Patron {
  id: string;
  name: string;
  vibe: string;
  avatar: string;
  patience: number;
  wantsGame: boolean;
}

interface BarGame {
  id: string;
  name: string;
  icon: string;
  bonus: number;
  tip: string;
}

interface Seat {
  isVip: boolean;
  needsBriefing: boolean;
  /** Guests flip their table lamp upside-down (red) to request service. */
  lampRed: boolean;
  patron: Patron;
  drink: Drink;
  game: BarGame | null;
  maxPatience: number;
  patienceLeft: number;
}

const INGREDIENTS: Ingredient[] = [
  { id: 'nuruk', name: 'Nuruk', kr: '누룩', icon: '🌾' },
  { id: 'whisky', name: 'Whisky', kr: '위스키', icon: '🥃' },
  { id: 'barley', name: 'Flame', kr: '보리불', icon: '🔥' },
  { id: 'tequila', name: 'Tequila', kr: '데킬라', icon: '🌵' },
  { id: 'kimchi', name: 'Kimchi', kr: '백김치', icon: '🥬' },
  { id: 'sweetpotato', name: 'Goguma', kr: '고구마', icon: '🍠' },
  { id: 'corn', name: 'Corn Milk', kr: '옥수수', icon: '🌽' },
  { id: 'citrus', name: 'Citrus', kr: '유자', icon: '🍋' },
  { id: 'soboro', name: 'Soboro', kr: '소보로', icon: '🥐' },
  { id: 'cacao', name: 'Cacao', kr: '카카오', icon: '🍫' },
  { id: 'rosemary', name: 'Rosemary', kr: '로즈마리', icon: '🌿' },
  { id: 'ginger', name: 'Ginger', kr: '생강꿀', icon: '🍯' },
  { id: 'hops', name: 'Hops', kr: '홉', icon: '🍺' },
  { id: 'yogurt', name: 'Yogurt', kr: '요거트', icon: '🥛' },
  { id: 'omija', name: 'Omija', kr: '오미자', icon: '🫐' },
  { id: 'sorbet', name: 'Sorbet', kr: '소르베', icon: '❄️' },
];

const DEFAULT_DRINK: Drink = {
  id: 'nuruk',
  name: 'Nuruk',
  kr: '누룩',
  price: '₩26,000',
  points: 180,
  method: 'flame',
  ingredients: ['nuruk', 'whisky', 'barley'],
  tag: 'Signature',
  note: 'Toasted barley highball with blue-flame aroma bowl.',
};

const DRINKS: Drink[] = [
  DEFAULT_DRINK,
  {
    id: 'any-love-corn',
    name: 'Any Love Corn',
    kr: '옥수수',
    price: '₩26,000',
    points: 170,
    method: 'shake',
    ingredients: ['tequila', 'corn', 'citrus'],
    tag: 'Adventurous',
    note: 'Roasted corn milk & tequila topped with edible citrus ants.',
  },
  {
    id: 'kimchi',
    name: 'Kimchi Cocktail',
    kr: '김치',
    price: '₩26,000',
    points: 175,
    method: 'shake',
    ingredients: ['tequila', 'kimchi', 'sweetpotato'],
    tag: 'Seoul Classic',
    note: 'Clip-garnished clear-ice highball with squeeze-bottle foam.',
  },
  {
    id: 'soboro',
    name: 'Soboro',
    kr: '소보로',
    price: '₩25,000',
    points: 165,
    method: 'stir',
    ingredients: ['whisky', 'soboro', 'cacao'],
    tag: 'Bakery Twist',
    note: 'Seoul bakery Boulevardier with nutty soboro streusel.',
  },
  {
    id: 'bada',
    name: 'Bada',
    kr: '바다',
    price: '₩26,000',
    points: 160,
    method: 'flame',
    ingredients: ['tequila', 'rosemary', 'ginger'],
    tag: 'Smoky Sour',
    note: 'Smoked rosemary tequila & ginger honey.',
  },
  {
    id: 'hop-tini',
    name: 'Hop-Tini',
    kr: '홉티니',
    price: '₩26,000',
    points: 155,
    method: 'stir',
    ingredients: ['hops', 'citrus', 'yogurt'],
    tag: 'Crisp',
    note: 'Clarified hop martini on a black coaster with red pine tab.',
  },
  {
    id: 'omija',
    name: 'Omija Royal',
    kr: '오미자',
    price: '₩120,000',
    points: 260,
    method: 'stir',
    ingredients: ['omija', 'nuruk', 'barley'],
    tag: 'Collector',
    note: 'Rare five-flavor Korean magnolia berry centerpiece.',
  },
  {
    id: 'yogurt',
    name: 'Yogurt',
    kr: '요거트',
    price: '₩26,000',
    points: 150,
    method: 'shake',
    ingredients: ['yogurt', 'citrus', 'sorbet'],
    tag: 'Welcome',
    note: 'Cultured yogurt sour finished with LN2 wine sorbet.',
  },
];

const DEFAULT_PATRON: Patron = {
  id: 'minji',
  name: 'Min-ji',
  vibe: 'Seoul Regular',
  avatar: '👩🏻‍💼',
  patience: 32,
  wantsGame: true,
};

const PATRONS: Patron[] = [
  DEFAULT_PATRON,
  {
    id: 'hyun',
    name: 'Hyun-woo',
    vibe: 'Date Night',
    avatar: '🧑🏻‍🎨',
    patience: 30,
    wantsGame: false,
  },
  { id: 'hana', name: 'Hana', vibe: 'After Work', avatar: '👩🏻', patience: 31, wantsGame: true },
  { id: 'juno', name: 'Juno', vibe: 'Cocktail Nerd', avatar: '🧔🏻', patience: 29, wantsGame: true },
  { id: 'sora', name: 'Sora', vibe: 'Apgujeong', avatar: '👩🏻‍🎤', patience: 28, wantsGame: false },
];

const DEFAULT_GAME: BarGame = {
  id: 'gacha',
  name: 'Pine Gacha',
  icon: '🎰',
  bonus: 140,
  tip: 'Cranked the merch-wall gacha!',
};

const BAR_GAMES: BarGame[] = [
  DEFAULT_GAME,
  {
    id: 'qr',
    name: 'PLAY OUR MENU QR',
    icon: '🕹️',
    bonus: 120,
    tip: 'Guided guests via the amber-lamp QR menu!',
  },
  {
    id: 'dice',
    name: 'High-Low Dice',
    icon: '🎲',
    bonus: 135,
    tip: 'Rolled Gangnam High-Low!',
  },
];

const DEFAULT_BRIEFING = {
  q: '“We just landed with suitcases — where should we sit?”',
  ok: 'Check bags by the checkered door & sit at the ㅍ counter!',
  bad: 'Leave them blocking the dark stairwell.',
  tip: 'Luggage goes safely in the checkered vestibule; guests sit along the P-shaped counter.',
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
    q: '“Why does the menu mention ants & white kimchi?”',
    ok: 'Lab-crafted Korean twists: citrus ants & sweet potato foam!',
    bad: 'A typo on the menu.',
    tip: 'Pine & Co pairs rotovap science with playful Korean pantry flavors.',
  },
  {
    q: '“Why did that table flip their lamp upside-down so it glows red?”',
    ok: 'That’s how you call a bartender over at Pine & Co!',
    bad: 'The power went out in Gangnam.',
    tip: 'Guests flip their glowing amber lamp upside-down to red to summon service — tap them to flip it back!',
  },
];

const RAINBOW = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7', '#ec4899'];

const BOTS = {
  easy: { name: 'Rookie Min', interval: 5200, mult: 0.85 },
  normal: { name: 'Bartender Patt', interval: 3600, mult: 1.05 },
  pro: { name: 'Master Joe', interval: 2600, mult: 1.25 },
} as const;

type BotTier = keyof typeof BOTS;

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
        const delay = (idx * 8 + c) * 26;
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

let audioCtx: AudioContext | null = null;
function beep(freq: number, dur = 0.09, type: OscillatorType = 'triangle', gain = 0.06): void {
  try {
    audioCtx ??= new AudioContext();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(g);
    g.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur + 0.02);
  } catch {
    /* audio optional */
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
  score: 0,
  streak: 1,
  drinksServed: 0,
  gamesIntro: 0,
  shotsTaken: 0,
  perfects: 0,
  shotCharge: 35,
  rivalScore: 0,
  seats: [null, null, null] as (Seat | null)[],
  selectedSeat: 0 as number | null,
  selectedIng: [] as string[],
  vipSpawned: false,
  vipServed: false,
  techActive: false,
  needlePos: 0,
  needleDir: 1,
  needleRaf: 0,
  tickId: 0,
  botId: 0,
  syncId: 0,
  achievements: new Set<string>(),
  selfReady: false,
};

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
  }, 1600);
}

function unlockAchievement(id: string, l1: string, l2: string, l3: string): void {
  if (state.achievements.has(id)) return;
  state.achievements.add(id);
  board.setMessage(l1, l2, l3, true);
  beep(880, 0.14, 'triangle', 0.08);
  beep(1320, 0.18, 'sine', 0.06);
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
              ? 'Live relay fallback active'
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
  const game =
    patron.wantsGame || state.rng() < 0.35
      ? (BAR_GAMES[Math.floor(state.rng() * BAR_GAMES.length)] ?? null)
      : null;
  state.seats[idx] = {
    isVip: false,
    needsBriefing: false,
    lampRed: true, // Flipped upside-down glowing red when requesting service!
    patron,
    drink,
    game,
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
    patron: {
      id: 'ariels',
      name: 'Ariel & Arielle',
      vibe: '✈️ Fresh from Airport',
      avatar: '🧳',
      patience: 48,
      wantsGame: true,
    },
    drink: DEFAULT_DRINK,
    game: DEFAULT_GAME,
    maxPatience: 48,
    patienceLeft: 48,
  };
  unlockAchievement('vip-arrive', 'VIP ARRIVAL', 'HAPPY HONEYMOON', 'ARIELS HAVE LANDED');
  byId('ticker').textContent =
    '🔴 Red lamp at VIP seat! Ariel & Arielle arrived with suitcases — tap to flip lamp & seat!';
  renderSeats();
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
    const lampClass = seat.lampRed ? 'table-lamp red' : 'table-lamp';
    const orderLabel = seat.needsBriefing
      ? '🔴 Tap to flip lamp, seat & explain Korea!'
      : `${seat.drink.name} (${seat.drink.kr})${seat.game ? ` · ${seat.game.icon}` : ''}`;
    btn.innerHTML = `
      <div class="patron-top">
        <span class="lamp-indicator">
          <span class="${lampClass}" title="${seat.lampRed ? 'Service requested (red lamp)' : 'Lamp upright (being served)'}"></span>
          ${seat.patron.avatar} ${seat.patron.name}
        </span>
        <span style="font-size:11px;color:var(--muted)">${seat.drink.price}</span>
      </div>
      <div class="order-text">${orderLabel}</div>
      <div class="patience"><div class="patience-fill" style="width:${String(pct)}%"></div></div>
    `;
    btn.addEventListener('click', () => {
      if (state.techActive) return;
      // Flip the red service lamp back upright to warm amber!
      if (seat.lampRed) {
        seat.lampRed = false;
        beep(640, 0.06, 'triangle', 0.05);
      }
      if (seat.isVip && seat.needsBriefing) {
        openVipModal(idx);
        return;
      }
      state.selectedSeat = idx;
      state.selectedIng = [];
      renderSeats();
      renderStation();
    });
    el.appendChild(btn);
  });

  const shotBtn = byButton('btn-shot');
  shotBtn.disabled = !state.running || state.shotCharge < 100;
  byId('shot-pct').textContent = `${String(Math.floor(state.shotCharge))}%`;
  const active = state.selectedSeat !== null ? state.seats[state.selectedSeat] : null;
  byButton('btn-game').disabled = !state.running || !active?.game || active.needsBriefing;
}

function renderStation(): void {
  const seat = state.selectedSeat !== null ? state.seats[state.selectedSeat] : null;
  const pills = byId('recipe-pills');
  const slots = byId('mix-slots');
  const grid = byId('ing-grid');

  if (!seat || seat.needsBriefing) {
    byId('drink-tag').textContent = 'SELECT A GUEST';
    byId('drink-name').textContent = 'Tap a Red-Lamp Patron';
    pills.innerHTML = '';
    slots.innerHTML =
      '<div class="mix-slot">1</div><div class="mix-slot">2</div><div class="mix-slot">3</div>';
  } else {
    byId('drink-tag').textContent = `${seat.drink.tag} · ${seat.drink.method.toUpperCase()}`;
    byId('drink-name').textContent = `${seat.drink.name} (${seat.drink.kr})`;
    byId('drink-note').textContent = seat.drink.note;
    pills.innerHTML = seat.drink.ingredients
      .map((id) => {
        const ing = INGREDIENTS.find((x) => x.id === id);
        const ok = state.selectedIng.includes(id);
        return `<span class="pill${ok ? ' ok' : ''}">${ing?.icon ?? ''} ${ing?.name ?? id}</span>`;
      })
      .join('');
    slots.innerHTML = [0, 1, 2]
      .map((i) => {
        const id = state.selectedIng[i];
        const ing = id !== undefined && id !== '' ? INGREDIENTS.find((x) => x.id === id) : null;
        return ing
          ? `<div class="mix-slot filled">${ing.icon} ${ing.name}</div>`
          : `<div class="mix-slot">${String(i + 1)}</div>`;
      })
      .join('');
  }

  const needed = new Set(seat && !seat.needsBriefing ? seat.drink.ingredients : []);
  grid.innerHTML = '';
  for (const ing of INGREDIENTS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ing-btn' + (needed.has(ing.id) ? ' needed' : '');
    b.innerHTML = `<span>${ing.icon}</span><strong>${ing.name}</strong>`;
    b.addEventListener('click', () => {
      pickIngredient(ing.id);
    });
    grid.appendChild(b);
  }
}

function pickIngredient(id: string): void {
  if (!state.running || state.pausedModal || state.techActive) return;
  const seat = state.selectedSeat !== null ? state.seats[state.selectedSeat] : null;
  if (!seat || seat.needsBriefing) return;
  if (state.selectedIng.includes(id)) return;
  if (!seat.drink.ingredients.includes(id)) {
    beep(180, 0.14, 'sawtooth', 0.05);
    toast('Wrong ingredient!');
    state.streak = 1;
    return;
  }
  beep(520, 0.07, 'sine', 0.05);
  state.selectedIng.push(id);
  renderStation();
  if (state.selectedIng.length === 3) startTechnique(seat);
}

function startTechnique(seat: Seat): void {
  state.techActive = true;
  state.needlePos = 0;
  state.needleDir = 1;
  byId('tech-box').hidden = false;
  byId('tech-title').textContent =
    seat.drink.method === 'flame'
      ? '🔥 Flame the Barley Bowl!'
      : seat.drink.method === 'shake'
        ? '🍸 Hard-Shake!'
        : '🥄 Silky Stir!';
  const step = (): void => {
    if (!state.techActive) return;
    state.needlePos += state.needleDir * 1.65;
    if (state.needlePos >= 100 || state.needlePos <= 0) state.needleDir *= -1;
    const clamped = Math.max(0, Math.min(100, state.needlePos));
    byId('needle').style.left = `calc(${String(clamped)}% - 2px)`;
    state.needleRaf = requestAnimationFrame(step);
  };
  state.needleRaf = requestAnimationFrame(step);
}

function lockTechnique(): void {
  if (!state.techActive || state.selectedSeat === null) return;
  const idx = state.selectedSeat;
  const seat = state.seats[idx];
  state.techActive = false;
  cancelAnimationFrame(state.needleRaf);
  byId('tech-box').hidden = true;
  if (!seat) return;

  const perfect = state.needlePos >= 36 && state.needlePos <= 64;
  let pts = seat.drink.points;
  if (perfect) {
    pts = Math.round(pts * 1.45);
    state.perfects += 1;
  }
  if (seat.isVip) {
    pts += 300;
    state.vipServed = true;
    unlockAchievement('vip-served', 'HONEYMOON POUR', 'FLAMING NURUK', 'ARIELS LOVE IT!');
  }
  const gained = Math.round(pts * (1 + (state.streak - 1) * 0.25));
  state.score += gained;
  state.drinksServed += 1;
  state.streak = Math.min(5, state.streak + 1);
  state.shotCharge = Math.min(100, state.shotCharge + (perfect ? 38 : 26));
  beep(880, 0.16, 'sine', 0.08);
  toast(perfect ? `PERFECT! +${String(gained)}` : `Served! +${String(gained)}`);

  if (state.drinksServed === 1) {
    unlockAchievement('first-pour', 'ACHIEVEMENT', 'FIRST POUR', 'GANGNAM OPENED');
  } else if (state.drinksServed >= 5) {
    unlockAchievement('five-drinks', 'ACHIEVEMENT', 'FIVE STAR BAR', 'SHAKING HOT!');
  }
  if (state.perfects >= 3) {
    unlockAchievement('flame-master', 'ACHIEVEMENT', 'BARLEY FLAME', 'MASTER MIXER!');
  }

  if (state.mode === 'pvp') {
    h2h.sendGameEvent({ kind: 'sync', score: state.score, drinks: state.drinksServed });
  }
  state.selectedIng = [];
  spawnPatron(idx);
  updateHud();
  renderSeats();
  renderStation();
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
        state.score += 220;
        state.shotCharge = Math.min(100, state.shotCharge + 35);
        unlockAchievement('korea-guide', 'ACHIEVEMENT', 'KOREA GUIDE', 'VIP SEATED +220');
      }
      byId('vip-tip').textContent = q.tip;
      byId('vip-tip').hidden = false;
      opts.innerHTML = '';
      const go = document.createElement('button');
      go.type = 'button';
      go.className = 'btn btn-amber';
      go.textContent = 'Seat Them & Mix Nuruk →';
      go.addEventListener('click', () => {
        byId('vip-modal').hidden = true;
        state.pausedModal = false;
        const s = state.seats[idx];
        if (s) s.needsBriefing = false;
        state.selectedSeat = idx;
        state.selectedIng = [];
        updateHud();
        renderSeats();
        renderStation();
      });
      opts.appendChild(go);
    });
    opts.appendChild(b);
  }
  byId('vip-modal').hidden = false;
}

function updateHud(): void {
  byId('hud-me-score').textContent = String(state.score);
  byId('hud-rival-score').textContent = String(state.rivalScore);
  const s = Math.max(0, Math.ceil(state.timeLeft));
  const mins = String(Math.floor(s / 60)).padStart(2, '0');
  const secs = String(s % 60).padStart(2, '0');
  byId('hud-timer').textContent = `${mins}:${secs}`;
  const max = Math.max(1200, state.score, state.rivalScore);
  byId('hud-me-bar').style.width = `${String(Math.min(100, (state.score / max) * 100))}%`;
  byId('hud-rival-bar').style.width = `${String(Math.min(100, (state.rivalScore / max) * 100))}%`;
}

function stopLoops(): void {
  window.clearInterval(state.tickId);
  window.clearTimeout(state.botId);
  window.clearInterval(state.syncId);
  cancelAnimationFrame(state.needleRaf);
}

function startMatch(): void {
  stopLoops();
  state.playerName = getName();
  state.timeLeft = state.duration;
  state.running = true;
  state.pausedModal = false;
  state.score = 0;
  state.rivalScore = 0;
  state.streak = 1;
  state.drinksServed = 0;
  state.gamesIntro = 0;
  state.shotsTaken = 0;
  state.perfects = 0;
  state.shotCharge = 35;
  state.vipSpawned = false;
  state.vipServed = false;
  state.achievements.clear();
  state.selectedIng = [];
  state.techActive = false;
  byId('tech-box').hidden = true;
  byId('hud-me-name').textContent = state.playerName;
  byId('hud-rival-name').textContent =
    state.mode === 'bot' ? BOTS[state.botTier].name : state.rivalName;
  byId('hud-mode').textContent = state.mode === 'bot' ? t('VS BOT') : t('LIVE 1V1');
  board.setMessage('WELCOME TO PINE&CO', 'HAPPY HONEYMOON', 'ARIELS', true);

  spawnPatron(0);
  spawnPatron(1);
  spawnPatron(2);
  state.selectedSeat = 0;
  if (state.seats[0]) state.seats[0].lampRed = false;
  renderSeats();
  renderStation();
  updateHud();
  showScreen('game');
  reportPlaying(true);

  state.tickId = window.setInterval(() => {
    if (!state.running) return;
    state.timeLeft -= 0.25;
    if (!state.vipSpawned && state.timeLeft <= state.duration - 20) spawnVip();
    if (!state.pausedModal) {
      state.seats.forEach((s, i) => {
        if (!s) return;
        s.patienceLeft -= 0.25;
        if (s.patienceLeft < s.maxPatience * 0.55) s.lampRed = true;
        if (s.patienceLeft <= 0) {
          if (s.isVip) s.patienceLeft = 20;
          else spawnPatron(i);
        }
      });
    }
    if (state.timeLeft <= 0) finishMatch();
    updateHud();
    renderSeats();
  }, 250);

  if (state.mode === 'bot') scheduleBot();
  else {
    state.syncId = window.setInterval(() => {
      if (state.running) h2h.sendGameEvent({ kind: 'sync', score: state.score });
    }, 900);
  }
}

function scheduleBot(): void {
  const bot = BOTS[state.botTier];
  state.botId = window.setTimeout(() => {
    if (!state.running) return;
    state.rivalScore += Math.round((130 + state.rng() * 70) * bot.mult);
    updateHud();
    scheduleBot();
  }, bot.interval);
}

function finishMatch(): void {
  state.running = false;
  stopLoops();
  reportPlaying(false);
  reportScore(state.score);
  const won = state.score >= state.rivalScore;
  if (won) unlockAchievement('champ', 'CHAMPION', 'GANGNAM WINNER', 'GEONBAE!');
  byId('res-title').textContent = won ? 'You Won the Night!' : `${state.rivalName} Wins!`;
  byId('res-me-name').textContent = state.playerName;
  byId('res-me-score').textContent = String(state.score);
  byId('res-rival-name').textContent =
    state.mode === 'bot' ? BOTS[state.botTier].name : state.rivalName;
  byId('res-rival-score').textContent = String(state.rivalScore);
  byId('res-ach').textContent = `Achievements unlocked: ${String(state.achievements.size)}`;
  showScreen('results');
}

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

byId('btn-clear').addEventListener('click', () => {
  if (!state.techActive) {
    state.selectedIng = [];
    renderStation();
  }
});

byId('btn-tech-hit').addEventListener('click', lockTechnique);

byId('btn-shot').addEventListener('click', () => {
  if (!state.running || state.shotCharge < 100) return;
  state.shotCharge = 0;
  state.shotsTaken += 1;
  state.score += 180;
  state.streak = Math.min(5, state.streak + 1);
  unlockAchievement('geonbae', 'GEONBAE!', 'CHEERS GANGNAM', 'SHOT TAKEN +180');
  if (state.mode === 'pvp') h2h.sendGameEvent({ kind: 'shot', score: state.score });
  updateHud();
  renderSeats();
});

byId('btn-game').addEventListener('click', () => {
  const s = state.selectedSeat !== null ? state.seats[state.selectedSeat] : null;
  if (!s?.game || s.needsBriefing) return;
  state.score += s.game.bonus;
  state.gamesIntro += 1;
  state.shotCharge = Math.min(100, state.shotCharge + 30);
  byId('ticker').textContent = `${s.game.icon} ${s.game.tip} (+${String(s.game.bonus)})`;
  s.game = null;
  unlockAchievement('game-host', 'ACHIEVEMENT', 'GAME MASTER', 'GACHA & QR MENU');
  updateHud();
  renderSeats();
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
  if (e.code === 'Space' && state.techActive) {
    e.preventDefault();
    lockTechnique();
  }
});
