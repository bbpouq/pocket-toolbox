import test from 'node:test';
import assert from 'node:assert/strict';
import { run, main, errorOf } from './helpers.js';
import { runTool } from '../site/js/tools/index.js';
const eq = assert.equal;

test('JSON is indented without touching the values', async () => {
  eq(await main('json', { text: '{"id":12345678901234567890,"a":[1.0,{}],"s":"x, {y}: \\"z\\""}', indent: '2' }),
    '{\n  "id": 12345678901234567890,\n  "a": [\n    1.0,\n    {}\n  ],\n  "s": "x, {y}: \\"z\\""\n}');
  eq(await main('json', { text: '{ "a" : [ 1 , 2 ] }', indent: 'min' }), '{"a":[1,2]}');
});
test('broken JSON says where', async () => assert.match(await errorOf('json', { text: '{\n  "a": 1,\n}' }), /comma at line 2, column 9/));
test('regex', async () => {
  const r = await run('regex', { pattern: '(\\w+)@(\\w+)', flags: 'g', text: 'a@b c@d', replace: '$2' });
  eq(r['2 matches'], 'a@b c@d'); eq(r['After replacing'], 'b d'); eq(r['Match 1'], 'a@b\n1: a\n2: b');
  assert.match(await errorOf('regex', { pattern: '(', text: 'x' }), /pattern/i);
  assert.ok('No matches' in await run('regex', { pattern: 'z', text: 'x' }));
});
test('diff', async () => {
  const [out] = await runTool('diff', { a: 'one\ntwo\nthree', b: 'one\n2\nthree\nfour' });
  assert.deepEqual(out.rows, [[' ', 'one'], ['-', 'two'], ['+', '2'], [' ', 'three'], ['+', 'four']]);
  eq((await runTool('diff', { a: 'x', b: 'x' }))[0].value.en, 'The two texts are identical.');
});
test('letter case', async () => {
  const r = await run('case', { text: 'helloWorld fooBar-baz' });
  eq(r.camelCase, 'helloWorldFooBarBaz'); eq(r.snake_case, 'hello_world_foo_bar_baz'); eq(r['Title Case'], 'Hello World Foo Bar Baz');
  eq((await run('case', { text: 'parseHTTPResponse' }))['kebab-case'], 'parse-http-response');
});
test('counting words in English and Chinese', async () => {
  const r = await run('count', { text: "Don't panic 世界!\n🍄" });
  eq(r.Words, '4'); eq(r.Characters, '17'); eq(r.Lines, '2'); eq(r['Bytes (UTF-8)'], '24');
});
test('Morse', async () => {
  eq(await main('morse', { mode: 'encode', text: 'SOS now' }), '... --- ... / -. --- .--'); eq(await main('morse', { mode: 'decode', text: '... --- ... / −. −−− .−−' }), 'SOS NOW');
  assert.match(await errorOf('morse', { mode: 'encode', text: '世' }), /世/);
});
test('Caesar and ROT13', async () => {
  eq(await main('caesar', { mode: 'encode', text: 'Hello, World', shift: '13' }), 'Uryyb, Jbeyq'); eq(await main('caesar', { mode: 'decode', text: 'Khoor', shift: '3' }), 'Hello');
});

test('timestamps in seconds and milliseconds', async () => {
  const r = await run('timestamp', { value: '1700000000' });
  eq(r.UTC, '2023-11-14 22:13:20'); eq(r['Your time (America/Los_Angeles)'], '2023-11-14 14:13:20');
  eq((await run('timestamp', { value: '1700000000123' })).Seconds, '1700000000'); eq((await run('timestamp', { value: '0' })).UTC, '1970-01-01 00:00:00');
});
test('dates to timestamps', async () => {
  eq((await run('timestamp', { value: '2023-11-14 14:13:20' })).Seconds, '1700000000'); eq((await run('timestamp', { value: '2023-11-14T22:13:20Z' })).Seconds, '1700000000');
  assert.match(await errorOf('timestamp', { value: 'soon' }), /timestamp/);
});
test('time zones, across daylight saving', async () => {
  const zones = { from: 'America/Los_Angeles', to: 'Asia/Shanghai' };
  eq(await main('timezone', { when: '2026-12-26T18:06', ...zones }), '2026-12-27 10:06'); eq(await main('timezone', { when: '2026-07-01T18:06', ...zones }), '2026-07-02 09:06');
  assert.match(await errorOf('timezone', { when: '2026-03-08T02:30', ...zones }), /skipped/);
});
test('days between dates', async () => {
  const r = await run('datediff', { from: '2026-12-26', to: '2027-03-01' });
  eq(r.Days, '65'); eq(r['Weeks and days'], '9 weeks, 2 days'); eq(r['Years, months, days'], '0 years, 2 months, 3 days'); eq(r['Weekdays (Mon to Fri)'], '45');
  eq((await run('datediff', { from: '2027-03-01', to: '2026-12-26' })).Days, '-65');
});
test('adding to a date', async () => {
  eq(await main('dateadd', { date: '2026-01-31', amount: '1', unit: 'month' }), '2026-02-28'); eq(await main('dateadd', { date: '2024-02-29', amount: '1', unit: 'year' }), '2025-02-28');
  eq(await main('dateadd', { date: '2026-12-26', amount: '-26', unit: 'day' }), '2026-11-30'); eq((await run('dateadd', { date: '2026-12-26', amount: '0', unit: 'day' }))['Day of the week'], 'Saturday');
});
