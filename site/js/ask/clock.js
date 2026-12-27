// "3pm Seattle in Beijing", "西雅图下午三点是北京几点" and "now in Tokyo".
import { plainDigits } from '../tools/kit.js';
import { clockAt, momentAt, localZone } from '../tools/time.js';
import { readChineseNumber } from './chinese.js';

const PLACES = {
  'America/Los_Angeles': 'seattle|los angeles|san francisco|portland|san diego|las vegas|la|sf|pt|pst|pdt|pacific time|西雅图|西雅圖|洛杉矶|洛杉磯|旧金山|舊金山|加州|美西',
  'America/Denver': 'denver|mountain time|丹佛', 'America/Chicago': 'chicago|houston|dallas|austin|central time|芝加哥|休斯顿|达拉斯',
  'America/New_York': 'new york|nyc|boston|washington dc|miami|atlanta|et|est|edt|eastern time|纽约|紐約|波士顿|华盛顿|迈阿密|美东', 'America/Toronto': '多伦多|toronto', 'America/Vancouver': '温哥华|vancouver',
  'America/Sao_Paulo': 'são paulo|sao paulo|圣保罗', 'Europe/London': 'london|uk|伦敦|倫敦|英国', 'Europe/Paris': 'paris|france|巴黎', 'Europe/Berlin': 'berlin|germany|munich|柏林|德国', 'Europe/Madrid': 'madrid|spain|马德里',
  'Asia/Dubai': 'dubai|迪拜', 'Asia/Kolkata': 'delhi|new delhi|mumbai|bangalore|india|德里|新德里|孟买|印度',
  'Asia/Shanghai': 'beijing|shanghai|guangzhou|shenzhen|chengdu|hangzhou|china|北京|上海|广州|廣州|深圳|成都|杭州|中国|中國|国内', 'Asia/Hong_Kong': 'hong kong|香港', 'Asia/Taipei': 'taipei|taiwan|台北|臺北|台湾',
  'Asia/Singapore': 'singapore|新加坡', 'Asia/Tokyo': 'tokyo|osaka|kyoto|japan|东京|東京|大阪|日本', 'Asia/Seoul': 'seoul|korea|首尔|韩国', 'Australia/Sydney': 'sydney|melbourne|悉尼|墨尔本', UTC: 'utc|gmt',
};
const zones = new Map();
// Every zone's own city comes free with the browser; the names above win.
for (const zone of Intl.supportedValuesOf?.('timeZone') ?? []) zones.set(zone.split('/').at(-1).replace(/_/g, ' ').toLowerCase(), zone);
for (const [zone, names] of Object.entries(PLACES)) for (const name of names.split('|')) zones.set(name, zone);
const LONGEST = Math.max(...[...zones.keys()].map((k) => k.length));

const FILLER = /\s+|[,，、?？=>→]+|(?:in|to|at|is|it|what|what[’']?s|time|the|for|from|now|right|current|convert)(?![a-z])|现在|現在|目前|几点|幾點|了|是|的|时间|時間|当地|到|在|转|换|成|等于|多少/iy;
/** The places named in the text, in order, or null when it holds anything else. */
function placesIn(text) {
  const found = [], lower = text.toLowerCase();
  let at = 0;
  scan: while (at < text.length) {
    for (let n = Math.min(LONGEST, text.length - at); n > 1; n--) {
      const name = lower.slice(at, at + n);
      if (zones.has(name) && !(/[a-z]$/.test(name) && /[a-z]/.test(lower[at + n] ?? ''))) { found.push({ zone: zones.get(name), name: text.slice(at, at + n) }); at += n; continue scan; }
    }
    FILLER.lastIndex = at;
    if (!FILLER.test(text)) return null;
    at = FILLER.lastIndex;
  }
  return found;
}

const HAN = '[零一二两三四五六七八九十]{1,3}';
const TIMES = [
  /(?<![\d:.])(\d{1,2})(?:[:：.](\d{2}))?\s*([ap])\.?\s?m\b\.?/i,
  new RegExp(`(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|今晚)?\\s*(\\d{1,2}|${HAN})\\s*(?:点钟|点|點|[:：](?=\\d\\d))\\s*(半|一刻|三刻|\\d{1,2}|${HAN})?分?`),
];
const small = (s) => (/^\d+$/.test(s) ? Number(s) : readChineseNumber(s));
/** Finds a clock time: { hour, minute, rest } with rest the text around it, or null. */
function timeIn(text) {
  let hour, minute, m = text.match(TIMES[0]);
  if (m) {
    hour = Number(m[1]); minute = Number(m[2] ?? 0);
    if (hour < 1 || hour > 12) return null;
    hour = hour % 12 + (m[3].toLowerCase() === 'p' ? 12 : 0);
  } else if ((m = text.match(TIMES[1]))) {
    hour = small(m[2]);
    minute = { 半: 30, 一刻: 15, 三刻: 45, undefined: 0 }[m[3]] ?? small(m[3]);
    // 晚上12点 belongs to the next day; say nothing rather than guess.
    if (hour === null || minute === null || (/晚/.test(m[1] ?? '') && hour === 12)) return null;
    if (/下午|傍晚|晚/.test(m[1] ?? '') && hour < 12) hour += 12;
    if (m[1] === '中午' && hour < 4) hour += 12;
    if (m[1] === '凌晨' && hour === 12) hour = 0;
  }
  if (!m || hour > 23 || minute > 59) return null;
  return { hour, minute, rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}` };
}

/**
 * Reads a question about time in other places, or returns null.
 * { from, to, when, shown, date, day }: day is -1, 0 or 1 beside the day asked about; from is missing for "now".
 */
export function readClock(text, now) {
  const s = plainDigits(text).trim();
  if (s.length > 120) return null;
  const time = timeIn(s);
  if (!time) {
    if (!/\bnow\b|\btime\b|现在|現在|目前|几点|幾點|时间|時間/i.test(s)) return null;
    const places = placesIn(s);
    if (places?.length !== 1) return null;
    const [date, shown] = clockAt(now, places[0].zone).split(' ');
    return { to: places[0], when: clockAt(now, localZone()).replace(' ', 'T'), shown, date, day: 0 };
  }
  const places = placesIn(time.rest);
  if (!places || places.length < 1 || places.length > 2) return null;
  const [from, to = { zone: localZone(), name: localZone().split('/').at(-1).replace(/_/g, ' ') }] = places;
  if (places.length === 1 && from.zone === to.zone) return null;
  const today = clockAt(now, from.zone).slice(0, 10);
  const when = `${today}T${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}`;
  const [date, shown] = clockAt(momentAt(when, from.zone), to.zone).split(' ');
  return { from, to, when, shown, date, day: Math.sign(date.localeCompare(today)) };
}
