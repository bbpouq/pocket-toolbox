// A drop-down list in the app's own look, in place of the browser's. It behaves like one: arrows, Home, End, typing the first letters,
// Enter, Escape and Tab all work, and screen readers hear a combo box with its options.
import { h, icon } from './dom.js';

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** More than this many options get a search box. */
const MANY = 25, GAP = 6, EDGE = 12, TALLEST = 480;
let count = 0;

/**
 * options: [{ v, text, mark?, also?, apart? }]; mark is a short form shown beside the name, such as a unit's symbol, also is more to search by, and apart puts a line above. onPick(v) runs when another one is
 * chosen. Returns { el, value }; setting value changes what is shown, without onPick.
 */
export function createPicker({ id, label, options, value, onPick }) {
  const listId = `list-${++count}`;
  let current = options.find((o) => o.v === value) ?? options[0], shown = options, active = -1, typed = '', typing;
  const name = h('span', { class: 'chosen' }, current.text);
  const button = h('button', { type: 'button', id, class: 'picker', role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': 'false', 'aria-controls': listId, onclick: () => (panel.isConnected ? close() : open()), onkeydown: onKey }, name);
  if (label) button.setAttribute('aria-label', label);
  button.value = current.v;
  const list = h('ul', { id: listId, role: 'listbox' });
  const search = options.length > MANY && h('input', { type: 'search', dir: 'auto', class: 'find', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': listId, autocomplete: 'off', spellcheck: false, oninput: () => { draw(search.value); mark(0); }, onkeydown: onKey });
  if (search) search.setAttribute('aria-label', label ?? '');
  const panel = h('div', { class: 'picker-panel', popover: 'manual', onmousedown: (e) => { if (e.target !== search) e.preventDefault(); } }, search && h('div', { class: 'finder' }, icon('search'), search), list);
  if (label) list.setAttribute('aria-label', label);

  function draw(query = '') {
    shown = options.filter((o) => plain(`${o.text} ${o.mark ?? ''} ${o.v} ${o.also ?? ''}`).includes(plain(query.trim())));
    list.replaceChildren(...shown.map((o, i) => h('li', { id: `${listId}-${i}`, role: 'option', class: o.apart && !query.trim() && i ? 'apart' : '', 'aria-selected': String(o === current), onclick: () => choose(o), onpointermove: () => { if (active !== i) mark(i, false); } },
      h('span', { dir: 'auto' }, o.text), o.mark && o.mark !== o.text && h('span', { class: 'mark', dir: 'ltr' }, o.mark))));
  }
  function mark(i, scroll = true) {
    list.children[active]?.classList.remove('active');
    active = Math.min(Math.max(i, 0), shown.length - 1);
    const item = list.children[active];
    item?.classList.add('active');
    if (scroll) item?.scrollIntoView({ block: 'nearest' });
    for (const el of [button, search]) if (el) { if (item) el.setAttribute('aria-activedescendant', item.id); else el.removeAttribute('aria-activedescendant'); }
  }
  /** Under the button, or above it where there is more room, and never past the edge of the window. */
  function place() {
    const box = button.getBoundingClientRect(), below = innerHeight - box.bottom - GAP - EDGE, above = box.top - GAP - EDGE;
    const wanted = Math.min(panel.scrollHeight, TALLEST), up = below < Math.min(wanted, 260) && above > below;
    panel.style.minWidth = `${Math.min(Math.max(box.width, 220), innerWidth - 2 * EDGE)}px`;
    panel.style.maxHeight = `${Math.min(TALLEST, up ? above : below)}px`;
    const { width, height } = panel.getBoundingClientRect(), start = getComputedStyle(button).direction === 'rtl' ? box.right - width : box.left;
    panel.style.left = `${Math.min(Math.max(start, EDGE), document.documentElement.clientWidth - width - EDGE) + scrollX}px`;
    panel.style.top = `${(up ? box.top - GAP - height : box.bottom + GAP) + scrollY}px`;
  }
  const outside = (e) => { if (!panel.contains(e.target) && !button.contains(e.target)) close(); };
  const left = (e) => { if (e.relatedTarget !== button && !panel.contains(e.relatedTarget)) close(); };
  function open() {
    if (search) search.value = '';
    draw();
    button.after(panel);
    panel.showPopover?.();
    button.setAttribute('aria-expanded', 'true');
    place();
    mark(shown.indexOf(current), false);
    list.children[active]?.scrollIntoView({ block: 'center', container: 'nearest' });
    place();
    // On a phone the keyboard would cover the list, so there the search box waits to be tapped.
    if (search && !matchMedia('(pointer: coarse)').matches) search.focus({ preventScroll: true });
    addEventListener('pointerdown', outside, true);
    addEventListener('resize', place);
    addEventListener('hashchange', close);
    for (const el of [button, panel]) el.addEventListener('focusout', left);
  }
  function close() {
    if (!panel.isConnected) return;
    const back = panel.contains(document.activeElement);
    for (const el of [button, panel]) el.removeEventListener('focusout', left);
    removeEventListener('pointerdown', outside, true);
    removeEventListener('resize', place);
    removeEventListener('hashchange', close);
    panel.remove();
    button.setAttribute('aria-expanded', 'false');
    button.removeAttribute('aria-activedescendant');
    if (back) button.focus({ preventScroll: true });
  }
  function choose(option) {
    close();
    button.focus({ preventScroll: true });
    if (!option || option === current) return;
    set(option.v);
    onPick(option.v);
  }
  function set(v) {
    current = options.find((o) => o.v === v) ?? current;
    name.textContent = current.text;
    button.value = current.v;
  }
  function onKey(e) {
    if (e.isComposing || e.ctrlKey || e.metaKey) return;
    const isOpen = panel.isConnected, inSearch = e.target === search, step = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key];
    if (step) { if (isOpen) mark(active + step); else open(); }
    else if (['Home', 'End'].includes(e.key) && !inSearch) { if (!isOpen) open(); mark(e.key === 'Home' ? 0 : shown.length - 1); }
    else if (e.key === 'Enter' || (e.key === ' ' && !inSearch && !typed)) { if (isOpen) choose(shown[active]); else open(); }
    else if (e.key === 'Escape' && isOpen) close();
    else if (e.key === 'Tab' && isOpen) { choose(shown[active]); return; }
    else if (e.key.length === 1 && !inSearch && e.key !== '/') {
      // The first letters of a name. The same letter again goes to the next one.
      clearTimeout(typing);
      typing = setTimeout(() => { typed = ''; }, 700);
      typed += plain(e.key);
      if (!isOpen) open();
      const again = [...typed].every((c) => c === typed[0]), key = again ? typed[0] : typed, from = again ? active + 1 : active;
      const order = shown.map((_, i) => (i + Math.max(from, 0)) % shown.length), found = order.find((i) => plain(shown[i].text).startsWith(key)) ?? order.find((i) => plain(shown[i].mark ?? '').startsWith(key));
      if (found !== undefined) mark(found);
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  return { el: button, get value() { return current.v; }, set value(v) { set(v); } };
}
