/* Cairo Taxi 4.0 — واجهة التوصيل بين طبقة الموبايل والمحرك الحقيقي (build b1)
   الطبقة (CT4.controls / CT4.quality) مستقلة؛ الملف ده بس هو اللي يعرف حاجة عن المحرك.
   اللي بيعمله:
     1) يقرا CT4.controls.state كل فريم ويحوّله لأزرار المحرك الأصلية (#bg #bb #bl #br #bh)
     2) كاميرا: يبعت KeyC للمحرك (المحرك بيلف بين 3 كاميرات)
     3) جودة: CT4.quality لما تختار مستوى -> __ct4.setQuality
   ملاحظة: مدخلات المحرك في b1 رقمية (left/right = 0 أو 1)، فالتوجيه بيتحول عند عتبة 0.28.
   لو المحرك قرا CT4.controls.state.steer مباشرة (تحويل في المحرك نفسه) التوجيه يبقى تناظري. */
(function () {
  'use strict';
  var CT4 = window.CT4 || {};
  if (!CT4.controls || !CT4.quality) { console.warn('[ct4-adapter] mobile layer missing'); return; }

  var BTN = { gas: 'bg', brake: 'bb', left: 'bl', right: 'br', hand: 'bh' };
  var LEVEL = { low: 'mobile', medium: 'medium', high: 'high' };
  var STEER_ON = 0.28;
  var pressed = Object.create(null);
  var camQueue = 0;

  function btn(name) { return document.getElementById(BTN[name]); }

  function press(name) {
    var e = btn(name);
    if (!e || pressed[name]) return;
    pressed[name] = true;
    e.classList.add('on');
    e.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, buttons: 1
    }));
  }

  function release(name) {
    var e = btn(name);
    if (!e || !pressed[name]) return;
    pressed[name] = false;
    e.classList.remove('on');
    e.dispatchEvent(new PointerEvent('pointerup', {
      bubbles: true, cancelable: true, pointerId: 1, pointerType: 'touch', isPrimary: true, buttons: 0
    }));
  }

  function camTap() {
    var o = { code: 'KeyC', key: 'c', keyCode: 67, which: 67, bubbles: true, cancelable: true };
    window.dispatchEvent(new KeyboardEvent('keydown', o));
    window.dispatchEvent(new KeyboardEvent('keyup', o));
  }

  function applyQuality(level) {
    var q = LEVEL[level] || 'medium';
    if (window.__ct4 && typeof window.__ct4.setQuality === 'function') window.__ct4.setQuality(q);
  }

  CT4.quality.init({ onApply: applyQuality });

  var last = performance.now();
  function tick(t) {
    var dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    var s = CT4.controls.update(dt);

    if (s.gas) press('gas'); else release('gas');
    if (s.brake) press('brake'); else release('brake');
    if (s.handbrake) press('hand'); else release('hand');

    if (s.steer > STEER_ON) { release('right'); press('left'); }
    else if (s.steer < -STEER_ON) { release('left'); press('right'); }
    else { release('left'); release('right'); }

    if (CT4.controls.consumeCameraTap()) camQueue++;
    if (camQueue && window.__ct4) { camQueue = 0; camTap(); }

    CT4.quality.sample(dt * 1000);
    requestAnimationFrame(tick);
  }

  function boot() {
    var pad = document.getElementById('pad');
    if (pad) CT4.controls.mount(pad);
    requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* للاختبار الآلي */
  window.__ct4Adapter = {
    pressed: pressed,
    camTaps: function () { return camQueue; },
    buttons: BTN,
    qualityLevel: function () { return CT4.quality.stats().level; }
  };
})();
