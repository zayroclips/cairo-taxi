/* منطق اللعبة: الأوضاع الثلاثة (لعب حر / مهمات / سباق)، رحلات التاكسي، البوليس، التقدم
   Game logic: 3 modes, taxi jobs, police, missions, race, progression. */
(function (CT) {
  'use strict';
  const T = THREE, M = CT.map, U = CT.U, W = CT.world, D = CT.DATA, CFG = CT.CFG, A = CT.audio, SV = CT.save;
  const G = CT.game = {
    mode: null, running: false, paused: false, t: 0,
    keys: { l: 0, r: 0, g: 0, b: 0, h: 0, t: 0, hn: 0 },
    car: { x: 0, z: 0, h: Math.PI, m: Math.PI, v: 0, y: 0, y2: 0, gy: .06, vy: 0, air: false, t: 0 },
    fuel: 100, dmg: 0, turbo: 100, combo: 0, comboT: 0, sty: 0, roll: 0, bump: 0, dust: 0, dustNext: 90,
    job: null, jobState: 'idle', spot: null, dest: null, tLeft: 0, km: 0, stopMin: 0, hits: 0, hitSev: 0, viol: 0, pidx: 0,
    race: null, pur: null, run: { trips: 0, earned: 0, gSum: 0, gN: 0, viols: 0, tips: 0, top: 0 },
    stats: { drift: 0, airMax: 0, tips: 0, combo: 0, esc: 0, topKmh: 0, grades: 0 }, hooks: {}
  };
  G.pax = []; G.paxAnim = []; G.paxRide = null; G.nearPax = null;
  const P = () => SV.profile, S = () => SV.settings, pk = U.pick;
  const say = (t, who) => G.hooks.say && G.hooks.say(t, who), msg = (t, ms) => G.hooks.msg && G.hooks.msg(t, ms);
  const note = (type, t, ms) => (CT.ui.notify ? CT.ui.notify(type, t, ms) : msg(t, ms));
  const hint = (k, t) => (CT.ui.hint ? CT.ui.hint(k, t) : 0);
  /** اهتزاز خفيف مرة واحدة: الخبطة، تغيير الغيار، المخالفة */
  const vib = () => { try { if (navigator.vibrate) navigator.vibrate(15); } catch (e) {} };
  let pm, smk = [], beaconY, beaconG, pol = [], DMGC, markers = null;

  // ================== التهيئة ==================
  G.init = function () {
    const sc = W.scene;
    pm = G.pm = CT.mkCar('#ffc800', '#222', true); sc.add(pm.g); pm.g.rotation.order = 'YXZ';
    G.hl = new T.SpotLight('#fff2c0', 1.4, 45, .55, .5); G.hl.position.set(0, 1, -2); G.hl.target.position.set(0, 0, -22); pm.g.add(G.hl, G.hl.target);
    // بقعة ضوء دافية على الأسفلت قدام العربية (بتخلي الكشاف يبان)
    G.hlPool = new T.Mesh(new T.CircleGeometry(1, 18), new T.MeshBasicMaterial({ color: '#ffe6b0', transparent: true, opacity: .10, blending: T.AdditiveBlending, depthWrite: false }));
    G.hlPool.rotation.x = -Math.PI / 2; G.hlPool.position.set(0, .09, -13); G.hlPool.scale.set(4.2, 8.5, 1); G.hlPool.visible = false; pm.g.add(G.hlPool);
    DMGC = new T.Color('#3a3a3a');
    for (let i = 0; i < 14; i++) { const m = new T.Mesh(new T.SphereGeometry(.5, 6, 5), new T.MeshBasicMaterial({ color: '#bbb', transparent: true, opacity: 0, depthWrite: false })); m.visible = false; sc.add(m); smk.push({ m, t: i / 14 }); }
    const beacon = col => { const g = new T.Group(), m = new T.Mesh(new T.CylinderGeometry(1.0, 1.0, 12, 12, 1, true), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .26, side: T.DoubleSide, fog: true, depthWrite: false })); m.position.y = 6; const d = new T.Mesh(new T.CircleGeometry(4.2, 24), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .55 })); d.rotation.x = -Math.PI / 2; d.position.y = .25; g.add(d); g.visible = false; sc.add(g); return g; };
    beaconY = beacon('#ffc800'); beaconG = beacon('#2ecc40');
    for (let i = 0; i < 3; i++) { const m = CT.mkCar('#f4f4f4', '#1d3d8f', false, true); m.g.visible = false; sc.add(m.g); pol.push({ m, x: 0, z: 0, h: 0, v: 0, on: 0 }); }
    // مهمات القصة
    G.MS = [
      { t: 'وصّل ٣ ركاب', ch: 0, ck: () => G.run.trips >= 3 || P().stats.trips >= 3, pr: () => [Math.min(3, P().stats.trips), 3], r: 100, st: 'وردية أولى… الكورنيش بيعرفك دلوقتي' },
      { t: 'دريفت ٣ ثواني', ch: 0, ck: () => G.stats.drift >= 3, pr: () => [Math.floor(G.stats.drift), 3], r: 80, st: 'الدريفت هو اللي بيعرّف الناس بيك' },
      { t: 'زور المعادي', ch: 0, ck: () => G.travel > 300 && P().visited['المعادي'], pr: () => [G.travel > 300 && P().visited['المعادي'] ? 1 : 0, 1], r: 120, st: 'المعادي أهدى، بس البوليس صاحي' },
      { t: 'طيران ٢ ثانية', ch: 1, ck: () => G.stats.airMax >= 2, pr: () => [+G.stats.airMax.toFixed(1), 2], r: 150, st: 'أول طيران… الكوبري بقى منصتك' },
      { t: 'بقشيش ١٥٠ ج.م', ch: 1, ck: () => G.stats.tips >= 150, pr: () => [Math.floor(G.stats.tips), 150], r: 200, st: 'البقشيش بيبني اسم، مش بس فلوس' },
      { t: 'زور الزمالك', ch: 1, ck: () => G.travel > 300 && P().visited['الزمالك'], pr: () => [G.travel > 300 && P().visited['الزمالك'] ? 1 : 0, 1], r: 150, st: 'الزمالك بتفتح لك الجزيرة' },
      { t: 'وصّل راكب لسيتي ستارز', ch: 1, dl: 'سيتي ستارز', ck: () => G.delivered['سيتي ستارز'], pr: () => [G.delivered['سيتي ستارز'] ? 1 : 0, 1], r: 250, st: 'مدينة نصر مش بعيدة لما تعرف الطريق' },
      { t: 'كومبو ×٥', ch: 2, ck: () => G.stats.combo >= 5, pr: () => [G.stats.combo, 5], r: 300, st: 'كومبو ×٥… الناس بتصوّرك' },
      { t: 'وصّل راكب لقصر البارون', ch: 2, dl: 'قصر البارون', ck: () => G.delivered['قصر البارون'], pr: () => [G.delivered['قصر البارون'] ? 1 : 0, 1], r: 250, st: 'مصر الجديدة بتحب الطرب والسواقة النضيفة' },
      { t: 'اهرب من البوليس', ch: 2, ck: () => G.stats.esc >= 1, pr: () => [G.stats.esc, 1], r: 300, st: 'هربت من البوليس! بقيت أسطورة' },
      { t: 'سرعة ٢٠٠ كم/س', ch: 2, ck: () => G.stats.topKmh >= 200, pr: () => [Math.floor(G.stats.topKmh), 200], r: 400, st: '٢٠٠ كم/س على الكورنيش… أسطورة القاهرة' }
    ];
    G.CH = ['الوردية الأولى', 'ابن الكورنيش', 'أسطورة القاهرة'];
    G.delivered = {};
    G.DQ = [['وصّل ٥ ركاب', 'trips', 5, 150], ['دريفت ٢٠ ثانية', 'drift', 20, 200], ['اكسب ٥٠٠ ج.م', 'earn', 500, 250], ['٣ طيرانات', 'air', 3, 180], ['٣ رحلات بتقدير A أو B', 'ab', 3, 220], ['سرعة ١٨٠ كم/س', 'spd', 180, 160]];
    G.dc = { trips: 0, drift: 0, earn: 0, air: 0, ab: 0, spd: 0 };
    markers = { stations: W.stations, shop: W.shop };
  };
  G.spec = function () {
    const c = D.cars[P().cur], u = P().upg;
    const limK = G.dmg >= .85 ? .65 : (G.dmg >= .6 ? .85 : 1);
    const accK = G.dmg >= .85 ? .60 : (G.dmg >= .6 ? .82 : 1);
    return {
      lim: c.lim * (1 + .03 * u[0]) * limK,
      a0: c.a0 * (1 + .07 * u[0]) * accK,
      steerMax: c.steerMax,
      grip: c.grip + .03 * u[2],
      drift: c.drift,
      brake: c.brake + .6 * u[2],
      mass: c.mass, rollFactor: c.rollFactor, t100: c.t100,
      gb: u[1]
    };
  };
  G.applyCarLook = function () {
    const c = D.cars[P().cur]; pm.base.set(c.col); pm.bm.color.set(c.col); pm.c.material.color.set(c.roof);
  };
  G.activeMission = () => G.MS.findIndex((m, i) => !P().msn[i]);

  // ================== بدء الأوضاع ==================
  G.start = function (mode, opt) {
    // الخريطة ما اتبنتش (مفيش WebGL أو التحميل وقع): رسالة بدل TypeError وشاشة فاضية (ت6 R13)
    if (!M || !M.eC || !M.eC[44]) {
      G.running = false;
      if (G.hooks && G.hooks.msg) G.hooks.msg('اللعبة ما اتحمّلتش. حدّث الصفحة أو جرّب متصفح تاني', 6000);
      return false;
    }
    G.mode = mode; G.running = true; G.paused = false; G.t = 0; G.opt = opt || {};
    const n = M.eC[44], c = G.car, sp = n.edges.find(e => e.a === n && e.kind === 'corniche') || n.edges[0];
    // نبدأ على نص الطريق في اتجاه الكورنيش نفسه: قبل كده كنا بنبدأ لازقين في الرصيف
    // وفيه حاجة قدامنا على طول، فالعربية كانت بتخبط وتاخد ضرر أول ما تتحرك
    const sp0 = M.edgePos(sp, sp.len * .5, 0);
    c.x = sp0.x; c.z = sp0.z; c.h = c.m = Math.atan2(sp.dx, -sp.dz);
    c.v = 0; c.y = c.y2 = 0; c.gy = .06; c.vy = 0; c.air = false; c.t = 0;
    G.fuel = 100; G.dmg = 0; G.turbo = 100; G.combo = G.comboT = 0; G.jobState = 'idle'; G.pur = null; G.endPur();
    G.run = { trips: 0, earned: 0, gSum: 0, gN: 0, viols: 0, tips: 0, top: 0 };
    G.race = null; G.travel = 0; beaconY.visible = beaconG.visible = false;
    W.cps.forEach(c2 => { c2.done = c2.fined = false; c2.t = 0; c2.cones.forEach(q => q.visible = true); });
    G.applyCarLook();
    if (mode === 'race') G.startRace(opt);
    else if (mode === 'missions') { G.spot = null; G.dest = null; G.jobState = 'idle'; beaconY.visible = beaconG.visible = false; if (CT.SYS && CT.SYS.beginStory) CT.SYS.beginStory(); }
    else { G.newJob(); }
  };
  G.quit = function () { G.running = false; G.race = null; G.shift = null; G.endPur(); beaconY.visible = beaconG.visible = false; CT.save.commit(); };
  /** الوردية: ٥ ركاب · ٨ دقايق، +٣٠ ثانية لكل مشوار ناجح و-٢٠ للفاشل */
  G.startShift = function () {
    G.mode = 'shift';
    G.shift = { n: 5, left: 5, t: 480, good: 0, bonus: 0 };
    G.hooks.msg && G.hooks.msg('وردية: 5 ركاب · 8 دقايق', 2600);
  };
  G.endShift = function () {
    const sh = G.shift; if (!sh) return;
    if (sh.good >= sh.n) { sh.bonus = 300; P().money += sh.bonus; A.sfx('coin'); }
    G.shift = null; G.quit();
    if (G.hooks.shiftDone) G.hooks.shiftDone(sh); else if (CT.ui) CT.ui.show('summary');
  };

  // ================== رحلات التاكسي ==================
  G.newJob = function (forceDest) {
    G.jobState = 'idle'; G.dest = null; G.forced = forceDest || null;
    G.clearPax();
    if (G.mode === 'free') { G.spot = null; G.spawnPax(3); beaconY.visible = false; beaconG.visible = false; return; }
    const c = G.car;
    let p = M.randomSpotNear(c.x, c.z, 60, 100, q => q.kind !== 'alley' && q.kind !== 'bridge');
    if (!p) {                                     // احتياطي: أقرب شارع في مدى أوسع، ومن غير ما نرجع للأول
      const e2 = M.randomEdgeNear(c.x, c.z, 30, 260, q => q.kind !== 'alley') || M.edges[0];
      p = M.edgePos(e2, U.clamp(e2.len * .5, 5, e2.len), e2.hw + e2.sw * .5);
    }
    const q0 = M.onRoad ? M.onRoad(p.x, p.z) : p;   // نقطة الاستلام على الأسفلت
    G.spot = { x: q0.x, z: q0.z }; beaconY.position.set(q0.x, 0, q0.z); beaconY.visible = true; beaconG.visible = false;
  };

  // ================== زباين اللعب الحر (تختار مين يركب) ==================
  G.clearPax = function () {
    G.pax.forEach(q => { if (q.o && q.o.g && q.o.g.parent) q.o.g.parent.remove(q.o.g); });
    G.pax.length = 0; G.paxAnim.length = 0; G.nearPax = null;
  };
  G.spawnPax = function (n) {
    const c = G.car;
    for (let i = 0; i < n; i++) {
      let p = M.randomSpotNear(c.x, c.z, 45, 150, q => q.kind !== 'alley' && q.kind !== 'bridge');
      if (!p) { const e2 = M.randomEdgeNear(c.x, c.z, 20, 300, q => q.kind !== 'alley') || M.edges[0]; p = M.edgePos(e2, e2.len * .5, e2.hw + e2.sw * .5); }
      // وجهة مختلفة لكل زبون، ومسافة منطقية (٣٥٠–١٥٠٠ م) وإلا أقرب وجهة
      const used = G.pax.map(q => q.dest && q.dest.n);
      const cand = M.landmarks.filter(l => !used.includes(l.n))
        .map(l => ({ l, dd: Math.hypot(l.x - p.x, l.z - p.z) }))
        .sort((a, b) => Math.abs(a.dd - 900) - Math.abs(b.dd - 900));
      const pickD = cand.find(q => q.dd >= 350 && q.dd <= 1500) || cand[0];
      const d = pickD.l, dd = pickD.dd;
      const o = CT.mkPax();
      o.g.position.set(p.x, .18, p.z); o.g.rotation.y = Math.random() * CT.TAU;
      // ماركر على الأسفلت + دبوس عايم فوق الزبون
      const ring = new T.Mesh(new T.RingGeometry(2.1, 3.1, 22), new T.MeshBasicMaterial({ color: '#ffc800', transparent: true, opacity: .8, side: T.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = -.05; ring.renderOrder = 4;
      const pin = new T.Mesh(new T.ConeGeometry(.42, .85, 8), new T.MeshBasicMaterial({ color: '#ffc800' }));
      pin.rotation.x = Math.PI; pin.position.y = 2.55;
      o.g.add(ring, pin); o.ring = ring; o.pin = pin;
      W.scene.add(o.g);
      G.pax.push({ o, dest: { x: d.x, z: d.z, n: d.n, dist: Math.hypot(d.x - p.x, d.z - p.z) }, pidx: Math.floor(Math.random() * D.pers.length), got: false });
      G.pax[i].fare = Math.round(CFG.fare.base + CFG.fare.perKm * G.pax[i].dest.dist / 1000);
    }
  };
  G.walkPax = function (p, tx, tz, dur, cb) {
    G.paxAnim.push({ o: p.o, fx: p.o.g.position.x, fz: p.o.g.position.z, tx, tz, t: 0, dur, cb });
  };
  let pinT = 0;
  function stepPax(dt) {
    pinT += dt;
    G.pax.forEach(q => { if (q.pin) { q.pin.position.y = 2.55 + Math.sin(pinT * 3 + q.pidx) * .12; q.pin.rotation.y += dt * 1.6; } });
    for (let i = G.paxAnim.length - 1; i >= 0; i--) {
      const a = G.paxAnim[i]; a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      a.o.g.position.set(a.fx + (a.tx - a.fx) * k, .18, a.fz + (a.tz - a.fz) * k);
      if (Math.hypot(a.tx - a.fx, a.tz - a.fz) > .3) a.o.g.rotation.y = -Math.atan2(a.tx - a.fx, -(a.tz - a.fz));
      const sw = Math.sin(a.t * 11) * .55; a.o.l1.rotation.x = sw; a.o.l2.rotation.x = -sw;
      if (k >= 1) { a.o.l1.rotation.x = a.o.l2.rotation.x = 0; if (a.cb) a.cb(); G.paxAnim.splice(i, 1); }
    }
  }
  /** الراكب بيمشي للعربية ويركب */
  G.choosePax = function (p) {
    const c = G.car, rx = Math.cos(c.h), rz = Math.sin(c.h);
    G.pax.forEach(q => { if (q !== p) { q.got = true; q.o.g.visible = false; } });
    p.got = true; G.paxRide = p;
    G.walkPax(p, c.x - rx * 1.5, c.z - rz * 1.5, .95, () => { p.o.g.visible = false; A.sfx('door'); });
    const d = p.dest, qd0 = M.onRoad ? M.onRoad(d.x, d.z) : d;
    const qd = Math.hypot(qd0.x - G.spot.x, qd0.z - G.spot.z) || d.dist;
    G.dest = { x: qd0.x, z: qd0.z, n: d.n, dist: qd, arc: qd * 1.35 };
    G.jobState = 'ride'; G.tLeft = G.dest.plan = qd / 12 + 25; G.saidMid = G.saidFast = G.saidNear = 0;
    G.km = 0; G.stopMin = 0; G.hits = 0; G.hitSev = 0; G.viol = 0; G.sty = 0; G.lastTick = 0;
    G.pidx = p.pidx; G.ptype = D.pers[G.pidx];
    beaconY.visible = false; beaconG.visible = true; beaconG.position.set(G.dest.x, 0, G.dest.z);
    say(pk(G.ptype.g) + ' — وصّلني ' + d.n, G.ptype.nm);
  };

  G.pickup = function () {
    const c = G.car; let d;
    if (G.forced) d = M.landmarks.find(l => l.n === G.forced);
    if (!d) {
      // الوردية (٨ دقايق، ٥ ركاب): مشاوير أقصر، ٤٥٠–٦٥٠ م خط مستقيم ≈ ٦٠٠–٨٨٠ م على الطريق (ت6 R12).
      // باقي الأوضاع زي ما هي. لو مفيش معلم في المدى ناخد أقرب واحد لـ٥٥٠ م.
      const lo = G.mode === 'shift' ? 450 : 400, hi = G.mode === 'shift' ? 650 : 1600;
      let k = 0, dd = 0;
      do { d = pk(M.landmarks); dd = Math.hypot(d.x - G.spot.x, d.z - G.spot.z); } while ((dd < lo || dd > hi) && k++ < 40);
      if (G.mode === 'shift' && (dd < lo || dd > hi)) {
        d = M.landmarks.slice().sort((a, b) => Math.abs(Math.hypot(a.x - G.spot.x, a.z - G.spot.z) - 550) - Math.abs(Math.hypot(b.x - G.spot.x, b.z - G.spot.z) - 550))[0];
      }
    }
    const q1 = M.onRoad ? M.onRoad(d.x, d.z) : d;   // نقطة التوصيل على الأسفلت
    const dist = Math.hypot(q1.x - G.spot.x, q1.z - G.spot.z);
    G.dest = { x: q1.x, z: q1.z, n: d.n, dist, arc: dist * 1.35 };
    G.jobState = 'ride'; G.tLeft = G.dest.plan = dist / 12 + 25; G.saidMid = G.saidFast = G.saidNear = 0; G.km = 0; G.stopMin = 0; G.hits = 0; G.hitSev = 0; G.viol = 0; G.sty = 0; G.lastTick = 0;
    G.pidx = Math.floor(Math.random() * 5); G.ptype = D.pers[G.pidx];
    beaconY.visible = false; beaconG.visible = true; beaconG.position.set(G.dest.x, 0, G.dest.z);
    say(pk(G.ptype.g) + ' — وصّلني ' + d.n, G.ptype.nm); A.sfx('door');
  };
  G.meter = () => Math.max(CFG.fare.min, Math.round(CFG.fare.base + CFG.fare.perKm * G.km / 1000 + CFG.fare.perMinWait * G.stopMin));
  G.dropoff = function () {
    CT.cam.play('end', 1.2);
    // الراكب بينزل ويمشي بعيد
    if (G.paxRide) {
      const c0 = G.car, ex = G.paxRide, rx = Math.cos(c0.h), rz = Math.sin(c0.h);
      G.paxRide = null; G.pax = G.pax.filter(q => q !== ex);
      ex.o.g.visible = true; ex.o.g.position.set(c0.x + rx * 1.6, .18, c0.z + rz * 1.6);
      G.walkPax(ex, c0.x + rx * 7.5, c0.z + rz * 7.5, 1.8, () => { if (ex.o.g.parent) ex.o.g.parent.remove(ex.o.g); });
      A.sfx('door');
    }
    const fare = G.meter(), act = Math.max(1, G.dest.plan - G.tLeft), tr = Math.min(1, G.dest.plan / act), cl = 1 - Math.min(1, G.hits * .35 + G.hitSev * .65);
    const like = [0, 1, -1, 0, 0][G.pidx];
    const s2 = .4 * tr + .3 * cl + .2 * (1 - Math.min(1, G.viol * .5)) + .1 * U.clamp(.5 + .5 * G.sty * like, 0, 1);
    const gr = s2 >= .85 ? 'A' : s2 >= .7 ? 'B' : s2 >= .55 ? 'C' : s2 >= .4 ? 'D' : 'F';
    const tip = Math.round(fare * { A: .25, B: .15, C: .05, D: 0, F: 0 }[gr] * G.ptype.tip);
    const pd = { A: .1, B: .2, C: .35, D: .5, F: .6 }[gr] * (G.pidx === 3 ? 1.3 : G.pidx === 2 ? .7 : 1);
    if (gr !== 'A' && Math.random() < pd) G.hooks.dispute && G.hooks.dispute(fare, tip, gr, s2); else G.finish(fare, tip, gr, s2);
  };
  G.finish = function (fare, tip, gr, s2) {
    const p = P(), dn = G.dest && G.dest.n;
    p.money += fare + tip; G.run.earned += fare + tip; G.run.tips += tip; G.run.trips++; G.run.gSum += ({ A: 4, B: 3, C: 2, D: 1, F: 0 })[gr]; G.run.gN++;
    p.stats.trips++; p.stats.earned += fare + tip; G.stats.tips += tip; if (gr === 'A') G.stats.grades++;
    G.dc.trips++; G.dc.earn += fare + tip; if (gr === 'A' || gr === 'B') G.dc.ab++;
    if (dn) G.delivered[dn] = true;
    G.addXp(fare / 2 + tip); A.sfx('stamp');
    say(pk(s2 >= .85 ? G.ptype.ex : s2 >= .7 ? G.ptype.ok : G.ptype.bad), G.ptype.nm);
    const res = { gr, fare, tip, total: fare + tip, km: Math.round(G.km), sec: Math.max(1, Math.round(G.dest ? Math.max(0, G.dest.plan - G.tLeft) : 0)), viol: G.viol, hits: G.hits, dn };
    G.newJob(); G.checkMissions();
    if (G.shift) {
      const ok = gr !== 'F';
      G.shift.left--; G.shift.t += ok ? 30 : -20; if (ok) G.shift.good++;
      if (G.shift.left <= 0 || G.shift.t <= 0) { G.shift.left = Math.max(0, G.shift.left); setTimeout(() => G.endShift(), 900); }
    }
    if (G.hooks.tripDone) G.hooks.tripDone(res); else msg('تقدير ' + gr + ' · ' + fare + ' ج.م + بقشيش ' + tip, 4000);
  };
  G.addXp = function (n) {
    const p = P(); p.xp += n;
    while (p.xp >= 80 + p.lvl * 40) { p.xp -= 80 + p.lvl * 40; p.lvl++; p.money += p.lvl * 50; A.sfx('coin'); note('success', 'مستوى جديد ' + p.lvl + ' · +' + p.lvl * 50 + ' ج.م', 4000); }
  };
  G.trick = function (sec, base, rate, txt) {
    const m = G.comboT > 0 ? Math.min(8, G.combo + 1) : 1, pay = Math.round((base + sec * rate) * m);
    G.combo = m; G.comboT = 3.5; G.stats.combo = Math.max(G.stats.combo, m); P().best.combo = Math.max(P().best.combo, m);
    P().money += pay; G.run.earned += pay; G.dc.earn += pay; G.addXp(pay / 4); G.sty = Math.min(1, G.sty + .25);
    A.sfx('coin'); note('success', txt + ' ×' + m + ' · +' + pay + ' ج.م', 2500);
  };

  // ================== المهمات والتحديات اليومية ==================
  G.missionStart = function () { if (CT.SYS && CT.SYS.beginStory) CT.SYS.beginStory(); };
  G.checkMissions = function () {
    if (CT.SYS) return;            // نظام المهمات الجديد هو المسؤول
    const p = P();
    G.MS.forEach((m, i) => {
      if (!p.msn[i] && m.ck()) {
        p.msn[i] = 1; p.money += m.r; G.run.earned += m.r; G.addXp(m.r / 3); A.sfx('coin'); note('success', 'مهمة خلصت: ' + m.t + ' · +' + m.r + ' ج.م', 4000); say(m.st, '');
        if (G.mode === 'missions') { const n = G.activeMission(); if (n >= 0 && G.MS[n].dl && G.jobState === 'idle') G.newJob(G.MS[n].dl); }
      }
    });
    const k = new Date().toISOString().slice(0, 10);
    if (!p.daily || p.daily.k !== k) { p.daily = { k, done: [] }; Object.keys(G.dc).forEach(x => G.dc[x] = 0); }
    G.dc.spd = Math.max(G.dc.spd, G.stats.topKmh);
    G.dayPick().forEach(j => { const q = G.DQ[j]; if (!p.daily.done.includes(j) && G.dc[q[1]] >= q[2]) { p.daily.done.push(j); p.money += q[3]; G.addXp(q[3] / 3); A.sfx('coin'); note('success', 'تحدي اليوم: ' + q[0] + ' · +' + q[3] + ' ج.م', 4000); } });
  };
  G.dayPick = function () {
    const k = new Date().toISOString().slice(0, 10); let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const o = []; for (let i = 0; o.length < 3; i++) { const j = (h + i * 7) % G.DQ.length; if (!o.includes(j)) o.push(j); } return o;
  };

  // ================== البوليس واللجان وكاميرات الإشارات ==================
  G.fine = function (cp) {
    const p = P(); p.money = Math.max(0, p.money - 150); G.viol++; G.run.viols++; G.turbo = 0; G.comboT = G.combo = 0; A.sfx('buzz');
    if (G.jobState === 'ride' && G.mode !== 'race') { say(pk(G.ptype.vi), G.ptype.nm); note('danger', 'مخالفة لجنة! الأجرة اتلغت', 3200); hint('viol', 'خدت مخالفة. المشاة واللجان بيكلفوك فلوس'); G.newJob(); } else msg('مخالفة لجنة! -١٥٠ ج.م', 3000);
    G.pur = { t: 150, far: 0, hold: 0, t0: 0 }; G.spawnPol(0);
  };
  G.spawnPol = function (i) {
    const u = pol[i], c = G.car, b = i ? 120 : 45; u.on = 1; u.x = c.x - Math.sin(c.h) * b; u.z = c.z + Math.cos(c.h) * b; u.h = c.h; u.v = 25; u.m.g.visible = true;
  };
  G.polList = function () { return pol.map(u => ({ x: u.x, z: u.z, on: !!u.on, v: u.v })); };   // للقياس (qa.police) بس
  G.endPur = function () { G.pur = null; pol.forEach(u => { u.on = 0; u.m.g.visible = false; }); };
  function chase(dt) {
    const c = G.car, pu = G.pur; pu.t0 += dt; pu.t -= dt;
    if (pu.t0 > 12 && !pol[1].on) G.spawnPol(1); if (pu.t0 > 30 && !pol[2].on) G.spawnPol(2);
    let dm = 1e9;
    pol.forEach(u => {
      if (!u.on) return; const dx = c.x - u.x, dz = c.z - u.z, d = Math.hypot(dx, dz); dm = Math.min(dm, d);
      u.h += U.clamp(U.angDiff(Math.atan2(dx, -dz), u.h), -1, 1) * 2.4 * dt; u.v = Math.min(41, u.v + 30 * dt);
      const ox = u.x, oz = u.z; u.x += Math.sin(u.h) * u.v * dt; u.z -= Math.cos(u.h) * u.v * dt;
      if (!M.zone(u.x, u.z).ok) { u.x = ox; u.z = oz; u.v *= .6; }
    });
    pu.far = dm > 180 ? pu.far + dt : 0; pu.hold = dm < 10 ? pu.hold + dt : 0;
    if (pu.hold >= .4) { P().money = Math.max(0, P().money - 300); c.v = 0; G.endPur(); note('danger', 'اتمسكت! -٣٠٠ ج.م', 3200); }
    else if (pu.far >= 8 || pu.t <= 0) { const b = G.jobState === 'ride' && G.pidx === 1 ? 40 : 0; P().money = Math.max(0, P().money - 60 + b); G.stats.esc++; G.endPur(); msg('هربت! -٦٠ ج.م' + (b ? ' · +٤٠ حماس' : ''), 3000); G.checkMissions(); }
  }

  // ================== السباق ==================
  G.startRace = function (opt) {
    const laps = (opt && opt.laps) || 2, names = ['فهد', 'سعيد', 'ملك'], wp = [[480, 1750], [1265, 1800], [1900, 1900], [1900, 1000], [1265, 700], [600, 900]].map(q => M.nearestNode(q[0], q[1]));
    let route = [];
    for (let i = 0; i < wp.length; i++) { const seg = M.path(wp[i], wp[(i + 1) % wp.length]); route = route.concat(i ? seg.slice(1) : seg); }
    const pts = route.map(n => [n.x, n.z]), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[cum.length - 1];
    const gates = wp.map(n => ({ x: n.x, z: n.z, idx: route.indexOf(n) }));
    const ai = names.map((nm, i) => { const m = CT.mkCar(['#c33', '#38c', '#6a4'][i], '#222'); W.scene.add(m.g); return { nm, m, d: -i * 8 - 10, sp: 26 + i * 1.5 + Math.random() * .8, x: 0, z: 0, h: 0, stun: 0 }; });
    const c = G.car, p0 = pts[0], p1 = pts[1], dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz);
    c.x = p0[0] + dx / L * 6 + (-dz / L) * 3; c.z = p0[1] + dz / L * 6 + (dx / L) * 3; c.h = c.m = Math.atan2(dx, -dz); c.v = 0;
    G.race = { s: 'count', cd: 3.99, n: 4, t: 0, laps, lap: 1, k: 0, pts, cum, total, gates, ai, prog: 0, result: null };
    G.fuel = 100; beaconG.visible = true; beaconG.position.set(gates[1].x, 0, gates[1].z); G.hooks.msg && G.hooks.msg('سباق ' + laps + ' لفّات · ' + gates.length + ' بوابات', 2500);
    CT.cam.play('race', 1.5);
  };
  /** تقدم اللاعب على المسار (بالمتر) + ترتيبه بين المتسابقين */
  function raceProg() {
    const r = G.race, c = G.car, N = r.gates.length, k = r.k, lapBase = Math.floor(k / N) * r.total;
    const base = lapBase + r.cum[r.gates[k % N].idx], nxt = (k + 1) % N, g = r.gates[nxt];
    const tc = lapBase + (nxt === 0 ? r.total : r.cum[g.idx]);
    return base + Math.max(0, (tc - base) - Math.hypot(g.x - c.x, g.z - c.z));
  }
  G.racePos = function () { const r = G.race; if (!r) return 1; let pos = 1; const me = r.prog; r.ai.forEach(a => { if (a.d > me) pos++; }); return pos; };
  function raceAt(r, d) {
    d = ((d % r.total) + r.total) % r.total; let i = 1; while (i < r.cum.length - 1 && r.cum[i] < d) i++;
    const a = r.pts[i - 1], b = r.pts[i], t = (d - r.cum[i - 1]) / Math.max(.01, r.cum[i] - r.cum[i - 1]);
    return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, h: Math.atan2(b[0] - a[0], -(b[1] - a[1])) };
  }
  function raceStep(dt) {
    const r = G.race, c = G.car, N = r.gates.length;
    if (r.s === 'count') { r.cd -= dt; const n = Math.ceil(r.cd); if (n !== r.n) { r.n = n; if (n > 0) msg(String(n), 800); } if (r.cd <= 0) { r.s = 'go'; msg('انطلق!', 1200); } return; }
    if (r.s !== 'go') return;
    r.t += dt; r.prog = raceProg();
    r.ai.forEach(a => {
      const gap = r.prog - a.d;
      const qa = raceAt(r, a.d), qb = raceAt(r, a.d + 16);
      let dh = Math.abs(Math.atan2(Math.sin(qb.h - qa.h), Math.cos(qb.h - qa.h)));
      const curve = dh > .22 ? .85 : 1;                       // ببطّأوا ١٥٪ في المنحنيات
      a.d += a.sp * curve * (gap > 150 ? 1.12 : gap < -150 ? .9 : 1) * dt;
      const q = raceAt(r, a.d); a.x = q.x; a.z = q.z; a.h = q.h; a.m.g.position.set(a.x, .06, a.z); a.m.g.rotation.y = -a.h; a.m.g.visible = true;
    });
    const g = r.gates[(r.k + 1) % N];
    if (Math.hypot(g.x - c.x, g.z - c.z) < 28) {
      A.sfx('whistle'); r.k++; r.lap = Math.min(r.laps, Math.floor(r.k / N) + 1);
      if (r.k >= N * r.laps) {
        r.s = 'done'; const pos = G.racePos(), rw = [600, 350, 200, 100][pos - 1] || 100;
        P().money += rw; G.addXp(rw / 2); if (!P().best.race || r.t < P().best.race) P().best.race = r.t;
        r.result = { pos, rw, t: r.t }; A.sfx('coin'); G.hooks.raceDone && G.hooks.raceDone(r.result);
      } else { const n2 = r.gates[(r.k + 1) % N]; beaconG.position.set(n2.x, 0, n2.z); msg('بوابة ' + (r.k % N) + ' / ' + (N - 1), 1200); }
    }
  }

  // ================== الحلقة الرئيسية ==================
  G.step = function (dt) {
    const c = G.car, k = G.keys, p = P(), t = G.t += dt;
    if (G.mode === 'missions' && CT.SYS && CT.SYS.objective) {   // عمود المهمة على الهدف الحالي
      const o = CT.SYS.objective();
      if (o) { beaconG.visible = true; beaconG.position.set(o.x, 0, o.z); beaconY.visible = false; }
      else { beaconG.visible = false; }
    }
    if (G.mode === 'race' && G.race && G.race.s === 'count') { raceStep(dt); c.v = 0; return; }
    const ev = CT.drive(c, k, dt, G.spec(), { turbo: G.turbo, fuel: G.fuel, rampH: W.rampH, ground: W.ground });
    G.travel = (G.travel || 0) + Math.abs(c.v) * dt;   // عدّاد المسافة من أول اللعب (لمهمات الزيارة)
    // الوقود: استهلاك قليل يخلّي البنزين يطول
    G.fuel -= (CFG.fuel.idle + Math.abs(c.v) / 36 * CFG.fuel.perSpeed) * dt * (G.mode === 'race' ? .6 : 1);
    if (G.fuel <= 0) { G.fuel = 0; if (Math.abs(c.v) < 1) { p.money = Math.max(0, p.money - 50); G.fuel = 20; note('danger', 'خلص البنزين! غرامة ٥٠ ج.م', 3200); } }
    // أحداث الحركة
    if (ev.gear !== G.gear) { if (G.gear !== undefined) vib(); G.gear = ev.gear; }
    if (ev.drift) { G.driftT = (G.driftT || 0) + dt; G.stats.drift += dt; G.dc.drift += dt; }
    else { if ((G.driftT || 0) >= 1.2) G.trick(G.driftT, 10, 8, G.driftT >= 2.2 ? 'دريفت جامد!' : 'دريفت!'); G.driftT = 0; }
    if (G.dmg >= 1 && !G.deadT) { G.deadT = 3; note('danger', 'العربية باظت! استنى 3 ثواني', 3200); }
    if (G.deadT > 0) { G.deadT -= dt; c.v = 0; if (G.deadT <= 0) { G.deadT = 0; G.dmg = .5; } }
    // خروج مضمون: بنزين مستمر وحركة صفر = العربية مزنوقة على حد (ت6 R8)
    if (k.g && !c.air && Math.abs(c.v) < 0.6) G.pinT = (G.pinT || 0) + dt; else G.pinT = 0;
    if (G.pinT > 1.2) {
      G.pinT = 0;
      const sp = M.snap ? M.snap(c.x, c.z) : null;
      if (sp && sp.e) {
        const q = M.edgePos(sp.e, sp.s, 0);
        const dx = q.x - c.x, dz = q.z - c.z, dd = Math.hypot(dx, dz) || 1;
        const st = Math.min(dd, 1.5), nx = c.x + dx / dd * st, nz = c.z + dz / dd * st;
        if (M.zone(nx, nz).ok) { c.x = nx; c.z = nz; c.v = 0; }
      }
    }
    if (ev.air) { CT.cam.shake(.10, .25); G.stats.airMax = Math.max(G.stats.airMax, ev.air); if (ev.air >= .5) { G.dc.air++; G.trick(ev.air, 12, 10, ev.air >= 1.4 ? 'طيران عالي!' : 'طيران!'); } G.checkMissions(); }
    // خبطة الحيطة: حساب واحد للضرر، متدرّج بالسرعة، والسباق أخف شوية من الشارع
    if (ev.wall > 0 && G.bump <= 0) {
      const wkmh = ev.wall * 3.6;
      const race = G.mode === 'race';
      const scale = race ? .7 : 1;
      const hit = Math.min(.18, (.004 + wkmh * .0022) * scale);   // ٢٠ كم/س ≈ ٥٪ · ٦٠ ≈ ١٣٪ · ١٠٠ ≈ ١٨٪
      G.dmg = Math.min(1, G.dmg + hit);
      if (wkmh < 15) { CT.cam.shake(.06, .18); A.sfx('bump'); vib(); }
      else {
        const hard = wkmh >= 50;
        G.bump = hard ? .8 : .5;
        CT.cam.shake(hard ? .18 : .12, hard ? .35 : .26); A.sfx('stamp'); vib(); CT.fx.sparks(c, hard ? 1.4 : .7);
      }
      G.comboT = G.combo = 0;
    }
    if (ev.boost) { G.turbo = Math.max(0, G.turbo - 40 * dt); G.tbT = (G.tbT || 0) + dt; if (G.tbT >= 2 && c.v > 25 && !G.tbHeld) { G.tbHeld = 1; G.trick(2, 8, 0, 'توربو!'); } }
    else { G.tbT = 0; if (!k.t) G.tbHeld = 0; if (c.v > 10 && !k.h) G.turbo = Math.min(100, G.turbo + 9 * dt); }
    if (G.comboT > 0) { G.comboT -= dt; if (G.comboT <= 0 || (Math.abs(c.v) < 1 && !c.air)) G.comboT = G.combo = 0; }
    G.bump -= dt;
    const kmh = Math.abs(c.v) * 3.6; G.stats.topKmh = Math.max(G.stats.topKmh, kmh); p.best.topKmh = Math.max(p.best.topKmh, kmh); G.run.top = Math.max(G.run.top, kmh);
    // المرور والمشاة
    if (W.blob) W.blob.n = 0;
    /* خبطة عربية مرور: كولداون لكل عربية على حدة (مش كولداون عام)، والضرر بيتناسب مع
       شدة الخبطة. التلامس البطيء (أقل من ~١٠ كم/س نسبية) مبيعملش ضرر — قبل كده الزحف
       على عربية واحدة كان بيرجّع الخبطة كل ثانية والضرر يتراكم (٤ خبطات في ٣.٨ ث = 0.268). */
    if (!G.trHitAt) G.trHitAt = new Map();
    // استكمال الزحف اللي طلّع العربية على رصيف: لحد ٨ م، وبعدها بنسيبها (مفيش لفّ لا نهائي)
    if (G.trPush) {
      c.x += G.trPush.nx * .2; c.z += G.trPush.nz * .2; G.trPush.n++;
      if (CT.map.zone(c.x, c.z).ok || G.trPush.n > 40) G.trPush = null;
    }
    CT.traffic.update(dt, c, t, v => {
      const sv = Math.abs(c.v), ov = Math.abs(typeof v.v === 'number' ? v.v : 0);
      const rel = Math.max(sv, ov);
      const last = G.trHitAt.get(v);
      // فصل مكاني قبل أي return: من غيره العربيتين بيتقفلوا في نفس المكان للأبد (ت6 R16، 0.0 م في 160 فريم).
      // المسافة المطلوبة = نصفي طول العربيتين + ٠.٤، والزحف أقصاه ٠.٢ م في الفريم عشان العربية
      // ما تترماش مرة واحدة في الرصيف أو حارة تانية.
      { const dx = c.x - v.x, dz = c.z - v.z, dd = Math.hypot(dx, dz) || .001;
        const need = (v.m.L || 4.5) * .5 + (c.L || 4.5) * .5 + .4;
        if (dd < need) {
          const nx = dx / dd, nz = dz / dd, step = Math.min(need - dd, .2);
          c.x += nx * step; c.z += nz * step;
          // لو الزحف طلّعنا على رصيف، نكمّل في الفريمات اللي بعده بنفس الاتجاه لحد ما نرجع أسفلت
          if (!CT.map.zone(c.x, c.z).ok) G.trPush = { nx, nz, n: 0 };
        } }
      // تلامس بطيء (أقل من ~١٠ كم/س نسبية): مفيش ارتداد ومفيش توقيف للعربية اللي قدامك.
      // قبل كده كل لمسة كانت بترجّع سرعة اللاعب لورا وتجمّد عربية المرور ١.٥ ث،
      // فالزنقة في الزحمة كانت بتخلّي العربية «تقيلة» وواقفة (شكوى جرجس / قياس ت1)
      if (rel < 2.8) {
        // التباطؤ مرة واحدة عند بداية التلامس (مرور أكتر من ٠.٤ ث من آخر فريم تلامس)، مش كل فريم،
        // وإلا العربية بتلزق وتقف. طول ما التلامس مستمر بتتزحلق جنب التانية. أقل من ١ م/ث مفيش حاجة تتفقد.
        if (!G.trSlowAt) G.trSlowAt = new Map();
        const lc = G.trSlowAt.get(v);
        G.trSlowAt.set(v, G.t);
        if ((lc == null || G.t - lc > .4) && sv >= 1) { c.v *= .9; if (sv > .6) A.sfx('bump'); }
        return;
      }
      if (last != null && G.t - last < 1.8) {
        // مش بنجمّد عربية المرور كل فريم (ده نص القفل)، ومفيش ارتداد لو العربية واقفة أصلاً
        v.stun = Math.min(v.stun, .2);
        if (Math.abs(c.v) >= .5) c.v *= -.25;
        return;
      }
      G.trHitAt.set(v, G.t);
      v.stun = 1.5; v.v = 0; c.v *= -.4;
      if (rel < 2.8) { if (sv > .6) A.sfx('bump'); return; }   // تلامس بطيء: مفيش ضرر
      if (G.jobState === 'ride') { G.hits++; G.hitSev += Math.min(1, rel / 30); }
      G.dmg = Math.min(1, G.dmg + Math.min(.3, (rel - 2.8) * .012));
      G.bump = .6; G.comboT = G.combo = 0;
      CT.cam.shake(rel > 8 ? .18 : .12, .3); A.sfx('stamp'); CT.fx.sparks(c, rel > 8 ? 1.4 : .7);
      if (G.mode !== 'race') { p.money = Math.max(0, p.money - 5); note('warn', 'خبطة! -٥ ج.م', 1800); }
      if (G.jobState === 'ride' && G.mode !== 'race') say(pk(G.ptype.bad), G.ptype.nm, true);
    });
    CT.peds.update(dt, c, t, ped => {
      if (G.bump > 0) return; p.money = Math.max(0, p.money - 250); G.viol++; G.run.viols++; G.hits++; G.hitSev++; G.comboT = G.combo = 0; c.v *= .5; G.bump = 1; note('danger', 'مخالفة مرورية! -٢٥٠ ج.م', 3200); A.sfx('buzz');
    });
    if (W.blobFlush) W.blobFlush();
    // الإشارات بتنظّم مرور الـ AI والمشاة بس — مفيش أي عقوبة أو تنبيه على اللاعب
    G.redCd = (G.redCd || 0) - dt; G.warnCd = (G.warnCd || 0) - dt;
    // وضع السباق ما فيهوش ركاب
    if (G.mode === 'race' && G.race) raceStep(dt);
    else {
      stepPax(dt);
      if (G.mode === 'free' && G.jobState === 'idle' && G.pax.length) {
        let best = null, bd = 1e9;
        G.pax.forEach(q => { if (q.got) return; const d = Math.hypot(q.o.g.position.x - c.x, q.o.g.position.z - c.z); if (d < bd) { bd = d; best = q; } });
        G.nearPax = best; G.paxDist = bd;
        if (best) { beaconY.visible = true; beaconY.position.set(best.o.g.position.x, 0, best.o.g.position.z); }
        if (G.pickReq) {
          G.pickReq = false;
          if (best && bd < 14 && Math.abs(c.v) < 12) G.choosePax(best);
          else note('warn', 'قرّب من الزبون الأول', 1700);
        }
      } else {
      const tg = G.jobState === 'idle' ? G.spot : G.dest;
      if (tg && Math.hypot(tg.x - c.x, tg.z - c.z) < 11 && Math.abs(c.v) < 12) { if (G.jobState === 'idle') G.pickup(); else G.dropoff(); }
      }
      if (G.jobState === 'ride') {
        G.tLeft -= dt; G.km += Math.abs(c.v) * dt;
        // كلام الراكب: ٣٠٪ من المشوار، سرعة عالية، وقبل الوصول ١٠٠ متر
        const prog = Math.min(1, 1 - G.tLeft / Math.max(1, G.dest.plan));
        if (!G.saidMid && prog >= .3) { G.saidMid = 1; say(pk(Math.random() < .5 ? G.ptype.ex : G.ptype.bad), G.ptype.nm); }
        if (!G.saidFast && Math.abs(c.v) * 3.6 > 120) { G.saidFast = 1; say(G.ptype.tip > 1.1 ? 'دوس دوس يا كابتن!' : 'براحة شوية!', G.ptype.nm); }
        if (!G.saidNear && Math.hypot(c.x - G.dest.x, c.z - G.dest.z) < 100) { G.saidNear = 1; say('هو ده الشارع؟', G.ptype.nm); } const tk = Math.floor(G.km / 100); if (tk !== G.lastTick) { G.lastTick = tk; A.sfx('tick'); } if (Math.abs(c.v) < 1.4) G.stopMin += dt / 60;
        if (G.tLeft < -25) { note('danger', 'الزبون نزل زعلان!', 3200); G.newJob(G.forced); }
      }
    }
    // محطات البنزين والجراج واللجان
    // خدمة المحطة: بس لما العربية تكون واقفة فعلاً (قبل كده كانت بتخصم وانت ماشي ٣٦ كم/س)
    // وكل خصم بيظهر برسالة فيها الرقم — كان بياخد فلوس من غير أي إشعار
    let svc = 0;
    W.stations.forEach(s => { if (Math.hypot(s.x - c.x, s.z - c.z) < 16 && Math.abs(c.v) < 1.5) {
      if (G.fuel < 100 && p.money > 0) { const a = Math.min(35 * dt, 100 - G.fuel, p.money / CFG.fuel.price); G.fuel += a; const cost = a * CFG.fuel.price; p.money = Math.max(0, p.money - cost); svc += cost; }
      if (G.dmg > 0 && p.money > 1) { const r = Math.min(.25 * dt, G.dmg); G.dmg -= r; const cost = r * 160; p.money = Math.max(0, p.money - cost); svc += cost; } } });
    G.svcCost = (G.svcCost || 0) + svc; G.svcCd = Math.max(0, (G.svcCd || 0) - dt);
    if (G.svcCost > 1 && G.svcCd <= 0) { note('warn', 'خدمة المحطة: -' + Math.round(G.svcCost) + ' ج.م', 2400); G.svcCost = 0; G.svcCd = 3; }
    const sd = Math.hypot(W.shop.x - c.x, W.shop.z - c.z); if (sd > 40) G.shopArmed = true;
    // الجراج بيفتح لوحده في اللعب الحر بس — مش في السباق ولا الوردية ولا المهام (المطاردة كانت بتفتحه في نص المهمة)
    if (G.shopArmed && sd < 16 && Math.abs(c.v) < 10 && G.mode === 'free') { G.shopArmed = false; G.hooks.garage && G.hooks.garage(); }
    G.near = null;
    W.cps.forEach(cp => {
      const d = Math.hypot(cp.x - c.x, cp.z - c.z);
      if (d > 500 && (cp.done || cp.fined)) { cp.done = cp.fined = false; cp.t = 0; cp.cones.forEach(q => q.visible = true); }
      if (G.mode === 'race' || cp.done || cp.fined || G.pur) return;
      if (d < 65 && d > 16 && !cp.warn) { cp.warn = 1; note('warn', 'لجنة/رادار قدامك! هدّي واقف ٣ ثواني', 3000); A.sfx('buzz'); }
      if (d > 140) cp.warn = 0;
      if (d < 100) G.near = cp;
      if (d < 20) { if (Math.abs(c.v) < 2.5) { cp.t += dt; if (cp.t >= 3) { cp.done = true; cp.cones.forEach(q => q.visible = false); note('success', 'تمام، اتفضل', 2000); A.sfx('whistle'); } } else if (d < 5 && Math.abs(c.v) > 7) { cp.fined = true; G.fine(cp); } }
    });
    if (G.pur) chase(dt);
    // خماسين
    G.dustNext -= dt; if (G.dustNext <= 0 && G.dust <= 0) { G.dust = 45; G.dustNext = 160 + Math.random() * 120; note('warn', 'خماسين! الرؤية قليلة', 2800); } if (G.dust > 0) G.dust -= dt;
    W.dust = G.dust;
    // المناطق
    const di = M.districtAt(c.x, c.z), dn = M.districts[di].n;
    // رسالة الوصول: لازم المنطقة تفضل ثابتة ٠.٩ ثانية، ورسالة واحدة كل ٨ ثواني على الأقل
    // (قبل كده كانت بتترمى كل فريم على حدود المناطق وتفضل على الشاشة للأبد)
    if (dn === G.curD) { G.dnCand = dn; G.dnT = 0; }
    else if (G.dnCand !== dn) { G.dnCand = dn; G.dnT = 0; }
    else if ((G.dnT = (G.dnT || 0) + dt) > .9) {
      G.curD = dn; p.visited[dn] = 1; G.dnT = 0;
      if ((G.t || 0) - (G.dMsgT || -99) > 8) { G.dMsgT = G.t; msg('وصلت ' + dn, 2200); }
      G.checkMissions();
    }
    if (((G.chk = (G.chk || 0) + dt) > 1)) { G.chk = 0; G.checkMissions(); }
    // ---------- تلميحات أول مرة (بتتحفظ) ----------
    if (Math.abs(c.v) > 2) hint('move', 'دوس W أو ▲ عشان تتحرك');
    if (G.jobState === 'idle' && G.spot) hint('cust', 'روح للعمود الأصفر وخد الراكب');
    if (G.jobState === 'ride' && G.dest) hint('deliver', 'ادخل العمود الأخضر ووقّف جواه');
    if (G.dmg > .25) hint('dmg', 'العربية اتضررت. الجراج بيصلّحها');
    if (G.fuel < 30) hint('fuel', 'البنزين قل. فيه محطة على الخريطة');
    if ((G.driftT || 0) > 1) hint('drift', 'دريفت! كمل كده عشان الكومبو يكبر');
    // ---------- تحذيرات ----------
    if (G.fuel < 18 && !G.wFuel) { G.wFuel = 1; note('warn', 'البنزين قل', 2800); }
    if (G.fuel > 25) G.wFuel = 0;
    if (G.dmg > .8 && !G.wDmg) { G.wDmg = 1; note('warn', 'العربية تعبانة', 2800); }
    if (G.dmg < .6) G.wDmg = 0;
    if (G.jobState === 'ride' && G.tLeft < 12 && !G.wTime) { G.wTime = 1; note('warn', 'الراكب مستعجل', 2800); }
    if (G.jobState !== 'ride') G.wTime = 0;
    if (G.shift) {
      G.shift.t -= dt;
      if (G.shift.t <= 0) { G.shift.t = 0; G.endShift(); }
    }
  };

  /** تحديث العرض كل إطار (حتى وقت الإيقاف المؤقت) */
  G.render = function (dt) {
    const c = G.car, T0 = performance.now() / 1000;
    G.roll = c.roll || 0;
    CT.carVisual(pm, c, G.dmg, G.roll, smk, dt, DMGC, c.pitch || 0);
    CT.fx.update(dt, c, Math.abs(c.v) * 3.6);
    const lit = !!W.q[6] && (W.todI || 0) >= 1;   // الكشاف شغال في المغرب والليل بس
    G.hl.visible = lit; G.hl.intensity = W.hlI || 1;
    if (G.hlPool) G.hlPool.visible = false;   // بقعة الكشاف الوهمية اتشالت — الـSpotLight هو اللي بينوّر
    const fl = Math.floor(T0 * 6) % 2 === 0; pol.forEach(u => { if (u.on) { u.m.g.position.set(u.x, .06, u.z); u.m.g.rotation.y = -u.h; u.m.lb[0].visible = fl; u.m.lb[1].visible = !fl; } });
    W.cps.forEach(cp => { cp.car.lb[0].visible = fl; cp.car.lb[1].visible = !fl; });
    // الكاميرا (camera.js): زاوية الرؤية، اللحاق، الاهتزاز، واللحظات السينمائية
    const cam = W.camera;
    CT.cam.update(dt, c, { speed: Math.abs(c.v), paused: G.paused, chase: !!G.pur, turbo: !!G.tbT });
    W.update(dt, c, G.t + T0 * 0);
    CT.peds.render(T0);
    W.renderer.render(W.scene, cam);
  };
})(window.CT);
