// الترجمة: قاموس عربي → إنجليزي + تبديل نص الواجهة كلها
// المصدر: src/strings.en.json (من صوفيا). أي نص قيمته SKIP يفضل عربي (أسماء شوارع وأماكن).
import DATA from './strings.en.json';

const MAP = new Map();
for (const s of (DATA && DATA.strings) || []) {
  const ar = (s.ar || '').trim();
  const en = (s.en || '').trim();
  if (!ar || !en || en.toUpperCase() === 'SKIP') continue;
  /* b1132 (الإدارة): كومنت كود دخل جدول النصوص كأنه نص للاعب (s0578). الفلتر هنا بيمنع
     أى مدخل بيبدأ بـ/* أو // من إنه يبقى مفتاح ترجمة، حتى لو المولّد رجّعه تانى. */
  if (/^(\/\*|\/\/)/.test(ar)) continue;
  if (!MAP.has(ar)) MAP.set(ar, en);
}

const KEY = 'ct4.lang';
export function detectLang() {
  if (globalThis.CT4_LANG === 'ar' || globalThis.CT4_LANG === 'en') return globalThis.CT4_LANG;
  try {
    const q = new URLSearchParams(location.search).get('lang');
    if (q === 'ar' || q === 'en') return q;
    const saved = localStorage.getItem(KEY);
    if (saved === 'ar' || saved === 'en') return saved;
  } catch (e) {}
  // الافتراضي عربي: كان بياخد لغة المتصفح، فأي متصفح إنجليزي كان بيفتح لعبة إنجليزية
  // للاعب المصري. التغيير من الإعدادات (?lang=en بيفضل شغال للينك الإنجليزي).
  return 'ar';
}
let lang = detectLang();
export const getLang = () => lang;
export function setLang(v) {
  lang = v === 'en' ? 'en' : 'ar';
  globalThis.CT4_LANG = lang;
  try { localStorage.setItem(KEY, lang); } catch (e) {}
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', lang);
      history.replaceState(history.state, '', url);
    }
  } catch (e) {}
  applyDir();
  translateTree(document.body, true);
  // أي واجهة بتتبني بالكود (زي بانل الزباين) بتسمع الحدث ده وتعيد رسم نفسها
  try { document.dispatchEvent(new CustomEvent('ct4:lang', { detail: lang })); } catch (e) {}
  return lang;
}
globalThis.ct4SetUiLanguage = setLang;
// ترجمة نص واحد (للسلاسل المتركّبة اللي الكود بيبنيها)
export const isEn = () => lang === 'en';
// الاتجاه مش بس على <html>: كارت شاشة البداية كان بيفضل RTL فالنص الإنجليزي بيتقري غلط
function applyDir() {
  try {
    const ltr = lang === 'en';
    document.documentElement.lang = lang;
    document.documentElement.dir = ltr ? 'ltr' : 'rtl';
    const card = document.querySelector('#intro .icard');
    if (card) { card.dir = ltr ? 'ltr' : 'rtl'; card.style.textAlign = ltr ? 'left' : 'right'; }
    for (const el of document.querySelectorAll('#intro .iline, #intro .isub, #intro .ititle')) el.dir = ltr ? 'ltr' : 'rtl';
    // صف مفاتيح شاشة البداية متكتوب بترتيب عربي؛ في الإنجليزي بنعكسه عشان يبقى Left · Right · Brake · Fuel
    const keys = document.querySelector('#intro .ikeys');
    if (keys) { keys.dir = ltr ? 'ltr' : 'rtl'; keys.style.flexDirection = ltr ? 'row-reverse' : 'row'; }
    const boot = document.getElementById('boot');
    if (boot) boot.dir = ltr ? 'ltr' : 'rtl';
    // زرار اللغة في شاشة البداية: لازم يقول اللغة اللي هيروحلها، مش اللي هو فيها.
    // applyDir بتشتغل من setLang مباشرة، فمن غير السطور دي الزرار بيفضل على لغة الضغطة اللي قبلها
    // لحد ما الباندل يخلص تحميل ويعيد الرسم.
    const lb = document.getElementById('langBtn');
    if (lb) {
      lb.innerHTML = '<span aria-hidden="true">⇄</span> ' + (ltr ? '<span lang="ar">العربية</span>' : '<span lang="en">English</span>');
      lb.setAttribute('aria-label', ltr ? 'Switch to Arabic' : 'بدّل للإنجليزية');
    }
  } catch (e) {}
}
// وحدة الفلوس: EGP في الإنجليزي، ج.م في العربي — نفس الوحدة في كل شاشة
// أرقام الواجهة من مكان واحد. القاعدة اللي المالك طلبها:
//  - «hud»: لاتيني دايمًا (العداد، السرعة، المسافة، الوقت) — الأرقام الهندية على شاشة
//    صغيرة بتتقرأ أبطأ، ومش عايزين نبطّأ اللعب.
//  - «menu»: بلغة الصفحة (عربي-هندي في العربي) للقوائم والكروت.
const AR_DIGITS = '0123456789';
/* b464 (قرار main 16/12 بعد تدقيق الترجمة): أرقام لاتينية في كل حاجة — كان في قاعدة أقدم
   من المالك بتخلي الـHUD لاتيني والقوائم هندي، والنتيجة كانت خلط في نفس الشاشة
   («لجنة ٢» جنب «لجنة 1»). الـwhere اتسابت في التوقيع عشان النداءات ماتتغيرش. */
export const num = (n, where = 'menu') => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  /* b528 (الإدارة/صوفيا، ١٦/١٢): القاعدة بقت «كل الأرقام عربية في الواجهة العربية».
     b464 كان بيسيبها لاتينية وده اللي طلّع «٢١.٦ كم/س» و«لجنة 1» جنب «لجنة ٢».
     الإنجليزية بتفضل لاتينية، والعربي بياخد ٠-٩ والفاصلة العشرية ٫ */
  /* b530 (الإدارة): الأرقام لاتينية في كل حاجة — عداد السرعة والأجرة والوقت بيتقروا أسرع
     باللاتيني، ومفيش خليط. رجوع لقاعدة b464. */
  return v < 0 ? '-' + Math.abs(v) : String(v);
};
// من غير حروف عزل (U+2066/2069): بعض الخطوط بترسمها كعلامة «،» وسط النص.
// الترتيب بيتظبط في الـHTML بـ<bdi dir="ltr"> حوالين المبلغ.
export const money = (n, where = 'menu') => num(n, where) + (isEn() ? ' EGP' : ' ج.م');
/* b1132 (الإدارة): `t()` كانت بترجّع العربي فى صمت لما المفتاح ناقص، فالوضع الإنجليزى
   بيتكسر من غير ما حد يعرف. دلوقتى: فى وضع التطوير/الفحص بيطبع تحذير بالمفتاح الناقص
   (مرة واحدة لكل مفتاح)، والمفاتيح بتتجمّع فى __ct4MissingEn() عشان تتنضف دفعة واحدة. */
const MISSING_EN = new Set();
const WARN_MISSING = (() => { try { return (typeof __CT4_QA_BUILD__ !== 'undefined' && __CT4_QA_BUILD__) || /(?:^|[?&])(qa|dev)=1/.test(location.search); } catch (e) { return false; } })();
try { globalThis.__ct4MissingEn = () => Array.from(MISSING_EN); } catch (e) {}
export const t = (ar) => {
  if (lang !== 'en') return ar;
  const k = String(ar).trim();
  const hit = MAP.get(k);
  if (hit) return hit;
  if (k && !MISSING_EN.has(k)) {
    MISSING_EN.add(k);
    if (WARN_MISSING) { try { console.warn('[i18n] missing EN key:', k.slice(0, 90)); } catch (e) {} }
  }
  return ar;
};
// ترجمة أي جملة مركّبة: بنقسّمها على الفواصل ونترجم الأجزاء المعروفة
export function tLine(str) {
  if (lang !== 'en' || !str) return str;
  const whole = MAP.get(String(str).trim());
  if (whole) return whole;
  return String(str).split(/(\s+·\s+)/).map((part) => MAP.get(part.trim()) || part).join('');
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CANVAS', 'INPUT', 'TEXTAREA']);
// النص العربي الأصلي لكل عقدة اتترجمت — من غيره الرجوع للعربي بيسيب الواجهة إنجليزي
const ORIG_TEXT = globalThis.CT4_ORIG_TEXT || new WeakMap();
const ORIG_ATTR = new WeakMap();
const ATTRS = ['aria-label', 'title', 'placeholder'];
function translateNode(node) {
  if (!node) return;
  if (node.nodeType === 3) {
    const raw = node.nodeValue;
    const key = raw.trim();
    if (!key) return;
    const en = MAP.get(key);
    if (en) { if (!ORIG_TEXT.has(node)) ORIG_TEXT.set(node, raw); node.nodeValue = raw.replace(key, en); }
    return;
  }
  if (node.nodeType !== 1) return;
  const el = node;
  if (SKIP_TAGS.has(el.tagName) || el.hasAttribute('data-no-i18n')) return;
  for (const attr of ATTRS) {
    const v = el.getAttribute && el.getAttribute(attr);
    if (!v) continue;
    const en = MAP.get(v.trim());
    if (!en) continue;
    let saved = ORIG_ATTR.get(el);
    if (!saved) { saved = {}; ORIG_ATTR.set(el, saved); }
    if (saved[attr] === undefined) saved[attr] = v;
    el.setAttribute(attr, en);
  }
  for (let c = el.firstChild; c; c = c.nextSibling) translateNode(c);
}
// الرجوع للعربي: بنرجّع النص اللي اتخزّن وقت الترجمة
function restoreNode(node) {
  if (!node) return;
  if (node.nodeType === 3) {
    const o = ORIG_TEXT.get(node);
    if (o != null) { node.nodeValue = o; ORIG_TEXT.delete(node); }
    return;
  }
  if (node.nodeType !== 1) return;
  const el = node;
  if (SKIP_TAGS.has(el.tagName) || el.hasAttribute('data-no-i18n')) return;
  const saved = ORIG_ATTR.get(el);
  if (saved) { for (const a in saved) el.setAttribute(a, saved[a]); ORIG_ATTR.delete(el); }
  for (let c = el.firstChild; c; c = c.nextSibling) restoreNode(c);
}
export function translateTree(root, force) {
  if (!root) return;
  // في العربي مفيش ترجمة — بالعكس، بنرجّع أي نص اتترجم قبل كده (تبديل اللغة من الإعدادات)
  if (lang !== 'en') { restoreNode(root); return; }
  translateNode(root);
}
export function startI18n() {
  applyDir();
  if (lang === 'en') translateTree(document.body);
  if (typeof MutationObserver === 'undefined') return lang;
  let pending = false;
  const obs = new MutationObserver((list) => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      if (lang !== 'en') return;   // اتغيّرت اللغة قبل ما الترجمة تنفّذ
      for (const m of list) {
        if (m.type === 'characterData') translateNode(m.target);
        else for (const n of m.addedNodes) translateNode(n);
      }
    }, 60);
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  return lang;
}
