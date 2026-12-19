// الاقتصاد والضرر: بنزين + ضرر + كومبو + مخالفات اللجان والرادار + محطات بنزين وخدمة
// الأرقام منقولة من 3.1.0 (js/config.js + js/game.js) ومكتوبة من جديد على محرك 4.0
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { isEn, money, t } from './i18n.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';
import { boothTex } from './tex.js';
import { createStations } from './stations.js';
import { createVendors } from './vendors.js';
import { buildPoliceCar } from './vehicle/police-car.js';
import { buildOfficer } from './officer.js';

const CFG = {
  /* b408: القياس الحقيقي: ٠٫٣٪ في الدقيقة واقف و٠٫٩٪ وأنا ماشي — تانك بيكفّي ساعتين،
     فالمحطة والتحذير مالهمش لازمة في جلسة عادية. الرقم اتضاعف ٥ مرات:
     تانك ≈ ٤٥ دقيقة سواقة، والتحذير بيظهر في جلسة طويلة. */
  /* b411: المنحنى اتظبط على قياسين: تانك ≈ ٤٣ دقيقة عند ٣٠ كم/س و≈ ٢٢ دقيقة عند أقصى
     سرعة. الحد الثابت هو اللي بيرفع الاستهلاك، وميل السرعة رجع قريب من أصله لأن 0.6
     كان بيخنق عند ١٠٠+ كم/س (مينا قاست ٩–١١٪ في الدقيقة). */
  /* b430 (المالك): كان 0.17 ثابت + سرعة بس — يعني العربية بتاكل بنزين وهي واقفة، ومفيش
     أي علاقة بين الاستهلاك والدعس. بقى: بندرة صغيرة + دعس + سرعة. */
  /* b431 (المالك): «مش عايز اللاعب يحس بملل» — الاستهلاك بقى مرتبط بالدعس أساسًا،
     والتفيلة بتدوّر ~٣٨–٤٥ دقيقة لعب متواصل بدل ٢٠. */
  fuel: { idle: 0.002, perThrottle: 0.035, perSpeed: 0.012, price: 1.2 },
  repairFare: 0.5,   // b371: refuelRate/repairRate كانوا معرّفين ومش مستخدمين
  towPct: 0.25, towRefill: 25,   // فوق سقف تحذير البنزين (٢٠) بـ٥ نقط، فالتحذير مايطلعش في نفس لحظة الونش   // غرامة الونش ربع أجرة المشوار (كانت ٦٠% = عقوبة أقسى من التصليح)
  violFine: 60, radarWarn: 65, radarHit: 13, radarSpeed: 16.7,
  dmgStop: 0.6, dmgHeavy: 0.85,
  comboMax: 6, comboPct: 0.02   // بونص = نسبة من أجرة المشوار (2% لكل درجة، سقف 6 درجات = 12%)
};

function insideStreet(x, z) {
  for (const st of STREETS) {
    if (st.axis === 'z') { if (Math.abs(x - st.c) < st.w * 0.5 + 1.2 && z > st.from - 2 && z < st.to + 2) return true; }
    else { if (Math.abs(z - st.c) < st.w * 0.5 + 1.2 && x > st.from - 2 && x < st.to + 2) return true; }
  }
  return false;
}

// محطة/لجنة لازم تقف على الرصيف مش على الأسفلت: بنجرّب أوضاع على جانب الشارع
// وبنرفض أي نقطة واقعة جوه أي شارع تاني (تقاطعات)
function sideSpot(st, t, side) {
  const x = st.axis === 'z' ? st.c + side * (st.w * 0.5 + 2.4) : st.from + (st.to - st.from) * t;
  const z = st.axis === 'z' ? st.from + (st.to - st.from) * t : st.c + side * (st.w * 0.5 + 2.4);
  return { x, z };
}

function pickSpot(st, t, side) {
  const tries = [];
  for (const off of [2.4, 3.0, 1.8]) {
    for (const tt of [t, t + 0.06, t - 0.06, t + 0.12, t - 0.12]) {
      const x = st.axis === 'z' ? st.c + side * (st.w * 0.5 + off) : st.from + (st.to - st.from) * tt;
      const z = st.axis === 'z' ? st.from + (st.to - st.from) * tt : st.c + side * (st.w * 0.5 + off);
      tries.push({ x, z });
    }
  }
  for (const p of tries) if (!insideStreet(p.x, p.z)) return p;
  return sideSpot(st, t, side);
}

export function createEconomy(scene, taxi, hud, jobs, opts) {
  let solidN = 0;
  const E = { fuel: 100, dmg: 0, combo: 0, viols: 0, spent: 0, refuels: 0, repairs: 0, towed: 0, svc: 0, freeDone: false, towT: 0 };
  // حفظ البنزين والضرر والكومبو: كان كل حاجة بترجع من الأول مع كل تحديث للصفحة.
  // مفتاح بإصدار (v) عشان أي تغيير في الشكل يقدر يتجاهل القديم بدل ما يقرأ أرقام غلط.
  const ECO_KEY = 'ct4.eco.v1';
  const loadEco = () => {
    try {
      const j = JSON.parse(localStorage.getItem(ECO_KEY) || 'null');
      if (!j || j.v !== 1) return;
      if (isFinite(j.fuel)) E.fuel = Math.max(0, Math.min(100, j.fuel));
      /* b815 (الإدارة): الضرر بيترجع من التخزين زي ما هو — b320 كان بيصفّره فالعربية
         بترجع سليمة بعد الريلود والورشة بتاخد فلوس على ضرر مش موجود.
         رسالة «اتضررت» وقت التحميل بتتمنع تحت (loadToastOff) مش بتصفير الضرر. */
      if (isFinite(j.dmg)) E.dmg = Math.max(0, Math.min(1, j.dmg));
      if (isFinite(j.combo)) E.combo = Math.max(0, Math.min(CFG.comboMax, j.combo | 0));
      if (typeof j.freeDone === 'boolean') E.freeDone = j.freeDone;   // التفويلة المجانية مرة واحدة للاعب، مش كل refresh
    } catch (e) {}
  };
  const saveEco = () => {
    try { localStorage.setItem(ECO_KEY, JSON.stringify({ v: 1, fuel: Math.round(E.fuel * 10) / 10, dmg: Math.round(E.dmg * 100) / 100, combo: E.combo, freeDone: E.freeDone })); } catch (e) {}
  };
  loadEco();
  // تحذير البنزين: كان بينزل من ١٠٠ لصفر من غير أي إشارة على الشاشة
  const fuelWarned = { 20: false, 10: false };
  let lastTrips = jobs ? jobs.state().trips : 0, comboHook = false;
  let violTrip = false, deadT = 0, hudAcc = 0, saveAcc = 0;   // b371: عدّاد حفظ منفصل عن الـHUD
  let stationHudAt = 0, stationHudKey = null;                  // b371: خنق رسم لوحة المحطة
  let hintFuel = false, hintDmg = false, warnFuel = false, warnDmg = false;

  const matLit = (hex, tex) => {
    const m = new StandardMaterial('eco_' + hex + (tex ? '_t' : ''), scene);
    m.diffuseColor = Color3.FromHexString(hex);
    if (tex) { m.diffuseTexture = tex; m.emissiveTexture = tex; m.emissiveColor = new Color3(0.22, 0.22, 0.22); }
    return m;
  };
  const matGlow = (hex) => {
    const m = new StandardMaterial('ecog_' + hex, scene);
    m.emissiveColor = Color3.FromHexString(hex); m.diffuseColor = new Color3(0, 0, 0); m.disableLighting = true; return m;
  };

  // ---------- محطات البنزين ----------
  // الشكل في src/stations.js: ٣ محطات بشكل مصري حقيقي (من صور لمحطات في مصر)،
  // الهيكل كله ميش واحد + أطلس لافتات لكل ماركة → 5 draw calls بدل 51.
  const stationSpots = [];
  const sIdx = [1, 6, 11];
  for (let i = 0; i < sIdx.length; i++) {
    const st = STREETS[sIdx[i] % STREETS.length];
    const side = i % 2 ? 1 : -1;
    const t = 0.32 + 0.18 * i;
    const along = st.from + (st.to - st.from) * t;
    /* b345: التلات محطات على حرف الشارع بالظبط. اتنين منهم (٠ و٢) كانوا متمركزين
       w*0.5 − ١ متر، يعني **جوّه الأسفلت**، والبلاطة نص عمقها ٤٫٥م فكانت داخلة ~٥٫٥م في
       الشارع — ده اللي المالك شافه «بنزينة في نص الشارع». نفس الإزاحة المعتمدة لمحطة WAQOOD. */
    const off = side * (st.w * 0.5 + 4.55);
    const x = st.axis === 'z' ? st.c + off : along;
    const z = st.axis === 'z' ? along : st.c + off;
    // +Z المحلي لازم يبص على الشارع عشان الكنوبي واللافتات تبان من الطريق
    const yaw = st.axis === 'z' ? -side * Math.PI / 2 : (side > 0 ? Math.PI : 0);
    stationSpots.push({ x, z, yaw });
  }
  const stationBuild = createStations(scene, stationSpots, {
    RAPIER: opts && opts.RAPIER, world: opts && opts.world, colliderNames: opts && opts.colliderNames, clipRect: opts && opts.clipRect
  });
  solidN += stationBuild.solidN;
  const stations = stationBuild.list.map((s) => ({ x: s.x, z: s.z, yaw: s.yaw }));
  let nearestStationDist = null;   // b454: مسافة أقرب محطة — بيعرضها الهود لما البنزين يقل
  /* b683 (المالك): وقت آخر تحذير بنزين. الهود بيستخدمه عشان يخفي «أقرب محطة» من الشيب
     وقت التحذير بدل ما يعتمد على حالة التوستات (اللي بتفشل لو التوست اتلغى أو اتمدد). */
  let lastFuelWarnAt = -1e9;
  // ---------- باعة الشارع + موتوسيكلات الدليفري ----------
  const vendorBuild = createVendors(scene, {
    RAPIER: opts && opts.RAPIER, world: opts && opts.world, colliderNames: opts && opts.colliderNames
  });
  solidN += vendorBuild.solidN;

  // The same measured-speed rule feeds gameplay and the read-only QA probe.
  const radarViolation=(distance,speed,cooldown)=>distance<=CFG.radarHit&&speed>CFG.radarSpeed&&cooldown<=0;
  // الرادار بيحاسب حارة واحدة بس (حارة اللجنة) واتجاه واحد بس (نفس اتجاه اللجنة).
  // الحارة التانية — اللي جاية في وش اللاعب — مبتتحاسبش خالص مهما كانت سرعتها.
  const radarGate=(c,px,pz,vx,vz)=>{
    const lateral=c.axis==='z'?px-c.laneCenter:pz-c.laneCenter;
    const sp=Math.hypot(vx,vz);
    const dot=sp>0.5?(vx*c.hx+vz*c.hz)/sp:0;
    // نص عرض الحارة: من خط الرصيف لخط المنتصف بالظبط — مش عرض الشارع كله
    const sameLane=Math.abs(lateral)<=c.laneW/2;
    const sameDirection=dot>0.5;
    return {lateral,dot,sameLane,sameDirection,eligible:sameLane&&sameDirection};
  };
  // ---------- لجان/رادار ----------
  const committees = [];
  const boothSkin = boothTex(scene, 256);
  const cIdx = [3, 8, 14];
  for (let i = 0; i < cIdx.length; i++) {
    const st = STREETS[cIdx[i] % STREETS.length];
    // اللجنة بتقف على حرف الأسفلت جوه الشارع: مضمونة إنها مش جوه مبنى ومش بعيدة عن الطريق
    const side = i % 2 ? -1 : 1;
    const tt = 0.55 - 0.15 * i;
    const p = st.axis === 'z'
      ? { x: st.c + side * (st.w * 0.5 - 1.4), z: st.from + (st.to - st.from) * tt }
      : { x: st.from + (st.to - st.from) * tt, z: st.c + side * (st.w * 0.5 - 1.4) };
    /* b471 (المالك): الكشك كان واقف في نص الحارة وبيقرا كشك سادد الطريق — اتشال.
       اللجنة بقت عربية بوليس + ظابط + أقماع بس، وبسّها بتضيّق الطريق مش بتسدّه. */
    const lamp = MeshBuilder.CreateSphere('cmLamp' + i, { diameter: 0.3, segments: 8 }, scene);
    lamp.position.set(p.x + (st.axis === 'z' ? side : 0) * 3.4, 1.5, p.z + (st.axis === 'x' ? side : 0) * 3.4);
    lamp.material = matGlow('#ff3b3b'); lamp.isPickable = false;
    /* b478 (المالك): كان فيه ٣ أقماع بتتحط على p.x بالظبط — يعني في نص الحارة،
       واحد منهم كان بيسدّ الطريق. اتشالوا؛ أقماع اللجنة هي صف الـ٩ اللي على
       حرف الأسفلت (تحت)، ودي اللي بتضيّق الطريق من غير ما تسدّه. */
    // الحارة اللي اللجنة بتراقبها: الحارة الملاصقة للرصيف اللي واقفة عليه،
    // واتجاهها هو اتجاه سير الحارة دي (اللجنة بتراقب اللي ماشي معاها بس)
    const laneW = st.w / 2;                        // الشارع حارتين، فالحارة نص عرضه
    const laneCenter = st.c + side * (st.w / 4);
    const laneDir = st.axis === 'z' ? -side : side;
    // علامة أرضية خفيفة على أسفلت الحارة اللي الرادار بيغطيها بس: خط رفيع +
    // عتبة عند اللجنة. نفس هندسة الحارة اللي الفحص بيستخدمها، فاللي شايفه هو اللي بيتحاسب.
    const markMat = new StandardMaterial('cmMark' + i, scene);
    markMat.disableLighting = true; markMat.emissiveColor = Color3.FromHexString('#ffb43c');
    markMat.diffuseColor = new Color3(0, 0, 0); markMat.alpha = 0.42; markMat.backFaceCulling = false;
    const laneLen = 44;
    const line = MeshBuilder.CreateBox('cmLaneLine' + i, { width: st.axis === 'z' ? 0.5 : laneLen, height: 0.02, depth: st.axis === 'z' ? laneLen : 0.5 }, scene);
    line.material = markMat; line.isPickable = false;
    line.position.set(st.axis === 'z' ? laneCenter : p.x - laneDir * laneLen / 2, 0.06,
      st.axis === 'z' ? p.z - laneDir * laneLen / 2 : laneCenter);
    const gate = MeshBuilder.CreateBox('cmLaneGate' + i, { width: st.axis === 'z' ? st.w / 2 : 0.6, height: 0.02, depth: st.axis === 'z' ? 0.6 : st.w / 2 }, scene);
    gate.material = markMat; gate.isPickable = false;
    gate.position.set(st.axis === 'z' ? laneCenter : p.x, 0.06, st.axis === 'z' ? p.z : laneCenter);
    /* b468 (المالك): اللجنة لازم تبان لجنة مصرية حقيقية — عربية بوليس بيضاء بشريط أسود
       وبار ضوء على السقف، ظابط واقف بزيه (قميص أبيض + بنطلون كحلي + كاب)، وأقماع
       بعجلتين بيضاء على الطريق. كله صناديق وأسطوانات — صفر تكستشر جديد وصفر موديل. */
    try {
      const cx = p.x, cz = p.z;
      const along = st.axis === 'z' ? { x: 0, z: 1 } : { x: 1, z: 0 };   // اتجاه الشارع
      const outX = st.axis === 'z' ? side : 0, outZ = st.axis === 'z' ? 0 : side;  // ناحية الأسفلت
      const yaw = st.axis === 'z' ? Math.PI / 2 : 0;

      // ---------- عربية البوليس: نفس مولّد جسم التاكسي، ألوان بوليس ----------
      const police = [];
      /* b475 (المالك): العربية كانت مايلة ٩٠° وداخلة في الرصيف. ميش التاكسي طوله
         على محور Z، فالشارع اللي محوره Z بياخد دوران ٠ مش ٩٠. والحافة على
         حرف الأسفلت جوه الشارع (٢٫٢م) مش على الرصيف (٣٫٦م). */
      const pc = buildPoliceCar(scene, {
        x: cx + along.x * 2.0 + outX * 2.2,
        z: cz + along.z * 2.0 + outZ * 2.2,
        yaw: yaw - Math.PI / 2,
      }, { text: isEn() ? 'POLICE' : 'شرطة' });
      police.push(pc.root);

      // ---------- ظابط المرور: مولّد المشاة الحقيقي (humanActor) بلبس بوليس ----------
      /* b482 (المالك/مينا): الظابط كان مجسّم بلوكات. بقى نفس موديل المشاة اللي بيمشي
         على الرصيف في اللعبة — سكيند، واقف في وضع idle، قميص أبيض وبنطلون كحلي
         وكاب أبيض، واقف جنب العربية على الرصيف مش جوّاها. */
      try {
        const ox = cx + along.x * 2.6 + outX * 3.9, oz = cz + along.z * 2.6 + outZ * 3.9;
        buildOfficer(scene, { x: ox, z: oz, yaw: yaw + Math.PI });
      } catch (e) {}

      // ---------- أقماع بعجلتين بيضاء (بدل البرتقالي المصمت) ----------
      for (let k = 0; k < 9; k++) {
        const off = (k - 4) * 1.5;
        const qx = p.x + along.x * off + outX * (k % 2 ? 2.0 : 3.1), qz = p.z + along.z * off + outZ * (k % 2 ? 2.0 : 3.1);
        const c1 = MeshBuilder.CreateCylinder('cmConeB', { diameterTop: 0.05, diameterBottom: 0.4, height: 0.62, tessellation: 8 }, scene);
        c1.position.set(qx, 0.31, qz); c1.material = matGlow('#ff6a1e'); c1.isPickable = false;
        const c2 = MeshBuilder.CreateCylinder('cmConeW', { diameterTop: 0.2, diameterBottom: 0.28, height: 0.14, tessellation: 8 }, scene);
        c2.position.set(qx, 0.34, qz); c2.material = matLit('#f6f7f9'); c2.isPickable = false;
        const base = MeshBuilder.CreateBox('cmConeBase', { width: 0.44, height: 0.05, depth: 0.44 }, scene);
        base.position.set(qx, 0.025, qz); base.material = matLit('#ff6a1e'); base.isPickable = false;
      }
    } catch (e) {}
    committees.push({
      x: p.x, z: p.z, warn: 0, cool: 0, lamp,
      axis: st.axis, laneCenter, laneW, laneDir,
      hx: st.axis === 'x' ? laneDir : 0, hz: st.axis === 'z' ? laneDir : 0
    });
  }

  // الضرر بيتضاعف على التعديلات بدل ما يلغيها: بنلف setTuning وبنطبّق معامل الضرر فوق أي قيمة
  let boostGraceUntil = 0;
  const base = { power: taxi.tuning.power, grip: taxi.tuning.grip, speed: taxi.tuning.speed };
  const K = { power: 1, grip: 1, speed: 1 };
  const origSet = taxi.setTuning.bind(taxi);
  const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
  taxi.setTuning = (t) => {
    base.power = num(t && t.power, base.power);
    base.grip = num(t && t.grip, base.grip);
    base.speed = num(t && t.speed, base.speed);
    origSet({ power: base.power * K.power, grip: base.grip * K.grip, speed: base.speed * K.speed });
  };

  const pay = (n) => (jobs && jobs.spend ? jobs.spend(n) : false);
  const say = (t) => { if (hud && hud.setJob) hud.setJob(t); };

  let priceSaid = 0, lastHit = null, lastHitT = -Infinity;
  // ميزانية الضرر على الزمن: خبطة واحدة مسموح لها ٠.٢٥ كحد أقصى، وأي ١٠ ثواني
  // مجموعها ٠.٦٥ — فالضرر يتراكم بالزمن مش بعدد الخبطات (طلعة رصيف واحدة مش بتهد العربية)
  /* b537 (المالك/مينا): ١٢٠ ثانية لفّ عادي طلّعوا ٧٧٪ ضرر — وطلب المالك إن الضرر
     مايجيش غير من الخبطات القوية. النافذة كانت بتسمح بـ٧٠٪ كل ١٠ ثواني.
     بقى: معامل الخبطة ٠٫٠٠١٦ → ٠٫٠٠١٠، وسقف النافذة ٠٫٧٠ → ٠٫٣٥.
     النتيجة على نفس المعادلة: ٥٫٥م/ث (الحد الأدنى) = ٣٪ · ١٠م/ث = ١٠٪ · ١٥م/ث = ٢٢٪. */
  /* b551 (مينا/المالك): السقف ٥٥٪ كان بيمسّح الفرق — أي خبطة فوق ٢١ كم/س كانت بتدي ٥٥٪.
     المنحنى بقى ٠٫٠٠١٤ × مربع فرق السرعة بسقف ضربة ٨٠٪:
       ٢٠كم/س ٤٪ · ٣٠ ٩٫٧٪ · ٥٠ ٢٧٪ · ٦٥ ٤٧٪ · ٨٠ ٦٩٪ · ٩٠ ٨٠٪ (سقف).
     وفيه نافذتين: ٤٥٪ في ١٠ ثواني و٧٠٪ في ٣٠ ثانية — فتلات ضربات متتابعة
     مش بتموّت العربية في نفس اللحظة. */
  /* b561 (المالك): السقوف القديمة (10ث/0.45 و30ث/0.70) كانت بتسقّف أي ضربة واحدة على
     45٪ فسقف الـ٨٠٪ مكانش بيتلمس أصلًا، والسرعة مكانتش بتفرق فوق 65 كم/س.
     الجديد: 10ث/0.65 و30ث/0.85 وسقف الضربة 0.80. النتيجة: 90+ كم/س = 65٪،
     65 كم/س ≈ 45٪، وضربتين كبار في أقل من 30 ثانية = 85٪ (بتقرب تموت ومش بتموت من ضربة). */
  const DMG_HIT_CAP = 0.80, DMG_WIN_SEC = 10, DMG_WIN_CAP = 0.65;
  const DMG_WIN2_SEC = 30, DMG_WIN2_CAP = 0.85;
  const dmgWindow = [], dmgWindow2 = [];
  let dmgSaveAt = 0;
  const hitLog = [];
  let countedImpacts = 0;
  const HIT_THRESHOLD = 5.5;
  // b320: سجل تشخيصي لكل نداء impact — الخبطات اللي بتتحسب واللي بتترمي.
  // عشان نعرف الضرر بيزيد من إيه بالظبط (نوع الكوليدر + dv + فرق السرعة الحقيقي).
  const impactLog = [];
  /* b596 (المالك/مينا): شريط الضرر ٣٨٪ والتوستات مجموعها ١٣٪. بقى كل زيادة في الضرر
     بتتسجل بسطر: مصدرها، الجسم، السرعة، الكمية، والإجمالي بعدها. */
  const dmgLog = [];
  const bodyHits = new Map();   // b917: آخر خبطة لكل جسم (ضرر واحد لكل تصادم)
  function impact(h) {
    // ثانية كاملة بين الخبطات: عربية بتزحف على الحيطة كانت بتسجّل ٦ خبطات في ٣ ثواني
    // b320: فرق السرعة الحقيقي (مش impulse/mass، اللي بيطلع كبير على أي تلامس
    // طويل) + لازم يبقى عدّى ١.٠ث من آخر خبطة محسوبة
    const dvReal = (h.realDv !== undefined && h.realDv !== null) ? h.realDv : h.dv;
    /* b558 (مينا + المالك): الضرر كان بيتحسب من dv = |v1 − v0|، فاللي على العدّاد
       مكانش هو اللي في المعادلة: خبطة 42.9 كم/س ردّت العربية لورا فطلعت 45٪، وخبطة
       61 كم/س جانبية طلعت 0٪ لأن dv كان تحت الحد. بقى المنحنى بيتغذّى بالسرعة اللي
       على العدّاد قبل الخبطة (before) — اللي اللاعب شايفه هو اللي بيتحسب. dv بيفضل
       احتياطي لو العربية كانت واقفة وأتخبطت من غيرها. */
    /* b584 (مينا): «خبطة! الضرر 11%» والعربية على 0.2 كم/س. السبب: الاحتياطي بتاع dv
       كان بيحتسب أي نزعة فيزيائية والعربية واقفة (dv مش سرعة). الضرر بقى من السرعة
       اللي العربية كانت ماشية بيها فعلًا وقت الخبطة، مش من التلامس. */
    /* b594 (المالك): قبل كده vIn = h.before = سرعة الجسم قبل خطوة الفيزيك، وده مش اللي
       على العدّاد: العربية ملزوقة في حيطة والبنزين مضغوط، المحرك بيديها سرعة كل فريم
       والسولفر بيصفّرها، فـbefore بيطلع ٣٠ كم/س والعدّاد ٠.٢ — والضرر بيتحسب من before.
       بقى الضرر من أقل الاتنين: سرعة الجسم أو السرعة اللي اللاعب شايفها. */
    const shownV = (h.shown !== undefined && h.shown !== null) ? h.shown : h.before;
    const vIn = Math.min(h.before, shownV);
    /* b917 (مينا): العربية الواقفة كانت بتاخد ١٠ خبطات ورا بعض من نفس عربية المرور
       كل واحدة ٠٫٥–٠٫٩٪. البوابة القديمة كانت زمنية عامة (ثانية واحدة) — يعني نفس الجسم
       كان بيفضل يضرب كل ثانية. بقت بوابة لكل جسم لوحده: مفيش ضرر تاني من نفس الجسم
       قبل ٣ ثواني **و** ما تكونش بعدت عنه ٤ متر من مكان آخر خبطة. */
    const _bKey = String((h && h.body) || '');
    const _bPrev = bodyHits.get(_bKey);
    const _bFar = !_bPrev || Math.hypot(h.p.x - _bPrev.x, h.p.z - _bPrev.z) >= 4;
    const _bOk = !_bPrev || (_bFar && h.t - _bPrev.t >= 3);
    const counted = vIn >= HIT_THRESHOLD && h.t - lastHitT >= 1.0 && _bOk;
    if (counted) {
      bodyHits.set(_bKey, { t: h.t, x: h.p.x, z: h.p.z });
      if (bodyHits.size > 60) { const k0 = bodyHits.keys().next().value; bodyHits.delete(k0); }
    }
    lastHit = { seconds: +h.t.toFixed(3), dv: +h.dv.toFixed(2), impulse: Math.round(h.impulse), beforeKmh: +(h.before * 3.6).toFixed(1), afterKmh: +(h.after * 3.6).toFixed(1), body: h.body, x: +h.p.x.toFixed(2), z: +h.p.z.toFixed(2), counted };
    impactLog.push({ meshOn: h.meshOn === undefined ? null : h.meshOn, meshDist: h.meshDist === undefined ? null : h.meshDist, seconds: +h.t.toFixed(2), dv: +h.dv.toFixed(2), realDv: h.realDv !== undefined ? +h.realDv.toFixed(2) : null, vIn: +vIn.toFixed(2), impulse: Math.round(h.impulse), body: h.body, beforeKmh: +(h.before * 3.6).toFixed(1), shownKmh: +(shownV * 3.6).toFixed(1), afterKmh: +(h.after * 3.6).toFixed(1), normalY: h.normalY !== undefined ? +h.normalY.toFixed(2) : null, counted, x: +h.p.x.toFixed(2), z: +h.p.z.toFixed(2) });
    if (impactLog.length > 400) impactLog.shift();
    /* b958 (الإدارة/مينا): اللوج مكان بيطبع حاجة خالص — كان بيُخزَّن في مصفوفة بس
       (__ct4.impactLog()). عشان مينا تقدر تخطف اللحظة من الكونسول، بنطبع سطر واحد
       لكل خبطة لما ?impactlog=1 يبقى في الرابط. */
    try {
      if (window.__ct4ImpactLogToConsole) {
        const last = impactLog[impactLog.length - 1];
        console.log('[impact]', JSON.stringify({ body: last.body, meshOn: last.meshOn, meshDist: last.meshDist, dv: last.dv, beforeKmh: last.beforeKmh, afterKmh: last.afterKmh, x: last.x, z: last.z }));
      }
    } catch (e) {}
    if (!counted) return false;
    lastHitT = h.t;
    countedImpacts++;
    // الضرر مع مربع فرق السرعة مش خطي: الخبطة على ٢٥ كم/س كانت بتاخد ٥٣% لأن كل
    // تلامس متكرر على الحيطة كان بيتحسب خبطة جديدة. دلوقتي: ٢٥ كم/س ≈ ٨%،
    // ٥٠ كم/س ≈ ٣١%، ١٠٠ كم/س ≈ ٥٥% (سقف).
    while (dmgWindow.length && h.t - dmgWindow[0].t >= DMG_WIN_SEC) dmgWindow.shift();
    while (dmgWindow2.length && h.t - dmgWindow2[0].t >= DMG_WIN2_SEC) dmgWindow2.shift();
    const spentInWin = dmgWindow.reduce((a, e) => a + e.d, 0);
    const spentInWin2 = dmgWindow2.reduce((a, e) => a + e.d, 0);
    /* b393 (المالك): «مع كل تربو العربية باظت». القياس: التربو نفسه بيضيف صفر ضرر، لكنه
       بيرفع السرعة لـ٧٠+ فكل تلامس مع مرور/حيطة يبقى خبطة كبيرة، والضرر يتراكم لحد ١٠٠٪
       في ثواني. التربو مكافأة مش عقاب: وهو شغال، التلامس بيتسجل في السجل والفيزيك شغال،
       بس مفيش ضرر. الضرر العادي (من غير تربو) زي ما هو بالظبط. */
    const turboOn = !!(taxi && taxi.boost && taxi.boost > 1.01) || (performance.now() < boostGraceUntil);
    /* b869 (مينا): الخبط في متسابق جزء من السباق ومش المفروض يجرح العربية زي حيطة.
       لو الجسم اللي اتخبط اسمه «race rival» → ربع الضرر. */
    const rivalHit = /race rival/i.test(String(h && h.body || ''));
    /* b890 (مينا): الضرر كان ١١–١٥٪ لكل خبطة عند أي سرعة (٦ خبطات = ١٠٠٪). المعامل
       نزل من 0.0008 لـ0.00035 — خبطة ٤٥ كم/س ≈ ٥٪، وخبطة ٢٠ كم/س ≈ ١٪ (السرعة تربيع،
       فالفرق بين السريع والبطيء بيبان). */
    /* b898 (الإدارة): خبطة الحيطة كانت ٨٫١٪ في المتوسط (مقاسة من dmgLog) — النص بقى
       0.000175 (≈٤٪ على ٤٥+ كم/س). */
    const allowRaw = turboOn ? 0 : Math.max(0, Math.min(Math.min(DMG_HIT_CAP, vIn * vIn * 0.000175), DMG_WIN_CAP - spentInWin, DMG_WIN2_CAP - spentInWin2));
    /* b887 (الإدارة/مينا): خبطة المتسابق كانت ربع الضرر — وطلع إن الخصوم هم اللي بيقفلوا
       الجولة (37٪ → 78٪ → 100٪ من خبطات المتسابقين). بقت **ثُمن** الضرر. */
    /* b891 (الإدارة): التخفيف كان زيادة — خبطة متسابق بقت ٠٫٧٪ على ٤٥ كم/س، مش محسوسة.
       المعامل بقى ٠٫٥ = خبطة الخصم ~٢٫٧٪ على ٤٥ (الحيطة ٥٫٤٪). */
    /* b898: خبطة المتسابق كانت ٤٫٦–٥٪ (٨٤٪ من إجمالي ضرر الجولة) — المعامل ٠٫٥×٠٫٣٥ = ٠٫١٧٥
       يعني ~١٫٦٪ للخبطة. */
    const allow = rivalHit ? allowRaw * 0.175 : allowRaw;
    if (allow > 0) {
      E.dmg = Math.min(1, E.dmg + allow); dmgWindow.push({ t: h.t, d: allow }); dmgWindow2.push({ t: h.t, d: allow });
      /* b819 (الإدارة): شريط الضرر كان بيقف على رقم قديم بينما سعر التصليح بيعلى
         (٥٤.٩٪ ثابت والسعر ١١٠ → ١٨٨). تحديث الـHUD بقى فورًا مع كل ضرر جديد،
         مش مستني دورة الـ٠.١٥ ث اللي ممكن تكون واقفة. */
      try { if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo, stationDist: nearestStationDist, fuelWarnAt: lastFuelWarnAt }); } catch (e) {}
      /* b820 (الإدارة): الحفظ الدوري (كل ٤ ث) بيقف أثناء السباق، فالضرر اللي بيتاخد
         في السباق ما كانش بيتكتب أبدًا — المفتاح بيفضل dmg:0 والعربية ترجع سليمة.
         الحفظ بقى فورًا مع كل خبطة (بحد أدنى ثانية بين الكتابات). */
      const _n = Date.now();
      if (_n - (dmgSaveAt || 0) > 1000) { dmgSaveAt = _n; saveEco(); }
    }
    if (allow > 0) { dmgLog.push({ t: +h.t.toFixed(2), source: 'impact', body: h.body, kmh: +(vIn * 3.6).toFixed(1), add: +(allow * 100).toFixed(1), total: +(E.dmg * 100).toFixed(1) }); if (dmgLog.length > 200) dmgLog.shift(); }
    lastHit.allow = +allow.toFixed(3);
    // الخبطة بتنزّل درجة واحدة من الكومبو، مش تصفّره — الخبطة في القاهرة عادية.
    // المخالفة (لجنة/رادار) هي اللي بتصفّر بالكامل (تحت في مسار viols).
    E.combo = Math.max(0, (E.combo || 0) - 1); violTrip = true;
    if (hud && hud.violTick) hud.violTick('خبطة');
    // إحساس فوري في لحظة الخبطة: رسالة قصيرة + نسبة الضرر (الصوت بيتشغل في main)
    /* b595 (المالك): الرسالة كانت بتظهر بعد ما العربية تقف، فاللاعب بيقرا «١٠٪» جنب عدّاد
       ٠.٢ كم/س ويحس إنه اتظلم. بقيت بتقول السرعة اللي كانت قبل الخبطة والضرر معاها. */
    const hitKmh = Math.round(vIn * 3.6), hitPct = Math.round(E.dmg * 100);
    /* b748 (مينا/المالك): كان بيطلع توستين لنفس الخبطة — «خبطة على X - Y%» و
       «العربية اتضررت · الورشة تصلّحها بـZ». بقوا توست واحد بس لما الضرر يعدّي حد
       التنبيه، والتنبيه المنفصل بيتقفل عشان مايتكررش. */
    /* b756 (المالك): «بخبط في الهواء» — لما يكون الخصم عربية مرور، الرسالة تقول هي إيه
       بدل ما تقول «خبطة على سرعة» وبس، فاللاعب يفهم إن فيه حاجة حقيقية اتخبطت. */
    const HIT_NAME = { fiat: 'عربية ملاكي', lada: 'عربية ملاكي', hatch: 'هاتشباك', taxi: 'تاكسي', taxired: 'تاكسي', micro: 'ميكروباص', tuk: 'توك توك', bus: 'أتوبيس', truck: 'عربية نقل', deliverybike: 'موتوسيكل' };
    const HIT_NAME_EN = { fiat: 'car', lada: 'car', hatch: 'hatchback', taxi: 'taxi', taxired: 'taxi', micro: 'microbus', tuk: 'tuk tuk', bus: 'bus', truck: 'truck', deliverybike: 'motorbike' };
    const otherModel = (() => {
      const m = /^[^(]*\(([^)]+)\)/.exec(String(h.body || ''));
      return m ? m[1].trim() : null;
    })();
    const otherName = otherModel ? (isEn() ? HIT_NAME_EN[otherModel] : HIT_NAME[otherModel]) : null;
    let hitTxt = otherName
      ? (isEn() ? ('Bump with a ' + otherName + ' · ' + hitKmh + ' km/h · ' + hitPct + '% dmg') : ('خبطة مع ' + otherName + ' · ' + hitKmh + ' كم/س · ' + hitPct + '% ضرر'))
      : (isEn() ? ('Bump at ' + hitKmh + ' km/h · ' + hitPct + '% dmg') : ('خبطة على ' + hitKmh + ' كم/س · ' + hitPct + '% ضرر'));
    if (hitPct >= 25 && !hintDmg) {
      const rcH = repairCost();
      /* b848 (مينا): «الورشة تصلّحها بـ٣٨» كان بيتقري كأنه خصم فعلي. النص بقى سعر قطعي
         من غير أي صيغة بتوحي إن التصليح حصل. */
      hitTxt += isEn() ? (' · workshop price ' + rcH + ' EGP') : (' · سعر الورشة ' + rcH + ' ج.م');
      hintDmg = true;
    }
    if (hud && hud.toast) hud.toast(hitTxt, 3200, 'danger');
    /* b760 (المالك): تلميح «محتاجة تصليح» بيفضل شغال ٥ ثواني، فلو خبطة حصلت في
       وسطهم كانوا بيطلعوا توستين فوق بعض. أي خبطة بتقفل تلميح الضرر فورًا. */
    if (hud && hud.hideToastGroup) { try { hud.hideToastGroup('dmghint'); } catch (e) {} }
    hitLog.push(lastHit);
    if (hitLog.length > 120) hitLog.shift();
    return true;
  }
  function fuelCost() { return Math.ceil(Math.max(0, 100 - E.fuel) * CFG.fuel.price); }
  // التصليح مربوط بأجرة المشوار: نص أجرة مشوار كامل عند ضرر ١٠٠% (كان رقم ثابت 160 جنيه
  // فكان 56 ج على ضرر 35% في مشوار أجرته 42 — أغلى من المشوار نفسه)
  function repairCost() {
    const dmg = Math.max(0, E.dmg);
    // مرجع الأجرة: أجرة المشوار الحالي، ولو مفيش مشوار (العربية واقفة والضرر عالي)
    // بنستخدم أجرة مرجعية ٦٠ ج.م — قبل كده كان السعر صفر فزرار التصليح مكانش بيظهر خالص
    /* b560 (المالك): كان فيه تناقض سعر — التوست بيقول ٣٠ ج.م (0.5 × أجرة المشوار × الضرر)
       ولوحة الورشة بتقول ٢٠٠ (ضرر × ٢٠٠). بقى رقم واحد في كل حتة: ضرر × ٢٠٠،
       يعني ١٠٠٪ = ٢٠٠ ج.م و٥٠٪ = ١٠٠ ج.م، ومش بيتغيّر حسب أجرة المشوار اللي في إيدك. */
    const full = Math.round(dmg * 200);
    /* b820 (الإدارة): اللاعب كان بيتقفل عليه — ضرر ١٠٠٪ والتصليح ١٨٨ والمحفظة ٣٨،
       فمش قادر يصلّح ولا يكمل. التصليح مبيزيدش عن اللي معاه. */
    try { const w = (jobs && jobs.money) ? jobs.money() : 0; if (w >= 0 && w < full) return Math.max(0, Math.floor(w)); } catch (e) {}
    return full;
  }

  function refuelNow() {
    // الاسم كان `money` — وده كان بيعمل shadow على `money()` المنسّقة المستوردة من i18n،
    // فأول تفويلة بفلوس كانت بتنادي رقم كأنه دالة: TypeError: money is not a function
    // (في الـbundle كان بيظهر «N is not a function»). الاسم بقى `wallet`.
    const wallet = jobs.money();
    if (wallet <= 1 && !E.freeDone) {          // أول تفويلة للاعب الجديد ببلاش
      E.fuel = 100; E.freeDone = true; E.refuels++;
      say(isEn() ? 'Station · first fill is free · fuel 100%' : 'محطة · تعبئة أولى مجانية · بنزين 100%');
      return { ok: true, paid: 0 };
    }
    const cost = fuelCost();
    if (cost <= 0) return { ok: false, why: 'ممتلئ' };
    if (!pay(cost)) { say(isEn() ? ('Not enough in your wallet · refuel ' + cost + ' EGP') : ('مش كفاية في المحفظة · التفويلة ' + cost + ' ج.م')); return { ok: false, why: 'cash', cost }; }
    E.spent += cost; E.fuel = 100; E.refuels++;
    say((isEn() ? 'Station · refuel · ' : 'محطة · تعبئة · ') + money(cost) + (isEn() ? ' · fuel 100%' : ' · بنزين 100%'));
    return { ok: true, paid: cost };
  }
  function repairNow() {
    const cost = repairCost();
    if (cost <= 0) return { ok: false, why: 'سليمة' };
    if (!pay(cost)) { say(isEn() ? ('Not enough in your wallet · repair ' + cost + ' EGP') : ('مش كفاية في المحفظة · التصليح ' + cost + ' ج.م')); return { ok: false, why: 'cash', cost }; }
    E.spent += cost; E.dmg = 0; E.repairs++; deadT = 0;
    say((isEn() ? 'Station · repair · ' : 'محطة · تصليح · ') + money(cost));
    return { ok: true, paid: cost };
  }

  function service() {
    const p = taxi.root.position, v = Math.abs(taxi.speed);
    /* b454 (المالك/مينا): نصف القطر كان ١١ متر + لازم واقف. اللاعب اللي واقف جنب المحطة
       على ١٤ متر ماكانش بيشوف أي صف. بقى ٤٠ متر للتزويّد، والصف بيفضل ظاهر لحد ٦٠ متر
       وبيكتب المسافة، فمفيش «مرة يظهر ومرة لأ». */
    let at = null, near = null, nd = Infinity;
    for (const s of stations) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (d < nd) { nd = d; near = s; }
      if (d <= 40) { at = s; break; }
    }
    nearestStationDist = Math.round(nd);
    if (!at && nd > 60) { if (hud && hud.station) hud.station(null); return null; }
    const stUse = at || near;
    const stDist = Math.round(Math.hypot(p.x - stUse.x, p.z - stUse.z));
    const info = { fuel: E.fuel, dmg: E.dmg, fuelCost: fuelCost(), repairCost: repairCost(), refuel: refuelNow, repair: repairNow, far: !at, dist: stDist };
    // الزرار بيعرض السعر قبل الدفع؛ واللاعب اللي مش معاه فلوس بيفوّل مجانًا أول مرة
    if (jobs.money() <= 1 && !E.freeDone) info.fuelCost = 0;
    /* b371: كان بيتبني ويترسم كل فريم — بقى كل ٠.٢ ث أو لما تتغيّر المحطة. */
    if (hud && hud.station && (Date.now() - stationHudAt > 200 || stationHudKey !== (at && at.id))) {
      stationHudAt = Date.now(); stationHudKey = at && at.id;
      hud.station(info);
    }
    if (Date.now() - priceSaid > 12000) {
      priceSaid = Date.now();
      const c = info.fuelCost;
      say(t('محطة') + ' · ' + t('التفويلة') + ' ' + c + ' ' + t('ج.م') + ' · ' + t('دوس «تعبئة»'));
    }
    return info;
  }

  function update(dt, inp) {
    /* b393: التربو بيرفع السرعة، وبعد ما يخلص اللاعب لسه طاير — فالتلامس بعده بثانية كان
       بياخد ضرر كامل. نافذة سماح ١.٥ ث بعد آخر تربو. */
    try { if (taxi && taxi.boost && taxi.boost > 1.01) boostGraceUntil = performance.now() + 1500; } catch (e) {}
    // b345: في السباق مفيش استهلاك بنزين ولا تحذيرات — المود مش عن الاقتصاد
    if (document.body && document.body.classList.contains('racing')) return;
    const now = performance.now();
    const v = Math.abs(taxi.speed);
    const p = taxi.root.position;

    /* الوقود (b431): الدعس هو الأساس — بندرة ٠٫٠٠٢/ث + دعس×٠٫٠٣٥ + (سرعة/36)×٠٫٠١٢.
       كروز ٢٠ م/ث بدعس كامل ≈ ٠٫٠٤٤/ث → التفيلة ~٣٨ دقيقة متواصلة. واقفة من غير دعس
       ≈ ٠٫٠٠٢/ث (١٣ ساعة) — يعني مفيش «ملل» من الوقت لوحده. */
    const thr = inp ? Math.max(0, Math.min(1, inp.throttle || 0)) : 0;
    E.fuel -= (CFG.fuel.idle + thr * CFG.fuel.perThrottle + (v / 36) * CFG.fuel.perSpeed) * dt;
    if (E.fuel > 25) { fuelWarned[20] = false; fuelWarned[10] = false; }  // بعد التفويلة يرجع يحذّر تاني
    for (const th of [20, 10]) {
      if (E.fuel <= th && E.fuel > 0 && !fuelWarned[th]) {
        fuelWarned[th] = true;
        /* b679 (المالك): الرقم اللي في التوست كان عتبة (٢٠٪) والشيب بيعرض القيمة الحالية (١٧٪)
           فالمستخدم بيشوف رقمين متناقضين في نفس اللحظة. التوست بقى بيقول العتبة كعتبة،
           والشيب هو الوحيد اللي بيعرض النسبة الحالية + مسافة المحطة (تحذير واحد في أي لحظة). */
        lastFuelWarnAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());
        if (hud && hud.toast) hud.toast(isEn() ? ('Fuel below ' + th + '% — fill up at the nearest station') : ('البنزين قلّ عن ' + th + '% — فولّ من أقرب محطة'), 3800, 'warn', 'fuel');
        say(isEn() ? ('Fuel below ' + th + '% — fill up at the nearest station') : ('البنزين قلّ عن ' + th + '٪ — فولّ من أقرب محطة'));
      }
    }
    if (E.fuel <= 0 && E.towT <= 0) {
      E.fuel = 0;
      if (v < 1) {
        // الونش بيحصل في الحالتين، والرسالة لازم تظهر في الحالتين
        // الغرامة نسبة من أجرة آخر مشوار: ربع الأجرة، وغرامة اللجنة ٦٠ ج.م ثابتة
        const towFare = (jobs && jobs.state) ? (jobs.state().fare || 0) : 0;
        const towFine = Math.round(towFare * CFG.towPct);
        const paid = (jobs && jobs.spendUpTo) ? jobs.spendUpTo(towFine) : (pay(towFine) ? towFine : 0);
        E.towed++;
        E.towT = 6;   // الونش بياخد ٦ ثواني يوصل — مش بنزين فوري
        if (hud && hud.toast) {
          hud.toast(isEn() ? ('Fine ' + towFine + ' EGP · tow in 6 seconds' + (paid < towFine ? ' · charged ' + paid + ' available' : '')) : ('غرامة ' + towFine + ' ج.م · الونش جاي في 6 ثواني' + (paid < towFine ? ' · خصم ' + paid + ' المتاح' : '')), 4400, 'danger', 'tow');
        }
        say(isEn() ? ('Out of fuel! Tow for ' + towFine + ' EGP · arriving in 6 seconds') : ('خلص البنزين! ونش بـ' + towFine + ' ج.م · جاي في 6 ثواني'));
      }
      else say(t('البنزين خلص! وقّف العربية عشان الونش'));
    }

    if (E.towT > 0) {
      E.towT -= dt;
      if (E.towT <= 0) {
        E.towT = 0; E.fuel = CFG.towRefill;
        // الونش بيرجّع البنزين ويخصم الغرامة ويشيل الراكب — العربية نفسها مش بتتحرك من مكانها.
        const cancelled = !!(jobs && jobs.towCancel && jobs.towCancel());
        const msg = (isEn() ? 'Tow arrived · fuel ' : 'الونش جه · البنزين ') + CFG.towRefill + '%' + (cancelled ? (isEn() ? ' · trip cancelled' : ' · المشوار اتلغى') : '');
        if (hud && hud.hideToastGroup) { try { hud.hideToastGroup('tow'); } catch (e) {} }
        if (hud && hud.toast) hud.toast(msg, 4200, 'warn', 'tow');
        say(msg);
      }
    }
    /* b549 (مينا): العربية كانت بتقف ٣ ثواني وترجع بنص الضرر ببلاش (١٠٠٪ → ٥٠٪)
       من غير ورشة ولا فلوس. الضرر ما بينزلش غير بالتصليح — العربية بترجع وهي باظة
       وبتتحرك ببطء لحد ما تتصلّح. */
    if (E.dmg >= 1 && deadT <= 0) {
      deadT = 3;
      /* b551 (مينا): النص لازم يوصف اللي بيحصل فعلًا — العربية بتفضل ماشية بالعافية مش واقفة */
      const rc1 = repairCost(), w1 = (jobs && jobs.money) ? jobs.money() : 0;
      say(isEn()
        ? ('Damage 100% · engine barely running · workshop fix ' + rc1 + ' EGP' + (w1 < rc1 ? ' · you have ' + w1 + ' EGP' : ''))
        : ('الضرر 100% · المحرك لسه ماشي بالعافية · سعر الورشة ' + rc1 + ' ج.م' + (w1 < rc1 ? ' · معاك ' + w1 + ' ج.م' : '')));
      if (hud && hud.toast) hud.toast(isEn()
        ? ('Damage 100% · engine barely running · workshop fix ' + rc1 + ' EGP' + (w1 < rc1 ? ' · you have ' + w1 + ' EGP' : '') + ' · no auto repair')
        : ('الضرر 100% · المحرك لسه ماشي بالعافية · سعر الورشة ' + rc1 + ' ج.م' + (w1 < rc1 ? ' · معاك ' + w1 + ' ج.م' : '')), 5200, 'danger', 'dmgdead');
    }
    if (deadT > 0) {
      deadT -= dt;
      if (deadT <= 0) {
        deadT = 0;
        if (hud && hud.toast) hud.toast(isEn() ? 'Damage 100% · engine still runs, drive it to the workshop yourself' : 'الضرر 100% · المحرك لسه شغال — سوقها للورشة بنفسك', 3200, 'warn', 'dmgdead');
      }
    }

    // أداء العربية حسب الضرر
    /* b841 (المالك/مينا): الضرر الكامل كان بينزّل السرعة لـ٦٥٪ والتسارع لـ٦٠٪ والجريب كمان —
       فالعربية بتزحف ٩–١٦ كم/س والسباق مستحيل. دلوقتي أقصى خسارة **٥٠٪** سرعة، والجريب
       مابينزلش بالضرر خالص (كان بيخلي العربية تتزحلق بدل ما تسرع). */
    /* b882 (مينا): الضرر ١٠٠٪ كان مجرد رقم — العربية كملت ٩٣ كم/س والضرر ١٠٠٪.
       بقى ١٠٠٪ = محرك ميت: سقف السرعة ١٥٪ والتسارع ٨٪ (زحف ~١٥ كم/س بالكتير،
       يكفي إن اللاعب يوصل ورشة، ومش يكفي إنه يكمّل سباق). السباق نفسه بيخلص لوحده. */
    const dead = E.dmg >= 0.999;
    const limK = dead ? 0.15 : (E.dmg >= CFG.dmgHeavy ? 0.50 : (E.dmg >= CFG.dmgStop ? 0.75 : 1));
    const accK = dead ? 0.08 : (E.dmg >= CFG.dmgHeavy ? 0.50 : (E.dmg >= CFG.dmgStop ? 0.75 : 1));
    if (limK !== K.speed || accK !== K.power || K.grip !== 1) {
      K.speed = limK; K.grip = 1; K.power = accK;
      origSet({ power: base.power * K.power, grip: base.grip * K.grip, speed: base.speed * K.speed });
    }

    // الكومبو: مكافأة المشوار بتتحسب جوه كارت النتيجة نفسه عشان
    // الكارت = الفرق الحقيقي في الرصيد بالظبط (كان الكارت +61 والرصيد +69)
    if (jobs && jobs.setBonusHook && !comboHook) {
      comboHook = true;
      jobs.setBonusHook(() => {
        if (violTrip) {
          say(isEn() ? 'No combo bonus for this trip' : 'المشوار ده من غير مكافأة كومبو');
          return 0;
        }
        E.combo = Math.min(CFG.comboMax, E.combo + 1);
        // نسبة من أجرة المشوار اللي لسه خلصانة، مش رقم ثابت (كان +8 على مشوار 30 ج = 27%)
        const tripFare = (jobs.state().fare || 0);
        const b = Math.round(tripFare * CFG.comboPct * E.combo);
        if (b) say(isEn() ? ('Combo x' + E.combo + ' · +' + b + ' EGP') : ('كومبو ×' + E.combo + ' · +' + b + ' ج.م'));
        return b;
      });
    }
    if (jobs) {
      const st = jobs.state();
      if (st.trips > lastTrips) { lastTrips = st.trips; violTrip = false; }
    }

    // اللجان والرادار
    const yaw = taxi.root.rotation.y;
    const dirSign = taxi.speed >= 0 ? 1 : -1;
    const tvx = Math.sin(yaw) * dirSign * v, tvz = Math.cos(yaw) * dirSign * v;
    for (const c of committees) {
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      const gate = radarGate(c, p.x, p.z, tvx, tvz);
      if (c.cool > 0) c.cool -= dt;
      if (gate.eligible && d < CFG.radarWarn && d > CFG.radarHit && !c.warn) { c.warn = 1; say(t('لجنة أو رادار قدامك! هدّي')); }
      if (d > CFG.radarWarn || !gate.eligible) c.warn = 0;
      if (gate.eligible && radarViolation(d,v,c.cool)) {
        c.cool = 12;
        // المخالفة بتتسجل دايمًا، والخصم بالمتاح، والتوست مستقل عن نتيجة الخصم
        const paidV = (jobs && jobs.spendUpTo) ? jobs.spendUpTo(CFG.violFine) : (pay(CFG.violFine) ? CFG.violFine : 0);
        E.viols++; E.combo = 0; violTrip = true;
        if (hud && hud.toast) {
          hud.toast(isEn() ? ('Fine ' + CFG.violFine + ' EGP · checkpoint violation' + (paidV < CFG.violFine ? ' · charged ' + paidV + ' available' : '')) : ('غرامة ' + CFG.violFine + ' ج.م · مخالفة لجنة' + (paidV < CFG.violFine ? ' · خصم ' + paidV + ' المتاح' : '')), 3900, 'danger');
        }
        if (hud && hud.violTick) hud.violTick('لجنة');
        if (hud && hud.warn) hud.warn('viol', isEn() ? ('Checkpoint violation! -' + CFG.violFine + ' EGP') : ('مخالفة لجنة! -' + CFG.violFine + ' ج.م'), 4000, 'danger');
        say(isEn() ? ('Checkpoint violation! -' + CFG.violFine + ' EGP') : ('مخالفة لجنة! -' + CFG.violFine + ' ج.م'));
      }
      if (c.lamp) c.lamp.rotation.y += dt * 3;
    }

    service(dt);

    // تحذيرات وتلميحات أول مرة
    if (E.fuel < 18 && !warnFuel) { warnFuel = true; say(t('البنزين قل')); }
    if (E.fuel > 25) warnFuel = false;
    if (E.dmg > 0.8 && !warnDmg) { warnDmg = true; say(t('العربية تعبانة')); }
    if (E.dmg < 0.6) warnDmg = false;
    /* b552 (المالك): النص كان بيقول «الورشة بتصلّحها» كأنها بتتصلح لوحدها.
       بقى بيقول الحقيقة: مفيش تصليح أوتوماتيك، والورشة بتاخد فلوس، وكام معاك. */
    if (E.dmg > 0.25 && !hintDmg) {
      hintDmg = true;
      const rc0 = repairCost(), w0 = (jobs && jobs.money) ? jobs.money() : 0;
      const hintTxt = isEn()
        ? ('Car damaged · no auto repair · workshop fix ' + rc0 + ' EGP' + (w0 < rc0 ? ' · you have ' + w0 + ' EGP' : ''))
        : ('العربية اتضررت · مفيش تصليح أوتوماتيك · سعر الورشة ' + rc0 + ' ج.م' + (w0 < rc0 ? ' · معاك ' + w0 + ' ج.م' : ''));
      /* b553 (المالك): سطر الشغل بيغطي على رسالة الضرر كل فريم — الرسالة بقت توست */
      if (hud && hud.toast) hud.toast(hintTxt, 5200, 'warn', 'dmghint');
      say(hintTxt);
    }
    if (E.fuel < 30 && !hintFuel) { hintFuel = true; say(t('البنزين قل. فيه محطة على الخريطة')); }

    hudAcc += dt;
    if (hudAcc > 0.15) { hudAcc = 0; if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo, stationDist: nearestStationDist, fuelWarnAt: lastFuelWarnAt }); }
    /* b371: saveEco كانت بتتنادى ~٧ مرات في الثانية طول السواقة (أعلى كتابة على
       localStorage في اللعبة). الحفظ بقى كل ٤ ثواني، والعمليات المهمة (تفويلة/تصليح/خبطة/
       نهاية مشوار) بتحفظ لوحدها في مكانها. */
    saveAcc += dt;
    if (saveAcc > 4) { saveAcc = 0; saveEco(); }
  }

  if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo, stationDist: nearestStationDist, fuelWarnAt: lastFuelWarnAt });

  return {
    update,
    setFuel: (v) => {
      E.fuel = Math.max(0, Math.min(100, Number(v) || 0));
      /* b683: الدفع الفوري للهود — قبل كده أول قراءة للشيب كانت القيمة القديمة لمدة ~٢ ثانية */
      try { if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo, stationDist: nearestStationDist, fuelWarnAt: lastFuelWarnAt }); } catch (e) {}
    },
    setFree: (v) => { E.freeDone = !!v; E.svc = 0; },
    free: () => ({ freeDone: E.freeDone, svc: Math.round(E.svc) }),
    // عدّاد المخالفات واحد بس: نفس عدّاد الـHUD اللي الكارت بيقرأ منه
    state: () => ({ repairCost: repairCost(), stationDist: nearestStationDist, vendors: vendorBuild.list.length, fuel: Math.round(E.fuel * 10) / 10, dmg: Math.round(E.dmg * 100) / 100, combo: E.combo, viols: (hud && hud.peekViolsCount ? hud.peekViolsCount() : E.viols), spent: Math.round(E.spent), refuels: E.refuels, repairs: E.repairs, towed: E.towed, stations: stations.length, committees: committees.length, solid: solidN }),
    stations, committees,
    radarGate,
    committeeList: () => committees.map((c,i)=>({index:i,axis:c.axis,x:+c.x.toFixed(2),z:+c.z.toFixed(2),
      laneCenter:+c.laneCenter.toFixed(2),laneHalfM:+(c.laneW/2).toFixed(2),
      laneFromM:+(c.laneCenter-c.laneW/2).toFixed(2),laneToM:+(c.laneCenter+c.laneW/2).toFixed(2),laneDir:c.laneDir})),
    sampleRadar(kmh,opts={}){
      const ci=Number.isInteger(opts.committee)?Math.max(0,Math.min(committees.length-1,opts.committee)):0;
      const c=committees[ci];
      const distanceM=opts.distanceM??(CFG.radarHit-1),speed=kmh/3.6;
      // lateral = بُعد العربية عن مركز حارة اللجنة (متر)، dot = جيب الزاوية بين
      // اتجاه العربية واتجاه اللجنة. الافتراضي: في نفس الحارة ونفس الاتجاه.
      const lateral=opts.lateral??0, dot=opts.dot??1;
      const sameLane=!!c&&Math.abs(lateral)<=c.laneW/2;
      const sameDirection=dot>0.5;
      const violation=!!c&&sameLane&&sameDirection&&radarViolation(distanceM,speed,0);
      return {committeeIndex:ci,committeeCount:committees.length,
        committeeX:c?+c.x.toFixed(2):null,committeeZ:c?+c.z.toFixed(2):null,laneDir:c?c.laneDir:null,
        requestedKmh:kmh,measuredKmh:+(speed*3.6).toFixed(1),distanceM,
        limitKmh:+(CFG.radarSpeed*3.6).toFixed(1),
        lateralM:+lateral.toFixed(2),laneWidthM:c?+c.laneW.toFixed(2):null,
        laneHalfM:c?+(c.laneW/2).toFixed(2):null,
        laneFromM:c?+(c.laneCenter-c.laneW/2).toFixed(2):null,
        laneToM:c?+(c.laneCenter+c.laneW/2).toFixed(2):null,
        laneCenter:c?+c.laneCenter.toFixed(2):null,axis:c?c.axis:null,
        headingDot:+dot.toFixed(2),sameLane,sameDirection,
        violation,fine:violation?CFG.violFine:0,charged:0,dryRun:true};
    },
    workshopRepair: () => {
      if (E.dmg <= 0) return false;
      /* b493 (مينا): لو اللاعب صلّح والعربية لسه في عدّاد «باظت» (٣ ثواني)، العدّاد
         كان بيكمل ويصفّر الضرر لـ٥٠٪ بعد التصليح — اللاعب يشوف ٠٫٩٩ → ٠ → ٠٫٥.
         التصليح بيكنسل التعطّل. */
      deadT = 0;
      E.dmg = 0; E.repairs++; saveEco();
      if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo, stationDist: nearestStationDist, fuelWarnAt: lastFuelWarnAt });
      return true;
    },
    stationInfo: () => { const i = service(); return i ? { fuel: i.fuel, fuelCost: i.fuelCost, repairCost: i.repairCost } : null; },
    // للفحص بس: تصفير latch تحذير البنزين وضبط البنزين على ٢١ — عشان الهوك يقدر يثبت التحذير
    /* b451: ضبط البنزين لأي نسبة — الاختبار كان محتاج ٢٩ دقيقة سواقة عشان ينزل من ٥٥٪ لـ٢٠٪ */
    qaFuelSet: (pct) => { const v = Math.max(0, Math.min(100, +pct)); E.fuel = v; fuelWarned[20] = false; fuelWarned[10] = false; return { fuel: E.fuel }; },
    qaFuelWarnReset: () => { fuelWarned[20] = false; fuelWarned[10] = false; E.fuel = 21; return { fuel: E.fuel, warned: { p20: fuelWarned[20], p10: fuelWarned[10] } }; },
    refuel: () => refuelNow(), repair: () => repairNow(), money: () => jobs.money(),
    impact,
    hitInfo: () => lastHit,
    hitLog: () => hitLog.slice(),
    hitCount: () => countedImpacts,
    hitThreshold: HIT_THRESHOLD,
    impactLog: () => impactLog.slice(),
    dmgLog: () => dmgLog.slice(),
    clearHits: () => { hitLog.length = 0; impactLog.length = 0; },
    /* b593: سجل الخبطات للفحص — كل خبطة بالسرعة اللي كانت قبلها (beforeKmh) والضرر اللي خدته */
    impactLog: () => impactLog.slice(-20),
    qaSet: (o) => { if (o && typeof o.fuel === 'number') E.fuel = Math.max(0, Math.min(100, o.fuel)); if (o && typeof o.dmg === 'number') E.dmg = Math.max(0, Math.min(1, o.dmg)); if (o && typeof o.money === 'number') { const d = o.money - jobs.money(); if (jobs.addMoney) jobs.addMoney(d); } }
  };
}
