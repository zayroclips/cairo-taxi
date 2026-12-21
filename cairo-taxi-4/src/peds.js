// مشاة: جسم آدمي بأجزاء (راس · شعر · رقبة · صدر · حوض · دراع بكوع وإيد · فخد · سمانة بركبة · حذاء)
// كل جزء InstancedMesh واحد — عدد الـdraw calls ثابت مهما كان عدد المشاة، والنسخ بتتعمل على قد العدد المطلوب.
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { humanActor } from './character-asset.js';
import { rng, blobShadowMaterial } from './tex.js';
import { STREETS } from './city.js';

// على الأسفلت ولا على الرصيف؟ المشاة بيعبروا الشارع فمينفعش يفضلوا معلّيين ١٨ سم
function onRoad(x, z) {
  for (let k = 0; k < STREETS.length; k++) {
    const s = STREETS[k];
    if (s.axis === 'z') { if (z > s.from && z < s.to && Math.abs(x - s.c) < s.w / 2 - 0.15) return true; }
    else { if (x > s.from && x < s.to && Math.abs(z - s.c) < s.w / 2 - 0.15) return true; }
  }
  return false;
}
/* b582 (مينا): ٤ من ٢٦ مشّاي كانوا غرقانين 1.5 سنتي. السبب مش الهندسة (النعل محسوب
   بالمللي) — السبب إن المشّاي اللي ماشي على حرف الرصيف كان بيتاخد له ارتفاع الأسفلت
   (0.03) وهو واقف على الرصيف (0.06). بقى الارتفاع بيتحدد من موقع الرجل نفسها:
   جوّه الأسفلت 0.03، وعلى الحرف/الرصيف 0.06. */
function surfaceY(x, z) {
  for (let k = 0; k < STREETS.length; k++) {
    const s = STREETS[k];
    const half = s.w / 2;
    const along = s.axis === 'z' ? (z > s.from && z < s.to) : (x > s.from && x < s.to);
    if (!along) continue;
    const d = s.axis === 'z' ? Math.abs(x - s.c) : Math.abs(z - s.c);
    /* b588 (مينا): المشّاية بتمشي على الرصيف، والرصيف بيلزق في حرف الشارع. الخريطة
       بتعطي ارتفاع الأسفلت لكل اللي جوّه عرض الشارع، فالمشّاية اللي على الرصيف كانت
       بتاخد 0.03 وتغرق. بقى الأسفلت للنص بس (d < half-1.5)، والباقي رصيف 0.06. */
    if (d < half - 1.5) return 0.03;
    return 0.06;
  }
  return 0.06;
}

/* b676: الناحية الأوسع — بعيد عن مركز أقرب شارع. المشّاي بيخطو ناحية الرصيف مش ناحية الحيطة. */
function awayFromRoad(x, z) {
  let best = null, bd = 1e9;
  for (let k = 0; k < STREETS.length; k++) {
    const s = STREETS[k];
    const d = s.axis === 'z' ? Math.abs(x - s.c) : Math.abs(z - s.c);
    if (d < bd) { bd = d; best = s; }
  }
  if (!best) return { x: 1, z: 0 };
  if (best.axis === 'z') return { x: (x - best.c) >= 0 ? 1 : -1, z: 0 };
  return { x: 0, z: (z - best.c) >= 0 ? 1 : -1 };
}

const SHIRTS = ['#2f5f8a', '#8a3a2f', '#3a6b46', '#6b5a8a', '#c9b48a', '#2a2f38', '#a8552f', '#e0e0d8', '#5a7a9a', '#8a7a3a', '#b23b32', '#2b6f7a'];
const PANTS = ['#2a2f38', '#3a3f48', '#5a5248', '#26303a', '#6b6558', '#1f2833'];
const SKIN = ['#c98d5e', '#a86b3f', '#e0b088', '#8a5a32', '#d9a878'];
const HAIR = ['#1b1b1f', '#2e2119', '#3f2a1c', '#5a4632', '#0f0f12', '#6b5b4a'];
const SHOES = ['#15171c', '#22262e', '#3a3f48', '#d8d5cc'];

// نسب الجسم (متر) — نفسها لكل المشاة، والتنويع في المقاس واللبس
/* b559 (مينا): الأرجل كانت بتغرق في الأرض 3.6 سنتي — الفخد 0.44 + السمانة 0.42 +
   النعل (0.076 + نص سماكته 0.014) = 0.95 من الأرض، والورك كان على 0.90. الورك بقى 0.95
   فباطن النعل بيلمس السطح بالظبط بدل ما يغرق. */
const HIP_Y = 0.95, SHOULDER_Y = 1.38;
const THIGH_L = 0.44, SHIN_L = 0.42;
const UPPER_ARM = 0.26, FORE_ARM = 0.24, ELBOW = 0.30;
/* b811 (مينا): كان فيه فراغ ~١٫٨ سم بين الكتف والدراع — الجسم عند ارتفاع الكتف عرضه
   نصه ١٣٥ مم، والدراع كان عند ٢٠٥ مم بنص قطر ٥٢ مم فطرفه الداخلي ١٥٢ مم = بره الجسم.
   الدراع بقى ١٧٥ مم وبيبدأ ١٥ مم أعلى فطرفه بيدخل جوّه الكتف. */
const LEG_X = 0.095, ARM_X = 0.175;
// مشية: رفع الرجل ~١١ سنتي (كان ٢٧ — مارش عسكري)
const HIP_SWING = 0.22, KNEE_BEND = 0.55, ARM_SWING = 0.30;

/* b572: القطع اللي بتتشال من المشّاي البعيد (أبعد من 20 متر) */
const LOD_DROP = new Set(['hair', 'neck', 'hips', 'handL', 'handR', 'foreL', 'foreR', 'soleL', 'soleR']);
const PARTS = ['torso', 'hips', 'neck', 'head', 'hair',
  'upperL', 'upperR', 'foreL', 'foreR', 'handL', 'handR',
  'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'soleL', 'soleR', 'proxy', 'torsoLo', 'headLo'];

export class Pedestrians {
  constructor(scene, maxCount, loops) {
    this.scene = scene; this.loops = loops; this.max = maxCount; this.count = 0;
    this.active = 0;
    const skinMat = new StandardMaterial('pedSkin', scene);
    skinMat.diffuseColor = new Color3(1, 1, 1); skinMat.specularColor = new Color3(0.05, 0.05, 0.05);
    const clothMat = new StandardMaterial('pedCloth', scene);
    clothMat.diffuseColor = new Color3(1, 1, 1); clothMat.specularColor = new Color3(0.03, 0.03, 0.03);
    const hairMat = new StandardMaterial('pedHair', scene);
    hairMat.diffuseColor = new Color3(1, 1, 1); hairMat.specularColor = new Color3(0.08, 0.08, 0.08);
    const shoeMat = new StandardMaterial('pedShoe', scene);
    shoeMat.diffuseColor = new Color3(1, 1, 1); shoeMat.specularColor = new Color3(0.07, 0.07, 0.07);

    const mk = (name, builder, mat) => {
      const m = builder(); m.material = mat; m.name = name;
      /* b672 (المينا): `isVisible=false` على الميش الأب بيخفي **كل** الـinstances، لأن
         Babylon بيعرّف InstancedMesh.isVisible = source.isVisible && own. فالمشاة كلهم
         كانوا مختفيين مهما عملنا setEnabled على النسخ. الأب لازم يفضل isVisible=true،
         وبنمنع رندر الأب نفسه بـsetEnabled(false) — النسخ مش بتتأثر بحالة enabled بتاعته. */
      m.isVisible = true;
      m.setEnabled(false);
      /* b1009 (الإدارة): كان `alwaysSelectAsActiveMesh = true` — يعني **مفيش frustum
         culling خالص** لكل جزء مشاة: ٢٢ جزء × عدد المشاة، و٣٠٧ draw call بيرندروا
         ~١٤ مشاة بس. اتشال، وبابيلون بقى يقصّ النسخ البعيدة زي أي ميش عادي. */
      return m;
    };
    // صدر وحوض مجسمات بيضاوية (كرة مسطّحة) — مفيش حواف صندوق
    const ellip = (n, sx, sy, sz, seg) => {
      const s = MeshBuilder.CreateSphere(n, { diameter: 1, segments: seg || 8 }, scene);
      s.scaling.set(sx, sy, sz); s.bakeCurrentTransformIntoVertices();
      return s;
    };
    const cyl = (n, h, dTop, dBot, tess) => MeshBuilder.CreateCylinder(n, { height: h, diameterTop: dTop, diameterBottom: dBot, tessellation: tess || 6 }, scene);

    this.master = {
      torso: mk('pTor', () => ellip('t', 0.395, 0.52, 0.275), clothMat),
      hips: mk('pHips', () => ellip('hp', 0.30, 0.26, 0.24), clothMat),
      neck: mk('pNeck', () => cyl('nk', 0.09, 0.095, 0.105, 6), skinMat),
      head: mk('pHead', () => MeshBuilder.CreateSphere('h', { diameter: 0.222, segments: 8 }, scene), skinMat),
      hair: mk('pHair', () => ellip('ha', 0.238, 0.175, 0.242, 8), hairMat),
      /* b812 (مينا): قطر أعلى العضد ١٠٥ → ١٢٢ مم — يقفل الفراغ الرفيع تحت الإبط */
      upperL: mk('pUpL', () => cyl('ul', UPPER_ARM, 0.122, 0.088, 6), clothMat),
      upperR: mk('pUpR', () => cyl('ur', UPPER_ARM, 0.122, 0.088, 6), clothMat),
      foreL: mk('pFoL', () => cyl('fl', FORE_ARM, 0.086, 0.070, 6), clothMat),
      foreR: mk('pFoR', () => cyl('fr', FORE_ARM, 0.086, 0.070, 6), clothMat),
      handL: mk('pHaL', () => ellip('hl', 0.082, 0.105, 0.062, 6), skinMat),
      handR: mk('pHaR', () => ellip('hr', 0.082, 0.105, 0.062, 6), skinMat),
      thighL: mk('pThL', () => cyl('tl', THIGH_L, 0.172, 0.136, 6), clothMat),
      thighR: mk('pThR', () => cyl('tr', THIGH_L, 0.172, 0.136, 6), clothMat),
      shinL: mk('pShL', () => cyl('sl', SHIN_L, 0.132, 0.098, 6), clothMat),
      shinR: mk('pShR', () => cyl('sr', SHIN_L, 0.132, 0.098, 6), clothMat),
      // حذاء: نعل مسطّح + جسم الحذاء فوقه (مش إسفين)
      footL: mk('pFtL', () => MeshBuilder.CreateBox('ftl', { width: 0.098, height: 0.058, depth: 0.155 }, scene), shoeMat),
      footR: mk('pFtR', () => MeshBuilder.CreateBox('ftr', { width: 0.098, height: 0.058, depth: 0.155 }, scene), shoeMat),
      /* b559: النعل كان 24.8 سنتي — أطول من الحذاء نفسه بـ9 سنتي، فكان بيبان لوح طاير
           قدام الرجل. بقى 17.5 سنتي، أطول من الحذاء 2 سنتي بس. */
      soleL: mk('pSoL', () => MeshBuilder.CreateBox('sol', { width: 0.104, height: 0.028, depth: 0.175 }, scene), shoeMat),
      soleR: mk('pSoR', () => MeshBuilder.CreateBox('sor', { width: 0.104, height: 0.028, depth: 0.175 }, scene), shoeMat),
      /* b620 (المالك): بديل بسيط للمشّاي البعيد — صندوق واحد ١٢ مثلث بدل ٢١ جزء.
         المشّاي البعيد مش بيتشاف منه غير الكتلة واللون. */
      proxy: mk('pProxy', () => MeshBuilder.CreateBox('px', { width: 0.40, height: 0.95, depth: 0.26 }, scene), clothMat),
      /* b622 (المالك): نسخ خفيفة للصدر والراس بتتستخدم في المستوى المتوسط بدل
         الإليبسويدات (٤٠٠ مثلث لكل واحدة) — نفس الحجم واللون بـ٣٢ مثلث. */
      torsoLo: mk('pTorLo', () => ellip('tl', 0.395, 0.52, 0.275, 4), clothMat),
      headLo: mk('pHeadLo', () => MeshBuilder.CreateSphere('hl', { diameter: 0.222, segments: 4 }, scene), skinMat)
    };
    // b334: ظل ملامس تحت كل ماشي — نفس الميش الأصلي لكل النسخ، draw call واحد
    const blobMat = blobShadowMaterial(scene, 'pedBlob', 0.5);
    const blobMaster = MeshBuilder.CreateGround('pBlob', { width: 0.95, height: 0.95 }, scene);
    blobMaster.material = blobMat; blobMaster.isVisible = false; blobMaster.isPickable = false;
    blobMaster.alwaysSelectAsActiveMesh = true;
    this.master.blob = blobMaster;
    for (const k of PARTS) this.master[k].registerInstancedBuffer('color', 4);

    // نسخ على الطلب: مش بنعمل ٤٠٠ مجسم ونقعد نطفي نصهم
    this.inst = {};
    for (const k in this.master) this.inst[k] = [];

    const rand = rng(4242);
    this.peds = [];
    for (let i = 0; i < maxCount; i++) {
      const loop = loops[i % loops.length];
      const scale = 0.93 + rand() * 0.18;
      const p = {
        loop, t: rand() * loop.len, speed: (1.0 + rand() * 0.6) * scale, scale,
        phase: rand() * 6.28, build: 0.94 + rand() * 0.14, visible: false,
        shirt: SHIRTS[(rand() * SHIRTS.length) | 0],
        pants: PANTS[(rand() * PANTS.length) | 0], skin: SKIN[(rand() * SKIN.length) | 0],
        hair: HAIR[(rand() * HAIR.length) | 0], shoe: SHOES[(rand() * SHOES.length) | 0]
      };
      p.gaitW = 4.4 * p.speed;
      p.idx = this.peds.length;
      this.peds.push(p);
    }
    // b353 كان فيه طبقة موديلات GLB سكيند — الملف مش موجود في الريبو، فشيلناها.
    this.actors = [];
    this.actorOn = 0;
    /* b808 (الإدارة): القريب جدًا بيبقى الموديل الحقيقي (نفس humanActor بتاع الركاب
       والشرطي) بدل المجسمات — المالك طلب «موديلات 3D حقيقية مش أشكال هندسية».
       سقف ٦ نسخ في الكادر، لحد ٢٠ م، والباقي يفضل نسخ خفيفة زي ما هي. */
    this.heroes = [];
    this.heroMax = 10;
    this.heroDist = 26;
    this.heroOn = 0;
  }

  /* إنشاء نسخ الأجزاء لحد العدد المطلوب (مرة واحدة لكل رقم) */
  ensure(n) {
    /* b986 (الإدارة): الإنشاء على الطلب كان بيرفع بس ومش بينزّل. النتيجة: ٢٠٠ نسخة ×
       ٢٣ جزء = ٤٦٠٠ ميش موجودة في المشهد حتى على «خفيف» اللي بيظهر فيه ٨٠ — بابيلون
       بيمشي على scene.meshes كلهم كل فريم عشان يقرر مين نشط. دلوقتي الزيادة بتتقفل
       خالص (dispose) مش بتتخفي، والعدد بيرجع بالظبط للي الـtier بيطلبه. */
    if (n < this._made) {
      for (const k in this.master) {
        const arr = this.inst[k];
        while (arr.length > n) { const inst = arr.pop(); try { inst.dispose(); } catch (e) {} }
      }
      this._made = n;
      this._colored = Math.min(this._colored || 0, n);
      return;
    }
    if (n === this._made) return;
    for (const k in this.master) {
      const arr = this.inst[k];
      for (let i = arr.length; i < n; i++) {
        const inst = this.master[k].createInstance('i_' + k + '_' + i);
        inst.isVisible = true;   // b1009: بلا alwaysSelectAsActiveMesh — الـculling شغال
        inst.rotationQuaternion = null;
        arr.push(inst);
      }
    }
    this._made = n;
    // ألوان النسخ الجديدة
    for (let i = this._colored || 0; i < n; i++) this.paint(i);
    this._colored = n;
  }

  paint(i) {
    const p = this.peds[i]; if (!p) return;
    const c = Color3.FromHexString(p.shirt), pc = Color3.FromHexString(p.pants);
    const sk = Color3.FromHexString(p.skin), hc = Color3.FromHexString(p.hair), shc = Color3.FromHexString(p.shoe);
    const set = (k, col) => { const inst = this.inst[k] && this.inst[k][i]; if (inst) inst.instancedBuffers.color = col; };
    set('torso', c); set('upperL', c); set('upperR', c); set('foreL', c); set('foreR', c);
    set('hips', pc); set('thighL', pc); set('thighR', pc); set('shinL', pc); set('shinR', pc);
    set('head', sk); set('neck', sk); set('handL', sk); set('handR', sk);
    set('hair', hc); set('footL', shc); set('footR', shc); set('soleL', shc); set('soleR', shc);
    set('proxy', c); set('torsoLo', c); set('headLo', sk);
  }

  /* b786: الدالة دي كانت stub بيرجّع صفر — يعني سلّم الجودة b439 كان بيغيّر عدد
     المشاة في الإعداد ومفيش حاجة بتتغيّر فعلاً. بقت بتنادي setCount الحقيقي. */
  setActorCount(n) { return { actors: this.setCount(n), active: this.active || 0 }; }

  /* b797: مسارات إضافية بعد البناء — بتستخدمها الحلبة عشان شارع السباق يبقى فيه ناس. */
  addLoops(list) {
    if (!list || !list.length) return this.loops ? this.loops.length : 0;
    for (const l of list) if (l && l.len) this.loops.push(l);
    return this.loops.length;
  }

  /* b786 (فحص): تثبيت مستوى الـLOD لقياس تكلفة كل مستوى لوحده */
  forceTier(n) { this._forceTier = (n === null || n === undefined) ? null : (n | 0); return this._forceTier; }

  /* b786 (فحص): تكلفة كل جزء بالمثلث — أساس قرار الميزانية */
  partCost() {
    const out = {};
    for (const k in this.master) {
      const m = this.master[k];
      let tri = 0;
      try { tri = Math.round((m.getTotalIndices ? m.getTotalIndices() : 0) / 3); } catch (e) {}
      let live = 0;
      try { for (const inst of (this.inst[k] || [])) if (inst && inst.isEnabled && inst.isEnabled()) live++; } catch (e) {}
      out[k] = { tri, live, total: tri * live };
    }
    return out;
  }

  // عدد المشاة القريبين من نقطة (لرد الفعل على الكلاكس)
  near(x, z, r) {
    let n = 0;
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      const q = p.loop.at(p.t);
      if (Math.hypot(q.x - x, q.z - z) <= (r || 16)) n++;
    }
    return n;
  }

  setCount(n) {
    const want = Math.max(0, Math.min(n | 0, this.max));
    if (want > 0) this.ensure(want);
    for (let i = 0; i < this._made || 0; i++) {
      const on = i < want;
      if (this.peds[i]) this.peds[i].visible = on;
      for (const k in this.inst) { const inst = this.inst[k][i]; if (inst) inst.setEnabled(on); }
    }
    this.count = want;
    /* b788: setCount بيفتح كل الأجزاء لكل المشاة (عشان العربية تبدأ كاملة)، وبلوك
       الـLOD بيعيد التطبيق بس لما المستوى يتغيّر — فالمشّاي اللي مستواه ما اتغيّرش
       كان بيفضل على التفاصيل الكاملة. القياس كان بيطلع ٣٥٤ ألف مثلث بدل ١٤٧ ألف.
       lod = -1 بيجبر إعادة التطبيق في أول فريم. */
    for (let i = 0; i < this.count; i++) { const p = this.peds[i]; if (p) p.lod = -1; }
    return want;
  }

  /* b678 QA: مشّاي واحد بمعرّفه الثابت (i) — عشان القياس يتابع نفس الشخص ومكانه مايقفزش */
  pedById(i) {
    i = i | 0;
    const p = this.peds[i];
    if (!p) return null;
    const pos = p.loop.at(p.t);
    const ox = p.offX || 0, oz = p.offZ || 0;
    const x = pos.x + ox, z = pos.z + oz;
    return { id: i, x: +x.toFixed(2), z: +z.toFixed(2), pathX: +pos.x.toFixed(2), pathZ: +pos.z.toFixed(2),
      off: +Math.hypot(ox, oz).toFixed(2), slow: p.slow === undefined ? 1 : +p.slow.toFixed(2),
      dodging: !!p.dodging, onRoad: onRoad(x, z), visible: !!p.visible, scale: +(p.scale || 1).toFixed(2) };
  }
  /* b678 QA: المشّاة اللي ماشيين على الأسفلت (مش الرصيف) — للتجربة اللي بتختبر الاختراق فعلًا */
  roadPeds(limit) {
    const out = [];
    /* b679: كان بيسكان أول ٤٠ بس — بقى بيسكان كل المشاة في المدينة (limit افتراضي ٤٠٠) */
    for (let i = 0; i < this.count; i++) {
      const d = this.pedById(i);
      if (!d || !d.onRoad) continue;
      const pos = this.peds[i].loop.at(this.peds[i].t);
      out.push(Object.assign(d, { nx: +pos.nx.toFixed(3), nz: +pos.nz.toFixed(3) }));
      if (out.length >= (limit || 400)) break;
    }
    return out;
  }
  /* b448 QA: مواقع المشاة الظاهرين — أو مشّاي واحد بالفهرس */
  positionsForQA(only) {
    if (typeof only === 'number') { const one = this.pedById(only); return one ? [one] : null; }
    const out = [];
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      if (!p.visible) continue;
      const pos = p.loop.at(p.t);
      /* b676: الموقع اللي بيتقاس لازم يشمل خطوة التجنّب — قبل كده QA كان بيقرا موقع المسار
         والمشّاي متزحزح جانبًا، فالقياس يبان كأنه واقف في السكة. */
      const ox = p.offX || 0, oz = p.offZ || 0;
      out.push({ id: i, x: Math.round((pos.x + ox) * 10) / 10, z: Math.round((pos.z + oz) * 10) / 10, off: +Math.hypot(ox, oz).toFixed(2), scale: +(p.scale || 1).toFixed(2), slow: p.slow === undefined ? 1 : +p.slow.toFixed(2) });
      if (out.length >= 20) break;
    }
    return out;
  }

  update(dt, time, viewer, car) {
    const _t0 = performance.now();
    let pxPerM = 900;
    try {
      const cam = this.scene.activeCamera, eng = this.scene.getEngine();
      const h = eng.getRenderHeight() || 800;
      const fov = (cam && cam.fov) ? cam.fov : 0.8;
      pxPerM = h / (2 * Math.tan(fov / 2));
    } catch (e) {}
    let active = 0, avoiding = 0, dodging = 0;
    /* b676 (المالك/مينا): b673 كان بيوقف المشّاي في السكة فالعربية بتعدّي من جواه — العكس
       بالظبط. بقى المشّاي **بيخطو جانبًا** خارج عرض العربية (خطوة ~٢٫٦ م/ث، ١٫٧ م من خط
       سيرها) وهو لسه بيمشي (٧٥٪ من سرعته) — مش بيتجمّد. الاتجاه بيختار الناحية الأوسع
       (بعيد عن مركز الشارع) عشان مايخرجش جوّه حيطة. لو مفيش مشّاي في المسار مفيش أي
       تأثير على العربية. الفرملة اللي في main.js مش تصادم: مفيش كوليدر ولا دفع ولا ضرر —
       بس تخفيض سرعة لما حد يفضل جوّه مساحة العربية. */
    /* b724 (الواقعية #١): الحشد بيتبع اللاعب — المشّاي البعيد (أكتر من ٢٢٠م) بيتنقل لمسار
       قريب من العربية (٣٠–١٥٠م). العدد زي ما هو بالظبط، الكثافة بس بتزيد حيث اللاعب بيبص.
       من غير أي أصول جديدة ولا زيادة في الباندل. */
    this.relocT = (this.relocT || 0) + (dt || 0);
    if (car && this.loops && this.loops.length && this.relocT > 1.5) {
      this.relocT = 0;
      const near = [], nearCross = [];
      for (let li = 0; li < this.loops.length; li++) {
        const lp = this.loops[li];
        if (!lp || !lp.len) continue;
        const c = lp.at(lp.len * 0.5);
        const d = Math.hypot(c.x - car.x, c.z - car.z);
        /* b725: المسارات اللي قُدّام العربية بس — الكثافة كانت بتزيد حوالين اللاعب
           لكن ولا واحد في مجال النظر (قياس: ٢٠ مشّاي حواليه، ٠ قدامه). */
        const ahead = (typeof car.hx === 'number') ? ((c.x - car.x) * car.hx + (c.z - car.z) * car.hz) : d;
        if (d > 15 && d < 55 && ahead > 5) {   // b800: مخروط قدام العربية (١٥–٥٥ م)
          near.push(lp);
          /* b728 (المالك): المشّاي في المعبر بيقطع قدامك في وسط الكادر — واحد في
             المعبر بيساوي عشرة على الرصيف. بنرجّحهم في النقل. */
          if (lp.w && lp.d && Math.min(lp.w, lp.d) < 4) nearCross.push(lp);
        }
      }
      /* b804 (الإدارة): خانات على الرصيف قدام الكاميرا. المشّاي اللي بره ٥٥ م بيتنقل على
         مسار قصير (١٠ م) في خانة قدام العربية — ١٥–٣٠ م يمين وشمال الرصيف — فالمشّاي
         بيمشي على المسار ويرجع بطبيعته (مش تمثال واقف). الخانات بتتبني من جديد لما
         العربية تتحرك ١٢ م أو تلف ٠٫٣٥ راديان. */
      const hxS = (typeof car.hx === 'number') ? car.hx : 0;
      const hzS = (typeof car.hz === 'number') ? car.hz : 1;
      const hAng = Math.atan2(hxS, hzS);
      const movedFar = !this._slotAt || Math.hypot(car.x - this._slotAt.x, car.z - this._slotAt.z) > 12;
      const turnedFar = !this._slotAt || Math.abs(Math.atan2(Math.sin(hAng - this._slotAt.h), Math.cos(hAng - this._slotAt.h))) > 0.35;
      if (movedFar || turnedFar) {
        const slots = [];
        const pxS = -hzS, pzS = hxS;
        for (const dist of [15, 20, 25, 30]) {
          for (const side of [1, -1]) {
            for (const lat of [9.5, 13]) {
              const cx = car.x + hxS * dist + pxS * side * lat;
              const cz = car.z + hzS * dist + pzS * side * lat;
              const ax = cx - hxS * 5, az = cz - hzS * 5, bx = cx + hxS * 5, bz = cz + hzS * 5;
              const lp = Math.abs(ax - bx) >= Math.abs(az - bz)
                ? makeLoop(Math.min(ax, bx), az, Math.max(ax, bx), az + 2.4)
                : makeLoop(ax, Math.min(az, bz), ax + 2.4, Math.max(az, bz));
              slots.push({ loop: lp, x: cx, z: cz });
            }
          }
        }
        this._slots = slots;
        this._slotAt = { x: car.x, z: car.z, h: hAng };
      }
      if (this._slots && this._slots.length) {
        /* b805: سقف بشري — لو فيه ٢٦ مشّاي في ٤٥ م حوالين العربية مفيش نقل خالص.
           من غيره العدد بيزيد لحد ما المثلثات تقرب السقف (١٨٩ ألف). */
        let nearN = 0;
        for (let i = 0; i < this.count; i++) {
          const h = this.peds[i].loop.at(this.peds[i].t);
          if (Math.hypot(h.x - car.x, h.z - car.z) < 45) nearN++;
        }
        let moved = 0;
        if (nearN >= 26) { this.relocated = 0; }   // b806: ممنوع return هنا — كان بيوقف تحديث كل المشاة في الفريم
        else {
        for (let i = 0; i < this.count && moved < 8; i++) {
          const p = this.peds[i];
          const h = p.loop.at(p.t);
          if (Math.hypot(h.x - car.x, h.z - car.z) < 55) continue;
          const s = this._slots[(moved + (this._slotPick || 0)) % this._slots.length];
          p.loop = s.loop;
          p.t = Math.random() * s.loop.len;
          p.offX = 0; p.offZ = 0; p.dodging = false;
          moved++;
        }
        this._slotPick = ((this._slotPick || 0) + moved) % this._slots.length;
        this.relocated = moved;
        }
      }
    }
    const carOn = !!(car && car.speed > 1.0 && typeof car.hx === 'number');
    this.inCar = null;
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      const here = p.loop.at(p.t);
      let slow = 1, isDodge = false;
      let offX = p.offX || 0, offZ = p.offZ || 0;
      if (carOn) {
        const rx = here.x + offX - car.x, rz = here.z + offZ - car.z;
        const fwd = rx * car.hx + rz * car.hz;          // على خط سير العربية
        const lat = -rx * car.hz + rz * car.hx;         // جانب خط السير
        if (fwd > -2.6 && fwd < 9 && Math.abs(lat) < 2.8) {
          const aw = awayFromRoad(here.x, here.z);
          const awLat = -aw.x * car.hz + aw.z * car.hx;
          const side = awLat >= 0 ? 1 : -1;
          const target = side * 1.7;
          if (Math.abs(lat) < Math.abs(target)) {
            const need = target - lat;
            const step = Math.min(Math.abs(need), 2.6 * dt) * (need >= 0 ? 1 : -1);
            offX += -car.hz * step; offZ += car.hx * step;
            isDodge = true; slow = 0.75;
          }
        }
        // حد أدنى للمسافة بين مركز العربية ومركز المشّاي (بعد الإزاحة)
        const ddx = here.x + offX - car.x, ddz = here.z + offZ - car.z;
        const dd = Math.hypot(ddx, ddz);
        if (dd < 2.6) {
          const f2 = ddx * car.hx + ddz * car.hz, l2 = -ddx * car.hz + ddz * car.hx;
          if (Math.abs(l2) < 1.1 && f2 > -2.4 && f2 < 2.4 && (!this.inCar || dd < this.inCar.d)) this.inCar = { d: dd, fwd: f2, lat: l2, i };
        }
      }
      if (!isDodge && (offX !== 0 || offZ !== 0)) {
        const L = Math.hypot(offX, offZ), back = Math.min(L, 0.9 * dt);
        offX -= (offX / L) * back; offZ -= (offZ / L) * back;
        if (Math.abs(offX) < 1e-4) offX = 0;
        if (Math.abs(offZ) < 1e-4) offZ = 0;
      }
      p.offX = offX; p.offZ = offZ; p.slow = slow; p.dodging = isDodge;
      if (isDodge) dodging++;
      /* b676: «بيتفادى» = بيتحرك فعلًا. الواقف مش بيتحسب. */
      if (isDodge && Math.hypot(offX, offZ) > 0.002) avoiding++;
      p.t += p.speed * slow * dt;
      if (p.t > p.loop.len) p.t -= p.loop.len;
      const pos = p.loop.at(p.t);
      pos.x += offX; pos.z += offZ;
      const d2 = viewer ? (pos.x - viewer.x) ** 2 + (pos.z - viewer.z) ** 2 : 0;
      const near = !viewer || d2 <= 70 ** 2;
      p._d2 = d2; p._x = pos.x; p._z = pos.z;
      /* b572 (المالك): ميزانية المثلثات — من 20 متر وطالع المشّاي بيخسر القطع اللي مش
         بتتشاف على المسافة (شعر، رقبة، حوض، إيدين، سواعد، نعل). الشكل على البعد
         بيفضل مقروء (جسم + راس + فخدين + سمانتين + حذاء) والتكلفة بتقل. */
      /* b620 (المالك): تلات مستويات بدل اتنين.
         0) لحد ١٤ م: الميش الكامل (٢١ جزء)
         1) ١٤–٤٠ م: الجسم الأساسي بس (بدون شعر/رقبة/حوض/إيدين/سواعد/نعل)
         2) أبعد من ٤٠ م: صندوق واحد ١٢ مثلث */
      /* b622 (المالك): المستوى بيتحدد من حجم المشّاي على الشاشة بالبكسل (من الـfov
         وارتفاع الرندر)، مش من رقم متر ثابت: >٩٠ بكسل كامل · ٨–٩٠ متوسط ·
         أقل من ٨ بكسل صندوق. */
      /* b787: العتبات كانت ٩٠ و٨ بكسل — والمستوى الخفيف (صندوق) محتاج ٨ بكسل يعني
         ~١٣٩م، والمدى المرئي ٧٠م بس، فالصندوق كان مستحيل يظهر أصلاً وكل المشاة
         المرئيين (٨٢ مشّاي) كانوا على المستوى المتوسط (٤٦٢ مثلث للمشّاي).
         العتبات بقت على اللي بيتشاف فعلاً: كامل لحد ~١٠م، متوسط لحد ~٣٧م، صندوق بعدها.
         وفيه هيتيريسيس ٢٥٪ عشان المشّاي مايرفرفش بين مستويين وهو بيتحرك. */
      let tier = 0;
      if (this._forceTier != null) { tier = this._forceTier; }
      else if (viewer) {
        const px = pxPerM * 1.7 * p.scale / (Math.sqrt(d2) || 1);
        const prev = p.lod;
        /* b799 (مينا/الإدارة): الصندوق (المستوى الخفيف) كان بيبدأ عند ~٦٢ م، فالمشّاي
           اللي على ٦٢–٧٠ م كان بيبقى صندوق صغير مش بيتشاف — الشارع بيبان فاضي.
           الصندوق بقى للحالات اللي بره المدى المرئي (px < 12 ≈ ١٢٤ م)، وجوّه الـ٧٠ م
           المشّاي إما كامل أو متوسط. */
        if (prev === 0) tier = px > 88 ? 0 : 1;
        else if (prev === 2) tier = px > 18 ? 1 : 2;
        else tier = px > 118 ? 0 : (px > 12 ? 1 : 2);
      }
      if (near !== p.visible || tier !== p.lod) {
        p.visible = near; p.lod = tier;
        for (const k in this.inst) {
          const inst = this.inst[k][i];
          if (!inst) continue;
          let on = false;
          if (near && p.hero) on = (k === 'blob');   // b808: جسم الموديل الحقيقي بدل المجسمات
          else if (near) {
            if (k === 'blob') on = true;
            else if (tier === 2) on = (k === 'proxy');
            else if (tier === 1) {
              if (k === 'torsoLo' || k === 'headLo') on = true;
              else if (k === 'torso' || k === 'head' || k === 'proxy') on = false;
              else on = !LOD_DROP.has(k);
            } else {
              on = (k !== 'proxy' && k !== 'torsoLo' && k !== 'headLo');
            }
          }
          inst.setEnabled(on);
        }
      }
      if (!near) continue;
      active++;

      const heading = Math.atan2(pos.nx, pos.nz);
      const sinH = Math.sin(heading), cosH = Math.cos(heading);
      const sc = p.scale, y0 = surfaceY(pos.x, pos.z);
      p._h = heading; p._sp = p.speed * slow; p._y = y0;
      const put = (mesh, lx, ly, lz, rx, rz, sx, sy, sz) => {
        const wx = lx * cosH + lz * sinH;
        const wz = -lx * sinH + lz * cosH;
        mesh.position.set(pos.x + wx, y0 + ly, pos.z + wz);
        mesh.rotation.set(rx, heading, rz || 0);
        mesh.scaling.set(sc * (sx || 1), sc * (sy || 1), sc * (sz || 1));
      };
      if (p.lod === 2) {
        // البعيد: صندوق واحد على مسار المشي + ظله — مفيش حساب أطراف
        const px = this.inst.proxy[i];
        if (px) { px.position.set(pos.x, y0 + 0.475 * sc, pos.z); px.rotation.set(0, heading, 0); px.scaling.set(sc, sc, sc); }
        const blf = this.inst.blob[i];
        if (blf) { blf.position.set(pos.x, y0 + 0.008, pos.z); blf.rotation.set(0, 0, 0); blf.scaling.set(sc, 1, sc); }
        continue;
      }
      /* b673: المشية بتتجمّد مع الوقوف (مع رعشة خفيفة ٣٠٪ بدل تمثال واقف) */
      if (p.gph === undefined) p.gph = p.phase;
      p.gph += p.gaitW * (slow < 0.3 ? 0.3 : slow) * dt;
      const ph = p.gph;
      const s1 = Math.sin(ph), s2 = Math.sin(ph + Math.PI);
      /* b569 (مينا): بعد ما الـbob اتشال من الرجل في b562 ظهرت مشكلتين في القياس:
         ١٣ مشّاي من ٧٦ نعله غاطس 1.8–3.0 سنتي، و٢٢ طافيين 1.1–1.4 سنتي، وواحد نعله
         بينزل 3 سنتي تحت السطح في جزء من المشية. السببين:
         (أ) الرجل بتقصر لما تتثني (cos) فالحوض الثابت بيخلّي النعل يطفو،
         (ب) النعل بيتلف مع الرجل فكرفه بينزل تحت الأرض.
         الحل: نحسب الرجلين الأول، ننزّل الحوض على أطول رجل ساندة (فأوطى نعل يلمس الأرض
         بالظبط)، ونرفع الحذاء بقدر ميله عشان الكرف مينزلش تحت السطح. */
      const legs = [0, 1].map((side) => {
        const s = side ? s2 : s1;
        const lph = side ? ph + Math.PI : ph;
        const a1 = HIP_SWING * s;
        const a2 = KNEE_BEND * Math.max(0, Math.sin(lph + 1.15));
        const a12 = a1 + a2;
        const reach = THIGH_L * Math.cos(a1) + SHIN_L * Math.cos(a12);
        return { s, a1, a2, a12, reach };
      });
      const ANKLE_Y = HIP_Y - THIGH_L - SHIN_L;   // 0.09 — الارتفاع اللي بيخلّي باطن النعل على الأرض
      const hipY = ANKLE_Y + Math.max(legs[0].reach, legs[1].reach);
      const shY = SHOULDER_Y + (hipY - HIP_Y);
      const lean = 0.05 + 0.018 * Math.sin(ph * 2);
      const dirY = (a) => -Math.cos(a), dirZ = (a) => -Math.sin(a);
      for (const side of [0, 1]) {
        const sgn = side ? 1 : -1;
        const L = legs[side];
        const s = L.s, a1 = L.a1, a2 = L.a2, a12 = L.a12;
        const tx = LEG_X * sgn;
        put(this.inst[side ? 'thighR' : 'thighL'][i], tx, hipY + (THIGH_L / 2) * dirY(a1), (THIGH_L / 2) * dirZ(a1), a1, 0, 1, 1, 1);
        const kY = hipY + THIGH_L * dirY(a1), kZ = THIGH_L * dirZ(a1);
        put(this.inst[side ? 'shinR' : 'shinL'][i], tx, kY + (SHIN_L / 2) * dirY(a12), kZ + (SHIN_L / 2) * dirZ(a12), a12, 0, 1, 1, 1);
        const aY = kY + SHIN_L * dirY(a12), aZ = kZ + SHIN_L * dirZ(a12);
        const footTilt = a12 * 0.35;
        /* b569: رفع بقدر ميل الحذاء — نص عمق النعل 0.0875 ونص سماكته 0.014 */
        const soleLift = 0.014 * Math.cos(footTilt) + 0.0875 * Math.abs(Math.sin(footTilt)) - 0.014;
        /* b559: الحذاء ملزوق في النعل، والإزاحة لقدام 30 مم عشان الكاحل يفضل متوصل بالسمانة. */
        put(this.inst[side ? 'footR' : 'footL'][i], tx, aY - 0.033 + soleLift, aZ + 0.030, footTilt, 0, 1, 1, 1);
        put(this.inst[side ? 'soleR' : 'soleL'][i], tx, aY - 0.076 + soleLift, aZ + 0.034, footTilt, 0, 1, 1, 1);
        // --- دراع: عضد + ساعد (كوع) + إيد
        const aA = -ARM_SWING * s;
        const aF = aA - ELBOW;
        const ax = ARM_X * sgn;
        const shY2 = shY + 0.015;   // b811: الكتف أعلى ١٥ مم فطرف العضد جوّه الجسم
        put(this.inst[side ? 'upperR' : 'upperL'][i], ax, shY2 + (UPPER_ARM / 2) * dirY(aA), (UPPER_ARM / 2) * dirZ(aA), aA, -0.05 * sgn, 1, 1, 1);
        const eY = shY2 + UPPER_ARM * dirY(aA), eZ = (UPPER_ARM / 2) * 2 * dirZ(aA);
        put(this.inst[side ? 'foreR' : 'foreL'][i], ax, eY + (FORE_ARM / 2) * dirY(aF), eZ + (FORE_ARM / 2) * dirZ(aF), aF, -0.03 * sgn, 1, 1, 1);
        const wY = eY + FORE_ARM * dirY(aF), wZ = eZ + FORE_ARM * dirZ(aF);
        put(this.inst[side ? 'handR' : 'handL'][i], ax, wY + 0.03 * dirY(aF), wZ + 0.03 * dirZ(aF), aF, 0, 1, 1, 1);
      }
      put(this.inst.hips[i], 0, hipY - 0.03, 0, lean * 0.4, 0, p.build, 1, p.build);
      put(this.inst.torso[i], 0, hipY + 0.24, 0.004, lean, 0, p.build, 1, p.build);
      put(this.inst.torsoLo[i], 0, hipY + 0.24, 0.004, lean, 0, p.build, 1, p.build);
      put(this.inst.neck[i], 0, hipY + 0.475, 0.004, lean * 0.5, 0, 1, 1, 1);
      put(this.inst.head[i], 0, hipY + 0.585, 0.008, -lean * 0.5, 0, 1, 1, 1);
      put(this.inst.headLo[i], 0, hipY + 0.585, 0.008, -lean * 0.5, 0, 1, 1, 1);
      put(this.inst.hair[i], 0, hipY + 0.60, -0.012, -lean * 0.5, 0, 1, 1, 1);
      // الظل على السطح اللي واقف عليه (كان مدفون ١٫٥ سم تحت الرصيف)
      const bl = this.inst.blob[i];
      bl.position.set(pos.x, y0 + 0.008, pos.z);
      bl.rotation.set(0, 0, 0);
      bl.scaling.set(sc, 1, sc);
    }
    this.active = active;
    this.avoiding = avoiding;
    this.dodging = dodging;
    try { this.heroPass(viewer); } catch (e) {}
    if (!this._ms) this._ms = [];
    this._ms.push(performance.now() - _t0);
    if (this._ms.length >= 60) {
      this.msAvg = this._ms.reduce((a, b) => a + b, 0) / this._ms.length;
      this._ms.length = 0;
    }
  }
  /* متوسط تكلفة update على ٦٠ فريم بالمللي — للقياس مش للعب */
  /* b808/b811: الموديل الحقيقي لأقرب ٦ مشّاة قدام الكاميرا (٢٠ م أو أقل).
     اللي بياخد موديل حقيقي بيتشال جسمه المجسم كله ما عدا الظل. */
  heroPass(viewer) {
    if (!viewer) { for (const h of this.heroes) { try { h.show(false); } catch (e) {} } return; }
    let fx = 0, fz = -1;
    try {
      const cam = this.scene.activeCamera;
      if (cam) { const d = cam.getForwardRay(1).direction; const L = Math.hypot(d.x, d.z) || 1; fx = d.x / L; fz = d.z / L; }
    } catch (e) {}
    const lim = this.heroDist * this.heroDist;
    const cand = [];
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      if (p._d2 == null || p._d2 > lim || !p.visible) continue;
      const dx = p._x - viewer.x, dz = p._z - viewer.z, d = Math.sqrt(p._d2) || 1;
      if ((dx / d) * fx + (dz / d) * fz < 0.3) continue;   // قدام الكاميرا بس
      cand.push(p);
    }
    cand.sort((a, b) => a._d2 - b._d2);
    const want = cand.slice(0, this.heroMax);
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      if (p.hero && want.indexOf(p) < 0) { p.hero = false; p.lod = -1; }   // يرجع للمجسمات
    }
    for (let s = 0; s < want.length; s++) {
      const p = want[s];
      let h = this.heroes[s];
      if (!h) { h = humanActor(this.scene, { independent: true }); this.heroes[s] = h; }
      if (h._ped !== p) {
        h._ped = p;
        try { h.tone(p.idx); } catch (e) {}
        p.hero = true; p.lod = -1;
      }
      try {
        h.root.position.set(p._x, p._y, p._z);
        h.root.rotation.y = p._h;
        h.root.scaling.set(p.scale, p.scale, p.scale);
        h.show(true);
        h.play('walk', Math.min(1.9, Math.max(0.5, (p._sp || 1.2) / 1.55)));
      } catch (e) {}
    }
    for (let s = want.length; s < this.heroes.length; s++) { try { this.heroes[s].show(false); this.heroes[s]._ped = null; } catch (e) {} }
    this.heroOn = want.length;
  }
  /* b676 QA: حالات التجنّب + هل فيه حد جوّه مساحة العربية (للقياس مش للعب) */
  avoidStats() {
    let maxOff = 0, dodgeN = 0;
    for (let i = 0; i < this.count; i++) {
      const p = this.peds[i];
      const o = Math.hypot(p.offX || 0, p.offZ || 0);
      if (o > maxOff) maxOff = o;
      if (p.dodging) dodgeN++;
    }
    return { count: this.count, active: this.active || 0, avoiding: this.avoiding || 0, dodging: dodgeN, maxDodgeM: +maxOff.toFixed(2) };
  }
  /* b676: أقرب مشّاي جوّه مساحة العربية (أو null) — main.js بيستخدمها للفرملة */
  carHit() { return this.inCar || null; }
  costMs() {
    if (this.msAvg !== undefined) return +this.msAvg.toFixed(3);
    if (this._ms && this._ms.length) return { partial: +(this._ms.reduce((a, b) => a + b, 0) / this._ms.length).toFixed(3), n: this._ms.length };
    return null;
  }
}

export function makeLoop(x0, z0, x1, z1) {
  const pts = [new Vector3(x0, 0, z0), new Vector3(x1, 0, z0), new Vector3(x1, 0, z1), new Vector3(x0, 0, z1)];
  const segs = []; let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const d = Vector3.Distance(a, b);
    segs.push({ a, b, d, start: len }); len += d;
  }
  return {
    len,
    /* b728: أبعاد المستطيل — المعبر بيتعرف بإن أضلاعه ضيقة (٢.٦م) */
    w: Math.abs(x1 - x0), d: Math.abs(z1 - z0),
    at(t) {
      t = ((t % len) + len) % len;
      for (const s of segs) {
        if (t <= s.start + s.d) {
          const f = (t - s.start) / s.d;
          return { x: s.a.x + (s.b.x - s.a.x) * f, z: s.a.z + (s.b.z - s.a.z) * f, nx: (s.b.x - s.a.x) / s.d, nz: (s.b.z - s.a.z) / s.d };
        }
      }
      return { x: pts[0].x, z: pts[0].z, nx: 1, nz: 0 };
    }
  };
}
