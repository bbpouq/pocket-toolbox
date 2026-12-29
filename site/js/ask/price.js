// Prices for an amount of something: $3.50/gal as a price per liter. The money itself is never converted.
import { NUMBER_SOURCE, parseNumber, plainDigits, present } from '../tools/kit.js';
import { getTool } from '../tools/index.js';
import { findUnits } from '../tools/units.js';

/** What each unit is swapped for. */
const SWAPS = { gal: 'l', ukgal: 'l', l: 'gal', lb: 'kg', kg: 'lb', ft2: 'm2', m2: 'ft2' };
const LABELS = { gal: ['/US gal', '/美制加仑'], l: ['/L', '/升'], lb: ['/lb', '/磅'], kg: ['/kg', '/千克'], ft2: ['/ft²', '/平方英尺'], m2: ['/m²', '/平方米'] };
const SIGN = String.raw`(?:US|CA|C|A|HK|NT|NZ|SG?|MX|R)?[$＄€£¥￥₩₹₽₫฿₺₴₪₱]`, NAME = String.raw`(?:usd|cny|rmb|eur|gbp|jpy|krw|hkd|twd|cad|aud|inr|chf|sgd|mxn|thb|vnd|myr|idr|php|nzd|sek|nok|dkk|pln|czk|huf|try|aed|zar|brl|ils|kr|zł|kč|rm|rp|baht|pesos?|rupees?|dollars?|euros?|yuan|yen|美元|美金|人民币|欧元|日元|英镑|港币|加元|澳元|块钱|块|元)`;
const PRICE = new RegExp(`^(${SIGN}|${NAME})?\\s*(${NUMBER_SOURCE})\\s*(${SIGN}|${NAME})?\\s*(?:/|／|\\bper\\b|\\ban?\\b|每|一)\\s*(.+)$`, 'i');

/** "$3.50/gal" as { shown: "$0.92", label: ["/L", "/升"], exact? }, or null. */
export function readPrice(text) {
  const m = plainDigits(text).trim().match(PRICE);
  if (!m || Boolean(m[1]) === Boolean(m[3])) return null;
  const from = findUnits(m[4].trim()).find((x) => x.unit in SWAPS);
  if (!from) return null;
  const to = SWAPS[from.unit], price = parseNumber(m[2]), perUnit = getTool(from.tool).scale({ unit: from.unit, to }).forward(1);
  if (price < 0) return null;
  const worth = Number((price / perUnit).toPrecision(12)), cents = Math.round(Number((worth * 100).toPrecision(12))) / 100;
  // A price under ten cents needs more than two decimals to mean anything.
  const amount = worth >= 0.1 || worth === 0 ? cents.toFixed(2) : present(worth).shown;
  const space = /[a-z]$/i.test(m[1] ?? '') ? ' ' : '';
  return { shown: m[1] ? `${m[1]}${space}${amount}` : `${amount}${/^[a-z]/i.test(m[3]) ? ' ' : ''}${m[3]}`, label: LABELS[to] };
}
