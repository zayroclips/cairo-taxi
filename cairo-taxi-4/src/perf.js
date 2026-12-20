/* b984 (الإدارة): وضع قياس حقيقي — p50/p95/p99/أقصى فريم + هيستوجرام + تفكيك المراحل.
   السبب: متوسط الـFPS بيكدب. لعبة ٦٠ في المتوسط وفريمين واقفين ٢٠٠ مللي بتحس أسوأ من
   لعبة ثابتة على ٤٥. القياس هنا بيحفظ كل فريم (حلقة ٦٠٠) وبيطلع التوزيع مش المتوسط.
   ?perf=1 بيفتح أوفيرلاي على الشاشة، و__ct4.perfReport() بيرجّع نفس الأرقام JSON
   عشان مينا تبعتها نص من غير تصوير. */
export function createPerfProbe(opts = {}) {
  const ON = (() => { try { return new URLSearchParams(location.search).get('perf') === '1'; } catch (e) { return false; } })();
  const CAP = 600;
  const ring = new Float32Array(CAP);
  let ri = 0, rn = 0;
  const rend = new Float32Array(CAP), phys = new Float32Array(CAP);
  let rri = 0, rrn = 0, pri = 0, prn = 0;
  const tierLog = [];
  /* b998 (الإدارة/مينا): العداد كان بيعد من أول تحميل الصفحة، فكان بيحسب مرحلة التحميل
     كأنها تجميد في اللعب — والأرقام اللي وصلت (٢١ ثانية) كانت بتقيس التحميل مش اللعب.
     بقى فيه عدّادين: كل حاجة، واللعب بس (من `ready`). */
  const longTasks = { count: 0, totalMs: 0, maxMs: 0 };
  /* b1001 (مينا/الإدارة): العدّاد كان بيعتمد على فلاج جوّه الـobserver، وعند مينا فضل
     ثابت بعد ready (delta صفر في ٣٠ ثانية سواقة). بقى **فرق لقطتين** بدل فلاج:
     بنحفظ نسخة العداد لحظة ready، واللعب = الإجمالي ناقص النسخة. مفيش فلاج يتعلق. */
  const readySnap = { count: 0, totalMs: 0, taken: false };
  let maxSinceReady = 0;
  try {
    if (typeof PerformanceObserver !== 'undefined') {
      const po = new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          longTasks.count++; longTasks.totalMs += e.duration; if (e.duration > longTasks.maxMs) longTasks.maxMs = e.duration;
          if (readySnap.taken && e.duration > maxSinceReady) maxSinceReady = e.duration;
        }
      });
      po.observe({ entryTypes: ['longtask'] });
    }
  } catch (e) {}
  let tRender = 0, tPhys = 0, overlay = null, lastPaint = 0;

  function tick(dtMs) {
    try {
      if (!readySnap.taken && window.__ct4Ready) { readySnap.taken = true; readySnap.count = longTasks.count; readySnap.totalMs = longTasks.totalMs; maxSinceReady = 0; }
    } catch (e) {}
    if (!(dtMs > 0) || dtMs > 2000) return;
    ring[ri] = dtMs; ri = (ri + 1) % CAP; if (rn < CAP) rn++;
    if (ON) paint();
  }
  function renderStart() { tRender = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0; }
  function renderEnd() {
    if (!tRender) return;
    const ms = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : 0) - tRender;
    tRender = 0;
    if (ms > 0 && ms < 2000) { rend[rri] = ms; rri = (rri + 1) % CAP; if (rrn < CAP) rrn++; }
  }
  function physStart() { tPhys = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0; }
  function physEnd() {
    if (!tPhys) return;
    const ms = ((typeof performance !== 'undefined' && performance.now) ? performance.now() : 0) - tPhys;
    tPhys = 0;
    if (ms > 0 && ms < 2000) { phys[pri] = ms; pri = (pri + 1) % CAP; if (prn < CAP) prn++; }
  }
  function tierChange(from, to, why, fps) {
    try {
      tierLog.push({ at: Math.round(performance.now()), from: from, to: to, why: String(why || ''), fps: +(fps || 0).toFixed(1) });
      if (tierLog.length > 40) tierLog.shift();
    } catch (e) {}
  }
  function stats(arr, count) {
    if (!count) return { n: 0, p50: 0, p95: 0, p99: 0, max: 0, over50: 0, hist: [] };
    const a = Array.prototype.slice.call(arr, 0, count).sort((x, y) => x - y);
    const at = (p) => a[Math.min(a.length - 1, Math.max(0, Math.floor(p * a.length)))];
    const bins = [8, 16, 33, 50, 100];
    const hist = [0, 0, 0, 0, 0, 0];
    let over50 = 0;
    for (const v of a) { let b = 0; while (b < bins.length && v > bins[b]) b++; hist[b]++; if (v > 50) over50++; }
    return { n: count, p50: +at(0.50).toFixed(2), p95: +at(0.95).toFixed(2), p99: +at(0.99).toFixed(2), max: +a[a.length - 1].toFixed(2), over50: over50, hist: hist };
  }
  function report() {
    const sc = opts.scene ? opts.scene() : null;
    const en = opts.engine || (sc && sc.getEngine ? sc.getEngine() : null);
    let mats = 0, lights = 0, texs = 0, active = 0, total = 0, spots = 0;
    try {
      if (sc) {
        mats = sc.materials.length; lights = sc.lights.length;
        for (const l of sc.lights) { try { if (l.getClassName && l.getClassName() === 'SpotLight') spots++; } catch (e) {} }
        texs = sc.textures.length;
        active = sc.getActiveMeshes ? sc.getActiveMeshes().length : 0;
        total = sc.meshes.length;
      }
    } catch (e) {}
    let gl = '';
    try { gl = String(en && en.getGlInfo ? (en.getGlInfo().renderer || '') : ''); } catch (e) {}
    return {
      build: (opts.build && opts.build()) || null,
      frame: stats(ring, rn), render: stats(rend, rrn), physics: stats(phys, prn),
      bins: ['0-8', '8-16', '16-33', '33-50', '50-100', '100+'],
      /* b995 (الإدارة): رقمين مختلفين كانوا بيتكتبوا تحت اسم واحد — qTier (سلّم الدقة، ٣
         درجات) وautoLevel (سلّم المشاة، ٤). ?tier=low كان بيطلع qTier=2 و«متوسط».
         بقوا مفصولين بالاسم، والاسم من نفس رقم المستوى. */
      tier: { autoLevel: opts.autoLevel ? opts.autoLevel() : null, label: opts.levelLabel ? opts.levelLabel() : null, qTier: opts.tier ? opts.tier() : null, hw: en ? +en.getHardwareScalingLevel().toFixed(3) : null, log: tierLog },
      scene: { meshes: total, active: active, materials: mats, lights: lights, spots: spots, textures: texs, shadows: sc ? !!sc.shadowsEnabled : null },
      systems: (opts.systems ? opts.systems() : []), heapMb: (opts.heapMb ? opts.heapMb() : null),
      longTasks: longTasks,
      playTasks: { count: Math.max(0, longTasks.count - readySnap.count), totalMs: Math.max(0, Math.round(longTasks.totalMs - readySnap.totalMs)), maxMs: Math.round(maxSinceReady), started: readySnap.taken },
      gl: gl, dpr: (typeof devicePixelRatio !== 'undefined' ? devicePixelRatio : null),
      screen: [typeof innerWidth !== 'undefined' ? innerWidth : 0, typeof innerHeight !== 'undefined' ? innerHeight : 0]
    };
  }
  function paint() {
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    if (now - lastPaint < 500) return;
    lastPaint = now;
    try {
      if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'ct4perf';
        overlay.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99999;font:11px/1.35 monospace;direction:ltr;text-align:left;background:rgba(0,0,0,.72);color:#9fe;padding:6px 8px;border-radius:6px;white-space:pre;pointer-events:none;max-width:96vw';
        (document.body || document.documentElement).appendChild(overlay);
      }
      const r = report();
      const f = r.frame, rd = r.render, ph = r.physics;
      const last = r.tier.log[r.tier.log.length - 1];
      overlay.textContent =
        'BUILD ' + r.build + '  level=' + r.tier.label + '(auto ' + r.tier.autoLevel + ') qTier=' + r.tier.qTier + ' hw=' + r.tier.hw + '\n' +
        'frames ' + f.n + '  p50 ' + f.p50 + '  p95 ' + f.p95 + '  p99 ' + f.p99 + '  max ' + f.max + ' ms\n' +
        'over50 ' + f.over50 + '  hist ' + f.hist.join('/') + '\n' +
        'render p95 ' + rd.p95 + ' max ' + rd.max + '  | physics p95 ' + ph.p95 + ' max ' + ph.max + '\n' +
        'meshes ' + r.scene.active + '/' + r.scene.meshes + '  mat ' + r.scene.materials + '  lights ' + r.scene.lights + ' spot ' + r.scene.spots + '  tex ' + r.scene.textures + '\n' +
        'cpu ' + (r.systems || []).slice(0, 4).map((x) => x[0] + ' ' + x[1]).join(' | ') + (r.heapMb !== null ? '  heap ' + r.heapMb + 'MB' : '') + '\n' +
        /* b1008 (الإدارة): السطر كان `longtaskPlay N (Xms) load M (Yms)` — المالك بيصوّر
           الـHUD فمحتاج الرقمين بثواني مقروءة وباسم واضح: play (بعد الجاهزية) وload (البوت). */
        'play ' + r.playTasks.count + ' (' + (r.playTasks.totalMs / 1000).toFixed(1) + 's)  load ' + r.longTasks.count + ' (' + (r.longTasks.totalMs / 1000).toFixed(1) + 's)  dpr ' + r.dpr + ' ' + r.screen[0] + 'x' + r.screen[1] + '\n' +
        'gl ' + (r.gl || '?') + (last ? '\nTIER ' + last.from + '->' + last.to + ' @' + (last.at / 1000).toFixed(1) + 's ' + last.why : '');
    } catch (e) {}
  }
  return { tick: tick, renderStart: renderStart, renderEnd: renderEnd, physStart: physStart, physEnd: physEnd, tierChange: tierChange, report: report, on: ON };
}
