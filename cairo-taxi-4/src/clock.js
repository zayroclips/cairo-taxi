/* ساعة اللعبة الموحّدة — ورقة كيرلس.
   القاعدة: وقت اللعبة للعدّادات والنتائج (سباق · تحدي · مشوار) · الوقت الحقيقي للواجهة
   والتهدئة (توستات · مينيماب · hud.warn). مفيش تسجيل ومفيش اشتراك: كل نظام بيقرأ now(). */
let paused = false;
let pausedAt = 0;
let pausedTotal = 0;

export function now() {
  const raw = paused ? pausedAt : performance.now();
  return raw - pausedTotal;   // مبيرجعش لورا أبدًا: pausedTotal بيزيد بمقدار نفس مدة الوقفة
}

export function setPaused(v) {
  const next = !!v;
  if (next === paused) return;
  if (next) { pausedAt = performance.now(); paused = true; }
  else { pausedTotal += performance.now() - pausedAt; paused = false; }
}

export function isFrozen() { return paused; }
