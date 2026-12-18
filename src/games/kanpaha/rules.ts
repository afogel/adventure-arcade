// kanpaha: strategic bar-hopping engine — Guard, Setup/Whiplash, Buzz/Yawaragi-mizu,
// regional bartender quirks, netagire (stale-joke memory), and guaranteed-playable tray deals.
// Kept free of DOM / i18n imports so unit tests run directly in Node.

import { parsePhrase, type Intent, type ParseResult } from './grammar';
import {
  isFoodWord,
  STARTER_WORDS,
  WORD_LIST,
  WORDS,
  type ItemArt,
  type Region,
  type WordId,
} from './vocab';

export type GlossMode = 'always' | 'scaffold' | 'none';

export interface LevelSpec {
  id: number;
  n: string;
  m: number;
  turns: number;
  swaps: number;
  goalScale: number;
  glossMode: GlossMode;
  showSyntaxHint: boolean;
  foreignerPass: boolean;
  strictGrammar: boolean;
  coolBetweenBars: number;
  staleMult: number;
}

export const LEVELS: readonly [LevelSpec, LevelSpec, LevelSpec] = [
  {
    id: 0,
    n: 'TOURIST',
    m: 1,
    turns: 6,
    swaps: 3,
    goalScale: 0.85,
    glossMode: 'always',
    showSyntaxHint: true,
    foreignerPass: true,
    strictGrammar: false,
    coolBetweenBars: 2,
    staleMult: 0.35,
  },
  {
    id: 1,
    n: 'REGULAR',
    m: 1.5,
    turns: 5,
    swaps: 2,
    goalScale: 1.0,
    glossMode: 'scaffold',
    showSyntaxHint: false,
    foreignerPass: false,
    strictGrammar: false,
    coolBetweenBars: 1,
    staleMult: 0.25,
  },
  {
    id: 2,
    n: 'MASTER',
    m: 2,
    turns: 5,
    swaps: 2,
    goalScale: 1.2,
    glossMode: 'none',
    showSyntaxHint: false,
    foreignerPass: false,
    strictGrammar: true,
    coolBetweenBars: 1,
    staleMult: 0,
  },
];

export type BartenderId = 'kenta' | 'goro' | 'reiko' | 'kenjiro' | 'hana' | 'daiki' | 'tetsu';

export type Beat = 'welcome' | 'served' | 'banter' | 'encore' | 'last_call';

export type Stance =
  'warm' | 'grill' | 'dry' | 'strict' | 'host' | 'riff' | 'stiff' | 'banter' | 'test' | 'last_call';

export type VenueKind = 'bar' | 'izakaya';

export type Mood = 'guarded' | 'confused' | 'smirk' | 'laugh' | 'stern';

export interface PromptLine {
  jp: string;
  romaji: string;
  en: string;
  beat: Beat;
  stance: Stance;
}

export interface BartenderSpec {
  id: BartenderId;
  name: string;
  barName: string;
  city: string;
  region: Region;
  venue: VenueKind;
  startGuard: number;
  baseGoal: number;
  quirkTitle: string;
  quirkTip: string;
  prompts: readonly PromptLine[];
}

export const BARTENDERS: readonly BartenderSpec[] = [
  {
    id: 'kenta',
    name: 'KENTA',
    barName: 'Dotonbori Stand',
    city: 'Osaka',
    region: 'kansai',
    venue: 'bar',
    startGuard: 1,
    baseGoal: 100,
    quirkTitle: 'CALL & RESPONSE',
    quirkTip: 'When Kenta asks "Mokarimakka?", hit back with bochi bochi (denna)!',
    prompts: [
      {
        jp: 'いらっしゃい！何にしましょ？',
        romaji: 'Irasshai! Nani ni shimasho?',
        en: 'Welcome! What are you having?',
        beat: 'welcome',
        stance: 'warm',
      },
      {
        jp: 'はいどうぞ！お口に合うかな？',
        romaji: 'Hai douzo! Okuchi ni au kana?',
        en: 'Here you go! How does it taste?',
        beat: 'served',
        stance: 'warm',
      },
      {
        jp: 'ところで…もうかりまっか？',
        romaji: 'Tokoro de... Mokarimakka?',
        en: 'By the way... how is business?',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: 'もう一杯いく？水もいる？',
        romaji: 'Mou ippai iku? Mizu mo iru?',
        en: 'One more round, or some water?',
        beat: 'encore',
        stance: 'warm',
      },
      {
        jp: 'ラストオーダーやで！',
        romaji: 'Rasuto odaa ya de!',
        en: 'Last call! Check or one last laugh!',
        beat: 'last_call',
        stance: 'last_call',
      },
    ],
  },
  {
    id: 'goro',
    name: 'OYAJI GORO',
    barName: 'Omoide Yakitori',
    city: 'Shinjuku',
    region: 'tokyo',
    venue: 'izakaya',
    startGuard: 1,
    baseGoal: 110,
    quirkTitle: 'CHARCOAL & PAIRINGS',
    quirkTip:
      'Yakitori grill master! Pair drink + food with "to" (count food with hitotsu/futatsu), and close with oaiso or gochisousama!',
    prompts: [
      {
        jp: 'いらっしゃい！焼き鳥焼くよ、何にする？',
        romaji: 'Irasshai! Yakitori yaku yo, nani ni suru?',
        en: "Welcome! Grill's hot—what drink or yakitori?",
        beat: 'welcome',
        stance: 'grill',
      },
      {
        jp: '熱いうちにどうぞ！お味は？',
        romaji: 'Atsui uchi ni douzo! Oaji wa?',
        en: "Eat while it's hot! How does it taste?",
        beat: 'served',
        stance: 'grill',
      },
      {
        jp: '酒とつまみ、最高だろ？',
        romaji: 'Sake to tsumami, saikou daro?',
        en: 'Drinks and skewers—best combo, right?',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: 'おかわり？焼き鳥もう一皿いく？',
        romaji: 'Okawari? Yakitori mou hitosara iku?',
        en: 'Another drink, water, or more skewers?',
        beat: 'encore',
        stance: 'grill',
      },
      {
        jp: '今日はここまで！おあいそにするかい？',
        romaji: 'Kyou wa kore made! Oaiso ni suru kai?',
        en: 'All done tonight! Ready for the bill & good night?',
        beat: 'last_call',
        stance: 'last_call',
      },
    ],
  },
  {
    id: 'reiko',
    name: 'MAMA REIKO',
    barName: 'Golden Gai Bar',
    city: 'Tokyo',
    region: 'tokyo',
    venue: 'bar',
    startGuard: 2,
    baseGoal: 120,
    quirkTitle: 'DRY POKER FACE',
    quirkTip:
      'Kansai slang bounces off while Guard > 0. Break Guard politely or toast 2 glasses first!',
    prompts: [
      {
        jp: 'こんばんは。ご注文は？',
        romaji: 'Konbanwa. Gochuumon wa?',
        en: 'Good evening. Your order?',
        beat: 'welcome',
        stance: 'dry',
      },
      {
        jp: 'お待たせしました。いかが？',
        romaji: 'Omatase shimashita. Ikaga?',
        en: 'Here is your glass. How is it?',
        beat: 'served',
        stance: 'dry',
      },
      {
        jp: '今夜は静かな夜ね…',
        romaji: 'Konya wa shizuka na yoru ne...',
        en: 'Quiet night in Golden Gai...',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: 'おかわり？それともお水？',
        romaji: 'Okawari? Sore tomo o-mizu?',
        en: 'Another round, or some water?',
        beat: 'encore',
        stance: 'dry',
      },
      {
        jp: 'そろそろ閉店のお時間よ。',
        romaji: 'Sorosoro heiten no ojikan yo.',
        en: 'Almost closing time here.',
        beat: 'last_call',
        stance: 'last_call',
      },
    ],
  },
  {
    id: 'kenjiro',
    name: 'MASTER KENJIRO',
    barName: 'Pontocho Salon',
    city: 'Kyoto',
    region: 'kansai',
    venue: 'bar',
    startGuard: 3,
    baseGoal: 135,
    quirkTitle: 'STRICT FORMAL GATE',
    quirkTip:
      'Slang fails while Guard > 0! Break Guard with formal Japanese (o + ippai + onegaishimasu) first!',
    prompts: [
      {
        jp: 'ようお越しやす。お飲み物は？',
        romaji: 'You okoshiyasu. Onomimono wa?',
        en: 'Welcome. What may I pour for you?',
        beat: 'welcome',
        stance: 'strict',
      },
      {
        jp: 'どうぞ、ごゆっくりお味わいを。',
        romaji: 'Douzo, goyukkuri oajiwai o.',
        en: 'Please, savor it slowly.',
        beat: 'served',
        stance: 'strict',
      },
      {
        jp: '丁寧な言葉は心地よいものです。',
        romaji: 'Teinei na kotoba wa kokochiyoi mono desu.',
        en: 'Polite words open stiff doors...',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: 'お次の一杯はいかがでしょう。',
        romaji: 'Otsugi no ippai wa ikaga deshou.',
        en: 'How about a next glass or water?',
        beat: 'encore',
        stance: 'strict',
      },
      {
        jp: '今宵もそろそろお開きですな。',
        romaji: 'Koyoi mo sorosoro ohiraki desu na.',
        en: 'Time to wrap up tonight.',
        beat: 'last_call',
        stance: 'last_call',
      },
    ],
  },
  {
    id: 'hana',
    name: 'OKAMI HANA',
    barName: 'Noge Izakaya',
    city: 'Yokohama',
    region: 'tokyo',
    venue: 'izakaya',
    startGuard: 2,
    baseGoal: 145,
    quirkTitle: 'FULL COURSE',
    quirkTip:
      'Izakaya hospitality! Food cracks her Guard; praise the meal, then close with okaikei/oaiso or gochisousama + oyasumi!',
    prompts: [
      {
        jp: 'おかえりなさい！まず一杯とおつまみは？',
        romaji: 'Okaerinasai! Mazu ippai to otsumami wa?',
        en: 'Welcome home! First drink and a snack?',
        beat: 'welcome',
        stance: 'host',
      },
      {
        jp: 'できたてよ！おいしく召し上がれ！',
        romaji: 'Dekitate yo! Oishiku meshiagare!',
        en: "Fresh from the kitchen! How's the flavor?",
        beat: 'served',
        stance: 'host',
      },
      {
        jp: 'お腹いっぱい食べて笑ってってね！',
        romaji: 'Onaka ippai tabete waratte tte ne!',
        en: 'Eat hearty and share a laugh with us!',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: 'からあげ？餃子？それともお水？',
        romaji: 'Karaage? Gyoza? Sore tomo o-mizu?',
        en: 'Karaage, gyoza, another drink, or water?',
        beat: 'encore',
        stance: 'host',
      },
      {
        jp: 'そろそろ閉めるわね！お会計とご挨拶は？',
        romaji: 'Sorosoro shimeru wa ne! Okaikei to goaisatsu wa?',
        en: 'Closing up soon! Check please or good night?',
        beat: 'last_call',
        stance: 'last_call',
      },
    ],
  },
  {
    id: 'daiki',
    name: 'TAISHO DAIKI',
    barName: 'Nakasu Yatai',
    city: 'Fukuoka',
    region: 'hakata',
    venue: 'bar',
    startGuard: 2,
    baseGoal: 150,
    quirkTitle: 'MANZAI STREAK',
    quirkTip:
      'Switch phrase types every turn (Order -> Taste -> Toast -> Thanks) for a Manzai streak! Loves bari & yoka.',
    prompts: [
      {
        jp: 'よう来たね！何ば飲むね？',
        romaji: 'You kita ne! Nan ba nomu ne?',
        en: 'Glad you came! What are you drinking?',
        beat: 'welcome',
        stance: 'riff',
      },
      {
        jp: 'よか色やろう！味はどげん？',
        romaji: 'Yoka iro yarou! Aji wa dogen?',
        en: 'Looks great, right? How is the taste?',
        beat: 'served',
        stance: 'riff',
      },
      {
        jp: 'テンポよく返してよ〜！',
        romaji: 'Tenpo yoku kaeshite yo~!',
        en: 'Keep the comedy rhythm alternating!',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: 'まだまだ飲めるやろう！水も？',
        romaji: 'Madamada nomeru yarou! Mizu mo?',
        en: 'Still going strong! Water or another?',
        beat: 'encore',
        stance: 'riff',
      },
      {
        jp: '屋台じまいの時間ばい！',
        romaji: 'Yatai-jimai no jikan bai!',
        en: 'Time to pack up the stall!',
        beat: 'last_call',
        stance: 'last_call',
      },
    ],
  },
  {
    id: 'tetsu',
    name: 'MASTER TETSU',
    barName: 'Susukino Lodge',
    city: 'Sapporo',
    region: 'hokkaido',
    venue: 'bar',
    startGuard: 3,
    baseGoal: 165,
    quirkTitle: 'LIVE STANCE SHIFT',
    quirkTip:
      'Watch his stance shift every turn (STIFF / BANTER / TEST / LAST CALL). Namara & strict counters shine!',
    prompts: [
      {
        jp: '…外は雪だ。礼儀正しくな。',
        romaji: '...Soto wa yuki da. Reigi tadashiku na.',
        en: 'Snow outside. Start polite and proper.',
        beat: 'welcome',
        stance: 'stiff',
      },
      {
        jp: 'ふむ…少しは話がわかるか。',
        romaji: 'Fumu... sukoshi wa hanashi ga wakaru ka.',
        en: 'Hmm... now we can trade some banter.',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: '酒飲みの作法、見せてもらおうか。',
        romaji: 'Sakenomi no sahou, misete moraou ka.',
        en: 'Test! Show chaser water or proper glass counters!',
        beat: 'served',
        stance: 'test',
      },
      {
        jp: 'さあ、北海道の味はどうだ？',
        romaji: 'Saa, Hokkaido no aji wa dou da?',
        en: 'All right, how does Hokkaido taste?',
        beat: 'banter',
        stance: 'banter',
      },
      {
        jp: '看板だ。最後の一言を聞かせろ。',
        romaji: 'Kanban da. Saigo no hitokoto o kikasero.',
        en: 'Closing bell. Give me your best closer.',
        beat: 'last_call',
        stance: 'last_call',
      },
    ],
  },
];

export interface ServedDrink {
  art: ItemArt;
  qty: number;
}

export interface BarState {
  spec: BartenderSpec;
  guard: number;
  setup: number;
  laugh: number;
  goal: number;
  turnsLeft: number;
  swapsLeft: number;
  turnCount: number;
  beat: Beat;
  stance: Stance;
  promptIndex: number;
  mood: Mood;
  drinks: ServedDrink[];
  usedJokes: WordId[];
  lastIntent: Intent | null;
  intentStreak: number;
  usedForeignerPass: boolean;
  tray: WordId[];
  wobblyIndices: number[];
}

export interface RunState {
  level: LevelSpec;
  barIndex: number;
  score: number;
  hearts: number;
  buzz: number;
  streak: number;
  bestStreak: number;
  barsCleared: number;
  discovered: WordId[];
  practiced: WordId[];
  bar: BarState;
  finished: boolean;
}

export function showGlossFor(run: Pick<RunState, 'level' | 'practiced'>, id: WordId): boolean {
  switch (run.level.glossMode) {
    case 'always':
      return true;
    case 'scaffold':
      return !run.practiced.includes(id);
    case 'none':
      return false;
  }
}

export interface TurnOutcome {
  parsed: ParseResult;
  laughGain: number;
  scoreGain: number;
  guardBroken: number;
  whiplashMult: number;
  horoyoiApplied: boolean;
  yawaragiApplied: boolean;
  izakayaPairApplied: boolean;
  otsumamiApplied: boolean;
  gochisousamaApplied: boolean;
  closingCallApplied: boolean;
  sharedToastApplied: boolean;
  osakaBonanza: boolean;
  yopparaiPenalty: boolean;
  stale: boolean;
  blockedByGuard: boolean;
  foreignerPassUsed: boolean;
  newlyDiscovered: WordId[];
  feedback: string;
  callout: string;
  barCleared: boolean;
  barFailed: boolean;
  runOver: boolean;
  clearBonus: number;
}

const MAX_SCORE = 200_000;
const TRAY_SIZE = 9;
const MAX_BUZZ = 5;
const START_HEARTS = 3;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const idx = Math.floor(rng() * items.length);
  const item = items[idx];
  if (item === undefined) throw new Error('pickRandom on empty list');
  return item;
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a !== undefined && b !== undefined) {
      arr[i] = b;
      arr[j] = a;
    }
  }
  return arr;
}

function countValidCombos(pool: readonly WordId[]): number {
  let count = 0;
  for (let i = 0; i < pool.length; i++) {
    const a = pool[i];
    if (a === undefined) continue;
    if (parsePhrase([a]).valid) {
      count += 1;
      if (count >= 2) return count;
    }
    for (let j = 0; j < pool.length; j++) {
      if (i === j) continue;
      const b = pool[j];
      if (b === undefined) continue;
      if (parsePhrase([a, b]).valid) {
        count += 1;
        if (count >= 2) return count;
      }
    }
  }
  return count;
}

export function dealTray(
  bar: Pick<BarState, 'spec' | 'beat' | 'stance' | 'guard' | 'drinks'>,
  buzz: number,
  heldTiles: readonly WordId[],
  rng: () => number,
  avoidTiles: readonly WordId[] = [],
): WordId[] {
  const needed = Math.max(0, TRAY_SIZE - heldTiles.length);
  if (needed === 0) return [];

  const chosen = new Set<WordId>(heldTiles);
  const tray: WordId[] = [];
  const add = (id: WordId): boolean => {
    if (chosen.has(id) || tray.length >= needed) return false;
    chosen.add(id);
    tray.push(id);
    return true;
  };
  const hasAny = (ids: readonly WordId[]): boolean => ids.some((id) => chosen.has(id));
  const pickInto = (ids: readonly WordId[]): void => {
    if (tray.length >= needed || hasAny(ids)) return;
    const avail = ids.filter((id) => !chosen.has(id));
    if (avail.length > 0) add(pickRandom(avail, rng));
  };

  const alcoholDrinks: readonly WordId[] = ['biiru', 'kakuteru', 'haibooru', 'nihonshu', 'chuuhai'];
  const foodItems: readonly WordId[] = ['yakitori', 'edamame', 'gyoza', 'karaage'];
  const counts: readonly WordId[] =
    bar.spec.venue === 'izakaya'
      ? ['hitotsu', 'futatsu', 'ippai', 'nihai', 'mou_ippai']
      : bar.spec.id === 'kenjiro' || bar.spec.id === 'tetsu'
        ? ['ippai', 'nihai', 'mou_ippai', 'hitotsu', 'futatsu']
        : ['hitotsu', 'futatsu', 'ippai', 'nihai', 'mou_ippai'];
  const politeClosers: readonly WordId[] =
    bar.guard > 0 || bar.spec.id === 'kenjiro'
      ? ['onegaishimasu', 'kudasai']
      : ['kudasai', 'onegaishimasu'];
  const particles: readonly WordId[] = ['o', 'to', 'wa', 'ga'];

  // 1. Situational & regional guarantees
  if (buzz >= 3 || bar.beat === 'encore' || bar.stance === 'test') {
    add('omizu');
  }
  if (bar.spec.venue === 'izakaya') {
    if (
      bar.spec.id === 'goro' &&
      (bar.beat === 'welcome' || bar.beat === 'encore' || bar.beat === 'banter')
    ) {
      pickInto(['yakitori']);
    }
    pickInto(foodItems);
  }
  if (bar.beat === 'last_call' || bar.stance === 'last_call') {
    if (bar.spec.venue === 'izakaya' || bar.spec.id === 'reiko') {
      pickInto(['oaiso', 'okaikei']);
    } else {
      add('okaikei');
    }
    if (hasFoodServed(bar) || bar.spec.venue === 'izakaya') {
      pickInto(['gochisousama', 'oyasumi']);
    } else {
      pickInto(['oyasumi', 'mata_ne', 'gochisousama']);
    }
  }
  if (bar.spec.id === 'kenta' && bar.beat === 'banter') {
    add('bochi_bochi');
    add('denna');
  }
  if (bar.beat === 'served' || bar.beat === 'banter' || bar.stance === 'banter') {
    if (bar.spec.id === 'daiki') {
      pickInto(['bari']);
      pickInto(['yoka', 'umai']);
    } else if (bar.spec.id === 'tetsu') {
      pickInto(['namara']);
      pickInto(['umai', 'oishii']);
    } else if (bar.spec.region === 'kansai') {
      pickInto(['meccha', 'honma']);
      pickInto(['umai', 'ookini', 'oishii']);
    } else {
      pickInto(['meccha', 'honma', 'chotto']);
      pickInto(['umai', 'oishii', 'kanpai']);
    }
  }

  // 2. Core grammar coverage: >=1 alcoholic drink, >=1 count, >=1 polite closer, >=1 particle/glue
  if (!hasAny(alcoholDrinks)) {
    const regionalAlcohol: WordId =
      bar.spec.id === 'reiko' || bar.spec.id === 'goro'
        ? 'haibooru'
        : bar.spec.id === 'kenjiro'
          ? 'nihonshu'
          : bar.spec.id === 'kenta'
            ? 'chuuhai'
            : 'biiru';
    const pool: readonly WordId[] =
      rng() < 0.45 ? [regionalAlcohol, 'biiru', 'kakuteru'] : alcoholDrinks;
    pickInto(pool);
  }
  pickInto(counts);
  pickInto(politeClosers);
  pickInto(particles);

  // 3. Pair arigatou <-> gozaimasu when one appears, or offer regional slang/starters
  if (chosen.has('arigatou') && !chosen.has('gozaimasu') && rng() < 0.8) {
    add('gozaimasu');
  } else if (chosen.has('gozaimasu') && !chosen.has('arigatou')) {
    add('arigatou');
  }

  // 4. Weighted fill of remaining slots
  const avoidSet = new Set(avoidTiles);
  const scoredPool: WordId[] = [];
  for (const w of WORD_LIST) {
    if (chosen.has(w.id)) continue;
    let weight = 2;
    if (w.region === bar.spec.region) weight += 4;
    if (w.starter) weight += 1;
    if (bar.guard > 0 && (w.register === 'formal' || w.register === 'polite')) weight += 3;
    if (bar.guard === 0 && (w.register === 'slang' || w.booster === true)) weight += 3;
    if (bar.spec.venue === 'izakaya') {
      if (w.food !== undefined) weight += 4;
      if (w.id === 'to' || w.id === 'oaiso' || w.id === 'gochisousama' || w.id === 'oyasumi') {
        weight += 3;
      }
    }
    if (buzz >= 2 && w.food !== undefined) weight += 2;
    if (bar.spec.id === 'daiki' && (w.id === 'to' || w.id === 'mou_ippai' || w.region === 'hakata'))
      weight += 3;
    if (
      bar.spec.id === 'tetsu' &&
      (w.strictCounter === true || w.id === 'namara' || w.isWater === true)
    )
      weight += 3;
    if (
      bar.beat === 'welcome' &&
      (w.id === 'osusume' || w.id === 'sumimasen' || w.id === 'desu_ka')
    )
      weight += 2;
    if (
      bar.beat === 'last_call' &&
      (w.id === 'okaikei' ||
        w.id === 'oaiso' ||
        w.id === 'gochisousama' ||
        w.id === 'oyasumi' ||
        w.id === 'mata_ne' ||
        w.id === 'arigatou' ||
        w.id === 'gozaimasu' ||
        w.id === 'ookini')
    )
      weight += 3;
    if (avoidSet.has(w.id)) weight = 1;
    for (let k = 0; k < weight; k++) scoredPool.push(w.id);
  }

  const candidates = shuffle(scoredPool, rng);
  for (const id of candidates) {
    if (tray.length >= needed) break;
    add(id);
  }

  // Absolute fallback in case avoid/weights left anything short
  for (const w of shuffle(WORD_LIST, rng)) {
    if (tray.length >= needed) break;
    add(w.id);
  }

  // Guarantee at least 2 valid 1-2 word phrases can be made from heldTiles + tray
  const combined = [...heldTiles, ...tray];
  if (countValidCombos(combined) < 2 && tray.length >= 2) {
    const injectables: readonly WordId[] = ['biiru', 'kudasai', 'arigatou', 'gozaimasu'];
    for (const inj of injectables) {
      if (countValidCombos([...heldTiles, ...tray]) >= 2) break;
      if (chosen.has(inj)) continue;
      const replaceIdx = tray.findIndex(
        (t) =>
          t !== 'omizu' &&
          t !== 'okaikei' &&
          t !== 'oaiso' &&
          t !== 'gochisousama' &&
          t !== 'oyasumi' &&
          t !== 'yakitori' &&
          t !== 'bochi_bochi' &&
          t !== 'denna' &&
          !(bar.spec.venue === 'izakaya' && isFoodWord(t)),
      );
      if (replaceIdx >= 0) {
        const old = tray[replaceIdx];
        if (old !== undefined) chosen.delete(old);
        tray[replaceIdx] = inj;
        chosen.add(inj);
      }
    }
  }

  return shuffle(tray, rng);
}

function makeBarState(
  spec: BartenderSpec,
  level: LevelSpec,
  buzz: number,
  rng: () => number,
): BarState {
  const firstPrompt = spec.prompts[0];
  if (firstPrompt === undefined) throw new Error(`Missing prompts for ${spec.id}`);
  const bar: BarState = {
    spec,
    guard: spec.startGuard,
    setup: 0,
    laugh: 0,
    goal: Math.round(spec.baseGoal * level.goalScale),
    turnsLeft: level.turns,
    swapsLeft: level.swaps,
    turnCount: 0,
    beat: firstPrompt.beat,
    stance: firstPrompt.stance,
    promptIndex: 0,
    mood: 'guarded',
    drinks: [],
    usedJokes: [],
    lastIntent: null,
    intentStreak: 0,
    usedForeignerPass: false,
    tray: [],
    wobblyIndices: [],
  };
  bar.tray = dealTray(bar, buzz, [], rng);
  return bar;
}

export function createRun(levelIndex: number, rng: () => number): RunState {
  const level = LEVELS[levelIndex] ?? LEVELS[0];
  const firstSpec = BARTENDERS[0];
  if (firstSpec === undefined) throw new Error('Missing bartenders');
  const buzz = 0;
  return {
    level,
    barIndex: 0,
    score: 0,
    hearts: START_HEARTS,
    buzz,
    streak: 0,
    bestStreak: 0,
    barsCleared: 0,
    discovered: [...STARTER_WORDS],
    practiced: [],
    bar: makeBarState(firstSpec, level, buzz, rng),
    finished: false,
  };
}

export function currentPrompt(bar: BarState): PromptLine {
  const prompt = bar.spec.prompts[bar.promptIndex] ?? bar.spec.prompts[0];
  if (prompt === undefined) throw new Error(`Missing prompt for ${bar.spec.id}`);
  return prompt;
}

function nextPromptIndex(bar: BarState): number {
  const prompts = bar.spec.prompts;
  if (bar.spec.id === 'tetsu') {
    return bar.turnCount % prompts.length;
  }
  if (bar.turnsLeft <= 1) {
    return prompts.length - 1;
  }
  if (bar.drinks.length === 0) {
    return 0;
  }
  const cycleOrder = [1, 2, 3, 1, 2];
  const pick = cycleOrder[(bar.turnCount - 1) % cycleOrder.length] ?? 1;
  return Math.min(pick, prompts.length - 2);
}

export function swapTray(run: RunState, heldTiles: readonly WordId[], rng: () => number): boolean {
  if (run.finished || run.bar.swapsLeft <= 0) return false;
  const previousTray = [...run.bar.tray];
  run.bar.swapsLeft -= 1;
  run.bar.tray = dealTray(run.bar, run.buzz, heldTiles, rng, previousTray);
  run.bar.wobblyIndices = [];
  return true;
}

function pickWobblyIndices(count: number, rng: () => number): number[] {
  if (count < 2) return [];
  const a = Math.floor(rng() * count);
  let b = Math.floor(rng() * (count - 1));
  if (b >= a) b += 1;
  return [a, b];
}

function isFoodArt(art: ItemArt): boolean {
  return art === 'yakitori' || art === 'edamame' || art === 'gyoza' || art === 'karaage';
}

function hasFoodServed(bar: Pick<BarState, 'drinks'>): boolean {
  return bar.drinks.some((item) => isFoodArt(item.art));
}

function lastAlcoholDrink(bar: BarState): ItemArt {
  for (let i = bar.drinks.length - 1; i >= 0; i--) {
    const d = bar.drinks[i];
    if (d !== undefined && d.art !== 'omizu' && !isFoodArt(d.art)) return d.art;
  }
  return 'biiru';
}

function buzzForItemArt(art: ItemArt): number {
  switch (art) {
    case 'omizu':
      return -2;
    case 'yakitori':
    case 'edamame':
    case 'gyoza':
    case 'karaage':
      return -1;
    case 'kakuteru':
    case 'nihonshu':
      return 2;
    case 'biiru':
    case 'haibooru':
    case 'chuuhai':
      return 1;
  }
}

function beatMatches(bar: BarState, parsed: ParseResult): boolean {
  if (bar.spec.id === 'tetsu' && bar.stance === 'test') {
    return (
      parsed.drinks.includes('omizu') ||
      parsed.usedStrictCounter ||
      parsed.intent === 'water' ||
      parsed.intent === 'encore'
    );
  }
  switch (bar.beat) {
    case 'welcome':
      return (
        parsed.drinks.length > 0 ||
        parsed.foods.length > 0 ||
        parsed.intent === 'order' ||
        parsed.intent === 'food_order' ||
        parsed.intent === 'combo_order' ||
        parsed.intent === 'ask'
      );
    case 'served':
      return parsed.intent === 'taste' || parsed.intent === 'toast' || parsed.intent === 'thanks';
    case 'banter':
      return (
        parsed.intent === 'banter' ||
        parsed.register === 'slang' ||
        (parsed.intent === 'taste' && parsed.quality === 'combo')
      );
    case 'encore':
      return (
        parsed.intent === 'encore' ||
        parsed.intent === 'water' ||
        parsed.intent === 'food_order' ||
        parsed.intent === 'combo_order' ||
        parsed.drinks.length > 0 ||
        parsed.foods.length > 0
      );
    case 'last_call':
      return (
        parsed.intent === 'bill' ||
        parsed.intent === 'farewell' ||
        parsed.intent === 'thanks' ||
        parsed.intent === 'toast' ||
        parsed.intent === 'encore'
      );
  }
}

export function resolveTurn(
  run: RunState,
  stripTiles: readonly WordId[],
  rng: () => number,
): TurnOutcome {
  const bar = run.bar;
  const level = run.level;
  const parsed = parsePhrase(stripTiles);

  const emptyOutcome = (feedback: string): TurnOutcome => ({
    parsed,
    laughGain: 0,
    scoreGain: 0,
    guardBroken: 0,
    whiplashMult: 1,
    horoyoiApplied: false,
    yawaragiApplied: false,
    izakayaPairApplied: false,
    otsumamiApplied: false,
    gochisousamaApplied: false,
    closingCallApplied: false,
    sharedToastApplied: false,
    osakaBonanza: false,
    yopparaiPenalty: false,
    stale: false,
    blockedByGuard: false,
    foreignerPassUsed: false,
    newlyDiscovered: [],
    feedback,
    callout: '',
    barCleared: false,
    barFailed: false,
    runOver: false,
    clearBonus: 0,
  });

  if (stripTiles.length === 0 || run.finished) {
    return emptyOutcome('Tap words in Japanese word order first!');
  }

  bar.turnsLeft -= 1;
  bar.turnCount += 1;

  let laughGain = 0;
  let scoreGain = 0;
  let guardBroken = 0;
  let whiplashMult = 1;
  let horoyoiApplied = false;
  let yawaragiApplied = false;
  let izakayaPairApplied = false;
  let otsumamiApplied = false;
  let gochisousamaApplied = false;
  let closingCallApplied = false;
  let warmSendOffApplied = false;
  let sharedToastApplied = false;
  let osakaBonanza = false;
  let yopparaiPenalty = false;
  let stale = false;
  let blockedByGuard = false;
  let foreignerPassUsed = false;
  const newlyDiscovered: WordId[] = [];
  let feedback = parsed.lesson;
  let callout = '';

  const includesOmizu = parsed.drinks.includes('omizu');

  if (!parsed.valid) {
    if (parsed.isOrderFlip && level.foreignerPass && !bar.usedForeignerPass) {
      bar.usedForeignerPass = true;
      foreignerPassUsed = true;
      laughGain = 12;
      scoreGain = 50;
      bar.mood = 'smirk';
      callout = 'FOREIGNER PASS +12';
      feedback = parsed.lesson;
    } else {
      bar.mood = 'confused';
      if (level.strictGrammar && bar.guard < bar.spec.startGuard) {
        bar.guard += 1;
      }
      callout = parsed.isOrderFlip ? 'ORDER FLIP!' : 'MUMBLE!';
      feedback = parsed.lesson;
    }
    bar.intentStreak = 0;
    bar.lastIntent = 'invalid';
  } else {
    // 1. Discoveries (+150 pts each)
    for (const id of stripTiles) {
      if (!run.discovered.includes(id)) {
        run.discovered.push(id);
        newlyDiscovered.push(id);
        scoreGain += 150;
      }
      if (!run.practiced.includes(id)) {
        run.practiced.push(id);
      }
    }

    // 2. Drinks, Food & Buzz resolution
    const qty = Math.max(1, parsed.quantity);
    let buzzDelta = 0;
    const servedList: ServedDrink[] = [];
    const preBuzz = run.buzz;

    if (parsed.drinks.length > 0 || parsed.foods.length > 0) {
      for (const drinkId of parsed.drinks) {
        const art = WORDS[drinkId].drink;
        if (art !== undefined) {
          buzzDelta += buzzForItemArt(art) * qty;
          servedList.push({ art, qty });
        }
      }
      for (const foodId of parsed.foods) {
        const art = WORDS[foodId].food;
        if (art !== undefined) {
          buzzDelta += buzzForItemArt(art) * qty;
          servedList.push({ art, qty });
        }
      }
    } else if (parsed.intent === 'encore') {
      const art = lastAlcoholDrink(bar);
      buzzDelta += buzzForItemArt(art) * qty;
      servedList.push({ art, qty });
    }

    if (servedList.length > 0) {
      for (const item of servedList) bar.drinks.push(item);
      if (bar.drinks.length > 5) bar.drinks.splice(0, bar.drinks.length - 5);
    }

    const hasFood = hasFoodServed(bar) || parsed.foods.length > 0;
    yawaragiApplied = preBuzz >= 2 && includesOmizu;
    izakayaPairApplied = parsed.isIzakayaPair;
    otsumamiApplied = parsed.foods.length > 0 && preBuzz >= 2;
    gochisousamaApplied = parsed.hasGochisousama && hasFood;
    closingCallApplied =
      (parsed.intent === 'bill' || parsed.intent === 'farewell') &&
      (bar.beat === 'last_call' || bar.turnsLeft <= 1);
    sharedToastApplied = parsed.isSharedToast;
    run.buzz = clamp(run.buzz + buzzDelta, 0, MAX_BUZZ);

    // 3. Yopparai check: if already at Buzz 5 and NOT ordering water or soaking food
    if (preBuzz >= MAX_BUZZ && !includesOmizu && parsed.foods.length === 0) {
      yopparaiPenalty = true;
    }

    // 4. Guard & Setup mechanics
    const guardBefore = bar.guard;
    const isFormalOrPolite = parsed.register === 'formal' || parsed.register === 'polite';
    if (isFormalOrPolite) {
      let breakPower = parsed.register === 'formal' ? 2 : 1;
      if (
        parsed.register === 'formal' &&
        (parsed.usedParticle || parsed.usedStrictCounter || stripTiles.includes('gozaimasu'))
      ) {
        breakPower = 2;
      } else if (parsed.quality === 'broken' && level.strictGrammar) {
        breakPower = 0;
      }
      if (breakPower > 0) {
        const before = bar.guard;
        bar.guard = Math.max(0, bar.guard - breakPower);
        guardBroken += before - bar.guard;
        bar.setup = Math.min(2, bar.setup + (parsed.register === 'formal' ? 2 : 1));
      }
    }

    if (yawaragiApplied && bar.guard > 0) {
      const b = bar.guard;
      bar.guard = Math.max(0, bar.guard - 1);
      guardBroken += b - bar.guard;
      bar.setup = Math.min(2, bar.setup + 1);
    }
    if (sharedToastApplied && bar.guard > 0) {
      const b = bar.guard;
      bar.guard = Math.max(0, bar.guard - 1);
      guardBroken += b - bar.guard;
    }
    if (izakayaPairApplied && bar.spec.venue === 'izakaya' && bar.guard > 0) {
      const b = bar.guard;
      bar.guard = Math.max(0, bar.guard - 1);
      guardBroken += b - bar.guard;
      bar.setup = Math.min(2, bar.setup + 1);
    }
    if (bar.spec.id === 'hana' && parsed.foods.length > 0 && bar.guard > 0) {
      const b = bar.guard;
      bar.guard = Math.max(0, bar.guard - 1);
      guardBroken += b - bar.guard;
      bar.setup = Math.min(2, bar.setup + 1);
    }

    // Master strict grammar check on bare 1-word broken orders
    if (
      level.strictGrammar &&
      parsed.quality === 'broken' &&
      (parsed.intent === 'order' || parsed.intent === 'food_order')
    ) {
      bar.guard = Math.min(bar.spec.startGuard, bar.guard + 1);
    }

    // 5. Regional / Guard blocks on slang & casual lines
    const isComedyOrSlang =
      parsed.register === 'slang' ||
      parsed.intent === 'banter' ||
      (parsed.intent === 'taste' && parsed.quality === 'combo');
    const isWhiplashCloser =
      isComedyOrSlang ||
      (parsed.intent === 'farewell' &&
        parsed.quality === 'combo' &&
        (parsed.register === 'slang' || parsed.register === 'casual'));

    if (
      bar.spec.id === 'kenjiro' &&
      guardBefore > 0 &&
      (parsed.register === 'slang' || parsed.register === 'casual')
    ) {
      blockedByGuard = true;
      feedback = 'Too casual for Kyoto! Break Guard with formal Japanese first.';
      callout = 'GUARDED!';
    } else if (bar.spec.id === 'reiko' && guardBefore > 0 && parsed.regions.includes('kansai')) {
      blockedByGuard = true;
      feedback = 'Wrong city! Warm Tokyo up politely before Kansai slang.';
      callout = 'WRONG CITY!';
    } else if (bar.spec.id === 'tetsu' && bar.stance === 'stiff' && parsed.register === 'slang') {
      blockedByGuard = true;
      feedback = "He's stone-faced! Break Guard with polite Japanese!";
      callout = 'STONE-FACED!';
    } else if (bar.spec.id === 'tetsu' && guardBefore > 0 && parsed.register === 'slang') {
      blockedByGuard = true;
      feedback = 'Break his Guard with formal Japanese or counters first!';
      callout = 'GUARDED!';
    } else if (level.strictGrammar && guardBefore >= 2 && isComedyOrSlang) {
      blockedByGuard = true;
      feedback = 'Guard is too high! Use polite Japanese to crack it first.';
      callout = 'GUARDED!';
    }

    // 6. Compute Laugh
    if (!blockedByGuard) {
      let base = 14;
      if (parsed.intent === 'order' || parsed.intent === 'water' || parsed.intent === 'ask') {
        if (parsed.quality === 'formal') base = 16;
        else if (parsed.quality === 'clean') base = 14;
        else if (parsed.quality === 'combo') base = 24;
        else base = level.strictGrammar ? 4 : 10;
      } else if (parsed.intent === 'food_order') {
        if (parsed.quality === 'formal') base = 20;
        else if (parsed.quality === 'clean') base = 16;
        else if (parsed.quality === 'combo') base = 26;
        else base = level.strictGrammar ? 4 : 10;
      } else if (parsed.intent === 'bill') {
        if (parsed.quality === 'formal') base = 18;
        else if (parsed.quality === 'combo') base = 26;
        else if (parsed.quality === 'clean') base = 16;
        else base = level.strictGrammar ? 4 : 10;
      } else if (parsed.intent === 'combo_order' || parsed.intent === 'encore') {
        base = parsed.quality === 'formal' ? 24 : 26;
      } else if (parsed.intent === 'thanks') {
        if (parsed.register === 'slang') base = parsed.quality === 'combo' ? 40 : 30;
        else base = parsed.quality === 'formal' ? 16 : 14;
      } else if (parsed.intent === 'farewell') {
        if (parsed.quality === 'combo') base = 34;
        else if (parsed.quality === 'formal') base = 24;
        else base = 20;
      } else if (parsed.intent === 'taste') {
        if (parsed.quality === 'combo') base = parsed.register === 'slang' ? 38 : 28;
        else base = parsed.register === 'polite' ? 14 : 22;
      } else if (parsed.intent === 'banter') {
        base = parsed.quality === 'combo' ? 38 : 28;
      } else if (parsed.intent === 'toast') {
        base = parsed.isSharedToast ? 32 : parsed.register === 'slang' ? 32 : 20;
      }

      let bonusFlat = 0;
      if (parsed.usedStrictCounter && (parsed.drinks.length > 0 || parsed.intent === 'encore')) {
        bonusFlat += 6;
        scoreGain += 100;
      }
      if (yawaragiApplied) {
        bonusFlat += 22;
        scoreGain += 200;
      }
      if (sharedToastApplied) {
        bonusFlat += 22;
        scoreGain += 150;
      }
      if (izakayaPairApplied) {
        bonusFlat += 20;
        scoreGain += 150;
      }
      if (otsumamiApplied) {
        bonusFlat += 12;
        scoreGain += 100;
      }
      if (gochisousamaApplied) {
        bonusFlat += 18;
        scoreGain += 150;
      }
      if (closingCallApplied) {
        bonusFlat += 10;
        scoreGain += 150;
      }
      if (bar.spec.id === 'goro' && parsed.foods.includes('yakitori')) {
        bonusFlat += 6;
      }

      let mult = 1.0;

      // Whiplash: Furi (Setup) -> Ochi (Slang / Comedy closer) when Guard is 0!
      if (guardBefore === 0 && bar.setup > 0 && isWhiplashCloser) {
        whiplashMult = bar.setup >= 2 ? 2.4 : 2.0;
        mult *= whiplashMult;
        bar.setup = 0;
      }

      // Horoyoi sweet spot (Buzz 2-3)
      if (run.buzz === 2 || run.buzz === 3) {
        horoyoiApplied = true;
        mult *= 1.35;
      }

      // Beat match
      if (beatMatches(bar, parsed)) {
        mult *= 1.25;
      }

      // Shinjuku Oyaji Goro yakitori & pairing affinity + closing multiplier
      if (bar.spec.id === 'goro') {
        if (parsed.foods.length > 0 || parsed.isIzakayaPair) {
          mult *= 1.35;
        }
        if (closingCallApplied) {
          mult *= 1.4;
        }
      }

      // Yokohama Okami Hana full-course warm send-off multiplier
      if (
        bar.spec.id === 'hana' &&
        (parsed.intent === 'bill' || parsed.intent === 'farewell') &&
        hasFood
      ) {
        warmSendOffApplied = true;
        mult *= 1.5;
      }

      // Early farewell before eating/drinking
      if (parsed.intent === 'farewell' && bar.drinks.length === 0) {
        mult *= 0.35;
        feedback = 'Order a drink or snack before saying good night!';
      }

      // Osaka call-and-response bonanza
      if (bar.spec.id === 'kenta' && bar.beat === 'banter' && parsed.intent === 'banter') {
        osakaBonanza = true;
        mult *= stripTiles.includes('denna') ? 2.2 : 1.75;
      }

      // Region affinity
      if (
        parsed.regions.includes(bar.spec.region) &&
        bar.spec.region !== 'standard' &&
        isComedyOrSlang
      ) {
        mult *= 1.25;
      }

      // Fukuoka Manzai alternating intent streak
      if (bar.spec.id === 'daiki') {
        if (
          bar.lastIntent !== null &&
          bar.lastIntent !== 'invalid' &&
          parsed.intent !== bar.lastIntent
        ) {
          bar.intentStreak = Math.min(3, bar.intentStreak + 1);
        } else {
          bar.intentStreak = 0;
        }
        mult *= 1 + bar.intentStreak * 0.3;
      }

      // High Guard dampens non-blocked slang (e.g. Tourist / Regular Guard >= 2)
      if (guardBefore >= 2 && isComedyOrSlang) {
        mult *= 0.4;
      }

      // Tasting before anything served
      if (parsed.intent === 'taste' && bar.drinks.length === 0) {
        mult *= 0.25;
        feedback = 'Order a drink or snack before tasting it!';
      }

      // Stale-joke memory (Netagire) on slang / comedy closers
      const jokeKeys = stripTiles.filter(
        (id) =>
          WORDS[id].register === 'slang' ||
          id === 'umai' ||
          id === 'kanpai' ||
          id === 'ookini' ||
          id === 'bochi_bochi' ||
          id === 'denna' ||
          id === 'yoka' ||
          id === 'mata_ne',
      );
      if (jokeKeys.length > 0 && jokeKeys.every((k) => bar.usedJokes.includes(k))) {
        stale = true;
        mult *= level.staleMult;
      }
      for (const k of jokeKeys) {
        if (!bar.usedJokes.includes(k)) bar.usedJokes.push(k);
      }

      // Yopparai drunk penalty
      if (yopparaiPenalty) {
        mult *= level.strictGrammar ? 0 : 0.4;
      }

      laughGain = Math.round((base + bonusFlat) * mult);
      scoreGain += laughGain * 10;

      // Mood & Callout selection
      if (stale) {
        bar.mood = 'confused';
        callout = level.staleMult === 0 ? 'STALE JOKE! 0' : 'STALE JOKE!';
        feedback = 'Heard that joke here already! Try fresh words.';
      } else if (yopparaiPenalty) {
        bar.mood = 'confused';
        callout = 'TOO DRUNK!';
        feedback = 'Too drunk! Order O-MIZU (water) or food to sober up!';
      } else if (osakaBonanza) {
        bar.mood = 'laugh';
        callout = 'OSAKA BONANZA!';
        feedback = 'Aha! "Bochi bochi denna!" Classic Osaka comedy!';
      } else if (warmSendOffApplied) {
        bar.mood = 'laugh';
        callout = 'WARM SEND-OFF!';
        feedback = 'Okami Hana beams at your full-course izakaya farewell!';
      } else if (whiplashMult > 1) {
        bar.mood = 'laugh';
        callout = `WHIPLASH x${String(whiplashMult)}!`;
        feedback = 'Perfect polite setup into punchy local slang!';
      } else if (izakayaPairApplied) {
        bar.mood = 'laugh';
        callout = 'IZAKAYA PAIR!';
        feedback = 'Cold drink and hot izakaya food—classic pairing!';
      } else if (gochisousamaApplied) {
        bar.mood = 'laugh';
        callout = 'GOCHISOUSAMA!';
        feedback = 'Heartfelt gratitude for the meal melts the host!';
      } else if (yawaragiApplied) {
        bar.mood = 'smirk';
        callout = 'YAWARAGI-MIZU!';
        feedback = 'Chaser water! Host respects your izakaya manners.';
      } else if (sharedToastApplied) {
        bar.mood = 'smirk';
        callout = 'SHARED ROUND!';
        feedback = 'Two glasses raised together—instant warmth!';
      } else if (closingCallApplied) {
        if (parsed.intent === 'farewell') {
          bar.mood = 'laugh';
          callout = 'GOOD NIGHT!';
          feedback = 'Warm good-night send-off to wrap the evening!';
        } else {
          bar.mood = 'smirk';
          callout = 'CHECK PLEASE!';
          feedback = 'Clean closing check request—ready to wrap up!';
        }
      } else if (otsumamiApplied) {
        bar.mood = 'smirk';
        callout = 'OTSUMAMI!';
        feedback = 'Snack time (-1 buzz)! Soaks up alcohol nicely.';
      } else if (guardBroken > 0) {
        bar.mood = bar.guard === 0 ? 'smirk' : 'guarded';
        callout = bar.guard === 0 ? 'GUARD BROKEN!' : `GUARD -${String(guardBroken)}!`;
        if (bar.guard === 0) {
          feedback = 'Guard shattered! Setup primed—drop your slang punchline!';
        }
      } else if (laughGain >= 30) {
        bar.mood = 'laugh';
        callout = horoyoiApplied ? 'HOROYOI HIT!' : 'NICE LINE!';
      } else if (laughGain >= 14) {
        bar.mood = 'smirk';
        callout = horoyoiApplied ? 'HOROYOI!' : '';
      } else {
        bar.mood = 'guarded';
      }

      bar.lastIntent = parsed.intent;
    } else {
      bar.mood = 'stern';
      bar.intentStreak = 0;
      bar.lastIntent = parsed.intent;
    }
  }

  bar.laugh = clamp(bar.laugh + laughGain, 0, bar.goal * 2);
  run.score = clamp(run.score + scoreGain, 0, MAX_SCORE);

  const barCleared = bar.laugh >= bar.goal;
  const barFailed = !barCleared && bar.turnsLeft <= 0;

  let clearBonus = 0;
  let runOver = false;

  if (barCleared) {
    bar.mood = 'laugh';
    run.barsCleared += 1;
    run.streak += 1;
    if (run.streak > run.bestStreak) run.bestStreak = run.streak;
    clearBonus = 500 + bar.turnsLeft * 250 + run.streak * 200;
    run.score = clamp(run.score + clearBonus, 0, MAX_SCORE);
    if (run.barIndex === BARTENDERS.length - 1) {
      const heartBonus = run.hearts * 250;
      clearBonus += heartBonus;
      run.score = clamp(run.score + heartBonus, 0, MAX_SCORE);
      run.finished = true;
      runOver = true;
    }
  } else if (barFailed) {
    bar.mood = 'stern';
    run.streak = 0;
    run.hearts = Math.max(0, run.hearts - 1);
    if (run.hearts <= 0 || run.barIndex === BARTENDERS.length - 1) {
      run.finished = true;
      runOver = true;
    }
  } else {
    // Advance prompt/stance & deal next turn's tray
    bar.promptIndex = nextPromptIndex(bar);
    const prompt = currentPrompt(bar);
    bar.beat = prompt.beat;
    bar.stance = prompt.stance;
    bar.tray = dealTray(bar, run.buzz, [], rng, bar.tray);
    if (run.buzz >= MAX_BUZZ) {
      bar.wobblyIndices = pickWobblyIndices(bar.tray.length, rng);
      const [a, b] = bar.wobblyIndices;
      if (a !== undefined && b !== undefined) {
        const ta = bar.tray[a];
        const tb = bar.tray[b];
        if (ta !== undefined && tb !== undefined) {
          bar.tray[a] = tb;
          bar.tray[b] = ta;
        }
      }
    } else {
      bar.wobblyIndices = [];
    }
  }

  return {
    parsed,
    laughGain,
    scoreGain,
    guardBroken,
    whiplashMult,
    horoyoiApplied,
    yawaragiApplied,
    izakayaPairApplied,
    otsumamiApplied,
    gochisousamaApplied,
    closingCallApplied,
    sharedToastApplied,
    osakaBonanza,
    yopparaiPenalty,
    stale,
    blockedByGuard,
    foreignerPassUsed,
    newlyDiscovered,
    feedback,
    callout,
    barCleared,
    barFailed,
    runOver,
    clearBonus,
  };
}

export function advanceBar(run: RunState, rng: () => number): boolean {
  if (run.finished || run.barIndex >= BARTENDERS.length - 1) {
    run.finished = true;
    return false;
  }
  run.barIndex += 1;
  run.buzz = Math.max(0, run.buzz - run.level.coolBetweenBars);
  const nextSpec = BARTENDERS[run.barIndex];
  if (nextSpec === undefined) {
    run.finished = true;
    return false;
  }
  run.bar = makeBarState(nextSpec, run.level, run.buzz, rng);
  return true;
}

export function rankFor(score: number, barsCleared: number, discoveredCount: number): string {
  if (barsCleared >= 7 && score >= 16_000) return 'KANSAI COMEDY LEGEND';
  if (barsCleared >= 7) return 'NEIGHBORHOOD REGULAR';
  if (barsCleared >= 4 || discoveredCount >= 28) return 'TIPSILY FLUENT';
  if (barsCleared >= 2 || discoveredCount >= 16) return 'PHRASEBOOK ROOKIE';
  return 'SILENT TOURIST';
}
