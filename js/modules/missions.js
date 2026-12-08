/* missions-4b5df6c9.js — كلاسيكي: نفس الكود بدون ES modules، بيتعرّف على CT.Missions */
(function (CT) {
'use strict';
/* ============================================================================
   missions.js — تاكسي القاهرة · نظام المهمات | Mission system
   ----------------------------------------------------------------------------
   نظام مهمات كامل ومستقل: ديسباتش، أنواع مهمات، ماكينة حالات، أهداف، فشل وإعادة،
   وباص أحداث (event bus) بسيط عشان تانيين يتعلقوا بيه من غير ما يلمسوا الكود ده.

   الاستخدام السريع | Quick use
     import { createMissionSystem, createBus } from './missions.js';
     const missions = createMissionSystem({ vehicle, world, ui, rewards });
     missions.dispatch();              // عرض شغل جديد
     missions.accept();                // اقبل وابدأ
     missions.update(dt);              // كل فريم من اللوب بتاع اللعبة
     missions.decline(); missions.retry(); missions.abandon();

   ----------------------------------------------------------------------------
   الواجهة الضيقة اللي اللعبة لازم توفّرها | Narrow host interface
   كل حاجة تحت اختيارية إلا اللي مكتوب عليها (مطلوب) — الباقي بيتخطّى بهدوء.

   vehicle (مطلوب لو عايز مهمات تشتغل):
     position()  -> {x, z}     // CT.game.car.x , CT.game.car.z   (بالمتر)
     speed()     -> number     // CT.game.car.v   (متر/ثانية، القيمة المطلقة)
     damage()    -> number     // CT.game.dmg     (٠ لـ ١)
     heading?()  -> number     // CT.game.car.h   (راديان) — اختياري، بيستخدم في الدريفت

   world (مطلوب):
     spotNear(pos, {min, max, filter}) -> {x, z, name?} | null
        // عندك في اللعبة: CT.map.randomSpotNear(x, z, min, max, filter)
        // لو حطيت الدالة باسم randomSpotNear في world، بنستخدمها أوتوماتيك.
     landmark(name?) -> {x, z, name} | null     // CT.map.landmarks
     distance(a, b) -> number                   // اختياري (افتراضي: مسافة مستقيمة)
     snap?(x, z) -> {x, z}                      // اختياري

   ui (اختياري — كل الدوال اختيارية):
     toast(text, ms) · brief(mission) · objective(hud) · success(result) · fail(mission, reason) · offer(mission)

   rewards (اختياري):
     pay({cash, parts, rep, reason})   // بيتنادى مرة واحدة وقت النجاح

   ----------------------------------------------------------------------------
   الأحداث | Events (bus.on('mission:offer', fn) …)
     mission:offer     {mission}
     mission:accept    {mission}
     mission:start     {mission}
     mission:step      {mission, step, index, total}
     mission:progress  {mission, hud}
     mission:success   {mission, result}
     mission:fail      {mission, reason, result}
     mission:retry     {mission, attempt}
     mission:abandon   {mission}
     dispatch:waiting  {cooldown}
   ========================================================================== */

const MISSIONS_VERSION = '1.0.0';

const MISSION_TYPES = Object.freeze({
  PICKUP: 'pickup',     // اركب راكب ووصّله
  TIMED: 'timed',       // مشوار بعدّاد وقت
  CHASE: 'chase',       // امشي ورا عربية تانية
  DELIVERY: 'delivery', // وصّل حاجة (ممكن تبقى قابلة للكسر)
  MULTI: 'multi'        // أكتر من وقفة ورا بعض
});

/* ------------------------------------------------------------------ باص */
function createBus() {
  const map = new Map();
  const add = (evt, fn) => {
    if (!map.has(evt)) map.set(evt, new Set());
    map.get(evt).add(fn);
    return () => off(evt, fn);
  };
  const off = (evt, fn) => { const s = map.get(evt); if (s) s.delete(fn); };
  const emit = (evt, payload) => {
    const fire = (fn) => { try { fn(payload); } catch (e) { console.error('[missions] listener error on "' + evt + '":', e); } };
    const s = map.get(evt);
    if (s) Array.from(s).forEach(fire);
    const star = map.get('*');
    if (star) Array.from(star).forEach((fn) => { try { fn({ type: evt, payload }); } catch (e) { console.error('[missions] * listener error:', e); } });
  };
  return {
    on: add,
    once(evt, fn) { const stop = add(evt, (p) => { stop(); fn(p); }); return stop; },
    off,
    emit,
    clear() { map.clear(); },
    count(evt) { const s = map.get(evt); return s ? s.size : 0; }
  };
}

/* ------------------------------------------------------------ مساعدات */
const isNum = (v) => typeof v === 'number' && isFinite(v);
const num = (v, d = 0) => (isNum(v) ? v : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const flatDist = (a, b) => Math.hypot(num(a && a.x) - num(b && b.x), num(a && a.z) - num(b && b.z));
const meters = (m) => Math.round(m) + ' م';
let idSeq = 0;
const newId = (p) => p + '-' + (++idSeq).toString(36) + '-' + Date.now().toString(36).slice(-4);

/** نطبّع الـ world: بنقبل أسماء الدوال اللي موجودة في اللعبة زي ما هي. */
function resolveWorld(world) {
  if (!world) return null;
  const spot = (near, o) => {
    o = o || {};
    if (typeof world.spotNear === 'function') {
      const r = world.spotNear(near, o);
      if (r) return r;
    }
    if (typeof world.randomSpotNear === 'function') {
      const r = world.randomSpotNear(num(near && near.x), num(near && near.z), num(o.min, 60), num(o.max, 400), o.filter);
      if (r) return r;
    }
    return null;
  };
  const landmark = (name) => {
    if (typeof world.landmark === 'function') return world.landmark(name) || null;
    const list = world.landmarks || [];
    if (!list.length) return null;
    if (name) {
      const hit = list.find((l) => (l.n || l.name) === name);
      if (hit) return { x: hit.x, z: hit.z, name: hit.n || hit.name || name };
      return null;
    }
    const l = list[Math.floor(Math.random() * list.length)];
    return { x: l.x, z: l.z, name: l.n || l.name || 'مكان' };
  };
  const distance = (a, b) => (typeof world.distance === 'function' ? world.distance(a, b) : flatDist(a, b));
  const snap = (x, z) => (typeof world.snap === 'function' ? world.snap(x, z) || { x, z } : { x, z });
  return { spot, landmark, distance, snap, raw: world };
}

/** قوالب الديسباتش: نص عربي + نوع + إعدادات */
const DISPATCH_TEMPLATES = [
  { type: MISSION_TYPES.PICKUP, title: 'راكب على الكورنيش', client: 'راكب', weight: 3,
    brief: 'واحد واقف على الكورنيش بيشاورلك. خده ووصّله.' },
  { type: MISSION_TYPES.PICKUP, title: 'راكب مستعجل', client: 'راكب', weight: 2,
    brief: 'راكب متأخر وعايز يوصل بسرعة. من غير كلام كتير.' },
  { type: MISSION_TYPES.TIMED, title: 'مشوار بعدّاد', client: 'راكب', weight: 2,
    brief: 'قبل ما الوقت يخلص. العداد شغال والراكب مش بيهزّر.' },
  { type: MISSION_TYPES.CHASE, title: 'امشي ورا العربية دي', client: 'المكتب', weight: 1,
    brief: 'عربية طلبت منك تفضل وراها. متبعدش ومتقرّبش أوي.' },
  { type: MISSION_TYPES.DELIVERY, title: 'شنطة الأمانة', client: 'المكتب', weight: 2,
    brief: 'حاجة لازم توصل زي ما هي. خد بالك من المطبات.' },
  { type: MISSION_TYPES.MULTI, title: '٣ وقفات ورا بعض', client: 'المكتب', weight: 1,
    brief: 'الطلب فيه أكتر من وقفة. رتّبهم ورا بعض وخلّص.' }
];

/* مسافة الطريق الحقيقي: بنمشي على شبكة الشوارع لو الخريطة موجودة.
   الخط المستقيم بيقول ٣٦٪ أقل من الطريق الفعلي (قياس على ٨ أزواج معالم: 1.12 لـ 1.53،
   الوسيط 1.36)، فالوقت المحسوب بالخط المستقيم كان بيطلع مستحيل. */
const ROAD_DETOUR = 1.4;      // احتياطي لو مفيش خريطة: متوسط الانحراف + شوية
const AVG_SPEED = 10;         // متر/ثانية — متوسط واقعي في زحمة القاهرة مع الإشارات
const TIME_BASE = 45;         // ثانية سماحية أساسية
const TIME_PER_STOP = 15;     // ثانية لكل وقفة زيادة (توقف، تحميل، طلوع)

function roadLength(CTref, a, b, worldDistance) {
  const M = CTref && CTref.map;
  try {
    if (M && typeof M.path === 'function' && typeof M.nearestNode === 'function') {
      const na = M.nearestNode(a.x, a.z), nb = M.nearestNode(b.x, b.z);
      const p = (na && nb) ? M.path(na, nb) : null;
      if (p && p.length) {
        let s = Math.hypot(p[0].x - a.x, p[0].z - a.z);
        for (let i = 1; i < p.length; i++) s += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
        s += Math.hypot(b.x - p[p.length - 1].x, b.z - p[p.length - 1].z);
        if (isFinite(s) && s > 0) return s;
      }
    }
  } catch (e) { /* الخريطة مش متاحة: بنكمل بالاحتياطي */ }
  const straight = typeof worldDistance === 'function' ? worldDistance(a, b) : flatDist(a, b);
  return num(straight) * ROAD_DETOUR;
}

/** وقت المهمة من طول الطريق الحقيقي، مش من الخط المستقيم */
function timeFor(CTref, legs, worldDistance, stops) {
  let total = 0;
  legs.forEach((leg) => { total += roadLength(CTref, leg[0], leg[1], worldDistance); });
  return Math.round(total / AVG_SPEED + TIME_BASE + TIME_PER_STOP * num(stops, 0));
}

/** نقطة آمنة جنب العربية: لو الخريطة مردّتش نقطة، بنحطها على ٤٥ متر في اتجاه عشوائي */
function safeSpot(w, pos, o) {
  const s = w.spot(pos, o || {});
  if (s && isNum(s.x) && isNum(s.z)) return { x: s.x, z: s.z, name: s.name || 'نقطة تجمع' };
  const a = Math.random() * Math.PI * 2;
  return { x: num(pos.x) + Math.cos(a) * 45, z: num(pos.z) + Math.sin(a) * 45, name: 'نقطة تجمع' };
}
/** معلم آمن: لو الاسم مش موجود في الخريطة بناخد أي معلم بدله */
function safeLandmark(w, name) {
  const l = w.landmark(name);
  if (l && isNum(l.x) && isNum(l.z)) return { x: l.x, z: l.z, name: l.name || 'مكان' };
  const any = w.landmark();
  if (any && isNum(any.x) && isNum(any.z)) return { x: any.x, z: any.z, name: any.name || 'مكان' };
  return { x: 0, z: 0, name: 'مكان' };
}

/* =========================================================== النظام */
function createMissionSystem(opts = {}) {
  const bus = opts.bus || createBus();
  const cfg = Object.assign({
    offerDelay: 0,          // ثواني قبل ما عرض الشغل يظهر
    declineCooldown: 8,     // ثواني بعد رفض العرض
    pickupRadius: 9,        // متر — الوقوف جنب الراكب
    dropRadius: 13,         // متر — الوصول
    boardSeconds: 1.2,      // الراكب بيركب
    chaseKeepWithin: 45,    // متر
    chaseHold: 10,          // ثواني لازم تفضل وراه
    chaseLoseAfter: 14,     // ثواني برّه المدى = فشل (كان ٥، بعدها ٩، ودلوقتي ١٤ عشان الفشل ميجيش من غير غلط اللاعب)
    maxRetries: 2,
    weights: { pickup: 3, timed: 2, chase: 1, delivery: 2, multi: 1 },
    cleanBonus: 0.15,       // زيادة لو مفيش أي خدش
    failScreen: true        // شاشة الإعادة/الانسحاب بعد الفشل (بتتقفل لوحده لو مفيش DOM)
  }, opts.config || {});

  const host = {
    vehicle: opts.vehicle || null,
    world: opts.world || null,
    ui: opts.ui || null,
    rewards: opts.rewards || null
  };
  let W = resolveWorld(host.world);

  let mission = null;       // المهمة الحالية (عرض/شغالة/خلصت/فشلت)
  let state = 'idle';       // idle | offered | active | complete | failed
  let pending = 0;          // العد التنازلي لعرض الشغل
  let cooldown = 0;         // منع العرض بعد الرفض
  let clock = 0;            // إجمالي وقت النظام
  let lastPos = null;
  let chase = null;         // {x, z, name} للهدف المتحرك
  let chaseCar = null;      // عربية المرور اللي بنطاردها (الموديول بيمسكها بنفسه)
  let failEl = null;        // شاشة الإعادة/الانسحاب المفتوحة
  let choice = null;        // 'retry' | 'withdraw' — اختيار اللاعب بعد الفشل
  let wasPaused = false;    // اللعبة كانت متوقفة قبل الشاشة؟
  const listeners = [];

  /* -------------------------------------------------- واجهة داخلية */
  const ui = (fn, ...a) => {
    const f = host.ui && host.ui[fn];
    if (typeof f !== 'function') return;
    try { f.apply(host.ui, a); } catch (e) { console.error('[missions] ui.' + fn + ' threw:', e); }
  };
  const vehiclePos = () => {
    const v = host.vehicle;
    if (!v) return { x: 0, z: 0 };
    const p = typeof v.position === 'function' ? v.position() : v.position;
    return { x: num(p && p.x), z: num(p && p.z) };
  };
  const vehicleSpeed = () => (host.vehicle && typeof host.vehicle.speed === 'function' ? Math.abs(num(host.vehicle.speed())) : 0);
  const vehicleDamage = () => (host.vehicle && typeof host.vehicle.damage === 'function' ? clamp(num(host.vehicle.damage()), 0, 1) : 0);

  function requireWorld() {
    if (!W) {
      const msg = 'missions: لازم تمرّر world فيه spotNear/landmark قبل ما تبني مهمة (شوف أول الملف).';
      console.error(msg);
      throw new Error(msg);
    }
    return W;
  }

  /* -------------------------------------------------- بناء الأهداف */
  function reachStep(point, label, radius) {
    return { kind: 'reach', target: { x: point.x, z: point.z, name: point.name || '' }, radius: radius || cfg.dropRadius, label: label, done: false };
  }
  function waitStep(seconds, label) {
    return { kind: 'wait', seconds: seconds, t: 0, label: label, done: false };
  }
  function chaseStep(target, o) {
    o = o || {};
    return {
      kind: 'chase', label: o.label || 'امشي ورا العربية', target: { x: target.x, z: target.z, name: target.name || '' },
      keepWithin: num(o.keepWithin, cfg.chaseKeepWithin), hold: num(o.hold, cfg.chaseHold),
      loseAfter: num(o.loseAfter, cfg.chaseLoseAfter), inside: 0, outside: 0, done: false
    };
  }

  /** يبني مهمة من مواصفة. المواصفة ممكن تكون جاهزة بأهدافها أو بالاسم بس. */
  function build(spec) {
    const w = requireWorld();
    const pos = vehiclePos();
    const type = spec.type || MISSION_TYPES.PICKUP;
    const id = spec.id || newId('ms');
    const m = {
      id: id,
      type: type,
      title: spec.title || 'مهمة',
      brief: spec.brief || '',
      client: spec.client || '',
      payout: Object.assign({ cash: 60, parts: 0, rep: 5 }, spec.payout || {}),
      timeLimit: isNum(spec.timeLimit) ? spec.timeLimit : null,
      damageLimit: isNum(spec.damageLimit) ? spec.damageLimit : null,
      retries: 0,
      state: 'active',
      steps: [],
      stepIndex: 0,
      elapsed: 0,
      distance: 0,
      damageAtStart: vehicleDamage(),
      startedAt: clock,
      seed: spec.seed || null,
      meta: spec.meta || {}
    };

    if (Array.isArray(spec.steps) && spec.steps.length) {
      // مواصفة بأهداف جاهزة (القصة بتستخدم دي)
      m.steps = spec.steps.map((s) => {
        if (s.kind === 'wait') return waitStep(num(s.seconds, 1), s.label);
        if (s.kind === 'chase') return chaseStep(s.target || { x: pos.x, z: pos.z }, s);
        if (s.kind === 'check') return { kind: 'check', test: s.test, label: s.label || '', done: false };
        return reachStep(s.target, s.label, s.radius);
      });
    } else if (type === MISSION_TYPES.PICKUP) {
      const from = safeSpot(w, pos, { min: 60, max: 160 });
      const to = safeLandmark(w, spec.destination);
      m.steps = [
        reachStep(from, 'اركب الراكب', cfg.pickupRadius),
        waitStep(cfg.boardSeconds, 'الراكب بيركب'),
        reachStep(to, 'وصّل الراكب ' + (to.name || ''))
      ];
      m.meta.from = from; m.meta.to = to;
    } else if (type === MISSION_TYPES.TIMED) {
      const to = safeLandmark(w, spec.destination);
      m.steps = [reachStep(to, 'الحق ' + (to.name || 'المشوار'))];
      // الوقت من طول الطريق الحقيقي على شبكة الشوارع: الخط المستقيم كان بيطلع مستحيل
      const need = timeFor(CT, [[pos, to]], w.distance, 0);
      m.timeLimit = isNum(spec.timeLimit) ? Math.max(spec.timeLimit, need) : need;
      m.meta.to = to;
    } else if (type === MISSION_TYPES.CHASE) {
      const start = safeSpot(w, pos, { min: 25, max: 60 });
      const keep = num(spec.keepWithin, cfg.chaseKeepWithin);
      let sx = start.x, sz = start.z;
      const dd = w.distance(pos, start);
      if (dd > keep * 0.8 && dd > 0) {          // الهدف لازم يبدأ جوه مدى المطاردة
        const k = (keep * 0.6) / dd;
        sx = num(pos.x) + (start.x - num(pos.x)) * k;
        sz = num(pos.z) + (start.z - num(pos.z)) * k;
      }
      chase = { x: sx, z: sz, name: spec.targetName || 'العربية البيضا' };
      m.steps = [chaseStep(chase, { label: 'فضل ورا ' + chase.name, keepWithin: spec.keepWithin, hold: spec.hold, loseAfter: spec.loseAfter })];
      m.meta.target = chase.name;
    } else if (type === MISSION_TYPES.DELIVERY) {
      const from = safeSpot(w, pos, { min: 40, max: 140 });
      const to = safeLandmark(w, spec.destination);
      m.steps = [
        reachStep(from, 'استلم ' + (spec.cargo || 'الشحنة'), cfg.pickupRadius),
        reachStep(to, 'سلّم ' + (spec.cargo || 'الشحنة') + ' في ' + (to.name || ''))
      ];
      m.steps[0].pickup = true;   // الحمولة بتتحسب من لحظة الاستلام، مش من أول المهمة
      m.cargoPending = true;      // لسه في إيد الراكب: أي خبطة قبل كده مش خبطة على الحمولة
      if (!isNum(spec.damageLimit)) m.damageLimit = 0.18;   // ١٨٪: تلات خبطات معقولة، مش خبطة واحدة على ٥٠ كم/س (طلب ت5)
      m.meta.from = from; m.meta.to = to; m.meta.cargo = spec.cargo || 'الشحنة';
    } else if (type === MISSION_TYPES.MULTI) {
      const n = clamp(num(spec.stops, 3), 2, 5);
      const used = new Set();
      const steps = [];
      for (let i = 0; i < n; i++) {
        let to = safeLandmark(w);
        let guard = 0;
        while (to && used.has(to.name) && guard++ < 20) to = safeLandmark(w);
        if (!to) break;
        used.add(to.name);
        steps.push(reachStep(to, 'وقفة ' + (i + 1) + ' من ' + n + ' · ' + (to.name || '')));
      }
      m.steps = steps;
      m.meta.stops = n;
      // نفس الحكاية: طول الطريق الحقيقي + وقت لكل وقفة
      const legs = [];
      let prev = pos;
      m.steps.forEach((st) => { legs.push([prev, st.target]); prev = st.target; });
      const need = timeFor(CT, legs, w.distance, m.steps.length);
      m.timeLimit = isNum(spec.timeLimit) ? Math.max(spec.timeLimit, need) : need;
    }

    if (!m.steps.length) throw new Error('missions: مقدرتش أبني أهداف للمهمة ' + id);
    return m;
  }

  /* -------------------------------------------------- الحالة */
  function setState(s) { state = s; }

  function emitProgress() {
    const hud = api.hud();
    bus.emit('mission:progress', { mission: mission, hud: hud });
    ui('objective', hud);
  }

  function startMission(m) {
    dropChaseCar();
    mission = m;
    setState('active');
    m.state = 'active';
    m.elapsed = 0;
    m.distance = 0;
    m.damageAtStart = vehicleDamage();
    lastPos = vehiclePos();
    chaseMisses = 0;
    rubberOn = false; rubberT = 0; rubberCap = 0; rubberCar = null;
    chaseStats.activations = 0; chaseStats.rubberSeconds = 0;
    chaseStats.maxGap = 0; chaseStats.minGap = Infinity;
    if (m.steps.some((s) => s.kind === 'chase')) chaseCar = pickChaseCar(vehiclePos());
    bus.emit('mission:start', { mission: m });
    ui('brief', m);
    bus.emit('mission:step', { mission: m, step: m.steps[0], index: 0, total: m.steps.length });
    emitProgress();
  }

  function success() {
    const m = mission;
    const dmg = vehicleDamage() - m.damageAtStart;
    const clean = dmg < 0.01;
    const bonus = clean ? Math.round(m.payout.cash * cfg.cleanBonus) : 0;
    const result = {
      missionId: m.id, type: m.type, title: m.title,
      elapsed: +m.elapsed.toFixed(1), distance: Math.round(m.distance),
      damage: +Math.max(0, dmg).toFixed(3),
      cash: m.payout.cash + bonus, bonus: bonus, parts: m.payout.parts, rep: m.payout.rep,
      clean: clean, steps: m.steps.length
    };
    m.state = 'complete';
    m.awaitingChoice = false;
    dropChaseCar();
    setState('complete');
    closeFailScreen();
    if (host.rewards && typeof host.rewards.pay === 'function') {
      try { host.rewards.pay({ cash: result.cash, parts: result.parts, rep: result.rep, reason: 'mission:' + m.type }); }
      catch (e) { console.error('[missions] rewards.pay threw:', e); }
    }
    bus.emit('mission:success', { mission: m, result: result });
    ui('success', result);
    return result;
  }

  const FAIL_TEXT = {
    time: 'الوقت خلص',
    damage: 'الحمولة اتخربت',
    lost: 'بعدت عن العربية',
    abandoned: 'سيبت المهمة'
  };

  /* ------------------------------------------------- عربية المطاردة
     الموديول بيمسك عربية المرور بنفسه من غير أي اعتماد على الهوست أو SYS.update:
     بيختارها وقت ما مهمة المطاردة تبدأ، وبيغذّي هدفها كل فريم، وبيغيّرها لو غابت. */
  const CHASE_PICK_MIN = 20, CHASE_PICK_MAX = 60, CHASE_DROP = 240, CHASE_NAME = 'عربية الهروب';
  const CHASE_AHEAD_DOT = 0.2;   // لازم تكون قدام اللاعب، مش وراه ولا على جنبه
  let chasePickCd = 0;           // لو مفيش هدف مناسب: ثانية ونحاول تاني بدل ما نختار بعيد
  let chaseMisses = 0;           // كام مرة ملقيناش عربية قدام — بعد مرتين بنوسّع البحث
  /* رباط مطاطي: لو اللاعب فضل بعيد أكتر من ٥٥ متر لمدة ٣ ثواني، عربية الهروب تخفّف
     لـ٦٠٪ من سرعتها لحد ما المسافة تنزل تحت ٣٥ متر. تخفيف بس — مش بتختفي ومش بتقف. */
  const CHASE_WARN = 7;          // التحذير في الـHUD بيبدأ قبل الفشل بـ٧ ثواني
  const RUBBER_GAP = 55, RUBBER_BACK = 35, RUBBER_NEAR = 10, RUBBER_DELAY = 3, RUBBER_SLOW = 0.6;
  let rubberOn = false, rubberT = 0, rubberCap = 0, rubberCar = null;
  const chaseStats = { activations: 0, rubberSeconds: 0, maxGap: 0, minGap: Infinity };

  function trafficList() {
    const t = CT.traffic;
    return (t && t.list && t.list.length) ? t.list : null;
  }
  function carOk(v) {
    return !!v && v.on === true && num(v.v) > 2 && isNum(v.x) && isNum(v.z);
  }
  /** اتجاه العربية الأمامي من الهيدنج: (sin h, -cos h) زي سهم الـ HUD */
  function headingVec() {
    const v = host.vehicle;
    if (!v || typeof v.heading !== 'function') return null;
    const h = num(v.heading(), NaN);
    if (!isFinite(h)) return null;
    return { x: Math.sin(h), z: -Math.cos(h) };
  }
  /** هدف متوقّع: شغالة، بتتحرك، في مدى ٢٠–٦٠ متر، وقدّام اللاعب. مفيش بديل بعيد.
      لو عدّت ثانيتين ومفيش ولا عربية بالشروط دي، بنوسّع (١٥–١٢٠ متر ومش شرط تكون قدام)
      عشان المطاردة تفضل مطاردة حقيقية بدل ما الهدف يفضل واقف على نقطة ثابتة. */
  function pickChaseCar(pos, relaxed) {
    const list = trafficList();
    if (!list) return null;
    const fw = headingVec();
    const minD = relaxed ? 15 : CHASE_PICK_MIN;
    const maxD = relaxed ? 120 : CHASE_PICK_MAX;
    const minDot = relaxed ? -0.5 : CHASE_AHEAD_DOT;
    let best = null, bestD = Infinity;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      if (!carOk(v)) continue;
      const dx = v.x - pos.x, dz = v.z - pos.z;
      const d = Math.hypot(dx, dz);
      if (d < minD || d > maxD) continue;
      if (fw && d > 0.001) {
        const dot = (dx / d) * fw.x + (dz / d) * fw.z;
        if (dot < minDot) continue;
      }
      if (d < bestD) { best = v; bestD = d; }
    }
    return best;
  }
  function dropChaseCar() { chaseCar = null; chasePickCd = 0; chaseMisses = 0; rubberOn = false; rubberT = 0; rubberCap = 0; rubberCar = null; }
  /** كل فريم: بنمسك عربية المطاردة وبنغذّي هدفها، وبنغيّرها لو غابت أو بعدت */
  function chaseTick(pos, dt) {
    const m = mission;
    if (!m || state !== 'active') return;
    const st = m.steps[m.stepIndex];
    if (!st || st.kind !== 'chase') return;
    if (chasePickCd > 0) chasePickCd = Math.max(0, chasePickCd - num(dt));
    const gone = !chaseCar || chaseCar.on !== true || !isNum(chaseCar.x);
    if (gone) chaseCar = null;
    const far = !!chaseCar && flatDist(pos, chaseCar) > CHASE_DROP;
    if ((gone || far) && chasePickCd <= 0) {
      const next = pickChaseCar(pos, chaseMisses >= 2);
      if (next) { chaseCar = next; chasePickCd = 0; chaseMisses = 0; }
      else { chasePickCd = 1; chaseMisses++; }  // مفيش هدف مناسب: ثانية وبعدها نوسّع البحث
    }
    if (chaseCar && chaseCar.on === true && isNum(chaseCar.x) && isNum(chaseCar.z)) {
      const gap = flatDist(pos, chaseCar);
      if (gap > chaseStats.maxGap) chaseStats.maxGap = gap;
      if (gap < chaseStats.minGap) chaseStats.minGap = gap;
      if (gap > RUBBER_GAP) rubberT += num(dt); else rubberT = 0;
      if (!rubberOn && rubberT >= RUBBER_DELAY) { rubberOn = true; rubberCap = 0; chaseStats.activations++; }
      if (rubberOn && gap < RUBBER_BACK) { rubberOn = false; rubberCap = 0; }  // قرب كفاية → سرعتها الطبيعية
      if (rubberOn && gap >= RUBBER_NEAR) {
        // سقف السرعة = ٦٠٪ من سرعتها لحظة ما الرباط اشتغل (بحد أدنى ٢ م/ث: تخفيف مش توقف)
        if (!rubberCap || rubberCar !== chaseCar) {
          rubberCar = chaseCar;
          const now = num(chaseCar.v, 8);
          const base = Math.min(now > 0 ? now : 8, num(chaseCar.sp, now > 0 ? now : 8));
          rubberCap = Math.max(2, base * RUBBER_SLOW);
        }
        if (num(chaseCar.v, 0) > rubberCap) chaseCar.v = rubberCap;
        chaseStats.rubberSeconds += num(dt);
      }
      api.setChaseTarget({ x: chaseCar.x, z: chaseCar.z, name: CHASE_NAME });
    }
  }

  /* -------------------------------------- شاشة الإعادة / الانسحاب بعد الفشل
     شاشة مستقلة جوه الموديول: مفيش أي لمس لملفات الواجهة.
     اللاعب بيختار: إعادة المحاولة أو الانسحاب. لحد ما يختار، اللعبة بتتوقف
     ومفيش أي retry تلقائي بيشتغل من ورا الشاشة. */
  const FAIL_CSS =
    '.msf-wrap{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;' +
    'padding:0 16px;direction:rtl;background:rgba(4,14,19,.72);backdrop-filter:blur(3px);' +
    'font-family:"Noto Sans Arabic",system-ui,"Segoe UI",Tahoma,sans-serif;animation:msfIn .16s ease-out both}' +
    '@keyframes msfIn{from{opacity:0}to{opacity:1}}' +
    '.msf-card{width:min(430px,100%);background:linear-gradient(180deg,#102A33,#08151B);' +
    'border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:18px 18px 14px;color:#F4F7F8;' +
    'box-shadow:0 24px 60px rgba(0,0,0,.6);text-align:center}' +
    '.msf-badge{display:inline-block;font-size:12.5px;font-weight:800;color:#FFC800;' +
    'background:rgba(255,200,0,.12);border:1px solid rgba(255,200,0,.35);border-radius:999px;padding:4px 12px}' +
    '.msf-title{margin:10px 0 4px;font-size:19px}' +
    '.msf-line{margin:0 0 12px;font-size:14.5px;line-height:1.75;color:#9DB2BA}' +
    '.msf-btns{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}' +
    '.msf-b{min-height:44px;padding:10px 18px;border-radius:14px;border:0;cursor:pointer;' +
    'font:inherit;font-weight:800;font-size:15px}' +
    '.msf-b:active{transform:scale(.97)}' +
    '.msf-retry{background:#FFC800;color:#111}' +
    '.msf-out{background:#16323D;color:#F4F7F8;border:1px solid rgba(255,255,255,.14)}' +
    '.msf-hint{margin-top:10px;font-size:11.5px;color:#5E6F77;letter-spacing:.4px}';

  const escHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function failDoc() {
    return (typeof document !== 'undefined' && document && document.body) ? document : null;
  }

  /** سطر بيشرح سبب الفشل بالأرقام، عشان اللاعب يعرف غلطه إيه */
  function failLine(result, m) {
    if (!result) return '';
    if (result.reason === 'time') {
      return 'الوقت خلص وإنت لسه في الطريق. مشيت ' + result.distance + ' م في ' + result.elapsed + ' ث، ' +
        'وكان لازم توصل في ' + (m && m.timeLimit ? Math.round(m.timeLimit) + ' ث' : 'وقت أقل') + '.';
    }
    if (result.reason === 'damage') {
      return 'الحمولة اتخربت من الخبطات. المسموح ' + (m && m.damageLimit ? Math.round(m.damageLimit * 100) + '٪ ضرر' : 'ضرر أقل') +
        '، وإنت خدت ' + Math.round((result.damage || 0) * 100) + '٪.';
    }
    if (result.reason === 'lost') return 'بعدت عن العربية اللي وراها أكتر من المسموح، فسيبتها تغيب.';
    if (result.reason === 'abandoned') return 'إنت سيبت المهمة.';
    return '';
  }

  function closeFailScreen() {
    const had = !!failEl;
    if (failEl) {
      const doc = failEl.ownerDocument;
      if (failEl.parentNode) failEl.parentNode.removeChild(failEl);
      if (doc && failEl._keys) doc.removeEventListener('keydown', failEl._keys, true);
      failEl = null;
    }
    // بنفك التوقف بس لو إحنا اللي وقفنا اللعبة، ومش بنلمس توقف اللاعب
    if (had && wasPaused === false && CT.game && CT.game.paused) CT.game.paused = false;
    wasPaused = false;
    choice = null;
  }

  function openFailScreen(m, result) {
    const doc = failDoc();
    if (!doc || !cfg.failScreen) return false;
    closeFailScreen();
    if (!doc.getElementById('msf-style')) {
      const st = doc.createElement('style');
      st.id = 'msf-style';
      st.textContent = FAIL_CSS;
      doc.head.appendChild(st);
    }
    const G = CT.game;
    wasPaused = !!(G && G.paused);
    if (G) G.paused = true;
    const left = Math.max(0, cfg.maxRetries - m.retries);
    const el = doc.createElement('div');
    el.id = 'msFail';
    el.className = 'msf-wrap';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('dir', 'rtl');
    el.innerHTML =
      '<div class="msf-card">' +
        '<span class="msf-badge">' + escHtml(result.text || 'المهمة فشلت') + '</span>' +
        '<h3 class="msf-title">' + escHtml(m.title || 'مهمة') + '</h3>' +
        '<p class="msf-line">' + escHtml(failLine(result, m)) + '</p>' +
        '<div class="msf-btns">' +
          '<button class="msf-b msf-retry" type="button">' +
            (left > 0 ? 'إعادة المحاولة · باقي ' + left : 'من الأول') + '</button>' +
          '<button class="msf-b msf-out" type="button">انسحاب من المهمة</button>' +
        '</div>' +
        '<div class="msf-hint">R إعادة · Esc انسحاب</div>' +
      '</div>';
    const keys = (e) => {
      const k = e.key === 'r' || e.key === 'R' || e.code === 'KeyR' ? 'retry'
        : (e.key === 'Escape' || e.code === 'Escape' ? 'withdraw' : null);
      if (!k) return;
      e.preventDefault(); e.stopPropagation();
      api.choose(k);
    };
    el._keys = keys;
    doc.addEventListener('keydown', keys, true);
    el.querySelector('.msf-retry').addEventListener('click', (e) => { e.stopPropagation(); api.choose('retry'); });
    el.querySelector('.msf-out').addEventListener('click', (e) => { e.stopPropagation(); api.choose('withdraw'); });
    el.addEventListener('click', (e) => e.stopPropagation());
    doc.body.appendChild(el);
    failEl = el;
    return true;
  }

  function fail(reason) {
    const m = mission;
    if (!m) return null;
    m.state = 'failed';
    setState('failed');
    const result = {
      missionId: m.id, type: m.type, title: m.title, reason: reason,
      text: FAIL_TEXT[reason] || 'المهمة فشلت',
      elapsed: +m.elapsed.toFixed(1), distance: Math.round(m.distance),
      damage: +Math.max(0, vehicleDamage() - m.damageAtStart).toFixed(3),
      step: m.stepIndex + 1, steps: m.steps.length
    };
    // مفيش retry تلقائي غير لما الشاشة تكون مفتوحة واللاعب هو اللي يختار.
    // لو الشاشة متقفولة (cfg.failScreen=false) السلوك القديم بيفضل زي ما هو.
    m.awaitingChoice = openFailScreen(m, result);
    bus.emit('mission:fail', { mission: m, reason: reason, result: result });
    ui('fail', m, result);
    return result;
  }

  function completeStep() {
    const m = mission;
    const step = m.steps[m.stepIndex];
    if (!step || step.done) return;
    step.done = true;
    // الخبطة بتتحسب على الحمولة من لحظة استلامها، مش من لحظة قبول المهمة
    if (step.pickup && m.damageLimit !== null) { m.damageAtStart = vehicleDamage(); m.cargoPending = false; m.meta.pickedUp = true; }
    m.stepIndex++;
    if (m.stepIndex >= m.steps.length) { success(); return; }
    bus.emit('mission:step', { mission: m, step: m.steps[m.stepIndex], index: m.stepIndex, total: m.steps.length });
    emitProgress();
  }

  function stepTick(dt) {
    const m = mission;
    const step = m.steps[m.stepIndex];
    if (!step) { success(); return; }
    const pos = vehiclePos();
    if (step.kind === 'reach') {
      const d = W.distance(pos, step.target);
      step.dist = d;
      if (d <= step.radius) completeStep();
    } else if (step.kind === 'wait') {
      step.t += dt;
      if (step.t >= step.seconds) completeStep();
    } else if (step.kind === 'check') {
      if (typeof step.test === 'function' && step.test()) completeStep();
    } else if (step.kind === 'chase') {
      const t = api.getChaseTarget() || step.target;
      const d = W.distance(pos, t);
      step.dist = d;
      if (d <= step.keepWithin) {
        step.inside += dt;
        // رجعت للعربية؟ الدين القديم بيتشال بسرعة (×٢) مش بنص السرعة — عشان اللاعب
        // اللي لحق العربية ميفشلش بعدها بشوية بسبب ثواني قديمة
        step.outside = Math.max(0, step.outside - dt * 2);
        if (step.inside >= step.hold) completeStep();
      } else {
        step.inside = Math.max(0, step.inside - dt * 0.5);
        step.outside += dt;
        if (step.outside >= step.loseAfter) fail('lost');
      }
    }
  }

  /* -------------------------------------------------- API */
  const api = {
    version: MISSIONS_VERSION,
    bus: bus,
    config: cfg,

    /** توصيل/تغيير اللعبة بعد الإنشاء (مفيد لو اللعبة بتتبني بعد الموديول) */
    setHost(next = {}) {
      Object.assign(host, next);
      W = resolveWorld(host.world);
      return api;
    },
    get host() { return host; },
    get state() { return state; },
    get mission() { return mission; },
    isActive() { return state === 'active'; },
    isOffered() { return state === 'offered'; },

    /** يبني مهمة من مواصفة بدون ما يبدأها (للقصة والاختبارات) */
    create(spec) { return build(spec || {}); },

    /** يبدأ مهمة جاهزة على طول */
    start(spec) {
      const m = spec && spec.steps ? build(spec) : build(spec || {});
      startMission(m);
      return m;
    },

    /** عرض شغل جديد من الديسباتش */
    dispatch(o = {}) {
      if (state === 'active') return null;
      const delay = isNum(o.delay) ? o.delay : cfg.offerDelay;
      pending = Math.max(0, delay);
      setState('offered');
      if (pending > 0) { emitProgress(); return null; }
      return api.offer(o);
    },

    /** يبني عرض فوراً */
    offer(o = {}) {
      if (state === 'active') return null;
      let type = o.type;
      if (!type) {
        const w = o.weights || cfg.weights;
        const keys = Object.keys(w);
        const total = keys.reduce((s, k) => s + num(w[k]), 0);
        let r = Math.random() * total;
        type = keys[0];
        for (const k of keys) { r -= num(w[k]); if (r <= 0) { type = k; break; } }
      }
      const tpl = DISPATCH_TEMPLATES.find((t) => t.type === type) || DISPATCH_TEMPLATES[0];
      const m = build(Object.assign({}, tpl, o, { type: type, id: null }));
      m.payout = Object.assign({ cash: 70 + Math.round(Math.random() * 40), parts: 1, rep: 6 }, o.payout || {});
      mission = m;
      m.state = 'offered';
      setState('offered');
      bus.emit('mission:offer', { mission: m });
      ui('offer', m);
      return m;
    },

    accept() {
      if (state !== 'offered' || !mission) return false;
      startMission(mission);
      bus.emit('mission:accept', { mission: mission });
      return true;
    },

    decline() {
      if (state !== 'offered') return false;
      const m = mission;
      mission = null;
      setState('idle');
      cooldown = cfg.declineCooldown;
      bus.emit('mission:abandon', { mission: m });
      bus.emit('dispatch:waiting', { cooldown: cooldown });
      return true;
    },

    /** إعادة المحاولة بعد الفشل — نفس المهمة من الأول.
        وقت ما شاشة الفشل مفتوحة، الاختيار عند اللاعب: أي retry جاي من برّه بترجع false. */
    retry(force) {
      if (state !== 'failed' || !mission) return false;
      const m = mission;
      if (m.awaitingChoice && force !== true) return false;
      if (m.retries >= cfg.maxRetries && force !== true) return false;
      closeFailScreen();
      m.awaitingChoice = false;
      dropChaseCar();
      m.retries++;
      m.steps.forEach((s) => { s.done = false; s.t = 0; s.inside = 0; s.outside = 0; });
      m.stepIndex = 0;
      m.state = 'active';
      setState('active');
      m.elapsed = 0; m.distance = 0; m.damageAtStart = vehicleDamage();
      lastPos = vehiclePos();
      bus.emit('mission:retry', { mission: m, attempt: m.retries });
      bus.emit('mission:step', { mission: m, step: m.steps[0], index: 0, total: m.steps.length });
      emitProgress();
      return true;
    },

    /** اختيار اللاعب بعد الفشل: 'retry' أو 'withdraw' */
    choose(what) {
      if (state !== 'failed' || !mission) return false;
      choice = what === 'withdraw' ? 'withdraw' : 'retry';
      if (choice === 'retry') {
        if (mission.retries >= cfg.maxRetries) mission.retries = 0;   // خلصت المحاولات: نبدأ من الأول بدل ما اللاعب يتعلّق
        return api.retry(true);
      }
      const m = mission;
      closeFailScreen();
      m.awaitingChoice = false;
      dropChaseCar();
      mission = null;
      setState('idle');
      bus.emit('mission:abandon', { mission: m });
      bus.emit('mission:withdraw', { mission: m, fromFail: true });
      return true;
    },

    /** الشاشة مفتوحة؟ */
    failScreenOpen() { return !!failEl; },

    /** يسيب المهمة الحالية ويرجع idle */
    abandon() {
      if (!mission || state === 'idle') return false;
      const m = mission;
      closeFailScreen();
      m.awaitingChoice = false;
      dropChaseCar();
      mission = null;
      setState('idle');
      bus.emit('mission:abandon', { mission: m });
      bus.emit('mission:withdraw', { mission: m, fromFail: false });
      return true;
    },

    /** بعد ما المهمة تخلص أو تفشل — اقفل الشاشة وارجع فاضي */
    dismiss() {
      if (state !== 'complete' && state !== 'failed') return false;
      closeFailScreen();
      dropChaseCar();
      mission = null;
      setState('idle');
      return true;
    },

    /** الهدف المتحرك في مهمة المطاردة (اللعبة بتحدّثه كل فريم) */
    setChaseTarget(p) {
      if (!p) return;
      chase = { x: num(p.x), z: num(p.z), name: p.name || (chase && chase.name) || 'العربية' };
      if (mission) {
        const st = mission.steps.find((s) => s.kind === 'chase');
        if (st) { st.target.x = chase.x; st.target.z = chase.z; if (p.name) st.target.name = p.name; }
      }
    },
    /** أرقام جولة المطاردة: كام مرة اشتغل الرباط المطاطي وأبعد/أقرب مسافة */
    getChaseStats() {
      return {
        activations: chaseStats.activations,
        rubberSeconds: Math.round(chaseStats.rubberSeconds * 10) / 10,
        maxGap: Math.round(chaseStats.maxGap),
        minGap: chaseStats.minGap === Infinity ? null : Math.round(chaseStats.minGap),
        loseAfter: mission && mission.steps[0] ? mission.steps[0].loseAfter : null
      };
    },
    getChaseTarget() {
      if (!mission) return null;
      const st = mission.steps.find((s) => s.kind === 'chase');
      if (!st) return null;
      return chase ? { x: chase.x, z: chase.z, name: chase.name } : st.target;
    },

    /** الهدف الحالي كنقطة — بيسهّل على أي autopilot أو سهم في الـ HUD.
        لو الهدف الحالي مش نقطة (استلام/انتظار)، بنرجّع أقرب هدف نقطة جاي عشان
        الخط على الخريطة ما يختفيش. ولما المهمة مش شغالة، مفيش هدف. */
    objectivePoint() {
      if (!mission) return null;
      if (state !== 'active' && state !== 'offered') return null;
      const pointOf = (st) => {
        if (!st) return null;
        if (st.kind === 'chase') return api.getChaseTarget();
        if (st.target && isNum(st.target.x) && isNum(st.target.z)) {
          return { x: st.target.x, z: st.target.z, name: st.target.name || '' };
        }
        return null;
      };
      const here = pointOf(mission.steps[mission.stepIndex]);
      if (here) return here;
      for (let i = mission.stepIndex; i < mission.steps.length; i++) {
        const p = pointOf(mission.steps[i]);
        if (p) return p;
      }
      return null;
    },

    /** نص الـ HUD: عنوان + هدف + عدّاد */
    hud() {
      if (!mission) return { title: '', objective: '', distance: 0, timeLeft: null, step: 0, steps: 0, pct: 0 };
      const st = mission.steps[mission.stepIndex];
      const pos = vehiclePos();
      let objective = st ? st.label || '' : '';
      let distance = 0;
      if (st && (st.kind === 'reach' || st.kind === 'chase')) {
        const t = st.kind === 'chase' ? (api.getChaseTarget() || st.target) : st.target;
        distance = W ? W.distance(pos, t) : 0;
        if (st.kind === 'reach' && st.target.name) objective = 'روح لـ ' + st.target.name;
      if (st.kind === 'check') objective = st.label || 'كمّل الشغل';
        if (st.kind === 'chase') {
          objective = 'فضل ورا ' + (t.name || 'العربية') + ' · ' + meters(distance);
          if (st.loseAfter && st.outside >= st.loseAfter - CHASE_WARN) {
            const left = Math.max(1, Math.ceil(st.loseAfter - st.outside));
            objective += ' · بعدت! باقي ' + left + ' ث';
          }
        }
      }
      // حمولة قابلة للكسر: نسبة سلامتها باينة في نفس سطر الـ HUD بعد الاستلام
      if (mission.damageLimit !== null && !mission.cargoPending) {
        const used = Math.max(0, vehicleDamage() - mission.damageAtStart);
        const left = Math.max(0, Math.round((1 - used / Math.max(1e-6, mission.damageLimit)) * 100));
        objective += ' · الحمولة ' + left + '٪';
      }
      const timeLeft = mission.timeLimit ? Math.max(0, mission.timeLimit - mission.elapsed) : null;
      const total = mission.steps.length;
      const pct = total ? clamp((mission.stepIndex + (st && st.kind === 'wait' ? st.t / st.seconds : 0)) / total, 0, 1) : 0;
      return {
        title: mission.title, type: mission.type, objective: objective,
        distance: Math.round(distance), timeLeft: timeLeft === null ? null : +timeLeft.toFixed(1),
        step: mission.stepIndex + 1, steps: total, pct: pct,
        damageLeft: mission.damageLimit ? +Math.max(0, mission.damageLimit - (vehicleDamage() - mission.damageAtStart)).toFixed(3) : null
      };
    },

    /** كل فريم — بترجع الحالة الحالية */
    update(dt) {
      const d = clamp(num(dt), 0, 1);
      clock += d;
      if (cooldown > 0) cooldown = Math.max(0, cooldown - d);
      if (state === 'offered' && pending > 0) {
        pending = Math.max(0, pending - d);
        if (pending === 0) api.offer();
        return state;
      }
      if (state !== 'active' || !mission) return state;
      const m = mission;
      m.elapsed += d;
      const pos = vehiclePos();
      if (lastPos) m.distance += flatDist(pos, lastPos);
      lastPos = pos;
      if (m.timeLimit !== null && m.elapsed > m.timeLimit) { fail('time'); return state; }
      if (m.damageLimit !== null && !m.cargoPending && vehicleDamage() - m.damageAtStart > m.damageLimit) { fail('damage'); return state; }
      chaseTick(pos, d);   // عربية المطاردة بتتحرك هنا، مش في الهوست
      stepTick(d);
      if (state === 'active') emitProgress();
      return state;
    },

    /** ملخص للتخزين */
    serialize() {
      if (!mission) return null;
      return {
        id: mission.id, type: mission.type, title: mission.title, state: state,
        stepIndex: mission.stepIndex, elapsed: +mission.elapsed.toFixed(1), retries: mission.retries,
        timeLimit: mission.timeLimit, damageLimit: mission.damageLimit, payout: mission.payout, meta: mission.meta,
        cargoPending: !!mission.cargoPending,
        steps: mission.steps.map((s) => ({ kind: s.kind, label: s.label, target: s.target, radius: s.radius, seconds: s.seconds, pickup: !!s.pickup }))
      };
    },
    restore(s) {
      if (!s || !s.steps || !s.steps.length) return false;
      const m = build({ type: s.type, title: s.title, steps: s.steps, id: s.id,
        timeLimit: s.timeLimit, damageLimit: s.damageLimit, payout: s.payout, meta: s.meta });
      m.retries = num(s.retries);
      m.cargoPending = s.cargoPending === undefined ? (m.steps.some((x) => x.pickup) && num(s.stepIndex) === 0) : !!s.cargoPending;
      mission = m;
      setState('active');
      m.stepIndex = clamp(num(s.stepIndex), 0, m.steps.length - 1);
      m.elapsed = num(s.elapsed);
      m.damageAtStart = vehicleDamage();
      lastPos = vehiclePos();
      bus.emit('mission:start', { mission: m });
      emitProgress();
      return true;
    },

    get cooldown() { return cooldown; },
    get clock() { return clock; },
    destroy() { listeners.forEach((f) => f()); listeners.length = 0; bus.clear(); }
  };

  if (opts.autoStart) api.dispatch();
  return api;
}


CT.Missions = { createBus: createBus, createMissionSystem: createMissionSystem, MISSION_TYPES: MISSION_TYPES, DISPATCH_TEMPLATES: DISPATCH_TEMPLATES, MISSIONS_VERSION: MISSIONS_VERSION };
})(window.CT);
