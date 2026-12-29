import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from '../../scripts/serve.js';
import { checkHeader } from '../../scripts/check-header.js';

let browser, site, context, page;
const errors = [];
const open = async (path = '') => { await page.goto(site.url + path); };
const lead = () => page.locator('.answers .value, .outputs .value').first().innerText();
const ask = async (text) => { await page.fill('#ask', text); await page.locator('.answers').waitFor(); };

const choose = async (on, code) => { await on.locator('#lang').click(); await on.locator(`#languages [data-code="${code}"]`).click(); };

before(async () => {
  site = await serve(0, 'one');
  browser = await chromium.launch();
  context = await browser.newContext({ locale: 'en-US', permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await open();
  await page.getByRole('button', { name: 'Saved offline' }).waitFor();
});
after(async () => { await browser?.close(); site?.server.close(); });

test('a new version is offered, and used after Reload', async () => {
  site.setVersion('two');
  await open();
  await page.evaluate(async () => (await navigator.serviceWorker.ready).update());
  await page.getByText('A new version is ready.').waitFor();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Reload' }).click()]);
  await page.getByRole('button', { name: 'Saved offline' }).waitFor();
  await page.waitForFunction(async () => (await caches.keys()).join() === 'pocket-toolbox-two');
});

test('the offline panel reports what is really saved, and repairs a gap', async () => {
  const panel = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Saved offline' }).click();
  await panel.getByText(/^All 41 tools are saved on this device: 89 of 89 files, \d+ KB\.$/).waitFor();
  await page.evaluate(async () => (await caches.open('pocket-toolbox-two')).delete('js/tools/qr.js'));
  await panel.getByRole('button', { name: 'Close' }).click();
  await page.locator('#status').click();
  await panel.getByText('Only 88 of 89 files are saved.', { exact: false }).waitFor();
  await panel.getByRole('button', { name: 'Save again' }).click();
  await panel.getByText('89 of 89 files', { exact: false }).waitFor();
  await panel.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Saved offline' }).waitFor();
});

test('losing and regaining the connection shows', async () => {
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Offline mode' }).click();
  await page.getByRole('dialog').getByText('You’re offline, and every tool still works.').waitFor();
  await page.keyboard.press('Escape');
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Saved offline' }).waitFor();
});

test('progress shows on a first visit, and a failed save can be retried', async () => {
  const fresh = await browser.newContext({ locale: 'en-US' });
  let blocked = true;
  await fresh.route('**/fonts/Bold.woff', (route) => (blocked ? route.abort() : route.continue()));
  const visit = await fresh.newPage();
  await visit.addInitScript(() => { window.seen = []; addEventListener('DOMContentLoaded', () => new MutationObserver(() => window.seen.push(document.getElementById('status').textContent)).observe(document.getElementById('status'), { childList: true, characterData: true, subtree: true })); });
  await visit.goto(site.url);
  await visit.getByRole('button', { name: 'Not saved yet' }).click();
  blocked = false;
  await visit.getByRole('button', { name: 'Save again' }).click();
  await visit.getByRole('dialog').getByText('89 of 89 files', { exact: false }).waitFor();
  assert.ok((await visit.evaluate(() => window.seen)).some((s) => /^Saving \d+ of 89$/.test(s)));
  await fresh.close();
});

test('a browser that can’t save the app says so', async () => {
  const bare = await browser.newContext({ locale: 'en-US' });
  const visit = await bare.newPage();
  await visit.addInitScript(() => { delete Navigator.prototype.serviceWorker; });
  await visit.goto(site.url);
  await visit.getByRole('button', { name: 'Online only' }).waitFor();
  await bare.close();
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
test('the install guide opens on the right device, and others can be chosen', async () => {
  for (const [userAgent, device, step] of [[IPHONE, 'iPhone or iPad', 'Add to Home Screen'], [ANDROID, 'Android', 'Install and create shortcut']]) {
    const phone = await browser.newContext({ locale: 'en-US', userAgent, viewport: { width: 360, height: 740 } });
    const visit = await phone.newPage();
    await visit.goto(site.url);
    await visit.getByRole('link', { name: 'Add to your screen as an app' }).click();
    await visit.getByRole('heading', { name: 'Add to your screen as an app' }).waitFor();
    assert.ok(await visit.getByRole('radio', { name: device }).isChecked(), device);
    await visit.locator('#main .steps').getByText(step, { exact: false }).first().waitFor();
    await visit.getByRole('radio', { name: 'Mac' }).check();
    await visit.locator('#main .steps').getByText('Add to Dock', { exact: false }).waitFor();
    await choose(visit, 'zh');
    await visit.locator('#main .steps').getByText('添加到程序坞', { exact: false }).waitFor();
    assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 360);
    await phone.close();
  }
});

test('the offline panel holds the guide, and keeps it open while the panel updates', async () => {
  const phone = await browser.newContext({ locale: 'en-US', userAgent: IPHONE, viewport: { width: 360, height: 640 } });
  const visit = await phone.newPage();
  const panel = visit.getByRole('dialog');
  await visit.goto(site.url);
  await visit.getByRole('button', { name: 'Saved offline' }).click();
  await panel.getByText('Add to your screen as an app').click();
  await panel.getByText('tap Add to Home Screen', { exact: false }).waitFor();
  await panel.getByRole('radio', { name: 'Android' }).check();
  await panel.getByText('Tap Install and create shortcut', { exact: false }).waitFor();
  await phone.setOffline(true);
  await panel.getByText('You’re offline', { exact: false }).waitFor();
  assert.ok(await panel.getByText('Tap Install and create shortcut', { exact: false }).isVisible());
  await panel.getByRole('button', { name: 'Close' }).click();
  await phone.close();
});

test('the tape, the swap button and the list of units all convert', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 800 } });
  const visit = await fresh.newPage();
  const answer = (text) => visit.waitForFunction((x) => document.querySelector('.answer')?.textContent === x, text);
  await visit.goto(`${site.url}#temperature`);
  await answer('22.2');
  const box = await visit.locator('#scale').boundingBox();
  await visit.mouse.move(box.x + 200, box.y + 60);
  await visit.mouse.down();
  await visit.mouse.move(box.x + 100, box.y + 60, { steps: 5 });
  await visit.mouse.up();
  const pulled = Number(await visit.inputValue('#f-value'));
  assert.ok(pulled > 75 && pulled < 100, `pulled to ${pulled}`);
  await visit.fill('#f-value', '212');
  await answer('100');
  await visit.getByRole('button', { name: 'Use result as input' }).click();
  await answer('212');
  assert.equal(await visit.inputValue('#f-unit'), 'c');
  await visit.locator('.others button', { hasText: 'Kelvin' }).click();
  await answer('373.2');
  await visit.locator('#f-to').selectOption('c');
  assert.equal(await visit.inputValue('#f-unit'), 'k');
  for (const id of ['fuel', 'data', 'cooking', 'angle', 'torque', 'flow', 'density']) for (const value of ['0.001', '1', '99999999', '-5', '0', 'x', '']) {
    await visit.goto(`${site.url}#${id}`);
    await visit.fill('#f-value', value);
    await visit.waitForTimeout(20);
    assert.doesNotMatch(await visit.locator('#scale').innerHTML(), /NaN|Infinity/, `${id} ${value}`);
  }
  await fresh.close();
});

test('the box answers, copies, and admits what it does not know', async () => {
  const phone = await browser.newContext({ locale: 'en-US', timezoneId: 'America/Los_Angeles', viewport: { width: 360, height: 740 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const visit = await phone.newPage();
  await visit.goto(site.url);
  const type = async (text, shows) => { await visit.fill('#ask', text); await visit.locator('main').getByText(shows, { exact: true }).first().waitFor(); };
  await type('2+2', '4');
  await type('15% tip on 64', '73.60');
  const icons = () => visit.locator('.copyable').evaluateAll((all) => all.filter((el) => el.checkVisibility()).map((el) => el.querySelectorAll('svg.copy').length));
  assert.deepEqual(await icons(), [1, 1]);
  await visit.getByRole('button', { name: '9.60 Tip' }).click();
  assert.equal(await visit.evaluate(() => navigator.clipboard.readText()), '9.60');
  await type('150 lb', '68.04');
  assert.ok((await icons()).every((n) => n === 1));
  await visit.locator('.headline').click();
  assert.equal(await visit.evaluate(() => navigator.clipboard.readText()), '68.04');
  await visit.getByText('Exact value').click();
  await visit.getByRole('button', { name: '68.0388555' }).click();
  assert.equal(await visit.evaluate(() => navigator.clipboard.readText()), '68.0388555');
  await visit.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); });
  await visit.locator('.headline').click();
  await visit.getByText('Your browser blocked copying.', { exact: false }).waitFor();
  await type('2 cups flour', '240');
  assert.ok((await icons()).every((n) => n === 1));
  await visit.locator('.answers a').click();
  assert.equal(await visit.inputValue('#f-value'), '2');
  await visit.getByRole('button', { name: 'All tools' }).click();
  await type('hello', 'Didn’t understand that.');
  await visit.locator('.encoders a', { hasText: 'Base64' }).click();
  await visit.locator('pre', { hasText: 'aGVsbG8=' }).waitFor();
  await visit.getByRole('button', { name: 'All tools' }).click();
  await type('100 usd to cny', 'This app works offline, so it can’t look up exchange rates.');
  await type('{"a":1,}', 'Extra comma at character 7.');
  assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 360);
  await phone.close();
});

test('numbers on the tape never overlap, and letters in the box are not cut off below', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  await visit.evaluate(() => document.fonts.ready);
  for (const text of [`5' 6 1/2" + 3' 2 3/4"`, ...Array.from({ length: 60 }, (_, i) => `${7 + i * 0.043} ft to mm`), ...Array.from({ length: 30 }, (_, i) => `${1200 + i * 37} lb to kg`), '30 mpg']) {
    await visit.fill('#ask', text);
    await visit.locator('#scale .line').waitFor({ state: 'attached' });
    const touching = await visit.evaluate(async () => {
      await new Promise((r) => setTimeout(r, 15));
      const all = [...document.querySelectorAll('#scale text:not(.unit)')].map((el) => [el.textContent, el.getBBox()]);
      return all.flatMap(([a, p], i) => all.slice(i + 1).filter(([, q]) => p.x < q.x + q.width && q.x < p.x + p.width && Math.abs(p.y - q.y) < 13).map(([b]) => `${a} ${b}`));
    });
    assert.deepEqual(touching, [], text);
  }
  for (const width of [320, 390, 768, 1280]) {
    await visit.setViewportSize({ width, height: 844 });
    await visit.fill('#ask', 'gy');
    // How far a g reaches below the middle of its line, against the room there is in the box.
    const [needs, room] = await visit.locator('#ask').evaluate((el) => {
      const style = getComputedStyle(el), pen = document.createElement('canvas').getContext('2d');
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const m = pen.measureText('gy');
      return [m.actualBoundingBoxDescent + (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2, Math.min(parseFloat(style.lineHeight), el.clientHeight) / 2];
    });
    assert.ok(needs <= room, `${width}px: ${needs} > ${room}`);
  }
  await fresh.close();
});

test('questions of ordinary length fit the box without being cut off', async () => {
  for (const width of [360, 395, 430, 1200]) {
    const fresh = await browser.newContext({ locale: 'zh-CN', viewport: { width, height: 800 } });
    const visit = await fresh.newPage();
    await visit.goto(site.url);
    await visit.evaluate(() => document.fonts.ready);
    for (const text of ['65美元账单20%小费', '65美元', '西雅图下午3点是北京几点', '3pm Seattle in Beijing', '15% tip on $64', 'WWWWWW@@%%', '2+2', '一百五十磅等于多少公斤']) {
      await visit.fill('#ask', text);
      const [content, box] = await visit.locator('#ask').evaluate((el) => [el.scrollWidth, el.clientWidth]);
      assert.ok(content <= box, `“${text}” at ${width}px: ${content} > ${box}`);
    }
    await fresh.close();
  }
});

test('the logo goes home; its tape moves only when asked, and pushes nothing', async () => {
  for (const [locale, name, reducedMotion] of [['zh-CN', '口袋工具箱', 'no-preference'], ['ar', 'Pocket Toolbox', 'no-preference'], ['en-US', 'Pocket Toolbox', 'reduce']]) {
    const fresh = await browser.newContext({ locale, reducedMotion, viewport: { width: 390, height: 700 } });
    const visit = await fresh.newPage();
    await visit.goto(`${site.url}#weight`);
    const logo = visit.getByRole('link', { name, exact: true });
    const look = () => visit.evaluate(() => ({ moving: document.querySelector('.ruler').getAnimations().length, left: document.getElementById('status').getBoundingClientRect().left, wide: document.documentElement.scrollWidth }));
    await visit.locator('#status[data-state="saved"]').waitFor();
    const before = await look();
    assert.equal(before.moving, 0);
    await logo.hover();
    assert.deepEqual(await look(), { ...before, moving: reducedMotion === 'reduce' ? 0 : 1 });
    assert.ok((await logo.boundingBox()).height >= 44);
    await logo.click();
    await visit.locator('.lead a').first().waitFor();
    await fresh.close();
  }
});

test('going back to the home page puts everything where it was', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  const morse = visit.locator('.groups a[href="#morse"]'), top = () => morse.evaluate((el) => el.getBoundingClientRect().top);
  for (const back of [() => visit.goBack(), () => visit.getByRole('button', { name: 'All tools' }).click()]) {
    // The tip moves the page when it comes in, and Playwright scrolls by itself to click something that moves.
    await visit.locator('.tip').waitFor();
    await visit.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const before = await top();
    await morse.click();
    await visit.getByRole('heading', { name: 'Morse code' }).waitFor();
    assert.equal(await visit.evaluate(() => scrollY), 0);
    await visit.getByRole('button', { name: 'Add to favorites' }).click();
    await back();
    await morse.waitFor();
    await visit.waitForFunction(() => scrollY > 0);
    const after = await top();
    assert.ok(Math.abs(after - before) <= 20, `${before} → ${after}`);
    await visit.evaluate(() => { localStorage.removeItem('pocket-toolbox:favorites'); });
    await visit.reload();
  }
  await visit.fill('#ask', '150 lb');
  await visit.locator('.answers a', { hasText: 'Weight' }).click();
  await visit.locator('.answer').waitFor();
  await visit.goBack();
  await visit.locator('.answers').getByText('68.04', { exact: true }).waitFor();
  assert.equal(await visit.inputValue('#ask'), '150 lb');
  assert.doesNotMatch(await visit.evaluate(() => JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }])), /150/);
  await visit.getByRole('link', { name: 'Pocket Toolbox' }).click();
  assert.equal(await visit.inputValue('#ask'), '');
  assert.equal(await visit.evaluate(() => scrollY), 0);
  await fresh.close();
});

test('a tool opened from a link goes back to the home page, not off the site', async () => {
  const fresh = await browser.newContext({ locale: 'en-US' });
  const visit = await fresh.newPage();
  await visit.goto(`${site.url}#weight`);
  for (let i = 0; i < 2; i++) {
    await visit.getByRole('button', { name: 'All tools' }).click();
    await visit.locator('.lead').waitFor();
    // Back to the tool: the step before it is still outside the site.
    await visit.goBack();
    await visit.locator('.answer').waitFor();
  }
  await fresh.close();
});

test('one tap clears the box', async () => {
  for (const [locale, name] of [['en-US', 'Clear'], ['zh-CN', '清空'], ['ar', 'مسح']]) {
    const fresh = await browser.newContext({ locale, viewport: { width: 320, height: 700 } });
    const visit = await fresh.newPage();
    await visit.goto(site.url);
    const clear = visit.getByRole('button', { name, exact: true });
    await visit.locator('.lead').waitFor();
    assert.equal(await clear.isVisible(), false);
    await visit.fill('#ask', '3pm Seattle in Beijing');
    await visit.locator('.answers').waitFor();
    const button = await clear.boundingBox(), text = await visit.locator('#ask').boundingBox();
    assert.ok(button.width >= 44 && button.height >= 44);
    if (locale === 'ar') assert.ok(button.x + button.width <= text.x); else assert.ok(text.x + text.width <= button.x);
    const [content, room] = await visit.locator('#ask').evaluate((el) => [el.scrollWidth, el.clientWidth]);
    assert.ok(content <= room, `${content} > ${room}`);
    await clear.click();
    await visit.locator('.lead').waitFor();
    assert.equal(await clear.isVisible(), false);
    await visit.keyboard.type('2+2');
    assert.equal(await visit.inputValue('#ask'), '2+2');
    await visit.keyboard.press('Escape');
    assert.equal(await visit.inputValue('#ask'), '');
    await fresh.close();
  }
});

test('a new question can start from any tool', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 320, height: 700 }, hasTouch: true });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  await visit.fill('#ask', '150 lb');
  await visit.locator('.answers a').first().click();
  for (const [hash, name] of [['weight', 'Weight'], ['base64', 'Base64'], ['fuel', 'Fuel economy']]) {
    await visit.evaluate((v) => { location.hash = v; }, hash);
    await visit.getByRole('heading', { name }).waitFor();
    const search = visit.getByRole('button', { name: 'Type it, paste it, convert it.' });
    const [title, star, button] = await Promise.all(['.name', '.title .star', '.title .search'].map((s) => visit.locator(s).boundingBox()));
    assert.ok(title.x + title.width <= star.x && star.x + star.width <= button.x && button.x + button.width <= 320);
    // The keyboard only opens on an iPhone if the box is focused before the tap is over.
    assert.equal(await search.evaluate((el) => { el.click(); return document.activeElement.id; }), 'ask');
    assert.equal(await visit.inputValue('#ask'), '');
    await visit.keyboard.type('2+2');
    await visit.locator('.answers').getByText('4', { exact: true }).waitFor();
    await visit.goBack();
    await visit.getByRole('heading', { name }).waitFor();
  }
  await fresh.close();
});

test('every tool is in view on the home page, in named parts that line up', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  const part = (name) => visit.locator('.part', { has: visit.getByRole('heading', { name, exact: true }) });
  for (const width of [1280, 820, 390, 320]) {
    await visit.setViewportSize({ width, height: 900 });
    await visit.locator('.lead').waitFor();
    assert.equal(await visit.locator('main details').count(), 0);
    assert.deepEqual(await visit.locator('.groups h2').allInnerTexts(), ['Time and dates', 'Numbers and colors', 'Encode and decode', 'Hashes and generators', 'Text and data', 'Ciphers']);
    assert.equal(await visit.locator('.groups a').count(), 25);
    for (const link of await visit.locator('.groups a').all()) { assert.ok(await link.isVisible()); assert.ok((await link.boundingBox()).height >= 44); }
    assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), width);
    // Columns: the same left edges for the cards, the units and every part.
    const edges = (selector) => visit.locator(selector).evaluateAll((all) => [...new Set(all.map((el) => Math.round(el.getBoundingClientRect().left)))].sort((a, b) => a - b));
    // The symbols of the other tools are smaller and lighter than those of the units, pictures included.
    const symbol = (selector) => visit.locator(selector).first().evaluate((el) => { const s = getComputedStyle(el); return `${s.fontSize} ${s.fontWeight}`; }), size = width > 760 ? 23 : 21;
    assert.deepEqual([await symbol('.units .links b'), await symbol('.groups b')], ['27px 700', `${size}px 500`]);
    const tall = (selector) => visit.locator(selector).evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(Math.abs(await tall('.groups .qr-mark') - 28 * size / 27) < 1);
    assert.ok(Math.abs(await tall('.groups .dots i:first-child') - 24 * size / 27) < 1);
    if (width === 390) assert.equal((await visit.locator('.groups a[href="#timezone"]').boundingBox()).height, 60);
    if (width === 1280) {
      const gap = await visit.locator('.units a[href="#density"]').evaluate((el) => el.lastChild.getBoundingClientRect().left - el.querySelector('b').getBoundingClientRect().right);
      assert.ok(gap >= 20, `${gap}px between g/cm³ and its name`);
      const offsets = await visit.locator('.units .links a, .groups a').evaluateAll((all) => [...new Set(all.map((el) => Math.round(el.lastChild.getBoundingClientRect().left - el.getBoundingClientRect().left)))]);
      assert.equal(offsets.length, 1);
    }
    const cards = await edges('.lead li'), names = await edges('.part h2'), links = await edges('.groups li');
    if (width > 760) { assert.deepEqual(await edges('.units .links li'), cards); assert.deepEqual([...names, ...links], cards); } else { assert.equal(names[0], cards[0]); assert.equal(links.length, 2); }
  }
  await part('Ciphers').getByRole('link', { name: 'Morse code' }).click();
  await visit.getByRole('heading', { name: 'Morse code' }).waitFor();
  await fresh.close();
});

test('the length page shows ruler fractions at the chosen mark, and remembers it', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const visit = await fresh.newPage();
  const answer = (text) => visit.waitForFunction((x) => document.querySelector('.answer')?.textContent === x, text);
  await visit.goto(site.url);
  await visit.fill('#ask', '2400 mm');
  await visit.getByText('0.3 mm longer than the original').waitFor();
  await visit.locator('.headline').click();
  assert.equal(await visit.evaluate(() => navigator.clipboard.readText()), '7 ft 10 1/2 in');
  await visit.locator('.answers .what').click();
  await answer('7 ft 10 1/2 in');
  await visit.fill('#f-value', '10');
  await answer('3/8 in');
  await visit.getByText('0.48 mm shorter than the original').waitFor();
  assert.ok((await visit.locator('.tape').boundingBox()).height <= 450);
  await visit.getByRole('radio', { name: '1/32 in' }).check();
  await answer('13/32 in');
  await visit.reload();
  await visit.locator('#f-unit').selectOption('mm');
  await visit.locator('#f-to').selectOption('ftin');
  await visit.fill('#f-value', '10');
  await answer('13/32 in');
  await visit.getByRole('button', { name: 'Use result as input' }).click();
  await answer('10.32');
  assert.deepEqual([await visit.inputValue('#f-value'), await visit.inputValue('#f-unit')], ['13/32', 'in']);
  await visit.locator('#f-to').selectOption('ftin');
  await visit.locator('#f-to').selectOption('in');
  assert.equal(await visit.locator('.marks').isVisible(), false);
  await visit.fill('#f-value', '2400');
  await visit.locator('#f-unit').selectOption('mm');
  await visit.locator('#f-to').selectOption('ftin');
  await answer('7 ft 10 1/2 in');
  await visit.getByRole('button', { name: 'Use result as input' }).click();
  await answer('2400.3');
  await fresh.close();
});

test('the home page is about units, in an order that never changes', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  const tools = (list) => visit.locator(`${list} a`).evaluateAll((all) => all.map((a) => a.hash.slice(1)));
  const shown = (text) => visit.locator('main').getByText(text, { exact: true }).first().waitFor();
  await visit.goto(site.url);
  await visit.getByText('Saved on this device.', { exact: false }).waitFor();
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(await tools('.lead'), ['length', 'weight', 'temperature', 'area']);
    assert.deepEqual(await tools('.units .links'), ['volume', 'speed', 'fuel', 'pressure', 'torque', 'flow', 'density', 'energy', 'power', 'data', 'angle', 'cooking']);
    // Using a tool doesn't move it.
    await visit.goto(`${site.url}#angle`);
    await visit.locator('.answer').waitFor();
    await visit.goto(site.url);
    await visit.reload();
    await visit.locator('.lead').waitFor();
  }
  assert.equal(await visit.locator('.groups a[href="#timezone"]').count(), 1);
  assert.equal(await visit.getByRole('radio').count(), 0);
  // The first screen, even with the tip showing.
  const visible = await visit.locator('.lead a').evaluateAll((all) => all.filter((el) => el.getBoundingClientRect().bottom <= 844).length);
  assert.ok(visible >= 2, `${visible} cards fit`);
  // The other tools are in view, after every unit.
  assert.ok((await visit.locator('.groups a[href="#base64"]').boundingBox()).y > (await visit.locator('.units a').last().boundingBox()).y);
  for (const width of [320, 390, 768, 1280]) {
    await visit.setViewportSize({ width, height: 844 });
    const over = await visit.evaluate(() => [...document.querySelectorAll('.lead a')].filter((a) => {
      const range = document.createRange(), units = [...a.querySelectorAll('b')].map((b) => { range.selectNodeContents(b); return range.getBoundingClientRect(); });
      return units[1].right > a.getBoundingClientRect().right - 6 || units[0].right > units[1].left;
    }).map((a) => a.innerText));
    assert.deepEqual(over, [], `${width}px`);
  }
  await visit.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await visit.locator('main > section').evaluateAll((all) => all.map((el) => el.className)), ['units', 'mine part']);
  await fresh.setOffline(true);
  await visit.reload();
  for (const [text, answer] of [['12 in to cm', '30.48'], ['23 kg', '50.71'], ['12 ft x 10 ft', '120'], ['7 ft 5 3/8 in', '2270.13'], ['2400 mm', '7 ft 10 1/2 in'], ['{"a":1}', 'JSON formatter'], ['SGVsbG8sIHdvcmxk', 'Hello, world']]) { await visit.fill('#ask', text); await shown(answer); }
  await fresh.close();
});

const EXAMPLES = [['12 in to cm', 'in', 'cm'], ['95 F', '°F', '°C'], ['23 kg', 'kg', 'lb'], ['7 ft 5 3/8 in', 'ft', 'mm']];
/** Where the red line points on the upper and the lower edge, read off the printed numbers. */
const readTape = (visit) => visit.evaluate(() => {
  const svg = document.getElementById('scale'), middle = svg.viewBox.baseVal.width / 2, height = svg.viewBox.baseVal.height;
  const at = (top) => {
    const marks = [...svg.querySelectorAll('text:not(.unit)')].filter((el) => (Number(el.getAttribute('y')) < height / 2) === top)
      .map((el) => [Number(el.textContent.replaceAll(',', '').replace('−', '-')), Number(el.getAttribute('x')) + (el.getAttribute('text-anchor') ? 6 : -6)])
      .sort((a, b) => Math.abs(a[1] - middle) - Math.abs(b[1] - middle));
    // Numbers beside the red line may have moved over a little, so the ones further out say more.
    const [[a, x], [b, y]] = marks.filter(([, x]) => Math.abs(x - middle) > 12).slice(0, 2);
    return a + (middle - x) * (b - a) / (y - x);
  };
  return { units: [...svg.querySelectorAll('.unit')].map((el) => el.textContent), top: at(true), bottom: at(false), line: svg.querySelectorAll('.line').length, moving: Boolean(svg.querySelector('g')) };
});
const near = (got, wanted, off = 0.01) => assert.ok(Math.abs(got - wanted) <= Math.abs(wanted) * off, `${got}, not ${wanted}`);

test('the examples take turns, the same in every language, and the tape points at what they come to', async () => {
  for (const locale of ['en-US', 'zh-CN', 'ar']) {
    const fresh = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
    const visit = await fresh.newPage(), failures = [];
    visit.on('pageerror', (e) => failures.push(String(e)));
    await visit.clock.install();
    await visit.goto(site.url);
    await visit.locator('.lead').waitFor();
    const amounts = [[12, 30.48], [95, 35], [23, 50.71], [7.4479, 2270.13]];
    // Once through, and back to the first.
    for (let i = 0; i < 6; i++) {
      const [text, ...units] = EXAMPLES[i > 4 ? 0 : i % 4], [top, bottom] = amounts[i > 4 ? 0 : i % 4];
      assert.equal(await visit.locator('#ask').getAttribute('placeholder'), text);
      const tape = await readTape(visit);
      assert.deepEqual([tape.units, tape.line, tape.moving], [units, 1, false]);
      near(tape.top, top);
      near(tape.bottom, bottom);
      if (i < 4) {
        // On its way: both stretches of tape, and the red line where it always is.
        const moving = () => visit.locator('#scale g').count();
        for (let n = 0; n < 40 && !await moving(); n++) await visit.clock.runFor(100);
        assert.deepEqual(await visit.evaluate(() => [document.querySelectorAll('#scale g').length, document.querySelector('#scale .line').getAttribute('d').split(' ')[0]]), [3, 'M195']);
        await visit.clock.runFor(800);
      } else await visit.clock.runFor(5000);
    }
    assert.deepEqual(failures, []);
    await fresh.close();
  }
});

test('with less motion asked for, the first example stays', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  await visit.clock.install();
  await visit.goto(site.url);
  await visit.locator('.lead').waitFor();
  const before = await visit.locator('#scale').innerHTML();
  await visit.clock.runFor(20000);
  assert.equal(await visit.locator('#scale').innerHTML(), before);
  assert.equal(await visit.locator('#ask').getAttribute('placeholder'), EXAMPLES[0][0]);
  near((await readTape(visit)).bottom, 30.48);
  await fresh.close();
});

test('the tape follows what is typed, and pulling it from an example fills in the box', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage(), failures = [];
  visit.on('pageerror', (e) => failures.push(String(e)));
  // Left behind by the ruler of V3.2.1.
  await visit.addInitScript(() => localStorage.setItem('pocket-toolbox:inch', '240'));
  await visit.clock.install();
  await visit.goto(site.url);
  await visit.locator('.lead').waitFor();
  assert.equal(await visit.evaluate(() => localStorage.getItem('pocket-toolbox:inch')), null);
  assert.equal(await visit.getByText('Set the ruler', { exact: false }).count(), 0);
  const pull = async (by) => {
    const box = await visit.locator('#scale').boundingBox();
    await visit.mouse.move(box.x + 250, box.y + 60);
    await visit.mouse.down();
    await visit.mouse.move(box.x + 250 + by, box.y + 60, { steps: 6 });
    await visit.mouse.up();
  };
  const typed = async (text, units, top) => {
    await visit.fill('#ask', text);
    await visit.waitForFunction((u) => [...document.querySelectorAll('#scale .unit')].map((el) => el.textContent).join() === u, units);
    if (top !== undefined) near((await readTape(visit)).top, top);
  };
  // A bare number goes by the first in the list, and so does a unit just begun.
  await typed('32', '°F,°C', 32);
  await typed('3/8', 'in,mm', 0.375);
  await typed('7 i', 'in,mm', 7);
  await typed('150 lb', 'lb,kg', 150);
  // Nothing to point at.
  for (const text of ['hello', '2+2', '{"a":1}']) { await typed(text, 'in,cm'); assert.equal(await visit.locator('#scale .line').count(), 0); }
  // While something is typed the examples keep still.
  await typed('32', '°F,°C', 32);
  const still = await visit.locator('#scale').innerHTML();
  await visit.clock.runFor(9000);
  assert.equal(await visit.locator('#scale').innerHTML(), still);
  // Pulling settles the unit.
  await pull(-100);
  assert.match(await visit.inputValue('#ask'), /^\d+(\.\d+)? °F$/);
  await visit.locator('.answers .headline').first().waitFor();
  assert.equal(await visit.locator('.offers').count(), 0);
  // Emptied, the box starts over with the first example.
  await visit.locator('#clear').click();
  await visit.locator('.lead').waitFor();
  assert.equal(await visit.locator('#ask').getAttribute('placeholder'), EXAMPLES[0][0]);
  near((await readTape(visit)).bottom, 30.48);
  for (const [i, pattern] of [/^\d+(\.\d+)? in to cm$/, /^\d+(\.\d+)? °F$/, /^\d+(\.\d+)? kg$/, /^\d+(\.\d+)? ft to mm$/].entries()) {
    await visit.keyboard.press('Escape');
    await visit.locator('.lead').waitFor();
    for (let n = 0; n < i; n++) { await visit.clock.runFor(3500); await visit.clock.runFor(n + 1 === i && i === 2 ? 300 : 1000); }
    assert.equal(await visit.locator('#ask').getAttribute('placeholder'), EXAMPLES[i][0]);
    const before = i === 2 ? 23 : (await readTape(visit)).top;
    await pull(-120);
    await visit.locator('.answers .headline').first().waitFor();
    const text = await visit.inputValue('#ask');
    assert.match(text, pattern);
    assert.ok(parseFloat(text) > before, `${text} after ${before}`);
    near((await readTape(visit)).top, parseFloat(text));
    assert.equal(await visit.locator('.offers').count(), 0);
    await visit.locator('#ask').focus();
  }
  // From a tool and back, the examples go on.
  await visit.keyboard.press('Escape');
  await visit.locator('.lead a').first().click();
  await visit.locator('.answer').waitFor();
  await visit.goBack();
  await visit.locator('.lead').waitFor();
  near((await readTape(visit)).bottom, 30.48);
  assert.deepEqual(failures, []);
  await fresh.close();
});

test('a bare number shows its conversions large, and a tap or Enter fills in the unit', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  await visit.locator('.lead').waitFor();
  const offers = visit.locator('.offers button');
  const all = async () => (await offers.allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  const place = () => visit.evaluate(() => [document.getElementById('scale'), document.getElementById('main')].map((el) => el.getBoundingClientRect().top));
  const before = await place(), four = ['32 °F = 0 °C', '32 in = 812.8 mm', '32 lb = 14.51 kg', '32 ft = 9.75 m'];
  // Nothing stands between the box and the ruler, and no room is kept for it.
  assert.ok(await visit.evaluate(() => document.getElementById('scale').getBoundingClientRect().top - document.getElementById('box').getBoundingClientRect().bottom) <= 24);
  for (const [text, expected] of [['3', 4], ['32', 4], ['32 f', 2], ['32 ft', 0], ['2024-12-25', 0], ['2+2', 0], ['32 i', 1], ['', 0]]) {
    await visit.fill('#ask', text);
    await visit.waitForFunction((n) => document.querySelectorAll('.offers button').length === n, expected);
    assert.deepEqual(await place(), before, text);
    assert.equal(await visit.locator('header button').filter({ hasText: '=' }).count(), 0);
  }
  assert.equal(await visit.locator('.notice').count(), 0);
  await visit.fill('#ask', '32');
  assert.deepEqual(await all(), four);
  assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.ok(await offers.first().locator('b').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)) >= 36);
  // Hexadecimal and Roman numerals wait behind a fold.
  assert.equal(await visit.getByText('XXXII').isVisible(), false);
  await visit.getByText('Other readings').click();
  await visit.getByText('XXXII').waitFor();
  await visit.getByText('Hexadecimal').waitFor();
  await offers.nth(2).click();
  assert.equal(await visit.inputValue('#ask'), '32 lb');
  await visit.locator('.answers').getByText('14.51', { exact: true }).waitFor();
  for (const text of ['5 3/8', '3/8', '32 i']) {
    await visit.fill('#ask', text);
    await visit.waitForFunction((x) => document.querySelector('.offers span')?.textContent.startsWith(x), text.split(' i')[0]);
    assert.equal(await offers.count(), text === '32 i' ? 1 : 3);
    assert.equal(await visit.locator('.offers').getByText('°F').count(), 0);
  }
  // The value of a fraction comes after its conversions, and smaller.
  await visit.fill('#ask', '3/8');
  const value = visit.locator('.answers').getByText('0.375', { exact: true });
  await value.waitFor();
  assert.ok((await value.boundingBox()).y > (await offers.last().boundingBox()).y + (await offers.last().boundingBox()).height);
  assert.ok(await value.evaluate((el) => parseFloat(getComputedStyle(el).fontSize) < parseFloat(getComputedStyle(document.querySelector('.offers b')).fontSize)));
  for (let i = 0; i < 3; i++) {
    await visit.fill('#ask', '32');
    await offers.nth(3).click();
    assert.equal(await visit.inputValue('#ask'), '32 ft');
    await visit.locator('.answers').getByText('9.75', { exact: true }).waitFor();
    assert.equal(await offers.count(), 0);
  }
  // The order holds until the app is opened again, and only the unit is remembered.
  await visit.fill('#ask', '32');
  assert.deepEqual(await all(), four);
  await visit.keyboard.press('Enter');
  assert.equal(await visit.inputValue('#ask'), '32 °F');
  assert.deepEqual(JSON.parse(await visit.evaluate(() => localStorage.getItem('pocket-toolbox:picked'))), { lb: 1, ft: 3, f: 1 });
  await visit.reload();
  await visit.fill('#ask', '32');
  assert.deepEqual(await all(), [four[3], ...four.slice(0, 3)]);
  await visit.evaluate(() => { location.hash = 'weight'; });
  await visit.locator('.answer').waitFor();
  await visit.goBack();
  await offers.first().waitFor();
  assert.equal(await offers.count(), 4);
  await fresh.close();

  const phone = await browser.newContext({ locale: 'ar', viewport: { width: 320, height: 700 }, hasTouch: true, isMobile: true });
  const touch = await phone.newPage();
  await touch.goto(site.url);
  await touch.fill('#ask', '32');
  await touch.keyboard.press('Enter');
  assert.equal(await touch.inputValue('#ask'), '32');
  const first = touch.locator('.offers button').first();
  assert.ok((await first.boundingBox()).height >= 44 && (await first.boundingBox()).x + (await first.boundingBox()).width <= 320);
  await first.tap();
  assert.equal(await touch.inputValue('#ask'), '32 °F');
  assert.notEqual(await touch.evaluate(() => document.activeElement.id), 'ask');
  await phone.close();
});

test('an unclear unit gets an answer, and under it the other things it could mean', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  const others = visit.getByRole('list', { name: 'Or did you mean' }).getByRole('button');
  const type = async (text, many) => {
    await visit.fill('#ask', text);
    await visit.waitForFunction((n) => document.querySelectorAll('.or-mean button').length === n, many);
    return (await others.allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  };
  assert.deepEqual(await type('32 f', 2), ['32 ft = 9.75 m', '32 fl oz = 946.35 mL']);
  const answer = visit.locator('.answers .headline').first();
  assert.match(await answer.innerText(), /^0\s/);
  assert.ok((await others.first().boundingBox()).y > (await answer.boundingBox()).y);
  assert.ok((await others.first().boundingBox()).height >= 44);
  assert.deepEqual(await type('32 m', 3), ['32 mi = 51.5 km', '32 mm ≈ 1 1/4 in', '32 mL = 1.08 fl oz']);
  // Pounds are not offered twice, and neither is what the answers already say.
  assert.deepEqual(await type('32 l', 1), ['32 lb = 14.51 kg']);
  assert.deepEqual(await type('32 c', 1), ['32 cm = 12.6 in']);
  // Straight below the main result, ahead of its other forms and of the second answer.
  for (const [text, many, next] of [['32 m', 3, '.also'], ['32 c', 1, '.answer-item:nth-child(2)']]) {
    await type(text, many);
    const box = (selector) => visit.locator(selector).first().boundingBox(), [main, list, rest] = [await box('.headline'), await box('.or-mean'), await box(next)];
    assert.ok(list.y >= main.y + main.height && list.y - main.y - main.height <= 40, text);
    assert.ok(rest.y >= list.y + list.height, text);
  }
  for (const text of ['32', '32 ft', '32 i', '3/8']) assert.deepEqual(await type(text, 0), [], text);

  await type('32 f', 2);
  await others.first().click();
  assert.equal(await visit.inputValue('#ask'), '32 ft');
  await visit.locator('.answers').getByText('9.75', { exact: true }).waitFor();
  assert.equal(await visit.locator('.or-mean').count(), 0);
  // Enter settles on the answer itself, which is then no longer unclear.
  for (const [text, many, settled] of [['32 f', 2, '32 °F'], ['32 m', 3, '32 m'], ['32 l', 1, '32 L']]) {
    await type(text, many);
    await visit.keyboard.press('Enter');
    assert.equal(await visit.inputValue('#ask'), settled);
    await visit.waitForFunction(() => !document.querySelector('.or-mean'));
  }
  await fresh.close();
});

test('the offline tip shows until it is closed, and being offline shows too', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  await visit.addInitScript(() => { navigator.storage.persist = async () => { window.kept = (window.kept ?? 0) + 1; throw new Error('no'); }; navigator.storage.persisted = async () => false; });
  const failures = [];
  visit.on('pageerror', (e) => failures.push(String(e)));
  await visit.goto(site.url);
  const tip = visit.getByText('Saved on this device. Try it now in airplane mode.');
  await tip.waitFor();
  await visit.waitForFunction(() => window.kept === 1);
  assert.equal(await visit.locator('.tip a').count(), 0);
  await visit.reload();
  await tip.waitFor();
  await visit.locator('.tip').getByRole('button', { name: 'Close' }).click();
  await visit.reload();
  await visit.locator('#status[data-state="saved"]').waitFor();
  assert.equal(await visit.locator('.tip').count(), 0);
  await visit.evaluate(() => scrollTo(0, 400));
  const place = () => visit.locator('.links a[href="#angle"]').evaluate((el) => el.getBoundingClientRect().top);
  const before = await place(), still = async () => assert.ok(Math.abs(await place() - before) < 1.5);
  await fresh.setOffline(true);
  await visit.locator('.tip', { hasText: 'You’re offline' }).waitFor();
  await still();
  await fresh.setOffline(false);
  await visit.waitForFunction(() => !document.querySelector('.tip'));
  await still();
  assert.deepEqual(failures, []);
  await fresh.close();
  const phone = await browser.newContext({ locale: 'en-US', userAgent: IPHONE, viewport: { width: 390, height: 844 } });
  const safari = await phone.newPage();
  await safari.goto(site.url);
  await safari.getByRole('link', { name: 'Safari may clear it', exact: false }).click();
  await safari.getByRole('heading', { name: 'Add to your screen as an app' }).waitFor();
  await phone.close();
});

test('when saving fails, the panel says why, and nothing claims it was saved', async () => {
  for (const [reason, says] of [['space', 'There isn’t enough free space'], ['connection', 'The connection dropped']]) {
    const fresh = await browser.newContext({ locale: 'en-US' });
    const visit = await fresh.newPage();
    await visit.goto(site.url);
    await visit.locator('#status[data-state="saved"]').waitFor();
    // The worker itself reports the failure, so stand in for what it says.
    await visit.evaluate(async (why) => {
      const cache = (await caches.keys()).find((k) => k.startsWith('pocket-toolbox-'));
      await (await caches.open(cache)).delete('js/tools/qr.js');
      navigator.serviceWorker.addEventListener('message', (e) => { if (e.data.saving) e.stopImmediatePropagation(); });
      window.report = () => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { failed: why === 'space' ? 'space' : 'files' } }));
    }, reason);
    await visit.evaluate(() => { window.report(); });
    if (reason === 'connection') await fresh.setOffline(true);
    await visit.evaluate(() => { document.getElementById('status').click(); });
    await visit.getByRole('dialog').getByText(says, { exact: false }).waitFor();
    assert.equal(await visit.locator('#status').innerText(), 'Not saved yet');
    await fresh.close();
  }
});

test('a language can be found by typing its name', async () => {
  const fresh = await browser.newContext({ locale: 'en-US' });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  for (const [text, code] of [['german', 'de'], ['espanol', 'es'], ['中文', 'zh'], ['タ', null]]) {
    await visit.locator('#lang').click();
    await visit.getByRole('searchbox').fill(text);
    const found = await visit.locator('#languages [data-code]').evaluateAll((all) => all.map((o) => o.dataset.code));
    if (code) assert.ok(found.includes(code) && found.length < 5, `${text}: ${found}`); else assert.equal(found.length, 0);
    await visit.keyboard.press('Escape');
    await visit.evaluate(() => document.getElementById('languages').close());
  }
  await fresh.close();
});

test('the red line never covers a number', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 800 } });
  const visit = await fresh.newPage();
  await visit.goto(`${site.url}#length`);
  assert.ok((await visit.locator('.tape').boundingBox()).height <= 450);
  for (let value = 0; value < 130; value += 3.7) {
    await visit.fill('#f-value', value.toFixed(1));
    const covered = await visit.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 15)));
      const line = document.querySelector('#scale .line').getBoundingClientRect(), x = line.left + line.width / 2;
      return [...document.querySelectorAll('#scale text')].filter((el) => { const b = el.getBoundingClientRect(); return b.left < x - 1 && b.right > x + 1; }).map((el) => el.textContent);
    });
    assert.deepEqual(covered, [], `at ${value.toFixed(1)}`);
    const touching = await visit.evaluate(() => {
      const all = [...document.querySelectorAll('#scale text')].map((el) => [el.textContent, el.getBBox()]);
      return all.flatMap(([a, p], i) => all.slice(i + 1).filter(([, q]) => p.x < q.x + q.width && q.x < p.x + p.width && Math.abs(p.y - q.y) < 13).map(([b]) => `${a} ${b}`));
    });
    assert.deepEqual(touching, [], `at ${value.toFixed(1)}`);
  }
  await fresh.close();
});

test('the header stays on one line in all 49 languages and every offline state', async () => {
  assert.deepEqual(await checkHeader(browser, site.url, 390), []);
  assert.deepEqual((await checkHeader(browser, site.url, 320)).filter((p) => p.problem !== 'wraps'), []);
  const phone = await browser.newContext({ locale: 'en-US', viewport: { width: 320, height: 700 } });
  const visit = await phone.newPage();
  await visit.goto(site.url);
  await visit.locator('#status[data-state="saved"]').waitFor();
  for (const id of ['#status', '#lang']) { const box = await visit.locator(id).boundingBox(); assert.ok(box.width >= 44 && box.height >= 44, `${id} ${box.width}×${box.height}`); }
  assert.equal((await visit.locator('.bar').boundingBox()).height, 60);
  await phone.close();
});

test('all 49 languages fit a small phone, on the main views', async () => {
  const phone = await browser.newContext({ locale: 'de-DE', viewport: { width: 360, height: 740 } });
  const visit = await phone.newPage();
  await visit.goto(site.url);
  await visit.getByRole('link', { name: 'Gewicht' }).waitFor();
  await visit.locator('#lang').click();
  const codes = await visit.locator('#languages [data-code]').evaluateAll((all) => all.map((o) => o.dataset.code));
  await visit.keyboard.press('Escape');
  assert.equal(codes.length, 49);
  const wide = [];
  for (const code of codes) {
    await choose(visit, code);
    await visit.waitForFunction((c) => document.getElementById('lang').textContent === c.toUpperCase(), code);
    for (const view of ['', 'case', 'weight', 'qr', 'install']) {
      await visit.evaluate((v) => { location.hash = v; }, view);
      await visit.waitForTimeout(30);
      const cut = await visit.evaluate(() => { const s = document.getElementById('status'); return s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1; });
      if (cut && !view) wide.push(`${code} status text is cut off`);
      const width = await visit.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('.bar').scrollWidth + 40));
      if (width > 360) wide.push(`${code} ${view || 'home'} ${width}`);
    }
  }
  assert.deepEqual(wide, []);
  await choose(visit, 'ar');
  await visit.reload();
  await visit.waitForFunction(() => document.documentElement.dir === 'rtl');
  await phone.close();
});

test('when the browser can install directly, one button does it', async () => {
  const direct = await browser.newContext({ locale: 'en-US' });
  const visit = await direct.newPage();
  await visit.goto(`${site.url}#install`);
  await visit.evaluate(() => {
    const offer = new Event('beforeinstallprompt', { cancelable: true });
    offer.prompt = async () => { window.prompted = true; return { outcome: 'accepted' }; };
    dispatchEvent(offer);
  });
  await visit.getByRole('button', { name: 'Install now' }).click();
  assert.equal(await visit.evaluate(() => window.prompted), true);
  await visit.evaluate(() => dispatchEvent(new Event('appinstalled')));
  await visit.getByText('It’s installed.', { exact: false }).waitFor();
  await direct.close();
});

test('with the server gone and the network off', async (t) => {
  site.server.closeAllConnections();
  await new Promise((done) => site.server.close(done));
  await context.setOffline(true);

  await t.test('the app opens and converts', async () => {
    await open();
    await page.getByRole('button', { name: 'Offline mode' }).waitFor();
    await ask('150 lb');
    assert.match(await lead(), /^68\.04$/);
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Weight' }).waitFor();
    assert.equal(await page.inputValue('#f-value'), '150');
    await page.fill('#f-value', '10');
    await page.waitForFunction(() => document.querySelector('.answer').textContent === '4.54');
  });
  await t.test('a result is copied when tapped', async () => {
    await page.locator('.answer').click();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '4.54');
  });
  await t.test('pasted code opens its decoder, and the result can be flipped back', async () => {
    await page.getByRole('button', { name: 'All tools' }).click();
    await ask('SGVsbG8sIHdvcmxk');
    await page.locator('.answers a').first().click();
    await page.locator('pre').getByText('Hello, world', { exact: true }).waitFor();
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
  await t.test('the install guide can still be read', async () => {
    await open('#install');
    await page.locator('#main .steps li').first().waitFor();
  });
  await t.test('a language never used before still loads', async () => {
    await open('#weight');
    await choose(page, 'ja');
    await page.getByRole('heading', { name: '重さ' }).waitFor();
    await choose(page, 'en');
    await page.getByRole('heading', { name: 'Weight' }).waitFor();
  });
  await t.test('hashes work', async () => {
    await open('#hash');
    await page.fill('#f-text', 'my secret');
    await page.getByText('SHA-256').waitFor();
  });
  await t.test('favorites and language are kept; typed text is not', async () => {
    await page.getByRole('button', { name: 'Add to favorites' }).click();
    await choose(page, 'zh');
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
