/** The arcade's language helpers (src/i18n/lang.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  acceptedLanguages,
  cookieLang,
  dirOf,
  fill,
  isLang,
  matchLang,
  translator,
} from '../../src/i18n/lang';

await test('matchLang takes the first language the arcade speaks', () => {
  assert.equal(matchLang(['ja']), 'ja');
  assert.equal(matchLang(['fr', 'ko', 'ja']), 'ko');
  assert.equal(matchLang(['fr-FR', 'de']), 'en');
  assert.equal(matchLang([]), 'en');
  assert.equal(matchLang(['fr', 'he-IL']), 'he');
});

await test('matchLang knows Hebrew by its old tag too', () => {
  assert.equal(matchLang(['iw']), 'he');
  assert.equal(matchLang(['iw-IL', 'en']), 'he');
});

await test('only Hebrew is written right to left', () => {
  assert.equal(dirOf('he'), 'rtl');
  assert.equal(dirOf('en'), 'ltr');
  assert.equal(dirOf('ja'), 'ltr');
  assert.equal(dirOf('ko'), 'ltr');
});

await test('matchLang goes by the main part of a tag, whatever its case or spacing', () => {
  assert.equal(matchLang(['ja-JP']), 'ja');
  assert.equal(matchLang(['KO_kr']), 'ko');
  assert.equal(matchLang(['  ja ']), 'ja');
  assert.equal(matchLang(['en-GB', 'ja']), 'en');
  assert.equal(matchLang(['ja;q=0.8']), 'ja');
  // a longer tag that only starts with a language's letters is not that language
  assert.equal(matchLang(['jav']), 'en');
});

await test('acceptedLanguages orders an Accept-Language header best first', () => {
  assert.deepEqual(acceptedLanguages(null), []);
  assert.deepEqual(acceptedLanguages(''), []);
  assert.deepEqual(acceptedLanguages('ja'), ['ja']);
  assert.deepEqual(acceptedLanguages('en-US,en;q=0.9,ja;q=0.8'), ['en-US', 'en', 'ja']);
  assert.deepEqual(acceptedLanguages('ja;q=0.5, ko;q=0.9, en;q=0.7'), ['ko', 'en', 'ja']);
});

await test('acceptedLanguages keeps the header order for equal weights and drops q=0', () => {
  assert.deepEqual(acceptedLanguages('ko, ja, en'), ['ko', 'ja', 'en']);
  assert.deepEqual(acceptedLanguages('ko;q=0.8, ja;q=0.8'), ['ko', 'ja']);
  assert.deepEqual(acceptedLanguages('ja;q=0, ko'), ['ko']);
  assert.deepEqual(acceptedLanguages('ja,,ko'), ['ja', 'ko']);
});

await test('matchLang reads what acceptedLanguages gives it', () => {
  assert.equal(matchLang(acceptedLanguages('fr-CH, fr;q=0.9, ko;q=0.8, ja;q=0.7')), 'ko');
  assert.equal(matchLang(acceptedLanguages('fr;q=0.9, ja;q=0.95')), 'ja');
  assert.equal(matchLang(acceptedLanguages(null)), 'en');
});

await test('cookieLang finds the saved language among the cookies', () => {
  assert.equal(cookieLang('arcade_lang=ja'), 'ja');
  assert.equal(cookieLang('theme=dark; arcade_lang=ko; other=1'), 'ko');
  assert.equal(cookieLang('arcade_lang=en'), 'en');
});

await test('cookieLang gives null with no cookie, or one in a language the arcade lacks', () => {
  assert.equal(cookieLang(''), null);
  assert.equal(cookieLang('theme=dark'), null);
  assert.equal(cookieLang('arcade_lang=fr'), null);
  assert.equal(cookieLang('arcade_lang='), null);
  assert.equal(cookieLang('not_arcade_lang=ja'), null);
});

await test('isLang knows the four languages', () => {
  assert.equal(isLang('en'), true);
  assert.equal(isLang('ja'), true);
  assert.equal(isLang('ko'), true);
  assert.equal(isLang('he'), true);
  assert.equal(isLang('fr'), false);
  assert.equal(isLang(undefined), false);
});

await test('fill puts values in place of {names}, and leaves unknown ones as they are', () => {
  assert.equal(fill('{n} left'), '{n} left');
  assert.equal(fill('{n} left', { n: 3 }), '3 left');
  assert.equal(fill('{a} and {b} and {a}', { a: 'x', b: 0 }), 'x and 0 and x');
  assert.equal(fill('{n} of {all}', { n: 1 }), '1 of {all}');
});

await test('translator gives the language its words, and the English when it has none', () => {
  const dicts = { ja: { AGAIN: 'もう一回', '{n} left': 'あと{n}' }, ko: { AGAIN: '다시' } };
  const ja = translator('ja', dicts);
  assert.equal(ja('AGAIN'), 'もう一回');
  assert.equal(ja('{n} left', { n: 2 }), 'あと2');
  assert.equal(ja('NOT IN THE DICTIONARY'), 'NOT IN THE DICTIONARY');
  const ko = translator('ko', dicts);
  assert.equal(ko('AGAIN'), '다시');
  assert.equal(ko('{n} left', { n: 2 }), '2 left');
});

await test('translator in English never looks at the dictionaries', () => {
  const en = translator('en', { ja: { AGAIN: 'もう一回' } });
  assert.equal(en('AGAIN'), 'AGAIN');
  assert.equal(en('{n} left', { n: 5 }), '5 left');
  // a language with no dictionary at all speaks English
  assert.equal(translator('ko', {})('AGAIN'), 'AGAIN');
});
