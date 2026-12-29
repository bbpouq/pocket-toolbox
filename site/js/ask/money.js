// Questions about money: 100 usd to cny, $100 in yuan, 100美元换人民币, ¥7.8/L to $/gal.
import { NUMBER_SOURCE, parseNumber, plainDigits } from '../tools/kit.js';
import { getTool } from '../tools/index.js';
import { findUnits, symbolOf } from '../tools/units.js';
import { codesOf, exchange, money, spellings, USUAL } from '../tools/currency.js';

const quote = (s) => s.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&');
// A name made of letters has to end where the word does: 100 won, but not 100 wonders.
const MONEY = `(?:${spellings.map((s) => quote(s) + (/[a-z]$/.test(s) ? '(?![a-z])' : '')).join('|')})`;
const INTO = String.raw`(?:(?:to|in|into|as)(?![a-z])|=|->|→|(?:兑|兌)(?:换|換)?成?|(?:换|換|转|轉)(?:成|为|為)?|折合|等于|等於|是|到|合)\s*(?:多少)?`;
const PER = String.raw`(?:/|／|(?:per|an?)(?![a-z])|每|一)`;
const QUESTION = new RegExp(`^(?:(${MONEY})\\s*(${NUMBER_SOURCE})(?:\\s*(${MONEY}))?|(${NUMBER_SOURCE})\\s*(${MONEY}))(?:\\s*(${INTO})\\s*(.*?)|\\s*(${MONEY}))?\\s*[?？]?$`, 'i');
const PRICE = new RegExp(`^(?:(${MONEY})\\s*(${NUMBER_SOURCE})|(${NUMBER_SOURCE})\\s*(${MONEY}))\\s*${PER}\\s*(.+?)\\s*(?:${INTO})\\s*(${MONEY})(?:\\s*${PER}\\s*(.+?))?\\s*[?？]?$`, 'i');
const pairs = (froms, tos) => froms.flatMap((from) => tos.filter((to) => to !== from).map((to) => ({ from, to })));

/** Pounds are a weight, unless the other side is money. */
const STERLING = new RegExp(`^(${NUMBER_SOURCE})\\s*pounds?(?=\\s*${INTO}\\s*${MONEY}\\s*[?？]?$)`, 'i'), named = (s) => (/^pounds?$/i.test(s) ? ['GBP'] : codesOf(s));

/** "$100 in yuan" as { value, pairs: [{ from, to }] }. to is missing when none was named. Null when it isn't an amount of money we have rates for. */
export function readMoney(text) {
  const m = plainDigits(text).trim().replace(STERLING, '$1 GBP').match(QUESTION);
  if (!m) return null;
  const value = m[2] ?? m[4];
  let from = codesOf(m[1] ?? m[5]), target = m[7] ?? m[8] ?? '';
  // $100 CAD and ¥100 JPY say which dollar or yen it is. €100 usd asks for dollars.
  if (m[3]) {
    const second = codesOf(m[3]), sameSign = /^[$＄]$/.test(m[1]) ? second.every((code) => ['USD', 'CAD', 'AUD', 'HKD', 'TWD'].includes(code)) : second.some((code) => from.includes(code));
    if (sameSign) from = second; else target ||= m[3];
  }
  const s = target.toLowerCase();
  // While a name is being typed, as in "100 usd to c", there is no target yet.
  if (s && !named(s).length) return spellings.some((name) => name.startsWith(s)) ? { value, pairs: from.map((code) => ({ from: code })) } : null;
  const both = pairs(from, named(s));
  return { value, pairs: both.length ? both : from.map((code) => ({ from: code })) };
}

const PRICED = ['weight', 'volume', 'area', 'length'];
/** "¥7.8/L to $/gal" as [{ from, to, value, shown, label, text }], one for each currency it could be. Null when it is something else. */
export function readPriceInto(text) {
  const m = plainDigits(text).trim().match(PRICE);
  if (!m) return null;
  const value = m[2] ?? m[3], price = parseNumber(value), froms = codesOf(m[1] ?? m[4]), tos = codesOf(m[6]);
  const per = findUnits(m[5]).filter((x) => PRICED.includes(x.tool)), into = m[7] ? findUnits(m[7]) : per;
  const unit = per.find((x) => into.some((y) => y.tool === x.tool));
  if (price < 0 || !unit) return null;
  const other = into.find((x) => x.tool === unit.tool).unit, size = getTool(unit.tool).scale({ unit: other, to: unit.unit }).forward(1);
  const both = pairs(froms, tos);
  return (both.length ? both : [{ from: froms[0], to: froms[0] }]).map(({ from, to }) => ({
    from, to, value, label: `${to}/${symbolOf(other)}`, text: `${value} ${from}/${symbolOf(unit.unit)}`, into: `${to}/${symbolOf(other)}`, worth: () => money(exchange(price * size, from, to), to),
  }));
}

/** What to turn an amount into when nobody said: what was picked last, or else the usual ones. */
export const targetsFor = (from, last) => (last && last !== from ? [last] : USUAL.filter((code) => code !== from));
