/* Cairo Taxi 4.0 — إدارة الجودة والـfallback التلقائي
   مستقلة عن المحرك: بتدّي مستوى، والمحرك بيطبّق الأرقام.
     CT4.quality.init({ onApply: (level, preset) => {...} });
     كل فريم: CT4.quality.sample(dtMs);
     CT4.quality.set('high', { pin: true });   // المستخدم اختار بنفسه
   الافتراضي: high على الأجهزة القوية، medium على الموبايل، low لو الجهاز ضعيف. */
(function (root) {
  'use strict';
  var CT4 = root.CT4 = root.CT4 || {};

  var PRESETS = {
    low: {
      pixelRatio: 1, shadows: false, shadowMap: 0, drawDistance: 220,
      particles: 0.35, anisotropy: 1, postFX: false, msaa: 0, agents: 12, lodBias: 1.4
    },
    medium: {
      pixelRatio: 1.25, shadows: true, shadowMap: 1024, drawDistance: 380,
      particles: 0.7, anisotropy: 2, postFX: false, msaa: 1, agents: 26, lodBias: 1
    },
    high: {
      pixelRatio: 2, shadows: true, shadowMap: 2048, drawDistance: 620,
      particles: 1, anisotropy: 4, postFX: true, msaa: 2, agents: 44, lodBias: 0.8
    }
  };
  var ORDER = ['low', 'medium', 'high'];

  var cfg = {
    targetMs: 22,          // 45 fps: أقل من كده يعتبر بطيء
    recoverMs: 12,         // 83 fps: أسرع من كده ممكن نطلع مستوى
    slowWindow: 2.5,       // ثواني بطيئة قبل النزول
    fastWindow: 9,         // ثواني سريعة قبل الطلوع
    maxAuto: 'high'
  };

  var st = {
    current: 'medium', pinned: false, samples: [], slowT: 0, fastT: 0,
    preset: PRESETS.medium, changes: 0
  };
  var onApply = null;

  function detect() {
    var coarse = root.matchMedia && root.matchMedia('(pointer:coarse)').matches;
    var mem = navigator.deviceMemory || 4;
    var cores = navigator.hardwareConcurrency || 4;
    var small = Math.min(root.innerWidth, root.innerHeight) < 560;
    if (coarse || small) return (cores >= 8 && mem >= 6) ? 'medium' : 'low';
    if (cores >= 8 && mem >= 8) return 'high';
    return 'medium';
  }

  function apply(level, why) {
    st.current = level;
    st.preset = PRESETS[level];
    try { localStorage.setItem('ct4.quality', level); } catch (e) {}
    if (onApply) { try { onApply(level, st.preset, why); } catch (e) {} }
    if (root.CT4 && CT4.diag) CT4.diag.log('quality -> ' + level + ' (' + why + ')');
    return st.preset;
  }

  function init(o) {
    o = o || {};
    Object.assign(cfg, o);
    onApply = o.onApply || null;
    var saved = null;
    try { saved = localStorage.getItem('ct4.quality'); } catch (e) {}
    if (saved && PRESETS[saved]) { st.pinned = true; apply(saved, 'saved'); }
    else apply(o.initial || detect(), 'detect');
    return st.preset;
  }

  function set(level, o) {
    if (!PRESETS[level]) return st.preset;
    if (o && o.pin) st.pinned = true;
    st.slowT = st.fastT = 0; st.samples.length = 0; st.changes++;
    return apply(level, (o && o.pin) ? 'user' : 'api');
  }

  /* dtMs: زمن الفريم الحقيقي */
  function sample(dtMs) {
    if (!(dtMs > 0) || dtMs > 500) return;      // تجاهل فريمات التبويب المتوقف
    st.samples.push(dtMs);
    if (st.samples.length > 90) st.samples.shift();
    var n = Math.min(30, st.samples.length);
    var sum = 0;
    for (var i = st.samples.length - n; i < st.samples.length; i++) sum += st.samples[i];
    var avg = sum / n;
    var dt = dtMs / 1000;
    if (avg > cfg.targetMs) { st.slowT += dt; st.fastT = 0; }
    else if (avg < cfg.recoverMs) { st.fastT += dt; st.slowT = 0; }
    else { st.slowT = Math.max(0, st.slowT - dt * 0.5); st.fastT = Math.max(0, st.fastT - dt * 0.5); }

    var idx = ORDER.indexOf(st.current);
    if (st.slowT > cfg.slowWindow && idx > 0) {
      st.slowT = 0; st.samples.length = 0; st.changes++;
      apply(ORDER[idx - 1], 'auto-slow ' + Math.round(avg) + 'ms');
    } else if (!st.pinned && st.fastT > cfg.fastWindow && idx < ORDER.length - 1 && (idx + 1) <= ORDER.indexOf(cfg.maxAuto)) {
      st.fastT = 0; st.samples.length = 0; st.changes++;
      apply(ORDER[idx + 1], 'auto-fast ' + Math.round(avg) + 'ms');
    }
    return avg;
  }

  CT4.quality = {
    PRESETS: PRESETS,
    init: init,
    set: set,
    sample: sample,
    get current() { return st.current; },
    get preset() { return st.preset; },
    get pinned() { return st.pinned; },
    stats: function () { return { level: st.current, pinned: st.pinned, changes: st.changes, avg: st.samples.length ? st.samples.reduce(function (a, b) { return a + b; }, 0) / st.samples.length : 0 }; }
  };
})(window);
