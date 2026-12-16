/* b531 (الإدارة/صوفيا): ?test=pickup و?test=triprun — وضع فحص بيبدأ مشوار من غير سواقة.
   كان جوه بلوك بيتشال من بيلد الإنتاج، فالفلاج كان ميت على الموقع. الملف ده بيتنادى
   من مكان بيشتغل في الإنتاج، وبيفضل ميّت تمامًا لو مفيش ?test= في اللينك. */
export function installTestMode(ctx) {
  let mode = null;
  try { mode = new URLSearchParams(location.search).get('test'); } catch (e) { return; }
  if (mode !== 'pickup' && mode !== 'triprun' && mode !== 'sink') return;

  /* b536 (الإدارة/صوفيا): ?test=triprun&dist=8 — مسافة النقل من الوجهة قابلة للتحديد. */
  let dist = 35;
  try {
    const dv = Number(new URLSearchParams(location.search).get('dist'));
    if (isFinite(dv) && dv >= 5 && dv <= 200) dist = dv;
  } catch (e) {}

  const enterCity = () => {
    try {
      const it = document.getElementById('intro');
      const b = document.getElementById('istart');
      if (it && !it.hidden && b) b.click();
    } catch (e) {}
    try {
      const lb = document.getElementById('lobby');
      if (lb && !lb.hidden) {
        const p = lb.querySelector('button[data-mode="play"]');
        if (p) p.click();
      }
    } catch (e) {}
  };

  const apply = () => {
    const jobs = ctx.jobs(), taxi = ctx.taxi(), hud = ctx.hud();
    if (!jobs || !taxi || !taxi.body) return false;
    if (!jobs.startMission) return false;
    try { jobs.startMission({ kind: 'ride' }); } catch (e) { return false; }
    const g = jobs.goal ? jobs.goal() : null;
    if (!g) return false;
    const b = taxi.body;
    let x = g.x, z = g.z, yaw = 0;
    if (mode === 'triprun') {
      /* ٣٥ متر من الوجهة ومواجه لها — تسليم في نص دقيقة */
      const dbg = jobs.debug ? jobs.debug() : null;
      const ax = dbg && dbg.pick ? dbg.pick.axis : 'x';
      const ox = ax === 'x' ? -dist : 0, oz = ax === 'x' ? 0 : -dist;
      x = g.x + ox; z = g.z + oz;
      yaw = Math.atan2(g.x - x, g.z - z);
    } else {
      const dbg = jobs.debug ? jobs.debug() : null;
      const ax = dbg && dbg.pick ? dbg.pick.axis : 'x';
      x = ax === 'x' ? g.x - 10 : g.x;
      z = ax === 'x' ? g.z : g.z - 10;
      yaw = ax === 'x' ? Math.PI / 2 : 0;
    }
    b.setTranslation({ x, y: 1.2, z }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    b.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    if (hud && hud.toast) {
      hud.toast(mode === 'triprun' ? 'وضع الاختبار: الراكب راكب وأنت 35 متر من الوجهة' : 'وضع الاختبار: أنت على 10 متر من الراكب', 4000, 'info');
    }
    return true;
  };

  /* b535 (المالك): ?test=sink — بتحط العربية تحت سطح الطريق (y=0.3) عند نقطة معروفة
     عشان حارس الأرضية يتأكد من غير ما نستنى وقوع عشوائي. */
  const sinkNow = () => {
    const taxi = ctx.taxi();
    if (!taxi || !taxi.body) return false;
    try {
      const t = taxi.body.translation();
      /* b537: مرة واحدة كانت الفيزيا بترجّعها فوق قبل ما الحارس يشوفها. بنثبّتها ٠٫٣
         على ١٢ فريم (~٢٠٠ مللي) عشان الحارس يقيس ٠٫٥ ثانية تحت فعلًا. */
      let n = 0;
      const hold = () => {
        try {
          const t2 = taxi.body.translation();
          taxi.body.setTranslation({ x: t2.x, y: 0.3, z: t2.z }, true);
          taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        } catch (e) {}
        if (++n < 12) requestAnimationFrame(hold);
      };
      hold();
      const hud = ctx.hud();
      if (hud && hud.toast) hud.toast('اختبار الغرق: y=0.3 — الحارس لازم يرجّعك في نص ثانية', 3000, 'info');
      return true;
    } catch (e) { return false; }
  };
  let tries = 0, placed = false, sinkAt = 0;
  const iv = setInterval(() => {
    const lb = document.getElementById('lobby');
    const it = document.getElementById('intro');
    if ((lb && !lb.hidden) || (it && !it.hidden)) { enterCity(); if (tries++ > 120) clearInterval(iv); return; }
    let st = null, jobs2 = null;
    try { jobs2 = ctx.jobs(); st = jobs2 && jobs2.state ? jobs2.state().state : null; } catch (e) {}
    if (st === 'pickup') {
      /* الراكب لسه مستني: نروح له بالظبط عشان يركب، وبعدها ننقل لمرحلة التوصيل */
      try {
        const taxi2 = ctx.taxi(), g2 = jobs2.goal();
        if (taxi2 && taxi2.body && g2) {
          taxi2.body.setTranslation({ x: g2.x, y: 1.2, z: g2.z }, true);
          taxi2.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        }
      } catch (e) {}
      if (tries++ > 120) clearInterval(iv);
      return;
    }
    if (st === 'drop') {
      if (placed) { clearInterval(iv); return; }
      placed = true;
      try {
        const taxi2 = ctx.taxi(), g2 = jobs2.goal();
        if (taxi2 && taxi2.body && g2) {
          const dx = taxi2.body.translation().x - g2.x, dz = taxi2.body.translation().z - g2.z;
          const L = Math.hypot(dx, dz) || 1;
          const nx = g2.x + (dx / L) * dist, nz = g2.z + (dz / L) * dist;
          const yaw2 = Math.atan2(g2.x - nx, g2.z - nz);
          taxi2.body.setTranslation({ x: nx, y: 1.2, z: nz }, true);
          taxi2.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
          taxi2.body.setRotation({ x: 0, y: Math.sin(yaw2 / 2), z: 0, w: Math.cos(yaw2 / 2) }, true);
          const hud2 = ctx.hud();
          if (hud2 && hud2.toast) hud2.toast('وضع الاختبار: الراكب راكب وأنت ' + dist + ' متر من الوجهة', 4000, 'info');
        }
      } catch (e) {}
      setTimeout(() => clearInterval(iv), 2000);
      return;
    }
    if (mode === 'sink') {
      if (tries++ > 20) { clearInterval(iv); return; }
      if (tries >= 2 && !sinkAt) { if (sinkNow()) sinkAt = performance.now(); }
      if (sinkAt) {
        let y = 99;
        try { y = ctx.taxi().body.translation().y; } catch (e) {}
        if (y > 0.7) {
          const took = ((performance.now() - sinkAt) / 1000).toFixed(2);
          const hud = ctx.hud();
          if (hud && hud.toast) hud.toast('الحارس رجّعها في ' + took + ' ثانية (y=0.3 → ' + y.toFixed(2) + ')', 5000, 'info');
          sinkAt = 0; clearInterval(iv);
        }
      }
      return;
    }
    if (tries++ > 60) { clearInterval(iv); return; }
    apply();
  }, 500);
  setTimeout(() => clearInterval(iv), 90000);
}
