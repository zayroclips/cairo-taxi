/* الجو والوقت: دورة نهار وليل حقيقية على الساعة + حالات جو (صافي/غبار/مطر/عاصفة)
   بتنتقل بنعومة وبتأثر على التماسك (grip) والمدى البصري (visibility).
   كل حاجة بتتحسب من الساعة — مش صور ثابتة. */
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (k) => k * k * (3 - 2 * k);
const C = (h) => Color3.FromHexString(h);
const mix = (a, b, k) => {
  const ca = C(a), cb = C(b);
  return new Color3(ca.r + (cb.r - ca.r) * k, ca.g + (cb.g - ca.g) * k, ca.b + (cb.b - ca.b) * k).toHexString();
};

// حالات الجو: القيم المستهدفة
const WX = {
  clear: { rain: 0, dust: 0, storm: 0, cloud: 0.12, wind: 0.1 },
  haze: { rain: 0, dust: 0.55, storm: 0, cloud: 0.38, wind: 0.22 },
  rain: { rain: 0.9, dust: 0.06, storm: 0, cloud: 0.88, wind: 0.45 },
  storm: { rain: 0, dust: 1, storm: 0.95, cloud: 0.95, wind: 1 }
};
const DUR = { clear: [150, 330], haze: [90, 210], rain: [110, 260], storm: [40, 95] };
const NEXT = {
  clear: [['clear', 0.52], ['haze', 0.24], ['rain', 0.18], ['storm', 0.06]],
  haze: [['clear', 0.42], ['haze', 0.3], ['rain', 0.22], ['storm', 0.06]],
  rain: [['rain', 0.45], ['clear', 0.35], ['haze', 0.16], ['storm', 0.04]],
  storm: [['clear', 0.5], ['haze', 0.4], ['storm', 0.1]]
};
const DUST_C = '#c9a063', RAIN_C = '#7d8794';

export function makeWeather(opts) {
  const apply = opts.apply, onState = opts.onState || (() => {});
  const HOURS = [7.5, 13, 17.6, 19.3, 22.5];   // مشرق، ظهر، مغرب، غروب، ليل
  const ORDER = ['morning', 'noon', 'sunset', 'dusk', 'night'];
  const TOD = opts.tod;

  const W = {
    mode: 'live',        // live = الساعة ماشية | preset = وقت متجمّد من الـHUD
    hour: HOURS[1],
    speed: 1,            // مضاعف سرعة الساعة
    daySeconds: 1440,    // ٢٤ ساعة لعبة = ٢٤ دقيقة حقيقية
    kind: 'clear',
    f: { rain: 0, dust: 0, storm: 0, cloud: 0.12, wind: 0.1, wet: 0 },
    grip: 1, visibility: 1,
    t: 0
  };
  let wxLeft = 190, acc = 0, lastSkyHour = -99, rain = null;

  // حبيبات المطر/الغبار: نظام واحد بيتبع الكاميرا، الكثافة واللون من حالة الجو
  function ensureRain() {
    if (rain || !opts.scene) return;
    const scene = opts.scene;
    const tex = new DynamicTexture('wxDrop', 16, 64, scene, false);
    const cx = tex.getContext();
    cx.clearRect(0, 0, 16, 64);
    const gr = cx.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.45, 'rgba(226,236,248,0.9)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    cx.fillStyle = gr; cx.fillRect(6, 0, 4, 64);
    tex.update();
    const ps = new ParticleSystem('wxRain', opts.count || 500, scene);
    ps.particleTexture = tex;
    ps.emitter = new Vector3(0, 0, 0);
    ps.minEmitBox = new Vector3(-20, -1, -20);
    ps.maxEmitBox = new Vector3(20, 16, 20);
    ps.color1 = new Color4(0.82, 0.88, 0.97, 0.7);
    ps.color2 = new Color4(0.7, 0.78, 0.9, 0.4);
    ps.colorDead = new Color4(0, 0, 0, 0);
    ps.minSize = 0.09; ps.maxSize = 0.2;
    ps.minLifeTime = 0.5; ps.maxLifeTime = 0.95;
    ps.emitRate = 0;
    ps.gravity = new Vector3(0, -42, 0);
    ps.direction1 = new Vector3(-0.6, -13, -0.6);
    ps.direction2 = new Vector3(0.6, -13, 0.6);
    ps.minEmitPower = 0.8; ps.maxEmitPower = 1.5;
    ps.updateSpeed = 0.016;
    ps.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
    ps.start();
    rain = ps;
  }

  function updateParticles() {
    const f = W.f;
    if (!rain) { if (f.rain > 0.05 || f.storm > 0.08) ensureRain(); if (!rain) return; }
    const dustK = Math.min(1, f.storm);
    rain.emitRate = Math.round(1500 * (f.rain * 0.85 + f.storm * 0.55));
    rain.color1.set(0.82 + 0.04 * dustK, 0.88 - 0.18 * dustK, 0.97 - 0.5 * dustK, 0.7);
    rain.color2.set(0.74 + 0.1 * dustK, 0.8 - 0.12 * dustK, 0.92 - 0.46 * dustK, 0.5);
    rain.minSize = 0.09 + 0.06 * dustK; rain.maxSize = 0.2 + 0.12 * dustK;
    const c = opts.camera && opts.camera();
    if (c && c.position) rain.emitter.copyFrom(c.position);
    if (opts.road) {
      const rm = opts.road();
      if (rm) { rm.roughness = 0.92 - 0.55 * f.wet; rm.metallic = 0.18 * f.wet; }
    }
  }

  function sample(hour) {
    const h = ((hour % 24) + 24) % 24;
    const hs = HOURS.concat([HOURS[0] + 24]);
    const ts = TOD ? ORDER.map((k) => TOD[k]).concat([TOD[ORDER[0]]]) : null;
    if (!ts) return null;
    let i = 0;
    for (; i < hs.length - 1; i++) if (h >= hs[i] && h <= hs[i + 1]) break;
    if (i >= hs.length - 1) i = 0;
    const a = ts[i], b = ts[i + 1];
    const k = smooth(clamp((h - hs[i]) / (hs[i + 1] - hs[i]), 0, 1));
    const skyA = a.sky, skyB = b.sky;
    return {
      sun: mix(a.sun, b.sun, k), sunI: lerp(a.sunI, b.sunI, k),
      sky: {
        top: mix(skyA.top, skyB.top, k), mid: mix(skyA.mid, skyB.mid, k), bot: mix(skyA.bot, skyB.bot, k),
        sun: mix(skyA.sun, skyB.sun, k), sunU: lerp(skyA.sunU, skyB.sunU, k), sunV: lerp(skyA.sunV, skyB.sunV, k)
      },
      fog: mix(a.fog, b.fog, k), fogD: lerp(a.fogD, b.fogD, k), amb: lerp(a.amb, b.amb, k),
      exposure: lerp(a.exposure, b.exposure, k), glow: lerp(a.glow, b.glow, k),
      envI: lerp(a.envI || 0.9, b.envI || 0.9, k), sign: lerp(a.sign || 0.82, b.sign || 0.82, k),
      dir: [lerp(a.sunDir.x, b.sunDir.x, k), lerp(a.sunDir.y, b.sunDir.y, k), lerp(a.sunDir.z, b.sunDir.z, k)]
    };
  }

  function blendWeather(dt) {
    const tgt = WX[W.kind];
    const k = Math.min(1, dt * 0.09);          // انتقال ناعم على ~١١ ثانية
    for (const key of ['rain', 'dust', 'storm', 'cloud', 'wind']) W.f[key] = lerp(W.f[key], tgt[key], k);
    W.f.wet = lerp(W.f.wet, W.f.rain, Math.min(1, dt * 0.05));
    W.grip = clamp(1 - 0.42 * W.f.rain - 0.16 * W.f.dust - 0.30 * W.f.storm - 0.12 * W.f.wet, 0.35, 1);
    W.visibility = clamp(1 - 0.45 * W.f.rain - 0.55 * W.f.dust - 0.70 * W.f.storm, 0.08, 1);
    wxLeft -= dt * W.speed;
    if (wxLeft <= 0) {
      const tbl = NEXT[W.kind]; let r = Math.random(), pick = tbl[0][0];
      for (const [k2, p] of tbl) { if ((r -= p) <= 0) { pick = k2; break; } }
      W.kind = pick;
      wxLeft = lerp(DUR[pick][0], DUR[pick][1], Math.random());
      onState(W.state());
    }
  }

  function push(force) {
    const p = sample(W.hour);
    if (!p) return;
    const f = W.f;
    // الجو بيعدّل على النتيجة: ضباب أكتر، شمس أضعف، لون رملي/رمادي
    p.fogD = p.fogD * (1 + 2.2 * f.dust + 1.6 * f.rain + 3.4 * f.storm);
    p.fog = mix(p.fog, DUST_C, clamp(0.62 * f.dust + 0.22 * f.storm, 0, 0.85));
    p.fog = mix(p.fog, RAIN_C, clamp(0.5 * f.rain, 0, 0.6));
    p.sunI = p.sunI * (1 - 0.55 * f.cloud - 0.35 * f.dust - 0.45 * f.storm);
    p.amb = p.amb * (1 + 0.35 * f.cloud + 0.25 * f.dust);
    p.exposure = p.exposure * (1 + 0.10 * f.cloud + 0.08 * f.storm);
    p.glow = clamp(p.glow + 0.15 * f.dust + 0.2 * f.storm, 0, 1.4);
    p.skyMidHaze = clamp(0.55 * f.dust + 0.35 * f.storm, 0, 0.8);
    /* b997: توليد تكستشر السما كان بيحصل كل ~٣٫٥ ثانية. بقى كل ~٠٫٦ ساعة (≈١٥ ثانية
       عند طول اليوم الافتراضي) — الفرق في السما على المدى ده مش محسوس، والقفزة كانت. */
    const skyDue = force || Math.abs(W.hour - lastSkyHour) > 0.6;
    if (skyDue) lastSkyHour = W.hour;
    p.regenSky = skyDue;
    apply(p, W);
  }

  W.update = (dt) => {
    if (!(dt > 0)) return;
    W.t += dt;
    if (W.mode === 'live') W.hour = (W.hour + (dt * 24 / W.daySeconds) * W.speed) % 24;
    blendWeather(dt);
    updateParticles();
    acc += dt;
    /* b997 (الإدارة): كان بيبعت push كل ١٫١ ثانية، وpush بيعيد حساب الطقس وبيولّد تكستشر
       السما من جديد — والمولّد ده هو اللي كان بيعمل قفزة ١٦–١٨ مللي في المتوسط على جهاز
       المالك (EMA). الطقس بيتغيّر ببطء، فكل ٣ ثواني كفاية. */
    if (acc >= 3.0) { acc = 0; push(false); }
  };
  W.setHour = (h) => { W.hour = ((h % 24) + 24) % 24; W.mode = 'preset'; push(true); };
  W.setLive = (on) => { W.mode = on ? 'live' : 'preset'; if (on) push(true); };
  W.setWx = (k) => { if (WX[k]) { W.kind = k; wxLeft = lerp(DUR[k][0], DUR[k][1], Math.random()); push(true); } };
  W.state = () => ({ hour: W.hour, kind: W.kind, grip: W.grip, visibility: W.visibility, f: { ...W.f }, mode: W.mode });
  W.sample = sample;

  const sp = new URLSearchParams(location.search);
  const wh = parseFloat(sp.get('hour') || '');
  if (isFinite(wh)) { W.hour = ((wh % 24) + 24) % 24; W.mode = 'preset'; }
  const wk = sp.get('wx');
  if (wk && WX[wk]) { W.kind = wk; Object.assign(W.f, WX[wk]); }
  if (sp.get('clock') === '0') W.mode = 'preset';
  push(true);
  return W;
}
