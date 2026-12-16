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
  const bx = SQUARE.cx + 12, bz = SQUARE.cz;

  // قاعدة
  const base = MeshBuilder.CreateBox('midanBase', { width: 4.2, height: 0.7, depth: 4.2 }, scene);
  base.position.set(bx, 0.35, bz);
  base.material = stoneDark;
  parts.push(base);

  const step = MeshBuilder.CreateBox('midanStep', { width: 3.1, height: 0.5, depth: 3.1 }, scene);
  step.position.set(bx, 0.95, bz);
  step.material = stone;
  parts.push(step);

  // جسم المسلة: اسطوانة ٤ أضلاع = مربع مستدق
  const shaft = MeshBuilder.CreateCylinder('midanObelisk', { height: 9.2, diameterBottom: 1.7, diameterTop: 1.05, tessellation: 4 }, scene);
  shaft.position.set(bx, 1.2 + 4.6, bz);
  shaft.rotation.y = Math.PI / 4;
  shaft.material = stone;
  parts.push(shaft);

  // قمة هرمية مذهّبة
  const tip = MeshBuilder.CreateCylinder('midanTip', { height: 1.25, diameterBottom: 1.05, diameterTop: 0.02, tessellation: 4 }, scene);
  tip.position.set(bx, 1.2 + 9.2 + 0.62, bz);
  tip.rotation.y = Math.PI / 4;
  tip.material = gold;
  parts.push(tip);

  // زرع حوالين المسلة: شجرات مستديرة في حلقتين
  const bushMaster = MeshBuilder.CreateSphere('midanBushM', { diameter: 1, segments: 6 }, scene);
  bushMaster.material = green;
  bushMaster.isVisible = false;
  bushMaster.isPickable = false;
  let n = 0;
  for (const [rad, cnt, sc] of [[4.6, 8, 1.5], [6.4, 10, 1.15]]) {
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * Math.PI * 2 + (rad > 5 ? 0.3 : 0);
      const x = bx + Math.cos(a) * rad, z = bz + Math.sin(a) * rad * 0.75;
      // ما نطلعش بره الجزيرة (٤٢×٢٥ م)
      if (Math.abs(x - SQUARE.cx) > 19 || Math.abs(z - SQUARE.cz) > 11) continue;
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

  for (const m of parts) { m.isPickable = false; m.parent = null; m.receiveShadows = true; }

  return { count: parts.length, dispose: () => { for (const m of parts) { try { m.dispose(); } catch (e) {} } } };
}
