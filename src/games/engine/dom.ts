/**
 * Finding things on the game's page. Each of these throws a clear error when the page doesn't
 * have what the game needs, so a typo in an id stops the game loudly instead of quietly.
 */

/** `value`, which must be there: throws an error naming `what` when it is null or undefined. */
export function need<T>(value: T | null | undefined, what: string): T {
  if (value === null || value === undefined) throw new Error(`missing ${what}`);
  return value;
}

/** `list[index]`, which must be in the list. */
export function itemAt<T>(list: ArrayLike<T>, index: number): T {
  return need(list[index], `item ${String(index)}`);
}

/** The element with this id. */
export function byId(id: string): HTMLElement {
  return need(document.getElementById(id), `#${id}`);
}

/** The `<canvas>` with this id. */
export function canvasById(id: string): HTMLCanvasElement {
  const element = byId(id);
  if (!(element instanceof HTMLCanvasElement)) throw new Error(`#${id} is not a canvas`);
  return element;
}

/** The `<button>` with this id. */
export function buttonById(id: string): HTMLButtonElement {
  const element = byId(id);
  if (!(element instanceof HTMLButtonElement)) throw new Error(`#${id} is not a <button>`);
  return element;
}

/** The canvas's 2D drawing context. */
export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  return need(canvas.getContext('2d'), '2d context');
}
