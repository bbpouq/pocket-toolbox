// Sizes multiplied together: 12 ft x 10 ft is an area, 12 ft x 10 ft x 4 in a volume.
import { readLength } from '../tools/units.js';
import { unmistakable } from '../tools/kit.js';
import { digitsFirst } from './chinese.js';

const SQUARE = { in: 'in2', ft: 'ft2', yd: 'yd2', mi: 'mi2', cm: 'cm2', km: 'km2' }, METRES = { in2: 0.0254, ft2: 0.3048, yd2: 0.9144, mi2: 1609.344, cm2: 0.01, km2: 1000, m2: 1, ft3: 0.3048, m3: 1 };
const IMPERIAL = ['in', 'ft', 'yd', 'mi'];
/** Everyday sizes of the answer, for the lines under it. */
const BESIDE = { in2: ['ft2', 'cm2'], ft2: ['m2'], yd2: ['m2', 'ft2'], mi2: ['km2'], cm2: ['in2'], km2: ['mi2'], m2: ['ft2'], ft3: ['yd3', 'm3'], m3: ['ft3', 'l'] };

/** { tool, value, unit, beside } for two or three lengths, or null. A number without a unit takes the last one's. */
export function readSize(text) {
  const parts = text.split(/\s*(?:[x×✕*＊]|乘以?|\bby\b)\s*/i);
  if (parts.length < 2 || parts.length > 3) return null;
  const lengths = parts.map((part) => readLength(digitsFirst(part))), last = lengths.at(-1);
  if (!last?.unit || lengths.some((x) => !x)) return null;
  // 12 ft x 10 x 4 in could mean either unit for the 10.
  const named = lengths.filter((x) => x.unit).length;
  if (named !== 1 && named !== lengths.length) return null;
  const metres = lengths.map((x) => x.metres ?? last.each * x.amount);
  if (metres.some((x) => !(x > 0))) return null;

  const first = lengths[0].unit ?? last.unit;
  let unit = lengths.length === 3 ? (IMPERIAL.includes(first) ? 'ft3' : 'm3') : SQUARE[first] ?? 'm2';
  // Centimeters soon run into the thousands.
  if (unit === 'cm2' && metres[0] * metres[1] >= 1) unit = 'm2';
  const size = metres.reduce((a, b) => a * b, 1) / METRES[unit] ** lengths.length;
  return { tool: lengths.length === 3 ? 'volume' : 'area', value: unmistakable(String(Number(size.toPrecision(12)))), unit, beside: BESIDE[unit] };
}
