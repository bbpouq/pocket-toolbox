// Works out what someone might want from whatever they typed or pasted.
import { tools, getTool } from './tools/index.js';
import { readQuantity } from './tools/units.js';
import { NUMBER_SOURCE, plainDigits } from './tools/kit.js';
import { ROMAN, parseColor } from './tools/numbers.js';
import { fromBase64, fromHex, textOf, readJwt } from './tools/encode.js';
import { formatJson } from './tools/text.js';
import { isDate } from './tools/time.js';

const decode = (tool, text, more) => ({ tool, inputs: { mode: 'decode', text, ...more } });
const worksAs = (attempt) => { try { return attempt(); } catch { return false; } };

// Each reader takes trimmed text and returns suggestions, surest reader first.
const readers = [
  readQuantity,
  (s) => {
    const text = plainDigits(s).replace(/％/g, '%').replace(/\s*(?:是|等于)多少[?？]?$/, ''), N = NUMBER_SOURCE;
    const m = text.match(new RegExp(`^(${N})\\s*%\\s*(?:of|的|×|x|\\*)?\\s*(${N})$`, 'i'));
    if (m) return { tool: 'percent', inputs: { a: m[1], b: m[2] } };
    // Chinese also says it the other way round: 64的15%.
    const turned = text.match(new RegExp(`^(${N})\\s*的\\s*(${N})\\s*%$`, 'i'));
    return turned && { tool: 'percent', inputs: { a: turned[2], b: turned[1] } };
  },
  (s) => { const m = s.match(/^(\S+)\s*(?:to|until|→|~|到|至)\s*(\S+)$/); return m && isDate(m[1]) && isDate(m[2]) && { tool: 'datediff', inputs: { from: iso(m[1]), to: iso(m[2]) } }; },
  (s) => (/^\d{9,10}$|^\d{13}$|^\d{16}$|^\d{19}$/.test(s) || isDate(s) || /^\d{4}-\d\d-\d\dT[\d:.]+(Z|[-+]\d\d:?\d\d)$/i.test(s)) && { tool: 'timestamp', inputs: { value: s } },
  (s) => /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(s) && isDate(s) && [{ tool: 'datediff', inputs: { from: iso(s) } }, { tool: 'dateadd', inputs: { date: iso(s) } }],
  (s) => /^-?0x[0-9a-f]+$|^-?0b[01]+$|^-?0o[0-7]+$/i.test(s) && { tool: 'base', inputs: { value: s, from: 'auto' } },
  (s) => (s.startsWith('#') || /^(rgb|hsl)a?\(/i.test(s)) && parseColor(s) && { tool: 'color', inputs: { value: s } },
  (s) => readJwt(s) && { tool: 'jwt', inputs: { text: s } },
  (s) => /^[[{]/.test(s) && (worksAs(() => formatJson(s, null)) || /^[[{]\s*["{[\d]/.test(s)) && { tool: 'json', inputs: { text: s } },
  (s) => /%[0-9a-f]{2}/i.test(s) && worksAs(() => decodeURIComponent(s)) && decode('url', s),
  (s) => /&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/i.test(s) && decode('html', s),
  (s) => /\\u\{?[0-9a-f]{4}|\\x[0-9a-f]{2}/i.test(s) && decode('unicode', s),
  (s) => /^[.\-−–—•·_/|\s]+$/.test(s) && /[.\-•·−–—_]{2}|[.\-•·] /.test(s) && decode('morse', s),
  (s) => (/^([0-9a-f]{2}[\s:,]+)+[0-9a-f]{2}$/i.test(s) || /^(?=.*\d)[0-9a-f]{8,}$/i.test(s)) && textOf(fromHex(s) ?? BAD) !== null && decode('hex', s),
  (s) => /^[A-Za-z0-9+/_\-\s]{8,}={0,2}$/.test(s) && !/\s\S{1,30}\s/.test(s) && textOf(fromBase64(s) ?? BAD) !== null && decode('base64', s),
  (s) => /^[MDCLXVI]{2,}$/.test(s) && ROMAN.test(s) && { tool: 'roman', inputs: { value: s } },
  (s) => /^-?\d+$/.test(s) && [{ tool: 'base', inputs: { value: s, from: 'auto' } }, ...(s > 0 && s < 4000 ? [{ tool: 'roman', inputs: { value: s } }] : [])],
];
const BAD = new Uint8Array([0xff]);
const iso = (s) => s.split(/[-/]/).map((p) => p.padStart(2, '0')).join('-');

const forAnyText = ['base64', 'url', 'qr', 'hash', 'count', 'case', 'morse'];

/** Suggestions [{tool, inputs, generic?}] for some text, likeliest first. generic: nothing was recognised, so these are tools that take any text. */
export function suggest(text) {
  const s = text.trim();
  if (!s) return [];
  const found = readers.flatMap((read) => read(s) || []);
  if (found.length) return found.filter((x, i) => found.findIndex((y) => y.tool === x.tool) === i);
  return forAnyText.filter((id) => id !== 'morse' || /^[\w\s.,?!]{1,40}$/.test(s)).map((tool) => ({ tool, generic: true, inputs: { text, ...(getTool(tool).fields.some((f) => f.id === 'mode') && { mode: 'encode' }) } }));
}

const words = tools.map((tool) => ({ tool, names: Object.values(tool.name).map((n) => n.toLowerCase()), keywords: tool.keywords.map((k) => k.toLowerCase()) }));
/** Tools whose name or keywords match, best first. nameOf gives a tool's name in the language on screen. */
export function searchTools(query, nameOf) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const score = ({ tool, names: known, keywords }) => {
    const names = nameOf ? [...known, nameOf(tool).toLowerCase()] : known;
    if (names.includes(q)) return 6;
    if (names.some((n) => n.startsWith(q))) return 5;
    if (keywords.includes(q)) return 4;
    if (names.some((n) => n.includes(q))) return 3;
    if (q.length > 1 && keywords.some((k) => k.startsWith(q))) return 2;
    return q.length > 2 && keywords.some((k) => k.includes(q)) ? 1 : 0;
  };
  return words.map((w) => [score(w), w.tool]).filter(([n]) => n).sort((a, b) => b[0] - a[0]).map(([, tool]) => tool);
}

/** How many letters must change to turn one word into another, up to a limit of 2. Two letters that traded places count as one. */
export function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i), before = [];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    [before, row] = [row, next];
  }
  return row[b.length];
}
/** Tools that part of the text names, or nearly names: a misspelling, or one word in a sentence. Best first, at most four. */
export function similarTools(text, nameOf) {
  const parts = text.toLowerCase().slice(0, 200).match(/\p{sc=Han}{2,4}|[\p{L}\d]{4,}/gu) ?? [];
  const close = words.map(({ tool, names, keywords }) => {
    const all = [...names, ...(nameOf ? [nameOf(tool).toLowerCase()] : []), ...keywords].flatMap((n) => [n, ...n.split(/\s+/)]).filter((n) => n.length > 1);
    let best = 0;
    for (const p of parts) for (const n of all) {
      if (n === p) best = Math.max(best, 3);
      else if (n.length > 3 && distance(p, n) <= (p.length > 6 ? 2 : 1)) best = Math.max(best, 2);
    }
    return [best, tool];
  });
  return close.filter(([n]) => n).sort((a, b) => b[0] - a[0]).slice(0, 4).map(([, tool]) => tool);
}
