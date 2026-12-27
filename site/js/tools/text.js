import { L, ToolError, blank, option } from './kit.js';
import { toBytes, textField } from './encode.js';

/**
 * Checks and re-indents JSON in one pass over the source text, so long numbers
 * and repeated keys come out exactly as they went in. indent null means minified.
 */
export function formatJson(src, indent) {
  let at = 0;
  const space = () => { while (/[ \t\n\r]/.test(src[at] ?? '')) at++; };
  const fail = () => {
    const before = src.slice(0, at).split('\n');
    const [line, col] = [before.length, before.at(-1).length + 1];
    const found = at < src.length ? `“${String.fromCodePoint(src.codePointAt(at))}”` : null;
    throw new ToolError(`${found ? `Unexpected ${found}` : 'The JSON ends too early'} at line ${line}, column ${col}.`, `第 ${line} 行第 ${col} 列${found ? `出现意外字符${found}` : '：JSON 提前结束'}。`);
  };
  /** A comma with nothing after it, reported where the comma is. */
  const extraComma = (comma) => {
    const before = src.slice(0, comma).split('\n'), one = !src.includes('\n');
    if (one) throw new ToolError('Extra comma at character {0}.', '第 {0} 个字符是多余的逗号。', comma + 1);
    throw new ToolError('Extra comma at line {0}, column {1}.', '第 {0} 行第 {1} 列是多余的逗号。', before.length, before.at(-1).length + 1);
  };
  const take = (pattern) => {
    pattern.lastIndex = at;
    const m = pattern.exec(src);
    if (!m) fail();
    at = pattern.lastIndex;
    return m[0];
  };
  const STRING = /"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const SCALAR = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?(?![\w.])|(?:true|false|null)(?!\w)/y;
  const group = (close, depth, item) => {
    at++;
    space();
    if (src[at] === close) { at++; return ''; }
    const items = [];
    for (;;) {
      space();
      items.push(item(depth + 1));
      space();
      if (src[at] === close) { at++; break; }
      if (src[at] !== ',') fail();
      const comma = at++;
      space();
      if (src[at] === close) extraComma(comma);
    }
    if (indent === null) return items.join(',');
    const pad = indent.repeat(depth);
    return `\n${items.map((x) => pad + indent + x).join(',\n')}\n${pad}`;
  };
  const value = (depth) => {
    if (depth > 2000) throw new ToolError('This JSON is nested too deeply to format.', 'JSON 嵌套层级过深，无法格式化。');
    if (src[at] === '{') {
      return `{${group('}', depth, (d) => { const key = take(STRING); space(); if (src[at] !== ':') fail(); at++; space(); return `${key}:${indent === null ? '' : ' '}${value(d)}`; })}}`;
    }
    if (src[at] === '[') return `[${group(']', depth, value)}]`;
    return src[at] === '"' ? take(STRING) : take(SCALAR);
  };
  space();
  const out = value(0);
  space();
  if (at < src.length) fail();
  return out;
}

const json = {
  id: 'json', name: L('JSON formatter', 'JSON 格式化'), category: 'text', keywords: ['pretty', 'minify', 'validate', 'beautify', '校验', '压缩'],
  fields: [
    textField({ label: L('JSON', 'JSON'), def: '', placeholder: '{"a": [1, 2]}', mono: true }),
    { id: 'indent', type: 'segment', label: L('Layout', '排版'), def: '2', options: [option('2', L('2 spaces', '2 空格')), option('4', L('4 spaces', '4 空格')), option('tab', L('Tabs', '制表符')), option('min', L('One line', '压缩'))] },
  ],
  run({ text, indent }) {
    if (blank(text)) return [];
    const pad = { 2: '  ', 4: '    ', tab: '\t', min: null }[indent];
    return [{ label: L('Valid JSON', '有效的 JSON'), kind: 'block', value: formatJson(text, pad) }];
  },
};

const regex = {
  id: 'regex', name: L('Regex tester', '正则测试'), category: 'text', keywords: ['regular expression', 'pattern', 'match', 'replace', '正则表达式', '匹配'],
  slow: true,
  fields: [
    { id: 'pattern', type: 'text', label: L('Pattern', '表达式'), def: String.raw`(\w+)@(\w+\.\w+)`, mono: true },
    { id: 'flags', type: 'text', label: L('Flags', '标志'), def: 'g', mono: true },
    textField({ label: L('Text to search', '待匹配文本'), def: 'Write to ana@example.com or bo@example.org.' }),
    { id: 'replace', type: 'text', label: L('Replace with (optional; $1 is group 1)', '替换为（可选；$1 为第 1 组）'), def: '', mono: true },
  ],
  run({ pattern, flags, text, replace }) {
    if (!pattern) return [];
    let re;
    try { re = new RegExp(pattern, flags); } catch (e) {
      throw new ToolError(`The pattern doesn’t work: ${e.message.replace(/^Invalid regular expression: /, '')}`, `表达式有误：${e.message}`);
    }
    const found = re.global ? [...text.matchAll(re)] : [re.exec(text)].filter(Boolean);
    if (!found.length) return [{ label: L('No matches', '没有匹配'), value: text, kind: 'matches', spans: [] }];
    const n = found.length;
    const groups = (m) => [m[0], ...m.slice(1).map((g, i) => `${i + 1}: ${g ?? '(none)'}`), ...Object.entries(m.groups ?? {}).map(([k, g]) => `${k}: ${g ?? '(none)'}`)].join('\n');
    return [
      { label: L(`${n} match${n > 1 ? 'es' : ''}`, `${n} 处匹配`), value: text, kind: 'matches', spans: found.map((m) => [m.index, m.index + m[0].length]) },
      ...(replace ? [{ label: L('After replacing', '替换后'), kind: 'block', value: text.replace(re, replace) }] : []),
      ...found.slice(0, 50).map((m, i) => ({ label: L(`Match ${i + 1}`, `匹配 ${i + 1}`), kind: 'block', value: groups(m) })),
    ];
  },
};

/** Line diff by longest common subsequence: rows of [' ' | '-' | '+', line]. */
function diffLines(a, b) {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  const x = a.slice(head, a.length - tail), y = b.slice(head, b.length - tail), w = y.length + 1;
  if (x.length * y.length > 9e6) throw new ToolError('These texts differ too much to compare here. Try up to about 3,000 changed lines.', '两段文本差异过大，建议不超过约 3000 行改动。');
  const best = new Uint32Array((x.length + 1) * w);
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) best[i * w + j] = x[i] === y[j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
  const rows = a.slice(0, head).map((l) => [' ', l]);
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) { rows.push([' ', x[i]]); i++; j++; }
    else if (i < x.length && (j === y.length || best[(i + 1) * w + j] >= best[i * w + j + 1])) rows.push(['-', x[i++]]);
    else rows.push(['+', y[j++]]);
  }
  return rows.concat(a.slice(a.length - tail).map((l) => [' ', l]));
}
const diff = {
  id: 'diff', name: L('Compare two texts', '文本对比'), category: 'text', keywords: ['diff', 'difference', 'compare', '差异', '比较'], slow: true,
  fields: [textField({ id: 'a', label: L('Before', '原文'), def: '' }), textField({ id: 'b', label: L('After', '新文') , def: '' })],
  run({ a, b }) {
    if (!a && !b) return [];
    if (a === b) return [{ label: L('Result', '结果'), value: L('The two texts are identical.', '两段文本完全相同。') }];
    const rows = diffLines(a.split(/\r?\n/), b.split(/\r?\n/));
    const count = (k) => rows.filter(([s]) => s === k).length;
    return [{ label: L(`${count('-')} removed, ${count('+')} added`, `删除 ${count('-')} 行，新增 ${count('+')} 行`), kind: 'diff', rows, value: rows.map(([s, l]) => `${s} ${l}`).join('\n') }];
  },
};

const letterCase = {
  id: 'case', name: L('Change letter case', '大小写转换'), category: 'text', keywords: ['camel', 'snake', 'kebab', 'uppercase', 'lowercase', 'title', '大写', '小写', '驼峰'],
  fields: [textField({ def: 'hello big world' })],
  run({ text }) {
    if (blank(text)) return [];
    const words = text.replace(/(\p{Ll}|\d)(\p{Lu})/gu, '$1 $2').replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, '$1 $2').match(/[\p{L}\p{M}\p{N}]+/gu)?.map((w) => w.toLowerCase()) ?? [];
    const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
    const lower = text.toLowerCase();
    return [
      { label: L('UPPER CASE', '全部大写'), value: text.toUpperCase() }, { label: L('lower case', '全部小写'), value: lower },
      { label: L('Title Case', '单词首字母大写'), value: words.map(cap).join(' ') },
      { label: L('Sentence case', '句首大写'), value: lower.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, gap, c) => gap + c.toUpperCase()) },
      { label: 'camelCase', value: words.map((w, i) => (i ? cap(w) : w)).join('') }, { label: 'PascalCase', value: words.map(cap).join('') },
      { label: 'snake_case', value: words.join('_') }, { label: 'kebab-case', value: words.join('-') }, { label: 'CONSTANT_CASE', value: words.join('_').toUpperCase() },
    ];
  },
};

const count = {
  id: 'count', name: L('Count words', '字数统计'), category: 'text', keywords: ['word count', 'characters', 'length', 'lines', '字符', '字数'],
  fields: [textField({ def: '' })],
  run({ text }) {
    if (text === '') return [];
    // Chinese and Japanese don't put spaces between words, so each character counts as one.
    const words = text.match(/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}]|(?:(?![\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}])[\p{L}\p{M}\p{N}])+(?:['’-](?:(?![\p{sc=Han}])[\p{L}\p{M}\p{N}])+)*/gu) ?? [];
    const chars = [...new Intl.Segmenter().segment(text)].map((s) => s.segment);
    return [
      { label: L('Words', '字数'), value: words.length }, { label: L('Characters', '字符'), value: chars.length },
      { label: L('Characters without spaces', '字符（不含空格）'), value: chars.filter((c) => c.trim()).length },
      { label: L('Lines', '行数'), value: text.split('\n').length }, { label: L('Bytes (UTF-8)', '字节（UTF-8）'), value: toBytes(text).length },
    ].map((o) => ({ ...o, value: String(o.value) }));
  },
};

export const textTools = [json, regex, diff, letterCase, count];
