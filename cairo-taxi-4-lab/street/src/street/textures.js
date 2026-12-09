// كل التكسيرات بتترسم بالكود على canvas — مفيش ملفات صور خارجية ولا أصول مسروقة.
// الأسلوب: أسفلت وبياض مصري قديم، بقع رطوبة، شقوق، دهان مقشر، ولافتات محلات مضيئة.

import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';

// ---------- أدوات ----------
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return function () {
    a += 0x6d2b79f5; let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length) % arr.length];

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  return { c, x };
}

let FONTS_READY = null;
export function ensureFonts(base = '../assets/fonts/') {
  if (FONTS_READY) return FONTS_READY;
  const load = async (family, file, weight) => {
    try {
      const f = new FontFace(family, `url(${base}${file}) format('woff2')`, { weight: String(weight) });
      await f.load(); document.fonts.add(f);
    } catch (e) { console.warn('font fail', family, e && e.message); }
  };
  FONTS_READY = Promise.all([
    load('CairoSign', 'Cairo-700.woff2', 700),
    load('CairoSign', 'Cairo-900.woff2', 900),
    load('KufiSign', 'NotoKufiArabic-700.woff2', 700),
  ]).then(() => document.fonts.ready).catch(() => {});
  return FONTS_READY;
}

function noiseFill(x, w, h, r, base, amp = 10, density = 0.35) {
  x.fillStyle = base; x.fillRect(0, 0, w, h);
  const img = x.getImageData(0, 0, w, h); const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (r() > density) continue;
    const n = (r() - 0.5) * amp * 2;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  x.putImageData(img, 0, 0);
}

function blob(x, cx, cy, rad, color, alpha) {
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
  g.addColorStop(0, color.replace('ALPHA', alpha));
  g.addColorStop(1, color.replace('ALPHA', 0));
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rad, 0, 7); x.fill();
}

function texFrom(scene, c, name, { u = 1, v = 1 } = {}) {
  const t = new DynamicTexture(name, { width: c.width, height: c.height }, scene, true);
  t.getContext().drawImage(c, 0, 0);
  t.update();   // invertY الافتراضي — من غيره النص بيطلع مقلوب فوق تحت
  t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE;
  t.uScale = u; t.vScale = v;
  t.anisotropicFilteringLevel = 8;
  return t;
}

// ---------- أسفلت ----------
export function asphaltTexture(scene, { size = 1024, seed = 7 } = {}) {
  const r = rng(seed); const { c, x } = canvas2d(size, size);
  noiseFill(x, size, size, r, '#33343a', 16, 0.55);
  // رقع إصلاح
  for (let i = 0; i < 26; i++) {
    const w = 40 + r() * 200, h = 30 + r() * 140;
    x.globalAlpha = 0.10 + r() * 0.18;
    x.fillStyle = pick(r, ['#24262b', '#3d3f46', '#2a2b30']);
    x.fillRect(r() * size, r() * size, w, h);
  }
  x.globalAlpha = 1;
  // خطوط قطران (seams)
  for (let i = 0; i < 10; i++) {
    x.strokeStyle = 'rgba(20,20,22,.55)'; x.lineWidth = 1.5 + r() * 3;
    x.beginPath(); let px = r() * size, py = 0; x.moveTo(px, py);
    while (py < size) { py += 30 + r() * 60; px += (r() - 0.5) * 40; x.lineTo(px, py); }
    x.stroke();
  }
  // شقوق
  for (let i = 0; i < 18; i++) {
    x.strokeStyle = 'rgba(15,15,17,.6)'; x.lineWidth = 0.8 + r() * 1.4;
    x.beginPath(); let px = r() * size, py = r() * size; x.moveTo(px, py);
    for (let k = 0; k < 8; k++) { px += (r() - 0.5) * 70; py += (r() - 0.5) * 70; x.lineTo(px, py); }
    x.stroke();
  }
  // بقع زيت
  for (let i = 0; i < 12; i++) blob(x, r() * size, r() * size, 18 + r() * 60, 'rgba(10,10,12,ALPHA)', 0.35);
  return texFrom(scene, c, 'asphalt', { u: 6, v: 6 });
}

// ---------- رصيف إنترلوك ----------
export function sidewalkTexture(scene, { size = 1024, seed = 21, tile = 0.25 } = {}) {
  const r = rng(seed); const { c, x } = canvas2d(size, size);
  x.fillStyle = '#8d8779'; x.fillRect(0, 0, size, size);
  const n = 16; const s = size / n;
  for (let iy = 0; iy < n; iy++) {
    for (let ix = 0; ix < n; ix++) {
      const off = (iy % 2) * s * 0.5;
      const g = 0.82 + r() * 0.3;
      const base = [176, 168, 152].map(v => Math.min(255, Math.round(v * g)));
      x.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
      x.fillRect(ix * s + off, iy * s, s - 2, s - 2);
      x.fillStyle = 'rgba(90,84,72,.25)';
      x.fillRect(ix * s + off, iy * s + s - 2, s, 2);
    }
  }
  // اتساخ وطين ورشح
  for (let i = 0; i < 40; i++) blob(x, r() * size, r() * size, 20 + r() * 90, 'rgba(80,70,55,ALPHA)', 0.10 + r() * 0.2);
  for (let i = 0; i < 90; i++) {
    x.fillStyle = `rgba(${60 + r() * 60 | 0},${50 + r() * 50 | 0},${40 + r() * 40 | 0},${0.05 + r() * 0.2})`;
    x.beginPath(); x.arc(r() * size, r() * size, 1 + r() * 6, 0, 7); x.fill();
  }
  // شقوق وتكسير
  for (let i = 0; i < 12; i++) {
    x.strokeStyle = 'rgba(70,64,54,.55)'; x.lineWidth = 1 + r() * 2;
    x.beginPath(); let px = r() * size, py = r() * size; x.moveTo(px, py);
    for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 60; py += (r() - 0.5) * 60; x.lineTo(px, py); }
    x.stroke();
  }
  return texFrom(scene, c, 'sidewalk', { u: 3, v: 3 });
}

// ---------- بياض/محارة مصرية ----------
export function plasterTexture(scene, { base = '#d8cbb0', seed = 3, size = 512, grime = 1 } = {}) {
  const r = rng(seed); const { c, x } = canvas2d(size, size);
  noiseFill(x, size, size, r, base, 9, 0.5);
  // رطوبة أسفل الحيطة
  const g = x.createLinearGradient(0, size * 0.55, 0, size);
  g.addColorStop(0, 'rgba(90,80,60,0)'); g.addColorStop(1, `rgba(70,62,46,${0.32 * grime})`);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  // خطوط رشح
  for (let i = 0; i < 12 * grime; i++) {
    const w = 2 + r() * 9, h = 40 + r() * 220, px = r() * size;
    const gg = x.createLinearGradient(px, 0, px, h);
    gg.addColorStop(0, 'rgba(70,64,48,.22)'); gg.addColorStop(1, 'rgba(70,64,48,0)');
    x.fillStyle = gg; x.fillRect(px, r() * size * 0.6, w, h);
  }
  // دهان مقشر وترقيع
  for (let i = 0; i < 16; i++) {
    x.globalAlpha = 0.10 + r() * 0.22;
    x.fillStyle = pick(r, ['#c9bda2', '#b9ad93', '#e2d8c2', '#a89b80']);
    const w = 20 + r() * 90, h = 14 + r() * 70;
    x.beginPath(); x.ellipse(r() * size, r() * size, w / 2, h / 2, r() * 3, 0, 7); x.fill();
  }
  x.globalAlpha = 1;
  // فواصل شروخ
  for (let i = 0; i < 6 * grime; i++) {
    x.strokeStyle = 'rgba(60,54,42,.45)'; x.lineWidth = 0.8 + r();
    x.beginPath(); let px = r() * size, py = 0; x.moveTo(px, py);
    while (py < size) { py += 20 + r() * 50; px += (r() - 0.5) * 26; x.lineTo(px, py); }
    x.stroke();
  }
  return texFrom(scene, c, 'plaster-' + seed);
}

// ---------- واجهة مبنية للـLOD (نوافذ مرسومة) ----------
export function facadeTexture(scene, { base = '#d6c9ae', floors = 5, cols = 4, seed = 11, size = 512, shopBand = true } = {}) {
  const r = rng(seed); const { c, x } = canvas2d(size, size);
  noiseFill(x, size, size, r, base, 8, 0.45);
  const top = size * 0.04, bandH = shopBand ? size * 0.16 : 0;
  const fh = (size - top - bandH) / floors;
  const cw = size / cols;
  for (let f = 0; f < floors; f++) {
    for (let i = 0; i < cols; i++) {
      const wx = i * cw + cw * 0.24, wy = top + f * fh + fh * 0.20;
      const ww = cw * 0.52, wh = fh * 0.52;
      // بروز النافذة وظلها
      x.fillStyle = 'rgba(60,52,40,.35)'; x.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);
      const lit = r() > 0.72;
      const gg = x.createLinearGradient(wx, wy, wx, wy + wh);
      gg.addColorStop(0, lit ? '#f3e2b6' : '#2a2f36'); gg.addColorStop(1, lit ? '#c9a86a' : '#161a1f');
      x.fillStyle = gg; x.fillRect(wx, wy, ww, wh);
      // شبك النافذة
      x.strokeStyle = 'rgba(30,28,24,.75)'; x.lineWidth = 1.4;
      for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(wx + ww * k / 4, wy); x.lineTo(wx + ww * k / 4, wy + wh); x.stroke(); }
      for (let k = 1; k < 3; k++) { x.beginPath(); x.moveTo(wx, wy + wh * k / 3); x.lineTo(wx + ww, wy + wh * k / 3); x.stroke(); }
      // بلكونة
      if (r() > 0.45) {
        x.fillStyle = 'rgba(40,36,30,.45)'; x.fillRect(wx - 8, wy + wh + 2, ww + 16, 5);
        x.strokeStyle = 'rgba(35,33,30,.6)'; x.lineWidth = 1;
        for (let k = 0; k <= 8; k++) { const bx = wx - 8 + (ww + 16) * k / 8; x.beginPath(); x.moveTo(bx, wy + wh + 2); x.lineTo(bx, wy + wh - 10); x.stroke(); }
      }
      // بقعة تكييف
      if (r() > 0.6) blob(x, wx + ww * 0.5, wy + wh + 12, 10, 'rgba(70,64,50,ALPHA)', 0.35);
    }
    // كرانيش بين الأدوار
    x.fillStyle = 'rgba(255,255,255,.06)'; x.fillRect(0, top + f * fh + fh - 2, size, 2);
  }
  if (shopBand) {
    x.fillStyle = 'rgba(35,32,28,.55)'; x.fillRect(0, size - bandH, size, bandH);
    for (let i = 0; i < cols; i++) {
      x.fillStyle = pick(r, ['#3b3a36', '#4a3b2c', '#2f3a3d']);
      x.fillRect(i * cw + 4, size - bandH + 6, cw - 8, bandH - 12);
    }
  }
  return texFrom(scene, c, 'facade-' + seed);
}

// ---------- لافتة محل ----------
export function signTexture(scene, { ar, en = '', tel = '', bg = '#1f2937', fg = '#ffffff', sub = '', w = 1024, h = 256, style = 'box' } = {}) {
  const { c, x } = canvas2d(w, h);
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, shade(bg, 1.18)); g.addColorStop(1, shade(bg, 0.82));
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  if (style === 'box') {
    x.strokeStyle = 'rgba(255,255,255,.22)'; x.lineWidth = 6; x.strokeRect(3, 3, w - 6, h - 6);
  }
  x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const telH = tel ? h * 0.20 : 0;
  const enH = en ? h * 0.24 : 0;
  const arSize = Math.min(h * (en ? 0.50 : 0.62), (w / Math.max(4, ar.length)) * 1.75);
  x.fillStyle = fg;
  x.font = `900 ${arSize}px CairoSign, "Noto Sans Arabic", sans-serif`;
  x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = arSize * 0.10;
  x.fillText(ar, w / 2, h * 0.42 - (telH + enH) * 0.12);
  x.shadowBlur = 0;
  if (en) {
    x.font = `600 ${Math.round(h * 0.17)}px "Arial", sans-serif`;
    x.fillStyle = fg; x.globalAlpha = 0.92;
    x.fillText(en, w / 2, h * 0.80 - telH * 0.35);
    x.globalAlpha = 1;
  }
  if (tel) {
    x.font = `700 ${Math.round(h * 0.13)}px CairoSign, sans-serif`;
    x.fillStyle = shade(fg, 1.0); x.globalAlpha = 0.85;
    x.fillText('ت: ' + tel, w / 2, h - h * 0.09);
    x.globalAlpha = 1;
  }
  if (sub) {
    x.font = `600 ${Math.round(h * 0.11)}px CairoSign, sans-serif`;
    x.globalAlpha = 0.8; x.fillText(sub, w / 2, h * 0.30); x.globalAlpha = 1;
  }
  // لمعة زجاج اللافتة
  const gl = x.createLinearGradient(0, 0, w, h);
  gl.addColorStop(0, 'rgba(255,255,255,.10)'); gl.addColorStop(0.35, 'rgba(255,255,255,0)');
  x.fillStyle = gl; x.fillRect(0, 0, w, h);
  return texFrom(scene, c, 'sign-' + ar);
}

// ---------- لوحة اسم شارع (عربي وتحته إنجليزي) ----------
export function streetPlateTexture(scene, { ar, en, zone = 'وسط البلد', w = 768, h = 256 } = {}) {
  const { c, x } = canvas2d(w, h);
  x.fillStyle = '#f4f2ea'; x.fillRect(0, 0, w, h);
  // إطار أزرق زي لوحات القاهرة
  x.strokeStyle = '#123a6b'; x.lineWidth = 10; x.strokeRect(9, 9, w - 18, h - 18);
  x.fillStyle = '#123a6b'; x.fillRect(14, 14, w - 28, 6);
  x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#0f2f57';
  x.font = `900 ${Math.round(h * 0.34)}px CairoSign, "Noto Sans Arabic", sans-serif`;
  x.fillText(ar, w / 2, h * 0.40);
  x.font = `700 ${Math.round(h * 0.20)}px "Arial", sans-serif`;
  x.fillStyle = '#1b4a86';
  x.fillText(en, w / 2, h * 0.70);
  if (zone) {
    x.direction = 'rtl';
    x.font = `600 ${Math.round(h * 0.13)}px CairoSign, sans-serif`;
    x.fillStyle = 'rgba(18,58,107,.65)';
    x.fillText(zone, w / 2, h * 0.90);
  }
  return texFrom(scene, c, 'plate-' + ar);
}

// ---------- رقم عقار ----------
export function houseNumberTexture(scene, { n = 12, w = 256, h = 192 } = {}) {
  const { c, x } = canvas2d(w, h);
  x.fillStyle = '#12457f'; x.fillRect(0, 0, w, h);
  x.strokeStyle = '#e8eef7'; x.lineWidth = 8; x.strokeRect(8, 8, w - 16, h - 16);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = '#ffffff';
  x.font = `900 ${Math.round(h * 0.42)}px CairoSign, sans-serif`;
  x.direction = 'rtl';
  x.fillText(toArabicDigits(n), w / 2, h * 0.40);
  x.font = `700 ${Math.round(h * 0.26)}px Arial, sans-serif`;
  x.fillText(String(n), w / 2, h * 0.76);
  return texFrom(scene, c, 'num-' + n);
}

// ---------- واجهة زجاج المحل من جوه ----------
export function shopGlassTexture(scene, { kind = 'store', seed = 5, w = 512, h = 256 } = {}) {
  const r = rng(seed); const { c, x } = canvas2d(w, h);
  const warm = ['cafe', 'food', 'bakery', 'sweets', 'juice'].includes(kind);
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, warm ? '#5c4223' : '#2c363d');
  g.addColorStop(1, warm ? '#8f6533' : '#3d4952');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  // رفوف وأشكال داخلية
  for (let i = 0; i < 7; i++) {
    x.fillStyle = `rgba(${200 + r() * 55 | 0},${170 + r() * 60 | 0},${110 + r() * 60 | 0},${0.10 + r() * 0.22})`;
    const bw = 20 + r() * 70, bh = 40 + r() * 110;
    x.fillRect(r() * w, h - bh, bw, bh);
  }
  // لمبات
  for (let i = 0; i < 5; i++) blob(x, (i + 0.5) * w / 5, 18, 46, 'rgba(255,225,160,ALPHA)', 0.55);
  // انعكاس الشارع على الزجاج
  x.globalAlpha = 0.12; x.fillStyle = '#9fd0ff';
  x.beginPath(); x.moveTo(0, h * 0.2); x.lineTo(w, h * 0.05); x.lineTo(w, h * 0.55); x.lineTo(0, h * 0.7); x.fill();
  x.globalAlpha = 1;
  return texFrom(scene, c, 'glass-' + kind);
}

// ---------- مظلة محل ----------
export function awningTexture(scene, { color = '#b91c1c', w = 256, h = 128 } = {}) {
  const { c, x } = canvas2d(w, h);
  const n = 8, sw = w / n;
  for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? '#f4f1e8' : color; x.fillRect(i * sw, 0, sw, h); }
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  return texFrom(scene, c, 'awning');
}

// ---------- أدوات مواد ----------
export function pbr(scene, name, { albedo = null, color = '#cccccc', rough = 0.9, metal = 0, emissive = null, alpha = 1, bump = null } = {}) {
  const m = new PBRMaterial(name, scene);
  m.albedoColor = Color3.FromHexString(color);
  m.metallic = metal; m.roughness = rough;
  m.specularIntensity = 0.6;
  if (albedo) m.albedoTexture = albedo;
  if (bump) { m.bumpTexture = bump; m.invertNormalMapY = false; }
  if (emissive) { m.emissiveColor = Color3.FromHexString(emissive); }
  if (alpha < 1) { m.alpha = alpha; m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; }
  m.backFaceCulling = true;
  return m;
}

export function shade(hex, f) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
}

export function toArabicDigits(n) {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(n).split('').map(ch => (/[0-9]/.test(ch) ? map[+ch] : ch)).join('');
}

export { canvas2d, texFrom, blob };
