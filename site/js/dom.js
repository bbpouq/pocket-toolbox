import { t } from './language.js';
import { words } from './i18n.js';
import { grouped } from './tools/kit.js';

export const $ = (id) => document.getElementById(id);

/** Makes an element. Properties starting with "on" are listeners; empty children are skipped. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

const PATHS = {
  back: 'M15 4 7 12l8 8', close: 'M5 5l14 14M19 5 5 19', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', swap: 'M4 8h15l-4-4M20 16H5l4 4', again: 'M20 12a8 8 0 1 1-2.5-5.8M20 3v5h-5',
  star: 'm12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.3L12 17.1l-5.6 3.1 1.2-6.3L3 9.6l6.3-.8z', download: 'M12 3v12m-5-5 5 5 5-5M4 20h16', share: 'M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 21 21',
  dots: 'M12 5v.01M12 12v.01M12 19v.01', plus: 'M4 4h16v16H4zM12 8v8M8 12h8',
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', `icon ${name}`);
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}
/** A button that is only an icon, with a name for screen readers and on hover. */
export const iconButton = (name, text, onclick, more) => h('button', { type: 'button', class: 'tool', title: t(text), 'aria-label': t(text), onclick, ...more }, icon(name));

/** A number to read. With separators in it, it also says how long it is, so that the stylesheet can shrink it to stay on one line. */
export function largeNumber(text, more, tag = 'span') {
  const shown = grouped(text), el = h(tag, { class: 'value', ...more }, shown);
  if (shown !== text) el.style.setProperty('--length', shown.length);
  return el;
}

let toastTimer;
export function toast(message, action) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(message, ...(action ? [action] : []));
  if (!action) toastTimer = setTimeout(() => $('toast').replaceChildren(), 1600);
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(t(words.copied)); } catch { toast(t(words.cantCopy)); }
}
