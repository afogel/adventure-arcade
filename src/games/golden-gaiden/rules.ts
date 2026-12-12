// golden-gaiden: the rules, with no drawing or DOM, so a game can be played out in Node too.
//
// One year as Hiro, running a five-stool yakitori bar in Golden Gai, one month per turn. Each month you roll two
// dice and choose to move by one die or by both, round a ring of 24 alley squares; the square
// you land on happens (a good night, trouble, a shop, the neighbourhood association...). Then
// the bar closes the month: every stool earns money times ORDER, and the rent is paid.
//
// ORDER (0-10) is how well the house rules hold. It slips by one every month on its own, and
// every point under 6 turns two more squares of the alley into TROUBLE (shown as DRAMA). At 0 the police close
// the bar. Money under 0 when rent is due: evicted. Score: money at the end plus ORDER x 10k.
//
// All money is in thousands of yen (k).
import type { Level } from '../engine/arcade';
import { t } from './i18n';

export const MONTHS = 12;
export const ORDER_MAX = 10;
export const ORDER_CALM = 6; // at or above this, no square has gone wild
export const SEATS_START = 5;
export const SEATS_MAX = 9;
export const PER_SEAT = 16; // a stool's takings in a month, at ORDER 6
export const BAR_PAY = 15; // bottle-keep fees, every time you pass or land on your bar
export const ORDER_BONUS = 10; // per point of ORDER at the end
export const STORY_PAY = 6; // every DRAMA you deal with becomes an alley story: +4k sales a month for good

/** A difficulty: `n` is its name and `m` the score multiplier (see the engine's Level). */
export interface GameLevel extends Level {
  /** Money at the start (k). */
  money: number;
  /** Rent at the start (k a month). */
  rent: number;
  /** ORDER at the start. */
  order: number;
  /** Squares that are wild from the start, on top of those ORDER turns. */
  wild: number;
}

// difficulty: less money, higher rent, lower ORDER, and squares that start out wild
export const LEVELS: readonly [GameLevel, GameLevel, GameLevel] = [
  { n: t('TIPSY'), m: 1, money: 120, rent: 60, order: 7, wild: 0 },
  { n: t('SMASHED'), m: 1.5, money: 100, rent: 70, order: 6, wild: 2 },
  { n: t('WASTED'), m: 2, money: 90, rent: 85, order: 6, wild: 4 },
];

/* ---------- the board ---------- */

/** What a square does: your bar, regulars, trouble, a shop, the association, IOUs, luck. */
export type Kind = 'bar' | 'reg' | 'trb' | 'shop' | 'assoc' | 'tab' | 'luck';

export interface KindInfo {
  name: string;
  short: string;
  color: string;
}

export const KINDS: Readonly<Record<Kind, KindInfo>> = {
  bar: { name: t('HOME'), short: t('HOME'), color: '#ffd257' },
  reg: { name: t('CASH'), short: t('CASH'), color: '#4aa3ff' },
  trb: { name: t('DRAMA'), short: t('DRAMA'), color: '#ff4fd8' },
  shop: { name: t('SHOP'), short: t('SHOP'), color: '#ffb03a' },
  assoc: { name: t('RULES'), short: t('RULES'), color: '#5fd16f' },
  tab: { name: t('IOUS'), short: t('IOUS'), color: '#c58bff' },
  luck: { name: t('LUCKY'), short: t('LUCKY'), color: '#fff3dc' },
};
// clockwise from the top-left corner: 7 along the top, 5 down the right, 7 back along the
// bottom, 5 up the left
export const BOARD: readonly Kind[] = [
  'bar', 'reg', 'trb', 'shop', 'reg', 'assoc', 'trb',
  'luck', 'reg', 'trb', 'tab', 'shop',
  'trb', 'reg', 'assoc', 'trb', 'luck', 'shop', 'trb',
  'reg', 'tab', 'assoc', 'reg', 'shop',
]; // prettier-ignore
export const SQUARE_COUNT = BOARD.length;

/** The kind square `square` was printed with, before any ORDER trouble. */
export function printedKind(square: number): Kind {
  const kind = BOARD[square];
  if (kind === undefined) throw new Error(`Golden Gaiden: no square ${String(square)}`);
  return kind;
}

/** A cell of the 7x7 grid the ring is laid out on. */
export interface Cell {
  x: number;
  y: number;
}

/** Grid cell (0-6, 0-6) of square `square` on the 7x7 ring. */
export function cell(square: number): Cell {
  if (square <= 6) return { x: square, y: 0 };
  if (square <= 11) return { x: 6, y: square - 6 };
  if (square <= 18) return { x: 18 - square, y: 6 };
  return { x: 0, y: 24 - square };
}

/* Which squares go wild first as ORDER falls: the good nights first, the association last (so
   there is always a way back). Shuffled within each group at the start of a game. */
const WILD_GROUPS: readonly (readonly Kind[])[] = [['reg', 'luck'], ['tab', 'shop'], ['assoc']];

/** How many squares have gone wild at this ORDER. */
export function wildCount(game: GameState): number {
  return Math.min(
    game.wildOrder.length,
    Math.max(0, ORDER_CALM - game.order) * 2 + game.level.wild,
  );
}
/** What square `square` is now: its own kind, or 'trb' if it has gone wild. */
export function kindAt(game: GameState, square: number): Kind {
  const wildRank = game.wildOrder.indexOf(square);
  return wildRank !== -1 && wildRank < wildCount(game) ? 'trb' : printedKind(square);
}
export function isWild(game: GameState, square: number): boolean {
  return printedKind(square) !== 'trb' && kindAt(game, square) === 'trb';
}

/* ---------- upgrades ---------- */

/** The upgrades, in the order a shop considers them. */
export const UPGRADE_KEYS = [
  'stool',
  'rules',
  'bouncer',
  'karaoke',
  'ledger',
  'lease',
  'shelf',
] as const;
export type UpgradeKey = (typeof UPGRADE_KEYS)[number];

export interface Upgrade {
  name: string;
  /** Price (k). */
  cost: number;
  text: string;
}

export const UPGRADES: Readonly<Record<UpgradeKey, Upgrade>> = {
  stool: { name: t('EXTRA STOOL'), cost: 50, text: t('+1 stool: +16k sales a month') },
  rules: { name: t('HOUSE RULES SIGN'), cost: 60, text: t('ORDER no longer slips each month') },
  bouncer: { name: t('BOUNCER'), cost: 70, text: t('every DRAMA choice costs 1 less ORDER') },
  karaoke: { name: t('KARAOKE MACHINE'), cost: 80, text: t('sales x1.3, but -1 ORDER a month') },
  ledger: { name: t('DEBT COLLECTOR'), cost: 30, text: t('everyone who owes you pays up at IOUS') },
  lease: { name: t('RENT FREEZE'), cost: 90, text: t('the landlord can no longer raise the rent') },
  shelf: { name: t('BIGGER BOTTLE SHELF'), cost: 40, text: t('+25k more each time you pass HOME') },
};

/* ---------- effects ---------- */

/** A gamble: `probability` of the `win` effect, otherwise the `lose` one. */
export interface Chance {
  probability: number;
  win: Fx;
  lose: Fx;
}

/** What a square or a choice does. Absent fields change nothing. */
export interface Fx {
  /** Money (k). */
  money?: number;
  order?: number;
  /** Rent (k a month). */
  rent?: number;
  /** A new IOU: k owed to you. */
  iou?: number;
  seats?: number;
  chance?: Chance;
  /** The health inspector: +1 ORDER if ORDER is 5 or more, else -30k. */
  inspect?: boolean;
}

/** Who brought a trouble card: picks the face drawn on the card. */
export type Who =
  | 'salaryman'
  | 'broke'
  | 'students'
  | 'landlord'
  | 'neighbour'
  | 'mama'
  | 'tourist'
  | 'brawler'
  | 'suits'
  | 'singer'
  | 'inspector';

export interface CardOption {
  label: string;
  fx: Fx;
}

export interface Card {
  id: string;
  who: Who;
  title: string;
  text: string;
  opts: readonly CardOption[];
  /** How many copies go in the deck (default 1). */
  weight?: number;
  /** The landlord raising the rent: a RENT FREEZE answers it. */
  landlord?: boolean;
}

export interface LuckyEvent {
  title: string;
  text: string;
  fx: Fx;
}

/* ---------- trouble cards ----------
   fx: money (k), order, rent (k a month), iou (k owed to you), or chance: { probability, win, lose }.
   `who` picks the face drawn on the card. */
export const CARDS: readonly Card[] = [
  {
    id: 'sleeper',
    who: 'salaryman',
    title: t('SLEEPING SALARYMAN'),
    text: t('Asleep on your counter, snoring into the ice bucket.'),
    opts: [
      { label: t('Call him a taxi'), fx: { money: -5, order: 1 } },
      { label: t('Let him sleep'), fx: { order: -1 } },
      { label: t('Wake him, keep pouring'), fx: { money: 20, order: -2 } },
    ],
  },
  {
    id: 'wallet',
    who: 'broke',
    title: t('EMPTY WALLET'),
    text: t('His bill is 30k. His wallet holds one ticket stub.'),
    opts: [
      { label: t('He owes you (IOU)'), fx: { iou: 30 } },
      { label: t('He washes glasses all night'), fx: { order: 1 } },
      { label: t('Call the police'), fx: { money: -5, order: 2 } },
    ],
    weight: 2,
  },
  {
    id: 'dash',
    who: 'students',
    title: t('DINE AND DASH'),
    text: t('Three students ran up 24k and are edging toward the door.'),
    opts: [
      {
        label: t('Block the door'),
        fx: { chance: { probability: 0.5, win: { money: 24 }, lose: { order: -1 } } },
      },
      { label: t('Let them go, ban them'), fx: { order: 1 } },
      { label: t('They owe you (IOU)'), fx: { iou: 24 } },
    ],
    weight: 2,
  },
  {
    id: 'landlord',
    who: 'landlord',
    title: t('THE LANDLORD'),
    text: t('Rent is going up 10k a month. Unless...'),
    opts: [
      { label: t('Fine, pay it'), fx: { rent: 10 } },
      { label: t('Gift him good whisky'), fx: { money: -30 } },
      { label: t('Argue'), fx: { chance: { probability: 0.5, win: {}, lose: { rent: 20 } } } },
    ],
    landlord: true,
  },
  {
    id: 'owner',
    who: 'landlord',
    title: t('NEW BUILDING OWNER'),
    text: t('The building was sold. The new owner loves "market rates".'),
    opts: [
      { label: t('Pay the new rent'), fx: { rent: 20 } },
      { label: t('Pay a year up front'), fx: { money: -60 } },
      { label: t('Argue'), fx: { chance: { probability: 0.5, win: {}, lose: { rent: 30 } } } },
    ],
    landlord: true,
  },
  {
    id: 'roof',
    who: 'neighbour',
    title: t('NEXT DOOR, ON THE ROOF'),
    text: t("Next door's staff are singing enka on the roof. Again. At 3am."),
    opts: [
      { label: t('Complain to the alley meeting'), fx: { money: -5, order: 1 } },
      { label: t('Join the party'), fx: { money: 15, order: -2 } },
      { label: t('Close the window'), fx: { order: -1 } },
    ],
  },
  {
    id: 'ice',
    who: 'neighbour',
    title: t('THE ICE THIEF'),
    text: t("The bartender next door keeps 'borrowing' your ice. And your limes."),
    opts: [
      { label: t('Steal it all back'), fx: { money: 5, order: -1 } },
      { label: t('Buy him a drink, set rules'), fx: { money: -10, order: 1 } },
      { label: t('Report him'), fx: { money: -15, order: 2 } },
    ],
  },
  {
    id: 'mama',
    who: 'mama',
    title: t('THE MAMA-SAN OPPOSITE'),
    text: t('She is waving your customers into her bar. With a fan. Loudly.'),
    opts: [
      { label: t('Wave back harder'), fx: { money: 10, order: -1 } },
      { label: t('Send her a bottle'), fx: { money: -15, order: 1 } },
      { label: t('Ignore her'), fx: { money: -10 } },
    ],
  },
  {
    id: 'tour',
    who: 'tourist',
    title: t('TOUR GROUP'),
    text: t('Fourteen tourists want your stools. All of them. At once.'),
    opts: [
      { label: t('Cram them all in'), fx: { money: 45, order: -2 } },
      { label: t('Seat charge, a few at a time'), fx: { money: 20 } },
      { label: t('Sorry, regulars only'), fx: { order: 1 } },
    ],
  },
  {
    id: 'wrestling',
    who: 'brawler',
    title: t('THE GREAT DEBATE'),
    text: t('Two regulars are arguing about 80s pro wrestling. Fists are next.'),
    opts: [
      { label: t('Throw both out'), fx: { money: -20, order: 2 } },
      { label: t('Free round to calm down'), fx: { money: -10, order: 1 } },
      {
        label: t('Take bets'),
        fx: { chance: { probability: 0.5, win: { money: 30 }, lose: { money: -25, order: -2 } } },
      },
    ],
  },
  {
    id: 'suits',
    who: 'suits',
    title: t('SHINY SUITS'),
    text: t("Two men in shiny suits offer 'protection'. Monthly."),
    opts: [
      { label: t('Refuse'), fx: { chance: { probability: 0.5, win: {}, lose: { money: -30 } } } },
      { label: t('Pay them'), fx: { money: -20, order: -2 } },
      { label: t('Call the police'), fx: { money: -25, order: 1 } },
    ],
  },
  {
    id: 'toilet',
    who: 'salaryman',
    title: t('THE TOILET'),
    text: t('Someone flushed a whole oshibori towel. It is not going well.'),
    opts: [
      { label: t('Call a plumber'), fx: { money: -25 } },
      { label: t("'Out of order' sign"), fx: { order: -1 } },
      {
        label: t('Fix it yourself'),
        fx: { chance: { probability: 0.5, win: {}, lose: { money: -40, order: -1 } } },
      },
    ],
  },
  {
    id: 'singer',
    who: 'singer',
    title: t('THE 3AM SINGER'),
    text: t('A regular insists on singing to the whole alley.'),
    opts: [
      { label: t('Hand him a microphone'), fx: { money: 15, order: -1 } },
      { label: t('Walk him home'), fx: { money: -5, order: 1 } },
      { label: t('Ignore him'), fx: { order: -1 } },
    ],
  },
  {
    id: 'inspector',
    who: 'inspector',
    title: t('SURPRISE INSPECTION'),
    text: t('A health inspector at the door, clipboard first.'),
    opts: [
      { label: t('Show him around'), fx: { inspect: true } },
      { label: t('Close early tonight'), fx: { money: -15 } },
    ],
  },
];

/* Lucky squares: one of these, at random. */
export const LUCKY: readonly LuckyEvent[] = [
  { title: t('TV CREW'), text: t('A late-night show films in your bar.'), fx: { money: 40, order: -1 } },
  { title: t('A NOVELIST'), text: t('A famous novelist adopts your corner stool.'), fx: { money: 20, order: 1 } },
  { title: t('HANAZONO FESTIVAL'), text: t('The shrine festival spills into the alleys.'), fx: { money: 35 } },
  { title: t('OLD REGULAR'), text: t('A regular comes back from Osaka and pays for his kept bottle.'), fx: { money: 25 } },
  { title: t('ARIEL & ARIELLE'), text: t('Your two favourite travellers order every skewer on the menu. Twice.'), fx: { money: 30, order: 1 } },
  { title: t('QUIET WEEK'), text: t('Rain all week. Only the regulars come. Bliss.'), fx: { order: 2 } },
]; // prettier-ignore

/* ---------- a game ---------- */

/** A random number in [0, 1), like Math.random (a seeded one in tests). */
export type Random = () => number;

/** How a game ended: the whole year, closed by the police, or evicted. */
export type Ending = 'year' | 'shut' | 'evicted';

export interface Stats {
  troubles: number;
  tabsPaid: number;
  tabsLost: number;
  rentRises: number;
  takings: number;
}

/** The whole state of a game. */
export interface GameState {
  level: GameLevel;
  /** 1-12. */
  month: number;
  /** The square Hiro stands on. */
  pos: number;
  money: number;
  order: number;
  seats: number;
  rent: number;
  /** What each IOU is for (k). */
  ious: number[];
  /** DRAMAs dealt with: each adds STORY_PAY to the sales. */
  stories: number;
  owned: Partial<Record<UpgradeKey, true>>;
  /** Squares in the order they go wild as ORDER falls. */
  wildOrder: number[];
  /** Trouble cards still to draw (indexes into CARDS), drawn from the end. */
  deck: number[];
  over: Ending | null;
  stats: Stats;
}

/** A shuffled copy of `list` (Fisher-Yates, from the end). */
function shuffled<T extends string | number>(list: readonly T[], random: Random): T[] {
  const copy = list.slice();
  for (let index = copy.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = copy[index];
    const other = copy[swapIndex];
    if (current === undefined || other === undefined) continue;
    copy[index] = other;
    copy[swapIndex] = current;
  }
  return copy;
}

export function newGame(level: GameLevel, random: Random): GameState {
  const wildOrder: number[] = [];
  WILD_GROUPS.forEach(function (kinds) {
    const group: number[] = [];
    BOARD.forEach(function (kind, square) {
      if (kinds.includes(kind)) group.push(square);
    });
    shuffled(group, random).forEach(function (square) {
      wildOrder.push(square);
    });
  });
  return {
    level: level,
    month: 1,
    pos: 0,
    money: level.money,
    order: level.order,
    seats: SEATS_START,
    rent: level.rent,
    ious: [],
    stories: 0,
    owned: {},
    wildOrder: wildOrder,
    deck: [],
    over: null,
    stats: { troubles: 0, tabsPaid: 0, tabsLost: 0, rentRises: 0, takings: 0 },
  };
}

export function orderFactor(game: GameState): number {
  return 0.4 + 0.1 * game.order;
}
/** This month's takings if the bar closed now. */
export function takings(game: GameState): number {
  return Math.round(
    (game.seats * PER_SEAT + game.stories * STORY_PAY) *
      orderFactor(game) *
      (game.owned.karaoke === true ? 1.3 : 1),
  );
}
export function regularsPay(game: GameState): number {
  return Math.round(game.seats * 7 * orderFactor(game));
}
/** How much ORDER slips at the end of a month. */
export function drift(game: GameState): number {
  return (game.owned.rules === true ? 0 : 1) + (game.owned.karaoke === true ? 1 : 0);
}
export function barPay(game: GameState): number {
  return BAR_PAY + (game.owned.shelf === true ? 25 : 0);
}

/** One way to move this roll: "3", "5" or "3+5", and how many squares that is. */
export interface Move {
  label: string;
  steps: number;
}

/** The three moves for a roll: each die alone and both together (fewer when they coincide). */
export function moves(firstDie: number, secondDie: number): Move[] {
  const all = [
    { label: String(firstDie), steps: firstDie },
    { label: String(secondDie), steps: secondDie },
    { label: String(firstDie) + '+' + String(secondDie), steps: firstDie + secondDie },
  ];
  // keep only the first move of each length
  return all.filter(function (move, index) {
    return (
      all.findIndex(function (other) {
        return other.steps === move.steps;
      }) === index
    );
  });
}

/** fx with the bouncer's discount applied (on TROUBLE cards only). */
export function adjusted(game: GameState, fx: Fx, trouble: boolean): Fx {
  const out = Object.assign({}, fx);
  if (trouble && game.owned.bouncer === true && out.order !== undefined && out.order < 0)
    out.order += 1;
  if (out.chance) {
    out.chance = {
      probability: out.chance.probability,
      win: adjusted(game, out.chance.win, trouble),
      lose: adjusted(game, out.chance.lose, trouble),
    };
  }
  if (out.rent !== undefined && out.rent !== 0 && game.owned.lease === true) out.rent = 0;
  return out;
}

/** What `apply` did: the effect that happened, and whether a gamble (or inspection) was won. */
export interface Applied {
  fx: Fx;
  won: boolean | null;
}

/** Applies fx to the game; returns the fx that happened (the chance resolved) and whether it won. */
export function apply(game: GameState, fx: Fx, random: Random): Applied {
  let won: boolean | null = null;
  let real = fx;
  if (fx.chance) {
    won = random() < fx.chance.probability;
    real = won ? fx.chance.win : fx.chance.lose;
  }
  if (fx.inspect === true) {
    real = game.order >= 5 ? { order: 1 } : { money: -30 };
    won = game.order >= 5;
  }
  if (real.money !== undefined && real.money !== 0) game.money += real.money;
  if (real.order !== undefined && real.order !== 0)
    game.order = Math.max(0, Math.min(ORDER_MAX, game.order + real.order));
  if (real.rent !== undefined && real.rent !== 0) {
    game.rent += real.rent;
    game.stats.rentRises++;
  }
  if (real.iou !== undefined && real.iou !== 0) game.ious.push(real.iou);
  if (real.seats !== undefined && real.seats !== 0)
    game.seats = Math.min(SEATS_MAX, game.seats + real.seats);
  if (game.order <= 0) game.over = 'shut';
  return { fx: real, won: won };
}

export function drawCard(game: GameState, random: Random): Card {
  if (game.deck.length === 0) {
    const pile: number[] = [];
    CARDS.forEach(function (card, cardIndex) {
      for (let copy = 0; copy < (card.weight ?? 1); copy++) pile.push(cardIndex);
    });
    game.deck = shuffled(pile, random);
  }
  game.stats.troubles++;
  game.stories++;
  const card = CARDS[game.deck.pop() ?? -1];
  if (card === undefined) throw new Error('Golden Gaiden: the trouble deck is empty');
  return card;
}

/** Upgrades on offer at a shop: three you can still buy, at random. */
export function shopOffers(game: GameState, random: Random): UpgradeKey[] {
  const buyable = UPGRADE_KEYS.filter(function (key) {
    return key === 'stool' ? game.seats < SEATS_MAX : game.owned[key] !== true;
  });
  return shuffled(buyable, random).slice(0, 3);
}
export function buy(game: GameState, key: UpgradeKey): boolean {
  const upgrade = UPGRADES[key];
  if (game.money < upgrade.cost) return false;
  game.money -= upgrade.cost;
  if (key === 'stool') game.seats = Math.min(SEATS_MAX, game.seats + 1);
  else game.owned[key] = true;
  return true;
}

/** How one IOU went at the IOUS square. */
export interface TabResult {
  owed: number;
  paid: boolean;
  got: number;
}

/** TAB square: every tab is either paid back with interest (x1.5) or skips town. */
export function collectTabs(game: GameState, random: Random): TabResult[] {
  const results = game.ious.map(function (owed) {
    // the debt collector never fails; otherwise 6 in 10 pay
    const paid = game.owned.ledger === true || random() < 0.6;
    if (paid) {
      game.money += Math.round(owed * 1.5);
      game.stats.tabsPaid++;
    } else game.stats.tabsLost++;
    return { owed: owed, paid: paid, got: paid ? Math.round(owed * 1.5) : 0 };
  });
  game.ious = [];
  return results;
}

/** The month's closing: what came in, what went out, and the money after. */
export interface Ledger {
  takings: number;
  rent: number;
  drift: number;
  money: number;
}

/** Closing time at the end of the month: takings, rent, ORDER slips. Returns the ledger. */
export function closeMonth(game: GameState): Ledger {
  const monthTakings = takings(game);
  const orderDrift = drift(game);
  game.money += monthTakings - game.rent;
  game.stats.takings += monthTakings;
  game.order = Math.max(0, game.order - orderDrift);
  const out = { takings: monthTakings, rent: game.rent, drift: orderDrift, money: game.money };
  if (game.money < 0) game.over = 'evicted';
  else if (game.order <= 0) game.over = 'shut';
  else if (game.month >= MONTHS) game.over = 'year';
  else game.month++;
  return out;
}

/** True once the game has ended, one way or another. */
export function isOver(game: GameState): boolean {
  return game.over !== null;
}

/** The final score, before the level's multiplier. */
export function baseScore(game: GameState): number {
  if (game.over === 'evicted') return 0;
  const money = Math.max(0, game.money);
  if (game.over === 'shut') return Math.round(money / 2);
  return money + game.order * ORDER_BONUS;
}
