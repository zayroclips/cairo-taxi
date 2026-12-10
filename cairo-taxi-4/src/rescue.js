// استعادة العربية: شبكة أمان لملاقط التقاطعات والمباني (من 3.1.0: UI.rescue)
// - تلقائي: سرعة أقل من 0.1 م/ث لمدة 6 ثواني متصلة واللاعب داس بنزين أو رجوع
// - يدوي: زرار «استعادة العربية» في قائمة الإيقاف
import { STREETS } from './city.js';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';

export function createRescue(opts) {
  const { taxi, hud } = opts;
  const STUCK_SPEED = 0.1;   // م/ث
  const STUCK_TIME = 6;      // ثواني متصلة
  const STUCK_DIST = 1.5;   // لو مش بيتحرك 1.5 م في 3 ثواني مع الدوس يبقى مسدود
  const STUCK_WIN = 3;
  let stuck = 0, count = 0, last = null;
  let winT = 0, winD = 0, gasT = 0, lastPos = null, flipT = 0, offT = 0;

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
    stuck = 0; winT = 0; winD = 0; gasT = 0; lastPos = null; offT = 0; flipT = 0;
    last = { from: { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 }, to: { x: Math.round(r.x * 10) / 10, z: Math.round(r.z * 10) / 10 }, street: r.street, reason };
    if (hud && hud.toast) {
      hud.toast(reason === 'manual' ? 'رجّعتك للطريق' : 'كنت واقف مكانك — رجّعتك للطريق', 3200, 'warn');
    }
    return last;
  }

  // لازم اللاعب يكون بيحاول يتحرك، عشان اللي واقف بنفسه ميتنقلش
  // العربية المقلوبة: الزاوية بين محورها العمودي والعمودي الحقيقي
  function tiltDeg() {
    const q = taxi.root.rotationQuaternion;
    if (!q) return 0;
    const uy = 1 - 2 * (q.x * q.x + q.z * q.z);
    return (Math.acos(Math.max(-1, Math.min(1, uy))) * 180) / Math.PI;
  }

  function update(dt, inp) {
    // القاعدة 0: مقلوبة أو مايلة أكتر من 55° لمدة 1.5 ث → استعادة
    if (tiltDeg() > 55) flipT += dt; else flipT = 0;
    if (flipT > 3) { flipT = 0; rescue('auto'); return; }   // مقلوبة 3 ثواني = إنقاذ، من غير أي إدخال
    // برّه الطريق وواقفة 5 ثواني = إنقاذ برضه، حتى لو اللاعب سايب الموبايل
    {
      const pp = taxi.root.position;
      const rr = nearestRoad(pp.x, pp.z);
      const far = rr && rr.d > 13;
      if (far && Math.abs(taxi.speed || 0) < 0.6) offT += dt; else offT = 0;
      if (offT > 5) { offT = 0; rescue('auto'); return; }
    }
    const sp = Math.abs(taxi.speed || 0);
    const trying = !!(inp && (inp.throttle > 0.05 || inp.brake > 0.05));
    // القاعدة 1: المسافة الفعلية — لو مش بيتحرك 1.5 م في 3 ثواني وهو بيدوس يبقى مسدود
    // (بيغطي الزحف 0.2-0.9 كم/س اللي كان بيصفّر العدّاد القديم)
    const p = taxi.root.position;
    if (!lastPos) lastPos = { x: p.x, z: p.z };
    winT += dt; winD += Math.hypot(p.x - lastPos.x, p.z - lastPos.z);
    lastPos.x = p.x; lastPos.z = p.z;
    if (trying) gasT += dt;
    if (winT >= STUCK_WIN) {
      if (winD < STUCK_DIST && gasT > STUCK_WIN * 0.5) rescue('auto');
      winT = 0; winD = 0; gasT = 0;
    }
    // القاعدة 2 (احتياطية): سرعة شبه صفرية 6 ثواني متصلة مع الدوس
    if (sp < STUCK_SPEED && trying) stuck += dt; else stuck = 0;
    if (stuck >= STUCK_TIME) rescue('auto');
  }

  return {
    update, rescue, nearestRoad,
    count: () => count,
    last: () => last,
    stuckFor: () => Math.round(stuck * 10) / 10,
    winFor: () => ({ t: Math.round(winT * 10) / 10, d: Math.round(winD * 100) / 100, gas: Math.round(gasT * 10) / 10 }),
    flipFor: () => Math.round(flipT * 10) / 10,
    offFor: () => Math.round(offT * 10) / 10
  };
}
