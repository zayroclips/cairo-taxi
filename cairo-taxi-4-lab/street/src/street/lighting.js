// إضاءة القاهرة النهارية: شمس دافئة، سماء ترابية، ظلال ناعمة، وسماء متدرجة بالكود.
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';

export function setupCairoLighting(scene, { shadows = true, quality = 'high' } = {}) {
  scene.clearColor = new Color4(0.66, 0.70, 0.74, 1);
  scene.ambientColor = new Color3(0.35, 0.34, 0.32);

  const sky = new HemisphericLight('sky', new Vector3(0.1, 1, 0.05), scene);
  sky.intensity = 0.55;
  sky.diffuse = new Color3(0.92, 0.90, 0.85);
  sky.groundColor = new Color3(0.42, 0.38, 0.33);

  const sun = new DirectionalLight('sun', new Vector3(-0.42, -1, -0.34), scene);
  sun.position = new Vector3(60, 90, 55);
  sun.intensity = 3.1;
  sun.diffuse = new Color3(1.0, 0.94, 0.82);
  sun.specular = new Color3(1.0, 0.96, 0.88);

  let shadowGen = null;
  if (shadows) {
    shadowGen = new ShadowGenerator(quality === 'low' ? 1024 : 2048, sun);
    shadowGen.usePercentageCloserFiltering = true;
    shadowGen.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    shadowGen.bias = 0.0012;
    shadowGen.normalBias = 0.03;
    shadowGen.darkness = 0.18;
    sun.autoCalcShadowZBounds = false;
    sun.shadowMinZ = 1;
    sun.shadowMaxZ = 320;
  }

  // سماء متدرجة بالكود: ترابي عند الأفق وأزرق باهت فوق
  const skybox = MeshBuilder.CreateSphere('skybox', { diameter: 1400, segments: 12 }, scene);
  const t = new DynamicTexture('skyGrad', { width: 8, height: 256 }, scene, false);
  const ctx = t.getContext();
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#6f8fae');
  g.addColorStop(0.45, '#a9bccb');
  g.addColorStop(0.62, '#d9d3c4');
  g.addColorStop(1.0, '#e8dcc6');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 8, 256);
  t.update(false);
  const sm = new StandardMaterial('skyMat', scene);
  sm.emissiveTexture = t; sm.disableLighting = true; sm.backFaceCulling = false;
  skybox.material = sm;
  skybox.infiniteDistance = true;
  skybox.isPickable = false;

  return { sun, sky, shadowGen, skybox };
}

// يضيف الظلال لكل ميش تحت الجذر
export function castShadows(shadowGen, root) {
  if (!shadowGen || !root) return 0;
  let n = 0;
  const add = (m) => {
    if (m && m.getTotalVertices && m.getTotalVertices() > 0) {
      shadowGen.addShadowCaster(m, false); n++;
    }
  };
  add(root);
  root.getChildMeshes(false).forEach(add);
  return n;
}
