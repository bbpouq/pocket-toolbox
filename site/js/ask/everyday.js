// Tips, cooking measures and money.
import { NUMBER_SOURCE, parseNumber, plainDigits } from '../tools/kit.js';

const N = NUMBER_SOURCE;
const cents = (n) => (Math.round(Number((n * 100).toPrecision(12))) / 100).toFixed(2);

/** "15% tip on $64" as [{ rate, tip, total }], one per rate; 15, 18 and 20% when none is given. Null when it isn't about a tip. */
export function readTip(text) {
  const s = plainDigits(text).toLowerCase().replace(/％/g, '%');
  if (!/\btip\b|\bgratuity\b|小费|小費/.test(s)) return null;
  const bare = s.replace(/\btip\b|\bgratuity\b|小费|小費|[$＄?？,，](?!\d)|[$＄]|\b(?:on|of|for|a|the|at|with|bill|dollars?|usd|what|is|what[’']?s|how much|calculate|and)\b|美元|美金|账单|的|给|付|元|块|刀|是多少|多少/g, ' ').trim();
  const rate = bare.match(/(\d+(?:\.\d+)?)\s*%/);
  const amount = (rate ? bare.replace(rate[0], ' ') : bare).trim();
  if (!new RegExp(`^${N}$`, 'i').test(amount)) return null;
  const bill = parseNumber(amount);
  if (bill < 0 || bill > 1e9 || rate?.[1] > 1000) return null;
  return (rate ? [Number(rate[1])] : [15, 18, 20]).map((r) => ({ rate: r, bill: amount, tip: cents(bill * r / 100), total: cents(bill + Number(cents(bill * r / 100))) }));
}

const SPOONS = { cup: 'cups?|杯', tbsp: 'tbsps?|tablespoons?|汤匙|大勺', tsp: 'tsps?|teaspoons?|茶匙|小勺', g: 'g|grams?|克', oz: 'oz|ounces?|盎司', lb: 'lbs?|pounds?|磅' };
const FOODS = {
  bread: 'bread flour|高筋面粉|高筋粉', flour: 'all[- ]purpose flour|plain flour|ap flour|flour|中筋面粉|普通面粉|面粉|麵粉', brown: 'brown sugar|红糖|紅糖', icing: 'powdered sugar|icing sugar|confectioners[’\']? sugar|糖粉',
  sugar: 'granulated sugar|white sugar|sugar|白砂糖|砂糖|白糖|糖', butter: 'butter|黄油|奶油', oil: 'vegetable oil|olive oil|cooking oil|oil|植物油|食用油|油', honey: 'honey|蜂蜜', milk: 'milk|牛奶', water: 'water|水',
  oats: 'rolled oats|oats|oatmeal|燕麦片|燕麦', cocoa: 'cocoa powder|cocoa|可可粉', rice: 'rice|uncooked rice|生米|大米|米', salt: 'table salt|salt|食盐|盐',
};
const idOf = (table, word) => Object.keys(table).find((id) => new RegExp(`^(?:${table[id]})$`, 'i').test(word));
const MEASURE = new RegExp(`^(${N})\\s*(${Object.values(SPOONS).join('|')})(?![a-z])\\s*(?:of\\s+|的)?\\s*(.+?)(?:\\s+(?:to|in)\\s+(?:g|grams?)|(?:等于|是)?多少克|转克)?$`, 'i');

/** "2 cups flour" as { value, unit, ingredient, name }; ingredient is missing when we have no weight for it. */
export function readCooking(text) {
  const m = plainDigits(text).trim().match(MEASURE);
  if (!m) return null;
  const unit = idOf(SPOONS, m[2]), name = m[3].trim(), ingredient = idOf(FOODS, name);
  if (ingredient) return { value: m[1], unit, ingredient, name };
  // Only a plain name counts: "2 cups to ml" and "2 cups + 1" are something else.
  const isName = /^(?!to\b|in\b|into\b|as\b|and\b|转|换|到|等于|是|多少)\p{L}[\p{L}’'-]*(?: \p{L}[\p{L}’'-]*){0,2}$/u.test(name);
  return isName && ['cup', 'tbsp', 'tsp'].includes(unit) ? { value: m[1], unit, name } : null;
}

const MONEY = '(?:[$＄€£¥￥₩₹₽]|usd|cny|rmb|eur|gbp|jpy|krw|hkd|twd|cad|aud|inr|chf|sgd|dollars?|bucks|euros?|yuan|yen|美元|美金|美刀|人民币|人民幣|欧元|日元|英镑|港币|港元|台币|韩元|加元|澳元|元|块钱|块)';
const MONEY_QUESTION = new RegExp(`^(?:${MONEY}\\s*${N}|${N}\\s*${MONEY})(?:\\s*(?:to|in|into|=|→|换成|换|兑换成|兑换|兑|转成|转|等于多少|是多少|等于|是|到)?\\s*(?:多少)?\\s*${MONEY})?$|^${N}\\s*\\S+\\s+(?:to|in|into)\\s+${MONEY}$`, 'i');
export const isMoney = (text) => MONEY_QUESTION.test(plainDigits(text).trim());
