// Keeps track of whether the whole app is saved on this device, by asking the service worker to look.

const ANSWER_LIMIT = 10000;

/**
 * status: { state, online, saved, total, bytes, reason }
 *   state is 'saving', 'saved' (every file is there), 'missing' (some or none are) or 'unavailable' (this browser can't).
 *   reason says why files are missing, when that is known: 'space' or 'connection'.
 * onChange runs after each change. onUpdate(accept) runs when a newer version is ready; accept() switches to it.
 */
export function createOffline({ onChange, onUpdate }) {
  const sw = window.isSecureContext ? navigator.serviceWorker : undefined;
  const status = { state: sw ? 'saving' : 'unavailable', online: navigator.onLine, saved: 0, total: 0, bytes: 0 };
  let registration, failed;
  const whyMissing = () => (failed === 'space' ? 'space' : failed && !navigator.onLine ? 'connection' : undefined);
  /** Asks the browser not to clear the copy when space runs short. It may say no, and nothing is promised either way. */
  const askToKeep = async () => { try { if (!await navigator.storage.persisted()) await navigator.storage.persist(); } catch { /* Not every browser can. */ } };
  const change = (next) => { Object.assign(status, next); onChange(); };

  function question(message) {
    return new Promise((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      const timer = setTimeout(() => reject(new Error('No answer from the service worker')), ANSWER_LIMIT);
      port1.onmessage = ({ data }) => { clearTimeout(timer); resolve(data); };
      registration.active.postMessage(message, [port2]);
    });
  }
  async function report(message) {
    if (!registration?.active) return;
    try {
      const { missing, total, bytes } = await question(message);
      if (!missing.length) failed = undefined;
      change({ state: missing.length ? 'missing' : 'saved', saved: total - missing.length, total, bytes, reason: missing.length ? whyMissing() : undefined });
      if (!missing.length) askToKeep();
    } catch { change({ state: 'missing', saved: 0, reason: whyMissing() }); }
  }

  /** Resolves when a first install finishes, rejects when it fails. */
  const settled = (worker) => new Promise((resolve, reject) => {
    const look = () => { if (worker.state === 'activated') resolve(); if (worker.state === 'redundant') reject(new Error('Saving failed')); };
    worker.addEventListener('statechange', look);
    look();
  });
  async function install() {
    failed = undefined;
    change({ state: 'saving', saved: 0, reason: undefined });
    try {
      registration = await sw.register('sw.js');
      if (!registration.active) await settled(registration.installing ?? registration.waiting);
      await report('inspect');
      return true;
    } catch (e) {
      console.warn('The app could not be saved for offline use.', e);
      // A browser that forbids saving outright says so with a SecurityError; anything else is worth another try.
      change({ state: e.name === 'SecurityError' ? 'unavailable' : 'missing', saved: 0, reason: whyMissing() });
      return false;
    }
  }
  function watchForUpdates() {
    const offer = (worker) => onUpdate(() => {
      sw.addEventListener('controllerchange', () => location.reload(), { once: true });
      worker.postMessage('update');
    });
    if (registration.waiting && sw.controller) offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const next = registration.installing;
      next.addEventListener('statechange', () => { if (next.state === 'installed' && sw.controller) offer(next); });
    });
  }

  return {
    status,
    async start() {
      for (const type of ['online', 'offline']) addEventListener(type, () => change({ online: navigator.onLine }));
      if (!sw) return;
      // Later versions save quietly in the background, so progress only counts while the first copy is being made.
      sw.addEventListener('message', ({ data }) => { if (data.failed) failed = data.failed; if (data.saving && status.state === 'saving') change({ saved: data.saving, total: data.total }); });
      if (await install()) watchForUpdates();
    },
    check: () => report('inspect'),
    async repair() {
      if (!registration?.active) { if (await install()) watchForUpdates(); return; }
      failed = undefined;
      change({ state: 'saving' });
      await report('repair');
    },
  };
}
