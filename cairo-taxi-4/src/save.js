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
      lsObj.getItem = function (k) { try { if (PREFIX.test(String(k))) { const s = store(); if (s) { const v = s.get(k); if (has(v)) return String(v); } } } catch (e) {} return g1.call(this, k); };
      lsObj.setItem = function (k, v) { if (PREFIX.test(String(k)) && String(v) === '') return r1.call(this, k); try { if (PREFIX.test(String(k))) { const s = store(); if (s) s.set(k, String(v)); } } catch (e) {} return s1.call(this, k, v); };
      lsObj.removeItem = function (k) { try { if (PREFIX.test(String(k))) { const s = store(); if (s) s.remove(k); } } catch (e) {} return r1.call(this, k); };
    } catch (e) {}
    /* تنضيف المفاتيح الموبوظة: أي مفتاح لعبة متخزّن بقيمة فاضية بيتشال، فاللعبة
       ترجع للقيمة الافتراضية بدل ما تقرا صفر. ده إصلاح للحفظ اللي ضاع قبل كده. */
    try {
      const bad = [];
      for (let i = 0; i < lsObj.length; i++) { const k = lsObj.key(i); if (k && PREFIX.test(k) && get0.call(lsObj, k) === '') bad.push(k); }
      for (const k of bad) {
        try {
          const s2 = store(); const cv = s2 ? s2.get(k) : null;
          if (has(cv)) set0.call(lsObj, k, String(cv)); else lsObj.removeItem(k);
        } catch (e) {}
      }
    } catch (e) {}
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
