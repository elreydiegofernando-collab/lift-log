// Service worker: precache every app file so it opens and works offline.
// When you publish a change, bump CACHE_VERSION so phones pick up the new files cleanly.
const CACHE_VERSION = 'v4';
const CACHE_PREFIX = 'lift-log:' + self.registration.scope + ':';
const CACHE = CACHE_PREFIX + CACHE_VERSION;

const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './data/program.js',
  './data/suggestions.js',
  './js/app.js',
  './js/charts.js',
  './js/config.js',
  './js/edition.js',
  './js/feedback.js',
  './js/format.js',
  './js/i18n.js',
  './js/icons.js',
  './js/logic.js',
  './js/names.js',
  './js/programCode.js',
  './js/session.js',
  './js/state.js',
  './js/store.js',
  './js/theme.js',
  './js/timer.js',
  './js/ui.js',
  './js/views/body.js',
  './js/views/editor.js',
  './js/views/feedbackView.js',
  './js/views/loadView.js',
  './js/views/progress.js',
  './js/views/settings.js',
  './js/views/today.js',
  './js/views/week.js',
  './js/views/workout.js',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE).then((c) => c.match('./index.html')).then((hit) => hit || fetch(req))
    );
    return;
  }
  event.respondWith(
    caches.open(CACHE).then((c) => c.match(req, { ignoreSearch: true })).then((hit) => hit || fetch(req))
  );
});
