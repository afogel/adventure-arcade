// narumble: the sizes, the levels and the ten fighters.
import type { Level } from '../engine/arcade';
import { t } from './i18n';

/** Canvas pixels per world pixel. */
export const SCALE = 4;
/** The world: 270x180, three wide by two high. */
export const W = 270,
  H = 180;
/** Where feet stand, and how far left and right a fighter can go. */
export const GROUND = 152,
  LEFT = 40,
  RIGHT = 230;
export const MAX_SCORE = 60_000;
/** Seconds in a round, and rounds needed to win a match. */
export const ROUND_SECONDS = 40,
  ROUNDS_TO_WIN = 2;
/** The most specials a fighter can hold. */
export const MAX_METER = 3;

export interface FightLevel extends Level {
  /** How many opponents stand between you and the Great Buddha. */
  fights: number;
  /** How sharp the opponents are, 0 to 1, before the ladder makes them sharper. */
  skill: number;
  /** What their hits are multiplied by. */
  bite: number;
}

export const LEVELS: readonly [FightLevel, FightLevel, FightLevel] = [
  { n: t('FAWN'), m: 1, fights: 4, skill: 0.05, bite: 0.8 },
  { n: t('DOE'), m: 1.5, fights: 6, skill: 0.25, bite: 1 },
  { n: t('BUCK'), m: 2, fights: 9, skill: 0.45, bite: 1.15 },
];

/** What a fighter's special does (see fight.ts). */
export type SpecialKind = 'dash' | 'cloud' | 'scatter' | 'shield' | 'summon' | 'bounce' | 'wave';
/** How a fighter's finishing move plays (see finish.ts). */
export type FinishKind =
  | 'hearts'
  | 'fur'
  | 'bow'
  | 'sweep'
  | 'tape'
  | 'wail'
  | 'avalanche'
  | 'stampede'
  | 'photo'
  | 'incense';
export type StageId =
  | 'station'
  | 'arcade'
  | 'lawn'
  | 'pond'
  | 'maples'
  | 'roadside'
  | 'stall'
  | 'gate'
  | 'street'
  | 'hall';
export type Extra = 'broom' | 'bib' | 'cap' | 'pack' | 'bag' | 'mascot' | 'monk' | 'boris';

/** How a code-drawn person looks. */
export interface Look {
  skin: string;
  hair: string;
  top: string;
  bottom: string;
  shoes: string;
  extra: Extra;
  /** Drawn this many times the usual size (the child is small, the husband is big). */
  size: number;
}

export interface Special {
  name: string;
  kind: SpecialKind;
  damage: number;
  /** Seconds before it does anything. */
  startup: number;
  /** dash: pixels a second, seconds, whether it runs through to the far side, energy won back. */
  speed?: number;
  seconds?: number;
  through?: boolean;
  heal?: number;
}

export interface FighterDef {
  id: string;
  name: string;
  /** A deer from the sprite atlas, or a person drawn in code. */
  body: 'fawn' | 'doe' | 'buck' | 'human';
  mangy?: boolean;
  look?: Look;
  /** Walking speed (px/s), the quick hit's damage and reach (px), and energy. */
  speed: number;
  power: number;
  reach: number;
  energy: number;
  special: Special;
  finisher: { name: string; kind: FinishKind };
  stage: StageId;
  stageName: string;
  /** One line on the fighter-select screen. */
  about: string;
  /** What they say in their speech bubble: as a round starts, with their special, on winning. */
  says: { hello: string; shout: string; win: string };
}

const person = (
  skin: string,
  hair: string,
  top: string,
  bottom: string,
  shoes: string,
  extra: Extra,
  size = 1,
): Look => ({ skin, hair, top, bottom, shoes, extra, size });

/** The husband who answers "Husband!". */
export const BORIS: Look = person(
  '#f0c8a0',
  '#3a3a44',
  '#2f5fa8',
  '#22262e',
  '#e8e8e8',
  'boris',
  1.2,
);

/** The fighters, in the order of the fighter-select screen. The last one guards the hall. */
export const ROSTER: readonly FighterDef[] = [
  {
    id: 'kojika',
    name: 'KOJIKA',
    body: 'fawn',
    speed: 92,
    power: 5,
    reach: 22,
    energy: 85,
    special: {
      name: t('WOBBLE DASH'),
      kind: 'dash',
      damage: 13,
      startup: 0.1,
      speed: 250,
      seconds: 0.4,
    },
    finisher: { name: t('PUPPY EYES'), kind: 'hearts' },
    stage: 'maples',
    stageName: t('THE LANTERN PATH'),
    about: t('A fawn. Small, quick, impossible to say no to.'),
    says: { hello: t('gib crackasu pwease?'), shout: t('ZOOM!'), win: t('me smol. me win.') },
  },
  {
    id: 'boroboro',
    name: 'BOROBORO',
    body: 'doe',
    mangy: true,
    speed: 70,
    power: 6,
    reach: 26,
    energy: 100,
    special: { name: t('SHED CLOUD'), kind: 'cloud', damage: 6, startup: 0.3 },
    finisher: { name: t('ITCHY HUG'), kind: 'fur' },
    stage: 'roadside',
    stageName: t('THE ROADSIDE'),
    about: t('A mangy deer. Her fur cloud makes you sneeze.'),
    says: {
      hello: t('gib me my crackasu!'),
      shout: t('ACHOO for you!'),
      win: t('itchy. worth it.'),
    },
  },
  {
    id: 'oyabun',
    name: 'OYABUN',
    body: 'buck',
    speed: 62,
    power: 8,
    reach: 28,
    energy: 115,
    special: {
      name: t('ANTLER CHARGE'),
      kind: 'dash',
      damage: 20,
      startup: 0.42,
      speed: 300,
      seconds: 0.45,
    },
    finisher: { name: t('BOW BATTLE'), kind: 'bow' },
    stage: 'gate',
    stageName: t('NANDAIMON'),
    about: t('The big buck. Slow, strong, very formal.'),
    says: { hello: t('CRACKASU. NOW.'), shout: t('ATTACKU!'), win: t('bow. BOW LOWER.') },
  },
  {
    id: 'oji',
    name: 'SENBEI OJI',
    body: 'human',
    look: person('#e8b890', '#9a9aa2', '#f4f0e6', '#2b3a66', '#3a2a20', 'broom'),
    speed: 68,
    power: 6,
    reach: 34,
    energy: 100,
    special: { name: t('CRACKER SCATTER'), kind: 'scatter', damage: 6, startup: 0.25 },
    finisher: { name: t('CLEAN SWEEP'), kind: 'sweep' },
    stage: 'stall',
    stageName: t('THE SENBEI STALL'),
    about: t('The cracker seller. A long broom and senbei in every direction.'),
    says: {
      hello: t('200 yen. No discounts.'),
      shout: t('Have them ALL!'),
      win: t("They've been spicy lately."),
    },
  },
  {
    id: 'bib42',
    name: 'BIB 42',
    body: 'human',
    look: person('#f0c8a0', '#2a2020', '#2b3a66', '#1c1c24', '#ff6a4a', 'bib'),
    speed: 100,
    power: 5,
    reach: 22,
    energy: 95,
    special: {
      name: t('SECOND WIND'),
      kind: 'dash',
      damage: 12,
      startup: 0.1,
      speed: 330,
      seconds: 0.5,
      through: true,
    },
    finisher: { name: t('FINISH LINE'), kind: 'tape' },
    stage: 'station',
    stageName: t('NARA STATION'),
    about: t('A marathon runner. Fastest feet in Nara, runs right through you.'),
    says: {
      hello: t("Sorry, I'm on a personal best!"),
      shout: t('On your left!'),
      win: t('Is this still the marathon?'),
    },
  },
  {
    id: 'junior',
    name: 'JUNIOR',
    body: 'human',
    look: person('#f6cfa8', '#c98a3a', '#e8483a', '#3a5a9a', '#f4f0e6', 'cap', 0.72),
    speed: 88,
    power: 5,
    reach: 18,
    energy: 85,
    special: {
      name: t('CHOMP'),
      kind: 'dash',
      damage: 12,
      startup: 0.1,
      speed: 220,
      seconds: 0.3,
      heal: 8,
    },
    finisher: { name: t('ARE WE THERE YET'), kind: 'wail' },
    stage: 'lawn',
    stageName: t('THE PARK LAWN'),
    about: t('A child on holiday. He bites, and he gets the cracker back.'),
    says: { hello: t('Are we there yet?'), shout: t('CHOMP!'), win: t('I want ice cream!') },
  },
  {
    id: 'bob',
    name: 'BACKPACK BOB',
    body: 'human',
    look: person('#f0c8a0', '#b0763a', '#3aa6a0', '#b8a070', '#f4f0e6', 'pack'),
    speed: 60,
    power: 7,
    reach: 22,
    energy: 110,
    special: { name: t('FRONT PACK'), kind: 'shield', damage: 14, startup: 0.25 },
    finisher: { name: t('OVERPACKED'), kind: 'avalanche' },
    stage: 'arcade',
    stageName: t('THE SHOPPING ARCADE'),
    about: t('A tourist with a huge backpack. Worn on the front, nothing gets through.'),
    says: {
      hello: t('Is this the Great Buddha?'),
      shout: t('I packed for this!'),
      win: t('Five stars. Would fight again.'),
    },
  },
  {
    id: 'svetlana',
    name: 'SVETLANA',
    body: 'human',
    look: person('#f6d4b8', '#f0d878', '#f0e6d0', '#f0e6d0', '#5a3a2a', 'bag'),
    speed: 70,
    power: 7,
    reach: 28,
    energy: 95,
    special: { name: t('HUSBAND!'), kind: 'summon', damage: 18, startup: 0.2 },
    finisher: { name: t('BAG CHECK'), kind: 'stampede' },
    stage: 'pond',
    stageName: t('SARUSAWA POND'),
    about: t('A very fine handbag, full of crackers. Her husband does the slapping.'),
    says: { hello: t('Do not touch the bag.'), shout: t('BORIS!'), win: t('Boris, we go.') },
  },
  {
    id: 'senbeimaru',
    name: 'SENBEIMARU',
    body: 'human',
    look: person('#d9a860', '#d9a860', '#3f8a4a', '#f4f0e6', '#f4f0e6', 'mascot'),
    speed: 66,
    power: 7,
    reach: 24,
    energy: 105,
    special: { name: t('BELLY BOUNCE'), kind: 'bounce', damage: 16, startup: 0.15 },
    finisher: { name: t('PHOTO OP'), kind: 'photo' },
    stage: 'street',
    stageName: t('THE SOUVENIR STREET'),
    about: t('The senbei mascot. Round, bouncy, always ready for a photo.'),
    says: { hello: t('Welcome to Nara!!'), shout: t('BOING!'), win: t('Photo? Photo!') },
  },
  {
    id: 'monk',
    name: t('THE MONK'),
    body: 'human',
    look: person('#e8b890', '#e8b890', '#5a5a64', '#5a5a64', '#8a6a3a', 'monk'),
    speed: 64,
    power: 7,
    reach: 24,
    energy: 105,
    special: { name: t('BELL RING'), kind: 'wave', damage: 12, startup: 0.3 },
    finisher: { name: t('INCENSE CLOUD'), kind: 'incense' },
    stage: 'hall',
    stageName: t('THE DAIBUTSUDEN'),
    about: t('He keeps the Great Buddha hall. Jump when the bell rings.'),
    says: { hello: t('Breathe in...'), shout: t('Ding.'), win: t('...and breathe out.') },
  },
];
