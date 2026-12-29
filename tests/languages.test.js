import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { run, main } from './helpers.js';
import { setDecimalComma } from '../site/js/tools/kit.js';
import { suggest, searchTools } from '../site/js/smart.js';
globalThis.document = { documentElement: {} };
const { languages, useLanguage, pickLanguage, t } = await import('../site/js/language.js');
const eq = assert.equal;

const files = readdirSync(new URL('../site/js/lang/', import.meta.url)).map((f) => f.replace('.js', ''));
const load = async (code) => (await import(`../site/js/lang/${code}.js`)).default;

test('there are 49 languages, each with a file, apart from English and Chinese', () => {
  eq(Object.keys(languages).length, 49);
  assert.deepEqual(files.sort(), Object.keys(languages).filter((c) => !['en', 'zh'].includes(c)).sort());
});
test('every language has every text, with its numbers in place', async () => {
  const keys = Object.keys(await load('de'));
  for (const code of files) {
    const words = await load(code);
    assert.deepEqual(Object.keys(words), keys, code);
    for (const key of keys) {
      assert.ok(words[key].trim(), `${code}: ${key}`);
      const numbers = (s) => [...new Set(s.match(/\{\d\}/g))].sort();
      assert.deepEqual(numbers(words[key]), numbers(key), `${code}: ${key}`);
    }
  }
});
test('the browser’s preferences pick the language', () => {
  for (const [wanted, code] of [[['pt-BR'], 'pt'], [['zh-TW'], 'zh-tw'], [['zh-Hant-HK'], 'zh-tw'], [['zh-CN'], 'zh'], [['nb-NO'], 'no'], [['fil-PH'], 'tl'], [['cy', 'fr-CA'], 'fr'], [['cy'], 'en'], [[], 'en']]) eq(pickLanguage(wanted), code);
});
test('text, units, weekdays and direction follow the language', async () => {
  const { getTool, runTool } = await import('../site/js/tools/index.js');
  await useLanguage('de');
  eq(t(getTool('weight').name), 'Gewicht');
  eq(t((await runTool('weight', { value: '1', unit: 'lb' }))[0].label), 'Kilogramm');
  eq(t((await runTool('dateadd', { date: '2026-12-26', amount: '0', unit: 'day' }))[1].value), 'Samstag');
  eq(t({ en: 'Saving {0} of {1}', args: [3, 9] }), 'Sichern 3/9');
  eq(t({ en: 'Not translated', zh: '未翻译' }), 'Not translated');
  eq(searchTools('gewicht', (tool) => t(tool.name))[0].id, 'weight');
  await useLanguage('ar'); eq(document.documentElement.dir, 'rtl');
  await useLanguage('sr'); eq(document.documentElement.lang, 'sr-Latn'); eq(document.documentElement.dir, 'ltr');
  await useLanguage('nonsense'); eq(document.documentElement.lang, 'en');
});
test('decimal commas', async () => {
  const kg = (value) => main('length', { value, unit: 'm', to: 'cm' });
  eq(await kg('1,5'), '150'); eq(await kg('1,500'), '150000'); eq(await kg('1,234.5'), '123450');
  setDecimalComma(true);
  eq(await kg('1,500'), '150'); eq(await kg('1.5'), '150'); eq(await kg('1,234,567'), '123456700');
  setDecimalComma(false);
});
test('digits from other scripts', async () => {
  eq(await main('weight', { value: '١٢٫٥', unit: 'kg', to: 'g' }), '12500'); eq(await main('weight', { value: '१२', unit: 'kg', to: 'g' }), '12000');
  const [s] = suggest('۱۵۰ lb'); eq(s.tool, 'weight'); eq(await main(s.tool, s.inputs), '68.03886');
  const [d] = suggest('1,5 kg'); eq(await main(d.tool, d.inputs), '3.306934');
});
test('every currency has a name in the languages that Chrome has none for', async () => {
  const { CODES } = await import('../site/js/rates.js'), names = (await import('../site/js/currency-names.js')).default, { currency } = await import('../site/js/tools/currency.js');
  for (const [code, list] of Object.entries(names)) {
    assert.deepEqual(Object.keys(list).sort(), [...CODES].sort(), code);
    await useLanguage(code);
    eq(t(currency.units.find((u) => u.v === 'THB').label), list.THB);
  }
  await useLanguage('en');
});
