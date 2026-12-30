// Which language the app speaks. English and Chinese live beside the code, in L(en, zh).
// Every other language has a file in lang/ keyed by the English text; anything missing there shows in English.
import { setDecimalComma, setMilThousand } from './tools/kit.js';

/** Our code to the language's own name, in menu order. */
export const languages = {
  en: 'English',
  es: 'Español',
  pt: 'Português',
  fr: 'Français',
  de: 'Deutsch',
  nl: 'Nederlands',
  tr: 'Türkçe',
  ru: 'Русский',
  ar: 'العربية',
  he: 'עברית',
  ur: 'اردو',
  hi: 'हिन्दी',
  bn: 'বাংলা',
  ne: 'नेपाली',
  id: 'Bahasa Indonesia',
  ms: 'Bahasa Melayu',
  tl: 'Filipino',
  ja: '日本語',
  ko: '한국어',
  it: 'Italiano',
  zh: '简体中文',
  "zh-tw": '繁體中文',
  pl: 'Polski',
  cs: 'Čeština',
  sk: 'Slovenčina',
  sv: 'Svenska',
  no: 'Norsk',
  da: 'Dansk',
  fi: 'Suomi',
  el: 'Ελληνικά',
  hu: 'Magyar',
  ro: 'Română',
  bg: 'Български',
  sr: 'Srpski',
  hr: 'Hrvatski',
  sl: 'Slovenščina',
  mk: 'Македонски',
  sq: 'Shqip',
  lt: 'Lietuvių',
  lv: 'Latviešu',
  et: 'Eesti',
  az: 'Azərbaycan',
  th: 'ไทย',
  fa: 'فارسی',
  uk: 'Українська',
  vi: 'Tiếng Việt',
  mn: 'Монгол',
  ka: 'ქართული',
  am: 'አማርኛ',
};

// Where our code isn't the standard tag.
const TAGS = { zh: 'zh-CN', 'zh-tw': 'zh-TW', no: 'nb', tl: 'fil', sr: 'sr-Latn' };
const RIGHT_TO_LEFT = new Set(['ar', 'he', 'ur', 'fa']);

let code = 'en', words = {}, currencies;
const WITHOUT_CURRENCIES = new Set(['ne', 'mk', 'sq', 'az', 'mn', 'ka']);
export const currentLanguage = () => code;
export const languageTag = () => TAGS[code] ?? code;

/** Loads a language and applies it to the page. Falls back to English if it can't be loaded. */
export async function useLanguage(wanted) {
  const next = Object.hasOwn(languages, wanted) ? wanted : 'en';
  try {
    words = ['en', 'zh'].includes(next) ? {} : (await import(`./lang/${next}.js`)).default;
    if (WITHOUT_CURRENCIES.has(next)) currencies ??= (await import('./currency-names.js')).default;
    code = next;
  } catch { [code, words] = ['en', {}]; }
  document.documentElement.lang = languageTag();
  document.documentElement.dir = RIGHT_TO_LEFT.has(code) ? 'rtl' : 'ltr';
  setDecimalComma(/[,٫]/.test(new Intl.NumberFormat(languageTag()).format(1.5)));
  setMilThousand(code === 'es' || code === 'pt');
}

/** The best language for a list of browser preferences such as ['pt-BR', 'en']. */
export function pickLanguage(preferences = navigator.languages ?? []) {
  const same = { nb: 'no', nn: 'no', fil: 'tl', iw: 'he', in: 'id' };
  for (const preference of preferences) {
    const tag = preference.toLowerCase();
    if (/^zh\b.*\b(tw|hk|mo|hant)\b/.test(tag)) return 'zh-tw';
    const base = tag.split('-')[0], ours = same[base] ?? base;
    if (Object.hasOwn(languages, ours)) return ours;
  }
  return 'en';
}

const capital = (s) => s.charAt(0).toLocaleUpperCase(languageTag()) + s.slice(1);
const fill = (s, args = []) => s.replace(/\{(\d)\}/g, (_, i) => args[i]);
function unitName(unit) {
  const parts = new Intl.NumberFormat(languageTag(), { style: 'unit', unit, unitDisplay: 'long' }).formatToParts(1);
  return capital(parts.filter((p) => p.type === 'unit').map((p) => p.value).join(' ').trim());
}

function currencyName(currency) {
  if (WITHOUT_CURRENCIES.has(code) && currencies?.[code][currency]) return currencies[code][currency];
  if (!Intl.DisplayNames?.supportedLocalesOf(languageTag()).length) return null;
  const name = new Intl.DisplayNames(languageTag(), { type: 'currency' }).of(currency);
  return name === currency ? null : capital(name);
}
/** Dec 28, or Dec 28, 2026 in another year. It stays on one line. */
export function dayName(day, now = Date.now()) {
  const date = new Date(`${day}T00:00:00Z`), sameYear = date.getUTCFullYear() === new Date(now).getFullYear();
  return date.toLocaleDateString(languageTag(), { month: 'short', day: 'numeric', timeZone: 'UTC', ...(!sameYear && { year: 'numeric' }) }).replaceAll(' ', '\u00a0');
}

/**
 * Text in the current language. Takes a plain string, or L(en, zh) with any of:
 * args (fills {0}, {1}…), unit (a name the browser knows, such as 'kilogram'), currency (such as 'USD'), weekday (a UTC time),
 * count: 1 with one (the English singular) and symbol (for languages whose singular we don't have).
 */
export function t(text) {
  if (typeof text === 'string') return text;
  if (code === 'en' && text.count === 1) return text.one;
  if (code === 'en' || code === 'zh') return fill(text[code], text.args);
  if (text.weekday !== undefined) return capital(new Date(text.weekday).toLocaleDateString(languageTag(), { weekday: 'long', timeZone: 'UTC' }));
  if (text.currency) return currencyName(text.currency) ?? text.en;
  if (text.unit) try { return unitName(text.unit); } catch { /* Not known here: use the English name. */ }
  if (text.count === 1 && code !== 'zh-tw') return words[text.en] ? text.symbol : text.one;
  return fill(words[text.en] ?? (code === 'zh-tw' ? text.zh : text.en), text.args);
}
