import { L, ToolError, parseNumber } from './kit.js';
import { toBytes, hexOf, textField } from './encode.js';

// MD5 (RFC 1321). Browsers have SHA built in, but not MD5.
const SHIFTS = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
const SINES = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0);
function md5(bytes) {
  const padded = new Uint8Array(((bytes.length + 8 >> 6) + 1) * 64);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, bytes.length * 8 >>> 0, true);
  view.setUint32(padded.length - 4, Math.floor(bytes.length / 2 ** 29), true);
  let state = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476];
  for (let at = 0; at < padded.length; at += 64) {
    let [a, b, c, d] = state;
    for (let i = 0; i < 64; i++) {
      const round = i >> 4;
      const f = [(b & c) | (~b & d), (d & b) | (~d & c), b ^ c ^ d, c ^ (b | ~d)][round];
      const word = [i, 5 * i + 1, 3 * i + 5, 7 * i][round] % 16;
      const sum = (a + f + SINES[i] + view.getInt32(at + word * 4, true)) | 0;
      const by = SHIFTS[round * 4 + i % 4];
      [a, d, c, b] = [d, c, b, (b + (sum << by | sum >>> 32 - by)) | 0];
    }
    state = [state[0] + a | 0, state[1] + b | 0, state[2] + c | 0, state[3] + d | 0];
  }
  const out = new DataView(new ArrayBuffer(16));
  state.forEach((x, i) => out.setInt32(i * 4, x, true));
  return new Uint8Array(out.buffer);
}

const hash = {
  id: 'hash', name: L('Hashes', '哈希值'), category: 'generate', keywords: ['md5', 'sha', 'sha256', 'sha1', 'checksum', 'digest', '校验'],
  note: L('MD5 and SHA-1 are fine for checksums, not for security.', 'MD5 和 SHA-1 适合做校验，不适合用于安全用途。'),
  fields: [textField({ def: '', placeholder: 'abc' })],
  async run({ text }) {
    if (text === '') return [];
    const bytes = toBytes(text);
    const sha = async (name) => ({ label: name, value: hexOf(new Uint8Array(await crypto.subtle.digest(name, bytes))), mono: true });
    return [await sha('SHA-256'), { label: 'MD5', value: hexOf(md5(bytes)), mono: true }, await sha('SHA-1'), await sha('SHA-384'), await sha('SHA-512')];
  },
};

function wholeNumber(text, min, max) {
  const n = parseNumber(text);
  if (!Number.isInteger(n) || n < min || n > max) throw new ToolError(`Pick a whole number from ${min} to ${max}.`, `请输入 ${min} 到 ${max} 之间的整数。`);
  return n;
}

function uuid4() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = b[6] & 0x0f | 0x40;
  b[8] = b[8] & 0x3f | 0x80;
  return hexOf(b).replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}
const uuid = {
  id: 'uuid', name: L('UUIDs', 'UUID'), category: 'generate', random: true, keywords: ['guid', 'random id', '唯一标识'],
  fields: [{ id: 'count', type: 'number', label: L('How many', '数量'), def: '1' }],
  run: ({ count }) => [{ label: L('Random UUIDs (version 4)', '随机 UUID（第 4 版）'), kind: 'block', value: Array.from({ length: wholeNumber(count, 1, 500) }, uuid4).join('\n') }],
};

/** An even pick from 0 to n-1: values past the last full multiple of n are redrawn. */
function randomBelow(n) {
  const limit = 2 ** 32 - 2 ** 32 % n, draw = new Uint32Array(1);
  do crypto.getRandomValues(draw); while (draw[0] >= limit);
  return draw[0] % n;
}
const pick = (s) => s[randomBelow(s.length)];
const kinds = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', lower: 'abcdefghijklmnopqrstuvwxyz', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.?',
};
const check = (id, en, zh) => ({ id, type: 'check', label: L(en, zh), def: true });
const password = {
  id: 'password', name: L('Passwords', '随机密码'), category: 'generate', random: true, keywords: ['random', 'secret', '密码'],
  fields: [
    { id: 'length', type: 'number', label: L('Length', '长度'), def: '20' },
    check('upper', 'Capital letters', '大写字母'), check('lower', 'Small letters', '小写字母'), check('digits', 'Digits', '数字'), check('symbols', 'Symbols', '符号'),
    { ...check('clear', 'Leave out lookalikes (0 O 1 l I)', '排除易混淆字符（0 O 1 l I）'), def: false },
  ],
  run({ length, clear, ...on }) {
    const n = wholeNumber(length, 4, 256);
    const sets = Object.keys(kinds).filter((k) => on[k]).map((k) => (clear ? kinds[k].replace(/[0O1lI]/g, '') : kinds[k]));
    if (!sets.length) throw new ToolError('Tick at least one kind of character.', '请至少勾选一种字符。');
    const chars = sets.map(pick);
    while (chars.length < n) chars.push(pick(sets.join('')));
    for (let i = chars.length - 1; i > 0; i--) { const j = randomBelow(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
    return [{ label: L('Password', '密码'), kind: 'block', value: chars.join('') }];
  },
};

export const secureTools = [hash, uuid, password];
