// How many CSS pixels make a real inch on this screen, so that the tape at rest measures true.
// Browsers don't tell. CSS calls 96 pixels an inch whatever the screen, so this goes by the device, until someone sets it by hand.
import { $, h, iconButton } from './dom.js';
import { words } from './i18n.js';
import { detectDevice } from './install.js';
import { t } from './language.js';
import { load, save } from './store.js';

/** A guess from the kind of device. Phones, tablets and Macs come in few densities; other screens could be anything. */
export function guessInch({ device, width, height, ratio }) {
  const [short, long] = [width, height].sort((a, b) => a - b);
  if (device === 'ios') {
    // iPads have 264 pixels an inch, at two to a CSS pixel; the smaller iPad mini has 326.
    if (short >= 700) return short === 744 ? 163 : 132;
    // iPhones: 326 at two to a pixel, or about 460 at three. The Plus models draw larger than they show.
    return ratio < 2.5 ? 163 : short === 414 && long === 736 ? 154 : 153;
  }
  if (device === 'android') return 160;
  if (device === 'mac') return ratio >= 2 ? 127 : 109;
  return 96;
}
const guess = () => guessInch({ device: detectDevice(), width: screen.width, height: screen.height, ratio: devicePixelRatio });
const valid = (n) => (typeof n === 'number' && n >= 60 && n <= 260 ? n : null);
export const pixelsPerInch = () => valid(load('inch', null)) ?? guess();

// The short side of a bank card, ISO/IEC 7810 ID-1, in inches.
const CARD = 53.98 / 25.4;
/** Opens the page where a bank card sets the size. onChange runs as the slider moves. */
export function openRulerSetup(onChange) {
  const dialog = $('ruler-setup'), most = Math.min(240, Math.floor(Math.min(innerWidth, 560) / CARD));
  const box = h('div', { class: 'card' });
  const slider = h('input', { type: 'range', id: 'ruler-size', min: 70, max: Math.max(most, 80), step: 0.5, value: pixelsPerInch(), 'aria-label': t(words.ruler), oninput: () => { save('inch', Number(slider.value)); draw(); onChange(); } });
  const draw = () => { box.style.width = `${Number(slider.value) * CARD}px`; };
  dialog.replaceChildren(
    h('header', {}, h('h2', { id: 'ruler-title' }, t(words.ruler)), iconButton('close', words.close, () => dialog.close())),
    h('p', { dir: 'auto' }, t(words.rulerHow)), box, slider);
  draw();
  dialog.showModal();
}
