import test from 'node:test';
import assert from 'node:assert/strict';
import { run, main, errorOf } from './helpers.js';
const eq = assert.equal;

test('pounds to kilograms leads with kilograms', async () => eq(await main('weight', { value: '150', unit: 'lb' }), '68.03886'));
test('feet to metres', async () => eq(await main('length', { value: '10', unit: 'ft' }), '3.048'));
test('Fahrenheit to Celsius', async () => {
  eq(await main('temperature', { value: '212', unit: 'f' }), '100');
  eq(await main('temperature', { value: '-40', unit: 'f' }), '-40');
  eq((await run('temperature', { value: '0', unit: 'c' })).Kelvin, '273.15');
});
test('nothing is colder than absolute zero', async () => assert.match(await errorOf('temperature', { value: '-300', unit: 'c' }), /absolute zero/));
test('a chosen target unit comes first', async () => eq(await main('weight', { value: '14', unit: 'lb', to: 'st' }), '1'));
test('heights in feet and inches', async () => {
  eq(await main('length', { value: `5'11"`, unit: 'ft' }), '1.8034');
  eq((await run('length', { value: '180', unit: 'cm' }))['Feet and inches'], '5 ft 10.87 in');
  eq((await run('length', { value: '182.88', unit: 'cm' }))['Feet and inches'], '6 ft 0 in');
});
test('fractions and thousands separators', async () => {
  eq(await main('volume', { value: '1 1/2', unit: 'cup', to: 'tbsp' }), '24');
  eq(await main('length', { value: '1,000', unit: 'm', to: 'km' }), '1');
});
test('bad numbers are explained, blank input is not an error', async () => {
  assert.match(await errorOf('weight', { value: 'abc', unit: 'lb' }), /number/);
  assert.match(await errorOf('length', { value: '1,5,2', unit: 'm' }), /number/);
  assert.match(await errorOf('length', { value: '1/0', unit: 'm' }), /number/);
  eq(await main('weight', { value: ' ', unit: 'lb' }), undefined);
});
test('US and UK gallons differ', async () => {
  const r = await run('volume', { value: '1', unit: 'gal' });
  eq(r.Liters, '3.785412'); eq(r['UK gallons'], '0.8326742');
});
test('area, speed, pressure, energy, power, angle', async () => {
  eq(await main('area', { value: '1', unit: 'ac', to: 'ft2' }), '43560');
  eq(await main('speed', { value: '60', unit: 'mph' }), '96.56064');
  eq(await main('pressure', { value: '1', unit: 'atm', to: 'psi' }), '14.69595');
  eq(await main('energy', { value: '1', unit: 'kwh', to: 'btu' }), '3412.142');
  eq(await main('power', { value: '1', unit: 'hp', to: 'w' }), '745.6999');
  eq(await main('angle', { value: '180', unit: 'deg' }), '3.141593');
});
test('data sizes keep decimal and binary apart, and stay exact', async () => {
  eq(await main('data', { value: '1', unit: 'gib', to: 'byte' }), '1073741824');
  eq(await main('data', { value: '1', unit: 'gb', to: 'mb' }), '1000');
  eq(await main('data', { value: '100', unit: 'mbit', to: 'mb' }), '12.5');
});
test('fuel economy runs both ways', async () => {
  eq(await main('fuel', { value: '30', unit: 'mpg' }), '7.840486');
  eq(await main('fuel', { value: '7.840486', unit: 'l100', to: 'mpg' }), '30');
  assert.match(await errorOf('fuel', { value: '0', unit: 'l100' }), /more than zero/);
});
test('Chinese units', async () => eq(await main('weight', { value: '3', unit: 'jin' }), '1.5'));
test('cups of flour to grams', async () => eq(await main('cooking', { value: '2', unit: 'cup', ingredient: 'flour' }), '240'));

test('percentages', async () => {
  const r = await run('percent', { a: '80', b: '100' });
  eq(r['80% of 100'], '80'); eq(r['80 as a share of 100'], '80%'); eq(r['Change from 80 to 100'], '+25%'); eq(r['100 minus 80%'], '20');
});
test('number bases, including very large ones', async () => {
  const r = await run('base', { value: '0xff', from: 'auto' });
  eq(r.Decimal, '255'); eq(r.Binary, '11111111'); eq(r.Octal, '377');
  eq((await run('base', { value: 'ffffffffffffffffffff', from: '16' })).Decimal, '1208925819614629174706175');
  eq((await run('base', { value: '-1010', from: '2' })).Decimal, '-10');
  assert.match(await errorOf('base', { value: '129', from: '2' }), /binary/);
});
test('Roman numerals', async () => {
  eq(await main('roman', { value: '1994' }), 'MCMXCIV'); eq(await main('roman', { value: 'mmxxvi' }), '2026');
  assert.match(await errorOf('roman', { value: 'IIII' }), /Roman/); assert.match(await errorOf('roman', { value: '4000' }), /3999/);
});
test('colors', async () => {
  const r = await run('color', { value: '#ff8000' });
  eq(r.RGB, 'rgb(255, 128, 0)'); eq(r.HSL, 'hsl(30, 100%, 50%)');
  eq((await run('color', { value: 'hsl(120, 100%, 25%)' })).HEX, '#008000');
  eq((await run('color', { value: 'rgb(255 0 0 / 50%)' })).HEX, '#ff000080');
  assert.match(await errorOf('color', { value: '#12' }), /color/);
});
