// chiongong: the monks, their secret traits and how far a crew swings the log. No drawing here.
//
// At Chion-in on New Year's Eve a crew of monks rings the great bell: one LEAD throws himself
// backwards on the main rope while the rest heave on the side ropes, and the log (the shumoku)
// swings into the bell. You pick the crew from up to twenty monks. Their strength (PULL) and timing
// (BEAT) are on show, but each game every monk also gets secret traits that help or ruin a pull.
// A crew rings the bell when its swing reaches the bell's need, which is set so only the best
// few crews in the temple can do it.

import { t } from './i18n';

export const MIN_CREW = 5,
  MAX_CREW = 6;

export type Trait =
  | 'mighty'
  | 'chanter'
  | 'anchor'
  | 'buddies'
  | 'feeble'
  | 'sleepy'
  | 'offbeat'
  | 'badback'
  | 'feud'
  | 'sneezy'
  | 'shy'
  | 'bossy'
  | 'buddha';

/** Who someone is. Fixed: the same faces every game, only their secrets change. */
export interface MonkBase {
  name: string;
  /** A line of flavour on their card. It says nothing about their secrets. */
  epithet: string;
  /**
   * Not one of the temple's own twenty: a travelling monk (his PULL and BEAT are hidden until he
   * has pulled once) or the living buddha.
   */
  kind?: 'traveller' | 'buddha';
}

export const MONKS: readonly MonkBase[] = [
  { name: t('RYOSEN'), epithet: t('SWEEPS THE STEPS') },
  { name: t('KAIUN'), epithet: t('TEMPLE COOK') },
  { name: t('JOKEI'), epithet: t('THE OLDEST') },
  {
    name: t('TOKUAN'),
    epithet: t('RINGS EVERY YEAR'),
  },
  {
    name: t('MYOHO'),
    epithet: t('COPIES SUTRAS'),
  },
  { name: t('GENSAI'), epithet: t('EX-SUMO') },
  { name: t('HOJUN'), epithet: t('THE YOUNGEST') },
  {
    name: t('SHINEI'),
    epithet: t('KEEPS THE KOI'),
  },
  {
    name: t('DAIKU'),
    epithet: t('FIXES THE ROOF'),
  },
  { name: t('EKAN'), epithet: t('NEW THIS YEAR') },
  {
    name: t('KOZEN'),
    epithet: t('GARDEN MASTER'),
  },
  {
    name: t('SOTAN'),
    epithet: t('MAKES THE TEA'),
  },
  { name: t('ZENPO'), epithet: t('NEVER SPEAKS') },
  { name: t('IKKO'), epithet: t('LOVES MOCHI') },
  { name: t('TENYU'), epithet: t('FROM HOKKAIDO') },
  { name: t('JUNPO'), epithet: t('FEEDS THE CATS') },
  {
    name: t('CHONEN'),
    epithet: t('BEATS THE DRUM'),
  },
  {
    name: t('KANSHO'),
    epithet: t('GATE KEEPER'),
  },
  { name: t('SEIGAN'), epithet: t('RUNS AT DAWN') },
  { name: t('TAIGEN'), epithet: t('THE ABBOT') },
  // the visitors: two travelling monks in straw hats, and the living buddha
  { name: t('ENKU'), epithet: t('WALKED FROM SHIKOKU'), kind: 'traveller' },
  { name: t('UNSUI'), epithet: t('PLAYS THE FLUTE'), kind: 'traveller' },
  { name: t('HOTOKE'), epithet: t('LIVING BUDDHA'), kind: 'buddha' },
];

/** How many of MONKS are the temple's own; the visitors come after them. */
const TEMPLE_MONKS = 20,
  TRAVELLERS = [20, 21] as const,
  BUDDHA = 22;

/** One game's monk: what you can see and what you can't. */
export interface Monk {
  /** Who he is: an index into MONKS. */
  face: number;
  /** Visible strength, 1-5. */
  str: number;
  /** Visible timing, 1-5. */
  beat: number;
  traits: Trait[];
  /** The other half of this monk's feud or friendship, -1 for none. */
  partner: number;
}

export interface TraitInfo {
  good: boolean;
  /** What the temple notes say once it is found out. */
  note: string;
  /** Short name for a card badge. */
  tag: string;
  /** What the monk says when tapped: hints, never the answer. `p` is the partner's initial. */
  hints: readonly ((p: string) => string)[];
}

export const TRAITS: Readonly<Record<Trait, TraitInfo>> = {
  mighty: {
    good: true,
    tag: t('MIGHTY'),
    note: t('MIGHTY: PULLS FAR HARDER THAN HE LOOKS'),
    hints: [
      () => t('I CARRIED THE TEMPLE GATE ONCE. ONLY A LITTLE WAY.'),
      () => t('I DO 108 PUSH-UPS EVERY MORNING.'),
    ],
  },
  chanter: {
    good: true,
    tag: t('CHANTER'),
    note: t('CHANTER: HIS CHANT KEEPS THE WHOLE CREW IN TIME, AND WAKES THE SLEEPY'),
    hints: [
      () => t('NAMU AMIDA BUTSU!! (VERY, VERY LOUDLY)'),
      () => t('MY CHANTING WAKES THE WHOLE HALL.'),
    ],
  },
  anchor: {
    good: true,
    tag: t('ANCHOR'),
    note: t('ANCHOR: AS LEAD HE FALLS BACK LIKE A BOULDER (BIG SWING)'),
    hints: [
      () => t('I FALL OVER BACKWARDS BEAUTIFULLY.'),
      () => t('NOBODY CAN PULL ME OFF MY FEET.'),
    ],
  },
  buddies: {
    good: true,
    tag: t('BUDDY'),
    note: t('BUDDIES: PULLS EXTRA HARD BESIDE HIS OLD FRIEND'),
    hints: [
      (p) => t('I PULL BEST NEXT TO MY OLD FRIEND {p}...', { p }),
      (p) => t('WHERE IS {p}...? WE TRAINED TOGETHER.', { p }),
    ],
  },
  feeble: {
    good: false,
    tag: t('FEEBLE'),
    note: t('FEEBLE: NOT AS STRONG AS HE LOOKS'),
    hints: [() => t('MY ARMS ARE TOFU TODAY.'), () => t('I HURT MY WRIST SWEEPING SNOW.')],
  },
  sleepy: {
    good: false,
    tag: t('SLEEPY'),
    note: t('SLEEPY: DOZES OFF UNLESS SOMEONE CHANTS'),
    hints: [() => t('*YAWN* IS IT MIDNIGHT ALREADY?'), () => t('I AM USUALLY ASLEEP BY NINE.')],
  },
  offbeat: {
    good: false,
    tag: t('OFFBEAT'),
    note: t('OFFBEAT: PULLS TO HIS OWN DRUM AND THROWS THE CREW OFF'),
    hints: [() => t('I HEAR MY OWN DRUM, YOU KNOW.'), () => t('ONE, TWO... FIVE? WAIT.')],
  },
  badback: {
    good: false,
    tag: t('BAD BACK'),
    note: t('BAD BACK: FINE ON A ROPE, BUT CAN NOT LIE BACK AS LEAD'),
    hints: [
      () => t('OOF... MY BACK... BUT I CAN STILL PULL.'),
      () => t('DO NOT ASK ME TO LIE DOWN ON THAT COLD FLOOR.'),
    ],
  },
  feud: {
    good: false,
    tag: t('FEUD'),
    note: t('FEUD: WILL NOT PULL ON THE SAME CREW AS HIS RIVAL'),
    hints: [
      (p) => t('SOMEONE CALLED {p}... ATE MY MOCHI.', { p }),
      (p) => t('I WILL NOT PULL WITH {p}... NOT AFTER LAST YEAR.', { p }),
    ],
  },
  sneezy: {
    good: false,
    tag: t('SNEEZY'),
    note: t('SNEEZY: THE INCENSE MAKES HIM SNEEZE MID-PULL'),
    hints: [() => t('THE INCENSE... AH... AHH...'), () => t('MY NOSE HATES NEW YEAR.')],
  },
  shy: {
    good: false,
    tag: t('SHY'),
    note: t('SHY: FREEZES ON A FULL CREW OF SIX'),
    hints: [
      () => t('SO MANY PEOPLE... I LIKE A SMALL CREW.'),
      () => t('CROWDS MAKE MY HANDS SHAKE.'),
    ],
  },
  buddha: {
    good: true,
    tag: t('SERENE'),
    note: t(
      'LIVING BUDDHA: NEVER TOUCHES THE ROPE, BUT BESIDE HIM NOBODY DOZES, SNEEZES, SULKS, FREEZES OR FEUDS',
    ),
    hints: [
      () => t('THE ROPE PULLS ITSELF, IF YOU LET IT.'),
      () => t('SIT WITH ME. EVERY QUARREL ENDS.'),
    ],
  },
  bossy: {
    good: false,
    tag: t('BOSSY'),
    note: t('BOSSY: SULKS AND PULLS OUT OF TIME UNLESS HE IS LEAD'),
    hints: [() => t('I SHOULD REALLY BE IN CHARGE.'), () => t('I KNOW BEST. ASK ANYONE.')],
  },
};

const NEUTRAL_HINTS = [
  t('I JUST PULL THE ROPE. NOTHING SPECIAL.'),
  t('HAPPY NEW YEAR! READY WHEN YOU ARE.'),
  t('NAMU AMIDA BUTSU.'),
  t('NO SECRETS HERE. HONEST.'),
];

/** Traits that can't sit on the same monk. */
const CLASHES: readonly (readonly [Trait, Trait])[] = [
  ['mighty', 'feeble'],
  ['chanter', 'sleepy'],
  ['chanter', 'offbeat'],
  ['anchor', 'badback'],
  ['anchor', 'bossy'],
  ['shy', 'bossy'],
];

export interface LevelSpec {
  /** How many of each trait the temple has this game. Pairs (buddies, feud) count pairs. */
  traits: Partial<Record<Trait, number>>;
  /** How many there are to choose from, the visitors included. One of them is the living buddha. */
  roster: number;
  /** How many of them are travelling monks (0 to 2). */
  travellers: number;
  /** The share of all possible crews (with their lead) that can ring the bell. */
  share: number;
}

/** Something that happened during a pull, told on the report and noted in the temple notes. */
export interface Event {
  who: number;
  trait: Trait;
  good: boolean;
  /** What happened, in the player's language. */
  text: string;
  /** The same in English, for the game to read (see combosIn in main.ts). */
  said: string;
}

export interface Pull {
  power: number;
  /** How well the crew pulled together, about 0.2 to 1.25. */
  sync: number;
  leadMult: number;
  swing: number;
  events: Event[];
}

function nameOf(monks: readonly Monk[], who: number): string {
  return MONKS[monks[who]?.face ?? -1]?.name ?? '?';
}

function has(monk: Monk | undefined, trait: Trait): boolean {
  return monk?.traits.includes(trait) === true;
}

/**
 * How far `crew` (indexes into `monks`) swings the log with `lead` on the main rope.
 * With `tell`, also says what each secret did.
 */
export function pull(
  monks: readonly Monk[],
  crew: readonly number[],
  lead: number,
  tell = false,
): Pull {
  const events: Event[] = [];
  const say = (who: number, trait: Trait, text: string, partner = ''): void => {
    if (tell)
      events.push({
        who,
        trait,
        good: TRAITS[trait].good,
        text: t('{name} ' + text, { name: nameOf(monks, who), partner }),
        said: text,
      });
  };
  const chant = crew.some((who) => has(monks[who], 'chanter'));
  const full = crew.length >= MAX_CREW;
  // beside the living buddha nobody dozes, sneezes, sulks, freezes or feuds
  const serene = crew.some((who) => has(monks[who], 'buddha'));
  const calmed: Trait[] = ['sleepy', 'offbeat', 'feud', 'sneezy', 'shy', 'bossy'];
  let power = 0,
    beats = 0,
    syncShift = 0,
    leadMult = 1;
  const feuds = new Set<number>();
  for (const who of crew) {
    const monk = monks[who];
    if (monk === undefined) continue;
    let p = monk.str,
      b = monk.beat;
    const isLead = who === lead;
    for (const trait of monk.traits) {
      if (serene && calmed.includes(trait)) continue;
      switch (trait) {
        case 'mighty':
          p += 3;
          say(who, trait, 'PULLED LIKE AN OX!');
          break;
        case 'chanter':
          say(who, trait, 'CHANTED, AND EVERYONE PULLED IN TIME.');
          break;
        case 'anchor':
          if (isLead) {
            leadMult *= 1.3;
            say(who, trait, 'FELL BACK LIKE A BOULDER!');
          }
          break;
        case 'buddies':
          if (crew.includes(monk.partner)) {
            p += 2;
            say(who, trait, 'PULLED HARDER BESIDE {partner}.', nameOf(monks, monk.partner));
          }
          break;
        case 'feeble':
          p = Math.max(0.5, p * 0.35);
          say(who, trait, 'HAD A GRIP LIKE SOFT TOFU.');
          break;
        case 'sleepy':
          if (chant) say(who, trait, 'NODDED OFF, BUT THE CHANT WOKE HIM.');
          else {
            p = 0;
            b = 0;
            say(who, trait, 'FELL ASLEEP ON THE ROPE.');
          }
          break;
        case 'offbeat':
          b = 0;
          syncShift -= 0.12;
          say(who, trait, 'PULLED TO HIS OWN DRUM.');
          break;
        case 'badback':
          if (isLead) {
            leadMult *= 0.5;
            say(who, trait, "LAY BACK AS LEAD AND HIS BACK WENT 'CRICK'.");
          }
          break;
        case 'feud':
          if (crew.includes(monk.partner)) {
            p = 0;
            if (!feuds.has(who)) {
              feuds.add(who);
              feuds.add(monk.partner);
              syncShift -= 0.12;
              say(who, trait, 'AND {partner} ARGUED ABOUT MOCHI.', nameOf(monks, monk.partner));
            }
          }
          break;
        case 'sneezy':
          syncShift -= 0.1;
          say(who, trait, 'SNEEZED AT THE INCENSE MID-PULL.');
          break;
        case 'shy':
          if (full) {
            p = 0;
            say(who, trait, 'FROZE ON A CROWDED CREW OF SIX.');
          }
          break;
        case 'bossy':
          if (!isLead) {
            b = 0;
            syncShift -= 0.1;
            say(who, trait, 'SULKED BECAUSE HE WAS NOT LEAD.');
          }
          break;
        case 'buddha':
          p = 0;
          say(who, trait, 'NEVER TOUCHED THE ROPE, BUT THE WHOLE CREW WAS AT PEACE.');
          break;
        default: {
          const never: never = trait;
          throw new Error(String(never));
        }
      }
    }
    // the lead lies back with his whole weight; his timing sets everyone's
    power += isLead ? p * 1.5 : p;
    beats += isLead ? b * 2 : b;
  }
  const avgBeat = beats / (crew.length + 1);
  const sync = Math.min(
    1.25,
    Math.max(0.15, 0.35 + 0.13 * avgBeat + (chant ? 0.12 : 0) + syncShift),
  );
  // a feud is told once (by whoever came first); its partner still learns of it below
  return { power, sync, leadMult, swing: power * sync * leadMult, events };
}

/* ---------- making a temple ---------- */

export interface Temple {
  monks: Monk[];
  /** The swing the bell needs. */
  need: number;
  /** The best crew there is, and its lead (for the end screen). */
  best: { crew: number[]; lead: number; swing: number };
  /** One saying per monk per trait (or a neutral one), in the order they are said when tapped. */
  hints: string[][];
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const a = out[i],
      b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
}

function canTake(monk: Monk, trait: Trait): boolean {
  if (monk.traits.length >= 2 || monk.traits.includes(trait) || monk.traits.includes('buddha'))
    return false;
  return !CLASHES.some(
    ([a, b]) =>
      (trait === a && monk.traits.includes(b)) || (trait === b && monk.traits.includes(a)),
  );
}

/** Every crew of five and six with every choice of lead, passed to `visit`. */
export function eachCrew(roster: number, visit: (crew: number[], lead: number) => void): void {
  const crew: number[] = [];
  const walk = (from: number, size: number): void => {
    if (crew.length === size) {
      for (const lead of crew) visit(crew, lead);
      return;
    }
    for (let who = from; who <= roster - (size - crew.length); who++) {
      crew.push(who);
      walk(who + 1, size);
      crew.pop();
    }
  };
  for (let size = MIN_CREW; size <= MAX_CREW; size++) walk(0, size);
}

/** What a player who trusts the numbers alone picks: the six with the best PULL and BEAT. */
export function obviousCrew(
  monks: readonly Monk[],
  size: number,
): { crew: number[]; lead: number } {
  const order = monks
    .map((m, who) => ({ who, score: m.str + m.beat + m.str * 0.01 }))
    .sort((a, b) => b.score - a.score);
  const crew = order.slice(0, size).map((o) => o.who);
  let lead = crew[0] ?? 0;
  for (const who of crew) if ((monks[who]?.beat ?? 0) > (monks[lead]?.beat ?? 0)) lead = who;
  return { crew, lead };
}

function rollMonks(spec: LevelSpec, random: () => number): Monk[] {
  const roll = (): number => 1 + Math.floor(random() * 5);
  // who is at the temple tonight: some of its own monks, the travellers, and the living buddha
  const own = shuffle(
    Array.from({ length: TEMPLE_MONKS }, (_, i) => i),
    random,
  )
    .slice(0, spec.roster - spec.travellers - 1)
    .sort((a, b) => a - b);
  const cast = [...own, ...TRAVELLERS.slice(0, spec.travellers), BUDDHA];
  const monks: Monk[] = cast.map((face) => {
    const kind = MONKS[face]?.kind;
    if (kind === 'buddha') return { face, str: 1, beat: 5, traits: ['buddha'], partner: -1 };
    // a traveller is all or nothing; nobody knows which until he has pulled
    const str = kind === 'traveller' ? (random() < 0.5 ? 5 : 1) : roll();
    // strong ones lean a little clumsy and the nimble a little weak, so no one is simply best
    const beat = Math.max(1, Math.min(5, roll() + (str >= 4 ? -1 : str <= 2 ? 1 : 0)));
    return { face, str, beat, traits: [], partner: -1 };
  });
  const order = (): number[] =>
    shuffle(
      Array.from({ length: spec.roster }, (_, i) => i),
      random,
    );
  // pairs first: one per monk at most
  for (const pair of ['buddies', 'feud'] as const) {
    for (let n = 0; n < (spec.traits[pair] ?? 0); n++) {
      const free = order().filter((who) => {
        const m = monks[who];
        return m !== undefined && m.partner < 0 && canTake(m, pair);
      });
      const a = free[0],
        b = free[1];
      if (a === undefined || b === undefined) continue;
      const ma = monks[a],
        mb = monks[b];
      if (ma === undefined || mb === undefined) continue;
      ma.traits.push(pair);
      mb.traits.push(pair);
      ma.partner = b;
      mb.partner = a;
    }
  }
  const singles: Trait[] = [];
  for (const [trait, count] of Object.entries(spec.traits) as [Trait, number][]) {
    if (trait === 'buddies' || trait === 'feud') continue;
    for (let n = 0; n < count; n++) singles.push(trait);
  }
  for (const trait of shuffle(singles, random)) {
    // feeble hides behind big numbers; mighty behind small ones
    const ranked = order().sort((a, b) => {
      const sa = monks[a]?.str ?? 0,
        sb = monks[b]?.str ?? 0;
      if (trait === 'feeble') return sb - sa;
      if (trait === 'mighty') return sa - sb;
      return 0;
    });
    const biased = trait === 'feeble' || trait === 'mighty';
    const candidates = ranked.filter((who) => {
      const m = monks[who];
      return m !== undefined && canTake(m, trait);
    });
    const pick = biased
      ? candidates[Math.floor(random() * Math.min(8, candidates.length))]
      : candidates[0];
    const monk = pick === undefined ? undefined : monks[pick];
    if (monk !== undefined) monk.traits.push(trait);
  }
  return monks;
}

/**
 * A new temple: the level's monks with fresh secrets and a bell that only the best few crews can ring.
 * Thrown back and rolled again when the obvious crew (best numbers) would ring it.
 */
export function makeTemple(spec: LevelSpec, random: () => number): Temple {
  let temple: Temple | null = null;
  for (let tries = 0; tries < 12; tries++) {
    const monks = rollMonks(spec, random);
    const swings: number[] = [];
    let best = { crew: [] as number[], lead: 0, swing: -1 };
    eachCrew(spec.roster, (crew, lead) => {
      const s = pull(monks, crew, lead).swing;
      swings.push(s);
      if (s > best.swing) best = { crew: crew.slice(), lead, swing: s };
    });
    const sorted = Float64Array.from(swings).sort();
    const need =
      sorted[Math.max(0, Math.floor(sorted.length * (1 - spec.share)) - 1)] ?? best.swing;
    temple = { monks, need: Math.max(need, 0.01) * 1.0001, best, hints: hintsFor(monks, random) };
    const easy = [MIN_CREW, MAX_CREW].some((size) => {
      const o = obviousCrew(monks, size);
      return pull(monks, o.crew, o.lead).swing >= (temple?.need ?? 0);
    });
    if (!easy) break;
  }
  if (temple === null) throw new Error('chiongong: no temple');
  return temple;
}

function hintsFor(monks: readonly Monk[], random: () => number): string[][] {
  return monks.map((monk) => {
    const initial = nameOf(monks, monk.partner).charAt(0);
    const lines = monk.traits.map((trait) => {
      const pool = TRAITS[trait].hints;
      const hint = pool[Math.floor(random() * pool.length)] ?? pool[0];
      return hint === undefined ? '...' : hint(initial);
    });
    if (lines.length === 0)
      lines.push(NEUTRAL_HINTS[Math.floor(random() * NEUTRAL_HINTS.length)] ?? '...');
    return shuffle(lines, random);
  });
}
