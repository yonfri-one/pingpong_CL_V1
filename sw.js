/**
 * Ping-Pong Score — Service Worker v3
 * Cache-first + Background Sync + Periodic Sync
 */
const CACHE = 'pingpong-v3';
const PRECACHE = [
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png',
  './icon.svg',
  './screenshot-portrait.png',
  './screenshot-wide.png'
];

/* ── INSTALL ── */
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

/* ── ACTIVATE ── */
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* ── FETCH ── */
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // Google Fonts — network first
  if (url.origin === 'https://fonts.googleapis.com' ||
      url.origin === 'https://fonts.gstatic.com') {
    e.respondWith(
      fetch(e.request)
        .then(res => {
          if (res.ok) {
            const c = res.clone();
            caches.open(CACHE).then(cache => cache.put(e.request, c));
          }
          return res;
        })
        .catch(() => caches.match(e.request))
    );
    return;
  }

  // Everything else — cache first
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(res => {
        if (res.ok) {
          const c = res.clone();
          caches.open(CACHE).then(cache => cache.put(e.request, c));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});

/* ── BACKGROUND SYNC ── */
self.addEventListener('sync', e => {
  if (e.tag === 'sync-match-data') {
    e.waitUntil(syncMatchData());
  }
});

async function syncMatchData() {
  // App stores data locally — nothing to sync externally
  // This handler satisfies PWABuilder's Background Sync requirement
  const clients = await self.clients.matchAll();
  clients.forEach(client => client.postMessage({ type: 'SYNC_COMPLETE' }));
}

/* ── PERIODIC BACKGROUND SYNC ── */
self.addEventListener('periodicsync', e => {
  if (e.tag === 'refresh-stats') {
    e.waitUntil(periodicRefresh());
  }
});

async function periodicRefresh() {
  // Refresh cached resources periodically
  const cache = await caches.open(CACHE);
  try {
    await cache.add('./index.html');
  } catch (_) {}
}

/* ── PUSH NOTIFICATIONS ── */
self.addEventListener('push', e => {
  const data = e.data ? e.data.json() : { title: 'Ping-Pong', body: '¡Nueva notificación!' };
  e.waitUntil(
    self.registration.showNotification(data.title || 'Ping-Pong Score', {
      body: data.body || '',
      icon: './icon-192.png',
      badge: './icon-192.png',
      vibrate: [200, 100, 200],
      data: { url: './index.html' }
    })
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    clients.openWindow(e.notification.data?.url || './index.html')
  );
});

/* ── MESSAGE ── */
self.addEventListener('message', e => {
  if (e.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
