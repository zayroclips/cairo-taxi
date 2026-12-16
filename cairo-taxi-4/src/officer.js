// ظابط مرور من مولّد المشاة الحقيقي (humanActor) — نفس موديل المشاة اللي بيمشي على
// الرصيف في اللعبة (سكيند، جسم ورجلين ودراعات وراس)، بس واقف في وضع idle بلبس بوليس:
// قميص أبيض + بنطلون كحلي + كاب أبيض، واقف جنب عربية البوليس على الرصيف.
import { humanActor, modelUrl } from './character-asset.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';

/* تكستشر البدلة الأصلي (زي المشاة) — بنعيد تلوينه: الأزرق = القميص → أبيض،
   والرمادي = البنطلون → كحلي غامق. الوش واليدين والشعر بيفضلوا زي ما هم. */
function policeUniform(scene, apply) {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = img.width; cv.height = img.height;
        const g = cv.getContext('2d');
        g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, cv.width, cv.height), p = d.data;
        for (let i = 0; i < p.length; i += 4) {
          const r = p[i], gg = p[i + 1], b = p[i + 2];
          /* b482: في تكستشر المشاة الرمادي هو القميص والأزرق هو البنطلون (اتأكدت من
             اللقطة الأولى: طلعت كحلي فوق ولبني تحت). فالقميص → أبيض، والبنطلون → كحلي. */
          if (Math.abs(r - gg) < 16 && Math.abs(gg - b) < 16 && r > 55 && r < 165) { p[i] = 242; p[i + 1] = 244; p[i + 2] = 246; }   // قميص أبيض
          else if (b > r + 22 && b > gg + 8 && b > 60) { p[i] = 20; p[i + 1] = 33; p[i + 2] = 56; }        // بنطلون كحلي
        }
        g.putImageData(d, 0, 0);
        const dt = new DynamicTexture('cmUniform', { width: cv.width, height: cv.height }, scene, false);
        dt.getContext().drawImage(cv, 0, 0);
        dt.update(false);
        apply(dt);
      } catch (e) {}
    };
    img.src = modelUrl('walker-colors-2.b117.jpg');
  } catch (e) {}
}

/**
 * @param {Scene} scene
 * @param {{x:number,z:number,yaw:number}} at
 */
export function buildOfficer(scene, at) {
  const actor = humanActor(scene);
  actor.tone(2);                 // البدلة الزرقا = أقرب شكل لزي البوليس قبل إعادة التلوين
  actor.play('idle');            // واقف مش ماشي
  actor.root.position.set(at.x, 0, at.z);
  actor.root.rotation.y = at.yaw || 0;
  actor.show(true);

  let cap = null;
  const placeCap = () => {
    // الكاب على أعلى نقطة في المجسّم — مش برقم ثابت
    let top = 1.7;
    try {
      for (const m of actor.root.getChildMeshes()) {
        const bb = m.getBoundingInfo().boundingBox;
        top = Math.max(top, bb.maximumWorld.y - actor.root.position.y);
      }
    } catch (e) {}
    const white = new StandardMaterial('cmCapW', scene);
    white.diffuseColor = Color3.FromHexString('#f2f4f6');
    white.specularColor = new Color3(0.12, 0.12, 0.12);
    const navy = new StandardMaterial('cmCapB', scene);
    navy.diffuseColor = Color3.FromHexString('#16233a');
    cap = MeshBuilder.CreateCylinder('cmCap', { diameterTop: 0.24, diameterBottom: 0.235, height: 0.085, tessellation: 16 }, scene);
    cap.position.set(0, top - 0.045, 0); cap.material = white; cap.isPickable = false; cap.parent = actor.root;
    const band = MeshBuilder.CreateCylinder('cmCapBand', { diameterTop: 0.245, diameterBottom: 0.245, height: 0.022, tessellation: 16 }, scene);
    band.position.set(0, top - 0.085, 0); band.material = navy; band.isPickable = false; band.parent = actor.root;
    const peak = MeshBuilder.CreateCylinder('cmCapPeak', { diameterTop: 0.26, diameterBottom: 0.26, height: 0.016, tessellation: 16 }, scene);
    peak.position.set(0, top - 0.10, 0.10); peak.material = navy; peak.isPickable = false; peak.parent = actor.root;
  };

  const loaded = actor.loaded.then((ok) => {
    if (!ok) return false;
    try {
      placeCap();
      policeUniform(scene, (tex) => {
        for (const m of actor.root.getChildMeshes()) {
          const mm = m.material;
          if (mm && (mm.albedoTexture || mm.diffuseTexture)) {
            if (mm.albedoTexture) mm.albedoTexture = tex; else mm.diffuseTexture = tex;
          }
        }
      });
    } catch (e) {}
    return true;
  });

  return { root: actor.root, actor, loaded, dispose: () => { try { actor.show(false); } catch (e) {} } };
}
