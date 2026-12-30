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

/** The day so many days ago, as rates.json writes it. */
const today = (ago = 0) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
const ratesOf = (date, change = {}) => JSON.stringify({ base: 'USD', date, rates: { USD: 1, EUR: 0.93573, GBP: 0.78237, JPY: 162.29, CNY: 6.683, TWD: 33.053, HKD: 7.8437, KRW: 1337.49, CAD: 1.4355, AUD: 1.537, CHF: 0.86481, MXN: 19.919, THB: 34.045, VND: 25986, SGD: 1.3004, INR: 93.14, MYR: 4.1626, IDR: 18434, PHP: 64.32, NZD: 1.8582, SEK: 10.5139, NOK: 9.9541, DKK: 6.9961, PLN: 4.1487, CZK: 22.928, HUF: 342.54, TRY: 51.621, AED: 3.6725, ZAR: 17.8023, BRL: 5.6614, ILS: 3.3172, ...change } });
const shortDay = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC', ...(day.slice(0, 4) !== String(new Date().getFullYear()) && { year: 'numeric' }) }).replaceAll(' ', '\u00a0');
/** Picks an option of a drop-down list by its place in the tool. */
const pick = async (on, id, value) => {
  await on.locator(`#${id}`).click();
  await on.locator('.picker-panel li').first().waitFor();
  const money = on.locator('.picker-panel li', { has: on.locator('.mark', { hasText: new RegExp(`^${value}$`) }) });
  if (/^[A-Z]{3}$/.test(value)) { await money.click(); return; }
  const at = await on.evaluate(async ([key, v]) => { const { getTool } = await import('./js/tools/index.js'), tool = getTool(location.hash.slice(1).split('?')[0]); const list = key === 'f-to' && tool.targets ? tool.targets : tool.units ?? tool.fields.find((f) => `f-${f.id}` === key).options; return list.findIndex((o) => o.v === v); }, [id, value]);
  await on.locator('.picker-panel li').nth(at).click();
};
const unitOf = (on, id) => on.locator(`#${id}`).evaluate((el) => el.value);
const choose = async (on, code) => { await on.locator('#lang').click(); await on.locator(`#languages [data-code="${code}"]`).click(); };

before(async () => {
  site = await serve(0, 'one');
  site.setRates(ratesOf(today()));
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
  await panel.getByText(/^All 42 tools are saved on this device: 100 of 100 files, \d+ KB\.$/).waitFor();
  await page.evaluate(async () => (await caches.open('pocket-toolbox-two')).delete('js/tools/qr.js'));
  await panel.getByRole('button', { name: 'Close' }).click();
  await page.locator('#status').click();
  await panel.getByText('Only 99 of 100 files are saved.', { exact: false }).waitFor();
  await panel.getByRole('button', { name: 'Save again' }).click();
  await panel.getByText('100 of 100 files', { exact: false }).waitFor();
  await panel.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Saved offline' }).waitFor();
});

test('losing and regaining the connection shows', async () => {
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Offline mode' }).click();
  await page.getByRole('dialog').getByText('You’re offline. Everything works except updating exchange rates.').waitFor();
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
  await visit.getByRole('dialog').getByText('100 of 100 files', { exact: false }).waitFor();
  assert.ok((await visit.evaluate(() => window.seen)).some((s) => /^Saving \d+ of 100$/.test(s)));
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
  assert.equal(await unitOf(visit, 'f-unit'), 'c');
  await visit.locator('.others button', { hasText: 'Kelvin' }).click();
  await answer('373.2');
  await pick(visit, 'f-to', 'c');
  assert.equal(await unitOf(visit, 'f-unit'), 'k');
  for (const id of ['fuel', 'data', 'cooking', 'angle', 'torque', 'flow', 'density']) for (const value of ['0.001', '1', '99999999', '-5', '0', 'x', '']) {
    await visit.goto(`${site.url}#${id}`);
    await visit.fill('#f-value', value);
    await visit.waitForTimeout(20);
    assert.doesNotMatch(await visit.locator('#scale').innerHTML(), /NaN|Infinity/, `${id} ${value}`);
  }
  await fresh.close();
});

test('the drop-down lists are the app\'s own and work from the keyboard', async () => {
  const visit = await context.newPage();
  await visit.goto(`${site.url}#length`);
  await visit.locator('#f-unit').waitFor();
  assert.equal(await visit.locator('select').count(), 0);
  const panel = visit.locator('.picker-panel'), press = async (...keys) => { await visit.focus('#f-unit'); for (const key of keys) await visit.keyboard.press(key); };
  await pick(visit, 'f-unit', 'ft');
  await press('ArrowDown', 'ArrowDown', 'Enter');
  assert.equal(await unitOf(visit, 'f-unit'), 'cm');
  await press('k', 'Enter');
  assert.equal(await unitOf(visit, 'f-unit'), 'km');
  await press('Enter', 'ArrowDown', 'Escape');
  assert.deepEqual([await panel.count(), await unitOf(visit, 'f-unit')], [0, 'km']);
  assert.equal(await visit.evaluate(() => document.activeElement.id), 'f-unit');
  await visit.locator('#f-unit').click();
  assert.equal(await visit.getByRole('option', { selected: true }).innerText().then((s) => s.split('\n')[0]), 'Kilometers');
  await visit.locator('#scale').click({ position: { x: 5, y: 5 } });
  assert.equal(await panel.count(), 0);
  await visit.goto(`${site.url}#timezone`);
  await visit.locator('#f-from').click();
  await visit.keyboard.type('tokyo');
  await visit.keyboard.press('Enter');
  assert.equal(await unitOf(visit, 'f-from'), 'Asia/Tokyo');
  await visit.close();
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
  await type('100 rub to usd', 'No exchange rate for RUB.');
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
  await pick(visit, 'f-unit', 'mm');
  await pick(visit, 'f-to', 'ftin');
  await visit.fill('#f-value', '10');
  await answer('13/32 in');
  await visit.getByRole('button', { name: 'Use result as input' }).click();
  await answer('10.32');
  assert.deepEqual([await visit.inputValue('#f-value'), await unitOf(visit, 'f-unit')], ['13/32', 'in']);
  await pick(visit, 'f-to', 'ftin');
  await pick(visit, 'f-to', 'in');
  assert.equal(await visit.locator('.marks').isVisible(), false);
  await visit.fill('#f-value', '2400');
  await pick(visit, 'f-unit', 'mm');
  await pick(visit, 'f-to', 'ftin');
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
    assert.deepEqual(await tools('.units .links'), ['volume', 'speed', 'currency', 'fuel', 'pressure', 'torque', 'flow', 'density', 'energy', 'power', 'data', 'angle', 'cooking']);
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

/** The plain ruler: inches over centimeters from 0 at the left edge, and no red line. */
const isRuler = async (visit) => {
  const { units, numbers, line, pull } = await visit.evaluate(() => {
    const svg = document.getElementById('scale'), low = svg.viewBox.baseVal.height / 2;
    const texts = [...svg.querySelectorAll('text:not(.unit)')].map((el) => [el.textContent, el.getBBox().x, Number(el.getAttribute('y')) < low]);
    return { units: [...svg.querySelectorAll('.unit')].map((el) => el.textContent), numbers: [true, false].map((top) => texts.filter((t) => t[2] === top)), line: svg.querySelectorAll('.line').length, pull: svg.classList.contains('pull') };
  });
  assert.deepEqual([units, line, pull], [['in', 'cm'], 0, false]);
  for (const edge of numbers) { assert.equal(edge[0][0], '0'); assert.ok(edge[0][1] < 10); }
};

test('the examples in the box take turns, the same in every language, over a ruler that stays as it is', async () => {
  for (const locale of ['en-US', 'zh-CN', 'ar']) {
    const fresh = await browser.newContext({ locale, viewport: { width: 390, height: 844 } });
    const visit = await fresh.newPage();
    await visit.clock.install();
    await visit.goto(site.url);
    await visit.locator('.lead').waitFor();
    await isRuler(visit);
    const seen = [], before = await visit.locator('#scale').innerHTML();
    for (let i = 0; i < 6; i++) {
      seen.push(await visit.locator('#ask').getAttribute('placeholder'));
      assert.equal(await visit.locator('#scale').innerHTML(), before);
      await visit.clock.runFor(3500);
    }
    assert.deepEqual(seen, ['12 in to cm', '95 F', '23 kg', '7 ft 5 3/8 in', '12 in to cm', '12 in to cm']);
    await fresh.close();
  }
});

test('the ruler goes by the kind of device, and says nothing about it', async () => {
  for (const [userAgent, viewport, deviceScaleFactor, expected] of [[IPHONE, { width: 390, height: 844 }, 3, 153], [IPHONE, { width: 375, height: 667 }, 2, 163], [ANDROID, { width: 412, height: 915 }, 2.6, 155]]) {
    const phone = await browser.newContext({ locale: 'en-US', userAgent, viewport, screen: viewport, deviceScaleFactor });
    const visit = await phone.newPage();
    // Left behind by the setup in V3.2.1.
    await visit.addInitScript(() => localStorage.setItem('pocket-toolbox:inch', '240'));
    await visit.goto(site.url);
    await visit.locator('.lead').waitFor();
    const inch = await visit.evaluate(() => { const x = (n) => [...document.querySelectorAll('#scale text')].find((el) => el.textContent === n).getBBox().x; return x('1') - x('0'); });
    assert.ok(Math.abs(inch - expected) < 1.5, `${inch} for ${expected}`);
    assert.equal(await visit.evaluate(() => localStorage.getItem('pocket-toolbox:inch')), null);
    assert.doesNotMatch(await visit.locator('body').innerText(), /ruler|true size|actual size|bank card/i);
    assert.equal(await visit.locator('dialog').count(), 2);
    await phone.close();
  }
});

test('a bare number pulls the tape to the first in the list, and an empty box brings the ruler back', async () => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const fresh = await browser.newContext({ locale: 'en-US', reducedMotion, viewport: { width: 390, height: 844 } });
    const visit = await fresh.newPage(), failures = [];
    visit.on('pageerror', (e) => failures.push(String(e)));
    await visit.goto(site.url);
    await visit.locator('.lead').waitFor();
    // Counts how often the tape is redrawn on its way to one answer.
    await visit.evaluate(() => { window.steps = 0; new MutationObserver((all) => { window.steps += all.length; }).observe(document.getElementById('scale'), { childList: true, subtree: true, attributes: true, attributeFilter: ['transform'] }); });
    const type = async (text, units, top, glides) => {
      await visit.evaluate(() => { window.steps = 0; });
      await visit.fill('#ask', text);
      await visit.waitForFunction((u) => [...document.querySelectorAll('#scale .unit')].map((el) => el.textContent).join() === u, units);
      await visit.waitForTimeout(900);
      const tape = await readTape(visit), steps = await visit.evaluate(() => window.steps);
      assert.deepEqual([tape.line, tape.moving], [1, false], text);
      near(tape.top, top);
      if (glides && reducedMotion === 'no-preference') assert.ok(steps > 4, `${text}: ${steps}`); else assert.ok(steps <= 2, `${text}: ${steps}`);
    };
    await type('3', 'in,mm', 3, true);
    await type('32', '°F,°C', 32, true);
    await type('3/8', 'in,mm', 0.375, true);
    await type('7 i', 'in,mm', 7, true);
    // A whole unit goes there at once, as before.
    await type('150 lb', 'lb,kg', 150, false);
    await type('12 in to cm', 'in,cm', 12, false);
    // Typing on while the tape moves ends in the right place.
    await visit.locator('#ask').fill('');
    await visit.locator('#ask').pressSequentially('32', { delay: 60 });
    await visit.waitForTimeout(1100);
    near((await readTape(visit)).top, 32);
    // Pulling settles the unit.
    const box = await visit.locator('#scale').boundingBox();
    await visit.mouse.move(box.x + 250, box.y + 60);
    await visit.mouse.down();
    await visit.mouse.move(box.x + 150, box.y + 60, { steps: 6 });
    await visit.mouse.up();
    assert.match(await visit.inputValue('#ask'), /^\d+(\.\d+)? °F$/);
    await visit.locator('.answers .headline').first().waitFor();
    assert.equal(await visit.locator('.offers').count(), 0);
    await visit.locator('#clear').click();
    await visit.locator('.lead').waitFor();
    await isRuler(visit);
    // Emptied while the tape is on its way.
    await visit.fill('#ask', '32');
    await visit.waitForTimeout(80);
    await visit.keyboard.press('Escape');
    await visit.waitForTimeout(650);
    await isRuler(visit);
    for (const text of ['hello', '2+2']) { await visit.fill('#ask', text); await visit.waitForTimeout(80); await isRuler(visit); }
    assert.deepEqual(failures, []);
    await fresh.close();
  }
});

test('a bare number shows its conversions large, and a tap or Enter fills in the unit', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage();
  await visit.goto(site.url);
  await visit.locator('.lead').waitFor();
  const offers = visit.locator('.offers button');
  const all = async () => (await offers.allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));
  const place = () => visit.evaluate(() => [document.getElementById('scale'), document.getElementById('main')].map((el) => el.getBoundingClientRect().top));
  const before = await place(), four = ['32 °F = 0 °C', '32 kg = 70.55 lb', '32 in = 812.8 mm', '32 lb = 14.51 kg'];
  // Nothing stands between the box and the ruler, and no room is kept for it.
  assert.ok(await visit.evaluate(() => document.getElementById('scale').getBoundingClientRect().top - document.getElementById('box').getBoundingClientRect().bottom) <= 24);
  for (const [text, expected] of [['3', 4], ['32', 4], ['32 f', 2], ['32 ft', 0], ['2024-12-25', 0], ['2+2', 0], ['32 i', 1], ['', 0]]) {
    await visit.fill('#ask', text);
    await visit.waitForFunction((n) => document.querySelectorAll('.offers button').length === n, expected);
    assert.deepEqual(await place(), before, text);
    assert.equal(await visit.locator('header button').filter({ hasText: '=' }).count(), 0);
  }
  assert.equal(await visit.locator('.notice').count(), 0);
  const settled = (list) => visit.waitForFunction((x) => [...document.querySelectorAll('.offers button')].map((el) => el.innerText.replace(/\s+/g, ' ')).join() === x, list.join());
  await visit.fill('#ask', '32');
  await settled(four);
  assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 390);
  assert.ok(await offers.first().locator('b').evaluate((el) => parseFloat(getComputedStyle(el).fontSize)) >= 36);
  // Hexadecimal and Roman numerals wait behind a fold.
  assert.equal(await visit.getByText('XXXII').isVisible(), false);
  await visit.getByText('Other readings').click();
  await visit.getByText('XXXII').waitFor();
  await visit.getByText('Hexadecimal').waitFor();
  await offers.nth(2).click();
  assert.equal(await visit.inputValue('#ask'), '32 in');
  await visit.locator('.answers').getByText('812.8', { exact: true }).waitFor();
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
    await offers.filter({ hasText: '32 lb' }).click();
    assert.equal(await visit.inputValue('#ask'), '32 lb');
    await visit.locator('.answers').getByText('14.51', { exact: true }).waitFor();
    assert.equal(await offers.count(), 0);
  }
  // Three picks move pounds up for numbers of about this size. Only the unit, the size, a count and the day are remembered.
  const lbFirst = [four[3], four[0], four[1], four[2]];
  await visit.fill('#ask', '32');
  await settled(lbFirst);
  await visit.keyboard.press('Enter');
  assert.equal(await visit.inputValue('#ask'), '32 lb');
  const kept = await visit.evaluate(() => JSON.parse(localStorage.getItem('pocket-toolbox:picks')));
  assert.deepEqual(Object.fromEntries(Object.entries(kept).map(([key, [n]]) => [key, n])), { in: 1, 'in 3': 1, lb: 4, 'lb 3': 4 });
  await visit.reload();
  await visit.fill('#ask', '32');
  await settled(lbFirst);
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

test('the order waits until typing stops, and never changes under a finger', async () => {
  const fresh = await browser.newContext({ locale: 'en-US', viewport: { width: 390, height: 844 } });
  const visit = await fresh.newPage(), failures = [];
  visit.on('pageerror', (e) => failures.push(String(e)));
  // Counted by unit alone in V3.2.
  await visit.addInitScript(() => { if (!localStorage.getItem('pocket-toolbox:picks')) localStorage.setItem('pocket-toolbox:picked', '{"kg":1}'); });
  await visit.clock.install();
  await visit.goto(site.url);
  await visit.locator('.lead').waitFor();
  assert.equal(await visit.evaluate(() => localStorage.getItem('pocket-toolbox:picked')), null);
  await visit.clock.pauseAt(Date.now() + 3600e3);
  const offers = visit.locator('.offers button'), units = async () => (await offers.locator('span').allInnerTexts()).map((x) => x.split(' ').slice(1).join(' '));
  // With the clock stopped, the page can't be asked to wait for something itself.
  const until = async (what) => { for (let n = 0; n < 200; n++) { if (await what()) return; await new Promise((done) => setTimeout(done, 20)); } assert.fail(`${what}: ${await offers.allInnerTexts()}`); };
  const top = async () => (await offers.locator('span').allInnerTexts())[0] ?? '', shows = (number) => until(async () => (await top()).split(' ')[0] === number);
  await visit.locator('#ask').pressSequentially('1');
  await shows('1');
  const early = await units();
  // The amounts follow at once; the units stay where they are.
  for (const [key, number] of [['8', '18'], ['0', '180']]) {
    await visit.keyboard.type(key);
    await shows(number);
    await visit.clock.runFor(200);
    assert.deepEqual(await units(), early);
  }
  await visit.clock.runFor(90);
  assert.deepEqual(await units(), early);
  await visit.clock.runFor(20);
  await until(async () => await top() === '180 cm');
  assert.deepEqual((await units()).slice(0, 2), ['cm', 'lb']);

  // Held down while the time runs out: nothing moves, and the click picks what was there.
  await visit.fill('#ask', '1');
  await visit.clock.runFor(400);
  const now = await units();
  await visit.fill('#ask', '180');
  await shows('180');
  const box = await offers.nth(1).boundingBox();
  await visit.mouse.move(box.x + 30, box.y + 20);
  await visit.mouse.down();
  await visit.clock.runFor(2000);
  assert.deepEqual(await units(), now);
  await visit.mouse.up();
  assert.equal(await visit.inputValue('#ask'), `180 ${now[1]}`);
  // Let go beside the list, the order catches up.
  await visit.fill('#ask', '1');
  await visit.clock.runFor(400);
  await visit.fill('#ask', '180');
  await shows('180');
  await visit.mouse.down();
  await visit.clock.runFor(1000);
  await visit.mouse.move(box.x + 30, 20);
  await visit.mouse.up();
  await visit.clock.runFor(700);
  await until(async () => await top() === '180 cm');
  // Enter takes what is first on the screen, also before the order settles.
  await visit.fill('#ask', '1');
  await visit.clock.runFor(400);
  const [first] = await units();
  await visit.fill('#ask', '180');
  await shows('180');
  await visit.keyboard.press('Enter');
  assert.equal(await visit.inputValue('#ask'), `180 ${first}`);
  assert.deepEqual(failures, []);
  await fresh.close();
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

/* Money. Each test puts its own rates.json on the site and takes it back at the end. */
const withRates = (name, run) => test(name, async () => {
  const fresh = await browser.newContext({ timezoneId: 'UTC', locale: 'en-US', viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
  const visit = await fresh.newPage(), failures = [];
  visit.on('pageerror', (e) => failures.push(String(e)));
  const line = visit.locator('.rate'), offers = visit.locator('.offers button');
  const saved = () => visit.locator('#status[data-state="saved"]').waitFor();
  const headline = (text) => visit.locator('.answers').getByText(text, { exact: true }).first().waitFor();
  const kept = () => visit.evaluate(() => JSON.parse(localStorage.getItem('pocket-toolbox:rates')));
  const haveRates = () => visit.waitForFunction(() => localStorage.getItem('pocket-toolbox:rates'));
  try { await run({ fresh, visit, line, offers, saved, headline, kept, haveRates }); assert.deepEqual(failures, []); } finally { site.setRates(ratesOf(today())); await fresh.close(); }
});
const words = async (list) => (await list.allInnerTexts()).map((x) => x.replace(/\s+/g, ' '));

withRates('connected: money converts at once, with the day of its rate, and nothing typed is sent', async ({ visit, line, offers, saved, headline, haveRates }) => {
  const asked = [];
  visit.on('request', (q) => asked.push(q.url()));
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.fill('#ask', '100 usd to cny');
  await headline('668.30');
  assert.match(await line.innerText(), new RegExp(`^Rate from ${shortDay(today())}\\s+Reference rate\\. Your bank or card may differ\\.\\s+Refresh rates$`));
  assert.doesNotMatch(await visit.locator('body').innerText(), /\blive\b|real-?time/i);
  // Alone, it lists the usual currencies until one is picked.
  await visit.fill('#ask', '100 usd');
  await offers.nth(3).waitFor();
  assert.deepEqual(await words(offers), ['100 USD = 93.57 EUR', '100 USD = 78.24 GBP', '100 USD = 16,229 JPY', '100 USD = 668.30 CNY']);
  await offers.nth(2).click();
  assert.equal(await visit.inputValue('#ask'), '100 USD to JPY');
  await headline('16,229');
  await visit.fill('#ask', '250 usd');
  await headline('40,573');
  await visit.fill('#ask', '¥7.8/L to $/gal');
  await visit.waitForFunction(() => document.querySelectorAll('.offers button').length === 2);
  assert.deepEqual(await words(offers), ['7.8 CNY/L = 4.42 USD/gal', '7.8 JPY/L = 0.18 USD/gal']);
  await visit.keyboard.press('Enter');
  assert.equal(await visit.inputValue('#ask'), '7.8 CNY/L to USD/gal');
  await headline('4.42');
  for (const url of asked) assert.ok(url.startsWith(site.url) || url.startsWith('blob:'), url);
  assert.deepEqual([...new Set(asked.filter((url) => /rates/.test(url) && !url.endsWith('rates.js')))], [`${site.url}rates.json`]);
  await visit.fill('#ask', '$3.50/gal');
  await headline('$0.92');
  await visit.getByText('The currency stays the same.', { exact: false }).waitFor();
  assert.equal(await line.count(), 0);
});

withRates('offline: the kept rates answer, also after a reload', async ({ fresh, visit, line, saved, headline, haveRates }) => {
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await fresh.setOffline(true);
  await visit.reload();
  await visit.locator('#status[data-state="offline"]').waitFor();
  await visit.fill('#ask', '100 usd to cny');
  await headline('668.30');
  assert.match(await line.innerText(), new RegExp(`^You’re offline\\. Rate from ${shortDay(today())}\\s+Reference rate\\. Your bank or card may differ\\.$`));
  // The line follows the connection, and the answer stays where it is.
  const place = () => visit.locator('.answers .headline').boundingBox(), before = await place();
  await fresh.setOffline(false);
  await visit.waitForFunction(() => document.querySelector('.rate .day').textContent.startsWith('Rate from'));
  assert.deepEqual(await place(), before);
});

withRates('never connected to get rates: it says to connect once, and shows them when it did', async ({ fresh, visit, line, saved, headline }) => {
  site.setRates(null);
  await visit.goto(site.url);
  await saved();
  await fresh.setOffline(true);
  await visit.reload();
  for (const text of ['100 usd to cny', '$100', '¥7.8/L to $/gal']) {
    await visit.fill('#ask', text);
    await visit.waitForFunction(() => document.querySelector('.rate')?.innerText.trim() === 'Connect once to get exchange rates.');
    assert.equal(await visit.locator('.answers, .offers').count(), 0);
  }
  await visit.fill('#ask', '150 lb');
  await headline('68.04');
  await visit.goto(`${site.url}#currency`);
  await line.getByText('Connect once to get exchange rates.').waitFor();
  site.setRates(ratesOf(today()));
  await fresh.setOffline(false);
  await visit.waitForFunction(() => document.querySelector('.answer').textContent === '93.57');
});

withRates('rates older than three days say so', async ({ fresh, visit, line, saved, headline, haveRates }) => {
  site.setRates(ratesOf(today(6)));
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.fill('#ask', '100 usd to cny');
  await headline('668.30');
  assert.match(await line.innerText(), new RegExp(`^Rate from ${shortDay(today(6))}\\s+Rate may be out of date\\s`));
  await fresh.setOffline(true);
  await visit.waitForFunction(() => document.querySelector('.rate .day').textContent.startsWith('You’re offline.'));
  assert.match(await line.innerText(), new RegExp(`^You’re offline\\. Rate from ${shortDay(today(6))}\\s+Rate may be out of date\\s`));
});

withRates('a damaged rates.json and a failed refresh keep the old result and say so', async ({ visit, line, saved, headline, kept, haveRates }) => {
  site.setRates(ratesOf(today(1)));
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.fill('#ask', '100 usd to cny');
  await headline('668.30');
  const place = () => visit.locator('.answers .headline').boundingBox(), before = await place();
  for (const text of ['{"base":"USD","da', '{}', ratesOf(today(), { CNY: 0 }), null]) {
    site.setRates(text);
    await line.getByRole('button', { name: 'Refresh rates' }).click();
    await visit.getByText('Couldn’t get new exchange rates.').waitFor();
    await headline('668.30');
    assert.deepEqual([(await kept()).table.date, await place()], [today(1), before]);
    await visit.evaluate(() => document.getElementById('toast').replaceChildren());
  }
  site.setRates(ratesOf(today(), { CNY: 7 }));
  await line.getByRole('button', { name: 'Refresh rates' }).focus();
  await visit.keyboard.press('Enter');
  await headline('700.00');
  await visit.getByText('You have the newest exchange rates.').waitFor();
  assert.equal(await line.locator('.day').innerText(), `Rate from ${shortDay(today())}`);
  // The page was drawn again around the button, which keeps its place and the focus.
  assert.deepEqual(await place(), before);
  await visit.waitForFunction(() => document.activeElement?.className === 'refresh');
});

withRates('after an hour the old result shows first, then the new one, and nothing jumps', async ({ visit, headline, haveRates }) => {
  site.setRates(ratesOf(today(1)));
  await visit.clock.install();
  await visit.goto(site.url);
  await haveRates();
  let release;
  const held = new Promise((ok) => { release = ok; }), asked = [];
  await visit.route('**/rates.json', async (route) => { asked.push(1); await held; await route.continue(); });
  await visit.fill('#ask', '100 usd to cny');
  await headline('668.30');
  assert.equal(asked.length, 0);
  await visit.clock.fastForward(61 * 60e3);
  site.setRates(ratesOf(today(), { CNY: 7 }));
  await visit.fill('#ask', '200 usd to cny');
  await headline('1336.60');
  const place = () => visit.evaluate(() => [...document.querySelectorAll('.headline, .rate, .rate .refresh, #scale')].map((el) => el.getBoundingClientRect().top));
  const before = await place();
  await visit.waitForTimeout(100);
  assert.equal(asked.length, 1);
  release();
  await headline('1400.00');
  assert.deepEqual(await place(), before);
});

withRates('two days of new rates reach an installed copy without a new version', async ({ visit, saved, headline, kept, haveRates }) => {
  site.setRates(ratesOf(today(2)));
  await visit.goto(site.url);
  await saved();
  await haveRates();
  for (const [ago, cny, shown] of [[1, 6.8, '680.00'], [0, 6.9, '690.00']]) {
    site.setRates(ratesOf(today(ago), { CNY: cny }));
    await visit.reload();
    await visit.evaluate(async () => (await navigator.serviceWorker.ready).update());
    await visit.waitForFunction((day) => JSON.parse(localStorage.getItem('pocket-toolbox:rates')).table.date === day, today(ago));
    await visit.fill('#ask', '100 usd to cny');
    await headline(shown);
    await visit.waitForTimeout(500);
    assert.equal(await visit.getByText('A new version is ready.').count(), 0);
    assert.equal(await visit.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting)), false);
  }
  assert.equal((await kept()).table.date, today());
});

withRates('the currency page picks, swaps and pulls like any other converter', async ({ visit, line, saved, haveRates }) => {
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.locator('.units a[href="#currency"]').click();
  const answer = (text) => visit.waitForFunction((x) => document.querySelector('.answer')?.textContent === x, text);
  await answer('93.57');
  await pick(visit, 'f-to', 'JPY');
  await answer('16,229');
  assert.deepEqual(await visit.locator('#scale .unit').allTextContents(), ['USD', 'JPY']);
  await line.getByText(`Rate from ${shortDay(today())}`).waitFor();
  assert.equal(await visit.locator('.others li').count(), 29);
  await visit.getByRole('button', { name: 'Use result as input' }).click();
  await answer('100.00');
  assert.deepEqual([await unitOf(visit, 'f-unit'), await unitOf(visit, 'f-to'), await visit.inputValue('#f-value')], ['JPY', 'USD', '16229']);
  const box = await visit.locator('#scale').boundingBox();
  await visit.mouse.move(box.x + 250, box.y + 50);
  await visit.mouse.down();
  await visit.mouse.move(box.x + 150, box.y + 50, { steps: 5 });
  await visit.mouse.up();
  assert.ok(Number(await visit.inputValue('#f-value')) > 16229);
  assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 390);
  // The one picked last is where the box goes too.
  await visit.goBack();
  await visit.fill('#ask', '100 usd');
  await visit.locator('.answers').getByText('16,229', { exact: true }).waitFor();
});

withRates('the currency page: usual and recent ones first, the rest by name, and a list to search', async ({ visit, saved, haveRates }) => {
  await visit.goto(`${site.url}#currency`);
  await saved();
  await haveRates();
  await visit.locator('.apart .others li').first().waitFor();
  const labels = (list) => visit.locator(`${list} .label`).allTextContents();
  assert.deepEqual(await labels('main > .others'), ['British Pound', 'Japanese Yen', 'Chinese Yuan']);
  const rest = await labels('.apart .others');
  assert.equal(rest.length, 26);
  assert.deepEqual(rest, [...rest].sort((a, b) => a.localeCompare(b, 'en')));
  for (const [text, code] of [['泰铢', 'THB'], ['dong', 'VND'], ['zł', 'PLN'], ['swiss', 'CHF']]) {
    await visit.locator('#f-to').click();
    await visit.keyboard.type(text);
    await visit.keyboard.press('Enter');
    assert.equal(await unitOf(visit, 'f-to'), code, text);
  }
  assert.equal(await visit.locator('.answer').textContent(), '86.48');
  // Nothing moves while the page is open. Next time they are at the top.
  assert.equal((await labels('main > .others')).length, 4);
  await visit.reload();
  await visit.locator('.apart .others li').first().waitFor();
  await visit.locator('#f-unit').click();
  assert.deepEqual((await visit.locator('.picker-panel .mark').allTextContents()).slice(0, 9), ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CHF', 'PLN', 'VND', 'THB']);
  assert.deepEqual(await visit.evaluate(() => JSON.parse(localStorage.getItem('pocket-toolbox:currencies'))), ['CHF', 'PLN', 'VND', 'THB']);
});

withRates('a currency without a rate is named, on the home page and on its own, and a new table brings it', async ({ visit, saved, headline, haveRates, line }) => {
  site.setRates(ratesOf(today(1), { VND: undefined }));
  await visit.goto(site.url);
  await saved();
  await haveRates();
  for (const text of ['100 usd to vnd', '100 vnd to usd']) {
    await visit.fill('#ask', text);
    await visit.locator('.notice', { hasText: 'No exchange rate for VND.' }).waitFor();
    assert.equal(await visit.locator('.answers, .rate').count(), 0);
  }
  await visit.fill('#ask', '100 usd to xyz');
  await visit.locator('.notice', { hasText: 'No exchange rate for XYZ.' }).waitFor();
  await visit.goto(`${site.url}#currency`);
  await pick(visit, 'f-to', 'VND');
  await visit.locator('.error', { hasText: 'No exchange rate for VND.' }).waitFor();
  site.setRates(ratesOf(today()));
  await line.getByRole('button', { name: 'Refresh rates' }).click();
  await visit.waitForFunction(() => document.querySelector('.answer').textContent === '2,598,600');
  await visit.goBack();
  await visit.fill('#ask', '100 usd to thb');
  await headline('3404.50');
});

withRates('rates dated tomorrow say today, connected or not', async ({ fresh, visit, line, saved, headline, haveRates }) => {
  site.setRates(ratesOf(today(-1)));
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.fill('#ask', '100 usd to thb');
  await headline('3404.50');
  assert.equal(await line.locator('.day').innerText(), 'Rate from today');
  await fresh.setOffline(true);
  await visit.waitForFunction(() => document.querySelector('.rate .day').textContent === 'You’re offline. Rate from today');
});

withRates('an upgraded copy that goes offline keeps the rates it had', async ({ fresh, visit, saved, headline }) => {
  site.setRates(null);
  await visit.addInitScript((table) => localStorage.setItem('pocket-toolbox:rates', table), JSON.stringify({ table: { base: 'USD', date: today(1), rates: { USD: 1, EUR: 0.93573, GBP: 0.78237, JPY: 162.29, CNY: 6.683, TWD: 33.053, HKD: 7.8437, KRW: 1337.49, CAD: 1.4355, AUD: 1.537 } }, checked: 0 }));
  await visit.goto(site.url);
  await saved();
  await fresh.setOffline(true);
  await visit.reload();
  await visit.fill('#ask', '100 usd to cny');
  await headline('668.30');
  await visit.fill('#ask', '100 usd to thb');
  await visit.locator('.notice', { hasText: 'No exchange rate for THB.' }).waitFor();
});

withRates('numbers alone, misspelled units and an open “to”', async ({ visit, offers, saved, headline }) => {
  await visit.goto(site.url);
  await saved();
  await visit.fill('#ask', '100');
  await offers.nth(3).waitFor();
  assert.equal(await visit.locator('main').getByText(/Fuel economy|Data size/).count(), 0);
  assert.equal(await visit.getByRole('heading', { name: 'Tools' }).count(), 0);
  for (const [text, right, shown] of [['32 farenheit', '32 fahrenheit', '0'], ['5 killograms', '5 kilograms', '11.02']]) {
    await visit.fill('#ask', text);
    await headline(shown);
    assert.equal(await visit.locator('.corrected').innerText(), `Showing results for ${right}`);
    assert.ok((await visit.locator('.corrected').boundingBox()).y < (await visit.locator('.headline').first().boundingBox()).y);
  }
  await visit.fill('#ask', '7 tonns');
  await visit.locator('.or-mean').waitFor();
  assert.deepEqual(await words(offers), ['7 tonnes = 7.72 US t', '7 tons = 6.35 t']);
  assert.equal(await visit.locator('.answers, .corrected').count(), 0);
  await offers.first().click();
  await headline('7.72');
  await visit.fill('#ask', '10 ft to');
  await visit.waitForFunction(() => document.querySelectorAll('.offers button').length === 4);
  assert.deepEqual(await words(offers), ['10 ft = 3.05 m', '10 ft = 304.8 cm', '10 ft = 120 in', '10 ft = 3.33 yd']);
  await visit.keyboard.press('Enter');
  assert.equal(await visit.inputValue('#ask'), '10 ft to m');
  await headline('3.05');
  assert.equal(await visit.locator('.corrected').count(), 0);
});

withRates('money fits on small screens in every direction', async ({ visit, saved, haveRates }) => {
  await visit.setViewportSize({ width: 320, height: 700 });
  await visit.goto(site.url);
  await saved();
  await haveRates();
  for (const code of ['en', 'ar', 'de', 'ru', 'ta', 'am', 'zh'].filter((c) => c !== 'ta')) {
    await visit.evaluate((c) => localStorage.setItem('pocket-toolbox:lang', JSON.stringify(c)), code);
    for (const [path, text] of [['', '100 usd to cny'], ['', '100 usd'], ['', '¥7.8/L to $/gal'], ['', '100 usd to idr'], ['#currency', null]]) {
      await visit.goto('about:blank');
      await visit.goto(site.url + path);
      if (text) await visit.fill('#ask', text);
      await visit.locator('.rate .day').waitFor();
      assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 320, `${code} ${text}`);
    }
  }
});

/** What is wrong on the tape: numbers over each other, or over a long mark. */
const tapeTrouble = (on) => on.evaluate(() => {
  const svg = document.getElementById('scale'), high = svg.viewBox.baseVal.height, middle = svg.viewBox.baseVal.width / 2, trouble = [];
  const numbers = [...svg.querySelectorAll('text:not(.unit)')].map((el) => ({ text: el.textContent, box: el.getBBox() }));
  const longs = [...svg.querySelectorAll('path:not(.line)')].flatMap((path) => [...path.getAttribute('d').matchAll(/M(-?[\d.]+) (\d+)v(-?\d+)/g)]).filter((m) => Math.abs(m[3]) >= 28).map((m) => ({ x: Number(m[1]), top: m[2] === '0' }));
  if (numbers.length < 2) trouble.push(`only ${numbers.length} numbers`);
  for (const [i, { text, box }] of numbers.entries()) {
    for (const { text: other, box: b } of numbers.slice(i + 1)) if (Math.abs(b.y - box.y) < 13 && box.x < b.x + b.width && b.x < box.x + box.width) trouble.push(`${text} over ${other}`);
    for (const [, x, y, length] of [...svg.querySelectorAll('path:not(.line)')].flatMap((path) => [...path.getAttribute('d').matchAll(/M(-?[\d.]+) (\d+)v(-?\d+)/g)])) {
      // The letters themselves: 12 pixels up from the line they stand on.
      const base = Number([...svg.querySelectorAll('text')].find((el) => el.textContent === text && el.getBBox().x === box.x).getAttribute('y')), end = Number(y) + Number(length);
      if (Number(x) > box.x && Number(x) < box.x + box.width && (y === '0' ? box.y < high / 2 && end > base - 12 : box.y > high / 2 && end < base)) trouble.push(`a mark touches ${text}`);
    }
    for (const { x, top } of longs) if (top === (box.y < high / 2) && x > box.x && x < box.x + box.width) trouble.push(`a mark through ${text}`);
    if (middle > box.x && middle < box.x + box.width) trouble.push(`the red line over ${text}`);
  }
  return trouble;
});

withRates('large numbers: separators everywhere they are read, none where they are copied or typed', async ({ visit, saved, headline, haveRates, offers }) => {
  await visit.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await visit.goto(site.url);
  await saved();
  await haveRates();
  const clipboard = () => visit.evaluate(() => navigator.clipboard.readText());
  await visit.fill('#ask', '5000 usd to vnd');
  await headline('129,930,000');
  await visit.locator('.headline').click();
  assert.equal(await clipboard(), '129930000');
  // At 390 pixels the icon goes to the next line with the unit, not alone.
  await visit.fill('#ask', '100 usd to idr');
  await headline('1,843,400');
  const [unit, sign] = await Promise.all(['.unit', '.icon'].map((s) => visit.locator(`.headline ${s}`).boundingBox()));
  assert.ok(sign.y < unit.y + unit.height && sign.y + sign.height > unit.y);
  await visit.fill('#ask', '100 km to');
  await visit.waitForFunction(() => document.querySelectorAll('.offers button').length === 4);
  assert.deepEqual(await words(offers), ['100 km = 62.14 mi', '100 km = 100,000 m', '100 km = 328,083.99 ft', '100 km = 109,361.33 yd']);
  await visit.fill('#ask', '100 km to m');
  await headline('100,000');
  await visit.fill('#ask', '100 km');
  await headline('62.14');
  await visit.locator('.also').getByText('100,000', { exact: true }).waitFor();
  await visit.fill('#ask', '250000 * 4');
  await headline('1,000,000');
  // The converter, its exact value and the other units.
  await visit.goto(`${site.url}#length`);
  await visit.fill('#f-value', '1234567');
  await visit.waitForFunction(() => /^376,/.test(document.querySelector('.answer').textContent));
  await visit.locator('.answer').click();
  assert.match(await clipboard(), /^376\d{3}\.\d+$/);
  const exact = await visit.locator('.exact').innerText();
  await visit.locator('.exact').click();
  assert.deepEqual([exact.includes(','), await clipboard()], [true, exact.replace(',', '')]);
  assert.ok((await visit.locator('.others .value').allTextContents()).some((x) => /^\d{1,3}(,\d{3})+/.test(x)));
  // Emptying the box takes the results away.
  await visit.locator('#f-value').fill('');
  await visit.waitForFunction(() => !document.querySelector('.others li') && !document.querySelector('.answer').textContent);
  // Nothing is put into the box while someone types, and the cursor stays put.
  await visit.locator('#f-value').pressSequentially('129925000');
  await visit.keyboard.press('ArrowLeft');
  await visit.keyboard.press('ArrowLeft');
  await visit.keyboard.type('7');
  assert.deepEqual(await visit.locator('#f-value').evaluate((el) => [el.value, el.selectionStart]), ['1299250700', 8]);
  for (const text of ['129,925,000', '129\u202f925\u202f000']) {
    await visit.evaluate((x) => navigator.clipboard.writeText(x), text);
    await visit.locator('#f-value').fill('');
    await visit.locator('#f-value').press('ControlOrMeta+v');
    await visit.waitForFunction(() => document.querySelector('.answer').textContent === '39,601,140');
    assert.equal(await visit.inputValue('#f-value'), text);
  }
});

withRates('11M AUD is eleven million, on the home page and in the converter', async ({ visit, saved, headline, haveRates, offers }) => {
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.fill('#ask', '11M AUD');
  await visit.waitForFunction(() => document.querySelectorAll('.offers button').length > 3);
  assert.equal((await words(offers))[0], '11M AUD = 7,156,798.96 USD');
  await offers.first().click();
  assert.equal(await visit.inputValue('#ask'), '11M AUD to USD');
  await headline('7,156,798.96');
  await visit.fill('#ask', '5 million');
  await offers.nth(3).waitFor();
  assert.equal(await visit.locator('.notice').count(), 0);
  await visit.goto(`${site.url}#currency`);
  await visit.fill('#f-value', '2M');
  await visit.waitForFunction(() => document.querySelector('.answer').textContent === '1,871,460.00');
  assert.equal(await visit.inputValue('#f-value'), '2M');
});

test('10k to miles is a run, and 5m to kg says why it can’t be answered', async () => {
  const visit = await context.newPage();
  await visit.goto(site.url);
  await visit.fill('#ask', '10k to miles');
  await visit.locator('.headline').getByText('6.21', { exact: true }).waitFor();
  assert.deepEqual(await visit.locator('#scale .unit').allTextContents(), ['km', 'mi']);
  await visit.fill('#ask', '5m to kg');
  await visit.locator('.notice', { hasText: 'm and kg measure different things.' }).waitFor();
  assert.equal(await visit.locator('.answers').count(), 0);
  await visit.close();
});

test('1.500 km is fifteen hundred in German, with one and a half a tap away', async () => {
  const german = await browser.newContext({ locale: 'de-DE' }), visit = await german.newPage(), failures = [];
  visit.on('pageerror', (e) => failures.push(String(e)));
  await visit.goto(site.url);
  const headline = (text) => visit.locator('.headline').getByText(text, { exact: true }).waitFor();
  await visit.fill('#ask', '1.500 km');
  await headline('932.06');
  const other = visit.locator('.or-mean button');
  assert.deepEqual((await other.allInnerTexts()).map((x) => x.replace(/\s+/g, ' ')), ['1,500 km = 0.932 mi']);
  await other.click();
  assert.equal(await visit.inputValue('#ask'), '1,500 km');
  await headline('0.932');
  assert.equal(await visit.locator('.or-mean').count(), 0);
  // Under a bare number and under a list of currencies too.
  await visit.fill('#ask', '1.500');
  await visit.locator('.or-mean').getByText('= 1.5').waitFor();
  // What the converter shows, copied into the box, is the same amount: 1.875, not 1875.
  await visit.goto(`${site.url}#length`);
  await visit.fill('#f-value', '1 7/8');
  await pick(visit, 'f-unit', 'in');
  await pick(visit, 'f-to', 'mm');
  await visit.waitForFunction(() => document.querySelector('.answer').textContent === '47.63');
  const exact = await visit.locator('.exact').innerText();
  await pick(visit, 'f-unit', 'mm');
  await pick(visit, 'f-to', 'in');
  await visit.fill('#f-value', exact);
  await visit.waitForFunction(() => document.querySelector('.exact').textContent === '1.8750' || document.querySelector('.answer').textContent === '1.88');
  await visit.fill('#f-value', '1.500');
  await visit.waitForFunction(() => document.querySelector('.answer').textContent === '59.06');
  assert.deepEqual(failures, []);
  await german.close();
});

withRates('timestamps, codes and phone numbers get no separators', async ({ visit, saved }) => {
  await visit.goto(site.url);
  await saved();
  for (const text of ['1700000000', '2065551234', '555-123-4567', '0xDEADBEEF', '#123456', '12345678', 'MMXXVI', '48656c6c6f3132333435']) {
    await visit.fill('#ask', text);
    await visit.waitForTimeout(150);
    for (const el of await visit.locator('.readings summary').all()) await el.click();
    assert.doesNotMatch(await visit.locator('main').innerText(), /\d[,\u202f]\d{3}(?!\d)/, text);
  }
  await visit.goto(`${site.url}#base`);
  await visit.fill('#f-value', '0xDEADBEEF');
  await visit.locator('.outputs').getByText('3735928559').first().waitFor();
  await visit.goto(`${site.url}#timestamp`);
  await visit.fill('#f-value', '1700000000');
  await visit.waitForTimeout(150);
  assert.doesNotMatch(await visit.locator('.outputs').innerText(), /1,700|1\u202f700/);
});

withRates('languages with a decimal comma get narrow spaces', async ({ visit, saved, headline, haveRates }) => {
  await visit.addInitScript(() => localStorage.setItem('pocket-toolbox:lang', '"de"'));
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.fill('#ask', '5000 usd to vnd');
  await headline('129\u202f930\u202f000');
  await visit.fill('#ask', '100000 usd to eur');
  await headline('93\u202f573.00');
  // What is on screen can be pasted back.
  await visit.fill('#ask', '93\u202f573.00 eur to usd');
  await headline('100\u202f000.00');
});

withRates('large numbers fit on one line at 320 pixels', async ({ visit, saved, haveRates }) => {
  await visit.setViewportSize({ width: 320, height: 700 });
  await visit.goto(site.url);
  await saved();
  await haveRates();
  const spill = () => visit.evaluate(() => [...document.querySelectorAll('main .value, main .offers b, .answer, .exact')].filter((el) => {
    if (!/\d{3}[,\u202f]\d{3}/.test(el.textContent) || !el.getClientRects().length) return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect(), line = parseFloat(getComputedStyle(el).fontSize) * 1.9;
    return box.right > innerWidth - 10 || box.left < 10 || box.height > line;
  }).map((el) => el.textContent));
  for (const code of ['en', 'de', 'ar']) {
    await visit.evaluate((c) => localStorage.setItem('pocket-toolbox:lang', JSON.stringify(c)), code);
    await visit.goto('about:blank');
    await visit.goto(site.url);
    for (const text of ['5000 usd to vnd', '100 usd to idr', '5000 usd to', '129925000 m to', '129,925,000', '129925000 km to mm', '99999999 kg to g', '8888 * 88888888']) {
      await visit.fill('#ask', text);
      await visit.waitForTimeout(120);
      assert.deepEqual(await spill(), [], `${code} ${text}`);
      assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 320, `${code} ${text}`);
    }
    await visit.goto(`${site.url}#currency`);
    for (const value of ['5000', '99999999']) {
      await visit.fill('#f-value', value);
      await visit.waitForTimeout(120);
      assert.deepEqual(await spill(), [], `${code} page ${value}`);
      assert.equal(await visit.evaluate(() => document.documentElement.scrollWidth), 320);
    }
  }
});

withRates('numbers on the tape: short from a million, and never over each other or over a long mark', async ({ visit, saved, haveRates }) => {
  await visit.goto(site.url);
  await saved();
  await haveRates();
  await visit.fill('#ask', '5000 usd to vnd');
  await visit.locator('.answers').waitFor();
  const labels = await visit.locator('#scale text:not(.unit)').allTextContents();
  assert.ok(labels.includes('130M'), labels.join());
  assert.ok(labels.every((x) => !/\d{7}/.test(x)), labels.join());
  const amounts = [...Array.from({ length: 40 }, (_, i) => `${Math.round(1.7 ** i * 100) / 100} usd to vnd`), ...Array.from({ length: 30 }, (_, i) => `${Math.round(2.3 ** i)} vnd to usd`), ...Array.from({ length: 25 }, (_, i) => `${Math.round(3.1 ** i)} m to mm`), '100 usd to idr', '30 mpg', '3 mpg', '120 mpg', '0.02 usd to jpy', '1000000 m to ft', '1234567 kg', '950000 lb to kg', '-40 f'];
  for (const width of [320, 390, 1280]) {
    await visit.setViewportSize({ width, height: 800 });
    for (const text of amounts) {
      await visit.fill('#ask', text);
      await visit.waitForTimeout(25);
      assert.deepEqual(await tapeTrouble(visit), [], `${width} ${text}`);
    }
  }
  // While it is pulled, too.
  await visit.setViewportSize({ width: 390, height: 800 });
  await visit.fill('#ask', '5000 usd to vnd');
  await visit.waitForTimeout(100);
  const box = await visit.locator('#scale').boundingBox();
  await visit.mouse.move(box.x + 300, box.y + 60);
  await visit.mouse.down();
  for (let x = 300; x > 20; x -= 14) {
    await visit.mouse.move(box.x + x, box.y + 60);
    assert.deepEqual(await tapeTrouble(visit), [], `pulled to ${x}`);
  }
  await visit.mouse.up();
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
    // Without the exchange rates: the time they were kept may have any digits in it.
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, 'pocket-toolbox:rates': '' }));
    assert.match(stored, /hash/);
    assert.doesNotMatch(stored, /my secret|example\.com|150/);
  });
  assert.deepEqual(errors, []);
});
