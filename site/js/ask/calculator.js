// Arithmetic: + − × ÷, brackets, decimals and percent signs, from any keyboard.
import { ToolError, parseNumber, plainDigits } from '../tools/kit.js';
import { isDate } from '../tools/time.js';

const TYPED = { '＋': '+', '－': '-', '−': '-', '–': '-', '×': '*', '＊': '*', '·': '*', '÷': '/', '／': '/', '（': '(', '）': ')', '．': '.', '％': '%', '＝': '=' };
const NUMBER = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:[.,]\d+)?|\.\d+/y;
// Things that look like subtraction or division but aren't.
const PHONE_OR_ID = /^\+?(?:\d{1,3}-)?(?:\d{3}-\d{3}-\d{4}|\d{3}-\d{4}-\d{4}|\d{3}-\d{2}-\d{4}|\d{3}-\d{4})$/, DATELIKE = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/;

/** The value of a sum such as "3×(4+5)", or null when the text isn't one. Throws a ToolError on division by zero. */
export function calculate(text) {
  const s = plainDigits(text).trim().replace(/[＋－−–×＊·÷／（）．％＝]/g, (c) => TYPED[c]).replace(/(\d)\s*[xX]\s*(?=[\d(])/g, (whole, d) => `${d}*`).replace(/\s*=\s*$/, '');
  if (s.length > 300 || !/[\d)%]\s*[-+*/]/.test(s) || /[^\d\s.,+\-*/()%]/.test(s) || isDate(s) || PHONE_OR_ID.test(s) || DATELIKE.test(s)) return null;
  // "100 + 10%" means different things to different calculators, so leave it.
  if (s.includes('%') && /[\d)%]\s*[-+]/.test(s)) return null;

  let at = 0;
  const next = () => { while (s[at] === ' ') at++; return s[at]; };
  const stop = Symbol('not a sum');
  const value = () => {
    const c = next();
    if (c === '-' || c === '+') { at++; return c === '-' ? -value() : value(); }
    let n;
    if (c === '(') {
      at++;
      n = sum();
      if (next() !== ')') throw stop;
      at++;
    } else {
      NUMBER.lastIndex = at;
      const m = NUMBER.exec(s);
      if (!m) throw stop;
      at = NUMBER.lastIndex;
      n = parseNumber(m[0]);
    }
    if (next() === '%') { at++; n /= 100; }
    return n;
  };
  const product = () => {
    let n = value();
    for (let c = next(); c === '*' || c === '/'; c = next()) {
      at++;
      const by = value();
      if (c === '/' && Math.abs(by) < 1e-15) throw new ToolError('Can’t divide by zero.', '不能除以 0。');
      n = c === '*' ? n * by : n / by;
    }
    return n;
  };
  const sum = () => {
    let n = product();
    for (let c = next(); c === '+' || c === '-'; c = next()) { at++; n = c === '+' ? n + product() : n - product(); }
    return n;
  };
  try {
    const n = sum();
    return next() === undefined && Number.isFinite(n) ? n : null;
  } catch (e) {
    if (e instanceof ToolError && e.text.en.startsWith('Can’t')) throw e;
    if (e === stop || e instanceof ToolError) return null;
    throw e;
  }
}
