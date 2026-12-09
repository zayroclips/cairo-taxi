/* التشغيل: تحميل العالم، الحلقة الرئيسية، الكيبورد، مراقبة الأداء
   Boot, main loop, keyboard, auto-quality. */
(function (CT) {
  'use strict';
  const SV = CT.save, G = CT.game, W = CT.world, M = CT.map, UI = CT.ui, A = CT.audio, D = CT.DATA;
  const $ = id => document.getElementById(id);

  // سقف الجرافيك: الموبايل MEDIUM وبس، ومفيش أي حاجة ترفعه فوق كده
  CT.maxQ = function () {
    const mob = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || Math.min(innerWidth, innerHeight) < 560;
    return mob ? 1 : (CT.CFG.quality.length - 1);
  };
  CT.getAutoQ = function () { return autoQ; };
  CT.emitQuality = function () {
    try { document.dispatchEvent(new CustomEvent('ct-quality', { detail: { level: autoQ, max: CT.maxQ() } })); } catch (e) {}
  };
  CT.applyQuality = function () {
    // الموبايل يبدأ MEDIUM مش HIGH
    const mob = (window.matchMedia && matchMedia('(pointer:coarse)').matches) || Math.min(innerWidth, innerHeight) < 560;
    const max = CT.maxQ();
    if (Number(SV.settings.quality) > max) SV.settings.quality = max;   // الإعداد المحفوظ نفسه ميتعداش السقف
    autoQ = Math.max(0, Math.min(max, Number(SV.settings.quality) || 0));
    W.setQuality(autoQ); CT.traffic.count = Math.min(W.q[5], CT.traffic.list.length); CT.peds.count = Math.min(W.q[4], CT.peds.list.length); CT.ctMob = mob;
    UI.orient();
    CT.emitQuality();
  };
  CT.fatal = function (t) {
    document.body.insertAdjacentHTML('beforeend', '<div class="fatal"><h2>' + t + '</h2><p>جرّب تحدّث الصفحة أو تفتحها في متصفح حديث (Chrome أو Safari أو Edge) وتتأكد إن WebGL شغّال.</p><button class="btn primary" onclick="location.reload()">إعادة المحاولة</button></div>');
  };
  const tick = () => new Promise(r => setTimeout(r, 40));
  // قياس وقت البوت: كل مرحلة بتتسجل بوقتها عشان نعرف البطء فين بالظبط
  const bootT0 = (typeof performance !== 'undefined' ? performance.now() : 0);
  CT.bootTimes = [];
  const prog = (p, t) => {
    $('bootBar').style.width = Math.round(p * 100) + '%'; if (t) $('bootMsg').textContent = t;
    try { CT.bootTimes.push([Math.round(performance.now() - bootT0), Math.round(p * 100), t || '']); } catch (e) {}
  };
  // علامة قياس من غير ما تغيّر نص شاشة التحميل
  const mark = (t) => { try { CT.bootTimes.push([Math.round(performance.now() - bootT0), 100, t]); } catch (e) {} };

  // أول لمسة بتفتح الصوت، ولو لسه مقفول بنقول للاعب دوس على الشاشة.
  // على الآيفون WebAudio بيتكتم بسويتش السايلنت؛ نوع الجلسة playback بيتجاهله.
  function audioSession() {
    try { if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback'; } catch (e) {}
  }
  function sndOk() { const a = CT.audio; return !!(a && a.ctx && a.ctx.state === 'running'); }
  function sndHint() {
    const el = document.getElementById('snd'); if (!el) return;
    el.classList.toggle('hidden', sndOk());
  }
  function sndUnlock() {
    audioSession();
    try {
      CT.audio.init();
      const c = CT.audio.ctx;
      if (c && c.state !== 'running' && c.resume) { const p = c.resume(); if (p && p.then) p.then(sndHint, sndHint); }
    } catch (e) {}
    setTimeout(sndHint, 80); setTimeout(sndHint, 500);
  }
  // بنحاول مع كل لمسة (pointer + touch + click + كيبورد) لحد ما الحالة تبقى running
  addEventListener('pointerdown', sndUnlock, true);
  addEventListener('touchend', sndUnlock, true);
  addEventListener('click', sndUnlock, true);
  addEventListener('keydown', sndUnlock, true);
  CT.sndHint = sndHint;
  let sndTries = 0;
  const sndTimer = setInterval(() => { sndHint(); if (sndOk() || ++sndTries > 40) clearInterval(sndTimer); }, 1500);
  // اختبار الصوت من الإعدادات: بيشغّل بيب وبيحدّث الحالة اللي ظاهرة على الشاشة
  CT.sndTest = function () {
    audioSession(); sndUnlock();
    try { CT.audio.sfx('coin'); } catch (e) {}
    setTimeout(() => { try { if (UI.cur === 'settings') UI.show('settings', undefined, true); } catch (e) {} }, 400);
  };
  // تحديث تلقائي: لو الـservice worker جاب نسخة جديدة، بنعمل reload مرة واحدة بس
  try {
    if ('serviceWorker' in navigator) {
      const hadController = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloaded) return; reloaded = true;
        try { if (sessionStorage.getItem('ct-sw-reload') === '1') return; sessionStorage.setItem('ct-sw-reload', '1'); } catch (e) {}
        location.reload();
      });
    }
  } catch (e) {}

  CT.boot = async function () {
    try {
      SV.load(); prog(.05, 'تجهيز الرسومات…'); await tick();
      try { W.init($('c')); } catch (e) { CT.fatal('متصفحك مش بيدعم WebGL'); return; }
      prog(.15, 'رسم خريطة القاهرة…'); await tick(); M.build();
      prog(.3, 'بناء الشوارع والمباني…'); await tick();
      // خريطة البيئة بتتبني في setTod بعد كده بالإضاءة الصح، فمش بنبنيها جوه البناء كمان (كانت بتتبني مرتين)
      const beSave = W.buildEnv; W.buildEnv = null;
      await W.build((p, t) => prog(.3 + p * .6, t));
      W.buildEnv = beSave;
      mark('نهاية البناء');
      prog(.92, 'تجهيز المرور والمشاة…'); await tick();
      CT.traffic.init(); CT.traffic.initParked(); CT.peds.init(); CT.fx.init(); G.init(); UI.init(); try { CT.SYS.build(); } catch (e) { console.error('[systems] build failed', e); } UI.applyA11y(); setTimeout(sndHint, 900);
      A.setStation(SV.settings.station || 0); CT.applyQuality(); mark('جودة');
      W.setTod(SV.settings.tod, true); mark('إضاءة وبيئة');
      G.applyCarLook(); prog(1, 'جاهز'); await tick(); mark('بعد tick');
      $('boot').classList.add('hidden'); mark('إخفاء التحميل');
      UI.show(SV.settings.seen ? 'main' : 'welcome'); mark('واجهة');
      requestAnimationFrame(frame); mark('طلب أول فريم');
      CT.bootReadyMs = Math.round(performance.now() - bootT0);
      try { CT.bootTimes.push([CT.bootReadyMs, 100, 'ready']); console.log('[boot]', CT.bootReadyMs + 'ms', JSON.stringify(CT.bootTimes)); } catch (e) {}
    } catch (e) { console.error(e); CT.fatal('حصلت مشكلة أثناء التحميل: ' + (e.message || e)); }
  };

  // ---------- عداد الأداء المخفي (F3) ----------
  let autoQ = 0, statEl = null, statOn = false, statT = 0, shownFps = 0;
  function statsBox() {
    if (!statEl) {
      statEl = document.createElement('div'); statEl.id = 'perfStats';
      statEl.style.cssText = 'position:fixed;top:8px;left:8px;z-index:9999;background:rgba(0,0,0,.72);color:#7cfc9a;font:12px/1.5 ui-monospace,monospace;padding:8px 10px;border-radius:8px;direction:ltr;text-align:left;pointer-events:none;white-space:pre;display:none';
      document.body.appendChild(statEl);
    }
    return statEl;
  }
  CT.toggleStats = function (on) { statOn = on === undefined ? !statOn : !!on; statsBox().style.display = statOn ? 'block' : 'none'; };
  // زاوية الكاميرا: ٤ أوضاع بتتلف بالـ C
  const CAM_ANGLES = [0, .55, -.55, 2.9];
  let camI = 0;
  CT.camAngle = function () {
    camI = (camI + 1) % CAM_ANGLES.length; CT.cam.off = CAM_ANGLES[camI];
    UI.msg('زاوية الكاميرا: ' + ['خلفية', 'يمين', 'شمال', 'أمامية'][camI], 1600);
  };
  CT.mapSize = function (dir) {
    const LV = [.13, .2, .3, .42];
    let i = LV.indexOf(UI.mmK); if (i < 0) i = 1;
    i = Math.max(0, Math.min(LV.length - 1, i + dir)); UI.mmK = LV[i];
    UI.msg('حجم الخريطة: ' + (i + 1) + '/' + LV.length, 1400);
  };
  function paintStats() {
    const r = W.renderer.info.render, q = W.q || CT.CFG.quality[autoQ] || [];
    const peds = (CT.peds && CT.peds.list && CT.peds.list.length) || (CT.peds && CT.peds.count) || 0;
    const cars = (CT.traffic && CT.traffic.cars && CT.traffic.cars.length) || (CT.traffic && CT.traffic.count) || 0;
    statEl.textContent = 'FPS ' + shownFps + '\nDraw calls ' + r.calls + '\nTriangles ' + r.triangles + '\nPeds ' + peds + '\nCars ' + cars + '\nQuality ' + (q[0] || autoQ) + ' (' + autoQ + ')';
  }

  // ---------- حلقة اللعب ----------
  let boot5 = null, last = performance.now(), mmT = 0, fpsSum = 0, fpsCnt = 0, fpsWin = 0, slowT = 0, fastT = 0, lastDown = -999, gameT = 0, saveT = 0, menuT = 0;
  const fake = { x: 430, z: 1760, v: 0, y: 0 };
  function menuFrame(dt) {
    menuT += dt; const a = menuT * (CT.TAU / 90), cam = W.camera;   // دورة كاملة في ٩٠ ثانية
    cam.position.set(fake.x + Math.cos(a) * 170, 75, fake.z + Math.sin(a) * 170); cam.lookAt(fake.x, 8, fake.z);
    CT.traffic.update(dt, fake, menuT); CT.peds.update(dt, fake, menuT); CT.peds.render(menuT); W.update(dt, fake, menuT);
    W.renderer.render(W.scene, cam);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (G.running) {
      if (G.intro > 0) { G.intro -= dt; if (G.intro <= 0) { G.intro = 0; } }
      else if (!G.paused) { G.step(dt); if (CT.SYS && CT.SYS.update) CT.SYS.update(dt); }
      // زرار التخطي بيظهر بس وقت اللقطة السينمائية
      const sk = $('skip'); if (sk) sk.classList.toggle('hidden', !CT.cam.busy() || G.paused);
      G.render(dt); UI.hud(dt);
      if ((mmT += dt) > .033) { mmT = 0; UI.minimap(G.t); }
      const c = G.car, k = G.keys, sl = Math.abs(U_angDiff(c.h, c.m));
      A.tick({ ratio: Math.min(1, Math.abs(c.v) / D.cars[SV.profile.cur].lim), on: !G.paused && G.intro <= 0 && G.fuel > 0, gas: k.g, skid: c.v > 8 && (sl > .3 || (k.b && c.v > 20)), siren: !!G.pur && !G.paused, horn: k.hn, kmh: Math.abs(c.v) * 3.6, brake: k.b > 0 && Math.abs(c.v) * 3.6 > 60 });
    } else menuFrame(dt);
    if (G.running && !G.paused) A.radioTick();   // الراديو بيشتغل وقت السواقة بس
    // مراقبة الأداء: متوسط ٩٠ إطار، نزول لو أقل من ٢٦ إطار/ث لـ٤ ثواني، وطلوع لو أعلى من ٥٥ لـ١٠ ثواني
    gameT += dt;
    fpsSum += 1 / Math.max(dt, .001); fpsCnt++; fpsWin += dt; shownFps = Math.round(fpsSum / fpsCnt);
    if (statOn && (statT += dt) > .25) { statT = 0; paintStats(); }
    // أول ٥ ثواني من اللعب: لو أقل من ٢٤ إطار/ث ننزل LOW مع رسالة
    if (G.running && !G.paused && !boot5) boot5 = { t: 0, n: 0, sum: 0 };
    if (boot5 && boot5.t < 5) {
      boot5.t += dt; boot5.n++; boot5.sum += 1 / Math.max(dt, .001);
      if (boot5.t >= 5) {
        const avg5 = boot5.sum / Math.max(1, boot5.n);
        if (avg5 < 24 && autoQ > 0) { autoQ = 0; W.setQuality(0); CT.traffic.count = Math.min(W.q[5], CT.traffic.list.length); CT.peds.count = Math.min(W.q[4], CT.peds.list.length); CT.emitQuality(); UI.msg('جهازك بطيء، نزّلنا الجرافيك لأقل مستوى', 3200); }
      }
    }
    if (fpsCnt >= 90) {
      const avg = fpsSum / fpsCnt, win = fpsWin; fpsSum = 0; fpsCnt = 0; fpsWin = 0;
      if (G.running && !G.paused) {
        if (avg < 26) {
          fastT = 0; slowT += win;
          if (slowT >= 4 && autoQ > 0) { autoQ--; SV.settings.quality = autoQ; W.setQuality(autoQ); slowT = 0; lastDown = gameT; CT.emitQuality(); UI.msg('قلّلنا الجرافيك عشان السرعة · غيّره من الإعدادات', 3000); }
        } else if (avg > 55) {
          slowT = 0; fastT += win;
          // الطلوع بيقف عند اختيار اللاعب وعند سقف الجهاز، أيهما أقل
          const ceiling = Math.min(Math.max(0, Number(SV.settings.quality) || 0), CT.maxQ());
          if (fastT >= 10 && gameT - lastDown > 60 && autoQ < ceiling) { autoQ = Math.min(ceiling, autoQ + 1); W.setQuality(autoQ); fastT = 0; CT.emitQuality(); UI.msg('زوّدنا الجرافيك · غيّره من الإعدادات', 3000); }
        } else { slowT = 0; fastT = 0; }
      }
    }
    if ((saveT += dt) > 6) { saveT = 0; if (G.running) SV.commit(); }
  }
  const U_angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

  // ---------- الكيبورد: بنقرا e.code (الزرار الفيزيائي) مش e.key ----------
  // كيبورد عربي أو AZERTY بيدّي حرف تاني في e.key، فـ KeyW بتفضل KeyW في كل اللغات.
  const CMAP = {
    KeyW: 'g', ArrowUp: 'g', KeyS: 'b', ArrowDown: 'b',
    KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r',
    Space: 'h', ShiftLeft: 't', ShiftRight: 't', KeyH: 'hn'
  };
  const KM = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'g', w: 'g', ArrowDown: 'b', s: 'b', ' ': 'h', Shift: 't', h: 'hn' };
  // أفعال مش حركة: بنطابقها بالكود الأول وبالحرف كاحتياطي
  const ACT = {
    KeyC: 'cam', KeyQ: 'camr', KeyE: 'caml', KeyF: 'pick', Enter: 'pick',
    KeyR: 'radio', KeyN: 'radio', KeyM: 'mute', KeyZ: 'bigmap', KeyX: 'smallmap', KeyV: 'full',
    Escape: 'pause', KeyP: 'pause', BracketLeft: 'bigmap', BracketRight: 'smallmap', F3: 'stats'
  };
  const KACT = { c: 'cam', q: 'camr', e: 'caml', f: 'pick', Enter: 'pick', r: 'radio', n: 'radio', m: 'mute', z: 'bigmap', x: 'smallmap', v: 'full', Escape: 'pause', p: 'pause', '[': 'bigmap', ']': 'smallmap' };
  const action = (code, key) => ACT[code] || KACT[key];
  function move(code, key) { return CMAP[code] || KM[key]; }

  addEventListener('keydown', e => {
    const key = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const mv = move(e.code, key);
    if (CT.cam.busy()) { CT.cam.skip(); if (mv || action(e.code, key)) e.preventDefault(); return; }
    const act = action(e.code, key);
    if (act === 'pause') {
      if (!G.running) { if (UI.cur && UI.cur !== 'main') UI.back(); return; }
      if (UI.cur === 'pause') UI.pause(false); else if (UI.cur) UI.back(); else UI.pause(); return;
    }
    if (act === 'stats') { e.preventDefault(); CT.toggleStats(); return; }
    if (!G.running || G.paused) return;
    if (act === 'radio') { UI.msg('راديو: ' + A.next(), 2500); return; }
    if (act === 'mute') { SV.settings.mute = !SV.settings.mute; A.apply(); UI.msg(SV.settings.mute ? 'الصوت مقفول' : 'الصوت شغال', 1500); return; }
    if (act === 'full') { e.preventDefault(); UI.toggleFull(); return; }
    if (act === 'cam') { CT.camAngle(); e.preventDefault(); return; }
    if (act === 'camr') { CT.cam.off = (CT.cam.off || 0) + .18; e.preventDefault(); return; }
    if (act === 'caml') { CT.cam.off = (CT.cam.off || 0) - .18; e.preventDefault(); return; }
    if (act === 'pick') { G.pickReq = true; return; }
    if (act === 'bigmap') { CT.mapSize(1); e.preventDefault(); return; }
    if (act === 'smallmap') { CT.mapSize(-1); e.preventDefault(); return; }
    if (mv) { G.keys[mv] = 1; e.preventDefault(); }
  }, { passive: false });
  addEventListener('keyup', e => {
    const key = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const mv = move(e.code, key);
    if (mv) { G.keys[mv] = 0; e.preventDefault(); }
  });
  // لو التاب اتقفل أو الصفحة اختفت: نفضّي كل الزراير عشان العربية متكملش ماشية لوحدها
  const clearKeys = () => { for (const k in G.keys) G.keys[k] = 0; };
  addEventListener('visibilitychange', () => { if (document.hidden) clearKeys(); });
  addEventListener('pagehide', clearKeys);
  addEventListener('blur', clearKeys);
  addEventListener('resize', () => { if (W.renderer) W.resize(); });
  // سيرفس وركر: تشغيل أوفلاين. لو المتصفح أو الاستضافة رفضوا، اللعبة بتكمل عادي
  if ('serviceWorker' in navigator) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) {}
  }
  addEventListener('pagehide', () => SV.commit());
  document.addEventListener('visibilitychange', () => { if (document.hidden && G.running && !G.paused) UI.pause(); });
})(window.CT);
