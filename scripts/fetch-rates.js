// Gets the day's exchange rates from Frankfurter and writes them to rates.json, if they make sense next to the ones already there.
// Run: node scripts/fetch-rates.js [file] [--force] [--if-missing]. --force accepts a jump that is real; --if-missing does nothing when the file has every currency.
// Ends with an error, and leaves the file as it was, when the rates can't be fetched or look wrong.
import { readFile, rename, writeFile } from 'node:fs/promises';
import { CODES, CORE, readTable } from '../site/js/rates.js';

// Frankfurter blends the reference rates of central banks: frankfurter.dev/methodology. Only its v2 has the Taiwan dollar.
export const FROM = `https://api.frankfurter.dev/v2/rates?base=USD&quotes=${CODES.filter((code) => code !== 'USD').join(',')}`;
const DAY = 864e5, OLDEST = 14, JUMP = 0.15, SETTLED = 30;

const settled = (from, to) => Date.parse(to) - Date.parse(from) > SETTLED * DAY;
/**
 * Frankfurter's rows, [{ date, base, quote, rate }], as our table. Throws when one of the main currencies is missing or off.
 * Trouble with any other doesn't hold up the rest: it keeps the rate and day it had in the old table, for as long as that isn't too old, or is left out.
 */
export function toTable(rows, now = Date.now(), old = null, { force = false, warn = () => {} } = {}) {
  if (!Array.isArray(rows)) throw new Error('Not a list of rates');
  const found = new Map(rows.filter((r) => r?.base === 'USD').map((r) => [r.quote, r])), rates = { USD: 1 }, days = {};
  const read = (code) => {
    const row = found.get(code);
    if (!row) throw new Error(`No rate for ${code}`);
    if (!Number.isFinite(row.rate) || row.rate <= 0) throw new Error(`${code} is ${row.rate}`);
    const age = (now - Date.parse(row.date)) / DAY;
    if (!(age <= OLDEST && age > -1.5)) throw new Error(`${code} is from ${row.date}`);
    const before = old?.rates[code], moved = row.rate / before - 1;
    if (!CORE.includes(code) && before && !force && !settled(old.date, row.date) && Math.abs(moved) > JUMP) throw new Error(`${code} moved ${(moved * 100).toFixed(1)}%`);
    [rates[code], days[code]] = [row.rate, row.date];
  };
  for (const code of CODES.slice(1)) {
    try { read(code); } catch (error) {
      if (CORE.includes(code)) throw error;
      const day = old?.dates?.[code] ?? old?.date, keep = old?.rates[code] && (now - Date.parse(day)) / DAY <= OLDEST;
      if (keep) [rates[code], days[code]] = [old.rates[code], day];
      warn(`${error.message}. ${keep ? `Keeping the rate from ${day}` : 'Left out'}.`);
    }
  }
  const date = Object.values(days).sort().at(-1), dates = Object.fromEntries(Object.entries(days).filter(([, day]) => day !== date));
  const table = readTable({ base: 'USD', date, rates, dates });
  if (!table) throw new Error('The table doesn’t add up');
  return { source: 'Frankfurter (frankfurter.dev)', ...table };
}

/** Throws when the new table can't follow the old one: older, or a main currency that moved more than any of these does in a few days. */
export function compare(old, next, force = false) {
  if (!old) return;
  if (next.date < old.date) throw new Error(`The rates are from ${next.date}, older than ${old.date}`);
  // After a month without rates there is nothing to compare with.
  if (force || settled(old.date, next.date)) return;
  for (const code of CORE) {
    const moved = next.rates[code] / old.rates[code] - 1;
    if (Math.abs(moved) > JUMP) throw new Error(`${code} moved ${(moved * 100).toFixed(1)}% since ${old.date}. If that is real, run this with --force.`);
  }
}

/** Resolves to whether the file changed. */
export async function update(file, { get = fetch, now = Date.now(), force = false, ifMissing = false, warn = () => {} } = {}) {
  const old = await readFile(file, 'utf8').then((s) => readTable(JSON.parse(s))).catch(() => null);
  if (ifMissing && old && CODES.every((code) => old.rates[code])) return false;
  const response = await get(FROM, { signal: AbortSignal.timeout(30e3) });
  if (!response.ok) throw new Error(`Frankfurter answered ${response.status}`);
  const next = toTable(await response.json(), now, old, { force, warn });
  compare(old, next, force);
  const text = `${JSON.stringify(next, null, 1)}\n`;
  if (text === await readFile(file, 'utf8').catch(() => '')) return false;
  // Written beside it first, so that the file is never half there.
  await writeFile(`${file}.new`, text);
  await rename(`${file}.new`, file);
  return true;
}

if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), file = args.find((a) => !a.startsWith('--')) ?? new URL('../site/rates.json', import.meta.url).pathname;
  // A second try, for a server that was only busy.
  const attempt = () => update(file, { force: args.includes('--force'), ifMissing: args.includes('--if-missing'), warn: (text) => console.warn(`::warning::${text}`) });
  const changed = await attempt().catch(async (error) => { console.warn(`${error.message}. Trying once more.`); await new Promise((ok) => setTimeout(ok, 20e3)); return attempt(); });
  console.log(changed ? 'New rates.' : 'Nothing new.');
}
