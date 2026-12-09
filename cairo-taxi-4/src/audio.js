// الصوت: موتور إجرائي بغيارات + كاوتش + هوا + بوري + راديو 3 محطات (من 3.1.0: audio.js)
const KEY = 'cairo-taxi4.audio.v1';

const STATIONS = [
  { name: 'راديو كورنيش القاهرة ٨٨٫٥', bpm: 92, root: 220, scale: [0, 3, 7, 10, 12] },
  { name: 'نجوم إف إم ١٠٠٫٦', bpm: 104, root: 261.6, scale: [0, 2, 4, 7, 9, 11, 12] },
  { name: 'مهرجان الأسفلت', bpm: 128, root: 196, scale: [0, 1, 4, 5, 7, 8, 10] }
];

export function createAudio() {
  const st = (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } })();
  const S = { master: st.master ?? 0.8, engine: st.engine ?? 0.7, radio: st.radio ?? 0.5, mute: !!st.mute, station: st.station | 0 };
  let ctx = null, master = null, engGain = null, radioGain = null, started = false;
  let oscA = null, oscB = null, windGain = null, squealGain = null, radioTimer = null, step = 0;

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  const noiseBuf = () => {
    const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  };

  function start() {
    if (started) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = S.mute ? 0 : S.master; master.connect(ctx.destination);
    radioGain = ctx.createGain(); radioGain.gain.value = S.radio * 0.5; radioGain.connect(master);

    // ---- الموتور ----
    engGain = ctx.createGain(); engGain.gain.value = 0; engGain.connect(master);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 3; lp.connect(engGain);
    oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 60;
    oscB = ctx.createOscillator(); oscB.type = 'square'; oscB.frequency.value = 30;
    const gb = ctx.createGain(); gb.gain.value = 0.45; oscB.connect(gb); gb.connect(lp);
    oscA.connect(lp); oscA.start(); oscB.start();

    // ---- الهوا ----
    const wn = ctx.createBufferSource(); wn.buffer = noiseBuf(); wn.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.7;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    wn.connect(bp); bp.connect(windGain); windGain.connect(master); wn.start();

    // ---- صرير الكاوتش ----
    const sn = ctx.createBufferSource(); sn.buffer = noiseBuf(); sn.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    squealGain = ctx.createGain(); squealGain.gain.value = 0;
    sn.connect(hp); hp.connect(squealGain); squealGain.connect(master); sn.start();

    started = true;
    startRadio();
  }

  // ---- الراديو: نمط إيقاعي بسيط على مقياس المحطة ----
  function startRadio() {
    if (radioTimer) clearInterval(radioTimer);
    const s = STATIONS[S.station % STATIONS.length];
    const beat = 60000 / s.bpm / 2;
    step = 0;
    radioTimer = setInterval(() => {
      if (!ctx || S.mute || S.radio <= 0) return;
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

  function horn() {
    if (!ctx) return;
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
    const freq = 48 + gear * 14 + rpm * 46;
    if (oscA) oscA.frequency.setTargetAtTime(freq, ctx.currentTime, 0.08);
    if (oscB) oscB.frequency.setTargetAtTime(freq * 0.5, ctx.currentTime, 0.08);
    const thr = inp && inp.throttle ? inp.throttle : 0;
    if (engGain) engGain.gain.setTargetAtTime((0.035 + thr * 0.09 + f * 0.05) * S.engine, ctx.currentTime, 0.1);
    if (windGain) windGain.gain.setTargetAtTime(Math.min(0.09, f * f * 0.1) * S.engine, ctx.currentTime, 0.15);
    const squeal = (inp && inp.handbrake ? 0.06 : 0) + (f > 0.55 && inp && inp.brake ? 0.05 : 0);
    if (squealGain) squealGain.gain.setTargetAtTime(squeal, ctx.currentTime, 0.06);
  }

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

  return {
    start, update, horn, setMute, setVolume, nextStation,
    state: () => ({ ...S, started, stationName: STATIONS[S.station % STATIONS.length].name })
  };
}
