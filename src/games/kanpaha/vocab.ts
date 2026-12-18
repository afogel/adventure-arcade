// kanpaha: the 44 curated Japanese bar & izakaya words, roles, regions, and grammar metadata.
// Kept free of DOM / i18n imports so rules and grammar tests run directly in Node.

export type WordRole = 'noun' | 'count' | 'glue' | 'polite' | 'slang';

export type Region = 'standard' | 'kansai' | 'tokyo' | 'hakata' | 'hokkaido';

export type Register = 'formal' | 'polite' | 'casual' | 'slang';

export type DrinkArt = 'biiru' | 'kakuteru' | 'omizu' | 'haibooru' | 'nihonshu' | 'chuuhai';

export type FoodArt = 'yakitori' | 'edamame' | 'gyoza' | 'karaage';

export type ItemArt = DrinkArt | FoodArt;

export type WordId =
  | 'biiru'
  | 'kakuteru'
  | 'omizu'
  | 'haibooru'
  | 'nihonshu'
  | 'chuuhai'
  | 'yakitori'
  | 'edamame'
  | 'gyoza'
  | 'karaage'
  | 'osusume'
  | 'okaikei'
  | 'oaiso'
  | 'hitotsu'
  | 'futatsu'
  | 'ippai'
  | 'nihai'
  | 'mou_ippai'
  | 'o'
  | 'wa'
  | 'ga'
  | 'to'
  | 'meccha'
  | 'honma'
  | 'bari'
  | 'namara'
  | 'chotto'
  | 'sumimasen'
  | 'kudasai'
  | 'onegaishimasu'
  | 'arigatou'
  | 'gozaimasu'
  | 'gochisousama'
  | 'oyasumi'
  | 'desu_ka'
  | 'umai'
  | 'oishii'
  | 'kanpai'
  | 'ookini'
  | 'bochi_bochi'
  | 'denna'
  | 'nanbo'
  | 'yoka'
  | 'mata_ne';

export interface WordDef {
  id: WordId;
  romaji: string;
  kana: string;
  role: WordRole;
  region: Region;
  register: Register;
  gloss: string;
  note: string;
  starter: boolean;
  drink?: DrinkArt;
  food?: FoodArt;
  buzz?: number;
  isWater?: boolean;
  qty?: number;
  strictCounter?: boolean;
  isEncore?: boolean;
  booster?: boolean;
}

export const WORDS: Readonly<Record<WordId, WordDef>> = {
  biiru: {
    id: 'biiru',
    romaji: 'biiru',
    kana: 'ビール',
    role: 'noun',
    region: 'standard',
    register: 'casual',
    gloss: 'beer',
    note: 'A cold draft beer. Goes before count words and kudasai.',
    starter: true,
    drink: 'biiru',
    buzz: 1,
  },
  kakuteru: {
    id: 'kakuteru',
    romaji: 'kakuteru',
    kana: 'カクテル',
    role: 'noun',
    region: 'standard',
    register: 'casual',
    gloss: 'cocktail',
    note: 'Strong mixed drink (+2 buzz). Raises buzz fast toward Horoyoi!',
    starter: true,
    drink: 'kakuteru',
    buzz: 2,
  },
  omizu: {
    id: 'omizu',
    romaji: 'o-mizu',
    kana: 'おみず',
    role: 'noun',
    region: 'standard',
    register: 'polite',
    gloss: 'water',
    note: 'Yawaragi-mizu: chaser water cools buzz (-2) and earns bartender respect.',
    starter: false,
    drink: 'omizu',
    buzz: -2,
    isWater: true,
  },
  haibooru: {
    id: 'haibooru',
    romaji: 'haibooru',
    kana: 'ハイボール',
    role: 'noun',
    region: 'tokyo',
    register: 'casual',
    gloss: 'highball',
    note: 'Whisky and crisp soda (+1 buzz). Tokyo izakaya classic.',
    starter: false,
    drink: 'haibooru',
    buzz: 1,
  },
  nihonshu: {
    id: 'nihonshu',
    romaji: 'nihonshu',
    kana: 'にほんしゅ',
    role: 'noun',
    region: 'standard',
    register: 'polite',
    gloss: 'sake',
    note: 'Brewed rice wine (+2 buzz). Pairs naturally with formal Japanese.',
    starter: false,
    drink: 'nihonshu',
    buzz: 2,
  },
  chuuhai: {
    id: 'chuuhai',
    romaji: 'chuuhai',
    kana: 'チューハイ',
    role: 'noun',
    region: 'kansai',
    register: 'casual',
    gloss: 'chuhai fizz',
    note: 'Shochu soda (+1 buzz). Crisp, casual, and lively.',
    starter: false,
    drink: 'chuuhai',
    buzz: 1,
  },
  osusume: {
    id: 'osusume',
    romaji: 'osusume',
    kana: 'おすすめ',
    role: 'noun',
    region: 'standard',
    register: 'polite',
    gloss: 'recommendation',
    note: 'Ask "osusume wa desu ka?" to ask what the bartender recommends.',
    starter: false,
  },
  okaikei: {
    id: 'okaikei',
    romaji: 'okaikei',
    kana: 'おかいけい',
    role: 'noun',
    region: 'standard',
    register: 'formal',
    gloss: 'the check',
    note: 'Used at last call: "okaikei onegaishimasu" or Osaka "okaikei nanbo?".',
    starter: false,
  },
  hitotsu: {
    id: 'hitotsu',
    romaji: 'hitotsu',
    kana: 'ひとつ',
    role: 'count',
    region: 'standard',
    register: 'casual',
    gloss: 'one (thing)',
    note: 'General counter for 1 item. Goes after the drink.',
    starter: true,
    qty: 1,
  },
  futatsu: {
    id: 'futatsu',
    romaji: 'futatsu',
    kana: 'ふたつ',
    role: 'count',
    region: 'standard',
    register: 'casual',
    gloss: 'two (things)',
    note: 'General counter for 2 items. Double glasses, double buzz!',
    starter: false,
    qty: 2,
  },
  ippai: {
    id: 'ippai',
    romaji: 'ippai',
    kana: 'いっぱい',
    role: 'count',
    region: 'standard',
    register: 'polite',
    gloss: 'one glass',
    note: 'Proper cup/glass counter for 1 drink. Impresses strict bartenders!',
    starter: false,
    qty: 1,
    strictCounter: true,
  },
  nihai: {
    id: 'nihai',
    romaji: 'nihai',
    kana: 'にはい',
    role: 'count',
    region: 'standard',
    register: 'polite',
    gloss: 'two glasses',
    note: 'Proper glass counter for 2 drinks. Pair with kanpai for a shared round!',
    starter: false,
    qty: 2,
    strictCounter: true,
  },
  mou_ippai: {
    id: 'mou_ippai',
    romaji: 'mou ippai',
    kana: 'もういっぱい',
    role: 'count',
    region: 'standard',
    register: 'casual',
    gloss: 'one more glass',
    note: 'Same-again encore order! Can stand on its own or follow a drink.',
    starter: false,
    qty: 1,
    strictCounter: true,
    isEncore: true,
  },
  o: {
    id: 'o',
    romaji: 'o',
    kana: 'を',
    role: 'glue',
    region: 'standard',
    register: 'formal',
    gloss: '(object mark)',
    note: 'Marks what you are ordering. Always goes right AFTER the drink noun.',
    starter: true,
  },
  wa: {
    id: 'wa',
    romaji: 'wa',
    kana: 'は',
    role: 'glue',
    region: 'standard',
    register: 'polite',
    gloss: '(topic mark)',
    note: 'Sets the topic: "biiru wa umai" or "osusume wa desu ka?".',
    starter: false,
  },
  ga: {
    id: 'ga',
    romaji: 'ga',
    kana: 'が',
    role: 'glue',
    region: 'standard',
    register: 'polite',
    gloss: '(subject mark)',
    note: 'Highlights the subject: "nihonshu ga oishii!".',
    starter: false,
  },
  to: {
    id: 'to',
    romaji: 'to',
    kana: 'と',
    role: 'glue',
    region: 'standard',
    register: 'casual',
    gloss: 'and',
    note: 'Joins two nouns: "biiru to omizu" orders both in one turn!',
    starter: false,
  },
  meccha: {
    id: 'meccha',
    romaji: 'meccha',
    kana: 'めっちゃ',
    role: 'glue',
    region: 'kansai',
    register: 'slang',
    gloss: 'super! (Kansai)',
    note: 'Kansai booster meaning "super/very". Always goes BEFORE umai or oishii.',
    starter: false,
    booster: true,
  },
  honma: {
    id: 'honma',
    romaji: 'honma',
    kana: 'ほんま',
    role: 'glue',
    region: 'kansai',
    register: 'slang',
    gloss: 'really! (Kansai)',
    note: 'Kansai "truly/really". Stacks before meccha, ookini, or bochi bochi!',
    starter: false,
    booster: true,
  },
  bari: {
    id: 'bari',
    romaji: 'bari',
    kana: 'ばり',
    role: 'glue',
    region: 'hakata',
    register: 'slang',
    gloss: 'super! (Hakata)',
    note: 'Fukuoka Hakata-ben booster. Pair with yoka or umai!',
    starter: false,
    booster: true,
  },
  namara: {
    id: 'namara',
    romaji: 'namara',
    kana: 'なまら',
    role: 'glue',
    region: 'hokkaido',
    register: 'slang',
    gloss: 'mega! (Hokkaido)',
    note: 'Sapporo Hokkaido-ben booster. Goes BEFORE umai or oishii.',
    starter: false,
    booster: true,
  },
  chotto: {
    id: 'chotto',
    romaji: 'chotto',
    kana: 'ちょっと',
    role: 'glue',
    region: 'standard',
    register: 'casual',
    gloss: 'a bit / excuse me',
    note: 'Softens an opening ("sumimasen chotto...") or light reaction.',
    starter: false,
    booster: true,
  },
  sumimasen: {
    id: 'sumimasen',
    romaji: 'sumimasen',
    kana: 'すみません',
    role: 'polite',
    region: 'standard',
    register: 'polite',
    gloss: 'excuse me',
    note: 'Polite opener to catch the bartender. Always goes at the START.',
    starter: true,
  },
  kudasai: {
    id: 'kudasai',
    romaji: 'kudasai',
    kana: 'ください',
    role: 'polite',
    region: 'standard',
    register: 'polite',
    gloss: 'please',
    note: 'Polite request closer. Goes at the END after the drink and count.',
    starter: true,
  },
  onegaishimasu: {
    id: 'onegaishimasu',
    romaji: 'onegaishimasu',
    kana: 'おねがいします',
    role: 'polite',
    region: 'standard',
    register: 'formal',
    gloss: 'please (formal)',
    note: 'Humble bar closer. Shatters bartender Guard and primes Whiplash!',
    starter: false,
  },
  arigatou: {
    id: 'arigatou',
    romaji: 'arigatou',
    kana: 'ありがとう',
    role: 'polite',
    region: 'standard',
    register: 'casual',
    gloss: 'thank you',
    note: 'Friendly thanks. Put gozaimasu AFTER it to make it full formal.',
    starter: true,
  },
  gozaimasu: {
    id: 'gozaimasu',
    romaji: 'gozaimasu',
    kana: 'ございます',
    role: 'polite',
    region: 'standard',
    register: 'formal',
    gloss: 'very much',
    note: 'Completes "arigatou gozaimasu" (thank you very much). Never comes first!',
    starter: false,
  },
  desu_ka: {
    id: 'desu_ka',
    romaji: 'desu ka?',
    kana: 'ですか？',
    role: 'polite',
    region: 'standard',
    register: 'polite',
    gloss: 'is it?',
    note: 'Polite question ending. Always goes at the END of a question.',
    starter: false,
  },
  umai: {
    id: 'umai',
    romaji: 'umai!',
    kana: 'うまい！',
    role: 'slang',
    region: 'standard',
    register: 'casual',
    gloss: 'tasty!',
    note: 'Earthy, punchy "delicious!". Stronger comedy punch than oishii.',
    starter: false,
  },
  oishii: {
    id: 'oishii',
    romaji: 'oishii',
    kana: 'おいしい',
    role: 'slang',
    region: 'standard',
    register: 'polite',
    gloss: 'delicious',
    note: 'Polite taste praise. Safe even before Guard is broken.',
    starter: true,
  },
  kanpai: {
    id: 'kanpai',
    romaji: 'kanpai!',
    kana: 'かんぱい！',
    role: 'slang',
    region: 'standard',
    register: 'casual',
    gloss: 'cheers!',
    note: 'Toast closer! Pair with 2 glasses (futatsu/nihai) for a Shared Round.',
    starter: true,
  },
  ookini: {
    id: 'ookini',
    romaji: 'ookini!',
    kana: 'おおきに！',
    role: 'slang',
    region: 'kansai',
    register: 'slang',
    gloss: 'thanks! (Kansai)',
    note: 'Warm Osaka & Kyoto "thank you!". Huge laugh once Guard is down.',
    starter: false,
  },
  bochi_bochi: {
    id: 'bochi_bochi',
    romaji: 'bochi bochi',
    kana: 'ぼちぼち',
    role: 'slang',
    region: 'kansai',
    register: 'slang',
    gloss: 'so-so / getting by',
    note: 'Classic Osaka reply to "Mokarimakka?" (How is business?).',
    starter: false,
  },
  denna: {
    id: 'denna',
    romaji: 'denna!',
    kana: 'でんな！',
    role: 'slang',
    region: 'kansai',
    register: 'slang',
    gloss: 'it sure is! (Kansai)',
    note: 'Kansai punchline closer. Follow bochi bochi or umai with denna!',
    starter: false,
  },
  nanbo: {
    id: 'nanbo',
    romaji: 'nanbo?',
    kana: 'なんぼ？',
    role: 'slang',
    region: 'kansai',
    register: 'slang',
    gloss: 'how much? (Kansai)',
    note: 'Kansai way to ask the price ("okaikei nanbo?" / "biiru nanbo?").',
    starter: false,
  },
  yoka: {
    id: 'yoka',
    romaji: 'yoka!',
    kana: 'よか！',
    role: 'slang',
    region: 'hakata',
    register: 'slang',
    gloss: 'awesome! (Hakata)',
    note: 'Warm Hakata dialect "good/great!". Unlocks big laughs in Fukuoka.',
    starter: false,
  },
  yakitori: {
    id: 'yakitori',
    romaji: 'yakitori',
    kana: 'やきとり',
    role: 'noun',
    region: 'tokyo',
    register: 'casual',
    gloss: 'grilled skewers',
    note: 'Charcoal-grilled chicken skewers (-1 buzz). Count with hitotsu/futatsu, not ippai!',
    starter: false,
    food: 'yakitori',
    buzz: -1,
  },
  edamame: {
    id: 'edamame',
    romaji: 'edamame',
    kana: 'えだまめ',
    role: 'noun',
    region: 'standard',
    register: 'casual',
    gloss: 'salted soybeans',
    note: 'Classic izakaya starter snack (-1 buzz). Helps keep buzz in the sweet spot!',
    starter: false,
    food: 'edamame',
    buzz: -1,
  },
  gyoza: {
    id: 'gyoza',
    romaji: 'gyoza',
    kana: 'ぎょうざ',
    role: 'noun',
    region: 'standard',
    register: 'casual',
    gloss: 'pan-fried dumplings',
    note: 'Crispy pan-fried dumplings (-1 buzz). Classic pairing with biiru using to!',
    starter: false,
    food: 'gyoza',
    buzz: -1,
  },
  karaage: {
    id: 'karaage',
    romaji: 'karaage',
    kana: 'からあげ',
    role: 'noun',
    region: 'standard',
    register: 'casual',
    gloss: 'fried chicken',
    note: 'Crispy Japanese fried chicken (-1 buzz). Legendary combo with haibooru!',
    starter: false,
    food: 'karaage',
    buzz: -1,
  },
  oaiso: {
    id: 'oaiso',
    romaji: 'oaiso',
    kana: 'おあいそ',
    role: 'noun',
    region: 'tokyo',
    register: 'slang',
    gloss: 'the bill (izakaya)',
    note: 'Classic Tokyo izakaya & counter word for the check! Pair with onegaishimasu or kudasai.',
    starter: false,
  },
  gochisousama: {
    id: 'gochisousama',
    romaji: 'gochisousama',
    kana: 'ごちそうさま',
    role: 'polite',
    region: 'standard',
    register: 'formal',
    gloss: 'thanks for the meal',
    note: 'Heartfelt thanks after food & drinks! Pair before oyasumi or mata ne at closing.',
    starter: false,
  },
  oyasumi: {
    id: 'oyasumi',
    romaji: 'oyasumi',
    kana: 'おやすみ',
    role: 'polite',
    region: 'standard',
    register: 'polite',
    gloss: 'good night',
    note: 'Warm "good night!" — put AFTER gochisousama, arigatou, or ookini at last call!',
    starter: false,
  },
  mata_ne: {
    id: 'mata_ne',
    romaji: 'mata ne!',
    kana: 'またね！',
    role: 'slang',
    region: 'standard',
    register: 'casual',
    gloss: 'see you again!',
    note: 'Friendly parting closer! Follow oyasumi, gochisousama, or ookini with mata ne!',
    starter: false,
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

export function isOrderableWord(id: WordId): boolean {
  return isDrinkWord(id) || isFoodWord(id);
}
