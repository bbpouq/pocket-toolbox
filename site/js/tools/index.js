import { unitTools, cooking } from './units.js';
import { currency } from './currency.js';
import { timeTools } from './time.js';
import { numberTools } from './numbers.js';
import { encodeTools, cipherTools } from './encode.js';
import { secureTools } from './secure.js';
import { textTools } from './text.js';
import { qr } from './qr.js';

export const tools = [...unitTools, currency, cooking, ...timeTools, ...numberTools, ...encodeTools, ...secureTools, ...textTools, qr, ...cipherTools];

const byId = new Map(tools.map((tool) => [tool.id, tool]));
export const getTool = (id) => byId.get(id);

const startValue = (field) => (typeof field.def === 'function' ? field.def() : field.def ?? '');
/** What a tool's fields hold when it opens. */
export const startInputs = (id) => Object.fromEntries(getTool(id).fields.map((f) => [f.id, startValue(f)]));

/**
 * Runs a tool. Inputs left out take their starting value.
 * Resolves to outputs [{label, value, kind?, mono?}] (label and value are strings or bilingual), empty when there is nothing to work on.
 * Rejects with a ToolError whose .text explains bad input in both languages.
 */
export async function runTool(id, inputs = {}) {
  return getTool(id).run({ ...startInputs(id), ...inputs });
}
