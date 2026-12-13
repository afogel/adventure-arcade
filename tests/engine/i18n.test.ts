/**
 * A game's words in the player's language (engine/i18n.ts), on a device set to Korean: the
 * language that puts a space between every word, which is what the narrow spaces are for.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeDocument, setGlobal } from './fakes';

const page = new FakeDocument();
page.cookie = 'theme=dark; arcade_lang=ko';
page.title = 'AGAIN';
setGlobal('document', page);
// the engine reads the language as it loads, so it is loaded only now
const { LANG, engineT, gameTranslator } = await import('../../src/games/engine/i18n');

/** The quarter-em space that stands in for a full one. */
const NARROW = ' ';

await test('the saved language wins over the browser’s own', () => {
  assert.equal(LANG, 'ko');
});

await test('the engine’s own words come out in the language, with narrow spaces', () => {
  assert.equal(engineT('Turn the sound on'), `소리${NARROW}켜기`);
  assert.equal(engineT('TAP TO GO ON'), `탭해서${NARROW}계속`);
  assert.equal(engineT('LEVELS'), '레벨');
});

await test('words the dictionary lacks stay in English, spaces untouched', () => {
  assert.equal(engineT('NOT A KNOWN PHRASE'), 'NOT A KNOWN PHRASE');
});

await test('a game’s dictionary gets narrow spaces between words, but not inside markup', () => {
  const t = gameTranslator({
    ko: {
      'Feed the deer': '사슴에게 먹이 주기',
      'A <span class="y">B C</span> D': '가 <span class="y">나 다</span> 라',
    },
  });
  assert.equal(t('Feed the deer'), `사슴에게${NARROW}먹이${NARROW}주기`);
  assert.equal(
    t('A <span class="y">B C</span> D'),
    `가${NARROW}<span class="y">나${NARROW}다</span>${NARROW}라`,
  );
});

await test('values are filled in after the spaces are narrowed, so they keep their own', () => {
  const t = gameTranslator({ ko: { '{who} wins': '{who} 승리' } });
  assert.equal(t('{who} wins', { who: 'Ariel and Arielle' }), `Ariel and Arielle${NARROW}승리`);
});

await test('a game can say a common word its own way, and gets the rest for free', () => {
  const t = gameTranslator({ ko: { AGAIN: '한 번 더' } });
  assert.equal(t('AGAIN'), `한${NARROW}번${NARROW}더`);
  assert.equal(t('GAME OVER'), `게임${NARROW}오버`);
  assert.equal(engineT('AGAIN'), `다시${NARROW}하기`);
});

await test('making the translator marks the page as being in the language and translates its title', () => {
  page.title = 'AGAIN';
  gameTranslator({});
  assert.equal(page.documentElement.lang, 'ko');
  assert.equal(page.title, `다시${NARROW}하기`);
});
