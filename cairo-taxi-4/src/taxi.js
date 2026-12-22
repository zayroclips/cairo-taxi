// تاكسي القاهرة: هيكل بصري + فيزياء Rapier raycast (4 عجلات مستقلة + تعليق)
import * as RAPIER from '@dimforge/rapier3d';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/glTFFileLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization';
import { modelUrl } from './character-asset.js';
import { loadGLB } from './glb-cache.js';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { mountTaxi } from './vehicle/taxi-mount.js';

const BABYLON = { MeshBuilder, Mesh, TransformNode, VertexData, StandardMaterial, Color3, DynamicTexture, Texture, Quaternion };

const WHEEL_R = 0.31, WHEEL_W = 0.22;
const WHEEL_X = 0.73, WHEEL_Z = 1.34;   // b330: ٠٫٧٦ كانت بتطل العجل بره البودي، ٠٫٧٠ كانت بتخبيه من قدام — ٠٫٧٣ بين الاتنين
const ABSOLUTE_MAX_SPEED = 200 / 3.6;
/* b891 (الإدارة/مينا): كان ١٠٠ كم/س للخلف — دوسة فرامل مطوّلة والعربية تجري لورا ١٠٠
   وتعدّي ١٠٠ متر. بقى ٢٠ كم/س زي ما الإدارة طلبت. */
const REVERSE_CAP = 20 / 3.6;

export class Taxi {
  constructor(scene, world, quality, start = { x: -8, z: 70, yaw: Math.PI }) {
    this.scene = scene; this.world = world;
    this.spawn = { x: start.x, z: start.z, yaw: start.yaw };
    this.speed = 0; this.steerAngle = 0; this.engineRPM = 0;
    this.wheelRot = [0, 0, 0, 0];

    // ---------- الجسم البصري ----------
    const root = new TransformNode('taxiRoot', scene);
    this.root = root;
    const paint = new PBRMaterial('taxiPaint', scene);
    paint.albedoColor = Color3.FromHexString('#f2f2ee');
    paint.metallic = 0.55; paint.roughness = 0.28;
    paint.environmentIntensity = 1.1;
    paint.clearCoat.isEnabled = true; paint.clearCoat.intensity = 0.7; paint.clearCoat.roughness = 0.12;
    const dark = new PBRMaterial('taxiDark', scene);
    dark.albedoColor = Color3.FromHexString('#15181c');
    dark.metallic = 0.3; dark.roughness = 0.55;
    const glass = new PBRMaterial('taxiGlass', scene);
    glass.albedoColor = new Color3(0.08, 0.12, 0.16);
    glass.metallic = 0.35; glass.roughness = 0.08; glass.alpha = 1;
    glass.environmentIntensity = 1.7; glass.clearCoat.isEnabled = true; glass.clearCoat.intensity = 1; glass.clearCoat.roughness = 0.03;
    const chrome = new PBRMaterial('taxiChrome', scene);
    chrome.albedoColor = new Color3(0.85, 0.87, 0.9); chrome.metallic = 1; chrome.roughness = 0.18;
    const rubber = new PBRMaterial('taxiRubber', scene);
    rubber.albedoColor = Color3.FromHexString('#1a1a1c'); rubber.metallic = 0; rubber.roughness = 0.95;
    /* b1237: مواد التاكسى تتوسم keepPBR عشان تفضل PBR على الموبايل كمان —
       من غير كده simplifyMaterials بتحوّلها StandardMaterial والعربية بتبان بلاستيك
       (لمعة ثابتة specular 0.5/power 128 من غير أى انعكاس بيئة). */
    for (const _m of [paint, dark, glass, chrome, rubber]) { try { _m.metadata = Object.assign({}, _m.metadata || {}, { keepPBR: true }); } catch (e) {} }

    // ---------- موديل التاكسي المصري الجاهز ----------
    const headMat = new StandardMaterial('headMat', scene);
    headMat.diffuseColor = new Color3(1, 0.97, 0.9); headMat.emissiveColor = new Color3(1, 0.95, 0.82);
    const tailMat = new StandardMaterial('tailMat', scene);
    tailMat.diffuseColor = new Color3(0.7, 0.05, 0.05); tailMat.emissiveColor = new Color3(0.85, 0.06, 0.06);
    this.taxi = mountTaxi(BABYLON, scene, root, {
      plate: '7345',
      materials: { body: paint, glass, trim: dark, chrome, tyre: rubber, lamp: headMat, tail: tailMat }
    });
    this.meshes = this.taxi.meshes;
    /* b919 (الإدارة): تاكسي اللاعب بقى **موديل GLB واقعي** — نفس موديل تاكسي المدينة
       بالظبط — بدل الجسم المرسوم بالكود اللي كان بيبان صندوق أبيض أملس.
       بيتحمّل مع المدينة (مش بعدين)، ولحد ما يجهز الجسم القديم مخفي: مفيش fallback
       صندوق أبدًا. العجل المرسوم بيتخفي كمان لأن الموديل فيه عجله.
       b947 (الإدارة): لو التحميل فشل، ممنوع الصندوق الأبيض يفضل للأبد في صمت —
       محاولة تانية بعد ١٫٥ ثانية، ولو فشلت بنسجّل الخطأ وmain بيعرض تنبيه للمستخدم. */
    const MODEL_FAIL_SIM = (() => {
      try { return (typeof __CT4_QA_BUILD__ !== 'undefined' && __CT4_QA_BUILD__) && /(?:^|[?&])nomodel=1/.test(location.search); } catch (e) { return false; }
    })();
    /* b949 (الإدارة): مقارنة QA — الموديل الكامل بجودة أصلية (٢٠٤٨) بدل LOD (٥١٢).
       خلف فلاج QA بس، الافتراضي زي ما هو. */
    /* b958 (الإدارة): موديل بديل للمقارنة — Yellow Taxi Cab من نفس مصدر Mint (CC0).
       خلف فلاج QA بس (?taximodel=cab)، الافتراضي زي ما هو. */
    /* b960 (الإدارة): موديل Yellow Taxi Cab (CC0 من Mint) بقى **الافتراضي** — شكله من
       كاميرا اللعب ومن ٣/٤ أنضف بكتير من السيدان الثمانينات. ?taximodel=old بيرجّع القديم. */
    const MODEL_ALT = (() => {
      try {
        const q = new URLSearchParams(location.search).get('taximodel');
        return q === 'old' ? null : 'yellow-taxi-cab-lod.glb';
      } catch (e) { return 'yellow-taxi-cab-lod.glb'; }
    })();
    const MODEL_FULL = (() => {
      try { return (typeof __CT4_QA_BUILD__ !== 'undefined' && __CT4_QA_BUILD__) && /(?:^|[?&])fullmodel=1/.test(location.search); } catch (e) { return false; }
    })();
    this.modelReady = (async () => {
      const once = async () => {
        const url = modelUrl(MODEL_ALT || (MODEL_FULL ? 'white-taxi-sedan-full.glb' : 'white-taxi-sedan-lod.glb')) + (MODEL_FAIL_SIM ? '.missing' : '');
        const c = await loadGLB(scene, url);
        /* b1214 (الإدارة/فريق المركبات): الموديل فيه **٥ ميش** — `body` + أربع عجل
           (`wheel_fl/fr/rl/rr`)، والكود كان بياخد **أول ميش بس** ويسيب العجل. النتيجة:
           العربية ماشية من غير عجل من b960، و`wheelRotation` بتاعت الفيزيا بتفضل صفر
           (مفيش عجل تشيلها) فالعجل مش بيلف. بنركّب الخمسة كلهم هنا. */
        const parts = (c.meshes || []).filter((m) => m && m.getTotalVertices && m.getTotalVertices() > 0);
        const src = parts.slice().sort((a, b) => (b.getTotalVertices() || 0) - (a.getTotalVertices() || 0))[0];
        if (!src) return false;
        const base = src.clone('taxiGLB', null, true);
        base.parent = null;
        base.rotationQuaternion = null;
        base.rotation.set(0, 0, 0);
        base.position.set(0, 0, 0);
        base.scaling.set(1, 1, 1);
        base.isVisible = true;
        base.computeWorldMatrix(true);
        const bb = base.getBoundingInfo().boundingBox;
        const mn = bb.minimum, mx = bb.maximum;
        const w = mx.x - mn.x, h = mx.y - mn.y, l = mx.z - mn.z;
        if (!(w > 0.2 && h > 0.2 && l > 0.2)) return false;
        const S = { width: 1.74, height: 1.48, length: 4.3 };
        /* b1215 (الإدارة/فريق المركبات): التحجيم بقى **منتظم على الطول** زى عربيات
           المرور. قبل كده كان كل محور بمعامله (١٫٧٤/١٫٦٣٨ عرض · ١٫٤٨/١٫٣٣١ ارتفاع ·
           ٤٫٣٠/٤٫٣٠١ طول) فالموديل كان بيتمطّط **+٦٫٢٪ عرض و+١١٪ ارتفاع** — تفاصيل
           العربية كلها مشوّهة. معامل واحد على الطول = مفيش تشويه. */
        const K = S.length / l;
        const sy = K;
        base.scaling.set(K, K, K);
        base.parent = root;
        /* b967 (الإدارة): الموديل كان واقف **٠٫١٩٦ م فوق الأسفلت** — أقل نقطة في ميش الـGLB
           (العجل) كانت على y = ٠٫٢٠٦ والأسفلت عند ٠٫٠١، يعني العجل مش ملامس للأرض،
           وأول حاجة بتبان إنها بتلمس الرصيف هي الشاسيه. بنزّل **الميش نفسه** بس؛
           الكوليدر مش بيتلمس فمفيش خطر إنه يدخل تحت الأرض. ?cardrop=0 يرجّعه للفحص. */
        /* b1095 (الإدارة): الـDROP كان ٠٫١٩٦ وده كان **تصحيح مضاعف**. قِست الموديل
           بنفسى: `white-taxi-sedan-lod.glb` minY = −٠٫٣٧٧٨ · maxY = ٠٫٣٦٣٢ (ارتفاع
           ٠٫٧٤١). والكود بيحسب `sy = 1.48 / 0.741 = 1.997` وبيحط الميش على
           `−mn.y*sy = ٠٫٧٥٤٥` — وده لوحده بيخلّى أوطى نقطة عند الصفر. طرح ٠٫١٩٦
           كمان كان بيدفن الكاوتش **١٩٫٦ سم تحت الأسفلت** بالحرف.
           القيمة بقت ٠٫٠١ (سُمك الأسفلت) و?cardrop= لسه بيشتغل للفحص. */
        const DROP = (() => { try { const v = new URLSearchParams(location.search).get('cardrop'); return v === null ? 0.01 : Math.max(0, +v || 0); } catch (e) { return 0.01; } })();
        /* b1214: الإسقاط بقى على **أوطى نقطة فى الموديل كله** (قاع العجل y=٠) مش على
           قاع الجسم (y=٠٫١٢). قبل كده الجسم كان نازل ١٣٫٣ سم أوطى من تصميمه، والعجل
           (لما يتركّب) كان هيغرق فى الأسفلت. */
        let minYAll = mn.y;
        for (const pm of parts) {
          try {
            const pbb = pm.getBoundingInfo().boundingBox;
            minYAll = Math.min(minYAll, (pm.position ? pm.position.y : 0) + pbb.minimum.y);
          } catch (e) {}
        }
        base.position.set(0, -minYAll * sy - DROP, 0);
        base.isPickable = false;
        base.receiveShadows = false;
        this.glbBody = base;
        /* الأربع عجل: نفس التحجيم، وموضعها من نود الموديل نفسه */
        try {
          const sx2 = K, sz2 = K;
          this.glbWheels = [];
          const order = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
          for (const pm of parts) {
            if (pm === src) continue;
            const nm = (pm.name || '').toLowerCase();
            const idx = order.findIndex((o) => nm.indexOf(o) >= 0);
            const wm = pm.clone('taxiWheel' + (idx >= 0 ? order[idx].slice(6).toUpperCase() : (this.glbWheels.length + 1)), null, true);
            wm.parent = null;
            wm.rotationQuaternion = null;
            wm.rotation.set(0, 0, 0);
            wm.scaling.set(sx2, sy, sz2);
            wm.position.set((pm.position ? pm.position.x : 0) * sx2, (pm.position ? pm.position.y : 0) * sy - minYAll * sy - DROP, (pm.position ? pm.position.z : 0) * sz2);
            wm.parent = root;
            wm.isPickable = false;
            wm.receiveShadows = false;
            wm.isVisible = true;
            this.glbWheels.push({
              mesh: wm,
              r: Math.max(0.12, 0.3 * sy),
              front: nm.indexOf('wheel_f') === 0 || nm.indexOf('_f') > 0,
              side: (pm.position ? pm.position.x : 0) >= 0 ? 1 : -1
            });
          }
          this.glbWheelAngle = 0;
        } catch (e) {}
        /* b960: الموديل أصله أصفر (تاكسي نيويورك) — بنعمل نسخة بيضاء من تكستشر البودي
           بتصفير التشبّع (canvas + filter)، والتفاصيل (زجاج/كشافات/شبكة) بتفضل زي ما هي.
           التكستشر مضمّنة كـdata: URL فبنقدر نرسمها في كانفس. */
        /* b977: ?trimtone=0 يرجّع الرمادي الفاتح (الإكصدام/وش المؤخرة) زي ما كان — للفحص A/B. */
        const TRIM_TONE = (() => { try { return new URLSearchParams(location.search).get('trimtone') !== '0'; } catch (e) { return true; } })();
        if (MODEL_ALT && MODEL_ALT.indexOf('yellow-taxi-cab') === 0) {
          /* b965 (الإدارة): فوانيس الفرامل كانت متعلّقة على أبعاد الجسم المرسوم القديم،
             فطلعت طايرة **ورا** الكاب وعلى الأرض. بقت مقاسة من صندوق حدود الموديل نفسه:
             على وش المؤخرة بالظبط، وعلى ارتفاع الفوانيس. */
          try {
            const zRear = mn.z * K;
            const gy = (mx.y - mn.y) * 0.58 * K;
            for (const g of (this.brakeGlows || [])) {
              g.position.x = g.position.x > 0 ? 0.44 : -0.44;
              g.position.y = gy - DROP;
              g.position.z = zRear + 0.012;
              g.scaling.set(0.70, 0.78, 1);
            }
          } catch (e) {}
          /* تلوين أبيض قاهري: بنقرا بكسلات التكستشر من الـGPU ونحوّلها رمادي فاتح
             (التفاصيل: زجاج/كشافات/شبكة/خطوط — بتفضل). */
          try {
            const mat = base.material, tx = mat && mat.albedoTexture;
            /* b1111 (الإدارة): **الفلتر الرمادى اتقفل**. الموديل الأبيض أصلاً: تكستشر
               `yellow-taxi-cab-lod` أغلبه #e0e0e0 (٦٢٫٤٪) والمادة `ptaxi_mat` baseColor
               [1,1,1,1] — مفيش أصفر يتلوّن. الفلتر كان بيغمّق البودى ٢١٪ ويحط صبغة
               بنفسجى (قياس من لقطة: البودى #a6a0aa مقابل تاكسى المرور #d2cfd6).
               اتقفل بالكامل — الكود لسه موجود لو احتجناه لموديل أصفر تانى. */
            const CAB_WHITEWASH = false;
            if (CAB_WHITEWASH && tx && tx.readPixels) {
              const size = tx.getSize();
              const W0 = size.width || 1024, H0 = size.height || 1024;
              const S = Math.min(1024, W0);
              Promise.resolve(tx.readPixels()).then((px) => {
                try {
                  if (!px || !px.length) return;
                  const cv = document.createElement('canvas'); cv.width = S; cv.height = S;
                  const cx = cv.getContext('2d'); const id = cx.createImageData(S, S);
                  const step = Math.max(1, Math.floor(W0 / S));
                  for (let y = 0; y < S; y++) {
                    for (let x = 0; x < S; x++) {
                      const si = ((y * step) * W0 + (x * step)) * 4, di = (y * S + x) * 4;
                      const r = px[si] || 0, g = px[si + 1] || 0, b = px[si + 2] || 0, a = px[si + 3] === undefined ? 255 : px[si + 3];
                      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
                      const sat = mx - mn;
                      /* b962: نلوّن **البودي الأصفر بس**. الزجاج والكاوتش والفوانيس
                         والكروم مش مشبعة، فبتفضل زي ما هي — وإلا العربية كلها بتبقى باهتة. */
                      /* b965 (الإدارة): الزجاج كان فاتح أوي — الرمادي المحيّد (زجاج/كروم)
                         بيتغمّق، والأسود (كاوتش) والأبيض (كروم لامع) مش بيتلمسوا. */
                      if (sat < 34) {
                        const lum0 = 0.299 * r + 0.587 * g + 0.114 * b;
                        /* b973 (الإدارة): الرمادي الفاتح (الإكصدام/وش المؤخرة) كان بيبان
                           بلاستيك فاتح. بنغمّقه قبل تلوين البودي — البودي أصفر مشبع فمش
                           بيتأثر، والكروم اللامع (lum > 235) بيفضل لامع. ?lamptone=0 يرجّعه. */
                        if (TRIM_TONE && lum0 >= 140 && lum0 <= 235) {
                          id.data[di] = Math.round(r * 0.55); id.data[di + 1] = Math.round(g * 0.55); id.data[di + 2] = Math.round(b * 0.55);
                          id.data[di + 3] = a; continue;
                        }
                        if (lum0 >= 60 && lum0 <= 205) {
                          id.data[di] = Math.round(r * 0.42); id.data[di + 1] = Math.round(g * 0.42); id.data[di + 2] = Math.round(b * 0.42);
                        } else { id.data[di] = r; id.data[di + 1] = g; id.data[di + 2] = b; }
                        id.data[di + 3] = a; continue;
                      }
                      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                      const v = Math.max(0, Math.min(255, Math.round(lum * 1.16 + 44)));
                      id.data[di] = v; id.data[di + 1] = v; id.data[di + 2] = Math.min(255, v + 3); id.data[di + 3] = a;
                    }
                  }
                  cx.putImageData(id, 0, 0);
                  const dt = new DynamicTexture('cabWhite', { width: S, height: S }, scene, true);
                  dt.getContext().drawImage(cv, 0, 0);
                  dt.update(false);
                  dt.hasAlpha = false;
                  dt.anisotropicFilteringLevel = 4;
                  mat.albedoTexture = dt;
                } catch (e) {}
              }).catch(() => {});
            }
          } catch (e) {}
        }
        /* b949: مادة التاكسي بتتحفظ كـPBR (بماب الـnormal والـroughness) بدل ما تتحول
           Standard على الموبايل — ده اللي كان بيخلي العربية مطفية/كرتونية. */
        try { if (base.material) base.material.metadata = Object.assign({}, base.material.metadata || {}, { keepPBR: !!scene.environmentTexture }); } catch (e) {}
        /* b1214 (فريق المركبات): الموديل جاي بمادة PBR واحدة لكل العربية
           (`ptaxi_mat`: metallic=1 · roughness=1.3 · clearCoat مقفول · مفيش normal map).
           ده سبب التلات عيوب كلها:
           • الزجاج لوح أسود — معدن ١٠٠٪ وخشونة ١.٣ (مقصوصة على ١) = مفيش لمعة،
             فالمربعات الغامقة فى التكستشر بتترندر أسود مسطّح.
           • الدهان تدرّجه بخط حاد — مفيش لمعة تعمل تدرّج، فالتدرّج هو لون الوجه
             الواحد (فلات شيدنج) وحوافه حادة.
           الخشونة بقت ٠٫٤٥ والمعدن ٠٫٥٥ + طبقة clearCoat رقيقة: الزجاج بيعكس السما
           والدهان بياخد لمعة ناعمة. ?cartune=0 يرجّع الأصلى للمقارنة. */
        try {
          const m = base.material;
          const TUNE = (() => { try { return new URLSearchParams(location.search).get('cartune') !== '0'; } catch (e) { return true; } })();
          if (m && TUNE) {
            const isPBR = /PBR/.test(m.getClassName ? m.getClassName() : '');
            if (isPBR) {
              m.metallic = 0.55;
              m.roughness = 0.45;
              m.environmentIntensity = 1.4;
              if (m.clearCoat) { m.clearCoat.isEnabled = true; m.clearCoat.intensity = 0.85; m.clearCoat.roughness = 0.06; }
            } else {
              m.specularColor = new Color3(0.5, 0.52, 0.56);
              m.specularPower = 128;
            }
            m.metadata = Object.assign({}, m.metadata || {}, { carTuned: true });
          }
        } catch (e) {}
        try { this.taxi.body.setEnabled(false); } catch (e) {}
        try { this.taxi.setWheelVisibility(false); } catch (e) {}
        /* b979 (مينا): تفاصيل الوش (headlamp/indicator/reverse-lamp/sign-face/sign-side-face/
           sign-box) ميشات مستقلة عن `body` و`wheels` — فمقفلة `freezeWorldMatrix` وفضلت
           **واقفة في نقطة السبوّن** (z 59.8–64.2) بدل ما تتحرك مع العربية. العربية كانت
           بتتحرك بوش فاضي. بنقفل **كل** ميشات الموديل المرسوم لما الـGLB يجهز — الـGLB
           فيه فوانيسه ولافتته. */
        try { for (const m of (this.meshes || [])) { try { if (m && m.setEnabled) m.setEnabled(false); } catch (e) {} } } catch (e) {}
        /* b919: الموديل الواقعي جواه شنطة تاكسي ولوحة نمرة — بنخفي الإضافات المرسومة
           (كانت بتطلع شنطة تانية طايرة فوق العربية). */
        try { for (const m of (this.rearDetails || [])) m.setEnabled(false); } catch (e) {}
        /* b965 (الإدارة): لافتة الموديل البيضاء المايلة اتشالت من الميش نفسه (231 مثلث)،
           فبقى السقف نضيف — بنرجّع لافتتنا الصفراء ومركّبها على سطح السقف بمقاس الموديل. */
        try {
          const rd = this.rearDetails || [];
          if (rd[0] && rd[1]) {
            const topY = (mx.y - mn.y) * K;
            const midZ = (mx.z + mn.z) / 2 * K;
            rd[0].setEnabled(true); rd[0].position.set(0, topY + 0.075 - DROP, midZ);
            rd[1].setEnabled(true); rd[1].position.set(0, topY + 0.005 - DROP, midZ);
          }
        } catch (e) {}
        /* b973 (الإدارة): فوانيس خلفية emissive فوق المرسومة — ميش واحد مدمج (draw call +١).
           فوق الفوانيس المرسومة بالظبط على وش المؤخرة. */
        try {
          const lm = new StandardMaterial('taxiLampGlowMat', scene);
          lm.diffuseColor = new Color3(0.42, 0.04, 0.04);
          lm.emissiveColor = new Color3(0.42, 0.05, 0.04);
          lm.specularColor = new Color3(0, 0, 0);
          const zL = mn.z * K + 0.014;
          const a1 = MeshBuilder.CreateBox('taxiLampL', { width: 0.34, height: 0.115, depth: 0.022 }, scene);
          const a2 = MeshBuilder.CreateBox('taxiLampR', { width: 0.34, height: 0.115, depth: 0.022 }, scene);
          a1.position.set(-0.50, 0.855 - DROP, zL); a2.position.set(0.50, 0.855 - DROP, zL);
          const merged = Mesh.MergeMeshes([a1, a2], true, true, undefined, false, false);
          if (merged) { merged.name = 'taxiLamps'; merged.parent = root; merged.material = lm; merged.isPickable = false; }
        } catch (e) {}
        /* b983 (الإدارة): الفوانيس كانت **صناديق مسطحة** بارزة ٤–٥ سم فوق بودي منحني —
           من ٣/٤ بتبان ألواح ملزوقة وطالعة بره الكورنر. والوش مش مستوى: قياس رؤوس ميش
           الـGLB عند ارتفاع الفانوس: z=٦٤٫١٤٧ في النص، ٦٤٫١٣ عند ±٠٫٢٥، ٦٤٫٠٨ عند ±٠٫٤٥،
           ٦٣٫٧٣ عند ±٠٫٧٥ — انحناء ٤ سم على نص العرض.
           الحل: بنقرا **سطح الوش من رؤوس الميش نفسها** (جدول z لكل x في شريط ارتفاع الفانوس)،
           والفانوس بقى شريحة رقيقة **بتتبع السطح** على ٥ مللي فوقه — مفيش صندوق ولا حرف
           بارز، ومفيش UV اتلمس ومفيش قص للميش. الأسماء زي ما هي (taxiHeadlamps /
           taxiIndicators) عشان الـfreeze pass وأدوات الفحص. */
        try {
          const sxk = K, szk = K, yOff = -mn.y * sy - DROP;
          const NB = 60, BX0 = -0.95, BW = 1.9 / NB;
          const tab = new Float32Array(NB).fill(-1e9);
          const P = base.getVerticesData('position');
          if (P) {
            for (let i = 0; i < P.length; i += 3) {
              const X = P[i] * sxk, Y = P[i + 1] * sy + yOff, Z = P[i + 2] * szk;
              if (Y < 0.34 || Y > 0.66 || Z < 1.45) continue;
              const bi = Math.floor((X - BX0) / BW);
              if (bi < 0 || bi >= NB) continue;
              if (Z > tab[bi]) tab[bi] = Z;
            }
          }
          const noseZ = (x) => {
            const i = Math.max(0, Math.min(NB - 1, Math.round((x - BX0) / BW)));
            if (tab[i] > -1e8) return tab[i];
            for (let d = 1; d < NB; d++) {
              if (i - d >= 0 && tab[i - d] > -1e8) return tab[i - d];
              if (i + d < NB && tab[i + d] > -1e8) return tab[i + d];
            }
            return mx.z * szk;
          };
          const strip = (nm, xa, xb, ya, yb, mat) => {
            const N = 7, pos = [], idx = [], nor = [], uv = [];
            for (let i = 0; i <= N; i++) {
              const x = xa + (xb - xa) * i / N, z = noseZ(x) + 0.005;
              pos.push(x, ya, z, x, yb, z);
              nor.push(0, 0, 1, 0, 0, 1);
              uv.push(i / N, 0, i / N, 1);
            }
            for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
            const m2 = new Mesh(nm, scene);
            const vd = new VertexData();
            vd.positions = pos; vd.indices = idx; vd.normals = nor; vd.uvs = uv;
            vd.applyToMesh(m2);
            m2.material = mat; m2.isPickable = false; return m2;
          };
          const hlMat = new StandardMaterial('taxiHeadlampMat', scene);
          hlMat.diffuseColor = new Color3(0.95, 0.92, 0.80);
          hlMat.emissiveColor = new Color3(1.0, 0.94, 0.76);
          hlMat.specularColor = new Color3(0.2, 0.2, 0.2);
          hlMat.backFaceCulling = false;
          const indMat = new StandardMaterial('taxiIndicatorMat', scene);
          indMat.diffuseColor = new Color3(0.75, 0.42, 0.05);
          indMat.emissiveColor = new Color3(0.55, 0.28, 0.03);
          indMat.specularColor = new Color3(0, 0, 0);
          indMat.backFaceCulling = false;
          /* b995 (الإدارة): الإشارة الشمال كانت بتطلع **زجزاج بفتحة V** — الشريحة المولّدة من
             رؤوس الميش بتلف على نفسها عند الكورنر المنحني. رجعت **صندوق صغير مدوّر** على
             الناحيتين، مزوّى بزاوية السطح المحلي (من نفس جدول z) عشان يفضل على البودي
             وميطش بره الكورنر. صندوق صغير نضيف أحسن من شكل مكسور. */
          const mkInd = (nm, x) => {
            const dz = noseZ(x + 0.05) - noseZ(x - 0.05);
            const b2 = MeshBuilder.CreateBox(nm, { width: 0.085, height: 0.052, depth: 0.018 }, scene);
            b2.position.set(x, 0.445, noseZ(x) + 0.002);
            b2.rotation.y = -Math.atan2(dz, 0.1);
            b2.material = indMat; b2.isPickable = false; return b2;
          };
          /* b995: الفوانيس ضُيّقت شوية (٠٫٠٨٤ ارتفاع بدل ٠٫١١، و±٠٫٣١ بدل ±٠٫٣٤) عشان
             الحواف المستقيمة تفضل جوه الشريط مش على الوش الأبيض. */
          const hlMerged = Mesh.MergeMeshes([strip('taxiHlL', -0.31, -0.13, 0.512, 0.596, hlMat), strip('taxiHlR', 0.13, 0.31, 0.512, 0.596, hlMat)], true, true, undefined, false, false);
          const indMerged = Mesh.MergeMeshes([mkInd('taxiIndL', -0.40), mkInd('taxiIndR', 0.40)], true, true, undefined, false, false);
          if (hlMerged) { hlMerged.name = 'taxiHeadlamps'; hlMerged.parent = root; hlMerged.material = hlMat; hlMerged.isPickable = false; }
          if (indMerged) { indMerged.name = 'taxiIndicators'; indMerged.parent = root; indMerged.material = indMat; indMerged.isPickable = false; }
        } catch (e) {}
        /* b978 (الإدارة): شريط غامق رفيع على الإكصدام الخلفي. القياس أثبت إن «الرمادي»
           اللي المالك شافه **مش رمادي في التكستشر** — ده البودي الأبيض وبيبان رمادي من
           الإضاءة (سحبنا ٥١٠ رأس من مثلثات الإكصدام وقرينا الـUV: أصفر وأسود بس، مفيش
           رمادي فاتح). فالحل ميش مش تكستشر: شريط ١٫٣٠ × ٠٫١٥ على وش المؤخرة عند y=٠٫٣٤
           (الوش هناك على z = −٢٫١٣) — draw call +١، والـUV ما اتلمسش. */
        try {
          const bm2 = new StandardMaterial('taxiBumperTrimMat', scene);
          bm2.diffuseColor = new Color3(0.075, 0.078, 0.085);
          bm2.specularColor = new Color3(0.05, 0.05, 0.05);
          const zFace = mn.z * K;
          const trim = MeshBuilder.CreateBox('taxiBumperTrim', { width: 1.30, height: 0.15, depth: 0.03 }, scene);
          trim.parent = root;
          trim.position.set(0, 0.34, zFace - 0.018);
          trim.material = bm2;
          trim.isPickable = false;
        } catch (e) {}
        /* b965: الدهان كان بيبان بلاستيك مصبوب — roughness أعلى شوية وانعكاس بيئة أهدى. */
        try {
          const pm = base.material;
          if (pm) {
            pm.roughness = Math.min(1.6, (+pm.roughness || 1) * 1.3);
            if (pm.environmentIntensity === undefined || pm.environmentIntensity === 1) pm.environmentIntensity = 0.82;
          }
        } catch (e) {}
        return true;
      };
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (await once()) { this.modelError = null; return true; }
          this.modelError = 'glb invalid (no usable mesh)';
        } catch (e) {
          this.modelError = (e && e.message) || 'glb load failed';
          try { console.warn('taxi glb', this.modelError); } catch (x) {}
        }
        if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
      }
      return false;
    })();

    /* b735 (المالك): تفاصيل خلفية — لافتة تاكسي على السقف، لوحة نمرة، ستريب على
       الصندوق، ونور خلفي بيلمع عند الفرملة. إضافة مش تعديل: الشكل من برّه زي ما هو. */
    try {
      /* b918 (الإدارة): الشنطة كانت على ارتفاع ثابت (١٫٤٦ + ٠٫٠٢) وموقعها على حرف
         السقف الخلفي — فكانت باينة «مركّبة» على العربية مش جزء منها. الارتفاع والمكان
         بقوا مقاسين من الموديل نفسه اللي اتركّب فعلًا. */
      let D = { length: 4.3, width: 1.7, height: 1.46 };
      let roofY = D.height + 0.02, roofZ = 0.12;
      try {
        const bb = this.taxi.body.getBoundingInfo().boundingBox;
        const mx = bb.maximum, mn = bb.minimum;
        const h = mx.y - mn.y, len = mx.z - mn.z;
        if (h > 0.5 && h < 3) { roofY = mx.y + 0.02; D = { length: len, width: mx.x - mn.x, height: h }; }
        /* نص السقف مش حرفه: نأخد منتصف الطول ونزحزح بسيط لقدام */
        roofZ = (mx.z + mn.z) / 2;
      } catch (e) {}
      const signMat = new StandardMaterial('taxiSignMat', scene);
      signMat.diffuseColor = new Color3(1.0, 0.82, 0.12);
      signMat.emissiveColor = new Color3(0.85, 0.62, 0.05);
      const sign = MeshBuilder.CreateBox('taxiSign', { width: 0.62, height: 0.15, depth: 0.30 }, scene);
      sign.parent = root; sign.position.set(0, roofY + 0.08, roofZ); sign.material = signMat; sign.isPickable = false;
      const signBase = MeshBuilder.CreateBox('taxiSignBase', { width: 0.66, height: 0.03, depth: 0.34 }, scene);
      signBase.parent = root; signBase.position.set(0, roofY, roofZ); signBase.material = dark; signBase.isPickable = false;
      /* لوحة نمرة مصرية على المؤخرة */
      const plateTex = new DynamicTexture('taxiPlateTex', { width: 256, height: 96 }, scene, false);
      const pc = plateTex.getContext();
      pc.fillStyle = '#f4f4ee'; pc.fillRect(0, 0, 256, 96);
      pc.strokeStyle = '#1b1f24'; pc.lineWidth = 6; pc.strokeRect(4, 4, 248, 88);
      pc.fillStyle = '#1b1f24'; pc.font = 'bold 52px sans-serif'; pc.textAlign = 'center'; pc.textBaseline = 'middle';
      pc.fillText('7345', 150, 50);
      pc.font = 'bold 22px sans-serif'; pc.fillText('CAIRO', 52, 50);
      plateTex.update();
      const plateMat = new StandardMaterial('taxiPlateMat', scene);
      plateMat.diffuseTexture = plateTex; plateMat.specularColor = new Color3(0.1, 0.1, 0.1);
      const plate = MeshBuilder.CreatePlane('taxiPlate', { width: 0.52, height: 0.19 }, scene);
      plate.parent = root; plate.position.set(0, 0.82, -D.length / 2 - 0.03); plate.rotation.y = Math.PI; plate.material = plateMat; plate.isPickable = false;
      /* ستريب على الصندوق — يكسر السطح الأبيض */
      const stripeMat = new StandardMaterial('taxiStripeMat', scene);
      stripeMat.diffuseColor = new Color3(0.26, 0.28, 0.30);   // b739: كان غامق أوي — بقى خط تكسير مش بلوك أسود
      const stripe = MeshBuilder.CreateBox('taxiStripe', { width: 1.30, height: 0.018, depth: 0.015 }, scene);
      stripe.parent = root; stripe.position.set(0, 0.92, -D.length / 2 + 0.02); stripe.material = stripeMat; stripe.isPickable = false;
      /* نور خلفي إضافي بيلمع عند الفرملة */
      this.brakeGlowMat = new StandardMaterial('taxiBrakeGlow', scene);
      this.brakeGlowMat.diffuseColor = new Color3(0.75, 0.06, 0.05);
      this.brakeGlowMat.emissiveColor = new Color3(0.35, 0.02, 0.02);
      this.brakeGlows = [];
      for (const sx of [-0.58, 0.58]) {
        const g = MeshBuilder.CreateBox('taxiBrakeGlow', { width: 0.30, height: 0.13, depth: 0.03 }, scene);
        g.parent = root; g.position.set(sx, 0.74, -D.length / 2 - 0.005); g.material = this.brakeGlowMat; g.isPickable = false;
        this.brakeGlows.push(g);
      }
      this.rearDetails = [sign, signBase, plate, stripe];
    } catch (e) {}
    this.headMat = headMat; this.tailMat = tailMat; this.paintMat = paint;
    this.wheels = this.taxi.wheels.map((node) => ({ node }));

    // ---------- الفيزياء ----------
    const yawQ = Quaternion.RotationAxis(new Vector3(0, 1, 0), start.yaw || 0);
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(start.x, 1.1, start.z)
      .setRotation({ x: yawQ.x, y: yawQ.y, z: yawQ.z, w: yawQ.w })
      .setLinearDamping(0.12).setAngularDamping(0.55)
      .setCcdEnabled(true).setCanSleep(false);
    this.body = world.createRigidBody(bodyDesc);
    // مركز الثقل أوطى: كان 0.16 فوق مركز الجسم فالعربية كانت بتميل وتتقلب في اللف
    const colDesc = RAPIER.ColliderDesc.cuboid(0.86, 0.42, 2.08)
      /* b669 (المينا): العربية كانت بتلزق ميتة على حيطة (انزلاق ٠ م في ٥ ث عند ٥٥ كم/س).
         الاحتكاك الجانبي للشاسيه نزل 0.55 → 0.12 وقاعدة الدمج Min، فالحيطة بتخليها تتزحلق
         بدل ما تلزق. احتكاك العجل (الجر) بيتحسب في vehicle controller مش من الرقم ده. */
      .setMass(1250).setFriction(0.12).setRestitution(0.0)
      .setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min)
      /* b1230 (تشخيص): قاع صندوق الشاسيه كان عند −0.68 والعجل بيلمس عند −0.50 ⇒
         البطن بتحك فى الأسفلت أول ما التعليق ينضغط تحت الغاز، والعجل بيطلع من الأرض
         والعربية بتلف لوحدها. رفعناه لـ−0.06 (قاع −0.48، فوق العجل بـ٢ سم). */
      .setTranslation(0, -0.06, 0);
    this.collider = world.createCollider(colDesc, this.body);

    this.vc = world.createVehicleController(this.body);
    const pts = [[-WHEEL_X, WHEEL_Z], [WHEEL_X, WHEEL_Z], [-WHEEL_X, -WHEEL_Z], [WHEEL_X, -WHEEL_Z]];
    /* b1216 (تشخيص): ?axle=+1 بيقلب محور العجل من (−١,٠,٠) لـ(+١,٠,٠) — اختبار إشارة
       المحور. قياس اللايف: `currentVehicleSpeed` بتاعة Rapier بتقلب إشارتها كل ٥–٨ تيكات
       والعربية ماشية ١٢٫٥ م/ث فى اتجاه واحد، فلفة العجل بتتجمع بإشارات متعاكسة وتقف. */
    const AXLE_SIGN = (() => { try { return new URLSearchParams(location.search).get('axle') === '+1' ? 1 : -1; } catch (e) { return -1; } })();
    for (const [x, z] of pts) {
      this.vc.addWheel(new RAPIER.Vector3(x, -0.16, z), new RAPIER.Vector3(0, -1, 0), new RAPIER.Vector3(AXLE_SIGN, 0, 0), 0.34, WHEEL_R);
    }
    // ضبط التعليق (قابل للتجربة من الـURL: ?susp=front,rear,travel,comp,relax)
    const _sp = __CT4_QA_BUILD__ && new URLSearchParams(location.search).get('qa')==='1' && new URLSearchParams(location.search).get('susp');
    const _c = _sp ? _sp.split(',').map(Number) : [];
    const _n = (i, d) => (isFinite(_c[i]) ? _c[i] : d);
    const SUS = { f: _n(0, 120), r: _n(1, 90), trav: _n(2, 0.25), comp: _n(3, 2.8), relax: _n(4, 3.2), maxF: _n(5, 7000) };
    for (let i = 0; i < 4; i++) {
      // تعليق متوازن: maxF كان 26000 لكل عجلة = 26 كيلو نيوتن على المحور الخلفي
      // لوحده، وده اللي كان بيرفع مقدمة العربية ~34° في التسارع وبيخلي العجل الأمامي
      // يفقد التماسك. 7000 بيخلي العربية تفضل مستوية (الميل 2-3°) وبتجيب سرعة أعلى.
      this.vc.setWheelSuspensionStiffness(i, i < 2 ? SUS.f : SUS.r);
      this.vc.setWheelSuspensionCompression(i, SUS.comp);
      this.vc.setWheelSuspensionRelaxation(i, SUS.relax);
      this.vc.setWheelMaxSuspensionTravel(i, SUS.trav);
      this.vc.setWheelMaxSuspensionForce(i, SUS.maxF);
      /* b1216: ?fslip= للتجربة — هل السقف ٤٦ سببه انزلاق الإطار ولا لأ. */
      const _fs = (() => { try { const v = new URLSearchParams(location.search).get('fslip'); return v === null ? null : Math.max(0.4, Math.min(8, +v)); } catch (e) { return null; } })();
      this.vc.setWheelFrictionSlip(i, _fs == null ? 2.4 : _fs);
      this.vc.setWheelSideFrictionStiffness(i, 1.5);
    }
    this.reverseSuspensionSpec=SUS;
    this.reverseSuspensionBlend=-1;
    // سقف واقعي للتاكسي جوه المدينة: 100 كم/س (قرار إدارة). التربو بيوصل 110 بالكتير.
    this.wheelR = WHEEL_R;
    this.baseMaxSpeed = 100 / 3.6;
    this.maxSpeed = this.baseMaxSpeed;
    this.tuning = { power: 1, grip: 1, speed: 1 };
    this.tmpV = new Vector3();
    this.prevSpeed = 0; this.dive = 0;
    /* b740 (المالك): ارتداد بسيط عند الخبطة + رجّة كاميرا خفيفة */
    this.impactShake = 0; this.lastImpact = null;
    this.handTime = 0; this.driftActive = false; this.driftAngle = 0; this.driftSigned = 0; this.driftSpeed = 0; this.driftLockout = 0;
  }

  // قياس بس — من غير أي تعديل على الفيزيا. بيسجّل الـyaw بعد خطوة الفيزيا
  // عشان نقدر نقارن اللي بنكتبه في update() باللي الكونترولر بيعمله جوه world.step().
  // (القصّ على السقف مش هنا: ده شغل مرحلة إحساس اللعب، ومحتاج قياس حاسم الأول.)
  postStep(dt, inp, before) {
    this.yawRawAfterStep = this.body.angvel().y;
    this.yawAfterStep = this.yawRawAfterStep;
    const v = this.body.linvel(), q = this.body.rotation();
    const fx = 2 * (q.x * q.z + q.w * q.y), fz = 1 - 2 * (q.x * q.x + q.y * q.y);
    const norm = Math.hypot(fx, fz) || 1;
    const forward = (v.x * fx + v.z * fz) / norm;
    const side = (v.x * fz - v.z * fx) / norm;
    this.driftSigned = Math.atan2(side, Math.abs(forward));
    this.driftAngle = Math.abs(this.driftSigned);
    this.driftLockout = Math.max(0, this.driftLockout - dt);
    if (Math.hypot(v.x - before.x, v.z - before.z) >= 1.6) this.driftLockout = 0.30;
    let grounded = 0;
    for (let i = 0; i < 4; i++) if (this.vc.wheelIsInContact(i)) grounded++;
    const was = this.driftActive;
    this.driftSpeed = Math.hypot(v.x, v.z);
    this.driftActive = grounded >= 2 && this.driftLockout === 0 && forward > 3 && this.driftSpeed >= (was ? 5.2 : 6.2) &&
      this.driftAngle < 1.20 && this.driftAngle >= (was ? 0.09 : 0.15) &&
      (inp.handbrake || (was && this.driftAngle >= 0.14));

  }

  /* b1160 (الإدارة): تصحيح اختراق — العربية كانت بتفضل جوّه البلوك ٨٨سم والغاز مش
     بيعمل حاجة: المحرك بيثبّت الاختراق العميق بدل ما يطلّعه. هنا بنحسب أعمق نقطة
     تلامس مع كولايدر ثابت (مش sensor)، ولو أعمق من ٣سم بندفع بسرعة محدودة ٠٫٢٥ م/ث
     فى اتجاه الخروج — مش نقل فورى، فمفيش نطّ. */
  depenetrate(dt) {
    try {
      const w = this.world;
      if (!this.collider || !w || !w.contactPair) return;
      const here = this.body.translation();
      let best = null;
      w.contactPairsWith(this.collider, (other) => {
        try {
          if (!other || other.handle === this.collider.handle) return;
          if (other.isSensor && other.isSensor()) return;
          let ot = null;
          try { ot = other.translation(); } catch (e) { return; }
          if (!ot || Math.abs(ot.y) > 6) return;
          w.contactPair(this.collider, other, (m) => {
            const n = m.normal();
            const cnt = m.numContacts();
            for (let i = 0; i < cnt; i++) {
              let d = 0;
              try { d = m.contactDist(i); } catch (e) { try { d = m.solverContactDist(i); } catch (e2) { d = 0; } }
              if (d < -0.03) {
                const depth = -d;
                if (!best || depth > best.depth) best = { depth, nx: n.x, nz: n.z, ox: ot.x, oz: ot.z };
              }
            }
          });
        } catch (e) {}
      });
      if (!best) return;
      /* اتجاه الخروج: من الكولايدر التانى ناحية العربية (مستقل عن إشارة النورمال) */
      let ex = here.x - best.ox, ez = here.z - best.oz;
      const el = Math.hypot(ex, ez);
      if (el < 0.05) { ex = best.nx; ez = best.nz; }
      const en = Math.hypot(ex, ez) || 1;
      const v = this.body.linvel();
      const push = 0.25;
      this.body.setLinvel({ x: v.x + (ex / en) * push * Math.min(1, dt * 60), y: v.y, z: v.z + (ez / en) * push * Math.min(1, dt * 60) }, true);
      this.depCount = (this.depCount || 0) + 1;
      this.depLast = { depth: +best.depth.toFixed(3), x: +here.x.toFixed(1), z: +here.z.toFixed(1) };
      try {
        window.__ct4Dep = () => ({ count: this.depCount || 0, last: this.depLast || null });
      } catch (e) {}
    } catch (e) {}
  }

  update(dt, inp) {
    this.depenetrate(dt);
    this.braking = !!(inp && (inp.brake > 0 || inp.handbrake));
    const vc = this.vc;
    // السرعة من سرعة الجسم نفسها مسقطة على وش العربية (موجب = لقدام)
    const lv = this.body.linvel();
    const rq = this.body.rotation();
    const fx0 = 2 * (rq.x * rq.z + rq.w * rq.y);
    const fz0 = 1 - 2 * (rq.x * rq.x + rq.y * rq.y);
    const speed = lv.x * fx0 + lv.z * fz0;
    this.speed = speed;
    {
      const acc = (speed - (this.prevSpeed || 0)) / Math.max(1e-3, dt);
      this.prevSpeed = speed;
      const want = Math.max(0, Math.min(0.105, -acc * 0.0125));
      this.dive += (want - (this.dive || 0)) * Math.min(1, dt * 12);
    }
    // التربو بيرفع السقف نفسه شوية (مش بس القوة) — وإلا كان بيوصل لنفس السرعة بس أسرع
    /* b709 (خطة كلود #٩): slipstream — سقف سرعة أعلى ٤٪ وانت ورا خصم. */
    const maxS = Math.min(ABSOLUTE_MAX_SPEED, this.maxSpeed * Math.max(this.boostCeil || 1, this.slipCeil || 1));
    const forward = Math.max(0, Math.min(1, speed / maxS));
    // محرك: قوة بتقل مع السرعة وبتوصل صفر عند السقف — قبل كده كانت بتنزل 60% بس
    // فالعربية كانت تفضل تسرّع لحد 409 كم/س.
    // الاحتكاك بيقاوم لحد السقف نفسه، فالقوة لازم تفضل موجودة لغاية 150 بالظبط.
    // (١) كانت بتختفي في آخر 10% فالعربية كانت بتقف عند 138. (٢) وفي آخر 2% وقفت عند 147.
    // دلوقتي القوة بتفضل شغالة والحاكم هو اللي بيثبّتها على 150.
    const fade = speed >= maxS ? 0 : Math.max(0, 1 - forward * 0.60);
    const baseF = 8200 * fade * this.tuning.power;
    // التربو بيزود القوة على طول المنحنى — مش بس عند السرعات العالية
    let engine = baseF * (this.boost || 1);
    // فرك الدركسيون: على الآخر العربية لازم تخسر سرعة مش تكسبها.
    // بنقلل قوة الموتور وبنضيف مقاومة دوران بتزيد مع زاوية الدركسيون والسرعة.
    // السحب على زاوية الدركسيون اللي السواق بيدخلها (مش على steerAngle اللي بيقل مع السرعة)
    const movingHand = inp.handbrake && speed >= 3 && (Math.abs(inp.steer) > 0.15 || this.driftActive);
    this.handTime = movingHand ? this.handTime + dt : 0;
    const lockIn = Math.min(1, Math.abs(inp.steer || 0));
    const lockFrac = lockIn;
    if (lockIn > 0.3 && Math.abs(speed) > 4 && !movingHand && !this.driftActive) {
      // السحب بيتدرج مع مربع الزاوية: نص الدركسيون تقريبًا من غير خسارة،
      // وعلى الآخر خسارة محسوسة بس مش قفل السرعة على رقم ثابت.
      const k = (lockFrac - 0.3) / 0.7;
      // سرعة هدف للسحب: على الآخر ~45 كم/س، ونص الدركسيون ~73.
      // فوقها بنسحب بزيادة كل ما تعدّيها، وتحتها الموتور بيبقى مكتوم فمش بيسرّع بسرعة.
      const targetV = (110 - 65 * k) / 3.6;
      const over = Math.abs(speed) - targetV;
      if (over > 0) {
        const scrub = Math.min(6.0, over * 1.5) * (speed<0?-1:1);
        const imp = scrub * 1250 * dt;
        this.body.applyImpulse({ x: -fx0 * imp, y: 0, z: -fz0 * imp }, true);
      } else {
        engine *= 0.35;
      }
    }
    this.lastEngine = engine;
    let throttle = inp.handbrake && !movingHand ? 0 : inp.throttle, brake = inp.brake;
    if (!(brake > 0)) this.revHold = 0;   // عدّاد الرجوع بيبدأ من أول ما تدوس فرامل
    const reverseBraking=throttle>0&&speed<-.5;
    const reverseAssist=speed<-1&&!(inp.handbrake);
    if(reverseBraking){
      this.revHold=0;
      for(let i=0;i<4;i++){
        vc.setWheelEngineForce(i,0);
        vc.setWheelBrake(i,(i<2?95:72)*throttle);
      }
    } else if (throttle > 0) {
      vc.setWheelEngineForce(2, engine); vc.setWheelEngineForce(3, engine);
      vc.setWheelEngineForce(0, 0); vc.setWheelEngineForce(1, 0);
      vc.setWheelBrake(0, 0); vc.setWheelBrake(1, 0); vc.setWheelBrake(2, 0); vc.setWheelBrake(3, 0);
    } else if (brake > 0) {
      const back = -speed;                    // م/ث، موجب لما بترجع
      if (speed > 0.5) {
        // (١) لسه بتتحرك لقدام: فرملة خفيفة في الأول وبتزيد — مفيش أي دفع عكسي
        // قبل ما السرعة تبقى صفر. الدفع العكسي وهو ماشي هو اللي كان بيقلبها.
        // f بتزيد مع السرعة: عند ١٢٥ كم/س (34.7 م/ث) الفرملة بتبقى أقوى ٢٥٪ مش نفس قوة ٤٠ كم/س
        const f = Math.min(1.25, speed / 7);
        // فرامل كانت 2.6 g (8.3 م من 75) — جرجرناها لحوالي 1 g
        // فرامل أقوى بشكل واضح (المالك: من ٦٥ لصفر في أقل من ١.٥ ث) — كانت ~١g
        // عزم الفرامل مضبوط مع BRAKE_GRIP عشان الوقفة من 100 تبقى ~1.9 ث (كانت 2.6)
        vc.setWheelBrake(0, 39 + 46 * f); vc.setWheelBrake(1, 39 + 46 * f);
        vc.setWheelBrake(2, 114 + 167 * f); vc.setWheelBrake(3, 114 + 167 * f);
        vc.setWheelEngineForce(2, 0); vc.setWheelEngineForce(3, 0);
        this.revHold = 0;
      } else if (back < 0.35 && (this.revHold || 0) < 0.22) {
        // (٢) واقفة: أول 0.4 ث فرامل خفيفة على العجل الأربعة بس — زي ما المالك طلب
        // («فرامل خفيف ثم الرجوع»). مفيش أي عزم عكسي في الفترة دي.
        for (let i = 0; i < 4; i++) { vc.setWheelEngineForce(i, 0); vc.setWheelBrake(i, 260); }
        this.revHold = (this.revHold || 0) + dt;
      } else {
        // Reverse thrust is applied at the center of mass and ramps in after the stop hold.
        for (let i = 0; i < 4; i++) { vc.setWheelBrake(i, 0); vc.setWheelEngineForce(i, 0); }
        this.revHold = (this.revHold || 0) + dt;
        // b325: الوقفة الخفيفة قبل الرجوع اتقصّرت 0.4→0.22 والرامب 0.45→0.28 — العربية كانت
        // بتاخد 0.85 ث قبل ما تبدأ تخرج من زنقة، واللاعب مش مستني (مينا: الريفرس القصير مش بيفكّها)
        const t = (this.revHold || 0) - 0.22;
        const ramp = Math.max(0,Math.min(1,t/0.28));
        // رجوع أسرع: كان 4.7 ومعدل تسارع بطيء — بقى 8.0
        /* b891: الحد `+0.3*back` كان بيسرّع أكتر كل ما السرعة تزيد (مفيش سقف حقيقي).
           بقى التسارع يقف عند السقف: (REVERSE_CAP - back) بس. */
        const accel = Math.min(8.0*ramp, Math.max(0, REVERSE_CAP-back)*11)*Math.min(1.10,this.tuning.power);
        const horizontal=Math.hypot(fx0,fz0);
        const imp=accel*this.body.mass()*dt/Math.max(.8,horizontal);
        if(imp>0&&!inp.handbrake) this.body.applyImpulse({x:-fx0*imp,y:0,z:-fz0*imp},true);
      }
    } else {
      // فرامل انتظار: بتمسك العربية واقفة مكانها بدل ما تزحف لوحدها
      // فرامل انتظار أقوى: 130 كانت بتسيب العربية تزحف ورا لوحدها على ميل بسيط
      const hold = Math.abs(speed) < 2.5 ? 700 : 8;
      for (let i = 0; i < 4; i++) { vc.setWheelEngineForce(i, 0); vc.setWheelBrake(i, hold); }
    }
    /* b1101 (الإدارة/مينا): **الزنقة الدائمة**. مينا اتزنق عند {x:102,z:-32}: ٣ ثواني ريفرس
       و٤ ثواني بنزين والعربية ما اتحركتش متر في الاتجاهين — عمود نور قدامها وعربية مرور ورا.
       المحرك والريفرس نفسهم سليمين (اتقاسوا لايف: ريفرس من نفس النقطة بيرجّع ١٢ متر)،
       بس مفيش قوة بتفكّ الحشر لما الجسمين قافلين على العربية.
       الحل: **زقّة فكّ حشر جانبية** — لو اللاعب داس بنزين أو فرامل ١٫٢ ثانية والعربية
       ما اتحركتش ١٢ سم، بنزقّها **جنب** (مش لقدام) مع رفعة خفيفة عشان تفلت من حرف العمود
       أو من جنب العربية اللي ورا. جانبية عن قصد: الزقّة لقدام كانت هتعدّي اللاعب من
       عربية واقفة قدامه في إشارة. مفيش أي تغيير في أرقام المحرك/الفرامل/الريفرس. */
    try {
      const jp = this.body.translation();
      const pressing = throttle > 0 || brake > 0;
      const je = this._jam;
      if (!pressing) {
        this._jam = { x: jp.x, z: jp.z, t: 0, tries: 0 };
      } else if (!je || Math.hypot(jp.x - je.x, jp.z - je.z) > 0.12) {
        this._jam = { x: jp.x, z: jp.z, t: 0, tries: 0 };
      } else {
        je.t += dt;
        /* b1104 (الإدارة): ٢٢ سم في إطار واحد = قفزة باينة من كاميرا اللعب.
           بقت **٨ سم × ٣ إطارات** (٢٤ سم إجمالي، ٥٠ مللي ثانية) — نفس النتيجة
           من غير ما العربية «تتنقل». */
        if (je.ramp > 0) {
          const r = je.ramp, rx2 = fz0 * je.side, rz2 = -fx0 * je.side;
          /* b1127 (الإدارة): الرجّة الرأسية ٥ سم × ٣ إطارات + y=0.35 كانت هى الاهتزاز
             ٤٤ سم والعربية ساكنة على الحيطة. الفكّ بقى أفقى بحت. */
          this.body.setTranslation({ x: jp.x + rx2 * 0.08, y: jp.y, z: jp.z + rz2 * 0.08 }, true);
          je.ramp = r - 1;
          if (je.ramp === 0) { je.t = 0; je.x = jp.x; je.z = jp.z; }
        } else if (je.t >= 1.2 && (je.tries || 0) < 4) {
          je.tries = (je.tries || 0) + 1;
          const sideDir = (je.tries % 2) ? 1 : -1;
          const rx = fz0 * sideDir, rz = -fx0 * sideDir;   // اتجاه جنب العربية
          /* العزم الجانبي اتقاس إنه بلا فايدة (٣ م/ث = ١٢ سم) لأن فرد الكاوتش
             بياكل السرعة الجانبية. الإزاحة الموضعية هي اللي بتنفع — بس متدرجة. */
          je.side = sideDir; je.ramp = 3;
          this.body.setTranslation({ x: jp.x + rx * 0.08, y: jp.y, z: jp.z + rz * 0.08 }, true);
          this.body.setLinvel({ x: lv.x + rx * 0.7, y: lv.y, z: lv.z + rz * 0.7 }, true);
          je.t = 0; je.x = jp.x; je.z = jp.z;
          try {
            if (typeof window !== 'undefined') {
              window.__ct4Jam = window.__ct4Jam || [];
              window.__ct4Jam.push({ t: +(performance.now() / 1000).toFixed(1), x: +jp.x.toFixed(1), z: +jp.z.toFixed(1), side: sideDir, tries: je.tries, pressing: brake > 0 ? 'rev' : 'fwd' });
              if (window.__ct4Jam.length > 20) window.__ct4Jam.shift();
            }
          } catch (e2) {}
        }
      }
    } catch (e1) {}
    const braking = reverseBraking || (inp.brake > 0 && Math.abs(this.speed) > 0.5 && !reverseAssist);
    const BRAKE_GRIP = 1.28;
    const slipF = (braking ? 1.45 * BRAKE_GRIP : 4.1) * this.tuning.grip;
    const slipR = (braking ? 1.05 * BRAKE_GRIP : 3.1) * this.tuning.grip;
    vc.setWheelFrictionSlip(0, slipF); vc.setWheelFrictionSlip(1, slipF);
    for (let i = 2; i < 4; i++) {
      vc.setWheelFrictionSlip(i, slipR);
      vc.setWheelSideFrictionStiffness(i, 1.5);
    }
    if (inp.handbrake) {
      const slow = Math.abs(speed) < 3;
      const kick = movingHand && this.handTime <= 0.20;
      const rearBrake = slow ? 1500 : movingHand ? (kick ? 56 : 8) : 300;
      for (let i = 2; i < 4; i++) {
        vc.setWheelBrake(i, rearBrake);
        vc.setWheelFrictionSlip(i, movingHand ? (kick ? 0.68 : 0.95) : 0.8);
        if (movingHand) vc.setWheelSideFrictionStiffness(i, kick ? 0.18 : 0.38);
      }
      if (slow) {
        for (let i = 0; i < 4; i++) vc.setWheelEngineForce(i, 0);
        vc.setWheelBrake(0, 600); vc.setWheelBrake(1, 600);
      }
    }
    const yawAssist = movingHand || this.driftActive ? 0.28 : 1;
    // توجيه حساس للسرعة
    // توجيه حساس للسرعة: يفضل قوي على السرعات العالية (ضعف تدريجي بسيط مش انهيار)
    const spd = Math.abs(this.speed || 0);   // م/ث
    const maxSteer = Math.min(0.62, Math.max(0.14, 0.62 / (1 + spd * 0.045)));
    // الرجوع: سقف تسارع جانبي + سقف مطلق لمعدل اللف.
    // السقف الجانبي لوحده بيتحوّل لحلقة تغذية راجعة في الرجوع: اللفة بتاكل سرعة،
    // والسرعة الأقل بتسمح بلفة أسرع، فالعربية بتلف حوالين نفسها وتقف. السقف
    // المطلق 45°/ث بيقطع الحلقة دي. الاتجاه لقدام زي ما هو بالحرف.
    const REV_YAW_MAX = 45 * Math.PI / 180;   // راد/ث
    const revOmegaCap = reverseAssist ? Math.min(Math.min(16.0, 3.0 + spd * 0.45) / Math.max(0.5, spd), REV_YAW_MAX) : 0;
    const reverseSteer=reverseAssist?Math.min(maxSteer,Math.atan(2.3*revOmegaCap/Math.max(1,spd))):maxSteer;
    const target = inp.steer * reverseSteer * (movingHand ? 0.62 : 1);
    // b304: العجل يوصل للزاوية في ≈١١٠ms (dt*9) ويرجع للوسط أسرع ≈٨٣ms (dt*12)
    const returning = Math.abs(target) < Math.abs(this.steerAngle);
    this.steerAngle += (target - this.steerAngle) * Math.min(1, dt * (returning ? 12 : 9));
    vc.setWheelSteering(0, this.steerAngle); vc.setWheelSteering(1, this.steerAngle);

    const suspBlend=reverseAssist?Math.min(1,Math.max(0,(spd-2)/8)):0;
    if(Math.abs(suspBlend-this.reverseSuspensionBlend)>.025||suspBlend===0&&this.reverseSuspensionBlend!==0){
      const S=this.reverseSuspensionSpec;
      for(let i=0;i<4;i++){
        vc.setWheelSuspensionRestLength(i,.34+.09*suspBlend);
        vc.setWheelMaxSuspensionTravel(i,S.trav+.07*suspBlend);
        vc.setWheelSuspensionStiffness(i,(i<2?S.f:S.r)*(1-.53*suspBlend));
        vc.setWheelSuspensionCompression(i,S.comp+2.2*suspBlend);
        vc.setWheelSuspensionRelaxation(i,S.relax+2.0*suspBlend);
      }
      this.reverseSuspensionBlend=suspBlend;
    }
    vc.updateVehicle(dt);
    this.vcTicks = (this.vcTicks || 0) + 1; this.vcLastDt = dt;
    /* b1203 (تشخيص): بنقرا حالة الكونترولر **بعد updateVehicle وقبل world.step** —
       القراءة بعد الخطوة بترجّع أصفار دايمًا (الكونترولر بيصفّر الـimpulses). */
    try {
      this.vcSnap = {
        rot: [0,1,2,3].map((i) => +(+vc.wheelRotation(i)).toFixed(3)),
        fimp: [0,1,2,3].map((i) => +(+vc.wheelForwardImpulse(i)).toFixed(0)),
        sus: [0,1,2,3].map((i) => +(+vc.wheelSuspensionForce(i)).toFixed(0)),
        cvs: +(+vc.currentVehicleSpeed()).toFixed(2),
        eng: +(+this.lastEngine).toFixed(0)
      };
    } catch (e) {}
    // تصحيح لفّة بعد خطوة الفيزيا: الإطار بيسحب جزء من اللف اللي المساعد بيحدده،
    // فنصف القطر بيطلع أوسع من الهندسة. بنعيد تطبيق هدف اللف بعد الخطوة.
    if (Math.abs(spd) > 1 && !this.airborne) {
      const L2 = 2.30;
      const want = (spd * Math.tan(this.steerAngle)) / L2 * Math.sign(speed || 1);
      const cap2 = Math.min(Math.abs(want), (reverseAssist ? revOmegaCap : 25.3 / Math.abs(spd))) * Math.sign(want || 1);
      const cur2 = this.body.angvel();
      const k2 = Math.min(1, dt * 22 * yawAssist);
      const ny2 = cur2.y + (cap2 - cur2.y) * k2;
      this.body.setAngvel({ x: cur2.x, y: ny2, z: cur2.z }, true);
      this.yawCapTarget = cap2;
    }
    // حاكم السرعة: لو عدّى السقف بأي طريقة (منحدر/تربو/دفعة) بنسحبه لتحت السقف
    {
      const sp2 = this.body.linvel();
      const sNow = sp2.x * fx0 + sp2.z * fz0;
      const capS = maxS;   // السقف المطلق بيتطبّق بعد دفعة النيترو
      if (sNow < -REVERSE_CAP) {
        const ex = (-REVERSE_CAP - sNow)/Math.max(.8,fx0*fx0+fz0*fz0);
        this.body.setLinvel({x:sp2.x+fx0*ex,y:sp2.y,z:sp2.z+fz0*ex},true);
      } else if (sNow > capS) {
        const ex = sNow - capS;
        this.body.setLinvel({ x: sp2.x - fx0 * ex, y: sp2.y, z: sp2.z - fz0 * ex }, true);
      }
    }
    /* b513 (المالك/مينا): العربية كانت مابتلفش خالص على سرعة صفر — الدركسيون ميت وهي واقفة،
       والتعليم بيقول «السهمين يمين وشمال للدركسيون». بقى ليها لفّة ركنة: تحت ١ م/ث وبدون بنزين
       الجسم بيلف بمعدل صغير على محوره، فتقدر تعدّل اتجاهك وانت واقف. مش بتلمس اللفّة فوق ١ م/ث. */
    if (Math.abs(spd) <= 1 && !this.airborne && Math.abs(inp.steer || 0) > 0.05 && !(inp.throttle > 0.2)) {
      /* b520: setAngvel كانت بتدي نبضة واحدة والعربية ترجع تثبت (الفيزيا بتقاوم وهي واقفة).
         بقى بنلف الجسم نفسه بمعدل ثابت — لفّة مستمرة تقدر تلف ١٨٠° وانت واقف. */
      const q0 = this.body.rotation();
      const yaw0 = Math.atan2(2 * (q0.w * q0.y + q0.x * q0.z), 1 - 2 * (q0.y * q0.y + q0.z * q0.z));
      /* b527 (المالك/مينا): الإشارة كانت معكوسة — اللفّة وهي واقفة كانت بتلف عكس
         اتجاه السواقة (قِست: واقف + يمين = heading بينقص، ماشي + يمين = heading بيزيد).
         شيلنا السالب فبقى الاتجاه واحد في الحالتين. */
      const yaw1 = yaw0 + (inp.steer || 0) * 0.8 * dt;
      this.body.setRotation({ x: 0, y: Math.sin(yaw1 / 2), z: 0, w: Math.cos(yaw1 / 2) }, true);
    }
    // مساعد لفّة: اللفة على الفيزيا الخام بتطلع واسعة (0.6 g) لأن الجريب هو اللي بيحددها.
    // بنضبط معدل الدوران على هندسة التوجيه (R = L / tan δ) بس بسقف تسارع جانبي
    // عشان مفيش تقليب ولا انزلاق غريب.
    if (Math.abs(spd) > 1 && !this.airborne) {
      const L = 2.30;
      const omegaWant = (spd * Math.tan(this.steerAngle)) / L * Math.sign(speed || 1);
      const aLatMax = reverseAssist?Math.min(16.0,3.0+spd*0.45):25.3;   // ~2 g لقدام: لازم عشان نصف القطر 6/12/22 م
      const omegaCap = Math.min(Math.abs(omegaWant), reverseAssist ? revOmegaCap : aLatMax / Math.abs(spd)) * Math.sign(omegaWant || 1);
      const cur = this.body.angvel();
      const k = Math.min(1, dt * 40 * yawAssist);
      // Rear lock lets the chassis rotate ahead of its velocity. Ramp out below drift speed.
      const slipError = -Math.sign(inp.steer) * 0.27 - (this.driftSigned || 0);
      const assistRear = movingHand ? -Math.max(-2.5, Math.min(2.5, slipError * 9)) * Math.min(1, Math.max(0, (spd - 4.5) / 3.5)) : 0;
      const ny = movingHand ? cur.y + (omegaCap * 0.62 + assistRear - cur.y) * Math.min(1, dt * 14) : cur.y + (omegaCap - cur.y) * k;

      this.body.setAngvel({ x: cur.x, y: ny, z: cur.z }, true);
    }
    // Reverse-only roll / pitch damping keeps the suspension planted without forcing the body level on a curb.
    if(reverseAssist){
      const w=this.body.angvel(),blend=Math.min(1,Math.max(0,(spd-2)/8));
      const keep=Math.exp(-dt*8*blend);
      this.body.setAngvel({x:w.x*keep,y:w.y,z:w.z*keep},true);
    }
    // زاوية دوران العجلة البصرية
    for (let i = 0; i < 4; i++) this.wheelRot[i] = vc.wheelRotation(i) || 0;
  }

  setTuning(t) {
    const n = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
    this.tuning.power = n(t && t.power, 1);
    this.tuning.grip = n(t && t.grip, 1);
    this.tuning.speed = n(t && t.speed, 1);
    // التطويرات بترفع السقف لحد ١٣١.٥ كم/س (موتور ليفل ٩ = ×1.315 فوق الستوك ١٠٠).
    // قبل كده كان السقف مقفول على ١٠٠، فشراء ليفل موتور كان بيزوّد السحب بس
    // و capKmh بيفضل ١٠٠ — يعني التطوير مش بيغيّر حاجة في السرعة القصوى.
    this.maxSpeed = Math.min(this.baseMaxSpeed * this.tuning.speed, ABSOLUTE_MAX_SPEED);
  }

  setPaint(hex) {
    if (this.paintMat && hex) this.paintMat.albedoColor = Color3.FromHexString(hex);
  }

  syncVisual() {
    const p = this.body.translation(), q = this.body.rotation();
    /* b1244: الموديل كان بيطفو ٢١ سم فوق الأسفلت — قِسته: أدنى نقطة فى ميش
       `taxi-lower_merged` عند y=0.21 والأرض عند 0، وجسم العربية عند 0.788.
       ده كان كمان بيلزق الظل بعيد عن العجل. الإزاحة اتظبطت على القياس. */
    const rootY = p.y - 0.775;
    this.root.position.set(p.x, rootY, p.z);
    const quat = new Quaternion(q.x, q.y, q.z, q.w);
    // ميل بسيط لقدام وقت الفرملة (غطسة) — بصري بس، مش بيأثر على الفيزيا
    if (this.dive > 0.0005) {
      const pitch = Quaternion.RotationAxis(new Vector3(1, 0, 0), this.dive);
      this.root.rotationQuaternion = quat.multiply(pitch);
    } else {
      this.root.rotationQuaternion = quat;
    }
    /* b1214: لفّة العجل البصرية — من **المسافة المقطوعة** مش من الوقت، عشان تشتغل
       نفس الشغل فى اللعب الحقيقى وفى قياس الـQA (خطوات محاكاة ثابتة). */
    try {
      if (this.glbWheels && this.glbWheels.length) {
        const dx = p.x - (this._wpX == null ? p.x : this._wpX);
        const dz = p.z - (this._wpZ == null ? p.z : this._wpZ);
        this._wpX = p.x; this._wpZ = p.z;
        const fw = new Vector3(0, 0, 1).rotateByQuaternionToRef(quat, new Vector3());
        const sd = dx * fw.x + dz * fw.z;
        /* التلي بورت/الريسِت بيقفز مسافة كبيرة فى خطوة واحدة — مش لفّة عجل */
        if (Math.abs(sd) < 2) this.glbWheelAngle = (this.glbWheelAngle || 0) + sd / this.glbWheels[0].r;
        for (const gw of this.glbWheels) {
          gw.mesh.rotation.x = this.glbWheelAngle;
          if (gw.front) gw.mesh.rotation.y = this.steerAngle || 0;
        }
      }
    } catch (e) {}
    const inv = Quaternion.Inverse(quat);
    const downW = new Vector3(0, -1, 0).rotateByQuaternionToRef(quat, new Vector3());
    const locals = [], steer = [], spin = [];
    for (let i = 0; i < 4; i++) {
      const hp = this.vc.wheelHardPoint(i);
      const len = this.vc.wheelSuspensionLength(i) ?? 0.3;
      let wx = hp.x + downW.x * len, wy = hp.y + downW.y * len, wz = hp.z + downW.z * len;
      if (this.vc.wheelIsInContact(i)) {
        const cp = this.vc.wheelContactPoint(i);
        if (cp) { wx = cp.x; wy = cp.y + WHEEL_R; wz = cp.z; }
      }
      const local = new Vector3(wx - p.x, wy - rootY, wz - p.z).rotateByQuaternionToRef(inv, new Vector3());
      locals.push(local); steer.push(this.vc.wheelSteering(i) || 0); spin.push(this.wheelRot[i] || 0);
    }
    if (this.taxi && this.taxi.setWheelLocals) this.taxi.setWheelLocals(locals, steer, spin);
    /* b740: خبطة = هبوط مفاجئ في السرعة. دفع عكسي صغير (١.١ م/ث ≈ ٤ كم/س)
       + رجّة كاميرا ٠.٠٤٥ تنطفي في ~٠.٣٥ ث. مش بترجّع العربية ورا مسافة محسوسة. */
    try {
      const sp = Math.abs(this.speed || 0);
      /* b742: prevSpeed بيتحدّث في حساب التسارع فوق، فمينفعش يتقاس بيه هنا */
      const drop = (this._lastSp || sp) - sp;
      const nowMs = performance.now();
      if (drop > 5 && sp < 12 && (!this._lastHit || nowMs - this._lastHit > 700)) {
        this._lastHit = nowMs;
        const fwd = this.root.forward;
        const m = this.body.mass();
        this.body.applyImpulse({ x: -fwd.x * m * 1.1, y: 0, z: -fwd.z * m * 1.1 }, true);
        this.impactShake = 0.045;
        this.lastImpact = { drop: +drop.toFixed(1), at: nowMs };
      }
      this._lastSp = sp;
    } catch (e) {}
    this.tailMat.emissiveColor = new Color3(0.9, 0.05, 0.05).scale(this.speed > 0.5 ? 1 : 0.45);
    /* b735: نور خلفي بيلمع عند الفرملة */
    if (this.brakeGlowMat) {
      /* b736: `inp` مش في نطاق syncVisual — الفرملة بتتخزن في update */
      const braking = !!this.braking;
      const k = braking ? 1 : 0.28;
      this.brakeGlowMat.emissiveColor.set(0.35 + 0.6 * k, 0.02 + 0.08 * k, 0.02 + 0.06 * k);
    }
  }

  reset() {
    const sp = this.spawn || { x: -8, z: 70, yaw: Math.PI };
    const q = Quaternion.RotationAxis(new Vector3(0, 1, 0), sp.yaw);
    this.body.setTranslation({ x: sp.x, y: 1.2, z: sp.z }, true);
    this.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    // العجلات بتفضل بتلف من السرعة القديمة لو منعناهاش
    if (this.wheelRot) for (let i = 0; i < this.wheelRot.length; i++) this.wheelRot[i] = 0;
    this.speed = 0;
    this.handTime = 0; this.driftActive = false; this.driftAngle = 0; this.driftSigned = 0; this.driftSpeed = 0; this.driftLockout = 0;
    if (this.syncVisual) this.syncVisual();
  }
}
