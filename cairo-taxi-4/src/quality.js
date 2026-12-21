// مستويات الجودة — كل حاجة بتتظبط من هنا
export const PRESETS = {
  ultra: {
    key:'ultra', label:'خرافي', labelEn:'ULTRA',
    scaling: 1.0, shadow: 1024, shadowBlur: 24, ssao: true, ssaoSamples: 16,
    fxaa: true, bloom: true, glow: true, envIntensity: 1.0, texSize: 1024,
    peds: 340, parked: 2, drawDist: 360, aniso: 8, reflections: true, grass: true
  },
  high: {
    key:'high', label:'عالي', labelEn:'HIGH',
    scaling: 1.0, shadow: 1024, shadowBlur: 20, ssao: false, ssaoSamples: 8,
    fxaa: true, bloom: true, glow: true, envIntensity: 0.95, texSize: 512,
    peds: 300, parked: 2, drawDist: 320, aniso: 4, reflections: true, grass: true
  },
  medium: {
    key:'medium', label:'متوسط', labelEn:'MEDIUM',
    scaling: 1.15, shadow: 0, shadowBlur: 0, ssao: false, ssaoSamples: 4,
    fxaa: true, bloom: false, glow: true, envIntensity: 0.9, texSize: 512,
    peds: 300, parked: 2, drawDist: 280, aniso: 2, reflections: false, grass: true
  },
  mobile: {
    key:'mobile', label:'منخفض (موبايل)', labelEn:'MOBILE',
    scaling: 1.45, shadow: 0, shadowBlur: 0, ssao: false, ssaoSamples: 2,
    fxaa: false, bloom: false, glow: false, envIntensity: 0.85, texSize: 256,
    peds: 140, parked: 3, drawDist: 240, aniso: 4, reflections: false, grass: false
  }
};
export function isPhone() {
  /* b1222 (شروط CrazyGames): الدوكيومنت بيقول صريح متستخدمش لمس/maxTouchPoints لتحديد
     موبايل، لأن لابتوبات كتير بشاشة لمس. لو SDK المنصة موجود بناخد تصنيفه الأول. */
  try {
    const cg = (typeof window !== 'undefined' && window.CG) ? window.CG : null;
    const info = cg && cg.systemInfo ? cg.systemInfo() : null;
    const t = info && info.device && info.device.type;
    if (t === 'mobile') return true;
    if (t === 'desktop' || t === 'tablet') return false;
  } catch (e) {}
  const ua = navigator.userAgent || '';
  const vw = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  const touch = (navigator.maxTouchPoints || 0) > 1;
  const dpr = window.devicePixelRatio || 1;
  /* b465: أي إشارة موبايل كفاية — لمس، أو عرض أقل من ٦٠٠، أو dpr أكبر من ٢.
     قبل كده جهاز لمس بعرض ٧٦٨ (تابلت/موبايل بوضع أفقي) كان بياخد preset أعلى،
     والمباني في الـpreset الأعلى هندستها كاملة — ١٦٠ ألف مثلث بقت ٣٢٠ ألف. */
  /* b466: اللمس لوحده مش كفاية — لابتوب بشاشة لمس مش موبايل. اللمس بيعني موبايل
     لما يكون معاه عرض صغير (< ٩٠٠). التليفونات كلها بتتمسك من dpr > ٢ أو العرض. */
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || vw < 600 || dpr > 2 || (touch && vw < 900) || vw <= 520;
}
export function detectPreset() {
  const ua = navigator.userAgent || '';
  const vw = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  const touch = (navigator.maxTouchPoints || 0) > 1;
  // أي شاشة ضيقة (موبايل طولي 390) تبدأ على mobile حتى لو المتصفح مش معلن موبايل
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (touch && vw < 820) || vw <= 520;
  if (mobile) return 'mobile';
  const cores = navigator.hardwareConcurrency || 4;
  if (cores >= 8) return 'high';
  return 'medium';
}
/* b465: إصدار لمنطق التصنيف — أي تغيير هنا بيتجاهل القيمة المحفوظة القديمة مرة واحدة */
const PRESET_VERSION = '2';
export function loadQuality() {
  try {
    const qp = new URLSearchParams(location.search).get('q');
    if (qp && PRESETS[qp]) return qp;   // ?q= لسه بيتخطى كل حاجة (للفحص)
  } catch (e) {}
  const phone = isPhone();
  /* b465: القيمة المحفوظة من نسخة قديمة من منطق التصنيف بتتمسح مرة واحدة */
  try {
    if (localStorage.getItem('ct4.quality.v') !== PRESET_VERSION) {
      localStorage.removeItem('ct4.quality');
      localStorage.setItem('ct4.quality.v', PRESET_VERSION);
    }
  } catch (e) {}
  try {
    const s = localStorage.getItem('ct4.quality');
    if (s && PRESETS[s]) {
      /* على جهاز موبايل: المحفوظ مينفعش يرفع فوق mobile — كان ده سبب ٣٢٠ ألف مثلث */
      if (phone && s !== 'mobile') { saveQuality('mobile'); return 'mobile'; }
      return s;
    }
  } catch (e) {}
  if (phone) return 'mobile';
  return detectPreset();
}
export function saveQuality(k) { try { localStorage.setItem('ct4.quality', k); } catch(e){} }
