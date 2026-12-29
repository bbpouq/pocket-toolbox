// A unit converter: an equation, the tape under it, and the same amount in every other unit.
import { $, h, icon, iconButton, copy, largeNumber } from './dom.js';
import { currentLanguage, t } from './language.js';
import { words } from './i18n.js';
import { createPicker } from './picker.js';
import { runTool } from './tools/index.js';
import { formatNumber, grouped, L } from './tools/kit.js';
import { byImportance, counted, setMarks, symbolOf } from './tools/units.js';
import { load, save } from './store.js';

export const tapeFor = (tool, inputs) => {
  const to = inputs.to && inputs.to !== inputs.unit ? inputs.to : tool.pairOf(inputs.unit);
  return { value: tool.read(inputs.value), scale: tool.scale({ ...inputs, to }), symbols: [symbolOf(inputs.unit), symbolOf(to)] };
};

/** extras: title, note and controls(update) go around the converter; below stands under the result; picked(key, unit) hears what was chosen, key being 'unit' or 'to'; changed() runs after each answer. order: { first, rest } sets the order of the units, all of them on the page, and findableAs(unit) what else they can be searched by. */
export function showConverter(tool, inputs, { main, tape, extras }) {
  if (!inputs.to || inputs.to === inputs.unit) inputs.to = tool.pairOf(inputs.unit);
  const amount = h('input', { id: 'f-value', class: 'big', type: 'text', dir: 'ltr', value: inputs.value, 'aria-label': t(L('Amount', '数值')), autocomplete: 'off', spellcheck: false, oninput: (e) => { inputs.value = e.target.value; update(); } });
  const answer = h('button', { type: 'button', class: 'big answer', dir: 'ltr', title: t(words.copy), onclick: () => copy(result) });
  const { order } = extras, inOrder = (list, idOf) => (order ? [...order.first, ...order.rest].map((id) => list.find((x) => idOf(x) === id)).filter(Boolean) : list);
  const pick = (id, key, units) => createPicker({ id, label: t(L('Unit', '单位')), value: inputs[key], onPick: (unit) => choose(key, unit), options: inOrder(units, (u) => u.v).map((u) => ({ v: u.v, text: t(u.label), mark: symbolOf(u.v), also: extras.findableAs?.(u.v), apart: u.v === order?.rest[0] })) });
  const from = pick('f-unit', 'unit', tool.units), to = pick('f-to', 'to', tool.targets ?? tool.units);
  const message = h('p', { role: 'status', dir: 'auto', class: 'error' });
  const others = h('ul', { class: 'others' }), rest = h('ul', { class: 'others' }), more = order ? h('div', { class: 'apart' }, rest) : h('details', { class: 'more' }, h('summary', {}, t(words.more)), rest);
  const exact = h('button', { type: 'button', class: 'exact', dir: 'ltr', title: t(words.copy), 'aria-label': t(words.exact), onclick: () => copy(full) });
  const off = h('p', { class: 'off', role: 'status', dir: 'auto' });
  const marks = h('div', { class: 'field marks', role: 'radiogroup', 'aria-label': t(words.marks) }, h('span', { class: 'label' }, t(words.marks)), h('div', { class: 'segments' }, [8, 16, 32].map((n) => h('label', {},
    h('input', { type: 'radio', name: 'marks', value: n, checked: load('marks', 16) === n, onchange: () => { save('marks', n); setMarks(n); update(); } }), h('span', { dir: 'ltr' }, `1/${n} in`)))));
  let result = '', full = '', run = 0;

  /** Picking the unit that is already on the other side trades places. */
  function choose(key, unit) {
    const other = key === 'unit' ? 'to' : 'unit';
    // Fractions can only be converted to, so they give way to plain inches on the other side.
    if (inputs[other] === unit) inputs[other] = inputs[key] === 'ftin' ? 'in' : inputs[key];
    inputs[key] = unit;
    extras.picked?.(key, unit);
    if (inputs.to === inputs.unit) inputs.to = tool.pairOf(inputs.unit);
    update();
  }
  function swap() {
    if (!result) return;
    if (inputs.to === 'ftin') {
      const feet = result.includes('ft');
      [inputs.unit, inputs.to, inputs.value] = [feet ? 'ft' : 'in', inputs.unit, feet && result.includes('in') ? result : result.replace(/ (?:in|ft)$/, '')];
    } else [inputs.unit, inputs.to, inputs.value] = [inputs.to, inputs.unit, full];
    amount.value = inputs.value;
    update();
  }
  const fit = (el, text) => el.style.setProperty('--length', Math.max(text.length, 5));

  async function update() {
    const mine = ++run;
    let outputs = [], error = '';
    try { outputs = await runTool(tool.id, inputs); } catch (e) { error = t(e.text ?? words.broken); if (!e.text) console.error(e); }
    if (mine !== run) return;
    from.value = inputs.unit;
    to.value = inputs.to;
    result = outputs[0]?.shown ?? outputs[0]?.value ?? '';
    full = outputs[0]?.exact ?? result;
    exact.textContent = grouped(full);
    exact.hidden = full === result;
    off.textContent = outputs[0]?.off ? t(outputs[0].off) : '';
    marks.hidden = inputs.to !== 'ftin';
    message.textContent = error;
    answer.replaceChildren(grouped(result), ...(result ? [icon('copy')] : []));
    answer.disabled = !result;
    fit(amount, amount.value);
    fit(answer, grouped(result));
    const item = (o) => h('li', {}, h('button', { type: 'button', onclick: () => (o.id ? choose('to', o.id) : copy(o.value)) },
      largeNumber(o.shown ?? o.value, { dir: 'ltr' }), h('span', { class: 'label' }, t(counted(o.label, o.shown ?? o.value)))));
    const listed = inOrder(outputs.slice(1), (o) => o.id), sorted = order ? { main: listed.filter((o) => order.first.includes(o.id)), more: listed.filter((o) => order.rest.includes(o.id)) } : byImportance(tool, outputs, inputs, currentLanguage().startsWith('zh'));
    others.replaceChildren(...sorted.main.map(item));
    rest.replaceChildren(...sorted.more.map(item));
    more.hidden = !sorted.more.length;
    tape.show(result ? tapeFor(tool, inputs) : null);
    extras.changed?.();
  }

  $('stage').replaceChildren(...[
    extras.title,
    h('div', { class: 'equation' }, h('div', { class: 'side' }, amount, from.el), iconButton('swap', words.flip, swap), h('div', { class: 'side' }, answer, h('div', { class: 'under' }, to.el, exact))),
    message,
  ]);
  main.replaceChildren(...[off, marks, ...extras.controls(update), extras.below, others, more, extras.note].filter(Boolean));
  update();
  return { update, drag(value) { inputs.value = amount.value = formatNumber(value); update(); } };
}
