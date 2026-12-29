// Misspelled units: 32 farenheit, 5 killograms, 10 ft to metrs.
import { NUMBER_SOURCE, plainDigits } from '../tools/kit.js';
import { findUnits, unitNames } from '../tools/units.js';
import { distance } from '../smart.js';

/** How many letters may be wrong in a word of this length. Two and three letters are too short to guess from. */
const allowed = (length) => (length < 4 ? 0 : length < 7 ? 1 : 2);
const wordsOf = (s) => s.toLowerCase().split(/[\s-]+/).filter(Boolean);
/** Things people count whose names happen to be close to a unit: 20 tiles aren't 20 miles. */
const NOT_UNITS = new Set(`tile tiles file files smile smiles mule mules male males pile piles card cards yarn yarns barn barns road roads letter letters litter litters matter matters member members
  point points paint paints print prints pant pants cap caps lap laps pup pups knob knobs round rounds pond ponds sound sounds wound wounds bounce bounces store stores tone tones town towns
  grass tram trams dram drams grand aches wards fleet sheet sheets seat seats beet beets meet meets moles poles holes roles tales sales miners liners`.split(/\s+/));

const names = unitNames().map((name) => ({ name, words: wordsOf(name) }));
/** How many letters away a phrase is from a name, word by word. Infinity when any word is too far off. */
function apart(words, other) {
  if (words.length !== other.length) return Infinity;
  let sum = 0;
  for (const [i, word] of words.entries()) {
    const n = word === other[i] ? 0 : distance(word, other[i]);
    if (n > allowed(word.length)) return Infinity;
    sum += n;
  }
  return sum;
}
/** The units a phrase could stand for: [{ name, tool, unit, off }], off being the letters that are wrong. */
function readingsOf(phrase) {
  const known = findUnits(phrase);
  if (known.length) return known.map((x) => ({ ...x, name: phrase, off: 0 }));
  const words = wordsOf(phrase);
  if (!/^[a-z][a-z\s-]*$/i.test(phrase) || words.some((w) => NOT_UNITS.has(w))) return [];
  // Of several spellings of one unit, the one that looks most like what was typed: miles for milse, not mile.
  const plural = /s.?$/i.test(phrase), looks = (name) => (name.endsWith('s') === plural ? 0 : 1) + Math.abs(name.length - phrase.length) / 10;
  const close = names.map(({ name, words: other }) => ({ name, off: apart(words, other) })).filter((x) => x.off < Infinity).sort((a, b) => a.off - b.off || looks(a.name) - looks(b.name));
  const found = close.flatMap(({ name, off }) => findUnits(name).map((x) => ({ ...x, name, off })));
  return found.filter((x, i) => found.findIndex((y) => y.tool === x.tool && y.unit === x.unit) === i);
}
/** Whether more letters could still make it a unit. Then it isn't wrong yet. */
const unfinished = (phrase) => names.some(({ name }) => name.startsWith(phrase.toLowerCase()));

const QUANTITY = new RegExp(`^(${NUMBER_SOURCE})\\s*([^\\d\\s=>→]+?(?:[\\s-]+[^\\d\\s=>→]+?)*?)(?:\\s+(?:to|in|into|as)\\s+(.+)|\\s*(?:=|->|→)\\s*(.+))?$`, 'i');
/**
 * What a text with a misspelled unit in it was meant to say, as texts to read instead, or none. More than one when several units are equally close:
 * then it isn't for us to pick.
 */
export function corrections(text) {
  const m = plainDigits(text).trim().match(QUANTITY);
  if (!m) return [];
  const [, number, from, into, after] = m, target = into ?? after;
  if ((target ? unfinished(target) && !findUnits(target).length : unfinished(from)) || (findUnits(from).length && (!target || findUnits(target).length))) return [];
  const froms = readingsOf(from), tos = target ? readingsOf(target) : [null];
  const pairs = froms.flatMap((a) => tos.filter((b) => !b || b.tool === a.tool).map((b) => ({ unit: `${a.tool} ${a.unit} ${b?.unit}`, off: a.off + (b?.off ?? 0), text: `${number} ${a.name}${b ? ` to ${b.name}` : ''}` })));
  const least = Math.min(...pairs.map((p) => p.off)), best = pairs.filter((p) => p.off === least);
  // One name for two units, such as ounces, is one correction.
  return [...new Set(best.filter((p, i) => best.findIndex((q) => q.unit === p.unit) === i).map((p) => p.text))];
}
