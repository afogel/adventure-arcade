// yoshis-cafe: the rules, with no drawing in them.
//
// Every customer has a secret order: one drink off Yoshi's menu, a size, hot or iced, and some
// sugar. You brew a cup, they sip it, and they tell you how close it was, slot by slot:
//   drink  right / the right KIND of coffee (same family on the menu board) / wrong
//   size   right / bigger / smaller
//   temp   right / wrong
//   sugar  right / sweeter / less sweet
// Shy customers only nod or shake their head (no "kind of", no bigger or smaller), regulars come
// back later for "the usual", and Yoshi himself is the last customer of the day.

import { t } from './i18n';

export type Family = 'black' | 'shot' | 'milky';

export interface Drink {
  /** The name on the menu board. */
  name: string;
  /** Short enough for a button and a row of the cup log. */
  short: string;
  family: Family;
}

export const DRINKS: readonly Drink[] = [
  { name: t('DRIP COFFEE'), short: t('DRIP'), family: 'black' },
  { name: t('ETHIOPIA'), short: t('ETHIOPIA'), family: 'black' },
  { name: t('DUO'), short: t('DUO'), family: 'shot' },
  { name: t('DIRTY ESPRESSO'), short: t('DIRTY'), family: 'shot' },
  { name: t('THE COFFEE THAT HAS THE ORANGE IN IT'), short: t('ORANGE ONE'), family: 'shot' },
  { name: t('LATTE'), short: t('LATTE'), family: 'milky' },
  { name: t('BABYCHINO'), short: t('BABYCHINO'), family: 'milky' },
];

export const FAMILY_NAME: Readonly<Record<Family, string>> = {
  black: t('BLACK'),
  shot: t('ESPRESSO'),
  milky: t('MILKY'),
};

export const SIZES = ['S', 'M', 'L'] as const;
export const TEMPS = ['HOT', 'ICED'] as const;
export const SUGARS = ['0', '1', '2', '3'] as const;

/** A cup: indexes into DRINKS, SIZES, TEMPS, SUGARS. */
export interface Cup {
  drink: number;
  size: number;
  temp: number;
  sugar: number;
}

export type Slot = keyof Cup;
export const SLOTS: readonly Slot[] = ['drink', 'size', 'temp', 'sugar'];

/** What a sip says about one slot. */
export type Mark = 'yes' | 'kin' | 'no' | 'up' | 'down';

export type Verdict = Readonly<Record<Slot, Mark>>;

export function sameCup(a: Cup, b: Cup): boolean {
  return a.drink === b.drink && a.size === b.size && a.temp === b.temp && a.sugar === b.sugar;
}

/** How much a customer gives away: "kind of" for the drink, and bigger/smaller, sweeter/less. */
export interface Manner {
  kin: boolean;
  arrows: boolean;
}

export const MANNERS: Readonly<Record<'open' | 'shy' | 'yoshi', Manner>> = {
  open: { kin: true, arrows: true },
  shy: { kin: false, arrows: false },
  yoshi: { kin: false, arrows: true },
};

function order(guess: number, want: number, arrows: boolean): Mark {
  if (guess === want) return 'yes';
  if (!arrows) return 'no';
  return want > guess ? 'up' : 'down';
}

/** The customer's verdict on a cup. */
export function taste(cup: Cup, want: Cup, manner: Manner): Verdict {
  const a = DRINKS[cup.drink],
    b = DRINKS[want.drink];
  let drink: Mark = 'no';
  if (cup.drink === want.drink) drink = 'yes';
  else if (manner.kin && a !== undefined && a.family === b?.family) drink = 'kin';
  return {
    drink,
    size: order(cup.size, want.size, manner.arrows),
    temp: cup.temp === want.temp ? 'yes' : 'no',
    sugar: order(cup.sugar, want.sugar, manner.arrows),
  };
}

export function allRight(v: Verdict): boolean {
  return SLOTS.every((slot) => v[slot] === 'yes');
}

export function optionCount(slot: Slot): number {
  switch (slot) {
    case 'drink':
      return DRINKS.length;
    case 'size':
      return SIZES.length;
    case 'temp':
      return TEMPS.length;
    case 'sugar':
      return SUGARS.length;
  }
}

/** Could `i` still be the answer for `slot`, after this one sip? */
function fits(slot: Slot, i: number, cup: Cup, verdict: Verdict, manner: Manner): boolean {
  const mark = verdict[slot];
  const guess = cup[slot];
  if (mark === 'yes') return i === guess;
  if (i === guess) return false;
  if (slot === 'drink') {
    const same = DRINKS[i]?.family === DRINKS[guess]?.family;
    if (mark === 'kin') return same;
    return !manner.kin || !same; // a plain "no" from someone who says "kind of" rules out the family
  }
  if (mark === 'up') return i > guess;
  if (mark === 'down') return i < guess;
  return true;
}

/**
 * Which options are still possible for each slot, given the cups so far and what was said about
 * them. Used for the crossed-out buttons on the easy level.
 */
export function stillPossible(
  log: readonly { cup: Cup; verdict: Verdict }[],
  manner: Manner,
): Record<Slot, boolean[]> {
  const out: Record<Slot, boolean[]> = { drink: [], size: [], temp: [], sugar: [] };
  for (const slot of SLOTS) {
    for (let i = 0; i < optionCount(slot); i++)
      out[slot].push(log.every(({ cup, verdict }) => fits(slot, i, cup, verdict, manner)));
  }
  return out;
}

/* ---------- customers ---------- */

export interface Look {
  /** Which row of the face atlas (see tools/build_yoshis_cafe.py): 0 Yoshi, 1 Ariel, 2 Arielle,
   * 3 the kid, 4 and up everyone else. */
  sprite: number;
  kid: boolean;
}

export type Kind = 'normal' | 'chatty' | 'shy' | 'regular' | 'yoshi';

export interface Customer {
  name: string;
  look: Look;
  want: Cup;
  kind: Kind;
  /** What they say as they walk in: the clues. */
  hello: string;
  tells: string[];
}

/** The other customers: each face on the sheets has its own name, so a regular looks and is
 * called the same when they come back. Row 15 is the shy one, with headphones. */
const STRANGERS: readonly { name: string; sprite: number }[] = [
  { name: 'MEI', sprite: 4 },
  { name: 'SOTA', sprite: 5 },
  { name: 'HIRO', sprite: 6 },
  { name: 'GRETA', sprite: 7 },
  { name: 'SAKURA', sprite: 8 },
  { name: 'KENJI', sprite: 9 },
  { name: 'TARO', sprite: 10 },
  { name: 'HANA', sprite: 11 },
  { name: 'DAICHI', sprite: 12 },
  { name: 'RIN', sprite: 13 },
  { name: 'MARCO', sprite: 14 },
  { name: 'YUKI', sprite: 15 },
];
const SHY_SPRITE = 15;
const KID = { name: 'AOI', sprite: 3 };

/** Ariel and Arielle drop in once a day, and come back later as the regulars. */
export const GUESTS: readonly { name: string; look: Look }[] = [
  { name: 'ARIEL', look: { sprite: 1, kid: false } },
  { name: 'ARIELLE', look: { sprite: 2, kid: false } },
];

export const YOSHI_LOOK: Look = { sprite: 0, kid: false };

function pick<T>(list: readonly T[], rnd: () => number): T {
  const item = list[Math.floor(rnd() * list.length)];
  if (item === undefined) throw new Error('pick from an empty list');
  return item;
}

export function randomCup(rnd: () => number, kid: boolean): Cup {
  // kids get the babychino (or, now and then, a latte), small, and sweet
  if (kid)
    return {
      drink: rnd() < 0.8 ? 6 : 5,
      size: rnd() < 0.7 ? 0 : 1,
      temp: Math.floor(rnd() * 2),
      sugar: 1 + Math.floor(rnd() * 3),
    };
  return {
    drink: Math.floor(rnd() * 6), // grown-ups don't order the babychino... usually
    size: Math.floor(rnd() * 3),
    temp: Math.floor(rnd() * 2),
    sugar: Math.floor(rnd() * 4),
  };
}

/** A clue about one slot of the order, as something you notice about them or they say. */
export function tellFor(slot: Slot, want: Cup, rnd: () => number): string {
  switch (slot) {
    case 'drink': {
      const fam = DRINKS[want.drink]?.family ?? 'black';
      const lines: Record<Family, string[]> = {
        black: [t('"Black. No milk, no fuss."'), t('They glare at the milk jug.')],
        shot: [t('"I need a SHOT of something."'), t('Their eyes are half shut.')],
        milky: [t('"Something soft and creamy?"'), t('They sniff the steamed milk.')],
      };
      return pick(lines[fam], rnd);
    }
    case 'size':
      return pick(
        [
          [t('"Quick one. My train is in 5."'), t('They hold up a tiny thumb and finger.')],
          [t('"Not too big, not too small."'), t('"A normal one. Medium-ish."')],
          [t('They open a laptop. A long day ahead.'), t('"The BIGGEST one you have."')],
        ][want.size] ?? [t('"Any size."')],
        rnd,
      );
    case 'temp':
      return want.temp === 0
        ? pick([t('They rub their cold hands.'), t('"Brr! Is the heater on?"')], rnd)
        : pick([t('They fan themselves with the menu.'), t('"Phew, the hill was hot!"')], rnd);
    case 'sugar':
      if (want.sugar === 0)
        return pick([t('"No sugar. Doctor\'s orders."'), t('A dentist badge.')], rnd);
      if (want.sugar === 1)
        return pick([t('"Just a little sweet."'), t('"A pinch of sugar?"')], rnd);
      return pick([t('"I have a HUGE sweet tooth."'), t('They are eating a donut already.')], rnd);
  }
}

const HELLOS = [
  t('Ohayo! I know exactly what I want.'),
  t('Hi! You can guess my order, right?'),
  t('Yoshi says you are good. Prove it.'),
  t('Surprise me. But not really.'),
  t('The usual... oh, you are new?'),
  t('Konnichiwa! One coffee. My coffee.'),
];

export interface DaySpec {
  customers: number;
  tells: number;
  shy: boolean;
  regulars: number;
}

/** The day's line: who comes in and in what order. Regulars are filled in as the day goes. */
export function makeDay(spec: DaySpec, rnd: () => number): Customer[] {
  const strangers = STRANGERS.filter((s) => s.sprite !== SHY_SPRITE).sort(() => rnd() - 0.5);
  const day: Customer[] = [];
  // where the two of you turn up first, and where you come back later as the regulars
  const guestAt = new Set([1 + Math.floor(rnd() * 2), 3 + Math.floor(rnd() * 2)]);
  const regularAt = new Set<number>();
  for (let i = 0; i < spec.regulars; i++) regularAt.add(spec.customers - 1 - i * 2);
  let guest = 0;
  let kids = 0;
  let shyAt = -1;
  if (spec.shy)
    do shyAt = 2 + Math.floor(rnd() * (spec.customers - 2));
    while (guestAt.has(shyAt) || regularAt.has(shyAt));
  for (let i = 0; i < spec.customers; i++) {
    const g = guestAt.has(i) ? GUESTS[guest++] : undefined;
    const kid = g === undefined && i !== shyAt && kids === 0 && rnd() < 0.15;
    if (kid) kids++;
    const want = randomCup(rnd, kid);
    let kind: Kind = 'normal';
    if (regularAt.has(i)) kind = 'regular';
    else if (i === shyAt) kind = 'shy';
    else if (g === undefined && rnd() < 0.18) kind = 'chatty';
    const who =
      kind === 'shy'
        ? { name: 'YUKI', sprite: SHY_SPRITE }
        : kid
          ? KID
          : (strangers.pop() ?? { name: 'GUEST', sprite: 4 });
    const name = g?.name ?? who.name;
    day.push({
      name: kid ? t('LITTLE {name}', { name: t(name) }) : t(name),
      look: g?.look ?? { sprite: who.sprite, kid },
      want,
      kind,
      hello: pick(HELLOS, rnd),
      tells: [],
    });
  }
  day.push({
    name: t('YOSHI'),
    look: YOSHI_LOOK,
    want: randomCup(rnd, false),
    kind: 'yoshi',
    hello: t('Now. Make MY coffee.'),
    tells: [],
  });
  for (const c of day) {
    if (c.kind === 'regular') continue;
    const n = c.kind === 'chatty' ? spec.tells + 1 : spec.tells;
    // Yoshi only ever hints at the kind of coffee: he won't say "kind of" when he tastes it
    const slots =
      c.kind === 'yoshi' ? ['drink' as const] : [...SLOTS].sort(() => rnd() - 0.5).slice(0, n);
    c.tells = slots.map((slot) => tellFor(slot, c.want, rnd));
  }
  return day;
}

/** "a LARGE ICED LATTE, 2 SUGARS" */
export function describe(cup: Cup): string {
  const size = t(['SMALL', 'MEDIUM', 'LARGE'][cup.size] ?? '');
  const temp = t(TEMPS[cup.temp] ?? '');
  const drink = DRINKS[cup.drink]?.name ?? '';
  const n = String(cup.sugar);
  const sugar =
    cup.sugar === 0
      ? t('NO SUGAR')
      : cup.sugar > 1
        ? t('{n} SUGARS', { n })
        : t('{n} SUGAR', { n });
  return t('{size} {temp} {drink}, {sugar}', { size, temp, drink, sugar });
}
