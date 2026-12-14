/* b342: مدخل الراديو للملفات — تجهيز بس، مفيش أي ملف صوت في الـbuild.
   التراكات بتتقري من ملف إعداد ستاتيك واحد (`radio/tracks.json`) بيتحمّل وقت الفراغ،
   فإضافة الملفات بعدين مش محتاجة build جديد: تحط الـmp3 في `public/radio/` وتكتبه في الـJSON.
   مفيش أي `new Audio()` ولا fetch قبل أول تشغيل — عشان الراديو مايتنافسش مع أول فريم. */

const CONFIG_URL = 'radio/tracks.json';
const FADE_MS = 420;          // مدة الكروسفيد بين تراكين — ٠ = قطع فوري (ممنوع)
const DUCK = 0.5;             // نفس نسبة الراديو في audio.js

export function createRadio({ bus }) {
  let cfg = null;                 // { tracks: [...] } بعد التحميل
  let loading = null;             // وعد التحميل الواحد
  let loadErr = null;
  let nodes = null;               // { ctx, master, chainGain, slots: [{el, src, gain}] }
  let cur = -1, nextSlot = 0, enabled = false, muted = false;
  let loadT0 = 0, loadT1 = 0;

  function tracks() { return (cfg && Array.isArray(cfg.tracks)) ? cfg.tracks : []; }

  /* تحميل الإعداد. بيتنادى بعد أول فريم، ومرة واحدة بس. أي فشل = قائمة فاضية، مش استثناء. */
  function load() {
    if (loading) return loading;
    loadT0 = performance.now();
    loading = fetch(new URL(CONFIG_URL, document.baseURI).href, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('http ' + r.status))))
      .then((j) => {
        cfg = (j && Array.isArray(j.tracks)) ? j : { tracks: [] };
        cfg.tracks = cfg.tracks.filter((t) => t && typeof t.src === 'string' && t.src);
        return cfg;
      })
      .catch((e) => { loadErr = String(e && e.message || e); cfg = { tracks: [] }; return cfg; })
      .then((c) => { loadT1 = performance.now(); return c; });
    return loading;
  }

  function ensureNodes() {
    if (nodes) return nodes;
    const b = bus ? bus() : null;
    if (!b || !b.ctx || !b.master) return null;
    const chain = b.ctx.createGain();
    chain.gain.value = 0;                       // يبدأ مقفول، بيتفتح برامب
    chain.connect(b.master);
    nodes = { ctx: b.ctx, master: b.master, chainGain: chain, slots: [] };
    for (let i = 0; i < 2; i++) {
      const el = document.createElement('audio');
      el.preload = 'none';                      // مفيش تحميل غير لما نطلب
      el.crossOrigin = 'anonymous';
      el.loop = false;
      const src = b.ctx.createMediaElementSource(el);
      const g = b.ctx.createGain();
      g.gain.value = 0;
      src.connect(g); g.connect(chain);
      nodes.slots.push({ el, src, gain: g });
    }
    return nodes;
  }

  /* التبديل بكروسفيد: التراك الجديد بيبدأ والصوت بيتنقل له في ٤٢٠ms.
     مفيش `pause()` فوري على الشغال — ده اللي بيعمل النطة. */
  function play(i) {
    const list = tracks();
    if (!list.length) return null;
    const n = ensureNodes();
    if (!n) return null;                        // الصوت لسه ما بدأش — بنستنى أول لمسة
    const idx = ((i | 0) % list.length + list.length) % list.length;
    const slot = n.slots[nextSlot];
    const other = n.slots[1 - nextSlot];
    nextSlot = 1 - nextSlot;
    const t = list[idx];
    const now = n.ctx.currentTime;
    const fade = Math.max(0.02, FADE_MS / 1000);
    try {
      // المسار نسبي لمكان ملف الإعداد نفسه: `track1.mp3` = جانب tracks.json
      slot.el.src = new URL(t.src, new URL(CONFIG_URL, document.baseURI)).href;
      slot.el.currentTime = 0;
      const p = slot.el.play();
      if (p && p.catch) p.catch((e) => { loadErr = 'play: ' + (e && e.message || e); });
    } catch (e) { loadErr = 'src: ' + (e && e.message || e); }
    slot.gain.gain.cancelScheduledValues(now);
    slot.gain.gain.setValueAtTime(0.0001, now);
    slot.gain.gain.linearRampToValueAtTime(1, now + fade);
    try {
      other.gain.gain.cancelScheduledValues(now);
      other.gain.gain.setValueAtTime(other.gain.gain.value, now);
      other.gain.gain.linearRampToValueAtTime(0.0001, now + fade);
      setTimeout(() => { try { other.el.pause(); other.el.removeAttribute('src'); other.el.load(); } catch (e) {} }, FADE_MS + 60);
    } catch (e) {}
    cur = idx;
    return t;
  }

  function next() {
    const list = tracks();
    if (!list.length) return '';
    const t = play(cur < 0 ? 0 : cur + 1);
    return t ? (t.title || '') : '';
  }

  function setEnabled(on) {
    enabled = !!on;
    if (enabled && cur < 0 && tracks().length) play(0);
    if (nodes) {
      const now = nodes.ctx.currentTime;
      const want = (enabled && !muted) ? DUCK : 0;
      nodes.chainGain.gain.cancelScheduledValues(now);
      nodes.chainGain.gain.setValueAtTime(nodes.chainGain.gain.value, now);
      nodes.chainGain.gain.linearRampToValueAtTime(want, now + 0.18);
    }
    if (!enabled && nodes) { for (const s of nodes.slots) { try { s.el.pause(); } catch (e) {} } }
    return enabled;
  }

  function setMuted(m) {
    muted = !!m;
    if (nodes) {
      const now = nodes.ctx.currentTime;
      nodes.chainGain.gain.cancelScheduledValues(now);
      nodes.chainGain.gain.linearRampToValueAtTime((enabled && !muted) ? DUCK : 0, now + 0.12);
    }
    return muted;
  }

  /* QA: قفزة لآخر التراك لاختبار إنه بيوصل لآخره فعلاً */
  function seek(sec) {
    if (!nodes) return null;
    const live = nodes.slots.filter((x) => x.el.currentSrc && !x.el.paused);
    const s = live[0] || nodes.slots.find((x) => x.el.currentSrc);
    if (!s) return null;
    try { s.el.currentTime = Math.max(0, Math.min(sec, (s.el.duration || sec))); return +s.el.currentTime.toFixed(2); } catch (e) { return null; }
  }

  function state() {
    const list = tracks();
    return {
      ready: !!cfg, loading: !!loading && !cfg, error: loadErr,
      count: list.length, index: cur,
      title: cur >= 0 && list[cur] ? (list[cur].title || '') : '',
      on: enabled, muted,
      loadMs: loadT0 ? Math.round(loadT1 - loadT0) : null,
      loadStartedAt: loadT0 ? Math.round(loadT0) : null,
      loadEndedAt: loadT1 ? Math.round(loadT1) : null,
      fadeMs: FADE_MS,
      els: nodes ? nodes.slots.map((x) => ({ paused: x.el.paused, ct: +x.el.currentTime.toFixed(2), dur: +(x.el.duration || 0).toFixed(2), rs: x.el.readyState, gain: +x.gain.gain.value.toFixed(3), src: (x.el.currentSrc || '').split('/').pop() })) : [],
      chain: nodes ? +nodes.chainGain.gain.value.toFixed(3) : null
    };
  }

  return { load, play, next, setEnabled, setMuted, seek, state, list: tracks };
}
