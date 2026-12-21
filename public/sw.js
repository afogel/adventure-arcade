/*
 * Offline support. The arcade keeps working with no signal: the library, every released game
 * and its cabinet page come from this device's cache, and scores wait in localStorage until the
 * device is back online (see src/scripts/player.ts).
 *
 * - Pages (the library, /play/*, /cabinet/*): network first, so boards stay fresh; the cached
 *   copy is used when the network is down or too slow.
 * - Built assets (/_astro/*): their names change with their content, so cache first.
 * - Covers, the hero picture and icons: served from the cache and refreshed in the background.
 * - The API and the backoffice are never cached.
 *
 * Pages ask for every playable game to be saved by posting { type: 'warm', urls, keep, build }
 * here. Pages already saved are only fetched again when a new version of the site is out.
 */

const PAGES = 'arcade-pages-v1';
const ASSETS = 'arcade-assets-v1';
const CURRENT = [PAGES, ASSETS];
/** On hotel wifi a request can hang for ages: give up on the network after this and use the cache. */
const NETWORK_TIMEOUT_MS = 4000;
/** Large self-contained game bundles (/cabinet/*) need longer before falling back to cache. */
const CABINET_TIMEOUT_MS = 15000;
/** Responses the server marks with this header (previews of unreleased games) are never stored. */
const SKIP_HEADER = 'x-arcade-offline';
/** Where the version of the site the saved pages came from is remembered. */
const BUILD_KEY = '/__arcade-build';

self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (!CURRENT.includes(name)) await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});

function isPage(url) {
  return url.pathname === '/' || /^\/(play|cabinet)\/[\w-]+$/u.test(url.pathname);
}

function storable(response) {
  return response.ok && !response.redirected && response.headers.get(SKIP_HEADER) === null;
}

async function store(cacheName, request, response) {
  if (!storable(response)) return;
  const cache = await caches.open(cacheName);
  await cache.put(request, response);
}

async function networkFirst(request) {
  const cached = caches.match(request, { ignoreSearch: true, ignoreVary: true });
  const timeoutMs = new URL(request.url).pathname.startsWith('/cabinet/')
    ? CABINET_TIMEOUT_MS
    : NETWORK_TIMEOUT_MS;
  const fetching = fetch(request).then(async (response) => {
    await store(PAGES, request, response.clone());
    return response;
  });
  void fetching.catch(() => undefined);
  try {
    return await Promise.race([
      fetching,
      new Promise((_, reject) => {
        setTimeout(() => {
          reject(new Error('slow network'));
        }, timeoutMs);
      }),
    ]);
  } catch (error) {
    const fallback = await cached;
    if (fallback !== undefined) return fallback;
    // Never saved this page (say, a game released while offline): show the library instead.
    if (request.mode === 'navigate') {
      const library = await caches.match('/', { ignoreVary: true });
      if (library !== undefined) return library;
    }
    throw error;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request, { ignoreVary: true });
  if (cached !== undefined) return cached;
  const response = await fetch(request);
  await store(ASSETS, request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, event) {
  const cached = await caches.match(request, { ignoreVary: true });
  const fresh = fetch(request).then(async (response) => {
    await store(ASSETS, request, response.clone());
    return response;
  });
  if (cached === undefined) return fresh;
  event.waitUntil(fresh.catch(() => undefined));
  return cached;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.searchParams.has('preview')) return;
  if (isPage(url)) {
    event.respondWith(networkFirst(request));
  } else if (url.pathname.startsWith('/_astro/')) {
    event.respondWith(cacheFirst(request));
  } else if (/^\/(covers\/[\w-]+\.\w+|[\w-]+\.(png|svg|webp|webmanifest))$/u.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, event));
  }
});

/** The built scripts and styles a saved page needs. */
function assetsIn(html) {
  return [...html.matchAll(/(?:src|href)="(\/_astro\/[^"]+)"/gu)].map((match) => match[1]);
}

async function warm(urls, keep, build) {
  const pages = await caches.open(PAGES);
  const assets = await caches.open(ASSETS);
  const savedBuild = await pages.match(BUILD_KEY);
  const newBuild = typeof build !== 'string' || (await savedBuild?.text()) !== build;
  const needed = new Set();
  for (const raw of urls) {
    const url = new URL(raw, self.location.origin);
    if (url.origin !== self.location.origin) continue;
    try {
      if (isPage(url)) {
        const saved = newBuild ? undefined : await pages.match(url, { ignoreVary: true });
        if (saved !== undefined) {
          for (const asset of assetsIn(await saved.text())) needed.add(asset);
          continue;
        }
        const response = await fetch(url, { credentials: 'same-origin' });
        if (!storable(response)) continue;
        for (const asset of assetsIn(await response.clone().text())) needed.add(asset);
        await pages.put(url, response);
      } else {
        needed.add(url.pathname);
      }
    } catch {
      // Lost the signal halfway: keep what we have, the next visit fills in the rest.
      return;
    }
  }
  for (const path of needed) {
    if ((await assets.match(path, { ignoreVary: true })) !== undefined) continue;
    try {
      await store(ASSETS, path, await fetch(path));
    } catch {
      return;
    }
  }
  if (typeof build === 'string') await pages.put(BUILD_KEY, new Response(build));
  // Games that were retired or hidden since last time: forget them, and old builds' assets.
  if (Array.isArray(keep)) {
    const wanted = new Set(['/', BUILD_KEY, ...keep]);
    for (const request of await pages.keys()) {
      if (!wanted.has(new URL(request.url).pathname)) await pages.delete(request);
    }
    for (const request of await assets.keys()) {
      const { pathname } = new URL(request.url);
      const font = /\.woff2?$/u.test(pathname);
      if (pathname.startsWith('/_astro/') && !font && !needed.has(pathname)) {
        await assets.delete(request);
      }
    }
  }
}

self.addEventListener('message', (event) => {
  const { data } = event;
  if (data?.type !== 'warm' || !Array.isArray(data.urls)) return;
  event.waitUntil(warm(data.urls, data.keep, data.build));
});
