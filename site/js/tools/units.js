import { L, ToolError, parseNumber, readsMilAsThousand, plainDigits, formatNumber, present, blank, option, NUMBER_SOURCE, roundTo } from './kit.js';

// Units whose names every browser knows in every language, so they need no translation here.
const KNOWN = {
  kg: 'kilogram', lb: 'pound', g: 'gram', oz: 'ounce', st: 'stone', m: 'meter', ft: 'foot', cm: 'centimeter', in: 'inch', mm: 'millimeter', km: 'kilometer', mi: 'mile', yd: 'yard',
  c: 'celsius', f: 'fahrenheit', l: 'liter', ml: 'milliliter', ac: 'acre', ha: 'hectare', kmh: 'kilometer-per-hour', mph: 'mile-per-hour', ms: 'meter-per-second', fts: 'foot-per-second',
  kml: 'kilometer-per-liter', byte: 'byte', bit: 'bit', mbit: 'megabit', gbit: 'gigabit', deg: 'degree',
};
/** Feet and inches with a fraction, as on a ruler. It can be converted to, but not from: amounts written that way are read as feet. */
const FEET = 'ftin';
const feetLabel = L('Feet and inches', '英尺加英寸');
// What goes on the scale, where our id isn't already the symbol.
const SYMBOLS = {
  t: 't', ton: 'US t', jin: '斤', liang: '两', li: '里', mu: '亩', c: '°C', f: '°F', k: 'K', l: 'L', ml: 'mL', floz: 'fl oz', ukgal: 'UK gal', ukpt: 'UK pt', m3: 'm³', ft3: 'ft³', yd3: 'yd³',
  m2: 'm²', ft2: 'ft²', km2: 'km²', mi2: 'mi²', yd2: 'yd²', in2: 'in²', cm2: 'cm²', kmh: 'km/h', ms: 'm/s', fts: 'ft/s', l100: 'L/100 km', kml: 'km/L', ukmpg: 'UK mpg',
  byte: 'B', kb: 'kB', mb: 'MB', gb: 'GB', tb: 'TB', kib: 'KiB', mib: 'MiB', gib: 'GiB', tib: 'TiB', mbit: 'Mbit', gbit: 'Gbit', kpa: 'kPa', hpa: 'hPa', mpa: 'MPa', nm: 'N·m', lbft: 'lb-ft', lbin: 'lb-in', kgm: 'kgf·m', lmin: 'L/min', gpm: 'gal/min', cfm: 'ft³/min', m3h: 'm³/h', ls: 'L/s', kgm3: 'kg/m³', lbft3: 'lb/ft³', gcm3: 'g/cm³', lbyd3: 'lb/yd³', pa: 'Pa', mmhg: 'mmHg', inhg: 'inHg',
  kj: 'kJ', kwh: 'kWh', btu: 'BTU', j: 'J', ftlb: 'ft·lb', kw: 'kW', ps: 'PS', w: 'W', btuh: 'BTU/h', deg: '°', arcmin: '′', arcsec: '″',
};
/** In Spanish 6 mil is six thousand, so there the thousandth of an inch goes by its other name. */
export const symbolOf = (id) => id === FEET ? 'in' : id === 'mil' && readsMilAsThousand() ? 'thou' : SYMBOLS[id] ?? id;
/** Square feet as Square foot. */
const single = (en) => (/^Celsius/.test(en) ? en : en.replace(/\bfeet\b/i, (s) => (s[0] === 'F' ? 'Foot' : 'foot')).replace(/inches\b/i, (s) => s.slice(0, -2)).replace(/^((?:(?:US|UK|Square|Cubic|Small|Full|Nautical|fluid) )*[\w-]+?)s\b/, '$1'));
const unitLabel = (id, en, zh) => ({ ...L(en, zh), one: single(en), symbol: symbolOf(id), unit: KNOWN[id] });
/** The name to put after a number: 1 Inch, 2 Inches. */
export const counted = (label, shown) => (label?.one && Math.abs(Number(shown)) === 1 ? { ...label, count: 1 } : label);

// unit: [id, English, Chinese, size in base units, the unit people usually want instead, other spellings]
const u = (id, en, zh, size, pair, ...aliases) => ({
  id, label: unitLabel(id, en, zh), pair, aliases: [id, en, zh, ...aliases],
  toBase: (x) => x * size, fromBase: (x) => x / size,
});

// Offsets leave floating-point dust such as 5.7e-14 where the answer is 0.
const tidy = (x) => Number(x.toFixed(9));

const measures = [
  { id: 'weight', name: L('Weight', '重量'), start: ['150', 'lb'], units: [
    u('kg', 'Kilograms', '千克', 1, 'lb', 'kilogram', 'kilo', 'kilos', 'kgs', '公斤'),
    u('lb', 'Pounds', '磅', 0.45359237, 'kg', 'lbs', 'pound', 'lb.'),
    u('g', 'Grams', '克', 0.001, 'oz', 'gram'),
    u('oz', 'Ounces', '盎司', 0.028349523125, 'g', 'ounce'),
    u('mg', 'Milligrams', '毫克', 1e-6, 'g', 'milligram'),
    u('st', 'Stone', '英石', 6.35029318, 'kg', 'stones'),
    u('t', 'Tonnes', '吨', 1000, 'ton', 'tonne', 'metric ton', '公吨'),
    u('ton', 'US tons', '美吨', 907.18474, 't', 'tons', 'short ton', 'US ton'),
    u('jin', 'Jin', '斤', 0.5, 'kg', '市斤'),
    u('liang', 'Liang', '两', 0.05, 'g'),
  ] },
  { id: 'length', name: L('Length', '长度'), start: ['10', 'ft'], units: [
    u('m', 'Meters', '米', 1, 'ft', 'meter', 'metre', 'meters', '公尺'),
    u('ft', 'Feet', '英尺', 0.3048, 'm', 'foot', '呎', "'", '′', '’'),
    u('cm', 'Centimeters', '厘米', 0.01, 'in', 'centimeter', 'centimeters', 'centimetre', '公分'),
    u('in', 'Inches', '英寸', 0.0254, 'mm', 'inch', '"', '″', '”', '寸'),
    u('mm', 'Millimeters', '毫米', 0.001, 'ftin', 'millimeter', 'millimeters', 'millimetre'),
    u('km', 'Kilometers', '公里', 1000, 'mi', 'kilometer', 'kilometers', 'kilometre', 'kms', '千米'),
    u('mi', 'Miles', '英里', 1609.344, 'km', 'mile'),
    u('yd', 'Yards', '码', 0.9144, 'm', 'yard', 'yds'),
    u('nmi', 'Nautical miles', '海里', 1852, 'km', 'nautical mile'),
    u('li', 'Li', '里', 500, 'km', '华里'),
    u('mil', 'Mils (thou)', '密耳', 0.0000254, 'mm', 'mils', 'thou'),
  ] },
  { id: 'temperature', name: L('Temperature', '温度'), start: ['72', 'f'], min: 0, units: [
    { ...u('c', 'Celsius', '摄氏度', 1, 'f', '°c', '℃', 'centigrade'), toBase: (x) => x + 273.15, fromBase: (k) => tidy(k - 273.15) },
    { ...u('f', 'Fahrenheit', '华氏度', 1, 'c', '°f', '℉'), toBase: (x) => (x + 459.67) * 5 / 9, fromBase: (k) => tidy(k * 9 / 5 - 459.67) },
    u('k', 'Kelvin', '开尔文', 1, 'c', 'K'),
  ] },
  { id: 'volume', name: L('Volume', '体积'), start: ['1', 'gal'], units: [
    u('l', 'Liters', '升', 1, 'gal', 'liter', 'litre', 'liters', '公升'),
    u('ml', 'Milliliters', '毫升', 0.001, 'floz', 'milliliter', 'milliliters', 'millilitre', 'cc'),
    u('gal', 'US gallons', '美制加仑', 3.785411784, 'l', 'gallon', 'gallons', '加仑'),
    u('qt', 'US quarts', '夸脱', 0.946352946, 'l', 'quart', 'quarts'),
    u('pt', 'US pints', '美制品脱', 0.473176473, 'ml', 'pint', 'pints', '品脱'),
    u('cup', 'US cups', '杯（美制）', 0.2365882365, 'ml', 'cups', 'c', '杯'),
    u('floz', 'US fluid ounces', '美制液盎司', 0.0295735295625, 'ml', 'fl oz', 'fluid ounce', 'fluid ounces', 'oz', '液盎司'),
    u('tbsp', 'Tablespoons', '汤匙', 0.01478676478125, 'ml', 'tablespoon', 'T', '大勺'),
    u('tsp', 'Teaspoons', '茶匙', 0.00492892159375, 'ml', 'teaspoon', '小勺'),
    u('ukgal', 'UK gallons', '英制加仑', 4.54609, 'l', 'uk gallon', 'imperial gallon', 'imperial gallons'),
    u('ukpt', 'UK pints', '英制品脱', 0.56826125, 'ml', 'uk pint', 'imperial pint'),
    u('m3', 'Cubic meters', '立方米', 1000, 'ft3', 'm³', 'cubic meter', 'cubic meters'),
    u('ft3', 'Cubic feet', '立方英尺', 28.316846592, 'm3', 'ft³', 'cubic foot', 'cu ft'),
    u('yd3', 'Cubic yards', '立方码', 764.554857984, 'm3', 'yd³', 'cubic yard', 'cu yd'),
  ] },
  { id: 'area', name: L('Area', '面积'), start: ['1000', 'ft2'], units: [
    u('m2', 'Square meters', '平方米', 1, 'ft2', 'm²', 'sqm', 'sq m', 'square meters', 'square meter', '平米', '平'),
    u('ft2', 'Square feet', '平方英尺', 0.09290304, 'm2', 'ft²', 'sqft', 'sq ft', 'square foot', '平方呎'),
    u('ac', 'Acres', '英亩', 4046.8564224, 'ha', 'acre'),
    u('ha', 'Hectares', '公顷', 10000, 'ac', 'hectare'),
    u('km2', 'Square kilometers', '平方公里', 1e6, 'mi2', 'km²', 'sq km', 'square kilometers', '平方千米'),
    u('mi2', 'Square miles', '平方英里', 2589988.110336, 'km2', 'mi²', 'sq mi', 'square mile'),
    u('yd2', 'Square yards', '平方码', 0.83612736, 'm2', 'yd²', 'sq yd'),
    u('in2', 'Square inches', '平方英寸', 0.00064516, 'cm2', 'in²', 'sq in'),
    u('cm2', 'Square centimeters', '平方厘米', 0.0001, 'in2', 'cm²', 'sq cm'),
    u('mu', 'Mu', '亩', 10000 / 15, 'm2'),
  ] },
  { id: 'speed', name: L('Speed', '速度'), start: ['60', 'mph'], units: [
    u('kmh', 'Kilometers per hour', '公里/小时', 1 / 3.6, 'mph', 'km/h', 'kph', '千米/小时', '时速'),
    u('mph', 'Miles per hour', '英里/小时', 0.44704, 'kmh', 'mi/h'),
    u('ms', 'Meters per second', '米/秒', 1, 'kmh', 'm/s'),
    u('kn', 'Knots', '节', 1852 / 3600, 'kmh', 'knot', 'kt', 'kts'),
    u('fts', 'Feet per second', '英尺/秒', 0.3048, 'ms', 'ft/s', 'fps'),
  ] },
  { id: 'fuel', name: L('Fuel economy', '油耗'), start: ['30', 'mpg'], positive: true, units: [
    { ...u('l100', 'Liters per 100 km', '升/百公里', 1, 'mpg', 'l/100km', 'l/100 km'), toBase: (x) => 100 / x, fromBase: (x) => 100 / x },
    u('mpg', 'Miles per US gallon', '英里/美制加仑', 1.609344 / 3.785411784, 'l100', 'mi/gal'),
    u('kml', 'Kilometers per liter', '公里/升', 1, 'l100', 'km/l'),
    u('ukmpg', 'Miles per UK gallon', '英里/英制加仑', 1.609344 / 4.54609, 'l100', 'uk mpg'),
  ] },
  { id: 'data', name: L('Data size', '数据大小'), start: ['1', 'gb'], units: [
    u('byte', 'Bytes', '字节', 1, 'kb', 'B', 'byte'),
    u('kb', 'Kilobytes (1000)', 'KB（1000）', 1e3, 'mb', 'KB', 'kilobyte', 'kilobytes'),
    u('mb', 'Megabytes (1000)', 'MB（1000）', 1e6, 'mib', 'MB', 'megabyte', 'megabytes'),
    u('gb', 'Gigabytes (1000)', 'GB（1000）', 1e9, 'gib', 'GB', 'gigabyte', 'gigabytes', 'gig', 'gigs'),
    u('tb', 'Terabytes (1000)', 'TB（1000）', 1e12, 'tib', 'TB', 'terabyte', 'terabytes'),
    u('kib', 'Kibibytes (1024)', 'KiB（1024）', 1024, 'kb', 'KiB'),
    u('mib', 'Mebibytes (1024)', 'MiB（1024）', 1024 ** 2, 'mb', 'MiB'),
    u('gib', 'Gibibytes (1024)', 'GiB（1024）', 1024 ** 3, 'gb', 'GiB'),
    u('tib', 'Tebibytes (1024)', 'TiB（1024）', 1024 ** 4, 'tb', 'TiB'),
    u('bit', 'Bits', '比特', 1 / 8, 'byte'),
    u('mbit', 'Megabits', '兆比特', 125000, 'mb', 'Mb', 'megabit'),
    u('gbit', 'Gigabits', '吉比特', 125e6, 'gb', 'Gb', 'gigabit'),
  ] },
  { id: 'pressure', name: L('Pressure', '压力'), start: ['32', 'psi'], units: [
    u('psi', 'PSI', '磅/平方英寸', 6894.757293168361, 'bar'),
    u('bar', 'Bar', '巴', 1e5, 'psi'),
    u('kpa', 'Kilopascals', '千帕', 1000, 'psi', 'kPa'),
    u('hpa', 'Hectopascals (mbar)', '百帕', 100, 'inhg', 'hPa', 'mbar'),
    u('mpa', 'Megapascals', '兆帕', 1e6, 'psi', 'MPa', 'megapascal', 'N/mm2', 'N/mm²'),
    u('pa', 'Pascals', '帕斯卡', 1, 'psi', 'Pa', 'pascal'),
    u('atm', 'Atmospheres', '标准大气压', 101325, 'kpa', 'atmosphere'),
    u('mmhg', 'mmHg', '毫米汞柱', 133.322387415, 'kpa', 'mm Hg'),
    u('inhg', 'inHg', '英寸汞柱', 3386.388640341, 'hpa', 'in Hg'),
  ] },
  // Torque comes before energy, so that ft-lb is read as a torque first.
  { id: 'torque', name: L('Torque', '扭矩'), start: ['50', 'lbft'], units: [
    u('nm', 'N·m', 'N·m', 1, 'lbft', 'Nm', 'N m', 'N-m', 'N*m', 'newton meter', 'newton metre', 'newton-meter', 'newton-metre', '牛米', '牛·米', '牛顿米'),
    u('lbft', 'lb-ft', 'lb-ft', 1.3558179483314, 'nm', 'lb ft', 'lb·ft', 'lbft', 'lbf-ft', 'lbf·ft', 'lbf ft', 'pound-feet', 'pound feet', 'pound-foot', 'ft-lb', 'ft lb', 'ft·lb', 'ftlb', 'ft-lbf', 'ft·lbf', 'ft lbf', 'ft-lbs', 'ft lbs', 'foot-pound', 'foot pound', 'foot-pounds', '英尺磅', '磅英尺'),
    u('lbin', 'lb-in', 'lb-in', 1.3558179483314 / 12, 'nm', 'lb in', 'lb·in', 'lbf-in', 'lbf·in', 'in-lb', 'in lb', 'in·lb', 'in-lbs', 'in lbs', 'inch-pound', 'inch pound', 'inch-pounds', '英寸磅', '磅英寸'),
    u('kgm', 'kgf·m', 'kgf·m', 9.80665, 'nm', 'kgf-m', 'kgf m', 'kg·m', 'kg-m', 'kgm', '公斤米', '千克力米'),
  ] },
  { id: 'flow', name: L('Flow', '流量'), start: ['30', 'gpm'], units: [
    u('lmin', 'L/min', '升/分钟', 1, 'gpm', 'lpm', 'l/m', 'liters per minute', 'litres per minute', 'liter per minute', '升每分钟', '每分钟升'),
    u('gpm', 'US gal/min', '美制加仑/分钟', 3.785411784, 'lmin', 'gal/min', 'gallons per minute', 'gallon per minute', '加仑/分钟', '加仑每分钟'),
    u('cfm', 'ft³/min', '立方英尺/分钟', 28.316846592, 'm3h', 'CFM', 'ft3/min', 'cu ft/min', 'cubic feet per minute', '立方英尺每分钟'),
    u('m3h', 'm³/h', '立方米/小时', 1000 / 60, 'cfm', 'm3/h', 'm3/hr', 'cmh', 'cubic meters per hour', 'cubic metres per hour', '立方米每小时', '方/小时'),
    u('ls', 'L/s', '升/秒', 60, 'gpm', 'l/s', 'lps', 'liters per second', 'litres per second', '升每秒'),
  ] },
  { id: 'density', name: L('Density', '密度'), start: ['150', 'lbft3'], units: [
    u('kgm3', 'kg/m³', 'kg/m³', 1, 'lbft3', 'kg/m3', 'kilograms per cubic meter', '千克/立方米', '公斤/立方米', '千克每立方米'),
    u('lbft3', 'lb/ft³', 'lb/ft³', 0.45359237 / 0.028316846592, 'kgm3', 'lb/ft3', 'lbs/ft3', 'lb/cu ft', 'pcf', 'pounds per cubic foot', '磅/立方英尺', '磅每立方英尺'),
    u('gcm3', 'g/cm³', 'g/cm³', 1000, 'lbft3', 'g/cm3', 'g/cc', 'g/ml', 'kg/l', 'grams per cubic centimeter', '克/立方厘米', '克每立方厘米'),
    u('lbyd3', 'lb/yd³', 'lb/yd³', 0.45359237 / 0.764554857984, 'kgm3', 'lb/yd3', 'lbs/yd3', 'pounds per cubic yard', '磅/立方码'),
  ] },
  { id: 'energy', name: L('Energy', '能量'), start: ['500', 'kcal'], units: [
    u('kj', 'Kilojoules', '千焦', 1000, 'kcal', 'kJ', 'kilojoule'),
    u('kcal', 'Kilocalories (food calories)', '千卡（大卡）', 4184, 'kj', 'calories', 'calorie', 'Cal', '大卡', '千卡', '卡路里'),
    u('kwh', 'Kilowatt-hours', '千瓦时（度）', 3.6e6, 'kj', 'kWh', '度电', '千瓦时'),
    u('btu', 'BTU', '英热单位', 1055.05585262, 'kj', 'BTUs'),
    u('j', 'Joules', '焦耳', 1, 'cal', 'J', 'joule'),
    u('cal', 'Small calories', '卡', 4.184, 'j'),
    u('ftlb', 'Foot-pounds', '英尺磅', 1.3558179483314, 'j', 'ft lb', 'ft-lb'),
  ] },
  { id: 'power', name: L('Power', '功率'), start: ['200', 'hp'], units: [
    u('kw', 'Kilowatts', '千瓦', 1000, 'hp', 'kW', 'kilowatt'),
    u('hp', 'Horsepower', '英制马力', 745.69987158227, 'kw', 'bhp', '马力'),
    u('ps', 'Metric horsepower', '公制马力', 735.49875, 'kw', 'PS', 'cv'),
    u('w', 'Watts', '瓦', 1, 'btuh', 'W', 'watt'),
    u('btuh', 'BTU per hour', '英热单位/小时', 0.29307107017, 'w', 'btu/h', 'btu/hr'),
  ] },
  { id: 'angle', name: L('Angle', '角度'), start: ['180', 'deg'], units: [
    u('deg', 'Degrees', '度', 1, 'rad', '°', 'degree'),
    u('rad', 'Radians', '弧度', 180 / Math.PI, 'deg', 'radian'),
    u('turn', 'Full turns', '圈', 360, 'deg', 'turns'),
    u('grad', 'Gradians', '百分度', 0.9, 'deg', 'gon'),
    u('arcmin', 'Arcminutes', '角分', 1 / 60, 'deg'),
    u('arcsec', 'Arcseconds', '角秒', 1 / 3600, 'deg'),
  ] },
];

const FEET_INCHES = /^(\d+)\s*(?:'|′|’|ft|feet|foot|英尺)(?:-|\s*)(\d+\s+\d+\/[1-9]\d*|\d+\/[1-9]\d*|\d+(?:\.\d+)?)\s*(?:"|″|”|''|in|inch|inches|英寸)?$/i;
/** On a drawing 5-3/8" is five and three eighths. Without the inch mark it is a subtraction. */
const joinFractions = (s) => s.replace(/(\d)-(\d+\/\d+)(?=\s*(?:"|″|”|''|in\b|inch|英寸|寸))/gi, '$1 $2');

/** 5'11" and 7 ft 5 3/8 in as feet, or null. */
export function parseFeetInches(text) {
  const s = joinFractions(plainDigits(text).trim()), m = s.match(FEET_INCHES);
  // 100 ft3 is a volume, though 5ft3 is a height.
  if (m && /\sft[23]$/i.test(s) || /^\d{2,}ft[23]$/i.test(s)) return null;
  return m ? Number(m[1]) + (m[2].includes('/') ? parseNumber(m[2]) : Number(m[2])) / 12 : null;
}

function feetAndInches(metres) {
  const inches = Math.round(Math.abs(metres) / 0.0254 * 100) / 100;
  const rest = formatNumber(Math.round((inches % 12) * 100) / 100);
  return `${metres < 0 ? '-' : ''}${Math.floor(inches / 12)} ft${rest === '0' ? '' : ` ${rest} in`}`;
}

// The finest mark on the ruler: 8, 16 or 32 to the inch.
let marks = 16;
export const setMarks = (n) => { marks = [8, 16, 32].includes(n) ? n : 16; };
/** Metres as the nearest mark on a ruler, saying how far off that is. Lengths too small for any mark stay in decimals. */
export function toRuler(metres, perInch = marks) {
  const inches = metres / 0.0254, n = Math.round(Number((Math.abs(inches) * perInch).toPrecision(12)));
  if ((!n && metres) || Math.abs(inches) > 1e9) { const { shown, exact } = present(inches); return { shown: `${shown} in`, ...(exact && { exact: `${exact} in` }) }; }
  const feet = Math.floor(n / perInch / 12), whole = Math.floor(n / perInch) % 12;
  let above = n % perInch, below = perInch;
  while (above && above % 2 === 0) { above /= 2; below /= 2; }
  const size = [whole || '', above ? `${above}/${below}` : ''].filter(Boolean).join(' ');
  const shown = (metres < 0 ? '-' : '') + ([feet && `${feet} ft`, size && `${size} in`].filter(Boolean).join(' ') || '0 in');
  const off = Number((n / perInch * 25.4 - Math.abs(metres) * 1000).toFixed(9));
  if (!off) return { shown };
  const by = Math.abs(off) < 0.005 ? present(Math.abs(off)).shown : String(roundTo(Math.abs(off), 2));
  return { shown, off: { ...(off > 0 ? L('{0} mm longer than the original', '比原值长 {0} 毫米') : L('{0} mm shorter than the original', '比原值短 {0} 毫米')), args: [by] } };
}

/** Leaves out lines that only repeat the headline, such as 1 Inch under 1 in. */
function withoutRepeats([lead, ...others]) {
  const same = (o) => {
    if (lead.id === FEET) {
      const [, feet, inches] = lead.shown.match(/^-?(?:(\S+) ft)?(?: ?(.+) in)?$/);
      const size = o.id === 'in' && !feet ? inches : o.id === 'ft' && !inches ? feet : undefined;
      return size !== undefined && Math.abs(Number(o.shown)) === parseNumber(size);
    }
    return o.id === FEET && (lead.id === 'ft' ? !o.value.includes('in') : lead.id === 'in' && /^-?0 ft/.test(o.value));
  };
  return [lead, ...others.filter((o) => !same(o))];
}

/** A size of number that is easy to take in. */
const sensible = (o) => { const n = Math.abs(Number(o.value)); return n >= 0.05 && n < 1e4; };
/** Units that only people who read Chinese are likely to want. */
const CHINESE = new Set(['jin', 'liang', 'mu']);
const EVERYDAY = {
  weight: ['kg', 'lb', 'jin', 'oz', 'g', 'st'], length: ['m', 'cm', 'ft', 'in', 'km', 'mi'], temperature: ['c', 'f'], volume: ['ml', 'l', 'cup', 'floz', 'gal', 'tbsp'], area: ['m2', 'ft2', 'ac', 'mu', 'ha'],
  speed: ['kmh', 'mph', 'ms', 'kn'], fuel: ['l100', 'mpg', 'kml', 'ukmpg'], data: ['mb', 'gb', 'kb', 'mib', 'gib'], pressure: ['psi', 'bar', 'kpa', 'mpa', 'atm'], torque: ['nm', 'lbft', 'lbin'], flow: ['lmin', 'gpm', 'cfm', 'm3h', 'ls'], density: ['kgm3', 'lbft3', 'gcm3'], energy: ['kcal', 'kj', 'kwh', 'btu'], power: ['kw', 'hp', 'w', 'ps'], angle: ['deg', 'rad', 'turn', 'grad'],
};
/** Concrete, soil and rooms: nobody measures those in cups. */
const BULK = ['ft3', 'yd3', 'm3', 'l'];
/** Film and coatings. */
const THIN = ['mm', 'in', 'cm'];
const usualUnits = (id, inputs, lead) => (id === 'length' && inputs.unit === 'mil' ? THIN : id === 'volume' && [inputs.unit, lead.id].some((x) => x !== 'l' && BULK.includes(x)) ? BULK : EVERYDAY[id] ?? []);
const converter = ({ id, name, start, units, min, positive }) => ({
  id, name, category: 'units', keywords: units.flatMap((x) => x.aliases),
  units: units.map((x) => option(x.id, x.label)),
  targets: [...units.map((x) => option(x.id, x.label)), ...(id === 'length' ? [option(FEET, feetLabel)] : [])],
  pairOf: (unit) => units.find((x) => x.id === unit).pair,
  /** How two units line up on the tape: forward turns the first into the second, back the reverse. */
  scale({ unit, to }) {
    const [a, b] = [unit, to].map((u) => units.find((x) => x.id === (u === FEET ? 'in' : u)));
    return { forward: (x) => b.fromBase(a.toBase(x)), back: (y) => a.fromBase(b.toBase(y)), min: min === undefined ? 0 : a.fromBase(min) };
  },
  /** The outputs worth showing beside the headline, best first. */
  everyday(outputs, inputs, chinese = false) {
    const known = outputs.filter((o, i) => i === 0 || chinese || !CHINESE.has(o.id));
    const wanted = usualUnits(id, inputs, outputs[0]).map((x) => known.find((o) => o.id === x)).filter((o) => o && o !== outputs[0] && o.id !== inputs.unit)
      // Nobody counts ounces past ten pounds.
      .filter((o) => !(o.id === 'oz' && Math.abs(Number(o.value)) > 159.999));
    if (outputs[0].id === FEET) return ['in', 'm', 'cm', 'ft'].map((x) => outputs.find((o) => o.id === x)).filter((o) => o && o.id !== inputs.unit && sensible(o));
    const inFeet = id === 'length' && !['ft', 'in'].includes(inputs.unit) && outputs.find((o) => o.id === FEET && !/^-?0 ft/.test(o.value) && parseInt(o.value, 10) < 1000);
    const picked = wanted.filter(sensible);
    return [...(inFeet ? [inFeet] : []), ...picked, ...(picked.length < 2 ? wanted.filter((o) => !picked.includes(o)).slice(0, 2 - picked.length) : [])];
  },
  read: (value) => (id === 'length' && parseFeetInches(value)) || parseNumber(value),
  fields: [
    { id: 'value', type: 'number', label: L('Amount', '数值'), def: start[0] },
    { id: 'unit', type: 'select', label: L('Unit', '单位'), def: start[1], options: units.map((x) => option(x.id, x.label)) },
  ],
  run({ value, unit, to }) {
    if (blank(value)) return [];
    const from = units.find((x) => x.id === unit);
    const feet = id === 'length' ? parseFeetInches(value) : null;
    const amount = feet ?? parseNumber(value);
    if (positive && amount <= 0) throw new ToolError('Enter an amount that is more than zero.', '请输入大于零的数值。');
    const base = (feet === null ? from : units.find((x) => x.id === 'ft')).toBase(amount);
    if (base < min) throw new ToolError('That’s below absolute zero (−273.15 °C, −459.67 °F).', '低于绝对零度（−273.15 °C，−459.67 °F）。');
    const first = to && to !== unit ? to : from.pair;
    const ordered = [...units].sort((a, b) => (b.id === first) - (a.id === first));
    const outputs = ordered.filter((x) => x !== from || feet !== null).map((x) => ({ id: x.id, label: x.label, value: formatNumber(x.fromBase(base)), ...present(x.fromBase(base), { temperature: id === 'temperature' }) }));
    // 6 mil to mm asks for the thickness itself: 0.1524, where 0.152 will do beside other units.
    if (unit === 'mil' && to === outputs[0]?.id) { const n = Number(outputs[0].value), shown = present(Number(n.toPrecision(4))); outputs[0].shown = shown.exact ?? shown.shown; if (outputs[0].exact === outputs[0].shown) delete outputs[0].exact; }
    if (id === 'length') outputs.splice(first === FEET ? 0 : 1, 0, { id: FEET, label: feetLabel, value: feetAndInches(base), ...(first === FEET && toRuler(base)) });
    return id === 'length' && outputs.length ? withoutRepeats(outputs) : outputs;
  },
});

export const unitTools = measures.map(converter);

/** Splits the outputs under a converter's headline into the four to show and the rest, in the order everyday() prefers. */
export function byImportance(tool, outputs, inputs, chinese) {
  if (!outputs.length) return { main: [], more: [] };
  const others = outputs.slice(1).filter((o) => o.id !== inputs.unit), first = tool.everyday(outputs, inputs, chinese), usual = usualUnits(tool.id, inputs, outputs[0] ?? {});
  const rank = (o) => {
    if (CHINESE.has(o.id)) return chinese ? 0 : 9;
    if (o.id === 'mil') return 8;
    if (first.includes(o) && (o.id === FEET || sensible(o))) return 1 + first.indexOf(o) / 10;
    if (usual.includes(o.id) && Math.abs(Number(o.value)) >= 0.05) return 2;
    return sensible(o) ? 3 : usual.includes(o.id) ? 4 : 5;
  };
  const ranked = others.map((o) => [rank(o), o]).sort((a, b) => a[0] - b[0]).map(([, o]) => o);
  return { main: ranked.slice(0, 4), more: ranked.slice(4) };
}

/** Whom a length is usually for depends on its size, so these are picked by hand. */
const TARGETS = { ft: ['m', 'cm', 'in', 'yd'], in: ['cm', 'mm', 'ft', 'm'], yd: ['m', 'ft', 'in', 'cm'], mi: ['km', 'm', 'ft', 'yd'], m: ['ft', 'in', 'cm', 'yd'], cm: ['in', 'ft', 'mm', 'm'], mm: ['in', 'cm', 'ft', 'm'], km: ['mi', 'm', 'ft', 'yd'], nmi: ['km', 'mi', 'm', 'ft'], li: ['km', 'mi', 'm', 'ft'], mil: THIN };
/** The units people turn this one into, the most common first, at most four. */
export function targetsOf(tool, unit) {
  const { units } = measures.find((m) => m.id === tool), pair = units.find((x) => x.id === unit).pair;
  if (tool === 'length') return TARGETS[unit];
  const usual = usualUnits(tool, { unit }, { id: pair }).filter((id) => !CHINESE.has(id));
  return [...new Set([pair, ...usual, ...units.map((x) => x.id)])].filter((id) => id !== unit && !CHINESE.has(id)).slice(0, 4);
}

/** Everything a unit is called, in English and Chinese. */
export const namesOf = (tool, unit) => measures.find((m) => m.id === tool).units.find((x) => x.id === unit).aliases;

const aliasIndex = measures.flatMap((m) => m.units.flatMap((x) => x.aliases.map((alias) => ({ tool: m.id, unit: x.id, alias }))));
/** Every English name that is written out in words, with its plural. Not symbols such as psi and mbar: letters don't go missing from those. */
export const unitNames = () => [...new Set(aliasIndex.filter(({ alias, unit }) => alias !== unit && unit !== 'mil' && alias !== 'mbar' && /^[a-z]{3,}(?:[ -][a-z]+)*$/i.test(alias) && /[a-z]{4}|^bar$/i.test(alias)).flatMap(({ alias: s }) => {
  const name = /^[A-Z][a-z]/.test(s) ? s.toLowerCase() : s;
  return /[a-z]{3,}[a-rt-z]$/.test(name) && findUnits(`${name}s`).length ? [name, `${name}s`] : [name];
}))];
export function findUnits(word) {
  const exact = aliasIndex.filter((a) => a.alias === word);
  // MB and Mb differ only by case, so an exact match settles data sizes.
  if (exact.some((a) => a.tool === 'data')) return exact.filter((a) => a.tool === 'data');
  const lower = word.toLowerCase();
  const all = [...exact, ...aliasIndex.filter((a) => a.alias.toLowerCase() === lower)];
  if (!all.length && /[a-z]{4,}s$/i.test(word)) return findUnits(word.slice(0, -1));
  return all.filter((a, i) => all.findIndex((b) => b.tool === a.tool) === i);
}

const INTO = String.raw`\s*(?:\s(?:to|in|as|into)\s|=|->|→|转换成|转换为|换成|转成|等于多少|是多少|转|到)\s*`;
const QUANTITY = new RegExp(String.raw`^(${NUMBER_SOURCE})\s*([^\d\s].*?)(?:${INTO}(.*))?$`, 'i'), HEIGHT_INTO = new RegExp(`^(.+)${INTO}(.*)$`, 'i');

/** Reads "150 lb", "8 oz to ml" or 5'11" and returns every reading, likeliest first. */
export function readQuantity(text) {
  const s = joinFractions(plainDigits(text).trim());
  // Whole feet and inches are nearly always a height, which the rest of the world gives in centimeters. Fractions of an inch come off a ruler, whose other side is in millimeters.
  const usual = (size) => (size.includes('/') ? 'mm' : 'cm');
  if (parseFeetInches(s) !== null) return [{ tool: 'length', inputs: { value: s, unit: 'ft', to: usual(s) } }];
  const height = s.match(HEIGHT_INTO);
  if (height && parseFeetInches(height[1]) !== null) {
    const to = height[2] ? findUnits(height[2].trim()).find((x) => x.tool === 'length')?.unit : usual(height[1]);
    return to ? [{ tool: 'length', inputs: { value: height[1], unit: 'ft', to } }] : [];
  }
  const m = s.match(QUANTITY);
  if (!m) return [];
  const targets = m[3] ? findUnits(m[3].trim()) : [];
  const readings = findUnits(m[2].trim()).map(({ tool, unit }) => {
    const to = targets.find((x) => x.tool === tool)?.unit;
    return { tool, inputs: { value: m[1], unit, ...(to && { to }) } };
  });
  const matching = readings.filter((r) => r.inputs.to);
  if (matching.length || !targets.length) return matching.length ? matching : readings;
  // 10k to miles is a run, not a temperature.
  const km = /^k$/i.test(m[2].trim()) && targets.find((x) => x.tool === 'length');
  return km ? [{ tool: 'length', inputs: { value: m[1], unit: 'km', to: km.unit } }] : [];
}
/** What a question asks to turn one thing into, when both are written out: [amount with its unit, target], or null. */
export function splitTarget(text) {
  const m = joinFractions(plainDigits(text).trim()).match(HEIGHT_INTO);
  return m && m[2].trim() ? [m[1].trim(), m[2].trim()] : null;
}
/** The first unit of an amount such as 5 m or 5'11", or null. */
export function unitIn(amount) {
  if (parseFeetInches(amount) !== null) return 'ft';
  const m = amount.match(QUANTITY);
  return (m && !m[3] && findUnits(m[2].trim())[0]?.unit) ?? null;
}

/** One length, for sums with several: { unit, each, metres }, or { amount } when it is only a number. Null for anything else. */
export function readLength(text) {
  const s = joinFractions(plainDigits(text).trim());
  if (new RegExp(`^${NUMBER_SOURCE}$`, 'i').test(s)) return { amount: parseNumber(s) };
  const feet = parseFeetInches(s), m = s.match(new RegExp(`^(${NUMBER_SOURCE})\\s*([^\\d\\s].*)$`, 'i'));
  const id = feet === null ? m && findUnits(m[2]).find((x) => x.tool === 'length')?.unit : 'ft';
  if (!id) return null;
  const each = measures.find((x) => x.id === 'length').units.find((x) => x.id === id).toBase(1);
  return { unit: id, each, metres: (feet ?? parseNumber(m[1])) * each };
}

const cups = { cup: 1, tbsp: 1 / 16, tsp: 1 / 48, ml: 1 / 236.5882365 };
const grams = { g: 1, oz: 28.349523125, lb: 453.59237 };
// Grams in one US cup, after King Arthur Baking's ingredient weight chart.
const ingredients = [
  ['flour', L('All-purpose flour', '中筋面粉'), 120], ['bread', L('Bread flour', '高筋面粉'), 120],
  ['sugar', L('Granulated sugar', '白砂糖'), 198], ['brown', L('Brown sugar, packed', '红糖（压实）'), 213],
  ['icing', L('Powdered sugar', '糖粉'), 113], ['butter', L('Butter', '黄油'), 226],
  ['oil', L('Vegetable oil', '植物油'), 198], ['honey', L('Honey', '蜂蜜'), 336],
  ['milk', L('Milk', '牛奶'), 227], ['water', L('Water', '水'), 237], ['oats', L('Rolled oats', '燕麦片'), 89],
  ['cocoa', L('Cocoa powder', '可可粉'), 84], ['rice', L('Rice, uncooked', '生米'), 198], ['salt', L('Table salt', '食盐'), 288],
];
const perCup = (ingredient) => ingredients.find(([v]) => v === ingredient)[2];
const cookingUnits = [['g', L('Grams', '克')], ['cup', L('US cups', '杯（美制）')], ['tbsp', L('Tablespoons', '汤匙')], ['tsp', L('Teaspoons', '茶匙')], ['oz', L('Ounces', '盎司')], ['lb', L('Pounds', '磅')], ['ml', L('Milliliters', '毫升')]];

export const cooking = {
  id: 'cooking', name: L('Cups to grams', '烘焙换算'), category: 'units',
  keywords: ['cooking', 'baking', 'recipe', 'flour', 'sugar', 'butter', '面粉', '做饭', '杯', '克'],
  note: L('Weights are typical. Brand and how tightly you pack the cup can shift them by 10% or more.', '重量为常见值，品牌和压实程度可能带来 10% 以上的差异。'),
  fields: [
    { id: 'value', type: 'number', label: L('Amount', '数值'), def: '1' },
    { id: 'unit', type: 'select', label: L('Unit', '单位'), def: 'cup', options: cookingUnits.map(([v, l]) => option(v, unitLabel(v, l.en, l.zh))) },
    { id: 'ingredient', type: 'segment', label: L('Ingredient', '食材'), def: 'flour', options: ingredients.map(([v, l]) => option(v, l)) },
  ],
  units: cookingUnits.map(([v, l]) => option(v, unitLabel(v, l.en, l.zh))),
  pairOf: (unit) => (unit in grams ? 'cup' : 'g'),
  scale({ unit, to, ingredient }) {
    const weigh = (u) => (u in grams ? grams[u] : cups[u] * perCup(ingredient));
    return { forward: (x) => x * weigh(unit) / weigh(to), back: (y) => y * weigh(to) / weigh(unit), min: 0 };
  },
  everyday: (outputs, { unit }) => ['g', 'oz', 'cup', 'tbsp', 'ml'].map((x) => outputs.find((o) => o.id === x)).filter((o) => o && o !== outputs[0] && o.id !== unit),
  read: parseNumber,
  run(inputs) {
    const { value, unit } = inputs;
    if (blank(value)) return [];
    const amount = parseNumber(value), first = inputs.to && inputs.to !== unit ? inputs.to : this.pairOf(unit);
    const show = (n) => formatNumber(Number(n.toPrecision(3)));
    return cookingUnits.filter(([v]) => v !== unit).sort((a, b) => (b[0] === first) - (a[0] === first))
      .map(([v, l]) => ({ id: v, label: unitLabel(v, l.en, l.zh), value: show(this.scale({ ...inputs, to: v }).forward(amount)) }));
  },
};
