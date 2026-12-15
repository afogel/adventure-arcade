/**
 * A game's words on a device set to Hebrew (engine/i18n.ts): the language written right to left,
 * which is what the left-to-right marks and the canvas's own direction are for.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FakeDocument, setGlobal } from './fakes';

/** A canvas that notes how each string was drawn. */
class FakeContext {
  direction = 'ltr';
  textAlign = 'start';
  readonly drawn: { text: string; direction: string; textAlign: string }[] = [];

  fillText(text: string): void {
    this.drawn.push({ text, direction: this.direction, textAlign: this.textAlign });
  }

  strokeText(text: string): void {
    this.fillText(text);
  }

  measureText(text: string): { width: number } {
    this.fillText(text);
    return { width: text.length };
  }
}

const page = new FakeDocument();
page.cookie = 'arcade_lang=he';
setGlobal('document', page);
setGlobal('CanvasRenderingContext2D', FakeContext);
// the engine reads the language as it loads, so it is loaded only now
const { LANG, engineT, gameTranslator } = await import('../../src/games/engine/i18n');

const NARROW = '\u2005';
/** A right-to-left mark, then a left-to-right one: what goes in front of a sign. */
const LTR_MARK = '\u200F\u200E';

await test('the engine speaks Hebrew, with narrow spaces', () => {
  assert.equal(LANG, 'he');
  assert.equal(engineT('GAME OVER'), `המשחק${NARROW}נגמר`);
});

await test('a sign stays in front of its number, a value or not, but markup is left alone', () => {
  const t = gameTranslator({
    he: {
      'HOT! -3s': 'חריף! -3s',
      'YUM! +{n}': 'טעים! +{n}',
      '<span class="g">+3s</span> x3': '<span class="g">+3s</span> x3',
      'A-B': 'א-ב',
    },
  });
  assert.equal(t('HOT! -3s'), `חריף\uFE57${NARROW}${LTR_MARK}-3s`);
  assert.equal(t('YUM! +{n}', { n: 120 }), `טעים\uFE57${NARROW}${LTR_MARK}+120`);
  assert.equal(
    t('<span class="g">+3s</span> x3'),
    `<span class="g">${LTR_MARK}+3s</span>${NARROW}x3`,
  );
  assert.equal(t('A-B'), 'א-ב');
});

await test('Hebrew on a canvas is drawn right to left, anchored where the game put it', () => {
  gameTranslator({});
  const ctx = new FakeContext();
  ctx.fillText('שלום!');
  assert.deepEqual(ctx.drawn.at(-1), { text: 'שלום!', direction: 'rtl', textAlign: 'left' });
  ctx.textAlign = 'center';
  ctx.strokeText('שלום!');
  assert.deepEqual(ctx.drawn.at(-1), { text: 'שלום!', direction: 'rtl', textAlign: 'center' });
  ctx.textAlign = 'end';
  ctx.measureText('שלום!');
  assert.deepEqual(ctx.drawn.at(-1), { text: 'שלום!', direction: 'rtl', textAlign: 'right' });
  // and the canvas is left as the game set it
  assert.equal(ctx.direction, 'ltr');
  assert.equal(ctx.textAlign, 'end');
});

await test('anything without Hebrew in it is drawn as before', () => {
  const ctx = new FakeContext();
  ctx.fillText('SCORE 120');
  assert.deepEqual(ctx.drawn.at(-1), { text: 'SCORE 120', direction: 'ltr', textAlign: 'start' });
});

await test('punctuation becomes its small form, but not in markup, entities or numbers', () => {
  const t = gameTranslator({
    he: {
      'Wait, what? (Yes!)': 'רגע, מה? (כן!)',
      'Shuts at 18:00. x1.5': 'נסגר ב-18:00. x1.5',
      '<b class="r">A</b> &middot; B; C': '<b class="r">א</b> &middot; ב; ג',
      '{who}: hello.': '{who}: שלום.',
    },
  });
  assert.equal(t('Wait, what? (Yes!)'), `רגע\uFE50${NARROW}מה\uFE56${NARROW}\uFE59כן\uFE57\uFE5A`);
  assert.equal(t('Shuts at 18:00. x1.5'), `נסגר${NARROW}ב-18:00\uFE52${NARROW}x1.5`);
  assert.equal(
    t('<b class="r">A</b> &middot; B; C'),
    `<b class="r">א</b>${NARROW}&middot;${NARROW}ב\uFE54${NARROW}ג`,
  );
  // a value keeps its own punctuation
  assert.equal(t('{who}: hello.', { who: 'A. B.' }), `A. B.\uFE55${NARROW}שלום\uFE52`);
});

await test('an apostrophe after a Hebrew letter is a geresh, a quote mark inside a word a gershayim', () => {
  const t = gameTranslator({
    he: { Shinjuku: "שינג'וקו", 'PB LATTE': 'לאטה ח"ב', '"One more?"': '"עוד אחד?"' },
  });
  assert.equal(t('Shinjuku'), 'שינג\u05F3וקו');
  assert.equal(t('PB LATTE'), `לאטה${NARROW}ח\u05F4ב`);
  // quotation marks round a sentence stay as they are
  assert.equal(t('"One more?"'), `"עוד${NARROW}אחד\uFE56"`);
});
