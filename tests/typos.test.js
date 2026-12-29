import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';
import { ask } from '../site/js/ask/index.js';
import { corrections } from '../site/js/ask/typos.js';
import { guessesFor, guessOrder } from '../site/js/ask/guesses.js';
import { readQuantity, targetsOf, unitTools } from '../site/js/tools/units.js';

const lead = async (text) => { const { answers: [a], corrected } = await ask(text); return [a?.rows[0].shown, a?.rows[0].label?.en, corrected]; };
const names = async (text) => (await ask(text)).tools.map((x) => x.id);

test('a number alone brings up no tools, and keeps its other readings', async () => {
  for (const text of ['100', '64', '1,200', '-40', '3.5', '3/8', '5 3/8', '１００', '256', '32']) assert.deepEqual(await names(text), [], text);
  assert.deepEqual((await ask('100')).answers.map((a) => a.tool), ['base', 'roman']);
  assert.deepEqual(guessesFor('100', guessOrder({})).guesses.length, 4);
  // A word still does, and so does a word with a number in it.
  assert.ok((await names('fuel')).includes('fuel'));
  assert.ok((await names('100 km')).includes('fuel'));
});

test('misspelled units are read as the nearest one, and it says so', async () => {
  for (const [text, shown, label, corrected] of [
    ['32 farenheit', '0', 'Celsius', '32 fahrenheit'], ['5 killograms', '11.02', 'Pounds', '5 kilograms'], ['3 milse', '4.83', 'Kilometers', '3 miles'], ['5 litrs', '1.32', 'US gallons', '5 liters'], ['12 celcius', '53.6', 'Fahrenheit', '12 celsius'], ['2 squre feet', '0.186', 'Square meters', '2 square feet'],
    ['10 ft to metrs', '3.05', 'Meters', '10 ft to meters'], ['500 farenhiet to celcius', '260', 'Celsius', '500 fahrenheit to celsius'], ['9 ounzes', '255.15', 'Grams', '9 ounces'], ['10 kilometrs', '6.21', 'Miles', '10 kilometers'],
  ]) assert.deepEqual(await lead(text), [shown, label, corrected], text);
  const { notice, corrected } = await ask('-600 farenheit');
  assert.match(notice.en, /absolute zero/);
  assert.equal(corrected, '-600 fahrenheit');
});

test('one letter may be wrong in 4 to 6, two in 7 or more, none in 3 or fewer', () => {
  for (const text of ['5 mles', '5 metrs', '5 grems', '5 kilogrms', '5 kilogrmz', '5 farenhiet']) assert.equal(corrections(text).length, 1, text);
  // Two wrong in six, three wrong in ten, and short ones.
  for (const text of ['5 metzz', '5 grxxs', '5 kilxxxams', '5 lbz', '5 fy', '5 kn1', '5 gql', '5 inn']) assert.deepEqual(corrections(text), [], text);
});

test('what was fine before is not corrected', async () => {
  for (const text of ['32 people', '20 tiles', '50 cards', '3 letters', '10 points', '4 cars', '7 days', '12 eggs', '2 cups flour', '15% tip on $64', '3pm Seattle in Beijing', 'hello', '100 wonders']) assert.equal((await ask(text)).corrected, undefined, text);
  assert.deepEqual(await lead('10 in'), ['254', 'Millimeters', undefined]);
  assert.deepEqual(await lead('50 pounds'), ['22.68', 'Kilograms', undefined]);
  const people = await ask('32 people');
  assert.deepEqual([people.notice.en, people.answers, people.tools, people.choices], ['Didn’t understand that.', [], [], undefined]);
  // Halfway through a name nothing is wrong yet.
  for (const text of ['10 kilometers', '32 fahrenheit', '5 square feet', '10 ft to meters', '10 miles to kilometers', '50 newton meters', '30 miles per hour']) {
    for (let i = 3; i <= text.length; i++) assert.deepEqual(corrections(text.slice(0, i)), [], text.slice(0, i));
  }
});

test('a word equally close to several units leaves the choice open', async () => {
  const { answers, choices, unsure, corrected } = await ask('7 tonns');
  assert.deepEqual([answers, unsure, corrected], [[], true, undefined]);
  assert.deepEqual(choices.map((c) => `${c.text} ${c.shown}`), ['7 tonnes = 7.72 US t', '7 tons = 6.35 t']);
});

test('a question that ends in “to” lists up to four usual units, each with its answer', async () => {
  const list = async (text) => (await ask(text)).choices.map((c) => `${c.name} ${c.shown}`);
  assert.deepEqual(await list('10 ft to'), ['10 ft = 3.05 m', '10 ft = 304.8 cm', '10 ft = 120 in', '10 ft = 3.33 yd']);
  assert.deepEqual(await list('150 lb to '), ['150 lb = 68.04 kg', '150 lb = 2400 oz', '150 lb = 68038.86 g', '150 lb = 10.71 st']);
  // The unit is written as its symbol, however it was typed. A height stays as it was.
  for (const [text, name] of [['32 f to', '32 °F'], ['32 fahrenheit to', '32 °F'], ['10 feet to', '10 ft'], ['60 mph to', '60 mph'], ['100 sq ft to', '100 ft²'], ['50 newton meters to', '50 N·m'], ['5\'11" to', '5\'11"']]) assert.equal((await ask(text)).choices[0].name, name, text);
  assert.deepEqual(await list('72 f to'), ['72 °F = 22.2 °C', '72 °F = 295.4 K']);
  assert.deepEqual([(await ask('10 feeet to')).corrected, (await list('10 feeet to'))[0]], ['10 feet to', '10 ft = 3.05 m']);
  assert.equal((await ask('32 people to')).choices, undefined);
  for (const tool of unitTools) for (const { v: unit } of tool.units) {
    const targets = targetsOf(tool.id, unit);
    assert.ok(targets.length > 0 && targets.length <= 4 && !targets.includes(unit) && new Set(targets).size === targets.length, `${tool.id} ${unit}`);
  }
  // Each choice, once picked, is read back as that conversion.
  for (const text of ['10 ft to', '3 gal to', '30 mpg to', '32 psi to', '50 lb-ft to', '30 gpm to', '60 mph to', '1000 sq ft to', '200 hp to', '500 kcal to', '2 cu yd to', '1 GB to', '180 deg to', '150 lb/ft3 to']) {
    for (const { text: full, tool, inputs } of (await ask(text)).choices) assert.ok(readQuantity(full).some((x) => x.tool === tool && x.inputs.unit === inputs.unit && x.inputs.to === inputs.to), full);
  }
});
