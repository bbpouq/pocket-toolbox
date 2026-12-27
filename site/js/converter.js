// A unit converter: an equation, the tape under it, and the same amount in every other unit.
import { $, h, icon, iconButton, copy } from './dom.js';
import { currentLanguage, t } from './language.js';
import { words } from './i18n.js';
import { runTool } from './tools/index.js';
import { formatNumber, L } from './tools/kit.js';
import { byImportance, symbolOf } from './tools/units.js';

export const tapeFor = (tool, inputs) => {
  const to = inputs.to && inputs.to !== inputs.unit ? inputs.to : tool.pairOf(inputs.unit);
  return { value: tool.read(inputs.value), scale: tool.scale({ ...inputs, to }), symbols: [symbolOf(inputs.unit), symbolOf(to)] };
};

export function showConverter(tool, inputs, { main, tape, extras }) {
  if (!inputs.to || inputs.to === inputs.unit) inputs.to = tool.pairOf(inputs.unit);
  const amount = h('input', { id: 'f-value', class: 'big', type: 'text', dir: 'ltr', value: inputs.value, 'aria-label': t(L('Amount', '数值')), autocomplete: 'off', spellcheck: false, oninput: (e) => { inputs.value = e.target.value; update(); } });
  const answer = h('button', { type: 'button', class: 'big answer', dir: 'ltr', title: t(words.copy), onclick: () => copy(result) });
  const pick = (id, key) => h('span', { class: 'pick' }, h('select', { id, 'aria-label': t(L('Unit', '单位')), onchange: (e) => choose(key, e.target.value) }, tool.units.map((u) => h('option', { value: u.v }, t(u.label)))));
  const from = pick('f-unit', 'unit'), to = pick('f-to', 'to');
  const message = h('p', { role: 'status', dir: 'auto', class: 'error' });
  const others = h('ul', { class: 'others' }), rest = h('ul', { class: 'others' }), more = h('details', { class: 'more' }, h('summary', {}, t(words.more)), rest);
  const exact = h('button', { type: 'button', class: 'exact', dir: 'ltr', title: t(words.copy), 'aria-label': t(words.exact), onclick: () => copy(exact.textContent) });
  let result = '', full = '', run = 0;

  /** Picking the unit that is already on the other side trades places. */
  function choose(key, unit) {
    const other = key === 'unit' ? 'to' : 'unit';
    if (inputs[other] === unit) inputs[other] = inputs[key];
    inputs[key] = unit;
    update();
  }
  function swap() {
    if (!result) return;
    [inputs.unit, inputs.to, inputs.value] = [inputs.to, inputs.unit, full];
    amount.value = full;
    update();
  }
  const fit = (el, text) => el.style.setProperty('--length', Math.max(text.length, 5));

  async function update() {
    const mine = ++run;
    let outputs = [], error = '';
    try { outputs = await runTool(tool.id, inputs); } catch (e) { error = t(e.text ?? words.broken); if (!e.text) console.error(e); }
    if (mine !== run) return;
    from.firstChild.value = inputs.unit;
    to.firstChild.value = inputs.to;
    result = outputs[0]?.shown ?? outputs[0]?.value ?? '';
    full = outputs[0]?.exact ?? result;
    exact.textContent = full;
    exact.hidden = full === result;
    message.textContent = error;
    answer.replaceChildren(result, ...(result ? [icon('copy')] : []));
    answer.disabled = !result;
    fit(amount, amount.value);
    fit(answer, result);
    const item = (o) => h('li', {}, h('button', { type: 'button', onclick: () => (o.id ? choose('to', o.id) : copy(o.value)) },
      h('span', { class: 'value', dir: 'ltr' }, o.shown ?? o.value), h('span', { class: 'label' }, t(o.label))));
    const sorted = byImportance(tool, outputs, inputs, currentLanguage().startsWith('zh'));
    others.replaceChildren(...sorted.main.map(item));
    rest.replaceChildren(...sorted.more.map(item));
    more.hidden = !sorted.more.length;
    tape.show(result ? tapeFor(tool, inputs) : null);
  }

  $('stage').replaceChildren(...[
    extras.title,
    h('div', { class: 'equation' }, h('div', { class: 'side' }, amount, from), iconButton('swap', words.flip, swap), h('div', { class: 'side' }, answer, h('div', { class: 'under' }, to, exact))),
    message,
  ]);
  main.replaceChildren(...[...extras.controls(update), others, more, extras.note].filter(Boolean));
  update();
  return { drag(value) { inputs.value = amount.value = formatNumber(value); update(); } };
}
