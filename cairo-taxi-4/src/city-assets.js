/* b1065 (الإدارة/فريق المدينة): تركيب أصول المدينة الحقيقية (GLB) جوه البيلد.
   قبل كده الـ٣٦ ملف كانوا على السيرفر بس مفيش سطر كود بيطلبهم، فالمدينة كلها
   كانت مولّدة بالكود. الملف ده بيحمّلهم ويحطهم على شبكة المدينة:

   - العمارات (٢٢ نوع facade_*) بتحل محل مبانى الـarchetype فى الخانات اللى
     على الشارع مباشرة (السلبك بيقول للـinstaller فين الخط وفين الاتجاه).
     كل نوع بيتحول لـthin instances — ٢٢ نوع × ٢ ميش = ٤٤ draw call للمدينة كلها.
   - النخل الجديد (palm_tall / palm_stout) على الكورنيش.
   - البروبس (عمود نور · دكة · أصيص · كشك) على الأرصفة.
   - الهورايزون (حلقة + مبانى بعيدة) عند أصل المدينة.

   كل حاجة بتتحمّل بعد اللعب (مش بتوقف الإقلاع)، ولو ملف مانزلش بنكمل من غيره. */
import { Vector3, Quaternion, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { loadGLB } from './glb-cache.js';
import { modelUrl } from './character-asset.js';

const FACADES = [
  'facade_01', 'facade_01b', 'facade_02', 'facade_03', 'facade_03b', 'facade_04',
  'facade_05', 'facade_05b', 'facade_06', 'facade_07', 'facade_07b', 'facade_08',
  'facade_09', 'facade_09b', 'facade_10', 'facade_10b', 'facade_11', 'facade_12',
  'facade_13', 'facade_14', 'facade_15', 'facade_16'
];
const HORIZON = ['horizon_ring', 'horizon_buildings'];
const PALMS = ['palm_tall', 'palm_stout', 'palm_large', 'palm_medium', 'palm_small'];   // b1076: التلاتة المنشورين بقوا مستخدمين
/* b1214 (فريق المدينة — حزمة r9): دخلوا ٣ بروبس جديدة من الأرصفة اللى فى
   placement.md (كلهم "pavement" ومسافة الحرف مكتوبة: علامة شارع ٠٫٤٠ ·
   حاوية زبالة ٠٫٥٠ · عربية فول ٠٫٥٠). البروبس التانية (مظلة/بلكونة/تكييف/
   لوحة محل/خزان سطح/طبق دش/أسلاك/قصريّة) ليها تركيب على الحيطة أو السطح —
   مش على الرصيف — فمش متوصّلة هنا. */
const PROPS = ['prop_lamppost', 'prop_bench', 'prop_planter', 'prop_kiosk', 'prop_bollard', 'prop_busstop',
  'prop_street_sign', 'prop_dumpster', 'prop_vendor_cart'];   // b1214

/* بلب واحد مش لازم يسقّط واجهة للجلسة كلها: ٣ محاولات (0 / 300 / 1200 مللى) قبل
   ما نتسجل الفشل. التحميل متوازى (٢٢ ملف) وأول تحميل بعد النشر بيسقط منه ٥
   طلبات ورا بعض على GitHub Pages، ومن غير retry الواجهة بتغيب لحد إعادة التحميل. */
const RETRY_DELAYS = [0, 300, 1200];
async function loadGLBWithRetry(scene, url) {
  let last = null;
  for (let i = 0; i < RETRY_DELAYS.length; i++) {
    if (RETRY_DELAYS[i]) await new Promise((r) => setTimeout(r, RETRY_DELAYS[i]));
    try { return await loadGLB(scene, url); } catch (e) { last = e; }
  }
  throw last || new Error('load failed');
}

function hash32(n) {
  let x = n | 0;
  x = (x ^ 61) ^ (x >>> 16); x = (x + (x << 3)) | 0;
  x ^= x >>> 4; x = Math.imul(x, 0x27d4eb2d); x ^= x >>> 15;
  return (x >>> 0) / 4294967296;
}

/* بياخد حاوية GLB ويطلع منها: ميشات صالحة + مقاسها الحقيقى + أدنى نقطة (عشان
   المبنى يقف على الأرض بالظبط مش يغرق ولا يطير). */
function measure(container) {
  const parts = (container.meshes || []).filter((m) => m && m.getTotalVertices && m.getTotalVertices() > 0);
  let minx = 1e9, maxx = -1e9, miny = 1e9, minz = 1e9, maxz = -1e9;
  for (const m of parts) {
    try {
      m.computeWorldMatrix(true);
      const bb = m.getBoundingInfo().boundingBox;
      minx = Math.min(minx, bb.minimumWorld.x); maxx = Math.max(maxx, bb.maximumWorld.x);
      miny = Math.min(miny, bb.minimumWorld.y);
      minz = Math.min(minz, bb.minimumWorld.z); maxz = Math.max(maxz, bb.maximumWorld.z);
    } catch (e) {}
  }
  if (!parts.length || minx > maxx) return null;
  return { parts, width: maxx - minx, depth: maxz - minz, height: -miny + 0, minY: miny };
}

/* كل ميش بيتحوّل لـthin instances بنفس مصفوفات النسخ. الميش نفسه بيتشال من
   تحت جذر الحاوية وبيتصفّر تحويله، فالمصفوفة اللى بنبعتها هى المكان النهائى. */
function thinInstances(scene, root, mesh, matrices, name) {
  try {
    /* b1084 (الإدارة): مسار تركيب واحد لكل حاجة — بنخبز تحويل العقدة فى الرؤوس
       الأول (bake) بدل ما نصفّره. أى موديل متعدد العقد بيتلحم صح بكده. */
    try { if (mesh.bakeCurrentTransformIntoVertices) mesh.bakeCurrentTransformIntoVertices(); } catch (e) {}
    mesh.parent = null;
    mesh.position.setAll(0);
    if (mesh.rotationQuaternion) mesh.rotationQuaternion = Quaternion.Identity();
    else mesh.rotation.setAll(0);
    mesh.scaling.setAll(1);
    mesh.name = name;
    const buf = new Float32Array(matrices.length * 16);
    for (let i = 0; i < matrices.length; i++) matrices[i].copyToArray(buf, i * 16);
    mesh.thinInstanceSetBuffer('matrix', buf, 16, false);
    mesh.thinInstanceRefreshBoundingInfo();
    mesh.isPickable = false;
    mesh.parent = root;
    mesh.setEnabled(true);
    return true;
  } catch (e) { return false; }
}

/* b1099: نخلة LOD — ساق ٦ أضلاع (١٢ مثلث) + ٨ جريدات مسطحة (٨ مثلثات) = **٢٠ مثلث**،
   بألوان رؤوس (بني للساق وأخضر للجريد) عشان مادة واحدة. بتستخدم بعد ٤٠م بس.
   b1103: الرقم القديم في الكومنت كان «~٩٦» وده غلط — الحساب ٢٠ (فريق المركبات). */
function makeLowPalm(scene, root) {
  try {
    const pos = [], idx = [], col = [];
    const push = (x, y, z, r, g, b) => { pos.push(x, y, z); col.push(r, g, b, 1); };
    // الساق: أسطوانة ٦ أضلاع من ٠ لـ٧م
    const SIDES = 6, H = 7, R0 = 0.5, R1 = 0.28;
    for (let s = 0; s < SIDES; s++) {
      const a0 = (s / SIDES) * Math.PI * 2, a1 = ((s + 1) / SIDES) * Math.PI * 2;
      const x0b = Math.cos(a0) * R0, z0b = Math.sin(a0) * R0, x1b = Math.cos(a1) * R0, z1b = Math.sin(a1) * R0;
      const x0t = Math.cos(a0) * R1, z0t = Math.sin(a0) * R1, x1t = Math.cos(a1) * R1, z1t = Math.sin(a1) * R1;
      const b = pos.length / 3;
      push(x0b, 0, z0b, 0.45, 0.35, 0.24); push(x1b, 0, z1b, 0.45, 0.35, 0.24);
      push(x1t, H, z1t, 0.52, 0.42, 0.30); push(x0t, H, z0t, 0.52, 0.42, 0.30);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    // ٨ جريدات مسطحة مايلة لتحت
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      const b = pos.length / 3;
      push(0, H, 0, 0.24, 0.42, 0.18);
      push(dx * 2.6 - dz * 0.9, H - 0.9, dz * 2.6 + dx * 0.9, 0.24, 0.42, 0.18);
      push(dx * 2.6 + dz * 0.9, H - 0.9, dz * 2.6 - dx * 0.9, 0.24, 0.42, 0.18);
      idx.push(b, b + 1, b + 2);
    }
    const m = new Mesh('palmLOD', scene);
    const vd = new VertexData();
    vd.positions = pos; vd.indices = idx; vd.colors = col;
    const nrm = [];
    VertexData.ComputeNormals(pos, idx, nrm);
    vd.normals = nrm;
    vd.applyToMesh(m, false);
    const mat = new StandardMaterial('palmLODMat', scene);
    mat.diffuseColor = new Color3(1, 1, 1);
    mat.specularColor = new Color3(0.02, 0.02, 0.02);
    mat.backFaceCulling = false;
    m.material = mat;
    m.useVertexColors = true;
    m.isPickable = false;
    m.parent = root;
    m.setEnabled(false);
    return m;
  } catch (e) { return null; }
}

export function installCityAssets(scene, root, opts) {
  try { console.log('[ct4] city assets: installing ' + ((opts && opts.slots) || []).length + ' facade slots'); } catch (e) {}
  const slots = (opts && opts.slots) || [];
  const mobile = !!(opts && opts.mobile);
  const shadowCasters = (opts && opts.shadowCasters) || [];
  const palmMeshes = (opts && opts.palmMeshes) || [];
  /* b1185 (الإدارة/مينا): موديل تاكسى اللاعب لازم يسبق مبانى المدينة فى الطابور —
     على ٣G كان بيقعد ١٥ ثانية بيبص على ظل عربية فاضى. أول طلب هنا = أول طلب فى الصفحة. */
  try { loadGLB(scene, modelUrl('yellow-taxi-cab-lod.glb')).catch(() => {}); } catch (e) {}
  const counts = { facades: 0, facadeTypes: 0, palms: 0, props: 0, horizon: 0, failed: [], started: Date.now(), done: false };
  try { window.__ct4CityAssets = counts; } catch (e) {}   // ظاهر من أول لحظة للـQA
  const jobs = [];

  /* ---------- ١) العمارات ---------- */
  jobs.push((async () => {
    /* b1068: التحميل بقى متوازى — كان واحد ورا التانى و٢٢ ملف ورا بعض كانوا
       بياخدوا نص دقيقة، فالـinstaller ما كانش بيخلص قبل ما اللاعب يمشى. */
    const results = await Promise.all(FACADES.map(async (name) => {
      const file = name + '.glb';
      try {
        const c = await loadGLBWithRetry(scene, modelUrl(file));
        /* b1091 (السبب الجذرى): `LoadAssetContainerAsync` بترجّع الحاوية **من غير ما
           تضيف ميشاتها للمشهد** — لازم `addAllToScene()`. من غير السطر ده كل حاجة
           «اتعملت» (العدّاد بيعد) ومفيش ولا ميش بيترسم: ١٥٥٠ نخلة و١٣٠ واجهة
           مكانوش موجودين فى `scene.meshes` أصلًا. */
        try { if (c.addAllToScene) c.addAllToScene(); } catch (e) {}
        const m = measure(c);
        if (!m || !(m.width > 1)) {
          try { console.warn('[ct4] facade rejected (bbox): ' + file + ' width=' + (m && m.width)); } catch (x) {}
          counts.failed.push(name); return null;
        }
        return { name, ...m };
      } catch (e) {
        try { console.warn('[ct4] facade failed after 3 tries: ' + file + ' — ' + (e && e.message)); } catch (x) {}
        counts.failed.push(name); return null;
      }
    }));
    const loaded = results.filter(Boolean);
    counts.facadeTypes = loaded.length;
    if (!loaded.length || !slots.length) return;
    /* كل سلوت: خط على الشارع بطول معيّن + اتجاه للخارج. بنمشى على الخط ونحط
       واجهات بعرضها الحقيقى لحد ما الطول يخلص. */
    const perType = new Map();
    let placed = 0;
    const cap = mobile ? 130 : 260;
    /* b1170 (الإدارة): ١٥٩ خانة و١٣٠ واجهة ⇒ ٢٩ خانة من غير أى واجهة = حيطة هوا
       (اللاعب بيقف على مبنى مش مرسوم). بنعدّ كل خانة، واللى تفضل فاضية بتتملى واجهة. */
    const slotPlaced = new Array(slots.length).fill(0);
    for (let s = 0; s < slots.length && placed < cap; s++) {
      const sl = slots[s];
      const dx = sl.bx - sl.ax, dz = sl.bz - sl.az;
      const len = Math.hypot(dx, dz);
      if (!(len > 4)) continue;
      const ux = dx / len, uz = dz / len;
      const yaw = Math.atan2(sl.nx, sl.nz);   // الواجهة الأمامية +z محليًا
      let cursor = 0;
      let guard = 0;
      while (cursor < len - 3.5 && placed < cap && guard++ < 24) {
        const f = loaded[(Math.floor(hash32(s * 977 + guard * 131) * loaded.length)) % loaded.length];
        if (!f || f.width > len - cursor) { if (f && f.width > len) break; guard++; if (guard > 24) break; continue; }
        const t = cursor + f.width / 2;
        const pos = new Vector3(sl.ax + ux * t, -f.minY, sl.az + uz * t);
        const mtx = Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationYawPitchRoll(yaw, 0, 0), pos);
        if (!perType.has(f.name)) perType.set(f.name, []);
        perType.get(f.name).push(mtx);
        /* b1098: بنسجّل مكان كل واجهة — باس الظل بيختار الأنواع القريبة بس. */
        try {
          (window.__ct4FacadeAt = window.__ct4FacadeAt || {});
          (window.__ct4FacadeAt[f.name] = window.__ct4FacadeAt[f.name] || []).push([pos.x, pos.z]);
        } catch (e) {}
        cursor += f.width + 0.15;
        placed++;
        slotPlaced[s]++;
      }
    }
    /* b1172 (الإدارة): الـ١١١ خانة الفاضية كانت بتتملى بمبانى كاملة (١٣٬٧٠٠ مثلث للواحدة
       = +١٫٥ مليون للفريم). بدلها: **حيطة مسطحة** بنفس مقاس الخانة وارتفاع ١٢م —
       ١٢ مثلث للحانة. الخرم بيتقفل، والتمن ~١٫٣ ألف مثلث للمدينة كلها.
       (الـLOD لكل instance مش ممكن على thin instances — التفاصيل القريبة تحتاج
       تقسيم بالمسافة، وده الشغل اللى بعده.) */
    let missing = 0, stillEmpty = 0;
    let FILL_ON = true;
    try { FILL_ON = new URLSearchParams(location.search).get('facadefill') !== '0'; } catch (e) {}
    const wallMats = [], wallYaw = [], wallLen = [];
    for (let s = 0; FILL_ON && s < slots.length; s++) {
      if (slotPlaced[s] > 0) continue;
      const sl = slots[s];
      const dx = sl.bx - sl.ax, dz = sl.bz - sl.az;
      const len = Math.hypot(dx, dz);
      if (!(len > 4)) continue;
      missing++;
      const yaw = Math.atan2(sl.nx, sl.nz);
      const cx = (sl.ax + sl.bx) / 2, cz = (sl.az + sl.bz) / 2;
      const mtx = Matrix.Compose(
        new Vector3(len, 12, 1.0),
        Quaternion.RotationYawPitchRoll(yaw, 0, 0),
        new Vector3(cx - sl.nx * 1.0, 6, cz - sl.nz * 1.0)
      );
      wallMats.push(mtx);
      wallYaw.push(yaw);
      wallLen.push(len);
      if (wallMats.length === 1) stillEmpty = 0;
    }
    try {
      if (wallMats.length) {
        const wm = new Mesh('facadeFillWall', scene);
        /* b1172: ٢٤ رأس (٤ لكل وش) بنورمال صح لكل وش — النورمال الواحد كان بيخلّى
           الحيطة تطلع سودا لما الشمس وراها. */
        const P = [], N = [], I = [];
        const quad = (a, b, c2, d, n) => {
          const base = P.length / 3;
          for (const v of [a, b, c2, d]) { P.push(v[0], v[1], v[2]); N.push(n[0], n[1], n[2]); }
          I.push(base, base + 1, base + 2, base, base + 2, base + 3);
        };
        const v = (x, y, z) => [x * 0.5, y * 0.5, z * 0.5];
        quad(v(-1,-1, 1), v( 1,-1, 1), v( 1, 1, 1), v(-1, 1, 1), [0, 0, 1]);
        quad(v( 1,-1,-1), v(-1,-1,-1), v(-1, 1,-1), v( 1, 1,-1), [0, 0,-1]);
        quad(v(-1,-1,-1), v(-1,-1, 1), v(-1, 1, 1), v(-1, 1,-1), [-1, 0, 0]);
        quad(v( 1,-1, 1), v( 1,-1,-1), v( 1, 1,-1), v( 1, 1, 1), [1, 0, 0]);
        quad(v(-1, 1, 1), v( 1, 1, 1), v( 1, 1,-1), v(-1, 1,-1), [0, 1, 0]);
        quad(v(-1,-1,-1), v( 1,-1,-1), v( 1,-1, 1), v(-1,-1, 1), [0,-1, 0]);
        const vd = new VertexData(); vd.positions = P; vd.normals = N; vd.indices = I;
        vd.applyToMesh(wm, false);
        const mat = new StandardMaterial('facadeFillMat', scene);
        mat.diffuseColor = new Color3(1, 1, 1);
        mat.specularColor = new Color3(0.04, 0.04, 0.04);
        mat.emissiveColor = new Color3(0.12, 0.11, 0.10);
        wm.material = mat;
        wm.useVertexColors = true;
        thinInstances(scene, root, wm, wallMats, 'facadeFillWall');
        /* b1173: تلوين لكل حانة + شريطين شبابيك — التمن ١٦ مثلث للحانة فوق الـ١٢.
           b1174: الشريط الأول كان بمقاس مطلق (٠٫٩٨م×٠٫٤٢م) وبـyaw معكوس، فماكانش بيتشاف.
           دلوقتي المقاس نسبى لطول الحانة والـyaw متخزّن وقت البناء. */
        try {
          const cols = new Float32Array(wallMats.length * 4);
          const tones = [[0.82,0.75,0.63],[0.60,0.56,0.50],[0.74,0.61,0.47],[0.52,0.50,0.48],[0.68,0.66,0.60],[0.63,0.49,0.41]];
          for (let i = 0; i < wallMats.length; i++) {
            const t = tones[i % tones.length];
            cols[i*4] = t[0]; cols[i*4+1] = t[1]; cols[i*4+2] = t[2]; cols[i*4+3] = 1;
          }
          wm.thinInstanceSetBuffer('color', cols, 4, true);
        } catch (e) {}
        try {
          const win = new Mesh('facadeFillWindows', scene);
          const P2 = [], N2 = [], I2 = [];
          /* b1181 (الإدارة): شرايط أفقية = كرتون. كل شباك مستطيل لوحده، ١٨٪ من عرض
             الحانة، ٤ شبابيك فى الصف و٤ أدوار، بينهم حيطة. ٣٢ مثلث للحانة (٤×٤×٢). */
          /* b1186 (الإدارة): ٣ شبابيك فى الصف مش ٤، أضيق (٧٪ من الحانة) وأطول (٢٫٦م)
             عشان يبقوا طول مش عرض. */
          const COLS = [-0.33, 0, 0.33], CW = 0.07, WH = 2.6;
          const ROWS = [2.2, 5.8, 9.4];
          /* b1188 (الإدارة): كل شباك بدرجة مختلفة ١٠–١٥٪ (نمط ثابت، مش بيتغير كل فريم) —
             الشبكة الموحّدة كانت بتتقري مطبوعة. صفر مثلثات: لون رؤوس بس. */
          const TONE = [1.0, 0.84, 1.14, 0.90, 1.08, 0.86, 1.16, 0.94, 1.02];
          let wi = 0;
          const C3 = [], C2 = [];
          for (const ry of ROWS) {
            const y0 = ry / 12 - 0.5, y1 = (ry + WH) / 12 - 0.5;
            for (const cx3 of COLS) {
              const tv = TONE[(wi++) % TONE.length];
              C2.push(tv, tv, tv, 1);
              const x0 = cx3 - CW / 2, x1 = cx3 + CW / 2;
              /* b1181: شباك بصندوق رفيع (وش + ٤ جوانب) مش مستطيل مسطح — المستطيل
                 المسطح كان بيختفى جوه وش الحيطة. */
              const z0 = 0.45, z1 = 0.65;
              const fq = (a, b, c4, d, n) => {
                const bs = P2.length / 3;
                for (const v3 of [a, b, c4, d]) { P2.push(v3[0], v3[1], v3[2]); N2.push(n[0], n[1], n[2]); C3.push(C2[C2.length - 4], C2[C2.length - 3], C2[C2.length - 2], 1); }
                I2.push(bs, bs + 1, bs + 2, bs, bs + 2, bs + 3);
              };
              fq([x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1],[0,0,1]);
              fq([x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0],[-1,0,0]);
              fq([x1,y0,z0],[x1,y0,z1],[x1,y1,z1],[x1,y1,z0],[1,0,0]);
              fq([x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1],[0,-1,0]);
              fq([x0,y1,z0],[x1,y1,z0],[x1,y1,z1],[x0,y1,z1],[0,1,0]);
            }
          }
          const vd2 = new VertexData(); vd2.positions = P2; vd2.normals = N2; vd2.indices = I2; vd2.colors = C3;
          vd2.applyToMesh(win, false);
          win.useVertexColors = true;
          const bm2 = new StandardMaterial('facadeFillWindowMat', scene);
          bm2.diffuseColor = new Color3(0.19, 0.23, 0.29);
          bm2.emissiveColor = new Color3(0.10, 0.12, 0.15);
          bm2.specularColor = new Color3(0.35, 0.35, 0.35);
          /* b1183 (الإدارة): اللفّة نفسها هى المشكلة، مش الـwinding — بنقفل الـculling
             على مادة الشبابيك (مخصصة ليها) بدل ما نلفّ كل instance. */
          bm2.backFaceCulling = false;
          win.material = bm2;
          const bandMats = wallMats.map((M, i) => {
            const L = wallLen[i], yw = wallYaw[i];
            return Matrix.Compose(
              new Vector3(L * 0.995, 12, 1.5),
              Quaternion.RotationYawPitchRoll(yw, 0, 0),
              new Vector3(M.m[12], 6, M.m[14])
            );
          });
          thinInstances(scene, root, win, bandMats, 'facadeFillWindows');
          /* b1186 (الإدارة): خط دور أفتح بين الصفوف — ده اللى بيخلى العين تقرا أدوار. */
          try {
            const fl = new Mesh('facadeFillFloors', scene);
            const P3 = [], N3 = [], I3 = [];
            for (const fy of [5.5, 9.1]) {
              const y0 = fy / 12 - 0.5, y1 = (fy + 0.2) / 12 - 0.5, bs3 = P3.length / 3, Z3 = 0.62;
              P3.push(-0.5, y0, Z3, 0.5, y0, Z3, 0.5, y1, Z3, -0.5, y1, Z3);
              for (let k = 0; k < 4; k++) N3.push(0, 0, 1);
              I3.push(bs3, bs3 + 1, bs3 + 2, bs3, bs3 + 2, bs3 + 3);
            }
            const vd3 = new VertexData(); vd3.positions = P3; vd3.normals = N3; vd3.indices = I3;
            vd3.applyToMesh(fl, false);
            const fm = new StandardMaterial('facadeFillFloorMat', scene);
            fm.diffuseColor = new Color3(0.62, 0.58, 0.50);
            fm.emissiveColor = new Color3(0.16, 0.15, 0.13);
            fm.backFaceCulling = false;
            fl.material = fm;
            thinInstances(scene, root, fl, bandMats.map((M, i) => Matrix.Compose(
              new Vector3(wallLen[i] * 0.995, 12, 1.55),
              Quaternion.RotationYawPitchRoll(wallYaw[i], 0, 0),
              new Vector3(M.m[12], 6, M.m[14])
            )), 'facadeFillFloors');
          } catch (e) {}
          try { window.__ct4FacadeWall = wm; window.__ct4FacadeBands = win; } catch (e) {}
        } catch (e) {}
      }
    } catch (e) {}
    try { window.__ct4FacadeMissing = stillEmpty; } catch (e) {}
    try { window.__ct4FacadeFilled = missing; } catch (e) {}
    for (const f of loaded) {
      const mats = perType.get(f.name);
      if (!mats || !mats.length) { for (const p of f.parts) { try { p.setEnabled(false); } catch (e) {} } continue; }
      for (let k = 0; k < f.parts.length; k++) {
        if (thinInstances(scene, root, f.parts[k], mats, f.name + '_' + k)) {
          if (!mobile) shadowCasters.push(f.parts[k]);
        }
      }
    }
    counts.facades = placed;
  })());

  /* ---------- ٢) الهورايزون ---------- */
  jobs.push((async () => {
    for (const name of HORIZON) {
      try {
        const c = await loadGLB(scene, modelUrl(name + '.glb'));
        try { if (c.addAllToScene) c.addAllToScene(); } catch (e) {}
        const m = measure(c);
        if (!m) continue;
        if (name === 'horizon_buildings') {
          /* b1076 (الإدارة): الملف الجديد شريط مبانى بعرض ٢٥٣ م وعمق ٢٢ م — لو اتحط
             عند أصل المدينة هيبقى جوّه المدينة. بنعمله أربع نسخ مدوّرة على ٤٣٠ م
             من المركز، كل واحدة بتبص على المركز، فتبقى أفق حوالين المدينة. */
          const R = 430;
          const one = new Vector3(1, 1, 1);
          const y = -m.minY;
          const mats = [
            Matrix.Compose(one, Quaternion.RotationYawPitchRoll(0, 0, 0), new Vector3(0, y, -R)),
            Matrix.Compose(one, Quaternion.RotationYawPitchRoll(Math.PI / 2, 0, 0), new Vector3(R, y, 0)),
            Matrix.Compose(one, Quaternion.RotationYawPitchRoll(Math.PI, 0, 0), new Vector3(0, y, R)),
            Matrix.Compose(one, Quaternion.RotationYawPitchRoll(-Math.PI / 2, 0, 0), new Vector3(-R, y, 0))
          ];
          for (let k = 0; k < m.parts.length; k++) {
            if (thinInstances(scene, root, m.parts[k], mats, name + '_' + k)) counts.horizon += 4;
          }
          continue;
        }
        for (const p of m.parts) {
          try {
            p.parent = null; p.isPickable = false; p.parent = root;
            p.position.y -= m.minY;
            p.setEnabled(true);
          } catch (e) {}
        }
        counts.horizon++;
      } catch (e) { counts.failed.push(name); }
    }
  })());

  /* ---------- ٣) النخل على الكورنيش ---------- */
  jobs.push((async () => {
    /* b1079: الخريطة كانت مكتوبة بالاسم لاتنين بس — لما ضفنا التلاتة التانيين
       بقى `mats['palm_large']` undefined وقراءة `.length` بترمى وبتوقّف الحزمة. */
    const mats = {};
    for (const n of PALMS) mats[n] = [];
    /* b1086 (الإدارة): النخل كان على الكورنيش بس — ولما خبّينا النخل الإجرائى
       وسط البلد فضى من النخل. بقى بيتوزّع على الشوارع الرئيسية كلها بنفس منطق
       النخل القديم: كل ٢٦م على رصيف الشارع، + حوالين الميدان، + الكورنيش. */
    const names = PALMS;
    const placed = {};   // b1099: نوع → [{x,z,yaw,h}] لدعم LOD بالمسافة
    for (const n of PALMS) placed[n] = [];
    const put = (x, z, seed) => {
      const yaw = hash32(seed * 31) * 6.28;
      const nm = names[Math.floor(hash32(seed * 17) * names.length) % names.length];
      mats[nm].push(Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, 0, z)));
      placed[nm].push({ x, z, yaw });
    };
    /* الشوارع الرئيسية: ١١ شارع طول + ١١ عرض، كل ٢٦م على الرصيف */
    const G0 = -450, SP = 90, EDGE = 470;
    const W = [24, 20, 16, 16, 16, 24, 20, 16, 16, 20, 24];
    for (let i = 0; i < 11; i++) {
      const c = G0 + i * SP, off = W[i] / 2 + 2.6;
      for (let t = -EDGE + 20; t < EDGE - 20; t += 26) {
        for (const sgn of [-1, 1]) {
          const x = c + sgn * off, z = t;
          if (Math.abs(x) > 520 || Math.abs(z) > 520) continue;
          put(x, z, i * 1000 + t + sgn * 7);
        }
      }
    }
    for (let j = 0; j < 11; j++) {
      const c = G0 + j * SP, off = W[j] / 2 + 2.6;
      for (let t = -EDGE + 20; t < EDGE - 20; t += 26) {
        for (const sgn of [-1, 1]) {
          const z = c + sgn * off, x = t;
          if (Math.abs(x) > 520 || Math.abs(z) > 520) continue;
          put(x, z, j * 2000 + t + sgn * 13);
        }
      }
    }
    /* حوالين الميدان */
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      put(60 + Math.cos(a) * 34, 90 + Math.sin(a) * 22, 9000 + i);
    }
    for (const name of PALMS) {
      if (!mats[name].length) continue;
      try {
        const c = await loadGLB(scene, modelUrl(name + '.glb'));
        try { if (c.addAllToScene) c.addAllToScene(); } catch (e) {}
        const m = measure(c);
        if (!m) continue;
        const shifted = mats[name].map((mm) => {
          const out = mm.clone();
          out.setTranslationFromFloats(out.m[12], -m.minY, out.m[14]);
          return out;
        });
        for (let k = 0; k < m.parts.length; k++) {
          if (thinInstances(scene, root, m.parts[k], shifted, name + '_' + k)) counts.palms += shifted.length;
        }
        /* b1092: نخيل الـGLB بقى بيرندر فعلاً (اتأكد بلقطة شارع على b1091) —
           فبنخبّى النخل الإجرائى القديم (الجريد المسطح). */
        if (counts.palms > 0) {
          for (const pm of palmMeshes) { try { if (pm) pm.setEnabled(false); } catch (e) {} }
        }
      } catch (e) { counts.failed.push(name); }
    }
    /* b1099 (الإدارة): LOD للنخل بالمسافة — قريب (<٤٠م) الموديل الكامل، بعيد
       (≥٤٠م) نموذج ٢٠ مثلث (ساق ٦ أضلاع + ٨ جريدات مسطحة). التحويل بالمسافة
       مش بالتوقيت عشان مفيش وميض. */
    try {
      if (counts.palms > 0) {
        const lo = makeLowPalm(scene, root);
        const hiMeshes = {};
        for (const m of scene.meshes) {
          const mm = /^(palm_[a-z]+)_(\d+)$/.exec(m.name || '');
          if (mm && (m.thinInstanceCount || 0) > 0) { (hiMeshes[mm[1]] = hiMeshes[mm[1]] || []).push(m); }
        }
        const NEAR = 40;
        const tmp = [];
        const updateLOD = () => {
          try {
            const cam = scene.activeCamera;
            if (!cam) return;
            const cx = cam.globalPosition ? cam.globalPosition.x : cam.position.x;
            const cz = cam.globalPosition ? cam.globalPosition.z : cam.position.z;
            const far = [];
            for (const t in placed) {
              const arr = placed[t];
              const nearM = [], farM = [];
              for (let i = 0; i < arr.length; i++) {
                const dx = arr[i].x - cx, dz = arr[i].z - cz;
                const mtx = Matrix.Compose(new Vector3(1, 1, 1), Quaternion.RotationYawPitchRoll(arr[i].yaw, 0, 0), new Vector3(arr[i].x, 0, arr[i].z));
                if (dx * dx + dz * dz < NEAR * NEAR) nearM.push(mtx); else farM.push(mtx);
              }
              const hs = hiMeshes[t];
              if (hs) {
                const buf = new Float32Array(Math.max(1, nearM.length) * 16);
                for (let i = 0; i < nearM.length; i++) nearM[i].copyToArray(buf, i * 16);
                for (const m of hs) {
                  try { m.thinInstanceSetBuffer('matrix', buf.subarray(0, nearM.length * 16), 16, false); m.thinInstanceRefreshBoundingInfo(); m.setEnabled(nearM.length > 0); } catch (e) {}
                }
              }
              for (let i = 0; i < farM.length; i++) far.push(farM[i]);
            }
            if (lo) {
              const buf = new Float32Array(Math.max(1, far.length) * 16);
              for (let i = 0; i < far.length; i++) far[i].copyToArray(buf, i * 16);
              lo.thinInstanceSetBuffer('matrix', buf.subarray(0, far.length * 16), 16, false);
              lo.thinInstanceRefreshBoundingInfo();
              lo.setEnabled(far.length > 0);
              window.__ct4PalmLOD = { near: counts.palms - far.length, far: far.length };
            }
          } catch (e) {}
        };
        updateLOD();
        setInterval(updateLOD, 700);
      }
    } catch (e) { try { console.warn('palm LOD', e && e.message); } catch (x) {} }
  })());

  /* ---------- ٤) البروبس على الأرصفة ---------- */
  jobs.push((async () => {
    /* b1078: بولارد وموقف الأتوبيس كانوا بيترموا فى مفاتيح مش موجودة، فـpush
       كانت بترمى وبتوقّف كل الـinstaller (facades ونخل ما كانوش بيوصلوا). */
    const spots = { prop_lamppost: [], prop_bench: [], prop_planter: [], prop_kiosk: [], prop_bollard: [], prop_busstop: [],
      prop_street_sign: [], prop_dumpster: [], prop_vendor_cart: [] };
    /* أعمدة النور على الشوارع الرئيسية (نفس محاور mainWalks فى city.js) */
    for (let s = -240; s <= 240; s += 36) {
      for (const off of [13.6, -13.6]) {
        spots.prop_lamppost.push([off, s, 0]);
        spots.prop_lamppost.push([s, off, 0]);
      }
    }
    /* دكات وأصاصيص وأكشاك حوالين وسط البلد (أول ٢٤٠ م حوالين الصفر) */
    for (let n = 0; n < 40; n++) {
      const a = hash32(n * 7919), b = hash32(n * 104729);
      const x = (a * 2 - 1) * 220, z = (b * 2 - 1) * 220;
      if (Math.abs(x % 90) < 6 || Math.abs(z % 90) < 6) continue;   // مش على تقاطع
      const kind = n % 3 === 0 ? 'prop_kiosk' : (n % 3 === 1 ? 'prop_bench' : 'prop_planter');
      spots[kind].push([x, z, hash32(n * 31) * 6.28]);
    }
    /* b1076: بولارد على حرف الرصيف كل ٢٤م على المحورين، ومواقف أتوبيس عند ٦ تقاطعات */
    for (let s2 = -216; s2 <= 216; s2 += 24) {
      for (const off of [12.9, -12.9]) {
        spots.prop_bollard.push([off, s2, 0]);
        spots.prop_bollard.push([s2, off, 0]);
      }
    }
    for (let n2 = 0; n2 < 6; n2++) {
      const a2 = hash32(n2 * 5171);
      spots.prop_busstop.push([(a2 * 2 - 1) * 160, 13.9, a2 < 0.5 ? 0 : Math.PI]);
    }
    /* b1214: البروبس الجديدة من حزمة r9 — كلهم على شريط الرصيف ١٣٫٦–١٥٫٢
       (mainWalks فى city.js)، فمسافة الحرف مضمونة بالبناء. */
    for (let s3 = -198; s3 <= 198; s3 += 72) {
      /* علامة شارع عند نص كل بلوك، على الحرف (٠٫٤٠ من الحرف) */
      for (const off of [14.05, -14.05]) {
        spots.prop_street_sign.push([off, s3 + 36, off > 0 ? -Math.PI / 2 : Math.PI / 2]);
        spots.prop_street_sign.push([s3 + 36, off, off > 0 ? Math.PI : 0]);
      }
    }
    for (let n4 = 0; n4 < 22; n4++) {
      const a4 = hash32(n4 * 6151), b4 = hash32(n4 * 31337);
      const x4 = (a4 * 2 - 1) * 200, z4 = (b4 * 2 - 1) * 200;
      if (Math.abs(x4 % 90) < 8 || Math.abs(z4 % 90) < 8) continue;
      /* حاوية زبالة على الحرف بالطول، وعربية فول قدام المحلات */
      spots.prop_dumpster.push([x4 > 0 ? 14.35 : -14.35, z4, Math.PI / 2]);
      if (n4 % 3 === 0) spots.prop_vendor_cart.push([z4 > 0 ? 14.4 : -14.4, x4, z4 > 0 ? Math.PI : 0]);
    }
    for (const name of PROPS) {
      const list = spots[name];
      if (!list || !list.length) continue;
      try {
        const c = await loadGLB(scene, modelUrl(name + '.glb'));
        try { if (c.addAllToScene) c.addAllToScene(); } catch (e) {}
        const m = measure(c);
        if (!m) continue;
        const mm = list.map(([x, z, yaw]) => Matrix.Compose(new Vector3(1, 1, 1),
          Quaternion.RotationYawPitchRoll(yaw, 0, 0), new Vector3(x, -m.minY, z)));
        for (let k = 0; k < m.parts.length; k++) {
          if (thinInstances(scene, root, m.parts[k], mm, name + '_' + k)) counts.props += mm.length;
        }
      } catch (e) { counts.failed.push(name); }
    }
  })());

  /* b1129 (الإدارة): لو `loadGLB` علّق (طلب شبكة واقف مش رافض)، `Promise.all` عمره ما بيحل
     و`counts.done` يفضل false — العربية تبقى مقفولة للأبد من غير إيرور ولا رسالة.
     مهلة ٢٠ ثانية: بعدها done = true مهما حصل، والأصل اللي علّق بيتسجل. */
  const ASSET_TIMEOUT_MS = 20000;
  let timedOut = false;
  const timeoutP = new Promise((res) => setTimeout(() => { timedOut = true; res(null); }, ASSET_TIMEOUT_MS));
  const done = Promise.race([Promise.all(jobs.map((j) => Promise.resolve(j).catch((e) => {
    try { console.warn('[ct4] city asset job failed:', e && e.message); counts.failed.push('job:' + String(e && e.message)); } catch (x) {}
    return null;
  }))), timeoutP]).then(() => {
    counts.done = true;
    if (timedOut) counts.incomplete = true;
    try {
      window.__ct4CityAssets = counts;
      console.log('[ct4] city assets: facades ' + counts.facades + ' (' + counts.facadeTypes + ' types) · palms '
        + counts.palms + ' · props ' + counts.props + ' · horizon ' + counts.horizon
        + (counts.failed.length ? ' · failed ' + counts.failed.join(',') : ''));
    } catch (e) {}
    return counts;
  }).catch((e) => {
    try { console.warn('[ct4] city assets failed:', e && e.message); } catch (x) {}
    return counts;
  });
  return { counts, done };
}
