// التحديات اليومية: ٣٠ تحدٍّ، واحد في اليوم، بيتقاس من أحداث حقيقية في اللعب
// (مشوار خلص · ضرر حصل · كومبو وصل · سرعة · مسافة)، وبيخلص في جلسة واحدة.
import { saveKey } from './qa-mode.js';
import { t as tr, getLang } from './i18n.js';

const KEY = 'ct4.daily.v1';
const MONTH_KEY = 'ct4.daily.month.v1';

// kind: trips | cleanTrips | meters | combo | speed | driftSec | fare | noDmgSec | fastTrips | longTrips
// gift: paint:<hex> | nitro | coins | coupon:<percent>
export const CHALLENGES = [
  { id: 't1',  ar: '٣ مشاوير', en: '3 TRIPS', kind: 'trips', target: 3, bonus: 150, gift: null },
  { id: 't2',  ar: '٥ مشاوير', en: '5 TRIPS', kind: 'trips', target: 5, bonus: 220, gift: null },
  { id: 't3',  ar: '٨ مشاوير', en: '8 TRIPS', kind: 'trips', target: 8, bonus: 300, gift: null },
  { id: 't4',  ar: 'مشوارين بدون ولا خبطة', en: '2 CLEAN TRIPS', kind: 'cleanTrips', target: 2, bonus: 200, gift: null },
  { id: 't5',  ar: '٤ مشاوير بدون خبطة', en: '4 CLEAN TRIPS', kind: 'cleanTrips', target: 4, bonus: 280, gift: 'nitro' },
  { id: 't6',  ar: '١ كم في المدينة', en: '1 KM', kind: 'meters', target: 1000, bonus: 180, gift: null },
  { id: 't7',  ar: '٢ كم في المدينة', en: '2 KM', kind: 'meters', target: 2000, bonus: 260, gift: null },
  { id: 't8',  ar: '٣ كم في المدينة', en: '3 KM', kind: 'meters', target: 3000, bonus: 320, gift: 'coins' },
  { id: 't9',  ar: 'كومبو ×٤', en: 'COMBO x4', kind: 'combo', target: 4, bonus: 200, gift: null },
  { id: 't10', ar: 'كومبو ×٥', en: 'COMBO x5', kind: 'combo', target: 5, bonus: 280, gift: 'nitro' },

  { id: 't11', ar: 'سرعة ١١٢ كم/س', en: 'Top speed 112 km/h', kind: 'speed', target: 112, bonus: 160, gift: null },
  { id: 't12', ar: 'سرعة ١٠٠ كم/س', en: 'Top speed 100 km/h', kind: 'speed', target: 100, bonus: 240, gift: null },

  { id: 't13', ar: '٨ ثواني دريفت', en: '8s DRIFT', kind: 'driftSec', target: 8, bonus: 220, gift: null },
  { id: 't14', ar: '١٥ ثانية دريفت', en: '15s DRIFT', kind: 'driftSec', target: 15, bonus: 300, gift: 'paint:#39d98a' },
  { id: 't15', ar: '١٠٠ جنيه في اليوم', en: '100 EGP', kind: 'fare', target: 100, bonus: 180, gift: null },
  { id: 't16', ar: '١٨٠ جنيه في اليوم', en: '180 EGP', kind: 'fare', target: 180, bonus: 260, gift: null },
  { id: 't17', ar: 'دقيقة بدون خبطة', en: '1 MIN CLEAN', kind: 'noDmgSec', target: 60, bonus: 200, gift: null },
  { id: 't18', ar: 'دقيقتين بدون خبطة', en: '2 MIN CLEAN', kind: 'noDmgSec', target: 120, bonus: 280, gift: 'paint:#7ee0ff' },
  { id: 't19', ar: '٣ مشاوير مستعجلة', en: '3 TIMED', kind: 'fastTrips', target: 3, bonus: 240, gift: null },
  { id: 't20', ar: 'مشوارين لمسافة بعيدة', en: '2 LONG TRIPS', kind: 'longTrips', target: 2, bonus: 260, gift: null },
  { id: 't21', ar: 'مشوار واحد بسرعة', en: 'QUICK TRIP', kind: 'fastTrips', target: 1, bonus: 150, gift: null },
  { id: 't22', ar: '٢.٥ كم في المدينة', en: '2.5 KM', kind: 'meters', target: 2500, bonus: 240, gift: null },
  { id: 't23', ar: '١٠ مشاوير نظيفة', en: '10 CLEAN TRIPS', kind: 'cleanTrips', target: 10, bonus: 260, gift: null },
  { id: 't24', ar: '٤ مشاوير', en: '4 TRIPS', kind: 'trips', target: 4, bonus: 280, gift: 'coupon:10' },
  { id: 't25', ar: '١.٥ كم في المدينة', en: '1.5 KM', kind: 'meters', target: 1500, bonus: 200, gift: null },
  { id: 't26', ar: '٧ مشاوير نظيفة', en: '7 CLEAN TRIPS', kind: 'cleanTrips', target: 7, bonus: 320, gift: 'paint:#ff9f43' },
  { id: 't27', ar: '١٢٨ كم/س في المدينة', en: 'Top speed 128 km/h', kind: 'speed', target: 128, bonus: 200, gift: null },
  { id: 't28', ar: '٢٥٠ جنيه في اليوم', en: '250 EGP', kind: 'fare', target: 250, bonus: 220, gift: 'coupon:15' },
  { id: 't29', ar: '٣ مشاوير + صفر ضرر', en: '3 TRIPS NO DMG', kind: 'cleanTrips', target: 3, bonus: 240, gift: 'nitro' },
  { id: 't30', ar: '١٢ ثانية دريفت', en: '12s DRIFT', kind: 'driftSec', target: 12, bonus: 300, gift: 'coins' }
];

const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

const dayKey = () => {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};
const monthKey = () => dayKey().slice(0, 7);

// اختيار تحدّي اليوم: ثابت طول اليوم، ومش بيتكرر في نفس الشهر
// أهداف السرعة المطلقة: ١٠٠ · ١١٢ · ١٢٨ (سلّم مع التطوير).
// تحدي سرعته أعلى من سقف العربية الحالية بيتشال من الاختيار — لاعب جديد على لادا (١٠٠)
// ما ينفعش ياخد تحدي ١٢٨ ويحس إن اللعبة باظت. بيتحسب من capKmh وقت الاختيار.
function reachable(capKmh) {
  return CHALLENGES.filter((c) => c.kind !== 'speed' || c.target <= capKmh + 1);
}
function pickForToday(cap) {
  const mk = monthKey();
  const st = read(MONTH_KEY, null);
  const used = (st && st.month === mk) ? st.used : [];
  const pool = reachable(cap || 100);
  if (used.length >= pool.length) return { id: pool[0].id, used: [] };
  const seed = dayKey().split('-').reduce((a, s) => a + parseInt(s, 10), 0);
  let idx = seed % pool.length;
  for (let i = 0; i < pool.length; i++) {
    const cand = pool[(idx + i) % pool.length];
    if (used.indexOf(cand.id) < 0) {
      used.push(cand.id);
      write(MONTH_KEY, { month: mk, used: used });
      return { id: cand.id, used: used };
    }
  }
  return { id: CHALLENGES[0].id, used: used };
}

export function createChallenges(ctx) {
  const { jobs, eco, taxi, turbo, hud } = ctx;
  const today = () => {
    const p = pickForToday(taxi && taxi.maxSpeed ? Math.round(taxi.maxSpeed * 3.6) : 100);
    return CHALLENGES.find((c) => c.id === p.id) || CHALLENGES[0];
  };
  let ch = today();
  // أهداف السرعة أرقام مطلقة فوق سقف الستوك (١٠٠) وفوق النيتروس (١١٠):
  // ١١٢ يحتاج موتور ليفل ٤، ١٢٢ ليفل ٧، ١٢٨ ليفل ٩ (السقف ١٣١.٥). النسبة من السقف (٩٧%) كانت بتخلي الهدف بيتحقق على الستوك
  // بالبنزين للآخر، وعلى المطوّرة برضو نسبة من سقف أعلى — فالتطوير كان بلا معنى.
  const capKmh = () => {
    try { return Math.max(60, Math.round((taxi && taxi.maxSpeed ? taxi.maxSpeed : 100 / 3.6) * 3.6)); }
    catch (e) { return 100; }
  };
  const targetFor = (c) => (c ? c.target : 0);
  let st = read(KEY, null);
  if (!st || st.day !== dayKey() || st.id !== ch.id) {
    st = { day: dayKey(), id: ch.id, target: targetFor(ch), progress: 0, done: false, claimed: false, bonusDone: false, last: {} };
    write(KEY, st);
  }
  // تحديث من بيلد قديم: الهدف المخزّن مكانش موجود
  if (!st.target || typeof st.target !== 'number') { st.target = targetFor(ch); write(KEY, st); }
  const target = () => (ch.target || 0);
  // اسم التحدي بلغته: تحدي السرعة رقمه هو الهدف المحسوب (نسبة من السقف) مش رقم الجدول
  // اسم التحدي (title) — متسمّهاش label: جوه renderHud فيه const label للنص بتاع التقدّم
  const title = (lg) => {
    const L = lg || getLang();
    if (ch.kind === 'speed') return L === 'en' ? ('Top speed ' + target() + ' km/h') : ('سرعة ' + target() + ' كم/س');
    return L === 'en' ? ch.en : ch.ar;
  };
  let last = { trips: null, dmg: null, fare: null, meters: 0, cleanStreak: 0, lastDmgAt: Date.now() };
  let hudEl = null;
  // الدهان المكسوب من تحدي سابق بيفضل على العربية بعد ما اللعبة تقفل وتفتح
  try {
    const savedPaint = read('ct4.gift.paint.v1', null);
    if (savedPaint && taxi && taxi.setPaint) taxi.setPaint(savedPaint);
  } catch (e) {}

  function money() { return jobs && jobs.money ? jobs.money() : 0; }
  function progressPct() { return Math.min(100, Math.round((st.progress / target()) * 100)); }

  function ensureHud() {
    if (hudEl || typeof document === 'undefined') return;
    hudEl = document.createElement('div');
    hudEl.id = 'dailyChip';
    hudEl.style.cssText = 'position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:35;background:rgba(12,20,28,.86);border:1px solid #22303d;border-radius:12px;padding:6px 10px;color:#e9f0f6;font:700 11px Cairo,system-ui,Tahoma;direction:rtl;text-align:center;max-width:46vw;pointer-events:none';
    hudEl.dir = getLang() === 'en' ? 'ltr' : 'rtl';
    document.body.appendChild(hudEl);
    renderHud();
  }
  function renderHud() {
    if (!hudEl) return;
    const tg = target();
    const v = Math.min(tg, st.progress);
    const label = ch.kind === 'meters' ? (Math.round(v) + ' / ' + tg + ' ' + tr('م')) : (v + ' / ' + tg);
    const dot = '<span style="display:inline-block;width:6px;height:6px;border-radius:99px;background:' + (st.done ? '#39d98a' : '#7ee0ff') + ';margin-left:5px;vertical-align:middle"></span>';
    // اسم التحدي: الرقم في النص هو الهدف المحسوب مش رقم الجدول الثابت
    const nm = title();
    hudEl.innerHTML = '<div style="opacity:.9;font-size:10px;margin-bottom:3px">' + dot + nm + '</div>' +
      '<div style="height:5px;background:#0c141c;border-radius:99px;overflow:hidden;border:1px solid #1d2a37"><i style="display:block;height:100%;width:' + progressPct() + '%;background:' + (st.done ? '#39d98a' : '#7ee0ff') + '"></i></div>' +
      '<div style="opacity:.8;font-size:10px;margin-top:3px"><span dir="ltr" style="unicode-bidi:isolate">' + label + '</span>' + (st.done ? ' · ' + tr('خلص') : '') + '</div>';
  }

  function grant(gift) {
    if (!gift) return '';
    if (gift === 'nitro') { if (turbo && turbo.set) turbo.set(1); return tr('نيتروس مليان'); }
    if (gift === 'coins') { if (jobs && jobs.addMoney) jobs.addMoney(200); return tr('+٢٠٠ جنيه'); }
    if (gift.indexOf('paint:') === 0) {
      const hex = gift.slice(6);
      if (taxi && taxi.setPaint) taxi.setPaint(hex);
      write('ct4.gift.paint.v1', hex);
      return tr('دهان جديد');
    }
    if (gift.indexOf('coupon:') === 0) {
      write('ct4.coupon.v1', { percent: parseInt(gift.slice(7), 10), day: dayKey() });
      return tr('خصم على عربية');
    }
    return '';
  }

  function complete(mult) {
    const m = mult || 1;
    // التحدي بيكمل لوحده أول ما الهدف يوصل (×1). لو اللاعب شاف الإعلان بعد كده،
    // لازم ياخد الفرق + الهدية — قبل كده كان الإعلان بيتفرّج وياخد ولا حاجة.
    if (st.done) {
      if (m > 1 && !st.bonusDone) {
        st.bonusDone = true;
        const extra = Math.round(ch.bonus * (m - 1));
        if (jobs && jobs.addMoney) jobs.addMoney(extra);
        const giftTxt = grant(ch.gift);
        if (hud && hud.toast) hud.toast(tr('بونص مضاعف + الهدية') + ' · +' + extra + ' ' + tr('جنيه') + (giftTxt ? ' · ' + giftTxt : ''), 5200, 'good');
        write(KEY, st);
        renderHud();
      }
      return;
    }
    st.done = true;
    if (m > 1) st.bonusDone = true;
    const bonus = Math.round(ch.bonus * m);
    if (jobs && jobs.addMoney) jobs.addMoney(bonus);
    const giftTxt = m > 1 ? grant(ch.gift) : '';
    if (hud && hud.toast) hud.toast(tr('تحدي اليوم خلص') + ' · +' + bonus + ' ' + tr('جنيه') + (giftTxt ? ' · ' + giftTxt : ''), 5200, 'good');
    write(KEY, st);
    renderHud();
  }

  // التقدّم من أحداث اللعبة الحقيقية
  function tick() {
    ensureHud();
    const j = jobs && jobs.state ? jobs.state() : null;
    const e = eco && eco.state ? eco.state() : null;
    if (!j) return;
    const now = Date.now();
    if (last.trips === null) { last.trips = j.trips || 0; last.dmg = e ? e.dmg : 0; last.fare = money(); }
    const dmgNow = e ? e.dmg : 0;
    const dmgUp = dmgNow > (last.dmg || 0) + 0.001;
    if (dmgUp) last.lastDmgAt = now;

    // مشاوير خلصت
    const newTrips = Math.max(0, (j.trips || 0) - last.trips);
    if (newTrips > 0) {
      if (ch.kind === 'trips') st.progress += newTrips;
      if (ch.kind === 'cleanTrips') { if (!dmgUp) st.progress += newTrips; }
      // «مستعجل» = مشوار خلص في وقته. قبل كده كان بيستنى مهمة kind='timed' اللي مش موجودة
      // في اللعب الحر خالص (اتنين بس في القصة) — فالتحدي كان مستحيل.
      if (ch.kind === 'fastTrips' && (j.kind === 'timed' || (j.paid || 0) > (j.fare || 0))) st.progress += newTrips;
      if (ch.kind === 'longTrips' && (j.meters || 0) > 900) st.progress += newTrips;
      last.trips = j.trips || 0;
    }
    // مسافة
    if (ch.kind === 'meters') {
      const d = Math.max(0, (j.meters || 0) - (last.meters || 0));
      if (!dmgUp) st.progress += d;
    }
    last.meters = j.meters || 0;
    // كومبو
    if (ch.kind === 'combo' && e) st.progress = Math.max(st.progress, e.combo || 0);
    // سرعة
    if (ch.kind === 'speed' && taxi) st.progress = Math.max(st.progress, Math.round(Math.abs(taxi.speed || 0) * 3.6));
    // دريفت
    if (ch.kind === 'driftSec') {
      const drifting = taxi && Math.abs(taxi.speed || 0) > 6 && ctx.isHandbrake && ctx.isHandbrake();
      if (drifting) st.progress += 0.25;
    }
    // جنيه
    if (ch.kind === 'fare') {
      const m = money();
      if (m > (last.fare || 0)) st.progress += (m - last.fare);
      last.fare = m;
    }
    // دقايق بدون خبطة
    if (ch.kind === 'noDmgSec') {
      if (dmgUp) st.progress = 0;
      else st.progress += 0.25;
    }
    last.dmg = dmgNow;
    if (st.progress >= target() && !st.done) complete(1);
    else if (!st.done) { write(KEY, st); }
    renderHud();
  }

  function adAvailable() {
    try { return !!(window.CrazyGames && window.CrazyGames.SDK && window.CrazyGames.SDK.ad && window.CrazyGames.SDK.ad.requestAd); } catch (e) { return false; }
  }
  function watchAd() {
    if (!adAvailable()) return { ok: false, reason: 'unavailable' };
    // لو الجسر شغال نستخدمه: بيكتم الصوت ويوقف اللعبة وقت الإعلان، وadError = مفيش مكافأة
    try {
      if (window.CG && typeof window.CG.rewarded === 'function') {
        // CG.rewarded مش بترجّع قيمة؛ بتنده onReward لما الإعلان يخلص فعلًا،
        // وonNoAd لو مفيش SDK أو الإعلان اترفض — فمفيش مكافأة في الحالتين
        window.CG.rewarded(() => complete(2), () => {});
        return { ok: true };
      }
    } catch (e) {}
    try {
      window.CrazyGames.SDK.ad.requestAd('rewarded', { adFinished: () => complete(2), adError: () => {} });
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'error' }; }
  }

  return { tick, challenge: () => ch, state: () => st, target, label: title, adAvailable, watchAd, complete, grant, hud: () => hudEl, dayKey };
}
