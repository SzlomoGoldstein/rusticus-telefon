// Service worker aplikacji Rusticus: odbiera Web Push z komputera (treść zaszyfrowana dla tego telefonu),
// pokazuje powiadomienie i zapisuje je w historii. Trzyma też pliki aplikacji, żeby otwierała się bez sieci.
importScripts('db.js');

const CACHE = 'rusticus-v1';
const SHELL = [
  './', 'index.html', 'style.css', 'app.js', 'db.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/badge-96.png',
  'fonts/cinzel-latin-700-normal.woff2', 'fonts/cinzel-latin-ext-700-normal.woff2',
  'fonts/eb-garamond-latin-400-normal.woff2', 'fonts/eb-garamond-latin-ext-400-normal.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// najpierw sieć (świeża wersja po aktualizacji), bez sieci — z pamięci
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});

self.addEventListener('push', (e) => {
  let msg;
  try {
    msg = e.data.json();
  } catch {
    msg = { t: 'Rusticus', b: e.data ? e.data.text() : '', k: 'inne', at: Date.now() };
  }
  const title = msg.t || 'Rusticus';
  const body = msg.b || '';
  e.waitUntil(
    addMessage({ t: title, b: body, k: msg.k || 'inne', at: msg.at || Date.now() })
      .catch(() => {})
      .then(() =>
        self.registration.showNotification(title, {
          body,
          icon: 'icons/icon-192.png',
          badge: 'icons/badge-96.png',
          timestamp: msg.at || Date.now(),
          // próby się nadpisują, reszta zostaje osobno
          tag: msg.k === 'test' ? 'test' : undefined,
          data: { at: msg.at },
        }),
      )
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((list) => list.forEach((c) => c.postMessage({ type: 'nowe' }))),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    }),
  );
});
