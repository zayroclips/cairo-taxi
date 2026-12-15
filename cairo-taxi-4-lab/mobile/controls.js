/* Cairo Taxi 4.0 — طبقة التحكم باللمس (مستقلة عن محرك الرسم)
   الاستخدام:
     CT4.controls.mount(document.getElementById('pad'));
     كل فريم: اقرأ CT4.controls.state  { steer, gas, brake, handbrake, cameraTap }
   مفيش أي اعتماد على Babylon أو أي مكتبة. */
(function (root) {
  'use strict';
  var CT4 = root.CT4 = root.CT4 || {};

  var state = {
    steer: 0,        // -1 يمين كامل … +1 شمال كامل (نظام الإشارة يتحول في المحرك)
    gas: 0,
    brake: 0,
    handbrake: 0,
    cameraTap: 0,    // بيتصفر بعد ما المحرك يقراه
    anyTouch: false
  };

  var held = new Map();        // pointerId -> {el, ctl}
  var steerTarget = 0;         // -1..1
  var opts = {
    steerRate: 7,              // سرعة وصول التوجيه للهدف (وحدة/ثانية)
    steerRelease: 12,          // رجوع التوجيه للصفر أسرع
    vibrate: true
  };

  var els = {};

  function buzz(ms) {
    if (!opts.vibrate) return;
    try { if (navigator.vibrate) navigator.vibrate(ms || 8); } catch (e) {}
  }

  function setVisual(el, on) {
    if (!el) return;
    el.classList.toggle('on', !!on);
    el.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function press(ctl, el) {
    switch (ctl) {
      case 'left': steerTarget = 1; break;
      case 'right': steerTarget = -1; break;
      case 'gas': state.gas = 1; break;
      case 'brake': state.brake = 1; break;
      case 'hand': state.handbrake = 1; break;
      case 'camera': state.cameraTap = 1; break;
    }
    setVisual(el, true);
    buzz(8);
  }

  function release(ctl, el) {
    switch (ctl) {
      case 'left': if (steerTarget > 0) steerTarget = 0; break;
      case 'right': if (steerTarget < 0) steerTarget = 0; break;
      case 'gas': state.gas = 0; break;
      case 'brake': state.brake = 0; break;
      case 'hand': state.handbrake = 0; break;
    }
    setVisual(el, false);
  }

  function stillHeld(ctl) {
    var any = false;
    held.forEach(function (h) { if (h.ctl === ctl) any = true; });
    return any;
  }

  function down(ev) {
    var el = ev.currentTarget;
    var ctl = el.getAttribute('data-ctl');
    if (!ctl) return;
    ev.preventDefault();
    ev.stopPropagation();
    if (held.has(ev.pointerId)) return;
    held.set(ev.pointerId, { el: el, ctl: ctl });
    state.anyTouch = true;
    try { el.setPointerCapture(ev.pointerId); } catch (e) {}
    press(ctl, el);
  }

  function up(ev) {
    var h = held.get(ev.pointerId);
    if (!h) {                       /* رفع من غير ضغطة معروفة: نظّف الشكل برضه */
      var el0 = ev.currentTarget;
      if (el0 && el0.getAttribute && el0.getAttribute('data-ctl')) setVisual(el0, false);
      return;
    }
    ev.preventDefault();
    held.delete(ev.pointerId);
    if (!stillHeld(h.ctl)) release(h.ctl, h.el);
  }

  function clearAll() {
    held.forEach(function (h) { release(h.ctl, h.el); });
    held.clear();
    steerTarget = 0;
    state.steer = 0; state.gas = 0; state.brake = 0; state.handbrake = 0;
  }

  function mount(pad) {
    pad = pad || document.getElementById('pad');
    if (!pad || pad.__ct4) return state;
    pad.__ct4 = true;
    pad.querySelectorAll('[data-ctl]').forEach(function (el) {
      els[el.getAttribute('data-ctl')] = el;
      el.addEventListener('pointerdown', down, { passive: false });
      el.addEventListener('pointerup', up, { passive: false });
      el.addEventListener('pointercancel', up, { passive: false });
      el.addEventListener('lostpointercapture', up, { passive: false });
      el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      // احتياطي للأجهزة القديمة اللي مش بتدعم Pointer Events
      if (!root.PointerEvent) {
        el.addEventListener('touchstart', function (e) {
          e.preventDefault();
          var t = e.changedTouches[0];
          held.set('t' + t.identifier, { el: el, ctl: el.getAttribute('data-ctl') });
          press(el.getAttribute('data-ctl'), el);
        }, { passive: false });
        var tend = function (e) {
          for (var i = 0; i < e.changedTouches.length; i++) {
            var k = 't' + e.changedTouches[i].identifier;
            var h = held.get(k);
            if (h) { held.delete(k); if (!stillHeld(h.ctl)) release(h.ctl, h.el); }
          }
        };
        el.addEventListener('touchend', tend, { passive: false });
        el.addEventListener('touchcancel', tend, { passive: false });
      }
    });
    // شبكة أمان: لو الرفع ضاع (capture فشل أو المتصفح قطع الحدث) الزرار مايفضلش مضغوط
    root.addEventListener('pointerup', up, true);
    root.addEventListener('pointercancel', up, true);
    // لو آخر صباع اترفع ومفيش أي لمسة متبقية، نضمن إن كل حاجة اتفكت
    root.addEventListener('touchend', function (e) { if (!e.touches || e.touches.length === 0) clearAll(); }, true);
    root.addEventListener('touchcancel', function (e) { if (!e.touches || e.touches.length === 0) clearAll(); }, true);
    root.addEventListener('blur', clearAll);
    document.addEventListener('visibilitychange', function () { if (document.hidden) clearAll(); });
    return state;
  }

  /* تحديث التوجيه الناعم — بينده المحرك مرة كل فريم */
  function update(dt) {
    var rate = (steerTarget === 0 ? opts.steerRelease : opts.steerRate) * Math.max(0, Math.min(0.1, dt));
    if (state.steer < steerTarget) state.steer = Math.min(steerTarget, state.steer + rate);
    else if (state.steer > steerTarget) state.steer = Math.max(steerTarget, state.steer - rate);
    if (Math.abs(state.steer) < 0.02) state.steer = 0;
    return state;
  }

  CT4.controls = {
    state: state,
    mount: mount,
    update: update,
    clearAll: clearAll,
    configure: function (o) { Object.assign(opts, o || {}); },
    consumeCameraTap: function () { var v = state.cameraTap; state.cameraTap = 0; return v; }
  };
})(window);
