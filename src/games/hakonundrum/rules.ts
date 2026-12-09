// hakonundrum: the deck, the passengers and the secret seating rules. No drawing here.
//
// The deck is a 4 x 4 grid of seats with an aisle down the middle: columns 0-1 on the port side,
// 2-3 on the starboard side. Row 0 is the bow (the front, where the wind is), row 3 the stern.
// Two seats are neighbours when they touch side by side or front to back without crossing the aisle.

export const COLS = 4,
  ROWS = 4,
  SEATS = COLS * ROWS;

export type Kind = 'tourist' | 'local' | 'kid' | 'granny' | Guest;
/** Guest stars from the other games in the arcade. No ordinary rule cares about them. */
export type Guest = 'him' | 'her' | 'rabbi' | 'deer' | 'hiro';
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
/** Next to the rail (the outside columns), where the view is. */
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
    log: name + ' HATS SIT NEXT TO ANOTHER ' + name + ' HAT',
    grumbles: ['WHERE IS MY CLUB?', 'I FEEL SO OUT OF PLACE.', 'NOBODY HERE GETS ME.'],
    cheers: ['A FELLOW MEMBER!', 'NOW WE MATCH!'],
    judge: (v) => (v.me.hat === hat ? v.next.some((p) => p.hat === hat) : null),
    matters: (load) => count(load, (p) => p.hat === hat) >= 2,
  };
}

/** Every rule a voyage can have. A run picks some of them (see pickRules). */
export const RULES: readonly Rule[] = [
  {
    id: 'tourist-pals',
    log: 'TOURISTS SIT NEXT TO ANOTHER TOURIST',
    grumbles: ['WHO WILL TAKE MY PHOTO?', 'SO LONELY...', 'I NEED A SELFIE BUDDY.'],
    cheers: ['SAY CHEESE!', 'GROUP PHOTO!'],
    judge: (v) => (v.me.kind === 'tourist' ? v.next.some((p) => p.kind === 'tourist') : null),
    matters: (load) => count(load, (p) => p.kind === 'tourist') >= 2,
  },
  {
    id: 'tourist-rail',
    log: 'TOURISTS WANT A SEAT BY THE RAIL',
    grumbles: ["I CAN'T SEE THE TORII!", 'THE VIEW! WHERE IS IT?', 'ALL I SEE IS HEADS.'],
    cheers: ['WHAT A VIEW!', 'THERE IS FUJI!'],
    judge: (v) => (v.me.kind === 'tourist' ? isRail(v.seat) : null),
    matters: (load) => count(load, (p) => p.kind === 'tourist') >= 1,
  },
  {
    id: 'kid-bow',
    log: 'KIDS WANT THE FRONT ROW',
    grumbles: ['ARE WE THERE YET?', 'I CANT SEE ANYTHING!', 'BORING BACK HERE!'],
    cheers: ['FULL SPEED AHEAD!', "I'M THE CAPTAIN!"],
    judge: (v) => (v.me.kind === 'kid' ? seatRow(v.seat) === 0 : null),
    matters: (load) => count(load, (p) => p.kind === 'kid') >= 1,
  },
  {
    id: 'granny-wind',
    log: 'GRANNIES STAY OUT OF THE FRONT ROW',
    grumbles: ['TOO WINDY! MY HAIR!', 'BRR, THIS SPRAY!', 'MY HAT WILL FLY OFF!'],
    cheers: ['NICE AND SNUG.', 'NO WIND HERE.'],
    judge: (v) => (v.me.kind === 'granny' ? seatRow(v.seat) !== 0 : null),
    matters: (load) => count(load, (p) => p.kind === 'granny') >= 1,
  },
  {
    id: 'granny-kid',
    log: 'GRANNIES SIT NEXT TO A KID',
    grumbles: ['I MISS MY GRANDKIDS.', 'WHO WILL HAVE MY CANDY?', 'NO ONE TO SPOIL...'],
    cheers: ['HAVE A CANDY, DEAR.', 'SUCH A SWEET CHILD.'],
    judge: (v) => (v.me.kind === 'granny' ? v.next.some((p) => p.kind === 'kid') : null),
    matters: (load) =>
      count(load, (p) => p.kind === 'granny') >= 1 && count(load, (p) => p.kind === 'kid') >= 1,
  },
  {
    id: 'kids-apart',
    log: 'KIDS NEVER SIT NEXT TO ANOTHER KID',
    grumbles: ["HE'S POKING ME!", 'SHE STARTED IT!', 'MUUUM!'],
    cheers: ['I HAVE MY OWN SPACE!'],
    judge: (v) => (v.me.kind === 'kid' ? !v.next.some((p) => p.kind === 'kid') : null),
    matters: (load) => count(load, (p) => p.kind === 'kid') >= 2,
  },
  {
    id: 'local-quiet',
    log: 'OFFICE WORKERS NEVER SIT NEXT TO A KID',
    grumbles: ['SO NOISY... MY HEAD.', 'I NEED QUIET.', 'PLEASE, JUST FIVE MINUTES.'],
    cheers: ['AH. PEACE AND QUIET.'],
    judge: (v) => (v.me.kind === 'local' ? !v.next.some((p) => p.kind === 'kid') : null),
    matters: (load) =>
      count(load, (p) => p.kind === 'local') >= 1 && count(load, (p) => p.kind === 'kid') >= 1,
  },
  {
    id: 'local-stern',
    log: 'OFFICE WORKERS HIDE IN THE BACK ROW',
    grumbles: ['MY BOSS MIGHT SEE ME!', "I'M MEANT TO BE AT WORK.", 'TOO EXPOSED UP HERE.'],
    cheers: ['NOBODY SAW ME. GOOD.'],
    judge: (v) => (v.me.kind === 'local' ? seatRow(v.seat) === ROWS - 1 : null),
    matters: (load) => count(load, (p) => p.kind === 'local') >= 1,
  },
  {
    id: 'feud',
    log: 'RED HATS AND BLUE HATS NEVER SIT SIDE BY SIDE',
    grumbles: ['UGH. THEIR TEAM.', 'I WILL NOT SIT HERE.', 'NOT NEXT TO THAT COLOUR!'],
    cheers: ['NO RIVALS IN SIGHT.'],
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
    log: 'YELLOW HATS SIT ON THE AISLE, AWAY FROM THE RAIL',
    grumbles: ['I FEEL SEASICK HERE.', 'TOO CLOSE TO THE WATER!', 'MY TUMMY...'],
    cheers: ['STEADY AS SHE GOES.'],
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
export const GUEST_RULES: Readonly<Record<'couple' | 'rabbi' | 'deer' | 'hiro', Rule>> = {
  // the two of them, from Uniqlost, Sumimasprint, Golden Gaiden and Hikarikyu
  couple: {
    id: 'guest-couple',
    guest: true,
    log: 'ARIEL & ARIELLE SIT SIDE BY SIDE',
    grumbles: ['WHERE DID SHE GO?', 'HAVE YOU SEEN HIM?', 'NOT AGAIN... LIKE UNIQLO.'],
    cheers: ['OUR FIRST TIME IN JAPAN!', 'BEST TRIP EVER.'],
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
    log: 'THE MITZVAH VAN RABBI SITS BY A TOURIST, TO HAND OVER HIS CARD',
    grumbles: ['NOBODY TO GIVE MY CARD TO.', 'A MITZVAH, ANYONE?', 'SO MANY LOCALS...'],
    cheers: ['SHALOM! HAVE MY CARD.', 'LIGHT A CANDLE TONIGHT!'],
    judge: (v) => (v.me.kind === 'rabbi' ? v.next.some((p) => p.kind === 'tourist') : null),
    matters: (load) => load.some((p) => p.kind === 'tourist'),
  },
  // a Shikattacku deer that followed the senbei all the way from Nara
  deer: {
    id: 'guest-deer',
    guest: true,
    log: 'THE NARA DEER SITS BY A GRANNY (SHE HAS SENBEI)',
    grumbles: ['SENBEI?', '*STAMP STAMP*', 'SENBEI?! SENBEI!!'],
    cheers: ['*BOWS* MUNCH MUNCH.', '*HAPPY DEER NOISES*'],
    judge: (v) => (v.me.kind === 'deer' ? v.next.some((p) => p.kind === 'granny') : null),
    matters: (load) => load.some((p) => p.kind === 'granny'),
  },
  // Hiro from Golden Gaiden, whose five stools are never empty
  hiro: {
    id: 'guest-hiro',
    guest: true,
    log: 'HIRO WANTS EVERY SEAT AROUND HIM TAKEN',
    grumbles: ['EMPTY STOOLS ARE BAD LUCK.', 'WHERE IS EVERYBODY?', 'THIS IS NO WAY TO RUN A BAR.'],
    cheers: ['FULL HOUSE! YAKITORI?', 'NOW THIS IS GOLDEN GAI.'],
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
