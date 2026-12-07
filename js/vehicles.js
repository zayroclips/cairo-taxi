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

  /** مقاسات الأنواع (متر) + بروفايل الهيكل — كلها بأبعاد عربية حقيقية */
  const TYPES = {
    hatch: {
      L: 3.55, W: 1.66, H: 1.44, wr: .29, rad: .84, sill: .28, axF: 1.06, axR: -1.06, arch: .35, beltY: .93, bumpY: .40, cabW: .87,
      top: [[1.775,.32],[1.79,.54],[1.73,.68],[1.55,.76],[.80,.90],[.12,.93],[-1.24,.945],[-1.58,.925],[-1.70,.80],[-1.775,.58],[-1.775,.32]],
      cab: [[.12,.93],[-.04,1.30],[-.56,1.40],[-1.18,1.40],[-1.50,.93]],
      roof: [-.56, 1.40, -1.18, 1.40]
    },
    sedan: {
      L: 4.50, W: 1.78, H: 1.44, wr: .33, rad: 1, sill: .30, axF: 1.32, axR: -1.32, arch: .40, beltY: .925, bumpY: .42, cabW: .86,
      top: [[2.25,.32],[2.27,.54],[2.21,.70],[2.04,.80],[1.10,.885],[.32,.925],[-1.42,.95],[-1.90,.925],[-2.12,.85],[-2.24,.62],[-2.25,.32]],
      cab: [[.32,.925],[.10,1.36],[-.72,1.44],[-1.34,1.42],[-1.62,.95]],
      roof: [-.72, 1.44, -1.34, 1.42]
    },
    suv: {
      L: 4.82, W: 1.92, H: 1.76, wr: .38, rad: 1.08, sill: .38, axF: 1.40, axR: -1.42, arch: .45, beltY: 1.06, bumpY: .50, cabW: .88,
      top: [[2.41,.42],[2.43,.66],[2.36,.86],[2.18,.96],[1.20,1.02],[.42,1.06],[-1.62,1.08],[-2.10,1.06],[-2.34,.96],[-2.41,.70],[-2.41,.42]],
      cab: [[.42,1.06],[.20,1.66],[-.80,1.76],[-1.70,1.74],[-2.02,1.06]],
      roof: [-.80, 1.76, -1.70, 1.74]
    },
    van: {
      L: 5.15, W: 1.98, H: 2.00, wr: .35, rad: 1.16, sill: .34, axF: 1.45, axR: -1.55, arch: .42, beltY: 1.10, bumpY: .46, cabW: .92,
      top: [[2.575,.40],[2.60,.70],[2.52,.92],[2.30,1.02],[1.55,1.06],[.85,1.10],[-2.36,1.12],[-2.54,1.05],[-2.575,.60],[-2.575,.40]],
      cab: [[.85,1.10],[.62,1.90],[-2.30,1.98],[-2.46,1.30],[-2.50,1.10]],
      roof: [.62, 1.90, -2.30, 1.98]
    }
  };

  // ================= موديلات العربيات: هيكل بأبعاد حقيقية + خامات PBR =================
  /** دمج أجزاء: كل جزء بيتحول لمكانه، وكل حاجة بنفس الخامة بتتدمج في جسم واحد (أمر رسم واحد) */
  function mergeParts(list) {
    const P = [], N = [], U = [], C = [], I = []; let off = 0;
    for (const pt of list) {
      const g = pt.g; if (pt.m) g.applyMatrix4(pt.m);
      const p = g.getAttribute('position'), n = g.getAttribute('normal'), u = g.getAttribute('uv');
      const c = new T.Color(pt.c === undefined ? '#ffffff' : pt.c);
      for (let i = 0; i < p.count; i++) {
        P.push(p.getX(i), p.getY(i), p.getZ(i));
        N.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0);
        U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
        C.push(c.r, c.g, c.b);
      }
      const idx = g.index;
      if (idx) for (let i = 0; i < idx.count; i++) I.push(idx.getX(i) + off);
      else for (let i = 0; i < p.count; i++) I.push(i + off);
      off += p.count;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
    geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
    geo.setIndex(I); geo.computeBoundingSphere(); return geo;
  }
  const MX = (x, y, z, rx, ry, rz) => new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0)),
    new T.Vector3(1, 1, 1));

  // خامات مشتركة: نفس الخامة على كل العربيات = ذاكرة أقل وثبات في الشكل
  const MAT = {
    glass: new T.MeshStandardMaterial({ color: '#0c141d', metalness: .92, roughness: .06, envMapIntensity: 1.9, transparent: true, opacity: .80 }),
    trim: new T.MeshStandardMaterial({ vertexColors: true, metalness: .48, roughness: .46, envMapIntensity: .95 }),
    lamp: new T.MeshBasicMaterial({ vertexColors: true }),
    tyre: new T.MeshStandardMaterial({ color: '#15171b', metalness: .04, roughness: .88, envMapIntensity: .4 })
  };
  function paintMat(col, rough) {
    return new T.MeshPhysicalMaterial({
      color: col, metalness: .46, roughness: rough || .30,
      clearcoat: 1, clearcoatRoughness: .14, envMapIntensity: 1.15
    });
  }

  /** ميل الجنب (tumblehome): الجزء العلوي أضيق من السفلي زي العربيات الحقيقية */
  function taperX(geo, y0, y1, k) {
    const p = geo.getAttribute('position'), span = Math.max(.05, y1 - y0);
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / span));
      p.setX(i, p.getX(i) * (1 - k * t));
    }
    p.needsUpdate = true; geo.computeVertexNormals();
  }

  /** عجلة حقيقية: كاوتش مدوّر + جنط + ٥ أذرع + صرة — جسم واحد */
  const WHEELC = {};
  function wheelGeo(wr) {
    const k = wr.toFixed(3); if (WHEELC[k]) return WHEELC[k];
    const L = [], w = wr * .78;
    // الكاوتش: تورس مدوّر (محوره Z ثم يتلف حول Y يبقى محور X)
    L.push({ g: new T.TorusGeometry(wr - .095, .095, 8, 18), m: MX(0, 0, 0, 0, Math.PI / 2, 0).multiply(new T.Matrix4().makeScale(1, 1, 1.30)), c: '#15171b' });
    // الجنط: قرص معدني + ٥ فراغات غامقة + صرة
    L.push({ g: new T.CylinderGeometry(wr * .58, wr * .58, w * .84, 18), m: MX(0, 0, 0, 0, 0, Math.PI / 2), c: '#b3b8c0' });
    [-1, 1].forEach(sx => {
      for (let i = 0; i < 5; i++) {
        const a = i * Math.PI * 2 / 5;
        L.push({ g: new T.BoxGeometry(.012, wr * .34, .085), m: MX(sx * w * .42, Math.cos(a) * wr * .30, Math.sin(a) * wr * .30, a, 0, 0), c: '#2b2e33' });
      }
      L.push({ g: new T.CylinderGeometry(wr * .13, wr * .13, .012, 10), m: MX(sx * w * .44, 0, 0, 0, 0, Math.PI / 2), c: '#d8dce2' });
    });
    L.push({ g: new T.CylinderGeometry(wr * .40, wr * .40, w * .46, 14), m: MX(0, 0, 0, 0, 0, Math.PI / 2), c: '#33363b' });
    return (WHEELC[k] = mergeParts(L));
  }

  /** جسم العربية: بروفايل جانبي بحوارات عجل حقيقية + كابينة إزاز + سقف + قوايم */
  function buildCarModel(type, col, roofCol, opt) {
    const K = TYPES[type] || TYPES.sedan, g = new T.Group(), o = opt || {};
    const W = K.W, L = K.L, wr = K.wr, xF = L / 2, xR = -L / 2;
    // ---------- ١) جسم معدني: بروفايل مغلق، حواف مدوّرة، وحوارات عجل مقصوصة ----------
    const sh = new T.Shape();
    const tp = K.top;
    sh.moveTo(tp[0][0], tp[0][1]);
    for (let i = 1; i < tp.length; i++) {
      const p = tp[i];
      if (p.length > 2) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]); else sh.lineTo(p[0], p[1]);
    }
    const sY = K.sill, ar = K.arch, bW = W - .06;
    sh.lineTo(K.axR - ar, sY); sh.absarc(K.axR, sY, ar, Math.PI, 0, true);
    sh.lineTo(K.axF - ar, sY); sh.absarc(K.axF, sY, ar, Math.PI, 0, true);
    sh.lineTo(tp[0][0], sY); sh.closePath();
    const bodyGeo = new T.ExtrudeGeometry(sh, { depth: bW, bevelEnabled: true, bevelSize: .05, bevelThickness: .05, bevelSegments: 2, curveSegments: 6 });
    bodyGeo.rotateY(Math.PI / 2); bodyGeo.translate(-bW / 2, 0, 0); bodyGeo.computeVertexNormals();
    taperX(bodyGeo, K.beltY, K.roof[1], .10);
    const bm = paintMat(col);
    const body = new T.Mesh(bodyGeo, bm); body.castShadow = true; body.receiveShadow = true; g.add(body);

    // ---------- ٢) الكابينة: إزاز غامق لامع ----------
    const cab = new T.Shape(); const cp = K.cab;
    cab.moveTo(cp[0][0], cp[0][1]);
    for (let i = 1; i < cp.length; i++) cab.lineTo(cp[i][0], cp[i][1]);
    cab.closePath();
    const cabW = W * K.cabW;
    const cabGeo = new T.ExtrudeGeometry(cab, { depth: cabW - .06, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 2, curveSegments: 4 });
    cabGeo.rotateY(Math.PI / 2); cabGeo.translate(-(cabW - .06) / 2, 0, 0); cabGeo.computeVertexNormals();
    taperX(cabGeo, cp[0][1], K.roof[1], .13);
    const glass = new T.Mesh(cabGeo, MAT.glass); g.add(glass);

    // ---------- ٣) السقف بلون العربية + القوايم ----------
    const roofM = paintMat(roofCol || col, .34);
    const rp = K.roof;
    const rSh = new T.Shape();
    rSh.moveTo(rp[0], rp[1]); rSh.lineTo(rp[2], rp[3]); rSh.lineTo(rp[2], rp[3] + .03); rSh.lineTo(rp[0], rp[1] + .03); rSh.closePath();
    const roofGeo = new T.ExtrudeGeometry(rSh, { depth: cabW - .02, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 4 });
    roofGeo.rotateY(Math.PI / 2); roofGeo.translate(-(cabW - .02) / 2, 0, 0); roofGeo.computeVertexNormals();
    taperX(roofGeo, K.beltY, K.roof[1], .13);
    const roof = new T.Mesh(roofGeo, roofM); roof.castShadow = true; g.add(roof);
    // قوايم A و C بلون العربية (بتقفل حدود الإزاز)
    [[0, 1], [cp.length - 1, cp.length - 2]].forEach(pr => {
      const a = cp[pr[0]], b = cp[pr[1]];
      const dz = -(b[0] - a[0]), dy = b[1] - a[1], len = Math.hypot(dz, dy), th = Math.atan2(dz, dy);
      [-1, 1].forEach(sx => {
        const m = new T.Mesh(new T.BoxGeometry(.055, len + .02, .085), bm);
        m.position.set(sx * (cabW / 2 - .012), (a[1] + b[1]) / 2, -(a[0] + b[0]) / 2);
        m.rotation.x = th;
        g.add(m);
      });
    });
    { // قايم B في نص الكابينة
      const mx = (cp[0][0] + cp[cp.length - 1][0]) / 2;
      [-1, 1].forEach(sx => {
        const m = new T.Mesh(new T.BoxGeometry(.05, Math.max(.2, cp[1][1] - cp[0][1] - .05), .075), bm);
        m.position.set(sx * (cabW / 2 - .01), (cp[0][1] + cp[1][1]) / 2 + .01, -mx);
        g.add(m);
      });
    }
    // ---------- ٤) تفاصيل: دعامات، شبكة، مرايا، مقابض، عتبات، حوّاضات عجل ----------
    const D = [];
    const box = (w, h, d, x, y, z, c) => D.push({ g: new T.BoxGeometry(w, h, d), m: MX(x, y, z), c: c });
    // حوّاضة العجل: بتمنع إن تشوف من الناحية التانية وتدي إحساس بالعمق
    [K.axF, K.axR].forEach(ax => box(W * .84, ar * 1.9, ar * 1.9, 0, sY + ar * .78, -ax, '#0f1114'));
    // عتبة جانبية + تنور
    box(W * .99, .09, L * .74, 0, sY + .02, 0, '#1b1d21');
    [-1, 1].forEach(sx => box(.05, .12, L * .60, sx * (W / 2 - .02), sY + .10, 0, '#1b1d21'));
    // دعامة قدام + شبكة + كروم
    box(W * .96, .20, .12, 0, K.bumpY, -xF + .05, '#202329');
    box(W * .40, .17, .06, 0, K.bumpY + .17, -xF + .02, '#14161a');
    box(W * .42, .028, .045, 0, K.bumpY + .21, -xF + .015, '#c9ced6');
    box(W * .42, .028, .045, 0, K.bumpY + .14, -xF + .015, '#c9ced6');
    // دعامة ورا
    box(W * .96, .20, .12, 0, K.bumpY, xR - .05, '#202329');
    box(.30, .07, .05, W * .30, K.bumpY - .02, xR + .005, '#c9ced6');
    // مرايا جانبية
    [-1, 1].forEach(sx => {
      box(.10, .07, .05, sx * (W / 2 + .03), K.beltY - .02, -cp[0][0] + .12, '#202329');
      box(.16, .10, .09, sx * (W / 2 + .09), K.beltY + .01, -cp[0][0] + .07, col);
    });
    // مقابض الأبواب
    [-1, 1].forEach(sx => [0, 1].forEach(i => box(.03, .035, .17, sx * (W / 2 + .004), K.beltY - .13, -.20 - i * .85, '#cfd4da')));
    // مساحة + أنبوبة عادم
    box(W * .40, .012, .02, 0, K.beltY + .04, -cp[0][0] + .02, '#101215');
    box(.07, .07, .10, -W * .30, sY + .02, xR + .01, '#9aa0a8');
    const trim = new T.Mesh(mergeParts(D), MAT.trim); trim.castShadow = true; trim.receiveShadow = true; g.add(trim);

    // ---------- ٥) الفوانيس (خامة مضيئة مش متأثرة بالضوء) ----------
    const LP = [];
    const lamp = (w, h, d, x, y, z, c) => LP.push({ g: new T.BoxGeometry(w, h, d), m: MX(x, y, z), c: c });
    const hy = K.bumpY + .30;
    [-1, 1].forEach(sx => {
      lamp(W * .26, .13, .05, sx * W * .30, hy, -xF + .02, '#fff7e2');
      lamp(W * .20, .035, .045, sx * W * .30, hy - .09, -xF + .016, '#ffe9b0');
      lamp(.075, .075, .05, sx * W * .452, hy - .03, -xF + .025, '#ffb03a');
      lamp(W * .24, .10, .05, sx * W * .30, K.bumpY + .40, xR - .015, '#ff2f22');
      lamp(W * .20, .03, .045, sx * W * .30, K.bumpY + .46, xR - .018, '#ff6a52');
      lamp(.07, .06, .05, sx * W * .45, K.bumpY + .36, xR - .018, '#ffb03a');
    });
    lamp(W * .18, .09, .03, 0, K.bumpY + .02, -xF + .025, '#f2f4f6');
    lamp(W * .18, .09, .03, 0, K.bumpY + .06, xR - .025, '#f2f4f6');
    const lamps = new T.Mesh(mergeParts(LP), MAT.lamp); g.add(lamps);

    // ---------- ٦) العجل ----------
    const wg = wheelGeo(wr), wh = [];
    const POS = [[-1, K.axF], [1, K.axF], [-1, K.axR], [1, K.axR]];
    if (o.spin) {
      POS.forEach(q => {
        const m = new T.Mesh(wg, MAT.trim);
        m.position.set(q[0] * (W / 2 - .085), wr, -q[1]); m.castShadow = true;
        g.add(m); wh.push(m);
      });
    } else {
      const WL = POS.map(q => ({ g: wg.clone(), m: MX(q[0] * (W / 2 - .085), wr, -q[1]), c: '#ffffff' }));
      const wm = new T.Mesh(mergeParts(WL), MAT.trim); wm.castShadow = true; g.add(wm);
    }
    return { g, bm, roof, L, W, H: K.H, rad: K.rad, wr, wh, body };
  }

  /** التاكسي بتاع اللاعب: نفس الهيكل + شريط شطرنج + إشارة سقف */
  function mkTaxi(col, roofCol) {
    const m = buildCarModel('sedan', col, roofCol, { spin: true });
    const g = m.g, K = TYPES.sedan, W = K.W, L = K.L;
    const ck = document.createElement('canvas'); ck.width = 64; ck.height = 8;
    const cg = ck.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { cg.fillStyle = (i + j) % 2 ? '#111' : '#f6f2e6'; cg.fillRect(i * 4, j * 4, 4, 4); }
    const ckT = new T.CanvasTexture(ck); ckT.wrapS = ckT.wrapT = T.RepeatWrapping; ckT.repeat.set(4, 1);
    const ckM = new T.MeshStandardMaterial({ map: ckT, roughness: .5, metalness: .1 });
    [-1, 1].forEach(sx => {
      const s = new T.Mesh(new T.BoxGeometry(.012, .12, L * .52), ckM);
      s.position.set(sx * (W / 2 + .012), K.beltY - .26, .05); g.add(s);
    });
    const sc2 = document.createElement('canvas'); sc2.width = 128; sc2.height = 40;
    const sx2 = sc2.getContext('2d');
    sx2.fillStyle = '#fffdf0'; sx2.fillRect(0, 0, 128, 40);
    sx2.fillStyle = '#1a1a1a'; sx2.font = 'bold 26px sans-serif'; sx2.textAlign = 'center'; sx2.textBaseline = 'middle';
    sx2.fillText('تاكسي', 64, 21);
    const sm = new T.MeshStandardMaterial({ color: '#ffffff', map: new T.CanvasTexture(sc2), emissive: '#fff6cc', emissiveIntensity: .7, roughness: .4 });
    const sg = new T.Mesh(new T.BoxGeometry(.56, .17, .24), sm);
    sg.position.set(0, K.roof[1] + .12, -(K.roof[0] + K.roof[2]) / 2); sg.castShadow = true; g.add(sg);
    // ظل ناعم تحت العربية
    const aoC = document.createElement('canvas'); aoC.width = aoC.height = 64;
    const aoG = aoC.getContext('2d'); const rg = aoG.createRadialGradient(32, 32, 4, 32, 32, 31);
    rg.addColorStop(0, 'rgba(0,0,0,.55)'); rg.addColorStop(.62, 'rgba(0,0,0,.26)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    aoG.fillStyle = rg; aoG.fillRect(0, 0, 64, 64);
    const ao = new T.Mesh(new T.PlaneGeometry(W * 1.7, L * 1.15), new T.MeshBasicMaterial({ map: new T.CanvasTexture(aoC), transparent: true, depthWrite: false }));
    ao.rotation.x = -Math.PI / 2; ao.position.y = .02; g.add(ao);
    return { g, bm: m.bm, hood: sg, c: m.roof, lb: [], base: new T.Color(col), L, W, H: K.H, rad: K.rad, wr: K.wr, wh: m.wh };
  }

  CT.mkCar = function (col, roof, sign, police, type) {
    if (sign && !police && !type) return mkTaxi(col, roof);   // عربية اللاعب
    const key = TYPES[type] ? type : 'sedan';
    const K = TYPES[key];
    const m = buildCarModel(key, col, roof, { spin: false });
    const g = m.g, lb = [];
    const signZ = -(K.roof[0] + K.roof[2]) / 2;
    if (sign) {
      const sm = new T.MeshStandardMaterial({ color: '#fdfdfd', emissive: '#fffbe0', emissiveIntensity: .6, roughness: .4 });
      const sg = new T.Mesh(new T.BoxGeometry(.62, .17, .26), sm);
      sg.position.set(0, K.roof[1] + .13, signZ); g.add(sg);
    }
    if (police) [[-.34, '#2255ff'], [.34, '#ff2222']].forEach(a2 => {
      const p = new T.Mesh(new T.BoxGeometry(.56, .14, .22), new T.MeshBasicMaterial({ color: a2[1] }));
      p.position.set(a2[0], K.roof[1] + .14, signZ); g.add(p); lb.push(p);
    });
    return { g, bm: m.bm, hood: m.roof, c: m.roof, lb, base: new T.Color(col), L: K.L, W: K.W, H: K.H, rad: K.rad, wr: K.wr, wh: m.wh };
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

  /** جسم عربية حقيقي: سيلويت مقصوص على شكل العربية ومتسحب بالعرض بحواف مدوّرة
      (بدل علب مصفّحة) — نفس الفكرة اللي بتخلي العربية تبان عربية مش صندوق. */
  function profileGeo(pts, width, bevel) {
    const sh = new T.Shape();
    pts.forEach((p, i) => {
      if (i === 0) sh.moveTo(p[0], p[1]);
      else if (p.length > 2) sh.quadraticCurveTo(p[0], p[1], p[2], p[3]);
      else sh.lineTo(p[0], p[1]);
    });
    const geo = new T.ExtrudeGeometry(sh, {
      depth: Math.max(.05, width - bevel * 2), bevelEnabled: true, bevelSize: bevel,
      bevelThickness: bevel, bevelSegments: 2, curveSegments: 5
    });
    geo.rotateY(Math.PI / 2);
    geo.translate(-width / 2 + bevel, 0, 0);
    geo.computeVertexNormals();
    return geo;
  }

  function mkTaxi(col, roofCol) {
    const K = TYPES.sedan, g = new T.Group();
    const bm = new T.MeshPhongMaterial({ color: col, shininess: 34, specular: '#ffe6a0' }); bm.name = 'paint';
    const bmL = new T.MeshPhongMaterial({ color: new T.Color(col).lerp(new T.Color('#ffffff'), .16), shininess: 52, specular: '#fff6d8' });
    const glass = new T.MeshPhongMaterial({ color: '#1d2b36', shininess: 340, specular: '#ffffff', reflectivity: 1, emissive: '#4e7a99', emissiveIntensity: .26 });
    const tyre = new T.MeshLambertMaterial({ color: '#141519' });
    const rim = new T.MeshPhongMaterial({ color: '#c3c7cd', shininess: 90, specular: '#ffffff' });
    const dark = new T.MeshLambertMaterial({ color: '#232529' });
    const chrome = new T.MeshPhongMaterial({ color: '#cfd3d9', shininess: 120, specular: '#ffffff' });
    const add = (geo, mat, x, y, z, rx, ry, rz) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
    };
    const W = K.W, L = K.L;
    // ================= الجسم: سيلويت عربية حقيقي (وش مايل، كبوت، شنطة، مؤخرة مدوّرة) =================
    // المحور +x في الشكل بيطلع في اللعبة ناحية -z = قدام العربية
    const body = [
      [2.20, .30], [2.24, .56], [2.19, .72, 2.10, .79],       // دعامة قدام + وش الكبوت
      [1.05, .88, .70, .92],                                   // كبوت مايل
      [.30, .945], [-1.30, .96],                               // حزام الأبواب
      [-1.92, .94], [-2.16, .86],                              // الشنطة
      [-2.23, .70, -2.23, .50], [-2.20, .30]                   // مؤخرة
    ];
    add(profileGeo(body, W, .075), bm, 0, 0, 0);
    // تنور غامق تحت الأبواب + خط كروم عند الحزام
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.045, .12, L * .80), dark, sx * (W / 2 - .035), .35, .05));
    add(new T.BoxGeometry(W * .985, .09, L * .93), dark, 0, .285, 0);
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.018, .028, L * .78), bmL, sx * (W / 2 - .002), .80, .05));
    // ================= الكابينة: إزاز مايل قدام ورا + سقف =================
    const cab = [[.56, .93], [-.06, 1.44], [-.96, 1.44], [-1.40, .94]];
    add(profileGeo(cab, W * .845, .045), glass, 0, 0, 0);
    const roofM = add(profileGeo([[-.97, 1.43], [-.05, 1.43], [-.04, 1.485], [-.98, 1.485]], W * .83, .04), bm, 0, 0, 0);
    // قوايم A و C بلون الجسم + قايم B في النص
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.04, .46, .06), bm, sx * (W * .405), 1.18, -.45));
    // مرايا جانبية
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.075, .055, .12), bm, sx * (W * .53), .97, .50));
    // ================= العجل: حوار غامق جوّا الجسم + كاوتش وجنوط =================
    [-1.42, 1.36].forEach(z => {
      add(new T.BoxGeometry(W * .94, .30, .92), dark, 0, .40, z);
      [-1, 1].forEach(sx => {
        add(new T.CylinderGeometry(K.wr, K.wr, .235, 14), tyre, sx * (W / 2 - .085), K.wr, z, 0, 0, Math.PI / 2);
        add(new T.CylinderGeometry(K.wr * .60, K.wr * .60, .245, 12), rim, sx * (W / 2 - .085), K.wr, z, 0, 0, Math.PI / 2);
        add(new T.CylinderGeometry(K.wr * .26, K.wr * .26, .255, 8), chrome, sx * (W / 2 - .085), K.wr, z, 0, 0, Math.PI / 2);
      });
    });
    // ================= الوش: دعامة، شبكة، فوانيس، إشارات، لوحة =================
    add(new T.BoxGeometry(W * .96, .17, .14), dark, 0, .48, -L * .482);
    add(new T.BoxGeometry(W * .34, .10, .05), dark, 0, .66, -L * .499);
    add(new T.BoxGeometry(W * .36, .025, .045), chrome, 0, .72, -L * .499);
    const hl = new T.MeshPhongMaterial({ color: '#fffbe8', emissive: '#fff2c0', emissiveIntensity: .55, shininess: 200, specular: '#ffffff' });
    [-1, 1].forEach(sx => {
      add(new T.BoxGeometry(.34, .17, .05), dark, sx * (W * .325), .67, -L * .496);
      add(new T.BoxGeometry(.30, .14, .045), hl, sx * (W * .325), .67, -L * .503);
      add(new T.BoxGeometry(.09, .07, .04), new T.MeshPhongMaterial({ color: '#ffb347', emissive: '#ff9c1a', emissiveIntensity: .5 }), sx * (W * .462), .63, -L * .494);
    });
    // ================= الضهر: فوانيس، دعامة، لوحة، شنطة =================
    add(new T.BoxGeometry(W * .96, .18, .15), dark, 0, .50, L * .485);
    const tlR = new T.MeshPhongMaterial({ color: '#c8241c', emissive: '#ff3b2e', emissiveIntensity: .5, shininess: 80, specular: '#ffb3a8' });
    [-1, 1].forEach(sx => {
      add(new T.BoxGeometry(.34, .16, .05), dark, sx * (W * .30), .84, L * .487);
      add(new T.BoxGeometry(.30, .12, .04), tlR, sx * (W * .30), .84, L * .496);
    });
    add(new T.BoxGeometry(.46, .13, .04), dark, 0, .58, L * .49);
    add(new T.BoxGeometry(.40, .09, .03), chrome, 0, .58, L * .499);
    add(new T.BoxGeometry(W * .70, .03, .02), dark, 0, .955, L * .30);
    // ================= شريط الشطرنج + إشارة السقف =================
    const ck = document.createElement('canvas'); ck.width = 64; ck.height = 8;
    const cg = ck.getContext('2d');
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { cg.fillStyle = (i + j) % 2 ? '#111' : '#f6f2e6'; cg.fillRect(i * 4, j * 4, 4, 4); }
    const ckT = new T.CanvasTexture(ck); ckT.wrapS = ckT.wrapT = T.RepeatWrapping; ckT.repeat.set(4, 1);
    const ckM = new T.MeshLambertMaterial({ map: ckT });
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.015, .13, 2.35), ckM, sx * (W / 2 + .006), .69, .10));
    [-1, 1].forEach(sx => add(new T.BoxGeometry(.05, .13, .22), ckM, sx * (W * .43), .69, -L * .40));
    const sc2 = document.createElement('canvas'); sc2.width = 128; sc2.height = 32;
    const sx2 = sc2.getContext('2d');
    sx2.fillStyle = '#fffdf0'; sx2.fillRect(0, 0, 128, 32);
    sx2.fillStyle = '#1a1a1a'; sx2.font = 'bold 22px sans-serif'; sx2.textAlign = 'center'; sx2.textBaseline = 'middle';
    sx2.fillText('تاكسي', 64, 17);
    const sm = new T.MeshLambertMaterial({ color: '#ffffff', map: new T.CanvasTexture(sc2), emissive: '#fff6cc', emissiveIntensity: .55 });
    const sg = add(new T.BoxGeometry(.54, .15, .23), sm, 0, 1.55, -.02);
    // ظل ناعم تحت العربية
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
    const bm = new T.MeshPhongMaterial({ color: col, shininess: 46, specular: '#f2ead2' }); bm.name = 'paint';
    const rm = new T.MeshPhongMaterial({ color: '#ffffff', vertexColors: true, shininess: 55, specular: '#6f747a' }); rm.name = 'rest';
    const inner = new T.Group();
    inner.rotation.y = Math.PI;                          // مقدمة الكِت (+Z) تبقى -Z = اتجاه السواقة
    inner.scale.set(K.W / kitW, K.H / kitH, K.L / kitL);  // مطّ الجسم لمقاسات النوع
    const body = new T.Mesh(kit.paint, bm); body.castShadow = true; inner.add(body);
    const rest = new T.Mesh(kit.rest, rm); rest.castShadow = true; inner.add(rest);
    g.add(inner);
    // العربيات الڤان في الكِت مفتوحة من الضهر: نقفلها بلوح بلون الجسم
    if (key === 'van') {
      const rp = new T.Mesh(new T.BoxGeometry(K.W * .88, K.H * .40, .05), bm);
      rp.position.set(0, K.H * .30, K.L * .5 - .02); rp.castShadow = true; g.add(rp);
      const rg2 = new T.Mesh(new T.BoxGeometry(K.W * .70, K.H * .20, .04),
        new T.MeshPhongMaterial({ color: '#1d2b36', shininess: 300, specular: '#ffffff', emissive: '#4e7a99', emissiveIntensity: .18 }));
      rg2.position.set(0, K.H * .58, K.L * .5 - .015); g.add(rg2);
    }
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
