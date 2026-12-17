// محطات البنزين — الشكل مأخوذ من صور حقيقية لمحطات في مصر (وطنية، موبايل، مصر/التعاون).
// اللي بيميّز المحطة المصرية عن الأمريكية: كنوبي مسطّح عالي بحرف ملوّن واسم عربي على الواجهة،
// جزر طلمبات مرتفعة، لوحة أسعار بالدرجات المصرية (95/92/80/سولار)، كشك/بقالة صغير،
// لافتات «زيوت» و«هواء»، كراسي بلاستيك وطقم كاوتش — كل ده مضغوط في مساحة ضيقة.
//
// الأداء: الهيكل كله ميش واحد بلون لكل رأس (vertex color)، الإضاءة ميش تاني،
// ولافتات كل ماركة على أطلس واحد → 3 ميشات + 2 = 5 draw calls للتلات محطات.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// ---------- ألوان ----------
const C = {
  concrete: [0.62, 0.60, 0.56],
  concreteDark: [0.47, 0.45, 0.42],
  kerb: [0.72, 0.70, 0.66],
  yellow: [0.95, 0.78, 0.16],
  steel: [0.66, 0.68, 0.70],
  dark: [0.10, 0.11, 0.12],
  black: [0.05, 0.05, 0.06],
  white: [0.90, 0.91, 0.89],
  red: [0.72, 0.12, 0.10],
  tire: [0.34, 0.34, 0.35],
  crate: [0.20, 0.42, 0.66]
};

// ---------- هندسة مدمجة ----------
export function Geo() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.v = 0; }

Geo.prototype.quad = function (a, b, c, d, nx, ny, nz, col, uv) {
  const v = this.v;
  const pts = [a, b, c, d];
  for (let k = 0; k < 4; k++) {
    this.p.push(pts[k][0], pts[k][1], pts[k][2]);
    this.n.push(nx, ny, nz);
    this.c.push(col[0], col[1], col[2], 1);
    if (uv) this.u.push(uv[k][0], uv[k][1]); else this.u.push(0, 0);
  }
  // Babylon بيدور الوش الأمامي في اتجاه عقارب الساعة — الترتيب معكوس عشان يبان من برّه
  this.i.push(v, v + 2, v + 1, v, v + 3, v + 2);
  this.v += 4;
};

// صندوق بدوران حول Y (yaw = 0 → الوش الأمامي في اتجاه +Z)
Geo.prototype.box = function (cx, cy, cz, w, h, d, yaw, col) {
  const cs = Math.cos(yaw || 0), sn = Math.sin(yaw || 0);
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const P = (lx, ly, lz) => [cx + lx * cs + lz * sn, cy + ly, cz - lx * sn + lz * cs];
  const N = (lx, ly, lz) => [lx * cs + lz * sn, ly, -lx * sn + lz * cs];
  this.quad(P(-hw, -hh, hd), P(hw, -hh, hd), P(hw, hh, hd), P(-hw, hh, hd), ...N(0, 0, 1), col);
  this.quad(P(hw, -hh, -hd), P(-hw, -hh, -hd), P(-hw, hh, -hd), P(hw, hh, -hd), ...N(0, 0, -1), col);
  this.quad(P(hw, -hh, hd), P(hw, -hh, -hd), P(hw, hh, -hd), P(hw, hh, hd), ...N(1, 0, 0), col);
  this.quad(P(-hw, -hh, -hd), P(-hw, -hh, hd), P(-hw, hh, hd), P(-hw, hh, -hd), ...N(-1, 0, 0), col);
  this.quad(P(-hw, hh, hd), P(hw, hh, hd), P(hw, hh, -hd), P(-hw, hh, -hd), ...N(0, 1, 0), col);
  this.quad(P(-hw, -hh, -hd), P(hw, -hh, -hd), P(hw, -hh, hd), P(-hw, -hh, hd), ...N(0, -1, 0), col);
};

// أسطوانة/مخروط ناقص راسي. y0 = القاعدة
Geo.prototype.cyl = function (cx, y0, cz, r0, r1, h, seg, col) {
  const step = (Math.PI * 2) / seg;
  for (let s = 0; s < seg; s++) {
    const a0 = s * step, a1 = (s + 1) * step;
    const x0 = Math.cos(a0), z0 = Math.sin(a0), x1 = Math.cos(a1), z1 = Math.sin(a1);
    const nx = (x0 + x1) / 2, nz = (z0 + z1) / 2, nl = Math.hypot(nx, nz) || 1;
    this.quad(
      [cx + x0 * r0, y0, cz + z0 * r0], [cx + x1 * r0, y0, cz + z1 * r0],
      [cx + x1 * r1, y0 + h, cz + z1 * r1], [cx + x0 * r1, y0 + h, cz + z0 * r1],
      nx / nl, 0, nz / nl, col
    );
  }
  if (r1 > 0.001) {
    const v = this.v;
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      this.p.push(cx + Math.cos(a) * r1, y0 + h, cz + Math.sin(a) * r1);
      this.n.push(0, 1, 0); this.c.push(col[0], col[1], col[2], 1); this.u.push(0, 0);
    }
    for (let s = 0; s < seg; s++) this.i.push(v, v + ((s + 1) % seg), v + s);
    this.v += seg;
  }
};

// مستطيل رأسي بيواجه +Z قبل الدوران. uv = [[u,v]×4] بترتيب BL,BR,TR,TL
Geo.prototype.plane = function (cx, cy, cz, w, h, yaw, uv, col) {
  const cs = Math.cos(yaw || 0), sn = Math.sin(yaw || 0);
  const hw = w / 2, hh = h / 2;
  const P = (lx, ly) => [cx + lx * cs, cy + ly, cz - lx * sn];
  // نفس ترتيب الوش بتاع الصندوق: بنعكس الرؤوس والـuv مع بعض عشان النص ما ينعكسش
  // ترتيب الرؤوس زي وش الصندوق (BL,BR,TR,TL) عشان الوش الأمامي يبان من برّه
  const q = uv && uv.length === 4 ? [uv[2], uv[3], uv[0], uv[1]] : uv;
  this.quad(P(-hw, -hh), P(hw, -hh), P(hw, hh), P(-hw, hh), sn, 0, cs, col || C.white, q);
};

Geo.prototype.build = function (name, scene, mat, receive) {
  if (!this.v) return null;
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = new Float32Array(this.p);
  vd.normals = new Float32Array(this.n);
  vd.uvs = new Float32Array(this.u);
  vd.colors = new Float32Array(this.c);
  vd.indices = this.i;
  vd.applyToMesh(m, false);
  m.material = mat;
  m.isPickable = false;
  m.receiveShadows = receive !== false;
  return m;
};

// ---------- أطلس لافتات الماركة ----------
function makeAtlas(scene, V) {
  const W = 1024, H = 1024;
  const c = cv(W, H), x = c.getContext('2d');
  const tex = new DynamicTexture('stAtlas_' + V.key, { width: W, height: H }, scene, false);
  const fill = (px, py, pw, ph, col) => { x.fillStyle = col; x.fillRect(px, py, pw, ph); };
  const txt = (s, cx, cy, font, col, maxW, rtl) => {
    x.font = font; x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.direction = rtl ? 'rtl' : 'ltr';
    x.fillText(s, cx, cy, maxW);
  };
  const draw = () => {
    fill(0, 0, W, H, '#0d1218');
    // 1) واجهة الكنوبي
    // شريط عريض قصير (1024×128 = نسبة 8:1) عشان النص يملا الفاشيا ومايبقاش
    // فيه فراغ كبير تحته.
    fill(0, 0, 1024, 128, V.fascia);
    fill(0, 0, 1024, 10, V.fasciaTrim);
    fill(0, 118, 1024, 10, V.fasciaTrim);
    txt(V.mark, 512, 47, '700 70px Cairo, sans-serif', V.onFascia, 900, true);
    txt(V.sub, 512, 105, '700 24px Cairo, sans-serif', V.onFascia, 880, false);
    // 2) لوحة العمود
    fill(0, 256, 512, 256, V.pylonBg);
    fill(0, 256, 512, 14, V.fasciaTrim);
    txt(V.mark, 256, 352, '700 100px Cairo, sans-serif', V.onPylon, 460, true);
    txt('24 ساعة · 24H', 256, 452, '700 38px Cairo, sans-serif', V.onPylonDim, 430, true);
    // 3) لوحة الأسعار — الدرجات المصرية
    fill(512, 256, 512, 512, '#0b1016');
    fill(512, 256, 512, 74, V.fascia);
    txt('أسعار الوقود', 768, 293, '700 40px Cairo, sans-serif', V.onFascia, 470, true);
    const rows = [['95', V.p95], ['92', V.p92], ['80', V.p80], ['سولار', V.pDiesel]];
    rows.forEach((r, i) => {
      const y = 356 + i * 100;
      if (i) { x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(528, y - 46, 480, 2); }
      txt(r[0], 900, y, '700 66px Cairo, sans-serif', '#f2f5f8', 210, true);
      txt(r[1], 660, y, '700 60px system-ui, sans-serif', '#ffd34d', 240, false);
    });
    txt('ج.م / لتر', 768, 752, '400 30px Cairo, sans-serif', 'rgba(255,255,255,.62)', 300, true);
    // 4) لافتة الكشك
    fill(0, 512, 512, 256, V.shopBg);
    fill(0, 512, 512, 16, V.shopTrim);
    fill(0, 752, 512, 16, V.shopTrim);
    txt(V.shop, 256, 598, '700 76px Cairo, sans-serif', V.onShop, 470, true);
    txt(V.shopEn, 256, 682, '700 38px Cairo, sans-serif', V.onShop, 470, false);
    // 5) أرقام الجزر
    fill(0, 768, 256, 128, V.plateBg);
    x.fillStyle = V.fasciaTrim; x.fillRect(0, 768, 128, 128);
    x.fillStyle = V.plateBg; x.fillRect(6, 774, 116, 116);
    x.fillStyle = V.fasciaTrim; x.fillRect(128, 768, 128, 128);
    x.fillStyle = V.plateBg; x.fillRect(134, 774, 116, 116);
    txt('1', 64, 838, '700 84px system-ui, sans-serif', V.plateNum, 110, false);
    txt('2', 192, 838, '700 84px system-ui, sans-serif', V.plateNum, 110, false);
    // 6) «زيوت»
    fill(256, 768, 256, 128, '#e9e4d6');
    txt('زيوت', 384, 832, '700 72px Cairo, sans-serif', '#a5231c', 240, true);
    // 7) «هواء»
    fill(512, 768, 256, 128, '#12467d');
    txt('هواء', 640, 832, '700 68px Cairo, sans-serif', '#eaf2ff', 240, true);
    // 8) «شاي»
    fill(768, 768, 256, 128, '#e0a92a');
    txt('شاي', 896, 832, '700 68px Cairo, sans-serif', '#2a1c06', 240, true);
    try { tex.getContext().drawImage(c, 0, 0); } catch (e) {}
    tex.update(false);
  };
  draw();
  // خط القاهرة: وزن ٨٠٠ مش محمّل في الصفحة، فـfillText كان بيرسم بخط بديل من غير حروف عربية.
  // بنستخدم ٧٠٠ (المحمّل فعلًا) وبنستنى تحميله صريح قبل إعادة الرسم + اللزق في التكستشر.
  try {
    if (document.fonts && document.fonts.load) {
      document.fonts.load('700 100px Cairo').then(() => document.fonts.ready).then(() => {
        try { draw(); } catch (e) {}
      });
    }
  } catch (e) {}
  const uv = (px, py, pw, ph) => [px / W, py / H, (px + pw) / W, (py + ph) / H];
  return {
    tex,
    fascia: uv(0, 0, 1024, 128),
    pylon: uv(0, 256, 512, 256),
    price: uv(512, 256, 512, 512),
    shop: uv(0, 512, 512, 256),
    plate1: uv(0, 768, 128, 128),
    plate2: uv(128, 768, 128, 128),
    oil: uv(256, 768, 256, 128),
    air: uv(512, 768, 256, 128),
    tea: uv(768, 768, 256, 128)
  };
}

const uvQuad = (r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];

// ---------- الماركات ----------
const VARIANTS = [
  {
    key: 'green', mark: 'بنزين', sub: 'FUEL · 24H', sideEntry: true,
    fascia: '#1e8a4e', fasciaTrim: '#eef2ee', onFascia: '#ffffff',
    pylonBg: '#f2f4f1', onPylon: '#1e8a4e', onPylonDim: '#5b6a60',
    shopBg: '#eef2ee', shopTrim: '#1e8a4e', onShop: '#1c6b3d',
    shop: 'بقالة', shopEn: 'MINI MARKET',
    plateBg: '#f4f6f3', plateNum: '#1e8a4e',
    brand: [0.12, 0.54, 0.31], brandDark: [0.07, 0.36, 0.20],
    p95: '1.20', p92: '1.20', p80: '1.20', pDiesel: '1.10',
    canopyW: 13.6, canopyD: 8.4, colW: 0.44, cols: 6, fasciaH: 0.85,
    shopCol: [0.86, 0.87, 0.83], shopTrimCol: [0.12, 0.54, 0.31], shopW: 6.4
  },
  {
    key: 'blue', mark: 'وقود', sub: 'WAQOOD · SERVICE STATION',
    fascia: '#0a3f92', fasciaTrim: '#e9eef6', onFascia: '#ffffff',
    pylonBg: '#f4f7fb', onPylon: '#0a3f92', onPylonDim: '#5a6a80',
    shopBg: '#f2b01e', shopTrim: '#1a1a1a', onShop: '#20180a',
    shop: 'سوق', shopEn: 'ON THE ROAD',
    plateBg: '#f4f7fb', plateNum: '#0a3f92',
    brand: [0.05, 0.26, 0.60], brandDark: [0.03, 0.17, 0.42],
    p95: '1.20', p92: '1.20', p80: '1.20', pDiesel: '1.10',
    canopyW: 14.2, canopyD: 9.0, colW: 0.62, cols: 4, fasciaH: 1.0,
    shopCol: [0.82, 0.84, 0.86], shopTrimCol: [0.95, 0.72, 0.14], shopW: 6.8
  },
  {
    key: 'navy', mark: 'بنزين', sub: 'PETROL · SERVICE',
    fascia: '#1b3a6b', fasciaTrim: '#f3c31a', onFascia: '#f7d55a',
    pylonBg: '#1b3a6b', onPylon: '#f7d55a', onPylonDim: '#cfd9ea',
    shopBg: '#ded8c8', shopTrim: '#1b3a6b', onShop: '#22304a',
    shop: 'كافيتريا', shopEn: 'CAFETERIA · TEA',
    plateBg: '#f3c31a', plateNum: '#1b3a6b',
    brand: [0.12, 0.24, 0.44], brandDark: [0.08, 0.16, 0.30],
    p95: '1.20', p92: '1.20', p80: '1.20', pDiesel: '1.10',
    canopyW: 11.4, canopyD: 7.6, colW: 0.78, cols: 4, fasciaH: 0.9,
    shopCol: [0.80, 0.78, 0.72], shopTrimCol: [0.12, 0.24, 0.44], shopW: 5.0
  }
];

// ---------- محطة واحدة في إحداثيات محلية ----------
// +Z = ناحية الشارع. المركز (0,0) = نص الكنوبي على الأرض.
function buildStation(V, A, out) {
  const G = out.solid, L = out.glow, S = out.signs, cols = out.cols;
  const add = (cx, cy, cz, w, h, d, col) => G.box(cx, cy, cz, w, h, d, 0, col);
  const glow = (cx, cy, cz, w, h, d, col) => L.box(cx, cy, cz, w, h, d, 0, col);
  const sign = (cx, cy, cz, w, h, uvr, yaw) => S.plane(cx, cy, cz, w, h, yaw, uvQuad(uvr));

  const cw = V.canopyW, cd = V.canopyD, fh = V.fasciaH;
  const under = 5.25;                     // باطن الكنوبي — العربية (١٫٦م) بتعدي تحته
  const topY = under + 0.5;

  // ---------- أرضية المحطة ----------
  // السلاَب بيقف عند الرصيف (محلي z = +1.0): مفيش أرضية نازلة على حارة المرور،
  // والكانوبي هو بس اللي بيفضل بارز فوق الشارع.
  const fz = 1.0, bz = -8.1;
  const fw = cw + 7.0;
  add(0, 0.05, (fz + bz) / 2, fw, 0.1, fz - bz, C.concrete);
  add(0, 0.105, (fz - 4.9) / 2, cw + 0.8, 0.02, fz + 4.9, C.concreteDark);  // ظل الكنوبي (مدمج)
  add(0, 0.16, fz - 0.25, fw, 0.3, 0.5, C.kerb);                    // الرصيف ناحية الشارع
  add(0, 0.31, fz - 0.25, fw, 0.03, 0.5, C.yellow);
  add(0, 0.11, -0.7, cw + 2, 0.03, 0.55, [0.24, 0.24, 0.25]);       // مشاية صرف
  // أسهم دخول وخروج على الأرض. المحطة الخضراء دخولها وخروجها من الناحية
  // عشان مفيش منها حاجة على الشارع.
  if (V.sideEntry) {
    for (const az of [-2.4, -3.6]) {
      add(-cw / 2 + 0.5, 0.115, az, 2.4, 0.02, 0.18, C.yellow);
      add(-cw / 2 + 1.8, 0.115, az, 0.16, 0.02, 0.55, C.yellow);
    }
  } else {
    for (const ax of [-2.9, 2.9]) {
      add(ax, 0.115, -0.4, 0.18, 0.02, 2.4, C.yellow);
      add(ax, 0.115, -1.65, 0.55, 0.02, 0.16, C.yellow);
    }
  }

  // ---------- الكنوبي ----------
  G.box(0, under + 0.25, 0, cw, 0.5, cd, 0, C.white);
  const bandY = topY + fh / 2;
  G.box(0, bandY, cd / 2 - 0.14, cw, fh, 0.28, 0, V.brand);
  G.box(0, bandY, -cd / 2 + 0.14, cw, fh, 0.28, 0, V.brandDark);
  G.box(cw / 2 - 0.14, bandY, 0, 0.28, fh, cd, 0, V.brand);
  G.box(-cw / 2 + 0.14, bandY, 0, 0.28, fh, cd, 0, V.brandDark);
  G.box(0, under - 0.06, cd / 2 - 0.10, cw, 0.12, 0.3, 0, C.white);
  // اسم الماركة على وش الكنوبي (قبل الشارع ومن الضهر)
  // اللوحة بنسبة الأطلس بالظبط (8:1) وبنسبة 92% من ارتفاع الفاشيا → النص متوسّط
  const sw = Math.min(cw * 0.62, fh * 0.92 * 8), sh = sw / 8;
  sign(0, bandY, cd / 2 + 0.02, sw, sh, A.fascia, 0);
  sign(0, bandY, -cd / 2 - 0.02, sw, sh, A.fascia, Math.PI);
  // وحدات إضاءة غاطسة في باطن الكنوبي
  for (let ix = 0; ix < 3; ix++) {
    for (let iz = 0; iz < 2; iz++) {
      glow((ix - 1) * (cw / 3.4), under - 0.03, iz ? 1.7 : -1.9, cw / 5.4, 0.06, 0.5, [0.70, 0.66, 0.52]);
    }
  }
  // أعمدة
  // عمود الكنوبي الأمامي جوه السلاَب (مش على الأسفلت) — الكانوبي بيفضل بارز
  const colZ = V.cols === 6 ? [-2.7, 0.6] : [-2.6, 0.6];
  const colX = V.cols === 6 ? [-4.7, -1.6, 1.6, 4.7] : [-4.9, 4.9];
  for (const cx of colX) {
    for (const cz of colZ) {
      add(cx, under / 2, cz, V.colW, under, V.colW, V.brand);
      add(cx, under - 0.35, cz, V.colW + 0.06, 0.22, V.colW + 0.06, C.white);
      cols.push([cx, under / 2, cz, V.colW / 2 + 0.05, under / 2, V.colW / 2 + 0.05]);
    }
  }

  // ---------- جزر الطلمبات ----------
  const islandX = [-2.9, 2.9];
  const islLen = 4.4, iz0 = -1.2;      // الجزيرة كلها جوه السلاَب (آخرها عند الرصيف)
  for (let ii = 0; ii < 2; ii++) {
    const ix = islandX[ii];
    add(ix, 0.19, iz0, 1.35, 0.22, islLen, C.kerb);
    add(ix, 0.315, iz0, 1.39, 0.03, islLen + 0.04, C.yellow);
    for (const dz of [-2.2, -0.2]) {
      const pz = dz;
      add(ix, 0.97, pz, 0.62, 1.24, 0.52, C.white);
      add(ix, 1.69, pz, 0.66, 0.22, 0.56, V.brand);
      add(ix, 1.33, pz + 0.28, 0.40, 0.30, 0.05, C.dark);
      add(ix, 0.77, pz + 0.27, 0.34, 0.20, 0.04, C.steel);
      add(ix - 0.36, 1.20, pz, 0.06, 0.55, 0.10, C.black);
      add(ix + 0.36, 1.20, pz, 0.06, 0.55, 0.10, C.black);
      add(ix + 0.30, 0.97, pz + 0.22, 0.10, 0.16, 0.10, C.steel);
      cols.push([ix, 0.97, pz, 0.42, 0.72, 0.36]);
    }
    add(ix, under - 0.55, iz0, 0.06, 0.9, 0.06, C.steel);
    sign(ix, under - 1.15, iz0 + 0.04, 0.62, 0.62, ii ? A.plate2 : A.plate1, 0);
    sign(ix, under - 1.15, iz0 - 0.04, 0.62, 0.62, ii ? A.plate2 : A.plate1, Math.PI);
  }

  // ---------- الكشك ----------
  const shopW = V.shopW, shopD = 2.9, shopH = 3.0, shopZ = -cd / 2 - 1.5;
  add(0, shopH / 2 + 0.1, shopZ, shopW, shopH, shopD, V.shopCol);
  add(0, shopH + 0.35, shopZ + shopD / 2 - 0.05, shopW + 0.3, 0.7, 0.24, V.shopTrimCol);
  sign(0, shopH + 0.35, shopZ + shopD / 2 + 0.08, shopW * 0.86, 0.56, A.shop, 0);
  glow(0, 1.5, shopZ + shopD / 2 + 0.02, shopW - 1.1, 1.9, 0.06, [0.52, 0.47, 0.37]);
  add(-shopW / 2 + 0.35, 1.5, shopZ + shopD / 2 + 0.06, 0.5, 2.4, 0.1, V.shopTrimCol);
  add(shopW / 2 - 0.35, 1.5, shopZ + shopD / 2 + 0.06, 0.5, 2.4, 0.1, V.shopTrimCol);
  add(0, 2.55, shopZ + shopD / 2 + 0.75, shopW - 0.8, 0.08, 1.5, V.shopTrimCol);
  cols.push([0, shopH / 2 + 0.1, shopZ, shopW / 2, shopH / 2 + 0.1, shopD / 2]);
  // رف زيوت + جراكن
  add(-shopW / 2 - 0.35, 0.85, shopZ + 0.9, 0.5, 1.3, 1.9, [0.86, 0.84, 0.78]);
  for (let b = 0; b < 4; b++) add(-shopW / 2 - 0.35, 0.42 + b * 0.3, shopZ + 0.35, 0.56, 0.24, 0.3, b % 2 ? C.red : C.crate);
  sign(-shopW / 2 - 0.62, 2.15, shopZ + 0.9, 1.5, 0.5, A.oil, -Math.PI / 2);
  // تلاجة مياه
  add(shopW / 2 + 0.6, 0.95, shopZ + 1.5, 0.75, 1.8, 0.7, C.white);
  add(shopW / 2 + 0.6, 1.85, shopZ + 1.5, 0.77, 0.2, 0.72, [0.16, 0.42, 0.72]);

  // ---------- عمود الأسعار ----------
  const pyX = cw / 2 + 1.5, pyZ = -1.0;
  add(pyX, 0.4, pyZ, 1.5, 0.8, 1.0, C.concrete);
  add(pyX, 3.4, pyZ, 0.6, 5.2, 0.6, C.white);
  add(pyX, 7.35, pyZ, 2.5, 1.7, 0.42, V.brand);
  sign(pyX, 7.35, pyZ + 0.23, 2.3, 1.5, A.pylon, 0);
  sign(pyX, 7.35, pyZ - 0.23, 2.3, 1.5, A.pylon, Math.PI);
  add(pyX, 5.15, pyZ, 2.5, 2.6, 0.42, [0.06, 0.07, 0.09]);
  sign(pyX, 5.15, pyZ + 0.23, 2.3, 2.45, A.price, 0);
  sign(pyX, 5.15, pyZ - 0.23, 2.3, 2.45, A.price, Math.PI);
  cols.push([pyX, 3.4, pyZ, 0.5, 3.4, 0.4]);

  // ---------- هواء ----------
  add(-cw / 2 - 1.0, 0.7, -1.2, 0.6, 1.4, 0.45, [0.35, 0.55, 0.30]);
  sign(-cw / 2 - 1.0, 1.75, -1.2, 0.9, 0.45, A.air, 0);

  // ---------- أعمدة إضاءة ----------
  for (const lx of [-cw / 2 - 1.2, cw / 2 + 1.2]) {
    add(lx, 3.6, -cd / 2 + 1.0, 0.16, 7.2, 0.16, C.steel);
    add(lx, 7.2, -cd / 2 + 1.0, 0.55, 0.14, 0.3, C.steel);
    glow(lx, 7.05, -cd / 2 + 1.0, 0.5, 0.08, 0.26, [0.72, 0.68, 0.54]);
    cols.push([lx, 3.6, -cd / 2 + 1.0, 0.12, 3.6, 0.12]);
  }

  // ---------- تفاصيل مصرية ----------
  for (let ch = 0; ch < 2; ch++) {
    const cx2 = -1.9 + ch * 1.0, cz2 = shopZ + shopD / 2 + 1.5;
    add(cx2, 0.42, cz2, 0.42, 0.06, 0.42, ch ? C.crate : C.red);
    add(cx2, 0.65, cz2 - 0.19, 0.42, 0.42, 0.05, ch ? C.crate : C.red);
    add(cx2, 0.2, cz2, 0.06, 0.4, 0.06, C.dark);
  }
  // طقم كاوتش: كان أسود فاتح جدًا (كان بيبان مكعب أسود) — لونه أفتح وأكثر استدارة
  // (طقم الكاوتش اتشال — كان بيترندر أسود ومش مستاهل)
  for (let k = 0; k < 3; k++) {
    const kx = -2.2 + k * 1.6, kz = 0.55;
    G.cyl(kx, 0.12, kz, 0.22, 0.03, 0.55, 8, [0.85, 0.30, 0.10]);
    add(kx, 0.15, kz, 0.42, 0.04, 0.42, [0.85, 0.30, 0.10]);
  }
  G.cyl(islandX[0] - 0.55, 0.3, -1.0, 0.09, 0.09, 0.5, 8, C.red);
  if (V.key === 'navy') {
    add(-cw / 2 - 1.6, 0.75, -1.2, 1.2, 1.5, 1.0, [0.70, 0.66, 0.58]);
    sign(-cw / 2 - 1.6, 1.6, -1.2, 1.0, 0.5, A.tea, 0);
    cols.push([-cw / 2 - 1.6, 0.75, -1.2, 0.6, 0.75, 0.5]);
  }

  // سقف الكنوبي كولایدر (زي النسخة القديمة)
  cols.push([0, under + 0.25, 0, cw / 2, 0.25, cd / 2]);
}

// ---------- بناء كل المحطات ----------
// spots: [{x, z, yaw}] — yaw بيحوّل +Z المحلي ناحية الشارع
export function createStations(scene, spots, opts) {
  opts = opts || {};
  const solid = new Geo(), glowG = new Geo();
  const matSolid = new StandardMaterial('stSolidMat', scene);
  matSolid.diffuseColor = new Color3(1, 1, 1);
  matSolid.specularColor = new Color3(0.05, 0.05, 0.05);
  matSolid.specularPower = 24;
  const matGlow = new StandardMaterial('stGlowMat', scene);
  matGlow.diffuseColor = new Color3(1, 1, 1);
  matGlow.emissiveColor = new Color3(0.62, 0.60, 0.52);
  matGlow.disableLighting = true;
  matGlow.specularColor = new Color3(0, 0, 0);

  const list = [];
  let solidN = 0;
  const RAPIER = opts.RAPIER, world = opts.world;

  for (let i = 0; i < spots.length; i++) {
    const V = VARIANTS[i % VARIANTS.length];
    const A = makeAtlas(scene, V);
    const out = { solid: new Geo(), glow: new Geo(), signs: new Geo(), cols: [] };
    buildStation(V, A, out);
    const S = spots[i];
    const cs = Math.cos(S.yaw), sn = Math.sin(S.yaw);
    const bake = (src, dst) => {
      const base = dst.v;
      for (let k = 0; k < src.v; k++) {
        const lx = src.p[k * 3], ly = src.p[k * 3 + 1], lz = src.p[k * 3 + 2];
        dst.p.push(S.x + lx * cs + lz * sn, ly, S.z - lx * sn + lz * cs);
        const nx = src.n[k * 3], ny = src.n[k * 3 + 1], nz = src.n[k * 3 + 2];
        dst.n.push(nx * cs + nz * sn, ny, -nx * sn + nz * cs);
        dst.u.push(src.u[k * 2], src.u[k * 2 + 1]);
        dst.c.push(src.c[k * 4], src.c[k * 4 + 1], src.c[k * 4 + 2], src.c[k * 4 + 3]);
      }
      for (let k = 0; k < src.i.length; k++) dst.i.push(src.i[k] + base);
      dst.v += src.v;
    };
    bake(out.solid, solid);
    bake(out.glow, glowG);

    // لافتات المحطة: ميش لوحده على أطلس ماركتها
    const sMesh = out.signs.build('stSigns' + i, scene, (() => {
      const m = new StandardMaterial('stSignMat' + i, scene);
      m.diffuseTexture = A.tex;
      m.emissiveTexture = A.tex;
      m.emissiveColor = new Color3(0.55, 0.55, 0.55);
      m.specularColor = new Color3(0, 0, 0);
      /* b335: كانت بتعرض النص مرايا من ضهرها — بقى وش واحد مقروء */
      m.backFaceCulling = true;
      return m;
    })(), false);
    // لافتات المحطة اتكتبت في إحداثيات محلية — بنحطها في مكانها بدوران المحطة
    if (sMesh) {
      sMesh.position.set(S.x, 0, S.z);
      sMesh.rotation.y = S.yaw;
      sMesh.freezeWorldMatrix();
    }

    // كولايدرات: كل الأوضاع هنا مضاعفات ٩٠° فالمحاور بتتبدل بالظبط
    const swap = Math.abs(sn) > 0.5;
    for (const c of out.cols) {
      const wx = S.x + c[0] * cs + c[2] * sn;
      const wz = S.z - c[0] * sn + c[2] * cs;
      const hx = swap ? c[5] : c[3], hz = swap ? c[3] : c[5];
      /* b609 (المالك/مينا): كوليدر المحطة كان داخل في الأسفلت والعربية بتتزنق فيه.
         بقى بيتقصّ على ممرات الشوارع زي البلوكات؛ ولو مفيش حاجة تفضل منه، مش بيتعمل. */
      let bx0 = wx - hx, bx1 = wx + hx, bz0 = wz - hz, bz1 = wz + hz;
      if (opts.clipRect) {
        const r = opts.clipRect(bx0, bx1, bz0, bz1);
        if (!r) { continue; }
        bx0 = r[0]; bx1 = r[1]; bz0 = r[2]; bz1 = r[3];
      }
      const chx = (bx1 - bx0) / 2, chz = (bz1 - bz0) / 2;
      if (chx < 0.3 || chz < 0.3) continue;
      if (RAPIER && world) {
        const rb = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation((bx0 + bx1) / 2, c[1], (bz0 + bz1) / 2));
        const col = world.createCollider(RAPIER.ColliderDesc.cuboid(chx, c[4], chz).setFriction(0.7), rb);
        if (opts.colliderNames) opts.colliderNames.set(col.handle, 'fuel station ' + (i + 1));
      }
      solidN++;
    }
    list.push({ x: S.x, z: S.z, yaw: S.yaw, variant: V.key });
  }

  const solidMesh = solid.build('stSolid', scene, matSolid);
  const glowMesh = glowG.build('stGlow', scene, matGlow);
  if (solidMesh) { solidMesh.freezeWorldMatrix(); }
  if (glowMesh) { glowMesh.freezeWorldMatrix(); }

  return { list, solidN, solidMesh, glowMesh };
}
