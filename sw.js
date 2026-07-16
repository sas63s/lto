/* ============================================================================
   MIAMI '26 — service worker

   One job: make sure the app opens with no signal. Nothing else.

   Bump CACHE whenever index.html changes. The old cache is deleted on
   activate, so a stale shell can never outlive its replacement.

   Paths are relative on purpose — the same file works at the root of a
   Netlify subdomain and under /repo-name/ on GitHub Pages.
   ========================================================================== */

const CACHE = 'miami26-v3';

/* The whole app is one file. That's the entire manifest. */
const SHELL = ['./', './index.html'];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL))
      /* Take over immediately rather than waiting for every tab to close.
         The app is a single page; there is nothing to conflict with. */
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;

  /* Never touch anything but plain GETs. */
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  /* Cross-origin — that means Open-Meteo, and only Open-Meteo.
     Deliberately not cached: stale weather is worse than no weather.
     The app already falls back to July normals when the fetch fails. */
  if (url.origin !== self.location.origin) return;

  /* Navigations: try the network so a fresh deploy lands, but fall back to
     the cached shell the moment the network isn't there. This is the line
     that makes the app work on a boat. */
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  /* Everything else same-origin: serve from cache instantly, refresh behind
     the scenes. Nothing in this app is time-sensitive enough to wait on. */
  e.respondWith(
    caches.match(req).then(hit => {
      const live = fetch(req)
        .then(res => {
          if (res && res.status === 200 && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || live;
    })
  );
});

/* The page asks for this when you tap "Update now". */
self.addEventListener('message', e => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});
