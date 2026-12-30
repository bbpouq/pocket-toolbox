// The box on the home page: one question in, what to show out.
import { L, NUMBER_SOURCE, decimalReading, formatNumber, parseNumber, plainDigits, present, unmistakable } from '../tools/kit.js';
import { runTool, getTool } from '../tools/index.js';
import { counted, findUnits, parseFeetInches, readQuantity, splitTarget, symbolOf, targetsOf, unitIn } from '../tools/units.js';
import { suggest, searchTools, similarTools } from '../smart.js';
import { calculate } from './calculator.js';
import { chineseSum, digitsFirst } from './chinese.js';
import { readClock } from './clock.js';
import { addLengths } from './lengths.js';
import { readPrice } from './price.js';
import { readSize } from './size.js';
import { readTip, readCooking } from './everyday.js';
import { readMoney, readPriceInto, targetsFor, unlistedCurrency } from './money.js';
import { corrections } from './typos.js';
import { asTyped, writeOut } from './shorthand.js';
import { codesOf, exchange, hasRate, hasRates, money, noRateFor } from '../tools/currency.js';

export const notices = {
  unknown: L('Didn’t understand that.', '没看懂。'),
  noRates: L('Connect once to get exchange rates.', '联网一次即可获取汇率。'),
  mismatch: L('{0} and {1} measure different things.', '{0} 和 {1} 衡量的不是同一种东西。'),
  currency: L('The currency stays the same. No exchange rate is used.', '货币不变，没有换算汇率。'),
};
const days = { '-1': L('Previous day', '前一天'), 0: L('Same day', '当天'), 1: L('Next day', '次日') };

/** Turns a tool's outputs into rows, with the units people reach for beside the headline. */
async function fromTool({ tool: id, inputs }, chinese) {
  const tool = getTool(id), outputs = await runTool(id, inputs);
  if (!outputs.length) return null;
  // 7 ft 10 1/2 in already names its units.
  const row = (o) => ({ label: o.id === 'ftin' && o === outputs[0] ? undefined : counted(o.label, o.shown ?? o.value), shown: o.shown ?? o.value, exact: o.exact, kind: o.kind });
  const others = tool.units ? tool.everyday(outputs, inputs, chinese).slice(0, 3) : [];
  return { tool: id, inputs, rows: [outputs[0], ...others].map(row), ...(outputs[0].off && { note: outputs[0].off }) };
}

const LABELS = { length: '身高|长度|height', weight: '体重|重量|weight', temperature: '体温|气温|temperature' };
/** 身高180cm as 180cm. The word is dropped only when it fits the unit after it. */
function dropLabel(text) {
  for (const [tool, names] of Object.entries(LABELS)) {
    const rest = text.match(new RegExp(`^(?:${names})\\s*(?:是|:|：)?\\s*(.+)$`, 'i'))?.[1];
    if (rest && readQuantity(digitsFirst(rest)).some((x) => x.tool === tool)) return rest;
  }
  return text;
}

/** The pairs we have rates for, and the currencies they take. With none left, a notice that says which rate is missing. */
function withRates(asked) {
  const codes = [...new Set(asked.flatMap(({ from, to }) => [from, to]))], wanted = asked.filter(({ from, to }) => hasRate(from) && hasRate(to));
  if (!hasRates()) return { codes, notice: notices.noRates };
  return wanted.length ? { wanted, codes: codes.filter(hasRate) } : { codes, notice: noRateFor(codes.find((code) => !hasRate(code))) };
}
/** An answer that turns on an exchange rate, or, where the question could mean several things, the choices. codes are the currencies involved. */
async function exchangeMoney({ value, pairs, open }, lastTarget, chinese) {
  const targets = pairs.flatMap(({ from, to }) => (to ? [{ from, to }] : targetsFor(from, lastTarget, open).map((x) => ({ from, to: x }))));
  // ¥100 with nowhere to go could be yuan or yen: one line for each, not one for every currency.
  const asked = pairs.length > 1 && !pairs[0].to ? pairs.map(({ from }) => ({ from, to: targetsFor(from, lastTarget)[0] })) : targets;
  const { wanted, codes, notice } = withRates(asked);
  if (notice) return { notice, codes };
  if (wanted.length === 1) return { answers: [await fromTool({ tool: 'currency', inputs: { value, unit: wanted[0].from, to: wanted[0].to } }, chinese)], codes };
  const amount = parseNumber(value);
  return { codes, choices: wanted.map(({ from, to }) => ({ tool: 'currency', inputs: { value, unit: from, to }, to, text: `${value} ${from} to ${to}`, name: `${value} ${from}`, shown: `= ${money(exchange(amount, from, to), to)} ${to}` })) };
}
function exchangePrice(prices) {
  const [{ from, to, label, worth }] = prices;
  if (from === to) return [{ rows: [{ label, shown: worth() }], note: notices.currency }];
  const { wanted, codes, notice } = withRates(prices);
  if (notice) return { notice, codes };
  if (wanted.length === 1) return { answers: [{ rows: [{ label: wanted[0].label, shown: wanted[0].worth() }] }], codes };
  return { codes, choices: wanted.map((p) => ({ text: `${p.text} to ${p.into}`, name: p.text, shown: `= ${p.worth()} ${p.into}` })) };
}

/** "5m to kg": says so rather than answering something that wasn't asked. */
function mismatch(text) {
  const [amount, target] = splitTarget(text) ?? [], unit = amount && unitIn(amount);
  if (!unit) return null;
  const into = findUnits(target)[0]?.unit, [code] = into ? [] : codesOf(target);
  if (into && readQuantity(text).length) return null;
  return into || code ? { ...notices.mismatch, args: [symbolOf(unit), into ? symbolOf(into) : code] } : null;
}

async function understand(text, now, chinese, lastTarget) {
  const bare = dropLabel(text), s = chineseSum(bare) ?? digitsFirst(bare);

  const tips = readTip(s);
  if (tips) {
    return tips.map(({ rate, bill, tip, total }) => ({
      tool: 'percent', inputs: { a: String(rate), b: bill }, together: true, detail: [`${rate}%`],
      rows: [{ label: L('Tip', '小费'), shown: tip }, { label: L('Total', '总额'), shown: total }],
    }));
  }
  const price = readPrice(s);
  if (price) return [{ rows: [{ label: L(...price.label), shown: price.shown }], note: notices.currency }];
  const priceInto = readPriceInto(s);
  if (priceInto) return exchangePrice(priceInto);
  const amount = readMoney(s);
  if (amount) return exchangeMoney(amount, lastTarget, chinese);
  const unlisted = unlistedCurrency(s);
  if (unlisted) return { notice: noRateFor(unlisted) };

  const size = readSize(text);
  if (size) {
    const { tool, value, unit, beside } = size, outputs = await runTool(tool, { value, unit });
    const own = { label: getTool(tool).units.find((u) => u.v === unit).label, ...present(Number(value)) };
    own.label = counted(own.label, own.shown);
    return [{ tool, inputs: { value, unit }, rows: [own, ...beside.map((id) => outputs.find((o) => o.id === id)).map(({ label, shown, exact }) => ({ label: counted(label, shown), shown, exact }))] }];
  }

  const total = addLengths(text);
  if (total) {
    const { unit, inputs, shown, exact, off, beside } = total, outputs = await runTool('length', inputs);
    const other = outputs.find((o) => o.id === beside), name = getTool('length').units.find((u) => u.v === unit)?.label;
    return [{ tool: 'length', inputs, ...(off && { note: off }), rows: [{ label: counted(name, shown), shown, exact }, { label: counted(other.label, other.shown), shown: other.shown, exact: other.exact }] }];
  }

  const cooking = readCooking(s);
  if (cooking) {
    const { value, unit, ingredient, name } = cooking;
    if (ingredient) return [{ ...await fromTool({ tool: 'cooking', inputs: { value, unit, ingredient } }, chinese), detail: [name], rewrite: (v) => `${v} ${unit} ${name}` }];
    return [{ ...await fromTool({ tool: 'volume', inputs: { value, unit } }, chinese), note: { ...L('No weight on file for “{0}”, so here is the volume.', '没有“{0}”的克数，这里只给出体积。'), args: [name] } }];
  }

  const clock = readClock(s, now);
  if (clock) {
    const { from, to, when, shown, date, day } = clock;
    return [{ tool: 'timezone', inputs: from ? { when, from: from.zone, to: to.zone } : { to: to.zone }, detail: [to.name, date], rows: [{ label: from ? days[day] : undefined, shown }] }];
  }

  const sum = calculate(s);
  if (sum !== null) return [{ rows: [{ shown: unmistakable(String(Number(sum.toPrecision(10)))) }] }];

  const apart = mismatch(s);
  if (apart) return { notice: apart };

  const found = suggest(s);
  if (found[0]?.generic) return null;
  const answers = [];
  for (const one of found.slice(0, 5)) {
    try { answers.push(await fromTool(one, chinese)); } catch (e) {
      if (!e.text) throw e;
      // The likeliest reading is right but the input has a mistake in it: say what the mistake is.
      if (one === found[0]) return { notice: e.text, open: one };
    }
  }
  return answers.filter(Boolean);
}

/** "10 ft to" with nothing after it: the units people usually turn it into, each with its answer. */
function listTargets(text) {
  const amount = text.match(/^(.*\S)\s+to$/i)?.[1], first = amount && suggest(amount)[0], tool = first && getTool(first.tool);
  if (!tool?.units || tool.id === 'cooking') return null;
  const { value, unit } = first.inputs, name = parseFeetInches(value) === null ? `${value} ${symbolOf(unit)}` : value;
  return targetsOf(tool.id, unit).map((to) => {
    const inputs = { value, unit, to }, [{ shown }] = tool.run(inputs), symbol = symbolOf(to);
    // 180 deg to ′ would be read as feet.
    const written = findUnits(symbol).some((x) => x.tool === tool.id && x.unit === to) ? symbol : to;
    return { tool: tool.id, inputs, text: `${amount} to ${written}`, name, shown: `= ${shown} ${symbol}` };
  });
}

const isNumber = (s) => new RegExp(`^${NUMBER_SOURCE}$`, 'i').test(plainDigits(s));
/** Nothing at all was found, or a conversion whose target wasn't understood, as in 10 ft to metrs. */
const isLost = (found, s) => !found || (Array.isArray(found) && (!found.length || (getTool(found[0].tool)?.units && !found[0].inputs.to && /\s(?:to|in|into|as)\s|=|->|→/i.test(s))));

/** The answer for a text, and what it was read as if a unit in it was misspelled. */
async function answerFor(s, now, chinese, lastTarget) {
  const read = async (text) => { const choices = listTargets(text); return choices ? { choices } : understand(text, now, chinese, lastTarget); };
  const found = await read(s);
  if (!isLost(found, s)) return found;
  const open = /\s+to$/i.test(s) ? ' to' : '', texts = corrections(open ? s.replace(/\s+to$/i, '') : s).map((x) => x + open);
  if (texts.length === 1) {
    const better = await read(texts[0]);
    return Array.isArray(better) ? { answers: better, corrected: texts[0] } : { ...better, corrected: texts[0] };
  }
  // Equally close to several units: each with its answer, and nobody picks but the user.
  const choices = texts.slice(0, 4).map((x) => x.replace(/ to$/, '')).flatMap((text) => {
    const [{ tool, inputs }] = suggest(text);
    try { const [first] = getTool(tool).run(inputs); return [{ tool, inputs: { ...inputs, to: first.id }, text, name: text, shown: `= ${first.shown} ${symbolOf(first.id)}` }]; } catch (e) { if (e.text) return []; throw e; }
  });
  return choices.length ? { choices, unsure: true } : found;
}

/**
 * Answers whatever was typed or pasted. nameOf gives a tool's name in the language on screen; chinese adds 斤 and 亩 to the units
 * offered beside an answer. lastTarget is the currency picked last. Resolves to:
 *   answers   [{ tool?, inputs?, rows: [{ label?, shown, exact?, kind? }], together?, detail?, note?, rewrite? }], likeliest first.
 *             note is a sentence about it, such as how far a fraction was rounded. rows[0] is the headline; together means every row is part of it. exact is there when shown was rounded.
 *   notice    why there is no answer, in place of one; open is then the tool that shows more, if any
 *   tools     tools the text names, or comes close to naming
 *   codes     the currencies whose exchange rate went into it, or would have
 *   choices   for a question that could go several ways, or stops at "to": [{ text, name, shown, tool?, inputs?, to? }]. text is the full question a choice stands for, to the currency to remember
 *   unsure    the choices are units that a misspelled one is equally close to
 *   meant     what else the text could mean, where 1.500 is read as fifteen hundred but could be one and a half: [{ text, name, shown }]
 *   corrected what the text was read as, when a unit in it was misspelled
 *   encoders  tools that will take any text at all, for text that wasn't understood
 */
export async function ask(text, options = {}) {
  const found = await askOnce(text, options), other = decimalReading(text), meant = other && await decimalAnswer(other.trim(), options);
  return meant ? { ...found, meant: [meant] } : found;
}
/** One line for the reading with a decimal comma, or null when that has no answer. */
async function decimalAnswer(text, options) {
  if (isNumber(text)) return { text, name: text, shown: `= ${formatNumber(parseNumber(text))}` };
  const { answers: [first], choices: [choice] = [] } = await askOnce(text, options);
  if (choice) return { text, name: choice.name, shown: choice.shown };
  if (!first) return null;
  const { tool: id, inputs, rows: [{ shown }] } = first, tool = id && getTool(id);
  if (typeof shown !== 'string') return null;
  if (!tool?.units) return { text, name: text, shown: `= ${shown}` };
  // The answer to a sum of lengths or a size is the amount itself, not what it converts to.
  const whole = shown === inputs.value, to = whole ? inputs.unit : tool.run(inputs)[0].id;
  return { text, name: text.startsWith(inputs.value) && !whole ? `${inputs.value} ${symbolOf(inputs.unit)}` : text, shown: `= ${shown}${/[a-z]$/.test(shown) ? '' : ` ${symbolOf(to)}`}` };
}
async function askOnce(text, options) {
  const long = writeOut(text);
  if (!long) return answer(text, text, options);
  // 5 million alone is an amount without a unit, not a timestamp or an id.
  if (isNumber(long.text)) return { answers: [], tools: [], encoders: [] };
  const found = await answer(long.text, text, options);
  return { ...found, corrected: asTyped(long, found.corrected), ...(found.choices && { choices: found.choices.map((c) => ({ ...c, text: asTyped(long, c.text), name: asTyped(long, c.name) })) }) };
}
/** original is the text before its amount was written out: what a tool that takes any text should get. */
async function answer(text, original, { now = Date.now(), nameOf, chinese = false, lastTarget } = {}) {
  const s = text.trim(), empty = { answers: [], tools: [], encoders: [] };
  if (!s) return empty;
  // A number alone names no tool, though 100 is in “L/100 km”.
  const named = isNumber(s) ? [] : searchTools(s, nameOf);
  let found;
  try { found = await answerFor(s, now, chinese, lastTarget); } catch (e) {
    if (!e.text) throw e;
    found = { notice: e.text };
  }
  if (Array.isArray(found) && found.length) return { ...empty, answers: found, tools: named };
  if (found?.codes || found?.choices || found?.answers?.length) return { ...empty, ...found, tools: named };
  if (found?.notice) return { ...empty, notice: found.notice, open: found.open, corrected: found.corrected, tools: named };
  const encoders = suggest(original.trim()).filter((x) => x.generic);
  return named.length ? { ...empty, tools: named, encoders } : { ...empty, notice: notices.unknown, tools: isNumber(s) ? [] : similarTools(s, nameOf), encoders };
}
