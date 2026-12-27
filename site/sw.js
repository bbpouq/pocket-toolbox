// Keeps a full copy of the app on the device. VERSION is stamped on each deploy, which is what triggers an update.
const VERSION = 'dev';
const PREFIX = 'pocket-toolbox-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/i18n.js', 'js/runner.js', 'js/smart.js', 'js/store.js', 'js/worker.js',
  'js/tools/encode.js', 'js/tools/index.js', 'js/tools/kit.js', 'js/tools/numbers.js', 'js/tools/qr.js', 'js/tools/secure.js', 'js/tools/text.js', 'js/tools/time.js', 'js/tools/units.js',
  'fonts/Regular.woff', 'fonts/Medium.woff', 'fonts/Bold.woff',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  // Other sites on the same github.io address share this storage, so only clear our own.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const wanted = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then((cache) => cache.match(wanted, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
