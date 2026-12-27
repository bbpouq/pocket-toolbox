import { L, ToolError, option } from './kit.js';
import { toBytes, textField } from './encode.js';

// QR Code Model 2 (ISO/IEC 18004), byte mode, versions 1 to 40.
// Per error-correction level, one entry per version: check bytes per block, then number of blocks.
const LEVELS = {
  L: { bits: 1, check: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], blocks: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25] },
  M: { bits: 0, check: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28], blocks: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49] },
  Q: { bits: 3, check: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], blocks: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68] },
  H: { bits: 2, check: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], blocks: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81] },
};

const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const multiply = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function checkBytes(data, count) {
  let generator = [1];
  for (let i = 0; i < count; i++) generator = [...generator, 0].map((g, j) => g ^ multiply(generator[j - 1] ?? 0, EXP[i]));
  const rest = new Uint8Array(data.length + count);
  rest.set(data);
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    if (lead) for (let j = 0; j <= count; j++) rest[i + j] ^= multiply(generator[j], lead);
  }
  return rest.slice(data.length);
}

function alignmentCentres(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2, last = version * 4 + 10;
  const step = Math.floor((version * 8 + count * 3 + 5) / (count * 4 - 4)) * 2;
  return [6, ...Array.from({ length: count - 1 }, (_, i) => last - (count - 2 - i) * step)];
}
/** Data and check bytes that fit once the fixed patterns are taken out. */
function capacity(version) {
  let bits = (16 * version + 128) * version + 64;
  if (version >= 2) { const n = Math.floor(version / 7) + 2; bits -= (25 * n - 10) * n - 55; if (version >= 7) bits -= 36; }
  return bits >> 3;
}
const dataBytes = (version, level) => capacity(version) - level.check[version - 1] * level.blocks[version - 1];

function codewords(bytes, version, level) {
  const total = dataBytes(version, level), bits = [];
  const push = (value, length) => { for (let i = length - 1; i >= 0; i--) bits.push(value >> i & 1); };
  push(4, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((b) => push(b, 8));
  push(0, Math.min(4, total * 8 - bits.length));
  push(0, -bits.length & 7);
  const data = Array.from({ length: bits.length / 8 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
  for (let pad = 0xec; data.length < total; pad ^= 0xec ^ 0x11) data.push(pad);

  const count = level.blocks[version - 1], check = level.check[version - 1];
  const size = Math.floor(total / count), longer = total % count;
  let at = 0;
  const blocks = Array.from({ length: count }, (_, i) => {
    const block = data.slice(at, at += size + (i >= count - longer ? 1 : 0));
    return { block, check: checkBytes(block, check) };
  });
  const out = [];
  for (let i = 0; i <= size; i++) for (const b of blocks) if (i < b.block.length) out.push(b.block[i]);
  for (let i = 0; i < check; i++) for (const b of blocks) out.push(b.check[i]);
  return out;
}

const MASKS = [
  (x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2,
];
/** A value followed by its BCH check bits. */
function withCheck(value, polynomial, length) {
  let rest = value;
  const top = polynomial.toString(2).length - 1;
  for (let i = 0; i < length; i++) rest = rest << 1 ^ (rest >> top - 1 & 1) * polynomial;
  return value << length | rest & (1 << length) - 1;
}

function draw(version, level, words) {
  const n = version * 4 + 17;
  const dark = Array.from({ length: n }, () => new Array(n).fill(false));
  const fixed = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, on) => { if (x >= 0 && y >= 0 && x < n && y < n) { dark[y][x] = Boolean(on); fixed[y][x] = true; } };

  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const ring = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, ring !== 2 && ring !== 4); }
  }
  const centres = alignmentCentres(version), end = centres.at(-1);
  for (const cx of centres) for (const cy of centres) {
    if ((cx === 6 && cy === 6) || (cx === 6 && cy === end) || (cx === end && cy === 6)) continue;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  if (version >= 7) {
    const bits = withCheck(version, 0x1f25, 12);
    for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3); set(a, b, bits >> i & 1); set(b, a, bits >> i & 1); }
  }
  const drawFormat = (mask) => {
    const bits = withCheck(level.bits << 3 | mask, 0x537, 10) ^ 0x5412, bit = (i) => bits >> i & 1;
    for (let i = 0; i < 6; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  drawFormat(0);

  let at = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) {
      const y = (right + 1 & 2) === 0 ? n - 1 - step : step;
      for (const x of [right, right - 1]) if (!fixed[y][x] && at < words.length * 8) { dark[y][x] = Boolean(words[at >> 3] >> 7 - (at & 7) & 1); at++; }
    }
  }
  const flip = (mask) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) dark[y][x] = !dark[y][x]; };
  let best = { score: Infinity };
  for (let mask = 0; mask < 8; mask++) {
    flip(mask); drawFormat(mask);
    const score = penalty(dark);
    if (score < best.score) best = { score, mask };
    flip(mask);
  }
  flip(best.mask); drawFormat(best.mask);
  return dark;
}

/** The standard's measure of how hard a pattern is to scan. */
function penalty(dark) {
  const n = dark.length, columns = dark.map((_, x) => dark.map((row) => row[x]));
  let score = 0, count = 0;
  for (const line of [...dark, ...columns]) {
    const s = line.map((d) => (d ? '1' : '0')).join('');
    for (const run of s.match(/0{5,}|1{5,}/g) ?? []) score += run.length - 2;
    score += 40 * ((s.match(/(?=10111010000)/g) ?? []).length + (s.match(/(?=00001011101)/g) ?? []).length);
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (dark[y][x]) count++;
    if (y && x && dark[y][x] === dark[y - 1][x] && dark[y][x] === dark[y][x - 1] && dark[y][x] === dark[y - 1][x - 1]) score += 3;
  }
  return score + 10 * Math.floor(Math.abs(count * 20 / (n * n) - 10));
}

export const qr = {
  id: 'qr', name: L('QR codes', '二维码'), category: 'generate', keywords: ['qrcode', 'qr code', 'barcode', 'link', 'wifi', '扫码'],
  fields: [
    textField({ label: L('Text or link', '文本或链接'), def: '', placeholder: 'https://example.com' }),
    { id: 'level', type: 'select', label: L('Damage it can survive', '容错率'), def: 'M', options: [option('L', L('Low (7%)', '低（7%）')), option('M', L('Medium (15%)', '中（15%）')), option('Q', L('High (25%)', '较高（25%）')), option('H', L('Highest (30%)', '高（30%）'))] },
  ],
  run({ text, level }) {
    if (text === '') return [];
    const bytes = toBytes(text), rules = LEVELS[level];
    let version = 1;
    while (version <= 40 && 4 + (version < 10 ? 8 : 16) + bytes.length * 8 > dataBytes(version, rules) * 8) version++;
    if (version > 40) throw new ToolError('That’s too much for one QR code. Shorten the text or lower the damage setting.', '内容超出单个二维码的容量，请缩短文本或降低容错率。');
    const dark = draw(version, rules, codewords(bytes, version, rules));
    const size = dark.length + 8;
    const path = dark.flatMap((row, y) => row.flatMap((on, x) => (on ? [`M${x + 4} ${y + 4}h1v1h-1z`] : []))).join('');
    return [{ label: L('QR code', '二维码'), kind: 'svg', value: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${path}"/></svg>` }];
  },
};
