// Exchange rates: where they come from, how they are kept on this device, and when to look for newer ones.
// The page asks this site for the whole table and nothing else, so what someone typed never leaves the device.

/** To move the rates elsewhere, change the address, how often to look, and connect-src in index.html if it is another site. */
export const SOURCE = { url: new URL('../rates.json', import.meta.url).href, every: 60 * 60e3 };
/** Without any of these a table is no good. */
export const CORE = ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'TWD', 'HKD', 'KRW', 'CAD', 'AUD'];
/** These came later or may be missing for a day: a table without them still works for the rest. */
export const CODES = [...CORE, 'CHF', 'MXN', 'THB', 'VND', 'SGD', 'INR', 'MYR', 'IDR', 'PHP', 'NZD', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'TRY', 'AED', 'ZAR', 'BRL', 'ILS'];
const DAY = 864e5, RETRY = 60e3, PATIENCE = 15e3;

/**
 * A table as the page uses it, or null if anything about it is off: { base, date, rates: { EUR: 0.93, … }, dates? }.
 * A rate is how much of the currency one unit of base buys. date is the day the source gives for the rates; dates holds the
 * currencies whose rate is from another day.
 */
export function readTable(data) {
  const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));
  if (!data || data.base !== 'USD' || !isDay(data.date) || typeof data.rates !== 'object' || !data.rates) return null;
  const there = CODES.filter((code) => code in data.rates);
  if (!CORE.every((code) => there.includes(code)) || !there.every((code) => Number.isFinite(data.rates[code]) && data.rates[code] > 0) || data.rates.USD !== 1) return null;
  const dates = Object.fromEntries(Object.entries(data.dates ?? {}).filter(([code, day]) => there.includes(code) && isDay(day)));
  return { base: 'USD', date: data.date, rates: Object.fromEntries(there.map((code) => [code, data.rates[code]])), ...(Object.keys(dates).length && { dates }) };
}

/** The day of the oldest rate that went into an answer. */
export const dayOf = (table, codes = []) => codes.filter((code) => code !== table.base).map((code) => table.dates?.[code] ?? table.date).sort()[0] ?? table.date;
export const isOld = (day, now = Date.now()) => now - Date.parse(day) > 4 * DAY;
/** Whether a day hasn't begun yet where the user is. The banks of Asia and Europe are ahead of America. */
export const isAhead = (day, now = new Date()) => day > [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/**
 * Keeps the table. load(key) and save(key, value) reach this device's storage, get is fetch, isOnline says whether to bother.
 * onChange runs when there is something new to show: a table, or the start or end of a look for one.
 */
export function createRates({ load, save, get = (...args) => fetch(...args), isOnline = () => navigator.onLine, now = Date.now, onChange = () => {}, source = SOURCE }) {
  const kept = load('rates', null);
  let table = readTable(kept?.table), checked = table && Number.isFinite(kept.checked) ? kept.checked : 0, tried = -Infinity, busy = null, failed = false;

  async function look() {
    tried = now();
    const response = await get(source.url, { cache: 'no-cache', credentials: 'omit', signal: AbortSignal.timeout(PATIENCE) });
    const next = response.ok ? readTable(await response.json()) : null;
    if (!next) throw new Error(`No usable rates (${response.status})`);
    // A copy somewhere on the way may be older than ours.
    if (!table || next.date >= table.date) table = next;
    checked = now();
    save('rates', { table, checked });
  }
  return {
    get table() { return table; },
    get busy() { return Boolean(busy); },
    /** Whether the last look came back empty-handed. What was there before is kept. */
    get failed() { return failed; },
    /** Looks for newer rates now. Resolves to whether that worked. */
    refresh() {
      busy ??= look().then(() => { failed = false; return true; }, () => { failed = true; return false; }).finally(() => { busy = null; onChange(); });
      return busy;
    },
    /** Looks for newer rates if the last look was a while ago. After a failure it waits a little, not the whole time. */
    keepFresh() {
      const since = now() - checked;
      if (!busy && isOnline() && (since > source.every || since < 0) && now() - tried > RETRY) this.refresh();
    },
  };
}
