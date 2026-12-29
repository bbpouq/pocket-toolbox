// The only things kept on the device: language, favorites, recent tools, how often each suggested unit was picked (never the number), whether the offline tip was closed, and the marks on the ruler.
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
