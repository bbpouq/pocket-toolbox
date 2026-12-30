// What a number without a clear unit could mean: 32 could be °F, inches, pounds or feet.
import { NUMBER_SOURCE, parseNumber, plainDigits } from '../tools/kit.js';
import { getTool } from '../tools/index.js';
import { namesOf, symbolOf } from '../tools/units.js';
import { suggest } from '../smart.js';
import { asTyped, writeOut } from './shorthand.js';

const MOST = 4, OFTEN = 3;
/** Units on offer, in their usual order: [tool, unit]. A bare number gets the first few, a started unit the ones it could become. */
const UNITS = [
  ['temperature', 'f'], ['length', 'in'], ['weight', 'lb'], ['length', 'ft'], ['temperature', 'c'], ['weight', 'kg'], ['length', 'cm'], ['length', 'm'], ['length', 'mi'], ['length', 'mm'], ['length', 'km'],
  ['weight', 'oz'], ['weight', 'g'], ['volume', 'l'], ['volume', 'gal'], ['volume', 'ml'], ['volume', 'floz'], ['volume', 'cup'], ['length', 'yd'], ['speed', 'mph'], ['speed', 'kmh'],
  ['area', 'ft2'], ['area', 'm2'], ['pressure', 'psi'], ['volume', 'tbsp'], ['volume', 'tsp'], ['volume', 'qt'], ['volume', 'pt'], ['pressure', 'bar'], ['pressure', 'kpa'], ['weight', 'jin'], ['weight', 'st'], ['volume', 'ft3'], ['volume', 'yd3'], ['pressure', 'mpa'], ['torque', 'nm'], ['flow', 'gpm'], ['flow', 'cfm'],
].map(([tool, unit]) => ({ tool, unit }));

/** The order for this visit: units picked often come first. counts is { unit: times picked }. */
export const guessOrder = (counts) => UNITS.map((x, i) => ({ ...x, i, often: counts[x.unit] >= OFTEN ? counts[x.unit] : 0 })).sort((a, b) => b.often - a.often || a.i - b.i);

/** An amount as someone would type it: 96 °F, not 96 f, wherever the symbol can be read back. */
export const typed = (tool, unit, value) => `${value} ${tool === 'currency' ? unit : namesOf(tool, unit).some((name) => name.toLowerCase() === symbolOf(unit).toLowerCase()) ? symbolOf(unit) : unit === 'mil' ? symbolOf(unit) : unit}`;

// ft² is reached from "sq" and ft³ from "cu", so that "f" offers only feet and "c" nothing cubic. Nobody typing "u" or "c" is after US gallons or cc.
const canBecome = ({ tool, unit }, typed) => !(typed === 'c' && symbolOf(unit).includes('³')) && namesOf(tool, unit).some((name) => !/[²³23]|^(US|UK|cc)\b/.test(name) && name.toLowerCase().startsWith(typed));
/** One letter could still turn into many units, unless it is a capital, as in 95 F. */
const isOpen = (typed) => /^[a-z°]$/.test(typed);
const NUMBER = new RegExp(`^(${NUMBER_SOURCE})\\s*(\\D*)$`, 'i');

/**
 * What to offer for some text: { lead, scored, guesses: [{ tool, unit, inputs, text, shown }] }. text is the question a guess stands for, shown its answer.
 * lead means these are the likeliest answers, ahead of any other reading: a bare number, or a fraction with a unit just started.
 * scored means the order came from ranked. None when the text is clear already, or isn't an amount. ranked(order, value) puts the units in order for a bare number; anything
 * else, such as a fraction or a unit just started, goes by the order itself.
 */
export function guessesFor(input, order, ranked = () => order) {
  const none = { lead: false, guesses: [] }, long = writeOut(input), s = long?.text ?? input.trim(), m = plainDigits(s).match(NUMBER);
  if (!m) return none;
  const [, number, unit] = m, typed = unit.trim(), bare = !typed;
  // Longer numbers are dates, phone numbers and ids. 100/4 is a sum, but 3/8 is more likely a size.
  // One with separators in it is an amount, however long.
  const separated = long || !/\p{Nd}{8}|\d{4,}e|\de/iu.test(s);
  if ((!separated && Math.abs(parseNumberOr(number)) >= 1e7) || (bare && ((/^[-+]?\d+\/\d+$/.test(number) && !isSize(number)) || (!long && suggest(s)[0]?.tool === 'timestamp')))) return none;

  // Fractions are measured with rulers and scales. Nobody reads 5 3/8 off a thermometer.
  const fraction = number.includes('/'), millions = Math.abs(parseNumberOr(number)) >= 1e6;
  let fits = bare && fraction ? ['in', 'ft', 'lb'].map((id) => order.find((x) => x.unit === id)) : bare ? ranked(order, parseNumber(number)) : order;
  if (!bare) {
    const exact = order.some((x) => namesOf(x.tool, x.unit).includes(typed)) || suggest(s).some((x) => getTool(x.tool).units);
    if (exact && !isOpen(typed)) return none;
    fits = order.filter((x) => canBecome(x, typed.toLowerCase()) && !(fraction && x.tool === 'temperature'));
    if (exact && fits.length < 2) return none;
  }
  const guesses = [];
  for (const { tool: id, unit: from } of fits) {
    if (guesses.length === MOST) break;
    const tool = getTool(id), inputs = { value: number, unit: from };
    if (parseNumber(number) < 0 && id !== 'temperature') continue;
    // Nothing people measure is that hot.
    if (millions && id === 'temperature') continue;
    let first;
    // A temperature below absolute zero has no answer, so it isn't offered.
    try { [first] = tool.run(inputs); } catch (e) { if (e.text) continue; throw e; }
    const answer = first.id === 'ftin' ? first.shown : `${first.shown} ${symbolOf(first.id)}`;
    guesses.push({ tool: id, unit: from, inputs, text: asTyped(long, `${number} ${symbolOf(from)}`), shown: `${first.off ? '≈' : '='} ${answer}` });
  }
  return { lead: bare || fraction, scored: bare && !fraction, guesses };
}
const isSize = (text) => { const [above, below] = text.split('/').map(Number); return above > 0 && above < below && [2, 3, 4, 5, 6, 8, 16, 32, 64].includes(below); };
const parseNumberOr = (text) => { try { return parseNumber(text); } catch { return Infinity; } };
