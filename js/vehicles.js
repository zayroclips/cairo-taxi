/* موديلات العربيات (مبنية بالكود) + فيزياء السواقة والانجراف
   Procedural car meshes + arcade driving physics with drift, air, boost */
(function (CT) {
  'use strict';
  const T = THREE, U = CT.U;

  // دمج عدة أجسام في جسم واحد لتقليل أوامر الرسم (كل عربية بقت ٥-٦ أوامر بدل ١٩)
  function mergeGeos(list) {
    const P = [], N = [], U = [], I = []; let off = 0;
    list.forEach(g => {
      const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv');
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
      const idx = g.index;
      if (idx) { for (let i = 0; i < idx.count; i++) I.push(idx.getX(i) + off); }
      else { for (let i = 0; i < p.count; i++) I.push(i + off); }
      off += p.count;
    });
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
    geo.setIndex(I); geo.computeBoundingSphere(); return geo;
  }

  /** مقاسات الأنواع (متر) — العرض/الطول/الارتفاع ونصف قطر الدوران */
  const TYPES = {
    hatch: { L: 3.55, W: 1.66, H: 1.42, wr: .30, rad: .84 },
    sedan: { L: 4.50, W: 1.78, H: 1.44, wr: .33, rad: 1 },
    suv: { L: 4.82, W: 1.92, H: 1.76, wr: .38, rad: 1.08 },
    van: { L: 5.15, W: 1.98, H: 2.00, wr: .35, rad: 1.16 }
  };

  /** كاش هندسة عربيات Kenney (CC0): كل نوع بيتفك مرة واحدة بس — أمرين رسم لكل عربية */
  const KCACHE = {};
  const KDEC = (b64, T2) => { const s2 = atob(b64), a2 = new Uint8Array(s2.length); for (let i = 0; i < s2.length; i++) a2[i] = s2.charCodeAt(i); return new T2(a2.buffer); };
  function kgeo(type) {
    if (KCACHE[type]) return KCACHE[type];
    const M = (window.CARKIT && CARKIT.m[type]) || CARKIT.m.sedan;
    const mk = (pb, ib, cb) => {
      const P = KDEC(pb, Int16Array), pos = new Float32Array(P.length);
      for (let i = 0; i < P.length; i++) pos[i] = P[i] / 500;
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      if (cb) {
        const C = new Uint8Array(atob(cb).split('').map(c => c.charCodeAt(0)));
        g.setAttribute('color', new T.Uint8BufferAttribute(C, 3, true));
      }
      g.setIndex(new T.Uint16BufferAttribute(KDEC(ib, Uint16Array), 1));
      g.computeVertexNormals(); g.computeBoundingSphere();
      return g;
    };
    KCACHE[type] = { paint: mk(M.pp, M.pi), rest: mk(M.rp, M.ri, M.rc), bb: M.bb };
    return KCACHE[type];
  }


  /** تاكسي القاهرة: موديل مخصوص بالكود — كابينة بزجاج، كبوت وصندوق بدرجة،
      أربع عجلات في حوارات، إشارة سقف، شريط شطرنج، فوانيس ولوحة. نفس مقاسات الفيزيك. */
  function mkTaxi(col, roofCol) {
    const K = TYPES.sedan, g = new T.Group();
    // دهان لامع: Phong عشان الشمس تسيب لمعة على السقف والكبوت، مش لون مسطح
    const bm = new T.MeshPhongMaterial({ color: col, shininess: 26, specular: '#ffe6a0' }); bm.name = 'paint';
    const bmL = new T.MeshPhongMaterial({ color: new T.Color(col).lerp(new T.Color('#ffffff'), .16), shininess: 48, specular: '#fff6d8' });
    const glass = new T.MeshPhongMaterial({ color: '#22323f', shininess: 320, specular: '#ffffff', reflectivity: 1, emissive: '#5b86a6', emissiveIntensity: .30 });
    const tyre = new T.MeshLambertMaterial({ color: '#141519' });
    const rim = new T.MeshLambertMaterial({ color: '#b9bcc2' });
    const dark = new T.MeshLambertMaterial({ color: '#25272b' });
    const chrome = new T.MeshLambertMaterial({ color: '#c9ccd2' });
    const add = (geo, mat, x, y, z, rx, ry, rz) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const W = K.W, L = K.L;
    // جسم: سيل + كتف + كبوت + صندوق (سيلويت بدرجات مش طوبة)
    add(new T.BoxGeometry(W, .40, L * .96), bm, 0, .54, 0);
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.04, .17, L * .90), dark, sx * (W / 2 + .002), .40, 0));
    add(new T.BoxGeometry(W * 1.002, .16, L * .99), dark, 0, .33, 0);
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.03, .05, L * .94), bmL, sx * (W / 2 - .012), .745, 0));
    add(new T.BoxGeometry(W * .93, .035, .06), bmL, 0, 1.10, -L * .36);
    add(new T.BoxGeometry(W * .99, .28, L * .97), bm, 0, .86, 0);
    add(new T.BoxGeometry(W * .95, .14, 1.22), bm, 0, 1.03, -L * .29);
    add(new T.BoxGeometry(W * .95, .14, 1.10), bm, 0, .99, L * .30);
    // كابينة زجاج + سقف + قوايم
    add(new T.BoxGeometry(W * .82, .50, 1.90), glass, 0, 1.32, .02);
    // إزاز أمامي وخلفي مايل (مش زجاج مسطح)
    add(new T.BoxGeometry(W * .86, .46, .05), glass, 0, 1.32, -1.00, -.34, 0, 0);
    add(new T.BoxGeometry(W * .86, .46, .05), glass, 0, 1.32, 1.04, .34, 0, 0);
    const roofM = add(new T.BoxGeometry(W * .80, .07, 1.98), bm, 0, 1.60, .02);
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.03, .04, 1.96), bmL, sx * (W * .40 - .012), 1.635, .02));
    [-.99, .02, 1.01].forEach(z => { add(new T.BoxGeometry(W * .92, .46, .10), bm, 0, 1.30, z); });
    // حوّارات العجل (صندوق غامق = عمق الحوار)
    [-1.42, 1.38].forEach(z => add(new T.BoxGeometry(W * 1.005, .34, .86), dark, 0, .40, z));
    // عجل + جنوط
    [-1, 1].forEach(sx => [-1.42, 1.38].forEach(z => {
      add(new T.CylinderGeometry(K.wr, K.wr, .22, 12), tyre, sx * (W / 2 - .06), K.wr, z, 0, 0, Math.PI / 2);
      add(new T.CylinderGeometry(K.wr * .58, K.wr * .58, .24, 10), rim, sx * (W / 2 - .06), K.wr, z, 0, 0, Math.PI / 2);
    }));
    // دعامات ولوحة وفوانيس
    add(new T.BoxGeometry(W * 1.0, .17, .16), dark, 0, .52, -L * .49);
    // ---------- الضهر: إطار زجاج خلفي، قوايم C، شنطة بخط قفل، دعامة منفصلة ولوحة في تجويف ----------
    add(new T.BoxGeometry(W * .84, .46, .06), dark, 0, 1.31, L * .40);
    add(new T.BoxGeometry(W * .72, .34, .04), glass, 0, 1.31, L * .415);
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.10, .50, .10), bm, sx * (W * .40), 1.30, L * .40));
    add(new T.BoxGeometry(W * .90, .03, .02), dark, 0, 1.005, L * .395);
    add(new T.BoxGeometry(W * .90, .05, .04), bmL, 0, .985, L * .40);
    add(new T.BoxGeometry(W * .86, .10, .03), dark, 0, .90, L * .404);
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.16, .04, .02), chrome, sx * (W * .22), .90, L * .418));
    add(new T.BoxGeometry(W * 1.0, .20, .14), dark, 0, .50, L * .49);
    add(new T.BoxGeometry(.50, .15, .05), dark, 0, .58, L * .495);
    add(new T.BoxGeometry(.44, .11, .03), chrome, 0, .58, L * .502);
    const tlR = new T.MeshPhongMaterial({ color: '#c8241c', emissive: '#ff3b2e', emissiveIntensity: .45, shininess: 70, specular: '#ffb3a8' });
    [-.55, .55].forEach(x => {
      add(new T.BoxGeometry(.44, .20, .06), dark, x, .96, L * .488);
      add(new T.BoxGeometry(.38, .13, .04), tlR, x, .96, L * .497);
      add(new T.BoxGeometry(.30, .04, .02), new T.MeshBasicMaterial({ color: '#ffd9d2' }), x, 1.01, L * .505);
    });
    const hl = new T.MeshLambertMaterial({ color: '#fffbe8', emissive: '#fff2c0', emissiveIntensity: .5 });
    const tl = new T.MeshLambertMaterial({ color: '#c8241c', emissive: '#ff3b2e', emissiveIntensity: .45 });
    [-.55, .55].forEach(x => { add(new T.BoxGeometry(.38, .16, .05), hl, x, .96, -L * .495); add(new T.BoxGeometry(.40, .16, .05), tl, x, .96, L * .495); });
    // شريط شطرنج على الجناب (أسود/أبيض)
    const ck = document.createElement('canvas'); ck.width = 64; ck.height = 8;
    const cg = ck.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { cg.fillStyle = (i + j) % 2 ? '#111' : '#f6f2e6'; cg.fillRect(i * 4, j * 4, 4, 4); }
    const ckT = new T.CanvasTexture(ck); ckT.wrapS = ckT.wrapT = T.RepeatWrapping; ckT.repeat.set(4, 1);
    const ckM = new T.MeshLambertMaterial({ map: ckT });
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.02, .15, 2.6), ckM, sx * (W / 2 + .005), .80, .05));
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.06, .15, .26), ckM, sx * (W * .40), .80, L * .43));
    // إشارة التاكسي على السقف
    const sc2 = document.createElement('canvas'); sc2.width = 128; sc2.height = 32;
    const sx2 = sc2.getContext('2d');
    sx2.fillStyle = '#fffdf0'; sx2.fillRect(0, 0, 128, 32);
    sx2.fillStyle = '#1a1a1a'; sx2.font = 'bold 22px sans-serif'; sx2.textAlign = 'center'; sx2.textBaseline = 'middle';
    sx2.fillText('تاكسي', 64, 17);
    const sm = new T.MeshLambertMaterial({ color: '#ffffff', map: new T.CanvasTexture(sc2), emissive: '#fff6cc', emissiveIntensity: .55 });
    const sg = add(new T.BoxGeometry(.56, .16, .24), sm, 0, 1.68, -.02);
    // ظل ناعم تحت العربية = بتقعد على الأسفلت مش طايرة
    const aoC = document.createElement('canvas'); aoC.width = aoC.height = 64;
    const aoG = aoC.getContext('2d'); const rg = aoG.createRadialGradient(32, 32, 4, 32, 32, 31);
    rg.addColorStop(0, 'rgba(0,0,0,.55)'); rg.addColorStop(.62, 'rgba(0,0,0,.28)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    aoG.fillStyle = rg; aoG.fillRect(0, 0, 64, 64);
    const aoT = new T.CanvasTexture(aoC);
    const ao = new T.Mesh(new T.PlaneGeometry(W * 1.7, L * 1.15), new T.MeshBasicMaterial({ map: aoT, transparent: true, depthWrite: false }));
    ao.rotation.x = -Math.PI / 2; ao.position.y = .02; g.add(ao);
    g.add(new T.Mesh(new T.BoxGeometry(.02, .02, .02), new T.MeshLambertMaterial()));
    return { g, bm, hood: sg, c: roofM, lb: [], base: new T.Color(col), L: K.L, W: K.W, H: K.H, rad: K.rad, wr: K.wr };
  }

  CT.mkCar = function (col, roof, sign, police, type) {
    if (sign && !police && !type) return mkTaxi(col, roof);   // عربية اللاعب: موديل مخصوص
    const key = type && CARKIT.m[type] ? type : 'sedan';
    const K = TYPES[key] || TYPES.sedan;
    const kit = kgeo(key), bb = kit.bb;
    const kitL = bb[5] - bb[2], kitW = bb[3] - bb[0], kitH = bb[4] - bb[1];
    const g = new T.Group();
    const bm = new T.MeshLambertMaterial({ color: col }); bm.name = 'paint';
    const rm = new T.MeshLambertMaterial({ color: '#ffffff', vertexColors: true }); rm.name = 'rest';
    const inner = new T.Group();
    inner.rotation.y = Math.PI;                          // مقدمة الكِت (+Z) تبقى -Z = اتجاه السواقة
    inner.scale.set(K.W / kitW, K.H / kitH, K.L / kitL);  // مطّ الجسم لمقاسات النوع
    const body = new T.Mesh(kit.paint, bm); body.castShadow = true; inner.add(body);
    const rest = new T.Mesh(kit.rest, rm); rest.castShadow = true; inner.add(rest);
    g.add(inner);
    const roofY = K.H * .93;
    const hood = new T.Mesh(new T.BoxGeometry(.01, .01, .01), bm); hood.visible = false; g.add(hood);
    const c = new T.Mesh(new T.BoxGeometry(.01, .01, .01), bm.clone()); c.visible = false; g.add(c);
    const lb = [];
    if (sign) {
      const sm = new T.MeshLambertMaterial({ color: '#fdfdfd', emissive: '#fffbe0', emissiveIntensity: .45 });
      const sg = new T.Mesh(new T.BoxGeometry(.62, .17, .26), sm); sg.position.set(0, roofY + .02, -.05); g.add(sg);
    }
    if (police) [[-.38, '#2255ff'], [.38, '#ff2222']].forEach(a2 => {
      const m = new T.Mesh(new T.BoxGeometry(.58, .15, .24), new T.MeshBasicMaterial({ color: a2[1] }));
      m.position.set(a2[0], roofY + .04, -.12); g.add(m); lb.push(m);
    });
    return { g, bm, hood, c, lb, base: new T.Color(col), L: K.L, W: K.W, H: K.H, rad: K.rad, wr: K.wr };
  };

  /**
   * خطوة فيزياء العربية الرئيسية.
   * c = حالة العربية {x,z,h,m,v,y,vy,air,gy}، k = الأزرار، spec = مواصفات العربية، env = العالم
   * بترجع أحداث (انجراف، طيران، خبطة حيط…) عشان اللعبة تحسب النقط.
   */
  /**
   * معايرة السحب: جدول العربيات بيقول كل عربية بتوصل ١٠٠ كم/س في كام ثانية،
   * فبنظبط قوة السحب على المنحنى المطلوب بدل ما نلمس أرقام المواصفات.
   * (t = C / a0 على المنحنى، وC بيتحسب بالتكامل مرة واحدة وبيتخزن على العربية)
   */
  CT.cal = function (spec) {
    if (spec.cal !== undefined) return spec.cal;
    const lim = Math.max(1, spec.lim), tgt = spec.t100;
    if (!tgt) return (spec.cal = 1);
    let C = 0;
    for (let v = 0; v < 27.78; v += 0.25) C += 0.25 / (1 - Math.pow(Math.min(1, v / lim), 1.8));
    return (spec.cal = C / (tgt * Math.max(.1, spec.a0)));
  };

  CT.drive = function (c, k, dt, spec, env) {
    const ev = { drift: 0, air: 0, wall: 0, boost: false, onRoad: true, slide: 0, gear: 1, roll: 0, pitch: 0 };
    if (c.st === undefined) c.st = 0;
    const vmax = Math.max(1, spec.lim);
    const boost = k.t && env.turbo > 0 && env.fuel > 0 && c.v > 3;
    ev.boost = boost;
    const steerIn = (k.r ? 1 : 0) - (k.l ? 1 : 0);
    // ٢.٣ الدركسيون: بيرجع للنص لوحده بسرعة ١.٨ راد/ث لو مفيش ضغط
    // الدركسيون بيدخل على ٣/ث (تلت ثانية للقفل الكامل) وبيرجع للنص على ٢.٢/ث
    if (steerIn) c.st = U.clamp(c.st + steerIn * 3.0 * dt, -1, 1);
    else c.st = Math.abs(c.st) <= 2.2 * dt ? 0 : c.st - Math.sign(c.st) * 2.2 * dt;
    const vn = U.clamp(Math.abs(c.v) / vmax, 0, 1);
    const hand = !!k.h && Math.abs(c.v) > 5.5;                 // فرملة يد حقيقية فوق ٢٠ كم/س
    let omega = c.st * spec.steerMax * (1 - 0.80 * vn);         // ٢.٣ سرعة اللف بتقل مع السرعة
    if (Math.abs(c.v) < 1) omega *= 0.3;                        // ممنوع لف كامل وانت واقف
    if (hand) omega *= 1.4;                                     // فرملة اليد بتزوّد اللف ٤٠٪
    // ٢.٢ التسارع: a = a0 × (1 − (v/vmax)^1.8)
    if (env.fuel > 0 && k.g) {
      let a = spec.a0 * CT.cal(spec) * (1 - Math.pow(vn, 1.8)) * (boost ? 1.35 : 1);
      if (Math.abs(c.v) > 16.7) a *= 1 + 0.08 * (spec.gb || 0);  // ناقل الحركة بعد ٦٠ كم/س
      c.v += a * dt;
    }
    // ٢.٥ الفرامل
    if (k.b) {
      if (c.v > .4) c.v = Math.max(0, c.v - spec.brake * dt);
      else c.v = Math.max(-9, c.v - 6 * dt);                    // أقل من ٥ كم/س = رجوع للخلف
    }
    if (hand) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 4.5 * dt);
    if (!k.g && !k.b && !hand) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 1.6 * dt);
    const zone = CT.map.zone(c.x, c.z);
    ev.onRoad = zone.road;
    const lim = zone.road ? vmax * (boost ? 1.12 : 1) : 14;
    if (Math.abs(c.v) > lim) c.v -= Math.sign(c.v) * (Math.abs(c.v) - lim) * 3.5 * dt;
    // ٢.٤ القبضة والانزلاق
    const maxLat = spec.grip * 9.8 * 1.7 * (hand ? .35 : 1);
    const lat = Math.abs(c.v * omega);
    const sliding = lat > maxLat && Math.abs(c.v) > 4;
    ev.slide = sliding ? Math.min(1, (lat - maxLat) / Math.max(1, maxLat)) : 0;
    if (sliding) c.v -= Math.sign(c.v) * Math.abs(c.v) * .05 * dt;   // الانزلاق بيقلل ٥٪ في الثانية
    const sl = U.angDiff(c.h, c.m);
    const catchRate = sliding ? (1.1 + spec.drift * 1.4) : 8;        // الحركة بتاخد وقت تلحق الوش
    if (Math.abs(c.v) < 3) c.m = c.h; else c.m += sl * Math.min(1, catchRate * dt);
    c.h += omega * dt * (c.v < 0 ? -1 : 1);
    // ٢.٦ الوزن والميل
    const rf = spec.rollFactor || 1;
    const rollT = U.clamp(omega * Math.abs(c.v) * .012, -.06, .06) * rf;
    c.roll = (c.roll || 0) + (rollT - (c.roll || 0)) * Math.min(1, dt * 2);
    let accSign = 0;
    if (k.g && env.fuel > 0) accSign = -1; else if (k.b || hand) accSign = 1;
    c.pitch = (c.pitch || 0) + (accSign * .03 * rf - (c.pitch || 0)) * Math.min(1, dt * 2);
    ev.roll = c.roll; ev.pitch = c.pitch;
    // الدريفت: فوق ٣٠ كم/س + فرملة يد + لف
    ev.drift = (hand && Math.abs(c.v) > 8.3 && Math.abs(steerIn) > 0) ? dt : 0;
    // الغيارات للصوت
    ev.gear = Math.abs(c.v) / vmax < .18 ? 1 : Math.abs(c.v) / vmax < .36 ? 2 : Math.abs(c.v) / vmax < .55 ? 3 : Math.abs(c.v) / vmax < .74 ? 4 : 5;
    const px = c.x, pz = c.z;
    c.x += Math.sin(c.m) * c.v * dt; c.z -= Math.cos(c.m) * c.v * dt;
    // ٢.٧ التصادم: حواجز
    // حاجز النيل: العربية متقدرش تعدي حرف الرصيف على شوارع الكورنيش
    {
      const zn = CT.map.zone(c.x, c.z);
      if (zn.e && zn.e.river && zn.rim > -1.0 && zn.px !== undefined) {
        const lim = zn.e.hw + zn.e.sw - 1.0;
        const dx = c.x - zn.px, dz = c.z - zn.pz, dd = Math.hypot(dx, dz) || 1;
        if (dd > lim) { c.x = zn.px + dx / dd * lim; c.z = zn.pz + dz / dd * lim; c.v *= .55; }
      }
    }
    if (!CT.map.zone(c.x, c.z).ok) {
      if (CT.map.zone(c.x, pz).ok) c.z = pz; else if (CT.map.zone(px, c.z).ok) c.x = px; else { c.x = px; c.z = pz; }
      const impact = Math.abs(c.v), kmh = impact * 3.6;
      ev.wall = impact;
      if (kmh < 15) c.v *= .92;
      else if (kmh < 50) c.v *= -.2;
      else c.v *= -.05;
    }
    // طلعات وطيران
    const hs = env.rampH(c.x, c.z), base = env.ground(zone);
    c.gy += (base - c.gy) * Math.min(1, dt * 10);
    if (!c.air) {
      const dy = hs - c.y2;
      if (dy < -.03 && c.vy > 3) c.air = true; else { c.vy = dy / dt; c.y2 = hs; }
    }
    if (c.air) {
      c.vy -= 26 * dt; c.y2 += c.vy * dt; c.t += dt;
      if (c.y2 <= hs) { c.y2 = hs; c.air = false; c.vy = 0; ev.air = c.t; c.t = 0; }
    }
    c.y = c.gy + c.y2;
    return ev;
  };

  /** تحديث شكل عربية اللاعب: ميل الجسم + لون الضرر + الدخان */
  CT.carVisual = function (pm, c, dmg, roll, smk, dt, DMGC, pitch) {
    pm.g.position.set(c.x, c.y, c.z); pm.g.rotation.y = -c.h;
    pm.g.rotation.x = U.clamp(c.vy * .03 + (pitch || 0), -.4, .4); pm.g.rotation.z = roll;
    pm.bm.color.copy(pm.base).lerp(DMGC, dmg * .65);
    pm.hood.rotation.x = dmg > .4 ? -dmg * .5 : 0;
    smk.forEach(q => {
      const on = dmg > .5; q.m.visible = on; if (!on) return;
      q.t += dt * .8; if (q.t > 1) q.t = Math.random() * .1;
      q.m.position.set(c.x + Math.sin(c.h) * 1.6 + (Math.random() - .5) * .3, c.y + 1.2 + q.t * 2.2, c.z - Math.cos(c.h) * 1.6);
      q.m.material.opacity = (1 - q.t) * .5; q.m.scale.setScalar(.6 + q.t * 2);
    });
  };
})(window.CT);
