/* المشاة: بيمشوا على الأرصفة وبيعدّوا الشارع عند العبّارات (الزيبرا) لما الإشارة حمرا
   موديل بشري من ٩ أجزاء بأنيميشن مشي. | Pedestrians with sidewalk walking and crosswalk logic. */
(function (CT) {
  'use strict';
  const T = THREE, M = CT.map, U = CT.U, W = CT.world, Tr = CT.traffic;
  const Pd = CT.peds = { list: [], count: 70 };
  const du = new T.Object3D(); du.rotation.order = 'YXZ';
  const SKIN = ['#d9b491', '#c49a76', '#a87b58', '#8a5a3c', '#e3c4a4', '#6f452c'], HAIR = ['#1a1512', '#2a1d14', '#463322', '#0f0f10', '#6d5340', '#3a3a3c'];
  // ألوان هدوم مطفية زي اللي في الشارع، مش ألوان أساسية فاقعة
  const SHIRT = ['#5c6b7a', '#7d6a55', '#8a8578', '#4a5a52', '#6b5560', '#3f4650', '#94856f', '#5f5f63', '#7a4f42', '#4d5f6b', '#6f6a5a'],
    PANTS = ['#31353c', '#3c382f', '#26313d', '#4a453c', '#2b2b2e', '#54514a', '#3a3f45'];
  let parts = null;
  // مقاسات جسم واقعية (متر): طول ~١.٧٨، رأس ١/٧.٥ من الطول، كتف أوسع من الوسط
  const PED = { hip: .92, thigh: .44, shin: .42, torso: .56, shoulder: .20, head: .115 };

  Pd.init = function () {
    const mat = new T.MeshStandardMaterial({ roughness: .84, metalness: .02, envMapIntensity: .5 });
    const mk = g => { const m = new T.InstancedMesh(g, mat, 170); m.frustumCulled = false; m.castShadow = true; W.scene.add(m); return m; };
    // جسم آدمي: أطراف مخروطية مدوّرة (مش علب) + كتفين + رقبة + كفوف + جزمة بنعل
    const limb = (r0, r1, h, seg) => new T.CylinderGeometry(r0, r1, h, seg || 8);
    parts = {
      head: mk(new T.SphereGeometry(PED.head, 12, 10)),
      hair: mk(new T.SphereGeometry(PED.head * 1.055, 12, 8, 0, CT.TAU, 0, Math.PI * .56)),
      neck: mk(limb(.055, .062, .09, 8)),
      torso: mk(new T.CylinderGeometry(.175, .135, PED.torso, 12)),
      shoulder: mk(new T.SphereGeometry(.072, 8, 6)),
      hips: mk(new T.CylinderGeometry(.145, .125, .19, 10)),
      thighL: mk(limb(.082, .062, PED.thigh, 8)), thighR: mk(limb(.082, .062, PED.thigh, 8)),
      shinL: mk(limb(.058, .042, PED.shin, 8)), shinR: mk(limb(.058, .042, PED.shin, 8)),
      armUL: mk(limb(.052, .043, .30, 8)), armUR: mk(limb(.052, .043, .30, 8)),
      armFL: mk(limb(.042, .034, .29, 8)), armFR: mk(limb(.042, .034, .29, 8)),
      handL: mk(new T.SphereGeometry(.042, 7, 5)), handR: mk(new T.SphereGeometry(.042, 7, 5)),
      shoeL: mk(new T.BoxGeometry(.10, .085, .225)), shoeR: mk(new T.BoxGeometry(.10, .085, .225))
    };
    for (let i = 0; i < 170; i++) {
      Pd.list.push({ on: false, e: null, s: 0, dir: 1, side: 1, lat: 0, v: 1.3, ph: Math.random() * 6, mode: 'walk', n: null, x: 0, z: 0, h: 0, sc: 1.0 + Math.random() * .10, wait: 0 });
      setCols(i);
    }
  };
  function setCols(i) {
    const c = a => new T.Color(U.pick(a)), p = parts, sk = c(SKIN), sh = c(SHIRT), pa = c(PANTS), dk = new T.Color('#16181c');
    p.head.setColorAt(i, sk); p.hair.setColorAt(i, c(HAIR)); p.torso.setColorAt(i, sh); p.hips.setColorAt(i, pa);
    p.neck.setColorAt(i, sk); p.shoulder.setColorAt(i, sh);
    p.thighL.setColorAt(i, pa); p.thighR.setColorAt(i, pa); p.shinL.setColorAt(i, pa); p.shinR.setColorAt(i, pa);
    const arm = Math.random() < .35 ? sk : sh;      // نص الكمين: بعض الناس بكم قصير
    p.armUL.setColorAt(i, arm); p.armUR.setColorAt(i, arm); p.armFL.setColorAt(i, sk); p.armFR.setColorAt(i, sk);
    p.handL.setColorAt(i, sk); p.handR.setColorAt(i, sk);
    p.shoeL.setColorAt(i, dk); p.shoeR.setColorAt(i, dk);
    Object.values(p).forEach(m => { if (m.instanceColor) m.instanceColor.needsUpdate = true; });
  }
  const lo = e => (e.a.deg >= 3 ? e.a.zebD : 0) + .5, hi = e => e.len - (e.b.deg >= 3 ? e.b.zebD : 0) - .5;
  function spawn(p, i, px, pz) {
    const sp = M.randomSpotNear(px, pz, 15, 260, q => q.kind !== 'alley' && hi(q) > lo(q) + 4); if (!sp) return;
    const e = sp.e; p.e = e; p.s = U.clamp(sp.s, lo(e), hi(e)); p.dir = Math.random() < .5 ? 1 : -1; p.side = Math.random() < .5 ? 1 : -1;
    p.lat = p.side * (e.hw + e.sw * .5); p.mode = 'walk'; p.v = 1.1 + Math.random() * .6; p.on = true;
    const q = M.edgePos(e, p.s, p.lat); p.x = q.x; p.z = q.z; setCols(i);
  }
  function arrive(p, n) {
    const e = p.e;
    if (n.deg >= 3 && Math.random() < .5) { p.mode = 'wait'; p.n = n; p.wait = 0; return; }       // هيعدّي
    const opts = n.edges.filter(q => q !== e && q.kind !== 'alley');
    if (!opts.length) { p.dir = -p.dir; return; }
    const q = U.pick(opts); p.e = q; p.dir = q.a === n ? 1 : -1; p.s = p.dir > 0 ? lo(q) + .1 : hi(q) - .1;
    p.side = Math.random() < .5 ? 1 : -1; p.lat = p.side * (q.hw + q.sw * .5);
  }
  Pd.update = function (dt, pl, t, onHit) {
    Tr.crossers.length = 0;
    Pd.px = pl.x; Pd.pz = pl.z;
    for (let i = 0; i < Pd.list.length; i++) {
      const p = Pd.list[i];
      if (i >= Pd.count) { p.on = false; continue; }
      if (!p.on || Math.hypot(p.x - pl.x, p.z - pl.z) > 210) { spawn(p, i, pl.x, pl.z); if (!p.on) continue; }      const e = p.e, L0 = e.hw + e.sw * .5;
      if (p.mode === 'walk') {
        p.s += p.dir * p.v * dt;
        if (p.s >= hi(e)) { p.s = hi(e); arrive(p, e.b); } else if (p.s <= lo(e)) { p.s = lo(e); arrive(p, e.a); }
      } else if (p.mode === 'wait') {
        p.wait += dt; const n = p.n, arm = n.sig ? M.armOf(n, e) : null;
        if (!n.sig || (arm && arm.state === 'r') || p.wait > 25) p.mode = 'cross';
      } else {                                                      // عبور الشارع
        p.lat -= p.side * 1.6 * dt;
        if (p.side * p.lat <= -L0) { p.side = -p.side; p.lat = p.side * L0; p.mode = 'walk'; p.dir = p.n === e.b ? -1 : 1; }
        else Tr.crossers.push(p);
      }
      const q = M.edgePos(e, p.s, p.lat), k = Math.min(1, dt * 6); p.x += (q.x - p.x) * k; p.z += (q.z - p.z) * k;
      let vx, vz;
      if (p.mode === 'cross') { vx = -p.side * e.rx; vz = -p.side * e.rz; } else { vx = e.dx * p.dir; vz = e.dz * p.dir; }
      if (p.mode !== 'wait') p.h += U.angDiff(Math.atan2(vx, -vz), p.h) * Math.min(1, dt * 8);
      if (onHit && Math.abs(pl.v) > 2 && pl.y < 1.2 && Math.hypot(p.x - pl.x, p.z - pl.z) < 1.7) { onHit(p); p.on = false; }
      if (W.blobAdd) W.blobAdd(p.x, p.z, .46 * (p.sc || 1), .46 * (p.sc || 1), p.h);
    }
  };
  // رسم المشاة: هيكل مفصلي (فخذ/ساق/كتف/ساعد) بحركة مشي حقيقية
  Pd.render = function (T0) {
    const P = parts; if (!P) return;
    const hide = i => { du.position.set(0, -60, 0); du.rotation.set(0, 0, 0); du.scale.set(0, 0, 0); du.updateMatrix(); for (const k in P) P[k].setMatrixAt(i, du.matrix); };
    for (let i = 0; i < Pd.list.length; i++) {
      const p = Pd.list[i];
      if (!p.on || i >= Pd.count) { hide(i); continue; }
      const far = Pd.px !== undefined && Math.hypot(p.x - Pd.px, p.z - Pd.pz) > CT.CFG.perf.pedFar;
      const moving = p.mode !== 'wait';
      const sc = p.sc, fx = Math.sin(p.h), fz = -Math.cos(p.h), rx = Math.cos(p.h), rz = Math.sin(p.h);
      const step = moving ? Math.sin(T0 * 5.2 * (p.v / 1.3) + p.ph) : 0;
      const amp = far ? 0 : .5;
      const bob = far ? 0 : Math.abs(Math.cos(T0 * 5.2 * (p.v / 1.3) + p.ph)) * .022;
      const put = (m, y, zf, lat, pitch) => {
        du.rotation.set(pitch || 0, -p.h, 0); du.scale.set(sc, sc, sc);
        du.position.set(p.x + rx * lat * sc + fx * zf * sc, (y + bob) * sc, p.z + rz * lat * sc + fz * zf * sc);
        du.updateMatrix(); m.setMatrixAt(i, du.matrix);
      };
      const hipY = PED.hip, th = PED.thigh, sh = PED.shin;
      // رجل: فخذ بزاوية a1، ساق بزاوية a1+a2
      const leg = (thigh, shin, shoe, sgn, lat) => {
        const a1 = step * amp * sgn, a2 = Math.max(0, -step * sgn) * amp * 1.5;
        const y1 = hipY - th * .5 * Math.cos(a1), z1 = th * .5 * Math.sin(a1);
        put(thigh, y1, z1, lat, a1);
        const ky = hipY - th * Math.cos(a1), kz = th * Math.sin(a1);
        const y2 = ky - sh * .5 * Math.cos(a1 + a2), z2 = kz + sh * .5 * Math.sin(a1 + a2);
        put(shin, y2, z2, lat, a1 + a2);
        const ay = ky - sh * Math.cos(a1 + a2), az = kz + sh * Math.sin(a1 + a2);
        put(shoe, ay + .045, az + .05, lat, 0);
      };
      leg(P.thighL, P.shinL, P.shoeL, 1, .105);
      leg(P.thighR, P.shinR, P.shoeR, -1, -.105);
      put(P.hips, hipY + .02, 0, 0, 0);
      put(P.torso, hipY + .17 + PED.torso * .5, 0, 0, -step * amp * .06);
      const shY = hipY + .17 + PED.torso - .04;
      put(P.neck, shY + .075, 0, 0, 0);
      put(P.head, shY + .20, 0, 0, 0);
      put(P.hair, shY + .215, -.005, 0, 0);
      put(P.shoulder, shY - .035, 0, .138, 0);
      put(P.shoulder, shY - .035, 0, -.138, 0);
      // دراعين: كتف بزاوية عكس الرجل
      const arm = (up, fore, sgn, lat) => {
        const a1 = -step * amp * sgn * .8, a2 = Math.max(0, step * sgn) * amp * .9;
        const y1 = shY - .15 * Math.cos(a1), z1 = .15 * Math.sin(a1);
        put(up, y1, z1, lat, a1);
        const ey = shY - .30 * Math.cos(a1), ez = .30 * Math.sin(a1);
        const y2 = ey - .145 * Math.cos(a1 + a2), z2 = ez + .145 * Math.sin(a1 + a2);
        put(fore, y2, z2, lat, a1 + a2);
        const hy = ey - .29 * Math.cos(a1 + a2), hz = ez + .29 * Math.sin(a1 + a2);
        put(sgn > 0 ? P.handL : P.handR, hy, hz, lat, a1 + a2);
      };
      arm(P.armUL, P.armFL, 1, .215); arm(P.armUR, P.armFR, -1, -.215);
    }
    for (const k in P) P[k].instanceMatrix.needsUpdate = true;
  };

  // ---------- راكب تاكسي: مجسم ٣ أوامر رسم (جسم + رجلين) بيتحرك ويركب وينزل ----------
  function addBox(o, w, h, d, x, y, z, col) {
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const v = [[-hw, -hh, -hd], [hw, -hh, -hd], [hw, hh, -hd], [-hw, hh, -hd], [-hw, -hh, hd], [hw, -hh, hd], [hw, hh, hd], [-hw, hh, hd]];
    const f = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]];
    f.forEach(q => { const b = o.P.length / 3; q.forEach(i => { o.P.push(v[i][0] + x, v[i][1] + y, v[i][2] + z); o.C.push(col[0], col[1], col[2]); }); o.I.push(b, b + 1, b + 2, b, b + 2, b + 3); });
  }
  function buildGeo(o) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(o.P, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(o.C, 3));
    g.setIndex(o.I); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
  }
  const VC = () => new T.MeshLambertMaterial({ vertexColors: true });
  CT.mkPax = function () {
    const hex = h => { const c = new T.Color(h); return [c.r, c.g, c.b]; };
    const skin = hex(U.pick(SKIN)), shirt = hex(U.pick(SHIRT)), pants = hex(U.pick(PANTS)), hair = hex(U.pick(HAIR));
    const b = { P: [], C: [], I: [] };
    addBox(b, .36, .52, .23, 0, 1.16, 0, shirt);          // جسم
    addBox(b, .30, .14, .22, 0, .90, 0, pants);           // حوض
    addBox(b, .105, .30, .115, .215, 1.28, 0, shirt);     // دراع فوقاني
    addBox(b, .105, .30, .115, -.215, 1.28, 0, shirt);
    addBox(b, .09, .27, .10, .215, 1.00, 0, skin);        // ساعد
    addBox(b, .09, .27, .10, -.215, 1.00, 0, skin);
    addBox(b, .09, .10, .09, 0, 1.44, 0, skin);           // رقبة
    addBox(b, .175, .20, .18, 0, 1.57, 0, skin);          // رأس
    addBox(b, .185, .07, .19, 0, 1.665, 0, hair);         // شعر
    const body = new T.Mesh(buildGeo(b), VC());
    const lg = { P: [], C: [], I: [] };
    addBox(lg, .145, .80, .16, 0, -.40, 0, pants);
    addBox(lg, .15, .09, .26, 0, -.80, .04, [.09, .1, .12]);
    const lgeo = buildGeo(lg);
    const l1 = new T.Mesh(lgeo, VC()), l2 = new T.Mesh(lgeo, VC());
    l1.position.set(.095, .90, 0); l2.position.set(-.095, .90, 0);
    const g = new T.Group(); g.add(body, l1, l2);
    g.castShadow = true; body.castShadow = l1.castShadow = l2.castShadow = true;
    return { g, l1, l2 };
  };

})(window.CT);
