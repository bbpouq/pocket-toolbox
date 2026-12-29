// Money from one currency into another. The rates are put here by the page; see rates.js.
import { L, blank, option, parseNumber, present, roundTo } from './kit.js';

/** [code, name, how else people write it]. Longer spellings win, so NT$ is not read as $. */
const CURRENCIES = [
  ['USD', L('US Dollar', '美元'), ['$', '＄', 'US$', 'US dollar', 'US dollars', 'dollar', 'dollars', 'bucks', '美金', '美刀']],
  ['EUR', L('Euro', '欧元'), ['€', 'euros', '歐元']],
  ['GBP', L('British Pound', '英镑'), ['£', '￡', 'pound sterling', 'pounds sterling', 'British pounds', 'quid', '英鎊']],
  ['JPY', L('Japanese Yen', '日元'), ['JP¥', 'yen', '日圆', '日圓', '日币', '日幣', '円']],
  ['CNY', L('Chinese Yuan', '人民币'), ['CN¥', 'RMB', 'yuan', 'renminbi', '人民幣', '元', '块', '块钱', '塊']],
  ['TWD', L('New Taiwan Dollar', '新台币'), ['NT$', 'NTD', 'Taiwan dollar', 'Taiwan dollars', '台币', '台幣', '臺幣', '新台幣', '新臺幣']],
  ['HKD', L('Hong Kong Dollar', '港币'), ['HK$', 'Hong Kong dollars', '港元', '港幣', '港纸']],
  ['KRW', L('South Korean Won', '韩元'), ['₩', '￦', 'won', 'Korean won', '韓元', '韩币', '韓幣']],
  ['CAD', L('Canadian Dollar', '加元'), ['CA$', 'C$', 'Canadian dollars', '加币', '加幣', '加拿大元']],
  ['AUD', L('Australian Dollar', '澳元'), ['AU$', 'A$', 'Australian dollars', '澳币', '澳幣']],
];
/** Spellings that could be two currencies. */
const EITHER = { '¥': ['CNY', 'JPY'], '￥': ['CNY', 'JPY'] };

const codesBySpelling = new Map([...CURRENCIES.flatMap(([code, name, more]) => [code, name.en, name.zh, ...more].map((s) => [s.toLowerCase(), [code]])), ...Object.entries(EITHER)]);
/** Every spelling, in lower case, longest first. */
export const spellings = [...codesBySpelling.keys()].sort((a, b) => b.length - a.length);
/** The currencies a spelling could mean. */
export const codesOf = (spelling) => codesBySpelling.get(spelling?.toLowerCase()) ?? [];

let table = null;
export const setRates = (next) => { table = next; };
export const hasRates = () => table !== null;
export const exchange = (amount, from, to) => (from === to ? amount : amount * table.rates[to] / table.rates[from]);

const WHOLE = new Set(['JPY', 'KRW']);
/** An amount with as many decimals as the currency has coins for. Less than the smallest coin keeps what it needs to not read as nothing. */
export function money(amount, code) {
  const places = WHOLE.has(code) ? 0 : 2, clean = Number(amount.toPrecision(12)), rounded = roundTo(clean, places);
  return clean !== 0 && Math.abs(rounded) < (places ? 0.1 : 1) ? present(clean).shown : rounded.toFixed(places);
}

/** The ones offered first, wherever there is a choice. */
export const USUAL = ['USD', 'EUR', 'GBP', 'JPY', 'CNY'];
const label = ([code, name]) => ({ ...name, currency: code });

export const currency = {
  id: 'currency', name: L('Currency', '货币'), category: 'units',
  keywords: ['money', 'exchange rate', 'rates', 'forex', 'fx', '汇率', '匯率', '外汇', '钱', 
    // Only whole words: “Chinese” or “British” alone is not about money.
    ...CURRENCIES.flatMap(([code, name, more]) => [code, name.zh, ...more.filter((s) => s.length > 1 && !/[\s$¥]/.test(s))])],
  units: CURRENCIES.map((c) => option(c[0], label(c))),
  pairOf: (code) => (code === 'USD' ? 'EUR' : 'USD'),
  scale: ({ unit, to }) => ({ forward: (x) => (table ? exchange(x, unit, to) : x), back: (y) => (table ? exchange(y, to, unit) : y), min: 0 }),
  everyday: (outputs, { unit }) => USUAL.map((code) => outputs.find((o) => o.id === code)).filter((o) => o && o !== outputs[0] && o.id !== unit),
  /** All of them fit on the page, the usual ones first. */
  inOrder: (outputs) => outputs.slice(1),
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
    return CURRENCIES.filter(([code]) => code !== unit).sort((a, b) => (b[0] === first) - (a[0] === first))
      .map((c) => { const shown = money(exchange(amount, unit, c[0]), c[0]); return { id: c[0], label: label(c), value: shown, shown }; });
  },
};
