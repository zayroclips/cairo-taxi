// Compile this to false in production; test saves never touch normal gameplay saves.
export const QA_MODE=__CT4_QA_BUILD__&&new URLSearchParams(location.search).get('qa')==='1';
// بادئة الـQA بتتحط في مكان واحد بس: اللفّة اللي تحت على localStorage.
// saveKey بقت هوية (بترجّع المفتاح زي ما هو) — قبل كده كانت بتضيف ct4.qa.
// واللفّة كمان بتضيفه، فالمفتاح كان بيتخزن ct4.qa.ct4.meta.v1 والهارنس بيتلخبط.
export const saveKey=(key)=>key;

// أي جولة بـ?qa=1 كانت بتسيب كومبو ومشاوير في حفظ اللاعب (ct4.eco.v1 · ct4.trips.v1)
// لأن التحمية كانت على المحفظة بس. بنعزل كل مفاتيح ct4.* في وضع الـQA مرة واحدة هنا،
// فمافيش وحدة تقدر تنسى تستخدم saveKey().
/* b656 (مينا): ?qa=1&keep=1 بيلغي بادئة ct4.qa. كلها — اللعبة بتشتغل على مفاتيح
   اللعب الحقيقي زيها زي النسخة العادية، فأي حفظ بتكتبه بيتشاف بعد الريفريش. */
const QA_KEEP = (() => { try { return new URLSearchParams(location.search).get('keep') === '1'; } catch (e) { return false; } })();
if (QA_MODE && !QA_KEEP) {
  try {
    const P = 'ct4.';
    const Q = 'ct4.qa.';
    const map = (k) => {
      if (typeof k !== 'string' || k.indexOf(Q) === 0) return k;
      return Q + (k.indexOf(P) === 0 ? k.slice(P.length) : k);
    };
    const ls = window.localStorage;
    const g = ls.getItem.bind(ls), st = ls.setItem.bind(ls), rm = ls.removeItem.bind(ls);
    // defineProperty مش assignment: لو حطينا الدوال كخصائص عادية، Object.keys(localStorage)
    // بيرجّع getItem/setItem/removeItem مع المفاتيح ويلخبط أي هارنس بيعدّ المفاتيح.
    const def = (k, fn) => Object.defineProperty(ls, k, { value: fn, enumerable: false, writable: true, configurable: true });
    def('getItem', (k) => g(map(k)));
    def('setItem', (k, v) => st(map(k), v));
    def('removeItem', (k) => rm(map(k)));
    /* b532 (الإدارة/مينا): جولة الفحص كانت بتبدأ بعربية مضروبة ٨٦٪ وبنزين ناقص،
       فكل اختبار بيتبدأ من وضع مش نضيف. وضع الفحص بقى بيتصفّر مع كل تحميل:
       بنمسح كل مفاتيح ct4.qa.* قبل ما اللعبة تقرا حاجة. */
    /* b655: ?qa=1&keep=1 بيسيب المفاتيح زي ما هي — من غيره كل تحميل بيصفّر
       ct4.qa.* فاختبار «اكتب وبعدين ريفريش» مستحيل ينجح في وضع الفحص. */
    const KEEP = new URLSearchParams(location.search).get('keep') === '1';
    try {
      const kill = [];
      for (let i = 0; i < ls.length; i++) { const k = ls.key(i); if (k && k.indexOf(Q) === 0) kill.push(k); }
      if (!KEEP) for (const k of kill) rm(k);
    } catch (e) {}
  } catch (e) {}
}
