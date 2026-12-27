// Finds status texts that wrap, get cut off or push the header too wide. Run: node scripts/check-header.js [width ...]
import { chromium } from 'playwright';
import { serve } from './serve.js';

/** Every problem in the header at one width, in each language and offline state: [{ code, state, text, problem, over }]. */
export async function checkHeader(browser, url, width) {
  const page = await (await browser.newContext({ locale: 'en-US', viewport: { width, height: 700 } })).newPage();
  await page.goto(url);
  await page.locator('#status[data-state="saved"]').waitFor();
  const found = await page.evaluate(async () => {
    const [{ languages, t, useLanguage }, { words }] = await Promise.all([import('./js/language.js'), import('./js/i18n.js')]);
    const status = document.getElementById('status'), bar = document.querySelector('.bar'), problems = [];
    const box = (el) => el.getBoundingClientRect(), overlap = (a, b) => box(a).left < box(b).right - 0.5 && box(b).left < box(a).right - 0.5;
    await document.fonts.ready;
    for (const code of Object.keys(languages)) {
      await useLanguage(code);
      document.getElementById('brand-name').textContent = t(words.brand);
      document.getElementById('lang').textContent = code.toUpperCase();
      for (const state of ['starting', 'saving', 'saved', 'offline', 'missing', 'unavailable']) {
        const text = t(state === 'saving' ? words.saving(85, 85) : words[state]);
        status.textContent = text;
        status.dataset.state = state === 'starting' ? 'saving' : state;
        const range = document.createRange();
        range.selectNodeContents(status);
        const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, inside = range.getBoundingClientRect(), edge = box(status);
        const report = (problem, over = 0) => problems.push({ code, state, text, problem, over });
        if (lines > 1) {
          const room = edge.width;
          status.style.cssText = 'position: absolute; white-space: nowrap';
          report('wraps', Math.ceil(box(status).width - room));
          status.style.cssText = '';
        }
        if (inside.left < edge.left - 0.5 || inside.right > edge.right + 0.5 || inside.height > edge.height + 0.5) report('is cut off');
        if (document.documentElement.scrollWidth > innerWidth || box(bar.lastElementChild).right > box(bar).right + 0.5 || box(bar.lastElementChild).left < box(bar).left - 0.5) report('is too wide');
        if (overlap(bar.children[0], status) || overlap(status, bar.children[2])) report('overlaps');
      }
    }
    return problems;
  });
  await page.context().close();
  return found;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const site = await serve(0), browser = await chromium.launch();
  for (const width of process.argv.slice(2).map(Number).concat(process.argv.length > 2 ? [] : [320, 390])) {
    const problems = await checkHeader(browser, site.url, width);
    console.log(`${width}px: ${problems.length ? '' : 'no problems'}`);
    for (const p of problems) console.log(`  ${p.code} ${p.state} ${p.problem}${p.over ? ` (${p.over}px too long)` : ''}: ${p.text}`);
  }
  await browser.close();
  site.server.close();
}
