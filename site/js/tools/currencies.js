// The currencies we have rates for, and every way people write them.
import { L } from './kit.js';

/** [code, name, how else people write it]. Longer spellings win, so NT$ is not read as $. The order is only that of the list; see arrange in currency.js. */
export const CURRENCIES = [
  ['USD', L('US Dollar', '美元'), ['$', '＄', 'US$', 'US dollar', 'US dollars', 'dollar', 'dollars', 'bucks', '美金', '美刀']],
  ['EUR', L('Euro', '欧元'), ['€', 'euros', '歐元']],
  ['GBP', L('British Pound', '英镑'), ['£', '￡', 'pound sterling', 'pounds sterling', 'British pounds', 'quid', '英鎊']],
  ['JPY', L('Japanese Yen', '日元'), ['JP¥', 'yen', '日圆', '日圓', '日币', '日幣', '円']],
  ['CNY', L('Chinese Yuan', '人民币'), ['CN¥', 'RMB', 'yuan', 'renminbi', '人民幣', '元', '块', '块钱', '塊']],
  ['TWD', L('New Taiwan Dollar', '新台币'), ['NT$', 'NTD', 'Taiwan dollar', 'Taiwan dollars', '台币', '台幣', '臺幣', '新台幣', '新臺幣']],
  ['HKD', L('Hong Kong Dollar', '港币'), ['HK$', 'Hong Kong dollars', '港元', '港幣', '港纸']],
  ['KRW', L('South Korean Won', '韩元'), ['₩', '￦', 'won', 'Korean won', '韓元', '韩币', '韓幣']],
  ['CAD', L('Canadian Dollar', '加元'), ['CA$', 'C$', 'Canadian dollars', '加币', '加幣', '加拿大元']],
  ['AUD', L('Australian Dollar', '澳元'), ['AU$', 'A$', 'Australian dollars', '澳币', '澳幣']],
  ['CHF', L('Swiss Franc', '瑞士法郎'), ['Fr.', 'SFr', 'SFr.', 'franc', 'francs', 'Swiss francs', '瑞郎', '法郎']],
  ['MXN', L('Mexican Peso', '墨西哥比索'), ['MX$', 'Mex$', 'Mexican pesos', '墨西哥披索']],
  ['THB', L('Thai Baht', '泰铢'), ['฿', 'baht', 'bahts', '泰銖', '铢', '銖']],
  ['VND', L('Vietnamese Dong', '越南盾'), ['₫', 'đ', 'VNĐ', 'dong', 'đồng']],
  ['SGD', L('Singapore Dollar', '新加坡元'), ['S$', 'SG$', 'Singapore dollars', '新币', '新幣', '坡币', '坡幣']],
  ['INR', L('Indian Rupee', '印度卢比'), ['₹', 'Rs', 'Rs.', 'rupee', 'rupees', 'Indian rupees', '印度盧比', '卢比', '盧比']],
  ['MYR', L('Malaysian Ringgit', '马来西亚林吉特'), ['RM', 'ringgit', 'ringgits', '林吉特', '令吉', '马币', '馬幣']],
  ['IDR', L('Indonesian Rupiah', '印尼盾'), ['Rp', 'Rp.', 'rupiah', 'rupiahs', '印尼卢比', '印尼盧比']],
  ['PHP', L('Philippine Peso', '菲律宾比索'), ['₱', 'Philippine pesos', 'piso', '菲律賓披索', '菲币', '菲幣']],
  ['NZD', L('New Zealand Dollar', '新西兰元'), ['NZ$', 'New Zealand dollars', '纽币', '紐幣', '新西兰币', '紐西蘭元']],
  ['SEK', L('Swedish Krona', '瑞典克朗'), ['krona', 'kronor', 'Swedish kronor', '瑞典幣']],
  ['NOK', L('Norwegian Krone', '挪威克朗'), ['Norwegian kroner', '挪威幣']],
  ['DKK', L('Danish Krone', '丹麦克朗'), ['Danish kroner', '丹麥克朗']],
  ['PLN', L('Polish Zloty', '波兰兹罗提'), ['zł', 'zl', 'zloty', 'zlotys', 'zlotych', 'złoty', 'złotych', '兹罗提', '茲羅提']],
  ['CZK', L('Czech Koruna', '捷克克朗'), ['Kč', 'Kc', 'koruna', 'korunas', 'koruny', 'korun', 'Czech korunas', 'Czech crowns']],
  ['HUF', L('Hungarian Forint', '匈牙利福林'), ['forint', 'forints', 'Hungarian forints', '福林']],
  ['TRY', L('Turkish Lira', '土耳其里拉'), ['₺', 'TL', 'lira', 'liras', 'Turkish liras', '里拉']],
  ['AED', L('UAE Dirham', '阿联酋迪拉姆'), ['د.إ', 'Dh', 'Dhs', 'dirham', 'dirhams', 'UAE dirhams', 'Emirati dirhams', '迪拉姆', '阿聯酋迪拉姆']],
  ['ZAR', L('South African Rand', '南非兰特'), ['rand', 'rands', '兰特', '蘭特']],
  ['BRL', L('Brazilian Real', '巴西雷亚尔'), ['R$', 'real', 'reais', 'Brazilian reais', 'Brazilian reals', '雷亚尔', '雷亞爾']],
  ['ILS', L('Israeli New Shekel', '以色列新谢克尔'), ['₪', 'NIS', 'shekel', 'shekels', 'Israeli shekel', 'Israeli shekels', '谢克尔', '謝克爾']],
];

/** Spellings that could be several currencies. All of them are offered, and none is picked. $ is not among them: alone it is the US dollar. */
export const EITHER = {
  '¥': ['CNY', 'JPY'], '￥': ['CNY', 'JPY'],
  kr: ['SEK', 'NOK', 'DKK'], 'kr.': ['SEK', 'NOK', 'DKK'], krone: ['NOK', 'DKK'], kroner: ['NOK', 'DKK'], crown: ['SEK', 'NOK', 'DKK', 'CZK'], crowns: ['SEK', 'NOK', 'DKK', 'CZK'], 克朗: ['SEK', 'NOK', 'DKK', 'CZK'],
  peso: ['MXN', 'PHP'], pesos: ['MXN', 'PHP'], 比索: ['MXN', 'PHP'], 披索: ['MXN', 'PHP'], 盾: ['VND', 'IDR'],
};
/** Signs that also mean something else. They are money only when the other side of the question is: 5000 Ft to usd, R200 in eur. */
export const WITH_MONEY = { pound: 'GBP', pounds: 'GBP', ft: 'HUF', r: 'ZAR' };
/** Currencies that go by the plain $ too, once their code is there: $100 MXN. */
export const DOLLARS = ['USD', 'CAD', 'AUD', 'HKD', 'TWD', 'SGD', 'NZD', 'MXN'];
/** Nobody uses their coins, or has any. */
export const WHOLE = new Set(['JPY', 'KRW', 'VND', 'IDR', 'HUF']);
/** Spellings that are everyday words as well. They work beside a number, but typing one doesn't bring up the tool. */
export const COMMON_WORDS = new Set(['try', 'real', 'reais', 'rand', 'rands', 'crown', 'crowns', 'franc', 'dong', 'dh', 'dhs', 'rs', 'rm', 'rp', 'tl', 'kc', 'zl', 'nis', 'đ', 'kr']);

/** Currencies we know by name but have no rate for, so that we can say which one is missing. Any other three-letter code is known by its code. */
export const WITHOUT_RATE = {
  RUB: ['rub', '₽', 'ruble', 'rubles', 'rouble', 'roubles', '卢布', '盧布'], UAH: ['uah', '₴', 'hryvnia', 'hryvnias', '格里夫纳'], SAR: ['sar', 'Saudi riyal', 'Saudi riyals', '沙特里亚尔'], QAR: ['qar', 'Qatari riyal', 'Qatari riyals'],
  KWD: ['kwd', 'Kuwaiti dinar', 'Kuwaiti dinars'], EGP: ['egp', 'Egyptian pound', 'Egyptian pounds', '埃及镑'], PKR: ['pkr', 'Pakistani rupee', 'Pakistani rupees'], BDT: ['bdt', '৳', 'taka'], LKR: ['lkr', 'Sri Lankan rupee', 'Sri Lankan rupees'],
  NGN: ['ngn', '₦', 'naira'], KES: ['kes', 'Kenyan shilling', 'Kenyan shillings'], MAD: ['Moroccan dirham', 'Moroccan dirhams'], ARS: ['ars', 'Argentine peso', 'Argentine pesos', '阿根廷比索'], CLP: ['clp', 'Chilean peso', 'Chilean pesos', '智利比索'], COP: ['Colombian peso', 'Colombian pesos', '哥伦比亚比索'],
  ISK: ['isk', 'Icelandic krona', '冰岛克朗'], RON: ['Romanian leu', 'Romanian lei', '罗马尼亚列伊'], BGN: ['bgn', 'Bulgarian lev', 'Bulgarian leva'], MOP: ['pataca', 'patacas', '澳门元', '澳门币', '澳門幣'], KZT: ['kzt', '₸', 'tenge', '坚戈'], MMK: ['mmk', 'kyat', '缅元'], KHR: ['khr', 'riel', 'riels', '瑞尔'], MNT: ['mnt', '₮', 'tugrik', 'tugriks', '图格里克'], GEL: ['₾', 'Georgian lari'], BTC: ['btc', '₿', 'bitcoin', 'bitcoins', '比特币'],
};
