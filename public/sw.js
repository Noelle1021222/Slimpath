// Slimpath service worker: makes the journal open and work without a connection.
// Your entries live in IndexedDB on this device; this only caches the app's own files.
const VERSION = '__BUILD__'; // replaced at deploy (scripts/version-assets.mjs)
const CACHE = `slimpath-${VERSION}`;
const FONT_CACHE = 'slimpath-fonts';
const SHELL = new URL('./', self.registration.scope).href;
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(SHELL)).catch(() => {}).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('slimpath-') && key !== CACHE && key !== FONT_CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

// The page sends the files it already loaded, so the very next visit works offline.
self.addEventListener('message', (event) => {
  if (event.data?.type !== 'cache-urls' || !Array.isArray(event.data.urls)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const fonts = await caches.open(FONT_CACHE);
    await Promise.all(event.data.urls.map(async (u) => {
      let url;
      try { url = new URL(u); } catch { return; }
      const same = url.origin === self.location.origin;
      if (!same && !FONT_HOSTS.has(url.hostname)) return;
      const target = same ? cache : fonts;
      if (await target.match(url.href)) return;
      try {
        const res = await fetch(url.href, same ? {} : { mode: url.hostname === 'fonts.gstatic.com' ? 'cors' : 'no-cors' });
        if (res.ok || res.type === 'opaque') await target.put(url.href, res);
      } catch { /* offline or blocked: skip */ }
    }));
  })());
});

async function networkFirst(request, key = request) {
  const cache = await caches.open(CACHE);
  try {
    // Pages: skip the browser's HTTP cache (GitHub Pages allows 10 minutes) so a
    // new deploy shows up on the next open; the server answers 304 when unchanged.
    const res = await (request.mode === 'navigate' ? fetch(request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(request));
    if (res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request, cacheName = CACHE) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') cache.put(request, res.clone());
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (FONT_HOSTS.has(url.hostname)) {
    event.respondWith(cacheFirst(request, FONT_CACHE));
    return;
  }
  if (url.origin !== self.location.origin) return; // Claude API, Supabase …: never cached

  if (request.mode === 'navigate') {
    // Always try for the newest page; offline, open the saved one.
    // The journal (index) shares one key; other pages (batch.html) keep their own.
    const isShell = url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
    event.respondWith(networkFirst(request, isShell ? SHELL : url.origin + url.pathname));
    return;
  }
  // Deployed files carry ?v=<commit>, so a cached copy is always the right one.
  if (url.searchParams.has('v')) event.respondWith(cacheFirst(request));
  else event.respondWith(networkFirst(request));
});
