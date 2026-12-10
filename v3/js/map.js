/* خريطة القاهرة: شبكة شوارع حقيقية الشكل (مش طريق طولي)
   Road network: curved Nile corniche (east + west bank), jittered street grids,
   avenues, alleys, diagonals, Zamalek island and bridges. Units = meters.
   x = شرق (east), z = جنوب (south), north = -z */
(function (CT) {
  'use strict';
  const U = CT.U, D = CT.DATA;
  // أنواع الطرق: نص عرض الأسفلت + عرض الرصيف + سرعة المرور
  const CLS = {
    corniche: { hw: 11, sw: 6.5, speed: 17 },
    avenue:   { hw: 9,  sw: 4.5, speed: 15 },
    street:   { hw: 6,  sw: 3.2, speed: 11 },
    alley:    { hw: 4,  sw: 2.2, speed: 7 },
    bridge:   { hw: 9,  sw: 2.6, speed: 15 }
  };
  const M = CT.map = { CLS, nodes: [], edges: [], districts: [], signals: [], landmarks: [],
    island: { x: -150, z: 1645, rx: 115, rz: 640 }, CELL: 120, built: false };
  M.xc = z => 100 * Math.sin(z / 760) + 70 * Math.sin(z / 310 + 1.3);          // كورنيش الشرق
  M.xw = z => M.xc(z) - 380 + 40 * Math.sin(z / 420);                           // كورنيش الغرب

  const R = U.rng(77031), pairs = new Set(), grid = new Map();

  function addNode(x, z) { const n = { id: M.nodes.length, x, z, edges: [], sig: null, bridge: false }; M.nodes.push(n); return n; }
  function addEdge(a, b, kind, river) {
    if (!a || !b || a === b) return null;
    const k = a.id < b.id ? a.id + '_' + b.id : b.id + '_' + a.id;
    if (pairs.has(k)) return null; pairs.add(k);
    const c = CLS[kind], dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
    const e = { id: M.edges.length, a, b, kind, hw: c.hw, sw: c.sw, speed: c.speed, len,
      dx: dx / len, dz: dz / len, rx: -dz / len, rz: dx / len, x1: a.x, z1: a.z, x2: b.x, z2: b.z, river: river || 0 };
    a.edges.push(e); b.edges.push(e); M.edges.push(e); return e;
  }
  const link = (a, b, kind) => a && b && addEdge(a, b, kind);

  M.build = function () {
    if (M.built) return; M.built = true;
    // ---- الكورنيش الشرقي والغربي ----
    const eC = {}, wC = {};
    for (let k = -4; k <= 136; k++) eC[k] = addNode(M.xc(k * 40), k * 40);
    for (let k = -4; k < 136; k++) addEdge(eC[k], eC[k + 1], 'corniche', 1);       // النيل على اليمين
    for (let k = 12; k <= 116; k++) wC[k] = addNode(M.xw(k * 40), k * 40);
    for (let k = 12; k < 116; k++) addEdge(wC[k], wC[k + 1], 'corniche', -1);      // النيل على الشمال
    M.eC = eC; M.wC = wC;

    // ---- شبكة شوارع الشرق (مدينة نصر، مصر الجديدة، وسط البلد…) ----
    const NI = 12, NJ = 27, EL = [];
    for (let i = 0; i < NI; i++) {
      EL[i] = [];
      for (let j = 0; j < NJ; j++) {
        const z = j * 200 + (R() - .5) * 40;
        const x = 190 + i * 215 + 38 * Math.sin(z * .011 + i * 1.7) + (R() - .5) * 40;
        EL[i][j] = x > M.xc(z) + 130 ? addNode(x, z) : null;
      }
    }
    const AVE_COLS = [2, 5, 9];
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI - 1; i++)
      link(EL[i][j], EL[i + 1][j], j % 6 === 0 ? 'avenue' : (R() < .18 ? 'alley' : 'street'));
    for (let i = 0; i < NI; i++) for (let j = 0; j < NJ - 1; j++)
      link(EL[i][j], EL[i][j + 1], AVE_COLS.includes(i) ? 'avenue' : (R() < .18 ? 'alley' : 'street'));
    for (let i = 0; i < NI - 1; i++) for (let j = 0; j < NJ - 1; j++)
      if (EL[i][j] && EL[i + 1][j] && EL[i][j + 1] && EL[i + 1][j + 1] && R() < .1) link(EL[i][j], EL[i + 1][j + 1], 'street');
    for (let j = 0; j < NJ; j++) {                                                  // شوارع جانبية تربط الشبكة بالكورنيش
      let i0 = 0; while (i0 < NI && !EL[i0][j]) i0++;
      if (i0 < NI) link(EL[i0][j], eC[j * 5], j % 3 === 0 ? 'avenue' : 'street');
    }

    // ---- شبكة الغرب (الدقي، المهندسين، الجيزة) ----
    const NW = 7, WL = [];
    for (let i = 0; i < NW; i++) {
      WL[i] = [];
      for (let j = 5; j <= 23; j++) {
        const z = j * 200 + (R() - .5) * 40;
        WL[i][j] = addNode(M.xw(z) - 170 - i * 215 + 38 * Math.sin(z * .011 + i * 2.1) + (R() - .5) * 40, z);
      }
    }
    for (let j = 5; j <= 23; j++) for (let i = 0; i < NW - 1; i++)
      link(WL[i][j], WL[i + 1][j], j % 6 === 0 ? 'avenue' : (R() < .18 ? 'alley' : 'street'));
    for (let i = 0; i < NW; i++) for (let j = 5; j < 23; j++)
      link(WL[i][j], WL[i][j + 1], (i === 2 || i === 5) ? 'avenue' : (R() < .18 ? 'alley' : 'street'));
    for (let i = 0; i < NW - 1; i++) for (let j = 5; j < 23; j++) if (R() < .1) link(WL[i][j], WL[i + 1][j + 1], 'street');
    for (let j = 5; j <= 23; j++) link(WL[0][j], wC[j * 5], j % 3 === 0 ? 'avenue' : 'street');

    // ---- جزيرة الزمالك ----
    const isl = {};
    for (let z = 1040; z <= 2240; z += 40) isl[z] = addNode(M.xc(z) - 205, z);
    for (let z = 1040; z < 2240; z += 40) addEdge(isl[z], isl[z + 40], 'avenue');
    [1240, 1640, 2040].forEach(z => {
      const n = isl[z], l = addNode(n.x - 70, z), r = addNode(n.x + 70, z);
      addEdge(n, l, 'alley'); addEdge(n, r, 'alley');
    });

    // ---- الكباري ----
    const bridge = (a, b) => { if (addEdge(a, b, 'bridge')) a.bridge = b.bridge = true; };
    bridge(eC[35], isl[1400]); bridge(isl[1400], wC[35]);
    bridge(eC[48], isl[1920]); bridge(isl[1920], wC[48]);
    [18, 70, 98].forEach(k => bridge(eC[k], wC[k]));

    // ---- تجهيز العقد والإشارات والفهرس المكاني ----
    M.nodes.forEach(n => {
      n.deg = n.edges.length;
      n.maxhw = n.edges.reduce((m, e) => Math.max(m, e.hw), 0);
      n.trim = n.deg >= 3 ? n.maxhw + .5 : 0;       // أول الرصيف بعد التقاطع
      n.stopD = n.maxhw + 7;                          // مكان وقوف العربيات قبل الإشارة
      n.zebD = n.maxhw + 3.2;                         // مكان عبور المشاة
    });
    buildSignals();
    M.edges.forEach(register);
    buildDistricts();
    M.landmarks = D.landmarks.map(l => Object.assign({ n: l[0] }, M.snap(l[1], l[2])));
  };

  // ---- الإشارات المرورية: تقاطع فيه شارع رئيسي واحد على الأقل ----
  const CYCLE = 34;
  function buildSignals() {
    let idx = 0;
    M.nodes.forEach(n => {
      if (n.deg < 3 || n.maxhw < 9) return;
      const arms = n.edges.map(e => {
        const out = e.a === n ? 1 : -1;
        return { e, node: n, ux: e.dx * out, uz: e.dz * out };
      });
      const main = arms.reduce((b, a) => a.e.hw > b.e.hw ? a : b, arms[0]);
      arms.forEach(a => { a.phase = Math.abs(a.ux * main.ux + a.uz * main.uz) > .7 ? 0 : 1; a.idx = idx++; });
      const s = { node: n, off: R() * CYCLE, arms };
      n.sig = s; M.signals.push(s);
    });
    M.armCount = idx;
  }
  /** حالة الإشارة: 'g' أخضر، 'y' أصفر، 'r' أحمر */
  M.lightState = function (sig, arm, t) {
    const tt = (t + sig.off) % CYCLE;
    if (arm.phase === 0) return tt < 14 ? 'g' : tt < 16 ? 'y' : 'r';
    return tt < 17 ? 'r' : tt < 27 ? 'g' : tt < 29 ? 'y' : 'r';
  };
  /** الإشارة الخاصة بالطريق e عند النهاية n */
  M.armOf = function (n, e) { return n.sig ? n.sig.arms.find(a => a.e === e) : null; };

  // ---- الفهرس المكاني (شبكة خلايا) ----
  function register(e) {
    const step = 20, n = Math.ceil(e.len / step), rad = e.hw + e.sw + 34, C = M.CELL;
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = e.x1 + (e.x2 - e.x1) * t, z = e.z1 + (e.z2 - e.z1) * t;
      for (let i = Math.floor((x - rad) / C); i <= Math.floor((x + rad) / C); i++)
        for (let j = Math.floor((z - rad) / C); j <= Math.floor((z + rad) / C); j++) {
          const key = i + ',' + j; let l = grid.get(key);
          if (!l) { l = []; grid.set(key, l); }
          if (l[l.length - 1] !== e && !l.includes(e)) l.push(e);
        }
    }
  }
  /** المنطقة اللي تقدر العربية تمشي فيها: أسفلت + رصيف */
  M.zone = function (x, z) {
    const l = grid.get(Math.floor(x / M.CELL) + ',' + Math.floor(z / M.CELL));
    let best = null, br = 1e9, road = false;
    if (l) for (const e of l) {
      const r = U.seg(x, z, e.x1, e.z1, e.x2, e.z2), rim = r.d - (e.hw + e.sw);
      if (r.d <= e.hw) road = true;
      if (rim < br) { br = rim; best = { e, t: r.t, d: r.d, side: r.side, x: r.x, z: r.z }; }
    }
    return { ok: br <= 0, rim: br, road, e: best && best.e, t: best && best.t, side: best && best.side, px: best && best.x, pz: best && best.z };
  };
  /** المسافة لأقرب رصيف (للتأكد إن المباني مش على الشارع) */
  M.clear = function (x, z, skip) {
    const l = grid.get(Math.floor(x / M.CELL) + ',' + Math.floor(z / M.CELL));
    let m = 99; if (l) for (const e of l) { if (e === skip) continue; const d = U.seg(x, z, e.x1, e.z1, e.x2, e.z2).d - (e.hw + e.sw); if (d < m) m = d; }
    return m;
  };
  M.edgePos = (e, s, lat) => ({ x: e.x1 + e.dx * s + e.rx * (lat || 0), z: e.z1 + e.dz * s + e.rz * (lat || 0) });
  /** نقطة على رصيف أقرب شارع */
  M.snap = function (x, z) {
    let best = null, bd = 1e9;
    for (const e of M.edges) { const r = U.seg(x, z, e.x1, e.z1, e.x2, e.z2); if (r.d < bd) { bd = r.d; best = { e, r }; } }
    const e = best.e, r = best.r, lat = r.side * (e.hw + e.sw * .5);
    return { x: r.x + e.rx * lat, z: r.z + e.rz * lat, e, s: r.t * e.len, side: r.side };
  };
  /** نقطة على الأسفلت نفسه (مش على الرصيف) — الاستلام والتوصيل لازم يبقوا في مكان العربية تقدر توصله */
  M.onRoad = function (x, z, inset) {
    const zn = M.zone(x, z);
    if (!zn || zn.road || !zn.e) return { x: x, z: z };
    const e = zn.e;
    const lat = (zn.side || 1) * Math.max(.5, e.hw - (inset || 1.5));
    const s = U.clamp((zn.t || 0) * e.len, 3, Math.max(3, e.len - 3));
    const p = M.edgePos(e, s, lat);
    return { x: p.x, z: p.z };
  };
  /** أقرب وأبعد مسافة من نقطة لشارع */
  function edgeRange(e, x, z) {
    const r = U.seg(x, z, e.x1, e.z1, e.x2, e.z2);
    return { dmin: r.d, dmax: Math.max(Math.hypot(e.x1 - x, e.z1 - z), Math.hypot(e.x2 - x, e.z2 - z)) };
  }
  /** كل الشوارع اللي بتعدّي جوه الحلقة [rmin, rmax] — بحث مباشر على كل الشوارع، مفيش تخمين */
  M.edgesNear = function (x, z, rmin, rmax, ok) {
    const out = [];
    for (const e of M.edges) {
      if (ok && !ok(e)) continue;
      const g = edgeRange(e, x, z);
      if (g.dmax < rmin || g.dmin > rmax) continue;
      out.push(e);
    }
    return out;
  };
  M.randomEdgeNear = function (x, z, rmin, rmax, ok) {
    const list = M.edgesNear(x, z, rmin, rmax, ok);
    if (!list.length) { console.warn('[map] مفيش شارع في المدى', rmin, rmax); return null; }
    return list[Math.floor(Math.random() * list.length)];
  };
  /** نقطة على رصيف مسافتها مضمونة جوه [rmin, rmax]: بنفحص كل الشوارع وبناخد نقطة محققة */
  M.randomSpotNear = function (x, z, rmin, rmax, ok) {
    const hits = [];
    for (const e of M.edges) {
      if (ok && !ok(e)) continue;
      const g = edgeRange(e, x, z);
      if (g.dmax < rmin || g.dmin > rmax) continue;
      const N = Math.max(6, Math.min(28, Math.round(e.len / 6)));
      for (let i = 0; i <= N; i++) {
        const s = e.len * i / N, px = e.x1 + e.dx * s, pz = e.z1 + e.dz * s;
        for (const side of [1, -1]) {                     // المسافة بتتحسب على نقطة الرصيف نفسها
          const lat = side * (e.hw + e.sw * .5), qx = px + e.rx * lat, qz = pz + e.rz * lat, d = Math.hypot(qx - x, qz - z);
          if (d >= rmin && d <= rmax) hits.push({ e, s, side, d, x: qx, z: qz });
        }
      }
    }
    if (!hits.length) { console.warn('[map] مفيش نقطة في المدى', rmin, rmax); return null; }
    return hits[Math.floor(Math.random() * hits.length)];
  };
  M.nearestNode = function (x, z) {
    let b = null, bd = 1e12;
    for (const n of M.nodes) { const d = (n.x - x) ** 2 + (n.z - z) ** 2; if (d < bd) { bd = d; b = n; } }
    return b;
  };
  /** أقصر طريق بين عقدتين (Dijkstra) — بيتستخدم في السباق */
  M.path = function (a, b) {
    const dist = new Float64Array(M.nodes.length).fill(1e12), prev = new Int32Array(M.nodes.length).fill(-1), done = new Uint8Array(M.nodes.length);
    dist[a.id] = 0;
    for (let it = 0; it < M.nodes.length; it++) {
      let u = -1, ud = 1e12;
      for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < ud) { ud = dist[i]; u = i; }
      if (u < 0 || u === b.id) break; done[u] = 1;
      for (const e of M.nodes[u].edges) {
        const v = e.a.id === u ? e.b.id : e.a.id, nd = ud + e.len / (e.speed || 10);
        if (nd < dist[v]) { dist[v] = nd; prev[v] = u; }
      }
    }
    const out = []; for (let c = b.id; c >= 0; c = prev[c]) { out.unshift(M.nodes[c]); if (c === a.id) break; }
    return out[0] === a ? out : [];
  };

  // ---- المناطق ----
  function buildDistricts() {
    D.eastDistricts.forEach(d => M.districts.push({ n: d[0], x: d[1], z: d[2], r: d[3] }));
    D.westDistricts.forEach(d => M.districts.push({ n: d[0], x: M.xw(d[1]) - 480, z: d[1], r: d[2] }));
    M.districts.push({ n: 'الزمالك', x: M.island.x, z: M.island.z, r: 420 });
  }
  M.districtAt = function (x, z) {
    let bi = 0, bv = 1e12;
    for (let i = 0; i < M.districts.length; i++) {
      const d = M.districts[i], v = Math.hypot(x - d.x, z - d.z) / d.r;
      if (v < bv) { bv = v; bi = i; }
    }
    return bi;
  };
  /** هل المكان ده أرض (مش نيل)؟ */
  M.isLand = function (x, z) {
    const i = M.island;
    if (((x - i.x) / i.rx) ** 2 + ((z - i.z) / i.rz) ** 2 < 1) return true;
    return x > M.xc(z) - 17.5 || x < M.xw(z) + 17.5 ? (x > M.xc(z) - 17.5 ? x < 3500 : x > -3500) : false;
  };
})(window.CT);
