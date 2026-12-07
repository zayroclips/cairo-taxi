/* الكاميرا: زاوية الرؤية حسب الشاشة، الكاميرا الخلفية، الاهتزاز، واللحظات السينمائية
   Camera: aspect-aware FOV, chase cam, shake and cinematic moments. */
(function () {
  const CT = window.CT;
  const U = CT.U;
  const D2R = Math.PI / 180;

  const C = CT.cam = {
    h: 0,            // اتجاه الكاميرا (بياخد وقت يلحق العربية)
    y: 0,            // ارتفاع الكاميرا بعد التنعيم
    shakeA: 0,       // قوة الاهتزاز الحالية
    shakeD: 0,       // مدة الاهتزاز
    shakeT: 0,       // الوقت الباقي
    sx: 0, sy: 0,    // إزاحة الاهتزاز
    cine: null,      // { type, t, dur }
    blend: 0,        // ١ = لقطة سينمائية، ٠ = كاميرا اللعب
    last: null,      // آخر مكان للقطة عشان الرجوع يبقى ناعم
    mobile: false,
    portrait: false,
    fovBase: 62,
    off: 0,           // زاوية الكاميرا الإضافية
  };

  /** إعادة حساب كل حاجة مربوطة بمقاس الشاشة (بتتنادى كل إطار، رخيصة) */
  C.measure = function () {
    const w = Math.max(1, innerWidth), h = Math.max(1, innerHeight);
    C.mobile = (matchMedia && matchMedia('(pointer: coarse)').matches) || Math.min(w, h) < 560;
    C.portrait = h > w;
    C.w = w; C.h2 = h; C.asp = w / h;
    return C;
  };

  /**
   * زاوية الرؤية: طولية من السرعة، والأفقية ممنوع تقل عن ٦٨ في أي شاشة عرضية.
   * الموبايل الطولي بيعوّض بالمسافة (١.٣٥×) والارتفاع (١.٢×) زي ما الطلب.
   */
  C.fov = function (speed, chase, kick) {
    const asp = C.asp || 1;
    let f = U.clamp(58 + 0.22 * Math.abs(speed || 0) + (kick || 0), 58, 88);
    if (chase) f += 6;                                   // مطاردة بوليس: +٦ درجات
    if (C.portrait) { if (C.h2 < 500) f -= 4; }          // شاشة قصيرة: قلّل ٤ درجات
    else { const need = 2 * Math.atan(Math.tan(34 * D2R) / asp) / D2R; if (need > f) f = need; }
    return f;
  };

  /** تشغيل اهتزاز: خبطة خفيفة ٠.٠٦/٠.١٨ث، قوية ٠.١٨/٠.٣٥ث، طلعة ٠.١٠/٠.٢٥ث */
  C.shake = function (a, d) {
    if (!a || !d) return;
    if (a >= C.shakeA || C.shakeT <= 0) { C.shakeA = a; C.shakeD = d; C.shakeT = d; }
    else { C.shakeA = Math.max(C.shakeA, a); C.shakeT = Math.max(C.shakeT, d); C.shakeD = Math.max(C.shakeD, d); }
  };

  /** لحظة سينمائية: intro / race / end */
  C.play = function (type, dur) { C.cine = { type: type, t: 0, dur: dur }; C.blend = 0; };
  C.skip = function () {
    C.cine = null; if (CT.game) CT.game.intro = 0;
    const sb = document.getElementById('skip'); if (sb) sb.classList.add('hidden');
  };
  C.busy = function () { return !!C.cine || (CT.game && CT.game.intro > 0); };

  /**
   * تحديث الكاميرا كل إطار.
   * o = { speed, slide, paused, chase, race, intro, turbo }
   */
  C.update = function (dt, c, o) {
    o = o || {};
    const cam = CT.world && CT.world.camera;
    if (!cam) return;
    C.measure();
    const speed = Math.abs(c.v || 0);
    const chase = !!o.chase;
    // كادر واحد لكل المقاسات: كل ما الشاشة تضيق، الكاميرا تبعد وتِعلى والعربية تفضل في التلت الأسفل
    const asp = C.asp || 1.6;
    const narrow = U.clamp((1.78 - asp) / (1.78 - 0.55), 0, 1);   // ٠ على 16:9، ١ على موبايل طولي
    const paused = !!o.paused || !!o.menu;

    // اتجاه الكاميرا: بيلحق وش العربية + سرعة دوران الجسم، بنابض (٦/ث، وأثناء الدرفت ٢.٥/ث)
    // عشان العربية تبان بتزحف في الكادر مش ملزوقة في النص
    const slip = U.angDiff(c.m, c.h);
    const yawRate = C.prevH === undefined ? 0 : U.angDiff(c.h, C.prevH) / Math.max(0.001, dt);
    C.prevH = c.h;
    const drift = Math.abs(slip) > 0.22 && speed > 5;
    let target = c.h + U.clamp(yawRate * 0.16, -0.55, 0.55) * (drift ? 1.5 : 0.7);
    if (drift) target += slip * 0.5;
    C.h += U.angDiff(target, C.h) * Math.min(1, dt * (drift ? 2.5 : 6));

    // مسافة ٧.٢ م وارتفاع ٢.٣ م ونظر على ١.١ م — الكاميرا بتقرّب شوية مع السرعة
    const dist = (8.6 + 0.05 * speed) * (1 + 0.62 * narrow) * (chase ? 1.06 : 1);
    const hgt = 3.3 * (1 + 0.3 * narrow) + (chase ? 0.5 : 0) + (c.y || 0) * 0.35;
    C.y += (hgt - C.y) * Math.min(1, dt * 4);

    // ---- الكاميرا العادية (الخلفية) ----
    const ch = C.h + (C.off || 0);
    const nx = c.x - Math.sin(ch) * dist, nz = c.z + Math.cos(ch) * dist;
    const ny = C.y + (c.y || 0) * 0.6;
    const lookAhead = (7.6 + 0.06 * speed) * (1 + 0.5 * narrow);
    const nlx = c.x + Math.sin(ch) * lookAhead, nlz = c.z - Math.cos(ch) * lookAhead;
    const nly = 1.45 + (c.y || 0);
    let x = nx, y = ny, z = nz, lx = nlx, ly = nly, lz = nlz;

    // ---- اللقطات السينمائية ----
    let shot = 0, sxp = 0, syp = 0, szp = 0, slx = 0, sly = 0, slz = 0;
    const intro = (CT.game && CT.game.intro) || 0;
    if (intro > 0) {
      // بداية اللعب: ٥ ثواني لفة من ١٥ متر وتقرب
      const k = U.clamp(intro / 5, 0, 1);
      const a = C.h + 1.2 * k, r = 11 + 4 * k;
      sxp = c.x - Math.sin(a) * r; szp = c.z + Math.cos(a) * r;
      syp = 5.4 + 0.2 * k + (c.y || 0) * 0.6;
      slx = c.x; slz = c.z; sly = 1.2 + (c.y || 0);
      shot = 1;
    } else if (C.cine) {
      const ci = C.cine; ci.t += dt;
      const k = U.clamp(ci.t / ci.dur, 0, 1);
      if (ci.type === 'race') {                       // جانبية منخفضة على العربية
        const a = C.h + Math.PI / 2;
        sxp = c.x - Math.sin(a) * 5; szp = c.z + Math.cos(a) * 5; syp = 1.2 + (c.y || 0);
        slx = c.x; slz = c.z; sly = 0.9 + (c.y || 0); shot = 1;
      } else if (ci.type === 'end') {                 // لفة ٩٠ درجة حوالين العربية في ١.٢ ثانية
        const a = C.h + (Math.PI / 2) * k;
        sxp = c.x - Math.sin(a) * dist; szp = c.z + Math.cos(a) * dist; syp = ny;
        slx = c.x; slz = c.z; sly = 1.2 + (c.y || 0); shot = 1;
      }
      if (ci.t >= ci.dur) C.cine = null;
    }
    // blend: بيدخل اللقطة بسرعة وبيرجع للكاميرا العادية في ٠.٦ ثانية
    if (shot > 0) C.last = { x: sxp, y: syp, z: szp, lx: slx, ly: sly, lz: slz };
    C.blend = shot > 0 ? Math.min(1, C.blend + dt / 0.22) : Math.max(0, C.blend - dt / 0.6);
    if (C.blend > 0 && C.last) {
      const q = C.last, w = C.blend;
      x = nx + (q.x - nx) * w; y = ny + (q.y - ny) * w; z = nz + (q.z - nz) * w;
      lx = nlx + (q.lx - nlx) * w; ly = nly + (q.ly - nly) * w; lz = nlz + (q.lz - nlz) * w;
    }

    // ---- الاهتزاز: X و Y بس، بيرجع للنص بنعومة، وممنوع وقت الإيقاف أو القوائم ----
    let cont = 0;
    if (o.turbo) cont += 0.03;
    if (chase) cont += 0.02;
    if (!paused) {
      if (C.shakeT > 0) {
        C.shakeT -= dt;
        const calm = (window.CT && CT.save && CT.save.settings.reduceMotion) ? 0.3 : 1;
        const a = (C.shakeA * Math.max(0, C.shakeT / Math.max(0.01, C.shakeD)) + cont) * (C.mobile ? 0.6 : 1) * calm;
        C.sx = (Math.random() * 2 - 1) * a; C.sy = (Math.random() * 2 - 1) * a;
        if (C.shakeT <= 0) { C.shakeA = 0; }
      } else {
        const a = cont * (C.mobile ? 0.6 : 1) * ((window.CT && CT.save && CT.save.settings.reduceMotion) ? 0.3 : 1);
        C.sx += ((Math.random() * 2 - 1) * a - C.sx) * Math.min(1, dt * 6);
        C.sy += ((Math.random() * 2 - 1) * a - C.sy) * Math.min(1, dt * 6);
      }
    } else { C.sx = C.sy = 0; C.shakeT = 0; C.shakeA = 0; }

    cam.position.set(x + C.sx, y + C.sy, z);
    cam.lookAt(lx, ly, lz);

    // FOV بيتفتح مع السرعة وبياخد كيكة مع التسريع، بيتنعّم في ٣.٥/ث
    const acc = (speed - (C.prevV === undefined ? speed : C.prevV)) / Math.max(0.001, dt);
    C.prevV = speed;
    const kickT = U.clamp(acc * 0.35, -3.5, 5) + (o.turbo ? 3 : 0);
    C.kick = (C.kick || 0) + (kickT - (C.kick || 0)) * Math.min(1, dt * 3.5);
    const f = C.fov(speed, chase, C.kick);
    if (Math.abs(f - cam.fov) > 0.2) { cam.fov = f; cam.updateProjectionMatrix(); }
    if (Math.abs(cam.aspect - C.asp) > 0.001) { cam.aspect = C.asp; cam.updateProjectionMatrix(); }
    C.fovBase = f;
    return C;
  };
})();
