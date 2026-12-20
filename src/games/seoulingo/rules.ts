// seoulingo: Jim Gee / ZPD Korean language-learning adventure across 7 Seoul itinerary stops
// (21 handcrafted crew missions). Structured 3x4 clause banks, Batchim (받침) particle harmony,
// Nunchi (눈치) register matching, per-word Hangul scaffolding fade (0->1->2->3 ★), zero-penalty
// Sejong decoding, ZPD self-repair, live grammar radar, and non-linear Seoul Metro route picking.
// Kept free of DOM / i18n imports so tests run directly in Node.

import { parsePhrase, type ParseResult } from './grammar';
import {
  decodeWord,
  isHydrationWord,
  STARTER_WORDS,
  WORD_LIST,
  WORDS,
  type ItemArt,
  type SpeechLevel,
  type WordId,
  type Zone,
} from './vocab';

export interface LevelSpec {
  id: number;
  n: string;
  m: number;
  startMastery: number;
  showSlots: boolean;
  slotsStopCap: number;
  repairsPerBeat: number;
  repairsPerStop: number;
  goalScale: number;
  hideEnAfterFirst: boolean;
  strictNunchi: boolean;
}

export const LEVELS: readonly [LevelSpec, LevelSpec, LevelSpec] = [
  {
    id: 0,
    n: 'GUIDED',
    m: 1,
    startMastery: 0,
    showSlots: true,
    slotsStopCap: 7,
    repairsPerBeat: 1,
    repairsPerStop: 3,
    goalScale: 0.8,
    hideEnAfterFirst: false,
    strictNunchi: false,
  },
  {
    id: 1,
    n: 'TRAVELER',
    m: 1.5,
    startMastery: 1,
    showSlots: true,
    slotsStopCap: 2,
    repairsPerBeat: 1,
    repairsPerStop: 1,
    goalScale: 1.0,
    hideEnAfterFirst: false,
    strictNunchi: false,
  },
  {
    id: 2,
    n: 'FLUENT',
    m: 2,
    startMastery: 2,
    showSlots: false,
    slotsStopCap: 0,
    repairsPerBeat: 0,
    repairsPerStop: 0,
    goalScale: 1.15,
    hideEnAfterFirst: true,
    strictNunchi: true,
  },
];

export type HostId = 'minho' | 'sunja' | 'jiwon' | 'dongwoo' | 'bong' | 'okhee' | 'yuna';

export type Nunchi = SpeechLevel;

export type CrewWho = 'ARIEL' | 'ARIELLE' | 'MOLLY' | 'TEB' | 'CREW';

export type VenueKind = 'bar' | 'pocha';

export type Mood = 'guarded' | 'confused' | 'smirk' | 'laugh' | 'stern';

export type GoalKind =
  'order' | 'pair' | 'hydrate' | 'taste' | 'banter' | 'toast' | 'ask' | 'encore' | 'bill_or_bye';

export interface BeatGoal {
  kind: GoalKind;
  targetItems?: readonly WordId[];
  minQty?: number;
  preferStrictCounter?: boolean;
  preferParticle?: boolean;
}

export interface ClauseBank {
  items: readonly [WordId, WordId, WordId, WordId];
  grammar: readonly [WordId, WordId, WordId, WordId];
  endings: readonly [WordId, WordId, WordId, WordId];
}

export interface BeatSpec {
  id: string;
  hostPrompt: {
    ko: string;
    roman: string;
    en: string;
  };
  crew: {
    who: CrewWho;
    emoji: string;
    wish: string;
  };
  nunchi: Nunchi;
  goal: BeatGoal;
  slotHints: readonly string[];
  bank: ClauseBank;
}

export interface MetroLine {
  code: string;
  color: string;
  tag: string;
}

export interface HostSpec {
  id: HostId;
  name: string;
  barName: string;
  city: string;
  zone: Zone;
  venue: VenueKind;
  baseGoal: number;
  metroLine: MetroLine;
  spotlight: CrewWho;
  lessonTitle: string;
  lessonTip: string;
  beats: readonly [BeatSpec, BeatSpec, BeatSpec];
}

export const HOSTS: readonly HostSpec[] = [
  {
    id: 'minho',
    name: 'MINHO',
    barName: 'Cheongdam Lounge',
    city: 'Gangnam',
    zone: 'gangnam',
    venue: 'bar',
    baseGoal: 90,
    metroLine: { code: 'SB', color: '#f5a200', tag: 'SOV' },
    spotlight: 'TEB',
    lessonTitle: 'SOV ORDER & WATER',
    lessonTip: 'Korean puts the verb LAST: [item] + [주세요]. Use 한글 to inspect any syllable!',
    beats: [
      {
        id: 'minho-1',
        hostPrompt: {
          ko: '어서 오세요! 첫 잔은 뭐로 드릴까요?',
          roman: 'Eoseo oseyo! Cheot janeun mworo deurilkkayo?',
          en: 'Welcome to Cheongdam! What is your first drink?',
        },
        crew: {
          who: 'TEB',
          emoji: '👑',
          wish: 'Passport Princess me up! Order beer or soju politely.',
        },
        nunchi: 'polite',
        goal: { kind: 'order', targetItems: ['maekju', 'soju'] },
        slotHints: ['[ITEM]', '[COUNT?]', '[PLEASE]'],
        bank: {
          items: ['maekju', 'soju', 'mul', 'mandu'],
          grammar: ['hana', 'dul', 'reul', 'eul'],
          endings: ['jeogiyo', 'juseyo', 'butakhaeyo', 'daebak'],
        },
      },
      {
        id: 'minho-2',
        hostPrompt: {
          ko: '장거리 비행 피곤하시죠? 물도 드릴까요?',
          roman: 'Janggeori bihaeng pigonhasijyo? Muldo deurilkkayo?',
          en: 'Long flight — need some cold water too?',
        },
        crew: {
          who: 'ARIEL',
          emoji: '💧',
          wish: 'Rehydrate! Order 물 (water) politely.',
        },
        nunchi: 'polite',
        goal: { kind: 'hydrate', targetItems: ['mul'] },
        slotHints: ['[물]', '[을/를?]', '[COUNT?]', '[주세요]'],
        bank: {
          items: ['mul', 'maekju', 'soju', 'sikhye'],
          grammar: ['eul', 'reul', 'hana', 'dul'],
          endings: ['jeogiyo', 'juseyo', 'gomawoyo', 'masisseoyo'],
        },
      },
      {
        id: 'minho-3',
        hostPrompt: {
          ko: '그나저나… 서울 어때요?',
          roman: 'Geunajeona... Seoul eottaeyo?',
          en: "By the way... how's Seoul after the flight?",
        },
        crew: {
          who: 'CREW',
          emoji: '✨',
          wish: 'Bring the hype! Shout 대박! or react!',
        },
        nunchi: 'vibe',
        goal: { kind: 'banter' },
        slotHints: ['[BOOSTER?]', '[DAEBAK! / JJANG!]'],
        bank: {
          items: ['maekju', 'soju', 'mul', 'mandu'],
          grammar: ['neomu', 'jinjja', 'ga', 'eun'],
          endings: ['daebak', 'jjang', 'heol', 'masisseoyo'],
        },
      },
    ],
  },
  {
    id: 'sunja',
    name: 'IMO SUNJA',
    barName: 'Ikseon Hanok Kitchen',
    city: 'Ikseon-dong',
    zone: 'jongno',
    venue: 'pocha',
    baseGoal: 105,
    metroLine: { code: 'L3', color: '#ef7c1c', tag: '하고' },
    spotlight: 'MOLLY',
    lessonTitle: 'COUNTERS & 하고 PAIRING',
    lessonTip:
      'Join drink 하고 food in one order! Say 둘 for two plates and 잘 먹었어요 when leaving.',
    beats: [
      {
        id: 'sunja-1',
        hostPrompt: {
          ko: '어머, 어서 와요! 막걸리랑 파전 어때요?',
          roman: 'Eomeo, eoseo wayo! Makgeollirang pajeon eottaeyo?',
          en: 'Welcome in! Makgeolli and crispy pajeon?',
        },
        crew: {
          who: 'MOLLY',
          emoji: '🥞',
          wish: 'Feed the Molly! Pair makgeolli 하고 pajeon.',
        },
        nunchi: 'polite',
        goal: { kind: 'pair', targetItems: ['makgeolli', 'pajeon'] },
        slotHints: ['[DRINK]', '[하고]', '[FOOD]', '[주세요]'],
        bank: {
          items: ['makgeolli', 'pajeon', 'mandu', 'maekju'],
          grammar: ['hago', 'eul', 'reul', 'hana'],
          endings: ['jeogiyo', 'juseyo', 'gomawoyo', 'masisseoyo'],
        },
      },
      {
        id: 'sunja-2',
        hostPrompt: {
          ko: '만두가 방금 쪄졌어요! 몇 개 드릴까요?',
          roman: 'Manduga banggeum jjyeojyeosseoyo! Myeot gae deurilkkayo?',
          en: 'Fresh mandu just steamed! How many plates?',
        },
        crew: {
          who: 'ARIEL',
          emoji: '🥟',
          wish: 'Order TWO plates of 만두 (둘)!',
        },
        nunchi: 'polite',
        goal: { kind: 'order', targetItems: ['mandu'], minQty: 2 },
        slotHints: ['[만두]', '[를]', '[둘]', '[주세요]'],
        bank: {
          items: ['mandu', 'pajeon', 'makgeolli', 'mul'],
          grammar: ['dul', 'hana', 'reul', 'eul'],
          endings: ['juseyo', 'butakhaeyo', 'jeogiyo', 'masisseoyo'],
        },
      },
      {
        id: 'sunja-3',
        hostPrompt: {
          ko: '맛있게 드셨어요? 조심히 들어가세요!',
          roman: 'Masitge deusyeosseoyo? Josimhi deureogaseyo!',
          en: 'Did you enjoy the meal? Safe walk back!',
        },
        crew: {
          who: 'ARIELLE',
          emoji: '💛',
          wish: 'Thank Sunja formally for the meal!',
        },
        nunchi: 'formal',
        goal: { kind: 'bill_or_bye' },
        slotHints: ['[잘 먹었어요]', '[감사합니다]'],
        bank: {
          items: ['mandu', 'pajeon', 'gyesan', 'makgeolli'],
          grammar: ['eul', 'reul', 'neomu', 'jinjja'],
          endings: ['jal_meogeosseoyo', 'gamsahamnida', 'gomawoyo', 'masisseoyo'],
        },
      },
    ],
  },
  {
    id: 'jiwon',
    name: 'MASTER JIWON',
    barName: 'Bar Gak',
    city: 'Seochon',
    zone: 'seochon',
    venue: 'bar',
    baseGoal: 120,
    metroLine: { code: 'L3', color: '#ef7c1c', tag: '받침' },
    spotlight: 'ARIELLE',
    lessonTitle: 'BATCHIM (받침) & FORMAL',
    lessonTip: 'Consonant end (받침) takes 을/은/이! Vowel end takes 를/는/가! Stay FORMAL here.',
    beats: [
      {
        id: 'jiwon-1',
        hostPrompt: {
          ko: '안녕하세요. 추천해 드릴까요?',
          roman: 'Annyeonghaseyo. Chucheonhae deurilkkayo?',
          en: 'Good evening at Bar Gak. Want a recommendation?',
        },
        crew: {
          who: 'ARIELLE',
          emoji: '🍸',
          wish: 'Ask for 추천 using the right 받침 particle!',
        },
        nunchi: 'formal',
        goal: { kind: 'ask', targetItems: ['chucheon'], preferParticle: true },
        slotHints: ['[추천]', '[을/은]', '[부탁해요/있어요?]'],
        bank: {
          items: ['chucheon', 'soju', 'mul', 'gyesan'],
          grammar: ['eul', 'reul', 'eun', 'neun'],
          endings: ['butakhaeyo', 'isseoyo', 'juseyo', 'gamsahamnida'],
        },
      },
      {
        id: 'jiwon-2',
        hostPrompt: {
          ko: '전통 소주를 준비했습니다. 몇 잔 드릴까요?',
          roman: 'Jeontong sojureul junbihaetseumnida. Myeot jan deurilkkayo?',
          en: 'Craft Korean soju is ready. How many glasses?',
        },
        crew: {
          who: 'CREW',
          emoji: '🥃',
          wish: 'Order 소주 + 를 + 한 잔/두 잔 + 부탁해요!',
        },
        nunchi: 'formal',
        goal: {
          kind: 'order',
          targetItems: ['soju'],
          preferParticle: true,
          preferStrictCounter: true,
        },
        slotHints: ['[소주]', '[를]', '[한 잔/두 잔]', '[부탁해요]'],
        bank: {
          items: ['soju', 'maekju', 'mul', 'chucheon'],
          grammar: ['reul', 'eul', 'han_jan', 'du_jan'],
          endings: ['butakhaeyo', 'juseyo', 'jeogiyo', 'daebak'],
        },
      },
      {
        id: 'jiwon-3',
        hostPrompt: {
          ko: '천천히 음미해 보세요. 맛이 어떠신가요?',
          roman: 'Cheoncheonhi eummihae boseyo. Masi eotteosingayo?',
          en: 'Savor it slowly. How is the craft pour?',
        },
        crew: {
          who: 'TEB',
          emoji: '✨',
          wish: 'Praise 소주 with vowel particle 는 or 가!',
        },
        nunchi: 'polite',
        goal: { kind: 'taste', preferParticle: true },
        slotHints: ['[소주]', '[는/가]', '[맛있어요]'],
        bank: {
          items: ['soju', 'mul', 'chucheon', 'maekju'],
          grammar: ['neun', 'eun', 'ga', 'i_subj'],
          endings: ['masisseoyo', 'gamsahamnida', 'neomu', 'daebak'],
        },
      },
    ],
  },
  {
    id: 'dongwoo',
    name: 'HYUNG DONGWOO',
    barName: 'Club Evans',
    city: 'Hongdae',
    zone: 'hongdae',
    venue: 'bar',
    baseGoal: 120,
    metroLine: { code: 'L2', color: '#3cb44a', tag: 'VIBE' },
    spotlight: 'TEB',
    lessonTitle: 'TOAST, VIBE & ENCORE',
    lessonTip:
      'Switch Nunchi cleanly! Cheers with 건배!, hype the upright bass, then order 하나 더!',
    beats: [
      {
        id: 'dongwoo-1',
        hostPrompt: {
          ko: '어반 잼 데이! 다들 잔 들어!',
          roman: 'Eoban jaem dei! Dadeul jan deureo!',
          en: 'Urban Jam night! Raise your glasses!',
        },
        crew: {
          who: 'TEB',
          emoji: '🎷',
          wish: 'Toast TWO beers together (두 잔 건배!)!',
        },
        nunchi: 'vibe',
        goal: { kind: 'toast', minQty: 2 },
        slotHints: ['[맥주?]', '[두 잔]', '[건배!]'],
        bank: {
          items: ['maekju', 'soju', 'chimaek', 'mul'],
          grammar: ['du_jan', 'han_jan', 'eul', 'reul'],
          endings: ['geonbae', 'jjan', 'juseyo', 'butakhaeyo'],
        },
      },
      {
        id: 'dongwoo-2',
        hostPrompt: {
          ko: '방금 베이스 솔로 어땠어?',
          roman: 'Banggeum beiseu sollo eottaesseo?',
          en: 'How was that upright bass solo?',
        },
        crew: {
          who: 'CREW',
          emoji: '🎵',
          wish: 'Drop Hongdae hype: 헐! 완전 짱!',
        },
        nunchi: 'vibe',
        goal: { kind: 'banter' },
        slotHints: ['[헐!]', '[완전]', '[짱!]'],
        bank: {
          items: ['chimaek', 'maekju', 'soju', 'mul'],
          grammar: ['wanjeon', 'jinjja', 'i_subj', 'ga'],
          endings: ['heol', 'jjang', 'daebak', 'masisseoyo'],
        },
      },
      {
        id: 'dongwoo-3',
        hostPrompt: {
          ko: '앵콜 세트 시작! 더 시킬 거 있어?',
          roman: 'Aengkol seteu sijak! Deo sikil geo isseo?',
          en: 'Encore set starting! Need one more or chimaek?',
        },
        crew: {
          who: 'MOLLY',
          emoji: '🍗',
          wish: 'Order 하나 더 (one more) OR 치맥을 주세요!',
        },
        nunchi: 'polite',
        goal: { kind: 'encore', targetItems: ['chimaek'] },
        slotHints: ['[치맥 + 을] or [하나 더]', '[주세요]'],
        bank: {
          items: ['chimaek', 'maekju', 'soju', 'mul'],
          grammar: ['hana_deo', 'eul', 'reul', 'hana'],
          endings: ['juseyo', 'butakhaeyo', 'geonbae', 'jjang'],
        },
      },
    ],
  },
  {
    id: 'bong',
    name: 'SAJANGNIM BONG',
    barName: 'Nogari Alley Pocha',
    city: 'Euljiro',
    zone: 'euljiro',
    venue: 'pocha',
    baseGoal: 110,
    metroLine: { code: 'L2', color: '#3cb44a', tag: 'POCHA' },
    spotlight: 'CREW',
    lessonTitle: 'HIPJIRO POCHA & NYE',
    lessonTip: 'Pair 소맥 + 노가리 with 하고, ask playfully for 서비스, and ring in 새해 복!!',
    beats: [
      {
        id: 'bong-1',
        hostPrompt: {
          ko: '을지로 왔으면 소맥에 노가리지!',
          roman: 'Euljiro wasseumyeon somaek-e nogariji!',
          en: 'NYE in Euljiro! Somaek and crispy nogari?',
        },
        crew: {
          who: 'CREW',
          emoji: '🍻',
          wish: 'Pair 소맥 하고 노가리 (or 맥주 하고 노가리)!',
        },
        nunchi: 'polite',
        goal: { kind: 'pair', targetItems: ['somaek', 'nogari'] },
        slotHints: ['[소맥]', '[하고]', '[노가리]', '[주세요]'],
        bank: {
          items: ['somaek', 'nogari', 'maekju', 'chimaek'],
          grammar: ['hago', 'eul', 'reul', 'jom'],
          endings: ['juseyo', 'jjan', 'geonbae', 'butakhaeyo'],
        },
      },
      {
        id: 'bong-2',
        hostPrompt: {
          ko: '카운트다운 곧 시작이야! 다들 한 번 짠!',
          roman: 'Kaunteudaun got sijagiya! Dadeul han beon jjan!',
          en: 'Countdown soon! Clink glasses or ask for service!',
        },
        crew: {
          who: 'TEB',
          emoji: '🎉',
          wish: 'Cheer 건배! 짠! OR playfully ask for 서비스!',
        },
        nunchi: 'vibe',
        goal: { kind: 'toast' },
        slotHints: ['[건배!] + [짠!]', 'or [서비스 + 있어요?]'],
        bank: {
          items: ['seobiseu', 'somaek', 'nogari', 'maekju'],
          grammar: ['reul', 'eul', 'du_jan', 'jom'],
          endings: ['geonbae', 'jjan', 'isseoyo', 'saehae_bok'],
        },
      },
      {
        id: 'bong-3',
        hostPrompt: {
          ko: '보신각 종 울린다! 계산하고 새해 인사하자!',
          roman: 'Bosingak jong ullinda! Gyesanhago saehae insahaja!',
          en: 'Bosingak bell time! Settle up or shout Happy New Year!',
        },
        crew: {
          who: 'CREW',
          emoji: '🔔',
          wish: 'Ask 계산 얼마예요? or shout 새해 복!',
        },
        nunchi: 'polite',
        goal: { kind: 'bill_or_bye' },
        slotHints: ['[계산] + [얼마예요?]', 'or [새해 복!]'],
        bank: {
          items: ['gyesan', 'seobiseu', 'somaek', 'nogari'],
          grammar: ['eun', 'eul', 'jom', 'neun'],
          endings: ['eolmayeyo', 'saehae_bok', 'juseyo', 'gamsahamnida'],
        },
      },
    ],
  },
  {
    id: 'okhee',
    name: 'AJUMMA OKHEE',
    barName: 'Supsok Jjimjilbang',
    city: 'Jongno',
    zone: 'jjimjilbang',
    venue: 'pocha',
    baseGoal: 120,
    metroLine: { code: 'L3', color: '#ef7c1c', tag: 'SPA' },
    spotlight: 'MOLLY',
    lessonTitle: 'SAUNA HYDRATION & JEONG',
    lessonTip:
      'Match 받침 carefully: 식혜 를 (vowel) vs 물 을 (consonant). Close with 안녕히 계세요!',
    beats: [
      {
        id: 'okhee-1',
        hostPrompt: {
          ko: '때밀고 나오셨어요? 수분 보충하세요!',
          roman: 'Ttaemilgo naosyeosseoyo? Subun bochunghaseyo!',
          en: 'Fresh from the scrub! Rehydrate with sikhye or water?',
        },
        crew: {
          who: 'MOLLY',
          emoji: '🧖‍♀️',
          wish: 'Scrub off the top layer of skin! Order 식혜 를 or 물 을.',
        },
        nunchi: 'polite',
        goal: { kind: 'hydrate', targetItems: ['sikhye', 'mul'], preferParticle: true },
        slotHints: ['[식혜/물]', '[를/을]', '[주세요]'],
        bank: {
          items: ['sikhye', 'mul', 'mandu', 'makgeolli'],
          grammar: ['reul', 'eul', 'hana', 'dul'],
          endings: ['juseyo', 'butakhaeyo', 'gomawoyo', 'daebak'],
        },
      },
      {
        id: 'okhee-2',
        hostPrompt: {
          ko: '참숯 가마 땀 빼고 출출하시죠? 만두 드실래요?',
          roman: 'Chamsut gama ttam ppaego chulchulhasijyo? Mandu deusillaeyo?',
          en: 'Hungry after the charcoal kiln? Warm dumplings?',
        },
        crew: {
          who: 'ARIEL',
          emoji: '🥟',
          wish: 'Order 만두 를 (vowel end) + 하나/둘 + 주세요!',
        },
        nunchi: 'polite',
        goal: { kind: 'order', targetItems: ['mandu'], preferParticle: true },
        slotHints: ['[만두]', '[를]', '[하나/둘]', '[주세요]'],
        bank: {
          items: ['mandu', 'sikhye', 'pajeon', 'mul'],
          grammar: ['reul', 'eul', 'hana', 'dul'],
          endings: ['juseyo', 'masisseoyo', 'gomawoyo', 'gamsahamnida'],
        },
      },
      {
        id: 'okhee-3',
        hostPrompt: {
          ko: '푹 쉬셨어요? 다음에도 또 오세요!',
          roman: 'Puk swisyeosseoyo? Daeumedo tto oseyo!',
          en: 'Feeling refreshed? Come visit us again!',
        },
        crew: {
          who: 'CREW',
          emoji: '🫶',
          wish: 'Say thank you BEFORE goodbye (감사합니다/잘 먹었어요 → 안녕히 계세요)!',
        },
        nunchi: 'formal',
        goal: { kind: 'bill_or_bye' },
        slotHints: ['[잘 먹었어요]', '[안녕히 계세요]'],
        bank: {
          items: ['sikhye', 'mandu', 'gyesan', 'mul'],
          grammar: ['neomu', 'jinjja', 'eul', 'reul'],
          endings: ['jal_meogeosseoyo', 'gamsahamnida', 'annyeonghi', 'gomawoyo'],
        },
      },
    ],
  },
  {
    id: 'yuna',
    name: 'DIRECTOR YUNA',
    barName: 'Seongsu Atelier Bar',
    city: 'Seongsu',
    zone: 'seongsu',
    venue: 'bar',
    baseGoal: 135,
    metroLine: { code: 'L2', color: '#3cb44a', tag: 'FINAL' },
    spotlight: 'ARIELLE',
    lessonTitle: 'FINAL NUNCHI SYNTHESIS',
    lessonTip: 'Switch from FORMAL → VIBE → FORMAL smoothly using pure Hangul and Batchim harmony!',
    beats: [
      {
        id: 'yuna-1',
        hostPrompt: {
          ko: '성수에 오신 걸 환영해요. 주문 도와드릴까요?',
          roman: 'Seongsue osin geol hwanyeonghaeyo. Jumun dowadeurilkkayo?',
          en: 'Welcome to Seongsu. Start formal and precise!',
        },
        crew: {
          who: 'ARIELLE',
          emoji: '🖤',
          wish: 'Formal order: 소주 + 를 + 두 잔 + 부탁해요!',
        },
        nunchi: 'formal',
        goal: {
          kind: 'order',
          targetItems: ['soju', 'maekju'],
          preferParticle: true,
          preferStrictCounter: true,
        },
        slotHints: ['[ITEM]', '[를/을]', '[한 잔/두 잔]', '[부탁해요]'],
        bank: {
          items: ['soju', 'maekju', 'somaek', 'mul'],
          grammar: ['reul', 'eul', 'han_jan', 'du_jan'],
          endings: ['butakhaeyo', 'jeogiyo', 'juseyo', 'jjonmat'],
        },
      },
      {
        id: 'yuna-2',
        hostPrompt: {
          ko: '오… 센스 있으시네요! 맛 솔직하게 말해봐요.',
          roman: 'O... senseu isseusineyo! Mat soljikhage malhaebwayo.',
          en: 'Ooh, great taste! Be real — how is the flavor?',
        },
        crew: {
          who: 'CREW',
          emoji: '🔥',
          wish: 'VIBE shift! Match 받침 + 미친 존맛!!',
        },
        nunchi: 'vibe',
        goal: { kind: 'taste', preferParticle: true },
        slotHints: ['[ITEM]', '[이/가]', '[미친]', '[존맛!]'],
        bank: {
          items: ['chimaek', 'soju', 'mandu', 'somaek'],
          grammar: ['i_subj', 'ga', 'michin', 'wanjeon'],
          endings: ['jjonmat', 'daebak', 'jjang', 'masisseoyo'],
        },
      },
      {
        id: 'yuna-3',
        hostPrompt: {
          ko: '오늘 서울의 마지막 밤이네요. 마무리 부탁드려요.',
          roman: 'Oneul Seoului majimak bamineyo. Mamuri butakdeuryeoyo.',
          en: 'Final night in Seoul! Close it cleanly and formally.',
        },
        crew: {
          who: 'CREW',
          emoji: '🌙',
          wish: 'Settle 계산을 부탁해요 OR say 감사합니다 안녕히 계세요!',
        },
        nunchi: 'formal',
        goal: { kind: 'bill_or_bye' },
        slotHints: ['[계산 + 을 + 부탁해요]', 'or [감사합니다 + 안녕히 계세요]'],
        bank: {
          items: ['gyesan', 'soju', 'mandu', 'sikhye'],
          grammar: ['eul', 'reul', 'eun', 'neun'],
          endings: ['butakhaeyo', 'gamsahamnida', 'annyeonghi', 'saehae_bok'],
        },
      },
    ],
  },
];

export interface ServedDrink {
  art: ItemArt;
  qty: number;
}

export interface TileScaffold {
  bigHangul: boolean;
  showRoman: boolean;
  showGloss: boolean;
  stars: number;
}

export interface BarState {
  spec: HostSpec;
  beatIndex: number;
  jeong: number;
  goal: number;
  turnsLeft: number;
  beatRepairsLeft: number;
  stopRepairsLeft: number;
  mood: Mood;
  drinks: ServedDrink[];
  tray: WordId[];
  peekedThisTurn: WordId[];
}

export interface RunState {
  level: LevelSpec;
  barIndex: number;
  visitedStops: number[];
  clearedStops: number[];
  missedStops: number[];
  score: number;
  hearts: number;
  streak: number;
  bestStreak: number;
  barsCleared: number;
  batchimHits: number;
  nunchiHits: number;
  repairsUsed: number;
  discovered: WordId[];
  mastery: Record<WordId, number>;
  bar: BarState;
  finished: boolean;
}

export interface TurnOutcome {
  parsed: ParseResult;
  jeongGain: number;
  scoreGain: number;
  goalMatched: boolean;
  nunchiMatched: boolean;
  batchimMatched: boolean;
  repairTriggered: boolean;
  readingBonusCount: number;
  newlyDiscovered: WordId[];
  leveledUp: WordId[];
  feedback: string;
  callout: string;
  barCleared: boolean;
  barFailed: boolean;
  runOver: boolean;
  clearBonus: number;
}

const MAX_SCORE = 200_000;
const START_HEARTS = 3;
const TURNS_PER_STOP = 4;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function flattenBank(beat: BeatSpec): WordId[] {
  return [...beat.bank.items, ...beat.bank.grammar, ...beat.bank.endings];
}

export function currentBeat(bar: BarState): BeatSpec {
  return bar.spec.beats[bar.beatIndex] ?? bar.spec.beats[0];
}

export function remainingStopIndices(run: Pick<RunState, 'visitedStops'>): number[] {
  const out: number[] = [];
  for (let i = 0; i < HOSTS.length; i++) {
    if (!run.visitedStops.includes(i)) out.push(i);
  }
  return out;
}

export function recommendedNextStop(run: Pick<RunState, 'visitedStops'>): number | null {
  const rem = remainingStopIndices(run);
  return rem[0] ?? null;
}

export function shouldShowSlots(run: RunState): boolean {
  return run.level.showSlots && run.visitedStops.length - 1 < run.level.slotsStopCap;
}

export function shouldShowLiveRadar(run: RunState): boolean {
  if (run.level.id === 0) return true;
  if (run.level.id === 1 && run.visitedStops.length <= 2) return true;
  return false;
}

export function masteredCount(run: Pick<RunState, 'mastery'>): number {
  let count = 0;
  for (const w of WORD_LIST) {
    if (run.mastery[w.id] >= 2) count += 1;
  }
  return count;
}

export function tileScaffold(run: Pick<RunState, 'mastery'>, id: WordId): TileScaffold {
  const m = run.mastery[id];
  if (m >= 3) return { bigHangul: true, showRoman: false, showGloss: false, stars: 3 };
  if (m === 2) return { bigHangul: true, showRoman: false, showGloss: true, stars: 2 };
  if (m === 1) return { bigHangul: true, showRoman: true, showGloss: true, stars: 1 };
  return { bigHangul: false, showRoman: true, showGloss: true, stars: 0 };
}

export function peekWord(run: RunState, id: WordId): string {
  if (!run.discovered.includes(id)) {
    run.discovered.push(id);
  }
  if (!run.bar.peekedThisTurn.includes(id)) {
    run.bar.peekedThisTurn.push(id);
  }
  return decodeWord(id);
}

function makeBarState(spec: HostSpec, level: LevelSpec): BarState {
  const firstBeat = spec.beats[0];
  return {
    spec,
    beatIndex: 0,
    jeong: 0,
    goal: Math.round(spec.baseGoal * level.goalScale),
    turnsLeft: TURNS_PER_STOP,
    beatRepairsLeft: level.repairsPerBeat,
    stopRepairsLeft: level.repairsPerStop,
    mood: 'guarded',
    drinks: [],
    tray: flattenBank(firstBeat),
    peekedThisTurn: [],
  };
}

export function createRun(levelIndex: number): RunState {
  const level = LEVELS[levelIndex] ?? LEVELS[0];
  const firstSpec = HOSTS[0];
  if (firstSpec === undefined) throw new Error('Missing hosts');
  const mastery = {} as Record<WordId, number>;
  for (const w of WORD_LIST) {
    mastery[w.id] = w.starter ? level.startMastery : 0;
  }
  return {
    level,
    barIndex: 0,
    visitedStops: [0],
    clearedStops: [],
    missedStops: [],
    score: 0,
    hearts: START_HEARTS,
    streak: 0,
    bestStreak: 0,
    barsCleared: 0,
    batchimHits: 0,
    nunchiHits: 0,
    repairsUsed: 0,
    discovered: [...STARTER_WORDS],
    mastery,
    bar: makeBarState(firstSpec, level),
    finished: false,
  };
}

function goalMatches(goal: BeatGoal, parsed: ParseResult): boolean {
  const items = [...parsed.drinks, ...parsed.foods];
  const hasTarget =
    goal.targetItems === undefined || goal.targetItems.some((id) => items.includes(id));

  switch (goal.kind) {
    case 'order':
      return (
        (parsed.intent === 'order' ||
          parsed.intent === 'food_order' ||
          parsed.intent === 'combo_order' ||
          parsed.intent === 'water' ||
          parsed.intent === 'encore') &&
        hasTarget &&
        (goal.minQty === undefined || parsed.quantity >= goal.minQty)
      );
    case 'hydrate':
      return (
        (parsed.intent === 'water' || parsed.drinks.some((d) => isHydrationWord(d))) && hasTarget
      );
    case 'pair':
      return parsed.isAnjuPair || parsed.intent === 'combo_order';
    case 'taste':
      return parsed.intent === 'taste' || parsed.intent === 'banter';
    case 'banter':
      return parsed.intent === 'banter' || parsed.intent === 'taste';
    case 'toast':
      return (
        (parsed.intent === 'toast' || parsed.intent === 'ask') &&
        (goal.minQty === undefined || parsed.quantity >= goal.minQty)
      );
    case 'ask':
      return (
        parsed.intent === 'ask' ||
        parsed.intent === 'order' ||
        parsed.intent === 'food_order' ||
        parsed.intent === 'water'
      );
    case 'encore':
      return parsed.intent === 'encore' || (hasTarget && parsed.foods.length > 0);
    case 'bill_or_bye':
      return parsed.intent === 'bill' || parsed.intent === 'farewell' || parsed.intent === 'thanks';
  }
}

function nunchiMatches(target: Nunchi, actual: SpeechLevel): boolean {
  if (target === actual) return true;
  if (target === 'polite' && actual === 'formal') return true;
  return false;
}

function lastAlcoholDrink(bar: BarState): ItemArt {
  for (let i = bar.drinks.length - 1; i >= 0; i--) {
    const d = bar.drinks[i];
    if (d !== undefined && d.art !== 'mul' && d.art !== 'sikhye') return d.art;
  }
  return 'maekju';
}

export function resolveTurn(run: RunState, stripTiles: readonly WordId[]): TurnOutcome {
  const bar = run.bar;
  const level = run.level;
  const beat = currentBeat(bar);
  const parsed = parsePhrase(stripTiles);

  const emptyOutcome = (feedback: string): TurnOutcome => ({
    parsed,
    jeongGain: 0,
    scoreGain: 0,
    goalMatched: false,
    nunchiMatched: false,
    batchimMatched: false,
    repairTriggered: false,
    readingBonusCount: 0,
    newlyDiscovered: [],
    leveledUp: [],
    feedback,
    callout: '',
    barCleared: false,
    barFailed: false,
    runOver: false,
    clearBonus: 0,
  });

  if (stripTiles.length === 0 || run.finished) {
    return emptyOutcome('Tap tiles in Korean order first!');
  }

  let jeongGain = 0;
  let scoreGain = 0;
  let goalMatched = false;
  let nunchiMatched = false;
  let batchimMatched = false;
  let readingBonusCount = 0;
  const newlyDiscovered: WordId[] = [];
  const leveledUp: WordId[] = [];
  let feedback: string;
  let callout: string;
  let advanceBeat: boolean;

  if (!parsed.valid) {
    // ZPD Self-Repair: free retry keeping your strip intact on Order Flip or Batchim slip!
    if (
      (parsed.isOrderFlip || parsed.isBatchimSlip) &&
      bar.beatRepairsLeft > 0 &&
      bar.stopRepairsLeft > 0
    ) {
      bar.beatRepairsLeft -= 1;
      bar.stopRepairsLeft -= 1;
      run.repairsUsed += 1;
      bar.mood = 'confused';
      callout = parsed.isBatchimSlip ? 'BATCHIM TIP!' : 'ORDER TIP!';
      feedback = parsed.lesson;
      return {
        parsed,
        jeongGain: 0,
        scoreGain: 0,
        goalMatched: false,
        nunchiMatched: false,
        batchimMatched: false,
        repairTriggered: true,
        readingBonusCount: 0,
        newlyDiscovered: [],
        leveledUp: [],
        feedback,
        callout,
        barCleared: false,
        barFailed: false,
        runOver: false,
        clearBonus: 0,
      };
    }

    bar.turnsLeft -= 1;
    bar.mood = 'confused';
    callout = parsed.isBatchimSlip
      ? 'BATCHIM SLIP!'
      : parsed.isOrderFlip
        ? 'ORDER FLIP!'
        : 'TRY AGAIN!';
    feedback = parsed.lesson;
    advanceBeat = bar.turnsLeft > 0 && bar.beatIndex < bar.spec.beats.length - 1;
  } else {
    bar.turnsLeft -= 1;
    advanceBeat = true;

    // 1. Discoveries
    for (const id of stripTiles) {
      if (!run.discovered.includes(id)) {
        run.discovered.push(id);
        newlyDiscovered.push(id);
        scoreGain += 120;
      }
    }

    // 2. Serve drinks / foods onto the counter
    const qty = Math.max(1, parsed.quantity);
    const served: ServedDrink[] = [];
    for (const dId of parsed.drinks) {
      const art = WORDS[dId].drink;
      if (art !== undefined) served.push({ art, qty });
    }
    for (const fId of parsed.foods) {
      const art = WORDS[fId].food;
      if (art !== undefined) served.push({ art, qty });
    }
    if (served.length === 0 && parsed.intent === 'encore') {
      served.push({ art: lastAlcoholDrink(bar), qty });
    }
    for (const item of served) bar.drinks.push(item);
    if (bar.drinks.length > 5) bar.drinks.splice(0, bar.drinks.length - 5);

    // 3. Evaluate Gee/ZPD learning dimensions
    goalMatched = goalMatches(beat.goal, parsed);
    nunchiMatched = nunchiMatches(beat.nunchi, parsed.speechLevel);
    batchimMatched = parsed.batchimState === 'matched';

    if (batchimMatched) run.batchimHits += 1;
    if (nunchiMatched) run.nunchiHits += 1;

    let baseJeong = goalMatched ? 28 : 14;
    if (nunchiMatched) baseJeong += 10;
    else if (level.strictNunchi) baseJeong = Math.max(4, baseJeong - 10);

    if (batchimMatched) baseJeong += 10;
    if (parsed.usedStrictCounter && beat.goal.preferStrictCounter === true) baseJeong += 8;
    if (parsed.isAnjuPair) baseJeong += 8;
    if (parsed.isSharedToast) baseJeong += 8;
    if (parsed.hasJalMeogeosseoyo) baseJeong += 8;
    if (parsed.hasNewYear) baseJeong += 8;

    // 4. Hangul Reading Fluency Bonus & Per-Word Mastery Fade (+1 if unpeeked)
    const canMaster = goalMatched || !level.strictNunchi;
    const seen = new Set<WordId>();
    for (const id of stripTiles) {
      if (seen.has(id)) continue;
      seen.add(id);
      const peeked = bar.peekedThisTurn.includes(id);
      const prev = run.mastery[id];
      if (!peeked && prev >= 2) {
        readingBonusCount += 1;
      }
      if (!peeked && canMaster && prev < 3) {
        run.mastery[id] = prev + 1;
        leveledUp.push(id);
      }
    }

    const readingBonus = readingBonusCount * 3;
    jeongGain = baseJeong + readingBonus;
    scoreGain += jeongGain * 15 + leveledUp.length * 80;

    if (goalMatched && nunchiMatched && batchimMatched) {
      bar.mood = 'laugh';
      callout = 'BATCHIM + NUNCHI!';
      feedback = 'Perfect Korean grammar, 받침 harmony, and Seoul Nunchi!';
    } else if (goalMatched && batchimMatched) {
      bar.mood = 'laugh';
      callout = 'BATCHIM HARMONY!';
      feedback = parsed.lesson;
    } else if (goalMatched && nunchiMatched) {
      bar.mood = 'laugh';
      callout = 'NUNCHI PERFECT!';
      feedback = parsed.lesson;
    } else if (goalMatched && !nunchiMatched) {
      bar.mood = 'smirk';
      callout = 'NUNCHI NOTE';
      feedback = `Good Korean! This room prefers ${beat.nunchi.toUpperCase()} tone next time.`;
    } else if (goalMatched) {
      bar.mood = 'smirk';
      callout = 'NICE!';
      feedback = parsed.lesson;
    } else {
      bar.mood = 'smirk';
      callout = 'OFF-MISSION';
      feedback = `Valid Korean! Next time try: ${beat.crew.wish}`;
    }
  }

  bar.peekedThisTurn = [];
  bar.jeong = clamp(bar.jeong + jeongGain, 0, bar.goal * 2);
  run.score = clamp(run.score + scoreGain, 0, MAX_SCORE);

  const finishedAllBeats = advanceBeat && bar.beatIndex >= bar.spec.beats.length - 1;
  const barCleared = bar.jeong >= bar.goal;
  const barFailed = !barCleared && (finishedAllBeats || bar.turnsLeft <= 0);

  let clearBonus = 0;
  let runOver = false;

  const isFinalStop = remainingStopIndices(run).length === 0;

  if (barCleared && (finishedAllBeats || bar.turnsLeft <= 0 || bar.jeong >= bar.goal)) {
    bar.mood = 'laugh';
    run.barsCleared += 1;
    if (!run.clearedStops.includes(run.barIndex)) run.clearedStops.push(run.barIndex);
    run.streak += 1;
    if (run.streak > run.bestStreak) run.bestStreak = run.streak;
    clearBonus = 500 + bar.turnsLeft * 200 + run.streak * 150;
    run.score = clamp(run.score + clearBonus, 0, MAX_SCORE);
    if (isFinalStop) {
      const heartBonus = run.hearts * 250;
      clearBonus += heartBonus;
      run.score = clamp(run.score + heartBonus, 0, MAX_SCORE);
      run.finished = true;
      runOver = true;
    }
  } else if (barFailed) {
    bar.mood = 'stern';
    if (!run.missedStops.includes(run.barIndex)) run.missedStops.push(run.barIndex);
    run.streak = 0;
    run.hearts = Math.max(0, run.hearts - 1);
    if (run.hearts <= 0 || isFinalStop) {
      run.finished = true;
      runOver = true;
    }
  } else if (advanceBeat) {
    bar.beatIndex += 1;
    bar.beatRepairsLeft = level.repairsPerBeat;
    bar.tray = flattenBank(currentBeat(bar));
  }

  return {
    parsed,
    jeongGain,
    scoreGain,
    goalMatched,
    nunchiMatched,
    batchimMatched,
    repairTriggered: false,
    readingBonusCount,
    newlyDiscovered,
    leveledUp,
    feedback,
    callout,
    barCleared,
    barFailed,
    runOver,
    clearBonus,
  };
}

export function selectNextStop(run: RunState, stopIndex?: number): boolean {
  if (run.finished) return false;
  const target = stopIndex ?? recommendedNextStop(run);
  if (target === null || target < 0 || target >= HOSTS.length) {
    run.finished = true;
    return false;
  }
  if (run.visitedStops.includes(target)) {
    const fallback = recommendedNextStop(run);
    if (fallback === null) {
      run.finished = true;
      return false;
    }
    return selectNextStop(run, fallback);
  }
  const nextSpec = HOSTS[target];
  if (nextSpec === undefined) {
    run.finished = true;
    return false;
  }
  run.barIndex = target;
  run.visitedStops.push(target);
  run.bar = makeBarState(nextSpec, run.level);
  return true;
}

export function advanceBar(run: RunState): boolean {
  return selectNextStop(run);
}

export function rankFor(barsCleared: number, mastered: number, discovered: number): string {
  if (barsCleared >= 7 && mastered >= 18) return 'SEOUL HANGUL MASTER';
  if (barsCleared >= 7) return 'NUNCHI PRO';
  if (barsCleared >= 4 || discovered >= 26) return 'SEJONG SCHOLAR';
  if (barsCleared >= 2 || discovered >= 16) return 'PHRASEBOOK EXPLORER';
  return 'JET-LAGGED TOURIST';
}
