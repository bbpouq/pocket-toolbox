// The language button and its searchable list.
import { $, h, iconButton } from './dom.js';
import { words } from './i18n.js';
import { currentLanguage, languages, languageTag, t } from './language.js';

/** What someone might type to find a language: its own name, its English name, and its name in the language on screen. */
function namesOf(code) {
  const tag = { zh: 'zh-Hans', 'zh-tw': 'zh-Hant', tl: 'fil', no: 'nb' }[code] ?? code, names = [code, languages[code]];
  for (const locale of ['en', languageTag()]) try { names.push(new Intl.DisplayNames(locale, { type: 'language' }).of(tag)); } catch { /* Older browser: the other names still work. */ }
  return names.map(plain);
}
const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** onPick(code) runs when someone chooses. draw() refreshes the button's label. */
export function createLanguageMenu(onPick) {
  const button = $('lang'), dialog = $('languages');
  const pick = (code) => { dialog.close(); onPick(code); };

  function open() {
    const list = h('ul');
    const all = Object.keys(languages).map((code) => [code, namesOf(code)]);
    const show = (query) => list.replaceChildren(...all.filter(([, names]) => names.some((n) => n.includes(plain(query.trim())))).map(([code]) => h('li', {},
      h('button', { type: 'button', lang: code, dir: 'auto', 'data-code': code, ...(code === currentLanguage() && { 'aria-current': 'true' }), onclick: () => pick(code) }, languages[code]))));
    const search = h('input', { type: 'search', dir: 'auto', placeholder: t(words.findLanguage), 'aria-label': t(words.findLanguage), autocomplete: 'off', spellcheck: false, oninput: (e) => show(e.target.value),
      onkeydown: (e) => { if (e.key === 'Enter') list.querySelector('button')?.click(); } });
    dialog.replaceChildren(h('header', {}, h('h2', { id: 'languages-title' }, t(words.language)), iconButton('close', words.close, () => dialog.close())), search, list);
    show('');
    dialog.showModal();
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  }
  button.addEventListener('click', open);
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  return {
    draw() {
      button.textContent = currentLanguage().toUpperCase();
      button.setAttribute('aria-label', `${t(words.language)}: ${languages[currentLanguage()]}`);
    },
  };
}
