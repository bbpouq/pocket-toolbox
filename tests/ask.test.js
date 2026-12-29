import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { ask } from '../site/js/ask/index.js';
import { getTool, runTool } from '../site/js/tools/index.js';
import { guessesFor, guessOrder, typed } from '../site/js/ask/guesses.js';
import { byImportance, setMarks } from '../site/js/tools/units.js';
const eq = assert.equal;
const zh = (x) => (x && typeof x === 'object' ? (x.zh ?? '').replace(/\{(\d)\}/g, (_, i) => x.args[i]) : x);
const WINTER = Date.UTC(2026, 0, 15, 20), SUMMER = Date.UTC(2026, 6, 15, 20);
/** What someone sees first, as one line of Chinese. */
async function seen(text, now = WINTER) {
  const r = await ask(text, { now });
  if (r.notice) return zh(r.notice);
  const a = r.answers[0];
  if (!a) return `工具：${r.tools[0]?.id}`;
  return a.rows.filter((x, i) => i === 0 || a.together).map((x) => [zh(x.label), zh(x.shown)].filter(Boolean).join(' ')).join('，');
}
const table = async (rows) => { for (const [text, expected, now] of rows) eq(await seen(text, now), expected, text); };

test('R1 arithmetic', () => table([
  ['2+2', '4'], ['(3+4)*2/7', '2'], ['0.1+0.2', '0.3'], ['1/0', '不能除以 0。'], ['3×（4+5）', '27'], ['100-20', '80'], ['12÷4=', '3'], ['-3+5', '2'],
  ['1,000*3', '3000'], ['2*-3', '-6'], ['64*15%', '9.6'], ['100 - 20 - 30', '50'], ['3x4', '12'], ['1/3', '0.3333333333'], ['5/(2-2)', '不能除以 0。'],
]));
test('R2 tips', () => table([
  ['15% tip on 64', '小费 9.60，总额 73.60'], ['$64 小费 15%', '小费 9.60，总额 73.60'], ['15% tip on $64', '小费 9.60，总额 73.60'], ['64 20% tip', '小费 12.80，总额 76.80'], ['tip 18% on 33.33', '小费 6.00，总额 39.33'], ['小费 64 15%', '小费 9.60，总额 73.60'],
]));
test('R3 cups and spoons of an ingredient', () => table([
  ['2 cups flour', '克 240'], ['两杯面粉', '克 240'], ['1 cup of butter', '克 226'], ['半杯糖', '克 99'], ['2 tbsp honey', '克 42'], ['100 g flour', '杯（美制） 0.833'], ['1 1/2 cups milk', '克 341'], ['一杯半牛奶', '克 341'],
]));
test('R3 an ingredient without a weight gives the volume and says why', async () => {
  const r = await ask('2 cups spinach');
  eq(r.answers[0].rows[0].shown, '473.18');
  eq(zh(r.answers[0].note), '没有“spinach”的克数，这里只给出体积。');
});
test('R4 times between cities', () => table([
  ['3pm Seattle in Beijing', '次日 07:00'], ['3pm Seattle in Beijing', '次日 06:00', SUMMER], ['15:00 Seattle to Beijing', '次日 07:00'], ['下午3点 西雅图 北京', '次日 07:00'], ['西雅图下午三点半是北京几点', '次日 07:30'],
  ['9am Beijing in Seattle', '前一天 17:00'], ['9:30 am London to Paris', '当天 10:30'], ['3pm PST to Tokyo', '次日 08:00'], ['8点 北京 罗马', '没看懂。'], ['8:00 Beijing Rome', '当天 01:00'],
]));
test('R4 the time somewhere now', async () => {
  for (const text of ['北京现在几点', 'now in Beijing', 'what time is it in Beijing?', '现在北京时间', 'time in Beijing']) {
    const [a] = (await ask(text, { now: WINTER })).answers;
    assert.deepEqual([a.rows[0].shown, a.detail], ['04:00', [text.includes('北京') ? '北京' : 'Beijing', '2026-01-16']], text);
  }
});
test('a seven-digit phone number is not a subtraction, unless it is spaced like one', async () => {
  await table([['555-1234', '没看懂。'], ['５５５－１２３４', '没看懂。'], ['555 - 1234', '-679'], ['206-555-1234', '没看懂。'], ['100-20', '80'], ['555-123', '432'], ['5555-1234', '4321']]);
  assert.deepEqual((await ask('555-1234')).answers, []);
});
test('a percentage of a number, said either way round', () => table([
  ['64的15%', '64 的 15% 9.6'], ['64的15％是多少', '64 的 15% 9.6'], ['64 的 15%', '64 的 15% 9.6'], ['六十四的15%', '64 的 15% 9.6'], ['15%的64', '64 的 15% 9.6'], ['15％的64是多少', '64 的 15% 9.6'], ['20% of 85', '85 的 20% 17'],
  ['我的15%', '没看懂。'], ['64的15', '没看懂。'],
]));
test('feet with inches become centimeters, unless another unit is asked for', async () => {
  await table([['5 ft 11 in', '厘米 180.34'], ['5英尺11英寸', '厘米 180.34'], [`5'11" to m`, '米 1.8'], ['5 ft 11 in to m', '米 1.8'], [`5'11"转米`, '米 1.8'], [`5'11"等于多少`, '厘米 180.34'], ['6 ft', '米 1.83'], ['5 ft in m', '米 1.52'], [`5'11" to kg`, '没看懂。']]);
  assert.deepEqual((await ask(`5'11"`)).answers[0].inputs, { value: `5'11"`, unit: 'ft', to: 'cm' });
});
test('inches in fractions, however they are written, become millimeters', () => table([
  ['5 3/8 in', '毫米 136.53'], ['5-3/8"', '毫米 136.53'], ['5-3/8 in', '毫米 136.53'], ['5⅜"', '毫米 136.53'], ['1½ in', '毫米 38.1'], ['1 ½ in', '毫米 38.1'], ['½ in', '毫米 12.7'], ['5 3⁄8 in', '毫米 136.53'],
  ['7 ft 5 3/8 in', '毫米 2270.13'], [`7' 5 3/8"`, '毫米 2270.13'], [`7'-5 3/8"`, '毫米 2270.13'], [`7'5-3/8"`, '毫米 2270.13'], ['7 ft 5⅜ in', '毫米 2270.13'], ['7 ft 3/8 in', '毫米 2143.13'],
  ['8分之3英寸', '毫米 9.53'], ['八分之三英寸', '毫米 9.53'], ['五又八分之三英寸', '毫米 136.53'], ['四分之三杯', '毫升 177.44'],
  ['5 3/8 in to cm', '厘米 13.65'], ['7 ft 5 3/8 in to m', '米 2.27'], [`5'11"`, '厘米 180.34'], ['5.375 in', '毫米 136.53'], ['32 in', '毫米 812.8'], ['32 in to cm', '厘米 81.28'], ['1/2 ft', '米 0.152'], ['½ cup', '毫升 118.29'], ['½ cup flour', '克 60'],
  ['5-3/8', '4.625'], ['3/8', '0.375'], ['百分之十五', '没看懂。'], ['三分之', '没看懂。'], ['1/2 lb', '千克 0.227'],
]));
test('millimeters become a fraction found on a ruler, saying how far off it is', async () => {
  const both = async (text) => { const [a] = (await ask(text)).answers; return [a.rows[0].shown, a.note && zh(a.note)]; };
  for (const [text, shown, off] of [['2400 mm', '7 ft 10 1/2 in', '比原值长 0.3 毫米'], ['10 mm', '3/8 in', '比原值短 0.48 毫米'], ['25.4 mm', '1 in'], ['2400毫米', '7 ft 10 1/2 in', '比原值长 0.3 毫米'],
    ['304.7 mm', '1 ft', '比原值长 0.1 毫米'], ['2438 mm', '8 ft', '比原值长 0.4 毫米'], ['304.8 mm', '1 ft'], ['38.1 mm', '1 1/2 in'], ['0 mm', '0 in'], ['0.5 mm', '0.0197 in'], ['9.526 mm', '3/8 in', '比原值短 0.001 毫米']]) {
    assert.deepEqual(await both(text), [shown, off], text);
  }
  for (let mm = 1; mm < 4000; mm += 0.7) assert.doesNotMatch((await both(`${mm.toFixed(1)} mm`))[0], /\b12 in|\b12 \d+\/|\b0 \d|16\/16/);
  const [a] = (await ask('2400 mm')).answers;
  assert.deepEqual([a.rows[1].label.en, a.rows[1].shown], ['Inches', '94.49']);
  await table([['2400 mm to in', '英寸 94.49'], ['2400 mm to ft', '英尺 7.87'], ['180 cm', '英寸 70.87'], ['1 mm to km', '公里 0.000001']]);
  setMarks(32); assert.deepEqual(await both('10 mm'), ['13/32 in', '比原值长 0.32 毫米']);
  setMarks(8); assert.deepEqual(await both('2405 mm'), ['7 ft 10 5/8 in', '比原值短 1.53 毫米']);
  setMarks(16);
});
test('sizes multiplied together give an area or a volume', async () => {
  const lines = async (text) => { const r = await ask(text); return r.answers[0]?.rows.map((x) => `${x.shown} ${zh(x.label) ?? ''}`.trim()).join('，') ?? zh(r.notice); };
  for (const [text, expected] of [
    ['12 ft x 10 ft', '120 平方英尺，11.15 平方米'], ['12 x 10 ft', '120 平方英尺，11.15 平方米'], ['12x10ft', '120 平方英尺，11.15 平方米'], ['12 ft by 10 ft', '120 平方英尺，11.15 平方米'], ["12' × 10'", '120 平方英尺，11.15 平方米'], ['12英尺乘10英尺', '120 平方英尺，11.15 平方米'], ['十二英尺乘以十英尺', '120 平方英尺，11.15 平方米'],
    ['3.6m x 2.4m', '8.64 平方米，93 平方英尺'], ['3.6米*2.4米', '8.64 平方米，93 平方英尺'], ['2400 mm x 1200 mm', '2.88 平方米，31 平方英尺'], ['10 cm x 5 cm', '50 平方厘米，7.75 平方英寸'],
    ['12 ft x 10 ft x 4 in', '40 立方英尺，1.48 立方码，1.13 立方米'], ['2m x 1m x 50cm', '1 立方米，35.31 立方英尺，1000 升'], [`8'6" x 10'`, '85 平方英尺，7.9 平方米'], ['5-3/8" x 2 in', '10.75 平方英寸，0.0747 平方英尺，69.35 平方厘米'],
    ['2x4', '8'], ['3x4x5', '60'], ['12 ft x 10', '没看懂。'], ['12 ft x 10 x 4 in', '没看懂。'], ['12 ft x 10 kg', '没看懂。'], ['5 x 3 kg', '没看懂。'], ['0 x 3 m', '没看懂。'], ['1 x 2 x 3 x 4 m', '没看懂。'], ['stand by me', '没看懂。'],
  ]) eq(await lines(text), expected, text);
  assert.deepEqual((await ask('12 x 10 ft')).answers[0].inputs, { value: '120', unit: 'ft2' });
});
const guesses = (text, counts = {}) => guessesFor(text, guessOrder(counts)).guesses.map((p) => `${p.text} ${p.shown}`);
test('an amount pulled from the tape reads back as the same unit', async () => {
  const missed = [];
  for (const id of ['temperature', 'length', 'weight', 'area', 'volume', 'speed', 'pressure', 'torque', 'flow', 'density', 'energy', 'power', 'data', 'angle', 'fuel']) for (const { v } of getTool(id).units) {
    const text = typed(id, v, 7), [a] = (await ask(text)).answers;
    // Foot-pounds alone are read as torque. As energy they only come with a unit to go to.
    if (a?.inputs?.unit !== v && v !== 'ftlb') missed.push(text);
  }
  assert.deepEqual(missed, []);
  eq(typed('temperature', 'f', 96), '96 °F');
  eq(typed('area', 'ft2', 121), '121 ft²');
});

test('a bare number is offered in the likeliest units', () => {
  assert.deepEqual(guesses('32'), ['32 °F = 0 °C', '32 in = 812.8 mm', '32 lb = 14.51 kg', '32 ft = 9.75 m']);
  for (const text of ['1,200', '1.5', '٣٢', '2024', ' 7 ']) eq(guesses(text).length, 4, text);
  assert.deepEqual(guesses('-40'), ['-40 °F = -40 °C', '-40 °C = -40 °F']);
  assert.deepEqual(guesses('-500'), []);
});
test('a unit that was only started is offered in full, and a clear one isn’t', () => {
  assert.deepEqual(guesses('32 f'), ['32 °F = 0 °C', '32 ft = 9.75 m', '32 fl oz = 946.35 mL']);
  assert.deepEqual(guesses('32f'), guesses('32 f'));
  assert.deepEqual(guesses('32 c'), ['32 °C = 89.6 °F', '32 cm = 12.6 in', '32 cup = 7570.82 mL']);
  assert.ok(guesses('32 cu').includes('32 ft³ = 0.906 m³'));
  assert.deepEqual(guesses('32 fl'), ['32 fl oz = 946.35 mL']);
  assert.deepEqual(guesses('32 sq'), ['32 ft² = 2.97 m²', '32 m² = 344.45 ft²']);
  assert.deepEqual(guesses('32 m'), ['32 m = 104.99 ft', '32 mi = 51.5 km', '32 mm ≈ 1 1/4 in', '32 mL = 1.08 fl oz']);
  for (const text of ['32 F', '32 °F', '32 ft', '32 fl oz', '32 lbs', '32 斤', '32 xyz', '32 ft to m']) assert.deepEqual(guesses(text), [], text);
});
test('text that is already clear gets none, and is read as before', async () => {
  for (const text of ['', 'hello', '2024-12-25', '1735689600', '1735689600000', '20241225', '555-1234', '2+2', '100/4', '12/25', '9/8', '15%', '3pm Seattle in Beijing', '0x20', 'XIV', '2 cups flour', '100 usd', '$100', '15% tip on 64', '12 ft x 10 ft', '{"a":1}', 'SGVsbG8sIHdvcmxk']) assert.deepEqual(guesses(text), [], text);
  assert.deepEqual((await ask('32')).answers.map((a) => a.tool), ['base', 'roman']);
  await table([['32 f', '摄氏度 0'], ['1/2', '0.5']]);
});
test('every guess leads to the answer it shows', async () => {
  const letters = [...'abcdefghijklmnopqrstuvwxyz'].map((c) => `7 ${c}`);
  for (const text of ['7', '-7', '5 3/8', ...letters, '7 sq', '7 °']) for (const p of guessesFor(text, guessOrder({})).guesses) {
    const [a] = (await ask(p.text)).answers, [lead] = a.rows;
    eq(a.inputs.unit, p.unit, p.text);
    assert.ok(p.shown.startsWith(`${a.note ? '≈' : '='} ${lead.shown}`), `${p.text} ${p.shown}, but the answer is ${lead.shown}`);
    // One letter stays open when typed; the page remembers that it was picked.
    if (!/ [gm]$/.test(p.text)) assert.deepEqual(guesses(p.text), [], p.text);
  }
});
test('units picked often move forward, but not after one or two picks', () => {
  eq(guesses('32', { kg: 2 })[0], '32 °F = 0 °C');
  assert.deepEqual(guesses('32', { kg: 5, ft: 3 }).map((x) => x.split(' ')[1]), ['kg', 'ft', '°F', 'in']);
});
test('a fraction is offered in inches, feet and pounds, never in degrees', async () => {
  assert.deepEqual(guesses('5 3/8'), ['5 3/8 in = 136.53 mm', '5 3/8 ft = 1.64 m', '5 3/8 lb = 2.44 kg']);
  assert.deepEqual(guesses('3/8'), ['3/8 in = 9.53 mm', '3/8 ft = 0.114 m', '3/8 lb = 0.17 kg']);
  assert.deepEqual(guesses('5 3/8', { f: 9, lb: 9 }), guesses('5 3/8'));
  assert.deepEqual(guesses('5⅜'), guesses('5 3/8'));
  assert.deepEqual(guesses('5 3/8 f'), ['5 3/8 ft = 1.64 m', '5 3/8 fl oz = 158.96 mL']);
  await table([['3/8', '0.375'], ['100/4', '25']]);
});
test('no zero inches, no repeated headline, and one of something is singular', async () => {
  const lines = async (text) => (await ask(text)).answers[0].rows.map((r) => [r.shown, r.label?.count ? r.label.one : r.label?.en].filter(Boolean).join(' '));
  assert.deepEqual(await lines('304.7 mm'), ['1 ft', '12 Inches', '0.305 Meters', '30.47 Centimeters']);
  assert.deepEqual(await lines('304.8 mm'), ['1 ft', '12 Inches', '0.305 Meters', '30.48 Centimeters']);
  assert.deepEqual(await lines('25.4 mm'), ['1 in', '2.54 Centimeters', '0.0833 Feet']);
  assert.deepEqual(await lines('38.1 mm'), ['1 1/2 in', '3.81 Centimeters', '0.125 Feet']);
  assert.deepEqual(await lines('2.54 cm'), ['1 Inch', '0.0833 Feet', '0.0254 Meters']);
  assert.deepEqual(await lines('1.8288 m'), ['6 Feet', '182.88 Centimeters', '72 Inches']);
  assert.deepEqual(await lines('0.45359237 kg'), ['1 Pound', '16 Ounces', '453.59 Grams', '0.0714 Stone']);
  assert.deepEqual((await lines('1 ft x 1 ft'))[0], '1 Square foot');
  for (const tool of ['length', 'area', 'volume', 'speed', 'energy', 'fuel']) for (const u of getTool(tool).units) assert.doesNotMatch(u.label.one, /s$|\bfeet|inches/i, u.label.one);
});
test('cubic yards go with cubic feet and liters, not cups', async () => {
  const lines = async (text) => (await ask(text)).answers[0].rows.map((r) => `${r.shown} ${r.label.en}`);
  assert.deepEqual(await lines('2 cu yd'), ['1.53 Cubic meters', '54 Cubic feet', '1529.11 Liters']);
  for (const text of ['1 yd3', '10 m3', '100 ft3', '3 立方码']) assert.doesNotMatch((await lines(text)).join(), /cup/i, text);
  assert.match((await lines('2 cups')).join(), /Milliliters/);
  await table([['100 ft3', '立方米 2.83'], ['1000 ft2', '平方米 92.9'], ['5 ft 3', '厘米 160.02'], ['5ft3', '厘米 160.02'], ['5ft11', '厘米 180.34']]);
});
test('units for a job site', async () => {
  await table([
    ['2 cu yd', '立方米 1.53'], ['2 yd3', '立方米 1.53'], ['25 MPa', '磅/平方英寸 3625.94'], ['25 mpa', '磅/平方英寸 3625.94'], ['68 N·m', 'lb-ft 50.15'], ['68 Nm', 'lb-ft 50.15'], ['50 lb-ft', 'N·m 67.79'], ['50 lb/ft3', 'kg/m³ 800.92'], ['50 lb/ft³', 'kg/m³ 800.92'],
    ['30 gpm', '升/分钟 113.56'], ['10 CFM', '立方米/小时 16.99'], ['100 in-lb to N·m', 'N·m 11.3'], ['2.4 g/cm3 to kg/m3', 'kg/m³ 2400'], ['60扭矩', '没看懂。'], ['5 ft', '米 1.52'], ['5 lb', '千克 2.27'],
  ]);
  const read = async (text) => (await ask(text)).answers.map((a) => `${a.tool} ${a.rows[0].shown} ${a.rows[0].label.en}`);
  assert.deepEqual(await read('50 ft-lb'), ['torque 67.79 N·m', 'energy 67.79 Joules']);
  assert.deepEqual(await read('50 lb-ft'), ['torque 67.79 N·m']);
  assert.deepEqual(await read('68 N·m'), ['torque 50.15 lb-ft']);
  assert.deepEqual(guesses('5 n'), ['5 N·m = 3.69 lb-ft']);
  for (const id of ['torque', 'flow', 'density']) { const { forward, back } = getTool(id).scale({ unit: getTool(id).units[0].v, to: getTool(id).units[1].v }); eq(Number(back(forward(7)).toFixed(9)), 7); }
});
const both = async (text) => { const r = await ask(text); return r.answers[0]?.rows.map((x) => `${x.shown} ${zh(x.label) ?? ''}`.trim()).join('，') ?? zh(r.notice); };
test('lengths add and subtract, in the units of the first one', async () => {
  for (const [text, expected] of [
    ['1/4 in + 3/8 in', '5/8 in，15.88 毫米'], ['1/4 inch + 3/8 inch', '5/8 in，15.88 毫米'], [`5' 6 1/2" + 3' 2 3/4"`, '8 ft 9 1/4 in，2673.35 毫米'], ['2400 mm - 1 in', '2374.6 毫米，93.49 英寸'], ['2400mm-1in', '2374.6 毫米，93.49 英寸'], ['2+2', '4'],
    ['1/64 in + 1/32 in', '3/64 in，1.19 毫米'], ['6 in + 6 in', '1 ft，304.8 毫米'], ['5 ft - 3 in', '4 ft 9 in，1447.8 毫米'], ['1 m + 20 cm - 5 mm', '1.2 米，47.05 英寸'], ['3米加20厘米', '3.2 米，125.98 英寸'], ['三米减二十厘米', '2.8 米，110.24 英寸'],
    ['1.5 in + 1.25 in', '2 3/4 in，69.85 毫米'], ['1.3 in + 1 in', '2.3 英寸，58.42 毫米'], ['1 mi + 1 km', '1.62 英里，2.61 公里'], ['1 in - 2 in', '-1 in，-25.4 毫米'], ['1 in - 1 in', '0 in，0 毫米'], [`7'-5 3/8" + 1"`, '7 ft 6 3/8 in，2295.53 毫米'],
    ['5 kg + 3 lb', '没看懂。'], ['5 in + 3 lb', '没看懂。'], ['5 in + 3', '没看懂。'], ['加州', '没看懂。'], ['5 in +', '没看懂。'], ['555 - 1234', '-679'], ['5-3/8', '4.625'],
  ]) eq(await both(text), expected, text);
  await table([[`7'-5 3/8"`, '毫米 2270.13'], ['5-3/8 in', '毫米 136.53'], ['7 ft-5 in', '厘米 226.06']]);
  eq(zh((await ask('1 ft + 10 mm')).answers[0].note), '比原值短 0.48 毫米');
  // The tool it opens starts from the same total.
  for (const text of ['1/4 in + 3/8 in', `5' 6 1/2" + 3' 2 3/4"`, '6 in + 6 in', '1 in - 2 in', '2400 mm - 1 in']) { const [a] = (await ask(text)).answers; const [first] = await runTool('length', a.inputs); eq(first.shown, a.rows[1].shown, text); }
});
test('prices per unit swap the unit, never the currency', async () => {
  for (const [text, expected] of [
    ['$3.50/gal', '$0.92 /升'], ['€1.80/L', '€6.81 /美制加仑'], ['$2/lb', '$4.41 /千克'], ['$3.50 per gallon', '$0.92 /升'], ['3.50 USD/gal', '0.92 USD /升'], ['8元/升', '30.28元 /美制加仑'], ['5块一斤', '没看懂。'], ['¥20/kg', '¥9.07 /磅'],
    ['$250/sq ft', '$2690.98 /平方米'], ['$100/m²', '$9.29 /平方英尺'], ['$0.05/lb', '$0.11 /千克'], ['$0.02/lb', '$0.0441 /千克'], ['3.50/gal', '没看懂。'], ['$5/hour', '没看懂。'],
  ]) eq(await both(text), expected, text);
  eq(zh((await ask('$3.50/gal')).answers[0].note), '货币不变，没有换算汇率。');
  await table([['100 usd to cny', '本应用离线运行，无法查询汇率。'], ['$100', '本应用离线运行，无法查询汇率。'], ['30 mi/gal', '升/百公里 7.84']]);
});
test('sums in Chinese words', () => table([
  ['二加二', '4'], ['三乘以五等于多少', '15'], ['一百除以四', '25'], ['十减二十', '-10'], ['三乘五', '15'], ['二加三乘四', '14'], ['2加3', '5'], ['一点五加半', '2'], ['555减1234', '-679'], ['一除以零', '不能除以 0。'],
  ['三除六', '没看懂。'], ['100加元', '本应用离线运行，无法查询汇率。'], ['一百加元', '本应用离线运行，无法查询汇率。'], ['加州', '没看懂。'], ['二加', '没看懂。'], ['今天天气', '没看懂。'], ['两加仑', '升 7.57'],
]));
test('加州 is still a place', async () => {
  const [a] = (await ask('加州现在几点', { now: WINTER })).answers;
  eq(a.rows[0].shown, '12:00');
});
test('a word before the amount is dropped when it fits the unit', async () => {
  for (const [text, plain] of [['身高180cm', '180cm'], ['身高：180 cm', '180 cm'], [`身高5'11"`, `5'11"`], ['体重是150磅', '150磅'], ['体重一百五十磅', '150磅'], ['体温 98.6 F', '98.6 F'], ['weight: 150 lb', '150 lb'], ['Height 6 ft', '6 ft'], ['temperature 72 F', '72 F'], ['长度10米', '10米']]) {
    const [a, b] = [await ask(text), await ask(plain)];
    assert.deepEqual(a.answers[0]?.rows, b.answers[0].rows, text);
  }
  await table([['身高150磅', '没看懂。'], ['体温37度', '没看懂。']]);
  eq((await ask('weight')).tools[0].id, 'weight');
  assert.deepEqual((await ask('气温20')).answers, []);
});
test('R5 admits what it doesn’t understand, and money', async () => {
  await table([['hello', '没看懂。'], ['206-555-1234', '没看懂。'], ['100 usd to cny', '本应用离线运行，无法查询汇率。'], ['$100', '本应用离线运行，无法查询汇率。'], ['100美元', '本应用离线运行，无法查询汇率。'], ['100 pounds to usd', '本应用离线运行，无法查询汇率。'], ['3pm Atlantis in Beijing', '没看懂。'], ['5 kg + 3 lb', '没看懂。']]);
  const r = await ask('hello');
  assert.deepEqual(r.answers, []);
  assert.ok(r.encoders.map((e) => e.tool).includes('base64') && r.encoders.map((e) => e.tool).includes('hash'));
  eq((await ask('wieght')).tools[0].id, 'weight');
  eq((await ask('convert temperature please')).tools[0].id, 'temperature');
});
test('R6 sensible precision, with the exact value to hand', async () => {
  await table([['150 lb', '千克 68.04'], ['72 F', '摄氏度 22.2'], ['1 g to oz', '盎司 0.0353'], ['98.6 F', '摄氏度 37'], ['1 mm to km', '公里 0.000001'], ['1 gib to byte', '字节 1073741824'], ['100 kg to lb', '磅 220.46'], ['32.5 F', '摄氏度 0.3'], ['100 C to K', '开尔文 373.2'], ['-300 C', '低于绝对零度（−273.15 °C，−459.67 °F）。']]);
  const [row] = (await ask('150 lb')).answers[0].rows;
  eq(row.exact, '68.0388555');
  eq((await ask('10 ft to in')).answers[0].rows[0].exact, undefined);
});
test('R7 two or three everyday units come along', async () => {
  for (const text of ['150 lb', '180 cm', '1 gal', '60 mph', '1000 sq ft', '30 mpg', '2 cups flour']) {
    const n = (await ask(text)).answers[0].rows.length - 1;
    assert.ok(n >= 2 && n <= 3, `${text}: ${n}`);
  }
  eq((await ask('180 cm')).answers[0].rows[1].shown, '5 ft 10.87 in');
});
test('斤 is offered beside an answer only in Chinese', async () => {
  const units = async (chinese) => (await ask('150 lb', { chinese })).answers[0].rows.map((r) => r.label.en);
  assert.ok((await units(true)).includes('Jin'));
  assert.ok(!(await units(false)).includes('Jin'));
});
test('units nobody asked for stay out of the way', async () => {
  const units = async (text, chinese = false) => (await ask(text, { chinese })).answers[0].rows.map((r) => r.label.en);
  assert.deepEqual(await units('72 F'), ['Celsius']);
  assert.deepEqual(await units('300 K'), ['Celsius', 'Fahrenheit']);
  assert.deepEqual((await units('100 C to K'))[0], 'Kelvin');
  for (const text of ['10 lb', '150 lb', '80 kg']) assert.ok(!(await units(text)).includes('Ounces'), text);
  assert.ok((await units('9 lb')).includes('Ounces'));
  const jin = (await ask('150磅', { chinese: true })).answers[0].rows.find((r) => r.label.zh === '斤');
  eq(jin.shown, '136.08');
});
test('a converter shows four units first, and keeps the rest', async () => {
  const split = async (id, value, unit, chinese) => {
    const tool = getTool(id), inputs = { value, unit }, outputs = await runTool(id, inputs), { main, more } = byImportance(tool, outputs, inputs, chinese);
    eq(main.length + more.length, outputs.length - 1);
    return [main, more].map((list) => list.map((o) => o.label.en));
  };
  const [main, more] = await split('weight', '150', 'lb', false);
  assert.deepEqual([...main].sort(), ['Grams', 'Ounces', 'Stone', 'Tonnes']);
  for (const unit of ['Milligrams', 'Jin', 'Liang']) assert.ok(more.includes(unit), unit);
  assert.deepEqual((await split('weight', '150', 'lb', true))[0].slice(0, 2), ['Jin', 'Liang']);
  assert.ok((await split('area', '1000', 'ft2', false))[1].includes('Mu'));
  eq((await split('area', '1000', 'ft2', true))[0][0], 'Mu');
  eq((await split('length', '180', 'cm', false))[0][0], 'Feet and inches');
});
test('R8 Chinese numbers', () => table([
  ['三斤', '千克 1.5'], ['一斤半', '千克 0.75'], ['半斤', '千克 0.25'], ['二两', '克 100'], ['两斤', '千克 1'], ['十二斤', '千克 6'], ['三斤二两', '千克 1.6'], ['一百五十磅', '千克 68.04'], ['一点五公斤', '磅 3.31'], ['三千克', '磅 6.61'], ['两千米', '英里 1.24'], ['二十摄氏度', '华氏度 68'], ['兩斤', '千克 1'],
]));
test('R9 broken JSON points at the mistake', async () => {
  await table([['{"a":1,}', '第 7 个字符是多余的逗号。'], ['[1,2,]', '第 5 个字符是多余的逗号。']]);
  eq((await ask('{"a":1,}')).open.tool, 'json');
  assert.match(await seen('{"a" 1}'), /1/);
});
test('what 2.0 understood still works', () => table([
  ['150磅', '千克 68.04'], [`5'11"`, '厘米 180.34'], ['72f to c', '摄氏度 22.2'], ['20% of 85', '85 的 20% 17'], ['MCMXCIV', '数字 1994'], ['{"a":1}', '有效的 JSON {\n  "a": 1\n}'], ['SGVsbG8sIHdvcmxk', '解码结果 Hello, world'],
  ['2024-12-25', '本地时间（America/Los_Angeles） 2024-12-25 00:00:00'], ['0xff', '十进制 255'], ['3/4 cup', '毫升 177.44'], ['8 oz to ml', '毫升 236.59'],
]));
test('3.1: what 3.0 already got right', () => table([
  ['(3+4)*2/7', '2'], ['1/0', '不能除以 0。'], ['3×（4+5）', '27'], ['$64 小费 15%', '小费 9.60，总额 73.60'], ['2 cups flour', '克 240'], ['两杯面粉', '克 240'], ['2杯酱油', '毫升 473.18'], ['3pm Seattle in Beijing', '次日 07:00'],
  ['一斤半', '千克 0.75'], ['150 lb', '千克 68.04'], ['1 g to oz', '盎司 0.0353'], ['{"a":1,}', '第 7 个字符是多余的逗号。'], ['100 usd to cny', '本应用离线运行，无法查询汇率。'], ['2024-12-25', '本地时间（America/Los_Angeles） 2024-12-25 00:00:00'], ['hello', '没看懂。'],
]));
test('naming a tool finds it', async () => { for (const [text, id] of [['hash', 'hash'], ['二维码', 'qr'], ['password', 'password'], ['tip', 'percent'], ['time', 'timezone']]) { const r = await ask(text); eq(r.notice, undefined, text); eq(r.tools[0].id, id); } });
test('nothing crashes, whatever is typed', async () => {
  for (const text of ['', ' ', '(', ')', '1+', '+', '((((1', '1..2+3', '%', '15% tip', 'tip on', '小费', '一', '半', '点', '两两', '3pm', 'now', 'in Beijing', '25:00 Seattle Beijing', '下午 北京', '1 cup', 'cup flour', '杯', '$', '{', '[', '9'.repeat(400) + '+1', '1+'.repeat(500) + '1', '('.repeat(5000), '🍄+🍄', '2:30am 2026']) {
    const r = await ask(text, { now: WINTER });
    assert.ok(Array.isArray(r.answers), text.slice(0, 20));
    for (const a of r.answers) for (const row of a.rows) assert.doesNotMatch(String(zh(row.shown)), /NaN|undefined|Infinity/, text.slice(0, 20));
  }
});
