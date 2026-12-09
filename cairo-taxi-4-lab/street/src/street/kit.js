// كيت تفاصيل الشارع المصري: مباني، بلكونات، تكييفات، خزانات، أطباق دش، غسيل،
// محلات بلافتات، لوحات أسماء شوارع، أرقام عقارات، أرصفة وبلدورات وعلامات طريق، وعناصر شارع.
// كل العناصر المتكررة بتترسم بـthin instances (رسمة واحدة لكل نوع) عشان الأداء.

import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Matrix, Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import {
  asphaltTexture, sidewalkTexture, plasterTexture, facadeTexture, signTexture,
  streetPlateTexture, houseNumberTexture, shopGlassTexture, awningTexture,
  pbr, rng, shade, toArabicDigits,
} from './textures.js';
import { SHOPS, SHOP_FALLBACK, STREETS, TAGLINES } from './names.js';

// مقياس حقيقي بالمتر
export const SCALE = {
  lane: 3.2,
  roadMain: 16,      // ٤ حارات + هامش
  roadSide: 12,
  sidewalk: 2.5,
  curbH: 0.15,
  curbW: 0.28,
  floorH: 3.2,
  groundH: 4.2,
  parapet: 0.9,
  balconyDepth: 1.05,
  balconyRailH: 1.0,
  shopSignH: 0.95,
  plateY: 3.6,
};

const IDENTITY = () => Matrix.Identity();

export class StreetKit {
  constructor(scene, { quality = 'high', seed = 1234 } = {}) {
    this.scene = scene;
    this.quality = quality;
    this.seed = seed;
    this.root = new TransformNode('street-kit', scene);
    this.pools = new Map();      // name -> {mesh, mats:[], tier}
    this._m = null;              // مصفوفة المبنى الحالي (للنسخ المكررة)
    this.materials = {};
    this._initMaterials();
    this.stats = { buildings: 0, shops: 0, signs: 0, instances: 0 };
  }

  // ---------- مواد ----------
  _initMaterials() {
    const s = this.scene;
    const plasterTex = plasterTexture(s, { seed: 3 });
    const plasterTex2 = plasterTexture(s, { base: '#cfc0a4', seed: 9 });
    const plasterTex3 = plasterTexture(s, { base: '#c9b7a6', seed: 17 });
    const asphalt = asphaltTexture(s, { seed: 7 });
    const walk = sidewalkTexture(s, { seed: 21 });

    this.materials.asphalt = pbr(s, 'm-asphalt', { albedo: asphalt, rough: 0.95, color: '#ffffff' });
    this.materials.sidewalk = pbr(s, 'm-walk', { albedo: walk, rough: 0.92, color: '#ffffff' });
    this.materials.curb = pbr(s, 'm-curb', { color: '#9c9484', rough: 0.9 });
    this.materials.curbPaint = pbr(s, 'm-curb-paint', { color: '#c9c3b4', rough: 0.85 });
    this.materials.concrete = pbr(s, 'm-concrete', { color: '#c6bfb0', rough: 0.93 });
    this.materials.concreteDark = pbr(s, 'm-concrete-dark', { color: '#8e8779', rough: 0.95 });
    this.materials.glass = pbr(s, 'm-glass', { color: '#7f929f', rough: 0.34, metal: 0.18, emissive: '#141a1f' });
    this.materials.glass2 = pbr(s, 'm-glass2', { color: '#5d707c', rough: 0.28, metal: 0.22, emissive: '#101519' });
    this.materials.glassLit = pbr(s, 'm-glassLit', { color: '#c9a877', rough: 0.45, metal: 0.05, emissive: '#4a3417' });
    this.materials.metal = pbr(s, 'm-metal', { color: '#7d848a', rough: 0.52, metal: 0.35 });
    this.materials.metalLight = pbr(s, 'm-metal-light', { color: '#9aa0a4', rough: 0.45, metal: 0.8 });
    this.materials.white = pbr(s, 'm-white', { color: '#e9e6dd', rough: 0.6 });
    this.materials.plastic = pbr(s, 'm-plastic', { color: '#eef1f3', rough: 0.5 });
    this.materials.dish = pbr(s, 'm-dish', { color: '#b9bcc0', rough: 0.4, metal: 0.3 });
    this.materials.wood = pbr(s, 'm-wood', { color: '#4a3423', rough: 0.8 });
    this.materials.paint = pbr(s, 'm-paint', { color: '#f2f0e6', rough: 0.55, emissive: '#2a2a26' });
    this.materials.paintYellow = pbr(s, 'm-paint-y', { color: '#d8b03a', rough: 0.6 });
    this.materials.lamp = pbr(s, 'm-lamp', { color: '#9aa3a8', rough: 0.42, metal: 0.55 });
    this.materials.bulb = pbr(s, 'm-bulb', { color: '#fff3d0', rough: 0.3, emissive: '#8a7a4a' });
    this.materials.green = pbr(s, 'm-green', { color: '#3f6440', rough: 0.92 });
    this.materials.trunk = pbr(s, 'm-trunk', { color: '#4b3a2a', rough: 0.95 });
    this.materials.laundry = [
      pbr(s, 'm-l1', { color: '#e8e2d0', rough: 0.9 }),
      pbr(s, 'm-l2', { color: '#c95b4b', rough: 0.9 }),
      pbr(s, 'm-l3', { color: '#4d7ea8', rough: 0.9 }),
      pbr(s, 'm-l4', { color: '#d9b44a', rough: 0.9 }),
    ];
    this.plasters = [
      pbr(s, 'm-plaster-a', { albedo: plasterTex, rough: 0.95 }),
      pbr(s, 'm-plaster-b', { albedo: plasterTex2, rough: 0.95 }),
      pbr(s, 'm-plaster-c', { albedo: plasterTex3, rough: 0.95 }),
    ];
    plasterTex.uScale = 6; plasterTex.vScale = 6;
    plasterTex2.uScale = 6; plasterTex2.vScale = 6;
    plasterTex3.uScale = 6; plasterTex3.vScale = 6;
    this.asphaltTex = asphalt; this.walkTex = walk;
    this._facadeCache = new Map();
  }

  facadeMat(baseColor, floors, cols, seed) {
    const key = `${baseColor}|${floors}|${cols}|${seed}`;
    if (this._facadeCache.has(key)) return this._facadeCache.get(key);
    const t = facadeTexture(this.scene, { base: baseColor, floors, cols, seed });
    const m = pbr(this.scene, 'm-facade-' + seed, { albedo: t, rough: 0.95 });
    this._facadeCache.set(key, m);
    return m;
  }

  // ---------- بول تجميع (thin instances) ----------
  pool(name, kind, material, tier = 0) {
    const key = name + '|' + (material.name || 'm');
    if (this.pools.has(key)) return this.pools.get(key);
    let mesh;
    if (kind === 'box') mesh = MeshBuilder.CreateBox('pi-' + key, { size: 1 }, this.scene);
    else if (kind === 'cyl') mesh = MeshBuilder.CreateCylinder('pi-' + key, { diameter: 1, height: 1, tessellation: 12 }, this.scene);
    else mesh = MeshBuilder.CreatePlane('pi-' + key, { size: 1, sideOrientation: 2 }, this.scene);
    mesh.material = material;
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    mesh.parent = this.root;
    const p = { mesh, mats: [], tier, kind };
    this.pools.set(key, p);
    return p;
  }

  add(pool, { pos = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] }) {
    if (!pool.owners) pool.owners = [];
    const m = Matrix.Compose(
      new Vector3(scale[0], scale[1], scale[2]),
      Quaternion.FromEulerAngles(rot[0], rot[1], rot[2]),
      new Vector3(pos[0], pos[1], pos[2]),
    );
    // multiplyInPlace في Babylon 8 بتطلع مصفوفة غلط هنا — لازم multiply
    pool.mats.push(this._m ? m.multiply(this._m) : m);
    pool.owners.push(this._owner || 0);
    this.stats.instances++;
  }

  commit() {
    for (const p of this.pools.values()) {
      if (!p.mats.length) { p.mesh.setEnabled(false); continue; }
      const arr = new Float32Array(p.mats.length * 16);
      p.mats.forEach((m, i) => m.copyToArray(arr, i * 16));
      p.mesh.thinInstanceSetBuffer('matrix', arr, 16, true);
      p.mesh.alwaysSelectAsActiveMesh = true;
    }
  }

  // ---------- الأرضية والأرصفة ----------
  ground({ length = 300, width = 300, y = 0 } = {}) {
    const g = MeshBuilder.CreateGround('ground', { width, height: length, subdivisions: 2 }, this.scene);
    g.material = this.materials.asphalt;
    g.position.y = y;
    g.receiveShadows = true;
    g.parent = this.root;
    return g;
  }

  road({ axis = 'z', length = 120, width = 16, center = [0, 0] }) {
    const road = MeshBuilder.CreateGround('road', { width: axis === 'z' ? width : length, height: axis === 'z' ? length : width }, this.scene);
    road.material = this.materials.asphalt;
    road.position.set(center[0], 0.001, center[1]);
    road.receiveShadows = true;
    road.parent = this.root;
    return road;
  }

  // رصيف + بلدورة على جنب واحد
  walkMaterial(length, width) {
    const u = Math.max(1, Math.round(length / 2.4));
    const v = Math.max(1, Math.round(width / 2.4));
    const key = u + 'x' + v;
    if (!this._walkMats) this._walkMats = new Map();
    if (this._walkMats.has(key)) return this._walkMats.get(key);
    const t = sidewalkTexture(this.scene, { seed: 21 });
    t.uScale = u; t.vScale = v;
    const m = pbr(this.scene, 'm-walk-' + key, { albedo: t, rough: 0.92 });
    this._walkMats.set(key, m);
    return m;
  }

  sidewalk({ axis = 'z', length = 120, center = [0, 0], side = 1, roadWidth = 16, width = SCALE.sidewalk }) {
    const w = width, h = SCALE.curbH;
    const off = side * (roadWidth / 2 + w / 2);
    const cx = axis === 'z' ? center[0] + off : center[0];
    const cz = axis === 'z' ? center[1] : center[1] + off;
    const L = axis === 'z' ? length : length;
    const sw = MeshBuilder.CreateBox('walk', {
      width: axis === 'z' ? w : L, height: h, depth: axis === 'z' ? L : w,
    }, this.scene);
    sw.material = this.walkMaterial(length, width);
    sw.position.set(cx, h / 2, cz);
    sw.receiveShadows = true; sw.parent = this.root;
    // البلدورة
    const cb = MeshBuilder.CreateBox('curb', {
      width: axis === 'z' ? SCALE.curbW : L, height: h + 0.02, depth: axis === 'z' ? L : SCALE.curbW,
    }, this.scene);
    cb.material = this.materials.curb;
    const cboff = side * (roadWidth / 2 + SCALE.curbW / 2);
    cb.position.set(axis === 'z' ? center[0] + cboff : center[0], (h + 0.02) / 2, axis === 'z' ? center[1] : center[1] + cboff);
    cb.receiveShadows = true; cb.parent = this.root;
    return sw;
  }

  // ---------- علامات الطريق ----------
  markings({ axis = 'z', length = 120, center = [0, 0], width = 16, lanes = 4, crossing = true }) {
    const paint = this.pool('paint', 'box', this.materials.paint, 0);
    const y = 0.012;
    const dashLen = 3, gap = 3;
    const laneW = width / lanes;
    // خطوط الحارات المتقطعة
    for (let i = 1; i < lanes; i++) {
      const off = -width / 2 + i * laneW;
      for (let d = -length / 2 + 2; d < length / 2 - 2; d += dashLen + gap) {
        const c = axis === 'z' ? [center[0] + off, y, center[1] + d + dashLen / 2] : [center[0] + d + dashLen / 2, y, center[1] + off];
        this.add(paint, { pos: c, scale: axis === 'z' ? [0.12, 0.004, dashLen] : [dashLen, 0.004, 0.12] });
      }
    }
    // خط النص المستمر
    const mid = [center[0], y, center[1]];
    this.add(paint, { pos: mid, scale: axis === 'z' ? [0.16, 0.004, length - 6] : [length - 6, 0.004, 0.16] });
    // حواف الطريق
    for (const s of [-1, 1]) {
      const off = s * (width / 2 - 0.25);
      this.add(paint, { pos: axis === 'z' ? [center[0] + off, y, center[1]] : [center[0], y, center[1] + off], scale: axis === 'z' ? [0.12, 0.004, length] : [length, 0.004, 0.12] });
    }
    // خطوط عبور المشاة على الأطراف
    if (crossing) {
      for (const end of [-1, 1]) {
        const base = axis === 'z' ? center[1] + end * (length / 2 - 3) : center[0] + end * (length / 2 - 3);
        for (let i = -width / 2 + 0.7; i < width / 2 - 0.4; i += 1.1) {
          const c = axis === 'z' ? [center[0] + i, y, base] : [base, y, center[1] + i];
          this.add(paint, { pos: c, scale: axis === 'z' ? [0.55, 0.004, 3.4] : [3.4, 0.004, 0.55] });
        }
      }
    }
  }

  // ---------- مبنى ----------
  building({
    pos = [0, 0, 0], rotY = 0, width = 16, depth = 14, floors = 5, seed = 1,
    face = 'south',          // اتجاه الواجهة اللي عليها المحلات
    shops = 2, groundShops = null, plaster = 0, hasBalconies = true, roofTanks = true,
    plate = null, houseNumber = null, lod = true, sideWindows = true,
  }) {
    const s = this.scene, r = rng(seed);
    this._owner = seed;      // لوسم كل نسخة مكررة بالمبنى صاحبها
    // مصفوفة المبنى: النسخ المكررة بتترسم في بول مشترك عند جذر المشهد،
    // فلازم نضرب مصفوفتها المحلية في مصفوفة المبنى، وإلا كل الشبابيك تتكدس عند نقطة الصفر.
    this._m = Matrix.Compose(Vector3.One(), Quaternion.FromEulerAngles(0, rotY, 0), new Vector3(pos[0], 0, pos[1]));
    const H = SCALE.groundH + (floors - 1) * SCALE.floorH;
    const node = new TransformNode('bld-' + seed, s);
    node.position.set(pos[0], 0, pos[1]);
    node.rotation.y = rotY;
    node.parent = this.root;

    // الكتلة الأساسية
    const dir = face === 'south' ? 1 : face === 'north' ? -1 : face === 'east' ? 1 : -1;
    const along = (face === 'south' || face === 'north') ? 'x' : 'z';
    const halfW = width / 2;      // نص عرض الواجهة على الشارع
    const frontOff = depth / 2;   // بعد مستوى الواجهة عن مركز المبنى
    const boxX = along === 'x' ? width : depth;
    const boxZ = along === 'x' ? depth : width;
    const mass = MeshBuilder.CreateBox('bldmass-' + seed, { width: boxX, height: H, depth: boxZ }, s);
    const baseMat = this.plasters[plaster % this.plasters.length];
    const mat = baseMat.clone('m-bld-' + seed);
    mat.albedoTexture = baseMat.albedoTexture;   // نفس التكسير المشترك (clone للديناميك بيطلع فاضي)
    mass.material = mat;
    mass.position.set(0, H / 2, 0);
    mass.parent = node;
    mass.receiveShadows = true;
    this.stats.buildings++;

    // LOD: نسخة واجهة مرسومة بعيدة + نسخة مسطحة أبعد
    if (lod) {
      const lod1 = MeshBuilder.CreateBox('bldlod1-' + seed, { width: boxX, height: H, depth: boxZ }, s);
      const baseColors = ['#d8cbb0', '#cfc0a4', '#c9b7a6'];
      lod1.material = this.facadeMat(baseColors[plaster % 3], floors, Math.max(2, Math.round(width / 3.4)), seed);
      lod1.position.copyFrom(mass.position); lod1.parent = node;
      const lod2 = MeshBuilder.CreateBox('bldlod2-' + seed, { width: boxX, height: H, depth: boxZ }, s);
      lod2.material = pbr(s, 'm-flat-' + seed, { color: shade(baseColors[plaster % 3], 0.92), rough: 0.95 });
      lod2.position.copyFrom(mass.position); lod2.parent = node;
      mass.addLODLevel(120, lod1);
      mass.addLODLevel(260, lod2);
    }


    // شبابيك وشبك وبلكونات على الواجهة
    const winW = 1.15, winH = 1.45;
    const cols = Math.max(2, Math.floor((halfW * 2 - 1.6) / 2.6));
    const gapX = (halfW * 2 - 1.2) / cols;
    const frame = this.pool('winFrame', 'box', this.materials.concrete, 1);
    const glassPools = [
      this.pool('winGlass', 'box', this.materials.glass, 1),
      this.pool('winGlass2', 'box', this.materials.glass2, 1),
      this.pool('winGlassLit', 'box', this.materials.glassLit, 1),
    ];
    const glass = glassPools[0];
    const grille = this.pool('winGrille', 'box', this.materials.metal, 2);
    const sill = this.pool('winSill', 'box', this.materials.concrete, 2);
    const balconySlab = this.pool('balcSlab', 'box', this.materials.concrete, 1);
    const balconyBar = this.pool('balcBar', 'box', this.materials.metal, 1);
    const ac = this.pool('ac', 'box', this.materials.plastic, 2);
    const acFan = this.pool('acFan', 'cyl', this.materials.metal, 2);
    const dish = this.pool('dish', 'cyl', this.materials.dish, 2);
    const laundry = this.materials.laundry.map((m, i) => this.pool('laundry' + i, 'box', m, 2));
    const pipe = this.pool('pipe', 'box', this.materials.metalLight, 2);

    const faceZ = dir * (frontOff + 0.02);
    for (let f = 1; f < floors; f++) {
      const y = SCALE.groundH + (f - 1) * SCALE.floorH + SCALE.floorH * 0.55;
      for (let c = 0; c < cols; c++) {
        const x = -halfW + 0.6 + gapX * (c + 0.5);
        const put = (px, py, pz, sx, sy, sz, poolRef, extraRot = 0) => {
          if (along === 'x') this.add(poolRef, { pos: [px, py, pz], rot: [0, extraRot, 0], scale: [sx, sy, sz] });
          else this.add(poolRef, { pos: [pz, py, px], rot: [0, Math.PI / 2 + extraRot, 0], scale: [sx, sy, sz] });
        };
        const zAt = faceZ + dir * 0.02;
        // فتحة النافذة: إطار + زجاج + شبك
        put(x, y, zAt, winW + 0.18, winH + 0.18, 0.10, frame);
        put(x, y, zAt + dir * 0.03, winW, winH, 0.06, r() > 0.86 ? glassPools[2] : (r() > 0.5 ? glassPools[1] : glassPools[0]));
        // شبك النافذة (٣ قضايا رأسية + ٢ أفقية)
        for (let k = -1; k <= 1; k++) put(x + k * winW * 0.30, y, zAt + dir * 0.06, 0.045, winH, 0.045, grille);
        put(x, y + winH * 0.30, zAt + dir * 0.06, winW, 0.045, 0.045, grille);
        put(x, y - winH * 0.30, zAt + dir * 0.06, winW, 0.045, 0.045, grille);
        put(x, y - winH / 2 - 0.12, zAt + dir * 0.05, winW + 0.30, 0.10, 0.22, sill);

        // بلكونة
        if (hasBalconies && r() > 0.35) {
          const by = y - winH / 2 - 0.22;
          put(x, by, faceZ + dir * (SCALE.balconyDepth / 2), winW + 1.5, 0.16, SCALE.balconyDepth, balconySlab);
          const railY = by + SCALE.balconyRailH / 2 + 0.08;
          // درابزين: قوائم رأسية
          const rw = winW + 1.4;
          for (let k = 0; k <= 6; k++) {
            const px = x - rw / 2 + (rw / 6) * k;
            put(px, railY, faceZ + dir * SCALE.balconyDepth, 0.045, SCALE.balconyRailH, 0.045, balconyBar);
          }
          // قضيب أفقي
          put(x, by + SCALE.balconyRailH + 0.08, faceZ + dir * SCALE.balconyDepth, rw, 0.05, 0.06, balconyBar);
          // غسيل معلّق
          if (r() > 0.55) {
            const lp = laundry[Math.floor(r() * laundry.length)];
            const n = 2 + Math.floor(r() * 3);
            for (let k = 0; k < n; k++) {
              const px = x - rw * 0.35 + k * (rw * 0.25);
              const lh = 0.4 + r() * 0.45;
              put(px, by + SCALE.balconyRailH - lh / 2, faceZ + dir * (SCALE.balconyDepth * 0.65), 0.42, lh, 0.03, lp);
            }
          }
        }
        // تكييف
        if (r() > 0.55) {
          const ax = x + (r() > 0.5 ? 0.85 : -0.85);
          const ay = y - winH / 2 - 0.35;
          put(ax, ay, faceZ + dir * 0.22, 0.78, 0.52, 0.34, ac);
          if (along === 'x') this.add(acFan, { pos: [ax, ay, faceZ + dir * 0.40], rot: [Math.PI / 2, 0, 0], scale: [0.42, 0.06, 0.42] });
          else this.add(acFan, { pos: [faceZ + dir * 0.40, ay, ax], rot: [Math.PI / 2, 0, 0], scale: [0.42, 0.06, 0.42] });
        }
        // طبق دش
        if (r() > 0.72) {
          const dx = x + (r() > 0.5 ? 1.0 : -1.0);
          const dy = y + winH / 2 + 0.35;
          if (along === 'x') this.add(dish, { pos: [dx, dy, faceZ + dir * 0.30], rot: [Math.PI / 2 - 0.5, 0, 0], scale: [0.72, 0.10, 0.72] });
          else this.add(dish, { pos: [faceZ + dir * 0.30, dy, dx], rot: [Math.PI / 2 - 0.5, 0, Math.PI / 2], scale: [0.72, 0.10, 0.72] });
        }
      }
      // كرنيش بين الأدوار
      if (along === 'x') this.add(this.pool('cornice', 'box', this.materials.concrete, 2), { pos: [0, SCALE.groundH + (f - 1) * SCALE.floorH, faceZ + dir * 0.06], scale: [halfW * 2 + 0.1, 0.12, 0.16] });
    }

    // مواسير مياه على الواجهة
    for (const px of [-halfW + 0.35, halfW - 0.35]) {
      if (along === 'x') this.add(pipe, { pos: [px, H / 2, faceZ + dir * 0.10], scale: [0.09, H - 0.6, 0.09] });
      else this.add(pipe, { pos: [faceZ + dir * 0.10, H / 2, px], scale: [0.09, H - 0.6, 0.09] });
    }

    // الدور الأرضي: محلات + لافتات + مظلات
    const shopCount = Math.max(1, shops);
    const shopW = (halfW * 2) / shopCount;
    const glassTexCache = new Map();
    for (let i = 0; i < shopCount; i++) {
      const cx = -halfW + shopW * (i + 0.5);
      const def = (groundShops && groundShops[i]) || pickShop(r);
      const sx = along === 'x' ? cx : faceZ + dir * 0.01;
      const sz = along === 'x' ? faceZ + dir * 0.01 : cx;
      const shopNode = new TransformNode('shop-' + seed + '-' + i, s);
      shopNode.position.set(sx, 0, sz);
      shopNode.rotation.y = along === 'x' ? (dir > 0 ? 0 : Math.PI) : (dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      shopNode.parent = node;

      // واجهة زجاج المحل
      const gw = shopW - 0.9, gh = SCALE.groundH - 1.35;
      const gkey = def.kind;
      if (!glassTexCache.has(gkey)) glassTexCache.set(gkey, shopGlassTexture(s, { kind: def.kind, seed: 40 + gkey.length }));
      const gm = pbr(s, 'm-shopglass-' + gkey, { albedo: glassTexCache.get(gkey), rough: 0.24, metal: 0.1, emissive: '#241a10' });
      gm.backFaceCulling = false;
      const glassMesh = MeshBuilder.CreatePlane('shopglass-' + seed + '-' + i, { width: gw, height: gh }, s);
      glassMesh.material = gm;
      glassMesh.position.set(0, 0.35 + gh / 2, 0.10);
      glassMesh.rotation.y = Math.PI;   // وش البلين في Babylon لـ-z
      glassMesh.parent = shopNode;
      // إطار المحل (ورا الزجاج)
      const frameMesh = MeshBuilder.CreateBox('shopf-' + seed + '-' + i, { width: gw + 0.3, height: gh + 0.3, depth: 0.10 }, s);
      frameMesh.material = this.materials.metal;
      frameMesh.position.set(0, 0.35 + gh / 2, -0.02);
      frameMesh.parent = shopNode;

      // لافتة المحل
      const signW = gw + 0.2, signH = SCALE.shopSignH;
      const signTex = signTexture(s, { ar: def.ar, en: def.en, tel: def.tel, bg: def.bg, fg: def.fg, sub: r() > 0.75 ? TAGLINES[Math.floor(r() * TAGLINES.length)] : '' });
      const signMesh = MeshBuilder.CreatePlane('sign-' + seed + '-' + i, { width: signW, height: signH }, s);
      const sm = pbr(s, 'm-sign-' + seed + '-' + i, { albedo: signTex, rough: 0.42, emissive: def.bg });
      sm.albedoTexture.hasAlpha = false;
      sm.backFaceCulling = false;
      signMesh.material = sm;
      signMesh.position.set(0, SCALE.groundH - 0.55, 0.16);
      signMesh.rotation.y = Math.PI;
      signMesh.parent = shopNode;
      // صندوق اللافتة
      const signBox = MeshBuilder.CreateBox('signbox-' + seed + '-' + i, { width: signW + 0.1, height: signH + 0.1, depth: 0.22 }, s);
      signBox.material = this.materials.metal;
      signBox.position.set(0, SCALE.groundH - 0.55, 0.03);
      signBox.parent = shopNode;
      this.stats.signs++; this.stats.shops++;

      // مظلة
      if (r() > 0.55) {
        const aw = MeshBuilder.CreatePlane('awn-' + seed + '-' + i, { width: gw, height: 1.05 }, s);
        const awm = pbr(s, 'm-awn-' + seed + '-' + i, { albedo: awningTexture(s, { color: def.bg }), rough: 0.85 });
        awm.backFaceCulling = false;
        aw.material = awm;
        aw.position.set(0, SCALE.groundH - 1.12, 0.50);
        aw.rotation.x = -Math.PI / 2 + 0.42;
        aw.parent = shopNode;
        // ذراعين سند للمظلة على الحيطة
        for (const ax of [-gw / 2 + 0.25, gw / 2 - 0.25]) {
          const arm = MeshBuilder.CreateBox('awa-' + seed + '-' + i, { width: 0.05, height: 0.05, depth: 1.0 }, s);
          arm.material = this.materials.metal;
          arm.position.set(ax, SCALE.groundH - 1.34, 0.45);
          arm.rotation.x = -0.42;
          arm.parent = shopNode;
        }
      }
    }

    // الواجهات التلاتة الباقية (جنبين + ضهر): شبابيك وعتب وتكييف وبلكونة بسيطة
    if (sideWindows) {
      const nAxis = along === 'x' ? 'z' : 'x';   // محور عمودي على الواجهة الأمامية
      const fAxis = along === 'x' ? 'x' : 'z';   // محور الواجهة الأمامية
      const faces = [
        { axis: nAxis, fixed: -dir * (frontOff + 0.03), span: halfW * 2, out: -dir },   // الضهر
        { axis: fAxis, fixed: halfW + 0.03, span: frontOff * 2, out: 1 },               // جنب +
        { axis: fAxis, fixed: -(halfW + 0.03), span: frontOff * 2, out: -1 },           // جنب -
      ];
      for (const fc of faces) {
        const cols2 = Math.max(2, Math.floor((fc.span - 1.6) / 2.9));
        const gap2 = (fc.span - 1.2) / cols2;
        const putF = (u, y, w, h, d, poolRef) => {
          if (fc.axis === 'z') this.add(poolRef, { pos: [u, y, fc.fixed], scale: [w, h, d] });
          else this.add(poolRef, { pos: [fc.fixed, y, u], scale: [d, h, w] });
        };
        const putOut = (u, y, w, h, d, poolRef, dist) => {
          const f2 = fc.fixed + fc.out * dist;
          if (fc.axis === 'z') this.add(poolRef, { pos: [u, y, f2], scale: [w, h, d] });
          else this.add(poolRef, { pos: [f2, y, u], scale: [d, h, w] });
        };
        for (let f = 1; f < floors; f++) {
          const y = SCALE.groundH + (f - 1) * SCALE.floorH + SCALE.floorH * 0.55;
          for (let c = 0; c < cols2; c++) {
            const u = -fc.span / 2 + 0.6 + gap2 * (c + 0.5);
            const g = r() > 0.5 ? glassPools[1] : glassPools[0];
            putF(u, y, winW + 0.18, winH + 0.18, 0.10, frame);
            putOut(u, y, winW, winH, 0.06, g, 0.03);
            putOut(u, y - winH / 2 - 0.12, winW + 0.30, 0.10, 0.22, sill, 0.04);
            if (r() > 0.55) putOut(u + 0.95, y - 0.55, 0.85, 0.60, 0.45, ac, 0.26);
            if (hasBalconies && r() > 0.68) {
              const by = y - winH / 2 - 0.22;
              putOut(u, by, winW + 1.5, 0.16, SCALE.balconyDepth, balconySlab, SCALE.balconyDepth / 2);
              putOut(u, by + SCALE.balconyRailH + 0.08, winW + 1.4, 0.05, 0.06, balconyBar, SCALE.balconyDepth);
            }
          }
        }
      }
    }

    // رقم العقار على جنب المدخل
    if (houseNumber != null) {
      const nTex = houseNumberTexture(s, { n: houseNumber });
      const nm = MeshBuilder.CreatePlane('num-' + seed, { width: 0.42, height: 0.32 }, s);
      nm.material = pbr(s, 'm-num-' + seed, { albedo: nTex, rough: 0.4 });
      if (along === 'x') { nm.position.set(halfW - 0.5, 2.4, faceZ + dir * 0.05); nm.rotation.y = dir > 0 ? Math.PI : 0; }
      else { nm.position.set(faceZ + dir * 0.05, 2.4, halfW - 0.5); nm.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
      nm.parent = node;
    }

    // السطح: سور + خزانات مياه
    const par = this.pool('parapet', 'box', this.materials.concreteDark, 1);
    const py = H + SCALE.parapet / 2;
    this.add(par, { pos: [0, py, frontOff], scale: [halfW * 2 + 0.3, SCALE.parapet, 0.2] });
    this.add(par, { pos: [0, py, -frontOff], scale: [halfW * 2 + 0.3, SCALE.parapet, 0.2] });
    this.add(par, { pos: [halfW, py, 0], scale: [0.2, SCALE.parapet, frontOff * 2] });
    this.add(par, { pos: [-halfW, py, 0], scale: [0.2, SCALE.parapet, frontOff * 2] });
    if (roofTanks) {
      const tank = this.pool('tank', 'cyl', this.materials.plastic, 2);
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const tx = -halfW + 1.5 + r() * (halfW * 2 - 3);
        const tz = -frontOff + 1.5 + r() * (frontOff * 2 - 3);
        this.add(tank, { pos: [tx, H + 0.9, tz], scale: [1.0, 1.1, 1.0] });
      }
      // طبق دش على السطح
      const d2 = this.pool('dish', 'cyl', this.materials.dish, 2);
      if (r() > 0.5) this.add(d2, { pos: [halfW - 1.2, H + 0.7, -frontOff + 1.2], rot: [Math.PI / 2 - 0.6, 0, 0], scale: [0.9, 0.1, 0.9] });
    }

    // لوحة اسم شارع على ركن المبنى
    if (plate) {
      const pt = streetPlateTexture(s, { ar: plate.ar, en: plate.en, zone: plate.zone });
      const pm = MeshBuilder.CreatePlane('plate-' + seed, { width: 1.9, height: 0.64 }, s);
      pm.material = pbr(s, 'm-plate-' + seed, { albedo: pt, rough: 0.4, emissive: '#1a1a16' });
      if (along === 'x') { pm.position.set(-halfW + 1.3, SCALE.plateY, faceZ + dir * 0.08); pm.rotation.y = dir > 0 ? Math.PI : 0; }
      else { pm.position.set(faceZ + dir * 0.08, SCALE.plateY, -halfW + 1.3); pm.rotation.y = dir > 0 ? -Math.PI / 2 : Math.PI / 2; }
      pm.parent = node;
    }

    this._owner = 0;
    this._m = null;
    return { node, mass, height: H };
  }

  // ---------- لوحة شارع على عمود ----------
  streetPlate({ pos = [0, 0, 0], rotY = 0, ar, en, zone = 'وسط البلد' }) {
    const s = this.scene;
    const node = new TransformNode('plate-pole', s);
    node.position.set(pos[0], 0, pos[1]); node.rotation.y = rotY; node.parent = this.root;
    const pole = MeshBuilder.CreateCylinder('pole', { diameter: 0.09, height: 3.2, tessellation: 10 }, s);
    pole.material = this.materials.lamp; pole.position.y = 1.6; pole.parent = node;
    const tex = streetPlateTexture(s, { ar, en, zone });
    const pmat = pbr(s, 'm-plate-pole-' + ar, { albedo: tex, rough: 0.4, emissive: '#1a1a16' });
    for (const flip of [0, Math.PI]) {
      const plate = MeshBuilder.CreatePlane('plate', { width: 1.8, height: 0.6 }, s);
      plate.material = pmat;
      plate.position.set(0, 3.05, 0);
      plate.rotation.y = flip;
      plate.parent = node;
    }
    this.stats.signs++;
    return node;
  }

  // ---------- عمود نور ----------
  lamp({ pos = [0, 0, 0], rotY = 0 }) {
    const s = this.scene;
    const node = new TransformNode('lamp', s);
    node.position.set(pos[0], 0, pos[1]); node.rotation.y = rotY; node.parent = this.root;
    const base = MeshBuilder.CreateCylinder('lb', { diameter: 0.62, height: 0.55, tessellation: 12 }, s);
    base.material = this.materials.concreteDark; base.position.y = 0.27; base.parent = node;
    const pole = MeshBuilder.CreateCylinder('lp', { diameter: 0.24, height: 7.4, tessellation: 12 }, s);
    pole.material = this.materials.lamp; pole.position.y = 3.9; pole.parent = node;
    const arm = MeshBuilder.CreateCylinder('la', { diameter: 0.14, height: 1.7, tessellation: 8 }, s);
    arm.material = this.materials.lamp; arm.rotation.z = Math.PI / 2; arm.position.set(0.85, 7.45, 0); arm.parent = node;
    const head = MeshBuilder.CreateBox('lh', { width: 1.05, height: 0.26, depth: 0.46 }, s);
    head.material = this.materials.lamp; head.position.set(1.7, 7.36, 0); head.parent = node;
    const lens = MeshBuilder.CreateBox('ll', { width: 0.9, height: 0.07, depth: 0.34 }, s);
    lens.material = this.materials.bulb; lens.position.set(1.7, 7.2, 0); lens.parent = node;
    return node;
  }

  // ---------- كشك بيع ----------
  kiosk({ pos = [0, 0, 0], rotY = 0, name = 'كشك الأمانة' }) {
    const s = this.scene;
    const node = new TransformNode('kiosk', s);
    node.position.set(pos[0], 0, pos[1]); node.rotation.y = rotY; node.parent = this.root;
    const body = MeshBuilder.CreateBox('kb', { width: 2.2, height: 2.4, depth: 1.6 }, s);
    body.material = pbr(s, 'm-kiosk', { color: '#1f4d3d', rough: 0.8 });
    body.position.y = 1.2; body.parent = node;
    const roof = MeshBuilder.CreateBox('kr', { width: 2.5, height: 0.1, depth: 1.9 }, s);
    roof.material = this.materials.metalLight; roof.position.y = 2.45; roof.parent = node;
    const tex = signTexture(s, { ar: name, en: '', bg: '#0d3b2e', fg: '#ffe9a8', w: 512, h: 160 });
    const sg = MeshBuilder.CreatePlane('ks', { width: 2.1, height: 0.6 }, s);
    sg.material = pbr(s, 'm-kiosk-sign', { albedo: tex, rough: 0.4, emissive: '#201c10' });
    sg.position.set(0, 2.05, 0.81); sg.parent = node;
    const win = MeshBuilder.CreatePlane('kw', { width: 1.6, height: 0.9 }, s);
    win.material = pbr(s, 'm-kiosk-win', { color: '#20282e', rough: 0.2, metal: 0.4, emissive: '#0d1418' });
    win.position.set(0, 1.45, 0.81); win.parent = node;
    return node;
  }

  // ---------- عربية واقفة (شكل مصري قديم) ----------
  parkedCar({ pos = [0, 0, 0], rotY = 0, color = '#c8ccd0', taxi = false }) {
    const s = this.scene;
    const node = new TransformNode('car', s);
    node.position.set(pos[0], 0, pos[1]); node.rotation.y = rotY; node.parent = this.root;
    const bodyMat = pbr(s, 'm-car-' + color, { color, rough: 0.35, metal: 0.5 });
    const body = MeshBuilder.CreateBox('cb', { width: 1.78, height: 0.62, depth: 4.35 }, s);
    body.material = bodyMat; body.position.y = 0.62; body.parent = node;
    const cabin = MeshBuilder.CreateBox('cc', { width: 1.62, height: 0.62, depth: 2.2 }, s);
    cabin.material = pbr(s, 'm-car-glass', { color: '#1b2228', rough: 0.12, metal: 0.6 });
    cabin.position.set(0, 1.22, -0.15); cabin.parent = node;
    const roofMat = pbr(s, 'm-car-roof-' + color, { color, rough: 0.35, metal: 0.5 });
    const roof = MeshBuilder.CreateBox('cr', { width: 1.64, height: 0.10, depth: 2.24 }, s);
    roof.material = roofMat; roof.position.set(0, 1.56, -0.15); roof.parent = node;
    const wheelMat = pbr(s, 'm-tyre', { color: '#15171a', rough: 0.9 });
    for (const [wx, wz] of [[-0.82, 1.42], [0.82, 1.42], [-0.82, -1.42], [0.82, -1.42]]) {
      const w = MeshBuilder.CreateCylinder('cw', { diameter: 0.62, height: 0.22, tessellation: 14 }, s);
      w.material = wheelMat; w.rotation.z = Math.PI / 2; w.position.set(wx, 0.31, wz); w.parent = node;
    }
    if (taxi) {
      const sign = MeshBuilder.CreateBox('ctaxi', { width: 0.5, height: 0.16, depth: 0.28 }, s);
      sign.material = pbr(s, 'm-taxi-sign', { color: '#f6c531', rough: 0.5, emissive: '#5a4410' });
      sign.position.set(0, 1.70, -0.15); sign.parent = node;
      const stripe = MeshBuilder.CreateBox('cstripe', { width: 1.80, height: 0.14, depth: 4.30 }, s);
      stripe.material = pbr(s, 'm-taxi-stripe', { color: '#1b1b1b', rough: 0.6 });
      stripe.position.set(0, 0.52, 0); stripe.parent = node;
    }
    return node;
  }

  // ---------- شجرة (فيكس مصري) ----------
  tree({ pos = [0, 0, 0], scale = 1 }) {
    const s = this.scene;
    const node = new TransformNode('tree', s);
    node.position.set(pos[0], 0, pos[1]); node.parent = this.root;
    const tr = MeshBuilder.CreateCylinder('tt', { diameter: 0.34 * scale, height: 2.6 * scale, tessellation: 8 }, s);
    tr.material = this.materials.trunk; tr.position.y = 1.3 * scale; tr.parent = node;
    const r = rng(pos[0] * 31 + pos[1] * 17 + 7);
    for (let i = 0; i < 4; i++) {
      const b = MeshBuilder.CreateSphere('tb', { diameter: (2.0 + r() * 1.1) * scale, segments: 6 }, s);
      b.material = this.materials.green;
      b.position.set((r() - 0.5) * 1.4 * scale, (2.7 + r() * 0.9) * scale, (r() - 0.5) * 1.4 * scale);
      b.parent = node;
    }
    return node;
  }

  // ---------- حفرة/بقعة أسفلت + بلاعة ----------
  pothole({ pos = [0, 0, 0], r = 0.9 }) {
    const s = this.scene;
    const m = MeshBuilder.CreateDisc('hole', { radius: r, tessellation: 12 }, s);
    m.material = pbr(s, 'm-hole', { color: '#1b1c1f', rough: 1.0 });
    m.rotation.x = Math.PI / 2; m.position.set(pos[0], 0.008, pos[1]); m.parent = this.root;
    return m;
  }

  drain({ pos = [0, 0, 0] }) {
    const s = this.scene;
    const g = MeshBuilder.CreateBox('drain', { width: 0.6, height: 0.03, depth: 0.9 }, s);
    g.material = this.materials.metal; g.position.set(pos[0], 0.015, pos[1]); g.parent = this.root;
    return g;
  }

  // ---------- أسلاك كهربا عابرة الشارع ----------
  wires({ from = [-8, 7.2, 0], to = [8, 7.6, 0], sag = 0.6, seg = 6 } = {}) {
    const s = this.scene;
    for (let i = 0; i < seg; i++) {
      const t0 = i / seg, t1 = (i + 1) / seg;
      const p0 = [from[0] + (to[0] - from[0]) * t0, from[1] + (to[1] - from[1]) * t0 - Math.sin(Math.PI * t0) * sag, from[2] + (to[2] - from[2]) * t0];
      const p1 = [from[0] + (to[0] - from[0]) * t1, from[1] + (to[1] - from[1]) * t1 - Math.sin(Math.PI * t1) * sag, from[2] + (to[2] - from[2]) * t1];
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
      const len = Math.hypot(dx, dy, dz);
      const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
      const yaw = Math.atan2(dx, dz);
      const pitch = Math.asin(Math.max(-1, Math.min(1, dy / (len || 1))));
      const w = MeshBuilder.CreateBox('wire', { width: 0.022, height: 0.022, depth: len }, s);
      w.material = this.materials.metal;
      w.position.set(mid[0], mid[1], mid[2]);
      w.rotation.set(pitch, yaw, 0);
      w.parent = this.root;
      w.isPickable = false;
    }
  }

  // ---------- تحديث الـLOD حسب بعد الكاميرا ----------
  updateLOD(camera) {
    if (!camera) return;
    const p = camera.globalPosition || camera.position;
    const d = Math.hypot(p.x - (this._center ? this._center.x : 0), p.z - (this._center ? this._center.z : 0));
    for (const pool of this.pools.values()) {
      const tier = pool.tier;
      let on = true;
      if (tier === 2) on = d < 110;
      else if (tier === 1) on = d < 170;
      pool.mesh.setEnabled(on && pool.mats.length > 0);
    }
  }
}

function pickShop(r) {
  const i = Math.floor(r() * SHOPS.length) % SHOPS.length;
  return SHOPS[i] || SHOP_FALLBACK;
}
