import assert from 'node:assert/strict';
import { test } from 'node:test';
import './helpers.js';
import { ask } from '../site/js/ask/index.js';
import { guessesFor, guessOrder } from '../site/js/ask/guesses.js';
import { shortNumber } from '../site/js/tape.js';
import { grouped, parseNumber, setDecimalComma } from '../site/js/tools/kit.js';

test('five digits or more before the point get separators', () => {
  for (const [plain, shown] of [
    ['129925000', '129,925,000'], ['12345', '12,345'], ['1234', '1234'], ['9999.99', '9999.99'], ['1234567.891234', '1,234,567.891234'], ['0.1234567', '0.1234567'], ['-54321.5', '-54,321.5'], ['$1500000.00', '$1,500,000.00'], ['= 34254 HUF', '= 34,254 HUF'], ['32808 ft 4 3/8 in', '32,808 ft 4 3/8 in'], ['1/100000', '1/100000'], ['', ''],
  ]) assert.equal(grouped(plain), shown);
  assert.equal(grouped(grouped('129925000')), '129,925,000');
});

test('where a comma is the decimal sign the separator is a narrow space, and the point stays', () => {
  setDecimalComma(true);
  try {
    assert.equal(grouped('129925000'), '129\u202f925\u202f000');
    assert.equal(grouped('34254.75'), '34\u202f254.75');
    for (const n of ['12345', '129925000', '34254.75', '-54321.5']) assert.equal(parseNumber(grouped(n)), Number(n));
  } finally { setDecimalComma(false); }
});

test('numbers with separators read back as what they were', async () => {
  for (const text of ['129,925,000', '129\u202f925\u202f000', '129\u2009925\u2009000', '129\u00a0925\u00a0000']) {
    assert.equal(parseNumber(text), 129925000);
    assert.equal((await ask(`${text} m to km`)).answers[0].rows[0].shown, '129925', text);
    // Alone it is an amount without a unit, not a date or an id.
    assert.equal(guessesFor(text, guessOrder({})).guesses.length, 4, text);
    assert.equal(guessesFor(text, guessOrder({})).guesses[0].inputs.value.replaceAll(',', ''), '129925000');
  }
  assert.equal(guessesFor('2065551234', guessOrder({})).guesses.length, 0);
  assert.equal((await ask('1700000000')).answers[0].tool, 'timestamp');
  assert.equal((await ask('12\u202f345 + 5')).answers[0].rows[0].shown, '12350');
  // An ordinary space still parts a number from a fraction, and two numbers from each other.
  assert.equal(parseNumber('5 3/8'), 5.375);
  assert.throws(() => parseNumber('12 345'));
});

test('numbers on the tape are short from a million', () => {
  for (const [n, text] of [[999999, '999999'], [1e6, '1M'], [130e6, '130M'], [129925000, '129.925M'], [-2.5e6, '-2.5M'], [1.5e9, '1.5B'], [2e12, '2T'], [50, '50'], [0, '0']]) assert.equal(shortNumber(n), text);
  // Neighbors stay apart.
  assert.notEqual(shortNumber(123456780), shortNumber(123456790));
});
