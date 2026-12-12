// معرض العربيات: وضع الصور المصغّرة (استوديو) + الصور بتترسم بمشهد اللعبة نفسه
import { CLASSIC_CARS, buildClassic, carById } from './cars-classic.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

const STUDIO_Y = 1000;
const RARITY_BG = ['#3a4553', '#2f5d43', '#2b4a70', '#4a3a6b', '#6b5324'];

export function startThumbs(scene, camera, engine) {
  let current = null;
  scene.fogMode = 0;
  try {
    const main = engine && engine.getRenderingCanvas();
    document.querySelectorAll('canvas, .hud, .toast, .chip, .pad, #map, #street, #hint').forEach((el) => {
      if (el !== main) el.style.display = 'none';
    });
  } catch (e) {}

  // أرضية رمادية فاتحة
  const floor = MeshBuilder.CreateGround('thumbFloor', { width: 60, height: 60 }, scene);
  const fm = new StandardMaterial('thumbFloorMat', scene);
  fm.diffuseColor = new Color3(0.74, 0.76, 0.79);
  fm.specularColor = new Color3(0.04, 0.04, 0.04);
  floor.material = fm;
  floor.position.set(0, STUDIO_Y - 0.01, 0);
  floor.isPickable = false;

  // ظل ناعم تحت العربية
  const shadowTex = new DynamicTexture('thumbShadowTex', { width: 256, height: 256 }, scene, false);
  const sc = shadowTex.getContext();
  const g = sc.createRadialGradient(128, 128, 8, 128, 128, 124);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.30)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  sc.fillStyle = g;
  sc.fillRect(0, 0, 256, 256);
  shadowTex.update();
  shadowTex.hasAlpha = true;
  const shadow = MeshBuilder.CreateGround('thumbShadow', { width: 8.4, height: 5.0 }, scene);
  const sm = new StandardMaterial('thumbShadowMat', scene);
  sm.diffuseTexture = shadowTex;
  sm.opacityTexture = shadowTex;
  sm.emissiveColor = new Color3(0, 0, 0);
  sm.disableLighting = true;
  sm.backFaceCulling = false;
  shadow.material = sm;
  shadow.position.set(0, STUDIO_Y + 0.004, 0);
  shadow.isPickable = false;

  // خلفية متدرجة بلون الندرة
  const back = MeshBuilder.CreatePlane('thumbBackdrop', { width: 22, height: 13 }, scene);
  const bm = new StandardMaterial('thumbBackMat', scene);
  bm.disableLighting = true;
  bm.emissiveColor = new Color3(1, 1, 1);
  bm.backFaceCulling = false;
  back.material = bm;
  back.isPickable = false;
  const setBackdrop = (hex) => {
    try { scene.clearColor = Color3.FromHexString(hex).toColor4(); } catch (e) {}
    return;
  };
  const setBackdropOld = (hex) => {
    const t = new DynamicTexture('thumbBackTex', { width: 64, height: 256 }, scene, false);
    const c2 = t.getContext();
    const c0 = Color3.FromHexString(hex);
    const grad = c2.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#' + Color3.FromHexString(hex).toHexString().slice(1));
    grad.addColorStop(1, '#0b1118');
    c2.fillStyle = grad;
    c2.fillRect(0, 0, 64, 256);
    t.update();
    bm.emissiveTexture = t;
    if (bm.emissiveTexture && bm.emissiveTexture !== t) bm.emissiveTexture.dispose();
    void c0;
  };

  // إضاءة استوديو: ضوء رئيسي (شمس اللعبة) + تعبئة
  const fill = new DirectionalLight('thumbFill', new Vector3(-0.45, -0.55, -0.75), scene);
  fill.intensity = 0.55;
  fill.diffuse = new Color3(0.85, 0.90, 1.0);

  const camPos = new Vector3(4.6, STUDIO_Y + 2.35, 6.0);
  const camTarget = new Vector3(0, STUDIO_Y + 0.72, 0);
  const place = () => {
    if (!camera) return;
    camera.fov = 0.62;
    camera.position.copyFrom(camPos);
    camera.setTarget(camTarget);
    const dir = camPos.subtract(camTarget).normalize();
    back.position = camTarget.add(dir.scale(9.5));
    back.lookAt(camPos);
  };
  place();

  const api = {
    list: () => CLASSIC_CARS.map((c) => c.id),
    show(id) {
      if (current) { current.forEach((m) => m.dispose()); current = null; }
      const spec = carById(id);
      setBackdrop(RARITY_BG[Math.min(4, Math.max(0, spec.rarity - 1))]);
      const built = buildClassic(scene, id);
      current = built.root;
      current.forEach((m) => { m.position.y += STUDIO_Y; m.isPickable = false; });
      place();
      scene.render();
      return JSON.stringify({ id, meshes: current.length, rarity: spec.rarity, color: spec.color });
    },
    hideFloor(on) { floor.setEnabled(!on); shadow.setEnabled(!on); back.setEnabled(!on); return true; }
  };
  window.__thumbs = api;
  return api;
}
