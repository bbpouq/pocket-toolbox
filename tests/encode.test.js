import test from 'node:test';
import assert from 'node:assert/strict';
import { run, main, errorOf } from './helpers.js';
const eq = assert.equal;
const enc = (id, text, more) => main(id, { mode: 'encode', text, ...more });
const dec = (id, text, more) => main(id, { mode: 'decode', text, ...more });

test('Base64 handles any language', async () => {
  eq(await enc('base64', 'Hello, 世界 🍄'), 'SGVsbG8sIOS4lueVjCDwn42E');
  eq(await dec('base64', 'SGVsbG8sIOS4lueVjCDwn42E'), 'Hello, 世界 🍄');
});
test('URL-safe Base64, missing padding and line breaks', async () => {
  eq(await enc('base64', '<<???>>', { urlsafe: true }), 'PDw_Pz8-Pg');
  eq(await dec('base64', 'PDw_Pz8-Pg'), '<<???>>');
  eq(await dec('base64', 'SGVs\nbG8='), 'Hello');
});
test('Base64 of binary data shows its bytes', async () => eq((await run('base64', { mode: 'decode', text: '/9j/4A==' }))['Not text, so here are its bytes in hex'], 'ff d8 ff e0'));
test('broken Base64 is explained', async () => assert.match(await errorOf('base64', { mode: 'decode', text: 'abc$' }), /Base64/));
test('URL', async () => {
  eq(await enc('url', 'a b&c=世'), 'a%20b%26c%3D%E4%B8%96');
  eq(await dec('url', 'a%20b%26c%3D%E4%B8%96'), 'a b&c=世');
  eq(await dec('url', 'a+b', { plus: true }), 'a b');
  assert.match(await errorOf('url', { mode: 'decode', text: '50%' }), /%/);
});
test('HTML entities', async () => {
  eq(await enc('html', '<a href="x">Tom & Jerry\'s</a>'), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
  eq(await dec('html', '&lt;b&gt; &amp;amp; &copy; &eacute; &#x4e16; &#30028; &nope;'), '<b> &amp; © é 世 界 &nope;');
});
test('Unicode escapes', async () => {
  eq(await enc('unicode', 'Hi 世🍄'), 'Hi \\u4e16\\ud83c\\udf44');
  eq(await dec('unicode', 'Hi \\u4e16\\ud83c\\udf44 \\u{1F344} \\x41'), 'Hi 世🍄 🍄 A');
});
test('hex text', async () => {
  eq(await enc('hex', 'Hi 世'), '48 69 20 e4 b8 96'); eq(await dec('hex', '486920E4B896'), 'Hi 世'); eq(await dec('hex', '0x48, 0x69'), 'Hi');
  assert.match(await errorOf('hex', { mode: 'decode', text: '486' }), /pairs/);
});
test('JWT, using the jwt.io sample', async () => {
  const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c';
  const r = await run('jwt', { text: `Bearer ${token}` });
  eq(JSON.parse(r.Payload).name, 'John Doe'); eq(JSON.parse(r.Header).alg, 'HS256'); eq(r['Issued (iat)'], '2018-01-18 01:30:22 UTC');
  assert.match(await errorOf('jwt', { text: 'a.b' }), /three parts/);
});
test('hashes match published test vectors', async () => {
  const r = await run('hash', { text: 'abc' });
  eq(r.MD5, '900150983cd24fb0d6963f7d28e17f72'); eq(r['SHA-1'], 'a9993e364706816aba3e25717850c26c9cd0d89d');
  eq(r['SHA-256'], 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const long = '12345678901234567890123456789012345678901234567890123456789012345678901234567890';
  eq((await run('hash', { text: long })).MD5, '57edf4a22be3c955ac49da2e2107b67a');
  eq((await run('hash', { text: '世界' })).MD5, 'c086b3008aca0efa8f2ded065d6afb50');
});
test('UUIDs are version 4 and as many as asked', async () => {
  const lines = (await main('uuid', { count: '5' })).split('\n');
  eq(new Set(lines).size, 5);
  for (const l of lines) assert.match(l, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.match(await errorOf('uuid', { count: '5000' }), /1 to 500/);
});
test('passwords hold every kind of character asked for', async () => {
  for (let i = 0; i < 50; i++) {
    const p = await main('password', { length: '8', upper: true, lower: true, digits: true, symbols: true, clear: true });
    eq(p.length, 8);
    for (const kind of [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/]) assert.match(p, kind);
    assert.doesNotMatch(p, /[0O1lI]/);
  }
  assert.match(await errorOf('password', { upper: false, lower: false, digits: false, symbols: false }), /at least one/);
});
