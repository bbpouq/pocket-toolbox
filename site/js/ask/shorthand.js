// Large amounts the way people write them: 11M AUD, $1.5bn, 5 million gallons, 10k ft, 1100万澳元.
import { LARGE_LETTERS, LARGE_WORDS, NUMBER_SOURCE, enlarge, plainDigits, readsMilAsThousand } from '../tools/kit.js';
import { findUnits } from '../tools/units.js';
import { ANY_MONEY, INTO, MONEY } from './money.js';

const N = `(?<![\\d.,/])(${NUMBER_SOURCE})`, L = `(${LARGE_LETTERS})`;
const WORD = new RegExp(`${N}\\s*(${LARGE_WORDS})(?![a-z])(?!\\s*[\\d零〇一二两兩三四五六七八九十百千万])`, 'i');
/** 5 mil km in Spanish and Portuguese. Not 5 milhas or 5 milímetros. */
const MIL = new RegExp(`${N}\\s*(mil)(?![a-z\\d\u00c0-\u024f])`, 'i');
// Alone, m is meters, K is kelvins and B is bytes. Next to a currency they are none of those.
const BEFORE_MONEY = new RegExp(`${N}\\s*${L}(?=\\s*${ANY_MONEY})`, 'i');
const AFTER_MONEY = new RegExp(`(?<=${ANY_MONEY}\\s*)${N}\\s*${L}(?![a-z\\d²³^])`, 'i');
const RAND = new RegExp(`(?<=^r\\s*)${N}\\s*${L}(?=\\s*${INTO}\\s*${MONEY}\\s*[?？]?$)`, 'i');
// Nor are they next to a unit: 10k ft, 5M gallons. A small m stays meters.
const BEFORE_UNIT = new RegExp(`^(${NUMBER_SOURCE})([kKMB])\\s+(.+)$`), OWN = { k: 'temperature', b: 'data' };
const QUESTION = /^(.+?)(?:\s+(?:to|in|into|as)(?:\s+.+)?|\s*(?:=|->|→).*)$/i;

function countsUnits(letter, rest) {
  const phrase = rest.match(QUESTION)?.[1], tools = findUnits(phrase ?? rest).map((x) => x.tool);
  // 300K in f is a temperature.
  return tools.length > 0 && !(phrase === undefined && (/^in$/i.test(rest) || tools.includes(OWN[letter.toLowerCase()])));
}

/** The text with such an amount written out, as { text, number, typed }: number is what stands in the text for what was typed. Null when it has none. */
export function writeOut(input) {
  const s = plainDigits(input).trim(), unit = s.match(BEFORE_UNIT);
  // 5 mils are a thickness, not five million shekels (ILS).
  const beside = s.match(BEFORE_MONEY), word = beside && s.slice(beside.index + beside[1].length).match(/^\s*(\p{L}+)/u)[1], isUnit = word?.length > beside?.[2].length && findUnits(word).length > 0;
  const m = (readsMilAsThousand() && s.match(MIL)) || s.match(WORD) || (!isUnit && beside) || s.match(AFTER_MONEY) || s.match(RAND) || (unit && countsUnits(unit[2], unit[3]) ? unit : null);
  if (!m) return null;
  const typed = m === unit ? m[1] + m[2] : m[0], number = enlarge(m[1], m[2]);
  return { text: s.slice(0, m.index) + number + s.slice(m.index + typed.length), number, typed };
}
/** Puts back what was typed, so that a question keeps reading 11M AUD. */
export const asTyped = (long, text) => (long && text ? text.replace(long.number, () => long.typed) : text);
