import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { main, errorOf } from './helpers.js';

// These fingerprints were taken from codes checked module by module against Nayuki's QR generator.
const fingerprint = async (text, level) => createHash('sha256').update(await main('qr', { text, level })).digest('hex').slice(0, 16);
test('QR codes, small, multilingual and large', async () => {
  assert.deepEqual([await fingerprint('https://example.com', 'M'), await fingerprint('世界 🍄', 'H'), await fingerprint('abc123-/'.repeat(250), 'L')], ['046f87d2d887fb3a', '2400588bc383e6db', '5eb42b5a7ff78025']);
});
test('too much text for a QR code is explained', async () => assert.match(await errorOf('qr', { text: 'a'.repeat(3000), level: 'L' }), /too much/));

test('the offline copy lists every file of the site, and nothing that is missing', () => {
  const site = new URL('../site/', import.meta.url);
  const listed = [...readFileSync(new URL('sw.js', site), 'utf8').matchAll(/'([\w./-]+\.(?:js|css|woff|png|webmanifest))'/g)].map((m) => m[1]).sort();
  const onDisk = readdirSync(site, { recursive: true }).filter((f) => /\.(js|css|woff|png|webmanifest)$/.test(f) && f !== 'sw.js').sort();
  assert.deepEqual(listed, onDisk);
});
