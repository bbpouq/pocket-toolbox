// The only things kept on the device: language, favorites, recent tools, which suggested units were picked, how often, when, and for numbers of about what size (never the number itself), whether the offline tip was closed, the marks on the ruler, the exchange rates, and the currency picked last.
// What people type is never stored. The prefix keeps clear of other sites on the same github.io address.
const PREFIX = 'pocket-toolbox:';
export function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
}
export function forget(key) {
  try { localStorage.removeItem(PREFIX + key); } catch { /* Nothing was kept. */ }
}
export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* Private mode: carry on without it. */ }
}
