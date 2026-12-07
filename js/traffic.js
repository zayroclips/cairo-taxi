/* مرور المدينة: عربيات بتمشي على شبكة الشوارع، بتفرمل للي قدامها، وبتقف عند الإشارة الحمرا
   وبتدّي أولوية للمشاة. | AI traffic on the road graph with traffic lights and yielding. */
(function (CT) {
  'use strict';
  const M = CT.map, U = CT.U, W = CT.world;
  const Tr = CT.traffic = { list: [], crossers: [], count: 30, hornCd: 0 };
  const COLS = ['#c33', '#38c', '#eee', '#6a4', '#a5a', '#e90', '#555', '#2a8'];

  Tr.init = function () {
    // أنواع حقيقية بمقاساتها: هاتشباك صغيرة، سيدان، SUV، وميكروباص
    const KINDS = ['hatch', 'sedan', 'sedan', 'suv', 'sedan', 'van', 'hatch', 'suv', 'sedan', 'van'];
    for (let i = 0; i < 80; i++) {
      const kind = KINDS[i % KINDS.length];
      const m = CT.mkCar(COLS[i % COLS.length], '#2b3138', false, false, kind);
      m.g.visible = false; W.scene.add(m.g);
      Tr.list.push({ m, kind, rad: m.rad, e: null, dir: 1, s: 0, v: 8, sp: 10, x: 0, z: 0, h: 0, lane: 4, stun: 0, hn: 0, on: false });
    }
  };
  Tr.initParked = function () {
    Tr.parked = [];
    const K = ['sedan', 'hatch', 'suv', 'van'];
    for (let i = 0; i < 14; i++) {
      const kind = K[i % 4];
      const m = CT.mkCar(COLS[(i * 3) % COLS.length], '#2b3138', false, false, kind);
      m.g.visible = false; W.scene.add(m.g);
      Tr.parked.push({ m, kind, x: 0, z: 0, h: 0, on: false });
    }
  };
  function parkOne(v, px, pz) {
    const sp = M.randomSpotNear(px, pz, 45, 190, q => q.kind !== 'alley' && q.kind !== 'bridge');
    if (!sp) { v.on = false; v.m.g.visible = false; return; }
    const e = sp.e, q = M.edgePos(e, sp.s, sp.side * (e.hw - 1.0));
    v.x = q.x; v.z = q.z; v.h = Math.atan2(e.dx, -e.dz) + (Math.random() < .5 ? Math.PI : 0); v.on = true;
    v.m.g.visible = true; v.m.g.position.set(v.x, .06, v.z); v.m.g.rotation.y = -v.h;
  }
  Tr.updateParked = function (px, pz) {
    if (!Tr.parked) return;
    for (const v of Tr.parked) {
      if (!v.on || Math.hypot(v.x - px, v.z - pz) > 235) parkOne(v, px, pz);
      if (v.on && W.blobAdd) W.blobAdd(v.x, v.z, (v.m.L || 4.5) * .60, (v.m.W || 1.8) * .72, v.h);
    }
  };

  function spawn(v, px, pz, rmin, rmax) {
    const sp = M.randomSpotNear(px, pz, rmin, rmax, q => q.kind !== 'alley' && q.kind !== 'bridge');
    const e = sp ? sp.e : (M.randomEdgeNear(px, pz, 20, 1e9, q => q.kind !== 'alley') || M.edges[0]);
    v.e = e; v.dir = Math.random() < .5 ? 1 : -1; v.s = sp ? U.clamp(sp.s, 6, Math.max(6, e.len - 6)) : 8 + Math.random() * Math.max(1, e.len - 16);
    v.sp = e.speed * (.75 + Math.random() * .45) * (v.rad < .95 ? .88 : v.rad > 1.05 ? .92 : 1); v.v = v.sp * .6; v.lane = e.hw * .5; v.stun = 0; v.on = true;
    const ux = e.dx * v.dir, uz = e.dz * v.dir;
    v.x = e.x1 + e.dx * v.s - uz * v.lane; v.z = e.z1 + e.dz * v.s + ux * v.lane; v.h = Math.atan2(ux, -uz);
  }
  /** تحديث كل العربيات. onHit(v) بيتنادى لو اللاعب خبط في عربية */
  Tr.update = function (dt, pl, t, onHit) {
    Tr.hornCd -= dt;
    Tr.updateParked(pl.x, pl.z);
    const byEdge = new Map();
    for (let i = 0; i < Tr.list.length; i++) {
      const v = Tr.list[i], act = i < Tr.count; v.m.g.visible = act && v.on;
      if (!act) { v.on = false; continue; }
      if (!v.on || Math.hypot(v.x - pl.x, v.z - pl.z) > CT.CFG.perf.vehicleFar) spawn(v, pl.x, pl.z, 28, 150);
      (byEdge.get(v.e.id) || byEdge.set(v.e.id, []).get(v.e.id)).push(v);
    }
    for (let i = 0; i < Tr.count; i++) {
      const v = Tr.list[i]; if (!v.on) continue;
      const e = v.e, d = v.dir, ux = e.dx * d, uz = e.dz * d, rem = d > 0 ? e.len - v.s : v.s, n = d > 0 ? e.b : e.a;
      let gap = 1e9;
      // الإشارة: أحمر/أصفر = قف قبل الخط
      if (n.sig) {
        const arm = M.armOf(n, e);
        if (arm) { const st = arm.state || M.lightState(n.sig, arm, t), ds = rem - n.stopD;
          if (st !== 'g' && ds > -1 && (st === 'r' || ds > v.v * v.v / 10)) gap = Math.min(gap, ds + 6); }
      }
      // المسافة بين العربيات = نص طول اللي قدام + نص طول اللي ورا + مسافة أمان صغيرة
      for (const u of byEdge.get(e.id)) if (u !== v && u.dir === d) {
        const need = ((u.m.L || 4.5) + (v.m.L || 4.5)) * .5 + 1.1;
        const g = (u.s - v.s) * d - need; if (g > 0 && g < gap) gap = g;
      }
      { const dx = pl.x - v.x, dz = pl.z - v.z, f = dx * ux + dz * uz, l = Math.abs(-dx * uz + dz * ux);
        if (f > 0 && f < 40 && l < ((v.m.W || 1.8) * .5 + 1.0)) gap = Math.min(gap, f - ((v.m.L || 4.5) * .5 + .8)); }
      for (const c of Tr.crossers) { const dx = c.x - v.x, dz = c.z - v.z, f = dx * ux + dz * uz, l = Math.abs(-dx * uz + dz * ux); if (f > 0 && f < 26 && l < 5) gap = Math.min(gap, f - 2); }
      let want = Math.min(v.sp, Math.max(0, (gap - 6) * 1.1));
      if (rem < 22 && n.deg >= 3) want = Math.min(want, 7);
      if (v.stun > 0) { want = 0; v.stun -= dt; }
      v.v += (want - v.v) * Math.min(1, dt * (want < v.v ? 3.5 : .9));
      if (gap < 9 && v.v < 2 && Math.hypot(pl.x - v.x, pl.z - v.z) < 70) { v.hn += dt; if (v.hn > 2 && Tr.hornCd <= 0) { v.hn = 0; Tr.hornCd = 1.5; CT.audio.sfx('horn'); } } else v.hn = 0;
      v.s += d * v.v * dt;
      if (v.s > e.len || v.s < 0) {                                // وصلنا نهاية الشارع: اختار الشارع الجاي
        const opts = n.edges.filter(q => q !== e);
        if (!opts.length) { v.dir = -d; v.s = U.clamp(v.s, 0, e.len); }
        else {
          const w = opts.map(q => q.kind === 'alley' ? .4 : q.kind === 'street' ? 1 : 1.6), tot = w.reduce((a, b) => a + b, 0);
          let r = Math.random() * tot, k = 0; while (k < opts.length - 1 && r > w[k]) { r -= w[k]; k++; }
          const q = opts[k]; v.e = q; v.dir = q.a === n ? 1 : -1; v.s = v.dir > 0 ? .1 : q.len - .1; v.sp = q.speed * (.75 + Math.random() * .45) * (v.rad < .95 ? .88 : v.rad > 1.05 ? .92 : 1); v.lane = q.hw * .5;
        }
      }
      const E = v.e, D2 = v.dir, vx = E.dx * D2, vz = E.dz * D2;
      const tx = E.x1 + E.dx * v.s - vz * v.lane, tz = E.z1 + E.dz * v.s + vx * v.lane;
      const k = Math.min(1, dt * 8); v.x += (tx - v.x) * k; v.z += (tz - v.z) * k;
      v.h += U.angDiff(Math.atan2(vx, -vz), v.h) * k;
      v.m.g.position.set(v.x, .06, v.z); v.m.g.rotation.y = -v.h;
      if (W.blobAdd) W.blobAdd(v.x, v.z, (v.m.L || 4.5) * .60, (v.m.W || 1.8) * .72, v.h);
      if (onHit && U.obb({ x: pl.x, z: pl.z, h: pl.h, L: pl.L || 4.5, W: pl.W || 1.85 }, { x: v.x, z: v.z, h: v.h, L: v.m.L || 4.5, W: v.m.W || 1.8 })) onHit(v);
    }
  };
})(window.CT);
