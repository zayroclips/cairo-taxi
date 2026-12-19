import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { modelUrl } from './character-asset.js';

// إزاحة دوران موديل الـglTF بالنسبة لاتجاه الحركة. كانت Math.PI فالعربيات
// القريبة كانت ماشية بقفاها (المالك لاحظها في اللعب) — الموديلات متجهة +Z زي الحركة.
const RIDER_Y=0.52;   // نفس ارتفاع الراكب في traffic.js
const DETAIL_YAW_OFFSET = 0;
/* b922: موديلات مرور CC0 خفيفة (٢٫٩–٣٫٩ ألف مثلث) من حزمة rally/street CC0
   (github.com/kayquer/rally-cars-low-poly-3d-models — رخصة CC0-1.0). الموديلات القديمة
   كانت ~٣٠ ألف مثلث للعربية، فمكنش ينفع تشتغل على الموبايل. التوك توك والموتوسيكل
   والباص لسه على الموديل المدمج (مفيش مقابل خفيف ليهم). */
const TYPES={fiat:'cc0-coupe',lada:'cc0-coupe',hatch:'cc0-hatch',taxi:'cc0-taxi',taxired:'cc0-taxi',bus:'cc0-bus',micro:null,truck:null,deliverybike:null,tuk:null};
export function createTrafficAssets(scene,compact){
  const requests=new Map(), states=new Map(), redBases=new WeakMap();
  let until=0;
  function load(slug){
    if(!requests.has(slug)) requests.set(slug,LoadAssetContainerAsync(modelUrl(slug+'-lod.glb'),scene).then(c=>{
      const mesh=c.meshes.find(m=>m.getTotalVertices()>0);
      if(!mesh)return null;
      // Clone into the scene: the template stays hidden but its instances render.
      const base=mesh.clone('trafficGLB:'+slug,null,true);base.parent=null;base.rotationQuaternion=null;base.rotation.set(0,0,0);base.position.set(0,0,0);base.scaling.set(1,1,1);
      base.computeWorldMatrix(true);const bounds=base.getBoundingInfo().boundingBox;
      const min=bounds.minimum.clone(), max=bounds.maximum.clone();
      base.isVisible=false;base.isPickable=false;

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
      return {base,min,max,zLo,zHi,heightLowZ:+hMinZ.toFixed(2),heightHighZ:+hMaxZ.toFixed(2)};
    }).catch(e=>{console.warn('Traffic asset did not load:',slug,e.message);return null;}));
    return requests.get(slug);
  }
  function attach(car){
    const slug=TYPES[car.model];if(!slug||states.has(car))return;
    const r={mesh:null};states.set(car,r);
    load(slug).then(g=>{
      if(!g)return;
      let template=g.base;
      if(car.model==='taxired'){
        if(!redBases.has(template)){
          const red=template.clone('trafficGLB:redTaxi',null,true);
          red.isVisible=false;red.material=template.material.clone('redTaxiPaint');
          red.material.albedoColor=Color3.FromHexString('#be574e');redBases.set(template,red);
        }
        template=redBases.get(template);
      }
      const node=template.createInstance('trafficDetail:'+car.model+':'+car.node.name);node.rotationQuaternion=null;node.isPickable=false;node.isVisible=true;node.visibility=1;
      const min=g.min,max=g.max,s=car.spec;
      r.geo={slug,zLo:g.zLo,zHi:g.zHi,heightLowZ:g.heightLowZ,heightHighZ:g.heightHighZ,
        length:+(max.z-min.z).toFixed(2),width:+(max.x-min.x).toFixed(2),height:+(max.y-min.y).toFixed(2)};
      node.scaling.set(s.width/(max.x-min.x),Math.min(s.height,3.2)/(max.y-min.y),s.length/(max.z-min.z));
      r.baseY=0.018-min.y*node.scaling.y;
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
    /* b925: طبقة الموديلات الواقعية مقفولة على اللاعبين لحد ما موديلات المدينة تتظبط
       (اتجاه/نسب). الفحص بيشغّلها بـ?trafdetail=1. */
    try { if (!(new URLSearchParams(location.search).has('trafdetail'))) return; } catch (e) { return; }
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
      const R = compact ? 55 : 130, R2 = R * R;
      for (const c of cars) {
        if (!c.visible || states.has(c)) continue;
        const dx = c.node.position.x - p.x, dz = c.node.position.z - p.z;
        if (dx * dx + dz * dz < R2) attach(c);
      }
    }
    /* b918: الموديل الواقعي بيتشغّل لأقرب عدد محدود بس (الموبايل ٥ · الديسكتوب ٩)
       عشان المثلثات متولّعش. العربية بتحتفظ بموديلها للأبد، فاللي بيرجع بيبقى بنفس شكله. */
    const K = compact ? 4 : 6;   // b922: موديلات خفيفة — ٤ على الموبايل و٦ على الديسكتوب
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
