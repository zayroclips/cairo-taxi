// معرض العربيات الكلاسيكية المصرية — وصفة المالك:
// الجسم كله مقطع واحد بلون العربية (كبوت ← زجاج ← سقف ← زجاج ← شنطة)،
// والزجاج ٤ مستطيلات مسطحة بس، متحطّة ١ سم برّه سطح الجسم. القوايم = الجسم نفسه.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';

export const CLASSIC_CARS = [
  { id: 'lada', ar: 'لادا 2107', en: 'Lada 2107', price: 0, rarity: 1, color: '#f4f4f0',
    L: 4.14, W: 1.62, sill: 0.30, belt: 0.92, roofY: 1.50, hood: 1.26, deck: 1.00, wheelR: 0.30, wb: 2.42,
    rear: 'trunk', power: 1.00, speed: 1.00, grip: 1.00 },
  { id: 'ashrteen', ar: 'عشرتين', en: 'ASHRTEEN', price: 600, rarity: 1, color: '#c9d2d6',
    L: 3.86, W: 1.54, sill: 0.28, belt: 0.88, roofY: 1.42, hood: 1.06, deck: 0.86, wheelR: 0.28, wb: 2.26,
    rear: 'trunk', power: 0.96, speed: 1.03, grip: 0.98 },
  { id: 'polonez', ar: 'بولونيز', en: 'POLONEZ 1500', price: 800, rarity: 2, color: '#b8332f',
    L: 4.06, W: 1.64, sill: 0.28, belt: 0.90, roofY: 1.44, hood: 1.18, deck: 0.30, wheelR: 0.29, wb: 2.46,
    rear: 'hatch', power: 1.06, speed: 1.06, grip: 1.02 },
  { id: 'qerda', ar: 'قردة', en: 'QERDA', price: 1000, rarity: 2, color: '#e0d7b8',
    L: 3.62, W: 1.50, sill: 0.28, belt: 0.88, roofY: 1.40, hood: 0.98, deck: 0.24, wheelR: 0.27, wb: 2.10,
    rear: 'hatch', power: 1.04, speed: 1.09, grip: 1.04 },
  { id: 'shahin', ar: 'الشاهين', en: 'SHAHIN 1600', price: 1200, rarity: 3, color: '#d8c9a3',
    L: 4.30, W: 1.66, sill: 0.30, belt: 0.94, roofY: 1.52, hood: 1.30, deck: 1.06, wheelR: 0.31, wb: 2.56,
    rear: 'trunk', power: 1.10, speed: 1.12, grip: 1.04 },
  { id: 'ramses', ar: 'رمسيس', en: 'RAMSES', price: 1400, rarity: 3, color: '#2f6fb5',
    L: 3.66, W: 1.52, sill: 0.28, belt: 0.86, roofY: 1.38, hood: 1.02, deck: 0.80, wheelR: 0.27, wb: 2.12,
    rear: 'trunk', power: 0.92, speed: 1.15, grip: 1.00 },
  { id: 'zalmoka', ar: 'زالموكا', en: 'ZALMOKA', price: 1600, rarity: 4, color: '#7d8f5c',
    L: 4.86, W: 1.80, sill: 0.36, belt: 1.02, roofY: 1.66, hood: 1.20, deck: 2.10, wheelR: 0.34, wb: 2.86,
    rear: 'bed', power: 1.08, speed: 1.18, grip: 1.08 },
  { id: 'shahreen', ar: 'فيات 128', en: 'FIAT 128', price: 1750, rarity: 4, color: '#2f3a45',
    L: 4.44, W: 1.70, sill: 0.28, belt: 0.90, roofY: 1.42, hood: 1.34, deck: 1.04, wheelR: 0.31, wb: 2.62,
    rear: 'fastback', power: 1.20, speed: 1.21, grip: 1.10 },
  { id: 'americani', ar: 'الأمريكي', en: 'THE AMERICAN', price: 1800, rarity: 4, color: '#7d1f24',
    L: 5.46, W: 1.98, sill: 0.26, belt: 0.88, roofY: 1.34, hood: 1.62, deck: 1.66, wheelR: 0.36, wb: 3.10,
    rear: 'trunk', power: 1.28, speed: 1.24, grip: 1.02 },
  { id: 'benz', ar: 'بنز', en: 'MERCEDES W123', price: 2600, rarity: 5, color: '#cfd3d6',
    L: 4.72, W: 1.78, sill: 0.30, belt: 0.94, roofY: 1.50, hood: 1.38, deck: 1.18, wheelR: 0.32, wb: 2.80,
    rear: 'trunk', power: 1.40, speed: 1.27, grip: 1.15 },
  { id: 'prem1', ar: 'مرسيدس 1985', en: 'Mercedes 1985', price: 4500, rarity: 5, color: '#2b3a4a', thumb: 'mercedes1985',
    L: 4.72, W: 1.78, sill: 0.32, belt: 1.02, roofY: 1.52, hood: 1.24, deck: 1.06, wheelR: 0.32, wb: 2.80,
    rear: 'trunk', power: 1.22, speed: 1.33, grip: 1.10 },
  { id: 'prem2', ar: 'كاترهام كلاسيك', en: 'CATERHAM CLASSIC', price: 6800, rarity: 5, color: '#8a1c1c', thumb: 'caterham',
    L: 3.60, W: 1.60, sill: 0.26, belt: 0.80, roofY: 1.10, hood: 0.92, deck: 0.78, wheelR: 0.30, wb: 2.20,
    rear: 'trunk', power: 1.35, speed: 1.36, grip: 1.18 },
  { id: 'prem3', ar: "شيفروليه إمبالا '67", en: "Chevrolet Impala '67", price: 9000, rarity: 5, color: '#101820', thumb: 'impala',
    L: 5.30, W: 1.98, sill: 0.34, belt: 1.08, roofY: 1.56, hood: 1.30, deck: 1.14, wheelR: 0.34, wb: 3.02,
    rear: 'trunk', power: 1.40, speed: 1.39, grip: 1.05 },
  { id: 'bmw', ar: 'بي إم', en: 'BMW E30', price: 3200, rarity: 5, color: '#1f5fa8',
    L: 4.36, W: 1.68, sill: 0.24, belt: 0.84, roofY: 1.32, hood: 1.40, deck: 0.98, wheelR: 0.31, wb: 2.60,
    rear: 'fastback', power: 1.60, speed: 1.30, grip: 1.20 },
  { id: 'verna', ar: 'هيونداي فيرنا', en: 'HYUNDAI VERNA', price: 9600, rarity: 5, color: '#4b6880', solidBody: true,
    L: 4.25, W: 1.67, sill: 0.32, belt: 0.95, roofY: 1.43, hood: 1.20, deck: 0.96, wheelR: 0.29, wb: 2.44,
    rear: 'trunk', power: 1.12, speed: 1.42, grip: 1.02 },
  { id: 'camry', ar: 'تويوتا كامري', en: 'TOYOTA CAMRY', price: 10500, rarity: 5, color: '#eeeeee', solidBody: true,
    L: 4.79, W: 1.82, sill: 0.33, belt: 0.96, roofY: 1.49, hood: 1.40, deck: 1.02, wheelR: 0.32, wb: 2.78,
    rear: 'trunk', power: 1.25, speed: 1.45, grip: 1.10 }
];

export const carById = (id) => CLASSIC_CARS.find((c) => c.id === id) || CLASSIC_CARS[0];

function mats(scene, color, twoSided) {
  const cache = scene.__classicMats || (scene.__classicMats = {});
  const key = 'p' + color + (twoSided ? ':2' : '');
  if (!cache[key]) {
    const m = new StandardMaterial('classicPaint' + color, scene);
    m.diffuseColor = Color3.FromHexString(color);
    if (twoSided) m.backFaceCulling = false;
    m.specularColor = new Color3(0.5, 0.5, 0.55);
    m.specularPower = 120;
    cache[key] = m;
  }
  if (!cache.glass) {
    const g = new StandardMaterial('classicGlass', scene);
    g.diffuseColor = new Color3(0.13, 0.16, 0.20);
    g.specularColor = new Color3(0.9, 0.95, 1);
    g.specularPower = 300;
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
    hl.emissiveColor = new Color3(0.5, 0.48, 0.38);
    cache.lamp = hl;
    const rl = new StandardMaterial('classicRed', scene);
    rl.diffuseColor = new Color3(0.68, 0.07, 0.07);
    rl.emissiveColor = new Color3(0.2, 0.02, 0.02);
    cache.red = rl;
    const dk = new StandardMaterial('classicDark', scene);
    dk.diffuseColor = new Color3(0.09, 0.09, 0.10);
    dk.specularColor = new Color3(0.07, 0.07, 0.07);
    cache.dark = dk;
  }
  return { paint: cache[key], glass: cache.glass, chrome: cache.chrome, tyre: cache.tyre, hub: cache.hub, lamp: cache.lamp, red: cache.red, dark: cache.dark };
}

function extrude(scene, name, pts, w) {
  const area = pts.reduce((a, p, i) => {
    const q = pts[(i + 1) % pts.length];
    return a + (p[0] * q[1] - q[0] * p[1]);
  }, 0);
  const ring = area < 0 ? pts.slice().reverse() : pts.slice();
  const halfW = w / 2, n = ring.length;
  const positions = [], indices = [], normals = [], uvs = [];
  for (let i = 0; i < n; i++) {
    positions.push(ring[i][0], ring[i][1], -halfW);
    positions.push(ring[i][0], ring[i][1], halfW);
    uvs.push(0, 0, 1, 1);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 2, b = ((i + 1) % n) * 2;
    indices.push(a, b, b + 1, a, b + 1, a + 1);
  }
  for (let i = 1; i < n - 1; i++) {
    indices.push(0, (i + 1) * 2, i * 2);
    indices.push(1, i * 2 + 1, (i + 1) * 2 + 1);
  }
  const vd = new VertexData();
  vd.positions = positions; vd.indices = indices; vd.uvs = uvs;
  VertexData.ComputeNormals(positions, indices, normals);
  vd.normals = normals;
  const mesh = new Mesh(name, scene);
  vd.applyToMesh(mesh, false);
  mesh.isPickable = false;
  return mesh;
}

export function buildClassic(scene, id, opts) {
  const c = carById(id);
  const M = mats(scene, (opts && opts.color) || c.color, c.solidBody);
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

  const front = c.L / 2, back = -c.L / 2;
  const hoodX = front - c.hood;
  const deckX = back + c.deck;
  const cabH = c.roofY - c.belt;
  const wsRun = cabH * 0.95;
  const rearRun = cabH * (c.rear === 'hatch' ? 0.22 : (c.rear === 'fastback' ? 1.6 : 0.95));
  const wsTopX = hoodX - wsRun;
  const rwTopX = deckX + rearRun;

  // جسم واحد بلون العربية: شنطة ← سقف ← كبوت ← مقدمة (المقطع كله، مفيش زجاج جواه)
  let bodyPts;
  if (c.rear === 'bed') {
    // بيك أب: الكابينة جزء من المقطع، والصندوق فتحة ورا
    bodyPts = [
      [back, c.sill], [back, c.belt], [deckX, c.belt], [wsTopX, c.roofY],
      [hoodX, c.belt], [front, c.belt - 0.05], [front, c.sill]
    ];
  } else {
    bodyPts = [
      [back, c.sill], [back, c.belt], [deckX, c.belt], [rwTopX, c.roofY],
      [wsTopX, c.roofY], [hoodX, c.belt], [front, c.belt - 0.05], [front, c.sill]
    ];
  }
  parts.paint.push(extrude(scene, 'body', bodyPts, c.W));

  if (c.rear === 'bed') {
    const bedL = Math.max(0.8, deckX - back);
    const bedX = back + bedL / 2;
    box('paint', 'bedFloor', bedL, 0.09, c.W * 0.96, bedX, c.belt - 0.02, 0);
    for (const sz of [c.W * 0.475, -c.W * 0.475]) box('paint', 'bedWall', bedL, 0.32, 0.07, bedX, c.belt + 0.14, sz);
    box('paint', 'tailGate', 0.08, 0.32, c.W * 0.96, back + 0.05, c.belt + 0.14, 0);
    box('dark', 'bedInner', bedL * 0.94, 0.02, c.W * 0.88, bedX, c.belt + 0.03, 0);
  }

  // الزجاج: ٤ مستطيلات مسطحة برّه سطح الجسم ١ سم
  const off = 0.01;
  const wsLen = Math.hypot(hoodX - wsTopX, cabH);
  const wsAng = Math.atan2(cabH, hoodX - wsTopX);
  box('glass', 'windF', wsLen * 0.94, 0.02, c.W * 0.80, (hoodX + wsTopX) / 2, (c.belt + c.roofY) / 2, 0, [0, 0, Math.PI - wsAng]);
  if (c.rear !== 'bed') {
    const rwLen = Math.hypot(deckX - rwTopX, cabH);
    const rwAng = Math.atan2(cabH, deckX - rwTopX);
    box('glass', 'windR', rwLen * 0.80, 0.02, c.W * 0.74, (deckX + rwTopX) / 2 - 0.03, (c.belt + c.roofY) / 2 - cabH * 0.06, 0, [0, 0, rwAng]);
  }
  // شبابيك الجنب: مستطيل مسطح على جنب الجسم
  const sideL = Math.max(0.6, (wsTopX - rwTopX) * 0.84);
  const sideH = cabH * 0.50;
  const sideX = (wsTopX + rwTopX) / 2;
  const sideY = c.belt + cabH * 0.44;
  for (const sz of [c.W / 2 + off, -(c.W / 2 + off)]) {
    box('glass', 'sideWin', sideL, sideH, 0.02, sideX, sideY, sz);
  }

  // تفاصيل: شبكة، كشافات، فوانيس، صادم، مرايات، شريط
  const bodyY = (c.sill + c.belt) / 2;
  box('dark', 'grille', 0.05, 0.20, c.W * 0.52, front + 0.005, bodyY + 0.04, 0);
  for (const sz of [c.W * 0.34, -c.W * 0.34]) {
    box('lamp', 'hl', 0.05, 0.17, 0.28, front + 0.01, bodyY + 0.08, sz);
    box('red', 'tl', 0.05, 0.15, 0.32, back - 0.01, bodyY + 0.06, sz);
  }
  box('chrome', 'bumpF', 0.16, 0.14, c.W * 0.99, front - 0.02, c.sill + 0.10, 0);
  box('chrome', 'bumpR', 0.16, 0.14, c.W * 0.99, back + 0.02, c.sill + 0.10, 0);
  for (const sz of [c.W * 0.53, -c.W * 0.53]) box('chrome', 'mirror', 0.10, 0.08, 0.05, hoodX - 0.10, c.belt + 0.12, sz);
  for (const sz of [c.W * 0.505, -c.W * 0.505]) box('chrome', 'strip', c.L * 0.58, 0.03, 0.02, 0, c.belt - 0.10, sz);

  // رفارف + ٤ عجل
  const wz = c.W * 0.50;
  for (const sx of [c.wb / 2, -c.wb / 2]) {
    for (const sz of [wz, -wz]) {
      const a = MeshBuilder.CreateCylinder('arch', { diameter: c.wheelR * 2.5, height: 0.06, tessellation: 16, arc: 0.62 }, scene);
      a.position.set(sx, c.wheelR + 0.02, sz);
      a.rotation.set(Math.PI / 2, 0, 0);
      a.rotation.z = Math.PI * 0.19;
      a.isPickable = false;
      parts.paint.push(a);
      cyl('dark', 'well', c.wheelR * 1.95, 0.18, sx, c.wheelR, sz * 0.88, 'x');
      cyl('tyre', 'tyre', c.wheelR * 2, 0.24, sx, c.wheelR, sz, 'x');
      cyl('hub', 'hub', c.wheelR * 1.05, 0.255, sx, c.wheelR, sz, 'x');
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
  return { root: out, spec: c, dims: c };
}
