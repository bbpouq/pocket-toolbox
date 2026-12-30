// Lengths added and subtracted: 1/4 in + 3/8 in, 5' 6 1/2" + 3' 2 3/4", 2400 mm - 1 in.
import { readLength, toRuler } from '../tools/units.js';
import { present, unmistakable } from '../tools/kit.js';
import { digitsFirst } from './chinese.js';

// A hyphen joins feet to inches and inches to a fraction, as in 7'-5 3/8", so it only subtracts between spaces or after a smaller unit.
const SIGN = /\s*([+＋加])\s*|\s+([-−–－])\s+|\s*(减|減)去?\s*|(?<=(?:\d\s*(?:in|mm|cm|m|yd|km|mi))|["″”寸米码])([-−–－])(?=\d)/i;

/** The sum of two or more lengths, each with its unit: { unit, inputs, shown, off?, exact?, beside }, or null. */
export function addLengths(text) {
  const parts = text.trim().split(SIGN).filter((x) => x !== undefined);
  if (parts.length < 3 || parts.length > 41 || parts.length % 2 === 0) return null;
  let metres = 0, first;
  for (let i = 0; i < parts.length; i += 2) {
    const length = readLength(digitsFirst(parts[i]));
    if (!length?.unit) return null;
    first ??= length;
    metres += /[-−–－减減]/.test(parts[i - 1] ?? '') ? -length.metres : length.metres;
  }
  // 0.1 + 0.2 shouldn't leave dust behind.
  metres = Number(metres.toPrecision(13));
  if (Math.abs(metres) < 1e-12) metres = 0;

  if (!['in', 'ft'].includes(first.unit)) {
    const beside = { mi: 'km', yd: 'm', km: 'mi' }[first.unit] ?? 'in';
    const total = Number((metres / first.each).toPrecision(12));
    return { unit: first.unit, inputs: { value: unmistakable(String(total)), unit: first.unit, to: beside }, ...present(total), beside };
  }
  // Inches stay fractions, as fine as the parts were. Decimals that miss every mark stay decimals.
  const total = Number((metres / first.each).toPrecision(12)), ruler = toRuler(metres, 64), coarse = toRuler(metres);
  if (!ruler.off || !/\d[.,]\d/.test(text)) {
    const { shown, off } = ruler.off ? coarse : ruler, positive = metres > 0 && !off, feet = shown.includes('ft');
    return { unit: 'ftin', shown, off, beside: 'mm', inputs: { ...(positive ? { value: feet && shown.includes('in') ? shown : shown.replace(/ (?:in|ft)$/, ''), unit: feet ? 'ft' : 'in' } : { value: unmistakable(String(total)), unit: first.unit }), to: 'mm' } };
  }
  return { unit: first.unit, inputs: { value: unmistakable(String(total)), unit: first.unit, to: 'mm' }, ...present(total), beside: 'mm' };
}
