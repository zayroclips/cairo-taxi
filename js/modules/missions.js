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
    chaseLoseAfter: 5,      // ثواني برّه المدى = فشل
    maxRetries: 2,
    weights: { pickup: 3, timed: 2, chase: 1, delivery: 2, multi: 1 },
    cleanBonus: 0.15        // زيادة لو مفيش أي خدش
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
      const d = w.distance(pos, to);
      m.steps = [reachStep(to, 'الحق ' + (to.name || 'المشوار'))];
      if (!isNum(spec.timeLimit)) m.timeLimit = Math.round((d * 1.35) / 11 + 30);   // سواقة حقيقية ~١١ م/ث + ٣٠ ثانية سماحية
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
      if (!isNum(spec.damageLimit)) m.damageLimit = 0.06;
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
      if (!isNum(spec.timeLimit)) {
        let legs = 0;
        let prev = pos;
        m.steps.forEach((st) => { legs += flatDist(prev, st.target); prev = st.target; });
        m.timeLimit = Math.round((legs * 1.35) / 11 + 30);
      }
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
    mission = m;
    setState('active');
    m.state = 'active';
    m.elapsed = 0;
    m.distance = 0;
    m.damageAtStart = vehicleDamage();
    lastPos = vehiclePos();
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
    setState('complete');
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

  function fail(reason) {
    const m = mission;
    if (!m) return null;
    m.state = 'failed';
    setState('failed');
    const result = {
      missionId: m.id, type: m.type, title: m.title, reason: reason,
      text: FAIL_TEXT[reason] || 'المهمة فشلت',
      elapsed: +m.elapsed.toFixed(1), distance: Math.round(m.distance),
      step: m.stepIndex + 1, steps: m.steps.length
    };
    bus.emit('mission:fail', { mission: m, reason: reason, result: result });
    ui('fail', m, result);
    return result;
  }

  function completeStep() {
    const m = mission;
    const step = m.steps[m.stepIndex];
    if (!step || step.done) return;
    step.done = true;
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
        step.outside = Math.max(0, step.outside - dt * 0.5);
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

    /** إعادة المحاولة بعد الفشل — نفس المهمة من الأول */
    retry() {
      if (state !== 'failed' || !mission) return false;
      const m = mission;
      if (m.retries >= cfg.maxRetries) return false;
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

    /** يسيب المهمة الحالية ويرجع idle */
    abandon() {
      if (!mission || state === 'idle') return false;
      const m = mission;
      mission = null;
      setState('idle');
      bus.emit('mission:abandon', { mission: m });
      return true;
    },

    /** بعد ما المهمة تخلص أو تفشل — اقفل الشاشة وارجع فاضي */
    dismiss() {
      if (state !== 'complete' && state !== 'failed') return false;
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
    getChaseTarget() {
      if (!mission) return null;
      const st = mission.steps.find((s) => s.kind === 'chase');
      if (!st) return null;
      return chase ? { x: chase.x, z: chase.z, name: chase.name } : st.target;
    },

    /** الهدف الحالي كنقطة — بيسهّل على أي autopilot أو سهم في الـ HUD */
    objectivePoint() {
      if (!mission) return null;
      const st = mission.steps[mission.stepIndex];
      if (!st) return null;
      if (st.kind === 'chase') return api.getChaseTarget();
      if (st.kind === 'reach') return { x: st.target.x, z: st.target.z, name: st.target.name };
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
        if (st.kind === 'chase') objective = 'فضل ورا ' + (t.name || 'العربية') + ' · ' + meters(distance);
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
      if (m.damageLimit !== null && vehicleDamage() - m.damageAtStart > m.damageLimit) { fail('damage'); return state; }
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
        steps: mission.steps.map((s) => ({ kind: s.kind, label: s.label, target: s.target, radius: s.radius, seconds: s.seconds }))
      };
    },
    restore(s) {
      if (!s || !s.steps || !s.steps.length) return false;
      const m = build({ type: s.type, title: s.title, steps: s.steps, id: s.id });
      m.retries = num(s.retries);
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
