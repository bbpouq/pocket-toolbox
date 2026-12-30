// How amounts are read where the language matters: mil, dots between thousands, and targets that don't fit.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';
globalThis.document ??= { documentElement: {} };
const { ask } = await import('../site/js/ask/index.js');
const { guessesFor, guessOrder } = await import('../site/js/ask/guesses.js');
const { languages, useLanguage } = await import('../site/js/language.js');
const { formatNumber, grouped, parseMoney, parseNumber, plainDigits, present } = await import('../site/js/tools/kit.js');
const { money, setRates } = await import('../site/js/tools/currency.js');
const { runTool } = await import('../site/js/tools/index.js');
const { toRuler } = await import('../site/js/tools/units.js');

setRates({ base: 'USD', date: '2026-12-28', dates: {}, rates: { USD: 1, EUR: 0.5, GBP: 0.25, JPY: 100, CNY: 5, AUD: 2, VND: 25000, SEK: 10, ILS: 4 } });
const fill = (text) => text.en.replace(/\{(\d)\}/g, (_, i) => text.args[i]);
const list = (text) => guessesFor(text, guessOrder({})).guesses;
/** The answer as "2 Miles", the first choice as "3 mil USD = 1 EUR", or the notice. */
async function said(text) {
  const { answers: [a], choices, notice } = await ask(text);
  return a ? [a.rows[0].shown, a.rows[0].label?.en].filter(Boolean).join(' ') : choices ? `${choices[0].name} ${choices[0].shown}` : fill(notice);
}
const inLanguages = async (codes, run) => { try { for (const code of codes) { await useLanguage(code); await run(code); } } finally { await useLanguage('en'); } };
const table = (codes, rows) => inLanguages(codes, async (code) => { for (const [text, expected] of rows) assert.equal(await said(text), expected, `${code}: ${text}`); });

test('mil is a thousand in Spanish and Portuguese, and a million beside money everywhere else', async () => {
  await table(['es', 'pt'], [['5 mil usd', '5 mil USD = 2500.00 EUR'], ['5 mil usd to eur', '2500.00 Euro'], ['$5 mil to eur', '2500.00 Euro'], ['5 mil km', '3106.86 Miles'], ['5 mil km to m', '5000000 Meters'], ['3 mil usd to eur', '1500.00 Euro'], ['3 million usd to eur', '1500000.00 Euro']]);
  await table(['en', 'de', 'fr', 'zh'], [['3 mil usd', '3 mil USD = 1500000.00 EUR'], ['3 mil usd to eur', '1500000.00 Euro'], ['$3 mil to eur', '1500000.00 Euro']]);
  await inLanguages(['es', 'pt'], () => {
    assert.equal(parseMoney('5 mil'), 5000);
    // Words that only begin with it.
    for (const text of ['5 milímetros', '5 milhas', '5 millas']) assert.notEqual(list(text)[0]?.inputs.value, '5000', text);
  });
  assert.equal(parseMoney('5 mil'), 5000000);
});

test('the box on the currency page reads mil the same way', async () => {
  const eur = async () => (await runTool('currency', { value: '5 mil', unit: 'USD', to: 'EUR' }))[0].shown;
  await inLanguages(['es', 'pt'], async () => assert.equal(await eur(), '2500.00'));
  await inLanguages(['en', 'de'], async () => assert.equal(await eur(), '2500000.00'));
});

test('mil is a thickness of a thousandth of an inch', async () => {
  await table(['en', 'de', 'fr'], [['6 mil', '0.152 Millimeters'], ['6 mil to mm', '0.1524 Millimeters'], ['6 mils to mm', '0.1524 Millimeters'], ['20 mil to in', '0.02 Inches'], ['6 thou', '0.152 Millimeters'], ['1 in to mil', '1000 Mils (thou)']]);
  assert.equal((await runTool('length', { value: '1', unit: 'mil', to: 'mm' }))[0].value, '0.0254');
  // In Spanish and Portuguese only the other name is left for it.
  await table(['es', 'pt'], [['6 thou', '0.152 Millimeters'], ['6 thou to mm', '0.1524 Millimeters']]);
  await inLanguages(['es', 'pt'], async () => {
    assert.deepEqual(list('6 mil').map((g) => g.inputs.value), ['6000', '6000', '6000', '6000']);
    assert.deepEqual((await ask('6 mil')).answers, []);
    // What we write there ourselves can be read back.
    const [first] = (await ask('1 in to')).choices, { answers: [thin] } = await ask('6 thou');
    assert.ok(first && thin.inputs.unit === 'mil');
  });
});

test('mil beside money is never a thickness, and its neighbors stay what they were', async () => {
  for (const code of ['en', 'es', 'pt', 'de']) await inLanguages([code], async () => {
    for (const text of ['3 mil usd', '$3 mil', '3 mil aud to eur']) { const r = await ask(text); assert.equal((r.answers[0] ?? r.choices[0]).tool, 'currency', `${code} ${text}`); }
  });
  await table(['en', 'es', 'pt', 'de'], [['5 ml', '0.169 US fluid ounces'], ['5 mi', '8.05 Kilometers'], ['5 mm', '3/16 in'],
    // Not five million shekels.
    ['5 mils', '0.127 Millimeters']]);
});

test('dots between groups of three are thousands where the comma is the decimal sign', async () => {
  await table(['de', 'es', 'pt', 'fr'], [
    ['1.500 km', '932.06 Miles'], ['1.500 km to m', '1500000 Meters'], ['2.500.000 vnd to usd', '100.00 US Dollar'], ['1.234,56 usd to eur', '617.28 Euro'], ['1.234,56 usd to gbp', '308.64 British Pound'], ['-1.500 c to k', 'That’s below absolute zero (−273.15 °C, −459.67 °F).'], ['1.500 + 2', '1502'], ['1.500 mm + 2 mm', '1502 Millimeters'], ['$1.500 to eur', '750.00 Euro'],
    // Any other number of digits after the dot, or a zero in front, is a decimal.
    ['1.5 km', '0.932 Miles'], ['1.5000 km to m', '1500 Meters'], ['0.375 in', '9.53 Millimeters'], ['1.25 km to m', '1250 Meters'], ['12345.678 m to km', '12.35 Kilometers'], ['1,5 km to m', '1500 Meters'], ['1,500 km to m', '1500 Meters'],
    // Inches after feet are fewer than twelve.
    ['7 ft 5.375 in', '227.01 Centimeters'],
  ]);
  await table(['en', 'zh', 'ja'], [['1.500 km', '0.932 Miles'], ['1.500 km to m', '1500 Meters'], ['1,500 lb', '680.39 Kilograms'], ['5.375 in', '136.53 Millimeters'], ['1.500 + 2', '3.5']]);
});

test('the decimal reading of a dotted number is offered, and picking it settles the matter', async () => {
  await inLanguages(['de', 'es', 'pt'], async () => {
    for (const [text, picked, name, shown, answer] of [
      ['5.375 in', '5,375 in', '5,375 in', '= 136.53 mm', '136.53 Millimeters'], ['1.500 km', '1,500 km', '1,500 km', '= 0.932 mi', '0.932 Miles'], ['1.500 km to m', '1,500 km to m', '1,500 km', '= 1500 m', '1500 Meters'],
      ['1.500 usd', '1,500 usd', '1,500 USD', '= 0.75 EUR', '1,500 USD = 0.75 EUR'], ['1.500 usd to eur', '1,500 usd to eur', '1,500 USD', '= 0.75 EUR', '0.75 Euro'], ['1.500 + 2', '1,500 + 2', '1,500 + 2', '= 3.5', '3.5'], ['1.500 mm x 2.000 mm', '1,500 mm x 2,000 mm', '1,500 mm x 2,000 mm', '= 0.000003 m²', '0.000003 Square meters'],
    ]) {
      assert.deepEqual((await ask(text)).meant, [{ text: picked, name, shown }], text);
      assert.equal(await said(picked), answer);
      assert.equal((await ask(picked)).meant, undefined);
    }
    assert.deepEqual([list('1.500')[1].inputs.value, (await ask('1.500')).meant], ['1500', [{ text: '1,500', name: '1,500', shown: '= 1.5' }]]);
    for (const text of ['2.500.000 vnd', '1.234,56 usd to eur', '0.375 in', '1.5 km', '1500 km', '1,500 km']) assert.equal((await ask(text)).meant, undefined, text);
  });
  assert.equal((await ask('5.375 in')).meant, undefined);
});

test('spaces between groups of three are read in every language, and nothing else is joined', async () => {
  await inLanguages(Object.keys(languages), async (code) => {
    for (const space of [' ', '\u00a0', '\u2009', '\u202f']) {
      assert.equal(await said(`129 925 000 vnd to usd`.replaceAll(/(?<=\d) (?=\d)/g, space)), '5197.00 US Dollar', code);
      assert.equal(parseNumber(`1${space}500`), 1500, code);
      for (const point of ['.', ',']) assert.equal(parseNumber(`1${space}234${point}567`), 1234.567, code);
    }
    for (const [text, value] of [['7 5/8', 7.625], ['5 3/8', 5.375]]) assert.equal(parseNumber(text), value, code);
    for (const text of ['7 5/8 in', '7 ft 5 in', '7 ft 5 3/8 in', '10 20 300', '5 375/1000', '+1 800 555 123', '206 555 1234', '12 34']) assert.equal(plainDigits(text), text, code);
  });
});

test('tool pages read numbers like the main box', async () => {
  const first = async (id, inputs) => (await runTool(id, inputs))[0].value;
  await inLanguages(['de', 'es', 'pt'], async () => {
    for (const [value, metres] of [['1.500', '1500000'], ['1.234,5', '1234500'], ['1.5', '1500'], ['1,5', '1500'], ['0.375', '375'], ['1 500', '1500000']]) assert.equal(await first('length', { value, unit: 'km', to: 'm' }), metres, value);
    assert.equal(await first('percent', { a: '10', b: '1.500' }), '150');
    assert.equal((await runTool('currency', { value: '1.500', unit: 'USD', to: 'EUR' }))[0].shown, '750.00');
  });
  assert.equal(await first('length', { value: '1.500', unit: 'km', to: 'm' }), '1500');
});

test('every number shown reads back as the same number, in all 49 languages', async () => {
  const amounts = [0, 0.375, 0.0254, 1.5, 1.875, 1.0625, 5.375, 9.525, 12.345, 47.625, 999.999, 1234.567, 12345.678, 1234567.891, 1500, 12345, 129925000, 1e9, 3.14159, 0.000123, 100.125, 250.5].flatMap((n) => (n ? [n, -n] : [n]));
  assert.equal(Object.keys(languages).length, 49);
  await inLanguages(Object.keys(languages), async (code) => {
    const back = (s, n) => { for (const text of [s, grouped(s)]) assert.equal(parseNumber(text), n, `${code}: ${text}`); };
    for (const n of amounts) {
      const { shown, exact } = present(n);
      back(shown, Math.abs(n) < 1 ? Number(n.toPrecision(3)) : Math.sign(n) * Math.round(Number((Math.abs(n) * 100).toPrecision(13))) / 100);
      if (exact) back(exact, n);
      const written = formatNumber(n);
      back(written, Number(written));
      if (n > 0) for (const currency of ['USD', 'VND']) { const s = money(n, currency); back(s, Number(s)); }
    }
    // And as they come out of the converters: the answer, its exact value and every other unit.
    for (const [id, unit, value] of [['length', 'in', '1 7/8'], ['length', 'in', '3937/100'], ['weight', 'lb', '3'], ['temperature', 'f', '72'], ['volume', 'gal', '1 1/8'], ['data', 'byte', '1875'], ['angle', 'deg', '45']]) {
      for (const o of await runTool(id, { value, unit })) for (const s of [o.value, o.shown, o.exact]) if (s && !/[a-z]/.test(s.replace(/e[-+]?\d+$/, ''))) back(s, Number(s));
    }
    assert.equal((await ask('3 * 625 / 1000')).answers[0].rows[0].shown.replace(/0+$/, ''), '1.875', code);
    assert.equal(parseNumber((await ask('3 * 625 / 1000')).answers[0].rows[0].shown), 1.875, code);
    assert.equal((await ask(toRuler(0.2270125).shown)).answers[0].rows[0].shown, '227.01', code);
  });
});

test('a target that doesn’t fit is never answered with something else', async () => {
  await table(['en', 'es', 'pt', 'de'], [
    ['10k to miles', '6.21 Miles'], ['5k to mi', '3.11 Miles'], ['5K in m', '5000 Meters'], ['300K to C', '26.9 Celsius'], ['300k to f', '80.3 Fahrenheit'], ['10k', '-263.2 Celsius'], ['10k ft to m', '3048 Meters'], ['10k in to cm', '25400 Centimeters'],
    ['5m to kg', 'm and kg measure different things.'], ['10 lb to usd', 'lb and USD measure different things.'], ['32 f to lb', '°F and lb measure different things.'], ['10k to lb', 'K and lb measure different things.'], ['5\'11" to kg', 'ft and kg measure different things.'],
    ['8 oz to ml', '236.59 Milliliters'], ['50 ft-lb to nm', '67.79 N·m'],
  ]);
  const { answers, choices } = await ask('5m to kg');
  assert.deepEqual([answers, choices], [[], undefined]);
});

test('5M ft is five million feet, and M alone is still meters', async () => {
  await table(['en', 'de'], [['5M ft', '1524000 Meters'], ['5M gallons', '18927058.92 Liters'], ['10k ft', '3048 Meters'], ['5M', '16.4 Feet'], ['5 m', '16.4 Feet']]);
});

test('nobody means a temperature of a million degrees', () => {
  for (const text of ['50 million', '1 million', '1,000,000', '129 925 000', '5 million']) assert.ok(list(text).length === 4 && list(text).every((g) => g.tool !== 'temperature'), text);
  assert.equal(list('100')[0].tool, 'temperature');
});

test('what was right before is still right', async () => {
  await table(['en', 'de', 'es', 'pt'], [
    ['11M AUD', '11M AUD = 5500000.00 USD'], ['$1.2M to eur', '600000.00 Euro'], ['1100万澳元', '1100万 AUD = 5500000.00 USD'], ['3亿日元', '3亿 JPY = 3000000.00 USD'], ['300K', '26.9 Celsius'], ['5B', '0.005 Kilobytes (1000)'], ['5 mb', '4.77 Mebibytes (1024)'], ['32 f to', '32 °F = 0 °C'], ['7 ft 5 3/8 in', '2270.13 Millimeters'], ['5 3/8 in', '136.53 Millimeters'], ['3/8 in', '9.53 Millimeters'],
  ]);
  await table(['en'], [['1,500 lb', '680.39 Kilograms']]);
});
