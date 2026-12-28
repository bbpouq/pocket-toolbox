// Chinese sums and numbers: 二加二, 三斤, 一斤半, 半杯, 一百五十磅, 一点五公斤.
import { plainDigits } from '../tools/kit.js';

const DIGITS = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const PLACES = { 十: 10, 百: 100, 千: 1000 };
const RUN = '[零〇一二两兩三四五六七八九十百千万]';

/** 一百五十 as 150, 半 as 0.5, 一点五 as 1.5, or null. */
export function readChineseNumber(text) {
  if (text === '半') return 0.5;
  const [whole, decimals, extra] = text.split('点');
  if (extra !== undefined || !whole || decimals === '') return null;
  let total = 0, section = 0, digit = null;
  for (const c of whole) {
    if (c in DIGITS) { if (digit) return null; digit = DIGITS[c]; }
    else if (c in PLACES) { section += (digit ?? 1) * PLACES[c]; digit = null; }
    else if (c === '万') { total += (section + (digit ?? 0)) * 10000; section = 0; digit = null; }
    else return null;
  }
  total += section + (digit ?? 0);
  if (decimals === undefined) return total;
  return [...decimals].every((c) => c in DIGITS) ? Number(`${total}.${[...decimals].map((c) => DIGITS[c]).join('')}`) : null;
}

const HALVED = /^([\d.]+)\s*(公斤|千克|公里|英里|英尺|英寸|加仑|斤|两|兩|杯|磅|米|升|里|吨|亩|克|汤匙|茶匙|大勺|小勺)半(.*)$/;

/** Rewrites a Chinese amount at the start of the text in digits. Other text comes back as it was. */
export function digitsFirst(text) {
  let s = text.trim();
  // 八分之三英寸, 五又八分之三英寸. 百分之 is a percentage.
  const part = `(\\d+|${RUN}+)`, fraction = s.match(new RegExp(`^(?:${part}又)?(?!百分)${part}分之${part}(?=.)`));
  if (fraction) {
    const [all, ...parts] = fraction, [whole, below, above] = parts.map((x) => x && (/^\d/.test(x) ? Number(x) : readChineseNumber(x)));
    if (below && above != null && whole !== null) return `${whole === undefined ? '' : `${whole} `}${above}/${below}${s.slice(all.length)}`;
  }
  const m = s.match(new RegExp(`^(半|${RUN}+(?:点${RUN}+)?)(?=.)`));
  if (m) {
    let number = m[1], rest = s.slice(number.length);
    // The last character may belong to the unit: 二两 is 2 两, 三千克 is 3 千克, 五百帕 is 5 百帕.
    const back = (/^$/.test(rest) && /[两兩]$/.test(number)) || (/^[克米瓦卡焦帕]/.test(rest) && /.千$/.test(number)) || (/^帕/.test(rest) && /.百$/.test(number));
    if (back) { rest = number.at(-1) + rest; number = number.slice(0, -1); }
    const n = readChineseNumber(number);
    if (n !== null) s = `${n}${rest}`;
  } else if (new RegExp(`^${RUN}+[两兩]$`).test(s)) {
    const n = readChineseNumber(s.slice(0, -1));
    if (n !== null) s = `${n}两`;
  }
  s = s.replace(/兩/g, '两');
  const pair = s.match(new RegExp(`^([\\d.]+)斤(${RUN}|\\d(?:\\.\\d+)?)两$`));
  if (pair) return `${Number((Number(pair[1]) + (readChineseNumber(pair[2]) ?? Number(pair[2])) / 10).toFixed(6))}斤`;
  const half = s.match(HALVED);
  return half ? `${Number(half[1]) + 0.5}${half[2]}${half[3]}` : s;
}

const SIGNS = { 加: '+', 减: '-', 減: '-', 乘: '*', 乘以: '*', 除以: '/' };
/**
 * 三乘以五等于多少 as "3 * 5", or null. Every part must be a whole number, so 加州 and 加元 stay as they are.
 * 除 alone isn't read: 三除六 means 6 ÷ 3 to some people and 3 ÷ 6 to others.
 */
export function chineseSum(text) {
  const parts = text.trim().replace(/\s*(?:(?:等于|等於|是)(?:多少|几|幾)?|[=＝])?\s*[?？]?$/, '').split(/(乘以|除以|[加减減乘])/);
  if (parts.length < 3) return null;
  const read = parts.map((part, i) => {
    if (i % 2) return SIGNS[part];
    const s = plainDigits(part).trim();
    return /^\d+(?:\.\d+)?$/.test(s) ? s : s && readChineseNumber(s);
  });
  return read.every((x) => x !== null && x !== '') ? read.join(' ') : null;
}
