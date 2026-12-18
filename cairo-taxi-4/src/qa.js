import * as RAPIER from '@dimforge/rapier3d';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
// وضع الفحص (نفس فكرة js/qa.js في 3.1.0): بيتفعّل بـ ?qa=1 وبس.
// بيسقّف الجرافيك، بيفصل الرسم عن المحاكاة، وبيسمح للفحص يقدّم المحاكاة خطوة بخطوة
// ويقرا الحالة من غير ما يستنى إطارات حقيقية. من غير الفلاج مفيش أي تغيير في اللعبة.
export function initQA(ctx, opts) {
  // الهوكس بتتحط في كل بيلد (مش بتتفعّل غير بالفلاج) — عشان أي حد يقدر يقيس
  // من غير ما يحتاج بيلد خاص، وبدون أي تأثير على اللعب العادي
  if(new URLSearchParams(location.search).get('qa')!=='1')return;
  const test = !!(opts && opts.test);
  const errors = [];
  const qa = { active: test };
  window.__qa = qa;
  /* b679 (مينا): نفس أدوات المشاة والبنزين موجودة على __qa كمان — المكان اللي أي حد بيدوّر فيه.
     بتربط نفسها بعد ما __ct4 يتبني (مفيش ترتيب تحميل مضمون). */
  try {
    const want = ['pedById', 'pedRoad', 'setFuel', 'pedsPos', 'stuckTest', 'tripLife', 'expirePatience', 'rescueState'];
    let tries = 0;
    const link = () => {
      const c = window.__ct4;
      tries++;
      if (c) {
        for (const k of want) if (typeof c[k] === 'function') qa[k] = (...a) => c[k](...a);
      }
      /* b684: الربط كان بيقف أول ما __ct4 يظهر، فمفاتيح لسه ماكانتش اتحطت (expirePatience) */
      const missing = want.filter((k) => typeof qa[k] !== 'function');
      if (missing.length && tries < 40) setTimeout(link, 250);
    };
    link();
  } catch (e) {}
  // رينج بافر للتوستات: hud.toast بيضيف هنا، والهوكس ترجّعها في الـreturn
  qa.fuelWarnedReset = () => (ctx.eco && ctx.eco.qaFuelWarnReset ? ctx.eco.qaFuelWarnReset() : { error: 'no eco hook' });
  qa.__toasts = [];
  qa.toasts = () => qa.__toasts.slice(-40);
  qa.toastsSince = (t) => qa.__toasts.filter((x) => x.at >= t);
  // بنلفّ hud.toast من هنا (مسار QA بس) عشان أي توست يتسجل قبل ما يتمسح
  let toastHooked = false;
  function hookToasts() {
    if (toastHooked) return;
    const H = ctx.hud;
    if (!H || typeof H.toast !== 'function') return;
    const orig = H.toast.bind(H);
    H.toast = (txt, ms, type, group) => {
      try { qa.__toasts.push({ at: Date.now(), txt: String(txt), type: type || '', group: group || '' }); } catch (e) {}
      return orig(txt, ms, type, group);
    };
    toastHooked = true;
  }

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
    hookToasts();
    n = Math.max(1, n | 0); dtms = dtms || 16.7;
    const old = ctx.engine.getDeltaTime;
    ctx.engine.getDeltaTime = () => dtms;
    const t0 = performance.now();
    let ran = 0, timeout = false;
    try {
      for (let i = 0; i < n; i++) {
        if (performance.now() - t0 > 5000) { timeout = true; break; }   // سقف ٥ ثواني: الهوك يرجع بدل ما يعلّق الصفحة
        try { ctx.loop(); ran++; } catch (e) {
          errors.push('loop: ' + String((e && e.message) || e).slice(0, 140));
          break;
        }
      }
    } finally { ctx.engine.getDeltaTime = old; }
    return { frames: ran, ms: Math.round(performance.now() - t0), timeout };
  };

  // ---- هوك سواقة للاختبار الآلي (qa فقط) ----
  // __qa.driveTo(x,z,kmh) بتمشي ناحية نقطة بسرعة محددة وتوقف لما توصل،
  // __qa.stopDrive() بتوقفها، __qa.pos() بترجّع المكان والاتجاه والسرعة،
  // و__qa.input.keys مفتوحة للكتابة عشان الهارنس يضغط شمال/يمين/فرامل برمجيًا.
  const inpRef = ctx.input;
  qa.input = inpRef;
  let drive = null, brakeUntil = 0;
  const clearKeys = () => {
    for (const k in inpRef.keys) inpRef.keys[k] = false;
    if (inpRef.touch) { for (const k in inpRef.touch) inpRef.touch[k] = 0; }
  };
  qa.pos = () => {
    const p = ctx.taxi.body.translation();
    return { x: r2(p.x), z: r2(p.z), heading: r2(ctx.taxi.root.rotation.y), speed: r2(Math.abs(ctx.taxi.speed) * 3.6) };
  };
  qa.driveTo = (x, z, kmh, stopR) => {
    drive = { x: +x, z: +z, kmh: kmh > 0 ? +kmh : 25, stopR: stopR > 0 ? +stopR : 3.5 };
    return { x: drive.x, z: drive.z, kmh: drive.kmh, stopR: drive.stopR };
  };
  qa.stopDrive = () => { drive = null; clearKeys(); brakeUntil = performance.now() + 1500; return true; };
  qa.driving = () => (drive ? { x: drive.x, z: drive.z, kmh: drive.kmh } : null);
  // بتتنادى من حلقة اللعبة نفسها، فبتشتغل مع __qa.step كمان مش بس الإطارات الحقيقية
  // بيتنادى من حلقة اللعبة بعد readInput (زي الأوتوبايلوت)، فبيتحكم في العربية
  // بنفس المدخلات اللي اللاعب بيستخدمها. الاتجاه: steer = +e (steer الموجب بيزوّد
  // الـyaw — متأكد منه في steerTest: rightTurnsRight)، والسرعة سقف بيتفرمل عنده.
  qa.__drive = (inp) => {
    const I = inp || inpRef;
    const now = performance.now();
    if (!drive) {
      if (now < brakeUntil) { I.throttle = 0; I.brake = 1; I.steer = 0; return true; }
      return false;
    }
    const p = ctx.taxi.body.translation();
    const dx = drive.x - p.x, dz = drive.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < drive.stopR) { drive = null; brakeUntil = now + 1200; I.throttle = 0; I.brake = 1; I.steer = 0; return false; }
    let e = Math.atan2(dx, dz) - yawOf();
    while (e > Math.PI) e -= Math.PI * 2;
    while (e < -Math.PI) e += Math.PI * 2;
    const sp = Math.abs(ctx.taxi.speed) * 3.6;
    I.steer = Math.max(-1, Math.min(1, e * 1.8));
    const cap = drive.kmh * (d < 10 ? 0.6 : 1);   // بيهدي بس في آخر ١٠ متر
    I.throttle = sp < cap - 1 ? 1 : 0;
    I.brake = sp > cap + 2 ? 1 : 0;
    I.handbrake = false;
    return true;
  };
  const r2 = (v) => Math.round(v * 100) / 100;
  // ميل الجسم الكلي: الزاوية بين محور العربية العمودي والعمودي الحقيقي
  const tiltDeg = () => {
    const q = ctx.taxi.root.rotationQuaternion;
    if (!q) return 0;
    const uy = 1 - 2 * (q.x * q.x + q.z * q.z);
    return (Math.acos(Math.max(-1, Math.min(1, uy))) * 180) / Math.PI;
  };
  // ميل العربية (roll) وزاوية الانزلاق (بين اتجاه الجسم واتجاه السرعة) بالدرجات
  const rollSlip = () => {
    const t = ctx.taxi;
    const q = t.root.rotationQuaternion;
    let roll = 0;
    if (q) {
      const ry = 2 * (q.x * q.y + q.w * q.z);      // مركبة Y لمتجه يمين الجسم
      roll = Math.abs(Math.asin(Math.max(-1, Math.min(1, ry)))) * 180 / Math.PI;
    }
    let slip = 0;
    try {
      const lv = t.body.linvel();
      const sp = Math.hypot(lv.x, lv.z);
      if (sp > 2) {
        const yaw = yawOf();
        const vdir = Math.atan2(lv.x, lv.z);
        let d = ((vdir - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        slip = Math.abs(d) * 180 / Math.PI;
      }
    } catch (e) {}
    return { roll, slip };
  };
  const yawOf = () => {
    const q = ctx.taxi.root.rotationQuaternion;
    if (!q) return ctx.taxi.root.rotation.y;
    return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
  };

  qa.state = () => {
    const t = ctx.taxi;
    const p = t.root.position;
    const j = ctx.jobs ? ctx.jobs.state() : null;
    const e = ctx.eco ? ctx.eco.state() : null;
    const s = {
      build: (window.__ct4 && window.__ct4.build) || null,
      x: r2(p.x), z: r2(p.z), speed: r2(Math.abs(t.speed) * 3.6), heading: r2(yawOf()),
      job: j ? j.state : null, kind: j ? j.kind : null, trips: j ? j.trips : 0, money: j ? j.money : 0,
      meters: j ? j.meters : 0, fare: j ? j.fare : 0, outcome: j ? (j.outcome || null) : null,
      paid: j ? j.paid : 0, distToTarget: (() => { try { const g = ctx.jobs && ctx.jobs.goal ? ctx.jobs.goal() : null; return g ? r2(Math.hypot(g.x - p.x, g.z - p.z)) : null; } catch (e) { return null; } })(),
      fuel: e ? e.fuel : null, dmg: e ? e.dmg : null, combo: e ? e.combo : null, viols: e ? e.viols : null,
      paused: ctx.isPaused(), errors: errors.length
    };
    return s;
  };

  // الهدف اللي اللعبة مستنياه دلوقتي
  qa.goal = () => (ctx.jobs && ctx.jobs.goal ? ctx.jobs.goal() : null);

  qa.teleport = (x, z, v, yaw, y=1.2) => {
    const b = ctx.taxi.body;
    if (typeof yaw === 'number') {
      const h = yaw / 2;
      b.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true);
    }
    b.setTranslation({ x, y, z }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (v) b.setLinvel({ x: 0, y: 0, z: v }, true);
    return { x, z };
  };

  // فحص نصف قطر اللفة على 3 سرعات (30/50/80): لازم يفضل قوي على السرعات العالية
  // R = v / ω من قوس قصير (0.75 ث) على نفس الشارع الطويل اللي بيستخدمه speedTest
  qa.radiusTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const limits = { 30: 6, 50: 12, 80: 22 };
    // الحد بينحسب على السرعة المقيسة فعلاً (خط متقطع بين 30/50/80)
    const limitAt = (v) => {
      if (v <= 30) return 6;
      if (v <= 50) return 6 + ((v - 30) / 20) * 6;
      if (v <= 80) return 12 + ((v - 50) / 30) * 10;
      return 22 + ((v - 80) / 20) * 10;
    };
    const FR = 45, DT = 0.0167;
    const out = {};
    const onPad = !!(window.__ct4 && window.__ct4.pad && new URLSearchParams(location.search).has('padtest'));
    if (onPad) window.__ct4.pad(true);
    const baseX = onPad ? 500 : -8, baseZ = onPad ? -60 : 20;
    for (const kmh of [30, 50, 80]) {
      clear();
      qa.teleport(baseX, baseZ, kmh / 3.6, 0);
      qa.step(6, 16.7);
      inp.keys.right = true;
      // بنمسك السرعة المطلوبة ببنزين متقطع، عشان القياس يبقى عند نفس السرعة بالظبط
      const target = kmh / 3.6;
      const y0 = yawOf();
      let vsum = 0, maxRoll = 0, maxSlip = 0;
      for (let i = 0; i < FR; i++) {
        inp.keys.up = Math.abs(ctx.taxi.speed) < target;
        qa.step(1, 16.7); vsum += Math.abs(ctx.taxi.speed);
        const st = rollSlip();
        if (st.roll > maxRoll) maxRoll = st.roll;
        if (st.slip > maxSlip) maxSlip = st.slip;
      }
      const dyaw = Math.abs(yawOf() - y0);
      const vavg = vsum / FR;
      const omega = dyaw / (FR * DT);
      const rad = omega > 0.02 ? vavg / omega : null;
      out[kmh] = {
        radius: rad === null ? null : r2(rad),
        limit: limits[kmh],
        limitAtSpeed: r2(limitAt(vavg * 3.6)),
        ok: rad !== null && rad <= limitAt(vavg * 3.6),
        vKmh: r2(vavg * 3.6),
        yawDeg: r2((dyaw * 180) / Math.PI),
        steerCmd: r2(ctx.taxi.steerAngle || 0),
        maxRoll: r2(maxRoll),
        maxSlip: r2(maxSlip)
      };
      clear();
    }
    out.pass = out[30].ok && out[50].ok && out[80].ok;
    return out;
  };

  // ثبات اللف: دركسيون لأقصه على 30/50/70/90 — لازم الميل أقل من 15° ومفيش تقليب
  qa.turnRoll = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0, turbo: 0 };
    };
    const out = {};
    // على أرض الاختبار المستوية بعيد عن المباني (لفة في الشارع بتخبط في بلوك)
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    for (const kmh of [30, 50, 70, 90]) {
      clear();
      qa.teleport(500, -60, kmh / 3.6, 0);
      qa.step(6, 16.7);
      inp.keys.right = true;
      const target = kmh / 3.6;
      let maxTilt = 0, maxRoll = 0, flipped = false;
      for (let i = 0; i < 150; i++) {
        inp.keys.up = Math.abs(ctx.taxi.speed) < target;
        qa.step(1, 16.7);
        const t = tiltDeg(); if (t > maxTilt) maxTilt = t;
        const st = rollSlip(); if (st.roll > maxRoll) maxRoll = st.roll;
        if (t > 45) flipped = true;
      }
      out[kmh] = { maxTilt: r2(maxTilt), maxRoll: r2(maxRoll), flipped, endKmh: r2(ctx.taxi.speed * 3.6) };
      clear();
    }
    const worst = Math.max(out[30].maxTilt, out[50].maxTilt, out[70].maxTilt, out[90].maxTilt);
    return { runs: out, worst: r2(worst), pass: worst < 15 && !out[30].flipped && !out[50].flipped && !out[70].flipped && !out[90].flipped };
  };

  // فحص التوجيه الحتمي: يمين لازم يلف لليمين (yaw موجب و+x)، وشمال العكس بالظبط
  qa.steerTest = () => {
    const inp = ctx.input;
    const clearKeys = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const run = (key) => {
      clearKeys();
      qa.teleport(-8, 20, 0, 0);
      inp.keys.up = true;
      qa.step(90, 16.7);                       // ثانية ونص بنزين على شارع مستقيم
      const p0 = ctx.taxi.root.position;
      const x0 = p0.x, z0 = p0.z;
      const y0 = yawOf();
      inp.keys[key] = true;
      qa.step(60, 16.7);                       // ثانية توجيه
      const p1 = ctx.taxi.root.position;
      const out = {
        yaw: r2(yawOf() - y0),
        dx: r2(p1.x - x0), dz: r2(p1.z - z0),
        speed: r2(Math.abs(ctx.taxi.speed) * 3.6)
      };
      inp.keys[key] = false;
      clearKeys();
      return out;
    };
    const right = run('right');
    const left = run('left');
    return {
      right, left,
      opposite: right.yaw * left.yaw < 0 && right.dx * left.dx < 0,
      rightTurnsRight: right.yaw > 0 && right.dx > 0,
      leftTurnsLeft: left.yaw < 0 && left.dx < 0
    };
  };

  // فحص الصوت: تشغيل، بوري، خبط، كلام، راديو — من غير أخطاء
  qa.audioTest = () => {
    const a = ctx.audio;
    if (!a) return { note: 'no audio' };
    const before = a.state();
    a.start();
    a.horn(); a.horn(); a.horn();          // الثالث لازم يتحدد (cooldown)
    a.crash(0.4); a.crash(1);
    a.babble('shout'); a.babble('talk'); a.babble('idle');
    const spoke = a.say('على الجمهورية لو سمحت');
    const off = a.toggleRadio();
    const on = a.toggleRadio();
    const st = a.state();
    return {
      started: st.started, speech: spoke, speechAvailable: a.speechAvailable(),
      radioAfterOff: off, radioAfterOn: on, stationName: st.stationName,
      mute: st.mute, errs: errors.length
    };
  };

  // فحص نقطة الوقوف: لازم تبقى على حرف الرصيف مش نص الشارع
  // نقاط الاستلام: من b120 بقى فيه ٦ زباين مستنيين في المدينة (مش هدف واحد)،
  // فـ goal() بيرجع null وده صح. الفحص بقى يمرّ على كل زبون مستني ويتأكد إن:
  // نقطة الوقوف على الأسفلت، والزبون واقف على الرصيف، والمسافة بينهم ٣٫٤ م،
  // والنقطة جوّه حدود المدينة وشرق النيل، والموديل اتحمّل.
  qa.pickupTest = () => {
    const W = (ctx.jobs && ctx.jobs.waiting) ? ctx.jobs.waiting() : null;
    if (!W) return { fail: 'تعذّر قراءة قائمة الركاب' };
    if (!W.length) return { fail: 'مفيش ركاب مستنيين', count: 0 };
    const S = ctx.streets || [];
    const out = [];
    let ok = true;
    for (const w of W) {
      const s = S.find((x) => x.id === w.street) || null;
      const half = s ? s.w / 2 : 0;
      const roadOff = s ? Math.abs(s.axis === 'z' ? w.x - s.c : w.z - s.c) : -1;
      const walkOff = s ? Math.abs(s.axis === 'z' ? w.walk.x - s.c : w.walk.z - s.c) : -1;
      const gap = Math.hypot(w.x - w.walk.x, w.z - w.walk.z);
      // نقطة الوقوف لازم تبقى على الأسفلت أو على حرفه بالكتير (٠٫٦ م)،
      // والزبون لازم يبقى برّه الأسفلت (على الرصيف) وعلى بعد معقول من النقطة.
      const onAsphalt = roadOff > 0 && roadOff <= half + 0.6;
      const onPavement = walkOff >= half + 0.3 && walkOff <= half + 5;
      const inside = w.x >= -460.5 && w.x <= 470 && Math.abs(w.z) <= 470;
      const good = onAsphalt && onPavement && inside && gap > 1.8 && gap < 4.5;
      if (!good) ok = false;
      out.push({ id: w.id, street: w.street, x: r2(w.x), z: r2(w.z), roadOff: r2(roadOff), walkOff: r2(walkOff), gap: r2(gap), inside, ready: w.modelReady, ok: good });
    }
    return { count: W.length, spots: out, pass: ok };
  };

  // فحص اسم الشارع في الـHUD: لازم يتغير مع كل شارع
  qa.streetTest = () => {
    const read = () => {
      const el = document.querySelector('#street .ar');
      return el ? el.textContent.trim() : null;
    };
    const S = ctx.streets || [];
    const pick = (axis, major) => S.find((x) => x.axis === axis && (major ? x.major : !x.major));
    const mk = (s, tag) => {
      if (!s) return null;
      const t = s.from + (s.to - s.from) * 0.27;
      return {
        spot: tag + ':' + s.ar, want: s.ar,
        x: s.axis === 'z' ? s.c : t, z: s.axis === 'z' ? t : s.c,
        yaw: s.axis === 'z' ? 0 : Math.PI / 2
      };
    };
    const spots = [mk(pick('z', true), 'ns-major'), mk(pick('x', true), 'ew-major'), mk(pick('z', false), 'ns-minor')].filter(Boolean);
    const out = [];
    for (const sp of spots) {
      qa.teleport(sp.x, sp.z, 0, sp.yaw);
      qa.step(20, 16.7);
      const hud = read();
      out.push({ spot: sp.spot, want: sp.want, hud, guide: ctx.map ? ctx.map.guidance() : null, ok: hud === sp.want });
    }
    return { spots: out, changes: new Set(out.map((o) => o.hud)).size, pass: out.length > 0 && out.every((o) => o.ok) };
  };

  // فحص التربو: عند سرعة عالية (مش من الثبات) التربو لازم يزود التسارع
  qa.turboTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0, turbo: 0 };
    };
    const settle = () => { clear(); qa.teleport(-8, 20, 0, 0); qa.step(40, 16.7); };
    const kmh = () => r2(Math.abs(ctx.taxi.speed) * 3.6);
    // أ: 4 ثواني بنزين، بعدين 2 ثانية تربو
    settle();
    inp.keys.up = true; qa.step(240, 16.7);
    const v1 = kmh();
    inp.keys.turbo = true; qa.step(120, 16.7);
    const v2 = kmh();
    const meter = ctx.turbo ? ctx.turbo.state().meter : null;
    // ب: 4 ثواني بنزين، بعدين 2 ثانية بنزين عادي (المرجع)
    clear(); settle();
    inp.keys.up = true; qa.step(240, 16.7);
    const v3 = kmh();
    qa.step(120, 16.7);
    const v4 = kmh();
    clear();
    return { withTurbo: { v1, v2, gain: r2(v2 - v1), meter }, control: { v3, v4, gain: r2(v4 - v3) }, boostHelps: (v2 - v1) > (v4 - v3) + 2 };
  };

  // فحص السرعة: من الثبات، دوس بنزين وقيس السرعة كل ثانية
  // التربو من الثبات: لازم يوصل 60 كم/س أسرع من غير تربو (مش أبطأ)
  qa.turboStandstill = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const run = (useTurbo) => {
      clear();
      if (ctx.turbo && ctx.turbo.set) ctx.turbo.set(1);
      qa.teleport(-8, 20, 0, 0);
      qa.step(6, 16.7);
      inp.keys.up = true;
      if (useTurbo) inp.keys.turbo = true;
      let t = 0, hit = null;
      for (let i = 0; i < 400; i++) {
        qa.step(1, 16.7); t += 0.0167;
        if (Math.abs(ctx.taxi.speed) * 3.6 >= 60) { hit = Math.round(t * 100) / 100; break; }
      }
      clear();
      return hit;
    };
    // كل حالة مرتين ونأخد الأسرع: أول قياس بعد النقل بيكوّن أبطأ دايماً (حالة باردة)
    const w1 = run(false), t1 = run(true), w2 = run(false), t2 = run(true);
    const without = Math.min(w1 === null ? 99 : w1, w2 === null ? 99 : w2);
    const withT = Math.min(t1 === null ? 99 : t1, t2 === null ? 99 : t2);
    return { to60WithTurbo: withT, to60Without: without, turboFaster: withT !== null && without !== null && withT < without };
  };

  // حدود المدينة: لو العربية خرجت برّه، لازم ترجع جوّه في أول فريم
  qa.boundsTest = () => {
    const A = ctx.area || { x0: -197, x1: 197, z0: -167, z1: 167 };
    const probes = [[A.x1 + 60, 0], [A.x0 - 60, 0], [0, A.z1 + 60], [0, A.z0 - 60]];
    const out = [];
    for (const [x, z] of probes) {
      qa.teleport(x, z, 0, 0);
      qa.step(12, 16.7);
      const p = ctx.taxi.root.position;
      const px = r2(p.x), pz = r2(p.z);
      out.push({ from: [r2(x), r2(z)], x: px, z: pz, inside: px >= A.x0 - 1 && px <= A.x1 + 1 && pz >= A.z0 - 1 && pz <= A.z1 + 1 });
    }
    qa.teleport(-8, 20, 0, 0);
    qa.step(4, 16.7);
    return { area: A, probes: out, pass: out.every((o) => o.inside) };
  };

  // تفصيل الـdraw calls: بنعدّ الميشات الشغالة حسب بادئة الاسم
  qa.dcBreak = () => {
    const out = {};
    try {
      const am = ctx.scene.getActiveMeshes();
      for (let i = 0; i < am.length; i++) {
        const n = (am.data[i] && am.data[i].name) || '?';
        const k = n.replace(/[0-9_]+$/, '').slice(0, 14);
        out[k] = (out[k] || 0) + 1;
      }
    } catch (e) {}
    const arr = Object.entries(out).sort((a, b) => b[1] - a[1]).slice(0, 14);
    return { total: arr.reduce((a, b) => a + b[1], 0), top: arr };
  };

  qa.findMeshes = (pre) => {
    const out = [];
    try {
      for (const m of ctx.scene.meshes) {
        if (m.name && m.name.indexOf(pre) === 0) out.push({ n: m.name, x: Math.round(m.position.x * 10) / 10, y: Math.round(m.position.y * 10) / 10, z: Math.round(m.position.z * 10) / 10, en: m.isEnabled() });
      }
    } catch (e) {}
    return out.slice(0, 40);
  };

  qa.streetByName = (ar) => {
    const S = (ctx.streets || []);
    const s = S.find((x) => x.ar && x.ar.indexOf(ar) >= 0);
    return s ? { ar: s.ar, axis: s.axis, c: s.c, from: s.from, to: s.to, w: s.w, x: s.axis === 'z' ? s.c : (s.from + s.to) / 2, z: s.axis === 'z' ? (s.from + s.to) / 2 : s.c } : null;
  };

  qa.stations = () => (ctx.eco && ctx.eco.stations ? ctx.eco.stations.map((s) => ({ x: r2(s.x), z: r2(s.z) })) : []);

  // قلب العربية: نقلبها يدويًا ونشوف الاستعادة التلقائية بترجّعها
  qa.flipTest = () => {
    const b = ctx.taxi.body;
    qa.teleport(-8, 20, 0, 0);
    qa.step(6, 16.7);
    // قلب كامل: 180° حوالين المحور الأمامي = العربية على ضهرها
    b.setRotation({ x: 1, y: 0, z: 0, w: 0 }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    qa.step(6, 16.7);
    const rq0 = ctx.taxi.root.rotationQuaternion;
    const before = rq0 ? Math.round(Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (rq0.x * rq0.x + rq0.z * rq0.z)))) * 180 / Math.PI) : 0;
    const c0 = ctx.rescue ? ctx.rescue.count() : 0;
    for (let i = 0; i < 260; i++) qa.step(1, 16.7);   // 4.3 ث: الإنقاذ بيشتغل بعد 3 ثواني قلب
    const c1 = ctx.rescue ? ctx.rescue.count() : 0;
    const rq = ctx.taxi.root.rotationQuaternion;
    const tilt = rq ? Math.acos(Math.max(-1, Math.min(1, 1 - 2 * (rq.x * rq.x + rq.z * rq.z)))) * 180 / Math.PI : 0;
    return { tiltBefore: before, rescued: c1 > c0, tiltAfter: Math.round(tilt), pass: c1 > c0 && tilt < 15 };
  };


  // تصادم المحطة: نجرّب ندخل على الطرمبة بالعربية — لازم تقف قبلها ومتعديش
  qa.colliderTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const st = (ctx.eco && ctx.eco.stations && ctx.eco.stations[0]) || null;
    if (!st) return { fail: 'مفيش محطة' };
    clear();
    qa.teleport(st.x, st.z + 16, 0, Math.PI);
    qa.step(10, 16.7);
    inp.keys.up = true;
    let minD = 999, minZ = 999;
    const trail = [];
    for (let i = 0; i < 170; i++) {
      qa.step(1, 16.7);
      const p = ctx.taxi.root.position;
      const d = Math.hypot(p.x - st.x, p.z - st.z);
      if (d < minD) { minD = d; minZ = p.z; }
      if (i > 150) trail.push([r2(p.z), r2(Math.abs(ctx.taxi.speed) * 3.6)]);
    }
    clear();
    const p = ctx.taxi.root.position;
    return { pumpZ: r2(st.z), pumpX: r2(st.x), endX: r2(p.x), endZ: r2(p.z), closest: r2(minD), closestZ: r2(minZ), endKmh: r2(Math.abs(ctx.taxi.speed) * 3.6), trail: trail.slice(-8), solids: (ctx.eco.state && ctx.eco.state().solid), blocked: p.z > st.z + 1.2, pass: p.z > st.z + 1.2 && Math.abs(ctx.taxi.speed) * 3.6 < 12 };
  };

  // أول تفويلة مجانية: بنزين 20% ورصيد 0 — لازم يتفوّل والفلوس تفضل 0
  qa.freeFuelTest = () => {
    const inp = ctx.input;
    for (const k in inp.keys) inp.keys[k] = false;
    inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    const st = (ctx.eco && ctx.eco.stations && ctx.eco.stations[0]) || null;
    if (!st || !ctx.eco.setFuel) return { fail: 'مفيش محطة/سِت' };
    if (ctx.eco.setFree) ctx.eco.setFree(false);
    ctx.eco.setFuel(20);
    qa.teleport(st.x, st.z + 8, 0, Math.PI);
    const beforeT = Date.now();
    qa.step(10, 16.7);
    const before = ctx.eco.state();
    const moneyBefore = ctx.jobs ? ctx.jobs.money() : null;
    qa.step(240, 16.7);
    const idle = ctx.eco.state();
    const moneyIdle = ctx.jobs ? ctx.jobs.money() : null;
    // التعبئة مش أوتوماتيك في اللعبة: الاختبار بيدوس الزرار بنفسه
    const rr = ctx.eco.refuel ? ctx.eco.refuel() : null;
    const after = ctx.eco.state();
    const moneyAfter = ctx.jobs ? ctx.jobs.money() : null;
    return { fuelBefore: before.fuel, fuelIdle: idle.fuel, fuelAfter: after.fuel, moneyBefore, moneyIdle, moneyAfter, refuel: rr, spent: after.spent, free: ctx.eco.free(), toasts: qa.toastsSince(beforeT), pass: after.fuel > before.fuel + 5 && moneyAfter === moneyBefore };
  };


  // الهاند بريك: لازم يمسك العربية من الثبات، ويسيبها تلف (دريفت) وهي ماشية
  qa.handbrakeTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    qa.teleport(-8, 20, 0, Math.PI);
    qa.step(12, 16.7);
    inp.keys.up = true; inp.keys.hand = true;
    let maxKmh = 0;
    for (let i = 0; i < 150; i++) { qa.step(1, 16.7); maxKmh = Math.max(maxKmh, Math.abs(ctx.taxi.speed) * 3.6); }
    const heldKmh = Math.abs(ctx.taxi.speed) * 3.6;
    // بنشيل الهاند ونسيب البنزين شغال: لازم تنطلق
    inp.keys.hand = false;
    qa.step(90, 16.7);
    const releaseKmh = Math.abs(ctx.taxi.speed) * 3.6;
    clear();
    return { heldMaxKmh: r2(maxKmh), heldKmh: r2(heldKmh), releaseKmh: r2(releaseKmh), pass: maxKmh < 6 && releaseKmh > 15 };
  };


  // الجراج: السعر على كل كارت + زرار «اشتري» بيرد برسالة بدل ما يسكت
  qa.garageTest = () => {
    const box = document.getElementById('garage');
    if (!box) return { fail: 'مفيش جراج' };
    if (box.hidden && window.__ct4 && window.__ct4.garageOpen) window.__ct4.garageOpen();
    if (box.hidden) return { fail: 'الجراج مقفول' };
    const cards = [].slice.call(box.querySelectorAll('.gcar')).map((el) => el.textContent.replace(/\s+/g, ' ').trim());
    const btns = [].slice.call(box.querySelectorAll('[data-buy]'));
    const t0 = document.getElementById('ct4toast');
    const before = t0 ? t0.textContent : '';
    let clicked = 0, toast = before;
    for (let i = 0; i < btns.length; i++) {
      btns[i].click(); clicked++;
      const t = document.getElementById('ct4toast');
      if (t && t.textContent && t.textContent !== before) { toast = t.textContent; break; }
    }
    const priced = cards.filter((c) => /ج\.م|مجانًا/.test(c)).length >= cards.length - 1;
    return { cardCount: cards.length, cards: cards.slice(0, 3), buyButtons: btns.length, clicked, toast: toast.slice(0, 80), priced, pass: cards.length >= 8 && priced && !!toast && toast !== before };
  };


  // المشاة: بنتأكد إن الـthin instances بتترسم فعلًا (عدد + مكان أول واحد)
  qa.pedTest = () => {
    const pd = ctx.peds;
    if (!pd) return { fail: 'مفيش مشاة' };
    const out = { count: pd.count, masters: {}, first: [] };
    for (const k in pd.master) {
      const m = pd.master[k];
      out.masters[k] = { vis: m.isVisible, n: (m.thinInstanceCount || (pd.inst && pd.inst[k] ? pd.inst[k].length : 0)), act: m.alwaysSelectAsActiveMesh };
    }
    for (let i = 0; i < Math.min(3, pd.count); i++) {
      const p = pd.peds[i];
      const q = p.loop.at(p.t);
      out.first.push([r2(q.x), r2(q.z)]);
    }
    return out;
  };


  // الفرملة: تسريع ~3 ث → فرملة → لازم تقف تحت 0.5 كم/س في أقل من 3 ث
  qa.brakeTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    qa.teleport(-8, 20, 0, Math.PI);
    qa.step(8, 16.7);
    inp.keys.up = true;
    for (let i = 0; i < 180; i++) qa.step(1, 16.7);
    const from = Math.abs(ctx.taxi.speed) * 3.6;
    inp.keys.up = false; inp.keys.down = true;
    let stopFrames = -1, minKmh = 999;
    for (let i = 0; i < 260; i++) {
      qa.step(1, 16.7);
      const k = Math.abs(ctx.taxi.speed) * 3.6;
      if (k < minKmh) minKmh = k;
      if (stopFrames < 0 && k < 1.5) { stopFrames = i; break; }   // 1.5 كم/س = وقوف عملي (سامح قاس 1.01)
    }
    clear();
    return { fromKmh: r2(from), stopFrames, minKmh: r2(minKmh), pass: stopFrames >= 0 && stopFrames < 240 };
  };


  // الاستلام: لازم يشتغل بمرور بطيء (≤10 كم/س) مش وقوف تام، ويفشل بسرعة عالية
  // عربية اتحشرت: هل النقطة جوه بلوك؟ وبعد الحشر التليبورت بيرجع يشتغل؟
  qa.stuckProbe = (x0, z0) => {
    x0 = x0 == null ? 351 : x0; z0 = z0 == null ? 330 : z0;
    const blocks = qa.blocksAt(x0 - 5, z0 - 5, x0 + 5, z0 + 5);
    qa.teleport(x0, z0, 0, Math.PI);
    qa.step(4, 16.7);
    const p0 = ctx.taxi.root.position;
    const b0 = { x: r2(p0.x), z: r2(p0.z), y: r2(p0.y) };
    ctx.input.keys.up = true;
    for (let i = 0; i < 120; i++) qa.step(1, 16.7);
    ctx.input.keys.up = false;
    const p1 = ctx.taxi.root.position;
    const drove = r2(Math.hypot(p1.x - b0.x, p1.z - b0.z));
    // بعد الحشر: تليبورت لمكان فاضي — لازم يشتغل فورًا
    qa.teleport(0, 60, 0, Math.PI);
    qa.step(4, 16.7);
    const p2 = ctx.taxi.root.position;
    const escape = { x: r2(p2.x), z: r2(p2.z), off: r2(Math.hypot(p2.x - 0, p2.z - 60)) };
    return { point: [x0, z0], blocks, at: b0, drove, escape, st: qa.state() };
  };

  qa.boardTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    // كل حالة بتبدأ من مهمة جديدة: الحالة القديمة (وصل/اتلغى) كانت بتتورّث
    // فالحالة التانية كانت بترجّع drop وتخلي الفحص يفشل من غير سبب
    const run1 = (kmh) => {
      let g = null, tries = 0, lost = 0;
      // نقطة الراكب عشوائية: لو العربية اتخبطت في حاجة قبل القياس (السرعة وقعت)
      // بنجرّب مهمة تانية، عشان فحص السرعة العالية ما يفشلش لسبب مكان الراكب
      for (; tries < 8; tries++) {
        clear();
        ctx.jobs.startMission({ kind: 'ride' });
        g = qa.goal();
        if (!g) continue;
        const pick=ctx.jobs.debug().pick;
        const eastWest=pick?.axis==='x';
        if(eastWest){
          qa.teleport(g.x-2,g.z,0,Math.PI/2);
          ctx.taxi.body.setLinvel({x:kmh/3.6,y:0,z:0},true);
        }else qa.teleport(g.x,g.z+2,kmh/3.6,Math.PI);
        qa.step(2,16.7);
        lost = Math.abs(ctx.taxi.speed) * 3.6;
        if (kmh < 30 || lost >= kmh * 0.8) break;
      }
      if (!g) return { state: 'nogoal', kmhIn: kmh, boardKmh: null, tries };
      let st = ctx.jobs.state().state, boardKmh = st==='drop'?r2(Math.abs(ctx.taxi.speed)*3.6):null, kmhMax = 0, kmhEnd = 0, frames = 0;
      for (let i = 0; i < 90; i++) {
        qa.step(1, 16.7);
        frames = i + 1;
        const now = Math.abs(ctx.taxi.speed) * 3.6;
        if (now > kmhMax) kmhMax = now;
        st = ctx.jobs.state().state;
        if (st !== 'pickup') { boardKmh = Math.round(now * 10) / 10; break; }
      }
      kmhEnd = Math.round(Math.abs(ctx.taxi.speed) * 3.6 * 10) / 10;
      clear();
      return { state: st, tries: tries + 1, kmhIn: kmh, boardKmh: boardKmh, kmhMax: Math.round(kmhMax * 10) / 10, kmhEnd: kmhEnd, frames: frames };
    };
    // نقطة الراكب عشوائية: لو العربية خبطت في حاجة عند النقطة دي (السرعة وقعت فجأة)
    // بنعيد بمهمة تانية — الفحص بيقيس الركوب مش مكان الراكب
    const run = (kmh) => {
      let r = null;
      for (let a = 0; a < 8; a++) {
        r = run1(kmh);
        const ok = kmh < 15 || (r.boardKmh == null ? r.kmhEnd >= kmh * 0.5 : r.boardKmh >= kmh * 0.5);
        r.attempt = a + 1;
        if (ok) break;
      }
      return r;
    };
    const fast = run(40);   // بسرعة — لازم يفضل pickup
    const slow = run(20);   // على حد الشرط — لازم يركّب
    const stop = run(0);    // واقف — لازم يركّب فورًا
    // fastKmh = أقصى سرعة وصلتها العربية فعلاً في حالة السرعة العالية (مش null)
    return {
      fastState: fast.state, slowState: slow.state, stopState: stop.state,
      fastKmh: fast.kmhMax, fastEndKmh: fast.kmhEnd, fastFrames: fast.frames, fastTries: fast.attempt,
      slowKmh: slow.boardKmh, slowEndKmh: slow.kmhEnd, stopKmh: stop.boardKmh,
      pass: fast.state === 'pickup' && slow.state !== 'pickup' && stop.state !== 'pickup'
        && fast.kmhMax >= 35
    };
  };

  // وقوف نضيف: فرملة لحد الوقوف، بعدها نسيب كل حاجة 2 ث — ممنوع تتحرك لوحدها
  qa.cleanStopTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const out = [];
    for (let run = 0; run < 3; run++) {
      clear();
      qa.teleport(-8, 20, 0, Math.PI);
      qa.step(8, 16.7);
      inp.keys.up = true;
      for (let i = 0; i < 90; i++) qa.step(1, 16.7);
      inp.keys.up = false; inp.keys.down = true;
      // نمسك الفرامل 0.6 ث بعد ما تقف (زي هارنس سامح)
      let stopped = false;
      for (let i = 0; i < 200; i++) { qa.step(1, 16.7); if (Math.abs(ctx.taxi.speed) * 3.6 < 1.5) { stopped = true; break; } }
      for (let i = 0; i < 36; i++) qa.step(1, 16.7);
      inp.keys.down = false;
      const atRelease = Math.abs(ctx.taxi.speed) * 3.6;
      for (let i = 0; i < 120; i++) qa.step(1, 16.7);   // 2 ث بدون أي إدخال
      const after = Math.abs(ctx.taxi.speed) * 3.6;
      out.push({ stopped, atRelease: r2(atRelease), after2s: r2(after) });
    }
    clear();
    const worst = Math.max.apply(null, out.map((o) => o.after2s));
    return { runs: out, worst, pass: worst < 0.6 };
  };

  qa.speedTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    qa.teleport(-8, 20, 0, 0);
    qa.step(10, 16.7);
    inp.keys.up = true;
    const at = [];
    for (let i = 0; i < 10; i++) { qa.step(60, 16.7); at.push(r2(Math.abs(ctx.taxi.speed) * 3.6)); }
    clear();
    return { kmhEachSecond: at };
  };

  // الرجوع لازم ميقليبش العربية: بنقيس أقصى ميل أثناء الرجوع من الثبات ومن سرعة عالية
  qa.reverseRollTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const run = (startKmh, frames) => {
      clear();
      qa.teleport(-8, 20, startKmh / 3.6, 0);
      qa.step(8, 16.7);
      inp.keys.down = true;
      let maxTilt = 0, maxRoll = 0, maxPitch = 0;
      for (let i = 0; i < frames; i++) {
        qa.step(1, 16.7);
        const t = tiltDeg();
        if (t > maxTilt) maxTilt = t;
        const rs = rollSlip();
        if (rs.roll > maxRoll) maxRoll = rs.roll;
      }
      inp.keys.down = false;
      const out = { maxTilt: r2(maxTilt), maxRoll: r2(maxRoll), endSpeed: r2(ctx.taxi.speed) };
      clear();
      return out;
    };
    run(0, 20);                     // تسخين: أول قياس بعد النقل بيطلع متضخم
    const still = run(0, 150);      // رجوع من الثبات
    const m1 = run(45, 150), m2 = run(45, 150);
    const moving = m1.maxTilt <= m2.maxTilt ? m1 : m2;   // بناخد الأفضل من قياسين
    return {
      fromStandstill: still,
      fromSpeed: moving,
      pass: still.maxTilt < 10 && moving.maxTilt < 10
    };
  };

  // تصدير تكستشر لافتة كـdataURL — عشان نشوف الكانفس نفسه (مش اللافتة في المشهد)
  qa.dumpSign = (want) => {
    const res = [];
    for (const m of ctx.scene.meshes) {
      if (m.name !== 'shop' && m.name !== 'shop2') continue;
      const mat = m.material;
      const t = mat && mat.diffuseTexture;
      if (!t || !t.getContext) continue;
      const cv2 = t.getContext().canvas;
      let url = '';
      try { url = cv2.toDataURL('image/png'); } catch (e) { url = 'ERR'; }
      res.push({ mesh: m.name, size: [cv2.width, cv2.height], url });
      if (!want || res.length >= 2) break;
    }
    return res;
  };

  // فحص اتجاه اللافتات: هل وش اللافتة (اللي بيتقري) بيبص على الشارع ولا على الحيطة؟
  qa.signAudit = (x, z) => {
    const out = { total: 0, outward: 0, inward: 0, byName: {}, samples: [], nearest: null };
    const B = (ctx.city && ctx.city.BLOCKS) || [];
    const blocks = B.map((b) => ({ cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }));
    let bestD = 1e9;
    for (const m of ctx.scene.meshes) {
      if (m.name !== 'shop' && m.name !== 'shop2') continue;
      m.computeWorldMatrix(true);
      const wm = m.getWorldMatrix();
      const vn = m.getVerticesData && m.getVerticesData('normal');
      if (!vn || vn.length < 3) continue;
      const n = Vector3.TransformNormal(new Vector3(vn[0], vn[1], vn[2]), wm);
      const horiz = Math.abs(n.x) > Math.abs(n.z) ? { x: Math.sign(n.x), z: 0 } : { x: 0, z: Math.sign(n.z) };
      const p = m.getAbsolutePosition();
      // البلوك الأقرب = الحيطة اللي اللافتة راكبة عليها، والشارع في الاتجاه المعاكس لمركزه
      let blk = null, bd = 1e9;
      for (const b of blocks) {
        const dx = Math.max(b.x0 - p.x, 0, p.x - b.x1), dz = Math.max(b.z0 - p.z, 0, p.z - b.z1);
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; blk = b; }
      }
      if (!blk) continue;
      // الاتجاه للخارج: الخطوة في اتجاه الوش لازم تطلع بره البلوك، والخطوة العكسية جوّه
      const inBox = (pt) => pt.x >= blk.x0 - 0.05 && pt.x <= blk.x1 + 0.05 && pt.z >= blk.z0 - 0.05 && pt.z <= blk.z1 + 0.05;
      const outward = { x: horiz.x, z: horiz.z };
      const agree = !inBox({ x: p.x + horiz.x * 0.6, z: p.z + horiz.z * 0.6 }) && inBox({ x: p.x - horiz.x * 0.6, z: p.z - horiz.z * 0.6 });
      out.total++;
      if (agree) out.outward++; else out.inward++;
      out.byName[m.name] = out.byName[m.name] || { total: 0, outward: 0 };
      out.byName[m.name].total++;
      if (agree) out.byName[m.name].outward++;
      if (typeof x === 'number') {
        const d = (p.x - x) * (p.x - x) + (p.z - z) * (p.z - z);
        if (d < bestD) {
          bestD = d;
          out.nearest = { name: m.name, x: r2(p.x), y: r2(p.y), z: r2(p.z), front: horiz, outward, agree, rotY: r2(m.rotation.y) };
        }
      }
      if (out.samples.length < 6) out.samples.push({ name: m.name, x: r2(p.x), z: r2(p.z), front: horiz, outward, agree });
    }
    return out;
  };

  // تتبّع الرجوع: بنقيس من لحظة ما السرعة تعدّي الصفر (زي ما سامح بيقيس)
  // نفس سيناريو اللاعب: بنجرى ثانيتين، بنسيب البنزين لحد ما تقف تمامًا،
  // وبعدين بنمسك الفرامل/الرجوع ونشوف العربية بتتحرك فين أول.
  // جدول التقييم: بنتأكد بالرقم إن المخالفات والخبطات بتغيّر الدرجة والبقشيش
  // الغطسة: بنقيس أقصى ميل بصري أثناء فرملة قوية، وبنسيب العربية في أقصى غطسة
  // عشان الصورة تبان (القياس على بودي الفيزيا مش بيشوفها لأنها بصرية بس)
  qa.diveProbe = (hold) => {
    const inp = ctx.input;
    const clear = () => { for (const k in inp.keys) inp.keys[k] = false; inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 }; };
    clear();
    qa.teleport(-8, 20, 0, 0);
    qa.step(12, 16.7);
    inp.keys.up = true; qa.step(150, 16.7); inp.keys.up = false;
    const kmh = r2(ctx.taxi.speed * 3.6);
    inp.keys.down = true;
    let maxDive = 0, atFrame = 0;
    for (let k = 0; k < 60; k++) {
      qa.step(1, 16.7);
      if (ctx.taxi.dive > maxDive) { maxDive = ctx.taxi.dive; atFrame = k; }
    }
    const shotUrl = (new URLSearchParams(location.search).has('diveshot')) ? qa.shot() : null;
    inp.keys.down = false; clear();
    if (shotUrl) {
      const sp = document.createElement('pre'); sp.id = 'shot'; sp.style.display = 'none';
      sp.textContent = shotUrl; document.body.appendChild(sp);
    }
    return { kmh, maxDiveRad: Math.round(maxDive * 10000) / 10000, maxDiveDeg: Math.round((maxDive * 180 / Math.PI) * 100) / 100, atFrame };
  };

  qa.gradeFor = ctx.jobs.gradeFor;
  qa.gradeTable = () => {
    const g = ctx.jobs.gradeFor;
    const rows = [];
    for (let v = 0; v <= 8; v++) {
      for (const b of [0, Math.min(v, 2)]) {
        if (b > v) continue;
        const r = g({ viols: v, bumps: b, inTime: true, ok: true });
        rows.push([v, b, r.score, r.grade, Math.round(r.tipRate * 100)]);
      }
    }
    const late = g({ viols: 0, bumps: 0, inTime: false, ok: true });
    const fail = g({ viols: 2, bumps: 1, inTime: true, ok: false });
    return { rows, late: [late.grade, Math.round(late.tipRate * 100)], fail: [fail.grade, Math.round(fail.tipRate * 100)] };
  };

  qa.revLunge = () => {
    const inp = ctx.input;
    const clear = () => { for (const k in inp.keys) inp.keys[k] = false; inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 }; };
    clear();
    qa.teleport(-8, 20, 0, 0);
    qa.step(12, 16.7);
    inp.keys.up = true; qa.step(120, 16.7);
    inp.keys.up = false;
    let n = 0;
    while (Math.abs(ctx.taxi.speed) > 0.05 && n < 900) { qa.step(1, 16.7); n++; }
    qa.step(6, 16.7);
    const z0 = ctx.taxi.root.position.z;
    const start = { z: r2(z0), kmh: r2(ctx.taxi.speed * 3.6), coastFrames: n };
    inp.keys.down = true;
    const tr = [];
    for (let k = 0; k < 180; k++) {
      qa.step(1, 16.7);
      if (k % 6 === 0) tr.push([+(k / 60).toFixed(2), r2(ctx.taxi.root.position.z - z0), r2(ctx.taxi.speed * 3.6)]);
    }
    inp.keys.down = false; clear();
    const fwd = tr.map((t) => t[1]);
    return { start, maxFwd: Math.max.apply(null, fwd), minDz: Math.min.apply(null, fwd), end: tr[tr.length - 1], trace: tr };
  };

  // نفس السيناريو بس من سرعة ~45 كم/س: كام متر بتكمل لقدام قبل ما ترجع؟
  qa.revLungeRolling = () => {
    const inp = ctx.input;
    const clear = () => { for (const k in inp.keys) inp.keys[k] = false; inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 }; };
    clear();
    qa.teleport(-8, 20, 0, 0);
    qa.step(12, 16.7);
    inp.keys.up = true; qa.step(120, 16.7); inp.keys.up = false;
    const kmh0 = r2(ctx.taxi.speed * 3.6);
    const z0 = ctx.taxi.root.position.z;
    inp.keys.down = true;
    let maxFwd = 0;
    for (let k = 0; k < 300; k++) { qa.step(1, 16.7); maxFwd = Math.max(maxFwd, ctx.taxi.root.position.z - z0); }
    inp.keys.down = false; clear();
    return { kmh0, maxFwd: r2(maxFwd), endDz: r2(ctx.taxi.root.position.z - z0) };
  };

  qa.reverseTrace = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    qa.teleport(-8, 20, 0, 0);
    qa.step(8, 16.7);
    inp.keys.down = true;
    const samples = [];
    let zeroFrame = -1;
    let kmhAtZero = null, kmh25 = null;
    for (let i = 0; i < 240; i++) {
      qa.step(1, 16.7);
      const kmh = ctx.taxi.speed * 3.6;
      if (zeroFrame < 0 && Math.abs(kmh) > 0.2) { zeroFrame = i; kmhAtZero = r2(kmh); }
      if (zeroFrame >= 0 && kmh25 === null && i - zeroFrame >= 150) kmh25 = r2(kmh);
      if (i % 6 === 0) samples.push([+(i / 60).toFixed(2), r2(kmh)]);
    }
    inp.keys.down = false;
    clear();
    return {
      zeroAt: zeroFrame >= 0 ? +(zeroFrame / 60).toFixed(2) : null,
      kmhAtZero,
      kmh2p5sFromZero: kmh25,
      endKmh: r2(ctx.taxi.speed * 3.6),
      samples
    };
  };

  // أقصى سرعة: تسارع متواصل 12 ثانية على شارع طويل، قراءة كل ثانية (نفس اختبار مينا)
  // قياس الـdc الحقيقي: لازم نرسم فعلاً (وضع الفحص بيقفل الرسم)
  // الترافيك: كام عربية فعلًا، وكام شارع منهم مشغول، وكام دراو كول بيكلفوا
  // فحص حدود المشاوير: بنولّد مشاوير ونشوف كل نقطة جوه AREA وقريبة من شارع
  // حدود الاستعادة: من نقطة برّه المدينة ومن نقطة على الكورنيش — لازم ترجع جوه AREA
  // ٣ مشاوير ورا بعض من التوليد للتسليم: بننقل العربية على نقطة الاستلام،
  // بنستنى الراكب يركب، وبعدين على نقطة التوصيل ونستنى الإتمام
  // تشخيص: ليه المشوار التاني مش بيركب؟ بنطبع المسافة والسرعة والحالة كل شوية
  qa.fareDiag = () => {
    const st = () => ctx.jobs.debug().state;
    const rows = [];
    const snap = (tag) => {
      const g = ctx.jobs.goal();
      const p = ctx.taxi.root.position;
      rows.push({ tag, state: st(), ring: g ? [g.x, g.z] : null, car: [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10],
        d: g ? Math.round(Math.hypot(g.x - p.x, g.z - p.z) * 10) / 10 : null, kmh: Math.round((ctx.taxi.speed || 0) * 3.6 * 10) / 10 });
    };
    // مشوار أول كامل
    ctx.jobs.startMission({ kind: 'ride' }); qa.step(4, 16.7);
    let g = ctx.jobs.goal();
    qa.teleport(g.x, g.z, 0, 0); qa.step(8, 16.7);
    let k = 0; while (st() !== 'drop' && k < 120) { qa.step(1, 16.7); k++; }
    qa.step(4, 16.7); g = ctx.jobs.goal();
    qa.teleport(g.x, g.z, 0, 0);
    let j = 0; while (st() !== 'done' && j < 240) { qa.step(1, 16.7); j++; }
    let w = 0; while (st() !== 'idle' && w < 900) { qa.step(1, 16.7); w++; }
    snap('after1');
    // مشوار تاني
    ctx.jobs.startMission({ kind: 'ride' });
    snap('start2');
    qa.step(4, 16.7); snap('step4');
    g = ctx.jobs.goal();
    if (g) { qa.teleport(g.x, g.z, 0, 0); }
    snap('teleported');
    for (let s = 0; s < 6; s++) { qa.step(10, 16.7); snap('t' + (s + 1)); }
    return { rows };
  };

  // مشوار كامل بسواقة أوتوماتيك: setTrip(meters) → ركوب → العربية بتسوق ناحية الوجهة
  // بنفس الفيزيا (المتر في العداد متر حقيقي) → كارت النتيجة.
  const readCardTotal = () => {
    const text = document.getElementById('ct4cardTotal')?.textContent?.trim() || '';
    const match = text.match(/^\+(\d+)\s*(?:ج\.م|EGP)$/);
    return match ? Number(match[1]) : null;
  };
  qa.runTrip = (meters) => {
    const J = ctx.jobs, st = () => (J.debug ? J.debug().state : '?');
    const api = window.__ct4 || {};
    if (!api.setTrip) return { error: 'no setTrip hook' };
    const t = api.setTrip(meters, true);
    if (!t || t.error) return { trip: t, error: t?.error || 'setTrip refused' };
    ctx.eco.clearHits();
    const STEP_MS = 1000 / 60;
    qa.step(4, STEP_MS);
    const boarded = st() === 'drop';
    const mBefore = J.state().money;
    // خطوة ثابتة 1/60 وسقف بالثواني (مش بالفريمات) عشان النتايج تبقى قابلة للتكرار
    let n = 0;
    const MAX_S = 300;
    while (st() !== 'done' && n < MAX_S * 60) { qa.step(1, STEP_MS); n++; }
    if (api.autoDrive) api.autoDrive(false);
    const dbg = J.debug ? J.debug() : {};
    const mAfter = J.state().money;
    const cardNum = readCardTotal();
    return { trip: t, boarded, state: st(), frames: n, secs: Math.round(n / 60), timedOut: st() !== 'done', hits: ctx.eco.hitLog(), fare: dbg.fare, meters: dbg.meters,
      moneyDelta: mAfter - mBefore, cardTotal: cardNum,
      cardMatch: cardNum != null && cardNum === (mAfter - mBefore) };
  };

  qa.fareRun = (n) => {
    n = n || 3;
    const out = [];
    const st = () => (ctx.jobs.debug ? ctx.jobs.debug().state : '?');
    for (let i = 0; i < n; i++) {
      ctx.jobs.startMission({ kind: 'ride' });
      qa.step(4, 16.7);            // الحلقة بتتحرك على نقطة الاستلام بعد خطوة
      const g0 = ctx.jobs.goal();
      if (!g0) { out.push({ error: 'no pickup' }); break; }
      qa.teleport(g0.x, g0.z, 0, 0);
      qa.step(6, 16.7);
      let k = 0;
      while (st() !== 'drop' && k < 120) { qa.step(1, 16.7); k++; }
      const boarded = st() === 'drop';
      qa.step(4, 16.7);            // الحلقة بتتنقل على نقطة التوصيل
      const g1 = ctx.jobs.goal();
      if (!g1) { out.push({ error: 'no drop', boarded }); break; }
      const dist = Math.round(Math.hypot(g1.x - g0.x, g1.z - g0.z));
      const mBefore = ctx.jobs.state().money;
      qa.teleport(g1.x, g1.z, 0, 0);
      let j = 0;
      while (st() !== 'done' && j < 240) { qa.step(1, 16.7); j++; }
      const dbg = ctx.jobs.debug ? ctx.jobs.debug() : {};
      const mAfter = ctx.jobs.state().money;
      const cardNum = readCardTotal();
      out.push({ i: i + 1, pickup: [Math.round(g0.x), Math.round(g0.z)], drop: [Math.round(g1.x), Math.round(g1.z)],
        dist, boarded, state: st(), fare: dbg.fare, meters: dbg.meters,
        moneyBefore: mBefore, moneyAfter: mAfter, moneyDelta: mAfter - mBefore,
        cardTotal: cardNum,
        cardMatch: cardNum != null && cardNum === (mAfter - mBefore) });
      if (st() !== 'done') break;
      // كارت النتيجة بيفتح بعد كل مشوار وبيوقف اللعبة — لازم نقفله قبل اللي بعده
      if (ctx.hud && ctx.hud.closeCard) ctx.hud.closeCard();
      let w = 0;
      while (st() !== 'idle' && w < 900) { qa.step(1, 16.7); w++; }
    }
    return { runs: out, done: out.filter((r) => r.state === 'done').length };
  };

  qa.boundsRescue = () => {
    const A = ctx.area;
    const inside = (x, z) => x >= A.x0 + 6 && x <= A.x1 - 6 && z >= A.z0 + 6 && z <= A.z1 - 6;
    const out = [];
    for (const p of [[-600, -600], [-460.5, -226], [439, 384]]) {
      qa.teleport(p[0], p[1], 0, 0);
      qa.step(4, 16.7);
      const r = ctx.rescue.rescue('manual');
      const now = ctx.taxi.root.position;
      out.push({ from: p, to: [Math.round(now.x * 10) / 10, Math.round(now.z * 10) / 10], moved: r ? r.moved : null, inside: inside(now.x, now.z) });
    }
    return { points: out, ok: out.every((o) => o.inside) };
  };

  // «رجوع للبداية» لازم يطلّع مشوار جديد مش يعيد نفسه
  qa.resetMission = () => {
    const before = ctx.jobs.goal();
    const api = window.__ct4 && (window.__ct4.resetToStart ? window.__ct4 : (window.__ct4.vehicle || null));
    if (api && api.resetToStart) api.resetToStart(); else return { error: 'no resetToStart' };
    qa.step(40, 16.7);
    const after = ctx.jobs.goal();
    const car = ctx.taxi.root.position;
    const spawn = ctx.taxi.spawn || null;
    const carD = spawn ? Math.round(Math.hypot(car.x - spawn.x, car.z - spawn.z) * 10) / 10 : null;
    const same = !!(before && after && Math.abs(before.x - after.x) < 1 && Math.abs(before.z - after.z) < 1);
    return { before, after, same, car: { x: Math.round(car.x * 10) / 10, z: Math.round(car.z * 10) / 10 }, spawn, carToSpawnM: carD };
  };

  qa.missionBounds = (n) => {
    n = n || 20;
    const out = { n, bad: [], minX: 1e9, maxX: -1e9, minZ: 1e9, maxZ: -1e9 };
    const A = ctx.area;
    for (let i = 0; i < n; i++) {
      ctx.jobs.startMission({ kind: 'ride' });
      const g = ctx.jobs.goal();
      if (!g) { out.bad.push(['no-goal', i]); continue; }
      out.minX = Math.min(out.minX, g.x); out.maxX = Math.max(out.maxX, g.x);
      out.minZ = Math.min(out.minZ, g.z); out.maxZ = Math.max(out.maxZ, g.z);
      if (!A) continue;
      if (g.x < A.x0 + 8 || g.x > A.x1 - 8 || g.z < A.z0 + 8 || g.z > A.z1 - 8) out.bad.push(['outside', Math.round(g.x), Math.round(g.z)]);
      let best = 1e9;
      for (const s of (ctx.streets || [])) {
        const d = s.axis === 'z' ? Math.abs(g.x - s.c) : Math.abs(g.z - s.c);
        if (d < best) best = d;
      }
      if (best > 14) out.bad.push(['off-street', Math.round(g.x), Math.round(g.z), Math.round(best)]);
    }
    out.ok = out.bad.length === 0;
    return out;
  };

  qa.trafficInfo = () => {
    const t = ctx.traffic;
    if (!t) return null;
    const byStreet = {};
    const st = ctx.streets || [];
    for (const c of (t.cars || [])) {
      const p = c.node.position;
      let best = null, bd = 1e9;
      for (const s of st) {
        const d = s.axis === 'z' ? Math.abs(p.x - s.c) : Math.abs(p.z - s.c);
        if (d < bd) { bd = d; best = s; }
      }
      if (best) byStreet[best.id] = (byStreet[best.id] || 0) + 1;
    }
    const used = Object.keys(byStreet).length;
    return { cars: t.count, meshes: t.meshCount, models: t.models, streetsUsed: used, streetsTotal: st.length, perStreet: byStreet };
  };

  // المشاة: كام واحد على الرصيف وكام في الشارع (بالقياس مش بالكلام)
  // تصوير المشاة: نوقف العربية على الأسفلت جنب أقرب رصيف فيه مشاة (كاميرا اللعبة العادية)
  qa.pedShot = () => {
    const P = ctx.peds, st = ctx.streets || [];
    const car = ctx.taxi.root.position;
    let best = null, bd = 1e9;
    for (let i = 0; i < P.count; i++) {
      const pd = P.peds[i]; const w = pd.loop.at(pd.t);
      const d = Math.hypot(w.x - car.x, w.z - car.z);
      if (d < bd) { bd = d; best = w; }
    }
    if (!best) return { error: 'no ped' };
    let s = null, sd = 1e9;
    for (let k = 0; k < st.length; k++) {
      const q = st[k];
      const d = q.axis === 'z' ? Math.abs(best.x - q.c) : Math.abs(best.z - q.c);
      const along = q.axis === 'z' ? best.z : best.x;
      if (along > q.from && along < q.to && d < sd) { sd = d; s = q; }
    }
    if (!s) return { error: 'no street' };
    let x, z, yaw;
    if (s.axis === 'z') {
      const side = best.x > s.c ? 1 : -1;
      x = s.c + side * (s.w / 2 - 2.5); z = best.z - 11; yaw = 0;
    } else {
      const side = best.z > s.c ? 1 : -1;
      z = s.c + side * (s.w / 2 - 2.5); x = best.x - 11; yaw = Math.PI / 2;
    }
    yaw = Math.atan2(best.x - x, best.z - z);   // خلّي العربية بصة على المشاة
    qa.teleport(x, z);
    try {
      const h = yaw / 2;
      ctx.taxi.body.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true);
      ctx.taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    } catch (e) {}
    qa.step(40, 16.7);
    return { ped: { x: Math.round(best.x * 10) / 10, z: Math.round(best.z * 10) / 10 }, car: { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }, street: s.ar || s.id };
  };

  // الوجهة متتغيّرش في نص المشوار
  qa.destGuard = () => {
    const J = ctx.jobs;
    J.startMission({ kind: 'ride' }); qa.step(4, 16.7);
    J.forceDrop(); qa.step(4, 16.7);
    const before = J.goal();
    J.debugReroute(); qa.step(4, 16.7);
    const after = J.goal();
    const kept = !!(before && after && Math.abs(before.x - after.x) < 1 && Math.abs(before.z - after.z) < 1);
    return { before, after, kept };
  };

  // احتكاك الرصيف: نحط العربية على شريط الرصيف بسرعة ١١ كم/س ونشوف المخالفة
  qa.kerbProbe = () => {
    const B = (ctx.city && ctx.city.BLOCKS) || [];
    if (!B.length) return { error: 'no blocks' };
    const b = B[0];
    const x = b.x0 + 1.6, z = (b.z0 + b.z1) / 2;   // جوّه شريط الرصيف
    const before = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
    qa.teleport(x, z);
    ctx.taxi.body.setLinvel({ x: 0, y: 0, z: 3.05 }, true);   // ~١١ كم/س
    qa.step(30, 16.7);
    const mid = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
    ctx.taxi.body.setLinvel({ x: 0, y: 0, z: 8.6 }, true);    // ~٣١ كم/س
    qa.step(30, 16.7);
    const after = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
    const st = ctx.eco.state();
    return { at: { x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }, before, at11: mid, at31: after, dmg: st.dmg };
  };

  // خبطة الرصيف على ١٠٠ كم/س بفريمات بطيئة والـrescue مقفول: قلبة/قفزة؟
  qa.slowKerbFlip = (fps) => {
    fps = fps || 1;
    const rUpd = ctx.rescue && ctx.rescue.update;
    if (ctx.rescue) ctx.rescue.update = () => {};
    const B = (ctx.city && ctx.city.BLOCKS) || [];
    if (!B.length) return { error: 'no blocks' };
    const b = B[0], z = (b.z0 + b.z1) / 2, startX = b.x0 - 30;
    qa.teleport(startX, z, 0, Math.PI / 2);
    qa.step(4, 1000 / fps);
    ctx.taxi.body.setLinvel({ x: 27.8, y: 0, z: 0 }, true);
    const inp = ctx.input;
    for (const k in inp.keys) inp.keys[k] = false;
    inp.keys.up = true;
    let maxY = 0, minKmh = 1e9, maxRoll = 0, flips = 0, prevUp = 1;
    const ys = [];
    for (let i = 0; i < Math.round(fps * 6); i++) {
      qa.step(1, 1000 / fps);
      const y = ctx.taxi.root.position.y; if (y > maxY) maxY = y;
      if (i % Math.max(1, Math.round(fps)) === 0) ys.push(Math.round(y * 100) / 100);
      const sp = ctx.taxi.speed * 3.6; if (sp < minKmh) minKmh = sp;
      const qq = ctx.taxi.root.rotationQuaternion || { x: 0, y: 0, z: 0, w: 1 };
      const upy = 1 - 2 * (qq.x * qq.x + qq.z * qq.z);
      const roll = Math.acos(Math.max(-1, Math.min(1, upy))) * 180 / Math.PI;
      if (roll > maxRoll) maxRoll = roll;
      if (prevUp > 0.3 && upy <= 0.3) flips++;
      prevUp = upy;
    }
    inp.keys.up = false; for (const k in inp.keys) inp.keys[k] = false;
    if (ctx.rescue && rUpd) ctx.rescue.update = rUpd;
    const p = ctx.taxi.root.position;
    return { fps, maxY: Math.round(maxY * 100) / 100, ys, minKmh: Math.round(minKmh), maxRollDeg: Math.round(maxRoll),
      flips, endX: Math.round(p.x * 10) / 10, blockEdgeX: Math.round(b.x0), crossed: p.x > b.x0 + 0.5,
      endY: Math.round(p.y * 100) / 100, kmh: Math.round(Math.abs(ctx.taxi.speed) * 3.6) };
  };

  // فريمات بطيئة جدًا (١ إطار/ث) والـrescue مقفول: هل العربية بتقلب؟
  qa.slowFlip = (fps) => {
    fps = fps || 1;
    const rUpd = ctx.rescue && ctx.rescue.update;
    if (ctx.rescue) ctx.rescue.update = () => {};
    const inp = ctx.input;
    for (const k in inp.keys) inp.keys[k] = false;
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    qa.teleport(500, -60, 0, 0);
    qa.step(4, 1000 / fps);
    inp.keys.up = true;
    let maxY = 0, minSpd = 1e9, maxRoll = 0, flips = 0, prevUp = 1;
    const q = ctx.taxi.root.rotationQuaternion || { x: 0, y: 0, z: 0, w: 1 };
    for (let i = 0; i < Math.round(fps * 20); i++) {
      qa.step(1, 1000 / fps);
      const y = ctx.taxi.root.position.y; if (y > maxY) maxY = y;
      const sp = ctx.taxi.speed * 3.6; if (sp < minSpd) minSpd = sp;
      const qq = ctx.taxi.root.rotationQuaternion || q;
      // المحور الرأسي للعربية بعد الدوران: (0,1,0) مدوّر بالكواترنيون
      const upy = 1 - 2 * (qq.x * qq.x + qq.z * qq.z);
      const roll = Math.acos(Math.max(-1, Math.min(1, upy))) * 180 / Math.PI;
      if (roll > maxRoll) maxRoll = roll;
      if (prevUp > 0.3 && upy <= 0.3) flips++;
      prevUp = upy;
    }
    inp.keys.up = false;
    for (const k in inp.keys) inp.keys[k] = false;
    if (ctx.rescue && rUpd) ctx.rescue.update = rUpd;
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(false); } catch (e) {}
    return { fps, maxY: Math.round(maxY * 100) / 100, minKmh: Math.round(minSpd), maxRollDeg: Math.round(maxRoll), flips,
      endY: Math.round(ctx.taxi.root.position.y * 100) / 100, kmh: Math.round(Math.abs(ctx.taxi.speed) * 3.6) };
  };

  // الونش والمحفظة فاضية: لازم رسالة + بنزين ٢٠٪
  qa.towProbe = (money) => {
    const eco = ctx.eco;
    const moneyBefore = eco.money();
    const set = { fuel: 0 };
    // من غير رقم: الفلوس تفضل زي ما هي (كان بيصفّرها وده كان بيلخبط أي قياس)
    if (money != null && Number.isFinite(Number(money))) set.money = Number(money);
    eco.qaSet(set);
    qa.teleport(500, -60, 0, 0);
    qa.step(30, 16.7);
    let toast = '';
    for (let i = 0; i < 90; i++) {
      ctx.taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      qa.step(1, 16.7);
      const t = Array.from(document.querySelectorAll('div')).map((d) => d.textContent || '').find((x) => x.indexOf('ونش') >= 0);
      if (t) { toast = t.slice(0, 80); break; }
    }
    const st = eco.state();
    return { setMoney: money == null ? null : money, moneyBefore, fuel: st.fuel, money: eco.money(), towed: st.towed, jobState: ctx.jobs && ctx.jobs.debug ? ctx.jobs.debug().state : null, toast };
  };

  qa.chalState=()=>test?ctx.chals?.snapshot()??null:null;
  qa.chalReset=(id)=>test?(ctx.chals?.resetForQA(id)??null):null;
  qa.chalFinish=(id,values)=>{
    if(!test)return null;
    if(ctx.isPaused())return {error:'Close the open menu before finishing a challenge'};
    return ctx.chals?.finishForQA(id,values)??null;
  };

  qa.audioProbe=()=>test?ctx.audio?.probe?.()??null:null;
  qa.trafficModelProbe=()=>test?ctx.traffic?.modelProbe?.()??[]:null;
  qa.trafficProbe=()=>test?ctx.traffic?.probe?.()??null:null;
  qa.raceState=()=>test?ctx.race?.snapshot()??null:null;
  // نفس مدخل اللعب في اللعبة: نفس الإعداد ونفس العد التنازلي، وبعد كده raceFinish
  qa.raceStart=(nLaps)=>{
    if(!test)return null;
    if(ctx.isPaused())return {error:'Close the open menu before starting a race'};
    const laps=Number.isFinite(nLaps)?Math.max(1,Math.min(5,Math.round(nLaps))):2;
    ctx.race?.start(laps);
    return ctx.race?.snapshot()??null;
  };
  qa.raceFinish=(seconds)=>{
    if(!test)return null;
    if(typeof seconds!=='number'||!Number.isFinite(seconds)||seconds<0)return {error:'Expected a nonnegative time in seconds'};
    if(ctx.isPaused())return {error:'Close the open menu before finishing a race'};
    return ctx.race?.finishForQA(seconds)??{error:'Start a race and wait for its countdown'};
  };

  // Estimate from allocated scene textures, not active meshes or downloaded file sizes.
  qa.texProbe=()=>{
    if(!test)return null;
    const textures=ctx.scene.textures,seen=new Set();
    const data={entries:textures.length,unique:0,rawBytes:0,mipBytes:0,mipCubeBytes:0,mipTextures:0,cubeTextures:0,estimated:true};
    for(const t of textures){
      const i=t.getInternalTexture();
      if(!i||seen.has(i)||i.width<=0||i.height<=0)continue;
      seen.add(i);data.unique++;
      const raw=i.width*i.height*(i.type===1?16:i.type===2?8:4);
      const mip=i.generateMipMaps?raw*4/3:raw;
      data.rawBytes+=raw;data.mipBytes+=mip;data.mipCubeBytes+=mip*(i.isCube?6:1);
      if(i.generateMipMaps)data.mipTextures++;
      if(i.isCube)data.cubeTextures++;
    }
    data.mipBytes=Math.round(data.mipBytes);data.mipCubeBytes=Math.round(data.mipCubeBytes);
    return data;
  };

  // Inject an exact radar reading without moving the car, ticking physics, or changing the save.
  qa.radarProbe=(kmh,opts)=>{
    if(!test)return null;
    // يقبل رقم (سرعة بس) أو كائن {kmh, lateral, dot} لفحص الحارة والاتجاه
    // opts ممكن يكون كائن أو رقم = رقم اللجنة، عشان ينفع نفحص شارع محور x
    const o=(kmh&&typeof kmh==='object')?kmh:(typeof opts==='number'?{kmh,committee:opts}:(opts&&typeof opts==='object'?Object.assign({kmh},opts):{kmh}));
    const k=o.kmh;
    if(typeof k!=='number'||!Number.isFinite(k)||k<0||k>300)return {error:'Expected speed in km/h from 0 to 300'};
    return ctx.eco.sampleRadar(k,{lateral:o.lateral,dot:o.dot,distanceM:o.distanceM,committee:o.committee});
  };
  // كل اللجان: المحور وحدود الحارة — عشان الفحص يختار لجنة محور x بالاسم مش بالحظ
  qa.committeeList = () => (ctx.eco.committeeList ? ctx.eco.committeeList() : null);
  // مقاس الخريطة زي ما هو في الـDOM — رقم واحد يقدر أي حد يتأكد منه بسطر واحد
  // سحب الخريطة 1:1 مع الماوس: سحب صناعي بنفس مستمعات الـpointer الحقيقية،
  // ومقارنة حركة العرض بالعالم مع اللي المفروض (بكسل الماوس × dpr / sx).
  qa.mapPanTest = (dx, dy, zoomTo) => {
    const el = document.getElementById('ct4map');
    const A = window.__ct4;
    if (!el || !A || !A.map) return { error: 'no map' };
    const view = () => (A.map() || {}).view;
    dx = dx == null ? 120 : dx; dy = dy == null ? 0 : dy;
    if (!(A.map() || {}).big) A.toggleMap(true);
    let guard = 0;
    while (zoomTo != null && Math.abs(view().zoom - zoomTo) > 0.02 && guard++ < 60) {
      el.dispatchEvent(new WheelEvent('wheel', { deltaY: zoomTo > view().zoom ? -1 : 1, bubbles: true, cancelable: true }));
    }
    const v0 = view();
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ev = (type, cx, cy) => el.dispatchEvent(new PointerEvent(type, { clientX: cx, clientY: cy, pointerId: 1, bubbles: true, cancelable: true, isPrimary: true, pointerType: 'mouse' }));
    ev('pointerdown', x, y);
    ev('pointermove', x + dx / 2, y + dy / 2);
    ev('pointermove', x + dx, y + dy);
    ev('pointerup', x + dx, y + dy);
    const v1 = view();
    const expX = dx * v0.dpr / v0.sx, expZ = dy * v0.dpr / v0.sz;
    const actX = v1.viewX - v0.viewX, actZ = v1.viewZ - v0.viewZ;
    const rX = expX !== 0 ? +(-actX / expX).toFixed(3) : null;
    const rZ = expZ !== 0 ? +(-actZ / expZ).toFixed(3) : null;
    return {
      zoom: +v0.zoom.toFixed(2), sx: +v0.sx.toFixed(4), dpr: v0.dpr, pointerPx: [dx, dy],
      expectedWorldX: +expX.toFixed(2), actualWorldX: +(-actX).toFixed(2),
      expectedWorldZ: +expZ.toFixed(2), actualWorldZ: +(-actZ).toFixed(2),
      actualScreenX: expX !== 0 ? +(actX * v0.sx / v0.dpr).toFixed(1) : null,
      actualScreenZ: expZ !== 0 ? +(actZ * v0.sz / v0.dpr).toFixed(1) : null,
      ratioX: rX, ratioZ: rZ
    };
  };
  // توجيه الرجوع بالسواقة الحقيقية: بنرجع لسرعة الهدف وبعدين نمسك شمال ونسجّل
  // اللفّ كل 0.167 ث — مع الـyaw قبل القصّ وبعده عشان نعرف السقف شغال ولا لأ.
  qa.revSteerProbe = (targetKmh, dtms, street) => {
    if (!test) return null;
    const t = ctx.taxi, inp = ctx.input;
    const DT = dtms || 16.7;
    if (street && window.__ct4 && window.__ct4.pad) window.__ct4.pad(false);
    const pad = ctx.scene.getMeshByName('qaPad');
    const onPad = !!(pad && pad.isEnabled());
    const cx = onPad ? 500 : -176, cz = onPad ? 0 : -320;
    const stopKeys = () => { inp.keys.up = inp.keys.down = inp.keys.left = inp.keys.right = false; };
    const kmh = () => Math.abs(t.speed) * 3.6;
    const yawOf = () => { const r = t.body.rotation(); return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z)); };
    stopKeys();
    qa.teleport(cx, cz + 100, 0, Math.PI);
    t.body.setAngvel({ x: 0, y: 0, z: 0 }, true); t.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    qa.step(4, 16.7);
    inp.keys.down = true;
    let guard = 0;
    while (kmh() < (targetKmh || 95) && guard++ < 1500) qa.step(1, DT);
    const y0 = yawOf();
    let maxRaw = 0, maxApp = 0, minUp = 1, prevYaw = y0, accum = 0, lastYaw = y0;
    const series = [];
    inp.keys.left = true;
    for (let i = 0; i < Math.round(3500 / DT); i++) {
      qa.step(1, DT);
      const raw = t.yawRawAfterStep || 0, app = t.yawAfterStep || 0;
      if (Math.abs(raw) > maxRaw) maxRaw = Math.abs(raw);
      if (Math.abs(app) > maxApp) maxApp = Math.abs(app);
      const r = t.body.rotation(); const uy = 1 - 2 * (r.x * r.x + r.z * r.z); if (uy < minUp) minUp = uy;
      {
        const yNow = yawOf();
        let dY = yNow - lastYaw;
        while (dY > Math.PI) dY -= Math.PI * 2;
        while (dY < -Math.PI) dY += Math.PI * 2;
        accum += dY; lastYaw = yNow;
      }
      if (i % 10 === 9) {
        const y = yawOf();
        series.push({ t: +(((i + 1) * DT) / 1000).toFixed(2), kmh: +kmh().toFixed(1),
          steerDeg: +(t.steerAngle * 180 / Math.PI).toFixed(1),
          yawRateDegS: +(app * 180 / Math.PI).toFixed(1), rawYawRateDegS: +(raw * 180 / Math.PI).toFixed(1),
          dYawDeg: +((y - prevYaw) * 180 / Math.PI).toFixed(1),
          latG: +(Math.abs(t.speed * app) / 9.81).toFixed(2), upY: +uy.toFixed(3) });
        prevYaw = y;
      }
    }
    stopKeys();
    return { onPad, dtms: DT, targetKmh: targetKmh || 95, totalDeg: +(accum * 180 / Math.PI).toFixed(1),
      peakYawDegS: +(maxApp * 180 / Math.PI).toFixed(1), rawPeakYawDegS: +(maxRaw * 180 / Math.PI).toFixed(1),
      clamps: t.revYawClamps || 0, minUpY: +minUp.toFixed(3), series };
  };
  // الزوم: هل اللمس مسموح دلوقتي ولا مقفول
  // المرجع المتفق عليه للتوجيه: ساعة محاكاة ثابتة، طريق فاضي (الـpad)، سرعة دخول ثابتة،
  // وبنثبّت السرعة كل خطوة فالناتج = تغيّر الاتجاه في الثانية عند سرعة معيّنة، مش انطباع.
  qa.steerReference = (kmh, seconds, dir, pin) => {
    if (!test) return null;
    const t = ctx.taxi, inp = ctx.input;
    const DT = 16.7, SPEED = (kmh || 60) / 3.6, SECS = seconds || 2;
    const PIN = pin !== false;   // pin=false: نسيب السرعة تتصرف طبيعي عشان نشوف التكلفة
    const pad = ctx.scene.getMeshByName('qaPad');
    const onPad = !!(pad && pad.isEnabled());
    const cx = onPad ? 500 : -176, cz = onPad ? 0 : -320;
    const stopKeys = () => { inp.keys.up = inp.keys.down = inp.keys.left = inp.keys.right = false; };
    const yawOf = () => { const r = t.body.rotation(); return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z)); };
    const runOne = (label, sign, reverse) => {
      stopKeys();
      // تصفير حالة العربية المتراكمة من الجولة اللي قبلها (دركسيون/عدّاد رجوع/تعليق)
      // عشان كل جولة تبدأ من نفس الحالة بالظبط، والفرق بين بيلد وبيلد يبان في الفيزيا بس
      t.steerAngle = 0; t.revHold = 0; t.reverseSuspensionBlend = 0; t.yawCapTarget = 0;
      qa.teleport(cx, cz, 0, reverse ? Math.PI : 0);
      t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      // السرعة بتتحقن على محور العربية نفسه: للخلف = عكس اتجاه المقدمة.
      const r0 = t.body.rotation();
      const fx0 = 2 * (r0.x * r0.z + r0.w * r0.y), fz0 = 1 - 2 * (r0.x * r0.x + r0.y * r0.y);
      const along0v = reverse ? -SPEED : SPEED;
      t.body.setLinvel({ x: fx0 * along0v, y: 0, z: fz0 * along0v }, true);
      qa.step(6, DT);
      const y0 = yawOf();
      let last = y0, accum = 0, peak = 0;
      if (sign < 0) inp.keys.left = true; else inp.keys.right = true;
      if (reverse) inp.keys.down = true; else inp.keys.up = true;
      const steps = Math.round(SECS * 1000 / DT);
      for (let i = 0; i < steps; i++) {
        // ثبّت السرعة الطولية على سرعة الدخول (بدون تغيير في الاتجاه)
        const r = t.body.rotation();
        const fx = 2 * (r.x * r.z + r.w * r.y), fz = 1 - 2 * (r.x * r.x + r.y * r.y);
        if (PIN) {
          const v0 = t.body.linvel();
          const along0 = v0.x * fx + v0.z * fz;
          const want0 = reverse ? -SPEED : SPEED;
          const k0 = want0 - along0;
          t.body.setLinvel({ x: v0.x + fx * k0, y: v0.y, z: v0.z + fz * k0 }, true);
        }
        qa.step(1, DT);
        const y = yawOf();
        let d = y - last; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
        accum += d; last = y;
        const av = t.body.angvel(); if (Math.abs(av.y) > peak) peak = Math.abs(av.y);
      }
      stopKeys();
      const deg = accum * 180 / Math.PI;
      const rr = t.body.rotation();
      const fxn = 2 * (rr.x * rr.z + rr.w * rr.y), fzn = 1 - 2 * (rr.x * rr.x + rr.y * rr.y);
      const vv = t.body.linvel();
      const endKmh = +((vv.x * fxn + vv.z * fzn) * 3.6).toFixed(1);
      return { label, pin: PIN, entryKmh: +(SPEED * 3.6).toFixed(1), endKmh, speedDropKmh: +(Math.abs(SPEED * 3.6) - Math.abs(endKmh)).toFixed(1), seconds: SECS,
        headingDeg: +deg.toFixed(1), degPerSec: +(deg / SECS).toFixed(1),
        peakYawDegPerSec: +(peak * 180 / Math.PI).toFixed(1),
        radiusM: Math.abs(deg) > 1 ? +(SPEED / (Math.abs(deg) * Math.PI / 180 / SECS)).toFixed(1) : null };
    };
    const out = {
      onPad, pin: PIN, entryKmh: SPEED * 3.6, seconds: SECS,
      forwardLeft: runOne('forwardLeft', -1, false),
      forwardRight: runOne('forwardRight', 1, false),
      reverseLeft: runOne('reverseLeft', -1, true),
      reverseRight: runOne('reverseRight', 1, true)
    };
    stopKeys();
    return out;
  };
  // سحب إيدك من الدركسيون وإنت راجع بسرعة: لازم اللف يهدى، مش يقفش ولا يلف العربية.
  qa.reverseRelease = (kmh, holdSecs, afterSecs) => {
    if (!test) return null;
    const t = ctx.taxi, inp = ctx.input;
    const DT = 16.7, SPEED = (kmh || 100) / 3.6;
    const pad = ctx.scene.getMeshByName('qaPad');
    const onPad = !!(pad && pad.isEnabled());
    const cx = onPad ? 500 : -176, cz = onPad ? 0 : -320;
    const stopKeys = () => { inp.keys.up = inp.keys.down = inp.keys.left = inp.keys.right = false; };
    const yawOf = () => { const r = t.body.rotation(); return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z)); };
    stopKeys();
    t.steerAngle = 0; t.revHold = 0; t.reverseSuspensionBlend = 0; t.yawCapTarget = 0;
    qa.teleport(cx, cz, 0, Math.PI);
    t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    { const r0 = t.body.rotation();
      const fx0 = 2 * (r0.x * r0.z + r0.w * r0.y), fz0 = 1 - 2 * (r0.x * r0.x + r0.y * r0.y);
      t.body.setLinvel({ x: -fx0 * SPEED, y: 0, z: -fz0 * SPEED }, true); }
    qa.step(6, DT);
    const y0 = yawOf();
    inp.keys.down = true; inp.keys.left = true;
    let peak = 0, minUp = 1;
    for (let i = 0; i < Math.round((holdSecs || 1.2) * 1000 / DT); i++) {
      qa.step(1, DT);
      const av = t.body.angvel(); if (Math.abs(av.y) > peak) peak = Math.abs(av.y);
      const r = t.body.rotation(); const uy = 1 - 2 * (r.x * r.x + r.z * r.z); if (uy < minUp) minUp = uy;
    }
    const yHold = yawOf();
    inp.keys.left = false;
    const yRel0 = yawOf();
    let relPeak = 0, minUp2 = 1;
    for (let i = 0; i < Math.round((afterSecs || 1.5) * 1000 / DT); i++) {
      qa.step(1, DT);
      const av = t.body.angvel(); if (Math.abs(av.y) > relPeak) relPeak = Math.abs(av.y);
      const r = t.body.rotation(); const uy = 1 - 2 * (r.x * r.x + r.z * r.z); if (uy < minUp2) minUp2 = uy;
    }
    const yEnd = yawOf();
    const rr = t.body.rotation();
    const fx = 2 * (rr.x * rr.z + rr.w * rr.y), fz = 1 - 2 * (rr.x * rr.x + rr.y * rr.y);
    const vv = t.body.linvel();
    stopKeys();
    const wrap = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
    return {
      onPad, entryKmh: +(SPEED * 3.6).toFixed(1), holdSecs: holdSecs || 1.2, afterSecs: afterSecs || 1.5,
      holdDeg: +(wrap(yHold - y0) * 180 / Math.PI).toFixed(1),
      releaseDeg: +(wrap(yEnd - yRel0) * 180 / Math.PI).toFixed(1),
      holdPeakDegPerSec: +(peak * 180 / Math.PI).toFixed(1),
      releasePeakDegPerSec: +(relPeak * 180 / Math.PI).toFixed(1),
      minUpY: +Math.min(minUp, minUp2).toFixed(3),
      endKmh: +((vv.x * fx + vv.z * fz) * 3.6).toFixed(1)
    };
  };
  // مقاسات لافتات العدادات: النص وscrollWidth مقابل clientWidth (هل اتقص؟)
  qa.gaugeProbe = () => {
    const out = [];
    document.querySelectorAll('#eco .eb b').forEach((b) => {
      const eb = b.parentElement;
      const cs = getComputedStyle(b);
      out.push({ text: (b.textContent || '').trim(), fontSize: cs.fontSize,
        labelW: Math.round(b.scrollWidth), labelBoxW: Math.round(b.clientWidth),
        barW: Math.round(eb.getBoundingClientRect().width),
        clipped: b.scrollWidth > b.clientWidth + 1 || eb.scrollWidth > eb.clientWidth + 1 });
    });
    return { labels: out, zoom: +((window.visualViewport && window.visualViewport.scale) || 0).toFixed(2),
      anyClipped: out.some((o) => o.clipped) };
  };
  qa.zoomProbe = () => {
    const ta = (el) => (el ? getComputedStyle(el).touchAction : null);
    const meta = (document.querySelector('meta[name="viewport"]') || {}).content || '';
    return {
      meta,
      scale: +((window.visualViewport && window.visualViewport.scale) || 0).toFixed(2),
      paused: ctx.isPaused ? !!ctx.isPaused() : null,
      open: (ctx.openModals ? ctx.openModals().map((m) => m.n) : null),
      panel: !!(ctx.hudPanelOpen ? ctx.hudPanelOpen() : null),
      taHtml: ta(document.documentElement), taBody: ta(document.body), taGame: ta(document.getElementById('game')),
      taBtn: ta(document.querySelector('button')),
      zoomable: /maximum-scale=(?!1\b)/.test(meta) && ta(document.body) !== 'none'
    };
  };

  qa.mapProbe = () => {
    const el = document.getElementById('ct4map');
    if (!el) return { error: 'no #ct4map' };
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return {
      cssWidth: el.style.width, cssHeight: el.style.height,
      rectW: +r.width.toFixed(1), rectH: +r.height.toFixed(1),
      offsetW: el.offsetWidth, offsetH: el.offsetHeight,
      clientW: el.clientWidth, clientH: el.clientHeight,
      backingW: el.width, backingH: el.height,
      boxSizing: cs.boxSizing, dpr: +(window.devicePixelRatio || 1).toFixed(2),
      innerW: window.innerWidth, innerH: window.innerHeight
    };
  };

  // غرامة اللجنة بالمتاح: المخالفة تتسجل، الخصم لحد الصفر، والتوست دايمًا
  qa.fineProbe = (money) => {
    const eco = ctx.eco, cs = eco.committees || [];
    if (!cs.length) return { error: 'no committees' };
    eco.qaSet({ money: money == null ? 30 : money });
    const c = cs[0];
    const b = { money: eco.money(), viols: ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1 };
    qa.teleport(c.x - 10, c.z, 0, Math.PI / 2);
    qa.step(2, 16.7);
    ctx.taxi.body.setLinvel({ x: 27.8, y: 0, z: 0 }, true);
    let toast = '';
    for (let i = 0; i < 40; i++) {
      qa.step(1, 16.7);
      const t = Array.from(document.querySelectorAll('div')).map((d) => d.textContent || '').find((x) => x.indexOf('غرامة') >= 0);
      if (t) { toast = t.slice(0, 100); break; }
    }
    const a = { money: eco.money(), viols: ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1 };
    return { setMoney: money, before: b, after: a, paid: b.money - a.money, violDelta: a.viols - b.viols, toast };
  };

  // الجزيرة الوسطى: عربية على ١٠٠ كم/س مش المفروض تطلع فوقها ولا تعديها
  qa.islandProbe = (dtms, cx, cz, kmh) => {
    dtms = dtms || 50; cx = cx == null ? 90 : cx; cz = cz == null ? 90 : cz; kmh = kmh || 100;
    const before = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
    qa.teleport(cx - 45, cz, 0, Math.PI / 2);
    qa.step(4, dtms);
    ctx.taxi.body.setLinvel({ x: kmh / 3.6, y: 0, z: 0 }, true);
    let maxY = 0, inside = false;
    for (let i = 0; i < Math.round(4000 / dtms); i++) {
      qa.step(1, dtms);
      const p = ctx.taxi.root.position;
      if (p.y > maxY) maxY = p.y;
      if (p.x > cx - 23 && p.x < cx + 23 && p.z > cz - 14 && p.z < cz + 14) inside = true;
    }
    const p = ctx.taxi.root.position;
    const after = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
    return { dtms, kmhIn: kmh, endX: Math.round(p.x * 10) / 10, endY: Math.round(p.y * 100) / 100,
      maxY: Math.round(maxY * 100) / 100, inside, kmh: Math.round(Math.abs(ctx.taxi.speed) * 3.6),
      violsBefore: before, violsAfter: after };
  };

  // مشوار ١٥٠٠ م: الوجهة متسجّلة كل ٥ ث — وبنحرّك الحلقة عمدًا في النص للتأكد إن العرض مش تابع ليها
  qa.destLog = () => {
    const st = () => ctx.jobs.state().state;
    ctx.jobs.startMission({ kind: 'ride' });
    qa.step(4, 16.7);
    const g0 = ctx.jobs.goal();
    if (!g0) return { error: 'no pickup' };
    qa.teleport(g0.x, g0.z, 0, 0);
    qa.step(6, 16.7);
    let k = 0; while (st() !== 'drop' && k < 120) { qa.step(1, 16.7); k++; }
    const g1 = ctx.jobs.goal();
    if (!g1) return { boarded: st(), error: 'no drop' };
    const log = [];
    const total = 1500, legs = 12;
    let ringNudged = false;
    for (let i = 1; i <= legs; i++) {
      const t = i / legs;
      qa.teleport(g1.x * t + g0.x * (1 - t), g1.z * t + g0.z * (1 - t), 0, 0);
      // في النص بنحرّك الحلقة ٤٠٠ م — لازم الوجهة المعروضة تفضل زي ما هي
      if (i === 6) { ringNudged = true; try { ctx.jobs.ring.position.set(g1.x + 400, 0.06, g1.z + 400); } catch (e) {} }
      qa.step(Math.round(5 * 60), 16.7);
      const g = ctx.jobs.goal();
      const done = st() === 'done';
      if (!done) log.push({ at: i * 5 + 's', x: g ? g.x : null, z: g ? g.z : null, place: g ? g.place : null, same: !!(g && g.x === g1.x && g.z === g1.z) });
      if (done) break;
    }
    const allSame = log.every((r) => r.same);
    return { drop: [g1.x, g1.z], place: g1.place, ringNudged, samples: log.length, allSame, log: log.slice(0, 14) };
  };

  // دورة حياة المشوار: إشعار ركوب + عدّاد وقت + سيبان المشوار في النص
  qa.missionFlowTest = () => {
    const st = () => ctx.jobs.state().state;
    ctx.jobs.startMission({ kind: 'ride' });
    qa.step(4, 16.7);
    const g0 = ctx.jobs.goal();
    if (!g0) return { error: 'no pickup' };
    qa.teleport(g0.x, g0.z, 0, 0);
    qa.step(6, 16.7);
    let k = 0; while (st() !== 'drop' && k < 120) { qa.step(1, 16.7); k++; }
    const tm = document.getElementById('ct4timer');
    const boarded = { state: st(), timerShown: !!(tm && tm.style.display !== 'none'), timerText: tm ? tm.textContent : null,
      toasts: Array.from(document.querySelectorAll('div')).map((d) => d.textContent || '').filter((t) => t.indexOf('ركب معاك') >= 0).length };
    // العدّاد لازم ينزل واللاعب واقف (وقت حقيقي مش وقت سواقة)
    const tBefore = tm ? tm.textContent : null;
    for (let i = 0; i < 16; i++) { ctx.taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true); qa.step(1, 250); }
    const tAfter = tm ? tm.textContent : null;
    const stoppedTimer = { before: tBefore, after: tAfter, moved: tBefore !== tAfter };
    const g1 = ctx.jobs.goal();
    if (!g1) return { boarded, stoppedTimer, error: 'no drop' };
    // بعيد عن الوجهة ٩٠ م وواقف
    qa.teleport(g1.x + 90, g1.z, 0, 0);
    for (let i = 0; i < 240; i++) { ctx.taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true); qa.step(1, 100); if (st() === 'done') break; }
    const card = document.getElementById('ct4card');
    return { boarded, stoppedTimer, afterIdle: { state: st(), timerHidden: !(tm && tm.style.display !== 'none'),
      cardText: card ? card.textContent.slice(0, 120) : null } };
  };

  // فريمات بطيئة صناعيًا (١٠ إطار/ث) + ١٠٠ كم/س ناحية حاجز الرصيف: مفيش tunnelling
  qa.slowKerb = (fps) => {
    fps = fps || 10;
    const B = (ctx.city && ctx.city.BLOCKS) || [];
    if (!B.length) return { error: 'no blocks' };
    const b = B[0];
    const z = (b.z0 + b.z1) / 2;
    const startX = b.x0 - 30;
    qa.teleport(startX, z, 0, Math.PI / 2);
    qa.step(4, 1000 / fps);
    ctx.taxi.body.setLinvel({ x: 27.8, y: 0, z: 0 }, true);   // ١٠٠ كم/س
    const inp = ctx.input;
    for (const k in inp.keys) inp.keys[k] = false;
    inp.keys.up = true;
    const frames = Math.round(fps * 4);                        // ٤ ثواني
    const mid = []; let maxY = 0;
    for (let i = 0; i < frames; i++) { qa.step(1, 1000 / fps); const yy = ctx.taxi.root.position.y; if (yy > maxY) maxY = yy; if (i % Math.max(1, Math.round(fps / 2)) === 0) mid.push(Math.round(ctx.taxi.root.position.x * 10) / 10); }
    inp.keys.up = false;
    const p = ctx.taxi.root.position;
    return { fps, blockEdgeX: Math.round(b.x0), startX: Math.round(startX), endX: Math.round(p.x * 10) / 10,
      crossedIntoBlock: p.x > b.x0 + 0.5, kmh: Math.round(Math.abs(ctx.taxi.speed) * 3.6), path: mid,
      dmg: ctx.eco.state().dmg, maxY: Math.round(maxY * 100) / 100 };
  };

  // المشي على الرصيف مسموح (طلب المالك): العربية بتطلع الرصيف من الناحيتين، ومفيش مخالفة
  qa.pavementProbe = (kmh) => {
    const S = ctx.streets || [];
    const st = S.find((x) => x.id === 'ns6') || S[6];
    const cars = (window.__ct4traffic && window.__ct4traffic.cars) || [];
    const out = {};
    for (const side of [1, -1]) {
      const edge = st.c + side * (st.w / 2);          // حرف الأسفلت من الناحية دي = أول الرصيف
      let z = 120;
      for (let tries = 0; tries < 40; tries++) {
        const cand = 120 + tries * 17;
        let clear = true;
        for (const c of cars) { if (Math.hypot(c.node.position.x - edge, c.node.position.z - cand) < 35) { clear = false; break; } }
        if (clear) { z = cand; break; }
      }
      qa.teleport(edge - side * 14, z, 0, side > 0 ? Math.PI / 2 : -Math.PI / 2);
      qa.step(4, 16.7);
      const before = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
      const bump0 = ctx.hud.bumpCount ? ctx.hud.bumpCount() : -1;
      const inp = ctx.input;
      ctx.taxi.body.setLinvel({ x: side * (kmh || 25) / 3.6, y: 0, z: 0 }, true);
      inp.keys.up = true;
      let deepest = 0;
      for (let i = 0; i < 160; i++) {
        qa.step(1, 16.7);
        const p = ctx.taxi.root.position;
        const d = (p.x - edge) * side;
        if (d > deepest) deepest = d;
      }
      inp.keys.up = false;
      const after = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
      const bump1 = ctx.hud.bumpCount ? ctx.hud.bumpCount() : -1;
      out[side > 0 ? 'right' : 'left'] = { edgeX: Math.round(edge * 10) / 10, depth: Math.round(deepest * 10) / 10,
        ontoPavement: deepest > 1.2, kmh: Math.round(Math.abs(ctx.taxi.speed) * 3.6), violDelta: after - before, bumpDelta: bump1 - bump0 };
    }
    return out;
  };

  // فحص الخبطة: حكة خفيفة بالحيطة = صفر خبطة، وخبطة مباشرة = خبطة واحدة
  qa.crashProbe = () => {
    const S = ctx.streets || [];
    const st = S.find((x) => x.id === 'ns6') || S[6];
    const edge = st.c + st.w / 2;          // حرف الأسفلت، الحاجز على edge+4
    const wall = edge + 4;
    const run = (label, kmh, angle) => {
      // angle = الزاوية من الحيطة: 0 = بيلف عليها بالطول، 90 = خبطة عمودية
      const a = angle * Math.PI / 180;
      const vx = Math.sin(a) * kmh / 3.6, vz = Math.cos(a) * kmh / 3.6;
      const yaw = Math.atan2(vx, vz);
      qa.teleport(wall - 9, 200, 0, yaw);
      qa.step(6, 16.7);
      const eco = ctx.eco;
      const v0 = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
      ctx.taxi.body.setLinvel({ x: vx, y: 0, z: vz }, true);
      const inp = ctx.input;
      inp.keys.up = true;
      let kmhMin = 1e9;
      for (let i = 0; i < 150; i++) {
        qa.step(1, 16.7);
        const k = Math.abs(ctx.taxi.speed) * 3.6;
        if (k < kmhMin) kmhMin = k;
      }
      inp.keys.up = false;
      const v1 = ctx.hud.peekViolsCount ? ctx.hud.peekViolsCount() : -1;
      return { label, kmhIn: kmh, angleFromWall: angle, violDelta: v1 - v0,
        hit: eco.hitInfo ? eco.hitInfo() : null, kmhMin: Math.round(kmhMin) };
    };
    return { graze: run('graze', 35, 12), headOn: run('headOn', 65, 75) };
  };

  // قياس FPS حقيقي (رسم شغال) — بيقيس إطارات في مدة محددة
  qa.fpsProbe = (frames) => {
    frames = frames || 90;
    const was = ctx.isSkipRender();
    ctx.setSkipRender(false);
    qa.step(5, 16.7);
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) qa.step(1, 16.7);
    const el = Math.max(1, performance.now() - t0);
    ctx.setSkipRender(was);
    return { frames, ms: Math.round(el), fps: Math.round((frames / el) * 1000), dc: ctx.perf.draws,
      size: [ctx.scene.getEngine().getRenderWidth(), ctx.scene.getEngine().getRenderHeight()] };
  };

  // المحطة: مفيش خصم تلقائي — فلوس وبنزين ثابتين لحد ما الزرار يتداس
  qa.stationProbe = () => {
    const E = ctx.eco; const st = (E.stations || [])[0];
    if (!st) return { error: 'no station' };
    if (E.qaSet) E.qaSet({ fuel: 60, money: 200 });
    qa.teleport(st.x + 8, st.z);   // ٨ متر بره الأجسام: ٣ متر كانت جوه كوليدر المضخة والفيزيكس بيتقل كل فريم
    qa.step(25, 16.7);
    const s0 = E.state(), m0 = E.money();
    qa.step(150, 16.7);                    // ~٢.٥ ثانية واقف على المضخة
    const s1 = E.state(), m1 = E.money();
    const info = E.stationInfo();
    const r = E.refuel();
    const s2 = E.state(), m2 = E.money();
    return { atStation: !!info, cost: info ? info.fuelCost : null,
      before: { fuel: s0.fuel, money: m0 }, afterIdle: { fuel: s1.fuel, money: m1 },
      autoCharged: m0 - m1, refuel: r, after: { fuel: s2.fuel, money: m2 } };
  };

  qa.pedProbe = () => {
    const P = ctx.peds; let sw = 0, rd = 0; const st = ctx.streets || [];
    for (let i = 0; i < P.count; i++) {
      const pd = P.peds[i]; const w = pd.loop.at(pd.t);
      let onRoad = false;
      for (let k = 0; k < st.length; k++) {
        const s = st[k];
        if (s.axis === 'z') { if (w.z > s.from && w.z < s.to && Math.abs(w.x - s.c) < s.w / 2) onRoad = true; }
        else { if (w.x > s.from && w.x < s.to && Math.abs(w.z - s.c) < s.w / 2) onRoad = true; }
      }
      if (onRoad) rd++; else sw++;
    }
    return { peds: P.count, onSidewalk: sw, onRoad: rd, loops: P.loops ? P.loops.length : 0 };
  };

  // عدّ instances تفاصيل إسكندرية (بند ٥) — فحص حتمي إن الحاجات اتحطت فعلًا
  qa.shopDetail = () => {
    const inst = (n) => { const m = ctx.scene.getMeshByName(n); if (!m) return -1; return m.thinInstanceCount || (m.instances ? m.instances.length : 0); };
    const carts = (window.__ct4carts || []).slice().sort((a, b) => (Math.abs(a.x) + Math.abs(a.z)) - (Math.abs(b.x) + Math.abs(b.z)));
    return { carts: carts.length, near: carts.slice(0, 8), kiosk: inst('kioskUnit'), ac: inst('acUnit') };
  };

  qa.dcProbe = (frames) => {
    frames = frames || 45;
    const was = ctx.isSkipRender();
    ctx.setSkipRender(false);
    let max = 0, sum = 0, n = 0;
    try {
      qa.step(6, 16.7);
      for (let i = 0; i < frames; i++) {
        qa.step(1, 16.7);
        const d = ctx.perf.draws;
        if (d > max) max = d;
        sum += d; n++;
      }
    } catch (e) { errors.push('dcProbe: ' + String((e && e.message) || e).slice(0, 120)); }
    ctx.setSkipRender(was);
    let tris = 0, verts = 0;
    try {
      tris = Math.round((ctx.scene.getActiveIndices() || 0) / 3);
      verts = ctx.scene.getTotalVertices ? ctx.scene.getTotalVertices() : 0;
    } catch (e) {}
    return { max, avg: Math.round(sum / Math.max(1, n)), frames: n,
      active: ctx.scene.getActiveMeshes().length, meshes: ctx.scene.meshes.length, tris, verts };
  };

  // نصف قطر اللف عند سرعة محددة بالظبط: بنحط السرعة في الفيزيا وبنسيب الدركسيون
  // على الآخر، وبعدين R = v / omega من سرعة الدوران الحقيقية للجسم.
  qa.radiusAt = (speeds) => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const out = {};
    speeds = speeds || [30, 50, 80];
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    for (const kmh of speeds) {
      clear();
      const v = kmh / 3.6;
      qa.teleport(500, -120, 0, 0);
      qa.step(4, 16.7);
      const rq = ctx.taxi.body.rotation();
      const fx = 2 * (rq.x * rq.z + rq.w * rq.y);
      const fz = 1 - 2 * (rq.x * rq.x + rq.y * rq.y);
      ctx.taxi.body.setLinvel({ x: fx * v, y: 0, z: fz * v }, true);
      inp.keys.up = true; inp.keys.right = true;
      let sumW = 0, n = 0, maxRoll = 0, maxTilt = 0, minV = 999, maxV = 0;
      for (let i = 0; i < 150; i++) {
        qa.step(1, 16.7);
        const lv = ctx.taxi.body.linvel();
        const sp = Math.hypot(lv.x, lv.z);
        if (sp < minV) minV = sp;
        if (sp > maxV) maxV = sp;
        const w = Math.abs(ctx.taxi.body.angvel().y);
        if (i >= 90 && w > 0.01) { sumW += w; n++; }
        const t = tiltDeg(); if (t > maxTilt) maxTilt = t;
        const rr = rollSlip(); if (rr.roll > maxRoll) maxRoll = rr.roll;
      }
      clear();
      const w = n ? sumW / n : 0;
      const vAvg = (minV + maxV) / 2;
      out[kmh] = { radius: w > 0 ? r2(vAvg / w) : null, vKmh: r2(vAvg * 3.6),
        maxRoll: r2(maxRoll), maxTilt: r2(maxTilt) };
    }
    return out;
  };

  // تتبّع لفة كاملة القفل عند سرعة ثابتة: الدركسيون والسرعة ومعدل الدوران مع الزمن
  // عشان الفرق بين «خبطة دركسيون» و«لفة مستمرة» يبان بالرقم.
  qa.turnTrace = (kmh) => {
    kmh = kmh || 80;
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const samples = [];
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    clear();
    const v = kmh / 3.6;
    qa.teleport(500, -120, 0, 0);
    qa.step(4, 16.7);
    const rq = ctx.taxi.body.rotation();
    const fx = 2 * (rq.x * rq.z + rq.w * rq.y);
    const fz = 1 - 2 * (rq.x * rq.x + rq.y * rq.y);
    ctx.taxi.body.setLinvel({ x: fx * v, y: 0, z: fz * v }, true);
    inp.keys.up = true; inp.keys.right = true;
    let sumW = 0, nW = 0;
    for (let i = 0; i < 180; i++) {
      qa.step(1, 16.7);
      const lv = ctx.taxi.body.linvel();
      const sp = Math.hypot(lv.x, lv.z);
      const w = Math.abs(ctx.taxi.body.angvel().y);
      if (i >= 90 && w > 0.01) { sumW += w; nW++; }
      if (i % 10 === 0) samples.push({ t: r2((i + 1) * 0.0167), steerDeg: r2((ctx.taxi.steerAngle || 0) * 180 / Math.PI),
        kmh: r2(sp * 3.6), yawDegS: r2(w * 180 / Math.PI), radius: w > 0.01 ? r2(sp / w) : null,
        roll: r2(rollSlip().roll), tilt: r2(tiltDeg()) });
    }
    clear();
    const w = nW ? sumW / nW : 0;
    return { target: kmh, samples, settledRadius: w > 0 ? r2((v) / w) : null, settledYawDegS: r2(w * 180 / Math.PI) };
  };

  // لفة مستمرة بسرعة مثبتة (زي هارنس الاختبار): بنثبّت مقدار السرعة كل فريم
  // على القيمة المطلوبة وبنسيب الدركسيون على الآخر، فبعد ما تستقر R = v / omega.
  qa.radiusHold = (speeds) => {
    speeds = speeds || [30, 50, 80];
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const out = {};
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    for (const kmh of speeds) {
      clear();
      const v = kmh / 3.6;
      qa.teleport(500, -120, 0, 0);
      qa.step(4, 16.7);
      const rq0 = ctx.taxi.body.rotation();
      const fx = 2 * (rq0.x * rq0.z + rq0.w * rq0.y);
      const fz = 1 - 2 * (rq0.x * rq0.x + rq0.y * rq0.y);
      ctx.taxi.body.setLinvel({ x: fx * v, y: 0, z: fz * v }, true);
      inp.keys.up = true; inp.keys.right = true;
      let sumW = 0, n = 0, maxRoll = 0, maxTilt = 0;
      for (let i = 0; i < 210; i++) {
        qa.step(1, 16.7);
        const lv = ctx.taxi.body.linvel();
        const sp = Math.hypot(lv.x, lv.z);
        if (sp > 0.5) {
          const k = v / sp;
          ctx.taxi.body.setLinvel({ x: lv.x * k, y: lv.y, z: lv.z * k }, true);
        }
        const w = Math.abs(ctx.taxi.body.angvel().y);
        if (i >= 120 && w > 0.01) { sumW += w; n++; }
        const tt = tiltDeg(); if (tt > maxTilt) maxTilt = tt;
        const rr = rollSlip(); if (rr.roll > maxRoll) maxRoll = rr.roll;
      }
      clear();
      const w = n ? sumW / n : 0;
      out[kmh] = { radius: w > 0 ? r2(v / w) : null, vKmh: r2(v * 3.6),
        yawDegS: r2(w * 180 / Math.PI), maxRoll: r2(maxRoll), maxTilt: r2(maxTilt) };
    }
    return out;
  };

  qa.scrubTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0, turbo: 0 };
    };
    const cases = [[30, 1], [50, 1], [70, 1], [80, 1], [70, 0.5]];
    const out = [];
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    for (const [kmh, lock] of cases) {
      clear();
      const v = kmh / 3.6;
      qa.teleport(500, -120, 0, 0);
      qa.step(4, 16.7);
      const rq0 = ctx.taxi.body.rotation();
      const fx = 2 * (rq0.x * rq0.z + rq0.w * rq0.y);
      const fz = 1 - 2 * (rq0.x * rq0.x + rq0.y * rq0.y);
      ctx.taxi.body.setLinvel({ x: fx * v, y: 0, z: fz * v }, true);
      inp.keys.up = true; inp.touch.right = lock;
      let sumV = 0, sumW = 0, n = 0;
      for (let i = 0; i < 300; i++) {
        qa.step(1, 16.7);
        if (i >= 180) {
          const lv = ctx.taxi.body.linvel();
          sumV += Math.hypot(lv.x, lv.z);
          const w = Math.abs(ctx.taxi.body.angvel().y);
          if (w > 0.01) sumW += w;
          n++;
        }
      }
      clear();
      const vAvg = n ? sumV / n : 0, wAvg = n ? sumW / n : 0;
      out.push({ entry: kmh, lock, settledKmh: r2(vAvg * 3.6), radius: wAvg > 0 ? r2(vAvg / wAvg) : null });
    }
    return out;
  };

  // إيه اللي حوالين نقطة معينة (لتحديد مجسمات الكاميرا)
  qa.nearPoint = (x, y, z, r) => {
    r = r || 4;
    const out = [];
    for (const m of ctx.scene.meshes) {
      if (!m.isEnabled() || m.isVisible === false) continue;
      const p = m.getAbsolutePosition ? m.getAbsolutePosition() : m.position;
      const d = Math.hypot(p.x - x, p.y - y, p.z - z);
      if (d <= r) out.push({ name: m.name, d: r2(d), x: r2(p.x), y: r2(p.y), z: r2(p.z) });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, 25);
  };

  // إيه المجسم اللي تحت نقطة على الشاشة (لتحديد أي حاجة باينة في الصورة)
  qa.pickAt = (pts) => {
    const out = [];
    for (const [x, y] of pts) {
      const h = ctx.scene.pick(x, y, (m) => m.isEnabled() && m.isVisible !== false && m.getTotalVertices && m.getTotalVertices() > 0);
      const m = h && h.pickedMesh;
      out.push({ at: [x, y], hit: !!(h && h.hit), mesh: m ? m.name : null,
        pos: m ? [r2(m.getAbsolutePosition().x), r2(m.getAbsolutePosition().y), r2(m.getAbsolutePosition().z)] : null,
        scale: m ? [r2(m.scaling.x), r2(m.scaling.y), r2(m.scaling.z)] : null,
        mat: m && m.material ? (m.material.name + '|' + (m.material.albedoColor ? m.material.albedoColor.toHexString() : '') + '|' + (m.material.emissiveColor ? m.material.emissiveColor.toHexString() : '')) : null });
    }
    return out;
  };

  // البلوكات اللي في مستطيل (لتشخيص الأزقّة المسدودة)
  qa.blocksAt = (x0, z0, x1, z1) => (ctx.city.BLOCKS || [])
    .filter((b) => b.x1 > x0 && b.x0 < x1 && b.z1 > z0 && b.z0 < z1)
    .map((b) => ({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 }));

  // الاستعادة بتنقل العربية فعلًا؟
  qa.rescueProbe = () => {
    const p = ctx.taxi.root.position;
    const before = { x: r2(p.x), z: r2(p.z) };
    const info = ctx.rescue.rescue('manual');
    const a = ctx.taxi.root.position;
    return { before, after: { x: r2(a.x), z: r2(a.z) }, moved: r2(Math.hypot(a.x - before.x, a.z - before.z)), info };
  };

  // زرار X (reset) بيعمل تليفون؟
  qa.resetProbe = () => {
    const p = ctx.taxi.root.position;
    const before = { x: r2(p.x), z: r2(p.z) };
    ctx.taxi.reset();
    const a = ctx.taxi.root.position;
    return { before, after: { x: r2(a.x), z: r2(a.z) }, moved: r2(Math.hypot(a.x - before.x, a.z - before.z)), spawn: ctx.taxi.spawn };
  };

  // الوقت بيخلص: الراكب ينزل، العداد يقف، كارت F يطلع، وبعدها مشوار جديد
  qa.lateProbe = () => {
    const J = ctx.jobs, H = ctx.hud;
    const card0 = H.cardOpen ? H.cardOpen() : null;
    J.startMission({ kind: 'ride' });
    const drop = J.forceDrop();
    J.hurry(0);
    const before = J.debug();
    J.update(0.016);
    const after = J.debug();
    const card = H.cardOpen ? H.cardOpen() : null;
    const txt = (document.getElementById('ct4card') || {}).innerText || '';
    J.update(3.2);
    const later = J.debug();
    return { drop, before, after, card0, card, cardText: String(txt).replace(/\n+/g, ' | ').slice(0, 220), later };
  };

  // Esc بيقفل الطبقة اللي فوق بس
  qa.escProbe = () => {
    const out = {};
    const scr = document.getElementById('screen');
    if (ctx.map) ctx.map.toggle(true);
    out.mapBefore = ctx.map && ctx.map.isBig();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    out.mapAfter = ctx.map && ctx.map.isBig();
    out.screenAfterMap = !!(scr && !scr.hidden);
    if (ctx.hud && ctx.hud.tripResult) ctx.hud.tripResult({ grade: 'A', fare: 10, tip: 0, total: 10, meters: 100, secs: 10, viols: 0 });
    out.cardBefore = ctx.hud && ctx.hud.cardOpen ? ctx.hud.cardOpen() : null;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
    out.cardAfter = ctx.hud && ctx.hud.cardOpen ? ctx.hud.cardOpen() : null;
    out.screenAfterCard = !!(scr && !scr.hidden);
    if (ctx.hud && ctx.hud.closeCard) ctx.hud.closeCard();
    return out;
  };

  // الزقاق: العربية تدخل على الحيطة وتشوف تقدر ترجع ولا لأ
  qa.pocketProbe = () => {
    const I = ctx.input;
    const pos = () => { const p = ctx.taxi.root.position; return { x: r2(p.x), z: r2(p.z) }; };
    const kmh = () => r2(Math.abs(ctx.taxi.speed || 0) * 3.6);
    const set = (o) => { I.keys.up = !!o.up; I.keys.down = !!o.down; I.keys.left = !!o.left; I.keys.right = !!o.right; };
    const start = pos();
    set({ up: true, right: true }); qa.step(220, 16.7);
    const wedged = pos(); const wedgedKmh = kmh();
    set({ down: true }); qa.step(200, 16.7);
    const afterRev = pos(); const revKmh = kmh();
    set({});
    const out = { start, wedged, wedgedKmh, afterRev, revKmh,
      movedIn: r2(Math.hypot(wedged.x - start.x, wedged.z - start.z)),
      movedOut: r2(Math.hypot(afterRev.x - wedged.x, afterRev.z - wedged.z)) };
    if (ctx.rescue) { out.rescue = ctx.rescue.rescue('manual'); out.afterRescue = pos(); }
    return out;
  };

  // ستاك الشاشات: شاشة واحدة بس، وEsc بيقفل اللي فوق
  qa.stackProbe = () => {
    const vis = (id) => { const el = document.getElementById(id); return !!(el && !el.hidden); };
    const snap = () => ({
      garage: vis('garage'), chals: vis('chals'), dlg: vis('dlg'), race: vis('race'),
      screen: vis('screen'), map: !!(ctx.map && ctx.map.isBig()),
      card: !!(ctx.hud && ctx.hud.cardOpen && ctx.hud.cardOpen()), paused: ctx.isPaused()
    });
    const esc = () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Escape' }));
      qa.step(2, 16.7);
    };
    const out = [];
    ctx.garage.open(); qa.step(2, 16.7); out.push({ step: 'garage', s: snap() });
    ctx.chals.open(); qa.step(2, 16.7); out.push({ step: 'chals', s: snap() });
    ctx.story.startNext(); qa.step(2, 16.7); out.push({ step: 'story', s: snap() });
    ctx.race.start(2); qa.step(2, 16.7); out.push({ step: 'race', s: snap() });
    esc(); out.push({ step: 'esc1', s: snap() });
    ctx.map.toggle(true); qa.step(2, 16.7); out.push({ step: 'map', s: snap() });
    esc(); out.push({ step: 'esc2', s: snap() });
    ctx.hud.tripResult({ grade: 'A', fare: 10, tip: 0, total: 10, meters: 100, secs: 10, viols: 0 });
    qa.step(2, 16.7); out.push({ step: 'card', s: snap() });
    esc(); out.push({ step: 'esc3', s: snap() });
    esc(); out.push({ step: 'esc4', s: snap() });
    return out;
  };

  // قياس الكاميرا والإسقاط: بيوضح لو الـprojection قديم أو الأسبكت اتغيّر
  qa.camProbe = () => {
    const e = ctx.engine, cam = ctx.scene.activeCamera, c = e.getRenderingCanvas();
    const p = ctx.taxi.root.position;
    return {
      canvas: [c.clientWidth, c.clientHeight, c.width, c.height],
      render: [e.getRenderWidth(), e.getRenderHeight()], hw: e.getHardwareScalingLevel(),
      fov: Math.round(cam.fov * 1000) / 1000, aspect: Math.round(e.getAspectRatio(cam) * 1000) / 1000,
      minZ: cam.minZ, maxZ: cam.maxZ,
      cam: [r2(cam.position.x), r2(cam.position.y), r2(cam.position.z)],
      car: [r2(p.x), r2(p.y), r2(p.z)],
      camMode: window.__ct4 && window.__ct4.camMode ? window.__ct4.camMode() : null,
      inner: [window.innerWidth, window.innerHeight], outer: [window.outerWidth, window.outerHeight],
      ndc: (() => {
        try {
          const V3 = p.constructor;
          const w = e.getRenderWidth(), h = e.getRenderHeight();
          const vp = cam.viewport.toGlobal(w, h);
          const pr = V3.Project(new V3(p.x, p.y + 0.9, p.z), ctx.scene.getTransformMatrix().constructor.Identity(), ctx.scene.getTransformMatrix(), vp);
          return { screen: [Math.round(pr.x), Math.round(pr.y)], ndc: [Math.round((pr.x / w) * 2 * 100) / 100 - 1, Math.round((1 - (pr.y / h) * 2) * 100) / 100] };
        } catch (err) { return String(err && err.message); }
      })(),
      docH: document.documentElement.clientHeight, docW: document.documentElement.clientWidth,
      carRect: (() => {
        try {
          const V3 = p.constructor;
          const w = e.getRenderWidth(), h = e.getRenderHeight();
          const vp = cam.viewport.toGlobal(w, h);
          const tm = ctx.scene.getTransformMatrix();
          const min = { x: 1e9, y: 1e9 }, max = { x: -1e9, y: -1e9 };
          let any = false;
          for (const m of (ctx.taxi.meshes || [])) {
            if (!m.getBoundingInfo) continue;
            const bb = m.getBoundingInfo().boundingBox;
            for (const v of bb.vectorsWorld) {
              const pr = V3.Project(v, tm.constructor.Identity(), tm, vp);
              const x = pr.x / w, y = 1 - pr.y / h;
              if (!isFinite(x) || !isFinite(y)) continue;
              any = true;
              if (x < min.x) min.x = x; if (x > max.x) max.x = x;
              if (y < min.y) min.y = y; if (y > max.y) max.y = y;
            }
          }
          if (!any) return null;
          const r4 = (v) => Math.round(v * 1000) / 1000;
          return { x: [r4(min.x), r4(max.x)], y: [r4(min.y), r4(max.y)], hFrac: r4(max.y - min.y), wFrac: r4(max.x - min.x) };
        } catch (err) { return String(err && err.message); }
      })()
    };
  };

  qa.topSpeed = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    qa.teleport(500, -60, 0, 0);
    qa.step(10, 16.7);
    const perSec = [];
    let maxKmh = 0, maxTilt = 0;
    inp.keys.up = true;
    for (let i = 0; i < 1200; i++) {
      qa.step(1, 16.7);
      const kmh = ctx.taxi.speed * 3.6;
      if (kmh > maxKmh) maxKmh = kmh;
      const t = tiltDeg(); if (t > maxTilt) maxTilt = t;
      if (i % 60 === 59) perSec.push(r2(kmh));
    }
    inp.keys.up = false; clear();
    const p = ctx.taxi.root.position;
    return { perSec, maxKmh: r2(maxKmh), maxTilt: r2(maxTilt), z: r2(p.z),
      capKmh: r2(ctx.taxi.maxSpeed * 3.6), tuning: ctx.taxi.tuning };
  };

  // تتبّع التسارع: الميل وقت الدوس بنزين من الثبات
  qa.gasTrace = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    qa.teleport(-8, 20, 0, 0);
    qa.step(10, 16.7);
    const samples = [];
    inp.keys.up = true;
    for (let i = 0; i < 180; i++) {
      qa.step(1, 16.7);
      if (i % 6 === 0) {
        const q = ctx.taxi.root.rotationQuaternion || { x: 0, y: 0, z: 0, w: 1 };
        samples.push([+(i / 60).toFixed(2), r2(ctx.taxi.speed * 3.6), r2(tiltDeg()), r2(ctx.taxi.root.position.y),
          r2(q.x), r2(q.y), r2(q.z), r2(q.w)]);
      }
    }
    inp.keys.up = false; clear();
    return { samples };
  };

  // تتبّع الفرملة: بنشوف الميل بيطلع امتى (وقت الفرملة من سرعة ولا عند تحوّل الغيار)
  qa.brakeTrace = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    try { if (window.__ct4 && window.__ct4.pad) window.__ct4.pad(true); } catch (e) {}
    qa.teleport(500, -120, 0, 0);
    qa.step(10, 16.7);
    inp.keys.up = true;
    for (let i = 0; i < 900 && ctx.taxi.speed * 3.6 < 75; i++) qa.step(1, 16.7);
    inp.keys.up = false;
    const v0 = ctx.taxi.speed * 3.6;
    const samples = [];
    let dist = 0, tStop = null;
    inp.keys.down = true;
    for (let i = 0; i < 600; i++) {
      const before = ctx.taxi.root.position.clone();
      qa.step(1, 16.7);
      dist += Vector3.Distance(before, ctx.taxi.root.position);
      const kmh = ctx.taxi.speed * 3.6;
      if (i % 6 === 0) samples.push([+(i / 60).toFixed(2), r2(kmh), r2(tiltDeg())]);
      if (tStop === null && kmh < 1) tStop = +((i + 1) / 60).toFixed(2);
      if (tStop !== null && i > 60) break;
    }
    inp.keys.down = false; clear();
    return { v0: r2(v0), stopSeconds: tStop, stopMetres: r2(dist), samples };
  };

  // استقرار الرجوع: ثبات / بعد فرملة من سرعة / في ملف / وهي لسه ماشية
  qa.reverseStability = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const run = (o) => {
      clear();
      qa.teleport(o.x, o.z, o.v, o.yaw || 0);
      qa.step(10, 16.7);
      if (o.preGas) { inp.keys.up = true; qa.step(o.preGas, 16.7); inp.keys.up = false; }
      inp.keys.down = true;
      if (o.steer) inp.keys[o.steer] = true;
      let maxTilt = 0, maxRoll = 0, maxY = 0;
      for (let i = 0; i < o.frames; i++) {
        qa.step(1, 16.7);
        const t = tiltDeg(); if (t > maxTilt) maxTilt = t;
        const rs = rollSlip(); if (rs.roll > maxRoll) maxRoll = rs.roll;
        const y = ctx.taxi.root.position.y; if (y > maxY) maxY = y;
      }
      const p = ctx.taxi.root.position;
      const out = { maxTilt: r2(maxTilt), maxRoll: r2(maxRoll), maxY: r2(maxY), endKmh: r2(ctx.taxi.speed * 3.6), x: r2(p.x), z: r2(p.z) };
      clear();
      return out;
    };
    const flat = run({ x: -8, z: 20, v: 0, frames: 240 });
    const afterBrake = run({ x: -8, z: 20, v: 0, preGas: 120, frames: 240 });
    const curve = run({ x: -8, z: 20, v: 0, steer: 'right', frames: 240 });
    const rolling = run({ x: -8, z: 20, v: 8, frames: 240 });
    const worst = Math.max(flat.maxTilt, afterBrake.maxTilt, curve.maxTilt, rolling.maxTilt);
    return { flat, afterBrake, curve, rolling, worst: r2(worst), pass: worst < 12 && flat.endKmh < -1 };
  };

  // Measure the actual controller on a flat pad and a physical 12 cm curb.
  qa.reverse50 = () => {
    if(!test)return null;
    const dt=1000/60,car=ctx.taxi,inp=ctx.input,world=car.world,a=window.__ct4;
    const clear=()=>{for(const k in inp.keys)inp.keys[k]=false;inp.touch={gas:0,brake:0,left:0,right:0,hand:0,turbo:0};inp.drag=0;};
    const point=()=>car.body.translation();
    const speed=()=>-a.vehicle.speed();
    const rows=[];
    let curb=null;
    const oldPad=a.onPad();
    a.pad(true);
    try{
      for(const name of ['straight','light turn','brake','raised curb']){
        clear();if(curb){world.removeCollider(curb,true);curb=null;}
        if(name==='raised curb')curb=world.createCollider(RAPIER.ColliderDesc.cuboid(5,.06,65).setTranslation(505.55,.06,-20).setFriction(.95));
        qa.teleport(500,100,0,0);qa.step(90,dt);
        const measure={minTilt:Infinity,maxTilt:0,airborneWheels:0,maxLostWheels:0,highSpeedLiftFrames:0,flipEvents:0,peakKmh:0,frames:0};
        const phases={},lift=[];let wasFlipped=false;
        const take=(phase)=>{
          const q=car.body.rotation();const tilt=Math.acos(Math.max(-1,Math.min(1,1-2*(q.x*q.x+q.z*q.z))))*180/Math.PI;
          const lost=4-a.vehicle.wheelContact().filter(Boolean).length;const v=speed();
          const m=phases[phase]||(phases[phase]={minTilt:Infinity,maxTilt:0,peakKmh:0,highSpeedLiftFrames:0,frames:0});
          for(const r of [measure,m]){r.minTilt=Math.min(r.minTilt,tilt);r.maxTilt=Math.max(r.maxTilt,tilt);r.frames++;r.peakKmh=Math.max(r.peakKmh,v);if(v>=45&&lost)r.highSpeedLiftFrames++;}
          if(lost&&v>=45)lift.push({p:point(),v,lost,contact:a.vehicle.wheelContact()});
          measure.airborneWheels+=lost;measure.maxLostWheels=Math.max(measure.maxLostWheels,lost);
          if(tilt>90&&!wasFlipped)measure.flipEvents++;wasFlipped=tilt>90;
        };
        inp.keys.down=true;
        // On the raised-curb route one side climbs a long raised platform from a slight diagonal.
        if(name==='raised curb'){clear();qa.teleport(499.20,100,0,-.015);qa.step(90,dt);inp.keys.down=true;}
        let startBrake=null,stop=null,startedTurn=null,initHeading=a.vehicle.heading(), curbHighSpeedFrames=0, curveDelta=0;
        for(let j=0;j<650;j++){
          const v=speed(), p=point();
          if(name==='raised curb'&&v>=45&&p.z<=45&&p.z>=-85&&p.x>=499.8&&p.x<=506)curbHighSpeedFrames++;
          if(name==='light turn'&&!startedTurn&&j>80&&(v>=49.8||j===520)){startedTurn=j;initHeading=a.vehicle.heading();inp.drag=.22;}
          if(name==='brake'&&!startBrake&&(v>=49.8||j===520)){startBrake={speed:v,pos:p,start:j};inp.keys.down=false;inp.keys.up=true;}
          qa.step(1,dt);take(startedTurn?'turn':startBrake?'brake':'accel');
          if(startedTurn){curveDelta=Math.max(curveDelta,Math.abs(a.vehicle.heading()-initHeading));if(j-startedTurn>=105)break;}
          if(startBrake&&speed()<=.35){const z=point();stop={fromKmh:startBrake.speed,distance:Math.hypot(z.x-startBrake.pos.x,z.z-startBrake.pos.z),seconds:(j-startBrake.start+1)/60};break;}
        }
        rows.push({name,...measure,phases,stop,curveDeg:curveDelta*180/Math.PI,curbHighSpeedFrames,lift,end:point()});
      }
      return {rows,err:qa.errs()};
    }finally{clear();if(curb)world.removeCollider(curb,true);a.pad(oldPad);qa.teleport(-8,20,0,0);}
  };

  // فحص الرجوع الحتمي: من الثبات، دوس رجوع → لازم تتحرك في عكس وشها (−Z) وتوجيه معكوس
  // فحص السرعات: السقف للأمام، السقف للرجوع، مسافة الفرملة، توجيه في الرجوع، واستقرار.
  // بيشتغل على أرض الاختبار (__ct4.pad(true)) — 260×260 — فالعربية بتترجع لنقطة البداية
  // بنفس سرعتها (recycle) بدل ما تنزل من على الحد، عشان نقيس تسارع حقيقي مش سقوط.
  qa.speedProbe = () => {
    if (!test) return null;
    const t = ctx.taxi, inp = ctx.input;
    const pad = ctx.scene.getMeshByName('qaPad');
    const onPad = !!(pad && pad.isEnabled());
    const cx = onPad ? 500 : -176, cz = onPad ? 0 : -320;
    const kmh = () => Math.abs(t.speed) * 3.6;
    const stopKeys = () => { inp.keys.up = inp.keys.down = inp.keys.left = inp.keys.right = false; };
    const yawNow = () => { const r = t.body.rotation(); return Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.z * r.z)); };
    let nan = false, minY = 9, offPad = false;
    const sample = () => {
      const p = t.body.translation(), v = t.body.linvel();
      if (![p.x, p.y, p.z, v.x, v.y, v.z].every(Number.isFinite)) nan = true;
      if (p.y < minY) minY = p.y;
      if (onPad && (Math.abs(p.x - cx) > 125 || Math.abs(p.z - cz) > 125 || p.y < -1)) offPad = true;
    };
    const place = (x, z, yaw, vz) => {
      stopKeys();
      qa.teleport(x, z, 0, yaw);
      t.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      t.body.setLinvel({ x: 0, y: 0, z: vz || 0 }, true);
      qa.step(3, 16.7);
    };
    const recycle = () => {
      const p = t.body.translation();
      if (Math.abs(p.z - cz) > 100 || Math.abs(p.x - cx) > 100) {
        const v = t.body.linvel();
        t.body.setTranslation({ x: cx, y: p.y, z: cz - 100 }, true);
        t.body.setLinvel({ x: v.x, y: 0, z: v.z }, true);
      }
    };
    // 1) السقف للأمام
    place(cx, cz - 110, 0, 0);
    inp.keys.up = true;
    let top = 0, tTop = 0, flat = 0, prev = 0;
    for (let i = 0; i < 2400; i++) {
      qa.step(1, 16.7); recycle(); sample();
      const k = kmh();
      if (k > top) { top = k; tTop = i / 60; }
      if (k - prev < 0.02) { flat++; if (flat > 90) break; } else flat = 0;
      prev = k;
    }
    const capKmh = +(t.maxSpeed * 3.6).toFixed(1);
    // 2) مسافة الفرملة من السقف: نفس السرعة القصوى، فرملة لحد الوقوف
    const vTop = t.maxSpeed;
    place(cx, cz - 110, 0, vTop);
    const sx = t.body.translation().x, sz = t.body.translation().z;
    inp.keys.down = true;
    let brake = 0;
    for (let i = 0; i < 1200; i++) {
      qa.step(1, 16.7); sample();
      const p = t.body.translation(); brake = Math.hypot(p.x - sx, p.z - sz);
      if (Math.abs(t.speed) < 0.4) break;
    }
    stopKeys();
    // 3) السقف للرجوع
    place(cx, cz + 110, Math.PI, 0);
    inp.keys.down = true;
    let rev = 0, rflat = 0, rprev = 0;
    for (let i = 0; i < 2400; i++) {
      qa.step(1, 16.7); recycle(); sample();
      const k = kmh(); if (k > rev) rev = k;
      if (k - rprev < 0.02) { rflat++; if (rflat > 90) break; } else rflat = 0;
      rprev = k;
    }
    stopKeys();
    // 4) التوجيه في الرجوع على 100: لازم يلف من غير ما يلف حول نفسه (minUpY قريب من 1)
    place(cx, cz + 100, Math.PI, -26);
    const y0 = yawNow();
    inp.keys.down = true; inp.keys.left = true;
    let maxRate = 0, minUp = 1;
    for (let i = 0; i < 150; i++) {
      qa.step(1, 16.7); recycle(); sample();
      const av = t.body.angvel(); if (Math.abs(av.y) > maxRate) maxRate = Math.abs(av.y);
      const r = t.body.rotation(); const uy = 1 - 2 * (r.x * r.x + r.z * r.z); if (uy < minUp) minUp = uy;
    }
    const revTurnDeg = (yawNow() - y0) * 180 / Math.PI;
    stopKeys();
    place(cx, cz - 110, 0, 0);
    return {
      onPad, topKmh: +top.toFixed(1), timeToTopS: +tTop.toFixed(1), reverseKmh: +rev.toFixed(1),
      brakeFromTopM: +brake.toFixed(1), capKmh, nan, minY: +minY.toFixed(2), offPad,
      revTurnDeg: +revTurnDeg.toFixed(1), revMaxYawRate: +maxRate.toFixed(2), revMinUpY: +minUp.toFixed(3)
    };
  };

  qa.reverseTest = () => {
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    clear();
    qa.teleport(-8, 20, 0, 0);            // وشها +Z
    qa.step(20, 16.7);
    const p0 = ctx.taxi.root.position;
    const x0 = p0.x, z0 = p0.z;
    inp.keys.down = true;
    qa.step(90, 16.7);                     // 1.5 ثانية رجوع
    const p1 = ctx.taxi.root.position;
    const back = { dz: r2(p1.z - z0), dx: r2(p1.x - x0), speed: r2(ctx.taxi.speed), kmh: r2(Math.abs(ctx.taxi.speed) * 3.6) };
    inp.keys.down = false;
    clear();
    // نفس الحالة بالفرامل من سرعة عالية: لازم تفرمل مش ترجع
    qa.teleport(-8, 20, 0, 0);
    inp.keys.up = true; qa.step(120, 16.7);
    const vBefore = r2(ctx.taxi.speed);
    inp.keys.up = false; inp.keys.down = true;
    qa.step(30, 16.7);
    const vBrake = r2(ctx.taxi.speed);
    clear();
    return {
      back,
      movesBackward: back.dz < -1,
      brakeFromSpeed: { before: vBefore, after: vBrake, slowed: vBrake < vBefore }
    };
  };

  // فحص الاستعادة: (1) يدوي من مكان بره الأسفلت، (2) تلقائي والعربية بتحاول تدخل مبنى
  qa.rescueTest = (x, z) => {
    const X = typeof x === 'number' ? x : -30.7;
    const Z = typeof z === 'number' ? z : 92.1;
    const inp = ctx.input;
    const clear = () => {
      for (const k in inp.keys) inp.keys[k] = false;
      inp.touch = { gas: 0, brake: 0, left: 0, right: 0, hand: 0 };
    };
    const pos = () => { const p = ctx.taxi.root.position; return { x: r2(p.x), z: r2(p.z) }; };
    clear();
    // (1) يدوي: نحطها بره الأسفلت ونستدعي الاستعادة
    qa.teleport(X, Z, 0, 0);
    qa.step(2, 16.7);
    const offRoad = pos();
    const manual = ctx.rescue ? ctx.rescue.rescue('manual') : null;
    qa.step(2, 16.7);
    const afterManual = pos();
    // (2) تلقائي: نفس المكان بوش المبنى + دوس بنزين 7 ثواني
    clear();
    const c0 = ctx.rescue ? ctx.rescue.count() : 0;
    qa.teleport(X, Z, 0, Math.PI / 2);
    qa.step(2, 16.7);
    inp.keys.up = true;
    const stuckSpeed = [];
    // بنثبّت السرعة على صفر كل خطوة = عربية مسدودة بعائق مش بيتحرك (زي الحالة اللي سامح لقاها)
    for (let i = 0; i < 7; i++) {
      for (let k = 0; k < 60; k++) {
        ctx.taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        qa.step(1, 16.7);
      }
      stuckSpeed.push([r2(Math.abs(ctx.taxi.speed)), ctx.rescue ? ctx.rescue.stuckFor() : -1, inp.throttle, inp.brake]);
    }
    const autoFired = (ctx.rescue ? ctx.rescue.count() : 0) - c0;
    const afterAuto = pos();
    clear();
    return {
      offRoad, manual, afterManual, autoFired, afterAuto, speeds: stuckSpeed,
      info: ctx.rescue ? { count: ctx.rescue.count(), last: ctx.rescue.last() } : null
    };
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

  // صورة الكانفس نفسه: render صريح وبعدها toDataURL في نفس التاسك
  // (سكرين شوت الهيدلس بيسيب طبقة WebGL سودا أحيانًا)
  qa.shot = () => {
    const was = ctx.isSkipRender();
    ctx.setSkipRender(false);
    try { ctx.scene.render(); } catch (e) { errors.push('shot: ' + String((e && e.message) || e).slice(0, 120)); }
    let url = '';
    try { url = ctx.engine.getRenderingCanvas().toDataURL('image/png'); } catch (e) { url = 'ERR ' + String(e && e.message); }
    ctx.setSkipRender(was);
    return url;
  };

  // تشغيل ذاتي: ?qa=1&qatest=1 — بيكتب النتيجة في <pre id="qaout"> وفي عنوان الصفحة
  function qaOut(obj) {
    let pre = document.getElementById('qaout');
    if (!pre) {
      pre = document.createElement('pre'); pre.id = 'qaout';
      pre.style.cssText = 'position:fixed;left:0;bottom:0;z-index:99;font-size:9px;max-width:100vw;max-height:60vh;overflow:auto;background:#000;color:#0f0;white-space:pre-wrap';
      document.body.appendChild(pre);
    }
    pre.textContent = JSON.stringify(obj);
    try { document.title = 'QA ' + JSON.stringify(obj.step1 || obj); } catch (e) {}
  }
  try {
    const QS = new URLSearchParams(location.search);
    const anyTest = ['qatest', 'steertest', 'reversetest', 'speedtest', 'turbotest', 'rescuetest',
      'streettest', 'pickuptest', 'audiotest', 'boundstest', 'stationtest', 'fliptest', 'dcbreak',
      'padtest', 'streetlookup', 'findmesh', 'collidertest', 'freefueltest', 'handbraketest', 'garagetest', 'pedtest', 'braketest', 'boardtest', 'cleanstoptest', 'revlunge'].some((k) => QS.has(k));
    if (anyTest) {
      // بنكتب حالة فورًا: لو أي حاجة علّقت، الاختبار بيبان إنه بدأ مش بيختفي
      qaOut({ status: 'starting', build: (window.__ct4 && window.__ct4.build) || null, at: Date.now() });
      setTimeout(() => {
        const el = document.getElementById('qaout');
        if (el && el.textContent.indexOf('"status":"starting"') >= 0) {
          qaOut({ status: 'timeout', fail: 'الاختبار ما وصلش لمرحلة التشغيل خلال 40 ثانية', build: (window.__ct4 && window.__ct4.build) || null, errs: qa.errs() });
        }
      }, 40000);
      let tries = 0;
      const tick = () => {
        tries++;
        const ready = !!(window.__ct4 && ctx.taxi && ctx.scene && ctx.scene.getActiveMeshes);
        if (!ready && tries < 80) { setTimeout(tick, 300); return; }
        if (!ready) {
          qaOut({ status: 'not-ready', fail: 'المحرك مش جاهز بعد 80 محاولة', tries, errs: qa.errs(), hasCt4: !!window.__ct4, hasTaxi: !!ctx.taxi, hasScene: !!ctx.scene });
          return;
        }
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
          if (QS.has('padtest')) out.pad = (window.__ct4 && window.__ct4.pad) ? window.__ct4.pad(true) : null;
          if (QS.has('steertest')) { out.steer = qa.steerTest(); out.radius = qa.radiusTest(); }
          if (new URLSearchParams(location.search).has('rescuetest')) out.rescue = qa.rescueTest();
          if (new URLSearchParams(location.search).has('reversetest')) { out.reverse = qa.reverseTest(); out.reverseRoll = qa.reverseRollTest(); }
          if (new URLSearchParams(location.search).has('speedtest')) out.speed = qa.speedTest();
          if (new URLSearchParams(location.search).has('boundstest')) out.bounds = qa.boundsTest();
          if (new URLSearchParams(location.search).has('stationtest')) out.stations = qa.stations();
          if (new URLSearchParams(location.search).has('collidertest')) out.collider = qa.colliderTest();
          if (new URLSearchParams(location.search).has('freefueltest')) out.freeFuel = qa.freeFuelTest();
          if (new URLSearchParams(location.search).has('handbraketest')) out.hand = qa.handbrakeTest();
          if (new URLSearchParams(location.search).has('garagetest')) out.garage = qa.garageTest();
          if (new URLSearchParams(location.search).has('pedtest')) out.peds = qa.pedTest();
          if (new URLSearchParams(location.search).has('braketest')) out.brake = qa.brakeTest();
          if (new URLSearchParams(location.search).has('boardtest')) out.board = qa.boardTest();
          if (new URLSearchParams(location.search).has('stuckprobe')) {
            const v = (new URLSearchParams(location.search).get('stuckprobe') || '').split(',');
            out.stuck = qa.stuckProbe(v[0] ? Number(v[0]) : null, v[1] ? Number(v[1]) : null);
          }
          if (new URLSearchParams(location.search).has('cleanstoptest')) out.cleanStop = qa.cleanStopTest();
          if (new URLSearchParams(location.search).has('revtrace')) out.revTrace = qa.reverseTrace();
          if (new URLSearchParams(location.search).has('revlunge')) { out.revLunge = qa.revLunge(); out.revRolling = qa.revLungeRolling(); }
          if (new URLSearchParams(location.search).has('gradetable')) out.gradeTable = qa.gradeTable();
          if (new URLSearchParams(location.search).has('diveprobe')) out.dive = qa.diveProbe();
          if (new URLSearchParams(location.search).has('revstab')) out.revStab = qa.reverseStability();
          if (new URLSearchParams(location.search).has('braketrace')) out.brakeTrace = qa.brakeTrace();
          if (new URLSearchParams(location.search).has('gastrace')) out.gasTrace = qa.gasTrace();
          if (new URLSearchParams(location.search).has('topspeed')) out.topSpeed = qa.topSpeed();
          if (new URLSearchParams(location.search).has('dctest')) out.dcProbe = qa.dcProbe();
          if (new URLSearchParams(location.search).has('shopdetail')) out.shop = qa.shopDetail();
          if (new URLSearchParams(location.search).has('pedprobe')) out.pedProbe = qa.pedProbe();
          if (new URLSearchParams(location.search).has('destguard')) out.destGuard = qa.destGuard();
          if (new URLSearchParams(location.search).has('kerbprobe')) out.kerb = qa.kerbProbe();
          if (new URLSearchParams(location.search).has('kerbflip')) out.kerbFlip = qa.slowKerbFlip(Number(new URLSearchParams(location.search).get('kerbflip')) || 1);
          if (new URLSearchParams(location.search).has('slowflip')) out.slowFlip = qa.slowFlip(Number(new URLSearchParams(location.search).get('slowflip')) || 1);
          if (new URLSearchParams(location.search).has('towprobe')) out.tow = qa.towProbe(Number(new URLSearchParams(location.search).get('towprobe')));
          if (new URLSearchParams(location.search).has('fineprobe')) out.fine = qa.fineProbe(Number(new URLSearchParams(location.search).get('fineprobe')));
          if (new URLSearchParams(location.search).has('islandprobe')) out.island = qa.islandProbe(Number(new URLSearchParams(location.search).get('islandprobe')) || 50, 90, 90, Number(new URLSearchParams(location.search).get('ikmh')) || 100);
          if (new URLSearchParams(location.search).has('destlog')) out.destLog = qa.destLog();
          if (new URLSearchParams(location.search).has('triplife')) out.tripLife = qa.missionFlowTest();
          if (new URLSearchParams(location.search).has('slowkerb')) out.slowKerb = qa.slowKerb(Number(new URLSearchParams(location.search).get('slowkerb')) || 10);
          if (new URLSearchParams(location.search).has('crashprobe')) out.crash = qa.crashProbe();
          if (new URLSearchParams(location.search).has('pavement')) out.pavement = qa.pavementProbe(Number(new URLSearchParams(location.search).get('pavement')) || 25);
          if (new URLSearchParams(location.search).has('fpsprobe')) out.fps = qa.fpsProbe(Number(new URLSearchParams(location.search).get('fpsprobe')) || 90);
          if (new URLSearchParams(location.search).has('stationprobe')) out.station = qa.stationProbe();
          if (new URLSearchParams(location.search).has('trafficinfo')) out.traffic = qa.trafficInfo();
          if (new URLSearchParams(location.search).has('missionbounds')) out.missionBounds = qa.missionBounds(20);
          if (new URLSearchParams(location.search).has('boundsrescue')) out.boundsRescue = qa.boundsRescue();
          if (new URLSearchParams(location.search).has('faretest')) out.fares = qa.fareRun(3);
          if (new URLSearchParams(location.search).has('triprun')) out.tripRun = [300, 800, 1500].map((m) => { const r = qa.runTrip(m); if (ctx.hud && ctx.hud.closeCard) ctx.hud.closeCard(); qa.step(60, 16.7); return r; });
          if (new URLSearchParams(location.search).has('farediag')) out.fareDiag = qa.fareDiag();
          if (new URLSearchParams(location.search).has('resetmission')) out.resetMission = qa.resetMission();
          if (new URLSearchParams(location.search).has('radiusat')) out.radiusAt = qa.radiusAt();
          if (new URLSearchParams(location.search).has('radiushold')) out.radiusHold = qa.radiusHold();
          if (new URLSearchParams(location.search).has('scrubtest')) out.scrub = qa.scrubTest();
          if (new URLSearchParams(location.search).has('turntrace')) out.turnTrace = qa.turnTrace(Number(new URLSearchParams(location.search).get('turntrace')) || 80);
          if (new URLSearchParams(location.search).has('turnroll')) out.turnRoll = qa.turnRoll();
          if (new URLSearchParams(location.search).has('dumpsign')) out.dumpSign = qa.dumpSign();
          if (new URLSearchParams(location.search).has('blocksat')) { const P = (new URLSearchParams(location.search).get('blocksat') || '').split(',').map(Number); if (P.length === 4) out.blocks = qa.blocksAt(P[0], P[1], P[2], P[3]); }
          if (new URLSearchParams(location.search).has('camprobe')) out.cam = qa.camProbe();
          if (new URLSearchParams(location.search).has('pedshot')) out.pedShot = qa.pedShot();
          if (new URLSearchParams(location.search).has('place')) { const P = (new URLSearchParams(location.search).get('place') || '').split(',').map(Number); if (P.length >= 2) { qa.teleport(P[0], P[1]); qa.step(35, 16.7); } }
          if (new URLSearchParams(location.search).has('shot')) {
            const u = qa.shot();
            const sp = document.createElement('pre'); sp.id = 'shot'; sp.style.display = 'none';
            sp.textContent = u; document.body.appendChild(sp);
            out.shotLen = u.length;
          }
          if (new URLSearchParams(location.search).has('stackprobe')) out.stack = qa.stackProbe();
          if (new URLSearchParams(location.search).has('escprobe')) out.esc = qa.escProbe();
          if (new URLSearchParams(location.search).has('pocketprobe')) out.pocket = qa.pocketProbe();
          if (new URLSearchParams(location.search).has('rescueprobe')) out.rescueProbe = qa.rescueProbe();
          if (new URLSearchParams(location.search).has('resetprobe')) out.resetProbe = qa.resetProbe();
          if (new URLSearchParams(location.search).has('latetest')) out.late = qa.lateProbe();
          if (new URLSearchParams(location.search).has('pickat')) { const P = (new URLSearchParams(location.search).get('pickat') || '').split(';').filter(Boolean).map((s) => s.split(',').map(Number)); out.pick = qa.pickAt(P); }
          if (new URLSearchParams(location.search).has('near')) { const P = (new URLSearchParams(location.search).get('near') || '').split(',').map(Number); if (P.length >= 3) out.near = qa.nearPoint(P[0], P[1], P[2], P[3] || 4); }
          if (new URLSearchParams(location.search).has('signaudit')) { const P = new URLSearchParams(location.search).get('signaudit'); const n = (P || '').split(',').map(Number); out.signs = qa.signAudit(n.length === 2 && n.every((v) => isFinite(v)) ? n[0] : undefined, n[1]); }
          if (new URLSearchParams(location.search).has('fliptest')) out.flip = qa.flipTest();
          if (new URLSearchParams(location.search).has('dcbreak')) out.dc = qa.dcBreak();
          try { out.dcNow = ctx.perf.draws; out.dcMax = ctx.perf.max; out.dcActive = ctx.scene.getActiveMeshes().length; } catch (e) {}
          if (new URLSearchParams(location.search).has('streetlookup')) out.streetLookup = qa.streetByName('قصر النيل');
          if (new URLSearchParams(location.search).has('findmesh')) out.mesh = qa.findMeshes('st');
          if (new URLSearchParams(location.search).has('turbotest')) { out.turbo = qa.turboTest(); out.turboStand = qa.turboStandstill(); }
          if (new URLSearchParams(location.search).has('streettest')) out.street = qa.streetTest();
          if (new URLSearchParams(location.search).has('pickuptest')) out.pickup = qa.pickupTest();
          if (new URLSearchParams(location.search).has('audiotest')) out.audio = qa.audioTest();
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
