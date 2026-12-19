/* جسر الحفظ — مصدر واحد على المنصة، وlocalStorage بديل برّاها.
   وثائق CrazyGames: SDK.data نفس API الـlocalStorage و**متزامن** (getItem/setItem/removeItem
   بيرجّعوا القيمة على طول)، فمفيش await في أي مكان. سقف ١ ميجا.
   الطريقة: بنلف دالة واحدة حول Storage.prototype لمفاتيح اللعبة بس، فكل الـ٤٣ موضع اللي
   بيكتبوا حفظ بيمروا من هنا من غير ما نلمسهم. أي خطأ = رجوع للـlocalStorage الأصلي. */
const PREFIX = /^(ct4|cairo-taxi4)\./;
let installed = false;
/* b639 (تقرير مينا): القيمة الفاضية = مفيش قيمة. سحابة المنصة بترجّع '' لمفتاح مش
   موجود، والكود كان بيصدّقها (v != null) فكان بيقرا الفلوس والجواهر واللغة صفر.
   وبنفس المبدأ أي كتابة بقيمة فاضية بتتشال بدل ما تتخزن فاضية. */
const has = (v) => v != null && String(v) !== '';

function store() {
  try {
    const cg = (typeof window !== 'undefined') ? window.CG : null;
    if (cg && cg.isReady && cg.isReady() && cg.store) return cg.store;
  } catch (e) {}
  return null;
}

export function installSaveBridge() {
  if (installed || typeof window === 'undefined' || !window.Storage) return installed;
  installed = true;
  try {
    /* مهم: في كروم `localStorage.setItem` ملكية على الكائن نفسه (own property) مش على
       Storage.prototype — فلفّ البروتوتايب لوحده مش بيمسك أي نداء. بنلف الاتنين. */
    const proto = window.Storage.prototype;
    const get0 = proto.getItem, set0 = proto.setItem, rem0 = proto.removeItem;
    const lsObj = window.localStorage;
    proto.getItem = function (k) {
      try {
        if (PREFIX.test(String(k))) {
          const s = store();
          if (s) { const v = s.get(k); if (has(v)) return String(v); }
        }
      } catch (e) {}
      return get0.call(this, k);
    };
    proto.setItem = function (k, v) {
      if (PREFIX.test(String(k)) && String(v) === '') return rem0.call(this, k);   // ممنوع نخزّن فاضي
      try {
        if (PREFIX.test(String(k))) {
          const s = store();
          if (s) s.set(k, String(v));
        }
      } catch (e) {}
      return set0.call(this, k, v);   // المحلي دايماً بيتكتب كمرآة
    };
    proto.removeItem = function (k) {
      try {
        if (PREFIX.test(String(k))) { const s = store(); if (s) s.remove(k); }
      } catch (e) {}
      return rem0.call(this, k);
    };
    try {
      const g1 = lsObj.getItem, s1 = lsObj.setItem, r1 = lsObj.removeItem;
      /* b815 (الإدارة): اللفّ كان بيتحط كخاصية عادية فبيظهر في Object.keys(localStorage)
         باسم getItem/setItem/removeItem — وأي كود بيعدّ المفاتيح بيكتبهم بقيمة "null".
         defineProperty + enumerable:false بيخليهم مخفيين زي qa-mode. */
      const def = (k, fn) => { try { Object.defineProperty(lsObj, k, { value: fn, enumerable: false, writable: true, configurable: true }); } catch (e) { try { lsObj[k] = fn; } catch (e2) {} } };
      def('getItem', function (k) { try { if (PREFIX.test(String(k))) { const s = store(); if (s) { const v = s.get(k); if (has(v)) return String(v); } } } catch (e) {} return g1.call(this, k); });
      def('setItem', function (k, v) { if (PREFIX.test(String(k)) && String(v) === '') return r1.call(this, k); try { if (PREFIX.test(String(k))) { const s = store(); if (s) s.set(k, String(v)); } } catch (e) {} return s1.call(this, k, v); });
      def('removeItem', function (k) { try { if (PREFIX.test(String(k))) { const s = store(); if (s) s.remove(k); } } catch (e) {} return r1.call(this, k); });
      /* تنضيف المفاتيح الوهمية اللي اتكتبت قبل الإصلاح */
      try { for (const bad of ['getItem', 'setItem', 'removeItem', 'key', 'clear', 'length']) { if (g1.call(lsObj, bad) !== null) r1.call(lsObj, bad); } } catch (e) {}
    } catch (e) {}
    /* b655: خطوة التنضيف اتشالت — كانت بتمسح مفاتيح سليمة لما طبقة السحابة ترجّع فاضي. */
    return true;
  } catch (e) { return false; }
}

/* ترحيل لمرة واحدة: أي مفتاح موجود محليًا ومش موجود في السحابة بيترفع. مفيش مسح للمحلي. */
export function migrateLocalToCloud() {
  const s = store();
  if (!s) return { moved: 0, reason: 'no-sdk' };
  let moved = 0;
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && PREFIX.test(k)) keys.push(k); }
    for (const k of keys) {
      const local = localStorage.getItem(k);
      const cloud = s.get(k);
      if (has(local) && (!has(cloud) || String(cloud) !== String(local))) { s.set(k, String(local)); moved++; }
    }
  } catch (e) {}
  return { moved };
}

export function cloudReady() { return !!store(); }
