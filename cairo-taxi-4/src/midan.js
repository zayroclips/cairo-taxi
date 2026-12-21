// ميدان التحرير: مسلة فرعونية في نص الجزيرة وحواليها زرع.
// مبني من بدائيات (بوكس/اسطوانة/كرة) — مفيش موديلات جديدة ولا لمس لتوليد المدينة.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { SQUARE } from './city.js';

export function createMidan(scene) {
  const parts = [];
  const mk = (mat) => { const m = new StandardMaterial('midan_' + parts.length, scene); m.diffuseColor = Color3.FromHexString(mat); m.specularColor = new Color3(0.08, 0.08, 0.08); return m; };
  const stone = mk('#c9a86a');        // حجر رملي
  const stoneDark = mk('#8f7443');
  const gold = mk('#d9b44a');         // قمة مذهّبة
  const green = mk('#3f6b34');
  const greenDark = mk('#2f5228');
  const planter = mk('#6d5a3c');

  // المسلة على شمال العلم شوية عشان الاتنين يبانوا
  const bx = SQUARE.cx, bz = SQUARE.cz;

  // قاعدة
  const base = MeshBuilder.CreateBox('midanBase', { width: 6.0, height: 0.8, depth: 6.0 }, scene);
  base.position.set(bx, 0.4, bz);
  base.material = stoneDark;
  parts.push(base);

  const step = MeshBuilder.CreateBox('midanStep', { width: 4.4, height: 0.6, depth: 4.4 }, scene);
  step.position.set(bx, 1.1, bz);
  step.material = stone;
  parts.push(step);

  // جسم المسلة: اسطوانة ٤ أضلاع = مربع مستدق
  const shaft = MeshBuilder.CreateCylinder('midanObelisk', { height: 10.4, diameterBottom: 2.6, diameterTop: 1.55, tessellation: 4 }, scene);
  shaft.position.set(bx, 1.4 + 5.2, bz);
  shaft.rotation.y = Math.PI / 4;
  shaft.material = stone;
  parts.push(shaft);

  // قمة هرمية مذهّبة
  const tip = MeshBuilder.CreateCylinder('midanTip', { height: 1.7, diameterBottom: 1.55, diameterTop: 0.03, tessellation: 4 }, scene);
  tip.position.set(bx, 1.4 + 10.4 + 0.85, bz);
  tip.rotation.y = Math.PI / 4;
  tip.material = gold;
  parts.push(tip);

  // زرع حوالين المسلة: شجرات مستديرة في حلقتين
  const bushMaster = MeshBuilder.CreateSphere('midanBushM', { diameter: 1, segments: 6 }, scene);
  bushMaster.material = green;
  bushMaster.isVisible = false;
  bushMaster.isPickable = false;
  let n = 0;
  for (const [rad, cnt, sc] of [[6.2, 10, 1.5], [8.4, 12, 1.15]]) {
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * Math.PI * 2 + (rad > 5 ? 0.3 : 0);
      const x = bx + Math.cos(a) * rad, z = bz + Math.sin(a) * rad * 0.75;
      // ما نطلعش بره الجزيرة (٤٢×٢٥ م)
      if (Math.abs(x - SQUARE.cx) > 20 || Math.abs(z - SQUARE.cz) > 11.5) continue;
      const b = bushMaster.createInstance('midanBush' + (n++));
      b.position.set(x, 0.55 + sc * 0.35, z);
      b.scaling.set(sc, sc * 1.25, sc);
      b.isPickable = false;
      parts.push(b);
    }
  }
  bushMaster.material = greenDark;

  // أحواض صغيرة على أطراف الجزيرة
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const x = SQUARE.cx + Math.cos(a) * 16, z = SQUARE.cz + Math.sin(a) * 9.2;
    const p = MeshBuilder.CreateBox('midanPlanter' + i, { width: 2.4, height: 0.5, depth: 2.4 }, scene);
    p.position.set(x, 0.35, z);
    p.material = planter;
    parts.push(p);
    const b = bushMaster.createInstance('midanPlanterBush' + i);
    b.position.set(x, 0.95, z);
    b.scaling.set(1.9, 1.5, 1.9);
    b.isPickable = false;
    parts.push(b);
  }


  // ---------- المرحلة ١: الميدان يبقى ميدان (b1117) ----------
  // الميدان فى city.js ١٥٢×١٥٢ م = ٢٣٬١٠٤ م². العناصر لوحدها مش بتملاه؛ المساحات هى اللى
  // بتعمله: ممشى محيطى ٦ م + محورين ١٢ م + ٤ أحواض رُبعية ٤٠×٤٠ م. العناصر جوه المساحات.
  const wood = mk('#6b4b2e');
  const metal = mk('#2b3138');
  const lampGlow = mk('#ffe9b0');
  const canvasMat = mk('#b23a32');
  const paintWhite = mk('#e8e6dc');
  const H = 76;                       // نصف ضلع الميدان (١٥٢/٢)
  const PROM = 6;                     // عرض الممشى المحيطى
  const AXIS = 12;                    // عرض المحورين
  const BED = 40;                     // ضلع الحوض الربيعى
  const BED_OFF = 40;                 // بُعد مركز الحوض عن المركز
  const inst = (master, name) => { const i = master.createInstance(name); i.isPickable = false; parts.push(i); return i; };
  const box = (name, w, h, d, mat) => { const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene); m.material = mat; return m; };

  // ١) ممشى محيطى مرفوع ٠٫٠٦ م + كيرب ٠٫٢٥ م على حافته الداخلية
  const promY = 0.06;
  for (const [dx, dz, w, d] of [[0, -H + PROM / 2, 2 * H, PROM], [0, H - PROM / 2, 2 * H, PROM],
                                [-H + PROM / 2, 0, PROM, 2 * H - 2 * PROM], [H - PROM / 2, 0, PROM, 2 * H - 2 * PROM]]) {
    const slab = box('midanProm', w, 0.06, d, stone);
    slab.position.set(SQUARE.cx + dx, promY / 2, SQUARE.cz + dz);
    parts.push(slab);
  }
  const kerbMat = stoneDark;
  for (const [dx, dz, w, d] of [[0, -H + PROM, 2 * H - 2 * PROM, 0.3], [0, H - PROM, 2 * H - 2 * PROM, 0.3],
                                [-H + PROM, 0, 0.3, 2 * H - 2 * PROM], [H - PROM, 0, 0.3, 2 * H - 2 * PROM]]) {
    const k = box('midanKerb', w, 0.25, d, kerbMat);
    k.position.set(SQUARE.cx + dx, 0.125, SQUARE.cz + dz);
    parts.push(k);
  }

  // ٢) المحورين (١٢ م) بلون رصف مختلف — بيخلق «شارع» جوه الميدان
  for (const [w, d] of [[AXIS, 2 * H - 2 * PROM], [2 * H - 2 * PROM, AXIS]]) {
    const a = box('midanAxis', w, 0.07, d, stoneDark);
    a.position.set(SQUARE.cx, 0.035, SQUARE.cz);
    parts.push(a);
  }

  // ٣) ٤ أحواض رُبعية ٤٠×٤٠ م مرفوعة ٠٫٣٠ م بزرع
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const bxq = SQUARE.cx + sx * BED_OFF, bzq = SQUARE.cz + sz * BED_OFF;
    const rim = box('midanBed', BED, 0.30, BED, planter);
    rim.position.set(bxq, 0.15, bzq); parts.push(rim);
    const top = box('midanBedTop', BED - 0.6, 0.10, BED - 0.6, greenDark);
    top.position.set(bxq, 0.33, bzq); parts.push(top);
  }

  // ٣ب) الدايرة المركزية حوالين المسلة: قطر ٢٦ م (حلقة) + ٢٤ م (قرص) — بتفصل المسلة عن الميدان
  {
    const ring = MeshBuilder.CreateCylinder('midanRing', { height: 0.10, diameter: 26, tessellation: 48 }, scene);
    ring.material = stoneDark; ring.position.set(SQUARE.cx, 0.05, SQUARE.cz); parts.push(ring);
    const disc = MeshBuilder.CreateCylinder('midanDisc', { height: 0.14, diameter: 24, tessellation: 48 }, scene);
    disc.material = stone; disc.position.set(SQUARE.cx, 0.07, SQUARE.cz); parts.push(disc);
  }

  // ٣ج) خطوط بلاط كل ٤ م فى حلقة الممر (٦ م ← ٢٠ م) — الرصف بلون واحد هو المشكلة الأصلية.
  // mesh واحد مدمج (٣٢ مثلث) بدل ١٦ صندوق = draw call واحد.
  {
    const quads = [];
    const half = H - PROM;
    for (const sgn of [-1, 1]) {
      for (let t = 6; t <= 18; t += 4) {
        quads.push({ cx: SQUARE.cx, cz: SQUARE.cz + sgn * t, w: 2 * half, d: 0.12 });
        quads.push({ cx: SQUARE.cx + sgn * t, cz: SQUARE.cz, w: 0.12, d: 2 * half });
      }
    }
    const n = quads.length;
    const pos = new Float32Array(n * 12), nor = new Float32Array(n * 12), uv = new Float32Array(n * 8);
    const idx = new Uint32Array(n * 6);
    let pi = 0, ni = 0, ui = 0, qi = 0;
    const y = 0.075;
    quads.forEach((q, k) => {
      const x0 = q.cx - q.w / 2, x1 = q.cx + q.w / 2, z0 = q.cz - q.d / 2, z1 = q.cz + q.d / 2;
      for (const [vx, vz] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) {
        pos[pi++] = vx; pos[pi++] = y; pos[pi++] = vz;
        nor[ni++] = 0; nor[ni++] = 1; nor[ni++] = 0;
        uv[ui++] = 0; uv[ui++] = 0;
      }
      const b = k * 4;
      idx[qi++] = b; idx[qi++] = b + 1; idx[qi++] = b + 2;
      idx[qi++] = b; idx[qi++] = b + 2; idx[qi++] = b + 3;
    });
    const joints = new Mesh('midanJoints', scene);
    const vd = new VertexData();
    vd.positions = pos; vd.normals = nor; vd.uvs = uv; vd.indices = idx;
    vd.applyToMesh(joints);
    joints.material = stoneDark;
    joints.isPickable = false;
    parts.push(joints);
  }

  // ٤) بولارد على المحيط: ٧٢ (١٨ لكل ضلع) كل ٨ م — عمود حماية بين الميدان والشارع
  const bollM = MeshBuilder.CreateCylinder('midanBollM', { height: 0.85, diameter: 0.16, tessellation: 8 }, scene);
  bollM.material = metal; bollM.isVisible = false;
  for (let side = 0; side < 4; side++) {
    for (let k = 0; k < 18; k++) {
      const t = -H + PROM / 2 + (k + 0.5) * ((2 * H - PROM) / 18);
      const dx = side === 0 ? t : side === 1 ? t : side === 2 ? -H + PROM / 2 : H - PROM / 2;
      const dz = side === 0 ? -H + PROM / 2 : side === 1 ? H - PROM / 2 : t;
      const b = inst(bollM, 'midanBoll');
      b.position.set(SQUARE.cx + dx, 0.425, SQUARE.cz + dz);
    }
  }

  // ٥) ٢٤ شجرة (٦ لكل حوض): جذع + تاج أخضر — مش قرص أسود
  const trunkM = MeshBuilder.CreateCylinder('midanTrunkM', { height: 2.2, diameter: 0.28, tessellation: 6 }, scene);
  trunkM.material = planter; trunkM.isVisible = false;
  const crownM = MeshBuilder.CreateSphere('midanCrownM', { diameter: 3.4, segments: 6 }, scene);
  crownM.material = green; crownM.isVisible = false;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const bxq = SQUARE.cx + sx * BED_OFF, bzq = SQUARE.cz + sz * BED_OFF;
    for (let i = 0; i < 12; i++) {
      // ١٢ شجرة لكل حوض: صفين × ٦، كل ٦٫٥ م — الحوض ٤٠ م فمش فاضى
      const ox = -16.25 + (i % 6) * 6.5, oz = (i < 6 ? -1 : 1) * 8;
      const tx = bxq + ox, tz = bzq + oz;
      const tr = inst(trunkM, 'midanTrunk'); tr.position.set(tx, 0.38 + 1.1, tz);
      const cr = inst(crownM, 'midanCrown'); cr.position.set(tx, 0.38 + 2.2 + 1.35, tz);
      cr.scaling.set(1, 0.92, 1);
    }
  }

  // ٦) ٨ مقاعد على حافة الأحواض ناحية المحورين (٢ لكل حوض)
  const seatM = box('midanSeatM', 1.8, 0.10, 0.5, wood); seatM.isVisible = false;
  const legM = box('midanLegM', 0.10, 0.42, 0.46, metal); legM.isVisible = false;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const k of [-1, 1]) {
    const bxq = SQUARE.cx + sx * (BED_OFF - BED / 2 - 1.4);
    const bzq = SQUARE.cz + sz * (BED_OFF + k * 9);
    const s1 = inst(seatM, 'midanSeat'); s1.position.set(bxq, 0.42 + 0.05, bzq);
    for (const l of [-0.7, 0.7]) { const lg = inst(legM, 'midanLeg'); lg.position.set(bxq + l, 0.21, bzq); }
  }

  // ٧) ٦ أعمدة نور ٨ م (٤ على أركان الدايرة المركزية + ٢ على المحور)
  const poleM = MeshBuilder.CreateCylinder('midanPoleM', { height: 8, diameter: 0.22, tessellation: 8 }, scene);
  poleM.material = metal; poleM.isVisible = false;
  const headM = box('midanHeadM', 0.55, 0.16, 0.9, lampGlow); headM.isVisible = false;
  const lampSpots = [[16, 16], [-16, 16], [16, -16], [-16, -16], [0, 34], [0, -34]];
  for (const [lx, lz] of lampSpots) {
    const p = inst(poleM, 'midanPole'); p.position.set(SQUARE.cx + lx, 4, SQUARE.cz + lz);
    const hd = inst(headM, 'midanLampHead'); hd.position.set(SQUARE.cx + lx, 8.02, SQUARE.cz + lz);
  }

  // ٨) ٤ أكشاك عند أركان الأحواض ناحية المركز
  // الأكشاك على حلقة الممر بين المحور (٦ م) والحوض (يبدأ عند ٢٠ م) — مش جوّه الزرع
  const kioskSpots = [[15, 15, '#2f6f8f'], [-15, 15, '#8a5a2b'], [15, -15, '#3f6b34'], [-15, -15, '#7a3030']];
  for (const [kx, kz, col] of kioskSpots) {
    const body = box('midanKiosk', 2.6, 2.4, 2.2, mk(col));
    body.position.set(SQUARE.cx + kx, 1.2, SQUARE.cz + kz); parts.push(body);
    const roof = box('midanKioskRoof', 3.0, 0.12, 2.6, canvasMat);
    roof.position.set(SQUARE.cx + kx, 2.46, SQUARE.cz + kz); parts.push(roof);
    const counter = box('midanKioskCounter', 2.2, 0.12, 0.5, wood);
    counter.position.set(SQUARE.cx + kx, 1.05, SQUARE.cz + kz + 1.25); parts.push(counter);
  }

  // ٩) ٤ أعمدة معلومات على مداخل المحورين
  for (const [ix, iz, rot] of [[0, H - PROM - 1.2, 0], [0, -H + PROM + 1.2, 0], [H - PROM - 1.2, 0, 1], [-H + PROM + 1.2, 0, 1]]) {
    const post = box('midanInfoPost', 0.18, 2.3, 0.18, metal);
    post.position.set(SQUARE.cx + ix, 1.15, SQUARE.cz + iz); parts.push(post);
    const panel = box('midanInfoPanel', rot ? 0.12 : 1.4, 0.9, rot ? 1.4 : 0.12, paintWhite);
    panel.position.set(SQUARE.cx + ix, 1.85, SQUARE.cz + iz); parts.push(panel);
  }

  /* b1070 (الإدارة): التحذير «Setting receiveShadows on an instanced mesh has no
     effect» كان طالع ٢٨ مرة بالظبط من هنا — ٢٢ شجيرة + ٦ أحواض، كلهم InstancedMesh.
     Babylon بيطلب تحطها على الميش المصدر قبل عمل النسخ. */
  for (const m of parts) {
    m.isPickable = false; m.parent = null;
    try {
      if (m.getClassName && m.getClassName() === 'InstancedMesh' && m.sourceMesh) m.sourceMesh.receiveShadows = true;
      else m.receiveShadows = true;
    } catch (e) {}
  }

  return { count: parts.length, dispose: () => { for (const m of parts) { try { m.dispose(); } catch (e) {} } } };
}
