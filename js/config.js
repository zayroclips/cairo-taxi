/* الإعدادات العامة للعبة | Game tunables — عدّل الأرقام هنا بسهولة */
CT.CFG = {
  version: '3.1.0', build: 'bc2f447', deploy: 'b317',
  fuel: { idle: 0.03, perSpeed: 0.12, price: 1.2 },          // استهلاك البنزين (أقل بكتير من قبل)
  fare: { base: 35, perKm: 22, perMinWait: 4, min: 45 },      // الأجرة (أعلى)
  checkpoints: 3,                                              // عدد لجان البوليس (قليلة)
  saveKey: 'cairo-taxi.v2.save',
  settingsKey: 'cairo-taxi.v2.settings',
  // مستويات الجودة: [الاسم، دقة الشاشة، حجم الظل، مدى الرؤية، عدد المشاة، عدد العربيات، كشاف]
  // أهداف المرحلة ١: LOW أقل من 120 أمر رسم و150 ألف مثلث · MEDIUM 250 و300 ألف · HIGH 400 و500 ألف · ULTRA 600 و700 ألف
  // جدول واحد لكل مستويات الجودة — كل حاجة بتتظبط من هنا (زي جدول المرجع)
  // [الاسم، دقة العرض، حجم الظل، مدى الرسم، المشاة، العربيات، نيون، مدى الظل، مدى التفاصيل، الديكور، حجم الخامة]
  quality: [
    ['منخفض / LOW',    0.7, 0,    380,  34,  23, 0, 50,  90,  .3, 512],
    ['متوسط / MEDIUM', 1.0, 1024, 700,  68,  36, 0, 100, 140, .5, 1024],
    ['عالي / HIGH',    1.0, 2048, 1300, 120, 52, 1, 150, 220, 1,  1024],
    ['خرافي / ULTRA',  2.0, 2048, 1600, 170, 65, 1, 220, 320, 1,  2048]
  ],
  // أوقات اليوم: الجدول هو التصميم، والانتقال مجرد lerp بين صفين
  tod: [
    { n:'صباح / MORNING',   elev:28, azim:120,  sun:'#fff0d2', sunI:1.7, zen:'#8fc0ee', hor:'#dfe8ee', fog:.0018, exp:0.96, amb:.10, ambSky:'#cfe4ff', ambGnd:'#8a7f6a' },
    { n:'ظهر / AFTERNOON',  elev:38, azim:105, sun:'#ffe6bd', sunI:1.8, zen:'#5f9ede', hor:'#e7dcc4', fog:.0011, exp:0.94, amb:.22, ambSky:'#d8e8ff', ambGnd:'#9a8a72' },
    { n:'مغرب / SUNSET',    elev:22, azim:272, sun:'#ff9a52', sunI:1.5, zen:'#2f5aa8', hor:'#f2a468', fog:.0018, exp:1.02, amb:.07, ambSky:'#ffc9a0', ambGnd:'#5a4a45' },
    { n:'غروب / DUSK',      elev:3,  azim:300, sun:'#8a7fd0', sunI:.35, zen:'#1b2a52', hor:'#7d5a6a', fog:.0022, exp:1.40, amb:.26, ambSky:'#5a6a9a', ambGnd:'#2a2530' },
    { n:'ليل / NIGHT',      elev:38, azim:200, sun:'#b8bfff', sunI:.75, zen:'#0a1330', hor:'#16203c', fog:.0022, exp:1.30, amb:.05, ambSky:'#3a4a7a', ambGnd:'#14141c' }
  ],
  perf: {
    texMax: 12,          // أقصى عدد تكستشرات في المشهد
    anisoMax: 4,         // أقصى أنيزوتروبي
    buildingLod: 250,    // أبعد من كده المباني بمادة لون واحد
    pedFar: 120,         // مشاة أبعد من كده بأنيميشن مبسط
    vehicleFar: 700,     // أي عربية أبعد من كده تتشال
    cullEvery: 0.25      // كل قد إيه بنحسب قرار الرسم
  }
};
