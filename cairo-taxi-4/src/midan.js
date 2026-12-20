// ميدان التحرير: مسلة فرعونية في نص الجزيرة وحواليها زرع.
// مبني من بدائيات (بوكس/اسطوانة/كرة) — مفيش موديلات جديدة ولا لمس لتوليد المدينة.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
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
