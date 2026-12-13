// الاقتصاد والضرر: بنزين + ضرر + كومبو + مخالفات اللجان والرادار + محطات بنزين وخدمة
// الأرقام منقولة من 3.1.0 (js/config.js + js/game.js) ومكتوبة من جديد على محرك 4.0
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { isEn, money, t } from './i18n.js';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';
import { boothTex, shopSignTex } from './tex.js';

const CFG = {
  fuel: { idle: 0.03, perSpeed: 0.12, price: 1.2 },
  refuelRate: 35, repairRate: 0.25, repairFare: 0.5,
  towPct: 0.6, towRefill: 20,   // غرامة الونش نسبة من أجرة المشوار (60%) — الرقم الثابت 50 كان أكبر من أجرة مشوار 42
  violFine: 150, radarWarn: 65, radarHit: 13, radarSpeed: 16.7,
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
      if (isFinite(j.dmg)) E.dmg = Math.max(0, Math.min(1, j.dmg));
      if (isFinite(j.combo)) E.combo = Math.max(0, Math.min(CFG.comboMax, j.combo | 0));
    } catch (e) {}
  };
  const saveEco = () => {
    try { localStorage.setItem(ECO_KEY, JSON.stringify({ v: 1, fuel: Math.round(E.fuel * 10) / 10, dmg: Math.round(E.dmg * 100) / 100, combo: E.combo })); } catch (e) {}
  };
  loadEco();
  // تحذير البنزين: كان بينزل من ١٠٠ لصفر من غير أي إشارة على الشاشة
  const fuelWarned = { 20: false, 10: false };
  let lastTrips = jobs ? jobs.state().trips : 0, comboHook = false;
  let violTrip = false, deadT = 0, hudAcc = 0;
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
  const stations = [];
  const signTex = shopSignTex(scene, { ar: 'بنزين', en: 'FUEL · 24H', bg: '#123c2a', fg: '#ffffff', accent: '#38e08a' });
  const priceTex = shopSignTex(scene, { ar: '١٫٢ ج.م / وحدة', en: '1.2 EGP / UNIT', bg: '#0f2233', fg: '#ffffff', accent: '#39d98a' });
  const sIdx = [1, 6, 11];
  for (let i = 0; i < sIdx.length; i++) {
    const st = STREETS[sIdx[i] % STREETS.length];
    // على حد الأسفلت نفسه (مش جوه البلوك) عشان المحطة تبان من الطريق والعربية تعدي تحتها
    const side = i % 2 ? 1 : -1;
    const t = 0.32 + 0.18 * i;
    const along = st.from + (st.to - st.from) * t;
    const off = side * (st.w * 0.5 - 2.6);
    const p = st.axis === 'z' ? { x: st.c + off, z: along } : { x: along, z: st.c + off };
    // أرضية المحطة
    const slab = MeshBuilder.CreateBox('stSlab' + i, { width: 12, height: 0.16, depth: 16 }, scene);
    slab.position.set(p.x, 0.08, p.z); slab.material = matLit('#39424f'); slab.isPickable = false;
    // مظلة عالية بلون واضح
    const roof = MeshBuilder.CreateBox('stRoof' + i, { width: 10.5, height: 0.36, depth: 14 }, scene);
    roof.position.set(p.x, 5.0, p.z); roof.material = matGlow('#f2c14e'); roof.isPickable = false;
    const roofEdge = MeshBuilder.CreateBox('stRoofEdge' + i, { width: 10.9, height: 0.18, depth: 14.4 }, scene);
    roofEdge.position.set(p.x, 5.2, p.z); roofEdge.material = matGlow('#e2483a'); roofEdge.isPickable = false;
    for (let c = 0; c < 4; c++) {
      const col = MeshBuilder.CreateBox('stCol' + i + c, { width: 0.3, height: 5.0, depth: 0.3 }, scene);
      col.position.set(p.x + (c % 2 ? 4.4 : -4.4), 2.5, p.z + (c < 2 ? 6.0 : -6.0));
      col.material = matLit('#c8d2dc'); col.isPickable = false;
    }
    // 3 طرمبات
    for (let k = 0; k < 3; k++) {
      const pump = MeshBuilder.CreateBox('stPump' + i + '_' + k, { width: 0.8, height: 1.7, depth: 0.55 }, scene);
      pump.position.set(p.x + (k - 1) * 3.2, 0.85, p.z);
      pump.material = matGlow('#38e08a'); pump.isPickable = false;
      const hose = MeshBuilder.CreateBox('stHose' + i + '_' + k, { width: 0.12, height: 0.9, depth: 0.12 }, scene);
      hose.position.set(p.x + (k - 1) * 3.2 + 0.5, 1.2, p.z + 0.35);
      hose.material = matLit('#20262e'); hose.isPickable = false;
    }
    // لافتة «بنزين / FUEL» على عمودين — بتقرا من الطريق
    const signMat = new StandardMaterial('stSignMat' + i, scene);
    signMat.diffuseTexture = signTex; signMat.emissiveColor = new Color3(0.55, 0.55, 0.55); signMat.disableLighting = false;
    signMat.backFaceCulling = false;
    const sign = MeshBuilder.CreatePlane('stSign' + i, { width: 7.2, height: 2.0 }, scene);
    sign.position.set(p.x, 6.6, p.z + (st.axis === 'z' ? 0 : 0));
    sign.rotation.y = st.axis === 'z' ? 0 : Math.PI / 2;
    sign.material = signMat; sign.isPickable = false;
    for (const sgn of [-1, 1]) {
      const post = MeshBuilder.CreateBox('stPost' + i + sgn, { width: 0.2, height: 6.4, depth: 0.2 }, scene);
      post.position.set(p.x + sgn * 3.2, 3.2, p.z); post.material = matLit('#8d99a8'); post.isPickable = false;
    }
    // لوحة السعر: اللاعب لازم يعرف التمن قبل ما يفول
    const priceMat = new StandardMaterial('stPriceMat' + i, scene);
    priceMat.diffuseTexture = priceTex; priceMat.emissiveTexture = priceTex;
    priceMat.emissiveColor = new Color3(0.45, 0.45, 0.45); priceMat.backFaceCulling = false;
    const price = MeshBuilder.CreatePlane('stPrice' + i, { width: 5.4, height: 1.45 }, scene);
    price.position.set(p.x, 4.35, p.z);
    price.rotation.y = st.axis === 'z' ? 0 : Math.PI / 2;
    price.material = priceMat; price.isPickable = false;
    const ring = MeshBuilder.CreateTorus('stRing' + i, { diameter: 9, thickness: 0.3, tessellation: 22 }, scene);
    ring.position.set(p.x, 0.2, p.z); ring.material = matGlow('#38e08a'); ring.isPickable = false;
    // تصادم حقيقي: الطرمبات والأعمدة والمظلة بوقفوا العربية
    if (opts && opts.RAPIER && opts.world) {
      const R = opts.RAPIER, w = opts.world;
      const solid = (cx, cy, cz, hx, hy, hz) => {
        const rb = w.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(cx, cy, cz));
        const col = w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.7), rb);
        if (opts.colliderNames) opts.colliderNames.set(col.handle, 'fuel station ' + (i + 1));
        solidN++;
      };
      for (let c = 0; c < 4; c++) {
        solid(p.x + (c % 2 ? 4.4 : -4.4), 2.5, p.z + (c < 2 ? 6.0 : -6.0), 0.2, 2.5, 0.2);
      }
      // الطرمبة: صندوق أوسع من الشكل شوية عشان العربية تقف قبلها بمسافة واضحة
      for (let k = 0; k < 3; k++) solid(p.x + (k - 1) * 3.2, 0.95, p.z, 0.75, 0.95, 0.85);
      solid(p.x, 5.0, p.z, 5.2, 0.3, 7.0);   // المظلة
    }
    stations.push({ x: p.x, z: p.z, ring });
  }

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
    const booth = MeshBuilder.CreateBox('cmBooth' + i, { width: 1.5, height: 2.2, depth: 1.5 }, scene);
    booth.position.set(p.x, 1.1, p.z); booth.material = matLit('#ffffff', boothSkin); booth.isPickable = false;
    const lamp = MeshBuilder.CreateSphere('cmLamp' + i, { diameter: 0.5, segments: 8 }, scene);
    lamp.position.set(p.x, 2.5, p.z); lamp.material = matGlow('#ff3b3b'); lamp.isPickable = false;
    // الأقماع على طول الشارع (مش دايمًا على محور z) وعلى ناحية الأسفلت
    const ax = st.axis === 'x' ? 1 : 0, az = st.axis === 'z' ? 1 : 0;
    for (let k = 0; k < 3; k++) {
      const cone = MeshBuilder.CreateCylinder('cmCone' + i + k, { diameterTop: 0.06, diameterBottom: 0.42, height: 0.7 }, scene);
      const off = (k - 1) * 1.6;
      cone.position.set(p.x + ax * off - side * ax * 2.4, 0.35, p.z + az * off - side * az * 2.4);
      cone.material = matGlow('#ff8a1e'); cone.isPickable = false;
    }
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
    committees.push({
      x: p.x, z: p.z, warn: 0, cool: 0, lamp,
      axis: st.axis, laneCenter, laneW, laneDir,
      hx: st.axis === 'x' ? laneDir : 0, hz: st.axis === 'z' ? laneDir : 0
    });
  }

  // الضرر بيتضاعف على التعديلات بدل ما يلغيها: بنلف setTuning وبنطبّق معامل الضرر فوق أي قيمة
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
  const hitLog = [];
  function impact(h) {
    // ثانية كاملة بين الخبطات: عربية بتزحف على الحيطة كانت بتسجّل ٦ خبطات في ٣ ثواني
    const counted = h.dv >= 5.5 && h.t - lastHitT >= 1.0;
    lastHit = { seconds: +h.t.toFixed(3), dv: +h.dv.toFixed(2), impulse: Math.round(h.impulse), beforeKmh: +(h.before * 3.6).toFixed(1), afterKmh: +(h.after * 3.6).toFixed(1), body: h.body, x: +h.p.x.toFixed(2), z: +h.p.z.toFixed(2), counted };
    if (!counted) return false;
    lastHitT = h.t;
    // الضرر مع مربع فرق السرعة مش خطي: الخبطة على ٢٥ كم/س كانت بتاخد ٥٣% لأن كل
    // تلامس متكرر على الحيطة كان بيتحسب خبطة جديدة. دلوقتي: ٢٥ كم/س ≈ ٨%،
    // ٥٠ كم/س ≈ ٣١%، ١٠٠ كم/س ≈ ٥٥% (سقف).
    E.dmg = Math.min(1, E.dmg + Math.min(0.55, h.dv * h.dv * 0.0016));
    // الخبطة بتنزّل درجة واحدة من الكومبو، مش تصفّره — الخبطة في القاهرة عادية.
    // المخالفة (لجنة/رادار) هي اللي بتصفّر بالكامل (تحت في مسار viols).
    E.combo = Math.max(0, (E.combo || 0) - 1); violTrip = true;
    if (hud && hud.violTick) hud.violTick('خبطة');
    // إحساس فوري في لحظة الخبطة: رسالة قصيرة + نسبة الضرر (الصوت بيتشغل في main)
    if (hud && hud.toast) hud.toast(isEn() ? ('Bump! Damage ' + Math.round(E.dmg * 100) + '%') : ('خبطة! الضرر ' + Math.round(E.dmg * 100) + '%'), 2200, 'danger');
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
    const ref = ((jobs && jobs.state) ? (jobs.state().fare || 0) : 0) || 60;
    return Math.round(ref * CFG.repairFare * dmg);
  }

  function refuelNow() {
    const money = jobs.money();
    if (money <= 1 && !E.freeDone) {          // أول تفويلة للاعب الجديد ببلاش
      E.fuel = 100; E.freeDone = true; E.refuels++;
      say(isEn() ? 'Station · first fill is free · fuel 100%' : 'محطة · تعبئة أولى مجانية · بنزين 100%');
      return { ok: true, paid: 0 };
    }
    const cost = fuelCost();
    if (cost <= 0) return { ok: false, why: 'ممتلئ' };
    if (!pay(cost)) { say('مفيش فلوس كفاية · التفويلة ' + cost + ' ج.م'); return { ok: false, why: 'cash', cost }; }
    E.spent += cost; E.fuel = 100; E.refuels++;
    say((isEn() ? 'Station · refuel · ' : 'محطة · تعبئة · ') + money(cost) + (isEn() ? ' · fuel 100%' : ' · بنزين 100%'));
    return { ok: true, paid: cost };
  }
  function repairNow() {
    const cost = repairCost();
    if (cost <= 0) return { ok: false, why: 'سليمة' };
    if (!pay(cost)) { say('مفيش فلوس كفاية · التصليح ' + cost + ' ج.م'); return { ok: false, why: 'cash', cost }; }
    E.spent += cost; E.dmg = 0; E.repairs++;
    say((isEn() ? 'Station · repair · ' : 'محطة · تصليح · ') + money(cost));
    return { ok: true, paid: cost };
  }

  function service() {
    const p = taxi.root.position, v = Math.abs(taxi.speed);
    let at = null;
    for (const s of stations) { if (Math.hypot(p.x - s.x, p.z - s.z) <= 11 && v <= 1.4) { at = s; break; } }
    if (!at) { if (hud && hud.station) hud.station(null); return null; }
    const info = { fuel: E.fuel, dmg: E.dmg, fuelCost: fuelCost(), repairCost: repairCost(), refuel: refuelNow, repair: repairNow };
    // الزرار بيعرض السعر قبل الدفع؛ واللاعب اللي مش معاه فلوس بيفوّل مجانًا أول مرة
    if (jobs.money() <= 1 && !E.freeDone) info.fuelCost = 0;
    if (hud && hud.station) hud.station(info);
    if (Date.now() - priceSaid > 12000) {
      priceSaid = Date.now();
      const c = info.fuelCost;
      say(t('محطة') + ' · ' + t('التفويلة') + ' ' + c + ' ' + t('ج.م') + ' · ' + t('دوس «تعبئة»'));
    }
    return info;
  }

  function update(dt) {
    const now = performance.now();
    const v = Math.abs(taxi.speed);
    const p = taxi.root.position;

    // الوقود
    E.fuel -= (CFG.fuel.idle + (v / 36) * CFG.fuel.perSpeed) * dt;
    if (E.fuel > 25) { fuelWarned[20] = false; fuelWarned[10] = false; }  // بعد التفويلة يرجع يحذّر تاني
    for (const th of [20, 10]) {
      if (E.fuel <= th && E.fuel > 0 && !fuelWarned[th]) {
        fuelWarned[th] = true;
        if (hud && hud.toast) hud.toast('البنزين ' + th + '% — فولّ من أقرب محطة', 3800, 'warn');
        say('البنزين ' + th + ' في المية — فولّ من أقرب محطة');
      }
    }
    if (E.fuel <= 0 && E.towT <= 0) {
      E.fuel = 0;
      if (v < 1) {
        // الونش بيحصل في الحالتين، والرسالة لازم تظهر في الحالتين
        // الغرامة نسبة من أجرة آخر مشوار: عقوبة أكبر من التصليح (60% مقابل 50%) بس مش أكتر من الأجرة
        const towFare = (jobs && jobs.state) ? (jobs.state().fare || 0) : 0;
        const towFine = Math.round(towFare * CFG.towPct);
        const paid = (jobs && jobs.spendUpTo) ? jobs.spendUpTo(towFine) : (pay(towFine) ? towFine : 0);
        E.towed++;
        E.towT = 6;   // الونش بياخد ٦ ثواني يوصل — مش بنزين فوري
        if (hud && hud.toast) {
          hud.toast('غرامة ' + towFine + ' ج.م · الونش جاي في ٦ ثواني' + (paid < towFine ? ' · خصم ' + paid + ' المتاح' : ''), 4400, 'danger');
        }
        say('خلص البنزين! ونش بـ' + towFine + ' ج.م · جاي في ٦ ثواني');
      }
      else say('البنزين خلص! وقّف العربية عشان الونش');
    }

    if (E.towT > 0) {
      E.towT -= dt;
      if (E.towT <= 0) {
        E.towT = 0; E.fuel = CFG.towRefill;
        if (hud && hud.toast) hud.toast('الونش وصّل · البنزين ' + CFG.towRefill + '%', 3200, 'warn');
        say('الونش وصّل · البنزين ' + CFG.towRefill + '%');
      }
    }
    if (E.dmg >= 1 && deadT <= 0) { deadT = 3; say('العربية باظت! استنى ٣ ثواني'); }
    if (deadT > 0) { deadT -= dt; if (deadT <= 0) { deadT = 0; E.dmg = 0.5; } }

    // أداء العربية حسب الضرر
    const limK = E.dmg >= CFG.dmgHeavy ? 0.65 : (E.dmg >= CFG.dmgStop ? 0.85 : 1);
    const accK = E.dmg >= CFG.dmgHeavy ? 0.60 : (E.dmg >= CFG.dmgStop ? 0.82 : 1);
    if (limK !== K.speed || accK !== K.power) {
      K.speed = K.grip = limK; K.power = accK;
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
        if (b) say('كومبو ×' + E.combo + ' · +' + b + ' ج.م');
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
      if (gate.eligible && d < CFG.radarWarn && d > CFG.radarHit && !c.warn) { c.warn = 1; say('لجنة/رادار قدامك! هدّي'); }
      if (d > CFG.radarWarn || !gate.eligible) c.warn = 0;
      if (gate.eligible && radarViolation(d,v,c.cool)) {
        c.cool = 12;
        // المخالفة بتتسجل دايمًا، والخصم بالمتاح، والتوست مستقل عن نتيجة الخصم
        const paidV = (jobs && jobs.spendUpTo) ? jobs.spendUpTo(CFG.violFine) : (pay(CFG.violFine) ? CFG.violFine : 0);
        E.viols++; E.combo = 0; violTrip = true;
        if (hud && hud.toast) {
          hud.toast('غرامة ' + CFG.violFine + ' ج.م · مخالفة لجنة' + (paidV < CFG.violFine ? ' · خصم ' + paidV + ' المتاح' : ''), 3900, 'danger');
        }
        if (hud && hud.violTick) hud.violTick('لجنة');
        if (hud && hud.warn) hud.warn('viol', 'مخالفة لجنة! -' + CFG.violFine + ' ج.م', 4000, 'danger');
        say('مخالفة لجنة! -١٥٠ ج.م');
      }
      if (c.lamp) c.lamp.rotation.y += dt * 3;
    }

    service(dt);

    // تحذيرات وتلميحات أول مرة
    if (E.fuel < 18 && !warnFuel) { warnFuel = true; say('البنزين قل'); }
    if (E.fuel > 25) warnFuel = false;
    if (E.dmg > 0.8 && !warnDmg) { warnDmg = true; say('العربية تعبانة'); }
    if (E.dmg < 0.6) warnDmg = false;
    if (E.dmg > 0.25 && !hintDmg) { hintDmg = true; say('العربية اتضررت. المحطة بتصلّحها'); }
    if (E.fuel < 30 && !hintFuel) { hintFuel = true; say('البنزين قل. فيه محطة على الخريطة'); }

    hudAcc += dt;
    if (hudAcc > 0.15) { hudAcc = 0; saveEco(); if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo }); }
  }

  if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo });

  return {
    update,
    setFuel: (v) => { E.fuel = Math.max(0, Math.min(100, Number(v) || 0)); },
    setFree: (v) => { E.freeDone = !!v; E.svc = 0; },
    free: () => ({ freeDone: E.freeDone, svc: Math.round(E.svc) }),
    // عدّاد المخالفات واحد بس: نفس عدّاد الـHUD اللي الكارت بيقرأ منه
    state: () => ({ fuel: Math.round(E.fuel * 10) / 10, dmg: Math.round(E.dmg * 100) / 100, combo: E.combo, viols: (hud && hud.peekViolsCount ? hud.peekViolsCount() : E.viols), spent: Math.round(E.spent), refuels: E.refuels, repairs: E.repairs, towed: E.towed, stations: stations.length, committees: committees.length, solid: solidN }),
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
      E.dmg = 0; E.repairs++; saveEco();
      if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo });
      return true;
    },
    stationInfo: () => { const i = service(); return i ? { fuel: i.fuel, fuelCost: i.fuelCost, repairCost: i.repairCost } : null; },
    refuel: () => refuelNow(), repair: () => repairNow(), money: () => jobs.money(),
    impact,
    hitInfo: () => lastHit,
    hitLog: () => hitLog.slice(),
    clearHits: () => { hitLog.length = 0; },
    qaSet: (o) => { if (o && typeof o.fuel === 'number') E.fuel = Math.max(0, Math.min(100, o.fuel)); if (o && typeof o.dmg === 'number') E.dmg = Math.max(0, Math.min(1, o.dmg)); if (o && typeof o.money === 'number') { const d = o.money - jobs.money(); if (jobs.addMoney) jobs.addMoney(d); } }
  };
}
