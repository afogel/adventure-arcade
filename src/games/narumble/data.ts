// narumble: the sizes, the levels, the seven people you can play and the ten deer stages.
import type { Level } from '../engine/arcade';
import { t } from './i18n';
import type { SheetId } from './people';

/** Canvas pixels per world pixel. */
export const SCALE = 4;
/** The world: 320x180, sixteen wide by nine high, the whole width of a stage's painting. */
export const W = 320,
  H = 180;
/** Where feet stand, and how far left and right a fighter can go. */
export const GROUND = 152,
  LEFT = 40,
  RIGHT = 280;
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
  { n: t('DOE'), m: 1.5, fights: 7, skill: 0.25, bite: 1 },
  { n: t('BUCK'), m: 2, fights: 10, skill: 0.45, bite: 1.15 },
];

/** What a fighter's special does (see fight.ts). */
export type SpecialKind =
  'dash' | 'cloud' | 'scatter' | 'shield' | 'summon' | 'bounce' | 'wave' | 'dazzle';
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
  | 'incense'
  | 'munch'
  | 'twinbow'
  | 'boo'
  | 'jam'
  | 'mob'
  | 'onemore'
  | 'enlighten';
/** What a deer does when it is cracked up on senbei (see fight.ts). */
export type CrackKind =
  | 'zoomies'
  | 'munchies'
  | 'giggles'
  | 'itchies'
  | 'bigeyes'
  | 'stubborn'
  | 'frenzy'
  | 'rage'
  | 'always'
  | 'golden';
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
/** A person's sprite sheet (see people.ts). */
export interface Sheet {
  id: SheetId;
  /** Drawn this many times the usual size (the child is small). */
  size: number;
  /** How many frames the sheet has of the special and of the finishing move. */
  special: number;
  finish: number;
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
  /** A deer from Shikattacku's sprite atlas, or a person with a sheet of their own. */
  body: 'fawn' | 'doe' | 'buck' | 'human';
  sheet?: Sheet;
  /** Walking speed (px/s), the quick hit's damage and reach (px), and energy. */
  speed: number;
  power: number;
  reach: number;
  energy: number;
  special: Special;
  /** The boss's second special, once he is golden. */
  special2?: Special;
  finisher: { name: string; kind: FinishKind };
  /** A deer stage: how many deer there are (one fights, the others run in), each with `energy`. */
  pack?: number;
  /** A deer stage: what a cracker does to them, and what they say when it kicks in. */
  crack?: { name: string; kind: CrackKind; say: string };
  /** The last deer, in front of the Great Buddha. */
  boss?: boolean;
  /** A person: what has to be done before they can be picked (nothing, if they start unlocked). */
  unlock?: string;
  stage: StageId;
  stageName: string;
  /** One line on the fighter-select screen. */
  about: string;
  /** What they say in their speech bubble: as a round starts, with their special, on winning. */
  says: { hello: string; shout: string; win: string };
}

const sheet = (id: SheetId, special: number, finish: number, size = 1): Sheet => ({
  id,
  size,
  special,
  finish,
});

/**
 * The ten deer stages, in the order of the walk from the station to the Great Buddha. Every
 * opponent is a deer; the last is the boss.
 */
export const DEER: readonly FighterDef[] = [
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
    crack: { name: t('ZOOMIES'), kind: 'zoomies', say: t('ZOOMZOOMZOOM!') },
    stage: 'station',
    stageName: t('NARA STATION'),
    about: t('A fawn. Small, quick, impossible to say no to.'),
    says: { hello: t('gib crackasu pwease?'), shout: t('ZOOM!'), win: t('me smol. me win.') },
  },
  {
    id: 'mogu',
    name: 'MOGU-MOGU',
    body: 'doe',
    speed: 64,
    power: 6,
    reach: 26,
    energy: 100,
    special: { name: t('PAPER CHASE'), kind: 'scatter', damage: 5, startup: 0.3 },
    finisher: { name: t('YOU ARE HERE'), kind: 'munch' },
    crack: { name: t('THE MUNCHIES'), kind: 'munchies', say: t('nom nom NOM NOM') },
    stage: 'arcade',
    stageName: t('THE SHOPPING ARCADE'),
    about: t('She eats maps. And tickets. And receipts.'),
    says: { hello: t('is that... a map?'), shout: t('PTOO!'), win: t('tasty. where am I?') },
  },
  {
    id: 'twins',
    name: t('THE TWINS'),
    body: 'fawn',
    pack: 2,
    speed: 88,
    power: 5,
    reach: 22,
    energy: 62,
    special: {
      name: t('PINCER'),
      kind: 'dash',
      damage: 11,
      startup: 0.15,
      speed: 260,
      seconds: 0.4,
    },
    finisher: { name: t('DOUBLE BOW'), kind: 'twinbow' },
    crack: { name: t('GIGGLES'), kind: 'giggles', say: t('hee hee HEE HEE') },
    stage: 'lawn',
    stageName: t('THE PARK LAWN'),
    about: t('Two of them. One fights while the other runs in.'),
    says: { hello: t('two of us. one of you.'), shout: t('NOW!'), win: t('twinsies!') },
  },
  {
    id: 'boroboro',
    name: 'BOROBORO',
    body: 'doe',
    speed: 70,
    power: 6,
    reach: 26,
    energy: 105,
    special: { name: t('SHED CLOUD'), kind: 'cloud', damage: 6, startup: 0.3 },
    finisher: { name: t('ITCHY HUG'), kind: 'fur' },
    crack: { name: t('THE ITCHIES'), kind: 'itchies', say: t('SO. ITCHY.') },
    stage: 'pond',
    stageName: t('SARUSAWA POND'),
    about: t('A mangy deer. Her fur cloud makes you sneeze.'),
    says: {
      hello: t('gib me my crackasu!'),
      shout: t('ACHOO for you!'),
      win: t('itchy. worth it.'),
    },
  },
  {
    id: 'kage',
    name: 'KAGE',
    body: 'doe',
    speed: 84,
    power: 6,
    reach: 24,
    energy: 95,
    special: {
      name: t('LANTERN PEEK'),
      kind: 'dash',
      damage: 12,
      startup: 0.2,
      speed: 340,
      seconds: 0.42,
      through: true,
    },
    finisher: { name: t('BOO'), kind: 'boo' },
    crack: { name: t('BIG EYES'), kind: 'bigeyes', say: t('i see EVERYTHING') },
    stage: 'maples',
    stageName: t('THE LANTERN PATH'),
    about: t('He hides behind the lanterns, and turns up behind you.'),
    says: { hello: t('...behind you.'), shout: t('peek!'), win: t('you saw nothing.') },
  },
  {
    id: 'dokanai',
    name: 'DOKANAI',
    body: 'doe',
    speed: 46,
    power: 8,
    reach: 26,
    energy: 130,
    special: { name: t('SIT-IN'), kind: 'shield', damage: 14, startup: 0.3 },
    finisher: { name: t('TRAFFIC JAM'), kind: 'jam' },
    crack: { name: t('THE STUBBORNS'), kind: 'stubborn', say: t('NO.') },
    stage: 'roadside',
    stageName: t('THE ROADSIDE'),
    about: t('She sits in the road. She will not move.'),
    says: { hello: t('no.'), shout: t('still no.'), win: t('told you. no.') },
  },
  {
    id: 'gang',
    name: t('THE SENBEI GANG'),
    body: 'doe',
    pack: 3,
    speed: 74,
    power: 6,
    reach: 24,
    energy: 54,
    special: { name: t('STACK ATTACK'), kind: 'bounce', damage: 14, startup: 0.15 },
    finisher: { name: t('BOW MOB'), kind: 'mob' },
    crack: { name: t('FEEDING FRENZY'), kind: 'frenzy', say: t('CRACKASU! CRACKASU!') },
    stage: 'stall',
    stageName: t('THE SENBEI STALL'),
    about: t('Three cracker muggers. They take it in turns, mostly.'),
    says: {
      hello: t('nice crackers. hand them over.'),
      shout: t('GET THEM!'),
      win: t('pleasure doing business.'),
    },
  },
  {
    id: 'oyabun',
    name: 'OYABUN',
    body: 'buck',
    speed: 62,
    power: 8,
    reach: 28,
    energy: 120,
    special: {
      name: t('ANTLER CHARGE'),
      kind: 'dash',
      damage: 20,
      startup: 0.42,
      speed: 300,
      seconds: 0.45,
    },
    finisher: { name: t('BOW BATTLE'), kind: 'bow' },
    crack: { name: t('CRACKER RAGE'), kind: 'rage', say: t('WHO ATE MY CRACKASU?!') },
    stage: 'gate',
    stageName: t('NANDAIMON'),
    about: t('The big buck. Slow, strong, very formal.'),
    says: { hello: t('CRACKASU. NOW.'), shout: t('ATTACKU!'), win: t('bow. BOW LOWER.') },
  },
  {
    id: 'karikari',
    name: 'KARI-KARI',
    body: 'fawn',
    speed: 80,
    power: 5,
    reach: 22,
    energy: 100,
    special: { name: t('CRUMB STORM'), kind: 'scatter', damage: 6, startup: 0.2 },
    finisher: { name: t('ONE MORE'), kind: 'onemore' },
    crack: { name: t('WIRED'), kind: 'always', say: t('zzzzz') },
    stage: 'street',
    stageName: t('THE SOUVENIR STREET'),
    about: t('Far too many crackers. Never stops, until she does.'),
    says: {
      hello: t('crackasucrackasucrackasu'),
      shout: t('CRUNCH!'),
      win: t('one more. just one more.'),
    },
  },
  {
    id: 'hakuroku',
    name: t('THE WHITE STAG'),
    body: 'buck',
    boss: true,
    speed: 66,
    power: 8,
    reach: 32,
    energy: 150,
    special: { name: t('THOUSAND BOWS'), kind: 'wave', damage: 12, startup: 0.35 },
    special2: {
      name: t('GOLDEN CHARGE'),
      kind: 'dash',
      damage: 18,
      startup: 0.4,
      speed: 320,
      seconds: 0.45,
    },
    finisher: { name: t('ENLIGHTENMENT'), kind: 'enlighten' },
    crack: { name: t('GOLDEN SENBEI'), kind: 'golden', say: t('THE GOLDEN CRACKASU!') },
    stage: 'hall',
    stageName: t('THE DAIBUTSUDEN'),
    about: t('Hakuroku, the white stag. He keeps the door of the Great Buddha.'),
    says: {
      hello: t('None shall pass un-bowed.'),
      shout: t('BOW.'),
      win: t('Come back when you are calm.'),
    },
  },
];

/** Which deer stages each level walks through. The boss is always last. */
export const LADDERS: readonly (readonly string[])[] = [
  ['kojika', 'mogu', 'twins', 'hakuroku'],
  ['kojika', 'mogu', 'twins', 'boroboro', 'kage', 'oyabun', 'hakuroku'],
  DEER.map((each) => each.id),
];

/** The people you can play, in the order of the fighter-select screen. */
export const HEROES: readonly FighterDef[] = [
  {
    id: 'oji',
    name: 'SENBEI OJI',
    body: 'human',
    sheet: sheet('oji', 4, 3),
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
    sheet: sheet('bib42', 4, 3),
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
    sheet: sheet('junior', 4, 3, 0.74),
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
    unlock: t('Beat THE TWINS'),
    stage: 'lawn',
    stageName: t('THE PARK LAWN'),
    about: t('A child on holiday. He bites, and he gets the cracker back.'),
    says: { hello: t('Are we there yet?'), shout: t('CHOMP!'), win: t('I want ice cream!') },
  },
  {
    id: 'bob',
    name: 'BACKPACK BOB',
    body: 'human',
    sheet: sheet('bob', 4, 2),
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
    id: 'isabelle',
    name: 'ISABELLE',
    body: 'human',
    sheet: sheet('isabelle', 4, 3, 0.8),
    speed: 72,
    power: 6,
    reach: 30,
    energy: 95,
    special: { name: t('RING LIGHT'), kind: 'dazzle', damage: 10, startup: 0.3 },
    finisher: { name: t('GROUP SELFIE'), kind: 'photo' },
    stage: 'maples',
    stageName: t('THE LANTERN PATH'),
    about: t('Here for the content. A long tripod, and a ring light nobody can look at.'),
    says: {
      hello: t('Hi guys, welcome back!'),
      shout: t('Lights on!'),
      win: t('Like and subscribe!'),
    },
  },
  {
    id: 'svetlana',
    name: 'SVETLANA',
    body: 'human',
    sheet: sheet('svetlana', 3, 3),
    speed: 70,
    power: 7,
    reach: 28,
    energy: 95,
    special: { name: t('HUSBAND!'), kind: 'summon', damage: 18, startup: 0.2 },
    finisher: { name: t('BAG CHECK'), kind: 'stampede' },
    unlock: t('Beat the WHITE STAG'),
    stage: 'pond',
    stageName: t('SARUSAWA POND'),
    about: t('A very fine handbag, full of crackers. Her husband does the slapping.'),
    says: { hello: t('Do not touch the bag.'), shout: t('BORIS!'), win: t('Boris, we go.') },
  },
  {
    id: 'senbeimaru',
    name: 'SENBEIMARU',
    body: 'human',
    sheet: sheet('senbeimaru', 4, 3),
    speed: 66,
    power: 7,
    reach: 24,
    energy: 105,
    special: { name: t('BELLY BOUNCE'), kind: 'bounce', damage: 16, startup: 0.15 },
    finisher: { name: t('PHOTO OP'), kind: 'photo' },
    unlock: t('Beat OYABUN'),
    stage: 'street',
    stageName: t('THE SOUVENIR STREET'),
    about: t('The senbei mascot. Round, bouncy, always ready for a photo.'),
    says: { hello: t('Welcome to Nara!!'), shout: t('BOING!'), win: t('Photo? Photo!') },
  },
  {
    id: 'monk',
    name: t('THE MONK'),
    body: 'human',
    sheet: sheet('monk', 3, 2),
    speed: 64,
    power: 7,
    reach: 24,
    energy: 105,
    special: { name: t('BELL RING'), kind: 'wave', damage: 12, startup: 0.3 },
    finisher: { name: t('INCENSE CLOUD'), kind: 'incense' },
    unlock: t('Beat the WHITE STAG on BUCK'),
    stage: 'hall',
    stageName: t('THE DAIBUTSUDEN'),
    about: t('He keeps the Great Buddha hall. Jump when the bell rings.'),
    says: { hello: t('Breathe in...'), shout: t('Ding.'), win: t('...and breathe out.') },
  },
];

/** Everyone, for the drawing check. */
export const ROSTER: readonly FighterDef[] = [...DEER, ...HEROES];
