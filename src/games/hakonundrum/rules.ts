// hakonundrum: the car, the passengers and the secret seating rules. No drawing here.
//
// The car is a 4 x 4 grid of seats with an aisle down the middle: columns 0-1 on one side, 2-3 on
// the other. Row 0 is the front row, by the door; row 3 is the back row, with room to recline.
// Two seats are neighbours when they touch side by side or front to back without crossing the aisle.
// (Some names here, `isRail`, `kid-bow`, `local-stern`, date from the game's first setting, a ship.)

import { t } from './i18n';

export const COLS = 4,
  ROWS = 4,
  SEATS = COLS * ROWS;

export type Kind = 'tourist' | 'local' | 'kid' | 'granny' | Guest;
/** Guest stars from the other games in the arcade. No ordinary rule cares about them. */
export type Guest = 'him' | 'her' | 'rabbi' | 'hiro';
export type Hat = 'red' | 'blue' | 'yellow' | 'none';

export interface Passenger {
  kind: Kind;
  hat: Hat;
}

/** Where each passenger sits: a seat index (row * COLS + col), or -1 while waiting on the pier. */
export type Seating = readonly number[];

export function seatCol(seat: number): number {
  return seat % COLS;
}
export function seatRow(seat: number): number {
  return Math.floor(seat / COLS);
}
/** By the window (the outside columns), where the view is. */
export function isRail(seat: number): boolean {
  const col = seatCol(seat);
  return col === 0 || col === COLS - 1;
}

/** The neighbouring seats of each seat. The aisle runs between columns 1 and 2. */
export const NEIGHBOURS: readonly (readonly number[])[] = Array.from(
  { length: SEATS },
  (_, seat) => {
    const col = seatCol(seat),
      row = seatRow(seat),
      out: number[] = [];
    if (row > 0) out.push(seat - COLS);
    if (row < ROWS - 1) out.push(seat + COLS);
    if (col !== 0 && col !== 2) out.push(seat - 1);
    if (col !== 1 && col !== COLS - 1) out.push(seat + 1);
    return out;
  },
);

/** Everything a rule needs to judge one passenger. */
export interface View {
  me: Passenger;
  seat: number;
  /** The passengers sitting in the neighbouring seats. */
  next: readonly Passenger[];
  /** How many neighbouring seats there are, taken or not. */
  around: number;
}

export interface Rule {
  id: string;
  /** Set on a guest star's own wish: not one of the run's secret rules, it boards with them. */
  guest?: true;
  /** What the Captain's Log says once it is cracked. */
  log: string;
  /** What an unhappy passenger mutters about it (one is picked). Hints, never the answer. */
  grumbles: readonly string[];
  /** What a passenger it pleases says. */
  cheers: readonly string[];
  /** true / false when the rule cares about this passenger (pleased / not), null when it doesn't. */
  judge: (view: View) => boolean | null;
  /** Whether a boatload has the passengers to make this rule matter. */
  matters: (load: readonly Passenger[]) => boolean;
}

function count(load: readonly Passenger[], test: (p: Passenger) => boolean): number {
  return load.filter(test).length;
}

function hatClub(hat: 'red' | 'blue' | 'yellow'): Rule {
  const name = hat.toUpperCase();
  return {
    id: 'club-' + hat,
    log: t('{hat} HATS SIT NEXT TO ANOTHER {hat} HAT', { hat: t(name) }),
    grumbles: [t('WHERE IS MY CLUB?'), t('I FEEL SO OUT OF PLACE.'), t('NOBODY HERE GETS ME.')],
    cheers: [t('A FELLOW MEMBER!'), t('NOW WE MATCH!')],
    judge: (v) => (v.me.hat === hat ? v.next.some((p) => p.hat === hat) : null),
    matters: (load) => count(load, (p) => p.hat === hat) >= 2,
  };
}

/** Every rule a voyage can have. A run picks some of them (see pickRules). */
export const RULES: readonly Rule[] = [
  {
    id: 'tourist-pals',
    log: t('TOURISTS SIT NEXT TO ANOTHER TOURIST'),
    grumbles: [t('WHO WILL TAKE MY PHOTO?'), t('SO LONELY...'), t('I NEED A SELFIE BUDDY.')],
    cheers: [t('SAY CHEESE!'), t('GROUP PHOTO!')],
    judge: (v) => (v.me.kind === 'tourist' ? v.next.some((p) => p.kind === 'tourist') : null),
    matters: (load) => count(load, (p) => p.kind === 'tourist') >= 2,
  },
  {
    id: 'tourist-rail',
    log: t('TOURISTS WANT A WINDOW SEAT'),
    grumbles: [t("I CAN'T SEE MT FUJI!"), t('THE VIEW! WHERE IS IT?'), t('ALL I SEE IS HEADS.')],
    cheers: [t('WHAT A VIEW!'), t('THERE IS FUJI!')],
    judge: (v) => (v.me.kind === 'tourist' ? isRail(v.seat) : null),
    matters: (load) => count(load, (p) => p.kind === 'tourist') >= 1,
  },
  {
    id: 'kid-bow',
    log: t('KIDS WANT THE FRONT ROW'),
    grumbles: [t('ARE WE THERE YET?'), t('I CANT SEE ANYTHING!'), t('BORING BACK HERE!')],
    cheers: [t('FULL SPEED AHEAD!'), t("I'M THE DRIVER!")],
    judge: (v) => (v.me.kind === 'kid' ? seatRow(v.seat) === 0 : null),
    matters: (load) => count(load, (p) => p.kind === 'kid') >= 1,
  },
  {
    id: 'granny-wind',
    log: t('GRANNIES STAY OUT OF THE FRONT ROW'),
    grumbles: [
      t('THAT DOOR! SUCH A DRAUGHT!'),
      t('THE DOOR KEEPS OPENING!'),
      t('EVERYONE WALKS PAST ME!'),
    ],
    cheers: [t('NICE AND SNUG.'), t('NO DRAUGHT HERE.')],
    judge: (v) => (v.me.kind === 'granny' ? seatRow(v.seat) !== 0 : null),
    matters: (load) => count(load, (p) => p.kind === 'granny') >= 1,
  },
  {
    id: 'granny-kid',
    log: t('GRANNIES SIT NEXT TO A KID'),
    grumbles: [t('I MISS MY GRANDKIDS.'), t('WHO WILL HAVE MY CANDY?'), t('NO ONE TO SPOIL...')],
    cheers: [t('HAVE A CANDY, DEAR.'), t('SUCH A SWEET CHILD.')],
    judge: (v) => (v.me.kind === 'granny' ? v.next.some((p) => p.kind === 'kid') : null),
    matters: (load) =>
      count(load, (p) => p.kind === 'granny') >= 1 && count(load, (p) => p.kind === 'kid') >= 1,
  },
  {
    id: 'kids-apart',
    log: t('KIDS NEVER SIT NEXT TO ANOTHER KID'),
    grumbles: [t("HE'S POKING ME!"), t('SHE STARTED IT!'), t('MUUUM!')],
    cheers: [t('I HAVE MY OWN SPACE!')],
    judge: (v) => (v.me.kind === 'kid' ? !v.next.some((p) => p.kind === 'kid') : null),
    matters: (load) => count(load, (p) => p.kind === 'kid') >= 2,
  },
  {
    id: 'local-quiet',
    log: t('OFFICE WORKERS NEVER SIT NEXT TO A KID'),
    grumbles: [t('SO NOISY... MY HEAD.'), t('I NEED QUIET.'), t('PLEASE, JUST FIVE MINUTES.')],
    cheers: [t('AH. PEACE AND QUIET.')],
    judge: (v) => (v.me.kind === 'local' ? !v.next.some((p) => p.kind === 'kid') : null),
    matters: (load) =>
      count(load, (p) => p.kind === 'local') >= 1 && count(load, (p) => p.kind === 'kid') >= 1,
  },
  {
    id: 'local-stern',
    log: t('OFFICE WORKERS WANT THE BACK ROW, TO RECLINE'),
    grumbles: [t("I CAN'T RECLINE HERE."), t('SOMEONE IS BEHIND ME.'), t('I JUST WANT A NAP.')],
    cheers: [t('SEAT BACK. BEER OPEN.')],
    judge: (v) => (v.me.kind === 'local' ? seatRow(v.seat) === ROWS - 1 : null),
    matters: (load) => count(load, (p) => p.kind === 'local') >= 1,
  },
  {
    id: 'feud',
    log: t('RED HATS AND BLUE HATS NEVER SIT SIDE BY SIDE'),
    grumbles: [t('UGH. THEIR TEAM.'), t('I WILL NOT SIT HERE.'), t('NOT NEXT TO THAT COLOUR!')],
    cheers: [t('NO RIVALS IN SIGHT.')],
    judge: (v) => {
      if (v.me.hat !== 'red' && v.me.hat !== 'blue') return null;
      const rival = v.me.hat === 'red' ? 'blue' : 'red';
      return !v.next.some((p) => p.hat === rival);
    },
    matters: (load) =>
      count(load, (p) => p.hat === 'red') >= 1 && count(load, (p) => p.hat === 'blue') >= 1,
  },
  {
    id: 'yellow-aisle',
    log: t('YELLOW HATS SIT ON THE AISLE, AWAY FROM THE WINDOW'),
    grumbles: [t('IT ALL RUSHES PAST!'), t('TOO FAST! I FEEL DIZZY.'), t('MY TUMMY...')],
    cheers: [t('SMOOTH RIDE.')],
    judge: (v) => (v.me.hat === 'yellow' ? !isRail(v.seat) : null),
    matters: (load) => count(load, (p) => p.hat === 'yellow') >= 1,
  },
  hatClub('red'),
  hatClub('blue'),
  hatClub('yellow'),
];

/**
 * The guest stars' own wishes, each a callback to another game in the arcade. A guest's wish is
 * as secret as any rule: it boards with them and goes in the log once kept.
 */
export const GUEST_RULES: Readonly<Record<'couple' | 'rabbi' | 'hiro', Rule>> = {
  // the two of them, from Sumimasprint and Golden Gaiden
  couple: {
    id: 'guest-couple',
    guest: true,
    log: t('ARIEL & ARIELLE SIT SIDE BY SIDE'),
    grumbles: [t('WHERE DID SHE GO?'), t('HAVE YOU SEEN HIM?'), t('I LOST HER IN THE CROWD.')],
    cheers: [t('OUR FIRST TIME IN JAPAN!'), t('BEST TRIP EVER.')],
    judge: (v) => {
      if (v.me.kind !== 'him' && v.me.kind !== 'her') return null;
      const other = v.me.kind === 'him' ? 'her' : 'him';
      return v.next.some((p) => p.kind === other);
    },
    matters: (load) => load.some((p) => p.kind === 'him') && load.some((p) => p.kind === 'her'),
  },
  // the Chabad rabbi from Sumimasprint's mitzvah van, still handing out his card
  rabbi: {
    id: 'guest-rabbi',
    guest: true,
    log: t('THE MITZVAH VAN RABBI SITS BY A TOURIST, TO HAND OVER HIS CARD'),
    grumbles: [t('NOBODY TO GIVE MY CARD TO.'), t('A MITZVAH, ANYONE?'), t('SO MANY LOCALS...')],
    cheers: [t('SHALOM! HAVE MY CARD.'), t('LIGHT A CANDLE TONIGHT!')],
    judge: (v) => (v.me.kind === 'rabbi' ? v.next.some((p) => p.kind === 'tourist') : null),
    matters: (load) => load.some((p) => p.kind === 'tourist'),
  },
  // Hiro from Golden Gaiden, whose five stools are never empty
  hiro: {
    id: 'guest-hiro',
    guest: true,
    log: t('HIRO WANTS EVERY SEAT AROUND HIM TAKEN'),
    grumbles: [
      t('EMPTY STOOLS ARE BAD LUCK.'),
      t('WHERE IS EVERYBODY?'),
      t('THIS IS NO WAY TO RUN A BAR.'),
    ],
    cheers: [t('FULL HOUSE! YAKITORI?'), t('NOW THIS IS GOLDEN GAI.')],
    judge: (v) => (v.me.kind === 'hiro' ? v.next.length === v.around : null),
    matters: () => true,
  },
};

/** The verdict of every rule on every seated passenger. */
export interface Mood {
  /** Seated and every rule that cares is pleased. */
  happy: boolean;
  /** The rules this passenger is unhappy about. */
  broken: Rule[];
  /** The rules this passenger is pleased about. */
  pleased: Rule[];
}

/** Which passenger sits in each seat (-1 for empty). */
export function seatMap(seating: Seating): number[] {
  const map = new Array<number>(SEATS).fill(-1);
  seating.forEach((seat, who) => {
    if (seat >= 0) map[seat] = who;
  });
  return map;
}

export function judgeAll(
  load: readonly Passenger[],
  seating: Seating,
  rules: readonly Rule[],
): Mood[] {
  const map = seatMap(seating);
  return load.map((me, who) => {
    const seat = seating[who] ?? -1;
    if (seat < 0) return { happy: false, broken: [], pleased: [] };
    const next: Passenger[] = [];
    for (const n of NEIGHBOURS[seat] ?? []) {
      const other = load[map[n] ?? -1];
      if (other) next.push(other);
    }
    const view: View = { me, seat, next, around: NEIGHBOURS[seat]?.length ?? 0 },
      broken: Rule[] = [],
      pleased: Rule[] = [];
    for (const rule of rules) {
      const verdict = rule.judge(view);
      if (verdict === true) pleased.push(rule);
      else if (verdict === false) broken.push(rule);
    }
    return { happy: broken.length === 0, broken, pleased };
  });
}

function unhappyCount(
  load: readonly Passenger[],
  seating: Seating,
  rules: readonly Rule[],
): number {
  return judgeAll(load, seating, rules).filter((m) => !m.happy).length;
}

/**
 * Looks for a seating where everyone is happy (local search with restarts). Returns it, or null
 * if none turned up, in which case the boatload is thrown back and another one drawn.
 */
export function solve(
  load: readonly Passenger[],
  rules: readonly Rule[],
  random: () => number,
): number[] | null {
  const pick = (n: number): number => Math.floor(random() * n);
  for (let restart = 0; restart < 10; restart++) {
    const seats = Array.from({ length: SEATS }, (_, i) => i);
    for (let i = SEATS - 1; i > 0; i--) {
      const j = pick(i + 1);
      [seats[i], seats[j]] = [seats[j] ?? 0, seats[i] ?? 0];
    }
    let seating = load.map((_, who) => seats[who] ?? 0),
      cost = unhappyCount(load, seating, rules);
    for (let step = 0; step < 400 && cost > 0; step++) {
      const who = pick(load.length),
        to = pick(SEATS),
        map = seatMap(seating),
        other = map[to] ?? -1,
        trial = seating.slice(),
        from = trial[who] ?? 0;
      trial[who] = to;
      if (other >= 0) trial[other] = from;
      const trialCost = unhappyCount(load, trial, rules);
      if (trialCost <= cost || random() < 0.05) {
        seating = trial;
        cost = trialCost;
      }
    }
    if (cost === 0) return seating;
  }
  return null;
}
