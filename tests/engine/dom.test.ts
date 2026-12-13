/** Finding things on the page (engine/dom.ts) and pointer mapping (engine/input.ts). */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { byId, itemAt, need } from '../../src/games/engine/dom';
import { worldPoint } from '../../src/games/engine/input';
import { FakeDocument, FakeElement, setGlobal } from './fakes';

const page = new FakeDocument();
const stage = page.body.appendChild(new FakeElement('div', 'stage'));
stage.appendChild(new FakeElement('canvas', 'game'));
setGlobal('document', page);

await test('need hands back what is there, 0 and the empty string included', () => {
  assert.equal(need(5, 'a number'), 5);
  assert.equal(need(0, 'a number'), 0);
  assert.equal(need('', 'a word'), '');
  assert.equal(need(false, 'a flag'), false);
});

await test('need throws an error naming what is missing', () => {
  assert.throws(() => need<string>(null, '2d context'), /missing 2d context/u);
  assert.throws(() => need<string>(undefined, '#score'), /missing #score/u);
});

await test('itemAt gives the item, or throws when the list has none there', () => {
  assert.equal(itemAt(['a', 'b'], 1), 'b');
  assert.equal(itemAt('xyz', 0), 'x');
  assert.throws(() => itemAt(['a', 'b'], 2), /missing item 2/u);
  assert.throws(() => itemAt([], -1), /missing item -1/u);
});

await test('byId finds an element, however deep, or throws naming the id', () => {
  assert.equal(byId('stage'), stage as unknown);
  assert.equal(byId('game').id, 'game');
  assert.throws(() => byId('nope'), /missing #nope/u);
});

/** A canvas shown at `box` on the screen. */
function shownAt(box: { left: number; top: number; width: number; height: number }): Element {
  const element = new FakeElement('canvas');
  element.box = box;
  return element as unknown as Element;
}

await test('worldPoint maps the corners of the element to the corners of the world', () => {
  const canvas = shownAt({ left: 100, top: 50, width: 480, height: 720 });
  assert.deepEqual(worldPoint(canvas, { clientX: 100, clientY: 50 }, 160, 240), { x: 0, y: 0 });
  assert.deepEqual(worldPoint(canvas, { clientX: 580, clientY: 770 }, 160, 240), {
    x: 160,
    y: 240,
  });
  assert.deepEqual(worldPoint(canvas, { clientX: 340, clientY: 410 }, 160, 240), {
    x: 80,
    y: 120,
  });
});

await test('worldPoint scales each axis by itself', () => {
  const canvas = shownAt({ left: 0, top: 0, width: 200, height: 50 });
  assert.deepEqual(worldPoint(canvas, { clientX: 50, clientY: 25 }, 100, 100), { x: 25, y: 50 });
});

await test('worldPoint goes below 0 and past the world for points outside the element', () => {
  const canvas = shownAt({ left: 100, top: 100, width: 100, height: 100 });
  assert.deepEqual(worldPoint(canvas, { clientX: 50, clientY: 250 }, 10, 10), { x: -5, y: 15 });
});

await test('worldPoint gives the same numbers as the sum the games wrote out by hand', () => {
  const box = { left: 13.5, top: 7.25, width: 333, height: 499.5 };
  const event = { clientX: 211.75, clientY: 402.5 };
  const point = worldPoint(shownAt(box), event, 320, 480);
  assert.equal(point.x, ((event.clientX - box.left) / box.width) * 320);
  assert.equal(point.y, ((event.clientY - box.top) / box.height) * 480);
});
