import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';
import { ask as whole } from '../site/js/ask/index.js';
import { getTool, runTool } from '../site/js/tools/index.js';
import { arrange, codesOf, currency, findableAs, money, setRates, spellings } from '../site/js/tools/currency.js';
import { CURRENCIES } from '../site/js/tools/currencies.js';
import { findUnits } from '../site/js/tools/units.js';
import { searchTools } from '../site/js/smart.js';
import { CODES, CORE, readTable } from '../site/js/rates.js';

const TABLE = readTable({ base: 'USD', date: '2026-12-28', rates: { USD: 1, EUR: 0.93573, GBP: 0.78237, JPY: 162.29, CNY: 6.683, TWD: 33.053, HKD: 7.8437, KRW: 1337.49, CAD: 1.4355, AUD: 1.537,
  CHF: 0.86481, MXN: 19.919, THB: 34.045, VND: 25986, SGD: 1.3004, INR: 93.14, MYR: 4.1626, IDR: 18434, PHP: 64.32, NZD: 1.8582, SEK: 10.5139, NOK: 9.9541, DKK: 6.9961, PLN: 4.1487, CZK: 22.928, HUF: 342.54, TRY: 51.621, AED: 3.6725, ZAR: 17.8023, BRL: 5.6614, ILS: 3.3172 } });
const fill = (text) => text.en.replace(/\{(\d)\}/g, (_, i) => text.args[i]);
/** The headline, or the choices, as one line of text. */
const ask = async (text, lastTarget) => {
  const r = await whole(text, { lastTarget });
  if (r.choices) return r.choices.map((c) => `${c.name} ${c.shown}`).join(' | ');
  if (r.notice) return fill(r.notice);
  const [{ inputs, rows: [lead] }] = r.answers;
  return inputs?.to ? `${lead.shown} ${inputs.to}` : `${lead.shown} ${lead.label?.en ?? lead.label ?? ''}`.trim();
};
const table = async (rows, last) => { for (const [text, expected] of rows) assert.equal(await ask(text, last), expected, text); };

test('money into another currency, however it is written', async () => {
  setRates(TABLE);
  await table([
    ['100 usd to cny', '668.30 CNY'], ['100usd to cny', '668.30 CNY'], ['$100 in yuan', '668.30 CNY'], ['100美元换人民币', '668.30 CNY'], ['100 美金兑人民币', '668.30 CNY'], ['100美元等于多少人民币？', '668.30 CNY'], ['100美元是多少日元', '16229 JPY'], ['一百美元换人民币', '668.30 CNY'],
    ['US$100 = €', '93.57 EUR'], ['100 usd eur', '93.57 EUR'], ['€100 usd', '106.87 USD'], ['100 euros into pounds', '83.61 GBP'], ['100 pounds to usd', '127.82 USD'], ['£20 to $', '25.56 USD'], ['1,000 yen to usd', '6.16 USD'], ['NT$1000 to usd', '30.25 USD'],
    ['HK$500 to cny', '426.01 CNY'], ['50000 won to usd', '37.38 USD'], ['100 usd to krw', '133749 KRW'], ['$100 CAD to usd', '69.66 USD'], ['100 A$ to CA$', '93.40 CAD'], ['100 usd to jpy', '16229 JPY'], ['0 usd to jpy', '0 JPY'], ['100 円 to usd', '0.62 USD'],
  ]);
  // Pounds stay a weight when no money is named.
  for (const text of ['100 pounds', '100 pounds to kg']) assert.equal((await whole(text)).answers[0].tool, 'weight');
  await table([['100 inr to usd', '1.07 USD'], ['100 usd to chf', '86.48 CHF'], ['100 wonders', 'Didn’t understand that.']]);
});

test('an amount alone goes to the currency picked last, or to the usual ones', async () => {
  setRates(TABLE);
  const four = '100 USD = 93.57 EUR | 100 USD = 78.24 GBP | 100 USD = 16229 JPY | 100 USD = 668.30 CNY';
  await table([['100 usd', four], ['$100', four], ['100 usd to', four], ['100 usd to c', four], ['100 usd to cn', four], ['100美元', four]]);
  await table([['100 usd', '668.30 CNY'], ['$100', '668.30 CNY'], ['100 usd to eur', '93.57 EUR'], ['100 eur', '714.20 CNY']], 'CNY');
  // The one picked last is the one typed.
  assert.match(await ask('100 cny', 'CNY'), /^100 CNY = 14\.96 USD \| 100 CNY = 14\.00 EUR/);
  const { choices } = await whole('100 usd');
  for (const { text, inputs } of choices) assert.equal((await whole(text)).answers[0].inputs.to, inputs.to);
});

test('$ is the US dollar, and ¥ could be yuan or yen', async () => {
  setRates(TABLE);
  await table([
    ['¥100', '100 CNY = 14.96 USD | 100 JPY = 0.62 USD'], ['100￥', '100 CNY = 14.96 USD | 100 JPY = 0.62 USD'], ['¥100 to $', '100 CNY = 14.96 USD | 100 JPY = 0.62 USD'], ['$100 to ¥', '100 USD = 668.30 CNY | 100 USD = 16229 JPY'],
    ['¥100 to jpy', '2428 JPY'], ['¥100 jpy to usd', '0.62 USD'], ['CN¥100 to usd', '14.96 USD'], ['¥1000 to cny', '41.18 CNY'], ['100 jpy to ¥', '4.12 CNY'],
  ]);
  await table([['¥100', '100 CNY = 14.00 EUR | 100 JPY = 0.58 EUR']], 'EUR');
});

test('a price can change its currency and its unit at once', async () => {
  setRates(TABLE);
  await table([
    ['¥7.8/L to $/gal', '7.8 CNY/L = 4.42 USD/gal | 7.8 JPY/L = 0.18 USD/gal'], ['7.8 cny/L to $/gal', '4.42 USD/gal'], ['7.8元/升 换成 $/gal', '4.42 USD/gal'], ['$3.50/gal to €/L', '0.87 EUR/L'], ['$3.50/gal to cny', '23.39 CNY/gal'], ['€2 per kg to $ per lb', '0.97 USD/lb'], ['$2/lb to ¥/kg', '2 USD/lb = 29.47 CNY/kg | 2 USD/lb = 716 JPY/kg'], ['$250/sq ft to €/m²', '2518.03 EUR/m²'],
  ]);
  for (const { text } of (await whole('¥7.8/L to $/gal')).choices) assert.match(await ask(text), /USD\/gal$/);
  // No exchange, no rate: as before.
  const same = await whole('$3.50/gal to $/L');
  assert.deepEqual([same.answers[0].rows[0].shown, same.codes, same.answers[0].note.en], ['0.92', undefined, 'The currency stays the same. No exchange rate is used.']);
});

test('a price that keeps its currency is as it was, with or without rates', async () => {
  for (const rates of [TABLE, null]) {
    setRates(rates);
    const { answers: [a], codes } = await whole('$3.50/gal');
    assert.deepEqual([a.rows[0].shown, a.rows[0].label.en, a.note.en, codes], ['$0.92', '/L', 'The currency stays the same. No exchange rate is used.', undefined]);
    assert.equal(await ask('¥8/L'), '¥30.28 /US gal');
    assert.equal(await ask('15% tip on $64'), '9.60 Tip');
    assert.equal(await ask('$3.50/gal to $/L'), '0.92 USD/L');
  }
});

test('without any rates it says to connect, and nothing breaks', async () => {
  setRates(null);
  for (const text of ['100 usd to cny', '$100', '¥100', '¥7.8/L to $/gal']) {
    const r = await whole(text);
    assert.equal(r.notice.en, 'Connect once to get exchange rates.');
    assert.ok(r.codes.length, text);
  }
  assert.deepEqual(await runTool('currency', { value: '100', unit: 'USD' }), []);
});

test('each currency has the decimals people expect', async () => {
  setRates(TABLE);
  for (const [amount, code, shown] of [[1234.5, 'USD', '1234.50'], [1234.5, 'JPY', '1235'], [999.4, 'KRW', '999'], [0.05, 'USD', '0.05'], [0.0007477, 'USD', '0.000748'], [0.1213, 'JPY', '0.121'], [0, 'EUR', '0.00'], [-5.005, 'EUR', '-5.01']]) assert.equal(money(amount, code), shown);
  const tool = getTool('currency');
  assert.deepEqual(tool.units.map((u) => u.v).sort(), [...CODES].sort());
  const { forward, back } = tool.scale({ unit: 'USD', to: 'JPY' });
  assert.equal(forward(100), 16229);
  assert.equal(Number(back(forward(7)).toFixed(9)), 7);
  const [lead, ...others] = await runTool('currency', { value: '100', unit: 'USD', to: 'TWD' });
  assert.deepEqual([lead.id, lead.value, others.length, lead.exact], ['TWD', '3305.30', 29, undefined]);
});

test('31 currencies, each with a code, an English and a Chinese name, and its usual sign', async () => {
  setRates(TABLE);
  assert.deepEqual(CURRENCIES.map((c) => c[0]).sort(), [...CODES].sort());
  assert.equal(CODES.length, 31);
  for (const [code, name] of CURRENCIES) for (const s of [code, code.toLowerCase(), name.en, name.zh]) assert.deepEqual(codesOf(s), [code], s);
  const signs = { 'Fr.': 'CHF', MX$: 'MXN', '฿': 'THB', '₫': 'VND', S$: 'SGD', '₹': 'INR', RM: 'MYR', Rp: 'IDR', '₱': 'PHP', NZ$: 'NZD', 'zł': 'PLN', 'Kč': 'CZK', '₺': 'TRY', 'د.إ': 'AED', R$: 'BRL', '₪': 'ILS' };
  for (const [sign, code] of Object.entries(signs)) {
    assert.deepEqual(codesOf(sign), [code], sign);
    for (const text of [`${sign}100 to usd`, `100 ${sign} to usd`]) assert.equal(await ask(text), `${money(100 / TABLE.rates[code], 'USD')} USD`, text);
  }
  await table([
    ['100 usd to thb', '3404.50 THB'], ['100 美元换泰铢', '3404.50 THB'], ['100 baht to usd', '2.94 USD'], ['500 泰铢换人民币', '98.15 CNY'], ['100 ringgit to sgd', '31.24 SGD'], ['100 zloty to eur', '22.55 EUR'], ['50 francs in dollars', '57.82 USD'], ['100 新币换人民币', '513.92 CNY'], ['$100 MXN to usd', '5.02 USD'], ['100 kronor to usd', '9.51 USD'],
    // Only next to money: ft is a length and R is nothing.
    ['5000 Ft to usd', '14.60 USD'], ['R200 to usd', '11.23 USD'],
  ]);
  assert.equal((await whole('10 ft')).answers[0].tool, 'length');
  assert.deepEqual(spellings.filter((s) => findUnits(s).length), []);
  assert.deepEqual(['thb', '泰铢', 'ringgit'].map((s) => searchTools(s)[0]?.id), ['currency', 'currency', 'currency']);
  assert.ok(!searchTools('real').some((x) => x.id === 'currency'));
});

test('kr, peso and other shared names list every currency they could be, and $ is still the US dollar', async () => {
  setRates(TABLE);
  await table([
    ['100 kr to usd', '100 SEK = 9.51 USD | 100 NOK = 10.05 USD | 100 DKK = 14.29 USD'], ['kr100', '100 SEK = 9.51 USD | 100 NOK = 10.05 USD | 100 DKK = 14.29 USD'], ['100 usd to kr', '100 USD = 1051.39 SEK | 100 USD = 995.41 NOK | 100 USD = 699.61 DKK'],
    ['100 pesos to usd', '100 MXN = 5.02 USD | 100 PHP = 1.55 USD'], ['100 usd to peso', '100 USD = 1991.90 MXN | 100 USD = 6432.00 PHP'], ['100 比索换美元', '100 MXN = 5.02 USD | 100 PHP = 1.55 USD'],
    ['100 克朗换美元', '100 SEK = 9.51 USD | 100 NOK = 10.05 USD | 100 DKK = 14.29 USD | 100 CZK = 4.36 USD'], ['$100 to thb', '3404.50 THB'], ['100 dollars to thb', '3404.50 THB'],
  ]);
});

test('dong, rupiah, yen, won and forint have no decimals, the others two', () => {
  for (const [amount, code, shown] of [[2598600.4, 'VND', '2598600'], [1843400.7, 'IDR', '1843401'], [34254.2, 'HUF', '34254'], [3404.5, 'THB', '3404.50'], [86.481, 'CHF', '86.48'], [1051.39, 'SEK', '1051.39']]) assert.equal(money(amount, code), shown);
});

test('the page puts the usual currencies and the ones used lately first, the rest by name', () => {
  const inEnglish = arrange(['THB', 'JPY', 'nonsense'], (l) => l.en, 'en');
  assert.deepEqual(inEnglish.first, ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'THB']);
  assert.deepEqual(inEnglish.rest.slice(0, 4), ['AUD', 'BRL', 'CAD', 'CZK']);
  assert.deepEqual([...inEnglish.first, ...inEnglish.rest].sort(), currency.units.map((u) => u.v).sort());
  assert.equal(arrange([], (l) => l.en, 'en').rest.length, 26);
  for (const s of ['thai baht', '泰铢', '฿', 'thb']) assert.ok(findableAs('THB').includes(s));
});

test('a currency without a rate is named by its code, whichever side it is on', async () => {
  const without = (code) => { const rates = { ...TABLE.rates }; delete rates[code]; return readTable({ ...TABLE, rates }); };
  setRates(without('VND'));
  for (const text of ['100 usd to vnd', '100 vnd to usd', '₫100 to usd', '100 usd to dong', '100 vnd', '100美元换越南盾', '100 vnd to eur', '$3/kg to vnd/kg']) assert.equal(await ask(text), 'No exchange rate for VND.', text);
  assert.equal(await ask('100 usd to thb'), '3404.50 THB');
  // The other one a shared name could be still has a rate.
  assert.equal(await ask('10000 盾换美元'), '0.54 USD');
  await assert.rejects(runTool('currency', { value: '1', unit: 'USD', to: 'VND' }), (e) => fill(e.text) === 'No exchange rate for VND.');
  assert.ok((await runTool('currency', { value: '1', unit: 'USD', to: 'EUR' })).every((o) => o.id !== 'VND'));
  setRates(TABLE);
  await table([
    ['100 usd to xyz', 'No exchange rate for XYZ.'], ['100 xyz to usd', 'No exchange rate for XYZ.'], ['$100 to rub', 'No exchange rate for RUB.'], ['100 rubles', 'No exchange rate for RUB.'], ['₽500 to usd', 'No exchange rate for RUB.'], ['100 usd to 卢布', 'No exchange rate for RUB.'], ['100 Argentine pesos to usd', 'No exchange rate for ARS.'], ['100 usd to egyptian pounds', 'No exchange rate for EGP.'],
    ['100 people to usd', 'Didn’t understand that.'],
  ]);
  setRates(null);
  await table([['100 usd to xyz', 'No exchange rate for XYZ.'], ['100 usd to vnd', 'Connect once to get exchange rates.']]);
});

test('a table kept by an earlier version still works for the currencies it has', async () => {
  const old = readTable({ ...TABLE, rates: Object.fromEntries(CORE.map((code) => [code, TABLE.rates[code]])) });
  setRates(old);
  await table([['100 usd to cny', '668.30 CNY'], ['100 usd to thb', 'No exchange rate for THB.'], ['100 usd', '100 USD = 93.57 EUR | 100 USD = 78.24 GBP | 100 USD = 16229 JPY | 100 USD = 668.30 CNY']]);
  setRates(TABLE);
});

test('money that ends in “to” lists the usual currencies, the one picked last first', async () => {
  setRates(TABLE);
  await table([['100 usd to', '100 USD = 3404.50 THB | 100 USD = 93.57 EUR | 100 USD = 78.24 GBP | 100 USD = 16229 JPY']], 'THB');
  await table([['100 eur to', '100 EUR = 106.87 USD | 100 EUR = 83.61 GBP | 100 EUR = 17344 JPY | 100 EUR = 714.20 CNY']]);
});
