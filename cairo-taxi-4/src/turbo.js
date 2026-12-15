// التربو: دفعة سرعة أقوى بمقياس بيتفضّى مع الاستخدام وبيترجع لوحده
// مفيش أي ملف صوت أو أصل خارجي — كله أرقام وحالة.
// النيترو بيرفع سقف السرعة نفسه بنسبة ثابتة حتى من غير تطوير: من غير الرفعة دي
// السقف بيفضل سقف العربية والقوة الزيادة بتتقصّ عليه، فأقصى سرعة كانت زي ما هي
// بالنيترو ومن غيره. 10% = 100 → 110 كم/س، ونفس سقف «التربو 110 بالكتير».
export const TURBO_CEIL_LIFT = 0.10;
export function createTurbo(opts) {
  const { taxi, hud } = opts;
  const DRAIN = 0.40;    // المقياس بيفضى في ~2.5 ثانية — الدفعة محددة بالمدة دي
  const REGEN = 0.16;    // وبيرجع لوحده في ~6 ثواني
  const BOOST = 2.2;     // مضاعف قوة الموتور (دفعة محسوسة — المالك: «أسرع من كده»)
  const MIN_START = 0.12;
  const st = { meter: 1, active: false, used: 0 };

  function update(dt, inp) {
    const want = !!(inp && inp.turbo);
    if (want && st.meter > (st.active ? 0.01 : MIN_START)) {
      st.active = true;
      st.meter = Math.max(0, st.meter - dt * DRAIN);
      st.used += dt;
    } else {
      st.active = false;
      st.meter = Math.min(1, st.meter + dt * REGEN);
    }
    taxi.boost = st.active ? BOOST : 1;
    // سقف الدفعة = 1 + (nitroMul - 1) × 0.35: نيترو ٦ (×1.72) = سقف ×1.25 بس.
    // لو اتفتح كامل، لادا ستوك + نيترو = 172 وتعدّي كل أهداف التحديات وسلّم العربيات كله.
    const nm = (typeof taxi.nitroMul === 'number' && isFinite(taxi.nitroMul)) ? taxi.nitroMul : 1;
    taxi.boostCeil = st.active ? 1 + TURBO_CEIL_LIFT + (nm - 1) * 0.35 : 1;
    if (hud && hud.setTurbo) hud.setTurbo(st.meter, st.active);
  }

  return {
    update,
    state: () => ({ meter: Math.round(st.meter * 100) / 100, active: st.active, used: Math.round(st.used * 10) / 10 }),
    set: (v) => { st.meter = Math.max(0, Math.min(1, v)); return st.meter; }
  };
}
