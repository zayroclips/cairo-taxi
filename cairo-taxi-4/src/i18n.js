// الترجمة: قاموس عربي → إنجليزي + تبديل نص الواجهة كلها
// المصدر: src/strings.en.json (من صوفيا). أي نص قيمته SKIP يفضل عربي (أسماء شوارع وأماكن).
import DATA from './strings.en.json';

const MAP = new Map();
for (const s of (DATA && DATA.strings) || []) {
  const ar = (s.ar || '').trim();
  const en = (s.en || '').trim();
  if (!ar || !en || en.toUpperCase() === 'SKIP') continue;
  if (!MAP.has(ar)) MAP.set(ar, en);
}

const KEY = 'ct4.lang';
export function detectLang() {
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
  try { localStorage.setItem(KEY, lang); } catch (e) {}
  try { document.documentElement.lang = lang; document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl'; } catch (e) {}
  translateTree(document.body, true);
  // اللوجو: «Cairo Taxi» لازم يتقرا لاتيني من الشمال لليمين، وإلا الاتجاه بيقلبه «TAXI» فوق «Cairo»
  try { const lg = document.querySelector('#lobby h1'); if (lg) lg.dir = lang === 'en' ? 'ltr' : 'rtl'; } catch (e) {}
  return lang;
}
// ترجمة نص واحد (للسلاسل المتركّبة اللي الكود بيبنيها)
export const isEn = () => lang === 'en';
// وحدة الفلوس: EGP في الإنجليزي، ج.م في العربي — نفس الوحدة في كل شاشة
export const money = (n) => {
  // أي رقم فلوس بيتقرّب لـ٢ عشري قبل العرض — كان بيطلع 6.8700000000000045 و +-0.165
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return (v < 0 ? '-' + Math.abs(v) : String(v)) + (isEn() ? ' EGP' : ' ج.م');
};
export const t = (ar) => (lang === 'en' ? (MAP.get(String(ar).trim()) || ar) : ar);
// ترجمة أي جملة مركّبة: بنقسّمها على الفواصل ونترجم الأجزاء المعروفة
export function tLine(str) {
  if (lang !== 'en' || !str) return str;
  const whole = MAP.get(String(str).trim());
  if (whole) return whole;
  return String(str).split(/(\s+·\s+)/).map((part) => MAP.get(part.trim()) || part).join('');
}

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CANVAS', 'INPUT', 'TEXTAREA']);
function translateNode(node) {
  if (!node) return;
  if (node.nodeType === 3) {
    const raw = node.nodeValue;
    const key = raw.trim();
    if (!key) return;
    const en = MAP.get(key);
    if (en) node.nodeValue = raw.replace(key, en);
    return;
  }
  if (node.nodeType !== 1) return;
  const el = node;
  if (SKIP_TAGS.has(el.tagName)) return;
  for (const attr of ['aria-label', 'title', 'placeholder']) {
    const v = el.getAttribute && el.getAttribute(attr);
    if (v) { const en = MAP.get(v.trim()); if (en) el.setAttribute(attr, en); }
  }
  for (let c = el.firstChild; c; c = c.nextSibling) translateNode(c);
}
export function translateTree(root, force) {
  // مفيش ترجمة في الوضع العربي — الكارت والشاشات لازم تفضل عربي بالكامل
  if (lang !== 'en') return;
  if (!root) return;
  translateNode(root);
}
export function startI18n() {
  try {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
  } catch (e) {}
  if (lang !== 'en' || typeof MutationObserver === 'undefined') return lang;
  translateTree(document.body);
  let pending = false;
  const obs = new MutationObserver((list) => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      for (const m of list) {
        if (m.type === 'characterData') translateNode(m.target);
        else for (const n of m.addedNodes) translateNode(n);
      }
    }, 60);
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  return lang;
}
