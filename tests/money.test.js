import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';
import { ask as whole } from '../site/js/ask/index.js';
import { getTool, runTool } from '../site/js/tools/index.js';
import { money, setRates } from '../site/js/tools/currency.js';
import { CODES, readTable } from '../site/js/rates.js';

const TABLE = readTable({ base: 'USD', date: '2026-12-28', rates: { USD: 1, EUR: 0.93573, GBP: 0.78237, JPY: 162.29, CNY: 6.683, TWD: 33.053, HKD: 7.8437, KRW: 1337.49, CAD: 1.4355, AUD: 1.537 } });
/** The headline, or the choices, as one line of text. */
const ask = async (text, lastTarget) => {
  const r = await whole(text, { lastTarget });
  if (r.choices) return r.choices.map((c) => `${c.name} ${c.shown}`).join(' | ');
  if (r.notice) return r.notice.en;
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
  await table([['100 inr to usd', 'No exchange rate for that currency.'], ['100 usd to chf', 'No exchange rate for that currency.'], ['100 wonders', 'Didn’t understand that.']]);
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
  assert.deepEqual([lead.id, lead.value, others.length, lead.exact], ['TWD', '3305.30', 8, undefined]);
});
