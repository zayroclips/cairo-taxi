/* challenges-7888c9a6.js — كلاسيكي: نفس الكود بدون ES modules، بيتعرّف على CT.Challenges */
(function (CT) {
'use strict';
/* ============================================================================
   challenges.js — تاكسي القاهرة · التحديات | Replayable challenges
   ----------------------------------------------------------------------------
   تحديات منفصلة عن القصة، بتتعاد زي ما تحب: تجربة وقت، مشوار بدون خدش، ودريفت.
   كل تحدي بيسجّل أحسن نتيجة محلياً (LocalStorage بمفتاحه الخاص، سكيما مرقّمة).

   الاستخدام | Use
     import { createChallenges } from './challenges.js';
     const challenges = createChallenges({ vehicle, world, ui, bus });
     challenges.start('trial-corniche');
     challenges.update(dt);            // كل فريم
     challenges.abort();
     challenges.list();                // التحديات + أحسن نتيجة لكل واحد
     challenges.best('drift-night');   // {score, time, at} أو null

   الواجهة المطلوبة | Host interface
     vehicle = {
       position() -> {x, z},      // مطلوب
       speed()    -> number,      // مطلوب (متر/ثانية)
       damage()   -> number,      // مطلوب للتحديات اللي بتمنع الخدش
       heading?() -> number,      // راديان — لو موجود بنحسب الدريفت منه
       drift?()   -> number       // ٠..١ اختياري: لو اللعبة عندها مقياس دريفت جاهز
     }
     world = { spotNear(pos,{min,max,filter}) | randomSpotNear(x,z,min,max,filter),
               landmark(name?), distance(a,b)?, snap?(x,z) }

   الأحداث | Events
     challenge:start    {challenge, state}
     challenge:progress {challenge, hud}
     challenge:checkpoint {challenge, index, total}
     challenge:success  {challenge, result, record, isRecord}
     challenge:fail     {challenge, result}
     challenge:record   {challenge, record, previous}
   ========================================================================== */

const CHALLENGES_VERSION = '1.0.0';
const CHALLENGES_KEY = 'cairo-taxi.v1.challenges';

const CHALLENGE_TYPES = Object.freeze({ TRIAL: 'trial', NODAMAGE: 'nodamage', DRIFT: 'drift' });

/** كتالوج التحديات — الأسماء والوصف عربي مصري */
const CHALLENGES = [
  { id: 'trial-corniche', type: CHALLENGE_TYPES.TRIAL, name: 'تحدي الكورنيش', icon: '⏱',
    desc: '٣ بوابات على الكورنيش ورا بعض. كل ثانية بتفرق.', checkpoints: 3, target: 95, payout: { cash: 60, parts: 1 } },
  { id: 'trial-downtown', type: CHALLENGE_TYPES.TRIAL, name: 'وسط البلد في نص الليل', icon: '⏱',
    desc: '٤ بوابات في شوارع وسط البلد. الإشارات مش في صفك.', checkpoints: 4, target: 130, payout: { cash: 90, parts: 1 } },
  { id: 'nodamage-zamalek', type: CHALLENGE_TYPES.NODAMAGE, name: 'بدون خدش', icon: '🛡',
    desc: 'وصّل الزبون من غير ولا خبطة واحدة. أي خدش بيلغي المحاولة.', damageTolerance: 0.02, payout: { cash: 80, parts: 2 } },
  { id: 'nodamage-nile', type: CHALLENGE_TYPES.NODAMAGE, name: 'كوبري بلا خدش', icon: '🛡',
    desc: 'مشوار طويل على الكوبري. المطبات بتعدّ عليك.', damageTolerance: 0.01, payout: { cash: 120, parts: 2 } },
  { id: 'drift-night', type: CHALLENGE_TYPES.DRIFT, name: 'دريفت الليل', icon: '↯',
    desc: 'دقيقة كاملة اجمع فيها أعلى سكور دريفت. الفرامل اليد شغالة.', duration: 60, payout: { cash: 70, parts: 1 } },
  { id: 'drift-market', type: CHALLENGE_TYPES.DRIFT, name: 'دريفت السوق', icon: '↯',
    desc: '٤٥ ثانية بين الزحمة. كل لفة نضيفة بتزود السكور.', duration: 45, payout: { cash: 80, parts: 2 } }
];

const mem = {};
const read = (k) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return mem[k] || null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { mem[k] = v; } };
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const flat = (a, b) => Math.hypot(num(a && a.x) - num(b && b.x), num(a && a.z) - num(b && b.z));
const defaultRecords = () => ({ v: 1, best: {}, plays: {}, totalScore: 0, updatedAt: null });

function migrate(raw) {
  if (!raw || typeof raw !== 'object') return defaultRecords();
  if (raw.v === 1) return Object.assign(defaultRecords(), raw);
  // نسخة أقدم/مجهولة: ناخد اللي ينفع منها
  const out = defaultRecords();
  if (raw.best && typeof raw.best === 'object') out.best = raw.best;
  if (raw.plays) out.plays = raw.plays;
  return out;
}

function resolveWorld(world) {
  if (!world) return null;
  return {
    spot(near, o = {}) {
      if (typeof world.spotNear === 'function') { const r = world.spotNear(near, o); if (r) return r; }
      if (typeof world.randomSpotNear === 'function') {
        const r = world.randomSpotNear(num(near && near.x), num(near && near.z), num(o.min, 60), num(o.max, 400), o.filter);
        if (r) return r;
      }
      return null;
    },
    landmark(name) {
      if (typeof world.landmark === 'function') return world.landmark(name) || null;
      const list = world.landmarks || [];
      if (!list.length) return null;
      if (name) { const h = list.find((l) => (l.n || l.name) === name); return h ? { x: h.x, z: h.z, name: h.n || h.name } : null; }
      const l = list[Math.floor(Math.random() * list.length)];
      return { x: l.x, z: l.z, name: l.n || l.name || 'مكان' };
    },
    distance: (a, b) => (typeof world.distance === 'function' ? world.distance(a, b) : flat(a, b))
  };
}

function createChallenges(opts = {}) {
  const key = opts.storageKey || CHALLENGES_KEY;
  const bus = opts.bus || null;
  const cfg = Object.assign({ cpRadius: 14, cpDwell: 0, driftMinSpeed: 6, driftAngleRate: 0.55 }, opts.config || {});
  const host = { vehicle: opts.vehicle || null, world: opts.world || null, ui: opts.ui || null };
  let W = resolveWorld(host.world);
  const store = migrate(read(key));
  let state = null;         // {id, t, cpIndex, score, damage0, ...}
  let lastHeading = null;

  const emit = (type, payload) => { if (bus && typeof bus.emit === 'function') bus.emit(type, payload); };
  const ui = (fn, ...a) => {
    const f = host.ui && host.ui[fn];
    if (typeof f === 'function') { try { f.apply(host.ui, a); } catch (e) { console.error('[challenges] ui.' + fn + ' threw:', e); } }
  };
  const pos = () => {
    const v = host.vehicle;
    const p = v && (typeof v.position === 'function' ? v.position() : v.position);
    return { x: num(p && p.x), z: num(p && p.z) };
  };
  const speed = () => (host.vehicle && typeof host.vehicle.speed === 'function' ? Math.abs(num(host.vehicle.speed())) : 0);
  const damage = () => (host.vehicle && typeof host.vehicle.damage === 'function' ? clamp(num(host.vehicle.damage()), 0, 1) : 0);
  const heading = () => (host.vehicle && typeof host.vehicle.heading === 'function' ? num(host.vehicle.heading()) : null);
  const driftSignal = () => (host.vehicle && typeof host.vehicle.drift === 'function' ? clamp(num(host.vehicle.drift()), 0, 1) : null);
  const persist = () => { store.updatedAt = new Date().toISOString(); write(key, store); };

  const find = (id) => CHALLENGES.find((c) => c.id === id) || null;

  function buildRoute(c, from) {
    const w = W;
    if (!w) throw new Error('challenges: لازم world فيه spotNear/landmark.');
    const cps = [];
    let prev = from;
    const n = c.type === CHALLENGE_TYPES.TRIAL ? num(c.checkpoints, 3) : 1;
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let p = null;
      let guard = 0;
      while (guard++ < 25) {
        p = i === 0 ? w.spot(prev, { min: 70, max: 180 }) : w.landmark();
        if (p && (!p.name || !used.has(p.name))) break;
      }
      if (!p) p = w.spot(prev, { min: 50, max: 200 }) || { x: prev.x + 120, z: prev.z + 120, name: 'نقطة' };
      if (p.name) used.add(p.name);
      cps.push({ x: num(p.x), z: num(p.z), name: p.name || 'بوابة ' + (i + 1) });
      prev = p;
    }
    return cps;
  }

  function best(id) { return store.best[id] || null; }

  /** الأحسن: الوقت أقل خير في التجارب، والسكور أعلى خير في الدريفت */
  function isBetter(c, next, prevBest) {
    if (!prevBest) return true;
    if (c.type === CHALLENGE_TYPES.DRIFT) return next.score > num(prevBest.score);
    return next.time < num(prevBest.time);
  }

  function finish(ok, reason) {
    const c = find(state.id);
    const elapsed = +state.t.toFixed(2);
    const dmg = +(damage() - state.damage0).toFixed(3);
    const result = {
      id: c.id, name: c.name, type: c.type, ok: ok, reason: reason || null,
      time: elapsed, score: Math.round(state.score), damage: Math.max(0, dmg),
      checkpoints: state.cps.length, passed: state.cpIndex
    };
    const prev = best(c.id);
    let isRecord = false;
    if (ok && isBetter(c, result, prev)) {
      isRecord = true;
      store.best[c.id] = { score: result.score, time: result.time, at: new Date().toISOString(), type: c.type };
      store.totalScore += result.score;
      persist();
      emit('challenge:record', { challenge: c, record: store.best[c.id], previous: prev });
    }
    store.plays[c.id] = num(store.plays[c.id]) + 1;
    persist();
    const done = { challenge: c, result: result, record: store.best[c.id] || null, isRecord: isRecord, previous: prev };
    state = null;
    emit(ok ? 'challenge:success' : 'challenge:fail', done);
    ui(ok ? 'success' : 'fail', done);
    return done;
  }

  const api = {
    version: CHALLENGES_VERSION,
    challenges: CHALLENGES,
    bus,
    setHost(next = {}) { Object.assign(host, next); W = resolveWorld(host.world); return api; },
    get state() { return state; },
    get active() { return state ? find(state.id) : null; },
    best,
    records() { return JSON.parse(JSON.stringify(store)); },
    list() {
      return CHALLENGES.map((c) => ({
        id: c.id, name: c.name, type: c.type, desc: c.desc, icon: c.icon, target: c.target || null,
        duration: c.duration || null, plays: num(store.plays[c.id]),
        best: store.best[c.id] || null, payout: c.payout || null
      }));
    },

    start(id) {
      const c = find(id);
      if (!c) { console.error('[challenges] تحدي مش موجود: ' + id); return null; }
      if (!W) { console.error('[challenges] مفيش world.'); return null; }
      const p = pos();
      state = {
        id: c.id, t: 0, score: 0, combo: 0, cpIndex: 0,
        damage0: damage(), cps: buildRoute(c, p), startPos: p,
        driftT: 0, bestChain: 0, finishedAt: null
      };
      lastHeading = heading();
      emit('challenge:start', { challenge: c, state: api.hud() });
      ui('start', c, api.hud());
      return api.hud();
    },

    abort() {
      if (!state) return false;
      const c = find(state.id);
      state = null;
      emit('challenge:fail', { challenge: c, result: { id: c.id, ok: false, reason: 'aborted' } });
      return true;
    },

    update(dt) {
      if (!state) return null;
      const d = clamp(num(dt), 0, 1);
      const c = find(state.id);
      state.t += d;
      const p = pos();
      const sp = speed();

      if (c.type === CHALLENGE_TYPES.DRIFT) {
        // سكور الدريفت: سرعة × معدل تغيير الاتجاه، أو مقياس الدريفت الجاهز من اللعبة
        const sig = driftSignal();
        let rate = 0;
        const h = heading();
        if (h !== null && lastHeading !== null && d > 0) {
          let dh = h - lastHeading;
          while (dh > Math.PI) dh -= Math.PI * 2;
          while (dh < -Math.PI) dh += Math.PI * 2;
          rate = Math.abs(dh) / d;
        }
        lastHeading = h;
        const drifting = sig !== null ? sig > 0.25 : (rate > cfg.driftAngleRate && sp > cfg.driftMinSpeed);
        if (drifting && sp > cfg.driftMinSpeed) {
          const angle = sig !== null ? sig : clamp(rate / 2, 0, 1);
          state.driftT += d;
          state.combo = clamp(1 + state.driftT / 4, 1, 4);
          state.score += sp * (0.4 + angle) * 0.8 * state.combo * d;   // ~٢٠٠٠–٣٠٠٠ نقطة لدقيقة دريفت نضيف
          state.bestChain = Math.max(state.bestChain, state.driftT);
        } else {
          state.driftT = Math.max(0, state.driftT - d * 2);
          state.combo = 1;
        }
        if (state.t >= num(c.duration, 60)) return finish(true, 'time');
      } else if (c.type === CHALLENGE_TYPES.NODAMAGE) {
        if (damage() - state.damage0 > num(c.damageTolerance, 0.02)) return finish(false, 'damage');
        const cp = state.cps[state.cpIndex];
        if (cp && W.distance(p, cp) <= cfg.cpRadius) {
          state.cpIndex++;
          emit('challenge:checkpoint', { challenge: c, index: state.cpIndex, total: state.cps.length });
          if (state.cpIndex >= state.cps.length) return finish(true, 'done');
        }
      } else {
        const cp = state.cps[state.cpIndex];
        if (cp && W.distance(p, cp) <= cfg.cpRadius) {
          state.cpIndex++;
          state.score += Math.max(0, 100 - Math.round(state.t));
          emit('challenge:checkpoint', { challenge: c, index: state.cpIndex, total: state.cps.length });
          if (state.cpIndex >= state.cps.length) return finish(true, 'done');
        }
      }
      const hud = api.hud();
      emit('challenge:progress', { challenge: c, hud });
      ui('progress', hud);
      return hud;
    },

    /** الهدف الحالي — للحتة بتاعة السهم في الـ HUD أو للأوتوبايلوت */
    objectivePoint() {
      if (!state) return null;
      const cp = state.cps[state.cpIndex];
      return cp ? { x: cp.x, z: cp.z, name: cp.name } : null;
    },

    hud() {
      if (!state) return null;
      const c = find(state.id);
      const cp = state.cps[state.cpIndex];
      const p = pos();
      const timeLeft = c.type === CHALLENGE_TYPES.DRIFT ? Math.max(0, num(c.duration, 60) - state.t) : null;
      return {
        id: c.id, name: c.name, type: c.type,
        time: +state.t.toFixed(1), timeLeft: timeLeft === null ? null : +timeLeft.toFixed(1),
        score: Math.round(state.score), combo: +state.combo.toFixed(1),
        checkpoint: Math.min(state.cpIndex + 1, state.cps.length), checkpoints: state.cps.length,
        objective: cp ? cp.name : 'خلصت', distance: cp ? Math.round(W.distance(p, cp)) : 0,
        best: best(c.id)
      };
    },

    /** ميدالية على حسب الهدف (لللتجارب بس) */
    medal(id, time) {
      const c = find(id);
      if (!c || !c.target || !time) return null;
      if (time <= c.target) return 'gold';
      if (time <= c.target * 1.2) return 'silver';
      if (time <= c.target * 1.5) return 'bronze';
      return null;
    },

    reset() {
      Object.assign(store, defaultRecords());
      persist();
    }
  };

  return api;
}


CT.Challenges = { createChallenges: createChallenges, CHALLENGES: CHALLENGES, CHALLENGE_TYPES: CHALLENGE_TYPES, CHALLENGES_VERSION: CHALLENGES_VERSION, CHALLENGES_KEY: CHALLENGES_KEY };
})(window.CT);
