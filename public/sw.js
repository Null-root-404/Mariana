const CACHE_NAME = 'mariana-static-v22';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/favicon-32x32.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
  '/pcm-worklet.js',
  '/assets/mariana-call-wallpaper.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Never cache API routes, WebSockets, or Vite dev internals
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // Network-first for navigation so new deployments load immediately,
  // with reliable cached shell fallback when offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/', copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() =>
          caches
            .match('/')
            .then((cached) => cached || caches.match('/index.html'))
        )
    );
    return;
  }

  // Network-first for audio worklet so mic capture improvements apply right away
  if (url.pathname === '/pcm-worklet.js') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Cache-first with background refresh for static same-origin assets & fonts
  if (
    url.origin === self.location.origin ||
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const fetchAndStore = fetch(req)
          .then((res) => {
            const cc = res.headers.get('cache-control') || '';
            if (
              res &&
              (res.status === 200 || res.type === 'opaque') &&
              !cc.includes('no-store')
            ) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => undefined);
            }
            return res;
          })
          .catch(() => cached || Response.error());

        if (cached) {
          // Keep hashed assets instant; quietly refresh unhashed assets in background
          if (!url.pathname.startsWith('/assets/')) {
            event.waitUntil(fetchAndStore.catch(() => undefined));
          }
          return cached;
        }
        return fetchAndStore;
      })
    );
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const reminderId = data.reminderId || '';
  const action = event.action || 'answer';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'OPEN_REMINDER_CALL',
            reminderId,
            action,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        const target = reminderId ? `/?answerReminder=${encodeURIComponent(reminderId)}` : '/';
        return self.clients.openWindow(target);
      }
    })
  );
});
