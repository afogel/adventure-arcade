// signsekai: branching 8-night narrative beats, rival dilemmas, mid-night plot twists & epilogues.
// Kept free of DOM / i18n imports so Node tests run standalone; UI translates keys via t(...).

export type StoryChoiceId =
  'bribe_kenji' | 'warn_daruma' | 'showa_deal' | 'stay_indie' | 'daruma_pact' | 'solo_king';

export type TwistId =
  | 'tour_bus'
  | 'downpour'
  | 'kenji_flips'
  | 'blackout'
  | 'secret_critic'
  | 'showa_backstab'
  | 'locals_rally'
  | 'neon_overdrive'
  | 'daruma_ally'
  | 'cartel_blitz'
  | 'live_tv';

export type SpeakerId = 'daruma' | 'showa' | 'kenji' | 'critic' | 'local' | 'ariel';

export interface SpeakerDef {
  id: SpeakerId;
  name: string;
  sheet: 'cast' | 'signs';
  col: number;
  accent: string;
}

export interface DilemmaOption {
  id: StoryChoiceId;
  label: string;
  effect: string;
  tone: 'gold' | 'cyan' | 'pink' | 'green';
}

export interface LedgerStoryBeat {
  speaker: SpeakerId;
  line: string;
  dilemma?: {
    a: DilemmaOption;
    b: DilemmaOption;
    defaultId: StoryChoiceId;
  };
}

export interface TwistDef {
  id: TwistId;
  banner: string;
  pill: string;
  ticker: string;
  tone: 'gold' | 'cyan' | 'green' | 'pink';
  jolt: number;
}

export const SPEAKERS: Readonly<Record<SpeakerId, SpeakerDef>> = {
  daruma: { id: 'daruma', name: 'BOSS DARUMA', sheet: 'signs', col: 6, accent: '#ff8a5b' },
  showa: { id: 'showa', name: 'MADAM SHOWA', sheet: 'signs', col: 7, accent: '#58e3ff' },
  kenji: { id: 'kenji', name: 'TOUT KENJI', sheet: 'cast', col: 5, accent: '#ffd257' },
  critic: { id: 'critic', name: 'CRITIC KURODA', sheet: 'cast', col: 4, accent: '#ff6fae' },
  local: { id: 'local', name: 'ELDER TANAKA', sheet: 'cast', col: 3, accent: '#8fd14f' },
  ariel: { id: 'ariel', name: 'ARIEL & ARIELLE', sheet: 'cast', col: 0, accent: '#ffd257' },
};

export const TWISTS: Readonly<Record<TwistId, TwistDef>> = {
  tour_bus: {
    id: 'tour_bus',
    banner: 'TOUR BUS DROP!',
    pill: 'BUS RUSH +30%',
    ticker: 'PLOT TWIST! KYOTO TOUR BUS BROKE DOWN HERE!',
    tone: 'gold',
    jolt: 5,
  },
  downpour: {
    id: 'downpour',
    banner: 'SUDDEN SQUALL!',
    pill: 'RAIN +35% TIP',
    ticker: 'SUDDEN DOWNPOUR! HOT PLATES EARN +35% TIPS!',
    tone: 'cyan',
    jolt: 4,
  },
  kenji_flips: {
    id: 'kenji_flips',
    banner: 'KENJI FLIPS!',
    pill: 'DOUBLE AGENT!',
    ticker: 'TWIST! KENJI FLIPPED DARUMA GUESTS TO YOU!',
    tone: 'cyan',
    jolt: 6,
  },
  blackout: {
    id: 'blackout',
    banner: 'ALLEY BLACKOUT!',
    pill: 'BLACKOUT +25',
    ticker: 'POWER BLINK! DARUMA DARK—YOUR NEON SHINES!',
    tone: 'gold',
    jolt: 6,
  },
  secret_critic: {
    id: 'secret_critic',
    banner: 'SECRET CRITIC!',
    pill: 'VIP CRITIC!',
    ticker: 'TWIST! UNDERCOVER CRITIC IS IN YOUR QUEUE!',
    tone: 'pink',
    jolt: 5,
  },
  showa_backstab: {
    id: 'showa_backstab',
    banner: 'SHOWA BACKSTAB!',
    pill: 'SHOO TO WIN!',
    ticker: 'BETRAYAL! SHOWA HIJACKED YOUR PROMO STREAM!',
    tone: 'pink',
    jolt: 7,
  },
  locals_rally: {
    id: 'locals_rally',
    banner: 'LOCALS RALLY!',
    pill: 'INDIE +30% TIP',
    ticker: 'TWIST! OSAKA LOCALS RALLY BEHIND YOUR STALL!',
    tone: 'green',
    jolt: 5,
  },
  neon_overdrive: {
    id: 'neon_overdrive',
    banner: 'NEON OVERDRIVE!',
    pill: 'SURGE +SPEED!',
    ticker: 'STORM SURGE! LV2 SIGNS OVERCHARGE THE ALLEY!',
    tone: 'cyan',
    jolt: 6,
  },
  daruma_ally: {
    id: 'daruma_ally',
    banner: 'DARUMA ASSISTS!',
    pill: 'ALLY OVERFLOW',
    ticker: 'ALLY TWIST! BOSS DARUMA SENDS YOU HIS LINE!',
    tone: 'green',
    jolt: 6,
  },
  cartel_blitz: {
    id: 'cartel_blitz',
    banner: 'CARTEL BLITZ!',
    pill: 'CRUSH +¥900!',
    ticker: 'TWIST! BOTH RIVALS TEAM UP—COUNTER FOR +¥900!',
    tone: 'pink',
    jolt: 7,
  },
  live_tv: {
    id: 'live_tv',
    banner: 'LIVE TV RUSH!',
    pill: 'TV +25% TIPS!',
    ticker: 'FINALE TWIST! OSAKA TV CAMERAS LOCK ON YOU!',
    tone: 'gold',
    jolt: 7,
  },
};

export function twistForNight(night: number, choices: readonly StoryChoiceId[]): TwistId {
  switch (night) {
    case 1:
      return 'tour_bus';
    case 2:
      return 'downpour';
    case 3:
      return choices.includes('bribe_kenji') ? 'kenji_flips' : 'blackout';
    case 4:
      return 'secret_critic';
    case 5:
      return choices.includes('showa_deal') ? 'showa_backstab' : 'locals_rally';
    case 6:
      return 'neon_overdrive';
    case 7:
      return choices.includes('daruma_pact') ? 'daruma_ally' : 'cartel_blitz';
    default:
      return 'live_tv';
  }
}

export function ledgerBeatAfter(night: number, choices: readonly StoryChoiceId[]): LedgerStoryBeat {
  switch (night) {
    case 1:
      return {
        speaker: 'daruma',
        line: 'Cute takoyaki stand, kids! Tomorrow Daruma Katsu rolls open next door!',
      };
    case 2:
      return {
        speaker: 'kenji',
        line: 'Boss stiffed my pay! Slip me a cut to flip his line tomorrow, or play clean?',
        dilemma: {
          a: {
            id: 'bribe_kenji',
            label: 'FLIP KENJI',
            effect: 'Sabotage N3 · Daruma rage N4',
            tone: 'pink',
          },
          b: {
            id: 'warn_daruma',
            label: 'WARN DARUMA',
            effect: '+10 Hype · Earns Boss respect',
            tone: 'green',
          },
          defaultId: 'warn_daruma',
        },
      };
    case 3:
      return {
        speaker: 'showa',
        line: choices.includes('bribe_kenji')
          ? "Daruma's furious you bribed his tout! Meanwhile, Showa Yakiniku buys the right corner!"
          : 'Touchingly honorable! Now watch Showa Yakiniku bring Dotonbori cash to the right corner!',
      };
    case 4:
      return {
        speaker: 'showa',
        line: 'Take my ¥900 Influencer Blast for Night 5—just sign this tiny promo clause!',
        dilemma: {
          a: {
            id: 'showa_deal',
            label: 'TAKE ¥900',
            effect: '+¥900 now · Watch for fine print',
            tone: 'gold',
          },
          b: {
            id: 'stay_indie',
            label: 'STAY INDIE',
            effect: '+10 Hype · Locals back you N5',
            tone: 'cyan',
          },
          defaultId: 'stay_indie',
        },
      };
    case 5:
      return {
        speaker: 'local',
        line: 'Showa just served Daruma a hostile buyout notice! Night 6 neon war starts now!',
      };
    case 6:
      return {
        speaker: 'daruma',
        line: choices.includes('warn_daruma')
          ? 'You played straight on N2. Showa wants us both gone—form a Shinsekai Pact for N7?'
          : "I still remember Kenji, kids—but Showa's bulldozing us both! Truce for N7?",
        dilemma: {
          a: {
            id: 'daruma_pact',
            label: 'SHINSEKAI PACT',
            effect: 'Daruma ally N7 · Showa Mega Blitz',
            tone: 'green',
          },
          b: {
            id: 'solo_king',
            label: 'FIGHT BOTH!',
            effect: '+30 Fever & tips · Cartel Blitz N7',
            tone: 'pink',
          },
          defaultId: 'daruma_pact',
        },
      };
    default:
      return {
        speaker: 'critic',
        line: 'TV crews arrive under Tsutenkaku tomorrow! One final festival night for the crown!',
      };
  }
}

export function epilogueFor(choices: readonly StoryChoiceId[], won: boolean): string {
  if (!won) {
    return choices.includes('showa_deal')
      ? 'EPILOGUE: SHOWA BOUGHT YOUR LEASE—REMATCH?'
      : 'EPILOGUE: DARUMA KEEPS THE CORNER—TRY AGAIN!';
  }
  if (choices.includes('solo_king')) {
    return 'EPILOGUE: LONE DRAGONS—OUT-SHOUTED BOTH RIVALS!';
  }
  if (choices.includes('daruma_pact') && choices.includes('stay_indie')) {
    return 'EPILOGUE: SHINSEKAI FOLK HEROES & DARUMA ALLIES!';
  }
  if (choices.includes('bribe_kenji') && choices.includes('showa_deal')) {
    return 'EPILOGUE: DOTONBORI HUSTLERS—OUTSCHEMED SHOWA!';
  }
  if (choices.includes('daruma_pact')) {
    return 'EPILOGUE: KANSAI PACT—TOPPED SHOWA CORP!';
  }
  return 'EPILOGUE: NEW NEON LEGENDS OF TSUTENKAKU!';
}
