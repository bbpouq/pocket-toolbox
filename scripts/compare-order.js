// Compares the fixed order of the conversions under a bare number with the scored one, on the cases in tests/bare-numbers.js.
// Run: node scripts/compare-order.js [--all]
import '../tests/helpers.js';
import { cases, enough } from '../tests/bare-numbers.js';
import { guessesFor, guessOrder } from '../site/js/ask/guesses.js';
import { rank } from '../site/js/ask/rank.js';

const order = guessOrder({});
const units = (text, ranked) => guessesFor(text, order, ranked).guesses.map((g) => g.unit);
/** The chance of a split at least this uneven if neither way were better. */
export function mcnemar(better, worse) {
  const n = better + worse, choose = (k) => { let c = 1; for (let i = 0; i < k; i++) c = c * (n - i) / (i + 1); return c; };
  let tail = 0;
  for (let k = Math.max(better, worse); k <= n; k++) tail += choose(k);
  return Math.min(1, 2 * tail / 2 ** n);
}
export function compare() {
  const rows = cases.map(([text, unit, why]) => ({ text, unit, why, fixed: units(text), scored: units(text, rank) }));
  const rate = (way, n, list = rows) => list.filter((r) => r[way].slice(0, n).includes(r.unit)).length;
  const first = (r, way) => r[way][0] === r.unit;
  const better = rows.filter((r) => first(r, 'scored') && !first(r, 'fixed')).length, worse = rows.filter((r) => first(r, 'fixed') && !first(r, 'scored')).length;
  const result = { n: rows.length, fixed: { first: rate('fixed', 1), four: rate('fixed', 4) }, scored: { first: rate('scored', 1), four: rate('scored', 4) }, better, worse, chance: mcnemar(better, worse) };
  result.pass = (result.scored.first - result.fixed.first) / rows.length >= enough.first && result.chance < enough.chance && result.scored.four >= result.fixed.four;
  return { rows, result, rate };
}

if (process.argv[1] === import.meta.filename) {
  const { rows, result, rate } = compare(), n = rows.length, share = (k, of = n) => `${k}/${of} (${Math.round(100 * k / of)}%)`;
  console.log(`               first right      in the first four`);
  for (const way of ['fixed', 'scored']) console.log(`${way.padEnd(14)} ${share(result[way].first).padEnd(16)} ${share(result[way].four)}`);
  console.log(`changed for the better ${result.better}, for the worse ${result.worse}, by chance p = ${result.chance.toPrecision(2)}. ${result.pass ? 'Clearly better.' : 'NOT clearly better.'}`);
  console.log('\nby answer      fixed first/four   scored first/four');
  for (const unit of [...new Set(rows.map((r) => r.unit))]) { const list = rows.filter((r) => r.unit === unit); console.log(`${unit.padEnd(5)} of ${String(list.length).padEnd(4)}  ${rate('fixed', 1, list)}/${rate('fixed', 4, list)}                ${rate('scored', 1, list)}/${rate('scored', 4, list)}`); }
  console.log('\nscored, not first:');
  for (const r of rows) if (r.scored[0] !== r.unit || process.argv.includes('--all')) console.log(`${r.text.padEnd(8)} ${r.unit.padEnd(3)} ${r.why.padEnd(44)} fixed ${r.fixed.join(' ').padEnd(14)} scored ${r.scored.join(' ')}`);
}
