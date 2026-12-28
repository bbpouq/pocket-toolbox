// A tool's picture on the home page: a scrap of what it works with. Readable in any language.
import { h } from './dom.js';

const GLYPHS = {
  weight: ['lb', 'kg'], length: ['ft', 'm'], temperature: ['°F', '°C'], volume: ['gal', 'L'],
  cooking: 'cup', area: 'ft²', speed: 'mph', fuel: 'mpg', data: 'GB', pressure: 'psi', energy: 'kcal', power: 'hp', angle: '90°',
  timestamp: '1970', timezone: 'UTC', datediff: '1–31', dateadd: '+30', percent: '%', base: '0x', roman: 'XIV',
  base64: 'b64', url: '%20', html: '&lt;', unicode: '\\u', hex: '4F', jwt: 'eyJ', hash: '#', uuid: 'v4', password: '•••',
  json: '{ }', regex: '.*', diff: '+ −', case: 'Aa', count: '1 2 3', morse: '· –', caesar: 'A→N',
};
const QR = ['1110111', '1010101', '1110111', '0001000', '1110110', '1010011', '1110101'];

/** pair is there when a card shows other units than usual. */
export function glyph(id, pair) {
  if (id === 'color') return h('span', { class: 'glyph dots', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
  if (id === 'qr') return h('span', { class: 'glyph qr-mark', 'aria-hidden': 'true' }, QR.flatMap((row) => [...row].map((on) => h('i', { class: on === '1' ? 'on' : '' }))));
  return h('span', { class: 'glyph', 'aria-hidden': 'true', dir: 'ltr' }, [pair ?? GLYPHS[id]].flat().map((s) => h('b', {}, s)));
}
/** What leads the home page for each kind of day: [tool, its picture, the units it opens with]. Answers never depend on it. */
export const scenes = {
  travel: [['temperature'], ['length', ['mi', 'km'], { unit: 'mi', to: 'km' }], ['weight'], ['speed', ['mph', 'km/h']]],
  site: [['length'], ['area', ['ft²', 'm²']], ['volume', ['yd³', 'm³'], { unit: 'yd3', to: 'm3' }], ['weight']],
};
