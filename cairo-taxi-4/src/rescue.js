// استعادة العربية: شبكة أمان لملاقط التقاطعات والمباني (من 3.1.0: UI.rescue)
// - تلقائي: سرعة أقل من 0.1 م/ث لمدة 6 ثواني متصلة واللاعب داس بنزين أو رجوع
// - يدوي: زرار «استعادة العربية» في قائمة الإيقاف
import { STREETS } from './city.js';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';

export function createRescue(opts) {
  const { taxi, hud } = opts;
  const STUCK_SPEED = 0.1;   // م/ث
  const STUCK_TIME = 6;      // ثواني متصلة
  let stuck = 0, count = 0, last = null;

  // أقرب نقطة على الأسفلت (وسط أي شارع) + اتجاه الشارع
  function nearestRoad(x, z) {
    let best = null;
    for (const s of STREETS) {
      const t = s.axis === 'z' ? Math.max(s.from, Math.min(s.to, z)) : Math.max(s.from, Math.min(s.to, x));
      const px = s.axis === 'z' ? s.c : t;
      const pz = s.axis === 'z' ? t : s.c;
      const d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { x: px, z: pz, d, axis: s.axis, street: s.ar };
    }
    return best;
  }

  function place(x, z, yaw) {
    const q = Quaternion.RotationAxis(new Vector3(0, 1, 0), yaw);
    const b = taxi.body;
    b.setTranslation({ x, y: 1.2, z }, true);
    b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (taxi.syncVisual) taxi.syncVisual();
    if (opts.snapCamera) opts.snapCamera();
  }

  function rescue(reason) {
    const p = taxi.root.position;
    const r = nearestRoad(p.x, p.z);
    const yaw = r.axis === 'z' ? 0 : Math.PI / 2;
    place(r.x, r.z, yaw);
    count++;
    stuck = 0;
    last = { from: { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 }, to: { x: Math.round(r.x * 10) / 10, z: Math.round(r.z * 10) / 10 }, street: r.street, reason };
    if (hud && hud.toast) {
      hud.toast(reason === 'manual' ? 'رجّعتك للطريق' : 'كنت واقف مكانك — رجّعتك للطريق', 3200, 'warn');
    }
    return last;
  }

  // لازم اللاعب يكون بيحاول يتحرك، عشان اللي واقف بنفسه ميتنقلش
  function update(dt, inp) {
    const sp = Math.abs(taxi.speed || 0);
    const trying = !!(inp && (inp.throttle > 0.05 || inp.brake > 0.05));
    if (sp < STUCK_SPEED && trying) stuck += dt; else stuck = 0;
    if (stuck >= STUCK_TIME) rescue('auto');
  }

  return {
    update, rescue, nearestRoad,
    count: () => count,
    last: () => last,
    stuckFor: () => Math.round(stuck * 10) / 10
  };
}
