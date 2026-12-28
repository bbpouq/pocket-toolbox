// The only things kept on the device: language, favorites, recent tools, which groups of tools are open, how often each suggested unit was picked (never the number), whether the offline tip was closed, the marks on the ruler and its true size.
// What people type is never stored. The prefix keeps clear of other sites on the same github.io address.
const PREFIX = 'pocket-toolbox:';
export function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key)) ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* Private mode: carry on without it. */ }
}
