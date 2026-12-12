// معرض العربيات: وضع الصور المصغّرة + شاشة المعرض
// الصور بتترسم بنفس مشهد اللعبة (نفس الشمس والضباب والفوجي) على خلفية رمادية محايدة.
import { CLASSIC_CARS, buildClassic, carById } from './cars-classic.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

const STUDIO_Y = 1000;

export function startThumbs(scene, camera, engine) {
  let current = null;
  let plane = null;
  scene.fogMode = 0;
  // نخفي كل واجهة اللعبة (بما فيها كانفس الخريطة) ونسيب كانفس المحرك بس
  try {
    const main = engine && engine.getRenderingCanvas();
    document.querySelectorAll('canvas, .hud, .toast, .chip, .pad, #map, #street, #hint').forEach((el) => {
      if (el !== main) el.style.display = 'none';
    });
  } catch (e) {}
  try { scene.clearColor = new Color3(0.72, 0.75, 0.78).toColor4(); } catch (e) {}
  if (!plane) {
    plane = MeshBuilder.CreateGround('thumbFloor', { width: 60, height: 60 }, scene);
    const m = new StandardMaterial('thumbFloorMat', scene);
    m.diffuseColor = new Color3(0.70, 0.72, 0.75);
    m.specularColor = new Color3(0.05, 0.05, 0.05);
    plane.material = m;
    plane.position.set(0, STUDIO_Y - 0.02, 0);
    plane.isPickable = false;
  }
  // نفس زاوية كاميرا اللعبة الخلفية تقريبًا: ٣/٤ من الأمام على يسار العربية
  if (camera) {
    camera.fov = 0.62;
    camera.position.set(4.35, STUDIO_Y + 1.90, 5.55);
    camera.setTarget(new Vector3(0, STUDIO_Y + 0.72, 0));
  }
  const api = {
    list: () => CLASSIC_CARS.map((c) => c.id),
    show(id) {
      if (current) { current.forEach((m) => m.dispose()); current = null; }
      const built = buildClassic(scene, id);
      current = built.root;
      current.forEach((m) => { m.position.y += STUDIO_Y; m.isPickable = false; });
      if (camera) { camera.position.set(4.35, STUDIO_Y + 1.90, 5.55); camera.setTarget(new Vector3(0, STUDIO_Y + 0.72, 0)); }
      scene.render();
      return JSON.stringify({ id, meshes: current.length, dims: built.dims });
    },
    hideFloor(on) { if (plane) plane.setEnabled(!on); return true; }
  };
  window.__thumbs = api;
  return api;
}
