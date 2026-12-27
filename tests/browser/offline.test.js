import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../../scripts/serve.js';

let browser, site, context, page;
const errors = [];
const open = async (path = '') => { await page.goto(site.url + path); };
const lead = () => page.locator('.answers .value, .outputs .value').first().innerText();
const ask = async (text) => { await page.fill('#ask', text); await page.locator('.answers').waitFor(); };

before(async () => {
  site = await serve(0, 'one');
  browser = await chromium.launch();
  context = await browser.newContext({ locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await open();
  await page.getByText('Works offline').waitFor();
});
after(async () => { await browser?.close(); site?.server.close(); });

test('a new version is offered, and used after Reload', async () => {
  site.setVersion('two');
  await open();
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await page.getByText('A new version is ready.').waitFor();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Reload' }).click()]);
  await page.getByText('Works offline').waitFor();
  await page.waitForFunction(async () => (await caches.keys()).join() === 'pocket-toolbox-two');
});

test('with the server gone and the network off', async (t) => {
  site.server.closeAllConnections();
  await new Promise((done) => site.server.close(done));
  await context.setOffline(true);

  await t.test('the app opens and converts', async () => {
    await open();
    await ask('150 lb');
    assert.match(await lead(), /^68\.03886/);
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Weight' }).waitFor();
    assert.equal(await page.inputValue('#f-value'), '150');
    await page.fill('#f-value', '10');
    await page.waitForFunction(() => document.querySelector('.outputs .value').textContent === '4.535924');
  });
  await t.test('a result is copied when tapped', async () => {
    await page.locator('.row').first().click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '4.535924');
  });
  await t.test('pasted code opens its decoder, and the result can be flipped back', async () => {
    await ask('SGVsbG8sIHdvcmxk');
    await page.locator('.answers a').first().click();
    await page.getByText('Hello, world', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Use result as input' }).click();
    await page.locator('pre', { hasText: 'SGVsbG8sIHdvcmxk' }).waitFor();
  });
  await t.test('a runaway pattern is stopped, and the tool recovers', async () => {
    await open('#regex');
    await page.locator('mark').first().waitFor();
    await page.fill('#f-text', `${'a'.repeat(40)}!`);
    await page.fill('#f-pattern', '^(a+)+$');
    await page.getByText('That took too long').waitFor({ timeout: 8000 });
    await page.fill('#f-pattern', 'a{40}');
    await page.getByText('1 match', { exact: true }).waitFor();
  });
  await t.test('a QR code saves as a PNG', async () => {
    await open('#qr');
    await page.fill('#f-text', 'https://example.com');
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save as PNG' }).click()]);
    assert.equal(file.suggestedFilename(), 'qr-code.png');
    if (process.env.KEEP_PNG) await file.saveAs(process.env.KEEP_PNG);
  });
  await t.test('hashes work', async () => {
    await open('#hash');
    await page.fill('#f-text', 'my secret');
    await page.getByText('SHA-256').waitFor();
  });
  await t.test('favorites and language are kept; typed text is not', async () => {
    await page.getByRole('button', { name: 'Add to favorites' }).click();
    await page.getByRole('button', { name: '中文' }).click();
    await page.getByRole('heading', { name: '哈希值' }).waitFor();
    await open(''); await page.reload();
    await page.evaluate(() => { location.hash = ''; });
    await page.getByRole('heading', { name: '收藏' }).waitFor();
    const stored = await page.evaluate(() => JSON.stringify(localStorage));
    assert.match(stored, /hash/);
    assert.doesNotMatch(stored, /my secret|example\.com|150/);
  });
  assert.deepEqual(errors, []);
});
