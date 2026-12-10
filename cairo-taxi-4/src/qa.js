// وضع الفحص (نفس فكرة js/qa.js في 3.1.0): بيتفعّل بـ ?qa=1 وبس.
// بيسقّف الجرافيك، بيفصل الرسم عن المحاكاة، وبيسمح للفحص يقدّم المحاكاة خطوة بخطوة
// ويقرا الحالة من غير ما يستنى إطارات حقيقية. من غير الفلاج مفيش أي تغيير في اللعبة.
export function initQA(ctx) {
  const errors = [];
  const qa = { active: true };
  window.__qa = qa;

  // كل غلط من أول لحظة، عشان الفحص يشوف اللي بيحصل في التحميل كمان
  try {
    const ce = console.error;
    console.error = function () {
      try { errors.push(String(arguments[0]).slice(0, 160)); } catch (e) {}
      ce.apply(console, arguments);
    };
  } catch (e) {}
  addEventListener('error', (e) => {
    errors.push('pageerror: ' + String((e && e.message) || e || '').slice(0, 160));
  });
  addEventListener('unhandledrejection', (e) => {
    const r = e && e.reason;
    errors.push('rejection: ' + String((r && r.message) || r || '').slice(0, 160));
  });

  let capped = false;
  qa.info = () => ({
    build: (window.__ct4 && window.__ct4.build) || null,
    capped, errors: errors.length, paused: ctx.isPaused()
  });
  qa.errs = () => errors.slice(0, 40);

  // سقف الجرافيك: بيكسب مساحة على الـmain thread من غير ما يلمس إعدادات اللاعب
  qa.cap = () => {
    try { ctx.engine.setHardwareScalingLevel(3); } catch (e) {}
    try { ctx.engine.setSize(480, 270); } catch (e) {}
    try { ctx.setQuality('mobile'); } catch (e) {}
    qa.noRender(true);
    capped = true;
    return true;
  };

  // فصل الرسم عن المحاكاة: الرسم هو اللي بيقفل الـmain thread، والمحاكاة لوحدها رخيصة
  qa.noRender = (on) => { ctx.setSkipRender(on !== false); return on !== false; };

  // تقديم المحاكاة: بنشغّل نفس دالة الحلقة، بس بإحنا اللي بنحدد dt
  qa.step = (n, dtms) => {
    n = Math.max(1, n | 0); dtms = dtms || 16.7;
    const old = ctx.engine.getDeltaTime;
    ctx.engine.getDeltaTime = () => dtms;
    const t0 = performance.now();
    let ran = 0;
    try {
      for (let i = 0; i < n; i++) {
        try { ctx.loop(); ran++; } catch (e) {
          errors.push('loop: ' + String((e && e.message) || e).slice(0, 140));
          break;
        }
      }
    } finally { ctx.engine.getDeltaTime = old; }
    return { frames: ran, ms: Math.round(performance.now() - t0) };
  };

  const r2 = (v) => Math.round(v * 100) / 100;

  qa.state = () => {
    const t = ctx.taxi;
    const p = t.root.position;
    const j = ctx.jobs ? ctx.jobs.state() : null;
    const e = ctx.eco ? ctx.eco.state() : null;
    const s = {
      build: (window.__ct4 && window.__ct4.build) || null,
      x: r2(p.x), z: r2(p.z), speed: r2(Math.abs(t.speed) * 3.6), heading: r2(t.root.rotation.y),
      job: j ? j.state : null, kind: j ? j.kind : null, trips: j ? j.trips : 0, money: j ? j.money : 0,
      meters: j ? j.meters : 0, fare: j ? j.fare : 0,
      fuel: e ? e.fuel : null, dmg: e ? e.dmg : null, combo: e ? e.combo : null, viols: e ? e.viols : null,
      paused: ctx.isPaused(), errors: errors.length
    };
    return s;
  };

  // الهدف اللي اللعبة مستنياه دلوقتي
  qa.goal = () => (ctx.jobs && ctx.jobs.goal ? ctx.jobs.goal() : null);

  qa.teleport = (x, z, v) => {
    const b = ctx.taxi.body;
    b.setTranslation({ x, y: 1.2, z }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (v) b.setLinvel({ x: 0, y: 0, z: v }, true);
    return { x, z };
  };

  qa.resume = () => { ctx.setPaused(false); return true; };
  qa.pause = () => { ctx.setPaused(true); return true; };

  // قياس الصورة: لازم render صريح قبل readPixels
  qa.lum = () => {
    const was = ctx.isSkipRender();
    ctx.setSkipRender(false);
    try { ctx.scene.render(); } catch (e) { errors.push('render: ' + String((e && e.message) || e).slice(0, 120)); }
    const gl = ctx.engine._gl;
    if (!gl) { ctx.setSkipRender(was); return null; }
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    let sum = 0, black = 0, cnt = 0;
    for (let i = 0; i < px.length; i += 16) {
      const l = (px[i] + px[i + 1] + px[i + 2]) / 3;
      sum += l; if (l < 6) black++; cnt++;
    }
    ctx.setSkipRender(was);
    return { lum: Math.round(sum / cnt), black: r2(black / cnt), w, h };
  };

  // تشغيل ذاتي: ?qa=1&qatest=1 — بيكتب النتيجة في <pre id="qaout"> وفي عنوان الصفحة
  function qaOut(obj) {
    let pre = document.getElementById('qaout');
    if (!pre) {
      pre = document.createElement('pre'); pre.id = 'qaout';
      pre.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99;font-size:9px;max-width:100vw;background:#000;color:#0f0;white-space:pre-wrap';
      document.body.appendChild(pre);
    }
    pre.textContent = JSON.stringify(obj);
    try { document.title = 'QA ' + JSON.stringify(obj.step1 || obj); } catch (e) {}
  }
  try {
    if (new URLSearchParams(location.search).has('qatest')) {
      let tries = 0;
      const tick = () => {
        tries++;
        const ready = !!(window.__ct4 && ctx.taxi && ctx.scene && ctx.scene.getActiveMeshes);
        if (!ready && tries < 80) { setTimeout(tick, 300); return; }
        const out = {};
        try {
          out.ready = ready; out.tries = tries;
          out.info = qa.info();
          out.cap = qa.cap();
          out.start = qa.state();
          out.step1 = qa.step(90, 16.7);
          out.s1 = qa.state();
          out.goal = qa.goal();
          out.lum = qa.lum();
          out.errs = qa.errs();
        } catch (e) {
          out.fail = String((e && e.message) || e).slice(0, 300);
        }
        qaOut(out);
      };
      setTimeout(tick, 500);
    }
  } catch (e) {}

  return qa;
}
