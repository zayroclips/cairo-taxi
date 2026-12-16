// ظابط مرور: جسم المشاة الحقيقي (humanActor — سكيند بنسب آدمي) + زي بوليس
// متثبت بالكود بالكود فوقه: كاب أبيض بحرافة سودا وشارة · صديري فسفوري بشريطين
// على الصدر والضهر · حزام أسود. الألوان كلها متحددة هنا، مش عشوائية.
import { humanActor, modelUrl } from './character-asset.js';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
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
  const white = mk('#f4f6f8'), navy = mk('#16233a'), black = mk('#0d1116'), hi = mk('#ffe200', '#5a5200'), refl = mk('#f8fbff'), gold = mk('#d4a017', '#3a2c05');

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
    /* ---------- تلوين اللبس: الهودي → قميص أبيض، البنطلون → كحلي ----------
       الموديل واحد بتكستشر واحد، فالتلوين بيتم على التكستشر نفسه: الرمادي (البدلة)
       بيبقى أبيض، والأزرق (البنطلون) بيبقى كحلي. الوش واليدين زي ما هم. */
    const recolor = () => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const cv = document.createElement('canvas');
          cv.width = img.width; cv.height = img.height;
          const g2 = cv.getContext('2d');
          g2.drawImage(img, 0, 0);
          const d = g2.getImageData(0, 0, cv.width, cv.height), px2 = d.data;
          for (let i = 0; i < px2.length; i += 4) {
            const r = px2[i], gg = px2[i + 1], b = px2[i + 2];
            if (Math.abs(r - gg) < 18 && Math.abs(gg - b) < 18 && r > 50 && r < 175) { px2[i] = 246; px2[i + 1] = 248; px2[i + 2] = 250; }        // قميص أبيض
            else if (b > r + 18 && b > gg + 6 && b > 55) { px2[i] = 22; px2[i + 1] = 35; px2[i + 2] = 58; }                                     // بنطلون كحلي
          }
          g2.putImageData(d, 0, 0);
          const dt = new DynamicTexture('cmUniform', { width: cv.width, height: cv.height }, scene, false);
          dt.getContext().drawImage(cv, 0, 0);
          dt.update(false);
          for (const m of actor.root.getChildMeshes()) {
            const mm = m.material;
            if (!mm) continue;
            if (mm.albedoTexture) mm.albedoTexture = dt;
            else if (mm.diffuseTexture) mm.diffuseTexture = dt;
          }
        } catch (e) {}
      };
      img.src = modelUrl('walker-colors-2.b117.jpg');
    } catch (e) {}
    };
    /* tone(2) بيحط تكستشر البدلة لما التكستشر يخلص تحميل، وممكن ييجي بعد تلويننا
       فيمسحه. فبنلوّن بعدين — مرتين، عشان نضمن إننا آخر من كتب على المادة. */
    setTimeout(recolor, 400);
    setTimeout(recolor, 1500);

    // ---------- الكاب ----------
    cyl('cmCap', 0.27, 0.10, 0, top - 0.05, 0, white);
    cyl('cmCapBand', 0.278, 0.028, 0, top - 0.10, 0, navy);
    box('cmCapPeak', 0.25, 0.018, 0.14, 0, top - 0.115, 0.125, navy);
    box('cmCapBadge', 0.05, 0.05, 0.012, 0, top - 0.055, 0.138, gold);
    // ---------- الصديري الفسفوري: شريطين قدام وشريطين ورا + حزام أفقي ----------
    const chestY = top - 0.52, chestH = 0.40;
    for (const zz of [0.140, -0.140]) {
      box('cmHiL' + zz, 0.105, chestH, 0.016, -0.085, chestY, zz, hi);
      box('cmHiR' + zz, 0.105, chestH, 0.016, 0.085, chestY, zz, hi);
      // شريط عاكس أبيض عريض على الصديري
      box('cmRefL' + zz, 0.052, chestH * 0.34, 0.018, -0.085, chestY + 0.02, zz, refl);
      box('cmRefR' + zz, 0.052, chestH * 0.34, 0.018, 0.085, chestY + 0.02, zz, refl);
    }
    box('cmHiBelt', 0.30, 0.055, 0.30, 0, chestY - chestH / 2 + 0.06, 0, hi);
    // ---------- حزام أسود ببكلة ----------
    box('cmBelt', 0.31, 0.06, 0.27, 0, top - 0.95, 0, black);
    box('cmBuckle', 0.065, 0.045, 0.016, 0, top - 0.95, 0.142, gold);
    // ---------- أكتاف غامقة (كتلتين صغيرتين على الكتف) ----------
    for (const sd of [-1, 1]) box('cmEpa' + sd, 0.10, 0.035, 0.20, sd * 0.145, top - 0.36, 0, navy);
    return true;
  });

  return { root: actor.root, actor, loaded, dispose: () => { for (const p of parts) { try { p.dispose(); } catch (e) {} } try { actor.show(false); } catch (e) {} } };
}
