// ظابط مرور: جسم المشاة الحقيقي (humanActor — سكيند بنسب آدمي) + زي بوليس
// متثبت بالكود بالكود فوقه: كاب أبيض بحرافة سودا وشارة · صديري فسفوري بشريطين
// على الصدر والضهر · حزام أسود. الألوان كلها متحددة هنا، مش عشوائية.
import { humanActor } from './character-asset.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';

export function buildOfficer(scene, at) {
  const actor = humanActor(scene);
  actor.tone(2);            // البدلة الزرقا (بتبان زي القميص الكحلي تحت الصديري)
  actor.play('idle');       // واقف مش ماشي
  actor.root.position.set(at.x, 0, at.z);
  actor.root.rotation.y = at.yaw || 0;
  actor.show(true);

  const mk = (hex, emis) => {
    const m = new StandardMaterial('cmOff' + hex, scene);
    m.diffuseColor = Color3.FromHexString(hex);
    m.specularColor = new Color3(0.08, 0.08, 0.08);
    if (emis) m.emissiveColor = Color3.FromHexString(emis);
    return m;
  };
  const white = mk('#f4f6f8'), navy = mk('#16233a'), hi = mk('#d8f02a', '#3a4208'), gold = mk('#d4a017', '#3a2c05');

  const parts = [];
  const box = (n, w, h, d, x, y, z, mat) => {
    const b = MeshBuilder.CreateBox(n, { width: w, height: h, depth: d }, scene);
    b.position.set(x, y, z); b.material = mat; b.isPickable = false; b.parent = actor.root; parts.push(b); return b;
  };
  const cyl = (n, dia, h, x, y, z, mat, t) => {
    const c = MeshBuilder.CreateCylinder(n, { diameter: dia, height: h, tessellation: t || 16 }, scene);
    c.position.set(x, y, z); c.material = mat; c.isPickable = false; c.parent = actor.root; parts.push(c); return c;
  };

  const loaded = actor.loaded.then((ok) => {
    if (!ok) return false;
    // أعلى نقطة في المجسّم = قمة الراس
    let top = 1.72;
    try {
      for (const m of actor.root.getChildMeshes()) {
        const bb = m.getBoundingInfo().boundingBox;
        top = Math.max(top, bb.maximumWorld.y - actor.root.position.y);
      }
    } catch (e) {}
    // ---------- الكاب ----------
    cyl('cmCap', 0.27, 0.10, 0, top - 0.05, 0, white);
    cyl('cmCapBand', 0.278, 0.028, 0, top - 0.10, 0, navy);
    box('cmCapPeak', 0.25, 0.018, 0.14, 0, top - 0.115, 0.125, navy);
    box('cmCapBadge', 0.05, 0.05, 0.012, 0, top - 0.055, 0.138, gold);
    // ---------- الصديري الفسفوري: شريطين قدام وشريطين ورا + حزام أفقي ----------
    const chestY = top - 0.52, chestH = 0.40;
    for (const zz of [0.135, -0.135]) {
      box('cmHiL' + zz, 0.075, chestH, 0.014, -0.085, chestY, zz, hi);
      box('cmHiR' + zz, 0.075, chestH, 0.014, 0.085, chestY, zz, hi);
    }
    box('cmHiBelt', 0.30, 0.05, 0.30, 0, chestY - chestH / 2 + 0.06, 0, hi);
    // ---------- حزام ----------
    box('cmBelt', 0.30, 0.055, 0.26, 0, top - 0.95, 0, navy);
    box('cmBuckle', 0.06, 0.045, 0.015, 0, top - 0.95, 0.135, gold);
    return true;
  });

  return { root: actor.root, actor, loaded, dispose: () => { for (const p of parts) { try { p.dispose(); } catch (e) {} } try { actor.show(false); } catch (e) {} } };
}
