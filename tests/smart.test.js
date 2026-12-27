import test from 'node:test';
import assert from 'node:assert/strict';
import { runTool, tools } from '../site/js/tools/index.js';
import { suggest, searchTools } from '../site/js/smart.js';
const eq = assert.equal;
/** The first suggestion for some text, and its first answer. */
async function first(text) {
  const [s] = suggest(text);
  return s && [s.tool, (await runTool(s.tool, s.inputs))[0]?.value];
}
const same = async (text, tool, answer) => assert.deepEqual(await first(text), [tool, answer], text);
const ids = (text) => suggest(text).map((s) => s.tool);

test('measurements in the many ways people type them', async () => {
  await same('150 lb', 'weight', '68.03886'); await same('150lbs', 'weight', '68.03886'); await same('72F', 'temperature', '22.22222');
  await same('10 ft to m', 'length', '3.048'); await same(`5'11"`, 'length', '1.8034'); await same('5 ft 11 in', 'length', '1.8034');
  await same('100 km/h to mph', 'speed', '62.13712'); await same('-40 °F', 'temperature', '-40'); await same('1 1/2 cups to ml', 'volume', '354.8824');
  await same('14 lb in st', 'weight', '1'); await same('1,000 sq ft', 'area', '92.90304');
});
test('British spellings, plurals and inches', async () => {
  await same('2 litres', 'volume', '0.5283441'); await same('5 kilometres to miles', 'length', '3.106856'); await same('12 in to cm', 'length', '30.48'); await same('20 C', 'temperature', '68');
});
test('Chinese measurements', async () => { await same('3斤', 'weight', '1.5'); await same('100华氏度转摄氏度', 'temperature', '37.77778'); await same('10 英里', 'length', '16.09344'); });
test('MB and Mb are told apart', async () => { await same('100 Mb to MB', 'data', '12.5'); await same('1 GB to MB', 'data', '1000'); });
test('an ambiguous unit offers both readings, unless the target settles it', () => {
  assert.deepEqual(ids('8 oz').slice(0, 2), ['weight', 'volume']); assert.deepEqual(ids('8 oz to ml'), ['volume']);
});
test('codes are recognised', async () => {
  await same('SGVsbG8sIHdvcmxk', 'base64', 'Hello, world'); await same('a%20b', 'url', 'a b'); await same('Tom &amp; Jerry', 'html', 'Tom & Jerry');
  await same('\\u4e16', 'unicode', '世'); await same('48 65 6c 6c 6f', 'hex', 'Hello'); await same('... --- ...', 'morse', 'SOS'); await same('0xff', 'base', '255');
  await same('MMXXVI', 'roman', '2026'); await same('#ff8000', 'color', '#ff8000'); await same('{"a":1}', 'json', '{\n  "a": 1\n}'); await same('15% of 80', 'percent', '12');
  eq(ids('eyJhbGciOiJIUzI1NiJ9.eyJhIjoxfQ.x')[0], 'jwt'); eq(ids('1700000000')[0], 'timestamp'); eq(ids('2026-12-26')[0], 'timestamp');
  await same('2026-01-01 to 2026-02-01', 'datediff', '31');
});
test('ordinary words are not mistaken for codes', () => {
  for (const word of ['password', 'mix', 'hello there', 'deadbeefs', 'I']) assert.ok(!ids(word).some((id) => ['base64', 'roman', 'hex', 'morse'].includes(id) && suggest(word).find((s) => s.tool === id).inputs.mode !== 'encode'), word);
});
test('plain text can be sent to the text tools', () => { for (const id of ['base64', 'qr', 'hash', 'count']) assert.ok(ids('meet me at noon').includes(id), id); });
test('nothing typed, nothing suggested', () => assert.deepEqual(suggest('  '), []));
test('every suggestion runs without crashing', async () => {
  for (const text of ['0', '-', '1/0 kg', '5 ft', '%', '#fff', '....', '{', '1e999 kg', '-500 c', '99999999999999999999', '🍄', 'a.b.c', '2026-02-30', '12 zorkmids']) {
    for (const s of suggest(text)) await runTool(s.tool, s.inputs).catch((e) => assert.ok(e.text, `${text} → ${s.tool}: ${e.stack}`));
  }
});
test('tools are found by name, keyword, partial word and Chinese', () => {
  const top = (q) => searchTools(q)[0]?.id;
  eq(top('base64'), 'base64'); eq(top('md5'), 'hash'); eq(top('pass'), 'password'); eq(top('二维码'), 'qr'); eq(top('temp'), 'temperature'); eq(top('kg'), 'weight'); eq(top('word count'), 'count'); eq(top('温度'), 'temperature');
  assert.deepEqual(searchTools('zzzz'), []);
});
test('every tool is bilingual, categorised and opens without an error', async () => {
  eq(new Set(tools.map((x) => x.id)).size, tools.length);
  const bilingual = (l) => typeof l === 'string' || (l.en && l.zh);
  for (const tool of tools) {
    assert.ok(tool.name.zh && tool.name.en && tool.category, tool.id);
    for (const f of tool.fields) { assert.ok(bilingual(f.label), `${tool.id}.${f.id}`); for (const o of f.options ?? []) assert.ok(bilingual(o.label)); }
    for (const o of await runTool(tool.id)) assert.ok(bilingual(o.label) && bilingual(o.value), tool.id);
  }
});
