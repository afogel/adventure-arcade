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

export const MONTHS = 12;
export const ORDER_MAX = 10;
export const ORDER_CALM = 6; // at or above this, no square has gone wild
export const SEATS_START = 5;
export const SEATS_MAX = 9;
export const PER_SEAT = 16; // a stool's takings in a month, at ORDER 6
export const BAR_PAY = 15; // bottle-keep fees, every time you pass or land on your bar
export const ORDER_BONUS = 10; // per point of ORDER at the end
export const STORY_PAY = 6; // every DRAMA you deal with becomes an alley story: +4k sales a month for good

// difficulty: less money, higher rent, lower ORDER, and squares that start out wild
export const LEVELS = [
  { n: 'TIPSY', m: 1, money: 120, rent: 60, order: 7, wild: 0 },
  { n: 'SMASHED', m: 1.5, money: 100, rent: 70, order: 6, wild: 2 },
  { n: 'WASTED', m: 2, money: 90, rent: 85, order: 6, wild: 4 },
];

/* ---------- the board ---------- */

export const KINDS = {
  bar: { name: 'HOME', short: 'HOME', color: '#ffd257' },
  reg: { name: 'CASH', short: 'CASH', color: '#4aa3ff' },
  trb: { name: 'DRAMA', short: 'DRAMA', color: '#ff4fd8' },
  shop: { name: 'SHOP', short: 'SHOP', color: '#ffb03a' },
  assoc: { name: 'RULES', short: 'RULES', color: '#5fd16f' },
  tab: { name: 'IOUS', short: 'IOUS', color: '#c58bff' },
  luck: { name: 'LUCKY', short: 'LUCKY', color: '#fff3dc' },
};
// clockwise from the top-left corner: 7 along the top, 5 down the right, 7 back along the
// bottom, 5 up the left
export const BOARD = [
  'bar', 'reg', 'trb', 'shop', 'reg', 'assoc', 'trb',
  'luck', 'reg', 'trb', 'tab', 'shop',
  'trb', 'reg', 'assoc', 'trb', 'luck', 'shop', 'trb',
  'reg', 'tab', 'assoc', 'reg', 'shop',
]; // prettier-ignore
export const N = BOARD.length;

/** Grid cell (0-6, 0-6) of square `i` on the 7x7 ring. */
export function cell(i) {
  if (i <= 6) return { x: i, y: 0 };
  if (i <= 11) return { x: 6, y: i - 6 };
  if (i <= 18) return { x: 18 - i, y: 6 };
  return { x: 0, y: 24 - i };
}

/* Which squares go wild first as ORDER falls: the good nights first, the association last (so
   there is always a way back). Shuffled within each group at the start of a game. */
const WILD_GROUPS = [['reg', 'luck'], ['tab', 'shop'], ['assoc']];

/** How many squares have gone wild at this ORDER. */
export function wildCount(s) {
  return Math.min(s.wildOrder.length, Math.max(0, ORDER_CALM - s.order) * 2 + s.level.wild);
}
/** What square `i` is now: its own kind, or 'trb' if it has gone wild. */
export function kindAt(s, i) {
  const k = s.wildOrder.indexOf(i);
  return k !== -1 && k < wildCount(s) ? 'trb' : BOARD[i];
}
export function isWild(s, i) {
  return BOARD[i] !== 'trb' && kindAt(s, i) === 'trb';
}

/* ---------- upgrades ---------- */

export const UPGRADES = {
  stool: { name: 'EXTRA STOOL', cost: 50, text: '+1 stool: +16k sales a month' },
  rules: { name: 'HOUSE RULES SIGN', cost: 60, text: 'ORDER no longer slips each month' },
  bouncer: { name: 'BOUNCER', cost: 70, text: 'every DRAMA choice costs 1 less ORDER' },
  karaoke: { name: 'KARAOKE MACHINE', cost: 80, text: 'sales x1.3, but -1 ORDER a month' },
  ledger: { name: 'DEBT COLLECTOR', cost: 30, text: 'everyone who owes you pays up at IOUS' },
  lease: { name: 'RENT FREEZE', cost: 90, text: 'the landlord can no longer raise the rent' },
  shelf: { name: 'BIGGER BOTTLE SHELF', cost: 40, text: '+25k more each time you pass HOME' },
};

/* ---------- trouble cards ----------
   fx: money (k), order, rent (k a month), iou (k owed to you), or chance: { p, win, lose }.
   `who` picks the face drawn on the card. */
export const CARDS = [
  {
    id: 'sleeper',
    who: 'salaryman',
    title: 'SLEEPING SALARYMAN',
    text: 'Asleep on your counter, snoring into the ice bucket.',
    opts: [
      { label: 'Call him a taxi', fx: { money: -5, order: 1 } },
      { label: 'Let him sleep', fx: { order: -1 } },
      { label: 'Wake him, keep pouring', fx: { money: 20, order: -2 } },
    ],
  },
  {
    id: 'wallet',
    who: 'broke',
    title: 'EMPTY WALLET',
    text: 'His bill is 30k. His wallet holds one ticket stub.',
    opts: [
      { label: 'He owes you (IOU)', fx: { iou: 30 } },
      { label: 'He washes glasses all night', fx: { order: 1 } },
      { label: 'Call the police', fx: { money: -5, order: 2 } },
    ],
    weight: 2,
  },
  {
    id: 'dash',
    who: 'students',
    title: 'DINE AND DASH',
    text: 'Three students ran up 24k and are edging toward the door.',
    opts: [
      {
        label: 'Block the door',
        fx: { chance: { p: 0.5, win: { money: 24 }, lose: { order: -1 } } },
      },
      { label: 'Let them go, ban them', fx: { order: 1 } },
      { label: 'They owe you (IOU)', fx: { iou: 24 } },
    ],
    weight: 2,
  },
  {
    id: 'landlord',
    who: 'landlord',
    title: 'THE LANDLORD',
    text: 'Rent is going up 10k a month. Unless...',
    opts: [
      { label: 'Fine, pay it', fx: { rent: 10 } },
      { label: 'Gift him good whisky', fx: { money: -30 } },
      { label: 'Argue', fx: { chance: { p: 0.5, win: {}, lose: { rent: 20 } } } },
    ],
    landlord: true,
  },
  {
    id: 'owner',
    who: 'landlord',
    title: 'NEW BUILDING OWNER',
    text: 'The building was sold. The new owner loves "market rates".',
    opts: [
      { label: 'Pay the new rent', fx: { rent: 20 } },
      { label: 'Pay a year up front', fx: { money: -60 } },
      { label: 'Argue', fx: { chance: { p: 0.5, win: {}, lose: { rent: 30 } } } },
    ],
    landlord: true,
  },
  {
    id: 'roof',
    who: 'neighbour',
    title: 'NEXT DOOR, ON THE ROOF',
    text: "Next door's staff are singing enka on the roof. Again. At 3am.",
    opts: [
      { label: 'Complain to the alley meeting', fx: { money: -5, order: 1 } },
      { label: 'Join the party', fx: { money: 15, order: -2 } },
      { label: 'Close the window', fx: { order: -1 } },
    ],
  },
  {
    id: 'ice',
    who: 'neighbour',
    title: 'THE ICE THIEF',
    text: "The bartender next door keeps 'borrowing' your ice. And your limes.",
    opts: [
      { label: 'Steal it all back', fx: { money: 5, order: -1 } },
      { label: 'Buy him a drink, set rules', fx: { money: -10, order: 1 } },
      { label: 'Report him', fx: { money: -15, order: 2 } },
    ],
  },
  {
    id: 'mama',
    who: 'mama',
    title: 'THE MAMA-SAN OPPOSITE',
    text: 'She is waving your customers into her bar. With a fan. Loudly.',
    opts: [
      { label: 'Wave back harder', fx: { money: 10, order: -1 } },
      { label: 'Send her a bottle', fx: { money: -15, order: 1 } },
      { label: 'Ignore her', fx: { money: -10 } },
    ],
  },
  {
    id: 'tour',
    who: 'tourist',
    title: 'TOUR GROUP',
    text: 'Fourteen tourists want your stools. All of them. At once.',
    opts: [
      { label: 'Cram them all in', fx: { money: 45, order: -2 } },
      { label: 'Seat charge, a few at a time', fx: { money: 20 } },
      { label: 'Sorry, regulars only', fx: { order: 1 } },
    ],
  },
  {
    id: 'wrestling',
    who: 'brawler',
    title: 'THE GREAT DEBATE',
    text: 'Two regulars are arguing about 80s pro wrestling. Fists are next.',
    opts: [
      { label: 'Throw both out', fx: { money: -20, order: 2 } },
      { label: 'Free round to calm down', fx: { money: -10, order: 1 } },
      {
        label: 'Take bets',
        fx: { chance: { p: 0.5, win: { money: 30 }, lose: { money: -25, order: -2 } } },
      },
    ],
  },
  {
    id: 'suits',
    who: 'suits',
    title: 'SHINY SUITS',
    text: "Two men in shiny suits offer 'protection'. Monthly.",
    opts: [
      { label: 'Refuse', fx: { chance: { p: 0.5, win: {}, lose: { money: -30 } } } },
      { label: 'Pay them', fx: { money: -20, order: -2 } },
      { label: 'Call the police', fx: { money: -25, order: 1 } },
    ],
  },
  {
    id: 'toilet',
    who: 'salaryman',
    title: 'THE TOILET',
    text: 'Someone flushed a whole oshibori towel. It is not going well.',
    opts: [
      { label: 'Call a plumber', fx: { money: -25 } },
      { label: "'Out of order' sign", fx: { order: -1 } },
      {
        label: 'Fix it yourself',
        fx: { chance: { p: 0.5, win: {}, lose: { money: -40, order: -1 } } },
      },
    ],
  },
  {
    id: 'singer',
    who: 'singer',
    title: 'THE 3AM SINGER',
    text: 'A regular insists on singing to the whole alley.',
    opts: [
      { label: 'Hand him a microphone', fx: { money: 15, order: -1 } },
      { label: 'Walk him home', fx: { money: -5, order: 1 } },
      { label: 'Ignore him', fx: { order: -1 } },
    ],
  },
  {
    id: 'inspector',
    who: 'inspector',
    title: 'SURPRISE INSPECTION',
    text: 'A health inspector at the door, clipboard first.',
    opts: [
      { label: 'Show him around', fx: { inspect: true } },
      { label: 'Close early tonight', fx: { money: -15 } },
    ],
  },
];

/* Lucky squares: one of these, at random. */
export const LUCKY = [
  { title: 'TV CREW', text: 'A late-night show films in your bar.', fx: { money: 40, order: -1 } },
  { title: 'A NOVELIST', text: 'A famous novelist adopts your corner stool.', fx: { money: 20, order: 1 } },
  { title: 'HANAZONO FESTIVAL', text: 'The shrine festival spills into the alleys.', fx: { money: 35 } },
  { title: 'OLD REGULAR', text: 'A regular comes back from Osaka and pays for his kept bottle.', fx: { money: 25 } },
  { title: 'ARIEL & ARIELLE', text: 'Your two favourite travellers order every skewer on the menu. Twice.', fx: { money: 30, order: 1 } },
  { title: 'QUIET WEEK', text: 'Rain all week. Only the regulars come. Bliss.', fx: { order: 2 } },
]; // prettier-ignore

/* ---------- a game ---------- */

function shuffled(list, rnd) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = a[i];
    a[i] = a[j];
    a[j] = t;
  }
  return a;
}

export function newGame(level, rnd) {
  const wildOrder = [];
  WILD_GROUPS.forEach(function (kinds) {
    const group = [];
    BOARD.forEach(function (k, i) {
      if (kinds.indexOf(k) !== -1) group.push(i);
    });
    shuffled(group, rnd).forEach(function (i) {
      wildOrder.push(i);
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
    over: null, // null | 'year' | 'shut' | 'evicted'
    stats: { troubles: 0, tabsPaid: 0, tabsLost: 0, rentRises: 0, takings: 0 },
  };
}

export function orderFactor(s) {
  return 0.4 + 0.1 * s.order;
}
/** This month's takings if the bar closed now. */
export function takings(s) {
  return Math.round(
    (s.seats * PER_SEAT + s.stories * STORY_PAY) * orderFactor(s) * (s.owned.karaoke ? 1.3 : 1),
  );
}
export function regularsPay(s) {
  return Math.round(s.seats * 7 * orderFactor(s));
}
/** How much ORDER slips at the end of a month. */
export function drift(s) {
  return (s.owned.rules ? 0 : 1) + (s.owned.karaoke ? 1 : 0);
}
export function barPay(s) {
  return BAR_PAY + (s.owned.shelf ? 25 : 0);
}

/** The three moves for a roll: each die alone and both together (fewer when they coincide). */
export function moves(a, b) {
  const out = [
    { label: String(a), steps: a },
    { label: String(b), steps: b },
    { label: String(a) + '+' + String(b), steps: a + b },
  ];
  return out.filter(function (m, i) {
    return (
      out.findIndex(function (o) {
        return o.steps === m.steps;
      }) === i
    );
  });
}

/** fx with the bouncer's discount applied (on TROUBLE cards only). */
export function adjusted(s, fx, trouble) {
  if (!fx) return fx;
  const out = Object.assign({}, fx);
  if (trouble && s.owned.bouncer && out.order !== undefined && out.order < 0) out.order += 1;
  if (out.chance) {
    out.chance = {
      p: out.chance.p,
      win: adjusted(s, out.chance.win, trouble),
      lose: adjusted(s, out.chance.lose, trouble),
    };
  }
  if (out.rent && s.owned.lease) out.rent = 0;
  return out;
}

/** Applies fx to the game; returns the fx that happened (the chance resolved) and whether it won. */
export function apply(s, fx, rnd) {
  let won = null;
  let real = fx;
  if (fx.chance) {
    won = rnd() < fx.chance.p;
    real = won ? fx.chance.win : fx.chance.lose;
  }
  if (fx.inspect) {
    real = s.order >= 5 ? { order: 1 } : { money: -30 };
    won = s.order >= 5;
  }
  if (real.money) s.money += real.money;
  if (real.order) s.order = Math.max(0, Math.min(ORDER_MAX, s.order + real.order));
  if (real.rent) {
    s.rent += real.rent;
    s.stats.rentRises++;
  }
  if (real.iou) s.ious.push(real.iou);
  if (real.seats) s.seats = Math.min(SEATS_MAX, s.seats + real.seats);
  if (s.order <= 0) s.over = 'shut';
  return { fx: real, won: won };
}

export function drawCard(s, rnd) {
  if (s.deck.length === 0) {
    const pile = [];
    CARDS.forEach(function (c, i) {
      for (let k = 0; k < (c.weight || 1); k++) pile.push(i);
    });
    s.deck = shuffled(pile, rnd);
  }
  s.stats.troubles++;
  s.stories++;
  return CARDS[s.deck.pop()];
}

/** Upgrades on offer at a shop: three you can still buy, at random. */
export function shopOffers(s, rnd) {
  const can = Object.keys(UPGRADES).filter(function (k) {
    return k === 'stool' ? s.seats < SEATS_MAX : !s.owned[k];
  });
  return shuffled(can, rnd).slice(0, 3);
}
export function buy(s, key) {
  const u = UPGRADES[key];
  if (!u || s.money < u.cost) return false;
  s.money -= u.cost;
  if (key === 'stool') s.seats = Math.min(SEATS_MAX, s.seats + 1);
  else s.owned[key] = true;
  return true;
}

/** TAB square: every tab is either paid back with interest (x1.5) or skips town. */
export function collectTabs(s, rnd) {
  const results = s.ious.map(function (k) {
    const paid = s.owned.ledger || rnd() < 0.6;
    if (paid) {
      s.money += Math.round(k * 1.5);
      s.stats.tabsPaid++;
    } else s.stats.tabsLost++;
    return { owed: k, paid: paid, got: paid ? Math.round(k * 1.5) : 0 };
  });
  s.ious = [];
  return results;
}

/** Closing time at the end of the month: takings, rent, ORDER slips. Returns the ledger. */
export function closeMonth(s) {
  const t = takings(s);
  const d = drift(s);
  s.money += t - s.rent;
  s.stats.takings += t;
  s.order = Math.max(0, s.order - d);
  const out = { takings: t, rent: s.rent, drift: d, money: s.money };
  if (s.money < 0) s.over = 'evicted';
  else if (s.order <= 0) s.over = 'shut';
  else if (s.month >= MONTHS) s.over = 'year';
  else s.month++;
  return out;
}

/** The final score, before the level's multiplier. */
export function baseScore(s) {
  if (s.over === 'evicted') return 0;
  const money = Math.max(0, s.money);
  if (s.over === 'shut') return Math.round(money / 2);
  return money + s.order * ORDER_BONUS;
}
