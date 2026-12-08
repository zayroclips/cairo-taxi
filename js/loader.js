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
  function libs(i) {
    if (window.THREE) return mods(0);
    if (i >= LIBS.length) return fail('مكتبة الرسم ثلاثي الأبعاد ماتحمّلتش');
    load(LIBS[i], function () { window.THREE ? mods(0) : libs(i + 1); }, function () { libs(i + 1); });
  }
  function mods(i) {
    if (i >= MODS.length) { CT.boot(); return; }
    load('js/' + MODS[i] + '.js?v=300', function () { mods(i + 1); }, function () { fail('تعذّر تحميل js/' + MODS[i] + '.js'); });
  }
  // نزّل كل الملفات بالتوازي من الأول: التحميل بالترتيب كان بيضرب زمن الاتصال في ٢٤ مرة
  // (على اتصال بطيء كان بياخد دقيقة). التنفيذ لسه بالترتيب زي ما هو، بس الملفات بتكون جاهزة في الكاش.
  try {
    var hint = function (href) { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = href; document.head.appendChild(l); };
    hint(LIBS[0]); MODS.forEach(function (m) { hint('js/' + m + '.js?v=300'); });
  } catch (e) {}
  libs(0);
})();
