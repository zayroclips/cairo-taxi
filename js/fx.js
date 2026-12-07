/* المؤثرات البصرية | Visual FX
   بول جزيئات واحد (60 كحد أقصى) + أثر كاوتش + شرر + خطوط سرعة.
   كل الكائنات بتتعمل مرة واحدة في FX.init، وممنوع إنشاء أي كائن جديد أثناء اللعب. */
(function (CT) {
  'use strict';
  const W = CT.world, T = window.THREE, CFG = CT.CFG;
  const FX = CT.fx = { pool: [], skid: [], sparks: 0 };
  const MAX = 60, SKID_MAX = 40, SKID_LIFE = 15, SKID_FADE = 12;
  let cur = 0, skidI = 0, driftT = 0, engT = 0, dustT = 0, skidDist = 0, spdOn = false;

  // أنواع الجزيئات: 0 دخان كاوتش · 1 غبار · 2 شرر · 3 دخان محرك · 4 دخان أسود
  const K = [
    { c: '#dcdcdc', life: .95, s0: .34, s1: 1.05, op: .30, vy: 1.7 },
    { c: '#c0ad8c', life: 1.2, s0: .45, s1: 1.5, op: .24, vy: 1.1 },
    { c: '#ffd27a', life: .4, s0: .30, s1: .18, op: .95, vy: 3.2 },
    { c: '#8f8f8f', life: 1.1, s0: .30, s1: .95, op: .26, vy: 2.0 },
    { c: '#2e2e2e', life: 1.4, s0: .34, s1: 1.25, op: .40, vy: 2.3 }
  ];

  FX.init = function () {
    const sc = W.scene;
    const geo = new T.SphereGeometry(.5, 6, 5);
    for (let i = 0; i < MAX; i++) {
      const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xd7d7d7, transparent: true, opacity: 0, depthWrite: false }));
      m.visible = false; m.renderOrder = 3; sc.add(m);
      FX.pool.push({ m: m, t: 0, life: 1, on: false, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, kind: 0, op: .5, spark: false });
    }
    const sg = new T.PlaneGeometry(.26, 3.2);
    for (let i = 0; i < SKID_MAX; i++) {
      const m = new T.Mesh(sg, new T.MeshBasicMaterial({ color: 0x151515, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.visible = false; m.renderOrder = 2; sc.add(m);
      FX.skid.push({ m: m, t: 0, on: false });
    }
  };

  function slot() {
    for (let i = 0; i < MAX; i++) { const p = FX.pool[(cur + i) % MAX]; if (!p.on) { cur = (cur + i + 1) % MAX; return p; } }
    return null;
  }
  function emit(x, y, z, kind, sp) {
    const p = slot(); if (!p) return;
    const k = K[kind];
    p.on = true; p.t = 0; p.life = k.life; p.kind = kind; p.op = k.op; p.s0 = k.s0; p.s1 = k.s1;
    p.spark = kind === 2;
    p.m.position.set(x, y, z); p.m.visible = true;
    p.m.material.color.set(k.c); p.m.material.opacity = k.op;
    p.m.scale.set(k.s0 * (p.spark ? .35 : 1), k.s0 * (p.spark ? .35 : 1), k.s0 * (p.spark ? 2.4 : 1));
    p.vx = (Math.random() - .5) * (sp || 1) * 1.2;
    p.vy = k.vy * (.7 + Math.random() * .6);
    p.vz = (Math.random() - .5) * (sp || 1) * 1.2;
  }

  /** شرر عند الخبطة */
  FX.sparks = function (c, power) {
    const n = Math.round(6 * (power || 1) * (low() ? .5 : 1));
    for (let i = 0; i < n; i++) emit(c.x + (Math.random() - .5) * 1.6, c.y + .7, c.z + (Math.random() - .5) * 1.6, 2, 2.2);
  };
  function low() { return (W.q && W.q[3] <= 550) || !W.renderer.shadowMap.enabled; }

  function skid(x, z, h) {
    const s = FX.skid[skidI]; skidI = (skidI + 1) % SKID_MAX;
    s.on = true; s.t = 0; s.m.visible = true;
    s.m.position.set(x, .075, z); s.m.rotation.set(-Math.PI / 2, 0, -h);
    s.m.material.opacity = .5;
  }

  /** تطبيق إعدادات الإتاحة على المؤثرات فوراً */
  FX.a11y = function () {
    const calm = !!(CT.save && (CT.save.settings.reduceFlash || CT.save.settings.reduceMotion));
    if (calm && spdOn) { spdOn = false; const el = document.getElementById('spd'); if (el) el.classList.remove('on'); }
  };
  FX.update = function (dt, c, kmh) {
    const G = CT.game, q = W.q || CFG.quality[2], half = low();
    const fx = Math.sin(c.h), fz = -Math.cos(c.h);          // اتجاه العربية
    const sx = Math.cos(c.h), sz = Math.sin(c.h);           // عمودي عليه
    const sp = Math.abs(c.v);

    // دخان كاوتش + أثر كاوتش عند الدريفت فوق 40 كم/س
    const drifting = G.keys.h && sp > 11 && Math.abs(c.vy || 0) < 4;
    if (drifting) {
      driftT -= dt;
      if (driftT <= 0) {
        driftT = .045;
        const n = half ? 1 : 2;
        for (let i = 0; i < n; i++) {
          const sd = i ? -1 : 1;
          emit(c.x - fx * 1.35 + sx * sd * .82, c.y + .28, c.z - fz * 1.35 + sz * sd * .82, 0, 1);
        }
      }
      if (!half) {
        skidDist += sp * dt;
        if (skidDist > 1.15) {
          skidDist = 0;
          skid(c.x - fx * 1.35 + sx * .82, c.z - fz * 1.35 + sz * .82, c.h);
          skid(c.x - fx * 1.35 - sx * .82, c.z - fz * 1.35 - sz * .82, c.h);
        }
      }
    } else { driftT = 0; skidDist = 1.15; }

    // غبار الخماسين
    if (W.dust > 0) {
      dustT -= dt;
      if (dustT <= 0) { dustT = .12; emit(c.x + (Math.random() - .5) * 14, c.y + .3, c.z + (Math.random() - .5) * 14, 1, .5); }
    }
    // دخان المحرك فوق 60% ضرر، وأسود فوق 85%
    if (G.dmg > .6) {
      engT -= dt;
      if (engT <= 0) { engT = half ? .22 : .13; emit(c.x + fx * 1.5 + (Math.random() - .5) * .5, c.y + 1.05, c.z + fz * 1.5 + (Math.random() - .5) * .5, G.dmg > .85 ? 4 : 3, .6); }
    }

    // تحديث البول
    for (let i = 0; i < MAX; i++) {
      const p = FX.pool[i]; if (!p.on) continue;
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.on = false; p.m.visible = false; p.m.material.opacity = 0; continue; }
      p.vy -= (p.spark ? 14 : 0) * dt;
      p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt;
      if (p.spark && p.m.position.y < .06) { p.m.position.y = .06; p.vy = Math.abs(p.vy) * .35; p.vx *= .7; p.vz *= .7; }
      const sc = p.s0 + (p.s1 - p.s0) * k;
      p.m.scale.set(p.spark ? sc * .35 : sc, p.spark ? sc * .35 : sc, p.spark ? sc * 2.4 : sc);
      p.m.material.opacity = p.op * (1 - k * k);
    }
    // أثر الكاوتش بيفضل 15 ثانية
    for (let i = 0; i < SKID_MAX; i++) {
      const s = FX.skid[i]; if (!s.on) continue;
      s.t += dt;
      if (s.t >= SKID_LIFE) { s.on = false; s.m.visible = false; continue; }
      s.m.material.opacity = s.t > SKID_FADE ? .5 * (1 - (s.t - SKID_FADE) / (SKID_LIFE - SKID_FADE)) : .5;
    }

    // خطوط السرعة فوق 140 كم/س (طبقة CSS)
    const calm = !!(CT.save && (CT.save.settings.reduceFlash || CT.save.settings.reduceMotion));
    const fast = kmh > 140 && !G.paused && !calm;
    if (fast !== spdOn) { spdOn = fast; const el = document.getElementById('spd'); if (el) el.classList.toggle('on', fast); }
  };
})(window.CT);
