// أسماء الشوارع والمحلات وأرقام العقارات — عربي وتحته إنجليزي زي الواقع
// كل النصوص هنا مكتوبة بلهجة الشارع المصري الحقيقي، مش ترجمة حرفية.

export const STREETS = [
  { ar: 'شارع طلعت حرب',   en: 'TALAAT HARB ST',        zone: 'وسط البلد' },
  { ar: 'شارع قصر النيل',  en: 'QASR EL NIL ST',        zone: 'وسط البلد' },
  { ar: 'شارع شريف',       en: 'SHERIF ST',             zone: 'وسط البلد' },
  { ar: 'شارع محمود بسيوني', en: 'MAHMOUD BASSIOUNY ST', zone: 'وسط البلد' },
  { ar: 'شارع عبد الخالق ثروت', en: 'ABDEL KHALEK THARWAT ST', zone: 'وسط البلد' },
  { ar: 'شارع التحرير',    en: 'EL TAHRIR ST',          zone: 'وسط البلد' },
  { ar: 'شارع الجمهورية',  en: 'EL GOMHORIA ST',        zone: 'وسط البلد' },
  { ar: 'شارع ٢٦ يوليو',   en: '26TH OF JULY ST',       zone: 'وسط البلد' },
  { ar: 'ميدان التحرير',   en: 'TAHRIR SQUARE',         zone: 'وسط البلد' },
  { ar: 'شارع البستان',    en: 'EL BUSTAN ST',          zone: 'وسط البلد' },
  { ar: 'شارع عماد الدين', en: 'EMAD EL DIN ST',        zone: 'وسط البلد' },
  { ar: 'شارع الجلاء',     en: 'EL GALA ST',            zone: 'وسط البلد' },
  { ar: 'شارع رمسيس',      en: 'RAMSEES ST',            zone: 'وسط البلد' },
  { ar: 'شارع الألفي',     en: 'EL ALFI ST',            zone: 'وسط البلد' },
  { ar: 'شارع نوبار',      en: 'NOUBAR ST',             zone: 'وسط البلد' },
];

// shop kinds تتحكم في شكل الواجهة الزجاجية واللون
export const SHOPS = [
  { ar: 'مقهى ريش',              en: 'CAFE RICHE',        kind: 'cafe',    bg: '#5b1c15', fg: '#f3d9a4', tel: '٠١٠٠ ٢٤٧ ٣١٩٨' },
  { ar: 'سينما مترو',            en: 'METRO CINEMA',      kind: 'cinema',  bg: '#8d1b2c', fg: '#ffe9b0', tel: '' },
  { ar: 'عمر أفندي',             en: 'OMAR EFFENDI',      kind: 'store',   bg: '#123f6d', fg: '#ffffff', tel: '' },
  { ar: 'حلواني العبد',          en: 'EL ABD PATISSERIE', kind: 'sweets',  bg: '#7a1120', fg: '#f7e2b0', tel: '٠١٩ ٢٢٢ ٢٥٧٤' },
  { ar: 'صيدلية العزبي',         en: 'EL EZABY PHARMACY', kind: 'pharmacy',bg: '#0d5c2f', fg: '#ffffff', tel: '١٩٦٠٠' },
  { ar: 'كشري أبو طارق',         en: 'ABOU TAREK KOSHARY',kind: 'food',    bg: '#c2410c', fg: '#fff7d6', tel: '٠١٢ ٢٣٠ ١٩٨٨' },
  { ar: 'جروبي',                 en: 'GROPPI',            kind: 'cafe',    bg: '#1f3b2c', fg: '#e8d9a8', tel: '' },
  { ar: 'بقالة الحاج سيد',        en: 'EL HAG SAYED GROCERY', kind: 'grocery', bg: '#0f5132', fg: '#fff3c4', tel: '٠١٠ ١٤٢ ٦٦٩٠' },
  { ar: 'فرن التحرير الآلي',      en: 'TAHRIR BAKERY',    kind: 'bakery',  bg: '#7c2d12', fg: '#ffe8bd', tel: '٠١١ ٢٧٣ ٤٤١٠' },
  { ar: 'مكتبة النهضة',          en: 'EL NAHDA BOOKSHOP', kind: 'books',   bg: '#1e3a8a', fg: '#ffffff', tel: '' },
  { ar: 'جزارة الحاج رمضان',      en: 'HAG RAMADAN BUTCHER', kind: 'butcher', bg: '#7f1d1d', fg: '#ffe4c4', tel: '٠١٢ ٨٨٨ ٤٤٥٥' },
  { ar: 'عصير الرشيدي',          en: 'EL RASHIDY JUICE',  kind: 'juice',   bg: '#166534', fg: '#fef08a', tel: '' },
  { ar: 'مشغل النور',            en: 'EL NOUR TAILOR',    kind: 'tailor',  bg: '#3f2d64', fg: '#f4e8c8', tel: '٠١٠ ٩٩٧ ٢٢٦١' },
  { ar: 'موبايلات السلام',        en: 'EL SALAM MOBILES',  kind: 'mobile',  bg: '#0c4a6e', fg: '#e0f2fe', tel: '٠١٥ ٥٤٤ ٧٧١٢' },
  { ar: 'كافيتيريا النجوم',       en: 'EL NOGOUM CAFETERIA', kind: 'cafe',  bg: '#7c1d3f', fg: '#ffe9f0', tel: '' },
  { ar: 'حدايد وبويات الأمانة',    en: 'EL AMANA HARDWARE', kind: 'hardware', bg: '#374151', fg: '#fde68a', tel: '٠١٢ ٦٦١ ٣٣٨٨' },
  { ar: 'صيدلية الشفاء',          en: 'EL SHEFA PHARMACY', kind: 'pharmacy', bg: '#065f46', fg: '#ffffff', tel: '' },
  { ar: 'كشري التحرير',          en: 'TAHRIR KOSHARY',    kind: 'food',    bg: '#b45309', fg: '#fffbeb', tel: '٠١١ ١١٩ ٤٤٧٧' },
  { ar: 'مطعم الطيبات',          en: 'EL TAYEBAT RESTAURANT', kind: 'food', bg: '#7f1d1d', fg: '#fff7ed', tel: '' },
  { ar: 'أجهزة كهربائية النصر',   en: 'EL NASR ELECTRICS', kind: 'electric', bg: '#1e40af', fg: '#ffffff', tel: '٠١٢ ٣٣١ ٩٩٨٧' },
  { ar: 'نظارات الشرق',          en: 'EL SHARK OPTICS',   kind: 'optics',  bg: '#0f766e', fg: '#ecfeff', tel: '' },
  { ar: 'بطاطين وألحفة رجب',      en: 'RAGAB BLANKETS',    kind: 'textile', bg: '#831843', fg: '#ffe4e6', tel: '٠١٠ ٢٢٥ ٦٦٧٤' },
  { ar: 'مخبز الفطائر الشامي',    en: 'EL SHAMI FATIR',    kind: 'bakery',  bg: '#a16207', fg: '#fefce8', tel: '' },
];

export const SHOP_FALLBACK = { ar: 'محل', en: 'SHOP', kind: 'store', bg: '#1f2937', fg: '#ffffff', tel: '' };

// أسطر صغيرة على اللافتات زي الواقع المصري
export const TAGLINES = ['جميع أنواع الحلويات الشرقية والغربية', 'جملة وقطاعي', 'خدمة ٢٤ ساعة', 'أسعار الجملة', 'توصيل للمنازل', 'مستورد ووكيل', 'خصم ٢٠٪ على الكاش'];
