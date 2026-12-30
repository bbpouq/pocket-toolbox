// Shared by every tool: bilingual text, errors, number reading and writing.

/** Bilingual text. The interface picks one with t(). */
export const L = (en, zh) => ({ en, zh });

/** Bad input, explained in both languages. Anything else thrown is a bug. */
export class ToolError extends Error {
  constructor(en, zh, ...args) { super(en); this.text = { ...L(en, zh), ...(args.length && { args }) }; }
}

const NUMBER = String.raw`[-+−]?(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d*)?|\.\d+)(?:e[-+]?\d+)?`;
export const NUMBER_SOURCE = String.raw`(?:[-+−]?\d+\s+\d+/\d+|[-+−]?\d+/\d+|${NUMBER})`;
const whole = new RegExp(`^${NUMBER_SOURCE}$`, 'i');

// The zero of each set of digits that phone keyboards in our languages can type.
const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xe50, 0xff10];
const FRACTIONS = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
/** ١٢٫٥ and १२.५ as 12.5, 1½ as 1 1/2, and 129 925 000 without its thin spaces. An ordinary space stays: it could be between two numbers. */
export const plainDigits = (text) => String(text).replace(/\p{Nd}/gu, (d) => {
  const c = d.codePointAt(0), zero = ZEROS.find((z) => c >= z && c < z + 10);
  return zero ? String(c - zero) : d;
}).replace(/٫/g, '.').replace(/٬/g, ',').replace(/(?<=\d)[\u202f\u2009\u00a0](?=\d{3}(?!\d))/g, '').replace(/(\d?)([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, before, c) => `${before && `${before} `}${FRACTIONS[c]}`).replace(/(?<=\d)⁄(?=\d)/g, '/');

// Whether 1,500 means one and a half (as in German) or fifteen hundred (as in English).
let decimalComma = false;
export const setDecimalComma = (on) => { decimalComma = on; };
function dropCommas(s) {
  const commas = s.split(',').length - 1;
  const isDecimal = commas === 1 && !s.includes('.') && (decimalComma || !/,\d{3}(?!\d)/.test(s));
  return isDecimal ? s.replace(',', '.') : s.replace(/,/g, '');
}

/**
 * Text with its large numbers easier to read: 129,925,000, from five digits before the point. Only for showing: what is copied, kept or
 * calculated with stays plain. Where a comma is the decimal sign, 12,345 would read as twelve and a bit, so there it is a narrow space that doesn't break.
 */
export const grouped = (text) => String(text).replace(/(?<![\d.,/\p{L}])\d{5,}(?![\d/])/gu, (n) => n.replace(/\B(?=(\d{3})+$)/g, decimalComma ? '\u202f' : ','));

/** Reads 1,234.5, 1,5, 1/2, 1 1/2 and 1e3. */
export function parseNumber(text) {
  const s = plainDigits(text).trim();
  const plain = dropCommas(s.replace(/−/g, '-'));
  const sign = plain.startsWith('-') ? -1 : 1;
  const fraction = plain.match(/^[-+]?(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  const n = fraction ? sign * (Number(fraction[1] ?? 0) + fraction[2] / fraction[3]) : Number(plain);
  if (!whole.test(s) || !Number.isFinite(n)) {
    throw new ToolError(`“${s}” isn’t a number I can read. Try 12.5, 1,200 or 1 1/2.`, `无法识别数字“${s}”。可以试试 12.5、1,200 或 1 1/2。`);
  }
  return n;
}

const SIZES = [[1e3, 'k', 'thousand'], [1e6, 'm|mn|mln|mil', 'millions?'], [1e9, 'b|bn', 'billions?'], [1e12, 't|tn', 'trillions?'], [1e4, null, '万|萬'], [1e8, null, '亿|億']];
/** What stands for thousands and more. The letters mean something else beside most things, so they count only where the context says so; the words always do. */
export const LARGE_LETTERS = SIZES.flatMap(([, letters]) => letters?.split('|') ?? []).sort((a, b) => b.length - a.length).join('|');
export const LARGE_WORDS = SIZES.map(([, , words]) => words).join('|');
/** 11 and M as 11000000. */
export function enlarge(number, size) {
  const [times] = SIZES.find(([, letters, words]) => new RegExp(`^(?:${letters ? `${letters}|` : ''}${words})$`, 'i').test(size));
  return String(Number((parseNumber(number) * times).toPrecision(15)));
}
const LARGE = new RegExp(`^(${NUMBER_SOURCE})\\s*(${LARGE_LETTERS}|${LARGE_WORDS})$`, 'i');
/** Like parseNumber, for a box that holds an amount of money: 11M and 1.5 billion are fine there. */
export function parseMoney(text) {
  const m = plainDigits(text).trim().match(LARGE);
  return parseNumber(m ? enlarge(m[1], m[2]) : text);
}

/** Seven significant digits, but never rounds away whole-number digits. */
export function formatNumber(n) {
  if (n === 0) return '0';
  const size = Math.abs(n);
  if (size >= 1e21 || size < 1e-6) return String(Number(n.toPrecision(7)));
  const s = size >= 1e6 ? String(Number(n.toPrecision(15)).toFixed(size >= 1e9 ? 0 : 2)) : String(Number(n.toPrecision(7)));
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** Rounds halves away from zero as people do, though 373.15 is stored as 373.1499…. */
export const roundTo = (n, places) => Math.sign(n) * Math.round(Number((Math.abs(n) * 10 ** places).toPrecision(13))) / 10 ** places;
/**
 * A number as people want to read it: whole tenths for temperatures, two decimals otherwise, and three significant
 * digits below 1, where two decimals would lose too much. exact is there only when that dropped something.
 */
export function present(n, { temperature = false } = {}) {
  const clean = Number(n.toPrecision(12));
  const rounded = temperature ? roundTo(clean, 1) : Math.abs(clean) < 1 ? Number(clean.toPrecision(3)) : Math.abs(clean) < 1e15 ? roundTo(clean, 2) : clean;
  const plain = (x) => { const s = String(Object.is(x, -0) ? 0 : x); return /e-/.test(s) ? x.toFixed(20).replace(/0+$/, '').replace(/^(-?0\.0{9}).*/, s) : s; };
  return { shown: plain(rounded), ...(rounded !== clean && { exact: plain(clean) }) };
}

export const blank = (s) => String(s ?? '').trim() === '';
export const option = (v, label) => ({ v, label });
