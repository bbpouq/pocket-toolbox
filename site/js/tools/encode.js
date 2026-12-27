import { L, ToolError, blank, option } from './kit.js';

export const toBytes = (s) => new TextEncoder().encode(s);
export const hexOf = (bytes, gap = '') => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join(gap);
/** UTF-8 text, or null when the bytes aren't text. */
export function textOf(bytes) {
  try {
    const s = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    return /[\x00-\x08\x0e-\x1a\x1c-\x1f]/.test(s) ? null : s;
  } catch { return null; }
}

/** Bytes of ordinary or URL-safe Base64, or null when it isn't Base64. */
export function fromBase64(text) {
  const s = text.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(s) || s.length % 4 === 1) return null;
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}
/** Bytes of "48 69", "4869" or "0x48, 0x69", or null when it isn't pairs of hex digits. */
export function fromHex(text) {
  const s = text.replace(/0x|\\x/gi, '').replace(/[\s,:-]/g, '');
  return /^([0-9a-f]{2})+$/i.test(s) ? Uint8Array.from(s.match(/../g), (p) => parseInt(p, 16)) : null;
}

const decoded = L('Decoded', '解码结果');
const encoded = L('Encoded', '编码结果');
const block = (label, value) => [{ label, value, kind: 'block' }];
const textOrBytes = (bytes) => {
  const text = textOf(bytes);
  return text === null ? block(L('Not text, so here are its bytes in hex', '不是文本，以下是十六进制字节'), hexOf(bytes, ' ')) : block(decoded, text);
};

export const modeField = (def = 'encode') => ({
  id: 'mode', type: 'segment', label: L('Direction', '方向'), def,
  options: [option('encode', L('Encode', '编码')), option('decode', L('Decode', '解码'))],
});
export const textField = (more) => ({ id: 'text', type: 'area', label: L('Text', '文本'), ...more });

/** A two-way tool: encode and decode each take the text and the inputs. */
export const codec = ({ fields = [], encode, decode, sample, ...rest }) => ({
  category: 'encode', ...rest,
  fields: [modeField(), textField({ def: '', placeholder: sample }), ...fields],
  run: (inputs) => {
    if (inputs.text === '') return [];
    const out = (inputs.mode === 'encode' ? encode : decode)(inputs.text, inputs);
    return typeof out === 'string' ? block(inputs.mode === 'encode' ? encoded : decoded, out) : out;
  },
});

const base64 = codec({
  id: 'base64', name: L('Base64', 'Base64'), keywords: ['b64', 'atob', 'btoa'],
  fields: [{ id: 'urlsafe', type: 'check', label: L('URL-safe when encoding (- and _, no padding)', '编码时使用 URL 安全格式（- 和 _，无填充）'), def: false }],
  encode(text, { urlsafe }) {
    const s = btoa(Array.from(toBytes(text), (b) => String.fromCharCode(b)).join(''));
    return urlsafe ? s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : s;
  },
  decode(text) {
    const bytes = fromBase64(text);
    if (!bytes) throw new ToolError('That isn’t complete Base64. Check for missing or extra characters.', '这不是完整的 Base64，请检查是否缺少或多出字符。');
    return textOrBytes(bytes);
  },
});

const url = codec({
  id: 'url', name: L('URL encoding', 'URL 编码'), keywords: ['percent', 'encodeURIComponent', 'query', 'link', '链接'],
  fields: [{ id: 'plus', type: 'check', label: L('Read + as a space when decoding', '解码时将 + 视为空格'), def: false }],
  encode(text) {
    if (!text.isWellFormed?.() && /[\ud800-\udfff]/.test(text.replace(/[\ud800-\udbff][\udc00-\udfff]/g, ''))) throw new ToolError('The text has a broken character that can’t be encoded.', '文本中含有无法编码的损坏字符。');
    return encodeURIComponent(text);
  },
  decode(text, { plus }) {
    try { return decodeURIComponent(plus ? text.replace(/\+/g, ' ') : text); } catch {
      throw new ToolError('There’s a % that isn’t followed by a valid code. A literal percent sign is written %25.', '有一个 % 后面不是有效编码。百分号本身应写作 %25。');
    }
  },
});

// Latin-1 names in code order from 160, then the common symbols.
const LATIN = 'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml'.split(' ');
const ENTITIES = new Map([
  ...LATIN.map((name, i) => [name, 160 + i]),
  ...Object.entries({ amp: 38, lt: 60, gt: 62, quot: 34, apos: 39, OElig: 338, oelig: 339, Scaron: 352, scaron: 353, fnof: 402, ensp: 8194, emsp: 8195, thinsp: 8201, zwnj: 8204, zwj: 8205, ndash: 8211, mdash: 8212, lsquo: 8216, rsquo: 8217, sbquo: 8218, ldquo: 8220, rdquo: 8221, bdquo: 8222, dagger: 8224, Dagger: 8225, bull: 8226, hellip: 8230, permil: 8240, prime: 8242, Prime: 8243, lsaquo: 8249, rsaquo: 8250, euro: 8364, trade: 8482, larr: 8592, uarr: 8593, rarr: 8594, darr: 8595, harr: 8596, minus: 8722, infin: 8734, asymp: 8776, ne: 8800, le: 8804, ge: 8805, alpha: 945, beta: 946, gamma: 947, delta: 948, pi: 960, sigma: 963, omega: 969, Omega: 937, Delta: 916, Sigma: 931, sum: 8721, radic: 8730, hearts: 9829, check: 10003 }),
]);
const html = codec({
  id: 'html', name: L('HTML entities', 'HTML 实体'), keywords: ['&amp;', 'escape', 'unescape', '转义'],
  encode: (text) => text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]),
  decode: (text) => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex, dec, name) => {
    const code = hex ? parseInt(hex, 16) : dec ? Number(dec) : ENTITIES.get(name);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  }),
});

const unicode = codec({
  id: 'unicode', name: L('Unicode escapes', 'Unicode 转义'), keywords: ['\\u', 'escape', 'utf', '转义'],
  encode: (text) => text.replace(/[^\n\r\t\x20-\x7e]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`),
  decode: (text) => text.replace(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (whole, long, u, x) => {
    const code = parseInt(long ?? u ?? x, 16);
    return code > 0x10ffff ? whole : String.fromCodePoint(code);
  }),
});

const hex = codec({
  id: 'hex', name: L('Hex text', '十六进制文本'), keywords: ['hexadecimal', 'bytes', 'ascii', '字节'],
  encode: (text) => hexOf(toBytes(text), ' '),
  decode(text) {
    const bytes = fromHex(text);
    if (!bytes) throw new ToolError('Hex comes in pairs of 0–9 and a–f, such as 48 69.', '十六进制应为成对的 0–9 与 a–f，例如 48 69。');
    return textOrBytes(bytes);
  },
});

const utcTime = (s) => { const d = new Date(s * 1000); return Number.isNaN(d.getTime()) ? null : `${d.toISOString().slice(0, 19).replace('T', ' ')} UTC`; };
/** Header and payload of a JSON Web Token, or null. */
export function readJwt(text) {
  const parts = text.trim().replace(/^Bearer\s+/i, '').split('.');
  if (parts.length !== 3) return null;
  try {
    const [header, payload] = parts.slice(0, 2).map((p) => JSON.parse(textOf(fromBase64(p))));
    return header && payload && typeof header === 'object' && typeof payload === 'object' ? { header, payload } : null;
  } catch { return null; }
}
const jwt = {
  id: 'jwt', name: L('JWT decoder', 'JWT 解码'), category: 'encode', keywords: ['token', 'json web token', 'bearer', '令牌'],
  note: L('This reads the token. It doesn’t check that the signature is genuine.', '仅读取内容，不验证签名是否真实。'),
  fields: [textField({ label: L('Token', '令牌'), def: '', placeholder: 'eyJhbGciOi…', mono: true })],
  run({ text }) {
    if (blank(text)) return [];
    const token = readJwt(text);
    if (!token) throw new ToolError('A JWT has three parts joined by dots, and the first two hold JSON. This one doesn’t.', 'JWT 由三段用点连接的内容组成，前两段为 JSON，这段内容不符合。');
    const times = [['iat', L('Issued (iat)', '签发时间 (iat)')], ['nbf', L('Valid from (nbf)', '生效时间 (nbf)')], ['exp', L('Expires (exp)', '过期时间 (exp)')]]
      .filter(([k]) => typeof token.payload[k] === 'number' && utcTime(token.payload[k])).map(([k, label]) => ({ label, value: utcTime(token.payload[k]) }));
    return [...block(L('Payload', '载荷'), JSON.stringify(token.payload, null, 2)), ...block(L('Header', '头部'), JSON.stringify(token.header, null, 2)), ...times];
  },
};

const MORSE = Object.fromEntries('A.- B-... C-.-. D-.. E. F..-. G--. H.... I.. J.--- K-.- L.-.. M-- N-. O--- P.--. Q--.- R.-. S... T- U..- V...- W.-- X-..- Y-.-- Z--.. 0----- 1.---- 2..--- 3...-- 4....- 5..... 6-.... 7--... 8---.. 9----. ?..--.. ,--..-- !-.-.-- /-..-. (-.--. )-.--.- &.-... :---... ;-.-.-. =-...- +.-.-. "..-..-. $...-..- @.--.-. \'.----.'.split(' ').map((s) => [s[0], s.slice(1)]));
MORSE['.'] = '.-.-.-'; MORSE['-'] = '-....-';
const LETTERS = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
const missing = (en, zh, list) => new ToolError(`${en} ${[...new Set(list)].join(' ')}`, `${zh}${[...new Set(list)].join(' ')}`);
const morse = codec({
  id: 'morse', name: L('Morse code', '摩斯电码'), category: 'fun', keywords: ['sos', 'dots', 'dashes', '摩尔斯', '莫尔斯'],
  encode(text) {
    const letters = [...text.trim().toUpperCase()].filter((c) => !/\s/.test(c));
    const unknown = letters.filter((c) => !MORSE[c]);
    if (unknown.length) throw missing('Morse has no code for', '摩斯电码中没有：', unknown);
    return text.trim().toUpperCase().split(/\s+/).map((w) => [...w].map((c) => MORSE[c]).join(' ')).join(' / ');
  },
  decode(text) {
    const words = text.trim().replace(/[•·]/g, '.').replace(/[−–—_]/g, '-').split(/\s*[/|\n]\s*|\s{3,}/).filter(Boolean).map((w) => w.split(/\s+/));
    const unknown = words.flat().filter((c) => !LETTERS[c]);
    if (unknown.length) throw missing('These aren’t Morse letters:', '无法识别的摩斯电码：', unknown);
    return words.map((w) => w.map((c) => LETTERS[c]).join('')).join(' ');
  },
});

const rotate = (text, by) => text.replace(/[a-z]/gi, (c) => { const a = c <= 'Z' ? 65 : 97; return String.fromCharCode((c.charCodeAt(0) - a + by + 26) % 26 + a); });
const caesar = codec({
  id: 'caesar', name: L('Caesar and ROT13', '凯撒密码与 ROT13'), category: 'fun', keywords: ['rot13', 'cipher', 'shift', '密码'],
  fields: [{ id: 'shift', type: 'select', label: L('Shift letters by', '字母偏移'), def: '13', options: Array.from({ length: 25 }, (_, i) => option(String(i + 1), i === 12 ? '13 (ROT13)' : String(i + 1))) }],
  encode: (text, { shift }) => rotate(text, Number(shift)),
  decode: (text, { shift }) => rotate(text, -Number(shift)),
});

export const encodeTools = [base64, url, html, unicode, hex, jwt];
export const cipherTools = [morse, caesar];
