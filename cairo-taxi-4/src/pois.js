// أماكن ثابتة في العالم (مترو · مطاعم · فنادق · مستشفيات · جوامع · معالم) + لافتة على الرصيف.
// كل مكان إحداثيه محسوب من شبكة الشوارع الموجودة، فمفيش أي تغيير في توليد المدينة.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';
import { isEn } from './i18n.js';

/* b496 (المالك): الدليل لازم يعرض فئات موجودة فعلًا، فالأماكن بقت حقيقية في العالم:
   كل واحد على رصيف بلوك، بلافتة عليها اسمه، وأيقونة على الخريطة. */
export const POI_TYPES = {
  metro:     { ar: 'مترو',     en: 'Metro',      color: '#22c3e6', glyph: 'م' },
  restaurant:{ ar: 'مطاعم',    en: 'Restaurants',color: '#ff9f43', glyph: 'ط' },
  hotel:     { ar: 'فنادق',    en: 'Hotels',     color: '#c07bff', glyph: 'ف' },
  hospital:  { ar: 'مستشفيات', en: 'Hospitals',  color: '#ff5c72', glyph: '+' },
  mosque:    { ar: 'جوامع',    en: 'Mosques',    color: '#4ade80', glyph: 'ج' },
  landmark:  { ar: 'معالم',    en: 'Landmarks',  color: '#ffd24a', glyph: '★' }
};

// side: الناحية اللي اللافتة واقفة عليها (w/e/n/s) — الوش بيتجه للشارع
export const POIS = [
  { id: 'mt1', type: 'metro',      i: 5, j: 6, side: 'n', ar: 'محطة مترو التحرير',            en: 'Tahrir Metro' },
  { id: 'mt2', type: 'metro',      i: 2, j: 3, side: 'w', ar: 'محطة مترو عبد الناصر',          en: 'Abdel Nasser Metro' },
  { id: 'rs1', type: 'restaurant', i: 4, j: 5, side: 'e', t: 0.42, ar: 'مطعم أبو طارق',           en: 'Abu Tarek' },
  { id: 'rs2', type: 'restaurant', i: 6, j: 7, side: 'w', ar: 'كشري التحرير',                  en: 'Koshary El Tahrir' },
  { id: 'rs3', type: 'restaurant', i: 3, j: 4, side: 'n', ar: 'مطعم الفلاح',                   en: 'El Fallah' },
  { id: 'rs4', type: 'restaurant', i: 7, j: 8, side: 's', ar: 'مشويات القاهرة',                en: 'Cairo Grill' },
  { id: 'ht1', type: 'hotel',      i: 1, j: 2, side: 'w', ar: 'فندق النيل',                    en: 'Nile Hotel' },
  { id: 'ht2', type: 'hotel',      i: 4, j: 5, side: 'e', t: 0.5, ar: 'فندق التحرير',            en: 'Tahrir Hotel' },
  { id: 'ht3', type: 'hotel',      i: 8, j: 9, side: 'e', ar: 'فندق كليوباترا',                en: 'Cleopatra Hotel' },
  { id: 'hs1', type: 'hospital',   i: 2, j: 6, side: 'e', ar: 'مستشفى القصر العيني',           en: 'Kasr El Aini Hospital' },
  { id: 'hs2', type: 'hospital',   i: 9, j: 4, side: 'w', ar: 'مستشفى النيل',                  en: 'Nile Hospital' },
  { id: 'ms1', type: 'mosque',     i: 4, j: 5, side: 'e', t: 0.58, ar: 'جامع الحسين',              en: 'El Hussein Mosque' },
  { id: 'ms2', type: 'mosque',     i: 7, j: 3, side: 's', ar: 'جامع النور',                    en: 'El Nour Mosque' },
  { id: 'ms3', type: 'mosque',     i: 9, j: 9, side: 'e', ar: 'جامع الرحمة',                   en: 'El Rahma Mosque' },
  { id: 'lm1', type: 'landmark',   i: 5, j: 4, side: 's', ar: 'المتحف المصري',                 en: 'Egyptian Museum' },
  { id: 'lm2', type: 'landmark',   i: 5, j: 7, side: 'e', ar: 'مجمع التحرير',                  en: 'Mogamma' }
];

const ns = STREETS.filter((s) => s.axis === 'z').sort((a, b) => a.idx - b.idx);
const ew = STREETS.filter((s) => s.axis === 'x').sort((a, b) => a.idx - b.idx);

function blockRect(i, j) {
  return {
    x0: ns[i].c + ns[i].w / 2, x1: ns[i + 1].c - ns[i + 1].w / 2,
    z0: ew[j].c + ew[j].w / 2, z1: ew[j + 1].c - ew[j + 1].w / 2
  };
}

// نقطة على الرصيف (٤ م جوّه البلوك) + اتجاه اللافتة للشارع
function spot(p) {
  const b = blockRect(p.i, p.j);
  const inset = 1.9;
  // t = مكان اللافتة على طول الضلع (0..1) — بيسمح بثلاث لافتات على نفس الرصيف
  const t = p.t == null ? 0.5 : p.t;
  const lz = b.z0 + 5 + (b.z1 - b.z0 - 10) * t;
  const lx = b.x0 + 5 + (b.x1 - b.x0 - 10) * t;
  if (p.side === 'w') return { x: b.x0 + inset, z: lz, yaw: -Math.PI / 2 };
  if (p.side === 'e') return { x: b.x1 - inset, z: lz, yaw: Math.PI / 2 };
  if (p.side === 'n') return { x: lx, z: b.z0 + inset, yaw: Math.PI };
  return { x: lx, z: b.z1 - inset, yaw: 0 };
}

export function createPois(scene) {
  const list = [];
  for (const p of POIS) {
    const s = spot(p);
    const t = POI_TYPES[p.type] || POI_TYPES.landmark;
    list.push({ id: p.id, type: p.type, x: s.x, z: s.z, yaw: s.yaw, name: p.ar, nameEn: p.en, color: t.color });
  }

  /* b497: أطلس اللافتات + بناء الكواد بنفس اصطلاح city.js (wallMesh) — ده المسار
     اللي لافتات أسماء الشوارع في اللعبة بتترسم بيه، فالنص العربي بيطلع صح. */
  const ROW = 96, W = 768, H = ROW * list.length;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.textBaseline = 'middle';
  const uvsAt = [];
  list.forEach((p, k) => {
    const y = k * ROW;
    const t = POI_TYPES[p.type] || POI_TYPES.landmark;
    ctx.fillStyle = '#0b1620';
    ctx.fillRect(0, y, W, ROW);
    ctx.fillStyle = t.color;
    ctx.fillRect(0, y, 12, ROW);
    ctx.beginPath();
    ctx.arc(58, y + ROW / 2, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#06131c';
    ctx.font = 'bold 40px Tahoma, Arial';
    ctx.textAlign = 'center';
    ctx.fillText(t.glyph, 58, y + ROW / 2 + 2);
    ctx.fillStyle = '#eaf6ff';
    ctx.textAlign = 'right';
    ctx.direction = 'rtl';
    ctx.font = 'bold 46px Cairo, Tahoma, Arial';
    ctx.fillText(isEn() ? p.nameEn : p.name, W - 24, y + ROW / 2 + 2);
    uvsAt.push({ u0: 4 / W, u1: (W - 4) / W, v0: (y + 4) / H, v1: (y + ROW - 4) / H });
  });
  const dt = new DynamicTexture('poiAtlas', { width: W, height: H }, scene, true);
  dt.getContext().drawImage(cv, 0, 0);
  dt.update(false);
  dt.anisotropicFilteringLevel = 4;

  const mat = new StandardMaterial('poiMat', scene);
  mat.diffuseTexture = dt;
  mat.emissiveTexture = dt;
  mat.emissiveColor = new Color3(0.9, 0.9, 0.9);
  mat.diffuseColor = new Color3(0, 0, 0);
  mat.specularColor = new Color3(0.05, 0.05, 0.05);
  mat.backFaceCulling = false;

  const pos = [], nor = [], uvs = [], idx = [];
  const BW = 4.6, BH = 1.15, BY = 2.55;
  list.forEach((p, k) => {
    const c = Math.cos(p.yaw), sn = Math.sin(p.yaw);
    const hw = BW / 2, hh = BH / 2;
    const lx = [-hw, hw, hw, -hw], ly = [hh, hh, -hh, -hh];
    const u = uvsAt[k];
    /* b499: اللافتة كانت معكوسة أفقي (النص بيتقرا من الشمال) — ترتيب الـu بيتقلب هنا */
    const tu = [u.u1, u.u0, u.u0, u.u1], tv = [u.v0, u.v0, u.v1, u.v1];
    const base = pos.length / 3;
    for (let i = 0; i < 4; i++) {
      pos.push(p.x + lx[i] * c, BY + ly[i], p.z - lx[i] * sn);
      nor.push(sn, 0, c);
      uvs.push(tu[i], tv[i]);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const board = new Mesh('poiBoards', scene);
  const vd = new VertexData();
  vd.positions = pos; vd.normals = nor; vd.uvs = uvs; vd.indices = idx;
  vd.applyToMesh(board, false);
  board.material = mat;
  board.isPickable = false;
  board.receiveShadows = true;

  // العمود: بوكس واحد + instances
  const poleMaster = MeshBuilder.CreateBox('poiPoleM', { width: 0.16, height: BY + BH / 2, depth: 0.16 }, scene);
  const poleMat = new StandardMaterial('poiPoleMat', scene);
  poleMat.diffuseColor = new Color3(0.16, 0.18, 0.2);
  poleMat.specularColor = new Color3(0.1, 0.1, 0.1);
  poleMaster.material = poleMat;
  poleMaster.isVisible = false;
  poleMaster.isPickable = false;
  for (const p of list) {
    const inst = poleMaster.createInstance('poiPole_' + p.id);
    inst.position.set(p.x, (BY + BH / 2) / 2, p.z);
    inst.isPickable = false;
  }

  return {
    list,
    types: POI_TYPES,
    count: (t) => list.filter((p) => p.type === t).length,
    dispose: () => { try { board.dispose(); poleMaster.dispose(); mat.dispose(); dt.dispose(); } catch (e) {} }
  };
}
