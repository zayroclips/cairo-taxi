// معرض العربيات الكلاسيكية المصرية — ١٢ عربية procedural low-poly
// القاعدة: الصورة الظلية هي اللي بتفرّق، مش التفاصيل. كل عربية ليها أبعادها ونوع مؤخرتها ولونها.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

// rear: trunk (شنطة) · hatch (باب خلفي) · fastback (ظهر مايل) · bed (صندوق بيك أب مفتوح)
export const CLASSIC_CARS = [
  { id: 'lada', ar: 'لادا ٢١٠٧', en: 'LADA 2107', price: 1500, rarity: 1, color: '#f4f4f0', rear: 'trunk', roof: 'flat',
    L: 4.14, W: 1.62, sill: 0.34, belt: 0.96, roofY: 1.54, hood: 1.14, deck: 0.94, wheelR: 0.30, wb: 2.42, power: 1.00, speed: 1.00, grip: 1.00 },
  { id: 'ashrteen', ar: 'عشرتين', en: 'ASHRTEEN', price: 1800, rarity: 1, color: '#c9d2d6', rear: 'trunk', roof: 'round',
    L: 3.86, W: 1.54, sill: 0.32, belt: 0.90, roofY: 1.42, hood: 1.02, deck: 0.82, wheelR: 0.28, wb: 2.26, power: 0.96, speed: 0.98, grip: 0.98 },
  { id: 'polonez', ar: 'بولونيز', en: 'POLONEZ 1500', price: 2600, rarity: 2, color: '#b8332f', rear: 'hatch', roof: 'sport',
    L: 4.06, W: 1.64, sill: 0.30, belt: 0.94, roofY: 1.50, hood: 1.10, deck: 0.34, wheelR: 0.29, wb: 2.46, power: 1.06, speed: 1.04, grip: 1.02 },
  { id: 'qerda', ar: 'قردة', en: 'QERDA', price: 3200, rarity: 2, color: '#e0d7b8', rear: 'hatch', roof: 'round',
    L: 3.62, W: 1.50, sill: 0.30, belt: 0.92, roofY: 1.46, hood: 0.88, deck: 0.26, wheelR: 0.27, wb: 2.10, power: 1.04, speed: 1.02, grip: 1.04 },
  { id: 'khonfesa', ar: 'خنفسة', en: 'VW BEETLE', price: 4200, rarity: 3, color: '#9ac36a', rear: 'beetle', roof: 'round',
    L: 4.04, W: 1.56, sill: 0.30, belt: 0.92, roofY: 1.52, hood: 0.74, deck: 0.66, wheelR: 0.29, wb: 2.40, power: 0.94, speed: 0.96, grip: 1.06 },
  { id: 'shahin', ar: 'الشاهين', en: 'SHAHIN 1600', price: 5000, rarity: 3, color: '#d8c9a3', rear: 'trunk', roof: 'flat',
    L: 4.30, W: 1.66, sill: 0.32, belt: 0.98, roofY: 1.58, hood: 1.18, deck: 1.02, wheelR: 0.31, wb: 2.56, power: 1.10, speed: 1.06, grip: 1.04 },
  { id: 'ramses', ar: 'رمسيس', en: 'RAMSES', price: 5800, rarity: 3, color: '#2f6fb5', rear: 'trunk', roof: 'round',
    L: 3.66, W: 1.52, sill: 0.30, belt: 0.88, roofY: 1.44, hood: 0.96, deck: 0.78, wheelR: 0.27, wb: 2.12, power: 0.92, speed: 0.94, grip: 1.00 },
  { id: 'zalmoka', ar: 'زالموكا', en: 'ZALMOKA', price: 7500, rarity: 4, color: '#7d8f5c', rear: 'bed', roof: 'flat',
    L: 4.86, W: 1.80, sill: 0.38, belt: 1.04, roofY: 1.72, hood: 1.16, deck: 1.92, wheelR: 0.34, wb: 2.86, power: 1.08, speed: 1.02, grip: 1.08 },
  { id: 'shahreen', ar: 'شاهرين', en: 'SHAHREEN', price: 9000, rarity: 4, color: '#2f3a45', rear: 'trunk', roof: 'sport',
    L: 4.44, W: 1.70, sill: 0.30, belt: 0.94, roofY: 1.50, hood: 1.24, deck: 1.06, wheelR: 0.31, wb: 2.62, power: 1.20, speed: 1.12, grip: 1.10 },
  { id: 'americani', ar: 'الأمريكي', en: 'THE AMERICAN', price: 12000, rarity: 4, color: '#7d1f24', rear: 'trunk', roof: 'flat',
    L: 5.46, W: 1.98, sill: 0.30, belt: 0.92, roofY: 1.42, hood: 1.58, deck: 1.62, wheelR: 0.36, wb: 3.10, power: 1.28, speed: 1.18, grip: 1.02 },
  { id: 'benz', ar: 'بنز', en: 'MERCEDES W123', price: 16000, rarity: 5, color: '#cfd3d6', rear: 'trunk', roof: 'flat',
    L: 4.72, W: 1.78, sill: 0.32, belt: 0.98, roofY: 1.56, hood: 1.30, deck: 1.16, wheelR: 0.32, wb: 2.80, power: 1.40, speed: 1.22, grip: 1.15 },
  { id: 'bmw', ar: 'بي إم', en: 'BMW E30', price: 20000, rarity: 5, color: '#1f5fa8', rear: 'fastback', roof: 'sport',
    L: 4.36, W: 1.68, sill: 0.26, belt: 0.88, roofY: 1.36, hood: 1.34, deck: 0.92, wheelR: 0.31, wb: 2.60, power: 1.60, speed: 1.32, grip: 1.20 }
];

export const carById = (id) => CLASSIC_CARS.find((c) => c.id === id) || CLASSIC_CARS[0];

function mats(scene, color) {
  const cache = scene.__classicMats || (scene.__classicMats = {});
  const key = 'p' + color;
  if (!cache[key]) {
    const m = new StandardMaterial('classicPaint' + color, scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor = new Color3(0.55, 0.55, 0.6);
    m.specularPower = 110;
    cache[key] = m;
  }
  if (!cache.glass) {
    const g = new StandardMaterial('classicGlass', scene);
    g.diffuseColor = new Color3(0.07, 0.10, 0.13);
    g.specularColor = new Color3(0.95, 1, 1);
    g.specularPower = 280;
    cache.glass = g;
    const c = new StandardMaterial('classicChrome', scene);
    c.diffuseColor = new Color3(0.80, 0.83, 0.86);
    c.specularColor = new Color3(1, 1, 1);
    c.specularPower = 320;
    cache.chrome = c;
    const t = new StandardMaterial('classicTyre', scene);
    t.diffuseColor = new Color3(0.06, 0.06, 0.07);
    t.specularColor = new Color3(0.04, 0.04, 0.04);
    cache.tyre = t;
    const h = new StandardMaterial('classicHub', scene);
    h.diffuseColor = new Color3(0.84, 0.85, 0.87);
    h.specularColor = new Color3(0.95, 0.95, 0.95);
    cache.hub = h;
    const hl = new StandardMaterial('classicLamp', scene);
    hl.diffuseColor = new Color3(1, 0.98, 0.9);
    hl.emissiveColor = new Color3(0.55, 0.52, 0.42);
    cache.lamp = hl;
    const rl = new StandardMaterial('classicRed', scene);
    rl.diffuseColor = new Color3(0.68, 0.07, 0.07);
    rl.emissiveColor = new Color3(0.22, 0.02, 0.02);
    cache.red = rl;
    const dk = new StandardMaterial('classicDark', scene);
    dk.diffuseColor = new Color3(0.09, 0.09, 0.10);
    dk.specularColor = new Color3(0.07, 0.07, 0.07);
    cache.dark = dk;
  }
  return { paint: cache[key], glass: cache.glass, chrome: cache.chrome, tyre: cache.tyre, hub: cache.hub, lamp: cache.lamp, red: cache.red, dark: cache.dark };
}

export function buildClassic(scene, id, opts) {
  const spec = carById(id);
  const M = mats(scene, (opts && opts.color) || spec.color);
  const d = spec;
  const parts = { paint: [], glass: [], chrome: [], tyre: [], hub: [], lamp: [], red: [], dark: [] };
  const box = (list, name, w, h, dp, x, y, z, rot) => {
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: dp }, scene);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0);
    m.isPickable = false; parts[list].push(m); return m;
  };
  const cyl = (list, name, dia, h, x, y, z, axis) => {
    const m = MeshBuilder.CreateCylinder(name, { diameter: dia, height: h, tessellation: 18 }, scene);
    m.position.set(x, y, z);
    if (axis === 'x') m.rotation.z = Math.PI / 2;
    if (axis === 'z') m.rotation.x = Math.PI / 2;
    m.isPickable = false; parts[list].push(m); return m;
  };
  const sph = (list, name, dia, x, y, z, sx, sy, sz) => {
    const m = MeshBuilder.CreateSphere(name, { diameter: dia, segments: 14 }, scene);
    m.position.set(x, y, z); m.scaling.set(sx, sy, sz);
    m.isPickable = false; parts[list].push(m); return m;
  };

  const front = d.L / 2, back = -d.L / 2;
  const hoodLen = d.rear === 'bed' ? d.hood : (d.rear === 'hatch' ? d.L * 0.26 : (d.rear === 'fastback' ? d.L * 0.31 : d.L * 0.30));
  const deckLen = d.rear === 'hatch' ? d.L * 0.07 : (d.rear === 'fastback' ? d.L * 0.19 : d.L * 0.25);
  d.hood = hoodLen; d.deck = deckLen;
  d.roofY = d.belt + 0.62;
  const bodyH = d.belt - d.sill, bodyY = d.sill + bodyH / 2;

  if (d.rear === 'beetle') {
    sph('paint', 'bLower', 1, 0, d.sill + 0.16, 0, d.L * 0.50, 0.70, d.W * 0.56);
    sph('paint', 'bUpper', 1, -0.05, d.sill + 0.40, 0, d.L * 0.44, 0.66, d.W * 0.50);
    sph('glass', 'bGlass', 1, -0.02, d.sill + 0.48, 0, d.L * 0.395, 0.56, d.W * 0.472);
    for (const sx of [d.wb / 2, -d.wb / 2]) {
      for (const sz of [d.W * 0.46, -d.W * 0.46]) sph('paint', 'bFender', 1, sx, d.wheelR + 0.06, sz, d.wheelR * 2.5, d.wheelR * 1.7, 0.34);
    }
    cyl('chrome', 'bumpF', 0.12, d.W * 0.86, front - 0.12, d.sill + 0.18, 0, 'z');
    cyl('chrome', 'bumpR', 0.12, d.W * 0.86, back + 0.12, d.sill + 0.18, 0, 'z');
    for (const sz of [d.W * 0.28, -d.W * 0.28]) {
      sph('lamp', 'hl', 0.24, front - 0.30, d.sill + 0.30, sz, 1, 1, 1);
      sph('red', 'tl', 0.15, back + 0.26, d.sill + 0.28, sz, 1, 1, 1);
    }
  } else {
    // جسم سفلي
    box('paint', 'body', d.L, bodyH, d.W, 0, bodyY, 0);
    // خط الكبوت
    box('paint', 'hoodLip', 0.05, 0.05, d.W * 0.99, front - d.hood, d.belt, 0);

    const cabFront = front - d.hood;
    const cabRear = back + d.deck;
    const cabL = Math.max(1.10, cabFront - cabRear);
    const cabX = (cabFront + cabRear) / 2;
    const cabH = d.roofY - d.belt;

    if (d.rear === 'bed') {
      // بيك أب: كابينة قصيرة قدام + صندوق مفتوح ورا
      const cabOnlyL = 1.34;
      const cFront = front - d.hood;
      const cRear = cFront - cabOnlyL;
      box('paint', 'cabin', cabOnlyL, cabH, d.W * 0.94, (cFront + cRear) / 2, d.belt + cabH / 2, 0);
      box('paint', 'roof', cabOnlyL * 0.94, 0.07, d.W * 0.92, (cFront + cRear) / 2, d.roofY + 0.02, 0);
      box('glass', 'windF', 0.06, cabH * 0.92, d.W * 0.84, cFront - 0.06, d.belt + cabH * 0.52, 0, [0, 0, 0.26]);
      box('glass', 'windR', 0.05, cabH * 0.80, d.W * 0.82, cRear + 0.05, d.belt + cabH * 0.50, 0);
      for (const sz of [d.W * 0.472, -d.W * 0.472]) box('glass', 'sideWin', cabOnlyL * 0.80, cabH * 0.52, 0.03, (cFront + cRear) / 2, d.belt + cabH * 0.58, sz);
      // صندوق مفتوح: أرضية + حيطة يمين وشمال + باب خلفي
      const bedL = Math.max(0.9, (cRear - 0.06) - back);
      const bedX = back + bedL / 2;
      box('paint', 'bedFloor', bedL, 0.08, d.W * 0.94, bedX, d.belt - 0.02, 0);
      for (const sz of [d.W * 0.465, -d.W * 0.465]) box('paint', 'bedWall', bedL, 0.34, 0.06, bedX, d.belt + 0.15, sz);
      box('paint', 'tailGate', 0.07, 0.34, d.W * 0.94, back + 0.04, d.belt + 0.15, 0);
      box('dark', 'bedInner', bedL * 0.96, 0.03, d.W * 0.86, bedX, d.belt + 0.01, 0);
    } else {
      // صالون: بوكس بلون العربية + زجاج
      box('paint', 'cabin', cabL * 0.97, cabH, d.W * 0.90, cabX, d.belt + cabH / 2, 0);
      box('paint', 'roof', cabL * 0.84, 0.07, d.W * 0.87, cabX, d.roofY + 0.02, 0);
      const slopeF = d.rear === 'fastback' ? 0.34 : 0.26;
      box('glass', 'windF', 0.06, cabH * 0.94, d.W * 0.80, cabFront - 0.08, d.belt + cabH * 0.52, 0, [0, 0, slopeF]);
      box('glass', 'windR', 0.06, cabH * 0.88, d.W * 0.78, cabRear + 0.08, d.belt + cabH * 0.50, 0, [0, 0, -slopeF - (d.rear === 'fastback' ? 0.18 : 0)]);
      for (const sz of [d.W * 0.452, -d.W * 0.452]) {
        box('glass', 'sideWin', cabL * 0.86, cabH * 0.56, 0.03, cabX, d.belt + cabH * 0.60, sz);
      }
      for (const px of [cabFront - 0.09, cabRear + 0.09]) {
        for (const sz of [d.W * 0.452, -d.W * 0.452]) box('paint', 'pillar', 0.08, cabH * 0.98, 0.05, px, d.belt + cabH * 0.52, sz);
      }
      // سقف متدرّج: رياضي = السقف مايل لورا، مدوّر = قبة
      if (d.roof === 'sport') {
        box('paint', 'roofSlope', 0.05, cabH * 0.9, d.W * 0.86, cabRear + cabL * 0.12, d.belt + cabH * 0.55, 0, [0, 0, -0.55]);
      } else if (d.roof === 'round') {
        sph('paint', 'roofDome', 1, cabX - cabL * 0.06, d.roofY - 0.02, 0, cabL * 0.52, cabH * 0.42, d.W * 0.44);
      }
      if (d.rear === 'trunk') box('paint', 'deckLip', 0.05, 0.05, d.W * 0.99, back + d.deck, d.belt, 0);
    }

    // شبكة + كشافات + فوانيس
    box('dark', 'grille', 0.05, 0.20, d.W * 0.52, front + 0.005, bodyY + 0.06, 0);
    for (const sz of [d.W * 0.34, -d.W * 0.34]) {
      box('lamp', 'hl', 0.05, 0.17, 0.28, front + 0.01, bodyY + 0.10, sz);
      box('red', 'tl', 0.05, 0.15, 0.32, back - 0.01, bodyY + 0.10, sz);
    }
    // صادم كروم
    box('chrome', 'bumpF', 0.16, 0.15, d.W * 0.99, front - 0.02, d.sill + 0.11, 0);
    box('chrome', 'bumpR', 0.16, 0.15, d.W * 0.99, back + 0.02, d.sill + 0.11, 0);
    // مرايات + شريط جانبي
    for (const sz of [d.W * 0.53, -d.W * 0.53]) box('chrome', 'mirror', 0.10, 0.08, 0.05, cabFront - 0.16, d.belt + 0.10, sz);
    for (const sz of [d.W * 0.505, -d.W * 0.505]) box('chrome', 'strip', d.L * 0.60, 0.03, 0.02, 0, d.belt - 0.07, sz);
  }

  // رفارف فوق العجل
  for (const sx of [d.wb / 2, -d.wb / 2]) {
    for (const sz of [d.W * 0.50, -d.W * 0.50]) {
      const a = MeshBuilder.CreateCylinder('arch', { diameter: d.wheelR * 2.45, height: 0.05, tessellation: 14, arc: 0.6 }, scene);
      a.position.set(sx, d.wheelR + 0.02, sz);
      a.rotation.set(Math.PI / 2, 0, 0);
      a.rotation.z = Math.PI * 0.2;
      a.isPickable = false;
      parts.paint.push(a);
    }
  }

  // ٤ عجل + طاسات
  const wx = d.wb / 2, wz = d.W * 0.50;
  for (const sx of [wx, -wx]) {
    for (const sz of [wz, -wz]) {
      cyl('tyre', 'tyre', d.wheelR * 2, 0.26, sx, d.wheelR, sz, 'x');
      cyl('hub', 'hub', d.wheelR * 1.05, 0.275, sx, d.wheelR, sz, 'x');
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
