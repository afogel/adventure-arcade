/**
 * Stand-ins for the bits of a browser the engine touches, so its logic can be tested in Node.
 * Each test file runs in its own process: it puts the fakes it needs in place with `setGlobal`
 * and only then loads the engine module it tests (`await import(...)`), because some engine
 * modules look at the page as soon as they are loaded.
 */

/** Puts `value` where the engine will find it as the global `name` (`document`, `window`...). */
export function setGlobal(name: string, value: unknown): void {
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
}

/** A `localStorage` that lives in memory. With `broken`, every call throws, as in private mode. */
export class FakeStorage {
  readonly items = new Map<string, string>();
  broken = false;

  getItem(key: string): string | null {
    if (this.broken) throw new Error('storage is off');
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.broken) throw new Error('storage is off');
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    if (this.broken) throw new Error('storage is off');
    this.items.delete(key);
  }
}

type Listener = (event: unknown) => void;

/** Just enough of an element for the engine's DOM code: ids, children, classes, listeners. */
export class FakeElement {
  id = '';
  hidden = false;
  className = '';
  textContent = '';
  children: FakeElement[] = [];
  /** Where the element is on the screen, for `getBoundingClientRect`. */
  box = { left: 0, top: 0, width: 100, height: 100 };
  /** How many times the engine asked for the element's box (it does so to restart animations). */
  measured = 0;
  readonly tag: string;
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Listener[]>();
  readonly classes = new Set<string>();
  readonly classList = {
    add: (name: string): void => {
      this.classes.add(name);
    },
    remove: (name: string): void => {
      this.classes.delete(name);
    },
    contains: (name: string): boolean => this.classes.has(name),
    toggle: (name: string, on?: boolean): void => {
      if (on ?? !this.classes.has(name)) this.classes.add(name);
      else this.classes.delete(name);
    },
  };
  readonly style = {
    backgroundImage: '',
    properties: new Map<string, string>(),
    setProperty(name: string, value: string): void {
      this.properties.set(name, value);
    },
  };

  constructor(tag = 'div', id = '') {
    this.tag = tag;
    this.id = id;
  }

  get childElementCount(): number {
    return this.children.length;
  }

  appendChild(child: FakeElement): FakeElement {
    this.children.push(child);
    return child;
  }

  replaceChildren(...children: FakeElement[]): void {
    this.children = children;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  addEventListener(type: string, listener: Listener): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  /** Calls the element's listeners for `type`, as the browser would. */
  fire(type: string, event: unknown = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }

  getBoundingClientRect(): { left: number; top: number; width: number; height: number } {
    this.measured++;
    return this.box;
  }

  /** This element or the one inside it with the id `id`. */
  find(id: string): FakeElement | null {
    if (this.id === id) return this;
    for (const child of this.children) {
      const found = child.find(id);
      if (found) return found;
    }
    return null;
  }
}

/** A page: a body to put elements in, found again by id. */
export class FakeDocument {
  readonly body = new FakeElement('body');
  readonly documentElement = { lang: 'en' };
  cookie = '';
  title = '';
  hidden = false;

  getElementById(id: string): FakeElement | null {
    return this.body.find(id);
  }

  createElement(tag: string): FakeElement {
    return new FakeElement(tag);
  }

  querySelectorAll(): FakeElement[] {
    return [];
  }
}
