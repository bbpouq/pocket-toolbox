// Sixty bare numbers with the unit someone most likely has in mind, to compare ways of ordering the conversions.
// Written before the scores in site/js/ask/unit-odds.js, and not changed to suit them. The answers are one person's judgment, not
// recorded searches. The five numbers named in the request (98.6, 72, 32, 2400, 180) have tests of their own and are left out here.
export const cases = [
  // [typed, unit, why]
  ['99.5', 'f', 'a slight fever'], ['101.3', 'f', 'a fever'], ['68', 'f', 'a thermostat in winter'], ['70', 'f', 'room temperature'], ['78', 'f', 'air conditioning in summer'],
  ['350', 'f', 'an oven'], ['375', 'f', 'an oven'], ['425', 'f', 'an oven'], ['450', 'f', 'an oven'], ['212', 'f', 'water boils'],
  ['85', 'f', 'a warm day'], ['90', 'f', 'a hot day'], ['50', 'f', 'a cool day'],
  ['-18', 'c', 'a freezer'], ['37', 'c', 'body temperature'], ['36.6', 'c', 'body temperature'], ['38.5', 'c', 'a fever'], ['37.2', 'c', 'body temperature'],
  ['2440', 'mm', 'the long side of an 8 ft sheet of plywood'], ['1220', 'mm', 'the short side of it'], ['600', 'mm', 'the depth of a kitchen cabinet'], ['1200', 'mm', 'a standard panel'], ['3000', 'mm', 'a length on a floor plan'],
  ['1800', 'mm', 'a table'], ['304.8', 'mm', 'a foot'], ['25.4', 'mm', 'an inch'], ['900', 'mm', 'the height of a worktop'],
  ['170', 'cm', 'someone’s height'], ['175', 'cm', 'someone’s height'], ['162.5', 'cm', 'someone’s height'], ['183', 'cm', 'someone’s height, 6 ft'], ['30.48', 'cm', 'a foot'], ['2.54', 'cm', 'an inch'],
  ['12', 'in', 'a foot'], ['55', 'in', 'a TV'], ['15.6', 'in', 'a laptop'], ['8.5', 'in', 'the short side of letter paper'], ['24', 'in', 'spacing between studs'], ['16', 'in', 'spacing between studs'], ['1.5', 'in', 'the real thickness of a two-by-four'], ['0.75', 'in', 'plywood'],
  ['5280', 'ft', 'a mile'], ['10000', 'ft', 'an altitude'], ['35000', 'ft', 'a plane'], ['29032', 'ft', 'Mount Everest'],
  ['150', 'lb', 'someone’s weight'], ['200', 'lb', 'someone’s weight'], ['225', 'lb', 'two plates a side on a barbell'], ['135', 'lb', 'one plate a side'], ['125', 'lb', 'someone’s weight'],
  ['23', 'kg', 'the limit for a checked bag'], ['62.5', 'kg', 'someone’s weight'],
  ['26.2', 'mi', 'a marathon'], ['13.1', 'mi', 'a half marathon'], ['3.1', 'mi', 'a 5K'], ['42.195', 'km', 'a marathon'], ['21.1', 'km', 'a half marathon'],
  ['750', 'ml', 'a bottle of wine'], ['355', 'ml', 'a can'], ['500', 'ml', 'a bottle of water'],
];
/**
 * What counts as clearly better, settled beforehand: the first item right at least 10 points more often, the numbers that changed for
 * the better outweighing the others beyond chance (exact McNemar test, p < 0.05), and the first four no worse.
 */
export const enough = { first: 0.1, chance: 0.05 };
