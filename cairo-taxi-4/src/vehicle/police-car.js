// عربية بوليس من نفس مولّد جسم التاكسي (المالك/مينا: «استخدم نفس مولّد جسم التاكسي»)
// نفس الميش بتاع عربية اللاعب بالظبط — بدن منحني وشبابيك وعجل — وبس الألوان بتتغير:
// بدن كحلي غامق · سقف أبيض · شريط أبيض على الأبواب · «شرطة» على الباب · بار نور فوق.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Quaternion } from '@babylonjs/core/Maths/math.vector';
import { buildTaxi, TAXI_DIMS } from './taxi-model.js';

const BABYLON = { MeshBuilder, Mesh, TransformNode, VertexData, StandardMaterial, Color3, DynamicTexture, Texture, Quaternion };

const NAVY = '#16233a';
const WHITE = '#f2f4f6';

function doorTexture(scene, text) {
  const dt = new DynamicTexture('cmDoorTex', { width: 512, height: 192 }, scene, false);
  dt.hasAlpha = false;
  const g = dt.getContext();
  /* b475 (المالك): «عايز أشوف شرطة على الباب» — لوح أبيض بنص كحلي غامق كبير،
     مش أبيض على كحلي، عشان يتقري من مسافة اللعب. */
  g.fillStyle = WHITE; g.fillRect(0, 0, 512, 192);
  g.fillStyle = NAVY; g.fillRect(0, 0, 512, 14); g.fillRect(0, 178, 512, 14);
  g.fillStyle = NAVY;
  g.font = 'bold 150px Cairo, Tahoma, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 96);
  dt.update(false);
  return dt;
}

/**
 * @param {Scene} scene
 * @param {{x:number,z:number,yaw:number}} at
 * @param {{text?:string}} [o]
 */
export function buildPoliceCar(scene, at, o = {}) {
  const label = o.text || 'شرطة';
  const navyMat = new StandardMaterial('cmNavy', scene);
  navyMat.diffuseColor = Color3.FromHexString(NAVY);
  navyMat.specularColor = new Color3(0.22, 0.24, 0.28);
  navyMat.specularPower = 72;

  // نفس مولّد التاكسي، بدن كحلي، ولوحة السقف «شرطة» بدل «تاكسي»
  const car = buildTaxi(BABYLON, scene, {
    color: NAVY,
    signText: label,
    plate: label,
    materials: { body: navyMat },
  });
  const root = car.root;
  /* الموديل أصله مركز الثقل: الـshell جوّاه متزحزح -rideHeight، فالجذر بيتحط
     على ارتفاع التعليق عشان العجل يقف على الأسفلت. القطع اللي بنضيفها بتتربط
     بالـshell (مساحة y=0 فيها = الأرض) مش بالجذر. */
  root.position.set(at.x, TAXI_DIMS.rideHeight, at.z);
  root.rotationQuaternion = Quaternion.RotationYawPitchRoll(at.yaw || 0, 0, 0);
  const shell = car.shell || root;

  const L = TAXI_DIMS.length, W = TAXI_DIMS.width, roofY = TAXI_DIMS.height - 0.06;

  // سقف أبيض: لوح رقيق فوق سقف العربية (السقف نفسه كحلي من المولّد)
  const roof = MeshBuilder.CreateBox('cmRoof', { width: W * 0.80, height: 0.05, depth: L * 0.40 }, scene);
  roof.position.set(0, roofY, -0.05);
  const whiteMat = new StandardMaterial('cmWhite', scene);
  whiteMat.diffuseColor = Color3.FromHexString(WHITE);
  whiteMat.specularColor = new Color3(0.2, 0.2, 0.2);
  roof.material = whiteMat; roof.parent = shell; roof.isPickable = false;

  // «شرطة» على البابين + شريط أبيض
  const tex = doorTexture(scene, label);
  const doorMat = new StandardMaterial('cmDoorMat', scene);
  doorMat.diffuseTexture = tex; doorMat.specularColor = new Color3(0.1, 0.1, 0.1);
  doorMat.backFaceCulling = true;
  for (const sd of [-1, 1]) {
    const p = MeshBuilder.CreatePlane('cmDoor', { width: 2.05, height: 0.75 }, scene);
    p.position.set(sd * (W * 0.5 + 0.055), 0.80, -0.05);
    p.rotation.y = sd > 0 ? Math.PI / 2 : -Math.PI / 2;
    p.material = doorMat; p.parent = shell; p.isPickable = false;
  }

  // بار النور: أحمر + أزرق على السقف
  const barY = roofY + 0.10;
  const barR = MeshBuilder.CreateBox('cmBarR', { width: 0.34, height: 0.12, depth: 0.22 }, scene);
  barR.position.set(-0.30, barY, -0.05); barR.parent = shell; barR.isPickable = false;
  const redMat = new StandardMaterial('cmBarRed', scene);
  redMat.emissiveColor = Color3.FromHexString('#ff2b2b'); redMat.diffuseColor = new Color3(0.5, 0, 0);
  barR.material = redMat;
  const barB = MeshBuilder.CreateBox('cmBarB', { width: 0.34, height: 0.12, depth: 0.22 }, scene);
  barB.position.set(0.30, barY, -0.05); barB.parent = shell; barB.isPickable = false;
  const blueMat = new StandardMaterial('cmBarBlue', scene);
  blueMat.emissiveColor = Color3.FromHexString('#2b6bff'); blueMat.diffuseColor = new Color3(0, 0.1, 0.5);
  barB.material = blueMat;

  return { root, car, dispose: () => car.dispose && car.dispose() };
}
