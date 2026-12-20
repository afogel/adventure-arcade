// seoulingo: 47 curated Korean bar, pojangmacha, jazz club & jjimjilbang words with authentic
// Batchim (받침) particle flags, Sejong Jamo syllable breakdowns, speech-level tags, and
// itinerary unlock stops. Kept free of DOM / i18n imports so tests run directly in Node.

export type WordRole = 'noun' | 'count' | 'glue' | 'polite' | 'slang';

export type Zone =
  'standard' | 'gangnam' | 'jongno' | 'seochon' | 'hongdae' | 'euljiro' | 'jjimjilbang' | 'seongsu';

export type SpeechLevel = 'formal' | 'polite' | 'vibe';

export type DrinkArt = 'maekju' | 'soju' | 'mul' | 'makgeolli' | 'somaek' | 'sikhye';

export type FoodArt = 'mandu' | 'nogari' | 'pajeon' | 'chimaek';

export type ItemArt = DrinkArt | FoodArt;

export interface SyllableSpec {
  block: string;
  jamo: string;
  sound: string;
}

export type WordId =
  | 'maekju'
  | 'soju'
  | 'mul'
  | 'makgeolli'
  | 'somaek'
  | 'sikhye'
  | 'mandu'
  | 'nogari'
  | 'pajeon'
  | 'chimaek'
  | 'chucheon'
  | 'gyesan'
  | 'seobiseu'
  | 'hana'
  | 'dul'
  | 'han_jan'
  | 'du_jan'
  | 'hana_deo'
  | 'eul'
  | 'reul'
  | 'eun'
  | 'neun'
  | 'i_subj'
  | 'ga'
  | 'hago'
  | 'jinjja'
  | 'wanjeon'
  | 'neomu'
  | 'michin'
  | 'jom'
  | 'jeogiyo'
  | 'juseyo'
  | 'butakhaeyo'
  | 'gomawoyo'
  | 'gamsahamnida'
  | 'jal_meogeosseoyo'
  | 'annyeonghi'
  | 'isseoyo'
  | 'eolmayeyo'
  | 'masisseoyo'
  | 'jjonmat'
  | 'geonbae'
  | 'jjan'
  | 'daebak'
  | 'jjang'
  | 'heol'
  | 'saehae_bok';

export interface WordDef {
  id: WordId;
  roman: string;
  hangul: string;
  role: WordRole;
  zone: Zone;
  speechLevel: SpeechLevel;
  gloss: string;
  note: string;
  starter: boolean;
  unlockStop: number;
  syllables: readonly SyllableSpec[];
  /** True when the final syllable ends in a bottom consonant (받침) -> takes 을/은/이. */
  batchim?: boolean;
  drink?: DrinkArt;
  food?: FoodArt;
  isWater?: boolean;
  qty?: number;
  strictCounter?: boolean;
  isEncore?: boolean;
  booster?: boolean;
}

export const WORDS: Readonly<Record<WordId, WordDef>> = {
  maekju: {
    id: 'maekju',
    roman: 'maekju',
    hangul: '맥주',
    role: 'noun',
    zone: 'euljiro',
    speechLevel: 'polite',
    gloss: 'beer',
    note: 'Cold Korean draft beer. Ends in vowel ㅜ (no batchim) -> pair with 를/는/가.',
    starter: true,
    unlockStop: 0,
    batchim: false,
    drink: 'maekju',
    syllables: [
      { block: '맥', jamo: 'ㅁ+ㅐ+ㄱ', sound: 'maek' },
      { block: '주', jamo: 'ㅈ+ㅜ', sound: 'ju' },
    ],
  },
  soju: {
    id: 'soju',
    roman: 'soju',
    hangul: '소주',
    role: 'noun',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'soju',
    note: 'Iconic green-bottle Korean spirit. Ends in vowel ㅜ (no batchim) -> 를/는/가.',
    starter: true,
    unlockStop: 0,
    batchim: false,
    drink: 'soju',
    syllables: [
      { block: '소', jamo: 'ㅅ+ㅗ', sound: 'so' },
      { block: '주', jamo: 'ㅈ+ㅜ', sound: 'ju' },
    ],
  },
  mul: {
    id: 'mul',
    roman: 'mul',
    hangul: '물',
    role: 'noun',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'water',
    note: 'Ice water! Ends in consonant ㄹ (batchim) -> pair with 을/은/이. Ariel approves!',
    starter: true,
    unlockStop: 0,
    batchim: true,
    drink: 'mul',
    isWater: true,
    syllables: [{ block: '물', jamo: 'ㅁ+ㅜ+ㄹ', sound: 'mul' }],
  },
  makgeolli: {
    id: 'makgeolli',
    roman: 'makgeolli',
    hangul: '막걸리',
    role: 'noun',
    zone: 'jongno',
    speechLevel: 'polite',
    gloss: 'rice wine',
    note: 'Milky fizzy rice wine in brass bowls. Ends in vowel ㅣ (no batchim) -> 를/는/가.',
    starter: false,
    unlockStop: 1,
    batchim: false,
    drink: 'makgeolli',
    syllables: [
      { block: '막', jamo: 'ㅁ+ㅏ+ㄱ', sound: 'mak' },
      { block: '걸', jamo: 'ㄱ+ㅓ+ㄹ', sound: 'geol' },
      { block: '리', jamo: 'ㄹ+ㅣ', sound: 'li' },
    ],
  },
  somaek: {
    id: 'somaek',
    roman: 'somaek',
    hangul: '소맥',
    role: 'noun',
    zone: 'euljiro',
    speechLevel: 'polite',
    gloss: 'soju+beer',
    note: 'Soju dropped into cold beer — Hipjiro staple! Ends in consonant ㄱ (batchim) -> 을/은/이.',
    starter: false,
    unlockStop: 4,
    batchim: true,
    drink: 'somaek',
    syllables: [
      { block: '소', jamo: 'ㅅ+ㅗ', sound: 'so' },
      { block: '맥', jamo: 'ㅁ+ㅐ+ㄱ', sound: 'maek' },
    ],
  },
  sikhye: {
    id: 'sikhye',
    roman: 'sikhye',
    hangul: '식혜',
    role: 'noun',
    zone: 'jjimjilbang',
    speechLevel: 'polite',
    gloss: 'sweet rice punch',
    note: 'Icy jjimjilbang rice punch! Ends in vowel ㅖ (no batchim) -> pair with 를/는/가.',
    starter: false,
    unlockStop: 5,
    batchim: false,
    drink: 'sikhye',
    isWater: true,
    syllables: [
      { block: '식', jamo: 'ㅅ+ㅣ+ㄱ', sound: 'sik' },
      { block: '혜', jamo: 'ㅎ+ㅖ', sound: 'hye' },
    ],
  },
  mandu: {
    id: 'mandu',
    roman: 'mandu',
    hangul: '만두',
    role: 'noun',
    zone: 'jongno',
    speechLevel: 'polite',
    gloss: 'dumplings',
    note: 'Steaming Korean dumplings (Ariel’s #1 mission!). Ends in vowel ㅜ -> 를/는/가.',
    starter: false,
    unlockStop: 1,
    batchim: false,
    food: 'mandu',
    syllables: [
      { block: '만', jamo: 'ㅁ+ㅏ+ㄴ', sound: 'man' },
      { block: '두', jamo: 'ㄷ+ㅜ', sound: 'du' },
    ],
  },
  nogari: {
    id: 'nogari',
    roman: 'nogari',
    hangul: '노가리',
    role: 'noun',
    zone: 'euljiro',
    speechLevel: 'polite',
    gloss: 'dried pollock',
    note: 'Crispy grilled pollock in Euljiro Nogari Alley. Ends in vowel ㅣ -> 를/는/가.',
    starter: false,
    unlockStop: 4,
    batchim: false,
    food: 'nogari',
    syllables: [
      { block: '노', jamo: 'ㄴ+ㅗ', sound: 'no' },
      { block: '가', jamo: 'ㄱ+ㅏ', sound: 'ga' },
      { block: '리', jamo: 'ㄹ+ㅣ', sound: 'ri' },
    ],
  },
  pajeon: {
    id: 'pajeon',
    roman: 'pajeon',
    hangul: '파전',
    role: 'noun',
    zone: 'jongno',
    speechLevel: 'polite',
    gloss: 'scallion pancake',
    note: 'Golden green-onion pancake. Ends in consonant ㄴ (batchim) -> 을/은/이.',
    starter: false,
    unlockStop: 1,
    batchim: true,
    food: 'pajeon',
    syllables: [
      { block: '파', jamo: 'ㅍ+ㅏ', sound: 'pa' },
      { block: '전', jamo: 'ㅈ+ㅓ+ㄴ', sound: 'jeon' },
    ],
  },
  chimaek: {
    id: 'chimaek',
    roman: 'chimaek',
    hangul: '치맥',
    role: 'noun',
    zone: 'hongdae',
    speechLevel: 'polite',
    gloss: 'fried chicken',
    note: 'Crispy Korean fried chicken & beer. Ends in consonant ㄱ (batchim) -> 을/은/이.',
    starter: false,
    unlockStop: 3,
    batchim: true,
    food: 'chimaek',
    syllables: [
      { block: '치', jamo: 'ㅊ+ㅣ', sound: 'chi' },
      { block: '맥', jamo: 'ㅁ+ㅐ+ㄱ', sound: 'maek' },
    ],
  },
  chucheon: {
    id: 'chucheon',
    roman: 'chucheon',
    hangul: '추천',
    role: 'noun',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'recommendation',
    note: 'Ask for the house favorite! Ends in consonant ㄴ (batchim) -> 추천은 / 추천을.',
    starter: false,
    unlockStop: 2,
    batchim: true,
    syllables: [
      { block: '추', jamo: 'ㅊ+ㅜ', sound: 'chu' },
      { block: '천', jamo: 'ㅊ+ㅓ+ㄴ', sound: 'cheon' },
    ],
  },
  gyesan: {
    id: 'gyesan',
    roman: 'gyesan',
    hangul: '계산',
    role: 'noun',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'the check',
    note: 'Ask for the bill! Ends in consonant ㄴ (batchim) -> 계산을 부탁해요 / 계산 얼마예요?.',
    starter: false,
    unlockStop: 4,
    batchim: true,
    syllables: [
      { block: '계', jamo: 'ㄱ+ㅖ', sound: 'gye' },
      { block: '산', jamo: 'ㅅ+ㅏ+ㄴ', sound: 'san' },
    ],
  },
  seobiseu: {
    id: 'seobiseu',
    roman: 'seobiseu',
    hangul: '서비스',
    role: 'noun',
    zone: 'euljiro',
    speechLevel: 'vibe',
    gloss: 'on the house',
    note: 'Bar "service" means a complimentary treat! Ends in vowel ㅡ -> 를/는/가.',
    starter: false,
    unlockStop: 4,
    batchim: false,
    syllables: [
      { block: '서', jamo: 'ㅅ+ㅓ', sound: 'seo' },
      { block: '비', jamo: 'ㅂ+ㅣ', sound: 'bi' },
      { block: '스', jamo: 'ㅅ+ㅡ', sound: 'seu' },
    ],
  },
  hana: {
    id: 'hana',
    roman: 'hana',
    hangul: '하나',
    role: 'count',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'one (item)',
    note: 'Native Korean counter for 1 item. Always goes AFTER the item noun.',
    starter: true,
    unlockStop: 0,
    qty: 1,
    syllables: [
      { block: '하', jamo: 'ㅎ+ㅏ', sound: 'ha' },
      { block: '나', jamo: 'ㄴ+ㅏ', sound: 'na' },
    ],
  },
  dul: {
    id: 'dul',
    roman: 'dul',
    hangul: '둘',
    role: 'count',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'two (items)',
    note: 'Native Korean counter for 2 plates or items. Put AFTER the noun.',
    starter: false,
    unlockStop: 1,
    qty: 2,
    syllables: [{ block: '둘', jamo: 'ㄷ+ㅜ+ㄹ', sound: 'dul' }],
  },
  han_jan: {
    id: 'han_jan',
    roman: 'han-jan',
    hangul: '한 잔',
    role: 'count',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'one glass',
    note: 'Proper glass counter for 1 drink (not food!). Shows polish in craft bars.',
    starter: false,
    unlockStop: 2,
    qty: 1,
    strictCounter: true,
    syllables: [
      { block: '한', jamo: 'ㅎ+ㅏ+ㄴ', sound: 'han' },
      { block: '잔', jamo: 'ㅈ+ㅏ+ㄴ', sound: 'jan' },
    ],
  },
  du_jan: {
    id: 'du_jan',
    roman: 'du-jan',
    hangul: '두 잔',
    role: 'count',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'two glasses',
    note: 'Proper glass counter for 2 drinks! Pair with geonbae! for a shared toast.',
    starter: false,
    unlockStop: 2,
    qty: 2,
    strictCounter: true,
    syllables: [
      { block: '두', jamo: 'ㄷ+ㅜ', sound: 'du' },
      { block: '잔', jamo: 'ㅈ+ㅏ+ㄴ', sound: 'jan' },
    ],
  },
  hana_deo: {
    id: 'hana_deo',
    roman: 'hana deo',
    hangul: '하나 더',
    role: 'count',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'one more',
    note: 'Same-again encore! Stands alone ("하나 더 주세요") or follows a drink.',
    starter: false,
    unlockStop: 3,
    qty: 1,
    strictCounter: true,
    isEncore: true,
    syllables: [
      { block: '하', jamo: 'ㅎ+ㅏ', sound: 'ha' },
      { block: '나', jamo: 'ㄴ+ㅏ', sound: 'na' },
      { block: '더', jamo: 'ㄷ+ㅓ', sound: 'deo' },
    ],
  },
  eul: {
    id: 'eul',
    roman: 'eul',
    hangul: '을',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'obj (받침)',
    note: 'Object marker AFTER a bottom consonant (batchim): 물 을, 파전 을, 치맥 을, 계산 을.',
    starter: false,
    unlockStop: 2,
    syllables: [{ block: '을', jamo: 'ㅇ+ㅡ+ㄹ', sound: 'eul' }],
  },
  reul: {
    id: 'reul',
    roman: 'reul',
    hangul: '를',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'obj (vowel)',
    note: 'Object marker AFTER a vowel end (no batchim): 맥주 를, 소주 를, 만두 를, 식혜 를.',
    starter: false,
    unlockStop: 2,
    syllables: [{ block: '를', jamo: 'ㄹ+ㅡ+ㄹ', sound: 'reul' }],
  },
  eun: {
    id: 'eun',
    roman: 'eun',
    hangul: '은',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'topic (받침)',
    note: 'Topic marker AFTER a bottom consonant (batchim): 추천 은, 파전 은, 물 은.',
    starter: false,
    unlockStop: 2,
    syllables: [{ block: '은', jamo: 'ㅇ+ㅡ+ㄴ', sound: 'eun' }],
  },
  neun: {
    id: 'neun',
    roman: 'neun',
    hangul: '는',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'topic (vowel)',
    note: 'Topic marker AFTER a vowel end (no batchim): 만두 는, 소주 는, 맥주 는.',
    starter: false,
    unlockStop: 2,
    syllables: [{ block: '는', jamo: 'ㄴ+ㅡ+ㄴ', sound: 'neun' }],
  },
  i_subj: {
    id: 'i_subj',
    roman: 'i',
    hangul: '이',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'subj (받침)',
    note: 'Subject marker AFTER a bottom consonant (batchim): 치맥 이, 파전 이, 소맥 이.',
    starter: false,
    unlockStop: 2,
    syllables: [{ block: '이', jamo: 'ㅇ+ㅣ', sound: 'i' }],
  },
  ga: {
    id: 'ga',
    roman: 'ga',
    hangul: '가',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'subj (vowel)',
    note: 'Subject marker AFTER a vowel end (no batchim): 소주 가, 만두 가, 식혜 가.',
    starter: false,
    unlockStop: 2,
    syllables: [{ block: '가', jamo: 'ㄱ+ㅏ', sound: 'ga' }],
  },
  hago: {
    id: 'hago',
    roman: 'hago',
    hangul: '하고',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'and',
    note: 'Connects two items smoothly: 막걸리 하고 파전 (rice wine AND pancake).',
    starter: false,
    unlockStop: 1,
    syllables: [
      { block: '하', jamo: 'ㅎ+ㅏ', sound: 'ha' },
      { block: '고', jamo: 'ㄱ+ㅗ', sound: 'go' },
    ],
  },
  jinjja: {
    id: 'jinjja',
    roman: 'jinjja',
    hangul: '진짜',
    role: 'glue',
    zone: 'standard',
    speechLevel: 'vibe',
    gloss: 'really!',
    note: 'Everyday "really/seriously" booster. Put BEFORE taste or slang.',
    starter: false,
    unlockStop: 1,
    booster: true,
    syllables: [
      { block: '진', jamo: 'ㅈ+ㅣ+ㄴ', sound: 'jin' },
      { block: '짜', jamo: 'ㅉ+ㅏ', sound: 'jja' },
    ],
  },
  wanjeon: {
    id: 'wanjeon',
    roman: 'wanjeon',
    hangul: '완전',
    role: 'glue',
    zone: 'hongdae',
    speechLevel: 'vibe',
    gloss: 'totally!',
    note: 'Casual Hongdae booster ("totally!"). Put BEFORE jjang or masisseoyo.',
    starter: false,
    unlockStop: 3,
    booster: true,
    syllables: [
      { block: '완', jamo: 'ㅇ+ㅘ+ㄴ', sound: 'wan' },
      { block: '전', jamo: 'ㅈ+ㅓ+ㄴ', sound: 'jeon' },
    ],
  },
  neomu: {
    id: 'neomu',
    roman: 'neomu',
    hangul: '너무',
    role: 'glue',
    zone: 'gangnam',
    speechLevel: 'polite',
    gloss: 'so / super',
    note: 'Warm "so/very" booster. Stacks naturally before 맛있어요 or 고마워요.',
    starter: false,
    unlockStop: 0,
    booster: true,
    syllables: [
      { block: '너', jamo: 'ㄴ+ㅓ', sound: 'neo' },
      { block: '무', jamo: 'ㅁ+ㅜ', sound: 'mu' },
    ],
  },
  michin: {
    id: 'michin',
    roman: 'michin',
    hangul: '미친',
    role: 'glue',
    zone: 'seongsu',
    speechLevel: 'vibe',
    gloss: 'insanely!',
    note: 'Trendy Seongsu intensifier ("crazy good!"). Save for VIBE Nunchi beats.',
    starter: false,
    unlockStop: 6,
    booster: true,
    syllables: [
      { block: '미', jamo: 'ㅁ+ㅣ', sound: 'mi' },
      { block: '친', jamo: 'ㅊ+ㅣ+ㄴ', sound: 'chin' },
    ],
  },
  jom: {
    id: 'jom',
    roman: 'jom',
    hangul: '좀',
    role: 'glue',
    zone: 'euljiro',
    speechLevel: 'polite',
    gloss: 'a bit / pls',
    note: 'Softens requests like a true local: 계산 좀 주세요.',
    starter: false,
    unlockStop: 4,
    booster: true,
    syllables: [{ block: '좀', jamo: 'ㅈ+ㅗ+ㅁ', sound: 'jom' }],
  },
  jeogiyo: {
    id: 'jeogiyo',
    roman: 'jeogiyo',
    hangul: '저기요',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'excuse me',
    note: 'Polite opener to wave over the host. Always goes at the START.',
    starter: true,
    unlockStop: 0,
    syllables: [
      { block: '저', jamo: 'ㅈ+ㅓ', sound: 'jeo' },
      { block: '기', jamo: 'ㄱ+ㅣ', sound: 'gi' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  juseyo: {
    id: 'juseyo',
    roman: 'juseyo',
    hangul: '주세요',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'please',
    note: 'Most useful Korean verb! Means "please give me" and ALWAYS goes at the END.',
    starter: true,
    unlockStop: 0,
    syllables: [
      { block: '주', jamo: 'ㅈ+ㅜ', sound: 'ju' },
      { block: '세', jamo: 'ㅅ+ㅔ', sound: 'se' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  butakhaeyo: {
    id: 'butakhaeyo',
    roman: 'butakhaeyo',
    hangul: '부탁해요',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'kindly ask',
    note: 'Refined FORMAL closer — ideal for craft bars like Bar Gak and Seongsu!',
    starter: false,
    unlockStop: 2,
    syllables: [
      { block: '부', jamo: 'ㅂ+ㅜ', sound: 'bu' },
      { block: '탁', jamo: 'ㅌ+ㅏ+ㄱ', sound: 'tak' },
      { block: '해', jamo: 'ㅎ+ㅐ', sound: 'hae' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  gomawoyo: {
    id: 'gomawoyo',
    roman: 'gomawoyo',
    hangul: '고마워요',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'thank you',
    note: 'Warm, friendly thanks. Great for cozy hanok and pocha hosts.',
    starter: false,
    unlockStop: 1,
    syllables: [
      { block: '고', jamo: 'ㄱ+ㅗ', sound: 'go' },
      { block: '마', jamo: 'ㅁ+ㅏ', sound: 'ma' },
      { block: '워', jamo: 'ㅇ+ㅝ', sound: 'wo' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  gamsahamnida: {
    id: 'gamsahamnida',
    roman: 'gamsahamnida',
    hangul: '감사합니다',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'thank you (formal)',
    note: 'High-respect FORMAL thanks. Shows deep Korean manners!',
    starter: false,
    unlockStop: 1,
    syllables: [
      { block: '감', jamo: 'ㄱ+ㅏ+ㅁ', sound: 'gam' },
      { block: '사', jamo: 'ㅅ+ㅏ', sound: 'sa' },
      { block: '합', jamo: 'ㅎ+ㅏ+ㅂ', sound: 'ham' },
      { block: '니', jamo: 'ㄴ+ㅣ', sound: 'ni' },
      { block: '다', jamo: 'ㄷ+ㅏ', sound: 'da' },
    ],
  },
  jal_meogeosseoyo: {
    id: 'jal_meogeosseoyo',
    roman: 'jal meogeosseoyo',
    hangul: '잘 먹었어요',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'ate well!',
    note: 'Heartfelt "I ate well" after food & drinks! Put BEFORE goodbye.',
    starter: false,
    unlockStop: 1,
    syllables: [
      { block: '잘', jamo: 'ㅈ+ㅏ+ㄹ', sound: 'jal' },
      { block: '먹', jamo: 'ㅁ+ㅓ+ㄱ', sound: 'meok' },
      { block: '었', jamo: 'ㅇ+ㅓ+ㅆ', sound: 'eot' },
      { block: '어', jamo: 'ㅇ+ㅓ', sound: 'eo' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  annyeonghi: {
    id: 'annyeonghi',
    roman: 'annyeonghi',
    hangul: '안녕히 계세요',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'formal',
    gloss: 'goodbye',
    note: 'Polite guest farewell ("stay in peace"). Follows thanks when leaving.',
    starter: false,
    unlockStop: 5,
    syllables: [
      { block: '안', jamo: 'ㅇ+ㅏ+ㄴ', sound: 'an' },
      { block: '녕', jamo: 'ㄴ+ㅕ+ㅇ', sound: 'nyeong' },
      { block: '히', jamo: 'ㅎ+ㅣ', sound: 'hi' },
    ],
  },
  isseoyo: {
    id: 'isseoyo',
    roman: 'isseoyo?',
    hangul: '있어요?',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'do you have?',
    note: 'Polite question ending. ALWAYS goes at the END: 추천은 있어요?',
    starter: false,
    unlockStop: 2,
    syllables: [
      { block: '있', jamo: 'ㅇ+ㅣ+ㅆ', sound: 'it' },
      { block: '어', jamo: 'ㅇ+ㅓ', sound: 'eo' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  eolmayeyo: {
    id: 'eolmayeyo',
    roman: 'eolmayeyo?',
    hangul: '얼마예요?',
    role: 'polite',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'how much?',
    note: 'Ask the price at the END: 계산 얼마예요?',
    starter: false,
    unlockStop: 4,
    syllables: [
      { block: '얼', jamo: 'ㅇ+ㅓ+ㄹ', sound: 'eol' },
      { block: '마', jamo: 'ㅁ+ㅏ', sound: 'ma' },
      { block: '예', jamo: 'ㅇ+ㅖ', sound: 'ye' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  masisseoyo: {
    id: 'masisseoyo',
    roman: 'masisseoyo',
    hangul: '맛있어요',
    role: 'slang',
    zone: 'standard',
    speechLevel: 'polite',
    gloss: 'delicious',
    note: 'Safe, polite compliment on food or drinks. Works in every room!',
    starter: true,
    unlockStop: 0,
    syllables: [
      { block: '맛', jamo: 'ㅁ+ㅏ+ㅅ', sound: 'mat' },
      { block: '있', jamo: 'ㅇ+ㅣ+ㅆ', sound: 'it' },
      { block: '어', jamo: 'ㅇ+ㅓ', sound: 'eo' },
      { block: '요', jamo: 'ㅛ', sound: 'yo' },
    ],
  },
  jjonmat: {
    id: 'jjonmat',
    roman: 'jjonmat!',
    hangul: '존맛!',
    role: 'slang',
    zone: 'seongsu',
    speechLevel: 'vibe',
    gloss: 'crazy tasty!',
    note: 'Bold trendy slang for insanely good food. Best saved for VIBE beats!',
    starter: false,
    unlockStop: 6,
    syllables: [
      { block: '존', jamo: 'ㅈ+ㅗ+ㄴ', sound: 'jon' },
      { block: '맛', jamo: 'ㅁ+ㅏ+ㅅ', sound: 'mat' },
    ],
  },
  geonbae: {
    id: 'geonbae',
    roman: 'geonbae!',
    hangul: '건배!',
    role: 'slang',
    zone: 'standard',
    speechLevel: 'vibe',
    gloss: 'cheers!',
    note: 'Classic toast! Pair with 2 glasses (두 잔 건배!) for a shared crew round.',
    starter: false,
    unlockStop: 3,
    syllables: [
      { block: '건', jamo: 'ㄱ+ㅓ+ㄴ', sound: 'geon' },
      { block: '배', jamo: 'ㅂ+ㅐ', sound: 'bae' },
    ],
  },
  jjan: {
    id: 'jjan',
    roman: 'jjan!',
    hangul: '짠!',
    role: 'slang',
    zone: 'euljiro',
    speechLevel: 'vibe',
    gloss: 'clink!',
    note: 'Playful Korean glass-clink cheer! Stacks right after 건배!.',
    starter: false,
    unlockStop: 4,
    syllables: [{ block: '짠', jamo: 'ㅉ+ㅏ+ㄴ', sound: 'jjan' }],
  },
  daebak: {
    id: 'daebak',
    roman: 'daebak!',
    hangul: '대박!',
    role: 'slang',
    zone: 'gangnam',
    speechLevel: 'vibe',
    gloss: 'awesome!',
    note: 'Iconic Korean exclamation for "jackpot / amazing!".',
    starter: true,
    unlockStop: 0,
    syllables: [
      { block: '대', jamo: 'ㄷ+ㅐ', sound: 'dae' },
      { block: '박', jamo: 'ㅂ+ㅏ+ㄱ', sound: 'bak' },
    ],
  },
  jjang: {
    id: 'jjang',
    roman: 'jjang!',
    hangul: '짱!',
    role: 'slang',
    zone: 'hongdae',
    speechLevel: 'vibe',
    gloss: 'the best!',
    note: 'Upbeat praise for music, drinks, or friends: 완전 짱!.',
    starter: false,
    unlockStop: 3,
    syllables: [{ block: '짱', jamo: 'ㅉ+ㅏ+ㅇ', sound: 'jjang' }],
  },
  heol: {
    id: 'heol',
    roman: 'heol!',
    hangul: '헐!',
    role: 'slang',
    zone: 'hongdae',
    speechLevel: 'vibe',
    gloss: 'whoa!',
    note: 'Expressive "whoa / no way!". Goes BEFORE 대박!, 짱!, or 존맛!.',
    starter: false,
    unlockStop: 3,
    syllables: [{ block: '헐', jamo: 'ㅎ+ㅓ+ㄹ', sound: 'heol' }],
  },
  saehae_bok: {
    id: 'saehae_bok',
    roman: 'saehae bok!',
    hangul: '새해 복!',
    role: 'slang',
    zone: 'euljiro',
    speechLevel: 'vibe',
    gloss: 'Happy New Year',
    note: 'Euljiro NYE countdown cheer — short for "Happy New Year, lots of luck!".',
    starter: false,
    unlockStop: 4,
    syllables: [
      { block: '새', jamo: 'ㅅ+ㅐ', sound: 'sae' },
      { block: '해', jamo: 'ㅎ+ㅐ', sound: 'hae' },
      { block: '복', jamo: 'ㅂ+ㅗ+ㄱ', sound: 'bok' },
    ],
  },
};

export const WORD_LIST: readonly WordDef[] = Object.values(WORDS);

export const STARTER_WORDS: readonly WordId[] = WORD_LIST.filter((w) => w.starter).map((w) => w.id);

export function wordOf(id: WordId): WordDef {
  return WORDS[id];
}

export function isDrinkWord(id: WordId): boolean {
  return WORDS[id].drink !== undefined;
}

export function isFoodWord(id: WordId): boolean {
  return WORDS[id].food !== undefined;
}

export function isHydrationWord(id: WordId): boolean {
  return WORDS[id].isWater === true;
}

export function isOrderableWord(id: WordId): boolean {
  return isDrinkWord(id) || isFoodWord(id);
}

export function isParticleWord(id: WordId): boolean {
  return (
    id === 'eul' || id === 'reul' || id === 'eun' || id === 'neun' || id === 'i_subj' || id === 'ga'
  );
}

/** One-line Sejong Jamo syllable breakdown + Batchim rule for on-demand decoding. */
export function decodeWord(id: WordId): string {
  const def = WORDS[id];
  const parts = def.syllables.map((s) => `${s.block}(${s.jamo} "${s.sound}")`).join(' · ');
  const tail =
    def.batchim === true
      ? ' | 받침 consonant end → 을/은/이'
      : def.batchim === false
        ? ' | vowel end → 를/는/가'
        : '';
  return `${def.hangul} [${def.gloss}]: ${parts}${tail}`;
}
