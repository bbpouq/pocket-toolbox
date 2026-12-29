// Orders the units a bare number could have: points for how common the unit is, for how well the number suits it, and for what was
// picked on this device before. The points themselves are in unit-odds.js. Nothing here leaves the device.
//
// Ideas, not code, from: Duckling (scores as sums of log-probabilities, with a fallback for what was never seen), Firefox's frecency
// (a pick loses half its weight every 30 days, worked out from its date when it is needed) and Firefox's adaptive history (what was
// picked for a like input counts for more than what is picked most overall).
import { ODDS, OUTSIDE, PICKS, RARE } from './unit-odds.js';

const DAY = 864e5;
const today = (now) => Math.floor(now / DAY);
/** Numbers of about the same size share a name: two steps for every factor of ten, below zero apart. The number itself is never stored. */
export const sizeOf = (value) => (value === 0 ? '0' : `${value < 0 ? '-' : ''}${Math.floor(2 * Math.log10(Math.abs(value)) + 1e-9)}`);

/** Points for a unit and a number, before anyone picked anything. */
export function odds(unit, value) {
  const { common, ranges, exact = [] } = ODDS[unit] ?? RARE;
  const fits = [...ranges.filter(([from, to]) => value >= from && value <= to).map((r) => r[2]), ...exact.filter(([numbers]) => numbers.includes(value)).map((e) => e[1])];
  return common + (fits.length ? Math.max(...fits) : OUTSIDE);
}

const faded = ([, left, day], now) => left * 0.5 ** (Math.max(today(now) - day, 0) / PICKS.halfLife);
const weigh = (entry, { weight, most }, now) => {
  if (!entry) return 0;
  return entry[0] < PICKS.few ? PICKS.little * Math.min(faded(entry, now), 2) : Math.min(weight * Math.log(1 + faded(entry, now)), most);
};
/** picks: { unit or "unit size": [times picked, what is left of them, on which day] } */
export const learned = (picks, unit, value, now) => weigh(picks[`${unit} ${sizeOf(value)}`], PICKS.same, now) + weigh(picks[unit], PICKS.any, now);

/** The picks with one more. Entries that have faded away are dropped. */
export function pick(picks, unit, value, now) {
  const next = Object.fromEntries(Object.entries(picks).filter(([, entry]) => faded(entry, now) > 0.1));
  for (const key of [unit, `${unit} ${sizeOf(value)}`]) next[key] = [(next[key]?.[0] ?? 0) + 1, Number(((next[key] ? faded(next[key], now) : 0) + 1).toFixed(3)), today(now)];
  return next;
}

/** V3.2 counted picks by unit alone: { unit: times }. They carry over as if made today. */
export const fromCounts = (counts, now = Date.now()) => Object.fromEntries(Object.entries(counts).map(([unit, n]) => [unit, [n, n, today(now)]]));
/** { unit: times picked }, for numbers of any size. */
export const timesPicked = (picks) => Object.fromEntries(Object.entries(picks).filter(([key]) => !key.includes(' ')).map(([unit, [n]]) => [unit, n]));

/** The units, likeliest first. Equal points keep the order they came in. */
export const rank = (units, value, picks = {}, now = Date.now()) => units
  .map((x) => ({ x, points: odds(x.unit, value) + learned(picks, x.unit, value, now) }))
  .sort((a, b) => b.points - a.points).map(({ x }) => x);
