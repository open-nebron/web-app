/* Nebron Desktop Local Asset Cache Service Worker
 * Registered ONLY by Nebron Desktop (window.__NEBRON_DESKTOP__) so regular
 * web browser behavior is completely unchanged.
 */
const STATIC_CACHE = 'nebron-desktop-static-v1';
const MEDIA_CACHE = 'nebron-desktop-media-v1';
const MAX_MEDIA_ENTRIES = 400;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter(
            (k) =>
              k.startsWith('nebron-desktop-') &&
              k !== STATIC_CACHE &&
              k !== MEDIA_CACHE
          )
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    const toDelete = keys.slice(0, keys.length - maxItems);
    await Promise.all(toDelete.map((req) => cache.delete(req)));
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return; // Never cache partial video/audio chunks

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Never cache API, OAuth, or WebSocket traffic
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/oauth/') ||
    url.pathname.startsWith('/socket.io')
  ) {
    return;
  }

  // Cache-first for immutable Next.js hashed assets & fonts (instant 0 ms local loads)
  const isImmutable =
    url.origin === self.location.origin &&
    (url.pathname.startsWith('/_next/static/') ||
      url.pathname.startsWith('/wasm/') ||
      /\.(woff2?|ttf|otf)$/i.test(url.pathname));

  if (isImmutable) {
    event.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        const fresh = await fetch(req);
        if (fresh && fresh.ok) {
          cache.put(req, fresh.clone());
        }
        return fresh;
      })
    );
    return;
  }

  // Stale-while-revalidate for icons, logos, avatars, and static images
  const isMediaAsset =
    (url.origin === self.location.origin &&
      /\.(png|jpg|jpeg|webp|svg|ico|gif)$/i.test(url.pathname)) ||
    (url.hostname === 's3.nebron.live' &&
      /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(url.pathname));

  if (isMediaAsset) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        const networkPromise = fetch(req)
          .then((res) => {
            if (res && (res.ok || res.type === 'opaque')) {
              cache.put(req, res.clone());
              trimCache(MEDIA_CACHE, MAX_MEDIA_ENTRIES).catch(() => undefined);
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('nebron-desktop-'))
            .map((k) => caches.delete(k))
        )
      )
    );
  }
});
