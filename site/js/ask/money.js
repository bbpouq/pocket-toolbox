// Questions about money: 100 usd to cny, $100 in yuan, 100美元换人民币, ¥7.8/L to $/gal.
import { NUMBER_SOURCE, parseNumber, plainDigits } from '../tools/kit.js';
import { getTool } from '../tools/index.js';
import { findUnits, symbolOf } from '../tools/units.js';
import { DOLLARS, WITH_MONEY, WITHOUT_RATE } from '../tools/currencies.js';
import { codesOf, exchange, money, spellings, USUAL } from '../tools/currency.js';

const quote = (s) => s.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&');
// A name made of letters has to end where the word does: 100 won, but not 100 wonders.
const oneOf = (names) => `(?:${names.map((s) => quote(s) + (/[a-zđł]$/.test(s) ? '(?![a-z])' : '')).join('|')})`;
/** Any way to write a currency we have rates for, as the source of a pattern. */
export const MONEY = oneOf(spellings);
export const INTO = String.raw`(?:(?:to|in|into|as)(?![a-z])|=|->|→|(?:兑|兌)(?:换|換)?成?|(?:换|換|转|轉)(?:成|为|為)?|折合|等于|等於|是|到|合)\s*(?:多少)?`;
const PER = String.raw`(?:/|／|(?:per|an?)(?![a-z])|每|一)`;
const QUESTION = new RegExp(`^(?:(${MONEY})\\s*(${NUMBER_SOURCE})(?:\\s*(${MONEY}))?|(${NUMBER_SOURCE})\\s*(${MONEY}))(?:\\s*(${INTO})\\s*(.*?)|\\s*(${MONEY}))?\\s*[?？]?$`, 'i');
const PRICE = new RegExp(`^(?:(${MONEY})\\s*(${NUMBER_SOURCE})|(${NUMBER_SOURCE})\\s*(${MONEY}))\\s*${PER}\\s*(.+?)\\s*(?:${INTO})\\s*(${MONEY})(?:\\s*${PER}\\s*(.+?))?\\s*[?？]?$`, 'i');
const pairs = (froms, tos) => froms.flatMap((from) => tos.filter((to) => to !== from).map((to) => ({ from, to })));

/** Pounds are a weight and ft is a length, unless the other side is money. */
const BESIDE = new RegExp(`^(?:(${NUMBER_SOURCE})\\s*(${Object.keys(WITH_MONEY).join('|')})|(r)\\s*(${NUMBER_SOURCE}))(?=\\s*${INTO}\\s*${MONEY}\\s*[?？]?$)`, 'i');
const named = (s) => (s !== 'r' && WITH_MONEY[s] ? [WITH_MONEY[s]] : codesOf(s));

/** "$100 in yuan" as { value, pairs: [{ from, to }], open? }. to is missing when none was named, and open says that the text ends in "to". Null when it isn't an amount in a currency on our list. */
export function readMoney(text) {
  const m = plainDigits(text).trim().replace(BESIDE, (_, n, name, sign, after) => `${n ?? after} ${WITH_MONEY[(name ?? sign).toLowerCase()]}`).match(QUESTION);
  if (!m) return null;
  const value = m[2] ?? m[4];
  let from = codesOf(m[1] ?? m[5]), target = m[7] ?? m[8] ?? '';
  // $100 CAD and ¥100 JPY say which dollar or yen it is. €100 usd asks for dollars.
  if (m[3]) {
    const second = codesOf(m[3]), sameSign = /^[$＄]$/.test(m[1]) ? second.every((code) => DOLLARS.includes(code)) : second.some((code) => from.includes(code));
    if (sameSign) from = second; else target ||= m[3];
  }
  const s = target.toLowerCase();
  // While a name is being typed, as in "100 usd to c", there is no target yet.
  if (s && !named(s).length) return spellings.some((name) => name.startsWith(s)) ? { value, pairs: from.map((code) => ({ from: code })) } : null;
  const both = pairs(from, named(s));
  return { value, pairs: both.length ? both : from.map((code) => ({ from: code })), ...(!s && /^to$/i.test(m[6]?.trim()) && { open: true }) };
}

const missing = new Map(Object.entries(WITHOUT_RATE).flatMap(([code, names]) => names.map((s) => [s.toLowerCase(), code])));
const MISSING = oneOf([...missing.keys()].sort((a, b) => b.length - a.length));
export const ANY_MONEY = `(?:${MONEY}|${MISSING})`;
const NAMELESS = new RegExp(`^(?:${NUMBER_SOURCE}\\s*(${MISSING})|(${MISSING})\\s*${NUMBER_SOURCE})(?:\\s*${INTO}.*|\\s*${MONEY})?\\s*[?？]?$`, 'i');
const TO_NAMELESS = new RegExp(`^(?:${MONEY}\\s*${NUMBER_SOURCE}|${NUMBER_SOURCE}\\s*${MONEY})\\s*(?:${INTO}\\s*([a-z]{3}|${MISSING})|(${MISSING}))\\s*[?？]?$`, 'i');
const FROM_NAMELESS = new RegExp(`^(?:${NUMBER_SOURCE}\\s*([a-z]{3})|([a-z]{3})\\s*${NUMBER_SOURCE})\\s*${INTO}\\s*${MONEY}\\s*[?？]?$`, 'i');
const isCurrency = (code) => { try { return new Intl.DisplayNames('en', { type: 'currency' }).of(code) !== code; } catch { return false; } };
/** The code of a currency someone asks about that is not on our list: RUB for 100 rubles, XYZ for 100 usd to xyz. Null when it isn't about one. */
export function unlistedCurrency(text) {
  const s = plainDigits(text).trim(), m = s.match(NAMELESS) ?? s.match(TO_NAMELESS) ?? s.match(FROM_NAMELESS), word = m?.[1] ?? m?.[2];
  if (!word) return null;
  // Three letters opposite a currency are a currency, unless they are a unit: 100 lbs to usd.
  const code = missing.get(word.toLowerCase()) ?? word.toUpperCase();
  return missing.has(word.toLowerCase()) || !findUnits(word).length || isCurrency(code) ? code : null;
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

/** What to turn an amount into when nobody said: what was picked last, or else the usual ones. After "to" there is still a choice, so then it is both. */
export const targetsFor = (from, last, open = false) => (open ? [...new Set([last, ...USUAL])].filter((code) => code && code !== from).slice(0, 4) : last && last !== from ? [last] : USUAL.filter((code) => code !== from));
