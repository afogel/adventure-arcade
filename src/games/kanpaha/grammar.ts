// kanpaha: pure Japanese word-order grammar parser and Order-Flip teacher.
// Kept free of DOM / i18n imports so unit tests run directly in Node.

import { WORDS, isDrinkWord, type Region, type Register, type WordId } from './vocab';

export const MAX_PHRASE = 5;

export type Intent =
  | 'order'
  | 'water'
  | 'combo_order'
  | 'encore'
  | 'bill'
  | 'ask'
  | 'thanks'
  | 'taste'
  | 'banter'
  | 'toast'
  | 'invalid';

export type Quality = 'broken' | 'clean' | 'formal' | 'combo' | 'invalid';

export interface ParseResult {
  valid: boolean;
  intent: Intent;
  quality: Quality;
  register: Register;
  regions: readonly Region[];
  drinks: readonly WordId[];
  quantity: number;
  usedStrictCounter: boolean;
  usedParticle: boolean;
  isComboDrink: boolean;
  isSharedToast: boolean;
  isOrderFlip: boolean;
  lesson: string;
  romaji: string;
  kana: string;
}

const COUNT_WORDS: ReadonlySet<WordId> = new Set([
  'hitotsu',
  'futatsu',
  'ippai',
  'nihai',
  'mou_ippai',
]);
const PURE_BOOSTERS: ReadonlySet<WordId> = new Set(['meccha', 'bari', 'namara', 'chotto']);
const TASTE_WORDS: ReadonlySet<WordId> = new Set(['umai', 'oishii', 'yoka']);

function isCount(id: WordId): boolean {
  return COUNT_WORDS.has(id);
}

function isTaste(id: WordId): boolean {
  return TASTE_WORDS.has(id);
}

function formatText(tiles: readonly WordId[]): { romaji: string; kana: string } {
  const romaji = tiles.map((id) => WORDS[id].romaji).join(' ');
  const kana = tiles.map((id) => WORDS[id].kana).join(' ');
  return { romaji, kana };
}

function collectRegions(tiles: readonly WordId[]): Region[] {
  const set = new Set<Region>();
  for (const id of tiles) {
    const r = WORDS[id].region;
    if (r !== 'standard') set.add(r);
  }
  return set.size > 0 ? [...set] : ['standard'];
}

interface MatchedPhrase {
  intent: Exclude<Intent, 'invalid'>;
  quality: Exclude<Quality, 'invalid'>;
  register: Register;
  drinks: WordId[];
  quantity: number;
  usedStrictCounter: boolean;
  usedParticle: boolean;
  isComboDrink: boolean;
  isSharedToast: boolean;
}

function registerOf(tiles: readonly WordId[], fallback: Register): Register {
  if (tiles.some((id) => WORDS[id].register === 'slang')) return 'slang';
  if (tiles.includes('onegaishimasu') || tiles.includes('gozaimasu')) return 'formal';
  if (
    tiles.some((id) => WORDS[id].register === 'polite') ||
    (tiles.includes('o') && (tiles.includes('ippai') || tiles.includes('nihai')))
  ) {
    return 'polite';
  }
  return fallback;
}

function matchOrderOrToast(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasOpener = false;
  if (tiles[idx] === 'sumimasen') {
    idx += 1;
    hasOpener = true;
  }
  if (tiles[idx] === 'chotto') {
    idx += 1;
    hasOpener = true;
  }
  if (idx >= n) return null;

  // Standalone encore ("mou ippai" / "sumimasen mou ippai onegaishimasu")
  if (tiles[idx] === 'mou_ippai') {
    idx += 1;
    let closer: WordId | undefined;
    if (idx < n) {
      const next = tiles[idx];
      if (next === 'kudasai' || next === 'onegaishimasu' || next === 'kanpai') {
        closer = next;
        idx += 1;
      } else {
        return null;
      }
    }
    if (idx !== n) return null;
    const isFormal = closer === 'onegaishimasu';
    const isClean = closer === 'kudasai' || hasOpener;
    return {
      intent: closer === 'kanpai' ? 'toast' : 'encore',
      quality: isFormal ? 'formal' : isClean ? 'combo' : 'clean',
      register: isFormal ? 'formal' : closer === 'kudasai' || hasOpener ? 'polite' : 'casual',
      drinks: [],
      quantity: 1,
      usedStrictCounter: true,
      usedParticle: false,
      isComboDrink: false,
      isSharedToast: false,
    };
  }

  // Standalone toast ("[sumimasen?] [count?] kanpai [ookini?]")
  const maybeCountOrKanpai = tiles[idx];
  if (
    maybeCountOrKanpai !== undefined &&
    (maybeCountOrKanpai === 'kanpai' ||
      (isCount(maybeCountOrKanpai) && tiles[idx + 1] === 'kanpai'))
  ) {
    let qty = 1;
    if (isCount(maybeCountOrKanpai)) {
      qty = WORDS[maybeCountOrKanpai].qty ?? 1;
      idx += 1;
    }
    if (tiles[idx] !== 'kanpai') return null;
    idx += 1;
    let hasOokini = false;
    if (idx < n && tiles[idx] === 'ookini') {
      hasOokini = true;
      idx += 1;
    }
    if (idx !== n) return null;
    return {
      intent: 'toast',
      quality: qty >= 2 || hasOokini ? 'combo' : 'clean',
      register: hasOokini ? 'slang' : 'casual',
      drinks: [],
      quantity: qty,
      usedStrictCounter:
        isCount(maybeCountOrKanpai) && WORDS[maybeCountOrKanpai].strictCounter === true,
      usedParticle: false,
      isComboDrink: false,
      isSharedToast: qty >= 2,
    };
  }

  // Drink head: <drink> | <drink1> to <drink2>
  const first = tiles[idx];
  if (first === undefined || !isDrinkWord(first)) return null;
  const drinks: WordId[] = [first];
  idx += 1;

  let isComboDrink = false;
  if (idx + 1 < n && tiles[idx] === 'to') {
    const second = tiles[idx + 1];
    if (second === undefined || !isDrinkWord(second) || second === first) return null;
    drinks.push(second);
    isComboDrink = true;
    idx += 2;
  }

  let usedParticle = false;
  if (idx < n && tiles[idx] === 'o') {
    usedParticle = true;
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
    if (next === 'kudasai' || next === 'onegaishimasu' || next === 'kanpai') {
      closer = next;
      idx += 1;
    } else {
      return null;
    }
  }
  if (idx !== n) return null;

  // Bare "biiru o" without a closer or count is incomplete grammar
  if (usedParticle && !hasCount && closer === undefined) return null;
  // "biiru o kanpai" is unnatural; kanpai shouldn't follow particle "o"
  if (usedParticle && closer === 'kanpai') return null;

  const isWater = drinks.length === 1 && drinks[0] === 'omizu';
  const intent: Exclude<Intent, 'invalid'> =
    closer === 'kanpai'
      ? 'toast'
      : isComboDrink
        ? 'combo_order'
        : hasEncoreWord
          ? 'encore'
          : isWater
            ? 'water'
            : 'order';

  let quality: Exclude<Quality, 'invalid'> = 'broken';
  if (closer === 'onegaishimasu') {
    quality = usedParticle || hasOpener || usedStrictCounter ? 'formal' : 'clean';
  } else if (isComboDrink || hasEncoreWord || (closer === 'kanpai' && quantity >= 2)) {
    quality = 'combo';
  } else if (closer === 'kudasai' || closer === 'kanpai') {
    quality = 'clean';
  }

  const fallbackReg: Register =
    closer === 'onegaishimasu'
      ? 'formal'
      : closer === 'kudasai' || (isWater && hasOpener)
        ? 'polite'
        : 'casual';

  return {
    intent,
    quality,
    register: registerOf(tiles, fallbackReg),
    drinks,
    quantity,
    usedStrictCounter,
    usedParticle,
    isComboDrink,
    isSharedToast: closer === 'kanpai' && quantity >= 2,
  };
}

function matchBillOrAsk(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasOpener = false;
  if (tiles[idx] === 'sumimasen') {
    idx += 1;
    hasOpener = true;
  }
  if (idx >= n) return null;

  const head = tiles[idx];
  if (head === 'okaikei') {
    idx += 1;
    if (idx === n) {
      return {
        intent: 'bill',
        quality: hasOpener ? 'clean' : 'broken',
        register: hasOpener ? 'polite' : 'casual',
        drinks: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle: false,
        isComboDrink: false,
        isSharedToast: false,
      };
    }
    let usedParticle = false;
    if (tiles[idx] === 'o' || tiles[idx] === 'wa') {
      usedParticle = true;
      idx += 1;
    }
    if (idx >= n) return null;
    const next = tiles[idx];
    if (next === 'onegaishimasu' || next === 'kudasai') {
      idx += 1;
      if (idx !== n || tiles[idx - 2] === 'wa') return null;
      return {
        intent: 'bill',
        quality: next === 'onegaishimasu' ? 'formal' : 'clean',
        register: next === 'onegaishimasu' ? 'formal' : 'polite',
        drinks: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle,
        isComboDrink: false,
        isSharedToast: false,
      };
    }
    if (next === 'nanbo') {
      if (usedParticle && tiles[idx - 1] === 'o') return null;
      idx += 1;
      const hasDesu = idx < n && tiles[idx] === 'desu_ka';
      if (hasDesu) idx += 1;
      if (idx !== n) return null;
      return {
        intent: 'bill',
        quality: hasDesu ? 'combo' : 'clean',
        register: 'slang',
        drinks: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle,
        isComboDrink: false,
        isSharedToast: false,
      };
    }
    return null;
  }

  if (head === 'osusume') {
    idx += 1;
    if (idx === n) {
      return {
        intent: 'ask',
        quality: hasOpener ? 'clean' : 'broken',
        register: hasOpener ? 'polite' : 'casual',
        drinks: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle: false,
        isComboDrink: false,
        isSharedToast: false,
      };
    }
    let usedParticle = false;
    if (tiles[idx] === 'wa' || tiles[idx] === 'ga' || tiles[idx] === 'o') {
      usedParticle = true;
      idx += 1;
    }
    if (idx >= n) return null;
    const end = tiles[idx];
    if (end !== 'desu_ka' && end !== 'kudasai' && end !== 'onegaishimasu') return null;
    if (end === 'desu_ka' && tiles[idx - 1] === 'o') return null;
    if ((end === 'kudasai' || end === 'onegaishimasu') && tiles[idx - 1] === 'wa') return null;
    idx += 1;
    if (idx !== n) return null;
    return {
      intent: 'ask',
      quality: end === 'onegaishimasu' ? 'formal' : 'clean',
      register: end === 'onegaishimasu' ? 'formal' : 'polite',
      drinks: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle,
      isComboDrink: false,
      isSharedToast: false,
    };
  }

  // "<drink> [wa]? nanbo [desu_ka?]" or "<drink> [wa]? desu_ka" or "nanbo [desu_ka?]"
  if (head === 'nanbo') {
    idx += 1;
    if (idx < n && tiles[idx] === 'desu_ka') idx += 1;
    if (idx !== n) return null;
    return {
      intent: 'ask',
      quality: 'clean',
      register: 'slang',
      drinks: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isSharedToast: false,
    };
  }

  if (head !== undefined && isDrinkWord(head)) {
    idx += 1;
    let usedParticle = false;
    if (idx < n && tiles[idx] === 'wa') {
      usedParticle = true;
      idx += 1;
    }
    if (idx >= n) return null;
    if (tiles[idx] === 'nanbo') {
      idx += 1;
      if (idx < n && tiles[idx] === 'desu_ka') idx += 1;
      if (idx !== n) return null;
      return {
        intent: 'ask',
        quality: 'combo',
        register: 'slang',
        drinks: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle,
        isComboDrink: false,
        isSharedToast: false,
      };
    }
    if (tiles[idx] === 'desu_ka') {
      idx += 1;
      if (idx !== n) return null;
      return {
        intent: 'ask',
        quality: 'clean',
        register: 'polite',
        drinks: [],
        quantity: 0,
        usedStrictCounter: false,
        usedParticle,
        isComboDrink: false,
        isSharedToast: false,
      };
    }
  }

  return null;
}

function matchThanks(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasOpener = false;
  if (tiles[idx] === 'sumimasen') {
    idx += 1;
    hasOpener = true;
  }
  if (idx >= n) return null;

  if (tiles[idx] === 'arigatou') {
    idx += 1;
    let hasGozaimasu = false;
    if (idx < n && tiles[idx] === 'gozaimasu') {
      hasGozaimasu = true;
      idx += 1;
    }
    if (idx !== n) return null;
    return {
      intent: 'thanks',
      quality: hasGozaimasu ? 'formal' : hasOpener ? 'clean' : 'clean',
      register: hasGozaimasu ? 'formal' : hasOpener ? 'polite' : 'casual',
      drinks: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isSharedToast: false,
    };
  }

  // Kansai thanks: "[honma?] [booster?] [taste?] ookini"
  if (hasOpener) return null;
  let hasHonma = false;
  if (tiles[idx] === 'honma') {
    hasHonma = true;
    idx += 1;
  }
  let hasBooster = false;
  const maybeBoost = tiles[idx];
  if (
    maybeBoost !== undefined &&
    (maybeBoost === 'meccha' || maybeBoost === 'bari' || maybeBoost === 'namara')
  ) {
    hasBooster = true;
    idx += 1;
  }
  let hasTaste = false;
  const maybeTaste = tiles[idx];
  if (maybeTaste !== undefined && isTaste(maybeTaste)) {
    hasTaste = true;
    idx += 1;
  }
  if (hasBooster && !hasTaste) return null;
  if (tiles[idx] !== 'ookini') return null;
  idx += 1;
  if (idx !== n) return null;

  return {
    intent: 'thanks',
    quality: hasHonma || hasTaste || hasBooster ? 'combo' : 'clean',
    register: 'slang',
    drinks: [],
    quantity: 0,
    usedStrictCounter: false,
    usedParticle: false,
    isComboDrink: false,
    isSharedToast: false,
  };
}

function matchTaste(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasSubject = false;
  let usedParticle = false;
  const first = tiles[idx];
  if (first !== undefined && isDrinkWord(first)) {
    hasSubject = true;
    idx += 1;
    if (idx < n && (tiles[idx] === 'wa' || tiles[idx] === 'ga')) {
      usedParticle = true;
      idx += 1;
    }
  }
  if (idx >= n) return null;

  let boosters = 0;
  if (tiles[idx] === 'honma') {
    boosters += 1;
    idx += 1;
  }
  const secondBoost = tiles[idx];
  if (secondBoost !== undefined && PURE_BOOSTERS.has(secondBoost)) {
    boosters += 1;
    idx += 1;
  }
  if (idx >= n) return null;

  const adj = tiles[idx];
  if (adj === undefined || !isTaste(adj)) return null;
  idx += 1;

  let hasDenna = false;
  if (idx < n && tiles[idx] === 'denna') {
    hasDenna = true;
    idx += 1;
  }
  if (idx !== n) return null;

  const isCombo = boosters > 0 || hasDenna || (hasSubject && usedParticle && adj !== 'oishii');
  const fallbackReg: Register =
    adj === 'oishii' && boosters === 0 && !hasDenna ? 'polite' : 'casual';

  return {
    intent: 'taste',
    quality: isCombo ? 'combo' : 'clean',
    register: registerOf(tiles, fallbackReg),
    drinks: [],
    quantity: 0,
    usedStrictCounter: false,
    usedParticle,
    isComboDrink: false,
    isSharedToast: false,
  };
}

function matchBanter(tiles: readonly WordId[]): MatchedPhrase | null {
  let idx = 0;
  const n = tiles.length;
  if (n === 0) return null;

  let hasHonma = false;
  if (tiles[idx] === 'honma') {
    hasHonma = true;
    idx += 1;
  }
  if (tiles[idx] !== 'bochi_bochi') return null;
  idx += 1;

  let hasDenna = false;
  if (idx < n && tiles[idx] === 'denna') {
    hasDenna = true;
    idx += 1;
  }
  if (idx !== n) return null;

  return {
    intent: 'banter',
    quality: hasHonma || hasDenna ? 'combo' : 'clean',
    register: 'slang',
    drinks: [],
    quantity: 0,
    usedStrictCounter: false,
    usedParticle: false,
    isComboDrink: false,
    isSharedToast: false,
  };
}

function matchValid(tiles: readonly WordId[]): MatchedPhrase | null {
  return (
    matchOrderOrToast(tiles) ??
    matchBillOrAsk(tiles) ??
    matchThanks(tiles) ??
    matchTaste(tiles) ??
    matchBanter(tiles)
  );
}

function findValidPermutation(tiles: readonly WordId[]): WordId[] | null {
  if (tiles.length < 2 || tiles.length > MAX_PHRASE) return null;
  const current = [...tiles];
  const len = current.length;

  const permute = (start: number): WordId[] | null => {
    if (start === len) {
      return matchValid(current) !== null ? [...current] : null;
    }
    const tried = new Set<WordId>();
    for (let i = start; i < len; i++) {
      const candidate = current[i];
      const atStart = current[start];
      if (candidate === undefined || atStart === undefined || tried.has(candidate)) continue;
      tried.add(candidate);
      current[start] = candidate;
      current[i] = atStart;
      const found = permute(start + 1);
      if (found !== null) return found;
      current[start] = atStart;
      current[i] = candidate;
    }
    return null;
  };

  return permute(0);
}

function diagnoseFlip(wrong: readonly WordId[], fixed: readonly WordId[]): string {
  const indexOfWrong = (id: WordId): number => wrong.indexOf(id);
  const indexOfFixed = (id: WordId): number => fixed.indexOf(id);

  if (
    wrong.includes('arigatou') &&
    wrong.includes('gozaimasu') &&
    indexOfWrong('gozaimasu') < indexOfWrong('arigatou')
  ) {
    return 'arigatou comes BEFORE gozaimasu!';
  }
  if (
    wrong.includes('bochi_bochi') &&
    wrong.includes('denna') &&
    indexOfWrong('denna') < indexOfWrong('bochi_bochi')
  ) {
    return 'bochi bochi comes BEFORE denna!';
  }
  for (const closer of ['kudasai', 'onegaishimasu'] as const) {
    if (wrong.includes(closer) && wrong[wrong.length - 1] !== closer) {
      return 'Put kudasai / onegaishimasu at the END!';
    }
  }
  if (wrong.includes('desu_ka') && wrong[wrong.length - 1] !== 'desu_ka') {
    return 'desu ka? goes at the END of a question!';
  }
  if (wrong.includes('sumimasen') && wrong[0] !== 'sumimasen') {
    return 'sumimasen goes at the START!';
  }
  for (const particle of ['o', 'wa', 'ga'] as const) {
    if (wrong.includes(particle) && indexOfWrong(particle) !== indexOfFixed(particle)) {
      return 'Particle o / wa / ga goes RIGHT AFTER the noun!';
    }
  }
  for (const boost of ['honma', 'meccha', 'bari', 'namara', 'chotto'] as const) {
    if (wrong.includes(boost) && fixed.some((t) => isTaste(t))) {
      const tasteIdx = wrong.findIndex((t) => isTaste(t));
      if (tasteIdx >= 0 && indexOfWrong(boost) > tasteIdx) {
        return 'Put boosters (meccha, honma, bari, namara) BEFORE the taste word!';
      }
      if (boost === 'honma' && indexOfWrong('honma') > indexOfFixed('honma')) {
        return 'Put honma BEFORE meccha, bari, or namara!';
      }
    }
  }
  if (wrong.includes('to') && indexOfWrong('to') !== indexOfFixed('to')) {
    return 'to goes BETWEEN two drinks!';
  }
  const countIdx = wrong.findIndex((id) => isCount(id));
  const drinkIdx = wrong.findIndex((id) => isDrinkWord(id));
  if (countIdx >= 0 && drinkIdx >= 0 && countIdx < drinkIdx) {
    return 'Count words go AFTER the drink!';
  }
  return 'Try Japanese word order: [Thing] + [Count] + [Please]!';
}

function diagnoseInvalid(tiles: readonly WordId[]): string {
  if (tiles.length === 0) return 'Tap word tiles to build a Japanese phrase!';
  const drinks = tiles.filter((id) => isDrinkWord(id));
  if (drinks.length >= 2 && !tiles.includes('to')) {
    return 'Use to (and) BETWEEN two drinks!';
  }
  if (tiles[0] === 'to' || tiles[tiles.length - 1] === 'to') {
    return 'to joins TWO nouns: [Drink] + to + [Drink]!';
  }
  const onlyGlueOrCount = tiles.every(
    (id) =>
      id === 'o' ||
      id === 'wa' ||
      id === 'ga' ||
      id === 'to' ||
      id === 'kudasai' ||
      id === 'onegaishimasu' ||
      id === 'gozaimasu' ||
      id === 'desu_ka' ||
      isCount(id),
  );
  if (onlyGlueOrCount) {
    return 'Pick a drink or reaction word first!';
  }
  return 'Try [Drink] + [Count] + [kudasai] or [Booster] + [umai]!';
}

function lessonForValid(m: MatchedPhrase): string {
  switch (m.intent) {
    case 'water':
      return 'Order O-MIZU (water): polite and refreshing!';
    case 'combo_order':
      return 'Combo order! Two items linked cleanly with to.';
    case 'encore':
      return 'Encore! Calling mou ippai like a neighborhood regular.';
    case 'bill':
      return 'Asking for the check in clean bar Japanese!';
    case 'ask':
      return 'Natural question order: question mark at the end!';
    case 'thanks':
      return m.quality === 'formal'
        ? 'Full formal gratitude! Arigatou BEFORE gozaimasu.'
        : m.register === 'slang'
          ? 'Warm local gratitude!'
          : 'Friendly thanks!';
    case 'taste':
      return m.quality === 'combo'
        ? 'Punchy reaction! Booster right before the taste word.'
        : 'Clean taste reaction!';
    case 'banter':
      return 'Classic Kansai banter rhythm!';
    case 'toast':
      return m.isSharedToast
        ? 'Shared round toast! Two glasses + kanpai!'
        : 'Raise a glass: kanpai!';
    case 'order':
      if (m.quality === 'formal') return 'Textbook bar Japanese! Object marker & formal closer.';
      if (m.quality === 'clean') return 'Clean Japanese order: drink first, polite closer last!';
      return 'Broken survival Japanese—understood, though a bit blunt!';
  }
}

export function parsePhrase(tiles: readonly WordId[]): ParseResult {
  const { romaji, kana } = formatText(tiles);
  const regions = collectRegions(tiles);

  if (tiles.length === 0 || tiles.length > MAX_PHRASE) {
    return {
      valid: false,
      intent: 'invalid',
      quality: 'invalid',
      register: 'casual',
      regions,
      drinks: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isSharedToast: false,
      isOrderFlip: false,
      lesson: diagnoseInvalid(tiles),
      romaji,
      kana,
    };
  }

  const matched = matchValid(tiles);
  if (matched !== null) {
    return {
      valid: true,
      intent: matched.intent,
      quality: matched.quality,
      register: matched.register,
      regions,
      drinks: matched.drinks,
      quantity: matched.quantity,
      usedStrictCounter: matched.usedStrictCounter,
      usedParticle: matched.usedParticle,
      isComboDrink: matched.isComboDrink,
      isSharedToast: matched.isSharedToast,
      isOrderFlip: false,
      lesson: lessonForValid(matched),
      romaji,
      kana,
    };
  }

  const fixed = findValidPermutation(tiles);
  if (fixed !== null) {
    return {
      valid: false,
      intent: 'invalid',
      quality: 'invalid',
      register: 'casual',
      regions,
      drinks: [],
      quantity: 0,
      usedStrictCounter: false,
      usedParticle: false,
      isComboDrink: false,
      isSharedToast: false,
      isOrderFlip: true,
      lesson: diagnoseFlip(tiles, fixed),
      romaji,
      kana,
    };
  }

  return {
    valid: false,
    intent: 'invalid',
    quality: 'invalid',
    register: 'casual',
    regions,
    drinks: [],
    quantity: 0,
    usedStrictCounter: false,
    usedParticle: false,
    isComboDrink: false,
    isSharedToast: false,
    isOrderFlip: false,
    lesson: diagnoseInvalid(tiles),
    romaji,
    kana,
  };
}
