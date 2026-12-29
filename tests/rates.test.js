import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CODES, CORE, createRates, dayOf, isAhead, isOld, readTable } from '../site/js/rates.js';
import { compare, FROM, toTable, update } from '../scripts/fetch-rates.js';
import { versionOf } from '../scripts/stamp-version.js';

const RATES = { USD: 1, EUR: 0.93573, GBP: 0.78237, JPY: 162.29, CNY: 6.683, TWD: 33.053, HKD: 7.8437, KRW: 1337.49, CAD: 1.4355, AUD: 1.537,
  CHF: 0.86481, MXN: 19.919, THB: 34.045, VND: 25986, SGD: 1.3004, INR: 93.14, MYR: 4.1626, IDR: 18434, PHP: 64.32, NZD: 1.8582, SEK: 10.5139, NOK: 9.9541, DKK: 6.9961, PLN: 4.1487, CZK: 22.928, HUF: 342.54, TRY: 51.621, AED: 3.6725, ZAR: 17.8023, BRL: 5.6614, ILS: 3.3172 };
const at = (date, change = {}) => ({ base: 'USD', date, rates: { ...RATES, ...change } });
const NOW = Date.parse('2026-12-28T17:00:00Z'), HOUR = 36e5;
const answer = (body, status = 200) => ({ ok: status === 200, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body) });

/** A device: what it keeps, whether it is connected, and what the site answers. */
function device({ kept = {}, online = true, reply = () => answer(at('2026-12-28')) } = {}) {
  const d = { kept, online, reply, time: NOW, asked: [], drawn: 0 };
  d.rates = createRates({
    load: (key, fallback) => d.kept[key] ?? fallback, save: (key, value) => { d.kept[key] = JSON.parse(JSON.stringify(value)); }, get: async (...args) => { d.asked.push(args); return d.reply(); },
    isOnline: () => d.online, now: () => d.time, onChange: () => { d.drawn++; }, source: { url: 'https://here/rates.json', every: HOUR },
  });
  return d;
}

test('connected: the whole table is fetched from this site, kept, and looked for again after an hour', async () => {
  const d = device();
  assert.equal(d.rates.table, null);
  assert.equal(await d.rates.refresh(), true);
  assert.equal(d.rates.table.rates.CNY, 6.683);
  assert.equal(d.kept.rates.table.date, '2026-12-28');
  // The address is all that is sent.
  assert.equal(d.asked[0][0], 'https://here/rates.json');
  assert.deepEqual(Object.keys(d.asked[0][1]).sort(), ['cache', 'credentials', 'signal']);
  d.rates.keepFresh();
  d.time += 59 * 60e3;
  d.rates.keepFresh();
  assert.equal(d.asked.length, 1);
  d.time += 2 * 60e3;
  d.reply = () => answer(at('2026-12-29', { CNY: 6.7 }));
  d.rates.keepFresh();
  assert.equal(d.rates.table.rates.CNY, 6.683);
  await d.rates.refresh();
  assert.equal(d.asked.length, 2);
  assert.equal(d.rates.table.rates.CNY, 6.7);
});

test('offline: what was kept is there at once, and nothing is asked', () => {
  const d = device({ online: false, kept: { rates: { table: at('2026-12-20'), checked: NOW - 200 * HOUR } } });
  assert.equal(d.rates.table.date, '2026-12-20');
  d.rates.keepFresh();
  assert.equal(d.asked.length, 0);
});

test('never connected: no table, and no made-up one', async () => {
  const d = device({ online: false, reply: () => { throw new TypeError('Failed to fetch'); } });
  assert.equal(d.rates.table, null);
  assert.equal(await d.rates.refresh(), false);
  assert.equal(d.rates.table, null);
  assert.deepEqual(d.kept, {});
});

test('old rates are told apart by the day of the source, not of the download', () => {
  assert.equal(isOld('2026-12-28', NOW), false);
  assert.equal(isOld('2026-12-25', NOW), false);
  assert.equal(isOld('2026-12-24', NOW), true);
  const table = readTable({ ...at('2026-12-28'), dates: { TWD: '2026-12-24' } });
  assert.equal(dayOf(table, ['USD', 'CNY']), '2026-12-28');
  assert.equal(dayOf(table, ['TWD', 'CNY']), '2026-12-24');
});

test('a damaged file is not used, whatever is wrong with it', async () => {
  for (const body of ['', '{', 'null', '[]', '{}', '<!DOCTYPE html>', JSON.stringify(at('2026-13-40')), JSON.stringify(at('soon')), JSON.stringify(at('2026-12-28', { CNY: 0 })), JSON.stringify(at('2026-12-28', { CNY: '6.7' })), JSON.stringify(at('2026-12-28', { CNY: undefined })), JSON.stringify(at('2026-12-28', { USD: 2 })), JSON.stringify({ ...at('2026-12-28'), base: 'EUR' })]) {
    const d = device({ kept: { rates: { table: at('2026-12-27'), checked: 0 } }, reply: () => answer(body) });
    assert.equal(await d.rates.refresh(), false, body);
    assert.deepEqual([d.rates.failed, d.rates.table.date, d.kept.rates.table.date], [true, '2026-12-27', '2026-12-27'], body);
  }
  // Damaged on this device: as if there were none.
  for (const rates of ['x', 5, {}, { table: {} }, { table: at('2026-12-28', { EUR: null }), checked: 1 }]) assert.equal(device({ kept: { rates } }).rates.table, null);
});

test('a failed refresh keeps the old table, says so, and waits a little before the next', async () => {
  const kept = { rates: { table: at('2026-12-27'), checked: NOW - 2 * HOUR } };
  for (const reply of [() => { throw new TypeError('Failed to fetch'); }, () => answer({}, 404), () => answer({}, 500)]) {
    const d = device({ kept: structuredClone(kept), reply });
    assert.equal(await d.rates.refresh(), false);
    assert.deepEqual([d.rates.failed, d.rates.busy, d.rates.table.date, d.drawn], [true, false, '2026-12-27', 1]);
    d.rates.keepFresh();
    assert.equal(d.asked.length, 1);
    d.time += 61e3;
    d.reply = () => answer(at('2026-12-28'));
    d.rates.keepFresh();
    await d.rates.refresh();
    assert.deepEqual([d.rates.failed, d.rates.table.date, d.asked.length], [false, '2026-12-28', 2]);
  }
  // An older copy from somewhere on the way doesn't replace a newer one.
  const d = device({ kept: { rates: { table: at('2026-12-28'), checked: 0 } }, reply: () => answer(at('2026-12-26')) });
  assert.equal(await d.rates.refresh(), true);
  assert.equal(d.rates.table.date, '2026-12-28');
});

test('two days of new rates don’t change the version, and a change to the app does', () => {
  const site = mkdtempSync(join(tmpdir(), 'site-'));
  cpSync(fileURLToPath(new URL('../site', import.meta.url)), site, { recursive: true });
  rmSync(join(site, 'rates.json'), { force: true });
  const version = versionOf(site);
  for (const day of ['2026-12-28', '2026-12-29']) {
    writeFileSync(join(site, 'rates.json'), JSON.stringify(at(day)));
    assert.equal(versionOf(site), version);
  }
  writeFileSync(join(site, 'style.css'), `${readFileSync(join(site, 'style.css'))}\n`);
  assert.notEqual(versionOf(site), version);
  rmSync(site, { recursive: true });
  assert.doesNotMatch(readFileSync(new URL('../site/sw.js', import.meta.url), 'utf8').split('const FILES')[1], /rates\.json/);
});

const rows = (date, change = {}) => CODES.slice(1).map((quote) => ({ date, base: 'USD', quote, rate: { ...RATES, ...change }[quote] }));
test('the daily run writes good rates and leaves the file alone otherwise', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rates-')), file = join(dir, 'rates.json'), read = () => JSON.parse(readFileSync(file));
  const run = (body, more) => update(file, { get: async (url) => { assert.equal(url, FROM); return typeof body === 'number' ? answer({}, body) : answer(body); }, now: NOW, ...more });
  await assert.rejects(run(500), /500/);
  assert.throws(read);
  assert.equal(await run(rows('2026-12-27')), true);
  assert.deepEqual(readTable(read()), at('2026-12-27'));
  assert.equal(await run(rows('2026-12-27')), false);
  const good = readFileSync(file, 'utf8');
  for (const [body, why] of [
    [503, /503/], [{}, /list/], [[], /EUR/], [rows('2026-12-28').slice(1), /EUR/], [rows('2026-12-28', { TWD: 0 }), /TWD/], [rows('2026-12-28', { JPY: null }), /JPY/], [rows('2026-12-01'), /from 2026-12-01/], [rows('2027-01-15'), /from 2027/], [rows('2026-12-26'), /older/], [rows('2026-12-28', { KRW: 1.3 }), /KRW moved/],
  ]) { await assert.rejects(run(body), why); assert.equal(readFileSync(file, 'utf8'), good); }
  await assert.rejects(update(file, { get: async () => { throw new TypeError('fetch failed'); }, now: NOW }), /fetch failed/);
  assert.equal(await run(rows('2026-12-28', { KRW: 1600 }), { force: true }), true);
  assert.equal(read().rates.KRW, 1600);
  assert.equal(read().source, 'Frankfurter (frankfurter.dev)');
  // One currency from an earlier day keeps its own date.
  const mixed = toTable(rows('2026-12-28').map((r) => (r.quote === 'TWD' ? { ...r, date: '2026-12-25' } : r)), NOW);
  assert.deepEqual([mixed.date, mixed.dates], ['2026-12-28', { TWD: '2026-12-25' }]);
  assert.doesNotThrow(() => compare(at('2026-01-01', { KRW: 900 }), at('2026-12-28')));
  rmSync(dir, { recursive: true });
});

test('a day that hasn’t begun here yet is told apart', () => {
  const evening = new Date(2026, 11, 28, 23, 14);
  assert.deepEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2027-01-01'].map((day) => isAhead(day, evening)), [false, false, true, true]);
  assert.equal(isAhead('2026-01-02', new Date(2026, 0, 1)), true);
});

test('newer currencies may be missing from a table, but not broken in it', () => {
  const only = (codes) => Object.fromEntries(codes.map((code) => [code, RATES[code]]));
  assert.deepEqual(Object.keys(readTable({ ...at('2026-12-28'), rates: only(CORE) }).rates), CORE);
  assert.equal(readTable({ ...at('2026-12-28'), rates: only(CODES.filter((code) => code !== 'CNY')) }), null);
  for (const rate of [0, -1, null, '34', NaN]) assert.equal(readTable(at('2026-12-28', { THB: rate })), null);
});

test('trouble with one of the newer currencies doesn’t hold up the others', async () => {
  const old = at('2026-12-27'), warnings = [], warn = (text) => warnings.push(text), make = (list, before = old, more) => toTable(list, NOW, before, { warn, ...more });
  // Missing today: yesterday's rate stays, with its day.
  const gone = make(rows('2026-12-28', { CNY: 6.7 }).filter((r) => r.quote !== 'THB'));
  assert.deepEqual([gone.rates.CNY, gone.rates.THB, gone.dates], [6.7, 34.045, { THB: '2026-12-27' }]);
  // A leap is not believed, unless told to.
  const leap = rows('2026-12-28', { TRY: 90 });
  assert.deepEqual([make(leap).rates.TRY, make(leap).dates, make(leap, old, { force: true }).rates.TRY], [51.621, { TRY: '2026-12-27' }, 90]);
  // With nothing to fall back on, or only something too old, it is left out.
  assert.equal(make(rows('2026-12-28', { VND: 0 }), null).rates.VND, undefined);
  assert.equal(make(rows('2026-12-28').filter((r) => r.quote !== 'THB'), { ...old, dates: { THB: '2026-12-01' } }).rates.THB, undefined);
  assert.match(warnings[0], /THB\. Keeping the rate from 2026-12-27/);
});

test('a new version gets rates for its new currencies at once, and otherwise leaves the file alone', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rates-')), file = join(dir, 'rates.json');
  let asked = 0;
  const run = () => update(file, { ifMissing: true, now: NOW, get: async () => { asked++; return answer(rows('2026-12-28')); } });
  writeFileSync(file, JSON.stringify({ ...at('2026-12-28'), rates: Object.fromEntries(CORE.map((code) => [code, RATES[code]])) }));
  assert.equal(await run(), true);
  assert.equal(JSON.parse(readFileSync(file)).rates.THB, 34.045);
  assert.equal(await run(), false);
  assert.equal(asked, 1);
  rmSync(dir, { recursive: true });
});
