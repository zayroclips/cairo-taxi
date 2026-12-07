/* الصوت: محرك، صرير، رياح، سيرينة، كلاكس، مؤثرات، وراديو بـ٤ محطات (كله مولَّد بالكود)
   WebAudio engine/sfx/radio with separate volume buses. */
(function (CT) {
  'use strict';
  const A = CT.audio = { ctx: null, radio: 0, bus: {} };
  const ST = [
    { n: 'راديو كورنيش القاهرة · ٨٨٫٥', bpm: 92,  root: 220,   sc: [0, 3, 7, 10, 12],       w: 'sine',     lw: 'triangle', k: 'x.......x.......', h: '..x...x...x...x.', b: 'x.....x...x.....', l: '0...2...3...2...' },
    { n: 'نجوم إف إم · ١٠٠٫٦',        bpm: 104, root: 261.6, sc: [0, 2, 4, 7, 9, 11, 12], w: 'triangle', lw: 'square',   k: 'x...x...x...x...', h: 'x.x.x.x.x.x.x.x.', b: 'x..x..x.x..x..x.', l: '0.2.4.2.0.2.4.5.' },
    { n: 'مهرجان الأسفلت',            bpm: 128, root: 196,   sc: [0, 1, 4, 5, 7, 8, 10],  w: 'sawtooth', lw: 'square',   k: 'x..xx..xx..xx.x.', h: '.x.x.x.x.x.x.x.x', b: 'x..x..x.x..x..x.', l: '0.0.3.0.4.3.2.0.' },
    { n: 'نغم القاهرة · ١٠٥٫٣',        bpm: 76,  root: 220,   sc: [0, 1, 4, 5, 7, 8, 10],  w: 'triangle', lw: 'sawtooth', k: 'x.....x.....x...', h: '..x.x...x.x.....', b: 'x...............', l: '0.1.2...4.3.2.1.' }
  ];
  A.stations = ST;
  let eng = null, nextB = 0, bar = 0, rg = null;

  A.init = function () {
    if (A.ctx) { A.ctx.resume && A.ctx.resume(); return; }
    let ctx; try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    A.ctx = ctx;
    const mk = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const master = A.master = mk(1);
    // limiter بسيط: ممنوع أي صوت يعدي ٠ ديسيبل
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .003; lim.release.value = .25;
    master.connect(lim); lim.connect(ctx.destination); A.lim = lim;
    ['engine', 'sfx', 'radio'].forEach(k => { const g = A.bus[k] = mk(1); g.connect(master); });
    A.apply();
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; A.nb = nb;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = mk(0);
    o1.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.frequency.value = 500;
    o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(A.bus.engine); o1.start(); o2.start(); eng = { o1, o2, lp, g };
    const noise = (type, f, dest, q) => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; if (q) fl.Q.value = q; const gg = mk(0); s.connect(fl); fl.connect(gg); gg.connect(dest || A.bus.engine); s.start(); return { g: gg, f: fl }; };
    const sqN = noise('bandpass', 1900); A.sq = sqN.g;              // كاوتش الدريفت
    const wdN = noise('lowpass', 700); A.wd = wdN.g;                // رياح
    const bkN = noise('bandpass', 2600, A.bus.sfx, 14); A.bk = bkN.g; // صرير الفرامل
    // المذبذب التالت: ضجيج منخفض جوه المحرك
    const enN = noise('lowpass', 180, g); A.en = enN.g; A.enf = enN.f;
    const so = ctx.createOscillator(), sg = mk(0); so.type = 'triangle'; so.frequency.value = 800; so.connect(sg); sg.connect(A.bus.sfx); so.start(); A.so = so; A.sg = sg;
    const h1 = ctx.createOscillator(), h2 = ctx.createOscillator(), hg = mk(0); h1.type = h2.type = 'square'; h1.frequency.value = 392; h2.frequency.value = 494;
    h1.connect(hg); h2.connect(hg); hg.connect(A.bus.sfx); h1.start(); h2.start(); A.hg = hg;
    rg = mk(.4); rg.connect(A.bus.radio); nextB = ctx.currentTime + .05; A.rg = rg;
  };
  /** تطبيق مستويات الصوت من الإعدادات */
  A.apply = function () {
    if (!A.ctx) return; const s = CT.save.settings;
    A.master.gain.value = s.mute ? 0 : s.master;
    A.bus.engine.gain.value = s.engine; A.bus.sfx.gain.value = s.sfx; A.bus.radio.gain.value = s.radio;
  };
  /** تحديث صوت المحرك كل إطار */
  let gearNow = 1, gearAt = -9;
  A.tick = function (o) {
    const ctx = A.ctx; if (!ctx || !eng) return; const t = ctx.currentTime, on = o.on;
    // ٥ غيارات: الغيار بيتغير عند ٠.١٨ و٠.٣٦ و٠.٥٥ و٠.٧٤ من السرعة القصوى
    const r0 = o.ratio;
    const g = r0 < .18 ? 1 : r0 < .36 ? 2 : r0 < .55 ? 3 : r0 < .74 ? 4 : 5;
    if (g !== gearNow) { gearNow = g; gearAt = t; }
    const r = (on && t - gearAt < .12) ? r0 * .88 : r0;   // نغمة المحرك بتنزل ١٢٪ عند الغيار
    eng.o1.frequency.setTargetAtTime(48 + r * 120 + (o.gas ? 14 : 0), t, .05);
    eng.o2.frequency.setTargetAtTime(24 + r * 60, t, .05);
    eng.lp.frequency.setTargetAtTime(350 + r * 900 + (o.gas ? 300 : 0), t, .08);
    eng.g.gain.setTargetAtTime(on ? .07 + .07 * r + (o.gas ? .03 : 0) : 0, t, .08);
    A.sq.gain.setTargetAtTime(on && o.skid ? .1 : 0, t, .04);
    const kmh = o.kmh || 0;
    A.wd.gain.setTargetAtTime(on && kmh > 100 ? Math.min(.14, (kmh - 100) / 100 * .14) : 0, t, .2);   // رياح فوق ١٠٠ كم/س
    A.bk.gain.setTargetAtTime(on && o.brake ? .085 : 0, t, .04);                                       // صرير فرامل فوق ٦٠
    A.sg.gain.setTargetAtTime(o.siren ? .05 : 0, t, .05);
    if (o.siren) A.so.frequency.setTargetAtTime(Math.floor(t / .3) % 2 ? 950 : 700, t, .02);            // سيرينة بتتبدل كل ٠.٣ ثانية
    A.hg.gain.setTargetAtTime(o.horn && on ? .07 : 0, t, .01);
  };
  A.sfx = function (k) {
    const ctx = A.ctx; if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.connect(g); g.connect(A.bus.sfx);
    const E = (ty, f0, f1, du, v) => { o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + du); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + du); o.start(t); o.stop(t + du + .02); };
    if (k === 'coin') E('square', 880, 1760, .25, .12); else if (k === 'stamp') E('sine', 160, 40, .35, .4);
    else if (k === 'buzz') E('sawtooth', 160, 120, .5, .2); else if (k === 'door') E('triangle', 220, 80, .18, .25);
    else if (k === 'tick') E('square', 1200, 900, .04, .05); else if (k === 'whistle') E('sine', 2000, 2600, .4, .1);
    else if (k === 'horn') E('square', 420, 400, .3, .06);
    else if (k === 'click') E('square', 900, 640, .04, .035);
    else E('sine', 440, 440, .1, .05);
  };
  // ---- الراديو ----
  const note = (f, ty, du, v, t, lpf) => {
    const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + du);
    let n = o; if (lpf) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lpf; o.connect(fl); n = fl; }
    n.connect(g); g.connect(rg); o.start(t); o.stop(t + du + .02);
  };
  const kick = t => { const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .12); g.gain.setValueAtTime(.7, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g); g.connect(rg); o.start(t); o.stop(t + .2); };
  const hat = t => { const c = A.ctx, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = A.nb; f.type = 'highpass'; f.frequency.value = 6000; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .04); s.connect(f); f.connect(g); g.connect(rg); s.start(t, 0, .06); };
  A.radioTick = function () {
    if (!A.ctx || !rg || !A.radio) return; const s = ST[A.radio - 1], sp = 60 / s.bpm / 4;
    while (nextB < A.ctx.currentTime + .2) {
      const t = nextB, i = bar % 16, deg = (bar >> 4) % s.sc.length; nextB += sp; bar++;
      if (s.k[i] === 'x') kick(t); if (s.h[i] === 'x') hat(t);
      if (s.b[i] === 'x') note(s.root / 2 * 2 ** (s.sc[deg] / 12), s.w, .3, .35, t, 300);
      const c = s.l[i]; if (c !== '.') note(s.root * 2 * 2 ** (s.sc[+c % s.sc.length] / 12), s.lw, .28, .16, t, s.lw === 'sawtooth' ? 1800 : 0);
    }
  };
  /** تبديل المحطة: 0 = مقفول */
  A.setStation = function (i) {
    const prev = A.radio; A.radio = i; bar = 0;
    if (A.ctx) {
      nextB = A.ctx.currentTime + .05;
      if (prev !== i) {   // تشويش ٠.٢ ثانية عند التبديل
        const c = A.ctx, t = c.currentTime, s2 = c.createBufferSource(), g2 = c.createGain(), f2 = c.createBiquadFilter();
        s2.buffer = A.nb; f2.type = 'highpass'; f2.frequency.value = 1400;
        g2.gain.setValueAtTime(.11, t); g2.gain.exponentialRampToValueAtTime(.001, t + .2);
        s2.connect(f2); f2.connect(g2); g2.connect(A.bus.radio); s2.start(t, 0, .22);
      }
    }
    CT.save.settings.station = i;
  };
  /** الراديو بيخف ٤٠٪ وقت كلام الراكب */
  A.duck = function (on) { if (!rg || !A.ctx) return; rg.gain.setTargetAtTime(on ? .24 : .4, A.ctx.currentTime, .12); };
  A.next = function () { A.setStation((A.radio + 1) % (ST.length + 1)); return A.radio ? ST[A.radio - 1].n : 'الراديو مقفول'; };
})(window.CT);
