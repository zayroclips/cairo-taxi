// معرض العربيات: وضع الصور المصغّرة (استوديو) + الصور بتترسم بمشهد اللعبة نفسه
import { CLASSIC_CARS, buildClassic, carById } from './cars-classic.js';
import { loadGLB } from './glb-cache.js';
import { modelUrl } from './character-asset.js';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';

const STUDIO_Y = 1000;
/* موديلات glTF المسلّمة من فريق المركبات — بتتغطى على الموديل الإجرائي لما موجودة */
/* موديلات تكسترتها الأساسية ماجنتا (فحص بكسلات: >٥٠٪ ماجنتا في baseColorTexture).
   بنعرضها بلون مسطّح من جدول المعرض لحد ما فريق المركبات يبعت ملفات نضيفة. */
const FLAT_COLOR = {
  /* b1033: lada/taxi/polonez/shashin/ashrteen اتصلحت تكسترتهم (بكسلات الماجنتا بقت لون الهيكل)
     فبقوا بتكسترة كاملة. الباقى لسه ماجنتا. */
  americani: 1, camry: 1, prem3: 1,
  qerda: 1, ramses: 1, verna: 1, zalmoka: 1, microbus: 1, truck: 1, tuktuk: 1, bus: 1, deliverybike: 1
};
const GLB_SLUG = {
  lada: 'lada', polonez: 'polonez', ashrteen: 'ashrteen', shahin: 'shahin', ramses: 'ramses',
  qerda: 'qerda', zalmoka: 'zalmoka', americani: 'americani', prem3: 'prem3', verna: 'verna',
  camry: 'camry', shahreen: 'shahreen', taxi: 'taxi',
  benz: 'benz', bmw: 'bmw', e30: 'bmw', mercedes1985: 'mercedes1985', caterham: 'caterham', prem1: 'mercedes1985',
  fiat: 'fiat', microbus: 'microbus'
};
const RARITY_BG = ['#3a4553', '#2f5d43', '#2b4a70', '#4a3a6b', '#6b5324'];
/* b1035: ملفات فريق المركبات بتصدّر metallicFactor=1.0 مع metallicRoughnessTexture
   حمرا (المعدن=1 والعجلة=0) — من غير env map المعدن الكامل بيطلع أزرق/كروم ومش لون
   العربية. بنهدّى المعدن ونرفع الخشونة لأي مادة جاية كده. */
const normalizePBR = (mm) => {
  try {
    if (!mm) return;
    /* ملفات v2 عندها metallicRoughnessTexture سليمة (أخضر=140 → خشونة ٠٫٥٥) فبنسيبها.
       بنهدّى المعدن/نرفع الخشونة بس لو مفيش خريطة، أو لو المادة جاية كروم (خشونة قريبة من صفر)
       لأن المعدن الناعم من غير env map بيقرا لون خلفية المشهد (أزرق) مش لون العربية. */
    if (!mm.metallicTexture) {
      if (typeof mm.metallic === 'number' && mm.metallic > 0.85) mm.metallic = 0.10;
      if (typeof mm.roughness === 'number' && mm.roughness < 0.35) mm.roughness = 0.62;
    }
  } catch (e) {}
};



/* b1051 (الإدارة، ٢٠/١٢ ٤:٢٦ظ): «مادة الدهان — أيوه، عدّلها. normal map ناعم + roughness map + ظل تلامس.»
   الاستوديو كان بلا env map وبلا تكسترة أرضية، ومادة العربية PBR واحدة (metallic=1, roughness=1, مفيش
   أى texture) → تفاصيل السطح بتقف عند ٧٫٦ والبوابة عايزة ≥١٢. الخريطة دى خشونة دهان ناعمة (orange peel)
   بتتحسب مرة واحدة وبتتشارك بين كل العربيات، وبتتحط على مادة الاستوديو thumbM:* بس — مادة الشارع نسخة تانية. */
let PAINT_NORMAL = null;
const paintNormal = (scene) => {
  if (PAINT_NORMAL) return PAINT_NORMAL;
  try {
    const S = 256;
    const t = new DynamicTexture('thumbPaintNormal', { width: S, height: S }, scene, false);
    const ctx = t.getContext();
    const img = ctx.createImageData(S, S);
    const h = new Float32Array(S * S);
    for (let i = 0; i < h.length; i++) h[i] = Math.random();
    const sm = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let acc = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) acc += h[((y + dy + S) % S) * S + ((x + dx + S) % S)];
      sm[y * S + x] = acc / 9;
    }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gx = sm[y * S + ((x + 1) % S)] - sm[y * S + ((x - 1 + S) % S)];
      const gy = sm[((y + 1) % S) * S + x] - sm[((y - 1 + S) % S) * S + x];
      const nx = -gx * 5, ny = -gy * 5, nz = 1;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      const o = (y * S + x) * 4;
      img.data[o] = 128 + (nx / l) * 127;
      img.data[o + 1] = 128 + (ny / l) * 127;
      img.data[o + 2] = 128 + (nz / l) * 127;
      img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    t.update();
    t.uScale = 26; t.vScale = 26;
    PAINT_NORMAL = t;
  } catch (e) { PAINT_NORMAL = null; }
  return PAINT_NORMAL;
};

const paintDetail = (scene, mm) => {
  try {
    if (!mm) return;
    if (typeof mm.roughness === 'number' && mm.roughness > 0.9) mm.roughness = 0.42;
    if (typeof mm.metallic === 'number' && mm.metallic > 0.9) mm.metallic = 0.12;
    const nt = paintNormal(scene);
    if (nt && !mm.bumpTexture) { mm.bumpTexture = nt; mm.bumpTexture.level = 0.10; }
  } catch (e) {}
};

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
  fm.diffuseColor = new Color3(0.70, 0.71, 0.73);
  fm.specularColor = new Color3(0.03, 0.03, 0.03);
  /* b1051: أرضية أسفلت بتكسترة حقيقية بدل لون سادة — التفاصيل والتباين جايين من الأرضية والانعكاسات */
  try {
    const asp = scene.textures.find((t) => t && t.name === 'asphalt');
    if (asp) { asp.uScale = 16; asp.vScale = 16; fm.diffuseTexture = asp; fm.diffuseColor = new Color3(0.86, 0.86, 0.88); }
  } catch (e) {}
  floor.material = fm;
  /* b1051: env map للاستوديو — كان مفيش خالص، فالمعدن بيقرا أسود */
  try {
    const envT = scene.textures.find((t) => t && /environmentSpecular/.test(t.name || ''));
    if (envT && !scene.environmentTexture) { scene.environmentTexture = envT; scene.environmentIntensity = 1.25; }
  } catch (e) {}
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
    /* b1018 (الإدارة): لو العربية ليها موديل glTF حقيقي في models/ نعرضه، وإلا
       نرجع للموديل الإجرائي القديم. المابنج بالـid بتاع المعرض → اسم ملف الـGLB. */
    async show(id) {
      if (current) { current.forEach((m) => m.dispose()); current = null; }
      /* b1042: عربيات مش فى كارتات المعرض (فيات/ميكروباص) لازمة لصور المصغّرات — بنسمح
         بالعرض من غير كارت بمواصفة افتراضية بدل ما نرمى. */
      const spec = carById(id) || { id, ar: id, en: id, rarity: 3, color: '#e9e7e0', price: 0 };
      setBackdrop(RARITY_BG[Math.min(4, Math.max(0, spec.rarity - 1))]);
      let root = null, src = 'procedural';
      const slug = GLB_SLUG[id];
      if (slug) {
        try {
          const c = await loadGLB(scene, modelUrl(slug + '-lod.glb'));
          const raw = c.meshes.filter((m) => m.getTotalVertices && m.getTotalVertices() > 0);
          if (raw.length) {
            /* b1036 (الإدارة): الموديلات المسلّمة بتيجي **٥ ميشات** (بودي + إزاز + عجل + فوانيس)،
               والكود من b1019 كان بياخد أكبر ميش بس → العربية كانت بتظهر قشرة فاضية من غير
               إزاز ولا فوانيس ولا عجل، وده اللى المالك شافه «كرتونى». بنجمع كل الأجزاء. */
            const parts = [];
            for (const srcMesh of raw) {
              const inst = srcMesh.clone('thumbGLB:' + id + ':' + parts.length, null, true);
              inst.parent = null; inst.isVisible = true; inst.isPickable = false;
              try {
                const multi = Array.isArray(inst.material);
                const ms = (multi ? inst.material : [inst.material]).map((mm) => (mm && mm.clone ? mm.clone('thumbM:' + id, false) : mm));
                inst.material = multi ? ms : ms[0];
                for (const mm of (Array.isArray(inst.material) ? inst.material : [inst.material])) { normalizePBR(mm); paintDetail(scene, mm); }
                if (FLAT_COLOR[slug]) {
                  for (const mm of (Array.isArray(inst.material) ? inst.material : [inst.material])) {
                    if (!mm) continue;
                    mm.albedoTexture = null;
                    if (mm.albedoColor) mm.albedoColor = Color3.FromHexString(spec.color || '#e9e7e0');
                  }
                }
                for (const sm of (inst.subMeshes || [])) sm.material = inst.material;
              } catch (e) {}
              parts.push(inst);
            }
            /* قياس المجموع مرة واحدة: توسيط، تحجيم لطول العربية، ورصّ العجل على الأرض */
            const bounds = () => {
              let mn = null, mx = null;
              for (const p2 of parts) {
                p2.computeWorldMatrix(true);
                const bb = p2.getBoundingInfo().boundingBox;
                if (!mn) { mn = bb.minimumWorld.clone(); mx = bb.maximumWorld.clone(); }
                else { mn = Vector3.Minimize(mn, bb.minimumWorld); mx = Vector3.Maximize(mx, bb.maximumWorld); }
              }
              return { mn, mx };
            };
            let b0 = bounds();
            const ctr = b0.mn.add(b0.mx).scale(0.5);
            for (const p2 of parts) p2.position.subtractInPlace(ctr);
            const len = Math.max(0.001, b0.mx.z - b0.mn.z);
            const k = (spec.L || 4.2) / len;
            for (const p2 of parts) p2.scaling.set(k, k, k);
            const b1 = bounds();
            const dy = STUDIO_Y + 0.02 - b1.mn.y;
            for (const p2 of parts) p2.position.y += dy;
            root = parts; src = 'glb:' + slug;
          }
        } catch (e) { console.warn('[THUMB] glb fallback', id, e && e.message); }
      }
      if (!root) {
        const built = buildClassic(scene, id);
        root = built.root;
        root.forEach((m) => { m.position.y += STUDIO_Y; m.isPickable = false; });
      }
      current = root;
      place();
      /* b1022: الرندر مرة واحدة كان بيطلع قبل ما تكستشرات الـGLB تخلص، فالعربية
         مش بتترسم في اللقطة. بنرندر ٣ مرات على ٢٥٠ مللي. */
      for (let i = 0; i < 3; i++) { scene.render(); await new Promise((r) => setTimeout(r, 250)); }
      scene.render();
      return JSON.stringify({ id, meshes: current.length, rarity: spec.rarity, color: spec.color, src });
    },
    /* b1030: لقطة جماعية لكل عربيات المعرض في كادر واحد (للعرض على المالك). */
    async showAll(ids) {
      if (current) { current.forEach((m) => m.dispose()); current = null; }
      const roots = [];
      const n = ids.length;
      const cols = Math.min(4, n), rows = Math.ceil(n / cols);
      for (let i = 0; i < n; i++) {
        const id = ids[i];
        const spec = carById(id);
        const slug = GLB_SLUG[id];
        let inst = null;
        if (slug) {
          try {
            const c = await loadGLB(scene, modelUrl(slug + '-lod.glb'));
            const raw = c.meshes.filter((m) => m.getTotalVertices && m.getTotalVertices() > 0);
            raw.sort((a, b) => (b.getTotalVertices() || 0) - (a.getTotalVertices() || 0));
            if (raw.length) {
              inst = raw[0].clone('thumbGLB:' + id, null, true);
              inst.parent = null; inst.isVisible = true; inst.isPickable = false;
              try {
                const multi = Array.isArray(inst.material);
                const ms = (multi ? inst.material : [inst.material]).map((mm) => (mm && mm.clone ? mm.clone('thumbM:' + id, false) : mm));
                inst.material = multi ? ms : ms[0];
                for (const mm of (Array.isArray(inst.material) ? inst.material : [inst.material])) { normalizePBR(mm); paintDetail(scene, mm); }
                if (FLAT_COLOR[slug]) {
                  for (const mm of (Array.isArray(inst.material) ? inst.material : [inst.material])) {
                    if (!mm) continue;
                    mm.albedoTexture = null;
                    if (mm.albedoColor) mm.albedoColor = Color3.FromHexString(spec.color || '#e9e7e0');
                  }
                }
                for (const sm of (inst.subMeshes || [])) sm.material = inst.material;
              } catch (e) {}
            }
          } catch (e) {}
        }
        if (!inst) continue;
        inst.computeWorldMatrix(true);
        const wb = inst.getBoundingInfo().boundingBox;
        inst.position.subtractInPlace(wb.center.clone());
        inst.computeWorldMatrix(true);
        const bb = inst.getBoundingInfo().boundingBox;
        const k = (spec.L || 4.2) / Math.max(0.001, bb.maximum.z - bb.minimum.z);
        inst.scaling.set(k, k, k);
        inst.computeWorldMatrix(true);
        const bb2 = inst.getBoundingInfo().boundingBox;
        const col = i % cols, row = Math.floor(i / cols);
        inst.position.x += (col - (cols - 1) / 2) * 5.6;
        inst.position.z += (row - (rows - 1) / 2) * 7.5;
        inst.position.y += (STUDIO_Y + 0.02 - bb2.minimumWorld.y);
        roots.push(inst);
      }
      current = roots;
      /* b1032: الكاميرا المارّة على startThumbs ممكن تكون اتغيّرت بعد كده —
         بنستخدم الكاميرا النشطة فعليًا وقت الرندر. */
      const camA = scene.activeCamera || camera;
      if (camA) {
        camA.fov = 0.66;
        camA.position.set(0, STUDIO_Y + 7.2, 26);
        camA.setTarget(new Vector3(0, STUDIO_Y + 1.0, 0));
        const dir = camA.position.subtract(new Vector3(0, STUDIO_Y + 1, 0)).normalize();
        back.position = new Vector3(0, STUDIO_Y + 1, 0).add(dir.scale(9.5));
        back.lookAt(camA.position);
        back.scaling.set(3.2, 3.2, 1);
      }
      for (let i = 0; i < 4; i++) { scene.render(); await new Promise((r) => setTimeout(r, 250)); }
      scene.render();
      return JSON.stringify({ count: roots.length, ids });
    },
    hideFloor(on) { floor.setEnabled(!on); shadow.setEnabled(!on); back.setEnabled(!on); return true; }
  };
  window.__thumbs = api;
  return api;
}
