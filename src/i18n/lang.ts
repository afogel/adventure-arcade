/**
 * The arcade's languages, shared by the library (server and browser) and every game.
 *
 * The visitor's choice lives in the `arcade_lang` cookie, set by the picker on the library page.
 * Without one, the browser's own languages decide (Accept-Language on the server,
 * navigator.languages in the browser), and anything else falls back to English.
 *
 * Copy is written in English in the code, and each language has a dictionary from that English
 * to its own words. A missing entry shows the English, so nothing ever goes blank.
 */

export const LANGS = ['en', 'ja', 'ko', 'he'] as const;
export type Lang = (typeof LANGS)[number];

/** Each language in its own words, for the picker. */
export const LANG_NAMES: Readonly<Record<Lang, string>> = {
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  he: 'עברית',
};

/** Which way each language is written: Hebrew runs right to left. */
export function dirOf(lang: Lang): 'ltr' | 'rtl' {
  return lang === 'he' ? 'rtl' : 'ltr';
}

export const LANG_COOKIE = 'arcade_lang';
/** A year: long enough that the arcade remembers. */
export const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** English → this language. */
export type Dict = Readonly<Record<string, string>>;
/** A dictionary per language (English needs none: it is the key). */
export type Dicts = Readonly<Partial<Record<Exclude<Lang, 'en'>, Dict>>>;

export function isLang(value: unknown): value is Lang {
  return LANGS.some((lang) => lang === value);
}

/** The first of the visitor's preferred languages (BCP 47 tags, best first) the arcade speaks. */
export function matchLang(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const primary = tag.trim().toLowerCase().split(/[-_;]/u)[0];
    // older browsers still say "iw" for Hebrew
    if (primary === 'iw') return 'he';
    if (isLang(primary)) return primary;
  }
  return 'en';
}

/** The languages in an Accept-Language header, best first. */
export function acceptedLanguages(header: string | null): string[] {
  if (header === null) return [];
  return header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';');
      const q = params.map((p) => /^\s*q=([\d.]+)/u.exec(p)?.[1]).find((v) => v !== undefined);
      return { tag, q: q === undefined ? 1 : Number(q), index };
    })
    .filter((entry) => entry.tag !== '' && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index)
    .map((entry) => entry.tag);
}

/** The language saved in a `Cookie` header (or `document.cookie`), if any. */
export function cookieLang(cookies: string): Lang | null {
  for (const part of cookies.split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === LANG_COOKIE && isLang(value)) return value;
  }
  return null;
}

/** `{name}` in `text` replaced by `vars.name`. */
export function fill(text: string, vars?: Readonly<Record<string, string | number>>): string {
  if (vars === undefined) return text;
  return text.replace(/\{(\w+)\}/gu, (whole, key: string) => {
    const value = vars[key];
    return value === undefined ? whole : String(value);
  });
}

/** `t(english, vars?)` for one language: its words for `english`, or the English itself. */
export function translator(
  lang: Lang,
  dicts: Dicts,
): (english: string, vars?: Readonly<Record<string, string | number>>) => string {
  const dict = lang === 'en' ? undefined : dicts[lang];
  return (english, vars) => fill(dict?.[english] ?? english, vars);
}
