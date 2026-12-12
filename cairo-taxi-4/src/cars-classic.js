// معرض العربيات الكلاسيكية المصرية — ١٢ عربية مبنية procedural low-poly في الكود
// (مفيش أصول مدفوعة). الهيكل: جسم بوكس + صالون زجاجي مائل (prism) + سقف + كروم + عجل.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

// price = سعر المعرض (ج.م) · rarity = ١..٥ نقط ندرة · style = شكل الهيكل
export const CLASSIC_CARS = [
  { id: 'lada',      ar: 'لادا ٢١٠٧',   en: 'LADA 2107',      price: 11000, rarity: 2, color: '#f2f2ee', style: 'boxy',    power: 1.00, speed: 1.00, grip: 1.00 },
  { id: 'ashrteen',  ar: 'عشرتين',      en: 'ASHRTEEN',       price: 10000, rarity: 2, color: '#cfd6da', style: 'boxy',    power: 0.96, speed: 0.98, grip: 0.98 },
  { id: 'polonez',   ar: 'بولونيز',     en: 'POLONEZ 1500',   price: 12000, rarity: 3, color: '#b8c4c9', style: 'hatch',   power: 1.06, speed: 1.04, grip: 1.02 },
  { id: 'qerda',     ar: 'قردة',        en: 'QERDA',          price: 14000, rarity: 3, color: '#d8d2c0', style: 'hatch',   power: 1.04, speed: 1.02, grip: 1.04 },
  { id: 'khonfesa',  ar: 'خنفسة',       en: 'VW BEETLE',      price: 13000, rarity: 4, color: '#e8d24a', style: 'beetle',  power: 0.94, speed: 0.96, grip: 1.06 },
  { id: 'shahin',    ar: 'الشاهين',     en: 'SHAHIN 1600',    price: 14000, rarity: 3, color: '#f0f0ea', style: 'sedan',   power: 1.10, speed: 1.06, grip: 1.04 },
  { id: 'ramses',    ar: 'رمسيس',       en: 'RAMSES',         price: 13000, rarity: 4, color: '#9fb6c4', style: 'compact', power: 0.92, speed: 0.94, grip: 1.00 },
  { id: 'zalmoka',   ar: 'زالموكا',     en: 'ZALMOKA',        price: 20000, rarity: 4, color: '#7a8b5f', style: 'wagon',   power: 1.08, speed: 1.02, grip: 1.08 },
  { id: 'americani', ar: 'الأمريكي',    en: 'THE AMERICAN',   price: 25000, rarity: 4, color: '#6d2b2b', style: 'landau',  power: 1.28, speed: 1.18, grip: 1.02 },
  { id: 'shahreen',  ar: 'شاهرين',      en: 'SHAHREEN',       price: 25000, rarity: 4, color: '#2f3a45', style: 'sedan',   power: 1.20, speed: 1.12, grip: 1.10 },
  { id: 'benz',      ar: 'بنز',         en: 'MERCEDES W123',  price: 60000, rarity: 5, color: '#d9d9d9', style: 'sedan',   power: 1.40, speed: 1.22, grip: 1.15 },
  { id: 'bmw',       ar: 'بي إم',       en: 'BMW E30',        price: 75000, rarity: 5, color: '#1565c0', style: 'sport',   power: 1.60, speed: 1.32, grip: 1.20 }
];

export const carById = (id) => CLASSIC_CARS.find((c) => c.id === id) || CLASSIC_CARS[0];

// أبعاد الشكل: L طول · W عرض · sill قاع الجسم · belt خط الحزام · roofY سقف الصالون
// hood طول الكبوت · deck طول الشنطة (أو باب الخلف في الهاتشباك) · wheelR نصف قطر العجل · wb قاعدة العجل
const DIM = {
  boxy:    { L: 4.14, W: 1.62, sill: 0.34, belt: 0.94, roofY: 1.52, hood: 1.14, deck: 0.96, wheelR: 0.30, wb: 2.42, rearSlope: 0.62 },
  sedan:   { L: 4.34, W: 1.66, sill: 0.32, belt: 0.92, roofY: 1.52, hood: 1.20, deck: 1.04, wheelR: 0.31, wb: 2.58, rearSlope: 0.74 },
  hatch:   { L: 3.98, W: 1.62, sill: 0.32, belt: 0.94, roofY: 1.54, hood: 1.06, deck: 0.30, wheelR: 0.29, wb: 2.42, rearSlope: 0.30 },
  compact: { L: 3.60, W: 1.52, sill: 0.30, belt: 0.90, roofY: 1.46, hood: 0.94, deck: 0.72, wheelR: 0.27, wb: 2.08, rearSlope: 0.56 },
  sport:   { L: 4.36, W: 1.68, sill: 0.28, belt: 0.86, roofY: 1.42, hood: 1.34, deck: 0.94, wheelR: 0.31, wb: 2.60, rearSlope: 0.66 },
  wagon:   { L: 4.48, W: 1.70, sill: 0.34, belt: 0.98, roofY: 1.62, hood: 1.14, deck: 1.46, wheelR: 0.32, wb: 2.66, rearSlope: 0.20 },
  landau:  { L: 5.34, W: 1.92, sill: 0.34, belt: 0.96, roofY: 1.52, hood: 1.52, deck: 1.58, wheelR: 0.33, wb: 3.04, rearSlope: 0.80 },
  beetle:  { L: 4.04, W: 1.56, sill: 0.30, belt: 0.92, roofY: 1.52, hood: 0.74, deck: 0.66, wheelR: 0.29, wb: 2.40, rearSlope: 0.50 }
};

function mats(scene, color) {
  const cache = scene.__classicMats || (scene.__classicMats = {});
  const key = 'p' + color;
  if (!cache[key]) {
    const m = new StandardMaterial('classicPaint' + color, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = new Color3(0.5, 0.5, 0.55);
    m.specularPower = 96;
    cache[key] = m;
  }
  if (!cache.glass) {
    const g = new StandardMaterial('classicGlass', scene);
    g.diffuseColor = new Color3(0.10, 0.13, 0.16);
    g.specularColor = new Color3(0.9, 0.95, 1);
    g.specularPower = 260;
    cache.glass = g;
    const c = new StandardMaterial('classicChrome', scene);
    c.diffuseColor = new Color3(0.74, 0.77, 0.80);
    c.specularColor = new Color3(1, 1, 1);
    c.specularPower = 300;
    cache.chrome = c;
    const t = new StandardMaterial('classicTyre', scene);
    t.diffuseColor = new Color3(0.07, 0.07, 0.08);
    t.specularColor = new Color3(0.05, 0.05, 0.05);
    cache.tyre = t;
    const h = new StandardMaterial('classicHub', scene);
    h.diffuseColor = new Color3(0.80, 0.80, 0.82);
    h.specularColor = new Color3(0.9, 0.9, 0.9);
    cache.hub = h;
    const hl = new StandardMaterial('classicLamp', scene);
    hl.diffuseColor = new Color3(1, 0.97, 0.86);
    hl.emissiveColor = new Color3(0.45, 0.43, 0.36);
    cache.lamp = hl;
    const rl = new StandardMaterial('classicRed', scene);
    rl.diffuseColor = new Color3(0.62, 0.06, 0.06);
    rl.emissiveColor = new Color3(0.16, 0.02, 0.02);
    cache.red = rl;
    const dk = new StandardMaterial('classicDark', scene);
    dk.diffuseColor = new Color3(0.10, 0.10, 0.11);
    dk.specularColor = new Color3(0.08, 0.08, 0.08);
    cache.dark = dk;
  }
  return { paint: cache[key], glass: cache.glass, chrome: cache.chrome, tyre: cache.tyre, hub: cache.hub, lamp: cache.lamp, red: cache.red, dark: cache.dark };
}

// جسم من مقطع جانبي (prism): pts = [[x,y],...] بالترتيب، يتعمله extrude في اتجاه z
function prismMesh(scene, name, pts, width, zOffset) {
  const halfW = width / 2, n = pts.length;
  const positions = [], indices = [], normals = [];
  for (let i = 0; i < n; i++) {
    positions.push(pts[i][0], pts[i][1], -halfW);
    positions.push(pts[i][0], pts[i][1], halfW);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = ((i + 1) % n) * 2;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
  }
  // غطا الوشين (fan من أول نقطة) — المقاطع محدبة فمفيش مشكلة
  for (let i = 1; i < n - 1; i++) {
    indices.push(0, (i + 1) * 2, i * 2);
    indices.push(1, i * 2 + 1, (i + 1) * 2 + 1);
  }
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  VertexData.ComputeNormals(positions, indices, normals);
  vd.normals = normals;
  const uvs = [];
  for (let i = 0; i < positions.length / 3; i++) uvs.push(0, 0);
  vd.uvs = uvs;
  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh, false);
  if (zOffset) mesh.position.z = zOffset;
  return mesh;
}

// بيبني العربية ويرجّع { root: [meshes], spec, dims } — الشكل مدمج لكل مادة (٦ meshes)
export function buildClassic(scene, id, opts) {
  const spec = carById(id);
  const M = mats(scene, (opts && opts.color) || spec.color);
  const d = DIM[spec.style] || DIM.sedan;
  const parts = { paint: [], glass: [], chrome: [], tyre: [], hub: [], lamp: [], red: [], dark: [] };
  const box = (list, name, w, h, dp, x, y, z, rot) => {
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: dp }, scene);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    m.isPickable = false;
    parts[list].push(m);
    return m;
  };
  const cyl = (list, name, dia, h, x, y, z, axis) => {
    const m = MeshBuilder.CreateCylinder(name, { diameter: dia, height: h, tessellation: 16 }, scene);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.isPickable = false;
    parts[list].push(m);
    return m;
  };
  const sph = (list, name, dia, x, y, z, sx, sy, sz) => {
    const m = MeshBuilder.CreateSphere(name, { diameter: dia, segments: 12 }, scene);
    m.position.set(x, y, z);
    m.scaling.set(sx, sy, sz);
    m.isPickable = false;
    parts[list].push(m);
    return m;
  };

  const front = d.L / 2, back = -d.L / 2;
  const bodyH = d.belt - d.sill;
  const bodyY = d.sill + bodyH / 2;

  if (spec.style === 'beetle') {
    // خنفسة: جسم بيضاوي + رفارف مدوّرة + كشافات مدوّرة
    const body = sph('paint', 'beetleBody', 1, 0, d.sill + 0.34, 0, d.L * 0.50, 0.78, d.W * 0.55);
    const cabin = sph('paint', 'beetleCabin', 1, 0.02, d.sill + 0.62, 0, d.L * 0.38, 0.52, d.W * 0.48);
    const glass = sph('glass', 'beetleGlass', 1, 0.03, d.sill + 0.66, 0, d.L * 0.335, 0.42, d.W * 0.462);
    for (const sx of [front - 0.34, back + 0.36]) {
      for (const sz of [d.W * 0.48, -d.W * 0.48]) sph('paint', 'beetleFender', 1, sx, d.sill + 0.14, sz, 0.66, 0.36, 0.30);
    }
    cyl('chrome', 'bumpF', 0.13, d.W * 0.92, front - 0.04, d.sill + 0.20, 0, 'z');
    cyl('chrome', 'bumpR', 0.13, d.W * 0.92, back + 0.04, d.sill + 0.20, 0, 'z');
    for (const sz of [d.W * 0.33, -d.W * 0.33]) {
      sph('lamp', 'hl', 0.24, front - 0.14, d.belt + 0.06, sz, 1, 1, 1);
      sph('red', 'tl', 0.15, back + 0.08, d.belt + 0.02, sz, 1, 1, 1);
    }
    box('dark', 'plate', 0.05, 0.13, 0.36, back + 0.02, d.sill + 0.22, 0);
  } else {
    // جسم سفلي
    box('paint', 'body', d.L, bodyH, d.W, 0, bodyY, 0);
    // حرف الكبوت والشنطة (خطوط كلاسيك)
    box('paint', 'hoodLip', 0.06, 0.05, d.W * 0.99, front - d.hood, d.belt, 0);
    if (d.deck > 0.5) box('paint', 'deckLip', 0.06, 0.05, d.W * 0.99, back + d.deck, d.belt, 0);

    // الصالون: بوكس بلون العربية + بانوهات زجاج (جوانب + أمامي/خلفي مايلين)
    const cabFront = front - d.hood;
    const cabRear = back + d.deck;
    const cabL = Math.max(1.15, cabFront - cabRear);
    const cabX = (cabFront + cabRear) / 2;
    const cabH = d.roofY - d.belt;
    box('paint', 'cabin', cabL * 0.97, cabH, d.W * 0.90, cabX, d.belt + cabH / 2, 0);
    box('paint', 'roof', cabL * 0.82, 0.07, d.W * 0.87, cabX, d.roofY + 0.02, 0);
    box('glass', 'windF', 0.06, cabH * 0.92, d.W * 0.79, cabFront - 0.09, d.belt + cabH * 0.52, 0, [0, 0, 0.30]);
    box('glass', 'windR', 0.06, cabH * 0.88, d.W * 0.77, cabRear + 0.09, d.belt + cabH * 0.50, 0, [0, 0, -0.30]);
    for (const sz of [d.W * 0.452, -d.W * 0.452]) {
      box('glass', 'sideWin', cabL * 0.86, cabH * 0.56, 0.03, cabX, d.belt + cabH * 0.60, sz);
    }
    for (const px of [cabFront - 0.10, cabRear + 0.10]) {
      for (const sz of [d.W * 0.452, -d.W * 0.452]) {
        box('paint', 'pillar', 0.09, cabH * 0.98, 0.05, px, d.belt + cabH * 0.52, sz);
      }
    }

    // شبكة + كشافات + فوانيس
    box('dark', 'grille', 0.05, 0.18, d.W * 0.50, front + 0.005, bodyY + 0.06, 0);
    for (const sz of [d.W * 0.33, -d.W * 0.33]) {
      box('lamp', 'hl', 0.05, 0.16, 0.26, front + 0.01, bodyY + 0.10, sz);
      box('red', 'tl', 0.05, 0.14, 0.30, back - 0.01, bodyY + 0.10, sz);
    }
    // اكصدامات كروم
    box('chrome', 'bumpF', 0.16, 0.14, d.W * 0.99, front - 0.02, d.sill + 0.10, 0);
    box('chrome', 'bumpR', 0.16, 0.14, d.W * 0.99, back + 0.02, d.sill + 0.10, 0);
    // مرايات
    for (const sz of [d.W * 0.53, -d.W * 0.53]) box('chrome', 'mirror', 0.10, 0.08, 0.05, cabFront - 0.18, d.belt + 0.10, sz);
    // حليات جانبية رفيعة (خط كروم على الباب)
    for (const sz of [d.W * 0.505, -d.W * 0.505]) box('chrome', 'strip', d.L * 0.62, 0.03, 0.02, 0, d.belt - 0.06, sz);
  }

  // رفارف فوق العجل — بتكسر شكل الصندوق الطويل
  for (const sx of [d.wb / 2, -d.wb / 2]) {
    for (const sz of [d.W * 0.50, -d.W * 0.50]) {
      const a = MeshBuilder.CreateCylinder('arch', { diameter: d.wheelR * 2.5, height: 0.06, tessellation: 14, arc: 0.62 }, scene);
      a.position.set(sx, d.wheelR + 0.02, sz);
      a.rotation.set(Math.PI / 2, 0, 0);
      a.rotation.z = Math.PI * 0.19;
      a.isPickable = false;
      parts.paint.push(a);
    }
  }

  // عجل + طاسات
  const wx = d.wb / 2, wz = d.W * 0.50;
  for (const sx of [wx, -wx]) {
    for (const sz of [wz, -wz]) {
      cyl('tyre', 'tyre', d.wheelR * 2, 0.22, sx, d.wheelR, sz, 'x');
      cyl('hub', 'hub', d.wheelR * 1.05, 0.235, sx, d.wheelR, sz, 'x');
    }
  }

  const out = [];
  for (const k in parts) {
    if (!parts[k].length) continue;
    const merged = Mesh.MergeMeshes(parts[k], true, true, undefined, false, false);
    if (!merged) continue;
    merged.name = 'classic_' + id + '_' + k;
    merged.material = M[k];
    merged.isPickable = false;
    out.push(merged);
  }
  return { root: out, spec, dims: d };
}
