/** The tap-to-turn-page cutscene (engine/cutscene.ts), on a fake page. */
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { FakeDocument, FakeElement, setGlobal } from './fakes';

let page = new FakeDocument();
setGlobal('document', page);
const { cutscene } = await import('../../src/games/engine/cutscene');
type Options = Parameters<typeof cutscene>[0];

const PAGES = [
  {
    place: 'KYOTO',
    name: 'THE GATE',
    story: 'We climbed the steps.',
    picture: 'gate.png',
    pan: [35, 52],
  },
  {
    place: 'KYOTO',
    name: 'THE BELL',
    story: 'Seventy tonnes.',
    picture: 'bell.png',
    pan: [62, 45],
  },
] as const;

/** What happened, in order: pages coming up, taps, the end. */
let log: string[] = [];
let root = new FakeElement('div', 'cut');

beforeEach(() => {
  page = new FakeDocument();
  setGlobal('document', page);
  root = page.body.appendChild(new FakeElement('div', 'cut'));
  root.hidden = true;
  log = [];
});

/** A cutscene on the fake page that writes what happens to `log`. */
function make(options: Partial<Options> = {}): ReturnType<typeof cutscene> {
  return cutscene({
    pages: PAGES,
    onEnd: () => log.push('end'),
    onPage: (index) => log.push(`page ${String(index)}`),
    onTap: (turning) => log.push(turning ? 'tap: turn' : 'tap: fade'),
    ...options,
  });
}

/** The element with this id on the fake page. */
function el(id: string): FakeElement {
  const found = page.getElementById(id);
  assert.ok(found, `#${id} is on the page`);
  return found;
}

await test('the markup is made inside an empty #cut, with the picture labelled', () => {
  make({ label: 'Ariel and Arielle in Kyoto' });
  assert.deepEqual(
    root.children.map((child) => `${child.tag}#${child.id}`),
    ['div#cut-art', 'div#cut-words', 'p#cut-next', 'button#cut-skip'],
  );
  assert.equal(el('cut-skip').textContent, 'SKIP »');
  assert.deepEqual(
    el('cut-words').children.map((child) => `${child.tag}#${child.id}`),
    ['p#cut-place', 'h1#cut-name', 'p#cut-story'],
  );
  assert.equal(el('cut-art').getAttribute('role'), 'img');
  assert.equal(el('cut-art').getAttribute('aria-label'), 'Ariel and Arielle in Kyoto');
  const [dots, prompt] = el('cut-next').children;
  assert.equal(dots?.id, 'cut-dots');
  assert.equal(prompt?.className, 'blink');
  assert.equal(prompt.textContent, 'TAP TO GO ON');
});

await test('markup already on the page is used as it is', () => {
  for (const id of ['cut-art', 'cut-place', 'cut-name', 'cut-story', 'cut-dots'])
    root.appendChild(new FakeElement('div', id));
  make();
  assert.equal(root.children.length, 5);
});

await test('skip ends the cutscene from any page, and does nothing when none is showing', () => {
  const cut = make();
  cut.skip();
  assert.deepEqual(log, []);
  cut.start();
  cut.skip();
  assert.equal(cut.showing, false);
  assert.equal(root.hidden, true);
  cut.skip();
  assert.deepEqual(log, ['page 0', 'end']);
});

await test('the SKIP button skips, and its click is not also a tap', () => {
  const cut = make();
  cut.start();
  let stopped = 0;
  el('cut-skip').fire('click', { stopPropagation: () => stopped++ });
  assert.equal(stopped, 1);
  assert.equal(cut.showing, false);
  assert.deepEqual(log, ['page 0', 'end']);
});

await test('nothing shows until start', () => {
  const cut = make();
  assert.equal(cut.showing, false);
  assert.equal(cut.page, -1);
  assert.equal(root.hidden, true);
  cut.tap();
  cut.update(100);
  assert.deepEqual(log, []);
});

await test('start shows the first page: words, picture, drift and dots', () => {
  const cut = make();
  cut.start();
  assert.equal(cut.showing, true);
  assert.equal(cut.page, 0);
  assert.equal(root.hidden, false);
  assert.equal(el('cut-place').textContent, 'KYOTO');
  assert.equal(el('cut-name').textContent, 'THE GATE');
  assert.equal(el('cut-story').textContent, 'We climbed the steps.');
  const art = el('cut-art');
  assert.equal(art.style.backgroundImage, 'url(gate.png)');
  assert.equal(art.style.properties.get('--from'), '35%');
  assert.equal(art.style.properties.get('--to'), '52%');
  assert.deepEqual(
    el('cut-dots').children.map((dot) => `${dot.textContent}${dot.className}`),
    ['■ on', '□ '],
  );
  assert.equal(root.measured, 1); // the reflow that restarts the drift
  assert.deepEqual(log, ['page 0']);
});

await test('a tap fades the words, and the page turns a beat later', () => {
  const cut = make();
  cut.start();
  cut.tap();
  assert.equal(root.classes.has('clear'), true);
  assert.equal(cut.page, 0);
  cut.update(1);
  assert.equal(cut.page, 0);
  cut.update(0.09);
  assert.equal(cut.page, 0); // 1.09 s: the beat is 1.1
  cut.update(0.02);
  assert.equal(cut.page, 1);
  assert.equal(root.classes.has('clear'), false);
  assert.equal(el('cut-name').textContent, 'THE BELL');
  assert.deepEqual(log, ['page 0', 'tap: fade', 'page 1']);
});

await test('taps during the beat do nothing and are not reported', () => {
  const cut = make();
  cut.start();
  cut.tap();
  cut.tap();
  cut.tap();
  cut.update(0.5);
  cut.tap();
  assert.equal(cut.page, 0);
  assert.deepEqual(log, ['page 0', 'tap: fade']);
});

await test('the words fade by themselves after 8 seconds, and then a tap turns the page at once', () => {
  const cut = make();
  cut.start();
  cut.update(7.9);
  assert.equal(root.classes.has('clear'), false);
  cut.update(0.2);
  assert.equal(root.classes.has('clear'), true);
  cut.update(60); // and it waits there for as long as it takes
  assert.equal(cut.page, 0);
  cut.tap();
  assert.equal(cut.page, 1);
  assert.deepEqual(log, ['page 0', 'tap: turn', 'page 1']);
});

await test('a new page starts its own count: the words are back and stay 8 seconds', () => {
  const cut = make();
  cut.start();
  cut.update(9);
  cut.tap();
  assert.equal(root.classes.has('clear'), false);
  cut.update(7.9);
  assert.equal(root.classes.has('clear'), false);
  cut.update(0.2);
  assert.equal(root.classes.has('clear'), true);
});

await test('turning the last page hides the cutscene and then calls onEnd, once', () => {
  let showingAtEnd = true;
  let hiddenAtEnd = false;
  const cut = make({
    onEnd: () => {
      showingAtEnd = cut.showing;
      hiddenAtEnd = root.hidden;
      log.push('end');
    },
  });
  cut.start(1);
  cut.tap();
  cut.update(2);
  assert.deepEqual(log, ['page 1', 'tap: fade', 'end']);
  assert.equal(showingAtEnd, false);
  assert.equal(hiddenAtEnd, true);
  assert.equal(cut.page, -1);
  cut.update(10);
  cut.tap();
  assert.deepEqual(log, ['page 1', 'tap: fade', 'end']);
});

await test('a click on the cutscene is a tap', () => {
  const cut = make();
  cut.start();
  root.fire('click');
  assert.deepEqual(log, ['page 0', 'tap: fade']);
  assert.equal(cut.page, 0);
});

await test('with taps off, a click is left to the game', () => {
  const cut = make({ taps: false });
  cut.start();
  root.fire('click');
  assert.deepEqual(log, ['page 0']);
  cut.tap();
  assert.deepEqual(log, ['page 0', 'tap: fade']);
});

await test('close puts it away without calling onEnd, and it can be started again', () => {
  const cut = make();
  cut.start();
  cut.tap();
  cut.close();
  assert.equal(root.hidden, true);
  assert.equal(cut.showing, false);
  cut.update(5); // the beat that was running turns nothing
  assert.deepEqual(log, ['page 0', 'tap: fade']);
  cut.start();
  assert.equal(cut.page, 0);
  assert.equal(root.classes.has('clear'), false);
  cut.update(1);
  assert.equal(cut.page, 0); // and the old beat is forgotten
});

await test('the times can be changed', () => {
  const cut = make({ wordsSeconds: 2, beatSeconds: 0.5 });
  cut.start();
  cut.update(2.1);
  assert.equal(root.classes.has('clear'), true);
  cut.start(0);
  cut.tap();
  cut.update(0.6);
  assert.equal(cut.page, 1);
});

await test('a picture given as a function is made the first time its page shows, and kept', () => {
  let made = 0;
  const cut = make({
    pages: [{ ...PAGES[0], picture: () => `made-${String(++made)}.png` }, { ...PAGES[1] }],
  });
  assert.equal(made, 0);
  cut.start();
  assert.equal(el('cut-art').style.backgroundImage, 'url(made-1.png)');
  cut.start();
  assert.equal(el('cut-art').style.backgroundImage, 'url(made-1.png)');
  assert.equal(made, 1);
});

await test('for less motion the picture rests where its drift ends, or starts if asked', () => {
  make();
  assert.equal(el('cut-art').style.properties.get('--still'), 'var(--to)');
  root.replaceChildren();
  make({ still: 'from' });
  assert.equal(el('cut-art').style.properties.get('--still'), 'var(--from)');
});

await test('a cutscene with no pages ends as soon as it starts', () => {
  const cut = make({ pages: [] });
  cut.start();
  assert.deepEqual(log, ['end']);
  assert.equal(root.hidden, true);
});

await test('a page with water or leaves keeps its still picture where WebGL is not there', () => {
  setGlobal('window', { matchMedia: () => ({ matches: false }) });
  setGlobal('navigator', { webdriver: false });
  setGlobal('location', { hash: '' });
  const cut = make({
    pages: [{ ...PAGES[0], water: 'mask.png', leaves: 3 }, { ...PAGES[1] }],
  });
  cut.start();
  cut.update(1);
  assert.equal(el('cut-art').style.backgroundImage, 'url(gate.png)');
  assert.equal(page.getElementById('cut-live'), null);
  assert.deepEqual(log, ['page 0']);
});

await test('for less motion a page with water or leaves stays still', () => {
  setGlobal('window', { matchMedia: () => ({ matches: true }) });
  const cut = make({ pages: [{ ...PAGES[0], leaves: 3 }] });
  cut.start();
  cut.update(1);
  assert.equal(page.getElementById('cut-live'), null);
});
