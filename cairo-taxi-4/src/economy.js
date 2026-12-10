// الاقتصاد والضرر: بنزين + ضرر + كومبو + مخالفات اللجان والرادار + محطات بنزين وخدمة
// الأرقام منقولة من 3.1.0 (js/config.js + js/game.js) ومكتوبة من جديد على محرك 4.0
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { STREETS } from './city.js';
import { boothTex, shopSignTex } from './tex.js';

const CFG = {
  fuel: { idle: 0.03, perSpeed: 0.12, price: 1.2 },
  refuelRate: 35, repairRate: 0.25, repairPrice: 160,
  towFine: 50, towRefill: 20,
  violFine: 150, radarWarn: 65, radarHit: 13, radarSpeed: 16.7,
  dmgStop: 0.6, dmgHeavy: 0.85,
  comboMax: 8, comboBonus: 8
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
  const E = { fuel: 100, dmg: 0, combo: 0, viols: 0, spent: 0, refuels: 0, repairs: 0, towed: 0, svc: 0, freeDone: false };
  let lastTrips = jobs ? jobs.state().trips : 0, comboHook = false;
  let violTrip = false, prevV = 0, deadT = 0, hudAcc = 0;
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
    const signTex = shopSignTex(scene, { ar: 'بنزين', en: 'FUEL · 24H', bg: '#123c2a', fg: '#ffffff', accent: '#38e08a' });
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
    const priceTex = shopSignTex(scene, { ar: '١٫٢ ج.م / وحدة', en: '1.2 EGP / UNIT', bg: '#0f2233', fg: '#ffffff', accent: '#39d98a' });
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
        w.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setFriction(0.7), rb);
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

  // ---------- لجان/رادار ----------
  const committees = [];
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
    booth.position.set(p.x, 1.1, p.z); booth.material = matLit('#ffffff', boothTex(scene, 256)); booth.isPickable = false;
    const lamp = MeshBuilder.CreateSphere('cmLamp' + i, { diameter: 0.5, segments: 8 }, scene);
    lamp.position.set(p.x, 2.5, p.z); lamp.material = matGlow('#ff3b3b'); lamp.isPickable = false;
    for (let k = 0; k < 3; k++) {
      const cone = MeshBuilder.CreateCylinder('cmCone' + i + k, { diameterTop: 0.06, diameterBottom: 0.42, height: 0.7 }, scene);
      cone.position.set(p.x + (k - 1) * 1.6, 0.35, p.z + 2.4); cone.material = matGlow('#ff8a1e'); cone.isPickable = false;
    }
    committees.push({ x: p.x, z: p.z, warn: 0, cool: 0, lamp });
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

  let priceSaid = 0, curbT = 0, kerbCool = 0, vPeak = 0, vPeakT = 0;
  // شريط الرصيف: ٢٫٢ م من حرف البلوك (مينا: ٣ م = صفر، ١٫٥ م = مخالفة → المنطقة سليمة)
  // العيب كان التكرار: القفل بيفتح أول ما العربية تدخل الشريط وبيقفل لما تخرج منه
  const KERB_BAND = 2.2, KERB_CLEAR = KERB_BAND + 0.9, KERB_RESET_T = 6;
  let kerbLatched = false, kerbClearT = 0;
  // الرصيف ملوش collider في المدينة، فالمخالفة بتتحسب هندسيًا:
  // العربية في شريط الرصيف (٤ م من حرف البلوك) وسرعتها بين ٣ و٣٠ كم/س
  // أقرب مسافة لأي حرف بلوك (٠ = جوّه البلوك). الرصيف ملوش collider، فبنقيس مسافة.
  function kerbDist(p) {
    const B = (opts && opts.blocks) || [];
    // الجزيرة الوسطى بتتحسب رصيف زي أي بلوك
    const ISL = (opts && opts.islands) || [];
    let best = 1e9;
    for (let i = 0; i < B.length; i++) {
      const b = B[i];
      if (p.x < b.x0 - 3 || p.x > b.x1 + 3 || p.z < b.z0 - 3 || p.z > b.z1 + 3) continue;
      const dx = Math.max(b.x0 - p.x, 0, p.x - b.x1);
      const dz = Math.max(b.z0 - p.z, 0, p.z - b.z1);
      const d = Math.hypot(dx, dz);
      if (d < best) best = d;
    }
    for (let i = 0; i < ISL.length; i++) {
      const b = ISL[i];
      if (p.x < b.x0 - 3 || p.x > b.x1 + 3 || p.z < b.z0 - 3 || p.z > b.z1 + 3) continue;
      const dx = Math.max(b.x0 - p.x, 0, p.x - b.x1);
      const dz = Math.max(b.z0 - p.z, 0, p.z - b.z1);
      const d = Math.hypot(dx, dz);
      if (d < best) best = d;
    }
    return best;
  }
  // مخالفة واحدة لكل تلامس: بعد المخالفة الكاشف يقفل لحد ما العربية تبعد عن الشريط
  function kerbStep(p, v, dt) {
    const d = kerbDist(p);
    if (kerbLatched) {
      if (d > KERB_CLEAR) { kerbClearT += dt; if (kerbClearT >= KERB_RESET_T) { kerbLatched = false; kerbClearT = 0; } }
      else kerbClearT = 0;
      return false;
    }
    if (v > 0.55 && v < 12 && d < KERB_BAND) { kerbLatched = true; kerbClearT = 0; return true; }
    return false;
  }
  function fuelCost() { return Math.ceil(Math.max(0, 100 - E.fuel) * CFG.fuel.price); }
  function repairCost() { return Math.ceil(Math.max(0, E.dmg) * CFG.repairPrice); }

  function refuelNow() {
    const money = jobs.money();
    if (money <= 1 && !E.freeDone) {          // أول تفويلة للاعب الجديد ببلاش
      E.fuel = 100; E.freeDone = true; E.refuels++;
      say('محطة · تعبئة أولى مجانية · بنزين 100%');
      return { ok: true, paid: 0 };
    }
    const cost = fuelCost();
    if (cost <= 0) return { ok: false, why: 'ممتلئ' };
    if (!pay(cost)) { say('مفيش فلوس كفاية · التفويلة ' + cost + ' ج.م'); return { ok: false, why: 'cash', cost }; }
    E.spent += cost; E.fuel = 100; E.refuels++;
    say('محطة · تعبئة · ' + cost + ' ج.م · بنزين 100%');
    return { ok: true, paid: cost };
  }
  function repairNow() {
    const cost = repairCost();
    if (cost <= 0) return { ok: false, why: 'سليمة' };
    if (!pay(cost)) { say('مفيش فلوس كفاية · التصليح ' + cost + ' ج.م'); return { ok: false, why: 'cash', cost }; }
    E.spent += cost; E.dmg = 0; E.repairs++;
    say('محطة · تصليح · ' + cost + ' ج.م');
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
      say(c > 0 ? ('محطة · التفويلة ' + c + ' ج.م · دوس «تعبئة»') : 'محطة · التفويلة مجانية · دوس «تعبئة»');
    }
    return info;
  }

  function update(dt) {
    const now = performance.now();
    const v = Math.abs(taxi.speed);
    const p = taxi.root.position;

    // الوقود
    E.fuel -= (CFG.fuel.idle + (v / 36) * CFG.fuel.perSpeed) * dt;
    if (E.fuel <= 0) {
      E.fuel = 0;
      if (v < 1) {
        // الونش بيحصل في الحالتين، والرسالة لازم تظهر في الحالتين
        const paid = (jobs && jobs.spendUpTo) ? jobs.spendUpTo(CFG.towFine) : (pay(CFG.towFine) ? CFG.towFine : 0);
        E.towed++;
        E.fuel = CFG.towRefill;
        if (hud && hud.toast) {
          hud.toast('غرامة ' + CFG.towFine + ' ج.م · ونش (البنزين خلص)' + (paid < CFG.towFine ? ' · خصم ' + paid + ' المتاح' : ''), 4400, 'danger');
        }
        say('خلص البنزين! ونش بـ' + CFG.towFine + ' ج.م · ٢٠% بنزين');
      }
      else say('البنزين خلص! وقّف العربية عشان الونش');
    }

    // الضرر من الخبطات (فرق سرعة كبير في فريم)
    const drop = prevV - v; prevV = v;
    // احتكاك الرصيف: كاشف هندسي مستقل عن الفيزيك
    if (kerbCool > 0) kerbCool -= dt;
    if (kerbStep(p, v, dt)) {
      kerbCool = 0.5;
      if (hud && hud.violTick) hud.violTick('رصيف');
      if (hud && hud.toast) hud.toast('رصيف · مخالفة', 1800, 'warn');
    }
    // الخبطة بتتقاس على أعلى سرعة في آخر ٠٫٤ ث: الحاجز بيمتص السرعة على كام فريم،
    // ففرق فريم واحد كان بيطلع ضرر صغير (٠٫٢ على ١٠٠ كم/س)
    if (v >= (vPeak || 0)) { vPeak = v; vPeakT = now; }
    else if (now - (vPeakT || 0) > 400) { vPeak = v; vPeakT = now; }
    const impact = (vPeak || 0) - v;
    if (impact > 4 && v < vPeak - 4) {
      if (v < 4.17 && impact < 8) {
        if (now - (curbT || 0) > 2) { curbT = now; }
      } else {
        E.dmg = Math.min(1, E.dmg + Math.min(0.35, impact * 0.014));
        E.combo = 0; violTrip = true;
        vPeak = v;
        if (hud && hud.violTick) hud.violTick('خبطة');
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
        if (violTrip) { E.combo = 0; say('الكومبو راح — خبطة أو مخالفة'); return 0; }
        E.combo = Math.min(CFG.comboMax, E.combo + 1);
        const b = E.combo * CFG.comboBonus;
        if (b) say('كومبو ×' + E.combo + ' · +' + b + ' ج.م');
        return b;
      });
    }
    if (jobs) {
      const st = jobs.state();
      if (st.trips > lastTrips) { lastTrips = st.trips; violTrip = false; }
    }

    // اللجان والرادار
    for (const c of committees) {
      const d = Math.hypot(p.x - c.x, p.z - c.z);
      if (c.cool > 0) c.cool -= dt;
      if (d < CFG.radarWarn && d > CFG.radarHit && !c.warn) { c.warn = 1; say('لجنة/رادار قدامك! هدّي'); }
      if (d > CFG.radarWarn) c.warn = 0;
      if (d <= CFG.radarHit && v > CFG.radarSpeed && c.cool <= 0) {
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
    if (hudAcc > 0.15) { hudAcc = 0; if (hud && hud.setEco) hud.setEco({ fuel: E.fuel, dmg: E.dmg, combo: E.combo }); }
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
    stationInfo: () => { const i = service(); return i ? { fuel: i.fuel, fuelCost: i.fuelCost, repairCost: i.repairCost } : null; },
    refuel: () => refuelNow(), repair: () => repairNow(), money: () => jobs.money(),
    kerbStep, kerbDist, resetKerb: () => { kerbLatched = false; kerbClearT = 0; },
    qaSet: (o) => { if (o && typeof o.fuel === 'number') E.fuel = Math.max(0, Math.min(100, o.fuel)); if (o && typeof o.money === 'number') { const d = o.money - jobs.money(); if (jobs.addMoney) jobs.addMoney(d); } }
  };
}
