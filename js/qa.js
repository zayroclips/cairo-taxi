/* وضع الفحص: بيتفعّل بـ ?qa=1 وبس.
   بيسقّف الجرافيك، بيوقف الحلقة الحرّة، وبيسمح للفحص إنه يقدّم المحاكاة خطوة بخطوة
   ويقرا الحالة من غير ما يستنى إطارات حقيقية. من غير الفلاج مفيش أي تغيير في اللعبة. */
(function (CT) {
  'use strict';
  var on = false;
  try { on = /(^|[?&])qa=1(&|$)/.test(location.search); } catch (e) {}
  if (!on || !CT) return;

  var queue = [], clock = 0, capped = false, resumed = false, errors = [];
  var realRaf = window.requestAnimationFrame ? window.requestAnimationFrame.bind(window) : null;

  // كل غلط من أول لحظة، عشان الفحص يشوف اللي بيحصل في التحميل كمان
  var ce = console.error;
  console.error = function () {
    try { errors.push(String(arguments[0]).slice(0, 160)); } catch (e) {}
    ce.apply(console, arguments);
  };
  addEventListener('error', function (e) {
    errors.push('pageerror: ' + String((e && e.message) || e || '').slice(0, 160));
  });
  addEventListener('unhandledrejection', function (e) {
    var r = e && e.reason;
    errors.push('rejection: ' + String((r && r.message) || r || '').slice(0, 160));
  });

  // الحلقة الحرّة بتتوقف: أي requestAnimationFrame بيتخزن بدل ما يتنفّذ
  window.requestAnimationFrame = function (cb) { queue.push(cb); return queue.length; };
  window.cancelAnimationFrame = function () {};

  var qa = window.__qa = { active: true };
  qa.info = function () {
    return { build: (CT.CFG && CT.CFG.build) || null, capped: capped, pending: queue.length, errors: errors.length };
  };
  qa.errs = function () { return errors.slice(0, 40); };

  // أرقام ونصوص بس، عشان الحالة ترجع صغيرة وآمنة
  function prim(o) {
    var out = {};
    if (!o || typeof o !== 'object') return out;
    for (var k in o) {
      var v = o[k];
      if (typeof v === 'number') out[k] = Math.round(v * 100) / 100;
      else if (typeof v === 'string' || typeof v === 'boolean' || v === null) out[k] = v;
    }
    return out;
  }

  // سقف الجرافيك: بيكسب مساحة على الـmain thread من غير ما يلمس إعدادات اللاعب
  qa.cap = function () {
    var W = CT.world, r = W && W.renderer;
    if (!r) return false;
    try { r.setPixelRatio(1); } catch (e) {}
    try { r.setSize(480, 270, false); } catch (e) {}
    try { r.shadowMap.enabled = false; } catch (e) {}
    try { W.setQuality(0); } catch (e) {}
    try { CT.traffic.count = Math.min(W.q[5], CT.traffic.list.length); } catch (e) {}
    try { CT.peds.count = Math.min(W.q[4], CT.peds.list.length); } catch (e) {}
    qa.noRender(true);   // المحاكاة بتتقدم من غير رسم، والرسم بيتفتح وقت القياس بس
    capped = true;
    return true;
  };

  // فصل الرسم عن المحاكاة: الرسم هو اللي بيقفل الـmain thread، والمحاكاة لوحدها رخيصة
  var realRender = null, renderOff = false;
  qa.noRender = function (on) {
    var r = CT.world && CT.world.renderer;
    if (!r) return false;
    if (!realRender) realRender = r.render.bind(r);
    renderOff = on !== false;
    r.render = renderOff ? function () {} : realRender;
    return renderOff;
  };

  // تقديم المحاكاة: بنشغّل نفس كولباك الحلقة، بس بإحنا اللي بنحدد الوقت
  qa.step = function (n, dtms) {
    n = Math.max(1, n | 0); dtms = dtms || 16.7;
    // الساعة لازم تبدأ من وقت حقيقي، وإلا أول إطار يطلع dt سالب كبير ويقلب العدّادات
    if (!clock) clock = performance.now() - dtms;
    var ran = 0, t0 = performance.now();
    for (var i = 0; i < n; i++) {
      var batch = queue; queue = [];
      clock += dtms;
      if (!batch.length) break;
      for (var j = 0; j < batch.length; j++) {
        try { batch[j](clock); } catch (e) { errors.push('raf: ' + String((e && e.message) || e).slice(0, 140)); }
      }
      ran++;
    }
    return { frames: ran, ms: Math.round(performance.now() - t0) };
  };

  // تخطي اللقطة السينمائية في الفحص بس: ٥ ثواني مش محتاجينها
  qa.skipIntro = function () { if (CT.game) CT.game.intro = 0; return true; };

  qa.resume = function () {
    if (resumed || !realRaf) return false;
    resumed = true; window.requestAnimationFrame = realRaf;
    var batch = queue; queue = [];
    var now = performance.now();
    for (var j = 0; j < batch.length; j++) { try { batch[j](now); } catch (e) {} }
    return true;
  };

  qa.start = function (mode) {
    if (!capped) qa.cap();
    CT.ui.startGame(mode || 'free');
    return true;
  };

  qa.state = function () {
    var G = CT.game, SYS = CT.SYS, SV = CT.save;
    var s = {
      mode: G.mode, running: !!G.running, paused: !!G.paused,
      t: Math.round((G.t || 0) * 100) / 100, intro: Math.round((G.intro || 0) * 100) / 100, job: G.jobState,
      pax: (G.pax || []).length, ride: !!G.paxRide, km: Math.round((G.km || 0) * 100) / 100,
      money: (SV.profile && SV.profile.money) || 0,
      fuel: Math.round((G.fuel || 0) * 10) / 10, dmg: Math.round((G.dmg || 0) * 100) / 100,
      trips: G.run ? G.run.trips : 0, earned: G.run ? G.run.earned : 0,
      car: { x: Math.round(G.car.x * 10) / 10, z: Math.round(G.car.z * 10) / 10, v: Math.round(G.car.v * 100) / 100 },
      dest: G.dest ? { x: Math.round(G.dest.x), z: Math.round(G.dest.z) } : null,
      errors: errors.length
    };
    if (G.shift) s.shift = prim(G.shift);
    if (G.race) s.race = prim(G.race);
    if (G.job) s.jobInfo = prim(G.job);
    try {
      var o = SYS && SYS.objective ? SYS.objective() : null;
      if (o) s.obj = { x: Math.round(o.x), z: Math.round(o.z), t: o.t || o.title || o.name || null };
    } catch (e) { errors.push('objective: ' + String((e && e.message) || e).slice(0, 120)); }
    return s;
  };

  // الهدف اللي اللعبة مستنياه دلوقتي: بوابة السباق، أو وجهة الرحلة، أو هدف المهمة
  qa.goal = function () {
    var G = CT.game, SYS = CT.SYS;
    if (G.mode === 'race' && G.race && G.race.gates && G.race.gates.length) {
      var g = G.race.gates[(G.race.k + 1) % G.race.gates.length];
      return { x: g.x, z: g.z, kind: 'gate' };
    }
    if (G.dest) return { x: G.dest.x, z: G.dest.z, kind: 'dest' };
    try {
      var o = SYS && SYS.objective ? SYS.objective() : null;
      if (o && o.x != null) return { x: o.x, z: o.z, kind: 'objective' };
    } catch (e) {}
    return null;
  };

  qa.police = function () { var G = CT.game; return G && G.polList ? G.polList() : []; };

  qa.teleport = function (x, z, v) {
    var c = CT.game.car;
    c.x = x; c.z = z; c.v = v || 0; c.y = 0; c.vy = 0;
    return { x: c.x, z: c.z };
  };

  // قياس الصورة: لازم render صريح قبل readPixels، البافر مش محفوظ
  qa.lum = function () {
    var W = CT.world, r = W.renderer, gl = r.getContext();
    var was = renderOff;
    if (was) qa.noRender(false);
    r.render(W.scene, W.camera);
    var w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    var px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    var sum = 0, black = 0;
    for (var q = 0; q < px.length; q += 16) {
      var l = (px[q] + px[q + 1] + px[q + 2]) / 3;
      sum += l; if (l < 6) black++;
    }
    var cnt = Math.floor(px.length / 16);
    if (was) qa.noRender(true);
    return { lum: Math.round(sum / cnt), black: Math.round((black / cnt) * 100) / 100, w: w, h: h };
  };

  // عدّ مجسمات بلون معيّن: الأشكال مدموجة في الأصل، فالفلاتر باللون مش بالموضع
  qa.countColor = function (hex) {
    var want = new THREE.Color(hex), n = 0;
    CT.world.scene.traverse(function (o) {
      if (!o.isMesh || !o.material) return;
      var m = o.material;
      if (m.color && Math.abs(m.color.getHex() - want.getHex()) < 2) n++;
    });
    return n;
  };
})(window.CT);
