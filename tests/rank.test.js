import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';
import { ask } from '../site/js/ask/index.js';
import { guessesFor, guessOrder } from '../site/js/ask/guesses.js';
import { fromCounts, pick, rank, sizeOf, timesPicked } from '../site/js/ask/rank.js';
import { ODDS } from '../site/js/ask/unit-odds.js';
import { compare, mcnemar } from '../scripts/compare-order.js';

const usual = guessOrder({}), NOW = Date.UTC(2027, 0, 1), DAY = 864e5;
const units = (text, picks = {}, now = NOW) => guessesFor(text, usual, (order, value) => rank(order, value, picks, now)).guesses.map((g) => g.unit);
const picked = (unit, value, times, day = 0) => Array.from({ length: times }).reduce((picks) => pick(picks, unit, value, NOW - day * DAY), {});

test('a bare number comes first in the unit it suits', () => {
  for (const [text, unit] of [['98.6', 'f'], ['72', 'f'], ['32', 'f'], ['2400', 'mm'], ['5 3/8', 'in'], ['3/8', 'in'], ['-40', 'f'], ['2,400', 'mm']]) assert.equal(units(text)[0], unit, text);
  assert.deepEqual(units('180').slice(0, 2).sort(), ['cm', 'lb']);
  for (const text of ['0', '7', '1.5', '2024', '123456']) assert.equal(units(text).length, 4, text);
  assert.deepEqual(units('-500'), []);
});

test('the scored order is clearly better than the fixed one', () => {
  const { result } = compare();
  assert.equal(result.n, 60);
  assert.ok(result.pass, JSON.stringify(result));
  assert.equal(mcnemar(5, 5), 1);
  assert.ok(Math.abs(mcnemar(9, 1) - 0.021484375) < 1e-9);
});

test('every entry says why, and names a unit on offer', () => {
  for (const [unit, { common, why, ranges, exact = [] }] of Object.entries(ODDS)) {
    assert.ok(usual.some((x) => x.unit === unit), unit);
    assert.ok(Number.isFinite(common) && why, unit);
    for (const [from, to, points, reason] of ranges) assert.ok(from < to && points > 0 && reason, `${unit} ${from}`);
    for (const [numbers, points, reason] of exact) assert.ok(numbers.length && points > 0 && reason, `${unit} ${numbers}`);
  }
});

test('one or two picks change little, more move a unit up, for numbers of about the same size most of all', () => {
  const before = units('32');
  for (const times of [1, 2]) assert.equal(units('32', picked('kg', 32, times))[0], 'f');
  assert.deepEqual(units('72', picked('ml', 72, 2)), units('72'));
  assert.equal(before[0], 'f');
  assert.equal(units('32', picked('ft', 32, 4))[0], 'ft');
  assert.equal(units('35', picked('ft', 32, 4))[0], 'ft');
  // A number of another size: the picks still count, but less.
  assert.equal(units('150', picked('ft', 32, 4))[0], 'lb');
  assert.equal(sizeOf(32), sizeOf(72));
  assert.notEqual(sizeOf(32), sizeOf(180));
  assert.notEqual(sizeOf(32), sizeOf(-32));
  assert.equal(sizeOf(0), '0');
});

test('a new pick weighs more than an old one', () => {
  assert.equal(units('32', picked('ft', 32, 4, 365))[0], 'f');
  // Pounds were picked more often, but long ago.
  let picks = picked('lb', 32, 8, 120);
  for (let i = 0; i < 4; i++) picks = pick(picks, 'ft', 32, NOW);
  assert.equal(units('32', picks)[0], 'ft');
  assert.deepEqual(pick(picked('lb', 32, 2, 400), 'ft', 32, NOW), { ft: [1, 1, 20819], 'ft 3': [1, 1, 20819] });
});

test('only the unit, a size, a count and a day are kept', () => {
  assert.doesNotMatch(JSON.stringify(picked('kg', 187.35, 5)), /187|35/);
  assert.deepEqual(timesPicked(fromCounts({ ft: 3, m: 1 }, NOW)), { ft: 3, m: 1 });
  assert.equal(units('32', fromCounts({ ft: 9 }, NOW)).includes('ft'), true);
});

test('a number with its unit is not scored', async () => {
  const never = () => { throw new Error('scored'); };
  for (const text of ['32 f', '32 m', '32 i', '32 ft', '95 F', '5 3/8', '5 3/8 f', '3/8', '2+2', 'hello', '7 ft 5 3/8 in']) assert.deepEqual(guessesFor(text, usual, never), guessesFor(text, usual), text);
  assert.equal((await ask('2400 lb')).answers[0].inputs.unit, 'lb');
});
