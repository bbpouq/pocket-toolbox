import { tools, getTool, startInputs, runTool } from './tools/index.js';
import { ask as answer } from './ask/index.js';
import { guessesFor, guessOrder, typed } from './ask/guesses.js';
import { fromCounts, pick, rank, timesPicked } from './ask/rank.js';
import { grouped, parseNumber } from './tools/kit.js';
import { runSafely } from './runner.js';
import { words, categories } from './i18n.js';
import { currentLanguage, languageTag, dayName, pickLanguage, useLanguage, t } from './language.js';
import { forget, load, save } from './store.js';
import { createOffline } from './offline.js';
import { createPicker } from './picker.js';
import { createRates, dayOf, isAhead, isOld } from './rates.js';
import { arrange, findableAs, setRates } from './tools/currency.js';
import { guides, detectDevice, watchInstall } from './install.js';
import { $, h, icon, iconButton, toast, copy, largeNumber } from './dom.js';
import { createTape } from './tape.js';
import { pixelsPerInch } from './ruler.js';
import { glyph, leading } from './glyphs.js';
import { showConverter, tapeFor } from './converter.js';
import { setMarks } from './tools/units.js';
import { createLanguageMenu } from './languages-menu.js';

const main = $('main'), ask = $('ask'), stage = $('stage');
await useLanguage(load('lang', null) ?? pickLanguage());

setMarks(load('marks', 16));
// V3.2.1 and V3.2.2 kept a size for the ruler here.
forget('inch');

/** What is in each tool's fields. Kept while the page is open, never stored. */
const memory = new Map();
const inputsOf = (id) => { if (!memory.has(id)) memory.set(id, startInputs(id)); return memory.get(id); };

/** Whatever is on screen decides what pulling the tape does. */
let pulled = () => {};
const tape = createTape($('scale'), (value) => pulled(value));
/** A plain ruler from 0, in inches and centimeters. It is there while the box is empty, and for text that isn't an amount. */
const restingTape = { value: 0, resting: true, inch: pixelsPerInch, symbols: ['in', 'cm'], scale: getTool('length').scale({ unit: 'in', to: 'cm' }) };

/* Exchange rates */
const rates = createRates({ load, save, onChange: () => { setRates(rates.table); showRates(); } });
setRates(rates.table);
/** Draws whatever turns on a rate again, once nobody is pressing on it. Set by the page on screen; null when there is nothing. */
let redrawMoney = null, waitingToDraw = null;
function showRates() {
  clearTimeout(waitingToDraw);
  if (!redrawMoney) return;
  if (pressing) { waitingToDraw = setTimeout(showRates, PAUSE); return; }
  redrawMoney();
}
async function refreshRates() {
  const looking = rates.refresh();
  showRates();
  const worked = await looking;
  toast(t(worked ? words.newestRates : words.noNewRates));
}
/** What stands under an exchanged amount: the day of its rate, what to make of it, and a way to look for a newer one. */
function drawRateLine(line, codes) {
  const { table, busy, failed } = rates, day = table && dayOf(table, codes), online = navigator.onLine;
  // Where the bank is, tomorrow may have begun. Nobody should read a date that hasn't come yet.
  const from = !table ? null : isAhead(day) ? (online ? words.rateToday : words.offlineRateToday) : (online ? words.rateFrom : words.offlineRate)(dayName(day));
  const hadFocus = line.contains(document.activeElement);
  const button = h('button', { type: 'button', class: 'refresh', 'aria-disabled': String(busy), onclick: () => { if (!rates.busy) refreshRates(); } }, icon('again'), t(words.refreshRates));
  line.replaceChildren(...(table ? [
    h('p', { class: 'day', dir: 'auto' }, t(from)),
    isOld(day) && h('p', { class: 'old', dir: 'auto' }, t(words.oldRate)),
    h('p', { dir: 'auto' }, t(words.reference)), online && button,
  ] : [
    h('p', { class: 'notice', role: 'status', dir: 'auto' }, t(!online ? words.connectOnce : failed && !busy ? words.noNewRates : words.gettingRates)), online && button,
  ]).filter(Boolean));
  if (hadFocus) button.focus();
  return line;
}

/* Home */
/** Told once the app is first saved, until it is closed. While offline, a line saying all is well. */
function offlineTip() {
  const { state, online } = offline.status;
  if (state !== 'saved') return null;
  if (!online) return h('p', { class: 'tip', role: 'status', dir: 'auto' }, t(words.nowOffline));
  if (load('tipped', false)) return null;
  return h('div', { class: 'tip', role: 'status' }, h('div', {}, h('p', { dir: 'auto' }, t(words.tryOffline)), needsScreen() && h('a', { href: '#install', dir: 'auto' }, t(words.safari))),
    iconButton('close', words.close, () => { save('tipped', true); showHome(); main.querySelector('.lead a').focus({ preventScroll: true }); }));
}
/** Safari clears a site's storage after a week without a visit, unless it is on the home screen or in the Dock. */
const needsScreen = () => !install.installed && ['ios', 'mac'].includes(detectDevice()) && /Safari/.test(navigator.userAgent) && !/Chrom|CriOS|FxiOS|EdgiOS|Edg|Firefox/.test(navigator.userAgent);

const toolLinks = (list, cls = 'links') => h('ul', { class: cls }, list.map((tool) => h('li', {}, h('a', { href: `#${tool.id}` }, glyph(tool.id), h('span', {}, t(tool.name))))));

const leadCards = () => h('ul', { class: 'lead' }, leading.map(([id, pair]) => h('li', {}, h('a', { href: `#${id}` }, glyph(id, pair), h('span', {}, t(getTool(id).name))))));
/** The other units, the most wanted first, and money. */
const nextUnits = ['volume', 'speed', 'currency', 'fuel', 'pressure', 'torque', 'flow', 'density', 'energy', 'power', 'data', 'angle', 'cooking'];

function showHome() {
  guess();
  readingsOpen = false;
  const pick = (key) => load(key, []).map(getTool).filter(Boolean);
  const favorites = pick('favorites'), recent = pick('recent').filter((tool) => !favorites.includes(tool));
  const section = (title, cls, ...content) => h('section', { class: cls }, h('h2', {}, t(title)), content);
  const inCategory = (id) => tools.filter((tool) => tool.category === id);
  const others = Object.entries(categories).filter(([id]) => id !== 'units');
  tape.show(restingTape);
  main.replaceChildren(...[
    offlineTip(),
    h('section', { class: 'units' }, h('h2', { class: 'unseen' }, t(categories.units)), leadCards(), toolLinks(nextUnits.map(getTool))),
    favorites.length > 0 && section(words.favorites, 'mine part', toolLinks(favorites)),
    recent.length > 0 && section(words.recent, 'mine part', toolLinks(recent.slice(0, 4))),
    h('div', { class: 'groups' }, others.map(([id, name]) => section(name, 'part', toolLinks(inCategory(id))))),
    !install.installed && h('p', { class: 'foot' }, h('a', { href: '#install' }, icon('download'), t(words.install))),
  ].filter(Boolean));
}

/* What a number without a clear unit could mean. */
let picks = load('picks', null) ?? fromCounts(load('picked', {}));
forget('picked');
/** For a unit just begun, as in 32 m, the order is settled when the app opens. */
const order = guessOrder(timesPicked(picks)), usual = guessOrder({});
/** For a bare number the order goes by the number, but nothing moves while someone is typing or pressing: these units stay where they are until then. */
let held = null, settling = null, pressing = false;
const PAUSE = 300;
const ranked = (_, value) => {
  const best = rank(usual, value, picks);
  return held ? [...held.map((unit) => best.find((x) => x.unit === unit)), ...best.filter((x) => !held.includes(x.unit))] : best;
};
function settleOrder() {
  // Pressing a button, or on one with the Tab key.
  if (pressing || main.querySelector('.offers :focus-visible')) { settling = setTimeout(settleOrder, PAUSE); return; }
  const shown = held.join();
  held = null;
  const next = guessesFor(ask.value, order, ranked).guesses.map((g) => g.unit);
  if (next.join() === shown) held = next; else showAnswers(ask.value);
}
main.addEventListener('pointerdown', (e) => { pressing = Boolean(e.target.closest('.offers')); });
// The click comes right after, and picks what was under the finger.
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => setTimeout(() => { pressing = false; }));

let guessed = { lead: false, guesses: [] };
/** The text of the last guess picked. 32 m could still become 32 mi when typed, but not once it was picked. */
let settled = '';
function guess() {
  clearTimeout(settling);
  guessed = $('box').hidden || ask.value === settled ? { lead: false, guesses: [] } : guessesFor(ask.value, order, ranked);
  const waiting = guessed.scored && held;
  held = guessed.scored && guessed.guesses.length ? guessed.guesses.map((g) => g.unit) : null;
  if (waiting && held) settling = setTimeout(settleOrder, PAUSE);
}
function pickGuess({ unit, text, inputs }, byKeyboard) {
  picks = pick(picks, unit, parseNumber(inputs.value), Date.now());
  save('picks', picks);
  ask.value = settled = text;
  fitAsk();
  show();
  // The button is gone now. On a phone the keyboard stays away, so that the answer can be seen.
  if (byKeyboard || !touch.matches) ask.focus();
}
/** The currencies picked lately, the last one first. Only their codes are kept, never an amount or anything typed. */
function noteCurrencies(...codes) {
  save('currencies', [...new Set([...codes, ...load('currencies', [])])].slice(0, 5));
}
/** Settles which currency or unit was meant. */
function pickChoice({ text, to, tool, inputs }, byKeyboard) {
  if (to) save('currency', to);
  if (tool === 'currency') noteCurrencies(inputs.to, inputs.unit);
  ask.value = settled = text;
  fitAsk();
  show();
  if (byKeyboard || !touch.matches) ask.focus();
}
const touch = matchMedia('(pointer: coarse)');

const guessList = (list, name, onPick = pickGuess) => h('ul', { class: 'offers', ...name }, list.map((g) => h('li', {}, h('button', { type: 'button', dir: 'ltr', onclick: (e) => onPick(g, e.detail === 0) }, h('span', {}, g.name ?? g.text), ' ', largeNumber(g.shown, { class: '' }, 'b')))));

let turn = 0;
/** Whether what a tool gives is an amount. Timestamps, codes and digits in other bases are not, and stay as they are. No tool: a sum or a price. */
const givesAmounts = (id) => !id || Boolean(getTool(id).units) || ['percent', 'datediff'].includes(id);
/** One number or text that copies itself when tapped, without the separators it is shown with. */
const copyable = (row, cls = '', amount = false) => {
  const text = t(row.shown);
  return h('button', { type: 'button', class: `copyable ${cls}`, title: t(words.copy), onclick: () => copy(text) },
    amount ? largeNumber(text, { dir: 'auto' }) : h('span', { class: 'value', dir: 'auto' }, text.slice(0, 300)), row.label ? h('span', { class: 'tail' }, h('span', { class: 'unit' }, t(row.label)), icon('copy')) : icon('copy'));
};
/** Opens a tool with its fields already filled in. */
const openTool = (id, inputs) => ({ href: `#${id}`, onclick: () => memory.set(id, { ...startInputs(id), ...inputs }) });

/** under goes straight below the main result, ahead of its other forms. */
function renderAnswer(a, i, under = null) {
  const [lead, ...others] = a.rows, codes = !a.tool || !getTool(a.tool).units, amount = givesAmounts(a.tool);
  const headline = lead.kind === 'svg' ? h('span', { class: 'value' }, t(words.makeQr)) : copyable(lead, 'headline', amount);
  // With a list in between, the tool's name would look like it belongs to the list, so it moves up beside the result.
  const what = a.tool ? h('a', { class: 'what', ...openTool(a.tool, a.inputs) }, [...(a.detail ?? []), t(getTool(a.tool).name)].join(', ')) : null;
  return h('li', { class: `answer-item${codes && t(lead.shown).length > 24 ? ' long' : ''}` },
    a.together ? h('div', { class: 'together' }, a.rows.map((row) => copyable(row, 'headline', amount))) : under ? h('div', { class: 'named' }, headline, what) : headline,
    a.note ? h('p', { class: 'note', dir: 'auto' }, t(a.note)) : null,
    under,
    i === 0 && lead.exact ? h('details', { class: 'precise' }, h('summary', {}, t(words.exact)), copyable({ shown: lead.exact }, '', amount)) : null,
    i === 0 && !a.together && others.length ? h('div', { class: 'also' }, others.map((row) => copyable(row, '', amount))) : null,
    under ? null : what);
}

/** Pulling the tape writes the amount into the box. It is clear which unit was meant, so nothing else is suggested. */
const pullFrom = (amount) => (value) => {
  const { tool, inputs: { unit, to }, rewrite } = amount;
  ask.value = settled = rewrite?.(value) ?? typed(tool, unit, value) + (to ? ` to ${to}` : '');
  fitAsk();
  showAnswers(ask.value);
};

/** What a misspelled question was read as. The number and unit keep their order in languages written from right to left. */
const correction = (text) => text && h('p', { class: 'corrected', role: 'status', dir: 'auto' }, t(words.corrected(document.documentElement.dir === 'rtl' ? `\u2068${text}\u2069` : text)));

/** The other reading of 1.500, one tap away. */
const meantList = (meant, more = []) => (meant || more.length > 0) && h('section', { class: 'or-mean' }, h('h2', { id: 'or-mean' }, t(words.orMean)),
  guessList([...(meant ?? []), ...more], { 'aria-labelledby': 'or-mean' }, (g, byKeyboard) => (g.unit ? pickGuess : pickChoice)(g, byKeyboard)));

/** The answers to choose from when a question stops at "to", or when a misspelled unit could be several. */
let choosing = [];
function showChoices({ choices, unsure, corrected, meant, tools: named }) {
  const [first] = choices;
  choosing = choices;
  tape.show(tapeFor(getTool(first.tool), first.inputs));
  pulled = pullFrom(first);
  const list = guessList(choices, unsure ? { 'aria-labelledby': 'or-mean' } : { class: 'offers money', 'aria-label': t(words.suggested) }, pickChoice);
  main.replaceChildren(...[
    correction(corrected),
    unsure ? h('section', { class: 'or-mean' }, h('h2', { id: 'or-mean' }, t(words.orMean)), list) : list,
    meantList(meant),
    named.length > 0 && h('section', { class: 'mine' }, h('h2', {}, t(words.found)), toolLinks(named.slice(0, 8))),
  ].filter(Boolean));
}
/** An answer that turns on exchange rates, or the choices when the question could mean several things. */
function showMoney({ answers, choices, codes, notice, meant }) {
  const amount = answers[0]?.tool ? answers[0] : choices[0]?.tool ? choices[0] : null;
  choosing = choices;
  tape.show(amount ? tapeFor(getTool('currency'), amount.inputs) : restingTape);
  pulled = pullFrom(amount);
  main.replaceChildren(...[
    choices.length > 0 && guessList(choices, { class: 'offers money', 'aria-label': t(getTool('currency').name) }, pickChoice),
    notice && rates.table && h('p', { class: 'notice', role: 'status', dir: 'auto' }, t(notice)),
    answers.length > 0 && h('ul', { class: 'answers' }, answers.map((a, i) => renderAnswer(a, i))),
    meantList(meant),
    // Without a rate for this currency there is no day to give.
    !(notice && rates.table) && drawRateLine(h('div', { class: 'rate' }), codes),
  ].filter(Boolean));
  const line = main.querySelector('.rate');
  // Only the numbers and this line change, so the page doesn't move.
  redrawMoney = () => { if (line?.contains(document.activeElement)) refocus = true; showAnswers(ask.value); };
  if (refocus) { refocus = false; line?.querySelector('.refresh')?.focus({ preventScroll: true }); }
  rates.keepFresh();
}
let refocus = false;

/** Whether "Other readings" was opened. Stays that way while typing, not longer. */
let readingsOpen = false;
async function showAnswers(text) {
  const mine = ++turn;
  guess();
  const { lead, guesses } = guessed;
  const { answers, notice, open, tools: named, encoders, codes, choices = [], unsure, corrected, meant } = await answer(text, { nameOf: (tool) => t(tool.name), chinese: currentLanguage().startsWith('zh'), lastTarget: load('currency', undefined) });
  if (mine !== turn) return;
  if (codes) { showMoney({ answers, choices, codes, notice, meant }); return; }
  redrawMoney = null;
  if (choices.length) { showChoices({ choices, unsure, corrected, meant, tools: named }); return; }

  // Under a bare number the conversions come first, then the value of 3/8, and hexadecimal and the like wait behind a fold.
  const first = guesses.length > 0 && (lead || !answers.length);
  const seen = first ? answers.filter((a) => !a.tool) : answers, folded = answers.filter((a) => !seen.includes(a));
  // Under an answer come the other things it could have been. Enter settles on the answer itself where it can, or else on the first of them.
  const isSeen = (g) => seen.some((a) => a.inputs?.unit === g.unit), others = guesses.filter((g) => !isSeen(g));
  guessed.guesses = [...guesses.filter(isSeen), ...others];
  const orMean = meantList(meant, first ? [] : others) || null, under = !first && seen.length > 0;
  const best = seen[0], tool = best?.tool && getTool(best.tool);
  // While the unit is open, the tape goes by the first in the list.
  const amount = first ? guesses[0] : tool?.units ? best : null;
  tape.show(amount ? tapeFor(getTool(amount.tool), amount.inputs) : restingTape, first && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  pulled = pullFrom(amount);

  main.replaceChildren(...[
    correction(corrected),
    // With units on offer the question isn't finished, so there is nothing to complain about yet.
    notice && !guesses.length && h('p', { class: 'notice', role: 'status', dir: 'auto' }, t(notice)),
    open && h('p', { class: 'answers' }, h('a', { class: 'what', ...openTool(open.tool, open.inputs) }, t(getTool(open.tool).name))),
    first && guessList(guesses, { 'aria-label': t(words.suggested) }),
    !under && orMean,
    seen.length > 0 && h('ul', { class: `answers${first ? ' minor' : ''}` }, seen.map((a, i) => renderAnswer(a, i, i === 0 && under ? orMean : null))),
    folded.length > 0 && h('details', { class: 'readings', open: readingsOpen, ontoggle: (e) => { readingsOpen = e.target.open; } }, h('summary', {}, t(words.readings)), h('ul', { class: 'answers minor' }, folded.map((a, i) => renderAnswer(a, i)))),
    named.length > 0 && h('section', { class: 'mine' }, h('h2', {}, t(words.found)), toolLinks(named.slice(0, 8))),
    encoders.length > 0 && !guesses.length && h('p', { class: 'encoders' }, `${t(words.useIn)} `, encoders.map((e) => h('a', openTool(e.tool, e.inputs), t(getTool(e.tool).name)))),
  ].filter(Boolean));
}

/** Long questions shrink to fit the box, by the width the text really has in this font. */
const ruler = document.createElement('canvas').getContext('2d');
const fitAsk = () => {
  const { fontWeight, fontFamily } = getComputedStyle(ask);
  ruler.font = `${fontWeight} 100px ${fontFamily}`;
  // In ems, with a little room for the cursor. The stylesheet turns it into a size.
  ask.style.setProperty('--ems', Math.max(ruler.measureText(ask.value || ask.placeholder).width / 100 + 0.2, 2.6).toFixed(3));
};
document.fonts.ready.then(() => fitAsk());

/* While the box is empty it runs once through a few things to try. */
let exampleTimer;
function showExamples() {
  clearInterval(exampleTimer);
  const list = words.examples;
  let i = 0;
  ask.placeholder = list[0];
  fitAsk();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  exampleTimer = setInterval(() => {
    if (ask.value || $('box').hidden) return;
    ask.placeholder = list[++i % list.length];
    fitAsk();
    if (i === list.length) clearInterval(exampleTimer);
  }, 3500);
}

/* Tools */
function control(field, inputs, changed) {
  const id = `f-${field.id}`;
  const set = (value) => { inputs[field.id] = value; changed(); };
  const label = h('label', { htmlFor: id }, t(field.label));
  const hint = field.hint ? h('p', { class: 'hint', dir: 'auto' }, t(field.hint)) : null;
  if (field.type === 'check') {
    return h('label', { class: 'tick' }, h('input', { type: 'checkbox', id, checked: inputs[field.id], onchange: (e) => set(e.target.checked) }), t(field.label));
  }
  if (field.type === 'segment') {
    return h('div', { class: 'field', role: 'radiogroup', 'aria-label': t(field.label) }, h('div', { class: field.options.length > 4 ? 'choices' : 'segments' },
      field.options.map((o) => h('label', {}, h('input', { type: 'radio', name: id, value: o.v, checked: inputs[field.id] === o.v, onchange: () => set(o.v) }), h('span', {}, t(o.label))))));
  }
  if (field.type === 'select') {
    const picker = createPicker({ id, label: t(field.label), value: inputs[field.id], onPick: set, options: field.options.map((o) => ({ v: o.v, text: t(o.label) })) });
    return h('div', { class: 'field' }, label, picker.el);
  }
  const common = { id, dir: 'auto', value: inputs[field.id], class: field.mono ? 'mono' : '', placeholder: field.placeholder ?? '', spellcheck: false, autocapitalize: 'off', autocomplete: 'off', oninput: (e) => set(e.target.value) };
  const box = field.type === 'area' ? h('textarea', common) : h('input', { ...common, type: ['date', 'datetime-local'].includes(field.type) ? field.type : 'text' });
  if (field.type === 'number' && ['count', 'length'].includes(field.id)) box.inputMode = 'numeric';
  if (!field.picker) return h('div', { class: 'field' }, label, box, hint);
  const start = /^#[0-9a-f]{6}$/i.test(inputs[field.id]) ? inputs[field.id] : '#ffc917';
  return h('div', { class: 'field' }, label, h('div', { class: 'with-picker' }, box, h('input', { type: 'color', value: start, 'aria-label': t(field.label), oninput: (e) => { box.value = e.target.value; set(e.target.value); } })));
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
  h('a', { href: canvas.toDataURL('image/png'), download: 'qr-code.png' }).click();
}

const marked = ({ value, spans }) => {
  const parts = [];
  let at = 0;
  for (const [from, to] of spans) { parts.push(value.slice(at, from), h('mark', {}, value.slice(from, to))); at = to; }
  return [...parts, value.slice(at)];
};
const diffRow = ([sign, line]) => (sign === ' ' ? `  ${line}\n` : h('span', { class: sign === '+' ? 'add' : 'cut' }, `${sign} ${line}`));

function renderOutput(output, i, tool) {
  const amount = givesAmounts(tool.id), label = amount ? grouped(t(output.label)) : t(output.label), value = t(output.value);
  const block = (cls, body, ...buttons) => h('div', { class: `block ${cls}` }, h('header', {}, h('span', {}, label), h('div', { class: 'actions' }, buttons)), body);
  const copyButton = iconButton('copy', words.copy, () => copy(value));
  switch (output.kind) {
    case 'svg': {
      const svg = document.importNode(new DOMParser().parseFromString(value, 'image/svg+xml').documentElement, true);
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', label);
      return h('div', { class: 'block qr' }, svg, h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'go', onclick: () => savePng(value) }, t(words.png)), h('button', { type: 'button', class: 'plain', onclick: () => copy(value) }, t(words.svg))));
    }
    case 'swatch': { const swatch = h('div', { class: 'swatch' }); swatch.style.background = value; return swatch; }
    case 'matches': return block('', h('pre', { dir: 'auto' }, marked(output)));
    case 'diff': return block('', h('pre', { dir: 'auto' }, output.rows.map(diffRow)), copyButton);
    case 'block': return block('', h('pre', { dir: 'auto' }, value), copyButton);
    default: {
      const long = value.length > 26;
      return h('button', { type: 'button', class: `row${i === 0 && !long ? ' first' : ''}${value.length > 10 ? ' wide' : ''}${long ? ' long' : ''}`, title: t(words.copy), onclick: () => copy(value) },
        h('span', { class: 'label' }, label), h('span', { class: `value${output.mono ? ' mono' : ''}`, dir: 'auto' }, amount ? grouped(value) : value), icon('copy'));
    }
  }
}

function titleRow(name, ...buttons) {
  return h('div', { class: 'title' }, iconButton('back', words.all, () => { if (history.state.fromHome) history.back(); else location.hash = ''; }), h('p', { class: 'name', 'aria-hidden': 'true' }, t(name)), buttons,
    iconButton('search', words.ask, () => { startAfresh(); ask.focus(); }));
}
function starButton(tool) {
  const isFavorite = () => load('favorites', []).includes(tool.id);
  const star = iconButton('star', words.favorite, () => {
    const others = load('favorites', []).filter((id) => id !== tool.id);
    save('favorites', isFavorite() ? others : [...others, tool.id]);
    draw();
  });
  const draw = () => star.setAttribute('aria-pressed', isFavorite());
  draw();
  return star;
}

function showTool(tool) {
  const inputs = inputsOf(tool.id);
  save('recent', [tool.id, ...load('recent', []).filter((id) => id !== tool.id)].slice(0, 6));
  const title = titleRow(tool.name, starButton(tool));
  const note = tool.note ? h('p', { class: 'note', dir: 'auto' }, t(tool.note)) : null;
  if (tool.units) {
    const controls = (update) => tool.fields.filter((f) => !['value', 'unit'].includes(f.id)).map((f) => control(f, inputs, update));
    const isMoney = tool.id === 'currency', line = h('div', { class: 'rate' }), codes = () => [inputs.unit, inputs.to];
    if (isMoney && !inputs.to) inputs.to = [load('currency', null), tool.pairOf(inputs.unit)].find((code) => code && code !== inputs.unit);
    // The order is settled when the page opens, so that nothing moves while it is in use.
    const money = isMoney && { below: line, order: arrange(load('currencies', []), t, languageTag()), findableAs, picked: (key, code) => { if (key === 'to') save('currency', code); noteCurrencies(code); }, changed: () => drawRateLine(line, codes()) };
    const converter = showConverter(tool, inputs, { main, tape, extras: { title, note, controls, ...money } });
    pulled = converter.drag;
    if (isMoney) {
      redrawMoney = converter.update;
      rates.keepFresh();
    }
    return;
  }

  tape.show(null);
  const outputs = h('div', { class: 'outputs' });
  const message = h('p', { role: 'status', dir: 'auto', class: 'error' });
  let latest = [], run = 0;
  const update = async () => {
    const mine = ++run;
    let error = '';
    try { latest = await runSafely(tool.id, { ...inputs }); } catch (e) {
      latest = [];
      error = t(e.text ?? words.broken);
      if (!e.text) console.error(e);
    }
    if (mine !== run) return;
    outputs.replaceChildren(...latest.map((output, i) => renderOutput(output, i, tool)));
    message.textContent = error;
    if (flip) flip.disabled = !latest.length;
  };
  const twoWay = tool.fields[0].id === 'mode';
  const flip = twoWay ? iconButton('swap', words.flip, () => {
    Object.assign(inputs, { text: latest[0].value, mode: inputs.mode === 'encode' ? 'decode' : 'encode' });
    showTool(tool);
  }) : null;
  const again = tool.random ? h('button', { type: 'button', class: 'go', onclick: update }, icon('again'), t(words.again)) : null;

  stage.replaceChildren(title);
  main.replaceChildren(h('div', { class: `bench${twoWay ? ' two-way' : ''}${tool.random ? ' made' : ''}` },
    h('form', { class: 'inputs', onsubmit: (e) => e.preventDefault() }, tool.fields.map((f) => control(f, inputs, update))),
    flip,
    h('div', { class: 'results' }, message, outputs, again, note)));
  update();
}

/* Install guide */
const install = watchInstall(() => { drawOffline(); if (location.hash === '#install' || !location.hash) show(); });
let device = detectDevice();

/** Device picker and steps, for the guide page and the offline panel. redraw runs after another device is picked. */
function guideParts(group, redraw) {
  const guide = guides[device];
  return [
    install.offer && h('button', { type: 'button', class: 'go', onclick: install.offer }, icon('download'), t(words.installNow)),
    h('div', { class: 'field', role: 'radiogroup', 'aria-label': t(words.device) }, h('div', { class: 'segments' }, Object.entries(guides).map(([id, g]) => h('label', {},
      h('input', { type: 'radio', name: group, value: id, checked: id === device, onchange: () => { device = id; redraw(); document.querySelector(`input[name="${group}"]:checked`).focus(); } }), h('span', {}, t(g.name)))))),
    h('ol', { class: 'steps' }, guide.steps.map((step) => h('li', {}, h('span', { dir: 'auto' }, t(step)), step.icon ? icon(step.icon) : null))),
    ...guide.notes.map((note) => h('p', { class: 'note', dir: 'auto' }, t(note))),
  ].filter(Boolean);
}
function showGuide() {
  tape.show(null);
  stage.replaceChildren(titleRow(words.install));
  main.replaceChildren(h('div', { class: 'guide' }, install.installed ? h('p', { dir: 'auto' }, t(words.installed)) : null, guideParts('device', showGuide)));
}

/* Offline status */
let wasOnline = navigator.onLine;
const offline = createOffline({
  onChange: () => {
    drawOffline();
    refreshTip();
    if (offline.status.online === wasOnline) return;
    wasOnline = offline.status.online;
    showRates();
    rates.keepFresh();
  },
  onUpdate: (accept) => toast(t(words.update), h('button', { type: 'button', onclick: accept }, t(words.reload))),
});

/** Puts the tip in or takes it out. Someone who has scrolled down keeps their place. */
function refreshTip() {
  const units = main.querySelector('.units');
  if (!units) return;
  const y = scrollY, top = () => units.getBoundingClientRect().top + scrollY, before = top();
  main.querySelector('.tip')?.remove();
  main.prepend(...[offlineTip()].filter(Boolean));
  if (y > 0) scrollTo(0, y + top() - before);
}

function drawOffline() {
  const { state, online, saved, total, bytes } = offline.status;
  const connected = state === 'saved' && !online ? 'offline' : state;
  $('status').textContent = t(state === 'saving' ? (total ? words.saving(saved, total) : words.starting) : words[connected]);
  $('status').dataset.state = connected;

  const detail = {
    saving: words.savingLong, unavailable: words.cantSave,
    missing: { space: words.noSpace, connection: words.lostConnection }[offline.status.reason] ?? (saved ? words.savedSome(saved, total) : words.savedNone),
    saved: words.savedAll(tools.length, total, Math.round(bytes / 1024)),
  }[state];
  const hadFocus = $('panel').contains(document.activeElement);
  const guideOpen = $('panel').querySelector('details')?.open ?? false;
  $('panel').replaceChildren(...[
    h('header', {}, h('h2', { id: 'panel-title' }, t(state === 'saving' ? words.panel : words[connected])), iconButton('close', words.close, () => $('panel').close())),
    total > 0 && h('progress', { max: total, value: saved, 'aria-labelledby': 'panel-title' }),
    connected === 'offline' && h('p', { class: 'strong', dir: 'auto' }, t(words.nowOffline)),
    h('p', { role: 'status', dir: 'auto' }, t(detail)),
    state === 'saved' && connected !== 'offline' && h('p', { class: 'hint', dir: 'auto' }, t(words.onlyRates)),
    state === 'missing' && h('button', { type: 'button', class: 'go', onclick: offline.repair }, t(words.saveAgain)),
    state === 'saved' && !install.installed && h('p', { class: 'hint', dir: 'auto' }, t(words.keep)),
    !install.installed && h('details', { open: guideOpen }, h('summary', {}, t(words.install)), h('div', { class: 'guide' }, guideParts('panel-device', drawOffline))),
  ].filter(Boolean));
  if (hadFocus) $('panel').querySelector('button').focus();
}
$('status').addEventListener('click', () => { $('panel').showModal(); offline.check(); });
$('panel').addEventListener('click', (e) => { if (e.target === $('panel')) $('panel').close(); });

/* Page */
/**
 * What each visit to the home page looked like when it was left: { query, y, start }. In memory only, because it holds what was typed.
 * start is where the groups of tools began, when one of those tools was opened, so that a longer list of recent tools above them doesn't shift the place people return to.
 */
const visits = new Map();
history.scrollRestoration = 'manual';
let visit = null, count = 0;
const groupsStart = () => main.querySelector('.groups')?.offsetTop ?? 0;

/** Runs on every move between pages, before the new one is drawn: notes how home was left, or puts it back. */
async function arrive() {
  const fromHome = visit !== null && !document.body.classList.contains('in-tool');
  const next = getTool(location.hash.slice(1));
  if (fromHome) visits.set(visit, { query: ask.value, y: scrollY, start: next && next.category !== 'units' && groupsStart() < scrollY + innerHeight ? groupsStart() : 0 });
  // A new step in the browser's history has no state yet. fromHome says that going back from it leads home, not off the site.
  if (!history.state?.visit) history.replaceState({ visit: `${performance.timeOrigin}-${++count}`, fromHome }, '');
  const here = visit = history.state.visit;
  const { query = '', y = 0, start = 0 } = location.hash.length > 1 ? {} : visits.get(here) ?? {};
  ask.value = query;
  await show();
  if (here === visit) scrollTo(0, y + (y && start ? groupsStart() - start : 0));
}
/** An empty home page, ready to type in. Stays inside the tap that asked for it, or iPhones won't open the keyboard. */
function startAfresh() {
  if (location.hash.length > 1) { history.pushState(null, '', '#'); arrive(); } else { ask.value = ''; show(); scrollTo(0, 0); }
}

function show() {
  turn++;
  redrawMoney = null;
  choosing = [];
  pulled = () => {};
  const tool = getTool(location.hash.slice(1)), guide = location.hash === '#install';
  const title = guide ? words.install : tool?.name;
  document.body.classList.toggle('in-tool', Boolean(title));
  $('heading').textContent = t(title ?? words.brand);
  document.title = title ? `${t(title)} | ${t(words.brand)}` : t(words.brand);
  $('box').hidden = Boolean(title);
  if (title) { clearTimeout(settling); held = null; }
  if (guide) return showGuide();
  if (tool) return showTool(tool);
  stage.replaceChildren();
  fitAsk();
  return ask.value.trim() ? showAnswers(ask.value) : showHome();
}

function drawWords() {
  $('brand-name').textContent = t(words.brand);
  ask.setAttribute('aria-label', t(words.ask));
  $('clear').title = t(words.clear);
  $('clear').setAttribute('aria-label', t(words.clear));
  showExamples();
  languageMenu.draw();
  drawOffline();
}

const languageMenu = createLanguageMenu(async (code) => { save('lang', code); await useLanguage(code); drawWords(); show(); });
const clearAsk = () => { ask.value = ''; fitAsk(); show(); ask.focus(); };
ask.addEventListener('input', () => { settled = ''; fitAsk(); show(); });
$('clear').append(icon('close'));
$('clear').addEventListener('click', clearAsk);
ask.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing && ask.value.trim()) {
    // On a phone, Go is too easy to press before looking: a unit has to be tapped.
    if (choosing.length) { if (!touch.matches) pickChoice(choosing[0], true); } else if (!guessed.guesses.length) main.querySelector('.answers a, .links a')?.click();
    else if (!touch.matches) pickGuess(guessed.guesses[0], true);
  }
  if (e.key === 'Escape') clearAsk();
});
addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.target.closest('input, textarea')) return;
  e.preventDefault();
  if (location.hash.length > 1) startAfresh();
  ask.focus();
});
$('brand').addEventListener('click', (e) => { e.preventDefault(); visits.clear(); startAfresh(); });
addEventListener('hashchange', arrive);

drawWords();
arrive();
offline.start();
// One look for new rates on every visit, so that they are here when the connection isn't.
if (navigator.onLine) rates.refresh();
