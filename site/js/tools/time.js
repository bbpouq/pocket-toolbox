import { L, ToolError, parseNumber, blank, option } from './kit.js';

const DAY = 86400000;
export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const formats = new Map();
/** Milliseconds that a zone's wall clock is ahead of UTC at a given moment. */
function offsetAt(ms, zone) {
  if (!formats.has(zone)) formats.set(zone, new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', era: 'short', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const p = Object.fromEntries(formats.get(zone).formatToParts(ms).map((x) => [x.type, x.value]));
  const wall = new Date(0);
  wall.setUTCFullYear(p.era === 'BC' ? 1 - p.year : p.year, p.month - 1, p.day);
  wall.setUTCHours(p.hour, p.minute, p.second);
  return wall.getTime() - Math.floor(ms / 1000) * 1000;
}
const wallIn = (ms, zone, end) => new Date(ms + offsetAt(ms, zone)).toISOString().slice(0, end).replace('T', ' ');

/** Every moment at which a zone's clocks read `wall`: none in a spring gap, two in an autumn overlap. */
function momentsOf(wall, zone) {
  const guesses = new Set([wall - DAY, wall + DAY].map((ms) => wall - offsetAt(ms, zone)));
  return [...guesses].filter((ms) => ms + offsetAt(ms, zone) === wall).sort((a, b) => a - b);
}

const WALL = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
/** "2026-12-26" or "2026-12-26 18:06[:00]" as clock time in UTC milliseconds, or null. */
function readWall(text) {
  const m = String(text).trim().replace(/\//g, '-').match(WALL);
  if (!m) return null;
  const [y, mo, d, h = 0, mi = 0, s = 0] = m.slice(1).map((x) => (x === undefined ? undefined : Number(x)));
  const date = new Date(Date.UTC(2000, mo - 1, d, h, mi, s));
  date.setUTCFullYear(y, mo - 1, d);
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && h < 24 && mi < 60 && s < 60 ? date.getTime() : null;
}
export const isDate = (text) => readWall(text) !== null;

function firstMoment(wall, zone) {
  const [ms] = momentsOf(wall, zone);
  if (ms === undefined) throw new ToolError('That time was skipped there: the clocks jumped forward over it.', '该时刻不存在：当地时钟因夏令时向前跳过了它。');
  return ms;
}

/** What a zone's clocks read at a moment, as "2026-12-26 18:06". */
export const clockAt = (ms, zone) => wallIn(ms, zone, 16);
/** The moment a zone's clocks read a time such as "2026-12-26T18:06". */
export const momentAt = (when, zone) => firstMoment(readWall(when), zone);

const timestamp = {
  id: 'timestamp', name: L('Unix timestamps', 'Unix 时间戳'), category: 'time', keywords: ['epoch', 'unix', 'posix', 'date', '时间戳'],
  fields: [{ id: 'value', type: 'text', label: L('Timestamp or date', '时间戳或日期'), def: () => String(Math.floor(Date.now() / 1000)), mono: true, hint: L('1700000000, or 2026-12-26 18:06 in your time', '1700000000，或本地时间 2026-12-26 18:06') }],
  run({ value }) {
    if (blank(value)) return [];
    const s = value.trim(), zone = localZone();
    let ms;
    if (/^-?\d+(\.\d+)?$/.test(s)) {
      const n = Number(s), size = Math.abs(n);
      // Seconds until the year 5138, then milliseconds, microseconds, nanoseconds.
      ms = Math.floor(size < 1e11 ? n * 1000 : size < 1e14 ? n : size < 1e17 ? n / 1e3 : n / 1e6);
    } else {
      const wall = readWall(s);
      ms = wall !== null ? firstMoment(wall, zone) : /^\d{4}-\d\d-\d\dT.*(Z|[-+]\d\d:?\d\d)$/i.test(s) ? Date.parse(s) : NaN;
    }
    if (!(Math.abs(ms) <= 8.64e15 - DAY)) throw new ToolError('I can’t read that. Try a timestamp such as 1700000000 or a date such as 2026-12-26 18:06.', '无法识别。可输入 1700000000 这样的时间戳，或 2026-12-26 18:06 这样的日期。');
    return [
      { label: L(`Your time (${zone})`, `本地时间（${zone}）`), value: wallIn(ms, zone, -5) },
      { label: 'UTC', value: wallIn(ms, 'UTC', -5) },
      { label: L('Seconds', '秒'), value: String(Math.floor(ms / 1000)), mono: true },
      { label: L('Milliseconds', '毫秒'), value: String(ms), mono: true },
      { label: 'ISO 8601', value: new Date(ms).toISOString(), mono: true },
    ];
  },
};

const cities = [
  ['America/Los_Angeles', L('Seattle, Los Angeles', '西雅图、洛杉矶')], ['America/Denver', L('Denver', '丹佛')], ['America/Chicago', L('Chicago', '芝加哥')],
  ['America/New_York', L('New York', '纽约')], ['America/Sao_Paulo', L('São Paulo', '圣保罗')], ['Europe/London', L('London', '伦敦')],
  ['Europe/Paris', L('Paris, Berlin, Madrid', '巴黎、柏林、马德里')], ['Asia/Dubai', L('Dubai', '迪拜')], ['Asia/Kolkata', L('Delhi, Mumbai', '德里、孟买')],
  ['Asia/Shanghai', L('Beijing, Shanghai', '北京、上海')], ['Asia/Singapore', L('Singapore', '新加坡')], ['Asia/Tokyo', L('Tokyo', '东京')], ['Australia/Sydney', L('Sydney', '悉尼')],
];
const zoneOptions = () => {
  const named = new Set(['UTC', ...cities.map(([z]) => z)]);
  const rest = [...new Set([localZone(), ...(Intl.supportedValuesOf?.('timeZone') ?? [])])].filter((z) => !named.has(z));
  return [option('UTC', 'UTC'), ...cities.map(([z, label]) => option(z, label)), ...rest.map((z) => option(z, z.replace(/_/g, ' ')))];
};
const nowWall = (end) => { const now = Date.now(); return wallIn(now, localZone(), end); };
const timezone = {
  id: 'timezone', name: L('Time zones', '时区换算'), category: 'time', keywords: ['time zone', 'utc', 'gmt', 'world clock', 'meeting', '时区', '世界时间'],
  fields: [
    { id: 'when', type: 'datetime-local', label: L('Date and time', '日期和时间'), def: () => nowWall(16).replace(' ', 'T') },
    { id: 'from', type: 'select', label: L('In', '所在时区'), def: localZone, options: zoneOptions() },
    { id: 'to', type: 'select', label: L('Show in', '换算为'), def: () => (localZone() === 'Asia/Shanghai' ? 'America/Los_Angeles' : 'Asia/Shanghai'), options: zoneOptions() },
  ],
  run({ when, from, to }) {
    if (blank(when)) return [];
    const wall = readWall(when);
    if (wall === null) throw new ToolError('Enter a full date and time.', '请输入完整的日期和时间。');
    const ms = firstMoment(wall, from), twice = momentsOf(wall, from).length > 1;
    const labelOf = (z) => zoneOptions().find((o) => o.v === z)?.label ?? z;
    return [
      { label: labelOf(to), value: wallIn(ms, to, 16) },
      ...(twice ? [{ label: L('Careful', '注意'), value: L('This time happens twice as clocks go back; the first is shown.', '时钟回拨，该时刻出现两次；此处取第一次。') }] : []),
      ...['UTC', ...cities.map(([z]) => z)].filter((z) => z !== to && z !== from).map((z) => ({ label: labelOf(z), value: wallIn(ms, z, 16) })),
    ];
  },
};

function needDate(text) {
  const ms = readWall(text);
  if (ms === null) throw new ToolError('Enter a full date, such as 2026-12-26.', '请输入完整日期，例如 2026-12-26。');
  return Math.floor(ms / DAY) * DAY;
}
/** Months later, held to the last day of a shorter month: 31 Jan + 1 = 28 Feb. */
function addMonths(ms, n) {
  const d = new Date(ms), day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(d);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  d.setUTCDate(Math.min(day, last.getUTCDate()));
  return d.getTime();
}
const today = () => nowWall(10);
const dateField = (id, label) => ({ id, type: 'date', label, def: today });
const weekday = (ms) => ({ ...['en', 'zh'].reduce((o, l) => ({ ...o, [l]: new Date(ms).toLocaleDateString(l, { weekday: 'long', timeZone: 'UTC' }) }), {}), weekday: ms });

const datediff = {
  id: 'datediff', name: L('Days between dates', '日期间隔'), category: 'time', keywords: ['date difference', 'countdown', 'age', 'how long', '倒计时', '相差', '年龄'],
  fields: [dateField('from', L('From', '从')), dateField('to', L('To', '到'))],
  run({ from, to }) {
    if (blank(from) || blank(to)) return [];
    const a = needDate(from), b = needDate(to), [start, end] = a <= b ? [a, b] : [b, a];
    const days = (end - start) / DAY;
    let months = (new Date(end).getUTCFullYear() - new Date(start).getUTCFullYear()) * 12 + new Date(end).getUTCMonth() - new Date(start).getUTCMonth();
    if (addMonths(start, months) > end) months--;
    const [y, m, d] = [Math.floor(months / 12), months % 12, (end - addMonths(start, months)) / DAY];
    let weekdays = Math.floor(days / 7) * 5;
    for (let t = start + Math.floor(days / 7) * 7 * DAY; t < end; t += DAY) if (new Date(t).getUTCDay() % 6) weekdays++;
    const row = (en, zh, ven, vzh) => ({ label: L(en, zh), value: vzh ? L(ven, vzh) : ven });
    return [
      { label: { ...L('Days', '天数'), unit: 'day' }, value: String((b - a) / DAY) },
      row('Weeks and days', '周加天', `${Math.floor(days / 7)} weeks, ${days % 7} days`, `${Math.floor(days / 7)} 周 ${days % 7} 天`),
      row('Years, months, days', '年月日', `${y} years, ${m} months, ${d} days`, `${y} 年 ${m} 个月 ${d} 天`),
      row('Weekdays (Mon to Fri)', '工作日（周一至周五）', String(weekdays)),
    ];
  },
  note: L('Counts the first day but not the last. Weekdays don’t take holidays into account.', '计入首日，不计末日。工作日未扣除节假日。'),
};

const steps = { day: (ms, n) => ms + n * DAY, week: (ms, n) => ms + n * 7 * DAY, month: addMonths, year: (ms, n) => addMonths(ms, n * 12) };
const dateadd = {
  id: 'dateadd', name: L('Add to a date', '日期加减'), category: 'time', keywords: ['date', 'plus days', 'subtract', 'deadline', '加天数', '日期推算'],
  fields: [
    dateField('date', L('Start date', '起始日期')),
    { id: 'amount', type: 'number', label: L('Add (use − to go back)', '加上（负数为往前）'), def: '30' },
    { id: 'unit', type: 'select', label: L('Unit', '单位'), def: 'day', options: [option('day', { ...L('Days', '天'), unit: 'day' }), option('week', { ...L('Weeks', '周'), unit: 'week' }), option('month', { ...L('Months', '月'), unit: 'month' }), option('year', { ...L('Years', '年'), unit: 'year' })] },
  ],
  run({ date, amount, unit }) {
    if (blank(date) || blank(amount)) return [];
    const n = parseNumber(amount), start = needDate(date);
    if (!Number.isInteger(n)) throw new ToolError('Use a whole number.', '请输入整数。');
    const ms = steps[unit](start, n), year = new Date(ms).getUTCFullYear();
    if (!(year >= 1 && year <= 9999)) throw new ToolError('That lands outside the years 1 to 9999.', '结果超出公元 1 至 9999 年的范围。');
    const day = weekday(ms);
    return [{ label: L('Date', '日期'), value: new Date(ms).toISOString().slice(0, 10) }, { label: L('Day of the week', '星期'), value: day }];
  },
};

export const timeTools = [timestamp, timezone, datediff, dateadd];
