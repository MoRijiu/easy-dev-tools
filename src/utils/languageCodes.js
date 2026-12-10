// 语言代码对照：ISO 639-1（二字母）全表 + ISO 639-2/3（三字母），纯本地静态数据
// a3 为术语代码（639-2/T，与 639-3 一致）；a3b 为书目代码（639-2/B），仅在与 a3 不同时给出
export const LANG_REGIONS = [
  { id: 'all', name: '全部' },
  { id: 'common', name: '常用' },
  { id: 'asia', name: '亚洲' },
  { id: 'europe', name: '欧洲' },
  { id: 'africa', name: '非洲' },
  { id: 'americas', name: '美洲' },
  { id: 'oceania', name: '大洋洲' },
  { id: 'other', name: '人工/古典等' }
];
const L = (a1, a3, a3b, en, zh, nativeName, region, common = false, keywords = '') => ({ a1, a3, a3b, en, zh, nativeName, region, common, keywords });
export const LANGUAGE_CODES = [
  L('aa', 'aar', '', 'Afar', '阿法尔语', 'Afaraf', 'africa'),
  L('ab', 'abk', '', 'Abkhazian', '阿布哈兹语', 'Аҧсуа', 'asia'),
  L('ae', 'ave', '', 'Avestan', '阿维斯陀语', 'Avesta', 'other'),
  L('af', 'afr', '', 'Afrikaans', '南非荷兰语', 'Afrikaans', 'africa'),
  L('ak', 'aka', '', 'Akan', '阿坎语', 'Akan', 'africa'),
  L('am', 'amh', '', 'Amharic', '阿姆哈拉语', 'አማርኛ', 'africa'),
  L('an', 'arg', '', 'Aragonese', '阿拉贡语', 'Aragonés', 'europe'),
  L('ar', 'ara', '', 'Arabic', '阿拉伯语', 'العربية', 'asia', true, 'arab 阿拉伯 迪拜 沙特'),
  L('as', 'asm', '', 'Assamese', '阿萨姆语', 'অসমীয়া', 'asia'),
  L('av', 'ava', '', 'Avaric', '阿瓦尔语', 'Авар', 'asia'),
  L('ay', 'aym', '', 'Aymara', '艾马拉语', 'Aymar aru', 'americas'),
  L('az', 'aze', '', 'Azerbaijani', '阿塞拜疆语', 'Azərbaycan', 'asia'),
  L('ba', 'bak', '', 'Bashkir', '巴什基尔语', 'Башҡорт', 'asia'),
  L('be', 'bel', '', 'Belarusian', '白俄罗斯语', 'Беларуская', 'europe'),
  L('bg', 'bul', '', 'Bulgarian', '保加利亚语', 'Български', 'europe'),
  L('bh', 'bih', '', 'Bihari', '比哈尔语', 'भोजपुरी', 'asia', false, '比哈尔语是 639-1 里的集合代码，639-2/3 中已拆分'),
  L('bi', 'bis', '', 'Bislama', '比斯拉马语', 'Bislama', 'oceania'),
  L('bm', 'bam', '', 'Bambara', '班巴拉语', 'Bamanankan', 'africa'),
  L('bn', 'ben', '', 'Bengali', '孟加拉语', 'বাংলা', 'asia'),
  L('bo', 'bod', 'tib', 'Tibetan', '藏语', 'བོད་ཡིག', 'asia', false, '藏语 西藏'),
  L('br', 'bre', '', 'Breton', '布列塔尼语', 'Brezhoneg', 'europe'),
  L('bs', 'bos', '', 'Bosnian', '波斯尼亚语', 'Bosanski', 'europe'),
  L('ca', 'cat', '', 'Catalan', '加泰罗尼亚语', 'Català', 'europe'),
  L('ce', 'che', '', 'Chechen', '车臣语', 'Нохчийн', 'asia'),
  L('ch', 'cha', '', 'Chamorro', '查莫罗语', 'Chamoru', 'oceania'),
  L('co', 'cos', '', 'Corsican', '科西嘉语', 'Corsu', 'europe'),
  L('cr', 'cre', '', 'Cree', '克里语', 'ᓀᐦᐃᔭᐍᐏᐣ', 'americas'),
  L('cs', 'ces', 'cze', 'Czech', '捷克语', 'Čeština', 'europe', true),
  L('cu', 'chu', '', 'Church Slavic', '教会斯拉夫语', 'Словѣньскъ', 'other'),
  L('cv', 'chv', '', 'Chuvash', '楚瓦什语', 'Чӑваш', 'europe'),
  L('cy', 'cym', 'wel', 'Welsh', '威尔士语', 'Cymraeg', 'europe'),
  L('da', 'dan', '', 'Danish', '丹麦语', 'Dansk', 'europe', true),
  L('de', 'deu', 'ger', 'German', '德语', 'Deutsch', 'europe', true, 'german 德国 奥地利 瑞士'),
  L('dv', 'div', '', 'Divehi', '迪维希语', 'ދިވެހި', 'asia'),
  L('dz', 'dzo', '', 'Dzongkha', '宗喀语', 'རྫོང་ཁ', 'asia'),
  L('ee', 'ewe', '', 'Ewe', '埃维语', 'Eʋegbe', 'africa'),
  L('el', 'ell', 'gre', 'Greek', '希腊语', 'Ελληνικά', 'europe', true),
  L('en', 'eng', '', 'English', '英语', 'English', 'europe', true, 'english 英国 美国 en-us en-gb'),
  L('eo', 'epo', '', 'Esperanto', '世界语', 'Esperanto', 'other'),
  L('es', 'spa', '', 'Spanish', '西班牙语', 'Español', 'europe', true, 'spanish 西班牙 墨西哥'),
  L('et', 'est', '', 'Estonian', '爱沙尼亚语', 'Eesti', 'europe'),
  L('eu', 'eus', 'baq', 'Basque', '巴斯克语', 'Euskara', 'europe'),
  L('fa', 'fas', 'per', 'Persian', '波斯语', 'فارسی', 'asia', true, 'farsi 伊朗'),
  L('ff', 'ful', '', 'Fulah', '富拉语', 'Fulfulde', 'africa'),
  L('fi', 'fin', '', 'Finnish', '芬兰语', 'Suomi', 'europe', true),
  L('fj', 'fij', '', 'Fijian', '斐济语', 'Vosa Vakaviti', 'oceania'),
  L('fo', 'fao', '', 'Faroese', '法罗语', 'Føroyskt', 'europe'),
  L('fr', 'fra', 'fre', 'French', '法语', 'Français', 'europe', true, 'french 法国'),
  L('fy', 'fry', '', 'Western Frisian', '西弗里斯兰语', 'Frysk', 'europe'),
  L('ga', 'gle', '', 'Irish', '爱尔兰语', 'Gaeilge', 'europe'),
  L('gd', 'gla', '', 'Scottish Gaelic', '苏格兰盖尔语', 'Gàidhlig', 'europe'),
  L('gl', 'glg', '', 'Galician', '加利西亚语', 'Galego', 'europe'),
  L('gn', 'grn', '', 'Guarani', '瓜拉尼语', "Avañe'ẽ", 'americas'),
  L('gu', 'guj', '', 'Gujarati', '古吉拉特语', 'ગુજરાતી', 'asia'),
  L('gv', 'glv', '', 'Manx', '马恩语', 'Gaelg', 'europe'),
  L('ha', 'hau', '', 'Hausa', '豪萨语', 'Hausa', 'africa'),
  L('he', 'heb', '', 'Hebrew', '希伯来语', 'עברית', 'asia', true, 'hebrew 以色列 旧代码 iw'),
  L('hi', 'hin', '', 'Hindi', '印地语', 'हिन्दी', 'asia', true, 'hindi 印度'),
  L('ho', 'hmo', '', 'Hiri Motu', '希里莫图语', 'Hiri Motu', 'oceania'),
  L('hr', 'hrv', '', 'Croatian', '克罗地亚语', 'Hrvatski', 'europe'),
  L('ht', 'hat', '', 'Haitian', '海地克里奥尔语', 'Kreyòl ayisyen', 'americas'),
  L('hu', 'hun', '', 'Hungarian', '匈牙利语', 'Magyar', 'europe', true),
  L('hy', 'hye', 'arm', 'Armenian', '亚美尼亚语', 'Հայերեն', 'asia'),
  L('ia', 'ina', '', 'Interlingua', '国际语', 'Interlingua', 'other'),
  L('id', 'ind', '', 'Indonesian', '印度尼西亚语', 'Bahasa Indonesia', 'asia', true, '印尼 旧代码 in'),
  L('ie', 'ile', '', 'Interlingue', '西方国际语', 'Interlingue', 'other'),
  L('ig', 'ibo', '', 'Igbo', '伊博语', 'Igbo', 'africa'),
  L('ii', 'iii', '', 'Sichuan Yi', '彝语', 'ꆈꌠ꒿', 'asia', false, '四川彝语 诺苏语'),
  L('ik', 'ipk', '', 'Inupiaq', '伊努皮克语', 'Iñupiaq', 'americas'),
  L('io', 'ido', '', 'Ido', '伊多语', 'Ido', 'other'),
  L('is', 'isl', 'ice', 'Icelandic', '冰岛语', 'Íslenska', 'europe'),
  L('it', 'ita', '', 'Italian', '意大利语', 'Italiano', 'europe', true, 'italian 意大利'),
  L('iu', 'iku', '', 'Inuktitut', '因纽特语', 'ᐃᓄᒃᑎᑐᑦ', 'americas'),
  L('ja', 'jpn', '', 'Japanese', '日语', '日本語', 'asia', true, 'japanese 日本'),
  L('jv', 'jav', '', 'Javanese', '爪哇语', 'Basa Jawa', 'asia'),
  L('ka', 'kat', 'geo', 'Georgian', '格鲁吉亚语', 'ქართული', 'asia'),
  L('kg', 'kon', '', 'Kongo', '刚果语', 'KiKongo', 'africa'),
  L('ki', 'kik', '', 'Kikuyu', '基库尤语', 'Gĩkũyũ', 'africa'),
  L('kj', 'kua', '', 'Kuanyama', '宽亚玛语', 'Kuanyama', 'africa'),
  L('kk', 'kaz', '', 'Kazakh', '哈萨克语', 'Қазақша', 'asia', true),
  L('kl', 'kal', '', 'Kalaallisut', '格陵兰语', 'Kalaallisut', 'americas'),
  L('km', 'khm', '', 'Khmer', '高棉语', 'ខ្មែរ', 'asia', true, '柬埔寨'),
  L('kn', 'kan', '', 'Kannada', '卡纳达语', 'ಕನ್ನಡ', 'asia'),
  L('ko', 'kor', '', 'Korean', '韩语', '한국어', 'asia', true, 'korean 韩国 朝鲜语 韩语'),
  L('kr', 'kau', '', 'Kanuri', '卡努里语', 'Kanuri', 'africa'),
  L('ks', 'kas', '', 'Kashmiri', '克什米尔语', 'कश्मीरी', 'asia'),
  L('ku', 'kur', '', 'Kurdish', '库尔德语', 'Kurdî', 'asia'),
  L('kv', 'kom', '', 'Komi', '科米语', 'Коми', 'europe'),
  L('kw', 'cor', '', 'Cornish', '康沃尔语', 'Kernewek', 'europe'),
  L('ky', 'kir', '', 'Kirghiz', '吉尔吉斯语', 'Кыргызча', 'asia', false, '柯尔克孜语'),
  L('la', 'lat', '', 'Latin', '拉丁语', 'Latina', 'other'),
  L('lb', 'ltz', '', 'Luxembourgish', '卢森堡语', 'Lëtzebuergesch', 'europe'),
  L('lg', 'lug', '', 'Ganda', '卢甘达语', 'Luganda', 'africa'),
  L('li', 'lim', '', 'Limburgan', '林堡语', 'Limburgs', 'europe'),
  L('ln', 'lin', '', 'Lingala', '林加拉语', 'Lingála', 'africa'),
  L('lo', 'lao', '', 'Lao', '老挝语', 'ລາວ', 'asia'),
  L('lt', 'lit', '', 'Lithuanian', '立陶宛语', 'Lietuvių', 'europe'),
  L('lu', 'lub', '', 'Luba-Katanga', '卢巴-加丹加语', 'Tshiluba', 'africa'),
  L('lv', 'lav', '', 'Latvian', '拉脱维亚语', 'Latviešu', 'europe', true),
  L('mg', 'mlg', '', 'Malagasy', '马达加斯加语', 'Malagasy', 'africa'),
  L('mh', 'mah', '', 'Marshallese', '马绍尔语', 'Kajin M̧ajeļ', 'oceania'),
  L('mi', 'mri', 'mao', 'Maori', '毛利语', 'Te reo Māori', 'oceania'),
  L('mk', 'mkd', 'mac', 'Macedonian', '马其顿语', 'Македонски', 'europe'),
  L('ml', 'mal', '', 'Malayalam', '马拉雅拉姆语', 'മലയാളം', 'asia'),
  L('mn', 'mon', '', 'Mongolian', '蒙古语', 'Монгол', 'asia'),
  L('mr', 'mar', '', 'Marathi', '马拉地语', 'मराठी', 'asia'),
  L('ms', 'msa', 'may', 'Malay', '马来语', 'Bahasa Melayu', 'asia', true, '马来西亚'),
  L('mt', 'mlt', '', 'Maltese', '马耳他语', 'Malti', 'europe'),
  L('my', 'mya', 'bur', 'Burmese', '缅甸语', 'မြန်မာ', 'asia', true, '缅甸'),
  L('na', 'nau', '', 'Nauru', '瑙鲁语', 'Ekakairũ Naoero', 'oceania'),
  L('nb', 'nob', '', 'Norwegian Bokmål', '挪威语（书面语）', 'Norsk bokmål', 'europe', false, '挪威 书面挪威语'),
  L('nd', 'nde', '', 'Ndebele, North', '北恩德贝莱语', 'isiNdebele', 'africa'),
  L('ne', 'nep', '', 'Nepali', '尼泊尔语', 'नेपाली', 'asia'),
  L('ng', 'ndo', '', 'Ndonga', '恩敦加语', 'Owambo', 'africa'),
  L('nl', 'nld', 'dut', 'Dutch', '荷兰语', 'Nederlands', 'europe', true, 'dutch 荷兰 佛兰芒语 flemish'),
  L('nn', 'nno', '', 'Norwegian Nynorsk', '挪威语（新挪威语）', 'Norsk nynorsk', 'europe', false, '挪威 新挪威语'),
  L('no', 'nor', '', 'Norwegian', '挪威语', 'Norsk', 'europe', true, '挪威语是 nb 与 nn 的宏语言'),
  L('nr', 'nbl', '', 'Ndebele, South', '南恩德贝莱语', 'isiNdebele', 'africa'),
  L('nv', 'nav', '', 'Navajo', '纳瓦霍语', 'Diné bizaad', 'americas'),
  L('ny', 'nya', '', 'Chichewa', '齐切瓦语', 'ChiCheŵa', 'africa'),
  L('oc', 'oci', '', 'Occitan', '奥克语', 'Occitan', 'europe'),
  L('oj', 'oji', '', 'Ojibwa', '奥吉布瓦语', 'ᐊᓂᔑᓈᐯᒧᐎᓐ', 'americas'),
  L('om', 'orm', '', 'Oromo', '奥罗莫语', 'Afaan Oromoo', 'africa'),
  L('or', 'ori', '', 'Oriya', '奥里亚语', 'ଓଡ଼ିଆ', 'asia', false, '639-3 中已拆为 ory 等，or 在 639-1 保留为宏语言'),
  L('os', 'oss', '', 'Ossetian', '奥塞梯语', 'Ирон', 'asia'),
  L('pa', 'pan', '', 'Panjabi', '旁遮普语', 'ਪੰਜਾਬੀ', 'asia'),
  L('pi', 'pli', '', 'Pali', '巴利语', 'पाऴि', 'other'),
  L('pl', 'pol', '', 'Polish', '波兰语', 'Polski', 'europe', true, 'polish 波兰'),
  L('ps', 'pus', '', 'Pashto', '普什图语', 'پښتو', 'asia'),
  L('pt', 'por', '', 'Portuguese', '葡萄牙语', 'Português', 'europe', true, 'portuguese 葡萄牙 巴西 pt-br'),
  L('qu', 'que', '', 'Quechua', '克丘亚语', 'Runa Simi', 'americas'),
  L('rm', 'roh', '', 'Romansh', '罗曼什语', 'Rumantsch', 'europe'),
  L('rn', 'run', '', 'Rundi', '基隆迪语', 'KiRundi', 'africa'),
  L('ro', 'ron', 'rum', 'Romanian', '罗马尼亚语', 'Română', 'europe', true, '摩尔多瓦语旧代码 mo 已废止，并入 ro'),
  L('ru', 'rus', '', 'Russian', '俄语', 'Русский', 'europe', true, 'russian 俄罗斯'),
  L('rw', 'kin', '', 'Kinyarwanda', '卢旺达语', 'Ikinyarwanda', 'africa'),
  L('sa', 'san', '', 'Sanskrit', '梵语', 'संस्कृतम्', 'other'),
  L('sc', 'srd', '', 'Sardinian', '撒丁语', 'Sardu', 'europe'),
  L('sd', 'snd', '', 'Sindhi', '信德语', 'सिन्धी', 'asia'),
  L('se', 'sme', '', 'Northern Sami', '北萨米语', 'Davvisámegiella', 'europe'),
  L('sg', 'sag', '', 'Sango', '桑戈语', 'Yângâ tî Sängö', 'africa'),
  L('si', 'sin', '', 'Sinhala', '僧伽罗语', 'සිංහල', 'asia'),
  L('sk', 'slk', 'slo', 'Slovak', '斯洛伐克语', 'Slovenčina', 'europe', true),
  L('sl', 'slv', '', 'Slovenian', '斯洛文尼亚语', 'Slovenščina', 'europe'),
  L('sm', 'smo', '', 'Samoan', '萨摩亚语', "Gagana fa'a Samoa", 'oceania'),
  L('sn', 'sna', '', 'Shona', '绍纳语', 'ChiShona', 'africa'),
  L('so', 'som', '', 'Somali', '索马里语', 'Soomaaliga', 'africa'),
  L('sq', 'sqi', 'alb', 'Albanian', '阿尔巴尼亚语', 'Shqip', 'europe'),
  L('sr', 'srp', '', 'Serbian', '塞尔维亚语', 'Српски', 'europe', true),
  L('ss', 'ssw', '', 'Swati', '斯瓦蒂语', 'SiSwati', 'africa'),
  L('st', 'sot', '', 'Sotho, Southern', '南索托语', 'Sesotho', 'africa'),
  L('su', 'sun', '', 'Sundanese', '巽他语', 'Basa Sunda', 'asia'),
  L('sv', 'swe', '', 'Swedish', '瑞典语', 'Svenska', 'europe', true, 'swedish 瑞典'),
  L('sw', 'swa', '', 'Swahili', '斯瓦希里语', 'Kiswahili', 'africa'),
  L('ta', 'tam', '', 'Tamil', '泰米尔语', 'தமிழ்', 'asia'),
  L('te', 'tel', '', 'Telugu', '泰卢固语', 'తెలుగు', 'asia'),
  L('tg', 'tgk', '', 'Tajik', '塔吉克语', 'Тоҷикӣ', 'asia'),
  L('th', 'tha', '', 'Thai', '泰语', 'ไทย', 'asia', true, 'thai 泰国'),
  L('ti', 'tir', '', 'Tigrinya', '提格里尼亚语', 'ትግርኛ', 'africa'),
  L('tk', 'tuk', '', 'Turkmen', '土库曼语', 'Türkmen', 'asia'),
  L('tl', 'tgl', '', 'Tagalog', '他加禄语', 'Tagalog', 'asia', true, '菲律宾语 fil 是其标准化变体'),
  L('to', 'ton', '', 'Tonga', '汤加语', 'Faka Tonga', 'oceania'),
  L('tr', 'tur', '', 'Turkish', '土耳其语', 'Türkçe', 'asia', true, 'turkish 土耳其'),
  L('ts', 'tso', '', 'Tsonga', '聪加语', 'Xitsonga', 'africa'),
  L('tt', 'tat', '', 'Tatar', '鞑靼语', 'Татар', 'asia'),
  L('tw', 'twi', '', 'Twi', '特威语', 'Twi', 'africa'),
  L('ty', 'tah', '', 'Tahitian', '塔希提语', 'Reo Tahiti', 'oceania'),
  L('ug', 'uig', '', 'Uighur', '维吾尔语', 'ئۇيغۇرچە', 'asia'),
  L('uk', 'ukr', '', 'Ukrainian', '乌克兰语', 'Українська', 'europe', true, 'ukrainian 乌克兰'),
  L('ur', 'urd', '', 'Urdu', '乌尔都语', 'اردو', 'asia'),
  L('uz', 'uzb', '', 'Uzbek', '乌兹别克语', "O'zbek", 'asia'),
  L('ve', 'ven', '', 'Venda', '文达语', 'Tshivenḓa', 'africa'),
  L('vi', 'vie', '', 'Vietnamese', '越南语', 'Tiếng Việt', 'asia', true, 'vietnamese 越南'),
  L('vo', 'vol', '', 'Volapük', '沃拉普克语', 'Volapük', 'other'),
  L('wa', 'wln', '', 'Walloon', '瓦隆语', 'Walon', 'europe'),
  L('wo', 'wol', '', 'Wolof', '沃洛夫语', 'Wolof', 'africa'),
  L('xh', 'xho', '', 'Xhosa', '科萨语', 'isiXhosa', 'africa'),
  L('yi', 'yid', '', 'Yiddish', '意第绪语', 'ייִדיש', 'europe', false, '旧代码 ji'),
  L('yo', 'yor', '', 'Yoruba', '约鲁巴语', 'Yorùbá', 'africa'),
  L('za', 'zha', '', 'Zhuang', '壮语', 'Saɯ cueŋƅ', 'asia'),
  L('zh', 'zho', 'chi', 'Chinese', '中文', '中文', 'asia', true, 'chinese 汉语 普通话 zh-cn zh-tw zh-hans zh-hant'),
  L('zu', 'zul', '', 'Zulu', '祖鲁语', 'isiZulu', 'africa')
];
export function normalizeLangInput(value) {
  return String(value || '')
    .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/　/g, ' ')
    .trim()
    .toLowerCase();
}
export function searchLanguages(query, region = 'all') {
  const q = normalizeLangInput(query);
  const pool = LANGUAGE_CODES.filter((t) => {
    if (region === 'all') return true;
    if (region === 'common') return t.common;
    return t.region === region;
  });
  if (!q) return pool;
  const scored = [];
  for (const t of pool) {
    let score = -1;
    if (t.a1 === q || t.a3 === q || t.a3b === q) score = 0;
    else if (t.a1.startsWith(q) || t.a3.startsWith(q)) score = 1;
    else if (t.zh.includes(q) || t.en.toLowerCase().includes(q)) score = 2;
    else if (t.nativeName.toLowerCase().startsWith(q) || (' ' + t.keywords.toLowerCase()).includes(' ' + q) || t.keywords.toLowerCase().startsWith(q)) score = 3;
    if (score >= 0) scored.push({ t, score });
  }
  scored.sort((a, b) => a.score - b.score || a.t.a1.localeCompare(b.t.a1));
  return scored.map((s) => s.t);
}
export function getByCode(code) {
  const q = normalizeLangInput(code);
  return LANGUAGE_CODES.find((t) => t.a1 === q || t.a3 === q || t.a3b === q) || null;
}
export function countByRegion() {
  const out = { all: LANGUAGE_CODES.length, common: 0 };
  for (const t of LANGUAGE_CODES) {
    out[t.region] = (out[t.region] || 0) + 1;
    if (t.common) out.common += 1;
  }
  return out;
}
export function buildLangSummary(t) {
  const parts = [`${t.zh} ${t.en}`, `ISO 639-1: ${t.a1}`, `ISO 639-3: ${t.a3}`];
  if (t.a3b) parts.push(`ISO 639-2/B: ${t.a3b}`);
  return parts.join(' · ');
}
