// الصوت: موتور إجرائي بغيارات + كاوتش + هوا + بوري + راديو 3 محطات (من 3.1.0: audio.js)
const KEY = 'cairo-taxi4.audio.v1';

const STATIONS = [
  { name: 'راديو كورنيش القاهرة 88.5', bpm: 92, root: 220, scale: [0, 3, 7, 10, 12] },
  { name: 'نجوم إف إم 100.6', bpm: 104, root: 261.6, scale: [0, 2, 4, 7, 9, 11, 12] },
  { name: 'مهرجان الأسفلت', bpm: 128, root: 196, scale: [0, 1, 4, 5, 7, 8, 10] },
  { name: 'راديو الليل الهادي', bpm: 68, root: 174.6, scale: [0, 2, 3, 7, 10] }
];

export function createAudio() {
  const st = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } })();
  const S = { master: st.master ?? 0.8, engine: st.engine ?? 0.7, radio: st.radio ?? 0.5, mute: !!st.mute, station: st.station | 0, radioOn: st.radioOn !== false, ducked: false };
  let ctx = null, master = null, engGain = null, radioGain = null, started = false;
  let oscA = null, oscB = null, windGain = null, squealGain = null, radioTimer = null, step = 0;
  let spinOn = false;
  let limiter = null, analyser = null, windSrc = null, squealSrc = null, lastErr = null;
  const noiseBuffers = [];
  // ميزانية أصوات: مفيش أكتر من VOICE_LIMIT صوت قصير شغال في نفس الوقت
  const VOICE_LIMIT = 12;
  let voices = 0;
  function takeVoice(ms) {
    if (voices >= VOICE_LIMIT) return false;
    voices++;
    setTimeout(() => { voices = Math.max(0, voices - 1); }, ms || 600);
    return true;
  }

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const noiseBuf = () => {
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    if (noiseBuffers.length < 8) noiseBuffers.push(b);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };

  function start() {
    if (started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = S.mute ? 0 : S.master;
    // خرج نهائي فيه limiter: مجموع الموتور والكاوتش والبوري والراديو مهما زاد
    // ما يقدرش يعدي ١.٠ ويعمل clipping (ده اللي كان بيخلي الصوت مشوّه على الموبايل)
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20;
    limiter.attack.value = 0.003; limiter.release.value = 0.25;
    analyser = ctx.createAnalyser(); analyser.fftSize = 1024;
    master.connect(limiter); limiter.connect(analyser); analyser.connect(ctx.destination);
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
    /* b1222 (شروط CrazyGames): آيفون بيوقف الـAudioContext لما التطبيق يتقفل أو مكالمة
       تيجى، ومش بيرجع لوحده. الدوكيومنت بيقول الحل: resume جوه لمسة/دوسة حقيقية. */
    try {
      const wake = () => { try { if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {}); } catch (e) {} };
      document.addEventListener('touchend', wake, { passive: true });
      document.addEventListener('click', wake, { passive: true });
      document.addEventListener('pointerup', wake, { passive: true });
      document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    } catch (e) {}
    radioGain = ctx.createGain(); radioGain.gain.value = S.radio * 0.5; radioGain.connect(master);

    // ---- الموتور ----
    engGain = ctx.createGain(); engGain.gain.value = 0; engGain.connect(master);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 3; lp.connect(engGain);
    oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 60;
    oscB = ctx.createOscillator(); oscB.type = 'square'; oscB.frequency.value = 30;
    const gb = ctx.createGain(); gb.gain.value = 0.45; oscB.connect(gb); gb.connect(lp);
    oscA.connect(lp); oscA.start(); oscB.start();

    // ---- الهوا ----
    const wn = ctx.createBufferSource(); wn.buffer = noiseBuf(); wn.loop = true; windSrc = wn;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.7;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wn.connect(bp); bp.connect(windGain); windGain.connect(master); wn.start();

    // ---- صرير الكاوتش ----
    const sn = ctx.createBufferSource(); sn.buffer = noiseBuf(); sn.loop = true; squealSrc = sn;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    squealGain = ctx.createGain(); squealGain.gain.value = 0;
    sn.connect(hp); hp.connect(squealGain); squealGain.connect(master); sn.start();

    started = true;
    if (S.radioOn) startRadio();
    ambient(true);
  }

  // ---- الراديو: نمط إيقاعي بسيط على مقياس المحطة ----
  function startRadio() {
    if (radioTimer) clearInterval(radioTimer);
    const s = STATIONS[S.station % STATIONS.length];
    const beat = 60000 / s.bpm / 2;
    step = 0;
    radioTimer = setInterval(() => {
      if (!ctx || S.mute || !S.radioOn || S.radio <= 0) return;
      if (!takeVoice(400)) return;
      const i = step++ % 16;
      const sc = s.scale;
      if (i % 4 === 0) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = s.root / 2 * Math.pow(2, sc[0] / 12);
        g.gain.setValueAtTime(0.5, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + beat / 700);
        o.connect(g); g.connect(radioGain); o.start(); o.stop(ctx.currentTime + beat / 600);
      }
      if (i % 2 === 1) {
        const n = sc[(i * 3) % sc.length];
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'triangle'; o.frequency.value = s.root * Math.pow(2, n / 12);
        g.gain.setValueAtTime(0.22, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + beat / 500);
        o.connect(g); g.connect(radioGain); o.start(); o.stop(ctx.currentTime + beat / 400);
      }
    }, beat);
  }

  let lastHorn = 0;
  function horn() {
    if (!ctx) return;
    if (!takeVoice(400)) return;
    const now = ctx.currentTime;
    if (now - lastHorn < 0.45) return;
    lastHorn = now;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = 392;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.32);
    o.connect(g); g.connect(master); o.start(); o.stop(ctx.currentTime + 0.34);
  }

  function update(taxi, inp) {
    if (!started || !ctx) return;
    const sp = Math.abs(taxi.speed || 0);
    const f = Math.min(1, sp / 30);
    const gear = Math.min(5, Math.floor(f * 5));
    const rpm = 0.25 + (f * 5 - gear) * 0.75;
    const boost = taxi && taxi.boost > 1 ? 1.18 : 1;
    const freq = (48 + gear * 14 + rpm * 46) * boost;
    if (oscA) oscA.frequency.setTargetAtTime(freq, ctx.currentTime, 0.08);
    if (oscB) oscB.frequency.setTargetAtTime(freq * 0.5, ctx.currentTime, 0.08);
    const thr = inp && inp.throttle ? inp.throttle : 0;
    if (engGain) engGain.gain.setTargetAtTime((0.035 + thr * 0.09 + f * 0.05) * S.engine, ctx.currentTime, 0.1);
    if (windGain) windGain.gain.setTargetAtTime((Math.min(0.09, f * f * 0.1) + (inp && inp.slip ? 0.02 : 0)) * S.engine, ctx.currentTime, 0.15);   // b709: صوت هوا في السليبستريم
    const squeal = (inp && inp.handbrake ? 0.06 : 0) + (f > 0.55 && inp && inp.brake ? 0.05 : 0) + (spinOn ? 0.10 : 0);
    if (squealGain) squealGain.gain.setTargetAtTime(squeal, ctx.currentTime, 0.06);
  }

  // ---------- دفعة التربو: هواء بيزحف لفوق + زنة صغيرة ----------
  let lastBoost = 0;
  function boost() {
    if (!ctx || S.mute) return;
    const now = ctx.currentTime;
    if (now - lastBoost < 1.2) return;
    if (!takeVoice(800)) return;
    lastBoost = now;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(420, now);
    bp.frequency.exponentialRampToValueAtTime(2600, now + 0.5);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.18, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.62);
    n.connect(bp); bp.connect(g); g.connect(master); n.start(now); n.stop(now + 0.7);
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(90, now);
    o.frequency.exponentialRampToValueAtTime(190, now + 0.45);
    og.gain.setValueAtTime(0.0001, now);
    og.gain.exponentialRampToValueAtTime(0.07, now + 0.05);
    og.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
    o.connect(og); og.connect(master); o.start(now); o.stop(now + 0.55);
  }

  // ---------- خبط/تصادم: نغمة معدن + زجاج + ضربة، بمستوى حسب القوة ----------
  let lastCrash = 0;
  function crash(power) {
    if (!ctx || S.mute) return;
    const now = ctx.currentTime;
    if (now - lastCrash < 0.12) return;      // مفيش صوتين في نفس اللحظة
    if (!takeVoice(600)) return;
    lastCrash = now;
    const p = Math.max(0.15, Math.min(1, power || 0.5));
    // ضربة الجسم
    const thump = ctx.createOscillator(), tg = ctx.createGain();
    thump.type = 'sine'; thump.frequency.setValueAtTime(120 * (0.7 + p * 0.6), now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.22);
    tg.gain.setValueAtTime(0.0001, now);
    tg.gain.exponentialRampToValueAtTime(0.35 * p, now + 0.012);
    tg.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    thump.connect(tg); tg.connect(master); thump.start(now); thump.stop(now + 0.3);
    // معدن
    const n = ctx.createBufferSource(); n.buffer = noiseBuf();
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800 + p * 1500; bp.Q.value = 2.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.exponentialRampToValueAtTime(0.22 * p, now + 0.008);
    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.18 + p * 0.2);
    n.connect(bp); bp.connect(ng); ng.connect(master); n.start(now); n.stop(now + 0.4);
    // زجاج للخبطات الجامدة
    if (p > 0.5) {
      for (let i = 0; i < 4; i++) {
        const g2 = ctx.createGain(), o2 = ctx.createOscillator();
        o2.type = 'triangle';
        o2.frequency.value = 2600 + Math.random() * 2600;
        const t0 = now + 0.02 + i * 0.03;
        g2.gain.setValueAtTime(0.0001, t0);
        g2.gain.exponentialRampToValueAtTime(0.06 * p, t0 + 0.005);
        g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
        o2.connect(g2); g2.connect(master); o2.start(t0); o2.stop(t0 + 0.14);
      }
    }
  }

  // ---------- همهمة بني آدمين (مولّدة، مش تسجيل) ----------
  function blip(base, dur, vol) {
    const now = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = base * 3.2; f1.Q.value = 6;
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base, now);
    o.frequency.linearRampToValueAtTime(base * (1 + (Math.random() - 0.5) * 0.25), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(vol, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(f1); f1.connect(g); g.connect(master);
    o.start(now); o.stop(now + dur + 0.05);
  }
  /* b381: نغمات التحدي — البوابة، تحذير آخر ١٠ ثواني، ونتيجة. كلها من نفس الـmaster
     فالكتم والفوماير شغالين عليها. */
  function chime(kind) {
    if (!started || !ctx || S.mute) return;
    try {
      const now = ctx.currentTime;
      const seq = kind === 'gate' ? [[880, 0.10], [1320, 0.10]]
        : kind === 'warn' ? [[520, 0.12], [520, 0.12]]
        : kind === 'win' ? [[660, 0.11], [880, 0.11], [1320, 0.16]]
        : [[440, 0.14], [294, 0.2]];
      let at = now;
      for (const [f, d] of seq) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f, at);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(kind === 'warn' ? 0.22 : 0.3, at + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, at + d);
        o.connect(g); g.connect(master);
        o.start(at); o.stop(at + d + 0.03);
        at += d * 0.85;
      }
    } catch (e) {}
  }
  function babble(kind) {
    if (!ctx || S.mute) return;
    if (!takeVoice(600)) return;
    if (kind === 'shout') { blip(180 + Math.random() * 60, 0.42, 0.1); setTimeout(() => blip(220, 0.3, 0.07), 160); }
    else if (kind === 'talk') { blip(150 + Math.random() * 70, 0.22, 0.06); }
    else { blip(120 + Math.random() * 60, 0.18, 0.035); }
  }
  let ambTimer = null;
  function ambient(on) {
    if (ambTimer) { clearInterval(ambTimer); ambTimer = null; }
    if (!on || !ctx) return;
    ambTimer = setInterval(() => {
      if (!ctx || S.mute) return;
      if (Math.random() < 0.5) babble('idle');
    }, 1600);
  }

  // ---------- كلام الزبون: speechSynthesis عربي، ولو مش متاح همهمة ----------
  let voice = null, speechOk = false;
  // في أجهزة كتير (منها المتصفح السحابي) مفيهاش ولا صوت عربي: الكود كان بينطق
  // النص العربي بصوت إنجليزي، وده أسوأ من الهمهمة. لازم نلاقي صوت ar فعلاً.
  const pick = () => {
    try {
      const vs = window.speechSynthesis.getVoices() || [];
      voice = vs.find((v) => /^ar/i.test(v.lang) || /^ar[-_]/i.test(v.lang)) || null;
    } catch (e) { voice = null; }
    return voice;
  };
  try {
    speechOk = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
    pick();
    if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = pick;
  } catch (e) { speechOk = false; }
  function say(text) {
    if (!text) return false;
    duck(true);
    // الأصوات بتحمّل متأخر على بعض المتصفحات: بنحاول تاني قبل ما نستسلم
    if (speechOk && !voice) pick();
    if (speechOk && voice) {
      try {
        const u = new SpeechSynthesisUtterance(String(text));
        if (voice) u.voice = voice;
        u.lang = voice ? voice.lang : 'ar-EG';
        u.rate = 0.98; u.pitch = 1.02; u.volume = Math.min(1, S.master);
        u.onend = () => duck(false);
        u.onerror = () => { duck(false); babble('talk'); };
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(u);
        setTimeout(() => duck(false), 6000);
        return true;
      } catch (e) {}
    }
    babble('talk');
    setTimeout(() => duck(false), 900);
    return false;
  }
  function duck(on) {
    if (!radioGain) return;
    S.ducked = !!on;
    radioGain.gain.setTargetAtTime(S.radio * 0.5 * (on ? 0.22 : 1), ctx.currentTime, 0.12);
  }
  function setRadioOn(on) {
    S.radioOn = !!on; save();
    if (radioGain) radioGain.gain.setTargetAtTime(S.radioOn ? S.radio * 0.5 : 0, ctx.currentTime, 0.1);
    return S.radioOn;
  }
  function toggleRadio() { return setRadioOn(!S.radioOn); }

  function setMute(m) {
    S.mute = !!m; save();
    if (master) master.gain.setTargetAtTime(S.mute ? 0 : S.master, ctx.currentTime, 0.05);
  }
  function setVolume(kind, v) {
    S[kind] = Math.max(0, Math.min(1, v)); save();
    if (kind === 'master' && master && !S.mute) master.gain.setTargetAtTime(S.master, ctx.currentTime, 0.05);
    if (kind === 'radio' && radioGain) radioGain.gain.setTargetAtTime(S.radio * 0.5, ctx.currentTime, 0.05);
  }
  function nextStation() {
    S.station = (S.station + 1) % STATIONS.length; save();
    startRadio();
    return STATIONS[S.station].name;
  }

  // فحص الصوت: كل حاجة QA محتاجها للحكم على التشويه بقياس مش بالسمع
  function probe() {
    let peak = 0;
    if (analyser) {
      const a = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(a);
      for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > peak) peak = v; }
    }
    return {
      started,
      contextState: ctx ? ctx.state : 'none',
      sampleRate: ctx ? ctx.sampleRate : 0,
      currentTime: ctx ? +ctx.currentTime.toFixed(3) : null,
      running: !!ctx && ctx.state === 'running',
      masterGain: master ? +master.gain.value.toFixed(3) : null,
      categories: {
        engine: engGain ? +engGain.gain.value.toFixed(3) : null,
        wind: windGain ? +windGain.gain.value.toFixed(3) : null,
        squeal: squealGain ? +squealGain.gain.value.toFixed(3) : null,
        radio: radioGain ? +radioGain.gain.value.toFixed(3) : null
      },
      voices: { active: voices, limit: VOICE_LIMIT },
      loops: { engineOsc: oscA ? 1 : 0, engineSub: oscB ? 1 : 0, wind: windSrc ? 1 : 0, squeal: squealSrc ? 1 : 0, radioTimer: radioTimer ? 1 : 0 },
      limiter: limiter ? { thresholdDb: limiter.threshold.value, ratio: limiter.ratio.value } : null,
      buffers: noiseBuffers.map((b) => ({ sampleRate: b.sampleRate, seconds: +b.duration.toFixed(2) })),
      peak: +peak.toFixed(3),
      lastError: lastErr
    };
  }

  return {
    probe,
    start, update, horn, setMute, setVolume, nextStation, crash, boost, babble, say, duck, setRadioOn, toggleRadio, ambient,
    // عجل بيلف مكانه (العربية مسدودة على حافة): بيستخدم نفس صرير الكاوتش
    setSpin: (on) => { spinOn = !!on; },
    speechAvailable: () => speechOk,
    chime,   // b381: نغمات التحدي (gate / warn / win / lose)
    /* b379: النظام بيوقف الـAudioContext بعد خروج من التطبيق/مكالمة، ومفيش حاجة كانت
       بترجّعه — اللعبة تفضل صامتة لحد reload. */
    resume: () => { try { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); } catch (e) {} },
    /* b342: باص الصوت لراديو الملفات — نفس الـctx ونفس الـmaster، فالكتم والفوماير شغالين عليه. */
    bus: () => ({ ctx, master }),
    state: () => ({ ...S, started, stationName: STATIONS[S.station % STATIONS.length].name })
  };
}
