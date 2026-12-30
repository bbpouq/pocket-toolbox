import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';
import { ask } from '../site/js/ask/index.js';
import { guessesFor, guessOrder } from '../site/js/ask/guesses.js';
import { writeOut } from '../site/js/ask/shorthand.js';
import { runTool } from '../site/js/tools/index.js';
import { setRates, spellings } from '../site/js/tools/currency.js';
import { namesOf, unitTools } from '../site/js/tools/units.js';

setRates({ base: 'USD', date: '2026-12-28', dates: {}, rates: { USD: 1, EUR: 0.5, GBP: 0.25, JPY: 100, CNY: 5, AUD: 2, ZAR: 20 } });
const lead = async (text) => { const r = await ask(text); return r.answers[0]?.rows[0].shown ?? r.choices?.map((c) => `${c.name} ${c.shown}`)[0] ?? r.notice?.en; };

test('K, M, B and T beside a currency are thousands and more', async () => {
  for (const [text, shown] of [
    ['11M AUD', '11M AUD = 5500000.00 USD'], ['11m aud', '11m AUD = 5500000.00 USD'], ['11 M AUD', '11 M AUD = 5500000.00 USD'], ['11 million aud', '11 million AUD = 5500000.00 USD'], ['$11M', '11M USD = 5500000.00 EUR'],
    ['$11M to eur', '5500000.00'], ['AUD 11M to usd', '5500000.00'], ['A$1.5bn to usd', '750000000.00'], ['50k usd to cny', '250000.00'], ['2T yen to usd', '20000000000.00'], ['1.5 billion yen to usd', '15000000.00'], ['3 mil usd to eur', '1500000.00'], ['1,5M usd to eur', '750000.00'],
    ['1100万澳元换美元', '5500000.00'], ['3亿日元换美元', '3000000.00'], ['R5M to usd', '250000.00'], ['1M pounds to usd', '4000000.00'], ['15% tip on $1.2k', '180.00'], ['$1M/acre to $/m2', '247.11'],
  ]) assert.equal(await lead(text), shown, text);
  assert.equal((await ask('11M rub')).notice.args[0], 'RUB');
});

test('a choice keeps the amount as it was typed, and reads back the same', async () => {
  const { choices } = await ask('11M AUD');
  assert.deepEqual([choices[0].text, choices[0].inputs.value], ['11M AUD to USD', '11000000']);
  for (const { text, inputs } of choices) assert.deepEqual((await ask(text)).answers[0].inputs, inputs, text);
});

test('million and thousand work with any unit, K and M where they can’t be a unit themselves', async () => {
  for (const [text, shown] of [['2 million ft to miles', '378.79'], ['10k lb', '4535.92'], ['10k ft to m', '3048'], ['10k in to cm', '25400'], ['5M gallons', '18927058.92'], ['5M ft to miles', '946.97'], ['20% of 5 million', '1000000'], ['10k ft to', '10k ft = 3048 m']]) assert.equal(await lead(text), shown, text);
  assert.equal((await ask('2 million killograms')).corrected, '2 million kilograms');
  const { guesses } = guessesFor('50 million', guessOrder({}));
  assert.deepEqual([guesses.length, guesses[1].text, guesses[1].inputs.value], [4, '50 million in', '50000000']);
  assert.deepEqual(await ask('1700 million'), { answers: [], tools: [], encoders: [] });
});

test('meters, kelvins and bytes stay what they were', async () => {
  for (const text of ['11M', '11m', '10 m', '10 m to ft', '300K', '300K to c', '300K in f', '5 kr', '5 t', '2B', '100 krw', '100 mxn', '100 try', '5 m2', '$5/m to $/ft', '5M people', 'M 5', '$5 m2', '1万2千']) assert.equal(writeOut(text), null, text);
  // No unit and no currency has a name that starts with one of the letters and goes on as another name.
  const names = [...spellings, ...unitTools.flatMap((tool) => tool.units.flatMap((u) => namesOf(tool.id, u.v)))];
  for (const name of names) for (const text of [`5 ${name}`, `5${name}`]) assert.equal(writeOut(text), null, text);
});

test('the box on the currency page takes them too', async () => {
  for (const value of ['11M', '11 million', '11000k', '11,000,000']) assert.equal((await runTool('currency', { value, unit: 'AUD', to: 'USD' }))[0].shown, '5500000.00', value);
  await assert.rejects(runTool('length', { value: '11M', unit: 'ft', to: 'm' }));
});
