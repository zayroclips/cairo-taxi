// باص المهام: أنواع (مشوار / بعدّاد وقت / توصيل / وقفات / مطاردة) + عداد أجرة + بقشيش + محفظة
// التصميم منقول من 3.1.0 (modules/missions.js) ومكتوب من جديد على محرك 4.0
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';
import { STREETS, AREA } from './city.js';
import { createPassenger } from './passenger.js';

const KEY = 'cairo-taxi4.wallet.v1';
const NAMES = ['باسم', 'هدى', 'عم صابر', 'سلمى', 'محمود', 'نادية', 'كريم', 'فاطمة', 'مصطفى', 'ياسمين'];
const PLACES = ['وسط البلد', 'ميدان التحرير', 'كورنيش النيل', 'رمسيس', 'بورسعيد', 'الجلاء', 'قصر النيل', 'التحرير', 'محمد محمود', 'الجمهورية', 'الألفي', 'عماد الدين'];
const KINDS = ['ride', 'timed', 'delivery', 'multi'];

const readMoney = () => { try { return Math.max(0, parseInt(localStorage.getItem(KEY) || '0', 10) || 0); } catch (e) { return 0; } };
const writeMoney = (v) => { try { localStorage.setItem(KEY, String(v)); } catch (e) {} };

// نقطة الوقوف على حرف الرصيف (مش نص الشارع) + مكان الزبون على الرصيف نفسه
// قاعدة التقييم (مكتوبة عشان تبقى مرجع):
//   كل مخالفة = نقطة، وكل خبطة = نقطتين (الخبطة أخطر).
//   النقاط: 0 → A · 1 → B · 2-3 → C · 4-5 → D · 6+ → F
//   البقشيش: 25% ناقص 5% لكل نقطة (5 نقاط = صفر بقشيش).
//   مشوار فاشل (ok=false) → F وأجرة صفر. تعدية الوقت → C كحد أقصى.
export function gradeFor(o) {
  const viols = Math.max(0, o.viols || 0);
  const bumps = Math.max(0, Math.min(viols, o.bumps || 0));
  const score = (viols - bumps) + bumps * 2;
  if (o.ok === false) return { grade: 'F', score, tipRate: 0 };
  const grade = score >= 6 ? 'F' : score >= 4 ? 'D' : score >= 2 ? 'C' : score === 1 ? 'B' : (o.inTime ? 'A' : 'C');
  const tipRate = o.inTime ? Math.max(0, 0.25 - score * 0.05) : 0;
  return { grade, score, tipRate };
}

// حدود آمنة لنقاط المشاوير: ٦٠ م جوّه حدود المدينة، وشرق ضفة النيل.
// قبل كده الحرس كان AREA.x0 + 10 = -535 — وAREA.x0 (-545) ورا النيل (بيبدأ -462)،
// فالمولّد كان بيقدر يحط وجهة على المية أو على حد الخريطة، والمشوار بيتلغي فورًا
// لأن العربية مبتوصلش لها. (شكوى مينا على b111: 600 م فشل 4/4.)
const NILE_BANK = Math.min(...STREETS.filter((s) => s.axis === 'z').map((s) => s.c - s.w / 2));
const SAFE = { x0: NILE_BANK + 2, x1: AREA.x1 - 60, z0: AREA.z0 + 60, z1: AREA.z1 - 60 };
const safeSpot = (x, z) => x >= SAFE.x0 && x <= SAFE.x1 && z >= SAFE.z0 && z <= SAFE.z1;

function spotOnStreet(near, minD, maxD) {
  for (let i = 0; i < 40; i++) {
    const s = STREETS[(Math.random() * STREETS.length) | 0];
    const t = s.from + 6 + Math.random() * (s.to - s.from - 12);
    const side = Math.random() < 0.5 ? -1 : 1;
    const off = side * (s.w / 2 - 1.5);              // جوه الأسفلت بـ1.5م من الحرف
    const p = s.axis === 'z' ? { x: s.c + off, z: t } : { x: t, z: s.c + off };
    // مفيش نقطة على المية ولا قريبة من حد الخريطة (SAFE فوق)
    if (!safeSpot(p.x, p.z)) continue;
    const d = near ? Math.hypot(p.x - near.x, p.z - near.z) : 0;
    if (!near || (d >= minD && d <= maxD)) {
      const wo = side * (s.w / 2 + 1.9);             // الزبون واقف على الرصيف
      const walk = s.axis === 'z' ? { x: s.c + wo, z: t } : { x: t, z: s.c + wo };
      return { x: p.x, z: p.z, s, walk, side };
    }
  }
  // احتياطي: نص الشارع الطولاني اللي في نص المدينة (مضمون جوّه SAFE)
  const s = STREETS.filter((x) => x.axis === 'z').sort((a, b) => Math.abs(a.c) - Math.abs(b.c))[0];
  const side = 1, off = s.w / 2 - 1.5, wo = s.w / 2 + 1.9;
  const z0 = Math.max(SAFE.z0, Math.min(SAFE.z1, s.from + (s.to - s.from) * 0.7));
  return { x: s.c + off, z: z0, s, walk: { x: s.c + wo, z: z0 }, side };
}

export function createJobs(scene, taxi, hud) {
  const test = (() => { try { return new URLSearchParams(location.search).has('jobtest'); } catch (e) { return false; } })();
  let money = readMoney();
  let bonusHook = null;   // economy بيحسب مكافأة الكومبو جوه المشوار عشان الكارت = فرق الرصيد
  let aud = null;
  const J = {
    state: 'idle',            // idle | pickup | drop | chase | done
    kind: 'ride',
    pick: null, legs: [], leg: 0,
    name: NAMES[0], place: PLACES[0],
    meters: 0, fare: 0, limit: 0, t0: 0, wait: 0,
    paid: 0, trips: 0, failed: false,
    spec: null, chase: null
  };

  // ---------- ماركر ----------
  const ring = MeshBuilder.CreateTorus('jobRing', { diameter: 9, thickness: 0.5, tessellation: 24 }, scene);
  const ringMat = new StandardMaterial('jobRingMat', scene);
  ringMat.emissiveColor = new Color3(1, 0.78, 0.15); ringMat.diffuseColor = new Color3(0, 0, 0);
  ringMat.disableLighting = true; ring.material = ringMat; ring.isPickable = false;
  const pin = MeshBuilder.CreateBox('jobPin', { width: 0.7, height: 2.4, depth: 0.7 }, scene);
  const pinMat = new StandardMaterial('jobPinMat', scene);
  pinMat.emissiveColor = new Color3(1, 0.78, 0.15); pinMat.diffuseColor = new Color3(0, 0, 0);
  pinMat.disableLighting = true; pin.material = pinMat; pin.isPickable = false;

  // ---------- الراكب (موديل بشري + أنيميشن ركوب/نزول) ----------
  const paxModel = createPassenger(scene);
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
  const say = (text) => { if (hud.setJob) hud.setJob(text); };

  function markAt(p, green) {
    ring.position.set(p.x, 0.06, p.z);
    pin.position.set(p.x, 1.4, p.z);
    const c = green ? new Color3(0.25, 1, 0.45) : new Color3(1, 0.78, 0.15);
    ringMat.emissiveColor = c; pinMat.emissiveColor = c;
    ring.setEnabled(true); pin.setEnabled(true);
  }

  function resetJob(kind, spec) {
    const p = pos();
    J.kind = kind;
    J.spec = spec || null;
    J.name = NAMES[(Math.random() * NAMES.length) | 0];
    J.place = PLACES[(Math.random() * PLACES.length) | 0];
    J.state = 'pickup'; J.meters = 0; J.fare = 0; J.wait = 0; J.leg = 0; J.failed = false;
    J.pick = test ? { x: p.x + 2, z: p.z + 2, s: STREETS[0] } : spotOnStreet(p, 150, 600);
    if (spec && spec.pickLabel) J.pick.s = { ar: spec.pickLabel };
    const n = kind === 'multi' ? 2 : 1;
    J.legs = [];
    let from = J.pick;
    for (let i = 0; i < n; i++) {
      const s = test ? { x: p.x + 2, z: p.z + 2 } : spotOnStreet(from, 450, 1500);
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
    markAt(J.pick, false);
    if (aud && aud.say) aud.say(kind === 'delivery' ? 'الشحنة هنا لو سمحت' : ('على ' + J.pick.s.ar + ' لو سمحت'));
    const label = kind === 'delivery' ? 'شحنة مستنياك' : 'راكب مستنيك';
    say(label + ' في ' + J.pick.s.ar + ' · ' + Math.round(dist(J.pick)) + ' م');
  }

  function newJob(first) {
    resetJob(first ? 'ride' : KINDS[(Math.random() * KINDS.length) | 0], null);
  }

  function beginChase(spec) {
    const p = pos(); const f = fwdOf();
    J.kind = 'chase'; J.spec = spec || null; J.state = 'chase'; J.fare = 0; J.meters = 0;
    J.t0 = performance.now();
    J.chase = { x: p.x + f.x * 34, z: p.z + f.z * 34, vx: f.x * 12, vz: f.z * 12 };
    chaseBody.position.set(J.chase.x, 0.75, J.chase.z);
    chaseRoof.position.set(J.chase.x, 1.45, J.chase.z);
    const yaw = Math.atan2(J.chase.vx, J.chase.vz);
    chaseBody.rotation.y = yaw; chaseRoof.rotation.y = yaw;
    for (const m of chase) m.setEnabled(true);
    ring.setEnabled(false); pin.setEnabled(false);
    say('امسك عربية الهروب — ' + Math.round(dist(J.chase)) + ' م');
  }

  function board() {
    J.state = 'drop'; J.leg = 0;
    // الوجهة متتغيّرش في نص المشوار: بناخد نسخة وبنرجّعها لو اتغيّرت من غير حدث معلن
    J.legsCopy = J.legs.map((l) => ({ x: l.x, z: l.z, place: l.place }));
    // الوجهة متقفلة بعد الركوب: أي كتابة على كائن الوقفة بترمي (مش بنستنى حرس يصلّح)
    for (const l of J.legs) { try { Object.freeze(l); } catch (e) {} }
    if (J.legs.length === 1) { try { Object.freeze(J.legs); } catch (e) {} }
    J.destLocked = { x: J.legs[0].x, z: J.legs[0].z, place: J.legs[0].place };
    J.announceUntil = 0;
    // الركوب بقى متحرك: الراكب بيمشي ناحية باب العربية، يقعد، ويختفي جواها
    if (paxModel.visible()) {
      const p = pos(); const f = fwdOf();
      const doorX = p.x - f.z * 1.35 - f.x * 0.2, doorZ = p.z + f.x * 1.35 - f.z * 0.2;
      paxModel.walkTo(doorX, doorZ, 3.4);
      const t0 = performance.now();
      J.boardWatch = { doorX, doorZ, t0 };
    }
    const d0 = J.legs[0];
    markAt(d0, true);
    J.t0 = performance.now();
    let total = 0; let from = J.pick;
    for (const l of J.legs) { total += Math.hypot(l.x - from.x, l.z - from.z); from = l; }
    // ميزانية الوقت: سواقة محترمة بمتوسط 20-25 كم/س (5.5-6.9 م/ث) توصل
    // وباقي معاها حوالي 25% + 12 ث لكل وقفة. المشوار بيفشل بس لو اللاعب ضيّع وقت.
    J.limit = Math.round(total * 0.23 + 12 + 12 * (J.legs.length - 1));
    const t = { ride: '', timed: ' · بعدّاد', delivery: ' · شحنة', multi: ' · ' + J.legs.length + ' وقفات', chase: '' }[J.kind];
    say((J.kind === 'delivery' ? 'وصّل الشحنة' : J.name + ' ركب') + ' — ' + d0.place + t);
    // إشعار ركوب واضح (مش سطر صغير بس): توست + صوت + عدّاد الوقت لو المشوار له وقت
    if (hud && hud.toast) {
      hud.toast((J.kind === 'delivery' ? 'الشحنة اتحمّلت · ' : J.name + ' ركب معاك · ') + d0.place, 4200, 'good');
    }
    if (aud && aud.say && J.kind !== 'delivery') aud.say('يلا بينا على ' + d0.place);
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
  function abandon() {
    if (J.state !== 'drop') return;
    const meters = Math.round(J.meters);
    if (aud && aud.say) aud.say('لا لا، أنا نازل هنا. إنت سايب المشوار');
    if (hud && hud.setTimer) hud.setTimer(null);
    if (hud && hud.toast) hud.toast('الراكب نزل — المشوار اتلغى (وقفت بعيد عن الوجهة)', 5200, 'danger');
    say('المشوار اتلغى · ' + J.name + ' نزل · ' + meters + ' م');
    leavePax();
    const violDetail = hud && hud.peekViols ? hud.peekViols() : '';
    const viols = hud && hud.takeViols ? hud.takeViols() : 0;
    if (hud && hud.tripResult) {
      hud.tripResult({ grade: 'F', fare: 0, tip: 0, combo: 0, total: 0, meters, secs: Math.round((performance.now() - J.t0) / 1000),
        viols, violDetail, reason: 'الراكب نزل — المشوار اتلغى' });
    }
    J.state = 'done'; J.wait = 2.6; J.idleT = 0;
    ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    const spec = J.spec; J.spec = null;
    if (spec && typeof spec.onEnd === 'function') spec.onEnd({ ok: false, late: false, abandoned: true, fare: 0, tip: 0, total: 0 });
  }

  function failLate() {
    if (J.failed) return;
    if (hud && hud.setTimer) hud.setTimer(null);
    J.failed = true;
    const meters = Math.round(J.meters);
    const fare = Math.round(J.fare);
    const secs = Math.round((performance.now() - J.t0) / 1000);
    if (aud && aud.say) aud.say('لا لا، أنا نازل هنا. اتأخرت عليّا');
    if (hud && hud.toast) hud.toast('خلص الوقت — ' + J.name + ' نزل ومشي', 5200, 'danger');
    say('خلص الوقت · ' + J.name + ' نزل · العداد وقف عند ' + fare + ' ج.م');
    leavePax();
    const violDetail = hud && hud.peekViols ? hud.peekViols() : '';
    const viols = hud && hud.takeViols ? hud.takeViols() : 0;
    if (hud && hud.tripResult) {
      hud.tripResult({
        grade: 'F', fare: 0, tip: 0, total: 0, meters, secs, viols, violDetail,
        reason: 'خلص الوقت — ' + J.name + ' نزل ومشي من غير ما يدفع'
      });
    }
    J.state = 'done'; J.wait = 2.6;
    ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    const spec = J.spec; J.spec = null;
    if (spec && typeof spec.onEnd === 'function') spec.onEnd({ ok: false, late: true, fare: 0, tip: 0, total: 0 });
  }

  function finish(ok) {
    if (hud && hud.setTimer) hud.setTimer(null);
    const base = Math.round(20 + J.meters * 0.045);
    const secs = (performance.now() - J.t0) / 1000;
    const inTime = secs <= J.limit;
    let mult = 1;
    if (J.kind === 'timed') mult = inTime ? 1.5 : 0.6;
    else if (J.kind === 'delivery') mult = 1.4;
    else if (J.kind === 'multi') mult = inTime ? 1.7 : 1.1;
    else if (J.kind === 'chase') mult = 2.2;
    let fare = Math.round(base * mult);
    if (J.spec && typeof J.spec.cash === 'number') fare = J.spec.cash;
    if (ok === false) fare = 0;
    const bumpsN = hud && hud.bumpCount ? hud.bumpCount() : 0;
    const gr = gradeFor({ viols: (hud && hud.peekViolsCount ? hud.peekViolsCount() : 0), bumps: bumpsN, inTime, ok });
    const tip = (ok !== false && inTime && J.kind !== 'chase') ? Math.round(fare * gr.tipRate) : 0;
    let combo = 0;
    try { if (bonusHook) combo = Math.max(0, Math.round(bonusHook({ fare, tip, ok: ok !== false, inTime }) || 0)); } catch (e) {}
    const total = fare + tip + combo;
    money += total; writeMoney(money); J.trips++; J.paid = total;
    if (hud.setCash) hud.setCash(money);
    const why = (J.kind !== 'chase' && !inTime) ? ' (فات الوقت)' : '';
    // النزول: الراكب بيظهر جنب العربية ويمشي بعيد (كان بيختفي فجأة قبل كده)
    if (ok !== false) leavePax();
    if (aud && aud.say && ok !== false) aud.say('شكراً يا باشا');
    say('وصلنا' + why + ' · أجرة ' + fare + ' ج.م' + (tip ? ' + بقشيش ' + tip : '') + (combo ? ' + مكافأة ' + combo : '') + ' = ' + total + ' ج.م');
    const violDetail = hud && hud.peekViols ? hud.peekViols() : '';
    const viols = hud && hud.takeViols ? hud.takeViols() : 0;
    if (hud && hud.tripResult) {
      hud.tripResult({
        grade: gr.grade,
        fare, tip, combo, total, meters: Math.round(J.meters), secs: Math.round(secs), viols, violDetail,
        base, mult, bonus: fare - base
      });
    }
    J.state = 'done'; J.wait = 2.6;
    ring.setEnabled(false); pin.setEnabled(false);
    for (const m of chase) m.setEnabled(false);
    const spec = J.spec; J.spec = null;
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
    else say('امسك عربية الهروب — ' + Math.round(d) + ' م');
  }

  function update(dt) {
    if (!J.pick && J.state !== 'chase') { newJob(true); return; }
    pin.rotation.y += dt * 1.6;
    if (walkAway) {
      walkAway.t += dt;
      if (walkAway.t >= walkAway.dur) { walkAway = null; paxModel.hide(); }
    }
    // متابعة الركوب: لما يوصل الباب (أو تعدّي ١٫٤ ث) بيقعد ويختفي
    if (J.boardWatch) {
      const bw = J.boardWatch;
      const near = Math.hypot(bw.doorX - paxModel.root.position.x, bw.doorZ - paxModel.root.position.z) < 0.4;
      if ((near || performance.now() - bw.t0 > 1400) && paxModel.mode() !== 'sit') { paxModel.sit(0.7); J.boardWatch = null; }
      else if (performance.now() - bw.t0 > 2600) { paxModel.hide(); J.boardWatch = null; }
    }
    paxModel.update(dt);
    const stopped = Math.abs(taxi.speed) < 1.4;
    if (J.state === 'pickup') {
      const d = dist(J.pick);
      // الاستلام بمرور بطيء (≤20 كم/س) مش وقوف تام — النص على الشاشة لازم يطابق الشرط
      const slowEnough = Math.abs(taxi.speed) <= 20 / 3.6;
      if (d < 4.5 && slowEnough) board();
      else if (d < 4.5) {
        if (!J.ringHint) {
          J.ringHint = true;
          if (hud && hud.toast) hud.toast('قف جوّه الحلقة (أقل من ٢٠ كم/س) عشان تركّب الراكب', 3200, 'warn');
          say('قف جوّه الحلقة — أقل من ٢٠ كم/س — عشان تركّب الراكب');
        }
      } else {
        J.ringHint = false;
        say((J.kind === 'delivery' ? 'شحنة مستنياك في ' : 'راكب مستنيك في ') + J.pick.s.ar + ' · ' + Math.round(d) + ' م');
      }
    } else if (J.state === 'drop') {
      J.meters += Math.abs(taxi.speed) * dt;
      J.fare = Math.round(20 + J.meters * 0.045);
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
          if (hud && hud.toast) hud.toast('الوجهة ثابتة لحد آخر المشوار', 2600, 'warn');
        }
      }
      const leg = J.legs[J.leg];
      const d = dist(leg);
      const left = Math.max(0, Math.round(J.limit - (performance.now() - J.t0) / 1000));
      if (hud && hud.setTimer) hud.setTimer(J.kind === 'chase' ? null : left);
      // الراكب بيسيب المشوار لو اللاعب وقف بعيد عن الوجهة فترة طويلة
      if (stopped && d > 60) { J.idleT = (J.idleT || 0) + dt; } else { J.idleT = 0; }
      if (J.idleT > 20) { abandon(); return; }
      if (d < 4.5 && stopped) {
        if (J.leg < J.legs.length - 1) {
          // وقفة زيادة: إعلان واضح + وقت إضافي، مش تغيير ساكت
          J.leg++; markAt(J.legs[J.leg], true);
          J.limit += 20;
          J.announceUntil = performance.now() + 4500;
          if (hud && hud.toast) hud.toast('وقفة جديدة · ' + J.legs[J.leg].place + ' · +٢٠ ثانية', 4200, 'good');
          if (aud && aud.say) aud.say('خدني ' + J.legs[J.leg].place + ' كمان');
          say('وقفة ' + (J.leg + 1) + '/' + J.legs.length + ' — ' + J.legs[J.leg].place + ' · +٢٠ ث');
        } else finish(true);
      } else if (left <= 0) {
        // العداد خلص: الراكب نزل ومشي — مش يفضل الـHUD واقف على «0 ث» للأبد
        failLate();
      } else if (performance.now() >= (J.announceUntil || 0)) {
        say('ودّي ' + (J.kind === 'delivery' ? 'الشحنة' : J.name) + ' ' + leg.place +
            ' · ' + Math.round(d) + ' م · ' + left + ' ث · العداد ' + J.fare + ' ج.م');
      }
    } else if (J.state === 'chase') {
      updateChase(dt);
    } else if (J.state === 'done') {
      J.wait -= dt;
      if (J.wait <= 0) newJob(false);
    }
  }

  if (hud.setCash) hud.setCash(money);

  return {
    update,
    money: () => money,
    state: () => ({ state: J.state, kind: J.kind, fare: J.fare, meters: Math.round(J.meters), paid: J.paid, trips: J.trips, money, legs: J.legs.length, leg: J.leg }),
    setAudio(a) { aud = a; return true; },
    // الهدف بيتقرأ من الوقفة المقفولة نفسها، مش من موضع الحلقة —
    // كده أي حاجة بتلعب في الحلقة ما تقدرش تغيّر وجهة المشوار في عين اللاعب
    goal() {
      if (!ring.isEnabled()) return null;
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
      money += (n | 0); writeMoney(money); if (hud.setCash) hud.setCash(money); return money;
    },
    startMission(spec) {
      J.pick = null; J.state = 'idle';
      if (spec && spec.kind === 'chase') beginChase(spec);
      else resetJob(spec && spec.kind ? spec.kind : 'ride', spec || null);
    },
    ring, pin,
    // للفحص (?qa=1 بس من main.js): مشوار راكب جديد وجهته على بعد ~meters من مكان العربية.
    // لو العربية على شارع: الوجهة على نفس الشارع في خط مستقيم (سواقة من غير لفّ).
    // الراكب واقف عند العربية فبيركب أول ما تقف. الأجرة بتتحسب بالمتر المتحرك زي أي مشوار.
    setTrip(meters) {
      const m = Math.max(60, Math.min(1500, Number(meters) || 400));
      resetJob('ride', null);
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
      J.pick = { x: p.x, z: p.z, s: { ar: 'مكانك' }, walk: { x: p.x + 2, z: p.z } };
      J.legs = [{ x: drop.x, z: drop.z, place: PLACES[(Math.random() * PLACES.length) | 0] }];
      paxModel.look(Math.floor(Math.random() * 1e6));
      paxModel.place(p.x + 1.6, p.z, Math.atan2(-1.6, 0));
      paxModel.show();
      markAt(J.pick, false);
      const clamped = sd < m - 1;
      return { requested: m, straight: Math.round(sd), clamped, why: clamped ? 'الشارع/حدود الخريطة أقصر من المسافة المطلوبة' : null,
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
    debugReroute() { if (J.legs && J.legs[0]) { J.legs[0].x += 400; J.legs[0].place = 'مكان تاني'; } return true; },
    gradeFor,
    // للفحص: خلّي وقت المشوار الحالي ثانية واحدة
    hurry(sec) {
      if (J.state !== 'drop') return null;
      J.t0 = performance.now() - (J.limit - (sec == null ? 1 : sec)) * 1000;
      return { limit: J.limit, left: Math.max(0, Math.round(J.limit - (performance.now() - J.t0) / 1000)) };
    },
    debug: () => ({ state: J.state, failed: J.failed, meters: Math.round(J.meters), fare: J.fare, limit: J.limit, left: Math.max(0, Math.round(J.limit - (performance.now() - J.t0) / 1000)) })
  };
}
