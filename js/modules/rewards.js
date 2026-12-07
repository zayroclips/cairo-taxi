/* rewards-5a81c6b9.js — كلاسيكي: نفس الكود بدون ES modules، بيتعرّف على CT.Rewards */
(function (CT) {
'use strict';
/* ============================================================================
   rewards.js — تاكسي القاهرة · الفلوس والفتح | Money & unlock model
   ----------------------------------------------------------------------------
   فلوس المهمات + عملة الجراج (قطع غيار) + سمعة بتفتح طبقات (tiers) للعربيات
   والتعديلات. كل حاجة بتتحفظ في LocalStorage بمفتاحها الخاص وسكيما مرقّمة.

   الاستخدام | Use
     import { createRewards } from './rewards.js';
     const rewards = createRewards({ wallet: { add(n){}, get(){} } });  // wallet اختياري
     rewards.pay({ cash: 120, parts: 2, rep: 10, reason: 'mission:pickup' });
     rewards.unlockCar('verna');          // {ok, reason}
     rewards.buyUpgrade('engine');        // {ok, reason, level}
     rewards.cars();                      // كل العربيات + حالتها
     rewards.hud();                       // {cash, parts, rep, tier, nextAt}

   التخزين: cairo-taxi.v1.rewards  (سكيما {v:1, ...} مع دالة ترقية)
   ملاحظة مهمة: لو اللعبة عندها محفظة جاهزة (CT.save.profile.money) مرّرها في
   wallet عشان الفلوس تروح هناك بدل ما تبقى في مكانين.

   الأحداث | Events
     rewards:pay    {cash, parts, rep, reason, state}
     rewards:spend  {cash, parts, reason, state}
     rewards:unlock {carId, cost, state}
     rewards:upgrade {slot, level, cost, state}
     rewards:tier   {from, to, state}
   ========================================================================== */

const REWARDS_VERSION = '1.0.0';
const REWARDS_KEY = 'cairo-taxi.v1.rewards';

/** كتالوج العربيات — نفس ترتيب js/data.js بالظبط (المعرّف = id) */
const CAR_CATALOG = [
  { id: 'lada', name: 'لادا ٢١٠٧', tier: 0, price: 0 },
  { id: 'fiat128', name: 'فيات ١٢٨', tier: 1, price: 150 },
  { id: 'verna', name: 'هيونداي فيرنا', tier: 1, price: 250 },
  { id: 'camry', name: 'تويوتا كامري', tier: 2, price: 500 },
  { id: 'cerato', name: 'كيا سيراتو', tier: 2, price: 600 },
  { id: 'wrangler', name: 'جيب رانجلر', tier: 3, price: 750 },
  { id: 'mercedes', name: 'مرسيدس W124', tier: 3, price: 900 },
  { id: 'bmw', name: 'BMW M5', tier: 4, price: 1250 }
];

/** التعديلات: كل خانة ٣ مستويات، كل مستوى له سعر وطبقة */
const UPGRADE_CATALOG = [
  { id: 'engine', name: 'الموتور', levels: [{ cash: 120, parts: 1, tier: 0 }, { cash: 260, parts: 2, tier: 1 }, { cash: 480, parts: 3, tier: 2 }] },
  { id: 'gearbox', name: 'الفتيس', levels: [{ cash: 100, parts: 1, tier: 0 }, { cash: 240, parts: 2, tier: 1 }, { cash: 440, parts: 3, tier: 2 }] },
  { id: 'grip', name: 'الكاوتش والفرامل', levels: [{ cash: 140, parts: 1, tier: 0 }, { cash: 300, parts: 2, tier: 1 }, { cash: 520, parts: 3, tier: 3 }] }
];

/** طبقات السمعة — كل طبقة بتفتح عربيات وتعديلات */
const TIERS = [
  { tier: 0, at: 0, name: 'سواق جديد' },
  { tier: 1, at: 120, name: 'سواق معروف' },
  { tier: 2, at: 400, name: 'كابتن الكورنيش' },
  { tier: 3, at: 900, name: 'أسطورة الشارع' },
  { tier: 4, at: 1800, name: 'ملك الكورنيش' }
];

const mem = {};
const read = (k) => { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch (e) { return mem[k] || null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { mem[k] = v; } };
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);

const defaultState = () => ({
  v: 1, cash: 0, parts: 0, rep: 0,
  cars: { lada: 1 },                 // اللادا مفتوحة من الأول
  upg: { engine: 0, gearbox: 0, grip: 0 },
  earned: { cash: 0, parts: 0, rep: 0 },
  log: [],
  updatedAt: null
});

/** ترقية سكيما قديمة — بتحافظ على اللي موجود */
function migrate(raw) {
  const out = defaultState();
  if (!raw || typeof raw !== 'object') return out;
  if (num(raw.v) === 1) {
    return Object.assign(out, raw, {
      cars: Object.assign({ lada: 1 }, raw.cars || {}),
      upg: Object.assign({ engine: 0, gearbox: 0, grip: 0 }, raw.upg || {}),
      earned: Object.assign({ cash: 0, parts: 0, rep: 0 }, raw.earned || {})
    });
  }
  // مجهول: خد الأرقام اللي تنفع
  out.cash = num(raw.cash); out.parts = num(raw.parts); out.rep = num(raw.rep);
  out.cars = Object.assign({ lada: 1 }, raw.cars || {});
  return out;
}

function createRewards(opts = {}) {
  const key = opts.storageKey || REWARDS_KEY;
  const bus = opts.bus || null;
  const wallet = opts.wallet || null;       // { add(n), get() }
  const state = migrate(opts.state || read(key));
  const listeners = [];
  const emit = (type, payload) => { if (bus && typeof bus.emit === 'function') bus.emit(type, payload); };
  const persist = () => { state.updatedAt = new Date().toISOString(); write(key, state); };

  const tierOf = (rep) => {
    let t = TIERS[0];
    for (const x of TIERS) if (rep >= x.at) t = x;
    return t;
  };
  const tier = () => tierOf(state.rep).tier;
  const nextTier = () => TIERS.find((t) => t.at > state.rep) || null;

  function pushLog(entry) {
    state.log.unshift(Object.assign({ at: Date.now() }, entry));
    if (state.log.length > 40) state.log.length = 40;
  }

  function checkTier(before) {
    const after = tier();
    if (after !== before) {
      emit('rewards:tier', { from: before, to: after, state: api.snapshot() });
      const t = tierOf(state.rep);
      if (opts.ui && typeof opts.ui.toast === 'function') {
        try { opts.ui.toast('طبقة جديدة: ' + t.name, 3500); } catch (e) { console.error('[rewards] ui.toast threw:', e); }
      }
    }
  }

  const api = {
    version: REWARDS_VERSION,
    catalog: { cars: CAR_CATALOG, upgrades: UPGRADE_CATALOG, tiers: TIERS },
    bus,

    snapshot() {
      return {
        cash: state.cash, parts: state.parts, rep: state.rep, tier: tier(),
        tierName: tierOf(state.rep).name, next: nextTier(),
        cars: Object.assign({}, state.cars), upg: Object.assign({}, state.upg)
      };
    },

    /** الفلوس اللي بتتصرف في الجراج. لو فيه wallet خارجي بنكتب فيه كمان. */
    pay(p) {
      p = p || {};
      const cash = Math.max(0, Math.round(num(p.cash)));
      const parts = Math.max(0, Math.round(num(p.parts)));
      const rep = Math.max(0, Math.round(num(p.rep)));
      const before = tier();
      state.cash += cash;
      state.parts += parts;
      state.rep += rep;
      state.earned.cash += cash;
      state.earned.parts += parts;
      state.earned.rep += rep;
      if (cash && wallet && typeof wallet.add === 'function') {
        try { wallet.add(cash); } catch (e) { console.error('[rewards] wallet.add threw:', e); }
      }
      pushLog({ type: 'pay', cash: cash, parts: parts, rep: rep, reason: p.reason || '' });
      persist();
      emit('rewards:pay', { cash: cash, parts: parts, rep: rep, reason: p.reason || '', state: api.snapshot() });
      checkTier(before);
      return api.snapshot();
    },

    canAfford(cash, parts) {
      return state.cash >= num(cash) && state.parts >= num(parts);
    },

    /** خصم مباشر — بيرجع true لو اتم */
    spend(cash, parts, reason) {
      const c = Math.max(0, Math.round(num(cash)));
      const p = Math.max(0, Math.round(num(parts)));
      if (state.cash < c || state.parts < p) return false;
      state.cash -= c;
      state.parts -= p;
      pushLog({ type: 'spend', cash: c, parts: p, reason: reason || '' });
      persist();
      emit('rewards:spend', { cash: c, parts: p, reason: reason || '', state: api.snapshot() });
      return true;
    },

    isUnlocked(carId) { return !!state.cars[carId]; },
    canUseCar(carId) { return !!state.cars[carId]; },

    /** عربية بطبقة أعلى من طبقتك = مقفولة، والفلوس لوحدها مش كفاية */
    unlockCar(carId) {
      const car = CAR_CATALOG.find((c) => c.id === carId);
      if (!car) return { ok: false, reason: 'unknown-car', carId: carId };
      if (state.cars[carId]) return { ok: false, reason: 'owned', carId: carId };
      if (tier() < car.tier) return { ok: false, reason: 'locked-tier', need: car.tier, tier: tier(), carId: carId };
      if (state.cash < car.price) return { ok: false, reason: 'no-cash', need: car.price - state.cash, carId: carId };
      state.cash -= car.price;
      state.cars[carId] = 1;
      pushLog({ type: 'car', id: carId, cost: car.price });
      persist();
      emit('rewards:unlock', { carId: carId, cost: car.price, state: api.snapshot() });
      return { ok: true, carId: carId, cost: car.price, state: api.snapshot() };
    },

    /** شراء مستوى تعديل — بالفلوس وقطع الغيار، وبيحتاج طبقة */
    buyUpgrade(slot) {
      const up = UPGRADE_CATALOG.find((u) => u.id === slot);
      if (!up) return { ok: false, reason: 'unknown-slot' };
      const level = num(state.upg[slot]);
      if (level >= up.levels.length) return { ok: false, reason: 'maxed', level: level };
      const cost = up.levels[level];
      if (tier() < cost.tier) return { ok: false, reason: 'locked-tier', need: cost.tier, tier: tier() };
      if (!api.canAfford(cost.cash, cost.parts)) return { ok: false, reason: 'no-money', need: { cash: cost.cash, parts: cost.parts } };
      state.cash -= cost.cash;
      state.parts -= cost.parts;
      state.upg[slot] = level + 1;
      pushLog({ type: 'upg', slot: slot, level: level + 1, cost: cost });
      persist();
      emit('rewards:upgrade', { slot: slot, level: level + 1, cost: cost, state: api.snapshot() });
      return { ok: true, slot: slot, level: level + 1, cost: cost, state: api.snapshot() };
    },

    /** قايمة العربيات جاهزة للعرض في الجراج */
    cars() {
      return CAR_CATALOG.map((c) => ({
        id: c.id, name: c.name, tier: c.tier, price: c.price,
        owned: !!state.cars[c.id], usable: !!state.cars[c.id],
        affordable: state.cash >= c.price && tier() >= c.tier,
        lockedByTier: tier() < c.tier
      }));
    },

    upgrades() {
      return UPGRADE_CATALOG.map((u) => {
        const level = num(state.upg[u.id]);
        const next = u.levels[level] || null;
        return {
          id: u.id, name: u.name, level: level, max: u.levels.length, next: next,
          affordable: next ? (state.cash >= next.cash && state.parts >= next.parts && tier() >= next.tier) : false
        };
      });
    },

    tier,
    tierInfo() { return tierOf(state.rep); },
    nextTier,
    get cash() { return state.cash; },
    get parts() { return state.parts; },
    get rep() { return state.rep; },

    /** سطر صغير للـ HUD */
    hud() {
      const t = tierOf(state.rep), n = nextTier();
      return {
        cash: state.cash, parts: state.parts, rep: state.rep,
        tier: t.tier, tierName: t.name,
        nextAt: n ? n.at : null, toNext: n ? Math.max(0, n.at - state.rep) : 0
      };
    },

    save: persist,
    reset() {
      Object.assign(state, defaultState());
      persist();
      return api.snapshot();
    },
    exportState() { return JSON.parse(JSON.stringify(state)); },
    importState(raw) { Object.assign(state, migrate(raw)); persist(); return api.snapshot(); }
  };

  return api;
}


CT.Rewards = { createRewards: createRewards, CAR_CATALOG: CAR_CATALOG, UPGRADE_CATALOG: UPGRADE_CATALOG, TIERS: TIERS, REWARDS_VERSION: REWARDS_VERSION, REWARDS_KEY: REWARDS_KEY, migrate: migrate };
})(window.CT);
