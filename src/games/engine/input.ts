/** Where a touch or click landed, in the game's own pixels. */

/** A place in the world, in world pixels. */
export interface Point {
  x: number;
  y: number;
}

/**
 * Where `event` is on `element`, as a point in a world `width` by `height` that the element
 * shows stretched over its whole box: (0, 0) is the element's top left corner and
 * (`width`, `height`) its bottom right. Points outside the element come out below 0 or beyond
 * the world's size, so a drag that leaves the canvas keeps its direction.
 *
 * `event` is anything with `clientX` and `clientY`: a pointer, mouse or touch event, a `Touch`,
 * or one of the events from `getCoalescedEvents()`.
 */
export function worldPoint(
  element: Element,
  event: { readonly clientX: number; readonly clientY: number },
  width: number,
  height: number,
): Point {
  const box = element.getBoundingClientRect();
  return {
    x: ((event.clientX - box.left) / box.width) * width,
    y: ((event.clientY - box.top) / box.height) * height,
  };
}
