import { saveKey } from './qa-mode.js';
import { isEn, money as fmtMoney, num, t as tr, tLine } from './i18n.js';
import { humanActor } from './character-asset.js';
// باص المهام: أنواع (مشوار / بعدّاد وقت / توصيل / وقفات / مطاردة) + عداد أجرة + بقشيش + محفظة
// التصميم منقول من 3.1.0 (modules/missions.js) ومكتوب من جديد على محرك 4.0
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { STREETS, AREA, GRID } from './city.js';
import { createPassenger } from './passenger.js';

const KEY = 'cairo-taxi4.wallet.v1';
// مضاعف أجرة المركبة (توك توك ٠٫٨ · ميكروباص ١٫٣٥ …) — بيتظبط من طبقة الميتا
let vehFareMul = 1;
const PICKUP_RANGE=10.0, PICKUP_EPS=.01, BOARD_SPEED=20/3.6, ROAD_EDGE_BUFFER=.35, STREET_PASSENGER_SETBACK=.80, ABANDON_SECONDS=60;
/* b1127 (الإدارة): صبر الراكب المستنى على الأسفلت — ٩٠ ثانية من لحظة وصول العربية
   لنقطة الالتقاط، مش من لحظة الركوب. لما يخلص الراكب يمشى والمشوار يتلغى، ومفيش غرامة. */
const PICKUP_PATIENCE=90;
/* b1127 (الإدارة): العدّاد يبدأ من ٣٠ متر — حلقة الركوب ١٠ متر والركوب تلقائى جوّاها،
   فالعدّاد من ١٠ كان هيبقى كود ميت فى اللعب العادى. ٣٠ م = اللاعب بيشوف الرقم وهو قرّب. */
const PICKUP_NEAR=30;
// مدى طول المشوار (متر طريق) حسب عدد المشاوير المكتملة: المشوار الأول قصير، وبعده الطول العادي.
// نفس الجدول بيستخدمه restock (وجهة الزبون المستني) وresetJob، فالأجرة في القائمة = الأجرة الفعلية.
// لو عايز سلّم تدريجي بدل القفزة: [[160,340],[250,550],[350,750],[420,950]]
const TRIP_RANGES = [[160, 340], [420, 950]];
const tripRange = (trips) => TRIP_RANGES[Math.min(Math.max(0, trips | 0), TRIP_RANGES.length - 1)];
// أنواع الزباين: كل نوع بيفرق في الأجرة/البقشيش/الوقت — عشان اختيار اللاعب يبقى له معنى.
// المُعدّلات مسنودة على نفس المعادلة: (20 + 0.045 × متر) × مُعدّل النوع، وبحد أقصى 1.3.
const PAX_KINDS = [
  { id: 'normal', ar: 'عادي',        fare: 1.00, tip: 0.00, timeMul: 1.00 },
  { id: 'family', ar: 'عيلة أو شنطة',   fare: 1.00, tip: 0.35, timeMul: 1.05 },
  { id: 'long',   ar: 'مشوار بعيد',  fare: 1.20, tip: 0.05, timeMul: 1.00 },
  { id: 'urgent', ar: 'مستعجل',      fare: 1.30, tip: 0.00, timeMul: 0.85 }
];
const kindOf = (slot) => PAX_KINDS[((slot.id + (slot.generation || 0)) % PAX_KINDS.length + PAX_KINDS.length) % PAX_KINDS.length];
const NAMES = ['باسم', 'هدى', 'عم صابر', 'سلمى', 'محمود', 'نادية', 'كريم', 'فاطمة', 'مصطفى', 'ياسمين'];
const NAMES_EN = ['Bassem', 'Hoda', 'Uncle Saber', 'Salma', 'Mahmoud', 'Nadia', 'Karim', 'Fatma', 'Mostafa', 'Yasmine'];
const NAME_EN = { 'باسم': 'Bassem', 'هدى': 'Hoda', 'عم صابر': 'Uncle Saber', 'سلمى': 'Salma', 'محمود': 'Mahmoud', 'نادية': 'Nadia', 'كريم': 'Karim', 'فاطمة': 'Fatma', 'مصطفى': 'Mostafa', 'ياسمين': 'Yasmine' };
// الأسماء بتتولد وقت التسخين قبل ما اللغة تتحدد، فبنترجمها وقت العرض
const nmOut = (n) => (isEn() && NAME_EN[n]) ? NAME_EN[n] : n;
const nameAt = (i) => (isEn() ? NAMES_EN[i % NAMES_EN.length] : NAMES[i % NAMES.length]);
const PLACES = ['وسط البلد', 'ميدان التحرير', 'كورنيش النيل', 'رمسيس', 'بورسعيد', 'الجلاء', 'قصر النيل', 'التحرير', 'محمد محمود', 'الجمهورية', 'الألفي', 'عماد الدين'];
const PLACES_EN = {
  'وسط البلد': 'Downtown Cairo', 'ميدان التحرير': 'Tahrir Square', 'كورنيش النيل': 'Nile Corniche',
  'رمسيس': 'Ramses', 'بورسعيد': 'Port Said', 'الجلاء': 'El Galaa', 'قصر النيل': 'Qasr El Nil',
  'التحرير': 'El Tahrir', 'محمد محمود': 'Mohamed Mahmoud', 'الجمهورية': 'El Gomhoreya',
  'الألفي': 'El Alfy', 'عماد الدين': 'Emad El Din', 'مكانك': 'Your location'
};
const toLatin = (v) => String(v == null ? '' : v)
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
const plc = (p) => isEn() ? toLatin(PLACES_EN[p] || p) : p;
// أسماء الشوارع بتتقصّر بدل ما تتقطع بنقط: Street→St. و«شارع» بتتشال في العربي.
const shortStreet = (t) => String(t || '')
  .replace(/\s+Street$/i, ' St.').replace(/\s+Road$/i, ' Rd.').replace(/\s+Avenue$/i, ' Ave.')
  .replace(/^شارع\s+/, '').replace(/\s+$/, '');
const streetLabel = s => !s ? '' : isEn() ? shortStreet(toLatin(s.en || plc(s.ar))) : shortStreet(s.ar);

const readMoney = () => { try { return Math.max(0, parseInt(localStorage.getItem(saveKey(KEY)) || '0', 10) || 0); } catch (e) { return 0; } };
const writeMoney = (v) => {
  // b639: ممنوع نكتب NaN/undefined/فاضي في المحفظة — ده اللي كان بيصفّر فلوس اللاعب.
  const n = Number(v);
  if (!isFinite(n)) return;
  try { localStorage.setItem(saveKey(KEY), String(Math.max(0, Math.round(n)))); } catch (e) {}
};
// عدد المشاوير المكتملة بيتحفظ لوحده (مفتاح بإصدار): منه طول المشوار في TRIP_RANGES،
// فمن غيره اللاعب اللي بيرجع بيلاقي المشوار الأول قصير تاني كل مرة.
const TRIPS_KEY = 'ct4.trips.v1';
const readTrips = () => { try { const j = JSON.parse(localStorage.getItem(TRIPS_KEY) || 'null'); return (j && j.v === 1 && isFinite(j.trips)) ? Math.max(0, j.trips | 0) : 0; } catch (e) { return 0; } };
const writeTrips = (v) => { try { localStorage.setItem(TRIPS_KEY, JSON.stringify({ v: 1, trips: v | 0 })); } catch (e) {} };

// نقطة الوقوف على حرف الرصيف (مش نص الشارع) + مكان الزبون على الرصيف نفسه
// قاعدة التقييم (مكتوبة عشان تبقى مرجع):
//   كل مخالفة = نقطة، وكل خبطة = نقطة.
//   النقاط: 0 → A · 1 → B · 2-3 → C · 4-5 → D · 6+ → F
//   البقشيش: 25% ناقص 5% لكل نقطة (5 نقاط = صفر بقشيش).
//   مشوار فاشل (ok=false) → F وأجرة صفر. تعدية الوقت → C كحد أقصى.
export function gradeFor(o) {
  const viols = Math.max(0, o.viols || 0);
  // المخالفات والخبطات عدّادين منفصلين: tripViols مش بيعدّ الخبطات (hud.violTick).
  // الحبس القديم Math.min(viols, bumps) كان بيصفّر الخبطات لما مفيش مخالفات،
  // فمشوار بـ4 خبطات طلع A وبقشيش 25% بدل D وصفر.
  const bumps = Math.max(0, o.bumps || 0);
  const score = viols + bumps;   // الخبطة نقطة واحدة زي المخالفة (قرار b265): 4 خبطات = D +5%
  if (o.ok === false) return { grade: 'F', score, tipRate: 0 };
  const grade = score >= 6 ? 'F' : score >= 4 ? 'D' : score >= 2 ? 'C' : !o.inTime ? 'C' : score === 1 ? 'B' : 'A';
  const tipRate = o.inTime ? Math.max(0, 0.25 - score * 0.05) : 0;
  return { grade, score, tipRate };
}

// حدود آمنة لنقاط المشاوير: ٦٠ م جوّه حدود المدينة، وشرق ضفة النيل.
// قبل كده الحرس كان AREA.x0 + 10 = -535 — وAREA.x0 (-545) ورا النيل (بيبدأ -462)،
// فالمولّد كان بيقدر يحط وجهة على المية أو على حد الخريطة، والمشوار بيتلغي فورًا
// لأن العربية مبتوصلش لها. (شكوى مينا على b111: 600 م فشل 4/4.)
// اتجاه لفة المساعدة: forward بتاع العربية = (sin yaw, cos yaw) وsteer الموجب بيزوّد
// الـyaw (بيلف يمين الشاشة). فالزاوية ang اللي بتطلع من cross/dot سالبة لما الهدف على
// يمين العربية، وعشان كده اللفة = -ang.
const ASSIST_SIGN = -1;
const NILE_BANK = Math.min(...STREETS.filter((s) => s.axis === 'z').map((s) => s.c - s.w / 2));
const SAFE = { x0: NILE_BANK + 2, x1: AREA.x1 - 60, z0: AREA.z0 + 60, z1: AREA.z1 - 60 };
const safeSpot = (x, z) => x >= SAFE.x0 && x <= SAFE.x1 && z >= SAFE.z0 && z <= SAFE.z1;

// مسافة الطريق المتوقعة على شبكة الشوارع (مانهاتن): دايمًا أطول من المستقيمة.
// الوقت كان بيتحسب على المستقيمة، فأي مشوار فيه لفّات كان مستحيل يخلص.
function roadDist(a, b) {
  const dx = Math.abs(a.x - b.x), dz = Math.abs(a.z - b.z);
  return (dx + dz) * 1.02;
}
function spotOnStreet(near, minD, maxD, minStraight = 0) {
  const make = (s, t, side) => {
    const off = side * (s.w / 2 - 1.5);
    const p = s.axis === 'z' ? { x: s.c + off, z: t } : { x: t, z: s.c + off };
    const wo = side * (s.w / 2 + 1.9);
    const walk = s.axis === 'z' ? { x: s.c + wo, z: t } : { x: t, z: s.c + wo };
    return { x: p.x, z: p.z, s, walk, side };
  };
  const target = near ? minD + Math.random() * (maxD - minD) : 0;
  let best = null, bestErr = Infinity, beyond = null, beyondD = Infinity;
  function consider(s, t, side) {
    const p = make(s, t, side);
    if (!safeSpot(p.x, p.z)) return;
    if (!near) { best = p; return; }
    if (straight(p, near) < minStraight) return;
    const d = roadDist(p, near);
    if (d < minD) return;  // Never relax the minimum, even when random sampling misses.
    if (d > maxD) {
      if (d < beyondD) { beyondD = d; beyond = p; }
      return;
    }
    const err = Math.abs(d - target);
    if (err < bestErr) { bestErr = err; best = p; }
  }
  for (let i = 0; i < 260; i++) {
    const st = STREETS[(Math.random() * STREETS.length) | 0];
    consider(st, st.from + 6 + Math.random() * (st.to - st.from - 12), Math.random() < 0.5 ? -1 : 1);
    if (!near && best) return best;
  }
  if (best) return best;
  // A failed random sample must not produce a zero-length trip.
  for (const st of STREETS) {
    for (let t = st.from + 6; t <= st.to - 6; t += 12) {
      consider(st, t, -1); consider(st, t, 1);
      if (!near && best) return best;
    }
  }
  return best || beyond;
}

// أقل مسافة مستقيمة بين الاستلام والتوصيل. roadDist مانهاتن، فالنقطة اللي على الناحية
// التانية من الشارع أو على نفس التقاطع بتعدّي المدى وهي على أمتار من اللاعب — والمشوار
// بيخلص قبل ما يبدأ (كان بيطلع «نقطة الاستلام = نقطة التوصيل»).
const MIN_LEG = 80;
const straight = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function rideDestination(pick, trips, requested) {
  const [lo, hi] = tripRange(trips);
  if (requested && safeSpot(requested.x, requested.z) && roadDist(pick, requested) >= lo && straight(pick, requested) >= MIN_LEG) return requested;
  return spotOnStreet(pick, lo, hi, MIN_LEG);
}

export function createJobs(scene, taxi, hud) {
  const test = (() => { try { return __CT4_QA_BUILD__ && new URLSearchParams(location.search).get('qa')==='1' && new URLSearchParams(location.search).has('jobtest'); } catch (e) { return false; } })();
  let money = readMoney();
  let bonusHook = null;   // economy بيحسب مكافأة الكومبو جوه المشوار عشان الكارت = فرق الرصيد
  let aud = null, simMs = 0;
  // قياس الوقفات: «١٨ وقفة» لوحدها مش بتقول المشوار كان مستحيل ولا عادي —
  // المهم الوقت الضايع في الوقوف كنسبة من زمن المشوار.
  let stopLatch = false;
  const stall = { active: false, t: 0, seg: 0, segX: 0, segZ: 0, points: [], total: 0, tripT: 0, last: null };
  let updN = 0;   // عدّاد نداءات update — للتشخيص: هل الحلقة شغالة بعد نهاية المشوار؟
  const J = {
    state: 'idle',            // idle | pickup | drop | chase | done
    kind: 'ride',
    pick: null, legs: [], leg: 0,
    name: NAMES[0], place: PLACES[0],
    meters: 0, fare: 0, limit: 0, t0: 0, wait: 0,
    paid: 0, trips: readTrips(), failed: false,
    spec: null, chase: null
  };

  // ---------- ماركر ----------
  let faceTo = null;
  const ring = MeshBuilder.CreateTorus('jobRing', { diameter: 9, thickness: 0.5, tessellation: 24 }, scene);
  const ringMat = new StandardMaterial('jobRingMat', scene);
  ringMat.emissiveColor = new Color3(1, 0.78, 0.15); ringMat.diffuseColor = new Color3(0, 0, 0);
  ringMat.disableLighting = true; ringMat.zOffset = -2;   // ما يتعاركش مع الأسفلت
  ring.material = ringMat; ring.isPickable = false;
  /* b585 (مينا/المالك): الماركر كان عمود 0.7×2.4 مش باين من بعيد، واللاعب مكانش عارف
     يروح فين. بقى عمود 7 متر رفيع + الحلقة زي ما هي. */
  const pin = MeshBuilder.CreateBox('jobPin', { width: 0.55, height: 7, depth: 0.55 }, scene);
  const pinMat = new StandardMaterial('jobPinMat', scene);
  pinMat.emissiveColor = new Color3(1, 0.78, 0.15); pinMat.diffuseColor = new Color3(0, 0, 0);
  pinMat.disableLighting = true; pin.material = pinMat; pin.isPickable = false;

  // ---------- الراكب (موديل بشري + أنيميشن ركوب/نزول) ----------
  // Six independently selectable passengers use five shared instance batches.
  const waiting = [];
  const templates = [];
  function waitingPart(mesh, color, y, x = 0) {
    const m = new StandardMaterial(mesh.name + 'Mat', scene);
    m.diffuseColor = Color3.FromHexString(color);
    m.specularColor.set(0.03, 0.03, 0.03);
    if (y > 2) { m.disableLighting = true; m.emissiveColor = Color3.FromHexString(color); }
    mesh.material = m; mesh.isVisible = false; mesh.isPickable = false;
    templates.push({ mesh, x, y });
  }
  waitingPart(MeshBuilder.CreateCapsule('waitTorso', {height:0.68,radius:0.17,tessellation:8}, scene), '#57728b', 1.13);
  waitingPart(MeshBuilder.CreateSphere('waitHead', {diameter:0.22,segments:8}, scene), '#b87a4f', 1.65);
  const legs = MeshBuilder.CreateCapsule('waitLegs', {height:0.81,radius:0.073,tessellation:6}, scene);
  waitingPart(legs, '#28313b', 0.47,0.086);
  const arms = MeshBuilder.CreateCapsule('waitArms', {height:0.56,radius:0.055,tessellation:6}, scene);
  waitingPart(arms, '#57728b', 1.08, 0.22);
  const marker = MeshBuilder.CreateCylinder('waitPin', {height:0.76,diameterTop:0.7,diameterBottom:0,tessellation:4}, scene);
  waitingPart(marker, '#ffcd49', 2.75);
  // عدد الزباين المستنيين بيكبر مع المشاوير المكتملة: 6 في الأول، وواحد زيادة
  // كل مشوارين، لحد 10. الخانة الجديدة بتتعمل وقت الحاجة بس، فمفيش كلفة على اللاعب الجديد.
  const WAIT_BASE = 6, WAIT_MAX = 10;
  const activeWait = () => Math.min(WAIT_MAX, WAIT_BASE + Math.floor(J.trips / 2));
  function makeSlot(i) {
    const pieces = templates.map(({mesh,y,x}) => ({node:mesh.createInstance(mesh.name+i),y,x}));
    pieces.push({node:arms.createInstance('waitArmOther'+i), y:1.08,x:-0.22});
    pieces.push({node:legs.createInstance('waitLegOther'+i), y:0.47,x:-0.086});
    for (const {node} of pieces) {node.isPickable=false;node.setEnabled(false);}
    const actor=humanActor(scene);
    actor.loaded.then(()=>showWaiting());
    const slot = {id:i, pieces, actor};
    waiting.push(slot);
    return slot;
  }
  for (let i=0; i<WAIT_BASE; i++) makeSlot(i);
  // حلقة أرضية تحت كل زبون مستني: بتفضل مع السهم فوق دماغه، مش بدله
  const waitRing = MeshBuilder.CreateTorus('waitRingT', { diameter: 8.0, thickness: 0.30, tessellation: 28 }, scene);
  const waitRingMat = new StandardMaterial('waitRingMat', scene);
  waitRingMat.emissiveColor = Color3.FromHexString('#ffcd49'); waitRingMat.diffuseColor = new Color3(0, 0, 0);
  waitRingMat.disableLighting = true; waitRingMat.zOffset = -2; waitRingMat.alpha = 0.85;
  waitRingMat.backFaceCulling = false;
  waitRing.material = waitRingMat; waitRing.isVisible = false; waitRing.isPickable = false;
  for (const w of waiting) { if (!w.ring) { w.ring = waitRing.createInstance('waitRing' + w.id); w.ring.isPickable = false; w.ring.setEnabled(false); } }

  // الخانات فوق العدد المسموح بتتفضّى وتختفي، فاللوب اللي بيلف على waiting
  // بيفضل شغال زي ما هو (أي w.pick معناها خانة نشطة)
  function syncWaitSlots() {
    const n = activeWait();
    while (waiting.length < n) {
      const s2 = makeSlot(waiting.length);
      if (waitRing) { s2.ring = waitRing.createInstance('waitRing' + s2.id); s2.ring.isPickable = false; s2.ring.setEnabled(false); }
    }
    for (const w of waiting) {
      if (w.id < n || !w.pick) continue;
      w.pick = null;
      if (w.ring) w.ring.setEnabled(false);
      if (w.actor) w.actor.show(false);
      for (const { node } of w.pieces) node.setEnabled(false);
      w.visible = false;
    }
  }

  function restock(slot, near) {
    const options = [];
    for (const st of STREETS) for (const side of [-1, 1]) for (let i=0;i<GRID.n-1;i++) {
      const t = GRID.g0 + (i + 0.5) * GRID.sp;
      const stop = st.w/2 - 1.5, pavement = st.w/2 + STREET_PASSENGER_SETBACK;
      const p = st.axis === 'z' ? {x:st.c+side*stop,z:t,walk:{x:st.c+side*pavement,z:t}} : {x:t,z:st.c+side*stop,walk:{x:t,z:st.c+side*pavement}};
      if (!safeSpot(p.x,p.z) || !safeSpot(p.walk.x,p.walk.z)) continue;
      if (p.x > 10 && p.x < 170 && p.z > 10 && p.z < 170) continue;
      if (Math.hypot(p.x-near.x,p.z-near.z) < 36) continue;
      if (slot.pick && Math.hypot(p.x-slot.pick.x,p.z-slot.pick.z)<75) continue;
      if (waiting.some(w=> w!==slot && w.pick && Math.hypot(w.pick.x-p.x,w.pick.z-p.z)<75)) continue;
      options.push({...p,s:st,side});
    }
    if (!options.length) return;
    options.sort((a,b)=>Math.hypot(a.x-near.x,a.z-near.z)-Math.hypot(b.x-near.x,b.z-near.z));
    const local = options.filter(p=>Math.hypot(p.x-near.x,p.z-near.z)<202);
    const pool = local.length ? local : options;
    const generation=slot.generation||0;
    slot.pick=pool[Math.min(pool.length-1,(slot.id*2+generation*5)%9)];
    // مفيش اسم بيتكرر في نفس الدفعة: القايمة كانت بتطلع «هدى» مرتين قدام اللاعب
    {
      const used=new Set();
      for(const w of waiting) if(w!==slot && w.pname && w.id<activeWait()) used.add(w.pname);
      let ni=(slot.id*7+generation*3+1)%NAMES.length;
      for(let t=0;t<NAMES.length && used.has(NAMES[ni]);t++) ni=(ni+1)%NAMES.length;
      slot.pname=NAMES[ni];
    }
    slot.kind=kindOf(slot);
    try { slot.dest=rideDestination(slot.pick, J.trips); } catch(e) { slot.dest=null; }
    const p=slot.pick, yaw=Math.atan2(p.x-p.walk.x,p.z-p.walk.z);
    slot.actor.root.position.set(p.walk.x,0.06,p.walk.z);slot.actor.root.rotation.y=yaw;
    slot.actor.tone(slot.id+(slot.generation||0));
    slot.generation=(slot.generation||0)+1;
    if (slot.ring) { slot.ring.position.set(p.walk.x, 0.07, p.walk.z); slot.ring.setEnabled(true); }
    for (const {node,x,y} of slot.pieces) {
      node.position.set(p.walk.x + x*Math.cos(yaw), y + 0.06, p.walk.z - x*Math.sin(yaw));
      node.rotation.y=yaw;
    }
  }
  function showWaiting() {
    const p=pos();
    for (const w of waiting) {
      const on=!!(w.pick && Math.hypot(w.pick.x-p.x,w.pick.z-p.z) < 245);
      const realistic=w.actor.ready();
      if (w.visible !== on || w.realistic !== realistic) {
        w.visible=on; w.realistic=realistic; w.actor.show(on);
        if (w.ring) w.ring.setEnabled(on);
        for (const {node} of w.pieces) node.setEnabled(on&&(node.name.startsWith('waitPin')||!realistic));
      }
    }
  }
  const paxModel = createPassenger(scene);
  let assistDir = 0;
  let walkAway = null;   // الراكب اللي نزل ومشي (لما الوقت يخلص)

  // ---------- عربية الهروب (المطاردة) ----------
  const chaseBody = MeshBuilder.CreateBox('chaseBody', { width: 1.7, height: 0.95, depth: 3.7 }, scene);
  const chaseMat = new StandardMaterial('chaseMat', scene);
  chaseMat.diffuseColor = new Color3(0.55, 0.08, 0.1); chaseMat.emissiveColor = new Color3(0.18, 0.02, 0.02);
  chaseBody.material = chaseMat; chaseBody.isPickable = false;
  const chaseRoof = MeshBuilder.CreateBox('chaseRoof', { width: 1.45, height: 0.6, depth: 1.7 }, scene);
  chaseRoof.material = chaseMat; chaseRoof.isPickable = false;
  const chase = [chaseBody, chaseRoof];

  const fwdOf = () => {
    const q = taxi.root.rotationQuaternion || Quaternion.Identity();
    return new Vector3(0, 0, 1).rotateByQuaternionToRef(q, new Vector3());
  };
  const pos = () => taxi.root.position;
  const dist = (t) => { const p = pos(); return Math.hypot(t.x - p.x, t.z - p.z); };
  // وقت السباق الهود بيعرض السباق بس — نصوص الفري رووم (قرّب/وقّف…) مالهاش لازمة
  const say = (text, holdMs) => { if (document.body && document.body.classList.contains('racing')) return; if (hud.setJob) hud.setJob(text, holdMs); };
  const onStreetEdge=(p,s)=>{
    if(!s?.axis)return false;
    const along=s.axis==='z'?p.z:p.x, cross=s.axis==='z'?p.x:p.z;
    return along>=s.from&&along<=s.to&&Math.abs(cross-s.c)<=s.w/2+ROAD_EDGE_BUFFER;
  };
  function streetPickupRoad(p,pick){
    const s=pick.s;
    if(!s?.axis)return false;
    const along=s.axis==='z'?p.z:p.x;
    if(along<s.from||along>s.to)return false;
    const cross=s.axis==='z'?p.x:p.z;
    const q=taxi.body.rotation(),fx=2*(q.x*q.z+q.w*q.y),fz=1-2*(q.x*q.x+q.y*q.y);
    const across=s.axis==='z'?Math.abs(fx):Math.abs(fz);
    // Center on asphalt or one side of the body still over the road edge.
    const overlap=Math.min(2.2,.82*Math.sqrt(Math.max(0,1-across*across))+1.25*across);
    return Math.abs(cross-s.c)<=s.w/2+overlap&&p.y<.50;
  }
  const onPickupRoad=(p,pick)=>pick?.qaFixture||onStreetEdge(p,pick?.s)||(!pick?.s?.axis&&STREETS.some(s=>onStreetEdge(p,s)));

  function markAt(p, green) {
    ring.position.set(p.x, 0.06, p.z);
    pin.position.set(p.x, 3.5, p.z);
    const c = green ? new Color3(0.25, 1, 0.45) : new Color3(1, 0.78, 0.15);
    ringMat.emissiveColor = c; pinMat.emissiveColor = c;
    ring.setEnabled(true); pin.setEnabled(true);
  }

  function resetJob(kind, spec, pickup) {
    const p = pos();
    J.kind = kind;
    J.spec = spec || null;
    J.name = (spec && spec.name) ? spec.name : nameAt((Math.random() * NAMES.length) | 0);
    J.place = PLACES[(Math.random() * PLACES.length) | 0];
    J.state = 'pickup'; J.meters = 0; J.fare = 0; J.wait = 0; J.leg = 0; J.failed = false; J.pickWait = 0;
    J.slot = null;
    const kd = (spec && spec.kind) || null;
    J.vehicleFareMul = vehFareMul;
    J.fareMul = (kd ? kd.fare : 1) * J.vehicleFareMul; J.tipBonus = kd ? kd.tip : 0; J.timeMul = kd ? kd.timeMul : 1;
    J.paxKind = kd ? kd.ar : 'عادي';
    J.pick = pickup || (test ? { x: p.x + 2, z: p.z + 2, s: STREETS[0] } : (spotOnStreet(p, 150, 600) || spotOnStreet(null, 0, 0)));
    if (!J.pick) { newJob(); return false; }   // مفيش نقطة صالحة: منكمّلش بمشوار ناقص
    /* b589 (مينا): العربية تبدأ موجّهة ناحية الراكب — كانت بتفوت أول ٤٠ ثانية في لفة ١٨٠°. */
    if (faceTo) { try { faceTo(J.pick.x, J.pick.z); } catch (e) {} }
    if (spec && spec.pickLabel) J.pick.s = { ar: spec.pickLabel };
    const n = kind === 'multi' ? 2 : 1;
    J.legs = [];
    let from = J.pick;
    for (let i = 0; i < n; i++) {
      const s = rideDestination(from, J.trips, i === 0 ? spec?.dest : null);
      if (!s) { newJob(); return false; }
      J.legs.push({ x: s.x, z: s.z, place: (spec && spec.place && i === n - 1) ? spec.place : PLACES[(Math.random() * PLACES.length) | 0] });
      from = s;
    }
    const hidePax = kind === 'delivery';
    const wp = J.pick.walk || { x: J.pick.x, z: J.pick.z };
    if (hidePax) paxModel.hide();
    else {
      paxModel.look(Math.floor(Math.random() * 1e6));
      // باصص ناحية العربية وهو مستني
      paxModel.place(wp.x, wp.z, Math.atan2(p.x - wp.x, p.z - wp.z));
      paxModel.show();
    }
    if (pickup) return true;
    markAt(J.pick, false);
    if (aud && aud.say) aud.say(kind === 'delivery' ? tr('الشحنة هنا لو سمحت') : (tr('على ') + J.pick.s.ar + tr(' لو سمحت')));
    say(isEn()
      ? (kind === 'delivery' ? 'Parcel at ' : 'Passenger at ') + streetLabel(J.pick.s) + '\u00A0·\u00A0' + Math.round(dist(J.pick)) + '\u00A0m'
      : (kind === 'delivery' ? 'شحنة مستنياك في ' : 'راكب مستنيك في ') + J.pick.s.ar + ' · ' + Math.round(dist(J.pick)) + ' م');
    return true;
  }

  function newJob() {
    /* b681 (المالك): أي مشوار بينتهي لازم يطلع فيه نص. لو الطرف اللي أنهى المشوار مانسى
       يعرض حاجة، الشبكة دي بتقول للاعب إن المشوار خلص واتلغى — صفر رسالة = صفر تفسير. */
    try {
      /* b1104 (الإدارة/مينا): على لود فريش كان بيطلع «المشوار خلص بدون تحصيل — اتلغى»
         من غير ما اللاعب يعمل حاجة (المشوار القديم في السيف بيتقرأ كأنه كان شغّال).
         لود نضيف = صفر توستات. الشرطين: المشوار لازم يكون **مشى فعلًا** (٢٠ متر على الأقل)
         ولازم اللاعب يكون **بدأ يلعب** (١٢ ثانية من التحميل على الأقل). */
      const booted = (performance.now() - (window.__ct4BootAt || 0)) > 12000;
      if (J.wasActive && !(J.paid > 0) && J.meters > 20 && booted && hud && hud.toast) {
        hud.toast(isEn() ? 'Trip ended without a fare — cancelled' : 'المشوار خلص بدون تحصيل — اتلغى', 4200, 'danger');
      }
      J.wasActive = false;
    } catch (e) {}
    syncWaitSlots();
    for (const w of waiting) if (w.id < activeWait() && !w.pick) restock(w, pos());
    J.state='idle'; J.pick=null; J.spec=null; J.slot=null; J.boardWatch=null; J.trainHint=false;
    if(hud.setAbandonTimer)hud.setAbandonTimer(null);
    walkAway=null; paxModel.hide(); ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    say(tr('وقّف جنب أي راكب على الأسفلت، هيركب لوحده'));
    showWaiting();
  }

  function beginChase(spec) {
    const p = pos(); const f = fwdOf();
    J.kind = 'chase'; J.spec = spec || null; J.state = 'chase'; J.fare = 0; J.meters = 0;
    J.t0 = simMs;
    J.chase = { x: p.x + f.x * 34, z: p.z + f.z * 34, vx: f.x * 12, vz: f.z * 12 };
    chaseBody.position.set(J.chase.x, 0.75, J.chase.z);
    chaseRoof.position.set(J.chase.x, 1.45, J.chase.z);
    const yaw = Math.atan2(J.chase.vx, J.chase.vz);
    chaseBody.rotation.y = yaw; chaseRoof.rotation.y = yaw;
    for (const m of chase) m.setEnabled(true);
    ring.setEnabled(false); pin.setEnabled(false);
    say(tr('امسك عربية الهروب — ') + Math.round(dist(J.chase)) + tr(' م'));
  }

  function board() {
    J.state = 'drop'; J.leg = 0; J.wasActive = true; J.paid = 0; J.outcome = null;
    if(hud.setAbandonTimer)hud.setAbandonTimer(null);
    // العدّاد ميرجعش يظهر غير بعد ما العربية تتحرك بعد الركوب
    J.droveSinceBoard = false;
    J.dMin = null; J.dMinAt = 0; J.idleT = 0; J.prog = 0; J.lastDGoal = null;
    // الوجهة متتغيّرش في نص المشوار: بناخد نسخة وبنرجّعها لو اتغيّرت من غير حدث معلن
    J.legsCopy = J.legs.map((l) => ({ x: l.x, z: l.z, place: l.place }));
    // الوجهة متقفلة بعد الركوب: أي كتابة على كائن الوقفة بترمي (مش بنستنى حرس يصلّح)
    for (const l of J.legs) { try { Object.freeze(l); } catch (e) {} }
    if (J.legs.length === 1) { try { Object.freeze(J.legs); } catch (e) {} }
    /* b679 (المالك): الحلقة كانت بتفضل على نقطة الركوب، فسطر المهمة بيقول «وقف جوه الحلقة»
       ومفيش دايرة عند الوجهة. بقت بتتحط على وجهة أول مرحلة (خضرا) أول ما الراكب يركب —
       والمراحل اللي بعدها بتتحط في مكانها (markAt في تقدّم المرحلة). */
    try { if (J.legs && J.legs[0]) markAt(J.legs[0], true); } catch (e) {}
    J.destLocked = { x: J.legs[0].x, z: J.legs[0].z, place: J.legs[0].place };
    J.announceUntil = 0;
    // الركوب بقى متحرك: الراكب بيمشي ناحية باب العربية، يقعد، ويختفي جواها
    if (paxModel.visible()) {
      const p = pos(); const f = fwdOf();
      const doorX = p.x - f.z * 1.35 - f.x * 0.2, doorZ = p.z + f.x * 1.35 - f.z * 0.2;
      paxModel.walkTo(doorX, doorZ, 3.4);
      const t0 = simMs;
      J.boardWatch = { doorX, doorZ, t0 };
    }
    const d0 = J.legs[0];
    markAt(d0, true);
    /* b586 (مينا): الحلقة الأرضية كانت بتفضل باينة على نقطة الاستلام بعد الركوب، واللي
       بيتنقل كان العمود بس — فاللاعب يشوف حلقة في المكان الغلط. بعد الركوب الحلقة
       بتتشال ويبقى العمود الطويل هو الماركر. */
    try { ring.setEnabled(false); } catch (e) {}
    J.t0 = simMs;
    let total = 0; let from = J.pick;
    for (const l of J.legs) { total += roadDist(from, l); from = l; }
    J.road = Math.round(total);   // مسافة الطريق المخططة — الأجرة بتتحسب عليها، مش على عدّاد السواقة
    J.roadTotal = total;
    // ميزانية الوقت معايرة على سواقة حقيقية مش على رقم نظري:
    // جولة مينا الحقيقية مشت ٥٨٦ م في ١٤٧ ث = ٤٫٠ م/ث (١٤٫٣ كم/س) في زحمة وسط البلد.
    // الوقت المسموح = ٨٠٪ من زمن سواقة كويسة (يعني ١٫٢٥ × الزمن) + أرضية ١٠ ث.
    // الوقت المسموح بيفترض ~٦ كم/س (١٫٦٨ م/ث) — تعليق أو خبطة أو اتنين مش بتكسر المشوار.
    // كان بيفترض ~٨ كم/س فمشوار ١٢٩ م كان بياخد ٦١ ث، وأي توقف كان بيسلّم الزبون ببلاش.
    J.limit = Math.max(8, Math.round((total / 1.667 + 12 * (J.legs.length - 1)) * (J.timeMul || 1)));
    stall.active = true; stall.t = 0; stall.seg = 0; stall.points = []; stall.total = 0; stall.tripT = 0;
    const t = isEn()
      ? { ride: '', timed: ' · on the clock', delivery: ' · parcel', multi: ' · ' + J.legs.length + ' stops', chase: '' }[J.kind]
      : { ride: '', timed: ' · بعدّاد', delivery: ' · شحنة', multi: ' · ' + J.legs.length + ' وقفات', chase: '' }[J.kind];
    say(isEn()
      ? (J.kind === 'delivery' ? 'Deliver the parcel' : nmOut(J.name) + ' got in') + ' — ' + plc(d0.place) + t
      : (J.kind === 'delivery' ? 'وصّل الشحنة' : J.name + ' ركب') + ' — ' + d0.place + t);
    // إشعار ركوب واضح (مش سطر صغير بس): توست + صوت + عدّاد الوقت لو المشوار له وقت
    if (hud && hud.toast) {
      hud.toast(isEn()
        ? (J.kind === 'delivery' ? 'Parcel loaded · ' : nmOut(J.name) + ' is with you · ') + plc(d0.place)
        : (J.kind === 'delivery' ? 'الشحنة اتحمّلت · ' : J.name + ' ركب معاك · ') + plc(d0.place), 4200, 'good');
    }
    if (aud && aud.say && J.kind !== 'delivery') aud.say(tr('يلا بينا على ') + d0.place);
    J.idleT = 0;
    if (hud && hud.setTimer) hud.setTimer(J.kind === 'chase' ? null : J.limit);
  }

  // الوقت خلص: الراكب بينزل ويمشي، العداد بيقف، ومفيش أجرة — والحياة بتكمل بمشوار جديد
  function leavePax() {
    const p = pos(); const f = fwdOf();
    const sx = p.x - f.z * 1.9, sz = p.z + f.x * 1.9;
    paxModel.place(sx, sz, Math.atan2(f.x, f.z));
    paxModel.show();
    // بينزل ويبعد عن العربية مشي حقيقي
    walkAway = { x: sx, z: sz, dx: -f.z * 1.35, dz: f.x * 1.35, t: 0, dur: 3.4 };
    paxModel.walkTo(sx + walkAway.dx * 3.4, sz + walkAway.dz * 3.4, 1.35);
  }

  // اللاعب ساب المشوار في النص: الراكب بينزل بنفسه، المشوار بيتلغى برسالة واضحة، ومفيش أجرة
  /* b1127 (الإدارة): الراكب المستنى زهق ومشي. مفيش فلوس بتتغير — خسارة المشوار كفاية. */
  function pickupTimeout() {
    if (hud && hud.setAbandonTimer) hud.setAbandonTimer(null);
    if (hud && hud.setTimer) hud.setTimer(null);
    const slot = J.slot;
    if (aud && aud.say) aud.say(tr('أنا مشيت — بطّلت أستنى'));
    if (hud && hud.toast) hud.toast(isEn() ? 'The passenger gave up waiting — trip cancelled' : tr('الراكب مشي — المشوار اتلغى'), 4600, 'warn');
    say(isEn() ? 'The passenger gave up waiting — trip cancelled' : tr('الراكب مشي — المشوار اتلغى'));
    J.outcome = 'pickup-timeout';
    J.pickWait = 0;
    try { if (slot) restock(slot, pos()); } catch (e) {}
    newJob();
  }

  function abandon() {
    if (J.state !== 'drop') return;
    const meters = Math.round(J.meters);
    if (aud && aud.say) aud.say(tr('لا لا، أنا نازل هنا. إنت سايب المشوار'));
    if (hud && hud.setTimer) hud.setTimer(null);
    if(hud.setAbandonTimer)hud.setAbandonTimer(null);
    if (hud && hud.toast) hud.toast(tr('الراكب نزل — المشوار اتلغى (بعدت عن الوجهة)'), 5200, 'danger');
    say(tr('المشوار اتلغى · ') + J.name + tr(' نزل · ') + meters + tr(' م'), 8000);
    leavePax();
    const violDetail = hud && hud.peekViols ? hud.peekViols() : '';
    const viols = hud && hud.takeViols ? hud.takeViols() : 0;
    // مشوار اتلغى قبل أي حركة (اللاعب لسه بيقرا الوجهة): رسالة بسيطة،
    // مفيش كارت نتيجة — تقدير F على صفر متر عقاب بلا معنى
    if (meters < 8) {
      if (hud && hud.toast) hud.toast(tr('الراكب نزل — مفيش مشوار'), 3200, 'warn');
      J.state = 'done'; J.wait = 1.6; J.idleT = 0; J.abandonWarned = false;
      ring.setEnabled(false); pin.setEnabled(false);
      for (const m of chase) m.setEnabled(false);
      const spec2 = J.spec; J.spec = null;
      if (spec2 && typeof spec2.onEnd === 'function') spec2.onEnd({ ok: false, late: false, abandoned: true, fare: 0, tip: 0, total: 0 });
      return;
    }
    if (hud && hud.tripResult) {
      hud.tripResult({ grade: 'F', fare: 0, tip: 0, combo: 0, total: 0, meters, secs: Math.round((simMs - J.t0) / 1000),
        viols, violDetail, reason: isEn() ? 'Passenger got out — you drove away from the drop-off' : 'الراكب نزل — بعدت عن الوجهة' });
    }
    J.state = 'done'; J.wait = 2.6; J.idleT = 0; J.outcome = 'abandoned';   // b683: نهاية مختلفة عن «تم»
    ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    const spec = J.spec; J.spec = null;
    if (spec && typeof spec.onEnd === 'function') spec.onEnd({ ok: false, late: false, abandoned: true, fare: 0, tip: 0, total: 0 });
  }

  // الونش سحب العربية: المشوار بيتلغي فورًا (مينفعش يفضل مفتوح على drop) ومفيش أي خصم زيادة
  function towCancel() {
    if (J.state !== 'drop' && J.state !== 'pickup') return false;
    if (hud && hud.setTimer) hud.setTimer(null);
    if (hud && hud.setAbandonTimer) hud.setAbandonTimer(null);
    const msg = isEn() ? 'Trip cancelled · passenger got out' : 'المشوار اتلغى · الراكب نزل';
    say(msg);
    try { leavePax(); } catch (e) {}
    const spec = J.spec; J.spec = null;
    J.state = 'done'; J.wait = 1.6; J.idleT = 0; J.abandonWarned = false; J.outcome = 'towed';   // b683
    ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    if (spec && typeof spec.onEnd === 'function') spec.onEnd({ ok: false, late: false, abandoned: true, fare: 0, tip: 0, total: 0 });
    return true;
  }

  function failLate() {
    if (J.failed) return;
    if (hud && hud.setTimer) hud.setTimer(null);
    if(hud.setAbandonTimer)hud.setAbandonTimer(null);
    J.failed = true;
    const meters = Math.round(J.meters);
    const fare = Math.round(J.fare);
    const secs = Math.round((simMs - J.t0) / 1000);
    if (aud && aud.say) aud.say(tr('لا لا، أنا نازل هنا. اتأخرت عليّا'));
    if (hud && hud.toast) hud.toast(tr('خلص الوقت — ') + J.name + tr(' نزل ومشي'), 5200, 'danger');
    say(tr('خلص الوقت · ') + J.name + tr(' نزل · العداد وقف عند ') + fare + tr(' ج.م'), 8000);
    leavePax();
    const violDetail = hud && hud.peekViols ? hud.peekViols() : '';
    const viols = hud && hud.takeViols ? hud.takeViols() : 0;
    // وصل ٧٠٪ من المشوار؟ بياخد أجرته نسبيًا — الصفر على ٥٨٦ من ٨١٠ ظلم
    const prog = J.roadTotal > 0 ? Math.min(1, (J.prog || 0) / J.roadTotal) : 0;
    const partial = prog >= 0.7 ? Math.round((20 + (J.road || J.meters) * 0.045) * (J.fareMul || 1) * 0.55) : 0;
    if (partial > 0) {
      money += partial; writeMoney(money); J.paid = partial;
      /* b1127 (الإدارة): المشوار اللي دفع جزء من الأجرة كان بيعدّي من غير ما يتحسب في
         عدّاد المشاوير — اللاعب قبض ١٧ ج.م والعداد فضل ٠/٣ وtrip.trips = ٠.
         المشوار اتحسب خلاص، فبنزوّد العدّاد هنا زي مسار التسليم بالظبط. */
      J.trips++; writeTrips(J.trips);
      J.lastCompleted = { kind: J.kind, inTime: false, tip: 0, meters: Math.round(J.meters), ok: false };
      if (hud.setCash) hud.setCash(money);
      if (hud && hud.tripResult) {
        hud.tripResult({
          grade: 'D', fare: partial, tip: 0, combo: 0, total: partial, meters, secs, viols, violDetail,
          reason: isEn()
            ? 'Out of time — ' + nmOut(J.name) + ' paid ' + partial + ' EGP for ' + Math.round(prog * 100) + '% of the trip'
            : 'خلص الوقت — ' + J.name + ' دفع ' + partial + ' ج.م عن ' + Math.round(prog * 100) + '% من المشوار'
        });
      }
      say(tr('خلص الوقت · ') + J.name + tr(' دفع ') + partial + tr(' ج.م · ') + Math.round(prog * 100) + tr('% من المشوار'));
    } else if (hud && hud.tripResult) {
      hud.tripResult({
        grade: 'F', fare: 0, tip: 0, total: 0, meters, secs, viols, violDetail,
        reason: isEn()
          ? 'Out of time — ' + nmOut(J.name) + ' got out and left without paying'
          : 'خلص الوقت — ' + J.name + ' نزل ومشي من غير ما يدفع'
      });
    }
    J.state = 'done'; J.wait = 2.6; J.outcome = 'patience';   // b683: نهاية الصبر مختلفة عن «تم»
    ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    const spec = J.spec; J.spec = null;
    if (spec && typeof spec.onEnd === 'function') spec.onEnd({ ok: false, late: true, fare: 0, tip: 0, total: 0 });
  }

  // معامل الرحلة (وقت/توصيل/متعدد/مطاردة) — دالة واحدة بيتحسب بيها العدّاد الحي
  // والمدفوع، عشان الرقم اللي اللاعب شايفه هو اللي بيتدفع بالظبط
  function tripMult(inTime) {
    if (J.kind === 'timed') return inTime ? 1.5 : 0.6;
    if (J.kind === 'delivery') return 1.4;
    if (J.kind === 'multi') return inTime ? 1.7 : 1.1;
    if (J.kind === 'chase') return 2.2;
    return 1;
  }

  function finish(ok) {
    // newJob() بتصفّر J.spec، فلازم نمسك الـspec قبلها (كان onEnd مبيتنادّاش عند النجاح)
    const spec = J.spec;
    if (hud && hud.setTimer) hud.setTimer(null);
    if(hud.setAbandonTimer)hud.setAbandonTimer(null);
    // الأجرة على مسافة الطريق المخططة: نفس الرقم اللي البانل بيحسبه، فاللي بيدفعه اللاعب = اللي شافه
    // من غير تقريب هنا: البانل بيحسب round((20 + road×0.045) × مُعدّل النوع)،
    // فلو قرّبنا الأساس الأول الرقم المدفوع كان بيطلع أقل من اللي اللاعب شافه
    const base = 20 + (J.road || J.meters) * 0.045;
    const secs = (simMs - J.t0) / 1000;
    const inTime = secs <= J.limit;
    const mult = tripMult(inTime);
    // مُعدّل نوع الزبون (fareMul) لازم يدخل في المدفوع زي ما دخل في البانل
    let fare = Math.round(base * (J.fareMul || 1) * mult);
    const vehicleBase = base * (J.vehicleFareMul || 1);
    if (J.spec && typeof J.spec.cash === 'number') fare = J.spec.cash;
    if (ok === false) fare = 0;
    const bumpsN = hud && hud.bumpCount ? hud.bumpCount() : 0;
    const gr = gradeFor({ viols: (hud && hud.peekViolsCount ? hud.peekViolsCount() : 0), bumps: bumpsN, inTime, ok });
    const tip = (ok !== false && inTime && J.kind !== 'chase') ? Math.round(fare * (gr.tipRate + (J.tipBonus || 0))) : 0;
    let combo = 0;
    try { if (bonusHook) combo = Math.max(0, Math.round(bonusHook({ fare, tip, ok: ok !== false, inTime }) || 0)); } catch (e) {}
    const total = fare + tip + combo;
    money += total; writeMoney(money); J.trips++; writeTrips(J.trips); J.paid = total; J.outcome = ok === false ? 'failed' : 'delivered';   // b683
    J.lastCompleted = { kind: J.kind, inTime, tip, meters: Math.round(J.meters), ok: ok !== false };
    if (J.trips === 1) {
      // Keep the quoted destinations in sync with the longer range after the first ride.
      for (const slot of waiting) if (slot.pick) slot.dest = rideDestination(slot.pick, J.trips, slot.dest);
    }
    newJob();
  if (hud.setCash) hud.setCash(money);
    const why = (J.kind !== 'chase' && !inTime) ? (isEn() ? ' (late)' : ' (فات الوقت)') : '';
    // النزول: الراكب بيظهر جنب العربية ويمشي بعيد (كان بيختفي فجأة قبل كده)
    if (ok !== false && J.kind !== 'delivery' && J.kind !== 'chase') leavePax();
    if (aud && aud.say && ok !== false) aud.say(tr('شكراً يا باشا'));
    say(isEn()
      ? ('Arrived' + why + ' · fare ' + fmtMoney(fare) + (tip ? ' + tip ' + fmtMoney(tip) : '') + (combo ? ' + combo ' + fmtMoney(combo) : '') + ' = ' + fmtMoney(total))
      : ('وصلنا' + why + ' · أجرة ' + fare + ' ج.م' + (tip ? ' + بقشيش ' + tip : '') + (combo ? ' + مكافأة ' + combo : '') + ' = ' + total + ' ج.م'), 8000);
    const violDetail = hud && hud.peekViols ? hud.peekViols() : '';
    const viols = hud && hud.takeViols ? hud.takeViols() : 0;
    if (hud && hud.tripResult) {
      hud.tripResult({
        /* b1243 (الإدارة): كارت النتيجة لازم يقول المشوار من فين لفين. */
        from: J.place || '',
        to: (J.destLocked && J.destLocked.place) || (J.legs && J.legs.length ? J.legs[J.legs.length - 1].place : '') || '',
        grade: gr.grade,
        fare, tip, combo, total, meters: Math.round(J.meters), secs: Math.round(secs), viols, violDetail,
        base: vehicleBase, mult, bonus: fare - vehicleBase
      });
    }
    J.state = 'done'; J.wait = 3.5;
    ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    J.spec = null;
    if (spec && typeof spec.onEnd === 'function') spec.onEnd({ ok: ok !== false, fare, tip, total });
  }

  function updateChase(dt) {
    const c = J.chase;
    c.x += c.vx * dt; c.z += c.vz * dt;
    // خليها جوه المنطقة وترتد على الحواف
    if (c.x < AREA.x0 + 12 || c.x > AREA.x1 - 12) { c.vx = -c.vx; c.x = Math.max(AREA.x0 + 12, Math.min(AREA.x1 - 12, c.x)); }
    if (c.z < AREA.z0 + 12 || c.z > AREA.z1 - 12) { c.vz = -c.vz; c.z = Math.max(AREA.z0 + 12, Math.min(AREA.z1 - 12, c.z)); }
    chaseBody.position.set(c.x, 0.75, c.z);
    chaseRoof.position.set(c.x, 1.45, c.z);
    const yaw = Math.atan2(c.vx, c.vz);
    chaseBody.rotation.y = yaw; chaseRoof.rotation.y = yaw;
    J.meters += Math.abs(taxi.speed) * dt;
    const d = dist(c);
    if (d < 12) finish(true);
    else say(tr('امسك عربية الهروب — ') + Math.round(d) + tr(' م'));
  }

  /* b345: في السباق أنظمة التاكسي كلها تتقفل — مفيش مشوار بيبدأ، مفيش عدّاد،
     مفيش حلقة ولا دبوس ولا راكب على الخريطة. الحالة بتتجمد زي ما هي وترجع بعد السباق. */
  const racingNow = () => !!(document.body && document.body.classList.contains('racing'));
  function hideJobVisuals() {
    try { ring.setEnabled(false); } catch (e) {}
    try { pin.setEnabled(false); } catch (e) {}
    try { for (const w of waiting) if (w.ring) w.ring.setEnabled(false); } catch (e) {}
    try { if (paxModel && paxModel.hide) paxModel.hide(); } catch (e) {}
    try { if (walkAway && walkAway.hide) walkAway.hide(); } catch (e) {}
  }
  function update(dt) {
    if (racingNow()) { hideJobVisuals(); return; }
    updN++;
    simMs += dt * 1000;
    // عدّاد الوقوف: أقل من ٢ كم/س لمدة متصلة
    if (stall.active && (J.state === 'drop' || J.state === 'pickup' || J.state === 'chase')) {
      stall.tripT += dt;
      const sp = Math.abs(taxi.speed);
      if (sp < 2 / 3.6) {
        if (stall.seg === 0) { const pp = pos(); stall.segX = pp.x; stall.segZ = pp.z; }
        stall.seg += dt;
      } else if (stall.seg > 0) {
        if (stall.seg >= 1) {
          stall.total += stall.seg;
          if (stall.points.length < 40) stall.points.push({ x: Math.round(stall.segX * 10) / 10, z: Math.round(stall.segZ * 10) / 10, secs: Math.round(stall.seg * 10) / 10 });
        }
        stall.seg = 0;
      }
    }
    if (J.state === 'idle') {
      /* b1127 (الإدارة/مينا): صبر الراكب المستنى **فى اللعب الحر**. قبل كده المؤقّت كان
         بيشتغل بس فى حالة 'pickup' (بعد اختيار راكب من البانل)، فكان اللاعب بيقف ١٣ م
         ومفيش أى حاجة على الشاشة. بقى بيبدأ من ٣٠ م فى الحالة العادية كمان، ولما يخلص
         الراكب يمشى والخانة تتبدّل مكان تانى — مفيش فلوس بتتغير. */
      {
        let near = null, nd2 = 1e9;
        for (const w of waiting) {
          if (!w.pick || w.id >= activeWait()) continue;
          const dd = Math.min(dist(w.pick.walk), dist(w.pick));
          if (dd < nd2) { nd2 = dd; near = w; }
        }
        if (near && nd2 <= PICKUP_NEAR) {
          if (J.idleWho !== near.id) { J.idleWho = near.id; J.idleWait = 0; }
          J.idleWait = (J.idleWait || 0) + dt;
          const leftIdle = Math.max(0, Math.ceil(PICKUP_PATIENCE - J.idleWait));
          if (hud && hud.setAbandonTimer) hud.setAbandonTimer(leftIdle, false, leftIdle <= 30, true);
          if (leftIdle <= 0) {
            if (hud && hud.setAbandonTimer) hud.setAbandonTimer(null);
            if (hud && hud.toast) hud.toast(isEn() ? 'The passenger gave up waiting — move to the next one' : tr('الراكب مشي — قرّب من واحد تانى'), 4200, 'warn');
            say(isEn() ? 'The passenger gave up waiting' : tr('الراكب مشي — بطّل يستنى'));
            try { restock(near, pos()); } catch (e) {}
            J.idleWho = null; J.idleWait = 0;
          }
        } else if (J.idleWait) {
          J.idleWait = 0; J.idleWho = null;
          if (hud && hud.setAbandonTimer) hud.setAbandonTimer(null);
        }
      }
      if (!waiting[0].pick) newJob();
      showWaiting();
      let best=null,d0=PICKUP_RANGE+PICKUP_EPS;
      const p=pos(),velocity=taxi.body.linvel(),speed=Math.hypot(velocity.x,velocity.z);
      // الركاب الستة كانوا قاعدين حوالين نقطة البداية للأبد: أول ما اللاعب يمشي
      // كيلومتر، مبقاش فيه راكب واحد على الخريطة كلها فمافيش مشوار خالص.
      // دلوقتي لو مفيش ولا راكب على بعد ٢٢٠ م، الأبعد فيهم يتحرك لناحية اللاعب.
      {
        let nd = Infinity, far = null, fd = -1;
        syncWaitSlots();
        for (const w of waiting) {
          if (!w.pick || w.id >= activeWait()) continue;
          const d = Math.hypot(w.pick.walk.x - p.x, w.pick.walk.z - p.z);
          if (d < nd) nd = d;
          if (d > fd) { fd = d; far = w; }
        }
        if (far && nd > 220) { restock(far, p); showWaiting(); }
      }
      for(const w of waiting)if(w.pick){
        const d=Math.min(dist(w.pick.walk),dist(w.pick));
        if(d<=d0){best=w;d0=d;}
      }
      if(!best){
        let nd=1e9;
        for(const w of waiting) if(w.pick){const dd=Math.min(dist(w.pick.walk),dist(w.pick)); if(dd<nd)nd=dd;}
        if(nd<1e9)say(isEn() ? ('Move closer · '+Math.round(nd)+' m · stop in circle') : (tr('قرّب · ')+num(Math.round(nd))+tr(' م · وقّف جوّه الحلقة')));
        else say(tr('وقّف جنب أي راكب على الأسفلت، هيركب لوحده'));
        // تعليمة «قرّب من الزبون» مكتوبة في سطر الركن اللي فوق (بمسافة حيّة) — مفيش توست بيقولها تاني.
      }
      else if(!streetPickupRoad(p,best.pick))say(tr('قرّب ناحية الأسفلت عشان الراكب يركب'));
      else if(speed>BOARD_SPEED)say(isEn() ? 'Slow down below 20 km/h and the passenger gets in' : tr('هدّي لأقل من 20 كم/س، الراكب هيركب لوحده'));
      else {
        const pickup=best.pick;
        // نفس الاسم والوجهة اللي ظاهرين في candidates() (قبل كده كانوا بيتولّدوا عشوائي)
        if (!resetJob('ride',{dest:best.dest,name:best.pname,kind:best.kind||PAX_KINDS[0]},pickup)) return;
        board();
        // Keep six waiting slots. Only the rider just taken is replaced; other spots never move.
        restock(best,p);showWaiting();
      }
      return;
    }
    showWaiting();
    pin.rotation.y += dt * 1.6;
    if (walkAway) {
      walkAway.t += dt;
      if (walkAway.t >= walkAway.dur) { walkAway = null; paxModel.hide(); }
    }
    // متابعة الركوب: لما يوصل الباب (أو تعدّي ١٫٤ ث) بيقعد ويختفي
    if (J.boardWatch) {
      const bw = J.boardWatch;
      const near = Math.hypot(bw.doorX - paxModel.root.position.x, bw.doorZ - paxModel.root.position.z) < 0.4;
      if ((near || simMs - bw.t0 > 1400) && paxModel.mode() !== 'sit') { paxModel.sit(0.7); J.boardWatch = null; }
      else if (simMs - bw.t0 > 2600) { paxModel.hide(); J.boardWatch = null; }
    }
    paxModel.update(dt);
    // hysteresis: يدخل «واقف» عند ١٫٤ م/ث ومايطلعش غير فوق ٢٫٥ — من غير كده أي
    // ارتداد بسيط كان بيخلي عدّاد الراكب يختفي ويرجع في نفس الثانية.
    {
      const sp = Math.abs(taxi.speed);
      if (stopLatch) { if (sp > 2.5) stopLatch = false; } else if (sp < 1.4) stopLatch = true;
    }
    const stopped = stopLatch;
    if (J.state === 'pickup') {
      const d = dist(J.pick);
      // الاستلام بمرور بطيء (≤20 كم/س) مش وقوف تام — النص على الشاشة لازم يطابق الشرط
      const slowEnough = Math.abs(taxi.speed) <= 20 / 3.6;
      const close=d<=PICKUP_RANGE, road=onPickupRoad(pos(),J.pick);
      /* b1127 (الإدارة): عدّاد صبر الراكب المستنى — يبدأ أول ما العربية توصل الحلقة،
         مش أول ما يركب. ظاهر بنفس شيب صبر الراكب، وبينذّر من ٣٠ ث. */
      if (d <= PICKUP_NEAR) {
        J.pickWait = (J.pickWait || 0) + dt;
        const leftPick = Math.max(0, Math.ceil(PICKUP_PATIENCE - J.pickWait));
        if (hud && hud.setAbandonTimer) hud.setAbandonTimer(leftPick, J.kind === 'delivery', leftPick <= 30, true);
        if (leftPick <= 0) { pickupTimeout(); return; }
      } else if (J.pickWait) {
        J.pickWait = 0;
        if (hud && hud.setAbandonTimer) hud.setAbandonTimer(null);
      }
      if(close&&slowEnough&&road){
        const taken=J.slot; board();
        if(taken){ restock(taken,pos()); showWaiting(); }   // الخانة اللي اتاخدت بتتبدّل مش بتفضل واقفة
      }
      else if(close&&!road){
        /* b512 (المالك/مينا): الركوب كان بيفشل لما العربية تكون جوّه الحلقة بس على الرصيف أو على
           حدود الأسفلت. بقى لو اللاعب واقف جوّه الحلقة ببطء أكتر من ٢٫٥ ثانية، الراكب يركب. */
        J.roadWait=(J.roadWait||0)+dt;
        say(tr('وقّف على الأسفلت جنب الراكب'));J.ringHint=false;
        if(J.roadWait>2.5&&slowEnough){ const taken=J.slot; board(); if(taken){ restock(taken,pos()); showWaiting(); } }
      }else if(close){
        if (!J.ringHint) {
          J.ringHint = true;
          if (hud && hud.toast) hud.toast(isEn() ? 'Stop inside the circle (under 20 km/h) to pick up the passenger' : tr('وقّف جوّه الحلقة (أقل من 20 كم/س) عشان تركّب الراكب'), 3200, 'warn');
          say(isEn() ? 'Stop inside the circle — under 20 km/h — to pick up the passenger' : tr('وقّف جوّه الحلقة — أقل من 20 كم/س — عشان تركّب الراكب'));
        }
      } else {
        J.ringHint = false;
        say(isEn()
          ? (J.kind === 'delivery' ? 'Parcel at ' : 'Passenger at ') + streetLabel(J.pick.s) + '\u00A0·\u00A0' + Math.round(d) + '\u00A0m'
          : (J.kind === 'delivery' ? 'شحنة مستنياك في ' : 'راكب مستنيك في ') + J.pick.s.ar + ' · ' + Math.round(d) + ' م');
      }
    } else if (J.state === 'drop') {
      J.meters += Math.abs(taxi.speed) * dt;
      /* b518 (المالك/مينا): الأجرة كانت بتتحسب من إجمالي المسافة المقطوعة، فاللاعب يقدر يمشي
         بعيد عن الوجهة وياخد أجرة. بقى بنحسب «التقدّم» = مجموع الاقتراب من الوجهة بس. */
      {
        const dGoal = dist(J.legs[J.leg]);
        if (J.lastDGoal != null) {
          const dd2 = J.lastDGoal - dGoal;
          /* b523: أي نقلة كبيرة (>٢٥م في فريم) مش سواقة — دي إنقاذ/نقل. متتحسبش تقدّم. */
          if (dd2 > 0) { if (dd2 < 25) J.prog = (J.prog || 0) + dd2; }
          else J.prog = Math.max(0, (J.prog || 0) + dd2);
        }
        J.lastDGoal = dGoal;
      }
      // العداد الحي على مسافة الطريق المخططة (زي البانل) — كان على المتر المتحرك
      // فكان بيطلع فوق اللي هيتدفع لو اللاعب لف زيادة
      /* b521 (المالك): العداد الحي بقى على صافي التقدّم — السواقة بعيد بتحبسه/تنقّصه، مش بتزوّده. */
      /* b657: العداد = الأجرة المخططة النهائية من أول المشوار (نفس معادلة finish). */
      const _specCash = (J.spec && typeof J.spec.cash === 'number') ? J.spec.cash : null;
      J.fare = _specCash != null ? _specCash : Math.round((20 + (J.road || J.meters) * 0.045) * (J.fareMul || 1) * tripMult(((simMs - J.t0) / 1000) <= J.limit));
      // حرس الوجهة: أي تغيير في النقطة أو الاسم من غير إعلان بيترجّع فورًا
      if (J.legsCopy) {
        let bad = false;
        for (let i = 0; i < J.legsCopy.length; i++) {
          const a = J.legs[i], b = J.legsCopy[i];
          if (!a || Math.abs(a.x - b.x) > 0.5 || Math.abs(a.z - b.z) > 0.5 || a.place !== b.place) { bad = true; break; }
        }
        if (bad) {
          // محاولة تغيير وجهة بعد الركوب: بنرجّعها ونسجّل الحدث
          try { console.warn('[ct4] destination overwrite blocked', JSON.stringify(J.legs.map((l) => [l.x, l.z, l.place]))); } catch (e) {}
          J.legs = J.legsCopy.map((l) => ({ x: l.x, z: l.z, place: l.place }));
          for (const l of J.legs) { try { Object.freeze(l); } catch (e) {} }
          J.leg = Math.min(J.leg, J.legs.length - 1);
          markAt(J.legs[J.leg], true);
          J.destLocked = { x: J.legs[J.leg].x, z: J.legs[J.leg].z, place: J.legs[J.leg].place };
          if (hud && hud.toast) hud.toast(tr('الوجهة ثابتة لحد آخر المشوار'), 2600, 'warn');
        }
      }
      const leg = J.legs[J.leg];
      const d = dist(leg);
      const left = Math.max(0, Math.round(J.limit - (simMs - J.t0) / 1000));
      if (hud && hud.setTimer) hud.setTimer(J.kind === 'chase' ? null : left);
      // الراكب بيسيب المشوار لو اللاعب وقف بعيد عن الوجهة فترة طويلة
      if(taxi.speed > 5/3.6) J.droveSinceBoard = true;
      /* b504 (المالك): عدّاد التخلي ما يزيدش غير لما اللاعب بيتحرك ومش بيقرب من الهدف.
         واقف عند إشارة أو بيقرا الخريطة = العدّاد متجمّد (مش بيتصفّر) — مش خسارة مشوار. */
      const movingNow = taxi.speed > 5/3.6;
      if (J.dMin == null || d < J.dMin - 0.5) { J.dMin = d; J.dMinAt = simMs; }
      const approaching = (simMs - (J.dMinAt || 0)) < 20000;
      if((movingNow||stopped)&&d>60&&J.droveSinceBoard&&!approaching&&movingNow){
        J.idleT=(J.idleT||0)+dt;
        const leftAb=Math.max(0,Math.ceil(ABANDON_SECONDS-J.idleT));
        if(hud.setAbandonTimer)hud.setAbandonTimer(leftAb,J.kind==='delivery',leftAb<=30);
        // تحذير قبل الإلغاء: اللاعب لازم يسمع إن الراكب زهق قبل ما ينزل
        if(leftAb<=30&&!J.abandonWarned){
          J.abandonWarned=true;
          if(hud&&hud.toast)hud.toast(tr('الراكب زهق — يلا بينا'),4200,'warn');
          if(aud&&aud.say)aud.say(tr('يلا بينا، أنا مستعجل'));
          say(tr('الراكب زهق، يلا بينا'));
        }
      }else if(approaching||d<=60||!J.droveSinceBoard){J.idleT=0;J.abandonWarned=false;
        /* b1127 (الإدارة): شيب صبر الراكب كان بيختفى لما اللاعب يقرّب من الوجهة —
           يعنى ماكانش بيبان غير وهو بعيد وماشى. بقى ظاهر طول ما فيه راكب على العربية،
           والرقم بيقف عند ٦٠ لما الصبر يبقى متجمّد (مفيش صبر بيتاكل وإنت بتقرّب). */
        if(hud.setAbandonTimer)hud.setAbandonTimer(Math.max(0,Math.ceil(ABANDON_SECONDS-(J.idleT||0))),J.kind==='delivery',false);
      }
      else{/* واقف ومش بيقرب: متجمّد — بنسيب العدّاد والرسالة زي ما هم */}
      if(J.idleT>=ABANDON_SECONDS){abandon();return;}
      /* b585 (مينا): كانت لازم d<6 والوقوف التام. بقت 9 متر (جوّه الحلقة اللي قطرها 9)
         عشان اللاعب اللي بيقف على حرف الحلقة يسلّم، مش يفضل واقف والحلقة مفتوحة. */
      if (d < 9 && stopped) {
        if (J.leg < J.legs.length - 1) {
          // وقفة زيادة: إعلان واضح + وقت إضافي، مش تغيير ساكت
          J.leg++; markAt(J.legs[J.leg], true);
          /* b1127: اسم الوجهة بيتقفل من جديد عند كل وقفة معلنة — أي تغيير بيبان في
             سطر المهمة لازم يبقى هو نفسه اللي اتعمل له توست. */
          J.destLocked = { x: J.legs[J.leg].x, z: J.legs[J.leg].z, place: J.legs[J.leg].place };
          J.limit += 20;
          J.announceUntil = simMs + 4500;
          if (hud && hud.toast) hud.toast((isEn() ? 'New stop · ' : tr('وقفة جديدة · ')) + plc(J.legs[J.leg].place) + (isEn() ? ' · +20 sec' : tr(' · +20 ثانية')), 4200, 'good');
          if (aud && aud.say) aud.say(tr('خدني ') + J.legs[J.leg].place + tr(' كمان'));
          say(tr('وقفة ') + (J.leg + 1) + '/' + J.legs.length + ' — ' + J.legs[J.leg].place + tr(' · +20 ث'));
        } else finish(true);
      } else if (left <= 0) {
        // العداد خلص: الراكب نزل ومشي — مش يفضل الـHUD واقف على «0 ث» للأبد
        failLate();
      } else if (simMs >= (J.announceUntil || 0)) {
        say(isEn()
          ? 'Take ' + (J.kind === 'delivery' ? 'the parcel' : nmOut(J.name)) + ' to ' + plc((J.destLocked && J.destLocked.place) || leg.place) +
            '\u00A0·\u00A0' + Math.round(d) + '\u00A0m\u00A0·\u00A0' + left + ' sec · meter ' + J.fare + ' EGP'
          : 'ودّي ' + (J.kind === 'delivery' ? 'الشحنة' : J.name) + ' ' + plc((J.destLocked && J.destLocked.place) || leg.place) +
            ' · ' + Math.round(d) + ' م · ' + left + ' ث · العداد ' + J.fare + ' ج.م');
      }
    } else if (J.state === 'chase') {
      updateChase(dt);
    } else if (J.state === 'done') {
      J.wait -= dt;
      if (J.wait <= 0) newJob(false);
    }
  }

  newJob();
  if (hud.setCash) hud.setCash(money);

  return {
    update,
    money: () => money,
    upd: () => updN, wait: () => J.wait,   // تشخيص: هل الحلقة شغالة، وقيمة عدّاد الانتظار الحالية
    state: () => ({ state: J.state, outcome: J.outcome || null, kind: J.kind, fare: J.fare, meters: Math.round(J.meters), paid: J.paid, trips: J.trips, money, legs: J.legs.length, leg: J.leg, lastCompleted: J.lastCompleted }),
    setAudio(a) { aud = a; return true; },
    // الهدف بيتقرأ من الوقفة المقفولة نفسها، مش من موضع الحلقة —
    // كده أي حاجة بتلعب في الحلقة ما تقدرش تغيّر وجهة المشوار في عين اللاعب
    goal() {
      /* b587: كان بيرجّع null لما الحلقة مقفولة — وبعد ما خفيت الحلقة بعد الركوب (b586)
         الهدف بقى null والعمود/السهم/الملاحقة كلهم باظوا. الهدف بقى من حالة المشوار. */
      if (!J || J.state === 'idle' || J.state === 'done') return null;
      // مرحلة الاستلام: الهدف هو الراكب نفسه مش الوجهة
      if (J.state === 'pickup') {
        const p = J.pick;
        if (!p) return null;
        return { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10, kind: J.state };
      }
      const l = J.legs && J.legs[J.leg];
      if (!l) return null;
      return { x: Math.round(l.x * 10) / 10, z: Math.round(l.z * 10) / 10, kind: J.state, place: l.place };
    },
    start() { newJob(true); return true; },
    setFareMul(x) { vehFareMul = (isFinite(x) && x > 0) ? x : 1; return vehFareMul; },
    spend(n) {
      if (!(n > 0) || money < n) return false;
      money -= n; writeMoney(money); if (hud.setCash) hud.setCash(money); return true;
    },
    setBonusHook(f) { bonusHook = typeof f === 'function' ? f : null; return true; },
    // خصم بالمتاح: مش بيروح سالب، وبيرجّع اللي اتصرف فعلًا
    spendUpTo(n) {
      n = Math.max(0, Math.round(n));
      const paid = Math.min(n, Math.max(0, money));
      if (paid > 0) { money -= paid; writeMoney(money); if (hud.setCash) hud.setCash(money); }
      return paid;
    },
    addMoney(n) {
      // Math.round مش |0: القطع كان بيضيّع الكسر اللي economy.qaSet بيحسبه، فكان الفحص بيقرا رصيد غلط
      money = Math.round(money + (Number(n) || 0)); writeMoney(money); if (hud.setCash) hud.setCash(money); return money;
    },
    // تسخين الزباين قبل ما اللاعب يدخل المدينة: كانوا بيتولّدوا بعد الدخول،
    // فالمدينة تفضل فاضية 15-20 ثانية واللاعب واقف مش عارف يعمل إيه.
    warm() {
      syncWaitSlots();
      for (const w of waiting) if (w.id < activeWait() && !w.pick) restock(w, pos());
      showWaiting();
      return waiting.filter((w) => w.pick).length;
    },
    /* b589 (مينا): العربية كانت بتفوت أول ٤٠ ثانية في لفة ١٨٠° لأنها بتبدأ عكس الراكب.
       main.js بيدي دالة تلف العربية ناحية هدف الاستلام أول ما المشوار يبدأ. */
    setFaceTo(fn) {
      faceTo = fn;
      try { if (J.pick) fn(J.pick.x, J.pick.z); else this.faceNearestWaiting(); } catch (e) {}
      return true;
    },
    /* b593 (مينا): في مسار الشارع مفيش J.pick — اللاعب بيوقف جنب أي راكب. العربية كانت
       بتفضل على اتجاه البداية والراكب وراها، فبقى بتلف ناحية أقرب راكب مستني. */
    faceNearestWaiting() {
      if (!faceTo) return false;
      const p = pos(); let best = null, bd = 1e9;
      for (const w of waiting) {
        if (!w.pick) continue;
        const d = Math.hypot(w.pick.x - p.x, w.pick.z - p.z);
        if (d < bd) { bd = d; best = w; }
      }
      if (!best) return false;
      try { faceTo(best.pick.x, best.pick.z); return true; } catch (e) { return false; }
    },
    facePickupNow() { if (faceTo && J.pick) { try { faceTo(J.pick.x, J.pick.z); return true; } catch (e) {} } return false; },
    startMission(spec) {
        walkAway = null; J.boardWatch = null; paxModel.hide();
      if(hud.setAbandonTimer)hud.setAbandonTimer(null);
      J.pick = null; J.slot = null; J.state = 'idle';
      if (spec && spec.kind === 'chase') beginChase(spec);
      else resetJob(spec && spec.kind ? spec.kind : 'ride', spec || null);
    },
    // مساعدة اقتراب (مش teleport): جوّه ٢٢–٣٢ م من الزبون وبسرعة أقل من ٢٠ كم/س،
    // لفة صغيرة ناحية الزبون عشان اللاعب الجديد يوصل في محاولة أو اتنين.
    assist: (inp) => {
      if (J.state !== 'pickup' && J.state !== 'idle') return false;
      const p = pos();
      // الهدف: في الاستلام هو الزبون المختار، وفي idle أقرب زبون مستني (J.pick هناك null)
      let tgt = null;
      if (J.state === 'pickup') tgt = J.pick;
      else {
        let nd = Infinity;
        for (const w of waiting) {
          if (!w.pick || w.id >= activeWait()) continue;
          const dd = Math.hypot(w.pick.x - p.x, w.pick.z - p.z);
          if (dd < nd) { nd = dd; tgt = w.pick; }
        }
      }
      if (!tgt) return false;
      const dx = tgt.x - p.x, dz = tgt.z - p.z;
      const d = Math.hypot(dx, dz);
      if (d < 22 || d > 32) return false;
      // مساعدة بس لو العربية على نفس شارع الزبون: الخط المستقيم هناك هو الطريق
      if (tgt.s && tgt.s.axis && !onStreetEdge(p, tgt.s)) return false;
      const sp = Math.abs(taxi.speed) * 3.6;
      if (sp > 20 || sp < 4) return false;
      const v = taxi.body.linvel();
      const vm = Math.hypot(v.x, v.z);
      if (vm < 1.2) return false;
      const cross = v.x * dz - v.z * dx;
      const dot = v.x * dx + v.z * dz;
      const ang = Math.atan2(cross, dot);
      if (Math.abs(ang) < 0.10) return false;
      /* b519 (المالك/مينا): لما الهدف يبقى ورا العربية بالظبط، الزاوية بتقلب بين +π و−π كل فريم
         فالمساعدة بتبقى تلف يمين وشمال والعربية بتترنح مكانها. بقى الاتجاه بيتقفل أول ما الهدف
         يبقى ورا (|ang| > ٢ راديان) ويفضل ثابت لحد ما الزاوية تصغر — لفّة واحدة نضيفة. */
      let dir = ang >= 0 ? 1 : -1;
      if (Math.abs(ang) > 2.0) { if (!assistDir) assistDir = dir; dir = assistDir; }
      else assistDir = dir;
      const mag = Math.min(Math.abs(ang), 2.2);
      const nudge = Math.max(-0.34, Math.min(0.34, mag * 0.85)) * dir * ASSIST_SIGN;
      inp.steer = Math.max(-1, Math.min(1, inp.steer + nudge));
      return true;
    },
    candidates: () => {
      const p = pos();
      return waiting.filter(w=>w.pick).map(w=>{
        const d = Math.round(Math.hypot(w.pick.x - p.x, w.pick.z - p.z));
        const kd = w.kind || PAX_KINDS[0];
        // نفس مسافة الطريق المقرّبة اللي finish() بيحسب عليها — فرق التقريب كان بيعمل جنيه فرق
        const roadM = w.dest ? Math.round(roadDist(w.pick, w.dest)) : null;
        const base = roadM != null ? 20 + roadM * 0.045 : null;
        // البانل لازم يعرض نفس اللي هيتدفع: مضاعف المركبة (توك توك ٠٫٨ · ميكروباص ١٫٣٥)
        // كان ناقص هنا بس، فاللي بيشوفه اللاعب غير اللي بيقبضه.
        const fare = base != null ? Math.round(base * kd.fare * (vehFareMul || 1)) : null;
        return { id: w.id, name: nmOut(w.pname) || ((isEn() ? 'Passenger ' : 'راكب ') + (w.id + 1)), dist: d, fare, kind: kd.ar, kindId: kd.id,
          road: roadM,
          tipExp: kd.tip > 0 && base != null ? Math.round(base * kd.fare * (vehFareMul || 1) * kd.tip) : 0,
          street: streetLabel(w.pick.s) };
      }).sort((a,b)=>a.dist-b.dist);
    },
    choose: (id) => {
      const w = waiting.find(x => x.id === id && x.pick);
      if (!w) return false;
      if (J.state !== 'idle' && J.state !== 'done') return false;
      if (!resetJob('ride', { dest: w.dest, name: w.pname, kind: w.kind || PAX_KINDS[0] }, w.pick)) return false;
      J.slot = w;   // بعد ما الراكب يركب بنبدّل الخانة (زي مسار الاستلام التلقائي)
      markAt(J.pick, false);
      showWaiting();
      return true;
    },
    waiting: () => waiting.filter(w=>w.pick).map(w=>({id:w.id,pname:nmOut(w.pname),x:w.pick.x,z:w.pick.z,walk:{...w.pick.walk},street:w.pick.s.id,axis:w.pick.s.axis,side:w.pick.side,visible:w.visible,modelReady:w.actor.ready(),
      type:(w.kind||PAX_KINDS[0]).ar, typeId:(w.kind||PAX_KINDS[0]).id, fareMul:(w.kind||PAX_KINDS[0]).fare})),
    ring, pin,
    // للفحص (?qa=1 بس من main.js): مشوار راكب جديد وجهته على بعد ~meters من مكان العربية.
    // لو العربية على شارع: الوجهة على نفس الشارع في خط مستقيم (سواقة من غير لفّ).
    // الراكب واقف عند العربية فبيركب أول ما تقف. الأجرة بتتحسب بالمتر المتحرك زي أي مشوار.
    setTrip(meters) {
      // أي مشوار تحت ٨٠م بيتبني هنا كمان مش في المولّد بس (كان setTrip(30) بيطلع ٥٧م)
      const m = Math.max(MIN_LEG, Math.min(1500, Number(meters) || 400));
      if (!resetJob('ride', null)) return { error: 'No valid pickup or destination' };
      const p = pos();
      const fw = fwdOf();
      // أقرب شارع للعربية (حتى لو واقفة على الرصيف أو جنب الأسفلت) — الوجهة عليه،
      // في اتجاه وش العربية. قبل كده لو العربية مش على الأسفلت بالظبط كان بيروح
      // لنقطة عشوائية بعيدة والعربية تلف في مكانها (شكوى مينا: 500/600/900 م).
      let st = null, best = 1e9;
      for (const s of STREETS) {
        const across = s.axis === 'z' ? Math.abs(p.x - s.c) : Math.abs(p.z - s.c);
        if (across < best) { best = across; st = s; }
      }
      let drop = null, sd = 0;
      if (st) {
        const lo = st.axis === 'z' ? Math.max(st.from + 10, SAFE.z0) : Math.max(st.from + 10, SAFE.x0);
        const hi = st.axis === 'z' ? Math.min(st.to - 10, SAFE.z1) : Math.min(st.to - 10, SAFE.x1);
        const along = st.axis === 'z' ? p.z : p.x;
        const fwdComp = st.axis === 'z' ? fw.z : fw.x;
        // اتجاه وش العربية الأول. لو العربية عامودية على الشارع، الاتجاه الأطول.
        let sign = fwdComp >= 0 ? 1 : -1;
        if (Math.abs(fwdComp) < 0.35) {
          const a = Math.abs(Math.max(lo, Math.min(hi, along + m)) - along);
          const b2 = Math.abs(Math.max(lo, Math.min(hi, along - m)) - along);
          sign = a >= b2 ? 1 : -1;
        }
        const t = Math.max(lo, Math.min(hi, along + sign * m));
        sd = Math.abs(t - along);
        if (sd < 20) {   // الشارع قصير في الاتجاه ده: نجرب التاني
          const t2 = Math.max(lo, Math.min(hi, along - sign * m));
          if (Math.abs(t2 - along) > sd) { sd = Math.abs(t2 - along); drop = st.axis === 'z' ? { x: p.x, z: t2 } : { x: t2, z: p.z }; }
        }
        if (!drop) drop = st.axis === 'z' ? { x: p.x, z: t } : { x: t, z: p.z };
        // نقطة الوجهة جوّه أسفلت الشارع (مش على الرصيف)
        if (st.axis === 'z') drop.x = Math.max(st.c - st.w / 2 + 1.5, Math.min(st.c + st.w / 2 - 1.5, drop.x));
        else drop.z = Math.max(st.c - st.w / 2 + 1.5, Math.min(st.c + st.w / 2 - 1.5, drop.z));
        sd = Math.hypot(drop.x - p.x, drop.z - p.z);
      } else {
        const sp = spotOnStreet(p, m * 0.8, m * 1.2) || spotOnStreet(null, 0, 0);
        drop = { x: sp.x, z: sp.z };
        sd = Math.hypot(drop.x - p.x, drop.z - p.z);
      }
      if (!drop || !safeSpot(drop.x, drop.z) || sd < 20) {
        const alternative = spotOnStreet(p, MIN_LEG, Math.max(120, m));
        if (!alternative) { newJob(); return { error: 'No valid QA destination' }; }
        drop = alternative; sd = Math.hypot(drop.x - p.x, drop.z - p.z);
      }
      // الشارع ممكن يكون قصير في الاتجاه ده فالوجهة تطلع أقرب من ٨٠م — بناخد وجهة من
      // المولّد بدل ما نقبل مشوار قصير. أي مشوار تحت ٨٠م بيتبني هنا بيترفض.
      if (sd < MIN_LEG) {
        const far = rideDestination(p, J.trips, null);
        if (far && straight(far, p) >= MIN_LEG) { drop = { x: far.x, z: far.z }; sd = straight(far, p); }
      }
      J.pick = { x: p.x, z: p.z, qaFixture:true, s: { ar: 'مكانك' }, walk: { x: p.x + 2, z: p.z } };
      J.legs = [{ x: drop.x, z: drop.z, place: PLACES[(Math.random() * PLACES.length) | 0] }];
      paxModel.look(Math.floor(Math.random() * 1e6));
      paxModel.place(p.x + 1.6, p.z, Math.atan2(-1.6, 0));
      paxModel.show();
      markAt(J.pick, false);
      const clamped = sd < m - 1;
      return { requested: m, straight: Math.round(sd), clamped, why: clamped ? (isEn() ? 'Available trip is shorter than requested — asked ' + m + ' m, got ' + Math.round(sd) + ' m' : 'المشوار المتاح أقصر من المسافة المطلوبة — المطلوب ' + num(m) + ' م، المتاح ' + num(Math.round(sd)) + ' م') : null,
        street: st ? st.id : null, drop: [Math.round(drop.x), Math.round(drop.z)], place: J.legs[0].place };
    },
    // للفحص (?qa=1 بس): عيّنات من مولّد نقاط المشاوير الحقيقي — النقطة النهائية بعد الفلترة
    sampleSpots(n) {
      const out = [], p = pos();
      for (let i = 0; i < (n || 200); i++) {
        const a = spotOnStreet(null, 0, 0);
        const b = spotOnStreet(p, 150, 600);
        const c = spotOnStreet(p, 450, 1500);
        out.push([Math.round(a.x), Math.round(a.z), Math.round(b.x), Math.round(b.z), Math.round(c.x), Math.round(c.z)]);
      }
      return out;
    },
    // للفحص: يركّب الراكب على طول من غير سواقة
    forceDrop() { board(); return { state: J.state, legs: J.legs.length, limit: J.limit }; },
    /* b656: توصيل فوري عبر نفس finish() الحقيقية — للفحص بس. */
    qaDeliver() { const before = money; finish(true); return { paid: J.paid, money, gained: money - before, trips: J.trips, state: J.state }; },
    /* b684 (مينا): تثبيت سبب النهاية — مش استنتاج. بيرجّع المؤقّت والمسافة للهدف والحالة. */
    qaTripLife() {
      let dTarget = null;
      try {
        const leg = J.legs && J.legs[J.leg] ? J.legs[J.leg] : null;
        if (leg) dTarget = Math.round(dist(leg));
      } catch (e) {}
      return {
        outcome: J.outcome || null, phase: J.state, kind: J.kind,
        patienceTotal: J.limit || 0,
        patienceLeft: J.state === 'drop' ? Math.max(0, Math.round((J.limit || 0) - (simMs - J.t0) / 1000)) : null,
        distToTarget: dTarget, paid: J.paid, fare: Math.round(J.fare || 0), trips: J.trips, money
      };
    },
    /* b684 (مينا): تخلّي مؤقّت الصبر يخلص فورًا — عشان كارت النتيجة يتصوّر في ثانية. */
    qaExpirePatience() {
      if (J.state !== 'drop') return { error: 'not in drop phase', phase: J.state };
      J.t0 = simMs - ((J.limit || 0) * 1000 + 2000);
      return { ok: true, patienceTotal: J.limit || 0 };
    },
    towCancel,
    debugReroute() { if (J.legs && J.legs[0]) { J.legs[0].x += 400; J.legs[0].place = 'مكان تاني'; } return true; },
    gradeFor,
    // للفحص: خلّي وقت المشوار الحالي ثانية واحدة
    hurry(sec) {
      if (J.state !== 'drop') return null;
      J.t0 = simMs - (J.limit - (sec == null ? 1 : sec)) * 1000;
      return { limit: J.limit, left: Math.max(0, Math.round(J.limit - (simMs - J.t0) / 1000)) };
    },
    debug: () => ({ state: J.state, pick:J.pick ? {axis:J.pick.s?.axis} : null, failed: J.failed, meters: Math.round(J.meters), fare: J.fare, limit: J.limit, left: Math.max(0, Math.round(J.limit - (simMs - J.t0) / 1000)), paxKind: J.paxKind, fareMul: J.fareMul, tipBonus: J.tipBonus }),
    // قياس الوقفات: عدد، إجمالي الثواني الضايعة، ونسبتها من زمن المشوار، ومواضعها
    stalls: () => {
      const total = stall.total + (stall.seg >= 1 ? stall.seg : 0);
      const pct = stall.tripT > 0 ? Math.round(1000 * total / stall.tripT) / 10 : 0;
      return { count: stall.points.length + (stall.seg >= 1 ? 1 : 0), stalledSecs: Math.round(total * 10) / 10,
        tripSecs: Math.round(stall.tripT * 10) / 10, pct, points: stall.points.slice(-12), live: Math.round(stall.seg * 10) / 10 };
    },
    stallReset: () => { stall.total = 0; stall.seg = 0; stall.points = []; stall.tripT = 0; return true; }
  };
}
