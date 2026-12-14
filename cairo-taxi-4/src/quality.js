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
    key:'mobile', label:'موبايل', labelEn:'MOBILE',
    scaling: 1.45, shadow: 0, shadowBlur: 0, ssao: false, ssaoSamples: 2,
    fxaa: false, bloom: false, glow: false, envIntensity: 0.85, texSize: 256,
    peds: 200, parked: 3, drawDist: 240, aniso: 4, reflections: false, grass: false
  }
};
export function isPhone() {
  const ua = navigator.userAgent || '';
  const vw = Math.min(window.innerWidth || 9999, window.innerHeight || 9999);
  const touch = (navigator.maxTouchPoints || 0) > 1;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (touch && vw < 820) || vw <= 520;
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
export function loadQuality() {
  try {
    const qp = new URLSearchParams(location.search).get('q');
    if (qp && PRESETS[qp]) return qp;
  } catch (e) {}
  /* b363: الفحص ده كان قبل قراءة المحفوظ، فاختيار اللاعب للجودة على الموبايل كان بيضيع
     كل مرة يفتح اللعبة. المحفوظ الأول، وبعده الافتراضي حسب نوع الجهاز. */
  try { const s = localStorage.getItem('ct4.quality'); if (s && PRESETS[s]) return s; } catch(e){}
  if(isPhone())return 'mobile';
  return detectPreset();
}
export function saveQuality(k) { try { localStorage.setItem('ct4.quality', k); } catch(e){} }
