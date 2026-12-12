// Omakasher's menu: every dish, the eight courses, the drinks, the three levels and the length of
// the meal. Pure data: no state, no drawing.
import type { Level as ArcadeLevel } from '../engine/arcade';
import { t } from './i18n';

/** What a dish is: kosher food, treif food, or one of the two drinks (both kosher power-ups). */
export type DishKind = 'kosher' | 'treif' | 'tea' | 'sake';

export interface Dish {
  name: string;
  kind: DishKind;
  /** how much it fills you (before the level's fillRate) */
  fills: number;
  /** shown when you eat it by mistake (or waste it) */
  why: string;
  /** tea or sake */
  drink: boolean;
}

export interface Course {
  name: string;
  sub: string;
  /** ids of the course's kosher and treif dishes */
  kosher: readonly number[];
  treif: readonly number[];
  /** tilts the odds towards treif (see chooseDish in main.ts) */
  lean?: number;
}

export interface Level extends ArcadeLevel {
  speed: number;
  kosherOdds: number;
  lidOdds: number;
  namesFrom: number;
  fillRate: number;
}

/** The belly is full at this many %. */
export const GOAL = 100;
/** Treif bites before you're out. */
export const STRIKES = 3;
/** Seconds per course. */
export const COURSE_LEN = 15;

/*
  The house rules (also in the PR): beef and chicken come from the ryokan's kosher butcher, so
  they're fine on their own; fish need fins and scales; no pork, shellfish, octopus or eel; no meat
  with milk; grape wine needs certification (sake and tea are fine).

  Each row: name, kind, fills, why.
    kind  'kosher' | 'treif' | 'tea' | 'sake' (drinks are kosher, fill nothing and are power-ups)
    fills how much it fills you (before the level's fillRate)
    why   shown when you eat it by mistake (or waste it)
  The order is the order of the cells in the dish atlas (tools/build_omakasher.py): don't reorder.
*/
const ROWS: readonly (readonly [name: string, kind: DishKind, fills: number, why: string])[] = [
  ['CHASHU RAMEN', 'treif', 0, 'chashu is pork'],
  ['GYUDON', 'kosher', 6, 'beef bowl'],
  ['MISO SOUP', 'kosher', 3, 'tofu, seaweed, fish dashi'],
  ['BENTO', 'kosher', 6, 'rice, egg, chicken karaage'],
  ['TEMPURA UDON', 'treif', 0, 'a shrimp on top'],
  ['SUSHI', 'kosher', 5, 'tuna and salmon'],
  ['SASHIMI', 'kosher', 4, 'tuna, yellowtail, bream'],
  ['EBI TEMPURA', 'treif', 0, 'ebi = shrimp'],
  ['TAKOYAKI', 'treif', 0, 'tako = octopus'],
  ['GYOZA', 'treif', 0, 'pork filling'],
  ['ONIGIRI', 'kosher', 5, 'rice and nori'],
  ['YAKITORI', 'kosher', 4, 'chicken skewers'],
  ['DANGO', 'kosher', 3, 'rice dumplings'],
  ['TAIYAKI', 'kosher', 3, 'a cake, not a fish'],
  ['EDAMAME', 'kosher', 2, 'soybeans'],
  ['TAMAGOYAKI', 'kosher', 3, 'rolled omelette'],
  ['CURRY RICE', 'treif', 0, 'milky roux, meat stock'],
  ['GREEN TEA', 'tea', 0, 'tea'],
  ['SAKE', 'sake', 0, 'rice wine'],
  ['GOMA TOFU', 'kosher', 3, 'sesame tofu'],
  ['HASSUN', 'treif', 0, 'a shrimp on the board'],
  ['OTSUKURI', 'kosher', 4, 'tuna and bream'],
  ['SUIMONO', 'kosher', 3, 'clear soup, fish cake'],
  ['EBI CHAWANMUSHI', 'treif', 0, 'a shrimp in the custard'],
  ['NIMONO', 'kosher', 4, 'simmered vegetables'],
  ['AYU SHIOYAKI', 'kosher', 4, 'sweetfish has scales'],
  ['TOFU NABE', 'kosher', 4, 'tofu and mushrooms'],
  ['TEMPURA', 'treif', 0, 'shrimp in the mix'],
  ['TAKO SUNOMONO', 'treif', 0, 'octopus'],
  ['BEEF NIMONO', 'kosher', 5, 'beef and kabocha'],
  ['TAKIKOMI GOHAN', 'kosher', 6, 'mushroom rice'],
  ['TSUKEMONO', 'kosher', 2, 'pickles'],
  ['AKADASHI', 'kosher', 3, 'red miso, tofu'],
  ['WAGASHI', 'kosher', 3, 'bean sweets'],
  ['MELON', 'kosher', 3, 'fruit'],
  ['MATCHA', 'tea', 0, 'tea'],
  ['SENCHA', 'tea', 0, 'tea'],
  ['SAKE SET', 'sake', 0, 'rice wine'],
  ['KAKUNI', 'treif', 0, 'pork belly'],
  ['TONJIRU', 'treif', 0, 'ton = pork'],
  ['BUTA SHABU', 'treif', 0, 'buta = pork'],
  ['KUSHIKATSU', 'treif', 0, 'pork and shrimp'],
  ['TORI CHAWANMUSHI', 'kosher', 4, 'chicken and shiitake'],
  ['SHOGAYAKI', 'treif', 0, 'ginger pork'],
  ['BEEF STEAK', 'kosher', 5, 'grilled beef'],
  ['TONKATSU', 'treif', 0, 'pork cutlet'],
  ['TAKO SASHIMI', 'treif', 0, 'octopus slices'],
  ['HAMAGURI SOUP', 'treif', 0, 'clams'],
  ['UNAJU', 'treif', 0, 'eel has no scales'],
  ['SANMA & GINKGO', 'kosher', 4, 'saury has scales'],
  ['KABOCHA NIMONO', 'kosher', 4, 'simmered squash'],
  ['PICKLES', 'kosher', 2, 'cucumber, umeboshi'],
  ['NERIKIRI', 'kosher', 3, 'bean paste sweet'],
  ['KAKI & WINE', 'treif', 0, 'uncertified grape wine'],
  ['KATSUDON', 'treif', 0, 'pork cutlet'],
  ['KATSU CURRY', 'treif', 0, 'pork cutlet'],
  ['OKONOMIYAKI', 'treif', 0, 'pork belly inside'],
  ['NEGIMA', 'kosher', 4, 'chicken and leek'],
  ['KATSU SANDO', 'treif', 0, 'pork cutlet'],
  ['NIKUMAN', 'treif', 0, 'pork bun'],
  ['TONPEIYAKI', 'treif', 0, 'pork omelette'],
];

/** Every dish, indexed by its id (its cell in the dish atlas). */
export const DISHES: readonly Dish[] = ROWS.map(([name, kind, fills, why]) => ({
  name: t(name),
  kind,
  fills,
  why: t(why),
  drink: kind === 'tea' || kind === 'sake',
}));

/**
 * The eight courses of a kaiseki, in order: the ids of their kosher and treif dishes. `lean`
 * tilts the odds towards treif (and is softened by a flat +.12): agemono is a minefield.
 */
export const COURSES: readonly Course[] = [
  { name: t('SAKIZUKE'), sub: t('appetizers'), kosher: [14, 19, 15, 49, 51], treif: [8, 20, 28] },
  { name: t('SUIMONO'), sub: t('soup'), kosher: [2, 22, 32], treif: [39, 47] },
  { name: t('OTSUKURI'), sub: t('sashimi'), kosher: [5, 6, 21], treif: [46, 28, 48] },
  { name: t('NIMONO'), sub: t('simmered'), kosher: [24, 29, 26, 42, 50], treif: [38, 23, 40] },
  { name: t('YAKIMONO'), sub: t('grilled'), kosher: [25, 11, 57, 44, 49], treif: [48, 43] },
  {
    name: t('AGEMONO'),
    sub: t('fried: careful!'),
    kosher: [3, 15],
    treif: [7, 27, 9, 41, 45, 8, 56],
    lean: 0.6,
  },
  {
    name: t('SHOKUJI'),
    sub: t('rice & noodles'),
    kosher: [1, 10, 30, 31],
    treif: [0, 4, 16, 54, 55, 58, 59, 60],
  },
  { name: t('MIZUMONO'), sub: t('dessert'), kosher: [12, 13, 33, 34, 52], treif: [53] },
];

/** Ids of the drinks served between dishes, in any course. */
export const TEAS: readonly number[] = [17, 35, 36];
export const SAKES: readonly number[] = [18, 37];

/**
 * The levels. `n` (name) and `m` (score multiplier) are the arcade's shared level fields.
 *   speed      how fast the service runs
 *   kosherOdds how often the kitchen sends a kosher dish rather than treif
 *   lidOdds    how often a dish comes covered
 *   namesFrom  when dish names show: 0 always, .5 from halfway down the table, 2 never
 *   fillRate   how much each dish fills you (the meal is long enough only with few mistakes)
 */
export const LEVELS: readonly Level[] = [
  { n: t('SHOJIN'), m: 1, speed: 1, kosherOdds: 0.56, lidOdds: 0.12, namesFrom: 0, fillRate: 0.72 },
  {
    n: t('KAISEKI'),
    m: 1.5,
    speed: 1.18,
    kosherOdds: 0.5,
    lidOdds: 0.2,
    namesFrom: 0.5,
    fillRate: 0.64,
  },
  {
    n: t('OMAKASE'),
    m: 2,
    speed: 1.36,
    kosherOdds: 0.46,
    lidOdds: 0.28,
    namesFrom: 2,
    fillRate: 0.56,
  },
];
