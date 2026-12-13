/**
 * A game's words in the player's language (see src/i18n/lang.ts).
 *
 * Each game has an `i18n.ts` with its Japanese and Korean dictionaries:
 *
 *   export const t = gameTranslator({ ja: { 'AGAIN': 'もう一回' }, ko: { 'AGAIN': '다시' } });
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
 */
import { cookieLang, matchLang, translator, type Dicts, type Lang } from '../../i18n/lang';

function detect(): Lang {
  try {
    const saved = cookieLang(document.cookie);
    if (saved !== null) return saved;
  } catch {
    /* cookies blocked: go by the browser */
  }
  return matchLang(navigator.languages.length > 0 ? navigator.languages : [navigator.language]);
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
  },
};

/**
 * Press Start 2P's space is a full em, which pulls Japanese and Korean words far apart (Korean
 * puts a space between every word). Outside markup, spaces become a quarter-em space, which the
 * device's own font draws and lines still break at.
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

/** The engine's own words (the sound button). */
export const engineT: Translate = translator(LANG, {
  ja: narrowSpaces(COMMON.ja ?? {}),
  ko: narrowSpaces(COMMON.ko ?? {}),
});

/** The game's `t`; also translates the page (see above). */
export function gameTranslator(dicts: Dicts): Translate {
  const t = translator(LANG, {
    ja: narrowSpaces({ ...COMMON.ja, ...dicts.ja }),
    ko: narrowSpaces({ ...COMMON.ko, ...dicts.ko }),
  });
  if (LANG !== 'en') {
    document.documentElement.lang = LANG;
    translatePage(t);
  }
  return t;
}

function translatePage(t: Translate): void {
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset['i18n'] ?? '';
    if (key !== '') {
      const words = t(key);
      if (words !== key) element.innerHTML = words;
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
      node.textContent = `${lead}${t(english)}${tail}`;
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
