/**
 * A game's words in the player's language (see src/i18n/lang.ts).
 *
 * Each game has an `i18n.ts` with its Japanese, Korean and Hebrew dictionaries:
 *
 *   export const t = gameTranslator({ ja: { AGAIN: 'もう一回' }, ko: { AGAIN: '다시' }, he: { AGAIN: 'שוב' } });
 *
 * and writes its copy in English through it: `t('AGAIN')`, `t('{n} left', { n })`.
 *
 * Making the translator also translates the page's markup:
 *   - `data-i18n` with a key: the element's content becomes the key's translation, which may
 *     hold markup (`<br>`, `<span class="y">`); write the English the same way in the dictionary.
 *   - `data-i18n` with no value: each piece of the element's own text is translated, leaving its
 *     child elements alone (`<button data-i18n>MILD <span>x1</span></button>`).
 *   - `data-i18n-attr="aria-label title"`: those attributes become the translation of their value.
 * The English stays in the HTML, so a missing translation shows the English.
 *
 * Hebrew is written right to left. An element translated this way gets `dir="rtl"`; text the game
 * sets itself takes its direction from its own first letter (engine/font.css); and text drawn on
 * a canvas is drawn right to left (below). The game's layout does not mirror.
 */
import { cookieLang, dirOf, matchLang, translator, type Dicts, type Lang } from '../../i18n/lang';

function detect(): Lang {
  try {
    const saved = cookieLang(document.cookie);
    if (saved !== null) return saved;
  } catch {
    /* cookies blocked: go by the browser */
  }
  const nav = navigator as { languages?: readonly string[]; language?: string };
  const langs =
    Array.isArray(nav.languages) && nav.languages.length > 0
      ? nav.languages
      : typeof nav.language === 'string'
        ? [nav.language]
        : [];
  return matchLang(langs);
}

/** The language the games speak on this device. */
export const LANG: Lang = detect();

export type Translate = ReturnType<typeof translator>;

/** Words every game uses; a game's own dictionary can still say them its way. */
const COMMON: Dicts = {
  ja: {
    'Turn the sound on': '音を出す',
    'Mute the sound': '音を消す',
    'Toggle sound': '音のオン・オフ',
    'PICK A LEVEL': 'レベルをえらぶ',
    AGAIN: 'もう一回',
    LEVELS: 'レベル',
    SCORE: 'スコア',
    BEST: 'ベスト',
    "TIME'S UP!": 'タイムアップ！',
    'GAME OVER': 'ゲームオーバー',
    'NEW BEST!': 'ベスト更新！',
    PLAY: 'プレイ',
    START: 'スタート',
    NEXT: 'つぎへ',
    SKIP: 'スキップ',
    'TAP TO START': 'タップでスタート',
    'TAP TO GO ON': 'タップで次へ',
    PAUSED: '一時停止',
    Pause: '一時停止',
    RESUME: 'つづける',
    LIBRARY: 'ライブラリー',
  },
  ko: {
    'Turn the sound on': '소리 켜기',
    'Mute the sound': '소리 끄기',
    'Toggle sound': '소리 켜기/끄기',
    'PICK A LEVEL': '레벨 선택',
    AGAIN: '다시 하기',
    LEVELS: '레벨',
    SCORE: '점수',
    BEST: '최고',
    "TIME'S UP!": '시간 끝!',
    'GAME OVER': '게임 오버',
    'NEW BEST!': '최고 기록!',
    PLAY: '플레이',
    START: '시작',
    NEXT: '다음',
    SKIP: '건너뛰기',
    'TAP TO START': '탭해서 시작',
    'TAP TO GO ON': '탭해서 계속',
    PAUSED: '일시 정지',
    Pause: '일시 정지',
    RESUME: '계속하기',
    LIBRARY: '라이브러리',
  },
  he: {
    'Turn the sound on': 'הפעלת הצליל',
    'Mute the sound': 'השתקת הצליל',
    'Toggle sound': 'צליל פועל/כבוי',
    'PICK A LEVEL': 'בחרו רמה',
    AGAIN: 'שוב',
    LEVELS: 'רמות',
    SCORE: 'ניקוד',
    BEST: 'שיא',
    "TIME'S UP!": 'נגמר הזמן!',
    'GAME OVER': 'המשחק נגמר',
    'NEW BEST!': 'שיא חדש!',
    PLAY: 'שחקו',
    START: 'התחילו',
    NEXT: 'הבא',
    SKIP: 'דלגו',
    'TAP TO START': 'הקישו כדי להתחיל',
    'TAP TO GO ON': 'הקישו כדי להמשיך',
    PAUSED: 'בהפסקה',
    Pause: 'הפסקה',
    RESUME: 'המשיכו',
    LIBRARY: 'ספרייה',
  },
};

/**
 * Press Start 2P's space is a full em, which pulls Japanese, Korean and Hebrew words far apart
 * (Korean and Hebrew put a space between every word). Outside markup, spaces become a quarter-em
 * space, which the device's own font draws and lines still break at.
 */
function narrowSpaces(dict: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [english, words] of Object.entries(dict)) {
    out[english] = words.replace(
      /(<[^>]*>)|( )/gu,
      (_m, tag: string | undefined) => tag ?? '\u2005',
    );
  }
  return out;
}

/**
 * What a Hebrew sentence is punctuated with -> the "small form" of each. Press Start 2P's own
 * comma and full stop are a full square wide, which leaves a gap before every one of them in
 * Hebrew; engine/font.css keeps the Hebrew font's at these characters (tools/build_hebrew_font.py
 * has the same list), and they sit in a right-to-left line just as the plain ones do.
 */
const MARKS: Readonly<Record<string, string>> = {
  ',': '\uFE50',
  '.': '\uFE52',
  ';': '\uFE54',
  ':': '\uFE55',
  '?': '\uFE56',
  '!': '\uFE57',
  '(': '\uFE59',
  ')': '\uFE5A',
};

/**
 * The apostrophe after a Hebrew letter is a geresh ("ג'" for the J of "Shinjuku"), and the quote
 * mark inside a Hebrew word a gershayim: the Hebrew font has both, close up to their letter.
 */
function withGeresh(words: string): string {
  return words
    .replace(/([\u05D0-\u05EA])'/gu, '$1\u05F3')
    .replace(/([\u05D0-\u05EA])"(?=[\u05D0-\u05EA])/gu, '$1\u05F4');
}

/**
 * Hebrew copy as the games draw it. Outside markup, `&entities;`, numbers ("1.5", "18:00") and
 * a hyphen after a Hebrew letter ("ב-18:00"):
 *   - punctuation becomes its small form (above);
 *   - a sign gets a left-to-right mark in front of it, so that the sign, the number and its unit
 *     stay together as written ("+100", "-3s") in a line that runs right to left, and a
 *     right-to-left mark before that, so that a line that opens with a sign stays a Hebrew one.
 * Then the spaces are narrowed like the other languages'.
 */
function hebrew(dict: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [english, words] of Object.entries(dict)) {
    out[english] = withGeresh(words).replace(
      /(<[^>]*>|&#?\w+;|\d[.,:]\d|[\u0590-\u05FF]-)|([+-])(?=[\d{])|([,.;:?!()])/gu,
      (_m, kept: string | undefined, sign: string | undefined, mark: string) =>
        kept ?? (sign === undefined ? (MARKS[mark] ?? mark) : `\u200F\u200E${sign}`),
    );
  }
  return narrowSpaces(out);
}

/** The engine's own words (the sound button). */
export const engineT: Translate = translator(LANG, {
  ja: narrowSpaces(COMMON.ja ?? {}),
  ko: narrowSpaces(COMMON.ko ?? {}),
  he: hebrew(COMMON.he ?? {}),
});

/** The game's `t`; also translates the page (see above). */
export function gameTranslator(dicts: Dicts): Translate {
  const t = translator(LANG, {
    ja: narrowSpaces({ ...COMMON.ja, ...dicts.ja }),
    ko: narrowSpaces({ ...COMMON.ko, ...dicts.ko }),
    he: hebrew({ ...COMMON.he, ...dicts.he }),
  });
  if (LANG !== 'en') {
    document.documentElement.lang = LANG;
    translatePage(t);
  }
  if (dirOf(LANG) === 'rtl') rightToLeftCanvas();
  return t;
}

const HEBREW = /[\u0590-\u05FF\uFB1D-\uFB4F]/u;
let canvasPatched = false;

/**
 * Hebrew on a canvas. A canvas draws every string as left-to-right text unless told otherwise,
 * which leaves a Hebrew sentence's full stop, "!" or number on the wrong side. From here on a
 * string with Hebrew in it is drawn (and measured) as right-to-left text. Where the game put it
 * does not move: "left" is still its left edge, and "start" keeps meaning left.
 */
function rightToLeftCanvas(): void {
  if (canvasPatched || typeof CanvasRenderingContext2D === 'undefined') return;
  canvasPatched = true;
  const proto = CanvasRenderingContext2D.prototype;
  function asHebrew<R>(ctx: CanvasRenderingContext2D, text: string, draw: () => R): R {
    if (!HEBREW.test(text)) return draw();
    const { direction, textAlign } = ctx;
    ctx.direction = 'rtl';
    if (textAlign === 'start') ctx.textAlign = 'left';
    else if (textAlign === 'end') ctx.textAlign = 'right';
    try {
      return draw();
    } finally {
      ctx.direction = direction;
      ctx.textAlign = textAlign;
    }
  }
  // each is kept to be called with the canvas as `this`, as the browser would
  /* eslint-disable @typescript-eslint/unbound-method */
  const { fillText, strokeText, measureText } = proto;
  /* eslint-enable @typescript-eslint/unbound-method */
  proto.fillText = function (this: CanvasRenderingContext2D, text, x, y, maxWidth) {
    asHebrew(this, text, () => {
      if (maxWidth === undefined) fillText.call(this, text, x, y);
      else fillText.call(this, text, x, y, maxWidth);
    });
  };
  proto.strokeText = function (this: CanvasRenderingContext2D, text, x, y, maxWidth) {
    asHebrew(this, text, () => {
      if (maxWidth === undefined) strokeText.call(this, text, x, y);
      else strokeText.call(this, text, x, y, maxWidth);
    });
  };
  proto.measureText = function (this: CanvasRenderingContext2D, text) {
    return asHebrew(this, text, () => measureText.call(this, text));
  };
}

function translatePage(t: Translate): void {
  // a translated element reads right to left as a whole: its lines start at the right
  const rtl = dirOf(LANG) === 'rtl';
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset['i18n'] ?? '';
    if (key !== '') {
      const words = t(key);
      if (words !== key) {
        element.innerHTML = words;
        if (rtl) element.dir = 'rtl';
      }
      continue;
    }
    // No key: each piece of the element's own text, leaving its child elements as they are.
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.textContent ?? '';
      const english = text.replace(/\s+/gu, ' ').trim();
      if (english === '') continue;
      const lead = /^\s/u.test(text) ? ' ' : '';
      const tail = /\s$/u.test(text) ? ' ' : '';
      const words = t(english);
      node.textContent = `${lead}${words}${tail}`;
      if (rtl && words !== english) element.dir = 'rtl';
    }
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    for (const name of (element.dataset['i18nAttr'] ?? '').split(' ').filter(Boolean)) {
      const value = element.getAttribute(name);
      if (value !== null) element.setAttribute(name, t(value));
    }
  }
  document.title = t(document.title);
}
