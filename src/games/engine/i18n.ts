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
 *   - `data-i18n`: the element's content becomes the translation of its own text, or, when the
 *     attribute has a value, of that key (whose translation may hold markup such as `<br>`).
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

/** The game's `t`; also translates the page (see above). */
export function gameTranslator(dicts: Dicts): Translate {
  const t = translator(LANG, dicts);
  if (LANG !== 'en') {
    document.documentElement.lang = LANG;
    translatePage(t);
  }
  return t;
}

function translatePage(t: Translate): void {
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    const key = element.dataset['i18n'] ?? '';
    const english = key === '' ? (element.textContent).replace(/\s+/gu, ' ').trim() : key;
    const words = t(english);
    if (words !== english) element.innerHTML = words;
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-attr]')) {
    for (const name of (element.dataset['i18nAttr'] ?? '').split(' ').filter(Boolean)) {
      const value = element.getAttribute(name);
      if (value !== null) element.setAttribute(name, t(value));
    }
  }
  document.title = t(document.title);
}
