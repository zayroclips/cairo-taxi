// كل الخامات مولّدة برمجياً (بدون أي أصول خارجية) — ترخيص المشروع نفسه
import { DynamicTexture, Texture } from '@babylonjs/core/Materials/Textures';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

function noise(ctx, w, h, amount, alpha, rand, light = true) {
  for (let i = 0; i < amount; i++) {
    const x = rand() * w, y = rand() * h, r = rand() * 2.2 + 0.4;
    const v = light ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${(rand() * alpha).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.284); ctx.fill();
  }
}

// ---------- الأسفلت ----------
export function asphaltTex(scene, px = 512) {
  const c = cv(px, px), x = c.getContext('2d'), rand = rng(7);
  x.fillStyle = '#45474a'; x.fillRect(0, 0, px, px);
  // رقع إسفلت ناعمة بحواف متدرجة (كانت بقع صلبة بحواف مسننة على الأسفلت)
  const blob = (cx, cy, rx, ry, rot, rgb, a) => {
    x.save(); x.translate(cx, cy); x.rotate(rot);
    const g = x.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry));
    g.addColorStop(0, `rgba(${rgb},${a})`);
    g.addColorStop(0.55, `rgba(${rgb},${a * 0.55})`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    x.beginPath(); x.arc(0, 0, Math.max(rx, ry), 0, 6.284); x.fill(); x.restore();
  };
  /* b966 (الإدارة): البقع كانت كبيرة (نصف قطر لحد ٢١٠ بكسل = ٤ متر) وعلى تiling ١٠ متر
     بتتكرر كل ١٠ متر **في نفس مكان عرض الشارع**، فبتقرأ كشريط رمادي فاتح بيجري مع الشارع
     للآخر — وده اللي كان بيخلي الأسفلت شكله مش واقعي. البقع بقت صغيرة (٤٠–٩٠ بكسل)
     وأكثر عددًا وأهدى تباينًا: نسيج إسفلت مش شريط. */
  for (let i = 0; i < 20; i++) {
    const v = 48 + rand() * 16 | 0;
    blob(rand() * px, rand() * px, 18 + rand() * 28, 16 + rand() * 24, rand() * 3, `${v},${v},${v + 2}`, 0.08);
  }
  // تصحيحات أسفلت: الشارع المصري مش لون واحد — رقعة أحدث (أغمق)، رقعة قديمة باهتة،
  // ورقع بدرجة مايلة للبني. كلها في نفس النسيج = صفر draw call زيادة.
  const patches = [
    ['26,26,28', 0.22], ['70,70,66', 0.10], ['58,54,50', 0.16], ['38,40,44', 0.20], ['64,60,54', 0.10]
  ];
  for (let i = 0; i < 16; i++) {
    const [rgb, a] = patches[i % patches.length];
    const w = 26 + rand() * 60, h = 22 + rand() * 50;
    blob(rand() * px, rand() * px, w, h, rand() * 3, rgb, a);
  }
  // حواف الرقع: خط رفيع أغمق حوالين رقعتين (زي حدود الرقعة الحقيقية)
  for (let i = 0; i < 2; i++) {
    x.save();
    x.translate(rand() * px, rand() * px); x.rotate(rand() * 3);
    x.strokeStyle = 'rgba(18,18,20,.35)'; x.lineWidth = 2;
    const w = 70 + rand() * 90, h = 50 + rand() * 70;
    x.beginPath(); x.rect(-w / 2, -h / 2, w, h); x.stroke(); x.restore();
  }
  noise(x, px, px, px * 10, 0.16, rand, true);
  noise(x, px, px, px * 6, 0.14, rand, false);
  // شقوق
  x.strokeStyle = 'rgba(20,20,22,.45)'; x.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    x.beginPath(); let px0 = rand() * px, py0 = rand() * px; x.moveTo(px0, py0);
    for (let j = 0; j < 5; j++) { px0 += (rand() - .5) * 60; py0 += (rand() - .5) * 60; x.lineTo(px0, py0); }
    x.stroke();
  }
  // بقع زيت خفيفة
  for (let i = 0; i < 4; i++) blob(rand() * px, rand() * px, 14 + rand() * 26, 12 + rand() * 20, rand() * 3, '16,16,18', 0.16);
  const t = new DynamicTexture('asphalt', { width: px, height: px }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

// خط الطريق: دهان باهت ومتآكل (كان لون سادة فبيبان كأنه مرسوم على الكمبيوتر)
export function lineWearTex(scene, px = 128, alphaMask = false) {
  const c = cv(px, px), x = c.getContext('2d'), rand = rng(31);
  if (alphaMask) {
    /* b957 (الإدارة): الشريط الفاتح العريض اللي تحت العربية مش ديكال بايظ — ده علامة
       طريق. السبب: floorMesh بيدي كل مستطيل كامل التكستشر (us=vs=1)، والتكستشر كانت
       **تعبئة كاملة** بلون فاتح، فالمستطيل ٠٫٣ م كان بيطلع بلاطة رمادية مصمتة بحواف
       مموّهة. هنا الدهان بقى **شريط بمنتصف التكستشر وحواف باهتة وشفافية**، فالعرض
       الظاهر بقى عرض الدهان الحقيقي مش عرض المستطيل. */
    x.clearRect(0, 0, px, px);
    const bandH = Math.round(px * 0.62), y0 = Math.round((px - bandH) / 2);
    const g = x.createLinearGradient(0, y0, 0, y0 + bandH);
    g.addColorStop(0, 'rgba(216,214,204,0.05)');
    g.addColorStop(0.22, 'rgba(216,214,204,0.92)');
    g.addColorStop(0.78, 'rgba(216,214,204,0.92)');
    g.addColorStop(1, 'rgba(216,214,204,0.05)');
    x.fillStyle = g; x.fillRect(0, y0, px, bandH);
    // أتربة وبقع فوق الدهان (بتقلل الشفافية في نقط)
    for (let i = 0; i < 30; i++) {
      const rx = rand() * px, ry = y0 + rand() * bandH, rr = 3 + rand() * 14;
      const rg = x.createRadialGradient(rx, ry, 0, rx, ry, rr);
      rg.addColorStop(0, 'rgba(70,70,68,0.55)'); rg.addColorStop(1, 'rgba(70,70,68,0)');
      x.fillStyle = rg; x.fillRect(rx - rr, ry - rr, rr * 2, rr * 2);
    }
    // خدوش طولية
    for (let i = 0; i < 16; i++) {
      x.fillStyle = 'rgba(40,42,42,' + (0.18 + rand() * 0.35).toFixed(2) + ')';
      x.fillRect(rand() * px, y0 + rand() * bandH, 1 + rand() * 2, 12 + rand() * 60);
    }
    const t2 = new DynamicTexture('lineWear', { width: px, height: px }, scene, true);
    t2.getContext().drawImage(c, 0, 0); t2.update(false);
    t2.wrapU = t2.wrapV = Texture.WRAP_ADDRESSMODE;
    t2.hasAlpha = true;
    return t2;
  }
  x.fillStyle = '#d8d6cc'; x.fillRect(0, 0, px, px);
  // بقع باهتة وأتربة فوق الدهان
  for (let i = 0; i < 26; i++) {
    const g = x.createRadialGradient(rand() * px, rand() * px, 0, rand() * px, rand() * px, 8 + rand() * 26);
    g.addColorStop(0, 'rgba(70,70,68,.30)'); g.addColorStop(1, 'rgba(70,70,68,0)');
    x.fillStyle = g; x.fillRect(0, 0, px, px);
  }
  // خدوش طولية: عجل العربية بيمسح الدهان
  for (let i = 0; i < 14; i++) {
    x.fillStyle = 'rgba(64,66,66,' + (0.10 + rand() * 0.22).toFixed(2) + ')';
    const w = 1 + rand() * 3, h = 20 + rand() * 90;
    x.fillRect(rand() * px, rand() * px, w, h);
  }
  const t = new DynamicTexture('lineWear', { width: px, height: px }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

// ---------- بلاط الرصيف ----------
export function pavingTex(scene, px = 512) {
  const c = cv(px, px), x = c.getContext('2d'), rand = rng(19);
  x.fillStyle = '#b9b3a8'; x.fillRect(0, 0, px, px);
  const n = 6, s = px / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 178 + (rand() * 26 - 13) | 0;
    x.fillStyle = `rgb(${v},${v - 5},${v - 14})`;
    x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
    x.fillStyle = `rgba(255,255,255,.05)`; x.fillRect(i * s + 1.5, j * s + 1.5, s - 3, 3);
  }
  // بقع واتساخ
  for (let i = 0; i < 40; i++) {
    x.fillStyle = `rgba(${60 + rand() * 40 | 0},${55 + rand() * 40 | 0},${50 + rand() * 40 | 0},${.05 + rand() * .12})`;
    x.beginPath(); x.ellipse(rand() * px, rand() * px, 6 + rand() * 40, 5 + rand() * 30, rand() * 3, 0, 6.284); x.fill();
  }
  noise(x, px, px, px * 12, 0.18, rand, false);
  const t = new DynamicTexture('paving', { width: px, height: px }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

// ---------- رصيف أسمنتي هادي بخطوط بلاط ----------
export function concreteTex(scene, px = 512) {
  const c = cv(px, px), x = c.getContext('2d'), rand = rng(23);
  x.fillStyle = '#7f7c76'; x.fillRect(0, 0, px, px);          // لون الفواصل
  const n = 4, s = px / n, g = 3;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const v = 146 + (rand() * 16 - 8) | 0;
    x.fillStyle = `rgb(${v},${v - 3},${v - 10})`;
    x.fillRect(i * s + g, j * s + g, s - 2 * g, s - 2 * g);
    x.fillStyle = 'rgba(255,255,255,.035)';
    x.fillRect(i * s + g, j * s + g, s - 2 * g, 2);
  }
  // بقع أسمنتية واتساخ خفيف
  for (let i = 0; i < 26; i++) {
    x.fillStyle = `rgba(${70 + rand() * 40 | 0},${68 + rand() * 40 | 0},${64 + rand() * 40 | 0},${.04 + rand() * .08})`;
    x.beginPath(); x.ellipse(rand() * px, rand() * px, 8 + rand() * 40, 6 + rand() * 30, rand() * 3, 0, 6.284); x.fill();
  }
  noise(x, px, px, px * 10, 0.14, rand, false);
  const t = new DynamicTexture('concrete', { width: px, height: px }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false); t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

// ---------- واجهة مبنى ----------
const PALETTE = [
  { wall: '#d8c9a8', trim: '#efe4cb', shut: '#4a5b4f' }, // كريمي قديم
  { wall: '#c9a98c', trim: '#e2cdb6', shut: '#5a4636' }, // بني فاتح
  { wall: '#b8a894', trim: '#d5c8b8', shut: '#3f4a55' }, // رمادي دافئ
  { wall: '#cfb59b', trim: '#e8d8c6', shut: '#4d5a48' }, // بيج
  { wall: '#a8a093', trim: '#c8c1b4', shut: '#39434d' }, // رمادي
  { wall: '#d9c3ae', trim: '#f0e2d2', shut: '#54463a' }, // وردي فاتح
  { wall: '#9fa89c', trim: '#c3cabf', shut: '#3a463c' }, // أخضر باهت
  { wall: '#c2ab8f', trim: '#ded0bb', shut: '#463b30' },
  // تدرجات قاهرية أكتر تنويعًا — عشان الشارع ما يبقى لون واحد
  { wall: '#c98f6b', trim: '#e8c3a6', shut: '#4a3327' }, // طوبي دافئ
  { wall: '#a8b7b0', trim: '#cfdbd4', shut: '#33443f' }, // أخضر رمادي بحري
  { wall: '#b58a86', trim: '#dcc0bb', shut: '#463033' }, // وردي طوبي
  { wall: '#8f9aa8', trim: '#c2cad4', shut: '#2f3843' }, // أزرق رمادي
  { wall: '#d3b273', trim: '#efd9a8', shut: '#4c3d22' }, // أوكر فاتح
  { wall: '#9c8f7d', trim: '#c6bba9', shut: '#3a332b' }, // رملي غامق
  { wall: '#bfc4b6', trim: '#e0e4d9', shut: '#3d423a' }  // جيري فاتح
];

export function facadeTex(scene, opt) {
  const {
    seed = 3, floors = 5, bays = 4, px = 512, shopRow = true,
    palette = null, tone = null, name = 'facade', aspect = null
  } = opt;
  const rand = rng(seed * 977 + floors * 31 + bays);
  const pal = palette || PALETTE[(tone !== null ? tone : (seed * 3 + floors)) % PALETTE.length];
  const W = px, H = Math.max(64, Math.round(aspect ? px / Math.max(0.4, aspect) : px * (floors / Math.max(2, bays)) * 0.62));
  const c = cv(W, H), x = c.getContext('2d');

  x.fillStyle = pal.wall; x.fillRect(0, 0, W, H);
  // اتساخ الجير والرشح
  for (let i = 0; i < 26; i++) {
    x.fillStyle = `rgba(${70 + rand() * 40 | 0},${65 + rand() * 35 | 0},${55 + rand() * 30 | 0},${.03 + rand() * .07})`;
    const w = 8 + rand() * 70, h = 20 + rand() * 200;
    x.fillRect(rand() * W, rand() * H, w, h);
  }
  const floorH = H / floors, bayW = W / bays;
  // فواصل الطوابق
  for (let f = 0; f <= floors; f++) {
    const y = f * floorH;
    x.fillStyle = 'rgba(0,0,0,.10)'; x.fillRect(0, y - 1, W, 2.5);
    x.fillStyle = 'rgba(255,255,255,.13)'; x.fillRect(0, y + 1.5, W, 1.5);
  }
  for (let f = 0; f < floors; f++) {
    const y0 = f * floorH;
    const isGround = shopRow && f === floors - 1;
    for (let b = 0; b < bays; b++) {
      const x0 = b * bayW;
      if (isGround) continue;
      // شباك
      const ww = bayW * (0.42 + rand() * 0.1), wh = floorH * (0.44 + rand() * 0.1);
      const wx = x0 + (bayW - ww) / 2, wy = y0 + floorH * 0.26;
      // إطار
      x.fillStyle = pal.trim; x.fillRect(wx - ww * 0.09, wy - wh * 0.09, ww * 1.18, wh * 1.18);
      // زجاج
      const g = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
      const lit = rand() < 0.18;
      if (lit) { g.addColorStop(0, '#ffe9b8'); g.addColorStop(1, '#e8b866'); }
      else { g.addColorStop(0, '#5b6b78'); g.addColorStop(0.45, '#8ea4b2'); g.addColorStop(1, '#39464f'); }
      x.fillStyle = g; x.fillRect(wx, wy, ww, wh);
      // ضلفة/شيش
      x.strokeStyle = 'rgba(30,35,40,.75)'; x.lineWidth = Math.max(1, px / 340);
      x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.stroke();
      x.beginPath(); x.moveTo(wx, wy + wh / 2); x.lineTo(wx + ww, wy + wh / 2); x.stroke();
      // شبكة حديد على بعض الشبابيك
      if (rand() < 0.35) {
        x.strokeStyle = 'rgba(40,45,50,.5)'; x.lineWidth = 1;
        for (let i = 1; i < 5; i++) { x.beginPath(); x.moveTo(wx + (ww * i / 5), wy); x.lineTo(wx + (ww * i / 5), wy + wh); x.stroke(); }
      }
      // شيشة/ستارة
      if (rand() < 0.3) { x.fillStyle = 'rgba(230,225,210,.55)'; x.fillRect(wx, wy, ww * 0.35, wh); }
      // تكييف
      if (rand() < 0.4) {
        const ax = wx + ww * (rand() < .5 ? -0.16 : 1.02), ay = wy + wh * 0.72;
        x.fillStyle = '#cfd2d0'; x.fillRect(ax, ay, bayW * 0.18, floorH * 0.12);
        x.strokeStyle = 'rgba(0,0,0,.35)'; x.lineWidth = 1; x.strokeRect(ax, ay, bayW * 0.18, floorH * 0.12);
      }
      // شرفة
      if (rand() < 0.55) {
        const by = wy + wh * 1.06;
        x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(x0 + bayW * 0.06, by, bayW * 0.88, floorH * 0.055);
        x.strokeStyle = 'rgba(60,65,70,.85)'; x.lineWidth = Math.max(1, px / 300);
        for (let i = 0; i <= 10; i++) {
          const bx = x0 + bayW * 0.06 + (bayW * 0.88) * i / 10;
          x.beginPath(); x.moveTo(bx, by - floorH * 0.13); x.lineTo(bx, by); x.stroke();
        }
        x.beginPath(); x.moveTo(x0 + bayW * 0.06, by - floorH * 0.13); x.lineTo(x0 + bayW * 0.94, by - floorH * 0.13); x.stroke();
      }
      // غسيل معلق
      if (rand() < 0.12) {
        x.strokeStyle = 'rgba(240,240,235,.8)'; x.lineWidth = 1.4;
        x.beginPath(); x.moveTo(x0 + bayW * 0.1, y0 + floorH * 0.14); x.lineTo(x0 + bayW * 0.9, y0 + floorH * 0.14); x.stroke();
        for (let i = 0; i < 4; i++) {
          x.fillStyle = ['#e9e4dc', '#c25b4a', '#4a6fa5', '#d9b25c'][i % 4];
          x.fillRect(x0 + bayW * (0.18 + i * 0.18), y0 + floorH * 0.14, bayW * 0.1, floorH * 0.1);
        }
      }
    }
    // محلات الدور الأرضي
    if (isGround) {
      // واجهة المحل الأرضي: كانت بتقرأ كخرم أسود من قريب — فتحناها شوية وحطينا وهج دافي جوه
      x.fillStyle = 'rgba(58,64,70,.94)'; x.fillRect(0, y0 + floorH * 0.22, W, floorH * 0.78);
      for (let b = 0; b < bays; b++) {
        const x0 = b * bayW;
        x.fillStyle = 'rgba(140,175,195,.5)'; x.fillRect(x0 + bayW * 0.06, y0 + floorH * 0.3, bayW * 0.88, floorH * 0.6);
        x.fillStyle = 'rgba(255,236,190,.22)'; x.fillRect(x0 + bayW * 0.06, y0 + floorH * 0.3, bayW * 0.3, floorH * 0.6);
        x.strokeStyle = 'rgba(200,205,210,.35)'; x.lineWidth = 2;
        x.strokeRect(x0 + bayW * 0.06, y0 + floorH * 0.3, bayW * 0.88, floorH * 0.6);
      }
    }
  }
  const t = new DynamicTexture(name, { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE;
  return t;
}

// ---------- لوحة اسم شارع (زي لوحات القاهرة الزرقاء) ----------
export function streetPlateTex(scene, ar, en) {
  const W = 512, H = 160, c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = '#0b3f8f'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#ffffff'; x.lineWidth = 6; x.strokeRect(9, 9, W - 18, H - 18);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 70px Cairo, sans-serif'; x.direction = 'rtl';
  x.fillText(ar, W / 2, 58);
  x.font = '700 38px Cairo, sans-serif'; x.direction = 'ltr';
  x.fillText(en, W / 2, 120);
  const t = new DynamicTexture('plate', { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

// ---------- لوحة محل ----------
// بنرسم اللافتة في كانفس مستقل بمقاس مرن (عشان الأطلس يستخدم نفس الكود)
function signCanvas(opt, W, H, storefront = false) {
  const { ar, en, sub, bg = '#12243a', fg = '#ffffff', accent = '#f0c24b' } = opt;
  const c = cv(W, H), x = c.getContext('2d');
  const s = W / 640;
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  x.fillStyle = accent; x.fillRect(0, 0, W, 10 * s); x.fillRect(0, H - 10 * s, W, 10 * s);
  x.textAlign = 'center'; x.textBaseline = 'middle';
  // b312: سطر وصفي صغير تحت النوع («مفتوح ٢٤ ساعة» · «توصيل» …) — مش اسم علم
  const arY = (en || sub) ? (sub ? 54 * s : 66 * s) : 92 * s, enY = sub ? 138 * s : 128 * s;
  x.font = '700 ' + Math.round(86 * s) + 'px Cairo, sans-serif'; x.direction = 'rtl';
  x.lineWidth = 8 * s; x.strokeStyle = 'rgba(0,0,0,.55)'; x.strokeText(ar, W / 2, arY, W - 40 * s);
  x.fillStyle = fg; x.fillText(ar, W / 2, arY, W - 40 * s);
  if (sub) { x.fillStyle = accent; x.font = '700 ' + Math.round(44 * s) + 'px Cairo, sans-serif'; x.direction = 'rtl';
    x.lineWidth = 5 * s; x.strokeStyle = 'rgba(0,0,0,.5)'; x.strokeText(sub, W / 2, 96 * s, W - 60 * s);
    x.fillText(sub, W / 2, 96 * s, W - 60 * s); }
  if (en) {
    /* b999 (الإدارة): السطر الإنجليزي كان بيتكتب بـmaxWidth، وmaxWidth في الكانفس
       **بيضغط** النص أفقيًا مش بيصغّره — والحرف المضغوط بيتقري غلط (HOUSEWARE اتقريت
       HOUSEHARE). بقى بنقيس العرض ونصغّر الفونت لحد ما يدخل، من غير أي ضغط. */
    x.fillStyle = 'rgba(255,255,255,.9)';
    x.direction = 'ltr';
    const maxW = W - 50 * s;
    let fs = Math.round((storefront ? 46 : 38) * s);
    const fam = storefront ? 'px system-ui, sans-serif' : 'px Cairo, sans-serif';
    const weight = storefront ? '800 ' : '700 ';
    x.font = weight + fs + fam;
    let guard = 0;
    while (fs > 10 && guard++ < 24) {
      x.font = weight + fs + fam;
      if (x.measureText(en).width <= maxW) break;
      fs -= 1;
    }
    x.lineWidth = 5 * s; x.strokeStyle = 'rgba(0,0,0,.5)';
    x.strokeText(en, W / 2, enY);
    x.fillText(en, W / 2, enY);
  }
  return c;
}

export function shopSignTex(scene, opt) {
  const { flip = true } = opt;
  const W = 640, H = 176;
  const c = signCanvas(opt, W, H);
  const t = new DynamicTexture('sign', { width: W, height: H }, scene, true);
  const g = t.getContext();
  // اللافتات بتتشاف من ضهرها (backFaceCulling مقفول)، والضهر بيعرض الصورة
  // معكوسة أفقيًا، فبنلف الكانفس 180° عشان النص يتقري صح من الشارع.
  if (flip) { g.save(); g.translate(W, H); g.rotate(Math.PI); g.drawImage(c, 0, 0); g.restore(); }
  else g.drawImage(c, 0, 0);
  t.update(false);
  return t;
}

// أطلس لكل لافتات المحلات في تكستشر واحد: 20 لافتة = 20 draw call قبل كده
export function shopSignAtlasTex(scene, list, opts = {}) {
  const TW = opts.mobile ? 256 : 512, TH = opts.mobile ? 88 : 176, cols = 4;
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const W = TW * cols, H = TH * rows;
  const c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = '#0e1620'; x.fillRect(0, 0, W, H);
  const uv = new Map();
  const pad = 2;
  list.forEach((s, i) => {
    const cx = (i % cols) * TW, cy = Math.floor(i / cols) * TH;
    const tile = signCanvas(s, TW, TH, true);
    // Keep the atlas tile orientation paired with the street-facing UVs in city.js.
    x.save(); x.translate(cx, cy + TH); x.scale(1, -1); x.drawImage(tile, 0, 0); x.restore();
    uv.set(s.ar, {
      u0: (cx + pad) / W, u1: (cx + TW - pad) / W,
      v0: (cy + pad) / H, v1: (cy + TH - pad) / H
    });
  });
  const t = new DynamicTexture('signAtlas', { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  t.anisotropicFilteringLevel = 8;
  return { tex: t, uv, cols, rows };
}

// ---------- إعلان كبير ----------
export function billboardTex(scene, opt) {
  const { ar, sub, bg = '#c0392b', fg = '#ffffff', tag = '' } = opt;
  const W = 512, H = 256, c = cv(W, H), x = c.getContext('2d');
  const draw = () => {
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, bg); g.addColorStop(1, '#1b1f26');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = 'rgba(255,255,255,.08)';
  for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(W * (0.1 + i * 0.18), H * 0.2, 60, 0, 6.284); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillStyle = fg; x.font = '700 66px Cairo, sans-serif'; x.direction = 'rtl';
  x.fillText(ar, W / 2, H * 0.42, W - 40);
  if (sub) { x.font = '400 34px Cairo, sans-serif'; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillText(sub, W / 2, H * 0.66, W - 40); }
  if (tag) { x.font = '700 26px Cairo, sans-serif'; x.fillStyle = '#ffd166'; x.fillText(tag, W / 2, H * 0.86, W - 40); }
  };
  draw();
  const t = new DynamicTexture('billboard', { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  // لو خط القاهرة لسه بيحمّل وقت بناء المدينة، النص بيطلع فاضي وبيبان مستطيل أسود.
  // بنعيد الرسم أول ما الخط يخلص.
  try {
    if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { try { draw(); t.getContext().drawImage(c, 0, 0); t.update(false); } catch (e) {} });
    }
  } catch (e) {}
  return t;
}

// ---------- لافتة تاكسي ----------
export function taxiSignTex(scene) {
  const W = 256, H = 96, c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = '#f6c445'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#101418'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 52px Cairo, sans-serif'; x.direction = 'rtl'; x.fillText('تاكسي', W / 2, 42);
  x.font = '700 20px Cairo, sans-serif'; x.direction = 'ltr'; x.fillText('TAXI', W / 2, 76);
  const t = new DynamicTexture('taxisign', { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

// ---------- لوحة نمرة ----------
export function plateTex(scene, text = '2847 ط ق') {
  const W = 256, H = 64, c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#1a1a1a'; x.lineWidth = 4; x.strokeRect(3, 3, W - 6, H - 6);
  x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 34px Cairo, sans-serif'; x.direction = 'rtl'; x.fillText(text, W / 2, H / 2 + 2);
  const t = new DynamicTexture('plate', { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

// ---------- سماء ----------
export function skyTex(scene, opt = {}) {
  const { top = '#2f6fb5', mid = '#a8c8e0', bot = '#e6dcc8', sun = '#fff3d0', sunU = 0.5, sunV = 0.72, haze = 0.0 } = opt;
  const W = 1024, H = 512, c = cv(W, H), x = c.getContext('2d');
  /* b1010 (المالك): السما كانت لون واحد رمادي فاتح. السبب إن التدرّج كان بيحط
     اللون الغامق في ٥٥٪ من ارتفاع التكستشر — يعني فوق الأفق بشوية، واللي بيبان
     في الكادر كله كان بين الـmid والـbot الاتنين فاتحين. التدرّج بقى: أزرق غامق
     عند القمة، أزرق متوسط في النص، ودفء عند الأفق عند ٤٨٪ — واللي تحت الأفق
     (مش بيبان) بيفضل لون الأفق. */
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, top); g.addColorStop(0.26, top); g.addColorStop(0.42, mid);
  g.addColorStop(0.48, bot); g.addColorStop(1, bot);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  /* b1013: التكستشر بتتاخد من التدرّج **قبل** أي رسم تاني. أي استثناء بعد كده
     (وهج بقيمة NaN، سحاب) مبيضيّعش السماء كلها — قبل كده كانت تفضل بيضاء. */
  const t = new DynamicTexture('sky', { width: W, height: H }, scene, false);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  try {
    // وهج الشمس — مكانه مربوط بالأفق مش بـsunV الخام
    const sx = (Number.isFinite(sunU) ? sunU : 0.5) * W;
    const sy = (0.16 + (Number.isFinite(sunV) ? sunV : 0.4) * 0.30) * H;
    const rg = x.createRadialGradient(sx, sy, 2, sx, sy, 300);
    rg.addColorStop(0, sun); rg.addColorStop(0.10, 'rgba(255,244,214,.62)'); rg.addColorStop(1, 'rgba(255,244,214,0)');
    x.fillStyle = rg; x.fillRect(0, 0, W, H);
    x.fillStyle = sun; x.beginPath(); x.arc(sx, sy, 13, 0, 6.284); x.fill();
    // سحاب رقيق ممدود (مش كتل)
    const rand = rng(91);
    for (let i = 0; i < 34; i++) {
      const yy = H * (0.06 + rand() * 0.36);
      x.fillStyle = `rgba(255,255,255,${0.05 + rand() * 0.12})`;
      x.beginPath(); x.ellipse(rand() * W, yy, 60 + rand() * 190, 4 + rand() * 12, 0, 0, 6.284); x.fill();
    }
    if (haze > 0) { x.fillStyle = `rgba(224,212,190,${haze})`; x.fillRect(0, H * 0.40, W, H * 0.12); }
    t.getContext().drawImage(c, 0, 0); t.update(false);
  } catch (e) { try { console.warn('[SKY] overlay skipped:', e.message); } catch (e2) {} }
  /* b1012: الكانفس بيرجّع ألفا، والـStandardMaterial بيدمج emissiveTexture بالألفا —
     فالقبة كانت بتبان مغسولة ببياض فوق clearColor بدل التدرّج نفسه. بلا ألفا = معتم. */
  t.hasAlpha = false;
  return t;
}


// ---------- واجهة المتحف المصري (كلاسيكي بأقواس) ----------
export function museumTex(scene, px = 1024) {
  const W = px, H = Math.round(px * 0.42);
  const c = cv(W, H), x = c.getContext('2d'), rand = rng(313);
  x.fillStyle = '#c68a68'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 60; i++) {
    x.fillStyle = `rgba(${150 + rand() * 40 | 0},${110 + rand() * 30 | 0},${80 + rand() * 25 | 0},${.04 + rand() * .08})`;
    x.fillRect(rand() * W, rand() * H, 20 + rand() * 120, 30 + rand() * 200);
  }
  x.fillStyle = '#d8b191'; x.fillRect(0, 0, W, H * 0.10);
  x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(0, H * 0.10, W, H * 0.012);
  const rows = 2, cols = 11;
  for (let r = 0; r < rows; r++) {
    const y0 = H * (0.20 + r * 0.36), h = H * 0.26;
    for (let i = 0; i < cols; i++) {
      const x0 = W * (0.045 + i * 0.086), w = W * 0.055;
      x.fillStyle = '#e0c0a4'; x.fillRect(x0 - w * 0.18, y0 - h * 0.06, w * 1.36, h * 1.12);
      x.fillStyle = '#2b2420';
      x.beginPath();
      x.moveTo(x0, y0 + h); x.lineTo(x0, y0 + h * 0.35);
      x.arc(x0 + w / 2, y0 + h * 0.35, w / 2, Math.PI, 0);
      x.lineTo(x0 + w, y0 + h); x.closePath(); x.fill();
      x.strokeStyle = 'rgba(190,180,170,.45)'; x.lineWidth = 2;
      for (let k = 1; k < 4; k++) { x.beginPath(); x.moveTo(x0, y0 + h * k / 4); x.lineTo(x0 + w, y0 + h * k / 4); x.stroke(); }
    }
  }
  x.fillStyle = '#a9755a'; x.fillRect(0, H * 0.88, W, H * 0.12);
  const t = new DynamicTexture('museum', { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

// ---------- علم مصر (أحمر/أبيض/أسود + نسر ذهبي) ----------
export function egyptFlagTex(scene, w = 384, h = 256) {
  const c = cv(w, h), x = c.getContext('2d');
  const band = h / 3;
  x.fillStyle = '#ce1126'; x.fillRect(0, 0, w, band);
  x.fillStyle = '#ffffff'; x.fillRect(0, band, w, band);
  x.fillStyle = '#000000'; x.fillRect(0, band * 2, w, band);
  const cx = w / 2, cy = h / 2, g = '#c09300';
  x.fillStyle = g;
  x.beginPath(); x.moveTo(cx, cy - band * 0.42);
  x.lineTo(cx + band * 0.16, cy - band * 0.1);
  x.lineTo(cx + band * 0.5, cy - band * 0.02);
  x.lineTo(cx + band * 0.16, cy + band * 0.12);
  x.lineTo(cx + band * 0.1, cy + band * 0.4);
  x.lineTo(cx - band * 0.1, cy + band * 0.4);
  x.lineTo(cx - band * 0.16, cy + band * 0.12);
  x.lineTo(cx - band * 0.5, cy - band * 0.02);
  x.lineTo(cx - band * 0.16, cy - band * 0.1);
  x.closePath(); x.fill();
  x.fillStyle = '#8a6a00';
  x.beginPath(); x.arc(cx, cy - band * 0.5, band * 0.09, 0, 6.284); x.fill();
  const t = new DynamicTexture('egyptFlag', { width: w, height: h }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

// ---------- كشك الصحف (كان صندوق أزرق سادة) ----------
export function kioskTex(scene, w = 256, h = 256) {
  const c = cv(w, h), x = c.getContext('2d'), rand = rng(21);
  x.fillStyle = '#2f6b8a'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#e9eef2'; x.fillRect(0, 0, w, h * 0.11);
  x.fillStyle = '#12202a'; x.fillRect(w * 0.1, h * 0.19, w * 0.8, h * 0.35);
  const cols = ['#c0392b', '#e0a800', '#2e86c1', '#27ae60', '#8e44ad', '#d35400'];
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 6; i++) {
      x.fillStyle = cols[(r * 6 + i) % cols.length];
      x.fillRect(w * 0.12 + i * (w * 0.125), h * 0.21 + r * (h * 0.105), w * 0.105, h * 0.085);
    }
  }
  x.fillStyle = '#1b3d52'; x.fillRect(w * 0.08, h * 0.55, w * 0.84, h * 0.045);
  x.fillStyle = '#f2e7d0'; x.fillRect(w * 0.12, h * 0.65, w * 0.36, h * 0.29);
  x.fillStyle = '#d8cbb0'; x.fillRect(w * 0.52, h * 0.65, w * 0.36, h * 0.29);
  x.fillStyle = 'rgba(0,0,0,0.10)'; x.fillRect(0, h * 0.96, w, h * 0.04);
  noise(x, w, h, 900, 0.07, rand, false);
  const t = new DynamicTexture('kioskTex', { width: w, height: h }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

// ---------- كابينة لجنة المرور (كانت صندوق أبيض سادة) ----------
export function boothTex(scene, w = 256, h = 256) {
  const c = cv(w, h), x = c.getContext('2d'), rand = rng(33);
  x.fillStyle = '#eef2f7'; x.fillRect(0, 0, w, h);
  // شريط أزرق علوي
  x.fillStyle = '#1f4f8a'; x.fillRect(0, 0, w, h * 0.16);
  // شباك زجاج داكن
  x.fillStyle = '#1a2733'; x.fillRect(w * 0.1, h * 0.24, w * 0.8, h * 0.38);
  const g = x.createLinearGradient(w * 0.1, h * 0.24, w * 0.9, h * 0.62);
  g.addColorStop(0, 'rgba(255,255,255,0.30)'); g.addColorStop(0.45, 'rgba(255,255,255,0.04)');
  g.addColorStop(1, 'rgba(255,255,255,0.16)');
  x.fillStyle = g; x.fillRect(w * 0.1, h * 0.24, w * 0.8, h * 0.38);
  // شريط أحمر/أبيض سفلي زي حواجز الشرطة
  const bw = w / 8;
  for (let i = 0; i < 8; i++) {
    x.fillStyle = i % 2 ? '#ffffff' : '#c0392b';
    x.fillRect(i * bw, h * 0.72, bw, h * 0.12);
  }
  x.fillStyle = '#dfe6ee'; x.fillRect(0, h * 0.84, w, h * 0.16);
  noise(x, w, h, 700, 0.05, rand, false);
  const t = new DynamicTexture('boothTex', { width: w, height: h }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

// ---------- بلاط الكرنیش/الرصيف الجانبي (حواف الجزيرة) ----------
export function kerbTex(scene, w = 256, h = 64) {
  const c = cv(w, h), x = c.getContext('2d'), rand = rng(51);
  x.fillStyle = '#8f8d88'; x.fillRect(0, 0, w, h);
  const n = 8, bw = w / n;
  for (let i = 0; i < n; i++) {
    const v = 138 + (rand() * 26 | 0);
    x.fillStyle = 'rgb(' + v + ',' + (v - 2) + ',' + (v - 6) + ')';
    x.fillRect(i * bw + 1, 2, bw - 2, h - 4);
  }
  x.strokeStyle = 'rgba(84,82,74,0.85)'; x.lineWidth = 3;
  for (let i = 0; i <= n; i++) { x.beginPath(); x.moveTo(i * bw, 0); x.lineTo(i * bw, h); x.stroke(); }
  x.strokeStyle = 'rgba(255,255,255,0.45)';
  x.beginPath(); x.moveTo(0, 3); x.lineTo(w, 3); x.stroke();
  // فاصل أفقي في النص عشان الوش يبان مبني من بلاط مش شريط سادة
  x.strokeStyle = 'rgba(96,94,86,0.55)'; x.lineWidth = 2;
  x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w, h / 2); x.stroke();
  noise(x, w, h, 400, 0.10, rand, false);
  const t = new DynamicTexture('kerbTex', { width: w, height: h }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  return t;
}

export function streetPavementTex(scene, curb = false) {
  const w=128,h=curb?16:128;
  const t=new DynamicTexture(curb?'curbPaint':'sidewalkPavers',{width:w,height:h},scene,true);
  const g=t.getContext();g.fillStyle='#665c57';g.fillRect(0,0,w,h);
  /* b1165 (الإدارة): الشريط الأزرق/الأبيض (b329) طلع شكل حلبة سباق مش شارع قاهرة —
     أول حاجة بتشد العين وبتقول «لعبة كارتون». رصيف القاهرة أسمنت سادة. */
  if(curb){g.fillStyle='#8b867f';g.fillRect(0,0,w,h);g.fillStyle='#807b74';g.fillRect(0,0,w,3);g.fillStyle='#948f88';g.fillRect(0,h-3,w,3);}
  else for(let y=0;y<8;y++) for(let x=-1;x<8;x++){
    // بلاط رمادي مكسر زي أرصفة القاهرة (كان أحمر/بني = أوروبي)
    const colors=['#9b9892','#8d8a85','#a6a39d','#84817c'];
    g.fillStyle=colors[((x+1)*7+y*11)%4];
    g.fillRect(x*16+(y%2)*8+1,y*16+1,15,15);
  }
  t.wrapU=t.wrapV=Texture.WRAP_ADDRESSMODE;t.update(false);return t;
}

// ---------- أطلس لوحات أسماء الشوارع: كل الأسماء في تكستشر واحد ----------
export function streetPlateAtlasTex(scene, list) {
  const TW = 256, TH = 80, cols = 4;
  const rows = Math.max(1, Math.ceil(list.length / cols));
  const W = TW * cols, H = TH * rows;
  const c = cv(W, H), x = c.getContext('2d');
  x.fillStyle = '#0b3f8f'; x.fillRect(0, 0, W, H);
  const uv = new Map();
  list.forEach((s, i) => {
    const cx2 = (i % cols) * TW, cy = Math.floor(i / cols) * TH;
    x.fillStyle = '#0b3f8f'; x.fillRect(cx2, cy, TW, TH);
    x.strokeStyle = '#ffffff'; x.lineWidth = 3; x.strokeRect(cx2 + 5, cy + 5, TW - 10, TH - 10);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 30px Cairo, sans-serif'; x.direction = 'rtl';
    x.fillText(s.ar, cx2 + TW / 2, cy + 28, TW - 22);
    x.font = '700 16px Cairo, sans-serif'; x.direction = 'ltr';
    x.fillText(s.en, cx2 + TW / 2, cy + 60, TW - 22);
    uv.set(s.ar, { u0: (cx2 + 3) / W, u1: (cx2 + TW - 3) / W, v0: (cy + 3) / H, v1: (cy + TH - 3) / H });
  });
  const t = new DynamicTexture('plateAtlas', { width: W, height: H }, scene, true);
  t.getContext().drawImage(c, 0, 0); t.update(false);
  t.anisotropicFilteringLevel = 4;
  return { tex: t, uv, cols, rows };
}

// Small shared window atlas: a night-lit display behind glass, not an opaque sign.
export function streetShopWindows(scene){
  const t=new DynamicTexture('streetShopWindows',{width:512,height:128},scene,true);
  const c=t.getContext(),r=rng(6087);
  const schemes=[['#73513a','#e6a853'],['#314d55','#9ac8b5'],['#662f35','#e09679'],['#403d50','#c1b894']];
  for(let i=0;i<4;i++){
    const x=i*128,[base,light]=schemes[i];
    c.fillStyle='#171f25';c.fillRect(x,0,128,128);
    const g=c.createLinearGradient(0,10,0,114);g.addColorStop(0,light);g.addColorStop(.28,base);g.addColorStop(1,'#25282a');
    c.fillStyle=g;c.fillRect(x+8,9,112,105);
    for(let shelf=0;shelf<3;shelf++){
      const y=34+shelf*26;
      c.fillStyle='#342e2e';c.fillRect(x+10,y+16,105,4);
      for(let k=0;k<9;k++){
        const h=5+r()*12;c.fillStyle=['#d0aa69','#ad7371','#a7b5a3','#4c7180','#c3a990'][Math.floor(r()*5)];
        c.fillRect(x+13+k*11,y+13-h,5+r()*4,h);
      }
    }
    c.fillStyle='rgba(180,220,236,.20)';c.beginPath();c.moveTo(x+8,18);c.lineTo(x+85,8);c.lineTo(x+32,112);c.lineTo(x+8,112);c.fill();
    c.fillStyle='#272f34';c.fillRect(x+60,7,5,114);c.fillRect(x+99,8,5,112);c.fillRect(x+6,109,116,10);
    c.fillStyle='#cdbb8d';c.fillRect(x+106,66,8,3);
  }
  t.wrapU=t.wrapV=Texture.CLAMP_ADDRESSMODE;t.update(false);return t;
}

/**
 * b334: ظل ملامس (blob shadow) — قرص أرضي بتدرّج دائري شفاف.
 * مادة واحدة لكل الكائنات، ومفيش أي shadow map زيادة.
 */
export function blobShadowMaterial(scene, name = 'blobShadow', strength = 0.55, flat = false) {
  const tex = new DynamicTexture(name + 'Tex', { width: 64, height: 64 }, scene, false);
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, 64, 64);
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  if (flat) {
    /* b974 (الإدارة): ظل التلامس لازم يبقى **غامق عند حرف العربية** ويخفّ بره — مش
       أغمق في النص (اللي بيتغطى بالعربية أصلًا). النواة مسطحة لـ٦٥٪ من النص قطر،
       وبعدها تلاشي لـ٠. */
    /* b1214 (فريق المركبات): التدرّج كان نواة ٦٥٪ وبعدها تلاشى خطّى — بيبان بقعة.
       بقى ٤ وقفات: نواة ٥٥٪، ٧٨٪ عند ٤٥٪ من القوة، وبعدها تلاشى — ظل تلامس ناعم. */
    g.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
    g.addColorStop(0.55, 'rgba(0,0,0,' + (strength * 0.92).toFixed(3) + ')');
    g.addColorStop(0.78, 'rgba(0,0,0,' + (strength * 0.45).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
  } else {
    g.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
    g.addColorStop(0.5, 'rgba(0,0,0,' + (strength * 0.55).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(0,0,0,0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  tex.update();
  tex.hasAlpha = true;
  const m = new StandardMaterial(name + 'Mat', scene);
  m.diffuseTexture = tex;
  m.opacityTexture = tex;
  m.disableLighting = true;
  m.emissiveColor = new Color3(0, 0, 0);
  m.specularColor = new Color3(0, 0, 0);
  m.backFaceCulling = false;
  m.disableDepthWrite = true;
  return m;
}
