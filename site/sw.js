// Keeps a full copy of the app on the device. VERSION is stamped on each deploy, which is what triggers an update.
const VERSION = 'dev';
const PREFIX = 'pocket-toolbox-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/i18n.js', 'js/install.js', 'js/offline.js', 'js/runner.js', 'js/smart.js', 'js/store.js', 'js/worker.js',
  'js/tools/encode.js', 'js/tools/index.js', 'js/tools/kit.js', 'js/tools/numbers.js', 'js/tools/qr.js', 'js/tools/secure.js', 'js/tools/text.js', 'js/tools/time.js', 'js/tools/units.js',
  'fonts/Regular.woff', 'fonts/Medium.woff', 'fonts/Bold.woff',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png',
];

/** Fetches files into this version's copy, telling open pages how far along it is. */
async function saveFiles(files, done = FILES.length - files.length) {
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(async (file) => {
    await cache.add(new Request(file, { cache: 'reload' }));
    done++;
    for (const page of await self.clients.matchAll({ includeUncontrolled: true })) page.postMessage({ saving: done, total: FILES.length });
  }));
}
/** Looks inside the copy: which files are there, and how big they are. */
async function inspect() {
  const cache = await caches.open(CACHE);
  const sizes = await Promise.all(FILES.map(async (file) => (await (await cache.match(file))?.blob())?.size));
  return { missing: FILES.filter((_, i) => sizes[i] === undefined), total: FILES.length, bytes: sizes.reduce((sum, n) => sum + (n ?? 0), 0) };
}

self.addEventListener('install', (e) => {
  // Every file or nothing: a half-saved version must never take over.
  e.waitUntil(saveFiles(FILES).catch(async (error) => { await caches.delete(CACHE); throw error; }));
});
self.addEventListener('activate', (e) => {
  // Other sites on the same github.io address share this storage, so only clear our own.
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', (e) => {
  if (e.data === 'update') self.skipWaiting();
  if (e.data === 'inspect') e.waitUntil(inspect().then((report) => e.ports[0].postMessage(report)));
  if (e.data === 'repair') {
    e.waitUntil(inspect().then(({ missing }) => saveFiles(missing)).catch(() => {}).then(inspect).then((report) => e.ports[0].postMessage(report)));
  }
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  const wanted = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then((cache) => cache.match(wanted, { ignoreSearch: true })).then((hit) => hit ?? fetch(e.request)));
});
