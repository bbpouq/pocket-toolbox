// Keeps a full copy of the app on the device. VERSION is stamped on each deploy from what is in the files below, and a new one is what
// triggers an update. rates.json is not one of them: it changes daily, and the page keeps its own copy (see js/rates.js).
const VERSION = 'dev';
const PREFIX = 'pocket-toolbox-';
const CACHE = PREFIX + VERSION;
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'js/ask/calculator.js', 'js/ask/chinese.js', 'js/ask/clock.js', 'js/ask/everyday.js', 'js/ask/index.js', 'js/ask/lengths.js', 'js/ask/guesses.js', 'js/ask/money.js', 'js/ask/price.js', 'js/ask/rank.js', 'js/ask/shorthand.js', 'js/ask/size.js', 'js/ask/typos.js', 'js/ask/unit-odds.js',
  'js/app.js', 'js/converter.js', 'js/currency-names.js', 'js/dom.js', 'js/glyphs.js', 'js/i18n.js', 'js/install.js', 'js/language.js', 'js/languages-menu.js', 'js/offline.js', 'js/picker.js', 'js/rates.js', 'js/ruler.js', 'js/runner.js', 'js/smart.js', 'js/store.js', 'js/tape.js', 'js/worker.js',
  'js/tools/currencies.js', 'js/tools/currency.js', 'js/tools/encode.js', 'js/tools/index.js', 'js/tools/kit.js', 'js/tools/numbers.js', 'js/tools/qr.js', 'js/tools/secure.js', 'js/tools/text.js', 'js/tools/time.js', 'js/tools/units.js',
  'js/lang/es.js', 'js/lang/pt.js', 'js/lang/fr.js', 'js/lang/de.js', 'js/lang/nl.js', 'js/lang/tr.js', 'js/lang/ru.js', 'js/lang/ar.js',
  'js/lang/he.js', 'js/lang/ur.js', 'js/lang/hi.js', 'js/lang/bn.js', 'js/lang/ne.js', 'js/lang/id.js', 'js/lang/ms.js', 'js/lang/tl.js',
  'js/lang/ja.js', 'js/lang/ko.js', 'js/lang/it.js', 'js/lang/zh-tw.js', 'js/lang/pl.js', 'js/lang/cs.js', 'js/lang/sk.js', 'js/lang/sv.js',
  'js/lang/no.js', 'js/lang/da.js', 'js/lang/fi.js', 'js/lang/el.js', 'js/lang/hu.js', 'js/lang/ro.js', 'js/lang/bg.js', 'js/lang/sr.js',
  'js/lang/hr.js', 'js/lang/sl.js', 'js/lang/mk.js', 'js/lang/sq.js', 'js/lang/lt.js', 'js/lang/lv.js', 'js/lang/et.js', 'js/lang/az.js',
  'js/lang/th.js', 'js/lang/fa.js', 'js/lang/uk.js', 'js/lang/vi.js', 'js/lang/mn.js', 'js/lang/ka.js', 'js/lang/am.js',
  'fonts/Regular.woff', 'fonts/Medium.woff', 'fonts/Bold.woff',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable.png',
];

/** Fetches files into this version's copy, telling open pages how far along it is. */
async function tell(message) { for (const page of await self.clients.matchAll({ includeUncontrolled: true })) page.postMessage(message); }
async function saveFiles(files, done = FILES.length - files.length) {
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(files.map(async (file) => {
      await cache.add(new Request(file, { cache: 'reload' }));
      done++;
      await tell({ saving: done, total: FILES.length });
    }));
  } catch (error) {
    // The page can't see why saving failed, so say it.
    await tell({ failed: error.name === 'QuotaExceededError' ? 'space' : 'files' });
    throw error;
  }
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
