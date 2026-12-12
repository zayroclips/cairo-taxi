// التربو: دفعة سرعة أقوى بمقياس بيتفضّى مع الاستخدام وبيترجع لوحده
// مفيش أي ملف صوت أو أصل خارجي — كله أرقام وحالة.
export function createTurbo(opts) {
  const { taxi, hud } = opts;
  const DRAIN_BASE = 0.40;
  const DRAIN = () => DRAIN_BASE * (1 / Math.max(0.5, (window.__ct4Fx && window.__ct4Fx.nitroMul) || 1));;    // المقياس بيفضى في ~2.5 ثانية — الدفعة محددة بالمدة دي
  const REGEN = 0.16;    // وبيرجع لوحده في ~6 ثواني
  const BOOST = 2.2;     // مضاعف قوة الموتور (دفعة محسوسة — جرجس: «أسرع من كده»)
  const MIN_START = 0.12;
  const st = { meter: 1, active: false, used: 0 };

  function update(dt, inp) {
    const want = !!(inp && inp.turbo);
    if (want && st.meter > (st.active ? 0.01 : MIN_START)) {
      st.active = true;
      st.meter = Math.max(0, st.meter - dt * DRAIN());
      st.used += dt;
    } else {
      st.active = false;
      st.meter = Math.min(1, st.meter + dt * REGEN);
    }
    taxi.boost = st.active ? BOOST : 1;
    taxi.boostCeil = st.active ? 1.35 : 1;   // والسقف نفسه +25% وقت الدفعة
    if (hud && hud.setTurbo) hud.setTurbo(st.meter, st.active);
  }

  return {
    update,
    state: () => ({ meter: Math.round(st.meter * 100) / 100, active: st.active, used: Math.round(st.used * 10) / 10 }),
    set: (v) => { st.meter = Math.max(0, Math.min(1, v)); return st.meter; }
  };
}
