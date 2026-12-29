// Money from one currency into another. The rates are put here by the page; see rates.js.
import { L, ToolError, blank, option, parseNumber, present, roundTo } from './kit.js';
import { COMMON_WORDS, CURRENCIES, EITHER, WHOLE } from './currencies.js';

const codesBySpelling = new Map([...CURRENCIES.flatMap(([code, name, more]) => [code, name.en, name.zh, ...more].map((s) => [s.toLowerCase(), [code]])), ...Object.entries(EITHER)]);
/** Every spelling, in lower case, longest first. */
export const spellings = [...codesBySpelling.keys()].sort((a, b) => b.length - a.length);
/** The currencies a spelling could mean. */
export const codesOf = (spelling) => codesBySpelling.get(spelling?.toLowerCase()) ?? [];

let table = null;
export const setRates = (next) => { table = next; };
export const hasRates = () => table !== null;
/** A table kept from an earlier version, or a day when one was missing, may not have them all. */
export const hasRate = (code) => Boolean(table?.rates[code]);
export const exchange = (amount, from, to) => (from === to ? amount : amount * table.rates[to] / table.rates[from]);
export const noRateFor = (code) => ({ ...L('No exchange rate for {0}.', '没有 {0} 的汇率。'), args: [code] });

/** An amount with as many decimals as people use for the currency. Less than the smallest coin keeps what it needs to not read as nothing. */
export function money(amount, code) {
  const places = WHOLE.has(code) ? 0 : 2, clean = Number(amount.toPrecision(12)), rounded = roundTo(clean, places);
  return clean !== 0 && Math.abs(rounded) < (places ? 0.1 : 1) ? present(clean).shown : rounded.toFixed(places);
}

/** The ones offered first, wherever there is a choice. */
export const USUAL = ['USD', 'EUR', 'GBP', 'JPY', 'CNY'];
const label = ([code, name]) => ({ ...name, currency: code });

/** The order on the page: { first, rest }, both codes. First the usual ones and those used lately, then the others by their name on screen. */
export function arrange(recent, nameOf, language) {
  const first = [...new Set([...USUAL, ...recent.filter((code) => CURRENCIES.some((c) => c[0] === code))])];
  const names = new Map(CURRENCIES.map((c) => [c[0], nameOf(label(c))]));
  return { first, rest: [...names.keys()].filter((code) => !first.includes(code)).sort((a, b) => names.get(a).localeCompare(names.get(b), language)) };
}
/** Everything a currency can be found by in a list: any of its names or signs, in English and Chinese. */
export const findableAs = (code) => [...codesBySpelling].filter(([, codes]) => codes.includes(code)).map(([s]) => s).join(' ');

export const currency = {
  id: 'currency', name: L('Currency', '货币'), category: 'units',
  keywords: ['money', 'exchange rate', 'rates', 'forex', 'fx', '汇率', '匯率', '外汇', '钱', 
    // Only whole words: “Chinese” or “British” alone is not about money.
    ...CURRENCIES.flatMap(([code, name, more]) => [code, name.zh, ...more].filter((s) => s.length > 1 && !/[\s$¥.]/.test(s) && !COMMON_WORDS.has(s.toLowerCase())))],
  units: CURRENCIES.map((c) => option(c[0], label(c))),
  pairOf: (code) => (code === 'USD' ? 'EUR' : 'USD'),
  scale: ({ unit, to }) => { const known = hasRate(unit) && hasRate(to); return { forward: (x) => (known ? exchange(x, unit, to) : x), back: (y) => (known ? exchange(y, to, unit) : y), min: 0 }; },
  everyday: (outputs, { unit }) => USUAL.map((code) => outputs.find((o) => o.id === code)).filter((o) => o && o !== outputs[0] && o.id !== unit),
  read: parseNumber,
  fields: [
    { id: 'value', type: 'number', label: L('Amount', '数值'), def: '100' },
    { id: 'unit', type: 'select', label: L('Unit', '单位'), def: 'USD', options: CURRENCIES.map((c) => option(c[0], label(c))) },
  ],
  /** Nothing to show without rates: the page says why. */
  run({ value, unit, to }) {
    if (blank(value)) return [];
    const amount = parseNumber(value);
    if (!table) return [];
    const first = to && to !== unit ? to : this.pairOf(unit);
    for (const code of [unit, first]) if (!hasRate(code)) { const { en, zh } = noRateFor(code); throw new ToolError(en, zh, code); }
    return CURRENCIES.filter(([code]) => code !== unit && hasRate(code)).sort((a, b) => (b[0] === first) - (a[0] === first))
      .map((c) => { const shown = money(exchange(amount, unit, c[0]), c[0]); return { id: c[0], label: label(c), value: shown, shown }; });
  },
};
