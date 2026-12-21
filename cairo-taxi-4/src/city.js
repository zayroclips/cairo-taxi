// مدينة القاهرة — شبكة إجرائية: ١١ شارع طول + ١١ شارع عرض (~١.٠×١.٠ كم)
// ١٠٠ بلوك، ١٢ archetype مباني بالـinstancing، كل التفاصيل مدمجة أو على أطلس واحد.
// الأسماء حقيقية من القاهرة (نص فقط، بدون شعارات أو أصول محمية)
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import { Vector3, Vector4, Matrix, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { asphaltTex, concreteTex, facadeTex, shopSignAtlasTex, billboardTex, museumTex, egyptFlagTex, kioskTex, kerbTex, streetPlateAtlasTex, shopSignTex, streetPavementTex, streetShopWindows, lineWearTex } from './tex.js';
import { installCityAssets } from './city-assets.js';

// ---------- الشبكة ----------
export const GRID = { n: 11, sp: 90, g0: -450, edge: 470 };
const gx = (i) => GRID.g0 + i * GRID.sp;
const gz = (j) => GRID.g0 + j * GRID.sp;

// شوارع طول (محور z، x ثابت) من الغرب للشرق — أول واحد كورنيش النيل
const NS_DEF = [
  { ar: 'كورنيش النيل',        en: 'Nile Corniche',    w: 24 },
  { ar: 'شارع 26 يوليو',        en: '26 July Street',        w: 20 },
  { ar: 'شارع عبد الخالق ثروت', en: 'Abdel Khaleq Tharwat Street',       w: 16 },
  { ar: 'شارع شريف',            en: 'Sherif Street',        w: 16 },
  { ar: 'شارع طلعت حرب',        en: 'Talaat Harb Street',   w: 16 },
  { ar: 'شارع قصر النيل',       en: 'Qasr El Nil',   w: 24 },
  { ar: 'شارع التحرير',         en: 'El Tahrir Street',     w: 20 },
  { ar: 'شارع محمد محمود',      en: 'Mohamed Mahmoud Street', w: 16 },
  { ar: 'شارع الشيخ ريحان',     en: 'Sheikh Rihan Street',  w: 16 },
  { ar: 'شارع بورسعيد',         en: 'Port Said Street',     w: 20 },
  { ar: 'شارع رمسيس',           en: 'Ramses Street',       w: 24 }
];
// شوارع عرض (محور x، z ثابت) من الشمال للجنوب
const EW_DEF = [
  { ar: 'شارع الجلاء',      en: 'El Galaa Street',     w: 24 },
  { ar: 'شارع الجمهورية',   en: 'El Gomhoreya Street',   w: 20 },
  { ar: 'شارع الألفي',      en: 'El Alfy Street',     w: 16 },
  { ar: 'شارع عماد الدين',  en: 'Emad El Din Street', w: 16 },
  { ar: 'شارع البستان',     en: 'El Bostan Street',   w: 16 },
  { ar: 'شارع عبد العزيز',  en: 'Abdel Aziz Street',  w: 24 },
  { ar: 'شارع محمد علي',    en: 'Mohamed Ali Street', w: 20 },
  { ar: 'شارع الخليفة',     en: 'El Khalifa Street',  w: 16 },
  { ar: 'شارع الفجالة',     en: 'El Fagala Street',   w: 16 },
  { ar: 'شارع الجيش',       en: 'El Geish Street',     w: 20 },
  { ar: 'شارع أحمد ماهر',   en: 'Ahmed Maher Street', w: 24 }
];

export const STREETS = [];
NS_DEF.forEach((d, i) => STREETS.push({ id: 'ns' + i, ar: d.ar, en: d.en, axis: 'z', c: gx(i), w: d.w, from: -GRID.edge, to: GRID.edge, major: d.w >= 20, idx: i }));
EW_DEF.forEach((d, j) => STREETS.push({ id: 'ew' + j, ar: d.ar, en: d.en, axis: 'x', c: gz(j), w: d.w, from: -GRID.edge, to: GRID.edge, major: d.w >= 20, idx: j }));

const wNS = (i) => NS_DEF[i].w;
const wEW = (j) => EW_DEF[j].w;

// ميدان التحرير: ٢×٢ بلوك في نص المدينة، الجزيرة في النص
export const SQUARE = {
  x0: gx(5) + 14, x1: gx(7) - 14,
  z0: gz(5) + 14, z1: gz(7) - 14,
  cx: (gx(5) + gx(7)) / 2, cz: (gz(5) + gz(7)) / 2
};
// حدود العالم: النيل غرب (x < -462) والمدينة لحد ٤٧٠
export const AREA = { x0: -545, x1: 470, z0: -470, z1: 470 };
const NILE_X = -462;

export function streetAt(x, z) {
  let best = null, bd = 1e9;
  for (const s of STREETS) {
    if (s.axis === 'z') {
      if (z > s.from && z < s.to) {
        const d = Math.abs(x - s.c);
        if (d < s.w / 2 + 7 && d < bd) { bd = d; best = s; }
      }
    } else {
      if (x > s.from && x < s.to) {
        const d = Math.abs(z - s.c);
        if (d < s.w / 2 + 7 && d < bd) { bd = d; best = s; }
      }
    }
  }
  if (best) return best;
  if (x > SQUARE.x0 && x < SQUARE.x1 && z > SQUARE.z0 && z < SQUARE.z1)
    return { id: 'tahrirSq', ar: 'ميدان التحرير', en: 'Tahrir Square' };
  if (x < NILE_X) return { id: 'nile', ar: 'كورنيش النيل', en: 'Nile Corniche' };
  return { id: 'downtown', ar: 'وسط البلد', en: 'Downtown Cairo' };
}

// ---------- محلات بأسماء مصرية حقيقية ----------
export const SHOPS = [
  // b312: مفيش أي اسم علم على أي لافتة — النوع + سطر وصفي بس.
  // كانت هنا ١٠ علامات تجارية حقيقية قاهرة، اتشالت كلها.
  { ar:'صيدلية',        sub:'الوصفة والعلاج',   en:'PHARMACY',        bg:'#0f3f6b', accent:'#7ec8ff' },
  { ar:'كشري',          sub:'أكلة مصرية',       en:'KOSHARY',         bg:'#7a1f1f', accent:'#f2c14e' },
  { ar:'فول وطعمية',    sub:'فطار من 6 الصبح',  en:'FOUL & TAAMEEYA', bg:'#4a2c10', accent:'#ffc247' },
  { ar:'مخبز بلدي',     sub:'عيش طازة',         en:'BALADI BAKERY',   bg:'#5b3a16', accent:'#f0d08a' },
  { ar:'بقالة',         sub:'توصيل للبيت',      en:'GROCERY',         bg:'#123a3a', accent:'#6fe0d0' },
  { ar:'سوبر ماركت',    sub:'مفتوح 24 ساعة',    en:'SUPERMARKET',     bg:'#0d3350', accent:'#8fd3ff' },
  { ar:'موبايلات',      sub:'أجهزة وشواحن',     en:'MOBILES',         bg:'#101a3a', accent:'#7aa8ff' },
  { ar:'صيانة موبايلات',sub:'شاشة وبطارية',     en:'MOBILE REPAIR',   bg:'#1c2b1c', accent:'#a8e06a' },
  { ar:'عصير قصب',      sub:'طازة على الطريق',  en:'SUGAR CANE',      bg:'#1f4a1a', accent:'#9ee36b' },
  { ar:'قهوة',          sub:'تركي وفرنساوي',    en:'COFFEE',          bg:'#1d3b2a', accent:'#d4af37' },
  { ar:'مطعم',          sub:'أكل بيتي',         en:'RESTAURANT',      bg:'#33200e', accent:'#ffcf7a' },
  { ar:'جزارة',         sub:'لحمة طازة',        en:'BUTCHER',         bg:'#5a1a1a', accent:'#ff9a8a' },
  { ar:'مكتبة',         sub:'أدوات مدرسية',     en:'STATIONERY',      bg:'#2a2340', accent:'#c9a7ff' },
  { ar:'كوافير',        sub:'حلاقة وتهذيب',     en:'BARBER',          bg:'#2b1436', accent:'#ff9ae0' },
  { ar:'ورشة نجارة',    sub:'تفصيل موبيليا',    en:'CARPENTRY',       bg:'#3a2a14', accent:'#d9b478' },
  { ar:'حلواني',        sub:'شرقي وغربي',       en:'SWEETS',          bg:'#4a1020', accent:'#ffd0a0' },
  { ar:'تكييفات',       sub:'تركيب وشحن فريون', en:'AIR CONDITIONING',bg:'#0e2a45', accent:'#8fd3ff' },
  { ar:'سينما',         sub:'العرض الساعة 8',   en:'CINEMA',          bg:'#1a1a1a', accent:'#ff5a4a' },
  { ar:'ملابس',         sub:'مقاسات كبيرة',     en:'CLOTHING',        bg:'#3a1d24', accent:'#e8c07d' },
  { ar:'أدوات منزلية',  sub:'كل حاجة للبيت',    en:'HOUSEHOLD',       bg:'#2c4a1e', accent:'#e0b64a' }
];
const BILLBOARDS = [
  { ar:'كشري بلدي', sub:'أكلة مصرية على الطريق', bg:'#b3261e', tag:'التوصيل متاح' },
  { ar:'مياه نقية', sub:'برادة مياه في كل شارع', bg:'#0b5d8a', tag:'توصيل لحد البيت' },
  { ar:'اتعلم سواقة', sub:'مدرسة القاهرة للسواقة', bg:'#1f6b3a', tag:'خصم للمجموعات' },
  { ar:'صيانة تكييفات', sub:'تركيب وتمديد وشحن فريون', bg:'#2a3d8f', tag:'خدمة 24 ساعة' },
  { ar:'عصير قصب طازة', sub:'كوباية على الطريق', bg:'#2f7a1f', tag:'2 جنيه بس' },
  { ar:'مشويات وكبدة', sub:'فطار مصري أصلي', bg:'#8a3a12', tag:'من 6 الصبح' }
];

// ---------- أدوات ----------
const _matCache = new Map();
function mat(name, scene, tex, opt = {}) {
  const key = name.replace(/\d+$/, '') + '|' + (tex ? tex.uniqueId : '') + '|' + JSON.stringify(opt);
  const hit = _matCache.get(key);
  if (hit && hit.getScene() === scene) return hit;
  const m = new PBRMaterial(name, scene);
  _matCache.set(key, m);
  m.albedoTexture = tex || null;
  m.metallic = opt.metallic ?? 0.02;
  m.roughness = opt.roughness ?? 0.85;
  m.environmentIntensity = opt.env ?? 0.9;
  if (opt.color) m.albedoColor = Color3.FromHexString(opt.color);
  if (opt.emissive) { m.emissiveColor = Color3.FromHexString(opt.emissive); m.emissiveIntensity = opt.emissiveIntensity ?? 1; }
  m.backFaceCulling = opt.cull ?? true;
  return m;
}

// مستطيل أفقي (أرضية/أسفلت) — كلهم في mesh واحد
function floorMesh(name, rects, material, scene, root) {
  const n = rects.length;
  const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8);
  const idx = new Uint32Array(n * 6);
  let p = 0, nn = 0, u = 0, q = 0;
  for (let k = 0; k < n; k++) {
    const r = rects[k];
    const hw = r.w / 2, hd = r.d / 2;
    const x0 = r.x - hw, x1 = r.x + hw, z0 = r.z - hd, z1 = r.z + hd, y = r.y;
    const us = r.u || 1, vs = r.v || 1;
    const vx = [x0, x1, x1, x0], vz = [z0, z0, z1, z1];
    const tu = r.swap ? [0,0,us,us] : [0,us,us,0], tv = r.swap ? [0,vs,vs,0] : [0,0,vs,vs];
    for (let i = 0; i < 4; i++) {
      pos[p++] = vx[i]; pos[p++] = y; pos[p++] = vz[i];
      nor[nn++] = 0; nor[nn++] = 1; nor[nn++] = 0;
      uv[u++] = tu[i]; uv[u++] = tv[i];
    }
    idx[q++] = k * 4; idx[q++] = k * 4 + 1; idx[q++] = k * 4 + 2;
    idx[q++] = k * 4; idx[q++] = k * 4 + 2; idx[q++] = k * 4 + 3;
  }
  return _mkMesh(name, pos, nor, uv, idx, material, scene, root);
}

// مستطيل رأسي واقف (لافتة/واجهة) — كلهم في mesh واحد
function wallMesh(name, quads, material, scene, root) {
  const n = quads.length;
  const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8);
  const idx = new Uint32Array(n * 6);
  let p = 0, nn = 0, u = 0, q = 0;
  for (let k = 0; k < n; k++) {
    const s = quads[k];
    const c = Math.cos(s.yaw || 0), sn = Math.sin(s.yaw || 0);
    const hw = s.w / 2, hh = s.h / 2;
    const lx = [-hw, hw, hw, -hw], ly = [hh, hh, -hh, -hh];
    const tu = [s.u0, s.u1, s.u1, s.u0], tv = [s.v0, s.v0, s.v1, s.v1];
    for (let i = 0; i < 4; i++) {
      pos[p++] = s.x + lx[i] * c; pos[p++] = s.y + ly[i]; pos[p++] = s.z - lx[i] * sn;
      nor[nn++] = sn; nor[nn++] = 0; nor[nn++] = c;
      uv[u++] = tu[i]; uv[u++] = tv[i];
    }
    idx[q++] = k*4; idx[q++] = k*4+(s.streetFacing?1:2); idx[q++] = k*4+(s.streetFacing?2:1);
    idx[q++] = k*4; idx[q++] = k*4+(s.streetFacing?2:3); idx[q++] = k*4+(s.streetFacing?3:2);
  }
  return _mkMesh(name, pos, nor, uv, idx, material, scene, root);
}

function _mkMesh(name, pos, nor, uv, idx, material, scene, root) {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = idx;
  vd.applyToMesh(m, false);
  m.material = material;
  m.parent = root;
  m.isPickable = false;
  m.receiveShadows = true;
  return m;
}

// instancing رفيع: mesh واحد لكل archetype وكل النسخ في draw call واحد
function addInst(map, id, mtx, col) {
  let o = map.get(id);
  if (!o) { o = { list: [], cols: null }; map.set(id, o); }
  o.list.push(mtx);
  if (col) { if (!o.cols) o.cols = []; o.cols.push(col); }
}
/* b453: LOD بالمسافة. المشكلة: كل مجموعة نسخها في بَفر واحد (thin instances) ومفيش
   setEnabled لنسخة واحدة. الحل: نعيد بناء البَفر بالنسخ اللي جوه المدى بس — وبنعمل
   ده لما اللاعب يتحرك ٢٠ متر، مش كل فريم، فالتكلفة ~٠٫٣ مللي كل شوية ورفع واحد للـGPU
   كل ٢٠ متر. مفيش نسخ جديدة ومفيش هندسة جديدة: اللي قريب زي ما هو بالحرف. */
const LOD_GROUPS = [];
const LOD_DIST = { acUnit: 70, tlPostU: 80, lampPostU: 85, roofDishes: 70, palmFronds: 70, barrier_steel: 70, barrier_stripe: 70, trM: 90, trafficDetail: 100, cornicheRail: 70 };
let lodPX = 1e9, lodPZ = 1e9;
export function updateCityLOD(px, pz) {
  if (!LOD_GROUPS.length) return null;
  const mvx = px - lodPX, mvz = pz - lodPZ;
  if (mvx * mvx + mvz * mvz < 400) return null;   // أقل من ٢٠ متر = مش محتاج إعادة بناء
  lodPX = px; lodPZ = pz;
  let kept = 0, total = 0;
  for (const g of LOD_GROUPS) {
    let k = 0;
    const list = g.list, buf = g.buf, n = list.length;
    for (let i = 0; i < n; i++) {
      const m = list[i], a = m.m;
      const dx = a[12] - px, dz = a[14] - pz;
      if (dx * dx + dz * dz > g.d2) continue;
      m.copyToArray(buf, k * 16);
      k++;
    }
    total += n; kept += k;
    if (k !== g.on) {
      g.on = k;
      g.mesh.thinInstanceSetBuffer('matrix', buf.subarray(0, k * 16), 16, false);
      g.mesh.thinInstanceRefreshBoundingInfo();
    }
  }
  return { kept, total };
}

function flushInst(map, meshes) {
  for (const [id, o] of map) {
    const mesh = meshes.get(id);
    if (!mesh || !o.list.length) continue;
    const buf = new Float32Array(o.list.length * 16);
    for (let i = 0; i < o.list.length; i++) o.list[i].copyToArray(buf, i * 16);
    mesh.thinInstanceSetBuffer('matrix', buf, 16, true);
    /* b453: تسجيل المجموعة لـLOD بالمسافة — نفس النسخ ونفس الأماكن، بس اللي بعيد
       بيتشال من بَفر الرسم. المجموعات اللي ليها لون لكل نسخة بتتساب (اللون لازم
       يتحرك مع المصفوفة). */
    const nm = mesh.name || '';
    let ld = 0;
    for (const k in LOD_DIST) { if (nm.indexOf(k) === 0) { ld = LOD_DIST[k]; break; } }
    if (ld && !o.cols) LOD_GROUPS.push({ mesh, list: o.list, buf, d2: ld * ld, n: o.list.length, on: -1 });
    // لون لكل نسخة: نفس الـdraw call، صفر ميشات زيادة — بس كل عمارة بدرجة
    // مختلفة بدل ما الشكل الواحد يتكرر بنفس اللون في الشارع
    if (o.cols && o.cols.length === o.list.length) {
      const cb = new Float32Array(o.list.length * 4);
      for (let i = 0; i < o.cols.length; i++) {
        const c = o.cols[i];
        cb[i * 4] = c[0]; cb[i * 4 + 1] = c[1]; cb[i * 4 + 2] = c[2]; cb[i * 4 + 3] = 1;
      }
      mesh.thinInstanceSetBuffer('color', cb, 4, true);
    }
    mesh.thinInstanceRefreshBoundingInfo();
  }
}

// درجة لون لكل مبنى على حدة — hash من موضعه في الشبكة، مش من مولّد الحظ،
// عشان الخريطة تفضل هي هي بالحرف
// ألوان القاهرة: رملي، أوكر (أصفر ترابي)، طوبي باهت، رمادي فاتح، وأبيض مائل.
// مضروبة في درجة الواجهة الأصلية بتاعة كل شكل، فالنتيجة مبنى مبنى مختلف
// لكن نفس المبنى بنفس اللون في كل تحميل (hash من موضعه، مفيش عشوائية وقت التشغيل).
const TINTS = [
  [1.06, 1.00, 0.90],
  [1.10, 0.97, 0.80],
  [1.02, 0.88, 0.82],
  [0.97, 0.99, 1.03],
  [1.12, 1.12, 1.10]
];
function tintFor(i, j, c, r2) {
  const h = (i * 131 + j * 37 + c * 11 + r2 * 7 + 5) % 997;
  const base = TINTS[h % TINTS.length];
  const jitter = 0.94 + ((Math.floor(h / 7) % 100) / 100) * 0.14;
  return [base[0] * jitter, base[1] * jitter, base[2] * jitter];
}

// مولّد عشوائي ثابت (نفس المدينة كل مرة)
function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------- البلوكات ----------
function blockRect(i, j) {
  return {
    x0: gx(i) + wNS(i) / 2, x1: gx(i + 1) - wNS(i + 1) / 2,
    z0: gz(j) + wEW(j) / 2, z1: gz(j + 1) - wEW(j + 1) / 2
  };
}
// بلوكات مش هتتبني: الميدان (٢×٢) + المتحف + المجمع
function blockSkip(i, j) {
  if (i >= 5 && i <= 6 && j >= 5 && j <= 6) return 'square';
  if (i === 5 && j === 4) return 'museum';
  if (i === 5 && j === 7) return 'mogamma';
  return null;
}

// ---------- الـ12 archetype ----------
// كل واحد geometry واحد بسيط (٤-١٢ بدائي مدمجين)، بيتنسخ بالـinstancing
const ARCH = [
  { id: 'apt',    w: 26, d: 22, h: 20, floors: 6, bays: 5, seed: 11, balcony: true, grille: true },
  { id: 'apt2',   w: 22, d: 20, h: 17, floors: 5, bays: 4, seed: 23, balcony: true, grille: true },
  { id: 'old',    w: 30, d: 24, h: 16, floors: 4, bays: 7, seed: 31, cornice: true, grille: true },
  { id: 'tower',  w: 20, d: 20, h: 34, floors: 10, bays: 4, seed: 47, fins: true },
  { id: 'glass',  w: 24, d: 24, h: 28, floors: 8, bays: 6, seed: 59 },
  { id: 'low',    w: 30, d: 18, h: 11, floors: 3, bays: 8, seed: 67 },
  { id: 'gov',    w: 38, d: 26, h: 21, floors: 6, bays: 9, seed: 71, cornice: true },
  { id: 'arcade', w: 28, d: 22, h: 18, floors: 5, bays: 6, seed: 83, arcade: true },
  { id: 'narrow', w: 13, d: 24, h: 14, floors: 4, bays: 3, seed: 97, balcony: true, grille: true },
  { id: 'tank',   w: 24, d: 22, h: 17, floors: 5, bays: 5, seed: 103, balcony: true, grille: true },
  { id: 'water',  w: 22, d: 22, h: 32, floors: 9, bays: 5, seed: 113, balcony: true },
  { id: 'shop3',  w: 26, d: 20, h: 13, floors: 4, bays: 6, seed: 127, cornice: true, grille: true }
];

function buildArchetype(scene, a, material, mobile) {
  const f = new Vector4(0, 0, 1, 1);
  const flat = new Vector4(0.5, 0.02, 0.54, 0.05);   // بقعة لون سادة من الواجهة
  const parts = [];
  const body = MeshBuilder.CreateBox('b_' + a.id, {
    width: a.w, height: a.h, depth: a.d,
    faceUV: [f, f, f, f, flat, flat]
  }, scene);
  body.position.y = a.h / 2;
  parts.push(body);
  const flatBox = (w, h, d, x, y, z) => {
    const b = MeshBuilder.CreateBox('x', { width: w, height: h, depth: d, faceUV: [flat, flat, flat, flat, flat, flat] }, scene);
    b.position.set(x, y, z);
    parts.push(b);
  };
  if (a.cornice) {
    flatBox(a.w + 1.2, 0.7, a.d + 1.2, 0, a.h - 0.15, 0);
    if(!mobile)flatBox(a.w + 0.5, 0.35, a.d + 0.5, 0, a.h * 0.62, 0);
  }
  if (a.balcony) {
    const fl = Math.max(2, Math.floor(a.floors * 0.7));
    for (let k = 1; k <= fl; k += mobile ? 3 : 1) {
      const y = (a.h / a.floors) * k + 0.2;
      flatBox(a.w * 0.94, 0.28, 1.1, 0, y, a.d / 2 + 0.55);
      flatBox(a.w * 0.94, 0.9, 0.12, 0, y + 0.55, a.d / 2 + 1.05);
      // b316: عمودين بيقفلوا البلكونة من الجناب — البلكونة بقت صندوق مش لوح
      flatBox(0.12, 0.9, 1.0, -a.w * 0.47, y + 0.55, a.d / 2 + 0.55);
      flatBox(0.12, 0.9, 1.0, a.w * 0.47, y + 0.55, a.d / 2 + 0.55);
      // حبل غسيل على بلكونة من كل اتنين (قضيب رفيع فوق السور)
      if (!mobile && (k & 1) === 0) flatBox(a.w * 0.7, 0.045, 0.045, 0, y + 1.5, a.d / 2 + 0.85);
    }
  }
  // b316: حديد على الشبابيك — ٣ قضايا رأسية + إطار، على الدور الأول والتاني بس
  // (كلها جوّه نفس الميش المدمج، فمفيش أي draw call زيادة)
  if (a.grille) {
    // حديد الشبابيك: quads مسطحة (٤ رؤوس للقضيب) مش صناديق (٢٤ رؤوس) —
    // نفس المنظر من الشارع بـ١/٦ من الرؤوس، والميش لسه واحد مدمج
    const bays = Math.max(2, Math.round(a.bays));
    const bw = a.w / bays;
    const gf = mobile ? 1 : Math.min(2, Math.max(1, a.floors - 2));
    const gp = [], gi = [], gu = [];
    const zf = a.d / 2 + 0.04;
    const quad = (x0, y0, x1, y1) => {
      const n = gp.length / 3;
      gp.push(x0, y0, zf, x1, y0, zf, x1, y1, zf, x0, y1, zf);
      for (let q = 0; q < 4; q++) gu.push(0.52, 0.035);
      gi.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    for (let f = 1; f <= gf; f++) {
      const y = (a.h / a.floors) * f + (a.h / a.floors) * 0.45;
      for (let k = 0; k < bays; k++) {
        const x = -a.w / 2 + (k + 0.5) * bw;
        const gw = Math.min(bw * 0.55, 1.5);
        quad(x - gw / 2, y + 0.60, x + gw / 2, y + 0.66);
        quad(x - gw / 2, y - 0.66, x + gw / 2, y - 0.60);
        for (let b = 0; b < 3; b++) {
          const bx = x - gw / 2 + (b + 0.5) * (gw / 3);
          quad(bx - 0.02, y - 0.62, bx + 0.02, y + 0.62);
        }
      }
    }
    if (gp.length) {
      const gm = new Mesh('grille_' + a.id, scene);
      const vd = new VertexData(), nr = [];
      VertexData.ComputeNormals(gp, gi, nr);
      vd.positions = gp; vd.indices = gi; vd.normals = nr; vd.uvs = gu;
      vd.applyToMesh(gm);
      parts.push(gm);
    }
  }
  if (a.arcade) {
    const n=mobile?3:Math.max(3,Math.round(a.w/5));
    for (let k = 0; k < n; k++) {
      const x = -a.w / 2 + (k + 0.5) * (a.w / n);
      const col = MeshBuilder.CreateCylinder('c', { height: 4.2, diameter: 1.0, tessellation: mobile?5:8 }, scene);
      col.position.set(x, 2.1, a.d / 2 - 0.4);
      parts.push(col);
    }
    flatBox(a.w, 0.6, a.d, 0, 4.5, 0);
  }
  if (a.fins && !mobile) {
    for (let k = 0; k < 4; k++) {
      const x = -a.w / 2 + (k + 0.5) * (a.w / 4);
      flatBox(0.5, a.h * 0.92, 0.7, x, a.h * 0.5, a.d / 2 + 0.3);
    }
  }
  const m = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
  m.material = material;
  m.isPickable = false;
  m.receiveShadows = true;
  return m;
}

export function buildCity(scene, q, opts = {}) {
  const root = new TransformNode('city', scene);
  const mobile = q.key === 'mobile';
  const shadowCasters = [];
  const signMats = [];
  let trafficLights = null;
  const glowMeshes = [];
  const BLOCKS = [];
  const colliders = [];
  /* b1006 (المالك): الشارع كان بيبان «صاج مضلع» — خطوط طولية متكررة. السبب مش
     البقع الكبيرة (اتصلحت في b966) ولا الشبكة (١٠م) — السبب إن تكستشر الأسفلت كان
     بيطلع ٢٥٦ بكسل على المستويات الخفيفة، مع aniso ٤ وalbido بيدبّغه بيج فاتح.
     التكرار بقى ٨ م (زي ما فريق المدينة طلب)، والتكستشر ١٠٢٤ في كل المستويات،
     وaniso ٨، والصبغة البيج اتشالت (كانت بتخلي الأسفلت رمادي فاتح). */
  const TILE = 4;   // b1059: الأسفلت الحقيقى من الحزمة بيتكرر كل 4.0 م (كان 8 مع التكسترة الإجرائية)

  // ---------- مواد ----------
  /* b1059 (الإدارة): الأرضية كانت تكسترة إجرائية رمادية = «رمادى مصمت» فى اللقطات.
     بقت صورة أسفلت حقيقية من حزمة المدينة، مع نفس التكسترة الإجرائية كخطة بديلة لو الملف مانزلش. */
  function groundPhoto(file, u, v) {
    const t = new Texture(file, scene, false, false);
    t.uScale = u; t.vScale = v;
    t.onError = () => { try { t.dispose(); } catch (e) {} };
    return t;
  }
  /* b1125: سويتش اختبار دائم — `?notex=1` بيخلّى مسار التكستشر غلط قصدًا،
     عشان اختبار الـfallback ما يعتمدش على نت وحش. */
  const NOTEX = (() => { try { return /(?:^|[?&])notex=1/.test(location.search); } catch (e) { return false; } })();
  const asphalt = groundPhoto(NOTEX ? 'assets/ground/__missing__.jpg' : 'assets/ground/asphalt_albedo.jpg', 1, 1);
  try { asphalt.anisotropicFilteringLevel = 8; } catch (e) {}
  const asphaltFallback = asphaltTex(scene, 1024);
  try { asphalt.anisotropicFilteringLevel = 8; } catch (e) {}
  /* b1126 (الإدارة): **إصلاح بالعكس** — بدل ما نستنى الفشل ونصلّح بعده (والكولباك
     مش بيوصل أصلًا)، بنبدأ باللون الآمن **من الأول**، والتكستشر بيتحط **لما ينجح**.
     النتيجة: مفيش حالة ممكن تطلع فيها المربعات الحمرا×السودا، ومفيش اعتماد على onError. */
  const roadMat = mat('roadMat', scene, null, { roughness: 0.92, metallic: 0 });
  roadMat.albedoColor = Color3.FromHexString('#4a4a4d');   // رمادى أسفلت = الحالة الافتراضية
  try {
    asphalt.onLoadObservable.add(() => {
      try { roadMat.albedoTexture = asphalt; roadMat.albedoColor = Color3.FromHexString('#f6f4f0'); } catch (e) {}
    });
  } catch (e) {}
  // b-real1: الأسفلت في القاهرة مش رمادي أزرق — بيتشبّع شمس وتراب. التلوين بيتحط فوق التكستشر.
  roadMat.backFaceCulling = false;
  const paving = concreteTex(scene, q.texSize >= 512 ? 512 : 256);
  const paveMat = mat('paveMat', scene, paving, { roughness: 1.0, metallic: 0.0, env: 0.22 });
  paveMat.backFaceCulling = false;
  const groundTex = concreteTex(scene, 256);
  const groundMat = mat('groundMat', scene, groundTex, { roughness: 1.0, metallic: 0.0, env: 0.18 });
  groundMat.backFaceCulling = false;
  const lineMat = new StandardMaterial('lineMat', scene);
  /* b957: ?lines=1 بيشغّل دهان الطريق الصح (شريط بمنتصف التكستشر بحواف شفافة)
     بدل البلاطة الرمادية المصمتة. الافتراضي لسه القديم لحد ما يتقارن. */
  /* b960 (الإدارة): دهان الطريق الجديد بقى الافتراضي — ?lines=0 بيرجّع القديم للمقارنة. */
  const LINES_ON = (() => { try { return new URLSearchParams(location.search).get('lines') !== '0'; } catch (e) { return true; } })();
  lineMat.diffuseTexture = lineWearTex(scene, LINES_ON ? 256 : 128, LINES_ON);
  if (LINES_ON) {
    try {
      lineMat.useAlphaFromDiffuseTexture = true;
      lineMat.transparencyMode = 1;         // ALPHATEST: بدون فرز ولا مشاكل عمق
      lineMat.alphaCutOff = 0.28;
      lineMat.diffuseTexture.anisotropicFilteringLevel = 4;
    } catch (e) {}
  }
  lineMat.diffuseColor = new Color3(0.93, 0.93, 0.9); lineMat.emissiveColor = new Color3(0.22, 0.22, 0.2);
  lineMat.specularColor = new Color3(0, 0, 0);
  lineMat.backFaceCulling = false;
  lineMat.zOffset = -2;
  const glassMat = new StandardMaterial('glassFront', scene);
  glassMat.diffuseTexture = streetShopWindows(scene);
  glassMat.emissiveTexture = glassMat.diffuseTexture;
  glassMat.diffuseColor = new Color3(.79,.8,.82);
  glassMat.emissiveColor = new Color3(.39,.35,.30);
  glassMat.specularColor = new Color3(0.35, 0.35, 0.35);
  glassMat.backFaceCulling = false;

  // ---------- أرضية ----------
  // الأرضية شرق النيل بس — غربها مية النهر لحد آخر الخريطة
  const ground = floorMesh('ground', [{
    x: (NILE_X + AREA.x1 + 200) / 2, z: (AREA.z0 + AREA.z1) / 2,
    w: AREA.x1 + 200 - NILE_X, d: AREA.z1 - AREA.z0 + 200, y: -0.35, u: 120, v: 120
  }], groundMat, scene, root);
  ground.receiveShadows = true;

  // ---------- الأسفلت: قطع بين التقاطعات + مربع لكل تقاطع ----------
  const xe = [], ze = [];
  for (let i = 0; i <= 10; i++) xe.push([gx(i) - wNS(i) / 2, gx(i) + wNS(i) / 2]);
  for (let j = 0; j <= 10; j++) ze.push([gz(j) - wEW(j) / 2, gz(j) + wEW(j) / 2]);
  const roadRects = [];
  // غرب المدينة مية: أي أسفلت أو خط طريق لشارع عرض لازم يقف على ضفة النيل
  // (كان بيدخل ٨ متر في المية لأن حد الشارع -٤٧٠ والنهر بيبدأ من -٤٦٢)
  const WEST = Math.max(-GRID.edge, NILE_X);
  const EW_EAST = GRID.edge - 4;
  for (let i = 0; i < 11; i++) {
    const x = gx(i), w = wNS(i);
    let prev = -GRID.edge;
    for (let j = 0; j < 11; j++) {
      const a = prev, b = ze[j][0];
      if (b - a > 1) roadRects.push({ x, z: (a + b) / 2, w, d: b - a, y: 0.01, u: w / TILE, v: (b - a) / TILE });
      prev = ze[j][1];
    }
    if (GRID.edge - prev > 1) roadRects.push({ x, z: (prev + GRID.edge) / 2, w, d: GRID.edge - prev, y: 0.01, u: w / TILE, v: (GRID.edge - prev) / TILE });
  }
  for (let j = 0; j < 11; j++) {
    const z = gz(j), w = wEW(j);
    let prev = WEST;
    for (let i = 0; i < 11; i++) {
      const a = prev, b = xe[i][0];
      if (b - a > 1) roadRects.push({ x: (a + b) / 2, z, w: b - a, d: w, y: 0.01, u: (b - a) / TILE, v: w / TILE });
      prev = xe[i][1];
    }
    if (GRID.edge - prev > 1) roadRects.push({ x: (prev + GRID.edge) / 2, z, w: GRID.edge - prev, d: w, y: 0.01, u: (GRID.edge - prev) / TILE, v: w / TILE });
  }
  for (let i = 0; i < 11; i++) {
    for (let j = 0; j < 11; j++) {
      /* b960 (الإدارة): التقاطعات كانت على y=0.012 وشرق-غرب على y=0.01 — درجتين ارتفاع
         لنفس السطح = z-fighting ودرزات بتبان وأنت بتعدي بسرعة. المستطيلات مش متراكبة
         (الشرائح بتتقسم حوالين التقاطعات)، فالارتفاع بقى واحد. */
      roadRects.push({ x: gx(i), z: gz(j), w: wNS(i), d: wEW(j), y: 0.01, u: wNS(i) / TILE, v: wEW(j) / TILE });
    }
  }
  /* b973 (الإدارة): الأسفلت كان بيقف على ±٤٧٠ والـground (بلان رمادي) على −٠٫٣٥ — يعني
     اللاعب على الحاجز (±٤٥٧) بيشوف حرف نزول ٣٦ سم في نص الشارع. الأسفلت بُمدّ لـ±٤٩٢
     (حيث بتبدأ مباني السيلويت) عشان مفيش بلان فاضي ولا درجة نزول. صفر ميش جديد —
     نفس roadRects. غرب النيل مستثنى. */
  for (const sg of [1, -1]) {
    roadRects.push({ x: 0, z: sg * 481, w: 940, d: 22, y: 0.01, u: 940 / TILE, v: 22 / TILE });
    roadRects.push({ x: 481, z: 0, w: 22, d: 940, y: 0.01, u: 22 / TILE, v: 940 / TILE });
  }
  for (const sz of [1, -1]) {
    roadRects.push({ x: 481, z: sz * 481, w: 22, d: 22, y: 0.01, u: 22 / TILE, v: 22 / TILE });
  }
  const roads = floorMesh('roads', roadRects, roadMat, scene, root);
  roads.receiveShadows = true;

  // ---------- خطوط الطريق ----------
  const dashes = [];
  const zebra = [];   // b1117: شرايط المشاة وخطوط الوقوف بمادة مسطحة — مش تكستشر دهان الطريق
  for (let i = 0; i < 11; i++) {
    const x = gx(i), w = wNS(i);
    for (let z = -GRID.edge + 6; z < GRID.edge - 6; z += 9) {
      dashes.push({ x, z: z + 2, w: 0.3, d: 4.2, y: 0.012 });
    }
    for (const sgn of [-1, 1]) {
      dashes.push({ x: x + sgn * (w / 2 - 0.7), z: 0, w: 0.18, d: GRID.edge * 2 - 8, y: 0.012 });
    }
    /* b1016 (مينا): الشارع العريض (٢٠–٢٦ م) كان بيبان مساحة بيضا بخط في نصها —
       مفيش خطوط تقسيم حارات خالص. الحارة المصرية ~٣٫٦ م: بنقسم عرض الشارع على
       ٣٫٦ ونحط فاصل متقطع عند كل حد، على نفس شبكة الخطوط (صفر draw زيادة). */
    const lanes = Math.max(1, Math.floor(w / 3.6));
    for (let k = 1; k < lanes; k++) {
      for (const sgn of [-1, 1]) {
        const lx = x + sgn * (k * w / lanes);
        for (let z = -GRID.edge + 6; z < GRID.edge - 6; z += 9) dashes.push({ x: lx, z: z + 2, w: 0.16, d: 4.2, y: 0.012 });
      }
    }
  }
  for (let j = 0; j < 11; j++) {
    const z = gz(j), w = wEW(j);
    for (let x = WEST + 6; x < GRID.edge - 6; x += 9) {
      dashes.push({ x: x + 2, z, w: 4.2, d: 0.3, y: 0.012 });
    }
    for (const sgn of [-1, 1]) {
      dashes.push({ x: (WEST + EW_EAST) / 2, z: z + sgn * (w / 2 - 0.7), w: EW_EAST - WEST, d: 0.18, y: 0.012 });
    }
    const lanesEW = Math.max(1, Math.floor(w / 3.6));
    for (let k = 1; k < lanesEW; k++) {
      for (const sgn of [-1, 1]) {
        const lz = z + sgn * (k * w / lanesEW);
        for (let xx = WEST + 6; xx < GRID.edge - 6; xx += 9) dashes.push({ x: xx + 2, z: lz, w: 4.2, d: 0.16, y: 0.012 });
      }
    }
  }
  // ---------- خطوط عرض وخط وقوف عند كل تقاطع (نفس mesh الخطوط = صفر dc زيادة) ----------
  {
    const CN = 6, CD = 0.6, CG = 0.35, band = CN * CD + (CN - 1) * CG;
    for (let i = 0; i < 11; i++) {
      for (let j = 0; j < 11; j++) {
        const cx = gx(i), cz = gz(j), wns = wNS(i), wew = wEW(j);
        for (const sgn of [-1, 1]) {
          // معبر عبر شارع شمال-جنوب (شرايط بالعرض)
          const ez = cz + sgn * (wew / 2 + 0.8);
          if (Math.abs(ez + sgn * band) < GRID.edge - 2) {
            for (let k = 0; k < CN; k++) {
              zebra.push({ x: cx, z: ez + sgn * (CD / 2 + k * (CD + CG)), w: wns - 1.8, d: CD, y: 0.0125 });
            }
            zebra.push({ x: cx, z: ez + sgn * (band + 0.9), w: wns - 1.4, d: 0.4, y: 0.0125 });
          }
          // معبر عبر شارع شرق-غرب (شرايط بالطول)
          const ex = cx + sgn * (wns / 2 + 0.8);
          if (Math.abs(ex + sgn * band) < GRID.edge - 2) {
            for (let k = 0; k < CN; k++) {
              zebra.push({ x: ex + sgn * (CD / 2 + k * (CD + CG)), z: cz, w: CD, d: wew - 1.8, y: 0.0125 });
            }
            zebra.push({ x: ex + sgn * (band + 0.9), z: cz, w: 0.4, d: wew - 1.4, y: 0.0125 });
          }
        }
      }
    }
  }
  // ---------- إشارات مرور عند التقاطعات (instancing: ٤ دراو كولس لكل المدينة) ----------
  {
    const postMat = mat('tlPostMat', scene, null, { color: '#232a30', metallic: 0.45, roughness: 0.55 });
    const postU = MeshBuilder.CreateCylinder('tlPostU', { height: 4.4, diameter: 0.15, tessellation: 6 }, scene);
    postU.material = postMat; postU.isPickable = false; postU.parent = root;
    const headU = MeshBuilder.CreateBox('tlHeadU', { width: 0.36, height: 1.05, depth: 0.28 }, scene);
    headU.material = postMat; headU.isPickable = false; headU.parent = root;
    const lensNSMat = new StandardMaterial('tlLensNS', scene);
    lensNSMat.diffuseColor = new Color3(0.1, 0.1, 0.1); lensNSMat.emissiveColor = new Color3(0.2, 1, 0.3); lensNSMat.specularColor = new Color3(0, 0, 0);
    const lensEWMat = new StandardMaterial('tlLensEW', scene);
    lensEWMat.diffuseColor = new Color3(0.1, 0.1, 0.1); lensEWMat.emissiveColor = new Color3(1, 0.2, 0.15); lensEWMat.specularColor = new Color3(0, 0, 0);
    const lensNSU = MeshBuilder.CreateBox('tlLensNSU', { width: 0.22, height: 0.26, depth: 0.08 }, scene);
    lensNSU.material = lensNSMat; lensNSU.isPickable = false; lensNSU.parent = root;
    const lensEWU = MeshBuilder.CreateBox('tlLensEWU', { width: 0.22, height: 0.26, depth: 0.08 }, scene);
    lensEWU.material = lensEWMat; lensEWU.isPickable = false; lensEWU.parent = root;
    const pI = new Map(), hI = new Map(), lnsI = new Map(), lewI = new Map();
    const Q = Quaternion.Identity();
    for (let i = 0; i < 11; i++) {
      for (let j = 0; j < 11; j++) {
        const cx = gx(i), cz = gz(j), ox = wNS(i) / 2 + 1.6, oz = wEW(j) / 2 + 1.6;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            const x = cx + sx * ox, z = cz + sz * oz;
            addInst(pI, 'p', Matrix.Compose(new Vector3(1, 1, 1), Q, new Vector3(x, 2.2, z)));
            /* b1000 (المالك): عمود الإشارة **كان بيدخل في سقف عربية اللاعب** — الإشارات
               وأعمدة النور واللوحات مالهاش أي كوليدر في الفيزيك، فالعربية بتعدّي من نصها.
               الكوليدر هنا عمود رفيع (١٦ سم) بارتفاع ٤٫٤م عند كل إشارة. */
            colliders.push({ name: 'traffic light post', x, y: 2.2, z, hw: 0.16, hh: 2.2, hd: 0.16 });
            addInst(hI, 'h', Matrix.Compose(new Vector3(1, 1, 1), Q, new Vector3(x, 4.1, z)));
            // عدسة شارع شمال-جنوب بتتقري من ناحية x، وشارع شرق-غرب من ناحية z
            addInst(lnsI, 'l', Matrix.Compose(new Vector3(1, 1, 1), Q, new Vector3(x + sx * 0.2, 4.1, z)));
            addInst(lewI, 'l', Matrix.Compose(new Vector3(1, 1, 1), Q, new Vector3(x, 4.1, z + sz * 0.2)));
          }
        }
      }
    }
    flushInst(pI, new Map([['p', postU]]));
    flushInst(hI, new Map([['h', headU]]));
    flushInst(lnsI, new Map([['l', lensNSU]]));
    flushInst(lewI, new Map([['l', lensEWU]]));
    postU.freezeWorldMatrix(); headU.freezeWorldMatrix(); lensNSU.freezeWorldMatrix(); lensEWU.freezeWorldMatrix();
    trafficLights = { ns: lensNSMat, ew: lensEWMat };
  }
  // Keep overlapping lane marks and crosswalks a few mm apart at intersections.
  for (const dash of dashes) dash.y += (dash.y > 0.05 ? 0.010 : 0.005);
  const marks = floorMesh('marks', dashes, lineMat, scene, root);
  /* b1117: كل شريط معبر كان بياخد UV من ٠ لـ١ على تكستشر دهان الطريق (شريط رفيع بحواف
     شفافة)، فشريط عرضه ٠٫٦ م وطوله ١٨–٢٠ م كان بيتمدّد ويطلع بلطخات. الحل: مادة مسطحة
     وميش لوحده = +١ draw call للمدينة كلها. */
  const zebraMat = new StandardMaterial('zebraMat', scene);
  zebraMat.diffuseColor = new Color3(0.90, 0.89, 0.84);
  zebraMat.emissiveColor = new Color3(0.16, 0.16, 0.15);
  zebraMat.specularColor = new Color3(0, 0, 0);
  zebraMat.zOffset = -2;
  zebraMat.backFaceCulling = false;
  floorMesh('zebra', zebra, zebraMat, scene, root);
  marks.receiveShadows = false;

  // ---------- الأرصفة (instancing) ----------
  const sidewalkRects=[],curbRects=[];
  /* b1059: رصيف ببلاط حقيقى بدل التكسترة الإجرائية — بيتكرر كل 8.0 م زى ما الحزمة بتقول. */
  const swTex = new Texture(NOTEX ? 'assets/ground/__missing__.jpg' : 'assets/ground/sidewalk_tiles.jpg', scene, false, false);
  swTex.uScale = 1; swTex.vScale = 1;
  /* b1126: نفس المبدأ للرصيف — رمادى فاتح افتراضى، والتكستشر لما ينجح. */
  const swMat=mat('sidewalkTiles',scene,null,{roughness:0.95});
  swMat.albedoColor = Color3.FromHexString('#8d8d8a');
  try {
    swTex.onLoadObservable.add(() => {
      try { swMat.albedoTexture = swTex; swMat.albedoColor = new Color3(1, 1, 1); } catch (e) {}
    });
  } catch (e) {}
  const curbPaint = mat('curbPaint',scene,streetPavementTex(scene,true),{roughness:0.9});
  /* b1164 (فريق الأصول/الإدارة): شريط دهان الكيرب على y=0.067 والبلاط على y=0.06 —
     ٧ مللى بس. المسافة دى أصغر من دقة الـdepth buffer عند مسافة الكاميرا، فبيطلع
     «تشليخ» (z-fighting). مش هندسة ناقصة. الحل: polygon offset على المادة. */
  try { curbPaint.zOffset = -2; curbPaint.zOffsetUnits = -2; } catch (e) {}
  const SW=4;
  function pavement(x0,z0,x1,z1) {
    const w=x1-x0,d=z1-z0;
    sidewalkRects.push({x:(x0+x1)/2,z:(z0+z1)/2,w,d,y:0.06,u:w/3.2,v:d/3.2});
  }
  function curb(x,z,w,d) {curbRects.push({x,z,w,d,y:0.067,u:Math.max(w,d)/2.2,v:1,swap:d>w});}
  for(let i=0;i<10;i++) for(let j=0;j<10;j++){
    const b=blockRect(i,j);b.skip=!!blockSkip(i,j);BLOCKS.push(b);
    if(blockSkip(i,j)==='square')continue;
    pavement(b.x0,b.z0,b.x1,b.z0+SW);pavement(b.x0,b.z1-SW,b.x1,b.z1);
    pavement(b.x0,b.z0+SW,b.x0+SW,b.z1-SW);pavement(b.x1-SW,b.z0+SW,b.x1,b.z1-SW);
    curb((b.x0+b.x1)/2,b.z0+0.13,b.x1-b.x0,0.26);
    curb((b.x0+b.x1)/2,b.z1-0.13,b.x1-b.x0,0.26);
    curb(b.x0+0.13,(b.z0+b.z1)/2,0.26,b.z1-b.z0-0.52);
    curb(b.x1-0.13,(b.z0+b.z1)/2,0.26,b.z1-b.z0-0.52);
  }
  floorMesh('tileSidewalk',sidewalkRects,swMat,scene,root);
  floorMesh('paintedKerbs',curbRects,curbPaint,scene,root);

  // ---------- ميدان التحرير ----------
  floorMesh('plaza', [{
    x: SQUARE.cx, z: SQUARE.cz, w: SQUARE.x1 - SQUARE.x0, d: SQUARE.z1 - SQUARE.z0,
    y: 0.005, u: (SQUARE.x1 - SQUARE.x0) / 6, v: (SQUARE.z1 - SQUARE.z0) / 6
  }], paveMat, scene, root);
  const island = MeshBuilder.CreateCylinder('island', { height: 0.3, diameter: 1, tessellation: 40 }, scene);
  island.scaling.set(46, 1, 28);
  island.position.set(SQUARE.cx, 0.16, SQUARE.cz);
  const islandPave = kerbTex(scene, 256, 64);
  islandPave.uScale = 26; islandPave.vScale = 1;
  const islandMat = mat('islandMat', scene, islandPave, { roughness: 0.9 });
  islandMat.emissiveTexture = islandPave;
  islandMat.emissiveColor = new Color3(0.38, 0.38, 0.35);
  island.material = islandMat; island.receiveShadows = true; island.parent = root;
  // بردورة واضحة حوالين الجزيرة: اللاعب اللي شايف حرف ملوّن مش هيفتكر إن اللعبة علّقت
  // لما يقف عليه — ومعاه الصرير وسطر «دوس فرامل وارجع لورا».
  const islandKerb = MeshBuilder.CreateCylinder('islandKerb', { height: 0.34, diameter: 1, tessellation: 40 }, scene);
  islandKerb.scaling.set(47.4, 1, 29.4);
  islandKerb.position.set(SQUARE.cx, 0.17, SQUARE.cz);
  islandKerb.material = curbPaint; islandKerb.isPickable = false; islandKerb.parent = root;
  const grass = MeshBuilder.CreateCylinder('grass', { height: 0.34, diameter: 1, tessellation: 40 }, scene);
  grass.scaling.set(42, 1, 25);
  grass.position.set(SQUARE.cx, 0.18, SQUARE.cz);
  const grassMat = mat('grassMat', scene, null, { color: '#56743a', roughness: 0.95 });
  grassMat.emissiveColor = new Color3(0.11, 0.15, 0.08);
  grass.material = grassMat; grass.receiveShadows = true; grass.parent = root;
  const pole = MeshBuilder.CreateCylinder('pole', { height: 22, diameter: 0.35, tessellation: 10 }, scene);
  const FLAG_X = SQUARE.cx - 17;
  pole.position.set(FLAG_X, 11, SQUARE.cz);
  pole.material = mat('poleMat', scene, null, { color: '#cfd4d8', metallic: 0.8, roughness: 0.3 });
  pole.parent = root; shadowCasters.push(pole);
  const flag = MeshBuilder.CreatePlane('flag', { width: 5, height: 3.2 }, scene);
  flag.position.set(FLAG_X + 2.6, 19.4, SQUARE.cz); flag.rotation.y = Math.PI / 2;
  const flagMat = new StandardMaterial('flagMat', scene);
  const flagTex = egyptFlagTex(scene, 384, 256);
  flagTex.vScale = -1; flagTex.vOffset = 1;
  flagMat.diffuseTexture = flagTex; flagMat.emissiveTexture = flagTex;
  flagMat.emissiveColor = new Color3(0.6, 0.6, 0.6); flagMat.diffuseColor = new Color3(1, 1, 1);
  flagMat.backFaceCulling = false; flagMat.twoSidedLighting = true;
  flag.material = flagMat; flag.parent = root;
  // الجزيرة الوسطى: الرصيف المرئي ٣٠ سم، والجسم الفيزيائي ٩٠ سم (عشان العربية
  // ما تعديش فوقها على ١٠٠ كم/س). الحل مش تخفيض الحيطة — ده هيرجّع المشكلة القديمة.
  // الحل منحدر: أربع بلاطات مايلة على الأطراف، فالعربية بتطلع وبتنزل بسلاسة بدل
  // ما تتعلّق على حرف رأسي ٩٠ سم.
  {
    const hw = 23, hd = 14, top = 0.9, run = 2.6;
    const ang = Math.atan2(top, run);
    const plate = Math.hypot(top, run) / 2;
    colliders.push({ name: 'plaza island', x: SQUARE.cx, y: top / 2, z: SQUARE.cz, hw: hw - run, hh: top / 2, hd: hd - run });
    // إشارة الدوران: البلاطة لازم تطلع من الحرف الخارجي (y=0) ناحية الجزيرة (y=0.9).
    // الدوران بالسالب حول X بيرفع الطرف اللي ناحية +z، فالحنوب سالب والشمال موجب.
    colliders.push({ name: 'plaza ramp S', x: SQUARE.cx, y: top / 2, z: SQUARE.cz - hd + run / 2, hw: hw - run, hh: 0.06, hd: plate, rx: -ang });
    colliders.push({ name: 'plaza ramp N', x: SQUARE.cx, y: top / 2, z: SQUARE.cz + hd - run / 2, hw: hw - run, hh: 0.06, hd: plate, rx: ang });
    colliders.push({ name: 'plaza ramp W', x: SQUARE.cx - hw + run / 2, y: top / 2, z: SQUARE.cz, hw: plate, hh: 0.06, hd: hd - run, rz: ang });
    colliders.push({ name: 'plaza ramp E', x: SQUARE.cx + hw - run / 2, y: top / 2, z: SQUARE.cz, hw: plate, hh: 0.06, hd: hd - run, rz: -ang });
    // مدخل تدريجي (أبرون) قبل كل ميل: 0→0.3 م على 1.6 م. من غيره العجلة كانت بتخبط في
    // حرف الميل على السرعات البطيئة وتقف (العربية كانت بتتعلق عند 67.5 على 12 كم/س).
    const runA = 1.6, riseA = 0.3;
    const angA = Math.atan2(riseA, runA), plateA = Math.hypot(riseA, runA) / 2;
    const backA = riseA / Math.tan(ang);          // قد إيه الميل بيطلع 0.3 م من حرفه
    colliders.push({ name: 'plaza apron S', x: SQUARE.cx, y: riseA / 2, z: SQUARE.cz - hd + backA - runA / 2, hw: hw - run, hh: 0.06, hd: plateA, rx: -angA });
    colliders.push({ name: 'plaza apron N', x: SQUARE.cx, y: riseA / 2, z: SQUARE.cz + hd - backA + runA / 2, hw: hw - run, hh: 0.06, hd: plateA, rx: angA });
    colliders.push({ name: 'plaza apron W', x: SQUARE.cx - hw + backA - runA / 2, y: riseA / 2, z: SQUARE.cz, hw: plateA, hh: 0.06, hd: hd - run, rz: angA });
    colliders.push({ name: 'plaza apron E', x: SQUARE.cx + hw - backA + runA / 2, y: riseA / 2, z: SQUARE.cz, hw: plateA, hh: 0.06, hd: hd - run, rz: -angA });
  }

  // ---------- النيل ----------
  const waterTex = concreteTex(scene, 128);
  waterTex.uScale = 30; waterTex.vScale = 90;
  const waterMat = mat('waterMat', scene, waterTex, { color: '#2f5f6b', roughness: 0.12, metallic: 0.55, env: 1.4 });
  waterMat.backFaceCulling = false;
  waterMat.emissiveColor = new Color3(0.02, 0.05, 0.06);
  floorMesh('nile', [{
    x: (-760 + NILE_X) / 2, z: (AREA.z0 + AREA.z1) / 2,
    w: NILE_X + 760, d: AREA.z1 - AREA.z0 + 400, y: -0.18, u: 8, v: 48
  }], waterMat, scene, root);

  // ---------- المتحف المصري (شمال الميدان) ----------
  const museumMat = mat('musMat', scene, museumTex(scene, q.texSize >= 512 ? 1024 : 512), { color: '#e8cbb4', roughness: 0.85 });
  const MX = 46, MZ = -47;
  const musBody = MeshBuilder.CreateBox('musBody', { width: 62, height: 15, depth: 48 }, scene);
  musBody.position.set(MX, 7.5, MZ);
  musBody.material = museumMat; musBody.receiveShadows = true; musBody.parent = root;
  shadowCasters.push(musBody);
  const portico = MeshBuilder.CreateBox('portico', { width: 26, height: 11, depth: 4 }, scene);
  portico.position.set(MX, 5.5, MZ + 24); portico.material = museumMat; portico.parent = root;
  shadowCasters.push(portico);
  const colParts = [];
  for (let i = 0; i < 6; i++) {
    const col = MeshBuilder.CreateCylinder('col', { height: 10, diameter: 1.4, tessellation: 12 }, scene);
    col.position.set(MX - 10.5 + i * 4.2, 5, MZ + 25.4);
    col.material = mat('colMat', scene, null, { color: '#dcc6b0', roughness: 0.8 });
    col.parent = root; colParts.push(col);
  }
  const musSign = MeshBuilder.CreatePlane('musSign', { width: 18, height: 2.4 }, scene);
  musSign.position.set(MX, 12.4, MZ + 24.2);
  const musSignMat = new StandardMaterial('msm', scene);
  musSignMat.diffuseTexture = museumMat.albedoTexture; musSignMat.diffuseColor = new Color3(1, 1, 1);
  musSignMat.emissiveColor = new Color3(0.25, 0.25, 0.25);
  musSign.material = musSignMat; musSign.parent = root;
  colliders.push({ name: 'museum', x: MX, y: 8, z: MZ + 12, hw: 31, hh: 8, hd: 26 });

  // ---------- مجمع التحرير (جنوب الميدان) ----------
  const MGX = 46, MGZ = 225;
  const mogFac = facadeTex(scene, { seed: 77, floors: 9, bays: 9, px: q.texSize >= 512 ? 512 : 256, shopRow: false });
  const mog = MeshBuilder.CreateBox('mogamma', { width: 62, height: 28, depth: 34 }, scene);
  mog.position.set(MGX, 14, MGZ);
  mog.material = mat('mogMat', scene, mogFac, { color: '#cfd0c8', roughness: 0.9 });
  mog.receiveShadows = true; mog.parent = root;
  shadowCasters.push(mog);
  colliders.push({ name: 'Mogamma', x: MGX, y: 14, z: MGZ, hw: 31, hh: 14, hd: 17 });

  // ---------- المباني: ١٢ archetype × instancing ----------
  const facadePx = mobile ? 128 : (q.key === 'medium' ? 256 : 320);
  const archMeshes = new Map();
  const inst = new Map();
  ARCH.forEach((a, ai) => {
    // كل archetype بياخد درجة لون مختلفة (بدون أي draw call زيادة) — التنويع
    // في الشارع جاي من هنا، مش من عدد الميشات
    /* b738 (المالك): الشبابيك كانت طالعة واحدة كبيرة مموّهة — الأراشيتايب كان باي ٢٦م/٥ =
       ٥.٢م لكل شباك. البايات والدوار بيحسبوا من المقاس الحقيقي (٢.٨م للباى · ٣م للدور). */
    const baysN = Math.max(3, Math.round(a.w / 2.8));
    const floorsN = Math.max(3, Math.round(a.h / 3.0));
    const t = facadeTex(scene, { seed: a.seed, floors: floorsN, bays: baysN, px: facadePx, aspect: a.w / a.h, tone: ai % 15 });
    t.anisotropicFilteringLevel = mobile ? 2 : 4;
    const material = mat('bm_' + a.id, scene, t, { roughness: 0.88 });
    const m = buildArchetype(scene, a, material, mobile);
    m.parent = root;
    m.name = 'arch_' + a.id;
    archMeshes.set(a.id, m);
    shadowCasters.push(m);
  });
  const rand = lcg(20261210);
  const shopAtlas = shopSignAtlasTex(scene, SHOPS, { mobile });
  const shopAtlasMat = new StandardMaterial('shmAtlas', scene);
  shopAtlasMat.diffuseTexture = shopAtlas.tex; shopAtlasMat.diffuseColor = new Color3(0, 0, 0);
  shopAtlasMat.emissiveTexture = shopAtlas.tex; shopAtlasMat.emissiveColor = new Color3(1, 1, 1);
  shopAtlasMat.specularColor = new Color3(0, 0, 0);
  // اللافتة من ضهرها كانت بتتعرض معكوسة (نص مقلوب) — قفل الوش الخلفي
  shopAtlasMat.backFaceCulling = true;
  signMats.push(shopAtlasMat);
  const signQuads = [], glassQuads = [], doorQuads = [], cartSpots = [];
  const awnInst = new Map();
  const acInst = new Map();
  const acMat = mat('acMat', scene, null, { color: '#d6d8d2', roughness: 0.7, metallic: 0.15 });
  const acUnit = MeshBuilder.CreateBox('acUnit', { width: 0.62, height: 0.44, depth: 0.34 }, scene);
  acUnit.material = acMat; acUnit.isPickable = false; acUnit.parent = root;
  const doorMat = new StandardMaterial('doorMat', scene);
  doorMat.diffuseColor = new Color3(0.16, 0.12, 0.09); doorMat.emissiveColor = new Color3(0.04, 0.03, 0.02);
  doorMat.specularColor = new Color3(0.05, 0.05, 0.05); doorMat.backFaceCulling = true;
  const AWN_COLORS = ['#b23b32', '#2f6b46', '#2b4a7a'];
  const awnMats = AWN_COLORS.map((c, k) => mat('awnm' + k, scene, null, { color: c, roughness: 0.85 }));
  let shopN = 0;
  // محلات على واجهة المبنى اللي على الشارع (مش على حد البلوك) عشان تبقى ملزوقة في الحيطة
  const addShops = (ax, az, bx, bz, nx, nz) => {
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.floor(len / 7.5);
    if (n < 1) return;
    const yaw = Math.atan2(nx, nz);
    const dx = (bx - ax) / len, dz = (bz - az) / len;
    const seg = len / n;
    for (let k = 0; k < n; k++) {
      if (rand() < 0.16) continue;
      const skipShop = mobile && (k & 1) === 1;   // موبايل: محل من كل اتنين
      const t = (k + 0.5) * seg;
      const x = ax + dx * t + nx * 0.06;
      const z = az + dz * t + nz * 0.06;
      const shop = SHOPS[shopN++ % SHOPS.length];
      const r = shopAtlas.uv.get(shop.ar), pane=(shopN%4)*.25;
      if (!skipShop) glassQuads.push({ x, y: 1.45, z, w: Math.min(seg - 0.9, 6.4), h: 2.7, yaw, u0:pane+.003,v0:1,u1:pane+.247,v1:0 });
      // The storefront faces out. Map the atlas so both lines read upright from the street.
      if (r && !skipShop) signQuads.push({ x: x + nx * 0.12, y: 3.3, z: z + nz * 0.12, w: Math.min(seg - 1.4, 5.0), h: 1.5, yaw, streetFacing:true, u0:r.u1,v0:r.v1,u1:r.u0,v1:r.v0 });
      if (!skipShop) addInst(awnInst, 'awn' + (shopN % 3), Matrix.Compose(
        new Vector3(Math.min(seg - 1.5, 4.6), 1, 1.25),
        Quaternion.RotationYawPitchRoll(yaw, 0, 0),
        new Vector3(x + nx * 0.72, 2.75, z + nz * 0.72)
      ));
      // تكييف على الحيطة فوق اللافتة (+ واحد تاني لو المحل عريض)
      if (!skipShop) addInst(acInst, 'ac', Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationYawPitchRoll(yaw, 0, 0),
        new Vector3(x + nx * 0.34, 4.62, z + nz * 0.34)));
      if (!mobile && seg > 7) addInst(acInst, 'ac', Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationYawPitchRoll(yaw, 0, 0),
        new Vector3(x + nx * 0.34 + dx * (seg * 0.26), 6.05, z + nz * 0.34 + dz * (seg * 0.26))));
      // باب المحل: قايمة غامقة جنب الشباك
      if (!skipShop) doorQuads.push({ x: x + nx * 0.09 + dx * (Math.min(seg - 1.4, 5.6) * 0.5), y: 1.2, z: z + nz * 0.09 + dz * (Math.min(seg - 1.4, 5.6) * 0.5), w: 1.05, h: 2.4, yaw, u0: 0, v0: 0, u1: 1, v1: 1 });
      // ---- تفاصيل إسكندرية بصفر draw call: كلها instances على ميشات موجودة ----
      const r1 = rand(), r2 = rand(), r3 = rand();
      // كراسي وترابيزات قهوة على الرصيف (نفس ميش التكييف بمقاسات مختلفة)
      if (r1 < (mobile ? 0.06 : 0.18)) {
        const fx = x + nx * 1.9, fz = z + nz * 1.9;
        addInst(acInst, 'ac', Matrix.Compose(new Vector3(1.5, 1.6, 1.5), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(fx, 0.42, fz)));
        addInst(acInst, 'ac', Matrix.Compose(new Vector3(0.9, 2.2, 0.9), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(fx + dx * 1.1, 0.34, fz + dz * 1.1)));
        addInst(acInst, 'ac', Matrix.Compose(new Vector3(0.9, 2.2, 0.9), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(fx - dx * 1.1, 0.34, fz - dz * 1.1)));
      }
      // غسيل معلّق على البلكونات (نفس ميش المظلة بقماشه)
      if (r2 < 0.28) {
        const ly = 7.4 + r3 * 4.2;
        addInst(awnInst, 'awn' + (shopN % 3), Matrix.Compose(new Vector3(1.25, 0.7, 0.45),
          Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x + nx * 0.3, ly, z + nz * 0.3)));
      }
      // عربية فاكهة/كشك صغير على الرصيف (نفس ميش الكشك)
      if (r3 < 0.10) cartSpots.push({ x: x + nx * 2.4 + dx * (seg * 0.22), z: z + nz * 2.4 + dz * (seg * 0.22), yaw });
    }
  };

  const tanks = new Map(), dishes = new Map();
  let bCount = 0;
  const pickArch = (cw, cd, cx, cz) => {
    const nearNile = cx < -250;
    const nearCore = Math.hypot(cx, cz) < 320;
    const pool = ARCH.filter((a) => a.w <= cw * 1.3 && a.d <= cd * 1.3);
    if (!pool.length) return ARCH[0];
    const w = pool.map((a) => {
      let k = 1;
      if (nearNile && (a.id === 'water' || a.id === 'tower')) k = 4;
      else if (nearNile && a.id === 'low') k = 0.2;
      if (nearCore && (a.id === 'old' || a.id === 'apt' || a.id === 'narrow' || a.id === 'shop3')) k *= 2.2;
      if (!nearCore && (a.id === 'tower' || a.id === 'glass' || a.id === 'gov')) k *= 1.8;
      if (a.id === 'gov' && rand() < 0.7) k *= 0.2;
      return k;
    });
    const tot = w.reduce((s, v) => s + v, 0);
    let r = rand() * tot;
    for (let k = 0; k < pool.length; k++) { r -= w[k]; if (r <= 0) return pool[k]; }
    return pool[0];
  };
  /* b1065: خانات على الشارع مباشرة بتتحول لعمارات GLB حقيقية من حزمة المدينة. */
  const facadeSlots = [];
  for (let i = 0; i < 10; i++) {
    for (let j = 0; j < 10; j++) {
      if (blockSkip(i, j)) continue;
      const b = blockRect(i, j);
      const x0 = b.x0 + 5, x1 = b.x1 - 5, z0 = b.z0 + 5, z1 = b.z1 - 5;
      const iw = x1 - x0, id = z1 - z0;
      const cols = (iw > 52 && rand() < 0.55) ? 3 : 2;
      const rows = (id > 52 && rand() < 0.55) ? 3 : 2;
      const cw = iw / cols, cd = id / rows;
      for (let c = 0; c < cols; c++) {
        for (let r2 = 0; r2 < rows; r2++) {
          const cx = x0 + (c + 0.5) * cw, cz = z0 + (r2 + 0.5) * cd;
          const onEdge = (c === 0 || c === cols - 1 || r2 === 0 || r2 === rows - 1);
          if (onEdge && (((i * 73856093) ^ (j * 19349663) ^ (c * 83492791) ^ ((r2 + 1) * 2654435761)) >>> 0) / 4294967296 < 0.22) {
            const hw = cw / 2, hd = cd / 2;
            let sa, saz, sb, sbz, snx, snz;
            if (c === 0) { sa = cx - hw; saz = cz - hd; sb = cx - hw; sbz = cz + hd; snx = -1; snz = 0; }
            else if (c === cols - 1) { sa = cx + hw; saz = cz - hd; sb = cx + hw; sbz = cz + hd; snx = 1; snz = 0; }
            else if (r2 === 0) { sa = cx - hw; saz = cz - hd; sb = cx + hw; sbz = cz - hd; snx = 0; snz = -1; }
            else { sa = cx - hw; saz = cz + hd; sb = cx + hw; sbz = cz + hd; snx = 0; snz = 1; }
            facadeSlots.push({ ax: sa, az: saz, bx: sb, bz: sbz, nx: snx, nz: snz });
            bCount++;
            continue;
          }
          const a = pickArch(cw, cd, cx, cz);
          const rot = rand() < 0.5;
          const gap = 1.1;
          const sx = ((rot ? cd : cw) - gap) / a.w;
          const sz = ((rot ? cw : cd) - gap) / a.d;
          const sy = 0.78 + rand() * 0.5;
          const yaw = rot ? Math.PI / 2 : 0;
          const mtx = Matrix.Compose(
            new Vector3(sx, sy, sz),
            Quaternion.RotationYawPitchRoll(yaw, 0, 0),
            new Vector3(cx, 0, cz)
          );
          addInst(inst, a.id, mtx, tintFor(i, j, c, r2));
          bCount++;
          // محلات الدور الأرضي على الواجهات اللي على الشارع
          const fw = cw - gap, fd = cd - gap, hw2 = fw / 2, hd2 = fd / 2;
          if (c === 0) addShops(cx - hw2, cz - hd2, cx - hw2, cz + hd2, -1, 0);
          if (c === cols - 1) addShops(cx + hw2, cz - hd2, cx + hw2, cz + hd2, 1, 0);
          if (r2 === 0) addShops(cx - hw2, cz - hd2, cx + hw2, cz - hd2, 0, -1);
          if (r2 === rows - 1) addShops(cx - hw2, cz + hd2, cx + hw2, cz + hd2, 0, 1);
          // b316: تكييفات على واجهات العمارة (مش المحلات بس) — نفس ميش التكييف
          // المتنسخ، فبتزيد صفر draw call. هاش محلي عشان منزحلقش نداءات rand()
          // بتاعة تخطيط المدينة.
          {
            let hs = ((i * 73856093) ^ (j * 19349663) ^ (c * 83492791) ^ ((r2 + 1) * 2654435761)) >>> 0;
            const rnd2 = () => { hs = (hs * 1664525 + 1013904223) >>> 0; return hs / 4294967296; };
            const bH = a.h * sy, flH = bH / a.floors;
            const acN = mobile ? 1 : 3;
            for (let k = 0; k < acN; k++) {
              const face = Math.floor(rnd2() * 4);
              const fl2 = 1 + Math.floor(rnd2() * Math.max(1, a.floors - 1));
              const yAC = flH * fl2 + flH * 0.3;
              const along = (rnd2() - 0.5) * 0.62;
              let ax2, az2, ayaw;
              if (face === 0) { ax2 = cx + along * fw; az2 = cz - hd2 - 0.19; ayaw = Math.PI; }
              else if (face === 1) { ax2 = cx + along * fw; az2 = cz + hd2 + 0.19; ayaw = 0; }
              else if (face === 2) { ax2 = cx - hw2 - 0.19; az2 = cz + along * fd; ayaw = -Math.PI / 2; }
              else { ax2 = cx + hw2 + 0.19; az2 = cz + along * fd; ayaw = Math.PI / 2; }
              addInst(acInst, 'ac', Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationYawPitchRoll(ayaw, 0, 0), new Vector3(ax2, yAC, az2)));
            }
          }
          // Rooftop dishes are sparse and instanced. Use a hash so street layout never rerolls.
          const dishSeed=(i*101+j*47+c*19+r2*7)%29;
          if(dishSeed<(mobile?2:5)){
            addInst(dishes,'dish',Matrix.Compose(new Vector3(1,1,1),Quaternion.RotationYawPitchRoll(dishSeed,.14,0),new Vector3(cx+fw*.22,a.h*sy,cz-fd*.24)));
          }
          // خزانات وأطباق على السطح (مظهر القاهرة)
          if (rand() < 0.45) {
            const hy = a.h * sy;
            const n = 1 + (rand() < 0.5 ? 1 : 0);
            for (let t2 = 0; t2 < n; t2++) {
              const tankMtx = Matrix.Compose(
                new Vector3(1.1, 1.1, 1.1), Quaternion.Identity(),
                new Vector3(cx + (t2 - 0.5) * cw * 0.3, hy + 0.85, cz + (rand() - 0.5) * cd * 0.3)
              );
              // موبايل: خزانات السطح مش بتترسم (مش باينة من الشارع) — نفس نداء rand() عشان الخريطة تفضل هي هي
              if (!mobile) addInst(tanks, 'tank', tankMtx);
            }
          }
        }
      }
    }
  }
  /* b971 (الإدارة): **حلقة سيلويت** ورا حدود المدينة — نفس ميشات المباني الموجودة
     (مش بلوكات مستطيلة، المالك رافض الكرتونية)، مصغّرة/مكبّرة بلا كوليدر على ±492.
     الهدف: الحاجز عند ±457 يبقى «بداية حي تاني» مش «آخر اللعبة». بتتضاف لنفس خريطة
     الـinstances فبتندمج في نفس الميشات = **صفر draw call جديد**، بس مثلثات.
     غرب النيل مفيش مباني (المية). */
  {
    const RING_OFF = 492, RING_STEP = 30;
    for (const [ax, sg] of [['z', 1], ['z', -1], ['x', 1], ['x', -1]]) {
      for (let d = -468; d <= 468; d += RING_STEP) {
        const j = ((Math.abs(d) * 37 + RING_OFF) % 13) / 13 * 6;
        const p2 = sg * (RING_OFF + j);
        const x = ax === 'z' ? d : p2, z = ax === 'z' ? p2 : d;
        if (x < NILE_X - 8) continue;
        const a = ARCH[(Math.abs(d * 7 + RING_OFF) | 0) % ARCH.length];
        const sy = 0.95 + ((Math.abs(d) * 11 + RING_OFF) % 100) / 190;
        const sc = 1.15 + ((Math.abs(d) * 5 + RING_OFF) % 7) / 22;
        addInst(inst, a.id, Matrix.Compose(new Vector3(sc, sy, sc),
          Quaternion.RotationYawPitchRoll(((d * 13) % 3) * 0.3, 0, 0), new Vector3(x, 0, z)));
      }
    }
  }
  flushInst(inst, archMeshes);
  for (const m of archMeshes.values()) m.freezeWorldMatrix();

  // ---------- محلات الأرضي: واجهة زجاج + لافتة + مظلة ----------
  wallMesh('shopGlass', glassQuads, glassMat, scene, root);
  wallMesh('shopSigns', signQuads, shopAtlasMat, scene, root);
  const awnUnit = MeshBuilder.CreateBox('awnUnit', { width: 1, height: 0.06, depth: 1 }, scene);
  awnUnit.isPickable = false; awnUnit.receiveShadows = true; awnUnit.parent = root;
  const awnMeshes = new Map();
  AWN_COLORS.forEach((c, k) => {
    const m = awnUnit.clone('awn' + k);
    m.material = awnMats[k]; m.parent = root; m.isPickable = false;
    awnMeshes.set('awn' + k, m);
  });
  awnUnit.setEnabled(false);
  flushInst(awnInst, awnMeshes);
  for (const m of awnMeshes.values()) m.freezeWorldMatrix();
  flushInst(acInst, new Map([['ac', acUnit]]));
  acUnit.freezeWorldMatrix();
  wallMesh('shopDoors', doorQuads, doorMat, scene, root);

  // نقطة جوه أسفلت شارع تاني؟ (التقاطعات) — الأعمدة والنخيل كانت بتقع في نص التقاطع
  const onRoad = (x, z, except) => {
    for (const o of STREETS) {
      if (o === except) continue;
      if (o.axis === 'z') {
        if (Math.abs(x - o.c) <= o.w / 2 + 0.4 && z >= o.from && z <= o.to) return true;
      } else {
        if (Math.abs(z - o.c) <= o.w / 2 + 0.4 && x >= o.from && x <= o.to) return true;
      }
    }
    return false;
  };
  // ---------- أعمدة نور ----------
  const lampMat = mat('lampMat', scene, null, { color: '#5a6166', metallic: 0.7, roughness: 0.4 });
  const bulbMat = new StandardMaterial('bulbMat', scene);
  bulbMat.diffuseColor = new Color3(0.9, 0.85, 0.7); bulbMat.emissiveColor = new Color3(1.0, 0.85, 0.5);
  const postUnit = MeshBuilder.CreateCylinder('lampPostUnit', { height: 7.5, diameter: 0.18, tessellation: 6 }, scene);
  postUnit.material = lampMat; postUnit.isPickable = false; postUnit.parent = root;
  const headUnit = MeshBuilder.CreateBox('lampHeadUnit', { width: 0.55, height: 0.22, depth: 1.1 }, scene);
  headUnit.material = bulbMat; headUnit.isPickable = false; headUnit.parent = root;
  const postInst = new Map(), headInst = new Map();
  for (const s of STREETS) {
    const step = mobile ? 60 : 30;   // موبايل: عمود نور كل ٦٠ م بدل ٣٠
    for (let t = -GRID.edge + 15; t < GRID.edge - 10; t += step) {
      for (const sgn of [-1, 1]) {
        const off = sgn * (s.w / 2 + 1.7);
        const x = s.axis === 'z' ? s.c + off : t;
        const z = s.axis === 'z' ? t : s.c + off;
        if (onRoad(x, z, s)) continue;   // عمود في نص تقاطع = عمود في نص الشارع
        addInst(postInst, 'p', Matrix.Compose(new Vector3(1, 1, 1), Quaternion.Identity(), new Vector3(x, 3.75, z)));
        /* b1000: عمود النور كمان بقى له كوليدر (١٨ سم، ٧٫٥م). */
        /* b1108 (الإدارة/مينا): الكوليدر بقى أعرض من العمود (٠٫٧٦ م مقابل ٠٫٣٦ م).
           العمود النحيف كان بيسمح للعربية تدخل **جوّه** الكوليدر عند السرعة، وساعتها
           المحلّل بيدفعها في الاتجاهين = رجفة في مكانها ومش بتطلع. */
        colliders.push({ name: 'lamp post', x, y: 3.75, z, hw: 0.38, hh: 3.75, hd: 0.38 });
        const hx = s.axis === 'z' ? x - sgn * 0.9 : x;
        const hz = s.axis === 'z' ? z : z - sgn * 0.9;
        addInst(headInst, 'h', Matrix.Compose(new Vector3(1, 1, 1), Quaternion.Identity(), new Vector3(hx, 7.3, hz)));
      }
    }
  }
  flushInst(postInst, new Map([['p', postUnit]]));
  flushInst(headInst, new Map([['h', headUnit]]));
  postUnit.freezeWorldMatrix(); headUnit.freezeWorldMatrix();
  glowMeshes.push(headUnit);

  // ---------- نخيل ----------
  /* b1090 (الإدارة): نخيل الـGLB اتعملوا (١٥٥٠) ومش ظاهرين، والشارع فضى لما
     خبّينا الإجرائى. رجّعنا الإجرائى فورًا — شارع فيه نخل وحش أحسن من شارع فاضى.
     السبب فى عدم رندر نخيل الـGLB لسه مفتوح. */
  const trunkMat = mat('trunkMat', scene, null, { color: '#7a5c3e', roughness: 0.95 });
  const leafMat = mat('leafMat', scene, null, { color: '#3f6b2f', roughness: 0.9 });
  const trunkUnit = MeshBuilder.CreateCylinder('trunkUnit', { height: 7, diameterTop: 0.28, diameterBottom: 0.5, tessellation: 6 }, scene);
  trunkUnit.material = trunkMat; trunkUnit.isPickable = false; trunkUnit.parent = root;
  const lp=[], li=[];
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4, dx=Math.cos(a),dz=Math.sin(a);
    const id=lp.length/3;
    for(const [r,h,w] of [[0,7.05,0.04],[0.9,7.67,0.30],[1.8,7.42,0.23],[2.7,6.77,0.015]]) {
      lp.push(r*dx-dz*w,h,r*dz+dx*w,r*dx,h+0.10,r*dz,r*dx+dz*w,h,r*dz-dx*w);
    }
    for(let j=0;j<3;j++) for(let k=0;k<2;k++){const v=id+j*3+k;li.push(v,v+1,v+3,v+1,v+4,v+3);}
  }
  const leafUnit=new Mesh('palmFronds',scene), leafData=new VertexData(), ln=[];
  VertexData.ComputeNormals(lp,li,ln);leafData.positions=lp;leafData.indices=li;leafData.normals=ln;
  leafData.applyToMesh(leafUnit,false);leafMat.backFaceCulling=false;
  leafUnit.material = leafMat; leafUnit.isPickable = false; leafUnit.parent = root;
  const palmInst = new Map(), palms=[];
  const crownInst = new Map();
  const addPalm = (x, z, h) => {
    const scale=(h-.15)/7.05, id=palms.length;
    palms.push({id,x,z,h,
      trunk:{id,part:'trunk',x,z,radius:.25,bottom:0,top:h},
      crown:{id,part:'crown',x,z,radius:2.71,leafBottom:6.77*scale-.15,bottom:Math.min(6.77*scale-.15,4.72),top:7.77*scale-.15}});
    addInst(palmInst, 'palm', Matrix.Compose(new Vector3(1, h / 7, 1), Quaternion.Identity(), new Vector3(x, (h / 7) * 3.5, z)));
    addInst(crownInst, 'crown', Matrix.Compose(new Vector3(1, (h - 0.15) / 7.05, 1), Quaternion.Identity(), new Vector3(x, -0.15, z)));
  };
  for (const s of STREETS) {
    if (!s.major) continue;
    for (let t = -GRID.edge + 20; t < GRID.edge - 20; t += 26) {
      const sgn = (t % 52 === 0) ? 1 : -1;
      const off = sgn * (s.w / 2 + 2.6);
      const x = s.axis === 'z' ? s.c + off : t;
      const z = s.axis === 'z' ? t : s.c + off;
      if (onRoad(x, z, s)) continue;
      addPalm(x, z, 6 + ((t * 7) % 3));
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const px = SQUARE.cx + Math.cos(a) * 34, pz = SQUARE.cz + Math.sin(a) * 22;
    if (onRoad(px, pz)) continue;
    addPalm(px, pz, 6.5 + (i % 3));
  }
  {
    const cor = STREETS.find((x) => x.id === 'ns0');
    const px = cor ? cor.c + cor.w / 2 + 2.6 : NILE_X + 18;
    for (let z = -420; z < 420; z += 22) { if (!onRoad(px, z, cor)) addPalm(px, z, 7); }
  }
  flushInst(palmInst, new Map([['palm', trunkUnit]]));
  flushInst(crownInst, new Map([['crown', leafUnit]]));
  trunkUnit.freezeWorldMatrix(); leafUnit.freezeWorldMatrix();
  const palmMeshes = [trunkUnit, leafUnit];

  // ---------- لوحات أسماء الشوارع ----------
  const plateAtlas = streetPlateAtlasTex(scene, STREETS);
  const plateMat = new StandardMaterial('plateAtlas', scene);
  plateMat.diffuseTexture = plateAtlas.tex; plateMat.diffuseColor = new Color3(0, 0, 0);
  plateMat.emissiveTexture = plateAtlas.tex; plateMat.emissiveColor = new Color3(0.75, 0.75, 0.75);
  plateMat.specularColor = new Color3(0.1, 0.1, 0.1);
  /* b335: الوش الخلفي للافتة كان بيقرا النص معكوس (مرايا) — قفلنا الوش الخلفي
     وبقى لكل لافتة كواد تاني بنفس الـUV متجه للضهر. */
  plateMat.backFaceCulling = true;
  signMats.push(plateMat);
  const plateQuads = [];
  const platePoles = new Map();
  const MAJ_I = [0, 1, 5, 9, 10], MAJ_J = [0, 1, 5, 6, 9, 10];
  for (const i of MAJ_I) {
    for (const j of MAJ_J) {
      const sNS = STREETS[i], sEW = STREETS[10 + 1 + j];
      const px2 = gx(i) + wNS(i) / 2 + 3.2, pz2 = gz(j) + wEW(j) / 2 + 3.2;
      const r1 = plateAtlas.uv.get(sNS.ar), r2 = plateAtlas.uv.get(sEW.ar);
      /* b340: الوشّين كانوا متطابقين في نفس المستوى بالظبط فبيتعاركوا على العمق
         (z-fighting) — من الزاوية المايلة كان بيبان حرف مقلوب من الوش الخلفي جنب
         الوش الأمامي (بلاغ المالك: «بعض يافطات الشوارع معكوسة من الاتجاه التاني»).
         كل وش بقى مزاح ٦ مم للخارج في اتجاهه هو = ١٢ مم فاصل بينهم. */
      const pushPlate = (r, y, yaw) => {
        const off = 0.006;
        const n1x = Math.sin(yaw), n1z = Math.cos(yaw);
        plateQuads.push({ x: px2 + n1x * off, y, z: pz2 + n1z * off, w: 3.2, h: 1.0, yaw, u0: r.u0, v0: r.v0, u1: r.u1, v1: r.v1 });
        const y2 = yaw + Math.PI;
        plateQuads.push({ x: px2 + Math.sin(y2) * off, y, z: pz2 + Math.cos(y2) * off, w: 3.2, h: 1.0, yaw: y2, u0: r.u0, v0: r.v0, u1: r.u1, v1: r.v1 });
      };
      if (r1) pushPlate(r1, 3.6, Math.PI * 0.75);
      if (r2) pushPlate(r2, 4.65, -Math.PI * 0.25);
      addInst(platePoles, 'pp', Matrix.Compose(new Vector3(1, 1, 1), Quaternion.Identity(), new Vector3(px2, 2.2, pz2)));
    }
  }
  wallMesh('plates', plateQuads, plateMat, scene, root);
  const poleUnit = MeshBuilder.CreateCylinder('platePoleUnit', { height: 4.4, diameter: 0.12, tessellation: 6 }, scene);
  poleUnit.material = mat('ppm', scene, null, { color: '#8d949a', metallic: 0.6, roughness: 0.45 });
  poleUnit.isPickable = false; poleUnit.parent = root;
  flushInst(platePoles, new Map([['pp', poleUnit]]));
  poleUnit.freezeWorldMatrix();

  // ---------- خزانات السطح ----------
  const tankUnit = MeshBuilder.CreateCylinder('tankUnit', { height: 1.5, diameter: 1.5, tessellation: 8 }, scene);
  tankUnit.material = mat('tankMat', scene, null, { color: '#9aa3a8', roughness: 0.7 });
  tankUnit.isPickable = false; tankUnit.parent = root;
  flushInst(tanks, new Map([['tank', tankUnit]]));
  tankUnit.freezeWorldMatrix();

  if(dishes.size){
    const bowl=MeshBuilder.CreateSphere('dishBowl',{diameter:1.24,segments:6,slice:.5},scene);
    bowl.scaling.set(1,.33,1);bowl.rotation.x=1.05;bowl.position.set(0,.76,0);
    const mast=MeshBuilder.CreateCylinder('dishMast',{height:.88,diameter:.07,tessellation:5},scene);
    mast.position.y=.44;
    const dish=Mesh.MergeMeshes([bowl,mast],true,true);dish.name='roofDishes';dish.material=acMat;dish.parent=root;dish.isPickable=false;
    flushInst(dishes,new Map([['dish',dish]]));dish.freezeWorldMatrix();
  }

  // ---------- أكشاك + لوحات إعلانات ----------
  const kioskMat = mat('kioskMat', scene, kioskTex(scene, 256), { color: '#ffffff', roughness: 0.7 });
  const kioskUnit = MeshBuilder.CreateBox('kioskUnit', { width: 2.6, height: 2.5, depth: 1.8 }, scene);
  kioskUnit.material = kioskMat; kioskUnit.isPickable = false; kioskUnit.parent = root;
  const kioskInst = new Map();
  for (let i = 0; i < 11; i += 2) {
    for (let j = 0; j < 11; j += 3) {
      const x = gx(i) + wNS(i) / 2 + 2.2, z = gz(j) + wEW(j) / 2 + 2.2;
      // b498 (المالك): كشك كان واقف جوّه جزيرة الميدان قدام المسلة — ممنوع جوّه الميدان
      if (x > SQUARE.x0 - 4 && x < SQUARE.x1 + 4 && z > SQUARE.z0 - 4 && z < SQUARE.z1 + 4) continue;
      addInst(kioskInst, 'k', Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationYawPitchRoll(0.2, 0, 0), new Vector3(x, 1.25, z)));
    }
  }
  // عربيات فاكهة على الرصيف — instances على ميش الكشك (صفر dc)
  try { if (__CT4_QA_BUILD__ && new URLSearchParams(location.search).get('qa')==='1') window.__ct4carts = cartSpots.map((c) => ({ x: Math.round(c.x * 10) / 10, z: Math.round(c.z * 10) / 10 })); } catch (e) {}
  for (const c of cartSpots) {
    if (c.x > SQUARE.x0 - 4 && c.x < SQUARE.x1 + 4 && c.z > SQUARE.z0 - 4 && c.z < SQUARE.z1 + 4) continue;
    addInst(kioskInst, 'k', Matrix.Compose(new Vector3(0.62, 0.5, 0.72), Quaternion.RotationYawPitchRoll(c.yaw, 0, 0), new Vector3(c.x, 0.6, c.z)));
  }
  flushInst(kioskInst, new Map([['k', kioskUnit]]));
  kioskUnit.freezeWorldMatrix();

  const bbMats = [];
  const addBillboard = (x, y, z, w, h, yaw, cfg) => {
    if (!cfg?.ar?.trim()) return;
    const t = billboardTex(scene, cfg);
    const m = new StandardMaterial('bbm' + bbMats.length, scene);
    m.disableLighting=true; m.diffuseColor.set(0,0,0);
    m.emissiveTexture=t; m.emissiveColor.set(0,0,0); m.specularColor.set(0,0,0);
    /* b335: البيلبورد كان بيعرض النص مرايا من ضهره — قفلنا الضهر وبنعمل كواد تاني */
    m.specularColor = new Color3(0.05, 0.05, 0.05); m.backFaceCulling = true;
    bbMats.push(m); signMats.push(m);
    const panel=wallMesh('bb' + bbMats.length,[{x,y,z,w,h,yaw,u0:0,v0:0,u1:1,v1:1},{x,y,z,w,h,yaw:yaw + Math.PI,u0:0,v0:0,u1:1,v1:1}],m,scene,root);
    panel.setEnabled(t.isReady());
    if(!t.isReady())t.onLoadObservable.addOnce(()=>panel.setEnabled(true));
  };
  // مسار مشي على الرصيف: كل ضلع من المستطيل بيتزحزح لنص رصيف شارعه
  // (نص الأسفلت + نصف عرض الرصيف)، فالضلع الشمالي والجنوبي على رصيف شارعين مختلفين
  // والعرض بيتظبط بنفس إزاحة ضلعه، فالأركان بتقفل بالظبط.
  function walkRect(i0, j0, i1, j1) {
    const ox0 = wNS(i0) / 2 + SW / 2, ox1 = wNS(i1) / 2 + SW / 2;
    const oz0 = wEW(j0) / 2 + SW / 2, oz1 = wEW(j1) / 2 + SW / 2;
    const x0 = Math.max(gx(i0) - ox0, NILE_X + SW / 2 + 0.6);
    return [x0, gz(j0) - oz0, gx(i1) + ox1, gz(j1) + oz1];
  }

  // Modular steel barriers: two shared meshes and one Arabic/English sign texture.
  const barrierZones = new Map(), barrierMeshes = new Map(), darkParts = [], yellowParts = [];
  function rail(parts, w,h,d,x,y,z,tilt=0) {
    const m=MeshBuilder.CreateBox('barrierPart',{width:w,height:h,depth:d},scene);
    m.position.set(x,y,z);m.rotation.z=tilt;parts.push(m);
  }
  for (const x of [-0.95,0.95]) {
    rail(darkParts,0.055,1.08,0.055,x,0.59,0);
    rail(darkParts,0.075,0.055,0.72,x,0.055,0);
    rail(yellowParts,0.062,0.21,0.062,x,0.68,0);
    rail(darkParts,0.18,0.06,0.055,x*0.95,1.11,0,x>0?-0.55:0.55);
  }
  for (const y of [0.24,1.17]) rail(darkParts,1.79,0.055,0.055,0,y,0);
  for (const x of [-0.62,-0.31,0,0.31,0.62]) rail(darkParts,0.025,0.92,0.025,x,0.7,0);
  for (const x of [-0.62,0.62]) rail(yellowParts,0.31,0.06,0.065,x,1.17,0);
  for (const [key,parts,color] of [['steel',darkParts,'#172330'],['stripe',yellowParts,'#ffc526']]) {
    const mesh=Mesh.MergeMeshes(parts,true,true,undefined,false,false);
    mesh.name='barrier_'+key;mesh.material=mat(key,scene,null,{color,roughness:0.7});mesh.parent=root;mesh.isPickable=false;
    barrierMeshes.set(key,mesh);
  }
  const corParts=[];
  rail(corParts,2.8,0.07,0.07,0,1.02,0);
  rail(corParts,2.8,0.06,0.06,0,0.40,0);
  /* b448: جربت ٥ قوايم بدل ٩ (توفير ١٥٫٧ ألف مثلث) — من لقطة على الكورنيش على t0
     الدرابزين بان أقل كثافة بشكل ملحوظ في المقدمة، فاتشال. ٩ قوايم زي الأصل. */
  for(let o=-1.33;o<=1.34;o+=0.32)rail(corParts,0.035,0.72,0.045,o,0.67,0);
  const corRail=Mesh.MergeMeshes(corParts,true,true,undefined,false,false), cr=new Map();
  corRail.name='cornicheRail';corRail.material=mat('cornicheIron',scene,null,{color:'#29333e',metallic:0.5});corRail.parent=root;
  for(let z=-459;z<=459;z+=2.8)addInst(cr,'cornicheRail',Matrix.Compose(new Vector3(1,1,1),Quaternion.RotationYawPitchRoll(Math.PI/2,0,0),new Vector3(NILE_X+0.25,0,z)));
  flushInst(cr,new Map([['cornicheRail',corRail]]));corRail.freezeWorldMatrix();
  colliders.push({name:'Corniche rail',x:NILE_X+0.25,y:0.58,z:0,hw:0.09,hh:0.58,hd:460});
  const badge=MeshBuilder.CreatePlane('barrierBadge',{width:1.43,height:0.43,sideOrientation:Mesh.DOUBLESIDE},scene);
  badge.position.y=0.71;badge.position.z=0.039;badge.bakeCurrentTransformIntoVertices();badge.parent=root;badge.isPickable=false;
  const badgeMat=new StandardMaterial('barrierBadgeMat',scene);
  badgeMat.emissiveTexture=shopSignTex(scene,{ar:'إدارة مرور مصر',en:'Egypt Traffic Department',bg:'#111c26',fg:'#ffe087',accent:'#ce9e28',flip:false});
  badgeMat.diffuseColor.set(0,0,0);badgeMat.disableLighting=true;badge.material=badgeMat;
  barrierMeshes.set('badge',badge);
  function barrierRow(x,z,width,vertical,name,solid=true) {
    const n=Math.ceil(width/2.06), gap=width/n;
    const zone = vertical ? 'east'+Math.floor((z+450)/270) : (z<0?'north':'south')+Math.floor((x+450)/270);
    let batch=barrierZones.get(zone);
    if(!batch){batch={x,z,matrices:new Map()};barrierZones.set(zone,batch);}
    for(let i=0;i<n;i++) {
      const o=(i-(n-1)/2)*gap;
      const m=Matrix.Compose(new Vector3(gap/2.06,1,1),Quaternion.RotationYawPitchRoll(vertical?Math.PI/2:0,0,0),new Vector3(x+(vertical?0:o),0,z+(vertical?o:0)));
      for (const k of barrierMeshes.keys()) addInst(batch.matrices,k,m);
    }
    if(solid) colliders.push({name,x,y:0.55,z,hw:vertical?0.22:width/2,hd:vertical?width/2:0.22,hh:0.55});
  }
  // North/south ends and east roads. The Corniche continues north/south; the river is not an east-west road.
  /* b970 (الإدارة): الحواجز المرئية كانت على ±٤٦٦ **ومن غير كوليدر**، والعربية بتقف
     فعليًا على قاعدة الحدود (LIM = ٤٥٨ في main.js) — يعني اللاعب بيخبط في خط غير مرئي
     **٨ متر قبل الحاجز اللي بيشوفه**. الحواجز بقت على ±٤٥٧ (متر واحد جوّه خط الوقوف)
     فالعربية بتقف على الحاجز المرئي نفسه. الفيزيا ما اتلمستش. */
  for(const st of STREETS) {
    if(st.axis==='z') {barrierRow(st.c,-457,st.w,false,'north road barrier');barrierRow(st.c,457,st.w,false,'south road barrier');}
    else barrierRow(457,st.c,st.w,true,'east road barrier');
  }
  for (const [zone,batch] of barrierZones) {
    const meshes=new Map();
    for(const [key,base] of barrierMeshes) {
      const clone=base.clone(base.name+'_'+zone,root); meshes.set(key,clone);
    }
    flushInst(batch.matrices,meshes);
    for(const m of meshes.values()) m.freezeWorldMatrix();
  }
  for(const m of barrierMeshes.values()) m.dispose(false,false);

  // معبر: مستطيل رفيع عبر الشارع (من الرصيف للرصيف) — المشاة بيمشوا عليه ذهابًا وإيابًا
  // axis = اتجاه الشارع اللي بيتقطع: 'z' يعني بيقطع شارع شمال-جنوب
  function crossRect(i, j, axis) {
    const BAND = 2.6; // عرض المعبر على طول الشارع
    if (axis === 'z') {
      const x = gx(i), half = wNS(i) / 2 + SW / 2;
      const zc = gz(j) + wEW(j) / 2 + 6; // على خط الرصيف الشمالي للتقاطع
      return [x - half, zc - BAND / 2, x + half, zc + BAND / 2];
    }
    const z = gz(j), half = wEW(j) / 2 + SW / 2;
    const xc = gx(i) + wNS(i) / 2 + 6;
    return [xc - BAND / 2, z - half, xc + BAND / 2, z + half];
  }

  // لوحات إعلانات على واجهات مبانٍ حقيقية (مش طايرة في الهوا)
  addBillboard(MX - 31.4, 9, MZ + 6, 11, 5.5, -Math.PI / 2, BILLBOARDS[0]);
  addBillboard(MGX + 31.4, 16, MGZ - 4, 12, 6, Math.PI / 2, BILLBOARDS[1]);

  // Procedural street posters on posts on the landward Corniche pavement.
  const posterMat = new StandardMaterial('cornichePoster',scene);
  posterMat.disableLighting=true;posterMat.diffuseColor.set(0,0,0);
  posterMat.emissiveColor.set(0,0,0);posterMat.backFaceCulling=false;
  posterMat.emissiveTexture=billboardTex(scene,{ar:'ليالي وسط البلد',sub:'قهوة ومزيكا في قلب القاهرة',bg:'#8b3926',tag:'كل خميس'});
  const posts=[],panels=[];
  for(const z of [-321,-123,124,321]){
    const x=-435.3;
    const post=MeshBuilder.CreateCylinder('posterPost',{height:3.9,diameter:0.18,tessellation:6},scene);
    post.position.set(x,1.95,z);posts.push(post);
    panels.push({x:x-0.14,y:3.18,z,w:2.1,h:1.55,yaw:-Math.PI/2,u0:0,v0:0,u1:1,v1:1});
  }
  const posterPosts=Mesh.MergeMeshes(posts,true);posterPosts.parent=root;
  // b329: شرائح مسارات على أرصفة الشوارع الرئيسية (٨٠م للشريحة) — كثافة مشاة أعلى قرب اللاعب
  const mainWalks = [];
  for (let s = -240; s < 240; s += 80) {
    mainWalks.push([13.6, s, 15.2, s + 80], [-15.2, s, -13.6, s + 80]);
    mainWalks.push([s, 13.6, s + 80, 15.2], [s, -15.2, s + 80, -13.6]);
  }
  posterPosts.material=mat('posterSteel',scene,null,{color:'#263039',metallic:0.43});
  wallMesh('cornichePosters',panels,posterMat,scene,root);

  /* b1065: تركيب أصول المدينة الحقيقية — عمارات GLB + نخل + بروبس + هورايزون.
     بيشتغل بعد الإقلاع (promises) فمش بيأخّر اللعب، ولو ملف مانزلش بنكمل من غيره. */
  let cityAssets = null;
  try {
    /* b1169: عرض خانات الواجهات للقياس — «فيه خانة عند النقطة دى؟ وخدت أنهى id؟» */
    try { window.__ct4FacadeSlots = facadeSlots; } catch (e) {}
    cityAssets = installCityAssets(scene, root, { slots: facadeSlots, mobile, shadowCasters, palmMeshes });
  } catch (e) { try { console.warn('city assets', e && e.message); } catch (x) {} }

  return {
    root, staticMeshes: [ground, roads, marks], signMats, glowMeshes, shadowCasters, trafficLights,
    grassMat, groundMat, paveMat, roadMat, lamps: [], BLOCKS, colliders, palms,
    sidewalk: () => {},
    loops: [
      walkRect(1, 1, 3, 3),
      walkRect(5, 1, 7, 4),
      walkRect(2, 6, 4, 8),
      walkRect(6, 5, 9, 8),
      walkRect(1, 3, 3, 9),
      walkRect(7, 1, 9, 4),
      // معابر: مشاة بيعدّوا الشارع من رصيف لرصيف عند التقاطعات
      crossRect(2, 2, 'z'), crossRect(4, 4, 'x'), crossRect(6, 3, 'z'), crossRect(3, 7, 'x'),
      /* b728: ٤ معابر زيادة — المعبر هو اللي بيتشاف فعلًا وانت سايق */
      crossRect(1, 4, 'z'), crossRect(5, 6, 'x'), crossRect(7, 5, 'z'), crossRect(4, 1, 'x'),
      // b329: مسارات على أرصفة الشوارع الرئيسية — الشوارع بعرض ٢٤م فالرصيف على ±١٢ من المحور
      // (كانت المسارات كلها حوالين بلوكات فرعية، فالشوارع الرئيسية كانت فاضية من المشاة)
      ...mainWalks
    ],
    assets: cityAssets,
    stats: { blocks: BLOCKS.length, buildings: bCount, shops: shopN, archetypes: ARCH.length, facadeSlots: facadeSlots.length }
  };
}
