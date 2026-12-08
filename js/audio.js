/* الصوت: محرك بغيارات حقيقية، كاوتش وصرير فرامل، خبطات على قد السرعة، كلاكسات بيرد عليها
   المرور، وطبقة جو المدينة (همس مرور، كلاكسات بعيدة، أذان، كلام ناس) بتتغير بالمكان والوقت.
   كله مولَّد بالكود بـWeb Audio: مفيش أي ملف صوت ولا مكتبة خارجية.
   Fully synthesised audio: gear-modelled engine, tyres, speed-scaled impacts, horns with
   AI answers, and a location/time-aware city ambience bed. No samples, no libraries. */
(function (CT) {
  'use strict';
  const A = CT.audio = { ctx: null, radio: 0, bus: {}, version: '3.0.0' };

  // ---------- المحطات (زي ما هي، عشان الواجهة بتقراها) ----------
  const ST = [
    { n: 'راديو كورنيش القاهرة · ٨٨٫٥', bpm: 92,  root: 220,   sc: [0, 3, 7, 10, 12],       w: 'sine',     lw: 'triangle', k: 'x.......x.......', h: '..x...x...x...x.', b: 'x.....x...x.....', l: '0...2...3...2...' },
    { n: 'نجوم إف إم · ١٠٠٫٦',        bpm: 104, root: 261.6, sc: [0, 2, 4, 7, 9, 11, 12], w: 'triangle', lw: 'square',   k: 'x...x...x...x...', h: 'x.x.x.x.x.x.x.x.', b: 'x..x..x.x..x..x.', l: '0.2.4.2.0.2.4.5.' },
    { n: 'مهرجان الأسفلت',            bpm: 128, root: 196,   sc: [0, 1, 4, 5, 7, 8, 10],  w: 'sawtooth', lw: 'square',   k: 'x..xx..xx..xx.x.', h: '.x.x.x.x.x.x.x.x', b: 'x..x..x.x..x..x.', l: '0.0.3.0.4.3.2.0.' },
    { n: 'نغم القاهرة · ١٠٥٫٣',        bpm: 76,  root: 220,   sc: [0, 1, 4, 5, 7, 8, 10],  w: 'triangle', lw: 'sawtooth', k: 'x.....x.....x...', h: '..x.x...x.x.....', b: 'x...............', l: '0.1.2...4.3.2.1.' }
  ];
  A.stations = ST;

  // ---------- أدوات صغيرة ----------
  const S = () => (CT.save && CT.save.settings) || { master: .8, engine: .7, sfx: .8, radio: .5, mute: false, station: 0 };
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rnd = (a, b) => a + Math.random() * (b - a);
  const ok = n => (typeof n === 'number' && isFinite(n)) ? n : 0;
  let eng = null, nextB = 0, bar = 0, rg = null, amb = null, hornVoice = null, err = null;
  /** بنلف أي حاجة ممكن ترمي في حماية، عشان الصوت ما يوقعش اللعبة أبداً */
  const safe = fn => { try { return fn(); } catch (e) { err = e; A.lastError = e && e.message; return null; } };

  function gain(v) { const g = A.ctx.createGain(); g.gain.value = v === undefined ? 1 : v; return g; }
  function filt(type, f, q) { const b = A.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q !== undefined) b.Q.value = q; return b; }
  function noise(loop) { const s = A.ctx.createBufferSource(); s.buffer = A.nb; s.loop = loop !== false; return s; }
  function panner() { try { if (A.ctx.createStereoPanner) { const p = A.ctx.createStereoPanner(); p.pan.value = 0; return p; } } catch (e) {} return null; }
  /** سلسلة: مخرج الصوت ← بانّر ← الجين الرئيسي */
  function panChain(pan, dest) {
    const p = panner();
    if (p) { p.pan.value = clamp(pan || 0, -1, 1); p.connect(dest || A.bus.sfx); return p; }
    const g = gain(1); g.connect(dest || A.bus.sfx); return g;
  }

  // =====================================================================
  //  التهيئة
  // =====================================================================
  A.init = function () {
    if (A.ctx) { safe(() => { if (A.ctx.state === 'suspended' && A.ctx.resume) A.ctx.resume(); }); return A.ctx; }
    return safe(() => {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) { A.blocked = 'no-webaudio'; return null; }
      const ctx = A.ctx = new Ctor();
      if (ctx.state === 'suspended') A.suspendedAtInit = true;

      // ماستر + ليميتر بسيط: ممنوع أي صوت يعدي ٠ ديسيبل
      const master = A.master = gain(1);
      const lim = A.lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = .003; lim.release.value = .25;
      master.connect(lim); lim.connect(ctx.destination);
      // ثلاث باصات: المحرك / المؤثرات / الراديو — وكل واحدة مربوطة بسلایدر الإعدادات
      ['engine', 'sfx', 'radio'].forEach(k => { const g = A.bus[k] = gain(1); g.connect(master); });

      // ضجيج أبيض جاهز: كل الأصوات العشوائية بتتاخد منه
      const len = Math.floor(ctx.sampleRate * 2);
      const nb = A.nb = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = nb.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

      buildEngine();
      buildTyres();
      buildAmbience();
      buildHorn();
      rg = gain(.4); rg.connect(A.bus.radio); nextB = ctx.currentTime + .05; A.rg = rg;

      A.apply();
      return ctx;
    });
  };

  /** مستويات الصوت من الإعدادات — المحرك والمؤثرات والراديو كلهم بيحترموا السلايدرز */
  A.apply = function () {
    if (!A.ctx) return;
    const s = S();
    const set = (node, v) => { if (node && node.gain) safe(() => node.gain.setTargetAtTime(clamp(v, 0, 1), A.ctx.currentTime, .03)); };
    set(A.master, s.mute ? 0 : (s.master === undefined ? .8 : s.master));
    set(A.bus.engine, s.engine === undefined ? .7 : s.engine);
    set(A.bus.sfx, s.sfx === undefined ? .8 : s.sfx);
    set(A.bus.radio, s.radio === undefined ? .5 : s.radio);
  };

  // =====================================================================
  //  المحرك: أربع طبقات (أساسي + هارمونيك + احتراق + سحب) على موديل غيارات
  // =====================================================================
  // نسبة الغيار الكلية (غيار × ديفرنشيال) — rpm = سرعة العجل × النسبة
  const RATIO = [0, 14.2, 8.6, 6.2, 4.75, 3.85];
  const IDLE = 820, UPSHIFT = 5100, DOWNSHIFT = 1300, REDLINE = 5800;
  let gear = 1, rpm = IDLE, shiftAt = -9, cutUntil = -9, popAt = 0;
  const E = {};

  function buildEngine() {
    const ctx = A.ctx;
    E.out = gain(0); E.out.connect(A.bus.engine);
    // فلتر المحرك: بيتفتح مع اللف والبنزين — ده اللي بيخلي الصوت "يتنفس"
    E.lp = filt('lowpass', 420, 1.1);
    E.lp.connect(E.out);
    // أساسي + هارمونيك + تحت (body)
    E.o1 = ctx.createOscillator(); E.o1.type = 'sawtooth';
    E.o2 = ctx.createOscillator(); E.o2.type = 'square';
    E.o3 = ctx.createOscillator(); E.o3.type = 'triangle';
    E.o4 = ctx.createOscillator(); E.o4.type = 'sawtooth'; E.o4.detune.value = 9;
    const g1 = gain(.42), g2 = gain(.20), g3 = gain(.34), g4 = gain(.12);
    E.o1.connect(g1); E.o2.connect(g2); E.o3.connect(g3); E.o4.connect(g4);
    g1.connect(E.lp); g2.connect(E.lp); g3.connect(E.lp); g4.connect(E.lp);
    [E.o1, E.o2, E.o3, E.o4].forEach(o => o.start());
    // احتراق: ضجيج مقطّع بتردد الاشتعال (f0) — ده اللي بيدي "بطة" المحرك
    E.cn = noise(); E.cnf = filt('bandpass', 110, 2.6);
    E.cam = gain(.5);                                   // عمق التقطيع
    E.cg = gain(0);
    E.cn.connect(E.cnf); E.cnf.connect(E.cam); E.cam.connect(E.cg); E.cg.connect(E.out);
    E.lfo = ctx.createOscillator(); E.lfo.type = 'sine'; E.lfo.frequency.value = 30;
    const lfoG = gain(.5); E.lfo.connect(lfoG); lfoG.connect(E.cam.gain); E.lfo.start();
    E.cn.start();
    // سحب الهوا (intake) — بيزيد مع البنزين
    E.inn = noise(); E.innf = filt('bandpass', 900, .9); E.ing = gain(0);
    E.inn.connect(E.innf); E.innf.connect(E.ing); E.ing.connect(E.out); E.inn.start();
    // رعشة الشكمان
    E.exn = noise(); E.exf = filt('lowpass', 95, .8); E.exg = gain(0);
    E.exn.connect(E.exf); E.exf.connect(E.exg); E.exg.connect(E.out); E.exn.start();
  }

  // =====================================================================
  //  الكاوتش: دحرجة + صرير + صرير فرامل
  // =====================================================================
  function buildTyres() {
    const ctx = A.ctx;
    E.roll = noise(); E.rollf = filt('bandpass', 600, 1.2); E.rollg = gain(0);
    E.roll.connect(E.rollf); E.rollf.connect(E.rollg); E.rollg.connect(A.bus.engine); E.roll.start();
    E.skid = noise(); E.skidf = filt('bandpass', 1750, 5); E.skidf2 = filt('bandpass', 3150, 8);
    E.skidg = gain(0);
    E.skid.connect(E.skidf); E.skidf.connect(E.skidg);
    E.skid.connect(E.skidf2); E.skidf2.connect(E.skidg);
    E.skidg.connect(A.bus.engine); E.skid.start();
    E.skidWob = ctx.createOscillator(); E.skidWob.type = 'sine'; E.skidWob.frequency.value = 5.5;
    const sw = gain(.35); E.skidWob.connect(sw); sw.connect(E.skidg.gain); E.skidWob.start();
    // صرير الفرامل: نغمة ضيقة جداً + رعشة
    E.brk = noise(); E.brkf = filt('bandpass', 2450, 22); E.brkg = gain(0);
    E.brk.connect(E.brkf); E.brkf.connect(E.brkg); E.brkg.connect(A.bus.engine); E.brk.start();
    E.brkWob = ctx.createOscillator(); E.brkWob.type = 'sine'; E.brkWob.frequency.value = 7.3;
    const bw = gain(.3); E.brkWob.connect(bw); bw.connect(E.brkg.gain); E.brkWob.start();
    // رياح السرعة
    E.wind = noise(); E.windf = filt('lowpass', 900, .7); E.windg = gain(0);
    E.wind.connect(E.windf); E.windf.connect(E.windg); E.windg.connect(A.bus.engine); E.wind.start();
  }

  // =====================================================================
  //  الكلاكس (بتاع اللاعب) — نغمتين + رعشة، زي كلاكس التاكسي
  // =====================================================================
  function buildHorn() {
    const ctx = A.ctx;
    const out = E.hornOut = gain(0);
    const bp = filt('lowpass', 2400, .9);
    out.connect(bp); bp.connect(A.bus.sfx);
    const mk = (type, f, g) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const gg = gain(g); o.connect(gg); gg.connect(out); o.start(); return o; };
    E.h1 = mk('square', 415, .34); E.h2 = mk('square', 523, .30); E.h3 = mk('sawtooth', 830, .09);
    E.hv = ctx.createOscillator(); E.hv.type = 'sine'; E.hv.frequency.value = 6.2;
    const hvg = gain(3.2); E.hv.connect(hvg); hvg.connect(E.h1.frequency); hvg.connect(E.h2.frequency); E.hv.start();
    hornVoice = { out: E.hornOut, on: false };
  }

  // =====================================================================
  //  جو المدينة: همس مرور + كلاكسات بعيدة + كلام ناس + مياه النيل + رياح
  // =====================================================================
  function buildAmbience() {
    const ctx = A.ctx;
    amb = { t: 0, nextHorn: 2, nextChat: 3, nextAdhan: 0, env: { rain: 0, wind: 0, dust: 0, night: 0, water: 0, cars: 0, peds: 0 } };
    // باص داخلي للجو مربوط بسلایدر المؤثرات
    amb.out = gain(.42); amb.out.connect(A.bus.sfx);
    // همس مرور: طبقتين
    amb.h1 = noise(); amb.h1f = filt('lowpass', 190, .8); amb.h1g = gain(0);
    amb.h1.connect(amb.h1f); amb.h1f.connect(amb.h1g); amb.h1g.connect(amb.out); amb.h1.start();
    amb.h2 = noise(); amb.h2f = filt('bandpass', 430, .7); amb.h2g = gain(0);
    amb.h2.connect(amb.h2f); amb.h2f.connect(amb.h2g); amb.h2g.connect(amb.out); amb.h2.start();
    // كلام ناس: ضجيج بتردد الكلام مع تعديل سريع
    amb.ch = noise(); amb.chf = filt('bandpass', 1150, 1.6); amb.chg = gain(0);
    amb.ch.connect(amb.chf); amb.chf.connect(amb.chg); amb.chg.connect(amb.out); amb.ch.start();
    amb.chLfo = ctx.createOscillator(); amb.chLfo.type = 'sine'; amb.chLfo.frequency.value = 4.3;
    const cl = gain(.45); amb.chLfo.connect(cl); cl.connect(amb.chg.gain); amb.chLfo.start();
    // مياه النيل
    amb.w = noise(); amb.wf = filt('bandpass', 520, .55); amb.wg = gain(0);
    amb.w.connect(amb.wf); amb.wf.connect(amb.wg); amb.wg.connect(amb.out); amb.w.start();
    amb.wLfo = ctx.createOscillator(); amb.wLfo.type = 'sine'; amb.wLfo.frequency.value = .27;
    const wl = gain(.3); amb.wLfo.connect(wl); wl.connect(amb.wg.gain); amb.wLfo.start();
    // رياح الجو (بتتغذى من weather.js)
    amb.wn = noise(); amb.wnf = filt('bandpass', 620, .6); amb.wng = gain(0);
    amb.wn.connect(amb.wnf); amb.wnf.connect(amb.wng); amb.wng.connect(amb.out); amb.wn.start();
    // مطر: هسيس عريض + نقط
    amb.rn = noise(); amb.rnf = filt('highpass', 1400, .7); amb.rng = gain(0);
    amb.rn.connect(amb.rnf); amb.rnf.connect(amb.rng); amb.rng.connect(amb.out); amb.rn.start();
    // كتم الأذان/الكلام وقت ما المحرك بيعلى — بنعملها بالتارجت في tick
  }

  // =====================================================================
  //  tick: بيتنادى كل فريم من main.js بنفس الشكل القديم
  // =====================================================================
  A.tick = function (o) {
    if (!A.ctx || !E.out) return;
    safe(() => {
      const ctx = A.ctx, t = ctx.currentTime;
      o = o || {};
      const kmh = Math.abs(ok(o.kmh));
      const on = !!o.on;
      const gas = !!o.gas;
      const st = (typeof o.speed === 'number') ? Math.abs(o.speed) : kmh / 3.6;   // م/ث
      const kmh2 = Math.abs(kmh) || st * 3.6;

      // ---- موديل الغيارات ----
      const wheelRpm = kmh2 * 8.04;                     // دورة العجل في الدقيقة
      let target = Math.max(IDLE, wheelRpm * RATIO[gear]);
      if (target > UPSHIFT && gear < 5) { gear++; shiftAt = t; cutUntil = t + .085; target = Math.max(IDLE, wheelRpm * RATIO[gear]); }
      else if (target < DOWNSHIFT && gear > 1) {
        const lower = Math.max(IDLE, wheelRpm * RATIO[gear - 1]);
        if (lower < UPSHIFT - 500) { gear--; shiftAt = t; target = lower; }
      }
      if (Math.abs(st) < .6 && on) target = IDLE + (gas ? 160 : 0);   // واقف: دِرة الاستاند
      target = clamp(target, IDLE * .9, REDLINE);
      rpm += (target - rpm) * Math.min(1, 12 * .016);                 // عزم المحرك (ثابت زمني ~٨٠ مللي)
      rpm = clamp(rpm, IDLE * .85, REDLINE);
      const rn = clamp((rpm - IDLE) / (REDLINE - IDLE), 0, 1);
      const f0 = rpm / 30;                                            // ٤ سلندر: اشتعالين في اللفة
      const cut = t < cutUntil ? .35 : 1;                              // قطع بنزين لحظة الغيار
      const thr = gas ? 1 : 0;

      // ---- طبقات المحرك ----
      const setF = (node, f, tc) => node.frequency.setTargetAtTime(clamp(f, 8, 6000), t, tc || .05);
      setF(E.o1, f0, .04); setF(E.o2, f0 * 2.01, .04); setF(E.o3, f0 * .5, .05); setF(E.o4, f0 * 3.02, .04);
      E.lp.frequency.setTargetAtTime(clamp(300 + rn * 1500 + thr * 850, 120, 5200), t, .06);
      E.out.gain.setTargetAtTime(on ? (0.052 + .075 * rn + .045 * thr) * cut : 0, t, .07);
      E.cg.gain.setTargetAtTime(on ? (.05 + .10 * rn) * cut : 0, t, .06);
      E.cnf.frequency.setTargetAtTime(clamp(f0 * 3.2, 40, 900), t, .06);
      E.lfo.frequency.setTargetAtTime(clamp(f0, 8, 400), t, .04);
      E.ing.gain.setTargetAtTime(on ? (thr ? .028 + .03 * rn : .008) : 0, t, .08);
      E.innf.frequency.setTargetAtTime(clamp(700 + rn * 900, 400, 2400), t, .08);
      E.exg.gain.setTargetAtTime(on ? .05 + .05 * rn : 0, t, .09);
      // فرقعة الشكمان لما تشيل رجلك على لفات عالية
      if (on && !gas && rn > .55 && t > popAt && Math.random() < .012) { popAt = t + .35; safe(() => pop(t, rn)); }

      // ---- كاوتش ----
      E.rollg.gain.setTargetAtTime(on ? clamp(.006 + Math.abs(st) * .00085, 0, .05) : 0, t, .1);
      E.rollf.frequency.setTargetAtTime(clamp(420 + Math.abs(st) * 12, 300, 1700), t, .1);
      const skidAmt = (on && o.skid) ? clamp(.05 + Math.abs(st) * .0035, 0, .16) : 0;
      E.skidg.gain.setTargetAtTime(skidAmt, t, .05);
      E.skidf.frequency.setTargetAtTime(clamp(1500 + Math.abs(st) * 16, 1200, 3400), t, .1);
      const braking = !!o.brake && kmh > 55 && on;
      E.brkg.gain.setTargetAtTime(braking ? clamp(.03 + kmh * .00045, 0, .085) : 0, t, .06);
      E.windg.gain.setTargetAtTime(on && kmh > 85 ? clamp((kmh - 85) / 100 * .13, 0, .13) : 0, t, .25);
      E.windf.frequency.setTargetAtTime(clamp(700 + kmh * 5, 600, 2200), t, .2);

      // ---- سيرينة البوليس ----
      if (o.siren) {
        if (!E.sir) { E.sir = A.ctx.createOscillator(); E.sir.type = 'triangle'; E.sir.frequency.value = 800; E.sirG = gain(0); E.sir.connect(E.sirG); E.sirG.connect(A.bus.sfx); E.sir.start(); }
        E.sir.frequency.setTargetAtTime(Math.floor(t / .3) % 2 ? 980 : 720, t, .02);
        E.sirG.gain.setTargetAtTime(.045, t, .05);
      } else if (E.sirG) E.sirG.gain.setTargetAtTime(0, t, .08);

      // ---- الكلاكس: حافة صاعدة = كلاكس، والمرور بيرد ----
      const h = !!o.horn && on;
      E.hornOut.gain.setTargetAtTime(h ? .13 : 0, t, h ? .012 : .05);
      if (h && !A._hornWas) safe(() => answerHorns());
      A._hornWas = h;

      // ---- كشف الخبطة من فرق السرعة (مش محتاج تعديل في الفيزياء) ----
      const G = CT.game;
      const v = Math.abs(st);
      if (A._lastV !== undefined && G && G.running) {
        const dv = A._lastV - v;
        const dead = G.deadT > 0;
        if (!dead && dv > 1.1 && dv < 34 && A._lastV > 3 && t - (A._lastHit || -9) > .18) {
          A._lastHit = t;
          A.impact(dv * 3.6);
        }
      }
      A._lastV = v;
      A.engInfoCache = { rpm: Math.round(rpm), gear, f0: Math.round(f0 * 10) / 10, kmh: Math.round(kmh), on };
    });
  };

  /** فرقعة شكمان صغيرة */
  function pop(t, rn) {
    const ctx = A.ctx, s = noise(false), f = filt('lowpass', 240 + rn * 300, 1.4), g = gain(0);
    s.connect(f); f.connect(g); g.connect(A.bus.engine);
    g.gain.setValueAtTime(.16 * rn, t); g.gain.exponentialRampToValueAtTime(.0008, t + .09);
    s.start(t, Math.random() * 1.2, .1); s.stop(t + .12);
  }

  A.engInfo = () => A.engInfoCache || { rpm: IDLE, gear: 1, f0: 27, kmh: 0, on: false };
  A.state = () => (A.ctx ? A.ctx.state : 'none');

  // =====================================================================
  //  الخبطات: متدرجة بالسرعة
  // =====================================================================
  A.impact = function (kmh, kind) {
    if (!A.ctx) return;
    safe(() => {
      const ctx = A.ctx, t = ctx.currentTime;
      const sev = clamp((Math.abs(kmh || 0) - 4) / 85, .06, 1.3);
      const dest = A.bus.sfx;
      // دقدقة الجسم
      const o = ctx.createOscillator(), og = gain(0);
      o.type = 'sine'; o.frequency.setValueAtTime(110 - 30 * sev, t);
      o.frequency.exponentialRampToValueAtTime(42, t + .18 + .2 * sev);
      og.gain.setValueAtTime(.55 * sev, t); og.gain.exponentialRampToValueAtTime(.001, t + .2 + .22 * sev);
      o.connect(og); og.connect(dest); o.start(t); o.stop(t + .5);
      // كسر الضجيج
      const n = noise(false), nf = filt('lowpass', 320 + 2400 * sev, 1.1), ng = gain(0);
      n.connect(nf); nf.connect(ng); ng.connect(dest);
      ng.gain.setValueAtTime(.5 * sev, t); ng.gain.exponentialRampToValueAtTime(.001, t + .1 + .16 * sev);
      n.start(t, Math.random() * 1.2, .32); n.stop(t + .36);
      // معدن
      const parts = [380, 615, 980, 1420];
      for (let i = 0; i < parts.length; i++) {
        const f = parts[i] * rnd(.94, 1.06), oo = ctx.createOscillator(), gg = gain(0);
        oo.type = i % 2 ? 'triangle' : 'square'; oo.frequency.value = f;
        const dec = .12 + .3 * sev + i * .03;
        gg.gain.setValueAtTime(.09 * sev / (1 + i * .5), t); gg.gain.exponentialRampToValueAtTime(.0006, t + dec);
        oo.connect(gg); gg.connect(dest); oo.start(t); oo.stop(t + dec + .05);
      }
      // زجاج لو الخبطة جامدة
      if (sev > .62) {
        const gn = noise(false), gf = filt('highpass', 4200, .8), gg = gain(0);
        gn.connect(gf); gf.connect(gg); gg.connect(dest);
        gg.gain.setValueAtTime(.12 * sev, t + .03); gg.gain.exponentialRampToValueAtTime(.001, t + .45);
        gn.start(t + .03, Math.random() * 1.1, .5); gn.stop(t + .5);
      }
    });
  };

  // =====================================================================
  //  كلاكس بعيد/جانبي (بيستخدمه المرور وكلاكسات المدينة)
  // =====================================================================
  function hornBlast(pan, dist, dur, pitch, quiet) {
    if (!A.ctx) return;
    safe(() => {
      const ctx = A.ctx, t = ctx.currentTime;
      const att = clamp(1 - dist / 90, 0, 1); const amp = (quiet ? .028 : .05) * att * att;
      if (amp < .002) return;
      const out = panChain(pan, A.bus.sfx);
      const lp = filt('lowpass', quiet ? 1400 : 3200, .8);
      const g = gain(0);
      lp.connect(g); g.connect(out);
      const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
      o1.type = 'square'; o2.type = 'square';
      o1.frequency.value = pitch; o2.frequency.value = pitch * 1.26;
      const ga = gain(.5);
      o1.connect(ga); o2.connect(ga); ga.connect(lp);
      const at = quiet ? .03 : .008;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp, t + at);
      g.gain.setValueAtTime(amp, t + Math.max(at + .02, dur));
      g.gain.exponentialRampToValueAtTime(.0005, t + dur + .12);
      o1.start(t); o2.start(t);
      o1.stop(t + dur + .2); o2.stop(t + dur + .2);
      o1.onended = () => { safe(() => { lp.disconnect(); g.disconnect(); out.disconnect && out.disconnect(); }); };
    });
  }

  /** المرور بيرد على كلاكس اللاعب: أقرب عربيتين قدامه */
  function answerHorns() {
    const G = CT.game, Tr = CT.traffic;
    if (!G || !G.car || !Tr || !Tr.list) return;
    const c = G.car, fx = Math.sin(c.h), fz = -Math.cos(c.h), rx = Math.cos(c.h), rz = Math.sin(c.h);
    const near = [];
    for (let i = 0; i < Tr.list.length; i++) {
      const v = Tr.list[i];
      if (!v || !v.on) continue;
      const dx = v.x - c.x, dz = v.z - c.z, d = Math.hypot(dx, dz);
      if (d > 70) continue;
      const ahead = (dx * fx + dz * fz) / (d || 1);
      if (ahead < -.3) continue;
      near.push({ d, pan: clamp((dx * rx + dz * rz) / (d || 1), -1, 1) * .85, v });
    }
    if (!near.length) return;
    near.sort((a, b) => a.d - b.d);
    const n = Math.min(near.length, 1 + (Math.random() < .55 ? 1 : 0));
    for (let i = 0; i < n; i++) {
      const q = near[i];
      const delay = rnd(.18, .62) + i * .12;
      setTimeout(() => hornBlast(q.pan, q.d, rnd(.12, .3), rnd(360, 560), false), delay * 1000);
    }
  }

  // =====================================================================
  //  المؤثرات (نفس أسماء المفاتيح القديمة عشان باقي الملفات ما تتغيرش)
  // =====================================================================
  A.sfx = function (k) {
    if (!A.ctx) return;
    // كلاكس المرور بيتنادى من traffic.js من غير موضع، فبنحطه على أقرب عربية
    if (k === 'horn') { safe(() => aiHornAt()); return; }
    if (k === 'stamp' || k === 'bump') { if (A.ctx.currentTime - (A._lastHit || -9) < .22) return; }
    safe(() => {
      const ctx = A.ctx, t = ctx.currentTime;
      const beep = (ty, f0, f1, du, v, delay) => {
        const o = ctx.createOscillator(), g = gain(0); const t0 = t + (delay || 0);
        o.type = ty; o.frequency.setValueAtTime(f0, t0);
        if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + du);
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .008);
        g.gain.exponentialRampToValueAtTime(.0006, t0 + du);
        o.connect(g); g.connect(A.bus.sfx); o.start(t0); o.stop(t0 + du + .03);
      };
      const thump = (v, du) => {
        const n = noise(false), f = filt('lowpass', 420, 1.2), g = gain(0);
        n.connect(f); f.connect(g); g.connect(A.bus.sfx);
        g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0006, t + du);
        n.start(t, Math.random(), du + .02); n.stop(t + du + .05);
      };
      switch (k) {
        case 'coin': beep('square', 880, 1760, .22, .11); beep('square', 1320, 1980, .18, .07, .06); break;
        case 'stamp': thump(.16, .16); beep('sine', 170, 48, .3, .3); break;
        case 'bump': thump(.3, .1); beep('sine', 120, 55, .16, .22); break;
        case 'buzz': beep('sawtooth', 165, 120, .45, .16); beep('square', 82, 60, .45, .09); break;
        case 'door': beep('triangle', 230, 85, .16, .2); thump(.09, .08); break;
        case 'tick': beep('square', 1250, 950, .035, .04); break;
        case 'whistle': beep('sine', 2050, 2650, .32, .08); beep('sine', 3100, 2800, .3, .03, .02); break;
        case 'click': beep('square', 900, 660, .035, .03); break;
        default: beep('sine', 440, 440, .1, .05);
      }
    });
  };

  /** كلاكس عربية في المرور: بنلاقي أقرب عربية ونحطه في مكانها */
  function aiHornAt() {
    const G = CT.game, Tr = CT.traffic;
    if (!G || !G.car || !Tr || !Tr.list) { hornBlast(0, 8, .22, 430, false); return; }
    const c = G.car, fx = Math.sin(c.h), fz = -Math.cos(c.h), rx = Math.cos(c.h), rz = Math.sin(c.h);
    let best = null, bd = 1e9;
    for (let i = 0; i < Tr.list.length; i++) {
      const v = Tr.list[i]; if (!v || !v.on) continue;
      const dx = v.x - c.x, dz = v.z - c.z, d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; best = { d, pan: clamp((dx * rx + dz * rz) / (d || 1), -1, 1) * .85 }; }
    }
    if (!best) { hornBlast(0, 8, .22, 430, false); return; }
    hornBlast(best.pan, best.d, rnd(.16, .3), rnd(380, 560), false);
  }

  // =====================================================================
  //  env: بيوصله الجو والوقت من weather.js — بيظبط طبقة المدينة
  // =====================================================================
  A.env = function (o) {
    if (!A.ctx || !amb) return;
    safe(() => {
      const e = amb.env;
      for (const k in e) if (o && typeof o[k] === 'number' && isFinite(o[k])) e[k] = o[k];
      const t = A.ctx.currentTime;
      const cars = clamp(e.cars / 14, 0, 1), peds = clamp(e.peds / 10, 0, 1);
      const night = clamp(e.night, 0, 1);
      // المرور: أعلى نهاراً، وأهدى بالليل، وبيزيد في المطر (كلاكسات) وفي العاصفة (رياح)
      const hum = (.28 + .5 * cars) * (1 - .28 * night);
      amb.h1g.gain.setTargetAtTime(.02 + .055 * hum, t, .6);
      amb.h2g.gain.setTargetAtTime(.008 + .03 * hum, t, .6);
      amb.h1f.frequency.setTargetAtTime(160 + 60 * cars, t, 1.2);
      amb.chg.gain.setTargetAtTime(.004 + .022 * peds * (1 - .6 * night), t, .5);
      amb.wg.gain.setTargetAtTime(.004 + .03 * clamp(e.water, 0, 1), t, .8);
      amb.wng.gain.setTargetAtTime(clamp(e.wind, 0, 1) * .16, t, .5);
      amb.wnf.frequency.setTargetAtTime(420 + 700 * clamp(e.wind, 0, 1), t, .5);
      amb.rng.gain.setTargetAtTime(clamp(e.rain, 0, 1) * .075, t, .5);
      amb.rnf.frequency.setTargetAtTime(1200 + 1800 * clamp(e.rain, 0, 1), t, .5);
      // كلاكسات بعيدة عشوائية
      if (t > amb.nextHorn) {
        amb.nextHorn = t + rnd(2.5, 8) * (night > .6 ? 1.7 : 1);
        hornBlast(rnd(-.95, .95), rnd(45, 90), rnd(.14, .34), rnd(340, 560), true);
      }
    });
  };

  // =====================================================================
  //  الأذان: لحن على مقام حجاز، بصوت مبحوح بعيد + رِفرب، مش بيرن غير وقت الصلاة
  // =====================================================================
  const HIJAZ = [0, 1, 4, 5, 7, 8, 11, 12];       // حجاز على درجة القرار
  A.adhan = function (kind) {
    if (!A.ctx) return;
    safe(() => {
      const ctx = A.ctx, t0 = ctx.currentTime + .1;
      const root = 293.66;                            // D4
      const dest = gain(1); dest.connect(A.bus.sfx);
      const lp = filt('lowpass', 2600, .7); lp.connect(dest);
      // رِفرب بسيط: دايرة تأخير مع رد
      const dly = ctx.createDelay(1.2); dly.delayTime.value = .31;
      const fb = gain(.42); dly.connect(fb); fb.connect(dly);
      const wet = gain(.35); dly.connect(wet); wet.connect(lp);
      lp.connect(dly);
      const f1 = filt('bandpass', 720, 5.5), f2 = filt('bandpass', 1180, 7), f3 = filt('bandpass', 2600, 8);
      const voiceG = gain(1);
      f1.connect(voiceG); f2.connect(voiceG); f3.connect(voiceG);
      const body = gain(.55); voiceG.connect(body); body.connect(lp);
      const src = ctx.createOscillator(); src.type = 'sawtooth';
      const vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = 4.7;
      const vibG = gain(4.5); vib.connect(vibG); vibG.connect(src.frequency);
      src.connect(f1); src.connect(f2); src.connect(f3);
      src.start(t0); vib.start(t0);
      // جملة لحنية قصيرة (~١٦ ثانية) بأطوال مختلفة
      const seq = [3, 4, 3, 2, 1, 0, 1, 2, 4, 3, 2, 1, 0, 0];
      const dur = [1.1, .8, 1.2, .9, 1.4, .7, .8, 1.0, 1.3, .9, .8, 1.1, 1.6, 1.4];
      let t = t0;
      for (let i = 0; i < seq.length; i++) {
        const f = root * Math.pow(2, HIJAZ[seq[i]] / 12) * (i === seq.length - 1 ? .5 : 1);
        src.frequency.setValueAtTime(f, t);
        src.frequency.linearRampToValueAtTime(f * (1 + .004), t + dur[i] * .5);
        const a = i === 0 ? .35 : .08, r = .22;
        voiceG.gain.setValueAtTime(0, t);
        voiceG.gain.linearRampToValueAtTime(a, t + a);
        voiceG.gain.setTargetAtTime(0, t + dur[i] - r, .08);
        t += dur[i];
      }
      voiceG.gain.setValueAtTime(0, t);
      src.stop(t + .6); vib.stop(t + .6);
      A.lastAdhan = { kind: kind || '', at: Date.now(), len: t - t0 };
    });
  };

  // =====================================================================
  //  الراديو (زي ما هو تقريباً — نغمات مولَّدة على باص الراديو)
  // =====================================================================
  const note = (f, ty, du, v, t, lpf) => {
    const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.value = f;
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + du);
    let n = o; if (lpf) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lpf; o.connect(fl); n = fl; }
    n.connect(g); g.connect(rg); o.start(t); o.stop(t + du + .02);
  };
  const kick = t => { const c = A.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + .12); g.gain.setValueAtTime(.7, t); g.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g); g.connect(rg); o.start(t); o.stop(t + .2); };
  const hat = t => { const c = A.ctx, s = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter(); s.buffer = A.nb; f.type = 'highpass'; f.frequency.value = 6000; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + .04); s.connect(f); f.connect(g); g.connect(rg); s.start(t, 0, .06); };

  A.radioTick = function () {
    if (!A.ctx || !rg || !A.radio) return;
    safe(() => {
      const s = ST[A.radio - 1]; if (!s) return;
      const sp = 60 / s.bpm / 4;
      // لو اللوب وقف (هنج، تاب مخفي، تحميل) ممنوع نعوّض كل الضربات الفايتة مرة واحدة:
      // قبل كده أول tick بعد أي توقف كان بيعمل مئات الموصلات في استدعاء واحد كلهم في الماضي.
      if (nextB < A.ctx.currentTime - 1) { nextB = A.ctx.currentTime + .05; }
      let guard = 0;
      while (nextB < A.ctx.currentTime + .2 && guard++ < 32) {
        const t = nextB, i = bar % 16, deg = (bar >> 4) % s.sc.length; nextB += sp; bar++;
        if (s.k[i] === 'x') kick(t); if (s.h[i] === 'x') hat(t);
        if (s.b[i] === 'x') note(s.root / 2 * Math.pow(2, s.sc[deg] / 12), s.w, .3, .35, t, 300);
        const c = s.l[i]; if (c !== '.') note(s.root * 2 * Math.pow(2, s.sc[+c % s.sc.length] / 12), s.lw, .28, .16, t, s.lw === 'sawtooth' ? 1800 : 0);
      }
    });
  };

  A.setStation = function (i) {
    const prev = A.radio; A.radio = i; bar = 0;
    if (A.ctx) {
      nextB = A.ctx.currentTime + .05;
      if (prev !== i) safe(() => {
        const c = A.ctx, t = c.currentTime, s2 = c.createBufferSource(), g2 = gain(0), f2 = filt('highpass', 1400, .7);
        s2.buffer = A.nb; g2.gain.setValueAtTime(.11, t); g2.gain.exponentialRampToValueAtTime(.001, t + .2);
        s2.connect(f2); f2.connect(g2); g2.connect(A.bus.radio); s2.start(t, 0, .22);
      });
    }
    if (CT.save && CT.save.settings) CT.save.settings.station = i;
  };
  A.next = function () { A.setStation((A.radio + 1) % (ST.length + 1)); return A.radio ? ST[A.radio - 1].n : 'الراديو مقفول'; };
  A.duck = function (on) { if (!rg || !A.ctx) return; safe(() => rg.gain.setTargetAtTime(on ? .24 : .4, A.ctx.currentTime, .12)); };

  // =====================================================================
  //  أدوات للاختبار: نقطة قياس على أي باص + لقطة حالة
  // =====================================================================
  A.tap = function (busName) {
    if (!A.ctx) return null;
    const src = busName === 'master' ? A.master : A.bus[busName];
    if (!src) return null;
    const an = A.ctx.createAnalyser();
    an.fftSize = 4096; an.smoothingTimeConstant = 0;
    src.connect(an);
    const mute = gain(0); an.connect(mute); mute.connect(A.ctx.destination);   // لازم يوصل للسماعة عشان يتحسب
    return an;
  };
  A.debug = () => ({
    version: A.version, ctx: A.ctx ? A.ctx.state : 'none', blocked: A.blocked || null,
    engine: A.bus.engine ? +A.bus.engine.gain.value.toFixed(3) : null,
    sfx: A.bus.sfx ? +A.bus.sfx.gain.value.toFixed(3) : null,
    radio: A.bus.radio ? +A.bus.radio.gain.value.toFixed(3) : null,
    master: A.master ? +A.master.gain.value.toFixed(3) : null,
    eng: A.engInfo(), station: A.radio, lastError: A.lastError || null
  });


  // =====================================================================
  //  وحدة الجو: بنحمّلها من هنا لو مش متحمّلة من loader.js
  //  (كده كفاية تحط js/audio.js و js/weather.js وبس — مفيش أي تعديل تاني)
  // =====================================================================
  (function ensureWeather() {
    try {
      if (CT.weather || window.__wxLoading) return;
      window.__wxLoading = 1;
      const s = document.createElement('script');
      s.src = 'js/weather.js?v=300';
      s.async = false;
      s.onload = () => { window.__wxLoading = 0; };
      s.onerror = () => { window.__wxLoading = 0; };
      (document.head || document.documentElement).appendChild(s);
    } catch (e) {}
  })();

  // لو حصل خطأ مرة، بنطفي الصوت بهدوء بدل ما نرمي كل فريم
  A.failSafe = function () {
    if (!A.lastError) return;
    safe(() => { if (E.out) E.out.gain.setTargetAtTime(0, A.ctx.currentTime, .1); });
    A.quiet = true;
  };
})(window.CT);
