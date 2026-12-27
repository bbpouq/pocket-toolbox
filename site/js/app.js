import { tools, getTool, startInputs, runTool } from './tools/index.js';
import { suggest, searchTools } from './smart.js';
import { runSafely } from './runner.js';
import { words, categories } from './i18n.js';
import { languages, currentLanguage, pickLanguage, useLanguage, t } from './language.js';
import { load, save } from './store.js';
import { createOffline } from './offline.js';
import { guides, detectDevice, watchInstall } from './install.js';

const $ = (id) => document.getElementById(id);
const main = $('main'), ask = $('ask');

await useLanguage(load('lang', null) ?? pickLanguage());

/** What is in each tool's fields. Kept while the page is open, never stored. */
const memory = new Map();
const inputsOf = (id) => { if (!memory.has(id)) memory.set(id, startInputs(id)); return memory.get(id); };

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.filter((c) => c !== null && c !== undefined));
  return el;
}

/* Messages */
let toastTimer;
function toast(message, action) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(message, ...(action ? [action] : []));
  if (!action) toastTimer = setTimeout(() => $('toast').replaceChildren(), 1600);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(t(words.copied)); } catch { toast(t(words.cantCopy)); }
}

/* Index and smart box */
const toolLinks = (list) => h('ul', { class: 'links' }, ...list.map((tool) => h('li', {}, h('a', { href: `#${tool.id}` }, t(tool.name)))));

function showIndex() {
  const pick = (key) => load(key, []).map(getTool).filter(Boolean);
  const favorites = pick('favorites');
  const recent = pick('recent').filter((tool) => !favorites.includes(tool));
  const mine = (title, list) => list.length > 0 && h('section', { class: 'mine' }, h('h2', {}, t(title)), toolLinks(list));
  main.replaceChildren(...[
    !install.installed && h('p', { class: 'invite' }, h('a', { href: '#install' }, t(words.install))),
    mine(words.favorites, favorites), mine(words.recent, recent),
    h('div', { class: 'index' }, ...Object.entries(categories).map(([id, name]) => h('section', {}, h('h2', {}, t(name)), toolLinks(tools.filter((tool) => tool.category === id))))),
  ].filter(Boolean));
}

let turn = 0;
async function showAnswers(text) {
  const mine = ++turn;
  const found = searchTools(text, (tool) => t(tool.name));
  const suggestions = suggest(text);
  const answers = (await Promise.all(suggestions.slice(0, 7).map(async (s) => {
    try { return { ...s, output: (await runTool(s.tool, s.inputs))[0] }; } catch { return null; }
  }))).filter((s) => s?.output);
  if (mine !== turn) return;

  const list = h('ul', { class: 'answers' }, ...answers.map(({ tool, inputs, output }) => {
    const isUnit = getTool(tool).category === 'units';
    const value = output.kind === 'svg' ? t(words.makeQr) : t(output.value).slice(0, 200);
    return h('li', {}, h('a', { href: `#${tool}`, onclick: () => { memory.set(tool, { ...startInputs(tool), ...inputs }); ask.value = ''; } },
      h('span', { class: 'what' }, t(getTool(tool).name)),
      h('span', { class: 'value' }, value, isUnit ? h('span', { class: 'unit' }, ` ${t(output.label)}`) : null)));
  }));
  const matches = found.length > 0 && h('section', { class: 'found' }, h('h2', {}, t(words.found)), toolLinks(found.slice(0, 8)));
  const named = found.length > 0 && suggestions[0]?.generic;
  const parts = [answers.length > 0 && list, matches].filter(Boolean);
  if (named) parts.reverse();
  main.replaceChildren(...(parts.length ? parts : [h('p', { class: 'idle' }, t(words.nothing))]));
}

/* One tool */
function control(tool, field, inputs, changed) {
  const id = `f-${field.id}`;
  const set = (value) => { inputs[field.id] = value; changed(); };
  const label = h('label', { htmlFor: id }, t(field.label));
  const hint = field.hint ? h('p', { class: 'hint', dir: 'auto' }, t(field.hint)) : null;
  if (field.type === 'check') {
    return h('label', { class: 'tick' }, h('input', { type: 'checkbox', id, checked: inputs[field.id], onchange: (e) => set(e.target.checked) }), t(field.label));
  }
  if (field.type === 'segment') {
    return h('div', { class: 'field', role: 'radiogroup', 'aria-labelledby': `${id}-l` }, h('span', { class: 'legend', id: `${id}-l` }, t(field.label)),
      h('div', { class: 'segments' }, ...field.options.map((o) => h('label', {}, h('input', { type: 'radio', name: id, value: o.v, checked: inputs[field.id] === o.v, onchange: () => set(o.v) }), h('span', {}, t(o.label))))));
  }
  if (field.type === 'select') {
    const select = h('select', { id, onchange: (e) => set(e.target.value) }, ...field.options.map((o) => h('option', { value: o.v }, t(o.label))));
    select.value = inputs[field.id];
    return h('div', { class: 'field' }, label, select);
  }
  const common = { id, dir: 'auto', value: inputs[field.id], class: field.mono ? 'mono' : '', placeholder: field.placeholder ?? '', spellcheck: false, autocapitalize: 'off', autocomplete: 'off', oninput: (e) => set(e.target.value) };
  const box = field.type === 'area' ? h('textarea', common) : h('input', { ...common, type: ['date', 'datetime-local'].includes(field.type) ? field.type : 'text' });
  // Some phones' number pads have no minus sign, slash or space, so only plain amounts ask for one.
  if (field.type === 'number' && ['count', 'length'].includes(field.id)) box.inputMode = 'numeric';
  return h('div', { class: 'field' }, label, box, hint);
}

async function savePng(svg) {
  const image = new Image();
  image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await image.decode();
  const size = Number(svg.match(/viewBox="0 0 (\d+)/)[1]);
  const side = size * Math.max(8, Math.ceil(1024 / size));
  const canvas = h('canvas', { width: side, height: side });
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(image, 0, 0, side, side);
  URL.revokeObjectURL(image.src);
  const link = h('a', { href: canvas.toDataURL('image/png'), download: 'qr-code.png' });
  link.click();
}

const marked = ({ value, spans }) => {
  const parts = [];
  let at = 0;
  for (const [from, to] of spans) { parts.push(value.slice(at, from), h('mark', {}, value.slice(from, to))); at = to; }
  return [...parts, value.slice(at)];
};
const diffRow = ([sign, line]) => (sign === ' ' ? `  ${line}\n` : h('span', { class: sign === '+' ? 'add' : 'cut' }, `${sign} ${line}`));

function renderOutput(output, i) {
  const label = t(output.label), value = t(output.value);
  const block = (cls, body, ...buttons) => h('div', { class: `block ${cls}` }, h('header', {}, h('span', {}, label), h('div', { class: 'actions' }, ...buttons)), body);
  const button = (text, onclick) => h('button', { type: 'button', class: 'plain', onclick }, t(text));
  const copyButton = button(words.copy, () => copy(value));
  switch (output.kind) {
    case 'svg': {
      const svg = document.importNode(new DOMParser().parseFromString(value, 'image/svg+xml').documentElement, true);
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', label);
      return block('qr', svg, button(words.png, () => savePng(value)), button(words.svg, () => copy(value)));
    }
    case 'swatch': { const swatch = h('div', { class: 'swatch' }); swatch.style.background = value; return h('div', { class: 'block' }, swatch); }
    case 'matches': return block('', h('pre', { dir: 'auto' }, ...marked(output)));
    case 'diff': return block('', h('pre', { dir: 'auto' }, ...output.rows.map(diffRow)), copyButton);
    case 'block': return block('', h('pre', { dir: 'auto' }, value), copyButton);
    default: {
      const long = value.length > 26;
      return h('button', { type: 'button', class: `row${i === 0 && !long ? ' lead' : ''}${long ? ' long' : ''}`, title: t(words.copy), onclick: () => copy(value) },
        h('span', { class: 'label' }, label), h('span', { class: `value${output.mono ? ' mono' : ''}`, dir: 'auto' }, value));
    }
  }
}

function showTool(tool) {
  const inputs = inputsOf(tool.id);
  save('recent', [tool.id, ...load('recent', []).filter((id) => id !== tool.id)].slice(0, 6));

  const outputs = h('div', { class: 'outputs' });
  const message = h('p', { role: 'status', dir: 'auto' });
  let latest = [], run = 0;
  const update = async () => {
    const mine = ++run;
    let error;
    try { latest = await runSafely(tool.id, { ...inputs }); } catch (e) {
      latest = [];
      error = e.text ?? words.broken;
      if (!e.text) console.error(e);
    }
    if (mine !== run) return;
    outputs.replaceChildren(...latest.map(renderOutput));
    message.className = error ? 'error' : 'idle';
    message.textContent = error ? t(error) : latest.length ? '' : t(words.idle);
    if (flip) flip.disabled = !latest.length;
  };

  const flip = tool.fields[0].id === 'mode' ? h('button', { type: 'button', class: 'plain', onclick: () => {
    Object.assign(inputs, { text: latest[0].value, mode: inputs.mode === 'encode' ? 'decode' : 'encode' });
    showTool(tool);
  } }, t(words.flip)) : null;
  const again = tool.random ? h('button', { type: 'button', class: 'plain', onclick: update }, t(words.again)) : null;

  const isFavorite = () => load('favorites', []).includes(tool.id);
  const star = h('button', { type: 'button', class: 'plain', onclick: () => {
    const others = load('favorites', []).filter((id) => id !== tool.id);
    save('favorites', isFavorite() ? others : [...others, tool.id]);
    drawStar();
  } });
  const drawStar = () => { star.textContent = t(isFavorite() ? words.favorited : words.favorite); star.setAttribute('aria-pressed', isFavorite()); };
  drawStar();

  main.replaceChildren(
    h('div', { class: 'title' }, h('h1', {}, t(tool.name)), star, h('button', { type: 'button', class: 'plain', onclick: () => { location.hash = ''; } }, t(words.all))),
    h('div', { class: 'bench' },
      h('form', { class: 'inputs', onsubmit: (e) => e.preventDefault() }, ...tool.fields.map((f) => control(tool, f, inputs, update)), flip || again ? h('div', { class: 'actions' }, flip, again) : null),
      h('div', {}, message, outputs, tool.note ? h('p', { class: 'note', dir: 'auto' }, t(tool.note)) : null)),
  );
  update();
}

/* Install guide */
const install = watchInstall(() => { drawOffline(); if (location.hash === '#install' || !location.hash) show(); });
let device = detectDevice();

/** Device picker and steps, for the guide page and the offline panel. redraw runs after another device is picked. */
function guideParts(group, redraw) {
  const guide = guides[device];
  return [
    install.offer && h('button', { type: 'button', class: 'go', onclick: install.offer }, t(words.installNow)),
    h('div', { class: 'field', role: 'radiogroup', 'aria-label': t(words.device) }, h('div', { class: 'segments' }, ...Object.entries(guides).map(([id, g]) => h('label', {},
      h('input', { type: 'radio', name: group, value: id, checked: id === device, onchange: () => { device = id; redraw(); document.querySelector(`input[name="${group}"]:checked`).focus(); } }), h('span', {}, t(g.name)))))),
    h('ol', { class: 'steps' }, ...guide.steps.map((step) => h('li', {}, h('span', { dir: 'auto' }, t(step))))),
    ...guide.notes.map((note) => h('p', { class: 'note', dir: 'auto' }, t(note))),
  ].filter(Boolean);
}

function showGuide() {
  main.replaceChildren(
    h('div', { class: 'title' }, h('h1', {}, t(words.install)), h('button', { type: 'button', class: 'plain', onclick: () => { location.hash = ''; } }, t(words.all))),
    h('div', { class: 'guide' }, h('p', {}, t(install.installed ? words.installed : words.installWhy)), ...guideParts('device', showGuide)),
  );
}

/* Page */
function show() {
  turn++;
  const tool = getTool(location.hash.slice(1)), guide = location.hash === '#install', typing = ask.value.trim();
  const title = typing ? null : guide ? words.install : tool?.name;
  document.body.classList.toggle('in-tool', Boolean(title));
  document.title = title ? `${t(title)} | ${t(words.brand)}` : t(words.brand);
  if (typing) showAnswers(ask.value);
  else if (guide) showGuide();
  else if (tool) showTool(tool);
  else showIndex();
}

function drawWords() {
  $('brand').textContent = t(words.brand);
  $('ask-label').textContent = t(words.ask);
  ask.placeholder = ['en', 'zh', 'zh-tw'].includes(currentLanguage()) ? t(words.placeholder) : '150 lb, 72 F, Base64…';
  $('lang').value = currentLanguage();
  $('lang').setAttribute('aria-label', t(words.language));
  $('lang-code').textContent = currentLanguage().toUpperCase();
  drawOffline();
}

function drawRuler() {
  const inch = 72, tick = (x, height, color = 'var(--print)') => `<path d="M${x} 44v-${height}" stroke="${color}" stroke-width="2"/>`;
  let marks = '';
  for (let i = 0; i * inch < innerWidth + inch; i++) {
    const foot = i > 0 && i % 12 === 0;
    for (let e = 0; e < 8; e++) marks += tick(i * inch + e * inch / 8 + 1, e === 0 ? 40 : e === 4 ? 22 : e % 2 ? 9 : 14, e === 0 && foot ? 'var(--red)' : undefined);
    if (i > 0) marks += `<text x="${i * inch - 6}" y="18" text-anchor="end"${foot ? ' class="foot"' : ''}>${foot ? `${i / 12}F` : i}</text>`;
  }
  $('ruler').innerHTML = marks;
}

/* Offline status */
const offline = createOffline({
  onChange: () => drawOffline(),
  onUpdate: (accept) => toast(t(words.update), h('button', { type: 'button', onclick: accept }, t(words.reload))),
});

function drawOffline() {
  const { state, online, saved, total, bytes } = offline.status;
  const connected = state === 'saved' && !online ? 'offline' : state;
  const button = $('status');
  button.textContent = t(state === 'saving' ? (total ? words.saving(saved, total) : words.starting) : words[connected]);
  button.dataset.state = connected;

  const detail = {
    saving: words.savingLong, unavailable: words.cantSave,
    missing: saved ? words.savedSome(saved, total) : words.savedNone,
    saved: words.savedAll(tools.length, total, Math.round(bytes / 1024)),
  }[state];
  const action = { saved: [words.checkAgain, offline.check], missing: [words.saveAgain, offline.repair] }[state];
  const panelButton = (text, onclick) => h('button', { type: 'button', class: 'plain', onclick }, t(text));
  const hadFocus = $('panel').contains(document.activeElement);
  const guideOpen = $('panel').querySelector('details')?.open ?? false;
  $('panel').replaceChildren(...[
    h('h2', { id: 'panel-title' }, t(words.panel)),
    connected === 'offline' && h('p', { class: 'strong' }, t(words.nowOffline)),
    h('p', { role: 'status', dir: 'auto' }, t(detail)),
    state === 'saving' && total > 0 && h('progress', { max: total, value: saved, 'aria-labelledby': 'panel-title' }),
    state === 'saved' && h('p', { class: 'hint', dir: 'auto' }, t(words.keep)),
    h('div', { class: 'actions' }, ...(action ? [panelButton(...action)] : []), panelButton(words.close, () => $('panel').close())),
    !install.installed && h('details', { open: guideOpen }, h('summary', {}, t(words.install)), h('div', { class: 'guide' }, ...guideParts('panel-device', drawOffline))),
  ].filter(Boolean));
  if (hadFocus) $('panel').querySelector('button').focus();
}
$('status').addEventListener('click', () => { $('panel').showModal(); offline.check(); });
$('panel').addEventListener('click', (e) => { if (e.target === $('panel')) $('panel').close(); });

ask.addEventListener('input', show);
ask.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) main.querySelector('.answers a, .links a')?.click();
  if (e.key === 'Escape') { ask.value = ''; show(); }
});
addEventListener('keydown', (e) => {
  if (e.key === '/' && !e.target.closest('input, textarea, select')) { e.preventDefault(); ask.focus(); ask.select(); }
});
main.addEventListener('click', (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (!link) return;
  ask.value = '';
  if (link.hash === location.hash) show();
  scrollTo(0, 0);
});
$('brand').addEventListener('click', (e) => { e.preventDefault(); ask.value = ''; if (location.hash) location.hash = ''; else show(); });
$('lang').append(...Object.entries(languages).map(([code, name]) => h('option', { value: code }, name)));
$('lang').addEventListener('change', async (e) => { await useLanguage(e.target.value); save('lang', currentLanguage()); drawWords(); show(); });
addEventListener('hashchange', show);
addEventListener('resize', drawRuler);

drawWords();
drawRuler();
show();
offline.start();
