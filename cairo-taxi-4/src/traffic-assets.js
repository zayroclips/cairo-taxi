import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { modelUrl } from './character-asset.js';
import { loadGLB } from './glb-cache.js';

// إزاحة دوران موديل الـglTF بالنسبة لاتجاه الحركة. كانت Math.PI فالعربيات
// القريبة كانت ماشية بقفاها (المالك لاحظها في اللعب) — الموديلات متجهة +Z زي الحركة.
const RIDER_Y=0.52;   // نفس ارتفاع الراكب في traffic.js
const DETAIL_YAW_OFFSET = 0;
/* b922: موديلات مرور CC0 خفيفة (٢٫٩–٣٫٩ ألف مثلث) من حزمة rally/street CC0
   (github.com/kayquer/rally-cars-low-poly-3d-models — رخصة CC0-1.0). الموديلات القديمة
   كانت ~٣٠ ألف مثلث للعربية، فمكنش ينفع تشتغل على الموبايل. التوك توك والموتوسيكل
   والباص لسه على الموديل المدمج (مفيش مقابل خفيف ليهم). */
/* b931: موديلات المرور الحقيقية اللي كانت في المشروع من الأول (سيدان/هاتشباك/ميكروباص/
   تاكسي/نقل/أتوبيس) — نفس عالم تاكسي اللاعب. ميزانية المثلثات: عربيتين مفصّلتين
   بالكتير (٢ × ~٣٠ ألف + ٧٤ ألف أساس = ~١٣٤ ألف ≤ ١٥٠ ألف). */
/* b1007 (فريق المركبات): الأسطول كله بقى موديلات المشروع الأصلية — ميش واحد +
   مادة واحدة لكل مركبة (دراو كول واحد). الأطوال من المانيفست بالمتر. */
const TYPES={fiat:'fiat',lada:'lada',hatch:'teal-compact-hatchback',taxi:'taxi',taxired:'taxi',micro:'microbus',truck:'truck',bus:'bus',tuk:'tuktuk',deliverybike:'motorbike',
  /* b1248: ٦ أنواع جديدة من موديلات موجودة أصلاً (صفر موديلات جديدة) — تنويع الشارع المصرى. */
  camry:'camry',verna:'verna',bmw:'bmw',shahin:'shahin',mercedes1985:'mercedes1985',kei:'japanese-kei-truck'};
export function createTrafficAssets(scene,compact){
  const requests=new Map(), states=new Map(), redBases=new WeakMap();
  let until=0;
  function load(slug){
    if(!requests.has(slug)) requests.set(slug,loadGLB(scene,modelUrl(slug+'-lod.glb')).then(c=>{
      /* b926: الموديلات الجديدة فيها أكتر من ميش (كل مادة ميش لوحدها). قبل كده كنا
         بناخد أول ميش بس — فكان بيترسم جزء واحد من العربية ويبان كشريحة مسطحة.
         بنلحمهم في ميش واحد بمواده (multi-material) وبعدها نعمل نسخة. */
      /* b948: الحاوية بقت مشتركة مع تاكسي اللاعب (كاش GLB)، فلازم منلمسش ميشاتها
         الأصلية — بننسخها الأول وبعدها نلحم النسخ (اللحم بيفترض إنه بيملك المصادر). */
      const raw=c.meshes.filter(m=>m.getTotalVertices&&m.getTotalVertices()>0);
      if(!raw.length)return null;
      const srcs=raw.map(m=>m.clone(slug+':src',null,true));
      const mesh=srcs.length>1?(Mesh.MergeMeshes(srcs,true,true,undefined,false,true)||srcs[0]):srcs[0];
      // Clone into the scene: the template stays hidden but its instances render.
      const base=mesh.clone('trafficGLB:'+slug,null,true);
      /* b1084: نخبز التحويل فى الرؤوس قبل تصفير العقدة — التصفير الأعمى بيفصل
         الأجزاء (عجل الموتوسيكل / صندوق التوصيل). */
      try { if (base.bakeCurrentTransformIntoVertices) base.bakeCurrentTransformIntoVertices(); } catch(e) {}
      base.parent=null;base.rotationQuaternion=null;base.rotation.set(0,0,0);base.position.set(0,0,0);base.scaling.set(1,1,1);
      base.computeWorldMatrix(true);const bounds=base.getBoundingInfo().boundingBox;
      const min=bounds.minimum.clone(), max=bounds.maximum.clone();
      base.isVisible=false;base.isPickable=false;
      /* b949: مواد عربيات المرور تفضل PBR (بمابها) — كانت بتتحول Standard على الموبايل */
      try { const ms=Array.isArray(base.material)?base.material:[base.material]; for(const mm of ms){ if(mm) mm.metadata=Object.assign({},mm.metadata||{},{keepPBR:!!scene.environmentTexture}); } } catch(e) {}

      // شكل هندسي محايد: أعلى نقطة في كل طرف من المحور Z المحلي (الطرف الأقل
      // ارتفاعًا هو الكبوت/المقدمة في أغلب العربيات) — بيدي QA دليل من الميش
      // نفسه مش من مصفوفة الدوران
      let hMinZ = 0, hMaxZ = 0, zLo = Infinity, zHi = -Infinity;
      try {
        const pos = base.getVerticesData('position');
        if (pos && pos.length) {
          let lo = Infinity, hi = -Infinity;
          for (let i = 0; i < pos.length; i += 3) { const z = pos[i + 2]; if (z < lo) lo = z; if (z > hi) hi = z; }
          zLo = lo; zHi = hi;
          const band = (hi - lo) * 0.18;
          for (let i = 0; i < pos.length; i += 3) {
            const z = pos[i + 2], y = pos[i + 1];
            if (z <= lo + band && y > hMinZ) hMinZ = y;
            if (z >= hi - band && y > hMaxZ) hMaxZ = y;
          }
        }
      } catch (e) {}
      /* b929: نفس موديل تاكسي اللاعب كعربية ملاكي — بس بألوان المدينة. بنجهّز نسخة
         لكل لون مرة واحدة (بتشارك نفس الهندسة، فمفيش تكلفة ذاكرة تقريبًا) وبنلوّن
         **أكبر ميش فرعي** (البودي) بس، والإزاز والعجل بيفضلوا زي ما هم. */
      const PAINTS = ['#c94b3f', '#2f6f8f', '#d8d3c8', '#3f5d4a', '#7a6a52', '#1f2a33'];
      const variants = [];
      try {
        let bodyIdx = -1, bodyCount = -1;
        const subs = base.subMeshes || [];
        for (let i = 0; i < subs.length; i++) { const c = subs[i].indexCount || 0; if (c > bodyCount) { bodyCount = c; bodyIdx = i; } }
        if (subs.length < 2) throw 0;   // b1007: ميش واحد/مادة واحدة = متلوّنش العربية كلها بلون واحد
        for (let i = 0; i < PAINTS.length; i++) {
          const v = base.clone('trafficGLB:' + slug + ':' + i, null, true);
          try { if (v.bakeCurrentTransformIntoVertices) v.bakeCurrentTransformIntoVertices(); } catch (e) {}
          v.parent = null; v.rotationQuaternion = null; v.rotation.set(0, 0, 0); v.position.set(0, 0, 0); v.scaling.set(1, 1, 1);
          v.isVisible = false; v.isPickable = false;
          try {
            const sm = v.subMeshes && v.subMeshes[bodyIdx >= 0 ? bodyIdx : 0];
            const srcMat = sm && sm.material ? sm.material : v.material;
            if (srcMat && srcMat.clone) {
              const m2 = srcMat.clone('trafficPaint:' + slug + ':' + i);
              const col = Color3.FromHexString(PAINTS[i]);
              if (m2.albedoColor) m2.albedoColor = col; else if (m2.diffuseColor) m2.diffuseColor = col;
              if (sm) sm.material = m2; else v.material = m2;
            }
          } catch (e) {}
          variants.push(v);
        }
      } catch (e) {}
      return {base,variants,min,max,zLo,zHi,heightLowZ:+hMinZ.toFixed(2),heightHighZ:+hMaxZ.toFixed(2)};
    }).catch(e=>{console.warn('Traffic asset did not load:',slug,e.message);return null;}));
    return requests.get(slug);
  }
  function attach(car){
    const slug=TYPES[car.model];if(!slug||states.has(car))return;
    const r={mesh:null};states.set(car,r);
    load(slug).then(g=>{
      if(!g)return;
      /* b926: الموديلات الجديدة موادها جاهزة جوه الملف — مفيش تلوين فوقها.
         (صبغ التاكسي الأحمر كان بيستبدل مادة واحدة من عدة مواد فالعربية تطلع مسطحة.) */
      /* كل عربية بتاخد لون من نسخ الألوان (بدل ما كلهم يبقوا نفس اللون) */
      const vIdx = (parseInt(String(car.node && car.node.name || '').replace(/\D/g, ''), 10) || 0) % Math.max(1, (g.variants || []).length);
      const template = (g.variants && g.variants.length) ? g.variants[vIdx] : g.base;
      const node=template.createInstance('trafficDetail:'+car.model+':'+car.node.name);node.rotationQuaternion=null;node.isPickable=false;node.isVisible=true;node.visibility=1;
      const min=g.min,max=g.max,s=car.spec;
      r.geo={slug,zLo:g.zLo,zHi:g.zHi,heightLowZ:g.heightLowZ,heightHighZ:g.heightHighZ,
        length:+(max.z-min.z).toFixed(2),width:+(max.x-min.x).toFixed(2),height:+(max.y-min.y).toFixed(2)};
      /* b926 (الإدارة): التحجيم على **الطول الحقيقي** بس والنسب تتبع — مش كل محور لوحده.
         قبل كده كانت كل محور بيتحجّم بأبعاد من الكود، والموديلات الجديدة (متريق بوحدات
         تانية) كانت بتطلع شرايح مسطحة. والقعدة من أوطى نقطة في الموديل مش من مركزه. */
      const REAL_LEN = { fiat: 3.89, lada: 4.18, hatch: 4.2, taxi: 4.56, taxired: 4.56, micro: 4.87, truck: 6.45, bus: 11.16, deliverybike: 1.911, tuk: 2.37,
        camry: 4.88, verna: 4.30, bmw: 4.62, shahin: 4.00, mercedes1985: 4.75, kei: 3.40 };
      const realLen = REAL_LEN[car.model] || 4.5;
      const modelLen = Math.max(0.0001, max.z - min.z);
      const k = realLen / modelLen;
      node.scaling.set(k, k, k);
      r.baseY = 0.018 - min.y * k;
      node.setEnabled(false);r.mesh=node;
    });
  }
  /* b495 (المالك): «أشكال العربيات بتعمل ريفريش وبتتغير لوحدها» — السبب كان هنا.
     كل ٠٫٣ ثانية بنختار أقرب ٣ عربيات ونستبدل موديلها المدمج بموديل glTF مفصّل،
     والعربية اللي بتخرج من الـ٣ بترجع للموديل المدمج — يعني شكل ولون مختلفين
     لنفس العربية كل ما اللاعب يمشي ١٠ متر. الهوية بقت ثابتة: مفيش استبدال
     للموديل قريب من اللاعب. الموديل المدمج هو اللي بيفضل من أول ما تبان لحد
     ما تختفي، بنفس اللون اللي اتحدد لها وقت الخلق. */
  function update(cars,p,dt){
    /* b934: مفتاح فحص للمقارنة (A/B) — ?nomodels=1 بيرجّع مرور الموديل المدمج بالظبط
       زي قبل موديلات المرور، عشان نقيس الدراو كولز والمثلثات بنفس الهارنس. */
    try { if (new URLSearchParams(location.search).has('nomodels')) return; } catch (e) {}
    /* b918: الطبقة كانت مقفولة بـ`return;` من b495 لأن الموديل كان بيتبدّل للعربية
       اللي بتدخل وتخرج من نطاق «أقرب ٣»، فشكلها ولونها بيتغيّروا كل شوية.
       رجعت شغالة بهوية **ثابتة**: كل عربية بتاخد موديلها الواقعي **مرة واحدة** أول ما
       تقرب، ويفضل معاها طول عمرها — مفيش تبديل تاني. اللي بيتغيّر بس هو الإظهار
       (قريب = واقعي، بعيد = المدمج) بنفس العربية ونفس لونها. */

    until-=dt;
    if(until<=0){
      until=.3;
      /* b437 (أداء): الموديلات التفصيلية للعربيات كانت أغلى بند مثلثات في المشهد
         (٥٢ ألف مثلث لأربع عربيات). النطاق اتقصّر والعدد قلّ — العربية البعيدة
         بترجع للموديل المدمج اللي كان شغال أصلاً، ومفيش أي فرق في اللعب. */
      /* b918: مفيش «أقرب N» خلاص — أي عربية تدخل النطاق بتاخد موديلها مرة واحدة
         وتفضل بيه. النطاق أقصر على الموبايل عشان المثلثات. */
      /* b942: مفيش تحميل موديلات قبل أول فريم ولا قبل ٤ ث بعد الجاهزية — كانت
         بتاكل ١–٢ ميجا من شبكة اللاعب في نفس نافذة البوت. وموديل واحد كل ١٫٥ ث. */
      const _readyAt = window.__ct4ReadyAt || (window.__ct4Ready ? (window.__ct4ReadyAt = performance.now()) : 0);
      if (!_readyAt || performance.now() - _readyAt < 4000) return;
      const _now = performance.now();
      if (_now - (window.__ct4ModelGateAt || 0) < 450) return;
      const R = compact ? 55 : 130, R2 = R * R;
      for (const c of cars) {
        if (!c.visible || states.has(c)) continue;
        const dx = c.node.position.x - p.x, dz = c.node.position.z - p.z;
        if (dx * dx + dz * dz < R2) { attach(c); window.__ct4ModelGateAt = _now; break; }
      }
    }
    /* b918: الموديل الواقعي بيتشغّل لأقرب عدد محدود بس (الموبايل ٥ · الديسكتوب ٩)
       عشان المثلثات متولّعش. العربية بتحتفظ بموديلها للأبد، فاللي بيرجع بيبقى بنفس شكله. */
    /* b1093 (الإدارة): السقف كان ٢ — عربيتين GLB فى شارع كله صناديق، وده اللى
       خلّى الشارع يبان كرتون مهما حسّنا الموديلات. السقف بقى ٦ (موبايل ٤) والحد
       الأقصى ٨. الفاصل بين كل تبديل اتنزّل من ١٥٠٠ لـ٤٥٠ مللى عشان الشارع يتظبط
       فى ثانيتين مش ١٢. */
    const K = Math.max(0, Math.min(8, (window.__ct4DetailK === undefined ? 6 : (window.__ct4DetailK | 0))));   // b935: الدرجة ٣ بتنزّلها لواحد   // b922: موديلات خفيفة — ٤ على الموبايل و٦ على الديسكتوب
    const ranked = cars.filter(c => c.visible)
      .map(c => ({ c, d: (c.node.position.x - p.x) ** 2 + (c.node.position.z - p.z) ** 2 }))
      .sort((a, b) => a.d - b.d);
    const keep = new Set(ranked.slice(0, Math.round(K * 1.4)).map(o => o.c));
    const want = new Set(ranked.slice(0, K).map(o => o.c));
    for(const [c,s] of states){
      if(!s.mesh)continue;
      const on = want.has(c) || (s.on && keep.has(c));
      s.on = on;
      s.mesh.setEnabled(on);
      c.node.isVisible=!on;if(c.trimNode)c.trimNode.isVisible=!on;
      // الراكب لازم يقعد على ارتفاع السرج في الحالتين: العربية المدمجة (y=0) والموديل القريب (اللي بيتحرك لـbaseY)
      if(c.rider){c.rider.setEnabled(on);if(on){c.rider.position.set(c.node.position.x,RIDER_Y,c.node.position.z);c.rider.rotation.y=c.node.rotation.y;}}
      if(on){s.mesh.position.set(c.node.position.x,s.baseY,c.node.position.z);
        // اتجاه الموديل الجاهز (glTF) هو نفس اتجاه حركة العربية: الطريق كله
        // بيحسب الاتجاه من heading()، وأي إزاحة للموديل بتتحط هنا في مكان واحد بس
        s.mesh.rotation.y=c.node.rotation.y+DETAIL_YAW_OFFSET;}
    }
  }
  return {update,detailCount:()=>Array.from(states.values()).filter(s=>s.mesh?.isEnabled()).length,
    detailFor:(c)=>states.get(c)?.mesh||null,
    // فحص مستوى الموديل: مفيش عقد مسمّاة جوه الـglTF، فبنسجّل هندسة الميش
    // وإزاحة الدوران المطبقة عشان QA يحكم على الاتجاه من الاتنين مع بعض
    modelProbe:()=>{
      const out=new Map();
      for(const [c,r] of states){
        if(!r.geo||out.has(r.geo.slug))continue;
        const travel=c.axis==='x'?[c.dir,0]:[0,c.dir];
        const yaw=c.node.rotation.y+DETAIL_YAW_OFFSET;
        out.set(r.geo.slug,{...r.geo,yawOffsetDeg:Math.round(DETAIL_YAW_OFFSET*180/Math.PI),
          modelPlusZ:[+Math.sin(yaw).toFixed(3),+Math.cos(yaw).toFixed(3)],
          travel,plusZDot:+(Math.sin(yaw)*travel[0]+Math.cos(yaw)*travel[1]).toFixed(3),
          lowerEnd:(r.geo.heightLowZ<r.geo.heightHighZ?'-Z':'+Z')});
      }
      return Array.from(out.values());
    }};
}
