import { L, ToolError, parseNumber, formatNumber, blank, option } from './kit.js';

const percent = {
  id: 'percent', name: L('Percentages', '百分比'), category: 'numbers', keywords: ['%', 'discount', 'tip', 'change', '折扣', '涨幅'],
  fields: [
    { id: 'a', type: 'number', label: L('First number', '第一个数'), def: '15' },
    { id: 'b', type: 'number', label: L('Second number', '第二个数'), def: '80' },
  ],
  run({ a, b }) {
    if (blank(a) || blank(b)) return [];
    const x = parseNumber(a), y = parseNumber(b), f = formatNumber;
    const out = [{ label: L(`${f(x)}% of ${f(y)}`, `${f(y)} 的 ${f(x)}%`), value: f(x / 100 * y) }];
    if (y) out.push({ label: L(`${f(x)} as a share of ${f(y)}`, `${f(x)} 占 ${f(y)} 的比例`), value: `${f(x / y * 100)}%` });
    if (x) out.push({ label: L(`Change from ${f(x)} to ${f(y)}`, `从 ${f(x)} 到 ${f(y)} 的变化`), value: `${y > x ? '+' : ''}${f((y - x) / Math.abs(x) * 100)}%` });
    out.push({ label: L(`${f(y)} plus ${f(x)}%`, `${f(y)} 加 ${f(x)}%`), value: f(y * (1 + x / 100)) });
    out.push({ label: L(`${f(y)} minus ${f(x)}%`, `${f(y)} 减 ${f(x)}%`), value: f(y * (1 - x / 100)) });
    return out;
  },
};

const bases = [
  { v: '10', label: L('Decimal', '十进制'), digits: /^[0-9]+$/, prefix: '' },
  { v: '16', label: L('Hexadecimal', '十六进制'), digits: /^[0-9a-f]+$/i, prefix: '0x' },
  { v: '2', label: L('Binary', '二进制'), digits: /^[01]+$/, prefix: '0b' },
  { v: '8', label: L('Octal', '八进制'), digits: /^[0-7]+$/, prefix: '0o' },
];
const base = {
  id: 'base', name: L('Number bases', '进制转换'), category: 'numbers', keywords: ['binary', 'hex', 'decimal', 'octal', '二进制', '十六进制', '八进制'],
  fields: [
    { id: 'value', type: 'text', label: L('Whole number', '整数'), def: '255', mono: true },
    { id: 'from', type: 'select', label: L('Written in', '原进制'), def: 'auto', options: [option('auto', L('Detect (0x, 0b, 0o or decimal)', '自动识别（0x、0b、0o 或十进制）')), ...bases] },
  ],
  run({ value, from }) {
    if (blank(value)) return [];
    let s = value.replace(/[\s_,]/g, '');
    const negative = s.startsWith('-');
    if (negative) s = s.slice(1);
    const prefixed = bases.find((b) => b.prefix && s.toLowerCase().startsWith(b.prefix) && (from === 'auto' || from === b.v));
    const source = prefixed ?? bases.find((b) => b.v === (from === 'auto' ? '10' : from));
    if (prefixed) s = s.slice(2);
    if (!source.digits.test(s)) {
      throw new ToolError(`That isn’t a whole ${source.label.en.toLowerCase()} number.`, `这不是有效的${source.label.zh}整数。`);
    }
    const n = BigInt(source.prefix + (source.prefix ? s : s.replace(/^0+(?=\d)/, '')));
    return bases.filter((b) => b !== source).map((b) => ({ label: b.label, mono: true, value: (negative && n ? '-' : '') + n.toString(Number(b.v)) }));
  },
};

const NUMERALS = [['M', 1000], ['CM', 900], ['D', 500], ['CD', 400], ['C', 100], ['XC', 90], ['L', 50], ['XL', 40], ['X', 10], ['IX', 9], ['V', 5], ['IV', 4], ['I', 1]];
export const ROMAN = /^M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;
const roman = {
  id: 'roman', name: L('Roman numerals', '罗马数字'), category: 'numbers', keywords: ['roman', 'MCMXCIV'],
  fields: [{ id: 'value', type: 'text', label: L('Number or numeral', '数字或罗马数字'), def: '2026' }],
  run({ value }) {
    if (blank(value)) return [];
    const s = value.trim().toUpperCase();
    if (/^\d+$/.test(s)) {
      let n = Number(s);
      if (n < 1 || n > 3999) throw new ToolError('Roman numerals run from 1 to 3999.', '罗马数字的范围是 1 到 3999。');
      let out = '';
      for (const [r, v] of NUMERALS) while (n >= v) { out += r; n -= v; }
      return [{ label: L('Roman numeral', '罗马数字'), value: out }];
    }
    if (!ROMAN.test(s)) throw new ToolError('That isn’t a standard Roman numeral.', '这不是标准的罗马数字。');
    let total = 0, rest = s;
    for (const [r, v] of NUMERALS) while (rest.startsWith(r)) { total += v; rest = rest.slice(r.length); }
    return [{ label: L('Number', '数字'), value: String(total) }];
  },
};

/** Reads #rgb, #rrggbb(aa), rgb() and hsl() into {r,g,b,a}, or null. */
export function parseColor(text) {
  const s = text.trim().toLowerCase();
  const hex = s.match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/)?.[1];
  if (hex) {
    const full = hex.length < 6 ? [...hex].map((c) => c + c).join('') : hex;
    const [r, g, b, a = 255] = full.match(/../g).map((p) => parseInt(p, 16));
    return { r, g, b, a: a / 255 };
  }
  const fn = s.match(/^(rgb|hsl)a?\(([^)]+)\)$/);
  if (!fn) return null;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  const n = parts.map((p) => parseFloat(p));
  if (parts.length < 3 || parts.length > 4 || n.some(Number.isNaN)) return null;
  const a = parts[3] === undefined ? 1 : parts[3].endsWith('%') ? n[3] / 100 : n[3];
  const inside = (x, max) => x >= 0 && x <= max;
  if (!inside(a, 1)) return null;
  if (fn[1] === 'rgb') {
    const [r, g, b] = n.slice(0, 3).map((x, i) => (parts[i].endsWith('%') ? x * 2.55 : x));
    return [r, g, b].every((x) => inside(x, 255)) ? { r, g, b, a } : null;
  }
  const [h, sat, light] = [((n[0] % 360) + 360) % 360, n[1] / 100, n[2] / 100];
  if (!inside(sat, 1) || !inside(light, 1)) return null;
  const channel = (k0) => {
    const k = (k0 + h / 30) % 12;
    return 255 * (light - sat * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return { r: channel(0), g: channel(8), b: channel(4), a };
}

function toHsl({ r, g, b }) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min, l = (max + min) / 2;
  const h = !d ? 0 : max === R ? ((G - B) / d + 6) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [Math.round(h * 60) % 360, Math.round((d ? d / (1 - Math.abs(2 * l - 1)) : 0) * 100), Math.round(l * 100)];
}

const color = {
  id: 'color', name: L('Color codes', '颜色代码'), category: 'numbers', keywords: ['hex', 'rgb', 'hsl', 'colour', '颜色'],
  fields: [{ id: 'value', type: 'text', label: L('HEX, RGB or HSL', 'HEX、RGB 或 HSL'), def: '#ffc917', mono: true, picker: true }],
  run({ value }) {
    if (blank(value)) return [];
    const c = parseColor(value);
    if (!c) throw new ToolError('I can’t read that color. Try #ff8000, rgb(255, 128, 0) or hsl(30, 100%, 50%).', '无法识别该颜色。可以试试 #ff8000、rgb(255, 128, 0) 或 hsl(30, 100%, 50%)。');
    const rgb = [c.r, c.g, c.b].map(Math.round);
    const [h, s, l] = toHsl(c);
    const a = Number(c.a.toFixed(3)), clear = c.a < 1;
    const hex = `#${[...rgb, ...(clear ? [Math.round(c.a * 255)] : [])].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
    return [
      { label: L('Preview', '预览'), value: hex, kind: 'swatch' },
      { label: L('HEX', 'HEX'), value: hex, mono: true },
      { label: L('RGB', 'RGB'), value: clear ? `rgba(${rgb.join(', ')}, ${a})` : `rgb(${rgb.join(', ')})`, mono: true },
      { label: L('HSL', 'HSL'), value: clear ? `hsla(${h}, ${s}%, ${l}%, ${a})` : `hsl(${h}, ${s}%, ${l}%)`, mono: true },
    ];
  },
};

export const numberTools = [percent, base, roman, color];
