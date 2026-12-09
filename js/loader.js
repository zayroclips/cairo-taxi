/* محمّل الملفات: بيجرّب three.js محلي، بعدين CDN، وبعدين يحمّل ملفات اللعبة بالترتيب */
(function () {
  var MODS = ['utils', 'config', 'save', 'data', 'audio', 'weather', 'map', 'vehicles', 'camera', 'world', 'traffic', 'peds', 'fx', 'modules/rewards', 'modules/challenges', 'modules/missions', 'modules/story', 'game', 'ui', 'systems', 'main', 'upgrade', 'qa'];
  var LIBS = ['libs/three.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js'];
  function fail(t) {
    var d = document.createElement('div'); d.className = 'fatal';
    d.innerHTML = '<h2>' + t + '</h2><p>اتأكد من الاتصال بالإنترنت أو حط ملف libs/three.min.js (شوف README).</p><button class="btn primary" onclick="location.reload()">إعادة المحاولة</button>';
    document.body.appendChild(d);
  }
  function load(src, ok, err) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = err; document.head.appendChild(s); }
  // من غير WebGL اللعبة كانت بتطلع شاشة فاضية من غير أي رسالة (ت6 R13)
  function hasGL() {
    try {
      var c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (e) { return false; }
  }
  function failGL() {
    var d = document.createElement('div'); d.className = 'fatal';
    d.innerHTML = '<h2>متصفحك مش بيدعم الرسومات</h2><p>اللعبة محتاجة WebGL. جرّب متصفح تاني أو حدّث المتصفح، ولو على تليفون قديم جرّب Chrome أو Safari آخر نسخة.</p>';
    document.body.appendChild(d);
  }
  function libs(i) {
    if (!hasGL()) return failGL();
    if (window.THREE) return mods(0);
    if (i >= LIBS.length) return fail('مكتبة الرسم ثلاثي الأبعاد ماتحمّلتش');
    load(LIBS[i], function () { window.THREE ? mods(0) : libs(i + 1); }, function () { libs(i + 1); });
  }
  function mods(i) {
    if (i >= MODS.length) { CT.boot(); return; }
    load('js/' + MODS[i] + '.js?v=322', function () { mods(i + 1); }, function () { fail('تعذّر تحميل js/' + MODS[i] + '.js'); });
  }
  // ---------- فقدان سياق WebGL (webglcontextlost) ----------
  // المتصفح بيفصل كارت الجرافيكس عن الصفحة من غير ما يسأل: تبديل تطبيق، ضغط ذاكرة،
  // تحديث تعريفات، أو جهاز موبايل بيفضّل تبويب تاني. من غير preventDefault السياق
  // ما بيرجعش أبداً (الصفحة بتفضل سودة للأبد)، ومن غير وقف اللعبة العربية بتكمل
  // ماشية والشاشة متجمدة، فاللاعب بيرجع يلاقي نفسه خابط. three.js r128 بيعيد بناء
  // برامجه وtextures وbuffers لوحده بعد الرجوع، فاللي ناقص هو الوقف والاستئناف
  // والرسالة للاعب.
  var ctxLost = false, ctxOverlay = null, ctxTimer = 0, ctxWasPaused = null;
  function ctxBox() {
    if (ctxOverlay && ctxOverlay.parentNode) return ctxOverlay;
    var d = document.createElement('div');
    d.id = 'ctxLost'; d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;z-index:9998;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:rgba(6,20,26,.9);color:#eaf6f8;font:600 16px/1.6 system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;text-align:center;padding:24px;direction:rtl';
    d.innerHTML = '<div style="font-size:19px">الرسومات وقفت لحظة</div><div id="ctxMsg" style="opacity:.8;font-weight:500">بنرجّع كارت الجرافيكس…</div><button id="ctxBtn" class="btn primary" style="display:none;margin-top:6px">إعادة التحميل</button>';
    document.body.appendChild(d);
    var b = d.querySelector('#ctxBtn'); if (b) b.onclick = function () { location.reload(); };
    ctxOverlay = d; return d;
  }
  function ctxShow(msg, btn) {
    var d = ctxBox(), m = d.querySelector('#ctxMsg'), b = d.querySelector('#ctxBtn');
    if (m && msg) m.textContent = msg;
    if (b) b.style.display = btn ? 'inline-block' : 'none';
  }
  function ctxHide() { if (ctxOverlay && ctxOverlay.parentNode) ctxOverlay.parentNode.removeChild(ctxOverlay); ctxOverlay = null; }
  function ctxPause() { var G = window.CT && window.CT.game; if (!G) return; ctxWasPaused = !!G.paused; if (!G.paused) G.paused = true; }
  function ctxResume() { var G = window.CT && window.CT.game; if (!G) return; if (ctxWasPaused === false) G.paused = false; ctxWasPaused = null; }
  function onCtxLost(e) {
    if (e && e.preventDefault) e.preventDefault();   // من غيرها المتصفح ما بيرجعش السياق
    if (ctxLost) return;
    ctxLost = true; window.CT.ctxLost = true;
    ctxPause(); ctxShow('بنرجّع كارت الجرافيكس…', false);
    clearTimeout(ctxTimer);
    ctxTimer = setTimeout(function () { if (ctxLost) ctxShow('مقدرناش نرجّع الرسومات. اضغط إعادة التحميل.', true); }, 10000);
  }
  function onCtxRestored() {
    ctxLost = false; window.CT.ctxLost = false;
    clearTimeout(ctxTimer);
    ctxResume(); ctxHide();
    // three بيبني كاشاته من جديد في الليسنر بتاعه، وده بيتنفذ بعد الليسنر ده،
    // فإحنا بنرسم في الميكروتاسك اللي بعده مش هنا (هنا renderer لسه شايف السياق ضايع).
    setTimeout(function () {
      var C = window.CT; try { if (C.world && C.world.renderer) C.world.renderer.render(C.world.scene, C.world.camera); } catch (err) {}
    }, 0);
  }
  function ctxHook() {
    var cv = document.getElementById('c');
    if (!cv) return false;
    cv.addEventListener('webglcontextlost', onCtxLost, false);
    cv.addEventListener('webglcontextrestored', onCtxRestored, false);
    return true;
  }
  window.CT = window.CT || {};   // loader بيشتغل قبل utils.js، فممكن CT لسه مش موجود
  window.CT.ctxLost = false;
  if (!ctxHook() && document.addEventListener) document.addEventListener('DOMContentLoaded', ctxHook);

  // نزّل كل الملفات بالتوازي من الأول: التحميل بالترتيب كان بيضرب زمن الاتصال في ٢٤ مرة
  // (على اتصال بطيء كان بياخد دقيقة). التنفيذ لسه بالترتيب زي ما هو، بس الملفات بتكون جاهزة في الكاش.
  try {
    var hint = function (href) { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = href; document.head.appendChild(l); };
    hint(LIBS[0]); MODS.forEach(function (m) { hint('js/' + m + '.js?v=322'); });
  } catch (e) {}
  libs(0);
})();
