// seoulingo: pure Korean SOV word-order parser with live Batchim (받침) particle harmony,
// speech-level classification (formal / polite / vibe), and ZPD self-repair diagnostics.
// Kept free of DOM / i18n imports so tests run directly in Node.

import {
  WORDS,
  isDrinkWord,
  isFoodWord,
  isHydrationWord,
  isOrderableWord,
  isParticleWord,
  type SpeechLevel,
  type WordId,
  type Zone,
} from './vocab';

export const MAX_PHRASE = 5;

export type Intent =
  | 'order'
  | 'food_order'
  | 'water'
  | 'combo_order'
  | 'encore'
  | 'bill'
  | 'ask'
  | 'thanks'
  | 'farewell'
  | 'taste'
  | 'banter'
  | 'toast'
  | 'invalid';

export type Quality = 'broken' | 'clean' | 'formal' | 'combo' | 'invalid';

export type BatchimState = 'matched' | 'mismatch' | 'none';

export interface ParseResult {
  valid: boolean;
  intent: Intent;
  quality: Quality;
  speechLevel: SpeechLevel;
  batchimState: BatchimState;
  batchimTip: string;
  zones: readonly Zone[];
  drinks: readonly WordId[];
  foods: readonly WordId[];
  quantity: number;
  usedStrictCounter: boolean;
  usedParticle: boolean;
  isComboDrink: boolean;
  isAnjuPair: boolean;
  isSharedToast: boolean;
  hasJalMeogeosseoyo: boolean;
  hasGoodBye: boolean;
  hasNewYear: boolean;
  isOrderFlip: boolean;
  isBatchimSlip: boolean;
  lesson: string;
  roman: string;
  hangul: string;
}

const COUNT_WORDS: ReadonlySet<WordId> = new Set(['hana', 'dul', 'han_jan', 'du_jan', 'hana_deo']);
const BOOSTER_WORDS: ReadonlySet<WordId> = new Set(['jinjja', 'wanjeon', 'neomu', 'michin']);
const TASTE_WORDS: ReadonlySet<WordId> = new Set(['masisseoyo', 'jjonmat', 'daebak', 'jjang']);
const THANKS_WORDS: ReadonlySet<WordId> = new Set(['gomawoyo', 'gamsahamnida']);
const TOAST_WORDS: ReadonlySet<WordId> = new Set(['geonbae', 'jjan']);
const OBJ_PARTICLES: ReadonlySet<WordId> = new Set(['eul', 'reul']);
const TOPIC_PARTICLES: ReadonlySet<WordId> = new Set(['eun', 'neun']);
const SUBJ_PARTICLES: ReadonlySet<WordId> = new Set(['i_subj', 'ga']);

function isCount(id: WordId): boolean {
  return COUNT_WORDS.has(id);
}

function isBooster(id: WordId): boolean {
  return BOOSTER_WORDS.has(id);
}

function isTaste(id: WordId): boolean {
  return TASTE_WORDS.has(id);
}

function isToast(id: WordId): boolean {
  return TOAST_WORDS.has(id);
}

function isObjParticle(id: WordId): boolean {
  return OBJ_PARTICLES.has(id);
}

function isTopicParticle(id: WordId): boolean {
  return TOPIC_PARTICLES.has(id);
}

function isSubjParticle(id: WordId): boolean {
  return SUBJ_PARTICLES.has(id);
}

function formatText(tiles: readonly WordId[]): { roman: string; hangul: string } {
  return {
    roman: tiles.map((id) => WORDS[id].roman).join(' '),
    hangul: tiles.map((id) => WORDS[id].hangul).join(' '),
  };
}

function collectZones(tiles: readonly WordId[]): Zone[] {
  const set = new Set<Zone>();
  for (const id of tiles) {
    const z = WORDS[id].zone;
    if (z !== 'standard') set.add(z);
  }
  return set.size > 0 ? [...set] : ['standard'];
}

interface BatchimCheck {
  state: BatchimState;
  tip: string;
}

function checkBatchim(noun: WordId, particle: WordId): BatchimCheck {
  const nDef = WORDS[noun];
  if (nDef.batchim === undefined) {
    return { state: 'none', tip: '' };
  }
  const wantsConsonant = particle === 'eul' || particle === 'eun' || particle === 'i_subj';
  const expected: WordId =
    particle === 'eul' || particle === 'reul'
      ? nDef.batchim
        ? 'eul'
        : 'reul'
      : particle === 'eun' || particle === 'neun'
        ? nDef.batchim
          ? 'eun'
          : 'neun'
        : nDef.batchim
          ? 'i_subj'
          : 'ga';

  if (nDef.batchim === wantsConsonant) {
    return { state: 'matched', tip: '' };
  }

  const lastSyl = nDef.syllables[nDef.syllables.length - 1];
  const block = lastSyl?.block ?? nDef.hangul;
  const endDesc = nDef.batchim
    ? `${block} has a bottom consonant (받침)`
    : `${block} ends in a vowel (no 받침)`;
  const expDef = WORDS[expected];
  const gotDef = WORDS[particle];
  return {
    state: 'mismatch',
    tip: `${nDef.hangul} (${endDesc}) → swap ${gotDef.hangul} (${gotDef.roman}) for ${expDef.hangul} (${expDef.roman})!`,
  };
}

function classifySpeechLevel(
  tiles: readonly WordId[],
  usedStrictCounter: boolean,
  usedParticle: boolean,
  fallback: SpeechLevel,
): SpeechLevel {
  if (
    tiles.some(
      (id) =>
        id === 'jjonmat' ||
        id === 'jjan' ||
        id === 'daebak' ||
        id === 'jjang' ||
        id === 'heol' ||
        id === 'saehae_bok' ||
        id === 'jinjja' ||
        id === 'wanjeon' ||
        id === 'michin' ||
        id === 'seobiseu' ||
        id === 'geonbae',
    )
  ) {
    return 'vibe';
  }
  if (
    tiles.includes('butakhaeyo') ||
    tiles.includes('gamsahamnida') ||
    tiles.includes('jal_meogeosseoyo') ||
    tiles.includes('annyeonghi') ||
    ((usedStrictCounter || usedParticle) &&
      (tiles.includes('juseyo') || tiles.includes('butakhaeyo')))
  ) {
    return 'formal';
  }
  return fallback;
}

interface MatchedPhrase {
  intent: Exclude<Intent, 'invalid'>;
  quality: Exclude<Quality, 'invalid'>;
  speechLevel: SpeechLevel;
  batchimState: BatchimState;
  batchimTip: string;
  drinks: WordId[];
  foods: WordId[];
  quantity: number;
  usedStrictCounter: boolean;
  usedParticle: boolean;
  isComboDrink: boolean;
  isAnjuPair: boolean;
  isSharedToast: boolean;
  hasJalMeogeosseoyo: boolean;
  hasGoodBye: boolean;
  hasNewYear: boolean;
}

function matchOrderOrToast(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasOpener = false;
  if (tiles[idx] === 'jeogiyo') {
    idx += 1;
    hasOpener = true;
  }
  if (tiles[idx] === 'jom') {
    idx += 1;
    hasOpener = true;
  }
  if (idx >= n) return null;

  // Standalone encore ("hana deo" / "jeogiyo hana deo butakhaeyo")
  if (tiles[idx] === 'hana_deo') {
    idx += 1;
    let closer: WordId | undefined;
    if (idx < n) {
      const next = tiles[idx];
      if (next === 'juseyo' || next === 'butakhaeyo' || next === 'geonbae' || next === 'jjan') {
        closer = next;
        idx += 1;
      } else {
        return null;
      }
    }
    if (idx !== n) return null;
    const isFormal = closer === 'butakhaeyo';
    const isToastCloser = closer === 'geonbae' || closer === 'jjan';
    const isClean = closer === 'juseyo' || hasOpener || isToastCloser;
    return {
      intent: isToastCloser ? 'toast' : 'encore',
      quality: isFormal ? 'formal' : isClean ? 'combo' : 'clean',
      speechLevel: classifySpeechLevel(
        tiles,
        true,
        false,
        isToastCloser ? 'vibe' : isFormal ? 'formal' : 'polite',
      ),
      batchimState: 'none',
      batchimTip: '',
      drinks: [],
      foods: [],
      quantity: 1,
      usedStrictCounter: true,
      usedParticle: false,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: false,
      hasJalMeogeosseoyo: false,
      hasGoodBye: false,
      hasNewYear: false,
    };
  }

  // Standalone toast ("[jeogiyo?] [count?] geonbae|jjan [jjan|saehae_bok?]")
  const maybeCountOrToast = tiles[idx];
  const nextAfterCount = tiles[idx + 1];
  if (
    maybeCountOrToast !== undefined &&
    (isToast(maybeCountOrToast) ||
      (isCount(maybeCountOrToast) && nextAfterCount !== undefined && isToast(nextAfterCount)))
  ) {
    let qty = 1;
    let usedStrict = false;
    if (isCount(maybeCountOrToast)) {
      qty = WORDS[maybeCountOrToast].qty ?? 1;
      usedStrict = WORDS[maybeCountOrToast].strictCounter === true;
      idx += 1;
    }
    const firstToast = tiles[idx];
    if (firstToast === undefined || !isToast(firstToast)) return null;
    idx += 1;
    let hasExtra = false;
    let hasNewYear = false;
    if (idx < n) {
      const tail = tiles[idx];
      if (tail === 'jjan' && firstToast === 'geonbae') {
        hasExtra = true;
        idx += 1;
      } else if (tail === 'saehae_bok') {
        hasExtra = true;
        hasNewYear = true;
        idx += 1;
      } else {
        return null;
      }
    }
    if (idx !== n) return null;
    return {
      intent: 'toast',
      quality: qty >= 2 || hasExtra ? 'combo' : 'clean',
      speechLevel: 'vibe',
      batchimState: 'none',
      batchimTip: '',
      drinks: [],
      foods: [],
      quantity: qty,
      usedStrictCounter: usedStrict,
      usedParticle: false,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: qty >= 2,
      hasJalMeogeosseoyo: false,
      hasGoodBye: false,
      hasNewYear,
    };
  }

  // Orderable head: <item> | <item1> hago <item2>
  const first = tiles[idx];
  if (first === undefined || !isOrderableWord(first)) return null;
  const items: WordId[] = [first];
  let lastNoun: WordId = first;
  idx += 1;

  if (idx + 1 < n && tiles[idx] === 'hago') {
    const second = tiles[idx + 1];
    if (second === undefined || !isOrderableWord(second) || second === first) return null;
    items.push(second);
    lastNoun = second;
    idx += 2;
  }

  const drinks = items.filter((item) => isDrinkWord(item));
  const foods = items.filter((item) => isFoodWord(item));
  const isComboItem = items.length > 1;
  const isAnjuPair = drinks.length > 0 && foods.length > 0;

  let usedParticle = false;
  let batchim: BatchimCheck = { state: 'none', tip: '' };
  const maybePart = tiles[idx];
  if (maybePart !== undefined && isObjParticle(maybePart)) {
    usedParticle = true;
    batchim = checkBatchim(lastNoun, maybePart);
    idx += 1;
  }

  let hasJom = false;
  if (idx < n && tiles[idx] === 'jom') {
    hasJom = true;
    idx += 1;
  }

  let quantity = 1;
  let usedStrictCounter = false;
  let hasEncoreWord = false;
  let hasCount = false;
  const maybeCount = tiles[idx];
  if (maybeCount !== undefined && isCount(maybeCount)) {
    hasCount = true;
    quantity = WORDS[maybeCount].qty ?? 1;
    usedStrictCounter = WORDS[maybeCount].strictCounter === true;
    hasEncoreWord = WORDS[maybeCount].isEncore === true;
    idx += 1;
  }

  let closer: WordId | undefined;
  if (idx < n) {
    const next = tiles[idx];
    if (next === 'juseyo' || next === 'butakhaeyo' || next === 'geonbae' || next === 'jjan') {
      closer = next;
      idx += 1;
    } else {
      return null;
    }
  }
  if (idx !== n) return null;

  const isToastCloser = closer === 'geonbae' || closer === 'jjan';
  if (usedParticle && !hasCount && closer === undefined) return null;
  if (hasJom && !hasCount && closer === undefined) return null;
  if (usedParticle && isToastCloser) return null;
  if (foods.length > 0 && (usedStrictCounter || isToastCloser)) return null;

  const isWater =
    drinks.length === 1 &&
    foods.length === 0 &&
    drinks[0] !== undefined &&
    isHydrationWord(drinks[0]);
  const intent: Exclude<Intent, 'invalid'> = isToastCloser
    ? 'toast'
    : isComboItem
      ? 'combo_order'
      : hasEncoreWord
        ? 'encore'
        : foods.length > 0
          ? 'food_order'
          : isWater
            ? 'water'
            : 'order';

  let quality: Exclude<Quality, 'invalid'> = 'broken';
  if (closer === 'butakhaeyo') {
    quality = usedParticle || hasOpener || usedStrictCounter ? 'formal' : 'clean';
  } else if (isComboItem || hasEncoreWord || (isToastCloser && quantity >= 2)) {
    quality = 'combo';
  } else if (closer === 'juseyo' || isToastCloser) {
    quality = 'clean';
  }

  const fallbackLevel: SpeechLevel =
    closer === 'butakhaeyo' ? 'formal' : isToastCloser ? 'vibe' : 'polite';

  return {
    intent,
    quality,
    speechLevel: classifySpeechLevel(tiles, usedStrictCounter, usedParticle, fallbackLevel),
    batchimState: batchim.state,
    batchimTip: batchim.tip,
    drinks,
    foods,
    quantity,
    usedStrictCounter,
    usedParticle,
    isComboDrink: isComboItem,
    isAnjuPair,
    isSharedToast: isToastCloser && quantity >= 2,
    hasJalMeogeosseoyo: false,
    hasGoodBye: false,
    hasNewYear: false,
  };
}

function matchBillOrAsk(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasOpener = false;
  if (tiles[idx] === 'jeogiyo') {
    idx += 1;
    hasOpener = true;
  }
  if (idx >= n) return null;

  const head = tiles[idx];
  if (head === 'gyesan') {
    idx += 1;
    if (idx === n) {
      return {
        intent: 'bill',
        quality: hasOpener ? 'clean' : 'broken',
        speechLevel: 'polite',
        batchimState: 'none',
        batchimTip: '',
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle: false,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
    let usedParticle = false;
    let particle: WordId | undefined;
    let batchim: BatchimCheck = { state: 'none', tip: '' };
    const maybePart = tiles[idx];
    if (maybePart !== undefined && (isObjParticle(maybePart) || isTopicParticle(maybePart))) {
      particle = maybePart;
      usedParticle = true;
      batchim = checkBatchim('gyesan', maybePart);
      idx += 1;
    }
    if (idx < n && tiles[idx] === 'jom') {
      idx += 1;
    }
    if (idx >= n) return null;
    const next = tiles[idx];
    if (next === 'butakhaeyo' || next === 'juseyo') {
      if (particle !== undefined && isTopicParticle(particle)) return null;
      idx += 1;
      if (idx !== n) return null;
      return {
        intent: 'bill',
        quality: next === 'butakhaeyo' ? 'formal' : 'clean',
        speechLevel: next === 'butakhaeyo' || usedParticle ? 'formal' : 'polite',
        batchimState: batchim.state,
        batchimTip: batchim.tip,
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
    if (next === 'eolmayeyo') {
      if (particle !== undefined && isObjParticle(particle)) return null;
      idx += 1;
      if (idx !== n) return null;
      return {
        intent: 'bill',
        quality: usedParticle || hasOpener ? 'combo' : 'clean',
        speechLevel: 'polite',
        batchimState: batchim.state,
        batchimTip: batchim.tip,
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
    return null;
  }

  if (head === 'chucheon' || head === 'seobiseu') {
    const isService = head === 'seobiseu';
    idx += 1;
    if (idx === n) {
      return {
        intent: 'ask',
        quality: hasOpener ? 'clean' : 'broken',
        speechLevel: isService ? 'vibe' : 'polite',
        batchimState: 'none',
        batchimTip: '',
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle: false,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
    const maybeThanks = tiles[idx];
    if (isService && maybeThanks !== undefined && THANKS_WORDS.has(maybeThanks) && idx + 1 === n) {
      return {
        intent: 'thanks',
        quality: 'combo',
        speechLevel: 'vibe',
        batchimState: 'none',
        batchimTip: '',
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle: false,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
    let usedParticle = false;
    let particle: WordId | undefined;
    let batchim: BatchimCheck = { state: 'none', tip: '' };
    const maybePart = tiles[idx];
    if (maybePart !== undefined && isParticleWord(maybePart)) {
      particle = maybePart;
      usedParticle = true;
      batchim = checkBatchim(head, maybePart);
      idx += 1;
    }
    if (idx < n && tiles[idx] === 'jom') {
      idx += 1;
    }
    if (idx >= n) return null;
    const end = tiles[idx];
    if (end !== 'isseoyo' && end !== 'juseyo' && end !== 'butakhaeyo') return null;
    if (end === 'isseoyo' && particle !== undefined && isObjParticle(particle)) return null;
    if (
      (end === 'juseyo' || end === 'butakhaeyo') &&
      particle !== undefined &&
      isTopicParticle(particle)
    ) {
      return null;
    }
    idx += 1;
    if (idx !== n) return null;
    return {
      intent: 'ask',
      quality: end === 'butakhaeyo' ? 'formal' : isService ? 'combo' : 'clean',
      speechLevel: isService
        ? 'vibe'
        : end === 'butakhaeyo' || (usedParticle && end !== 'isseoyo')
          ? 'formal'
          : 'polite',
      batchimState: batchim.state,
      batchimTip: batchim.tip,
      drinks: [],
      foods: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: false,
      hasJalMeogeosseoyo: false,
      hasGoodBye: false,
      hasNewYear: false,
    };
  }

  // Standalone "eolmayeyo?"
  if (head === 'eolmayeyo' && idx + 1 === n) {
    return {
      intent: 'ask',
      quality: 'clean',
      speechLevel: 'polite',
      batchimState: 'none',
      batchimTip: '',
      drinks: [],
      foods: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: false,
      hasJalMeogeosseoyo: false,
      hasGoodBye: false,
      hasNewYear: false,
    };
  }

  // "<item> [eun|neun|i|ga?] (isseoyo|eolmayeyo)"
  if (head !== undefined && isOrderableWord(head)) {
    idx += 1;
    let usedParticle = false;
    let batchim: BatchimCheck = { state: 'none', tip: '' };
    const maybePart = tiles[idx];
    if (maybePart !== undefined && (isTopicParticle(maybePart) || isSubjParticle(maybePart))) {
      usedParticle = true;
      batchim = checkBatchim(head, maybePart);
      idx += 1;
    }
    if (idx < n && (tiles[idx] === 'isseoyo' || tiles[idx] === 'eolmayeyo') && idx + 1 === n) {
      return {
        intent: 'ask',
        quality: usedParticle || hasOpener ? 'formal' : 'clean',
        speechLevel: 'polite',
        batchimState: batchim.state,
        batchimTip: batchim.tip,
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
  }

  return null;
}

function matchThanksOrFarewell(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasBooster = false;
  if (tiles[idx] === 'jinjja' || tiles[idx] === 'neomu' || tiles[idx] === 'wanjeon') {
    hasBooster = true;
    idx += 1;
  }
  if (idx >= n) return null;

  const head = tiles[idx];

  // jal meogeosseoyo [gamsahamnida|gomawoyo|annyeonghi|saehae_bok]
  if (head === 'jal_meogeosseoyo' && !hasBooster) {
    idx += 1;
    let hasGoodBye = false;
    let hasNewYear = false;
    let hasExtra = false;
    while (idx < n) {
      const next = tiles[idx];
      if (next === 'gamsahamnida' || next === 'gomawoyo') {
        hasExtra = true;
        idx += 1;
      } else if (next === 'annyeonghi' && !hasGoodBye) {
        hasGoodBye = true;
        hasExtra = true;
        idx += 1;
      } else if (next === 'saehae_bok' && !hasNewYear) {
        hasNewYear = true;
        hasExtra = true;
        idx += 1;
      } else {
        return null;
      }
    }
    return {
      intent: 'farewell',
      quality: hasExtra ? 'combo' : 'formal',
      speechLevel: hasNewYear ? 'vibe' : 'formal',
      batchimState: 'none',
      batchimTip: '',
      drinks: [],
      foods: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: false,
      hasJalMeogeosseoyo: true,
      hasGoodBye,
      hasNewYear,
    };
  }

  // [booster?] (gomawoyo|gamsahamnida) [annyeonghi|saehae_bok]
  if (head !== undefined && THANKS_WORDS.has(head)) {
    const isFormal = head === 'gamsahamnida';
    idx += 1;
    let hasGoodBye = false;
    let hasNewYear = false;
    while (idx < n) {
      const next = tiles[idx];
      if (next === 'annyeonghi' && !hasGoodBye) {
        hasGoodBye = true;
        idx += 1;
      } else if (next === 'saehae_bok' && !hasNewYear) {
        hasNewYear = true;
        idx += 1;
      } else {
        return null;
      }
    }
    const isFarewell = hasGoodBye || hasNewYear;
    return {
      intent: isFarewell ? 'farewell' : 'thanks',
      quality: isFarewell || hasBooster ? 'combo' : isFormal ? 'formal' : 'clean',
      speechLevel: classifySpeechLevel(
        tiles,
        false,
        false,
        isFormal || hasGoodBye ? 'formal' : 'polite',
      ),
      batchimState: 'none',
      batchimTip: '',
      drinks: [],
      foods: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: false,
      hasJalMeogeosseoyo: false,
      hasGoodBye,
      hasNewYear,
    };
  }

  // annyeonghi [saehae_bok?]
  if (head === 'annyeonghi' && !hasBooster) {
    idx += 1;
    let hasNewYear = false;
    if (idx < n && tiles[idx] === 'saehae_bok') {
      hasNewYear = true;
      idx += 1;
    }
    if (idx !== n) return null;
    return {
      intent: 'farewell',
      quality: hasNewYear ? 'combo' : 'formal',
      speechLevel: hasNewYear ? 'vibe' : 'formal',
      batchimState: 'none',
      batchimTip: '',
      drinks: [],
      foods: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: false,
      hasJalMeogeosseoyo: false,
      hasGoodBye: true,
      hasNewYear,
    };
  }

  // Standalone saehae_bok
  if (head === 'saehae_bok' && !hasBooster && idx + 1 === n) {
    return {
      intent: 'farewell',
      quality: 'clean',
      speechLevel: 'vibe',
      batchimState: 'none',
      batchimTip: '',
      drinks: [],
      foods: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isAnjuPair: false,
      isSharedToast: false,
      hasJalMeogeosseoyo: false,
      hasGoodBye: false,
      hasNewYear: true,
    };
  }

  return null;
}

function matchTasteOrBanter(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  // Standalone heol / heol + reaction
  if (tiles[idx] === 'heol') {
    idx += 1;
    if (idx === n) {
      return {
        intent: 'banter',
        quality: 'clean',
        speechLevel: 'vibe',
        batchimState: 'none',
        batchimTip: '',
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle: false,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
    let boosters = 0;
    while (idx < n && boosters < 2) {
      const tok = tiles[idx];
      if (tok === undefined || !isBooster(tok)) break;
      boosters += 1;
      idx += 1;
    }
    const last = tiles[idx];
    if (last !== undefined && isTaste(last) && idx + 1 === n) {
      const isBanterHead = last === 'daebak' || last === 'jjang';
      return {
        intent: isBanterHead ? 'banter' : 'taste',
        quality: 'combo',
        speechLevel: 'vibe',
        batchimState: 'none',
        batchimTip: '',
        drinks: [],
        foods: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle: false,
        isComboDrink: false,
        isAnjuPair: false,
        isSharedToast: false,
        hasJalMeogeosseoyo: false,
        hasGoodBye: false,
        hasNewYear: false,
      };
    }
    return null;
  }

  // Optional item + optional topic/subject particle (은/는/이/가)
  let hasItem = false;
  let usedParticle = false;
  let batchim: BatchimCheck = { state: 'none', tip: '' };
  const first = tiles[idx];
  if (first !== undefined && isOrderableWord(first)) {
    hasItem = true;
    idx += 1;
    const maybePart = tiles[idx];
    if (maybePart !== undefined && (isTopicParticle(maybePart) || isSubjParticle(maybePart))) {
      usedParticle = true;
      batchim = checkBatchim(first, maybePart);
      idx += 1;
    }
  }

  if (idx < n && tiles[idx] === 'heol') {
    idx += 1;
  }

  let boosterCount = 0;
  while (idx < n && boosterCount < 2) {
    const tok = tiles[idx];
    if (tok === undefined || !isBooster(tok)) break;
    boosterCount += 1;
    idx += 1;
  }

  if (idx >= n) return null;
  const taste = tiles[idx];
  if (taste === undefined || !isTaste(taste)) return null;
  idx += 1;
  if (idx !== n) return null;

  const isBanter = !hasItem && (taste === 'daebak' || taste === 'jjang');
  const isCombo = hasItem || boosterCount > 0 || usedParticle;
  const baseLevel: SpeechLevel = taste === 'masisseoyo' ? 'polite' : 'vibe';

  return {
    intent: isBanter ? 'banter' : 'taste',
    quality: isCombo ? 'combo' : 'clean',
    speechLevel: classifySpeechLevel(tiles, false, usedParticle, baseLevel),
    batchimState: batchim.state,
    batchimTip: batchim.tip,
    drinks: [],
    foods: [],
    quantity: 0,
    usedStrictCounter: false,
    usedParticle,
    isComboDrink: false,
    isAnjuPair: false,
    isSharedToast: false,
    hasJalMeogeosseoyo: false,
    hasGoodBye: false,
    hasNewYear: false,
  };
}

function diagnoseInvalid(tiles: readonly WordId[]): { isOrderFlip: boolean; lesson: string } {
  const n = tiles.length;
  const idxOf = (id: WordId): number => tiles.indexOf(id);

  // 1. jeogiyo not at START
  const jIdx = idxOf('jeogiyo');
  if (jIdx > 0) {
    return {
      isOrderFlip: true,
      lesson: 'Put 저기요 (jeogiyo) at the START of your Korean phrase!',
    };
  }

  // 2. juseyo / butakhaeyo before item or noun
  const closerIdx = tiles.findIndex((id) => id === 'juseyo' || id === 'butakhaeyo');
  const nounIdx = tiles.findIndex(
    (id) => isOrderableWord(id) || id === 'gyesan' || id === 'chucheon' || id === 'seobiseu',
  );
  if (closerIdx >= 0 && nounIdx > closerIdx) {
    return {
      isOrderFlip: true,
      lesson: 'Korean is Verb-Last! Put 주세요 / 부탁해요 at the END after the noun.',
    };
  }

  // 3. Particle before noun
  const partIdx = tiles.findIndex((id) => isParticleWord(id));
  if (partIdx >= 0 && nounIdx > partIdx) {
    return {
      isOrderFlip: true,
      lesson: 'Particles (을/를, 은/는, 이/가) attach RIGHT AFTER the noun they mark!',
    };
  }

  // 4. Counter before item
  const countIdx = tiles.findIndex((id) => isCount(id) && id !== 'hana_deo');
  const itemIdx = tiles.findIndex((id) => isOrderableWord(id));
  if (countIdx >= 0 && itemIdx > countIdx) {
    return {
      isOrderFlip: true,
      lesson: 'In Korean, put the counter (하나/둘/한 잔) AFTER the item!',
    };
  }

  // 5. Booster after taste word
  const tasteIdx = tiles.findIndex((id) => isTaste(id));
  const boostIdx = tiles.findIndex((id) => isBooster(id));
  if (tasteIdx >= 0 && boostIdx > tasteIdx) {
    return {
      isOrderFlip: true,
      lesson: 'Boosters (진짜/완전/너무/미친) go BEFORE the taste or slang word!',
    };
  }

  // 6. heol after daebak/jjang/jjonmat
  const heolIdx = idxOf('heol');
  if (heolIdx > 0 && tasteIdx >= 0 && tasteIdx < heolIdx) {
    return {
      isOrderFlip: true,
      lesson: 'Put 헐! (whoa!) BEFORE 대박!, 짱!, or 존맛!!',
    };
  }

  // 7. isseoyo / eolmayeyo before noun
  const qIdx = tiles.findIndex((id) => id === 'isseoyo' || id === 'eolmayeyo');
  if (qIdx >= 0 && nounIdx > qIdx) {
    return {
      isOrderFlip: true,
      lesson: 'Question words (있어요? / 얼마예요?) always go at the END!',
    };
  }

  // 8. Farewell before thanks
  const byeIdx = tiles.findIndex((id) => id === 'annyeonghi' || id === 'saehae_bok');
  const thxIdx = tiles.findIndex(
    (id) => id === 'jal_meogeosseoyo' || id === 'gamsahamnida' || id === 'gomawoyo',
  );
  if (byeIdx >= 0 && thxIdx > byeIdx) {
    return {
      isOrderFlip: true,
      lesson: 'Say thanks BEFORE goodbye (잘 먹었어요 / 감사합니다 → 안녕히 계세요)!',
    };
  }

  // 9. Glass counters on food
  const hasFood = tiles.some((id) => isFoodWord(id));
  if (hasFood && tiles.some((id) => WORDS[id].strictCounter === true)) {
    return {
      isOrderFlip: true,
      lesson: 'Use 하나 or 둘 for food plates — 한 잔 / 두 잔 are only for drinks!',
    };
  }

  // 10. Toast closers on food
  if (hasFood && tiles.some((id) => isToast(id))) {
    return {
      isOrderFlip: true,
      lesson: 'Toast 건배!/짠! with drinks, not food plates!',
    };
  }

  if (n === 1 && tiles[0] !== undefined && isParticleWord(tiles[0])) {
    return {
      isOrderFlip: false,
      lesson: 'Particles need a noun first: try [item] + [을/를] + [주세요]!',
    };
  }

  return {
    isOrderFlip: false,
    lesson: 'Try Korean SOV order: [item] + [을/를] + [count] + [주세요]!',
  };
}

function lessonForValid(matched: MatchedPhrase): string {
  if (matched.batchimState === 'matched') {
    return 'Batchim harmony nailed! Natural Korean rhythm.';
  }
  switch (matched.intent) {
    case 'order':
      return matched.speechLevel === 'formal'
        ? 'Crisp formal Korean order! Notice the ending at the back.'
        : 'Clean order! Verb goes right at the end.';
    case 'food_order':
      return 'Anju coming right up! Pairs great with a drink using 하고.';
    case 'water':
      return 'Hydration handled! Water and sikhye keep the crew fresh.';
    case 'combo_order':
      return matched.isAnjuPair
        ? 'Drink 하고 food — classic Seoul pocha pairing!'
        : 'Double order joined cleanly with 하고!';
    case 'encore':
      return '하나 더! Asking for one more round like a local.';
    case 'bill':
      return 'Smooth way to settle the check at closing time!';
    case 'ask':
      return 'Polite Korean question ending right at the back!';
    case 'thanks':
      return matched.speechLevel === 'formal'
        ? 'Deeply respectful formal thanks!'
        : 'Warm Seoul appreciation!';
    case 'farewell':
      return matched.hasNewYear
        ? '새해 복! Happy New Year in true Euljiro style!'
        : matched.hasJalMeogeosseoyo
          ? 'Heartfelt "I ate well" farewell!'
          : 'Graceful Korean goodbye!';
    case 'taste':
      return matched.speechLevel === 'vibe'
        ? 'Punchy Seoul slang reaction!'
        : 'Polite Korean compliment on the flavor!';
    case 'banter':
      return 'Natural Seoul hype reaction!';
    case 'toast':
      return matched.isSharedToast ? 'Two glasses clinked together — 건배!' : 'Cheers!';
  }
}

export function parsePhrase(tiles: readonly WordId[]): ParseResult {
  const { roman, hangul } = formatText(tiles);
  const zones = collectZones(tiles);

  const match =
    matchOrderOrToast(tiles) ??
    matchBillOrAsk(tiles) ??
    matchThanksOrFarewell(tiles) ??
    matchTasteOrBanter(tiles);

  if (match !== null) {
    if (match.batchimState === 'mismatch') {
      return {
        valid: false,
        intent: match.intent,
        quality: 'invalid',
        speechLevel: match.speechLevel,
        batchimState: 'mismatch',
        batchimTip: match.batchimTip,
        zones,
        drinks: match.drinks,
        foods: match.foods,
        quantity: match.quantity,
        usedStrictCounter: match.usedStrictCounter,
        usedParticle: match.usedParticle,
        isComboDrink: match.isComboDrink,
        isAnjuPair: match.isAnjuPair,
        isSharedToast: match.isSharedToast,
        hasJalMeogeosseoyo: match.hasJalMeogeosseoyo,
        hasGoodBye: match.hasGoodBye,
        hasNewYear: match.hasNewYear,
        isOrderFlip: false,
        isBatchimSlip: true,
        lesson: match.batchimTip,
        roman,
        hangul,
      };
    }

    return {
      valid: true,
      ...match,
      zones,
      isOrderFlip: false,
      isBatchimSlip: false,
      lesson: lessonForValid(match),
      roman,
      hangul,
    };
  }

  const diag = diagnoseInvalid(tiles);
  return {
    valid: false,
    intent: 'invalid',
    quality: 'invalid',
    speechLevel: 'polite',
    batchimState: 'none',
    batchimTip: '',
    zones,
    drinks: [],
    foods: [],
    quantity: 0,
    usedStrictCounter: false,
    usedParticle: false,
    isComboDrink: false,
    isAnjuPair: false,
    isSharedToast: false,
    hasJalMeogeosseoyo: false,
    hasGoodBye: false,
    hasNewYear: false,
    isOrderFlip: diag.isOrderFlip,
    isBatchimSlip: false,
    lesson: diag.lesson,
    roman,
    hangul,
  };
}
