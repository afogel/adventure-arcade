/**
 * The game library. To add a game:
 *   1. Put it at src/games/<slug>/: index.html (markup and styles) and main.js (code, using the
 *      shared engine in src/games/engine/). See the README.
 *   2. In its game-over code, report the score to the arcade shell:
 *        window.parent.postMessage({ type: 'arcade:score', score }, location.origin)
 *   3. Add an entry here and a cover at public/covers/<slug>.png
 * It then appears in the backoffice as "Hidden" until you mark it coming soon or release it.
 */
import sources from 'virtual:arcade-games';

export type Country = 'japan' | 'korea';

export interface GameDef {
  slug: string;
  title: string;
  /** Title in the local script, shown on the cartridge spine. */
  localTitle: string;
  tagline: string;
  /** Which shelf of the library it sits on. */
  country: Country;
  /** Where on the trip this game comes from. */
  stop: string;
  flag: string;
  emoji: string;
  /** Cartridge plastic colour. */
  color: string;
  /** Scores above this are rejected as bogus. */
  maxScore: number;
  /** Played sideways: the cabinet gives it a wide screen instead of a tall one. */
  landscape?: true;
}

/** Old slugs of renamed games, and where they live now: old links are sent on (see play/[slug]). */
export const RENAMED: Partial<Record<string, string>> = {
  hakonundrum: 'seatkansen',
  geonbaha: 'seoulingo',
};

export const GAMES: readonly GameDef[] = [
  {
    slug: 'kaiten-chomp',
    title: 'Kaiten Chomp',
    localTitle: '回転チョンプ',
    tagline: 'Conveyor-belt sushi. She eats one bite at a time. Choose!',
    country: 'japan',
    stop: 'Tokyo',
    flag: '🇯🇵',
    emoji: '🍣',
    color: '#e23b4e',
    maxScore: 200_000,
  },
  {
    slug: 'shibuya-scramble',
    title: 'Shibuya Scramble',
    localTitle: '渋谷スクランブル',
    tagline: 'Cross the busiest crossing on Earth and get the shot.',
    country: 'japan',
    stop: 'Shibuya',
    flag: '🇯🇵',
    emoji: '📸',
    color: '#4aa3ff',
    maxScore: 200_000,
  },
  {
    slug: 'onsensei',
    title: 'Onsensei',
    localTitle: 'オンセンセイ',
    tagline: 'Keep him perfectly relaxed: not too hot, not too cold, not too pruny.',
    country: 'japan',
    stop: 'Beppu',
    flag: '🇯🇵',
    emoji: '♨️',
    color: '#4fbf9f',
    maxScore: 200_000,
  },
  {
    slug: 'omakasher',
    title: 'Omakasher',
    localTitle: 'おまカシャー',
    tagline: 'A kaiseki dinner: swipe away the treif, eat until you are full.',
    country: 'japan',
    stop: 'Karatsu',
    flag: '🇯🇵',
    emoji: '🥢',
    color: '#c98a2b',
    maxScore: 200_000,
  },
  {
    slug: 'uniqlost',
    title: 'Uniqlost',
    localTitle: 'ユニクロスト',
    tagline: 'Lost in the store: grab the list, pay up, and find the way out.',
    country: 'japan',
    stop: 'Tokyo',
    flag: '🇯🇵',
    emoji: '🧦',
    color: '#d3202f',
    maxScore: 200_000,
  },
  {
    slug: 'shikattacku',
    title: 'Shikattacku!',
    localTitle: 'シカッタック',
    tagline: 'Nara Station to Todaiji through the deer. Get rid of your crackers, fast.',
    country: 'japan',
    stop: 'Nara',
    flag: '🇯🇵',
    emoji: '🦌',
    color: '#8a5a2a',
    maxScore: 200_000,
  },
  {
    slug: 'narumble',
    title: 'Narumble!',
    localTitle: 'ナランブル',
    tagline: 'The Nara tournament. Deer, tourists and one broom. Win your way to the Great Buddha.',
    country: 'japan',
    stop: 'Nara',
    flag: '🇯🇵',
    emoji: '🥊',
    color: '#c8922a',
    maxScore: 60_000,
    landscape: true,
  },
  {
    slug: 'golden-gaiden',
    title: 'Golden Gaiden',
    localTitle: 'ゴールデン外伝',
    tagline: 'A year running a five-stool bar in Golden Gai. Keep order, make rent.',
    country: 'japan',
    stop: 'Shinjuku',
    flag: '🇯🇵',
    emoji: '🍶',
    color: '#e8508a',
    maxScore: 200_000,
  },
  {
    slug: 'sumimasprint',
    title: 'Sumimasprint',
    localTitle: 'スミマスプリント',
    tagline: 'Tokyo on foot. Weave through the crowd and make the train.',
    country: 'japan',
    stop: 'Tokyo',
    flag: '🇯🇵',
    emoji: '🚶',
    color: '#ff9a4a',
    maxScore: 200_000,
  },
  {
    slug: 'kappaslashi',
    title: 'Kappaslashi',
    localTitle: 'カッパスラッシ',
    tagline:
      "Kappabashi knife street. Cut daikon and packing peanuts exactly to earn the master's knife.",
    country: 'japan',
    stop: 'Kappabashi',
    flag: '🇯🇵',
    emoji: '🔪',
    color: '#5f7d95',
    maxScore: 200_000,
  },
  {
    slug: 'hikarikyu',
    title: 'Hikarikyu',
    localTitle: 'ヒカリキュウ',
    tagline: 'A slow, rainy night walk through the lights of Hama-rikyu. Nothing to lose.',
    country: 'japan',
    stop: 'Hama-rikyu',
    flag: '🇯🇵',
    emoji: '🥚',
    color: '#9a6bff',
    maxScore: 200_000,
  },
  {
    slug: 'sakescade',
    title: 'Sakescade',
    localTitle: 'サケスケード',
    tagline:
      'A honeymoon stop at the sake barrel wall of Meiji Jingu. Match barrels and brew one fit to join it.',
    country: 'japan',
    stop: 'Meiji Jingu',
    flag: '🇯🇵',
    emoji: '🛢️',
    color: '#d9c48a',
    maxScore: 200_000,
  },
  {
    slug: 'seatkansen',
    title: 'Seatkansen',
    localTitle: 'シートカンセン',
    tagline: 'Seat the shinkansen to Hakone. Every passenger has a secret wish. Work them out.',
    country: 'japan',
    stop: 'Hakone',
    flag: '🇯🇵',
    emoji: '🚄',
    color: '#2a5fd0',
    maxScore: 200_000,
  },
  {
    slug: 'kaizoom',
    title: 'Kaizoom!',
    localTitle: 'カイズーム',
    tagline: 'Pirate ships on Lake Ashi. Pack the deck before the horn, then race across the lake.',
    country: 'japan',
    stop: 'Hakone',
    flag: '🇯🇵',
    emoji: '⛵',
    color: '#1b9aaa',
    maxScore: 200_000,
  },
  {
    slug: 'chiongong',
    title: 'Chiongong',
    localTitle: 'チオンゴン',
    tagline:
      "New Year's Eve at Chion-in. Pick the monks who can swing the great bell, or Kyoto keeps its bad luck.",
    country: 'japan',
    stop: 'Kyoto',
    flag: '🇯🇵',
    emoji: '🔔',
    color: '#7d4bc8',
    maxScore: 200_000,
  },
  {
    slug: 'yoshis-cafe',
    title: 'Neoki Cafe',
    localTitle: 'ネオキカフェ',
    tagline:
      'Yoshi runs Neoki and is very particular about coffee. Every customer has a secret order. Work it out before they walk.',
    country: 'japan',
    stop: 'Kyoto',
    flag: '🇯🇵',
    emoji: '☕',
    color: '#8a5a3a',
    maxScore: 200_000,
  },
  {
    slug: 'tatamystery',
    title: 'Tatamystery',
    localTitle: 'タタミステリー',
    tagline:
      'An old merchant house in Nara, quiet in winter light. Walk its rooms and notice the small things.',
    country: 'japan',
    stop: 'Nara',
    flag: '🇯🇵',
    emoji: '🏮',
    color: '#b08a4a',
    maxScore: 1_380_000,
    landscape: true,
  },
  {
    slug: 'kabanzai',
    title: 'Kabanzai!',
    localTitle: 'カバンザイ',
    tagline:
      'Checkout morning. Pack the clean, the dirty and every last souvenir into bags three layers deep before the taxi comes.',
    country: 'japan',
    stop: 'Tokyo',
    flag: '🇯🇵',
    emoji: '🧳',
    color: '#d8553a',
    maxScore: 100_000,
  },
  {
    slug: 'kanpaha',
    title: 'Kanpaha!',
    localTitle: 'カンパハ！',
    tagline:
      "Ariel & Arielle hop bars and yakitori izakayas across Japan. Order drinks and food, drop local slang, settle the bill, and crack every host's poker face.",
    country: 'japan',
    stop: 'Osaka',
    flag: '🇯🇵',
    emoji: '🍺',
    color: '#2f8f5b',
    maxScore: 200_000,
  },
  {
    slug: 'kirieizan',
    title: 'Kirieizan',
    localTitle: 'キリエイザン',
    tagline:
      'A misty mountain walk up Mount Hiei. Sweep the clouds aside, linger at the shrines, and let the forest answer.',
    country: 'japan',
    stop: 'Mt. Hiei',
    flag: '🇯🇵',
    emoji: '🌲',
    color: '#5c7c68',
    maxScore: 200_000,
    landscape: true,
  },
  {
    slug: 'signsekai',
    title: 'Signsekai!',
    localTitle: 'サインセカイ！',
    tagline:
      'Build towering Osaka signs, perfect your street food, and outwit rival stalls on Shinsekai night.',
    country: 'japan',
    stop: 'Osaka',
    flag: '🇯🇵',
    emoji: '🐙',
    color: '#ff5e2b',
    maxScore: 200_000,
  },
  {
    slug: 'seoulingo',
    title: 'Seoulingo!',
    localTitle: '서울링고!',
    tagline:
      'Pick your Seoul Metro route with Ariel, Arielle, Molly & TEB across 21 crew missions. Master Hangul decoding, Batchim particles, live grammar radar, and Nunchi tone.',
    country: 'korea',
    stop: 'Seoul',
    flag: '🇰🇷',
    emoji: '🚇',
    color: '#2563c9',
    maxScore: 200_000,
  },
  {
    slug: 'uzumaze',
    title: 'Uzumaze!',
    localTitle: 'ウズメイズ！',
    tagline:
      'Guide bubble boats through the swirling Naruto whirlpools under the Onaruto Bridge on Awaji Island.',
    country: 'japan',
    stop: 'Awaji Island',
    flag: '🇯🇵',
    emoji: '🌀',
    color: '#1d78b5',
    maxScore: 200_000,
  },
  {
    slug: 'aizomatch',
    title: 'Aizomatch!',
    localTitle: 'アイゾマッチ！',
    tagline:
      'Match Awa indigo shibori patterns at Bando Shoten in Tokushima using film tubes, ribbon, rubber band, and string.',
    country: 'japan',
    stop: 'Tokushima',
    flag: '🇯🇵',
    emoji: '💠',
    color: '#1d3c78',
    maxScore: 200_000,
  },
  {
    slug: 'murakeep',
    title: 'Murakeep!',
    localTitle: 'ムラキープ！',
    tagline:
      'Command the Murakami suigun across the Geiyo Islands (1555–1588). Claim islands, build forts & shipyards, direct naval fleets, and pit rival warlords in bargaining wars.',
    country: 'japan',
    stop: 'Imabari',
    flag: '🇯🇵',
    emoji: '⚓',
    color: '#a32620',
    maxScore: 200_000,
    landscape: true,
  },
  {
    slug: 'hanoitori',
    title: 'Hanoitori!',
    localTitle: 'ハノイトリ！',
    tagline:
      'Omoide Yokocho yakitori counter. Break down unique cuts, juggle binchotan heat zones and tare glazes, and serve Ariel & Arielle in rhythm.',
    country: 'japan',
    stop: 'Shinjuku',
    flag: '🇯🇵',
    emoji: '🍢',
    color: '#d9532f',
    maxScore: 200_000,
    landscape: true,
  },
  {
    slug: 'shokkenki',
    title: 'Shokkenki!',
    localTitle: 'ショッケンキ！',
    tagline:
      'Build a combo-cranking Tokyo ramen vending machine with Ariel, Arielle & lucky cat Tama-chan! Beat 6 rising Yen tabs, draft permanent upgrades after every shop, and pop 3 bowls into Broth Link.',
    country: 'japan',
    stop: 'Shinjuku',
    flag: '🇯🇵',
    emoji: '🍜',
    color: '#d92b2b',
    maxScore: 200_000,
  },
  {
    slug: 'pineandco',
    title: 'Pine & Co!',
    localTitle: '파인앤코',
    tagline:
      'Head-to-head Gangnam bartender race! Pour real Pine & Co drinks, introduce bar games, take a Geonbae shot, flip the 6x22 split-flap achievement board, and welcome Ariel & Arielle from the airport.',
    country: 'korea',
    stop: 'Gangnam',
    flag: '🇰🇷',
    emoji: '🍍',
    color: '#d97706',
    maxScore: 200_000,
    landscape: true,
  },
];

export function findGame(slug: string | undefined): GameDef | undefined {
  return GAMES.find((game) => game.slug === slug);
}

/** The game's HTML document, built into one self-contained file, served into the cabinet iframe. */
export function gameSource(slug: string): string | undefined {
  return sources[slug];
}
