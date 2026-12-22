import { createTrafficAssets } from './traffic-assets.js';
// المرور: عربيات ماشية على محاور الشوارع بجسم كينماتيكي بيتصادم مع التاكسي.
//
// كل موديل بيتبني مرة واحدة (traffic-models.js) وبعدها بيتكرر بالـinstancing:
// عربيات المرور كلها بتترسم في ٨ دراو كولس (٥ موديلات: ٣ منهم بميش بودي + ميش
// تفاصيل، و٢ بلونهم المصري الثابت على ميش واحد) مهما كان عدد العربيات.
// لون العربية بيتغير من instanceColor مش من نسخة جديدة من الموديل.
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { TRAFFIC_BUILDERS, modelGeometry, PAINT_COLORS, deliveryRider } from './vehicle/traffic-models.js';
import { STREETS, GRID } from './city.js';
import { blobShadowMaterial } from './tex.js';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { loadGLB } from './glb-cache.js';
import { modelUrl } from './character-asset.js';

// توزيع الموديلات على المرور: الملاكي والتاكسي أكتر حاجة في القاهرة
const RIDER_Y = 0.52;   // الراكب قاعد على الموتوسيكل، مش واقف جنبه
/* b1004 (مينا): التوك توك كان بيطلع ٥ من ٢٧ عيّنة (١ من كل ٢٢ في الباترن) — والقاهرة
   شوارعها مليانة توك توك وميكروباص. الباترن بقى ٣٠ مدخل: ميكروباص ٤ · توك ٣ ·
   موتوسيكل ٣ · أتوبيس ٢ · شاحنة ٢ · والباقي ملاكي/تاكسي بنسب متكافئة. */
/* b1250: الستة الجداد **مكان** ست خانات موجودة، مش زيادة — الطول فضل ٣٠.
   (b1248 كان بيطوّل المصفوفة لـ٤٠ وكسر تهيئة المرور: __ct4 كان بيختفى خالص.) */
const PATTERN = ['camry','taxi','verna','micro','bmw','taxired','tuk','deliverybike','truck','fiat','taxi','micro','shahin','lada','tuk','deliverybike','bus','micro','taxi','tuk','hatch','mercedes1985','lada','taxired','deliverybike','truck','kei','bus','taxi','hatch'];

export function createTraffic(scene, world, RAPIER, taxi, count) {
  const compact = count <= 48;
  const detail = createTrafficAssets(scene,compact);
  const near = (() => { try { return __CT4_QA_BUILD__ && new URLSearchParams(location.search).get('qa')==='1' && new URLSearchParams(location.search).has('trnear'); } catch (e) { return false; } })();

  // مادة واحدة لكل عربيات المرور: اللون بييجي من الڤيرتكس (التفاصيل) ومن
  // instanceColor (البودي)، فالمادة نفسها مش بتتغير ومفيش نسخ.
  const carMat = new StandardMaterial('trCarMat', scene);
  carMat.diffuseColor = new Color3(1, 1, 1);
  carMat.specularColor = new Color3(0.26, 0.26, 0.30);
  carMat.specularPower = 56;
  // من غير culling: العربية جسم مقفول فمفيش وش جوّه بيتشاف، والقشرة بتفضل
  // مرسومة من أي زاوية (الإزاز والجنوط كمان)
  carMat.backFaceCulling = false;

  function makeMesh(name, buf) {
    const m = new Mesh(name, scene);
    const vd = new VertexData();
    vd.positions = buf.positions;
    vd.indices = buf.indices;
    vd.colors = buf.colors;
    vd.normals = buf.normals;
    vd.applyToMesh(m, false);
    m.material = carMat;
    m.isPickable = false;
    m.hasVertexAlpha = false;
    // الميش الأصلي مخفي: كل العربيات instances منه
    m.isVisible = false;
    m.alwaysSelectAsActiveMesh = true;
    return m;
  }

  // ١) الموديلات مرة واحدة
  const models = {};
  const modelList = TRAFFIC_BUILDERS.map((build) => {
    const geo = modelGeometry(build);
    const id = geo.spec.id;
    const m = { id, spec: geo.spec, paint: null, trim: null };
    if (geo.paint) {
      m.paint = makeMesh('trM_' + id + '_paint', geo.paint);
      m.paint.registerInstancedBuffer('color', 4);
    }
    m.trim = makeMesh('trM_' + id + '_trim', geo.trim);
    models[id] = m;
    return m;
  });

  const riderMesh=makeMesh('deliveryRiderTemplate',modelGeometry(deliveryRider).trim);

  // b334: ظل ملامس تحت كل عربية مرور/واقفة — ميش واحد + instances
  const blobMat = blobShadowMaterial(scene, 'carBlob', 0.6);
  const blobMaster = new Mesh('carBlobMaster', scene);
  const bvd = new VertexData();
  bvd.positions = [-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1];
  bvd.indices = [0, 1, 2, 0, 2, 3];
  bvd.normals = [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0];
  bvd.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
  bvd.applyToMesh(blobMaster, false);
  blobMaster.material = blobMat;
  blobMaster.isVisible = false;
  blobMaster.isPickable = false;
  blobMaster.alwaysSelectAsActiveMesh = true;

  // ٢) أسطول: كل عربية instance، ولون البودي من instanceColor
  const cars = [];
  // عدّاد لون لكل موديل: (i*3+1)%6 على بالِت ٦ ألوان بيدي لونين بس (١ و٤)
  // فكل الفياتات كانت رمادي/بيج والكحلي والنبيتي مبيطلعوش خالص
  const palN = {};
  for (let i = 0; i < count; i++) {
    const id = PATTERN[i % PATTERN.length];
    /* b1251: الأنواع الجديدة (camry/verna/bmw/...) مالهاش builder إجرائى، فـmodels[id]
       كان undefined و(m.paint||m.trim) بيرمى ⇒ تهيئة المرور تفشل و__ct4 مايتعرّفش خالص.
       بناخد شكل إجرائى مؤقت من fiat، والـGLB بيدخل مكانه بعد التحميل. */
    const m = models[id] || models['fiat'];
    const root = (m.paint || m.trim).createInstance('trafficCar' + i);
    root.isPickable = false;
    root.rotationQuaternion = null;
    let trimNode = null;
    if (m.paint) {
      trimNode = m.trim.createInstance('trafficCar' + i + '_t');
      trimNode.isPickable = false;
      trimNode.rotationQuaternion = null;
      const pal = PAINT_COLORS[id] || ['#e9e7e0'];
      palN[id] = (palN[id] || 0) + 1;
      root.instancedBuffers.color = Color3.FromHexString(pal[(palN[id] - 1) % pal.length]);
    }
    /* b1005 (فريق المركبات): الموتوسيكل بقى موديل glTF فيه الفارس جوه —
       الراكب المكعّب (٦ صناديق) اتشال. لو الموديل مالوش تحميل، الموتوسيكل
       المدمج بيظهر لوحده من غير فارس. */
    const rider=null;
    if(rider){rider.isPickable=false;rider.rotationQuaternion=null;}
    const blob = blobMaster.createInstance('carBlob' + i);
    blob.isPickable = false; blob.rotationQuaternion = null;
    blob.scaling.set(m.spec.collider.hx * 1.35, 1, m.spec.collider.hz * 1.12);
    cars.push({ model: id, spec: m.spec, node: root, trimNode, rider, color: 0, blob });
  }

  /* b1038 (الإدارة): عربيات الشارع كانت ميش إجرائى — المالك وصفها «كرتونى».
     بنستبدل هندسة كل موديل عنده ملف glTF مسلّم بهندسة الملف (كل الأجزاء مدمجة)،
     والـinstances بترث الهندسة الجديدة تلقائيًا لأنها بتشترك فى نفس المصدر.
     الإطار واحد: +y فوق · +z قدام · x عرض — نفس إطار موديلات الفريق. */
  /* b1040: بس الموديلات اللى ملفها نضيف (٠٪ ماجنتا). tuktuk/truck/bus/motorbike
     ملفاتهم القديمة لسه ٨٤-٩٣٪ ماجنتا، فبيفضلوا إجرائى لحد ما فريق المركبات يبعت v2. */
  const GLB_TRAFFIC = {
    fiat: 'fiat', taxi: 'taxi', lada: 'lada', micro: 'microbus',
    hatch: 'teal-compact-hatchback',
    /* b1087 (الإدارة): الموتوسيكل الإجرائى (صناديق) كان بيبان فى كل لقطة شارع.
       بقى موديل GLB حقيقى، ومعاه الشاحنة والباص والتوك توك — كلهم ملفات
       الحزمة المنشورة (motorbike/truck/bus/tuktuk -lod.glb). */
    deliverybike: 'motorbike', truck: 'truck', bus: 'bus', tuk: 'tuktuk',
    /* b1123: `taxired` كان بياخد الإجرائى الأحمر من بعيد والتاكسى الأبيض من قريب (pop).
       بقى نفس موديل التاكسى + لون أحمر ثابت فى GLB_TINT تحت. */
    taxired: 'taxi',
    camry: 'camry', verna: 'verna', bmw: 'bmw', shahin: 'shahin', mercedes1985: 'mercedes1985', kei: 'japanese-kei-truck'
    /* b1116 (الإدارة): `taxired → cc0-taxi` اتشال. `cc0-taxi-lod.glb` موديل
       **من غير أى تكستشر** (١ نود `corpo`، ٨ مواد لون مسطّح، ٠ صور) — فبيطلع
       سيلويت أصفر مسطّح من غير إزاز ولا عجل. ده كان عيب أدخلناه إحنا فى b1110.
       رجع إجرائى زى ما كان لحد ما فريق المركبات يبعت تاكسى أحمر حقيقى. */
  };
  /* b1045 (الإدارة): من ٣٥–٤٠ متر كل العربيات كانت بتتقري بلوك أبيض واحد. المادة
     بتتشارك بين كل نسخ الموديل، فالتلوين هنا **لكل موديل** — ٥ ألوان مختلفة تبان
     من بعيد: أحمر · أبيض · بيج · سماوى · أخضر غامق. */
  const GLB_TINT = {
    fiat: '#b8382e', taxi: '#f2f2ee', lada: '#cbb894', micro: '#9fb4c6', hatch: '#2f5d43',
    taxired: '#b8382e',
    camry: '#2b3a4a', verna: '#8a8f96', bmw: '#1f2933', shahin: '#7a6a52', mercedes1985: '#3b3f2f', kei: '#4a5568'
  };
  const glbDone = [];
  async function swapTrafficToGLB() {
    for (const id of Object.keys(GLB_TRAFFIC)) {
      try {
        const entry = models[id];
        if (!entry) continue;
        const c = await loadGLB(scene, modelUrl(GLB_TRAFFIC[id] + '-lod.glb'));
        const parts = c.meshes.filter((m) => m.getTotalVertices && m.getTotalVertices() > 0);
        /* b1088 (الإدارة): الوقوع الصامت على الإجرائى هو اللى خلّى العربية الكرتون
           تعيش أسبوعين. لو الملف رجع فاضى أو التحميل فشل، لازم يبان كخطأ. */
        if (!parts.length) {
          try {
            console.error('[ct4] traffic GLB has no geometry: ' + GLB_TRAFFIC[id] + '-lod.glb — procedural model stays for ' + id);
            (window.__ct4TrafficGLBFail = window.__ct4TrafficGLBFail || []).push(id + ':empty');
          } catch (x) {}
          continue;
        }
        const pos = [], nor = [], uvs = [], idx = [], col = [];
        let base = 0;
        for (const part of parts) {
          const P = part.getVerticesData(VertexBuffer.PositionKind);
          const N = part.getVerticesData(VertexBuffer.NormalKind);
          const U = part.getVerticesData(VertexBuffer.UVKind);
          const I = part.getIndices();
          if (!P || !I) continue;
          const n = P.length / 3;
          /* b1080 (الإدارة): الموديلات (تاكسى/فيات/لادا/ميكروباص) خمس عُقد:
             body + ٤ عجل، وكل عجلة ليها translation خاص بها فى العقدة
             (مثال: wheel_fl = [0.6655, 0.3, 1.155]). اللحم القديم كان بينسخ
             إحداثيات الرؤوس الخام وبيتجاهل تحويل العقدة، فالأربع عجل كانوا
             بيتكدّسوا فى مركز العربية — والنتيجة عربية مايلة/مرفوعة عن الأسفلت.
             دلوقتى بنحوّل رؤوس كل جزء بمصفوفة العالم بتاعته قبل اللحم. */
          let wm = null;
          try { part.computeWorldMatrix(true); wm = part.getWorldMatrix(); } catch (e) { wm = null; }
          const hasWm = wm && !wm.equals(Matrix.Identity());
          if (hasWm) {
            const v = new Vector3(0, 0, 0), nv = new Vector3(0, 0, 0);
            for (let i = 0; i < P.length; i += 3) {
              v.set(P[i], P[i + 1], P[i + 2]);
              Vector3.TransformCoordinatesToRef(v, wm, v);
              pos.push(v.x, v.y, v.z);
            }
            for (let i = 0; i < n * 3; i += 3) {
              if (N) { nv.set(N[i], N[i + 1], N[i + 2]); Vector3.TransformNormalToRef(nv, wm, nv); nv.normalize(); nor.push(nv.x, nv.y, nv.z); }
              else nor.push(0, 1, 0);
            }
          } else {
            for (let i = 0; i < P.length; i++) pos.push(P[i]);
            if (N) { for (let i = 0; i < N.length; i++) nor.push(N[i]); }
            else { for (let i = 0; i < n * 3; i++) nor.push(0); }
          }
          if (U) { for (let i = 0; i < U.length; i++) uvs.push(U[i]); }
          else { for (let i = 0; i < n * 2; i++) uvs.push(0); }
          for (let i = 0; i < I.length; i++) idx.push(I[i] + base);
          /* بافر اللون لازم يطابق عدد الرؤوس الجديد: أبيض × الرؤوس (التلوين بقى من التكسترة) */
          for (let i = 0; i < n; i++) { col.push(1, 1, 1, 1); }
          base += n;
        }
        if (!idx.length) continue;
        let mnx = Infinity, mxx = -Infinity, mny = Infinity, mnz = Infinity, mxz = -Infinity;
        for (let i = 0; i < pos.length; i += 3) {
          if (pos[i] < mnx) mnx = pos[i];
          if (pos[i] > mxx) mxx = pos[i];
          if (pos[i + 1] < mny) mny = pos[i + 1];
          if (pos[i + 2] < mnz) mnz = pos[i + 2];
          if (pos[i + 2] > mxz) mxz = pos[i + 2];
        }
        const L = entry.spec && entry.spec.length ? entry.spec.length : (mxz - mnz);
        const k = L / Math.max(0.001, mxz - mnz);
        const cx = (mnx + mxx) / 2, cz = (mnz + mxz) / 2;
        for (let i = 0; i < pos.length; i += 3) {
          pos[i] = (pos[i] - cx) * k;
          pos[i + 1] = (pos[i + 1] - mny) * k;
          pos[i + 2] = (pos[i + 2] - cz) * k;
        }
        const target = entry.paint || entry.trim;
        const vd = new VertexData();
        vd.positions = pos; vd.normals = nor; vd.uvs = uvs; vd.indices = idx; vd.colors = col;
        vd.applyToMesh(target, false);
        target.useVertexColors = true;
        /* b1089 (الإدارة): تقرير تحميل لكل موديل — اسم الأصل، نجح ولا لأ، عدد
           الميشات، عدد الرؤوس، وأبعاد الموديل بعد التركيب. جدول مش كلام. */
        try {
          (window.__ct4TrafficGLBReport = window.__ct4TrafficGLBReport || []).push({
            id, file: GLB_TRAFFIC[id] + '-lod.glb', ok: true,
            meshes: parts.length, verts: pos.length / 3,
            w: +(mxx - mnx).toFixed(2), h: +(-mny + 0).toFixed(2), len: +(mxz - mnz).toFixed(2),
            k: +k.toFixed(3), baseY: +(0.018 - mny * k).toFixed(3)
          });
        } catch (e) {}
        /* b1046: مادة الحاوية مشتركة مع المعرض (نفس كاش loadGLB)، فتلوين الشارع كان
           بيلوّن كروت المعرض كمان (الفيات طلعت وردى). بناخد نسخة للمرور بس. */
        let mat = parts[0].material;
        try { if (mat && mat.clone) mat = mat.clone('trGLB_' + id); } catch (e) {}
        try {
          if (mat && typeof mat.metallic === 'number' && !mat.metallicTexture && mat.metallic > 0.85) mat.metallic = 0.1;
          if (mat && typeof mat.roughness === 'number' && !mat.metallicTexture && mat.roughness < 0.35) mat.roughness = 0.62;
          if (mat) mat.backFaceCulling = false;
        } catch (e) {}
        try {
          const tint = GLB_TINT[id];
          if (mat && tint && mat.albedoColor) mat.albedoColor = Color3.FromHexString(tint);
        } catch (e) {}
        target.material = mat;
        for (const car of cars) {
          if (car.model !== id) continue;
          try { car.node.instancedBuffers.color = new Color3(1, 1, 1); } catch (e) {}
          if (car.trimNode) car.trimNode.setEnabled(false);
        }
        entry.glb = true; glbDone.push(id);
      } catch (e) {
        /* b1088: ممنوع السكوت — الأصل الناقص بيتبدّل بموديل إجرائى وده بيتخفى عن اللاعب والQA */
        try {
          console.error('[ct4] traffic GLB FAILED for ' + id + ' (' + GLB_TRAFFIC[id] + '-lod.glb): ' + (e && e.message));
          (window.__ct4TrafficGLBFail = window.__ct4TrafficGLBFail || []).push(id + ':' + (e && e.message));
        } catch (x) {}
      }
    }
  }
  let glbGate = false;   // b1163: مفيش مرور قبل تحميل الموديلات
  swapTrafficToGLB().then(() => { glbGate = true; }).catch(() => { glbGate = true; });

  // ٣) مسار كل عربية: شارع + اتجاه + حارة (المرور في مصر يمين)
  const crossStreets = STREETS.filter((s) => s.axis === 'x');
  const mainStreets = STREETS.filter((s) => s.axis === 'z');

  function laneOffset(s, dir) {
    // العربية بتمشي على يمينها: على شارع محور z، الاتجاه +z يمينه -x
    return s.axis === 'z' ? -dir * (s.w / 4) : dir * (s.w / 4);
  }

  function routes(c, candidates) {
    const filtered=candidates.filter(s=>c.model==='bus'||c.model==='micro'?s.major:c.model==='tuk'?!s.major:true);
    return filtered.length?filtered:(c.model==='bus'||c.model==='micro'?STREETS.filter(s=>s.major):c.model==='tuk'?STREETS.filter(s=>!s.major):candidates);
  }
  function setupCar(c, i) {
    const p0 = taxi.root.position;
    // b314: أول ٨ عربيات بتترسب حوالين اللاعب على الشوارع القريبة منه على طول —
    // قبل كده كانت بتتقسم على الـ٢٢ شارع، فأقرب عربية كانت على ١٦٠ متر والشارع
    // بيبان فاضي من أول ثانية اللعب.
    const pool=routes(c,STREETS), s=(i < 8 ? (streetsNear(p0)[i % 4] || pool[i % pool.length]) : pool[i % pool.length]);
    const dir = i % 2 ? 1 : -1;
    c.s = s;
    c.axis = s.axis;
    c.dir = dir;
    c.lane = laneOffset(s, dir);
    c.base = 7.4 + (i % 5) * 1.35;
    c.speed = c.base;
    const span = tRange(s);
    c.t = span.from + ((i * 0.137 + 0.1) % 1) * (span.to - span.from);
    c.hy = c.spec.collider.hy;
    const base = s.axis === 'z' ? p0.z : p0.x;
    if (near) c.t = Math.max(s.from, Math.min(s.to, base + (i - count / 2) * 7));
    else if (i < 8) c.t = Math.max(s.from, Math.min(s.to, base + (i - 3.5) * 22));
    const pos = worldPos(c);
    c.node.position.set(pos.x, 0, pos.z);
    if (c.trimNode) c.trimNode.position.set(pos.x, 0, pos.z);
    const ry = heading(c);
    c.node.rotation.y = ry;
    if (c.trimNode) c.trimNode.rotation.y = ry;
    if (c.rider) { c.rider.position.set(pos.x, RIDER_Y, pos.z); c.rider.rotation.y = ry; c.rider.setEnabled(true); }
    c.rb = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, c.hy, pos.z).setRotation({x:0,y:Math.sin(ry/2),z:0,w:Math.cos(ry/2)}));
    const col = c.spec.collider;
    world.createCollider(RAPIER.ColliderDesc.cuboid(col.hx, col.hy, col.hz).setFriction(0.6), c.rb);
  }

  function heading(c) {
    if (c.axis === 'z') return c.dir > 0 ? 0 : Math.PI;
    return c.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  function worldPos(c) {
    return c.axis === 'z' ? { x: c.s.c + c.lane, z: c.t } : { x: c.t, z: c.s.c + c.lane };
  }

  // توزيع مرجّح: أغلب العربيات على الشوارع القريبة من اللاعب (٢ عمودي + ٢ أفقي
  // حواليه) بنطاق 30-150 م قدامه، والباقي موزّع على الـ22 شارع بكثافة أقل.
  // العدد الكلي ثابت — الترجيح في المكان بس.
  function streetsNear(p) {
    const ns = STREETS.filter((s) => s.axis === 'z').sort((a, b) => Math.abs(a.c - p.x) - Math.abs(b.c - p.x)).slice(0, 2);
    const ew = STREETS.filter((s) => s.axis === 'x').sort((a, b) => Math.abs(a.c - p.z) - Math.abs(b.c - p.z)).slice(0, 2);
    return ns.concat(ew);
  }

  function relocate(c) {
    const p = taxi.root.position;
    /* b734: الشوارع القريبة من اللاعب دايمًا — قبل كده نص المرات كان بياخد شوارع
       في أي حتة في المدينة، فالمرور يفضل بعيد (قياس: ٠ في مجال النظر). */
    const pool = routes(c, streetsNear(p));
    const s = pool[(Math.random() * pool.length) | 0];
    c.s = s; c.axis = s.axis;
    c.dir = Math.random() < 0.5 ? 1 : -1;
    c.lane = laneOffset(s, c.dir);
    const rng = tRange(s);
    const along = s.axis === 'z' ? p.z : p.x;
    const across = Math.abs((s.axis === 'z' ? p.x : p.z) - s.c);
    // إعادة الترسب بعيدة عن اللاعب: قبل كده كانت بتحط عربية على ٦٠-٧٠ م منه
    // (قفزة ١٠٠-١٠٠٠ م في إطار واحد وبتظهر قدامه) — دلوقتي ١٣٠ م على الأقل.
    // b314: النطاق بقى ٤٥–١٤٠ م **ورا الكاميرا أو على جنبها** بدل ١٣٠ م+ في أي
    // اتجاه. قبل كده العربية كانت بتتنقل بعيد عشان ما تظهرش قدام اللاعب، والنتيجة
    // إن الشارع حواليه كان فاضي. الشرط الجديد: قريبة، بس مش في مجال النظر.
    const cam0 = scene.activeCamera;
    let fx = null;
    try { const r0 = cam0.getForwardRay(1); fx = r0 ? r0.direction : null; } catch (e) { fx = null; }
    let t = 0;
    for (let attempt = 0; attempt < 16; attempt++) {
      const off = across < 45
        ? (45 + Math.random() * 95) * (Math.random() < 0.5 ? 1 : -1)
        : (Math.random() - 0.5) * (rng.to - rng.from);
      t = Math.max(rng.from, Math.min(rng.to, along + off));
      const q = s.axis === 'z' ? { x: s.c + c.lane, z: t } : { x: t, z: s.c + c.lane };
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1;
      if (d < 40 || d > 145) continue;
      /* b731 (المالك): كان «قدام اللاعب = ممنوع» تمامًا — فالطريق اللي بتبص عليه
         كان فاضي دايمًا. بقى مسموح لو بعيد (٩٠م+) عشان تبان عربيات في الكادر
         من غير ما تقفز قدامك. */
      const aheadDot = fx ? (dx * fx.x + dz * fx.z) / d : -1;
      if (fx && d < 70 && aheadDot > 0.2) continue;
      /* b734: لو قدام اللاعب وبعيد (٩٠م+) نقبله على طول — ده اللي بيملا الكادر */
      if (fx && d >= 70 && aheadDot > 0.45) { c.t = Math.max(rng.from, Math.min(rng.to, t)); return c.t; }
      break;
    }
    // ممنوع تطلع عربية فوق عربية: قبل كده كان الترسب بيحط عربيتين في نفس
    // النقطة بالظبط (فجوة ٠ متر) والفرق بينهم مابيتصلّحش لوحدهم
    const need = c.spec.collider.hz * 2 + 2.2;
    for (let k = 0; k < 12; k++) {
      let clash = false;
      for (const o of cars) {
        if (o === c || o.s !== s || o.dir !== c.dir) continue;
        if (Math.abs(o.t - t) < need) { clash = true; break; }
      }
      if (!clash) break;
      t += (k % 2 ? -1 : 1) * (Math.floor(k / 2) + 1) * need;
    }
    c.t = Math.max(rng.from, Math.min(rng.to, t));
    const pos = worldPos(c);
    c.node.position.set(pos.x, 0, pos.z);
    if (c.trimNode) c.trimNode.position.set(pos.x, 0, pos.z);
    const ry = heading(c);
    c.node.rotation.y = ry;
    if (c.trimNode) c.trimNode.rotation.y = ry;
    if (c.rider) { c.rider.position.set(pos.x, RIDER_Y, pos.z); c.rider.rotation.y = ry; c.rider.setEnabled(true); }
    if (c.rb) {
      const p3={x:pos.x,y:c.hy,z:pos.z},rot={x:0,y:Math.sin(ry/2),z:0,w:Math.cos(ry/2)};
      c.rb.setTranslation(p3,true);c.rb.setRotation(rot,true);
      c.rb.setNextKinematicTranslation(p3);c.rb.setNextKinematicRotation(rot);
    }
    return c.t;
  }

  // ضفة النيل = غرب أقصى شارع طول. شوارع العرض بتتقص عليها، وإلا العربية
  // بتمشي آخر ٨ متر على المية (حد الشارع -٤٧٠ والنهر بيبدأ من -٤٦٢).
  const NILE_BANK = Math.min(...STREETS.filter((x) => x.axis === 'z').map((x) => x.c - x.w / 2));
  const T_RANGE = new Map(STREETS.map((x) => [x.id, x.axis === 'x'
    ? { from: Math.max(x.from, NILE_BANK + 2.5), to: x.to - 9 } : { from: x.from + 9, to: x.to - 9 }]));
  const tRange = (x) => T_RANGE.get(x.id);

  for (let i = 0; i < count; i++) setupCar(cars[i], i);

  // b329: عربيات واقفة على الكيرب — آخر عربيات الأسطول بتتقفل مكانها على حرف
  // الرصيف في الشوارع القريبة من اللاعب، بسرعة صفر ومش بتتحرك ولا بتتنقل.
  /* b730: العدد بقى نسبة من الأسطول — ٤–٦ لكل بلوك حوالين اللاعب */
  const PARKED_COUNT = Math.max(12, Math.round(count * 0.35));
  const parkedCars = [];
  /* b729 (المالك #٢): وضع عربية واقفة على الكيرب — دالة واحدة بتستخدم في الإنشاء
     وفي إعادة التوزيع، عشان الواقفين يفضلوا حوالين اللاعب وهو بيتحرك. */
  function parkAt(c, s0, along) {
    c.parked = true; c.s = s0; c.axis = s0.axis;
    const edge = s0.w / 2 - 1.55;
    c.lane = s0.axis === 'z' ? -c.dir * edge : c.dir * edge;
    const rng = tRange(s0);
    let t = Math.max(rng.from, Math.min(rng.to, along));
    for (let g = 0; g < 10; g++) {
      let clash = false;
      for (const o of parkedCars) { if (o !== c && o.s === s0 && Math.abs(o.t - t) < 7.6) { clash = true; break; } }
      if (!clash) break;
      t += 7.8;
    }
    c.t = Math.max(rng.from, Math.min(rng.to, t));
    c.base = 0; c.speed = 0;
    const pos = worldPos(c), ry = heading(c);
    c.node.position.set(pos.x, 0, pos.z); c.node.rotation.y = ry;
    if (c.trimNode) { c.trimNode.position.set(pos.x, 0, pos.z); c.trimNode.rotation.y = ry; }
    if (c.rider) c.rider.setEnabled(false);
    if (c.rb) {
      const p3 = { x: pos.x, y: c.hy, z: pos.z }, rot = { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };
      c.rb.setTranslation(p3, true); c.rb.setNextKinematicTranslation(p3);
      c.rb.setRotation(rot, true); c.rb.setNextKinematicRotation(rot);
    }
  }
  {
    const p0 = taxi.root.position;
    const near4 = streetsNear(p0);
    for (let k = 0; k < PARKED_COUNT; k++) {
      const c = cars[count - 1 - k];
      if (!c) break;
      const s0 = near4[k % near4.length];
      c.dir = k % 2 ? 1 : -1;
      const along = s0.axis === 'z' ? p0.z : p0.x;
      parkAt(c, s0, along + (k - PARKED_COUNT / 2) * 9.5);
      parkedCars.push(c);
    }
  }

  // ٤) سواقة: مسافة أمان عن اللي قدامه، أولوية للشوارع الرئيسية عند التقاطعات،
  //    ووقوف ورا التاكسي لو واقف في حارته (بدل ما يخبطه ويقلبه)
  // أقصى سرعة العربية لسه تقدر تقف منها قبل مسافة معيّنة (فرملة a)
  function vFor(room, a) {
    return room <= 0 ? 0 : Math.sqrt(2 * a * room);
  }

  function targetSpeed(c) {
    let target = c.base;
    // اللي قدامه في نفس الحارة. القاعدة القديمة (gap-7)*1.1 كانت بتسمح
    // لعربية بسرعة ٢٥ كم/س تدخل في اللي قدامها وهو واقف (مابتحسبش مسافة
    // الفرملة) — بان في الطابور اللي بيقف ورا التاكسي: فجوة ٣٫٢ م بين عربيتين
    for (const o of cars) {
      if (o === c || o.parked || o.s !== c.s || o.dir !== c.dir) continue;
      const gap = (o.t - c.t) * c.dir;
      if (gap > 0 && gap < 26) target = Math.min(target, vFor(gap - Math.max(6.5,c.spec.collider.hz+o.spec.collider.hz+2.2), 7.5));
    }
    // التاكسي لو واقف/ماشي في الحارة
    const p = taxi.root.position;
    /* b1104 (الإدارة/مينا): اللاعب كان بيتزنق من ورا. السبب: تسامح الحارة كان ٢٫٤ م،
       فأي وقفة نص-حارة أو على الرصيف بتخلي المرور **مش شايف التاكسي** وبيتقدّم عليه
       لحد ما يقفل عليه. التسامح بقى ٤٫٢ م (عرض العربية + نص حارة) والمدى ٢٢ م
       عشان العربية تفرمل بدري بدل ما تلزق. */
    if (c.axis === 'z' && Math.abs(p.x - (c.s.c + c.lane)) < 4.2) {
      const d = (p.z - c.t) * c.dir;
      if (d > 0 && d < 22) target = Math.min(target, vFor(d - 6.5, 7.5));
    } else if (c.axis === 'x' && Math.abs(p.z - (c.s.c + c.lane)) < 4.2) {
      const d = (p.x - c.t) * c.dir;
      if (d > 0 && d < 22) target = Math.min(target, vFor(d - 6.5, 7.5));
    }
    // التقاطعات: الشوارع الفرعية (محور x) بتدي أولوية للرئيسية (محور z)
    if (c.axis === 'x') {
      for (const zs of mainStreets) {
        const d = (zs.c - c.t) * c.dir;
        if (d > 0 && d < 13) {
          let busy = false;
          for (const o of cars) {
            if (o === c || o.s !== zs) continue;
            if (Math.abs(o.t - c.s.c) < 9) { busy = true; break; }
          }
          if (busy) target = Math.min(target, vFor(d - 5, 4.2));
        }
      }
    }
    return target;
  }

  let first = true;

  // إشارات المرور: دورة ١٤ ثانية (٧ شمال-جنوب و٧ شرق-غرب)، والعربيات بتحترمها
  let matNS = null, matEW = null;
  const CYCLE = 14, HALF = 7;
  let signalNow = 0;
  const LENS_GREEN = new Color3(0.2, 1, 0.3), LENS_RED = new Color3(1, 0.2, 0.15);
  function lightPhase(now) {
    if (!matNS) { matNS = scene.getMaterialByName('tlLensNS'); matEW = scene.getMaterialByName('tlLensEW'); }
    const p = (now / 1000) % CYCLE;
    const nsGreen = p < HALF;
    // عدسة الشارع اللي عليه الدور أخضر والتاني أحمر. قبل كده كان الشرقي بيفضل
    // أحمر والعربيات بتعدّاه، والطولاني بيفضل مطفي وهو اللي ماشي
    if (matNS) matNS.emissiveColor = nsGreen ? LENS_GREEN : LENS_RED;
    if (matEW) matEW.emissiveColor = nsGreen ? LENS_RED : LENS_GREEN;
    return nsGreen;
  }
  // أقرب تقاطع قدام العربية وهي على الأحمر: تقف قبله
  function redAhead(c, nsGreen) {
    const green = c.s.axis === 'z' ? nsGreen : !nsGreen;
    if (green) return false;
    // خط الوقوف عند حد الشارع نفسه (نص العرض + الرصيف) مش رقم ثابت: ١٠٫٥ م
    // كانت بتخلي العربية تقف جوّه التقاطع على شوارع ٢٤ م، وكمان كانت بتتأخر
    // عن الفرملة فبتتزحلق لحد نص التقاطع
    const stopAt = c.s.w / 2 + Math.max(3.5,c.spec.collider.hz + 1.0);
    const brake = (c.speed * c.speed) / 15 + 1.5; // فرملة ٧٫٥ م/ث²
    let bd = 1e9;
    for (let k = 0; k < GRID.n; k++) {
      const ip = GRID.g0 + k * GRID.sp;
      const d = (ip - c.t) * c.dir;
      if (d > 0 && d < bd) bd = d;
    }
    if (bd < stopAt) return false; // دخل التقاطع خلاص — يخرج بدل ما يقف في نصه
    return bd < stopAt + brake;
  }

  // فاصل صلب بين العربيات في نفس الحارة: الفرملة لوحدها مش ضمان — لو الإطار
  // طويل (اللعبة بتسمح بـ٠٫٢٥ ث على الأجهزة البطيئة) أو حارة بقت زحمة بعد
  // ترسب، عربية ممكن تدخل جوّه اللي قدامها. الباص ده بيرجّعها لآخر نقطة آمنة
  const laneBuckets = new Map();
  for (const s of STREETS) for (const d of [-1, 1]) laneBuckets.set(s.id + ':' + d, []);
  function separate() {
    for (const a of laneBuckets.values()) a.length = 0;
    for (const c of cars) if (!c.parked) laneBuckets.get(c.s.id + ':' + c.dir).push(c);
    for (const a of laneBuckets.values()) {
      if (a.length < 2) continue;
      a.sort((x, y) => (y.t - x.t) * y.dir); // من قدام لورا
      for (let i = 1; i < a.length; i++) {
        const front = a[i - 1], back = a[i];
        const need = front.spec.collider.hz + back.spec.collider.hz + 0.5;
        if ((front.t - back.t) * back.dir < need) {
          back.t = front.t - back.dir * need;
          back.speed = 0;
        }
      }
    }
  }

  /* b426 (خطة ٨٫٦): المرور بيتوقف ويتخبى خلال السباق — عربيات الشارع كانت بتقطع
     خط السباق وبتلخبط العدّاد. بيرجع زي ما كان أول ما اللاعب يخرج. */
  let paused = false;
  function pauseAll() {
    if (paused) return;
    paused = true;
    for (const c of cars) { try { c.node.setEnabled(false); } catch (e) {} if (c.rider) { try { c.rider.setEnabled(false); } catch (e) {} } if (c.blob) { try { c.blob.setEnabled(false); } catch (e) {} } if (c.rb) { try { c.rb.setEnabled(false); } catch (e) {} } }
  }
  function resumeAll() {
    if (!paused) return;
    paused = false;
    for (const c of cars) { try { c.node.setEnabled(true); } catch (e) {} if (c.rb) { try { c.rb.setEnabled(true); } catch (e) {} } }
  }
  let parkT = 0, moveT = 0;
  function update(dt) {
    if (paused) return;
    /* b729 (المالك #٢): الواقفين بيتبعوا اللاعب — أي عربية واقفة أبعد من ١٨٠م
       بتتنقل لكيرب قريب منه. العدد زي ما هو (١٢) والكثافة حواليه بتزيد. */
    parkT += dt;
    if (parkT > 2 && parkedCars.length) {
      parkT = 0;
      try {
        const p0 = taxi.root.position;
        /* b730: أقرب شارعين للاعب بالمسافة العمودية — قبل كده كان بياخد أي شارع
           «قريب» فالعربيات الواقفة كانت بتقع على ٥٩م+ (قياس: أقرب واحدة ٥٩م). */
        const near4 = streetsNear(p0).slice().sort((a, b) => {
          const da = a.axis === 'z' ? Math.abs(p0.x - a.c) : Math.abs(p0.z - a.c);
          const db = b.axis === 'z' ? Math.abs(p0.x - b.c) : Math.abs(p0.z - b.c);
          return da - db;
        }).slice(0, 2);
        if (near4.length) {
          for (let k = 0; k < parkedCars.length; k++) {
            const c = parkedCars[k];
            const d = Math.hypot(c.node.position.x - p0.x, c.node.position.z - p0.z);
            if (d > 140) {
              const s0 = near4[k % near4.length];
              c.dir = k % 2 ? 1 : -1;
              const along = (s0.axis === 'z' ? p0.z : p0.x) + ((k % 5) - 2) * 9.5;
              parkAt(c, s0, along);
            }
          }
        }
      } catch (e) {}
    }
    /* b732 (المالك): المرور المتحرك بيتبع اللاعب زي الواقفين — كل ٢.٥ ث أي عربية
       متحركة أبعد من ١٥٠م بتتنقل لشارع قريب منه. قبل كده كانت بتتنقل مرة واحدة عند
       البداية وبس، فالمرور كله كان بيفضل حوالين نقطة البداية (قياس: ٥ من ٣١ شغالة). */
    moveT += dt;
    if (moveT > 2.5) {
      moveT = 0;
      try {
        const p0 = taxi.root.position;
        for (let k = 0; k < cars.length; k++) {
          const c = cars[k];
          if (c.parked) continue;
          const d = Math.hypot(c.node.position.x - p0.x, c.node.position.z - p0.z);
          if (d > 150) relocate(c);
        }
      } catch (e) {}
    }
    signalNow += dt;
    const nsGreen = lightPhase(signalNow * 1000);
    if (first) {
      first = false;
      for (const c of cars) if (!c.parked) relocate(c);
    }
    for (const c of cars) {
      if (c.parked) continue;
      const target = redAhead(c, nsGreen) ? 0 : targetSpeed(c);
      // تسارع هادي وفرملة أقوى شوية
      const rate = target > c.speed ? 3.4 : 7.5;
      c.speed += Math.max(-rate * dt, Math.min(rate * dt, target - c.speed));
      if (c.speed < 0) c.speed = 0;
      c.t += c.speed * c.dir * dt;
      const rng = tRange(c.s);
      if (c.t > rng.to || c.t < rng.from) {
        c.t = relocate(c);
        c.speed = c.base * 0.6;
      }
    }
    separate();
    const viewpoint=taxi.root.position;
    let _carIdx = 0;
    for (const c of cars) {
      _carIdx++;
      const pos = worldPos(c);
      /* b1150: الإزاحة بتتحفظ — pos بيتحسب من مسار العربية كل فريم، فأي دفع على pos
         كان بيرجع مكانه الفريم اللي بعده والعربية تفضل سدادة. */
      if (c.esc) { pos.x += c.esc.x; pos.z += c.esc.z; }
      // b314: نصف قطر الإظهار اتقصّ من ١٥٠ لـ١١٠ م — التوزيع الجديد بيحط ٨–١٢ عربية
      // قريبة، فالإظهار البعيد بقى يدفع draws من غير ما حد يشوفه على شاشة موبايل.
      /* b935: درجة الجودة ٢ بتقصّ كثافة المرور للنص (عربيات بالتناوب) */
      const _half = !!window.__ct4TrafficHalf;
      /* b1163 (الإدارة): أول ١٥ ثانية من كل جلسة كانت عربيات بوكس (الموديل الإجرائى
         المؤقت وقت تحميل الـGLB). عربية بوكس أسوأ من مفيش عربية — بتقول للاعب إن
         اللعبة مرسومة. المرور مبيظهرش خالص لحد ما موديلاته تتحمّل. */
      const visible = glbGate && (!_half || (_carIdx & 1) === 0) && (!compact || (pos.x-viewpoint.x)**2+(pos.z-viewpoint.z)**2 < 110**2);
      /* b920 (مينا): كانت الميش بتتشال بالـculling والكوليدر بيفضل في الفيزيا —
         عربية مش باينة على الشاشة وبتخبط فيها. الكوليدر بقى بيتشال مع الميش،
         وبيرجع معاها (وبنعيد تحريكه لنفس مكان الميش قبل ما يتفعّل). */
      /* b1054 (الإدارة ٢٠/١٢ ٥:٠١ظ): «عربية حمرا فى الشارع سقفها أبيض».
         السبب: ميش الـtrim الإجرائى (السقف/الشبكة) بيتقفل مرة واحدة لما الـGLB يتركب،
         بس لوب الـculling ده كان بيرجّعه مفتوح تانى أول ما العربية تظهر → سقف أبيض فوق بودى أحمر.
         دلوقتى لو الموديل بقى GLB، الـtrim بيفضل مقفول. */
      const _isGlb = !!(models[c.model] && models[c.model].glb);
      if(c.visible!==visible){c.visible=visible;c.node.setEnabled(visible);if(c.trimNode&&!_isGlb)c.trimNode.setEnabled(visible);}
      /* b921 (مينا): الكوليدر بيتبع **حالة الميش الفعلية** كل فريم — مش بس لحظة التغيير.
         كده لو الميش اتقفلت من أي مسار تاني، الكوليدر بيتقفل معاها في نفس الفريم. */
      if (c.rb) {
        try {
          const want = !!(c.node.isEnabled && c.node.isEnabled());
          if (c.rb.isEnabled() !== want) {
            if (want) { const p3 = { x: pos.x, y: c.hy, z: pos.z }; c.rb.setTranslation(p3, true); c.rb.setNextKinematicTranslation(p3); }
            c.rb.setEnabled(want);
          }
        } catch (e) {}
      }
      c.node.position.set(pos.x, 0, pos.z);
      if (c.trimNode) c.trimNode.position.set(pos.x, 0, pos.z);
      if (c.rider) { c.rider.position.set(pos.x, RIDER_Y, pos.z); c.rider.rotation.y = c.node.rotation.y; c.rider.setEnabled(true); }
      if (c.blob) { c.blob.position.set(pos.x, 0.032, pos.z); c.blob.rotation.y = c.node.rotation.y; c.blob.setEnabled(visible); }
      /* b1148 (مينا): عربية مرور kinematic مابتتزحزحش — لو التاكسى اتزنق فيها بتفضل سدادة
         للأبد (مقيس: trafficCar47 impulse 273، العربية ٠ متر). بنزحها بعيد عن التاكسى. */
      try {
        if (taxi && taxi.root && Math.abs(taxi.speed || 0) < 3) {
          const tp = taxi.root.position;
          const dx = pos.x - tp.x, dz = pos.z - tp.z;
          const dl = Math.hypot(dx, dz);
          /* b1149 (مينا): الباص نصف طوله ٤٫٧٥م — نطاق ٣٫٢م كان جوّه بودى الباص نفسه،
             ودفع ٠٫٠٩ م/فريم عليه أبطأ من إنه يفكّ التعشيق. النطاق والدفع بقوا من الكوليدر. */
          const cc = c.spec && c.spec.collider;
          const chz = cc ? cc.hz : 2.0, chx = cc ? cc.hx : 0.85;
          const reach = 1.4 + Math.max(chx, chz);
          const step = Math.max(0.09, 0.05 * chz);
          if (dl < reach) {
            const k = dl > 0.01 ? step / dl : 0;
            if (!c.esc) c.esc = { x: 0, z: 0, hit: 0 };
            /* سقف ٦م: مفيش عربية تتطير بره شارعها */
            const nx = c.esc.x + dx * k, nz = c.esc.z + dz * k;
            if (Math.hypot(nx, nz) < 6) { c.esc.x = nx; c.esc.z = nz; }
            c.esc.hit = 1;
            pos.x += dx * k; pos.z += dz * k;
          }
        }
        /* رجوع تدريجي لحارتها بعد ما الخطر بعد (٠٫٩٦/فريم ⇒ ~٢ث) */
        if (c.esc) {
          if (c.esc.hit) c.esc.hit = 0;
          else {
            c.esc.x *= 0.96; c.esc.z *= 0.96;
            if (Math.abs(c.esc.x) < 0.02 && Math.abs(c.esc.z) < 0.02) c.esc = null;
          }
        }
      } catch (e) {}
      if (c.rb) c.rb.setNextKinematicTranslation({ x: pos.x, y: c.hy, z: pos.z });
    }
    detail.update(cars,viewpoint,dt);
  }

  /* b838 (المالك/مينا): باص **واقف ثابت** على شارع قصر النيل عند (6، −90) — عشان تجربة
     «العربية اتحشرت جوّه الباص» تتكرر في نفس النقطة كل مرة. مش جزء من أسطول المرور خالص
     (الأسطول بيعيد ترحيل عربياته)، وميشه instance مستقل من نفس موديل الباص + كولایدر ثابت. */
  let parkedInfo = null;
  /* b969 (الإدارة): الباص الواقف **اتشال خالص**. أي مكان نحطه فيه كان بيقرب من حارة
     سواقة، ومش بيضيف حاجة للمشهد. لو عايزين باص بعدين: باص **متحرك** مع أسطول المرور.
     ?parkedbus=1 بيرجّعه للفحص. */
  const PARKED_BUS_OFF = (() => { try { return !/parkedbus=1/.test(location.search); } catch (e) { return true; } })();
  try {
    const bm = PARKED_BUS_OFF ? null : models['bus'];
    if (bm && bm.trim) {
      /* b968 (الإدارة/مينا): الباص كان على x = 6 — **جوّه حارة السواقة بالحرف** (الأسفلت
         من −١٢ لـ+١٢ وحارات المرور على ±٦ و±١٠٫٤٥)، فالعربية بتخبط فيه على ٨٠ كم/س.
         اتنقل لجانب الرصيف على x = ١١٫٥ (الحارة اليمين فاضية للاعب). */
      const PX = 11.5, PZ = -90, RY = Math.PI;
      const q = { x: 0, y: Math.sin(RY / 2), z: 0, w: Math.cos(RY / 2) };
      const node = new Mesh('parkedBus', scene);
      node.position.set(PX, 0, PZ);
      node.rotation.y = RY;
      const inst = bm.trim.createInstance('parkedBusTrim');
      inst.parent = node;
      inst.isPickable = false;
      /* b842 (مينا): الـinstance بيطلع isEnabled=false (أبوه مخفي) فالباص كان مش باين على الحي.
         بنشغّله صريح. */
      inst.setEnabled(true); inst.isVisible = true;
      if (bm.paint) { const pi = bm.paint.createInstance('parkedBusPaint'); pi.parent = node; pi.isPickable = false; pi.setEnabled(true); pi.isVisible = true; }
      const sp = bm.spec.collider;
      /* b843: الكولایدر المستقل (بدون rigid body) بإحداثيات محفوظة جوّاه — الطريقة اللي
         أثبتت إنها بتظهر في world.forEachCollider (كولایدرات الأرصفة والأسواق). */
      const col = world.createCollider(
        RAPIER.ColliderDesc.cuboid(sp.hx, sp.hy, sp.hz)
          .setTranslation(PX, sp.hy, PZ)
          .setRotation(q)
          .setFriction(0.15)
      );
      /* b842: لازم الكولایدر يتسمّى — collidersNear/physNear بيدوّروا في colliderNames،
         ومن غير الاسم الفحص بيرجّع فاضي ومينا تشوف «مفيش باص». */
      try { if (col && col.handle != null && typeof colliderNames !== 'undefined' && colliderNames.set) colliderNames.set(col.handle, 'parkedBus'); } catch (e) {}
      parkedInfo = { model: bm.id, x: PX, z: PZ, ry: RY, street: 'شارع قصر النيل', hx: sp.hx, hy: sp.hy, hz: sp.hz, collider: !!(col && col.handle != null), handle: (col && col.handle != null ? col.handle : null) };
      try { node.metadata = parkedInfo; } catch (e) {}
    }
  } catch (e) { parkedInfo = { error: String(e && e.message || e) }; }

  /* b857 (مينا): العربية كانت بتظهر على خط البداية **جوّه عربية مرور** فبتاخد ضرر وتمشي
     لورا في أول ثانية. بنبعد أي عربية مرور جوّه ١٤ متر من نقطة البداية قبل ما السباق يبدأ. */
  function clearNear(x, z, r) {
    let moved = 0;
    try {
      for (const c of cars) {
        if (c.parked) continue;
        const pos = worldPos(c);
        if (Math.hypot(pos.x - x, pos.z - z) > (r || 14)) continue;
        c.t = relocate(c);
        moved++;
      }
    } catch (e) {}
    return moved;
  }

  return {
    update,
    pauseAll, resumeAll,
    clearNear,
    parkedBus: () => parkedInfo,
    paused: () => paused,
    detailCount: detail.detailCount,
    detailUpdate: detail.update,
    lightState: () => {
      const p = signalNow % CYCLE, nsGreen=p<HALF;
      const ns=nsGreen?'green':'red', ew=nsGreen?'red':'green', remainingSeconds=+( (nsGreen?HALF:CYCLE)-p ).toFixed(3);
      const intersections=[];
      for(let i=0;i<GRID.n;i++) for(let j=0;j<GRID.n;j++) intersections.push({x:GRID.g0+i*GRID.sp,z:GRID.g0+j*GRID.sp,ns,ew,greenDirection:nsGreen?'NS':'EW',remainingSeconds});
      return { cycleSeconds:CYCLE, phaseSeconds:HALF, intersections };
    },
    count: cars.length,
    parkedCount: parkedCars.length,
    parkedProbe: () => parkedCars.map((c) => ({ model: c.model, x: +c.node.position.x.toFixed(1), z: +c.node.position.z.toFixed(1), on: !!(c.node.isEnabled && c.node.isEnabled()) })),
    cars,
    models: modelList.map((m) => m.id),
    /* b348: ميش الموديل نفسه — السباق بيعمل منه instances لعربيات الخصوم بنفس تكلفة المرور */
    modelMesh: (id) => models[id] || null,
    glbModels: () => glbDone.slice(),
    // عدّاد للأداء: عدد الميشات اللي بترسم للمرور (كل ميش = دراو كول)
    meshCount: modelList.reduce((a, m) => a + (m.paint ? 2 : 1), 0),
    // فحص اتجاه: كل عربية بترجع اتجاه الميش واتجاه الحركة وحاصل الضرب بينهم
    modelProbe: () => detail.modelProbe(),
    probe: () => cars.map((c) => {
      const moving = c.speed > 0.05;
      const vx = c.axis === 'x' ? c.dir : 0, vz = c.axis === 'z' ? c.dir : 0;
      const yaw = c.node.rotation.y;
      const nfx = Math.sin(yaw), nfz = Math.cos(yaw);
      const dm = detail.detailFor(c);
      const on = !!(dm && dm.isEnabled());
      const dyaw = on ? dm.rotation.y : null;
      return {
        model: c.model, axis: c.axis, dir: c.dir, moving, speed: +c.speed.toFixed(2),
        nodeForward: [+nfx.toFixed(3), +nfz.toFixed(3)], velocity: [vx, vz],
        nodeDot: +(nfx * vx + nfz * vz).toFixed(3),
        detailForward: on ? [+Math.sin(dyaw).toFixed(3), +Math.cos(dyaw).toFixed(3)] : null,
        detailDot: on ? +(Math.sin(dyaw) * vx + Math.cos(dyaw) * vz).toFixed(3) : null
      };
    }),
    debug: () => cars.slice(0, 4).map((c) => c.model + ':' + c.node.position.x.toFixed(0) + ',' + c.node.position.z.toFixed(0) + ':' + c.speed.toFixed(1)).join(' | ')
  };
}
