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

  { id: 't11', ar: 'سرعة ١٢٥ كم/س', en: 'Top speed 125 km/h', kind: 'speed', target: 125, bonus: 160, gift: null },
  { id: 't12', ar: 'سرعة ١١٠ كم/س', en: 'Top speed 110 km/h', kind: 'speed', target: 110, bonus: 240, gift: null },

  { id: 't13', ar: '٨ ثواني دريفت', en: '8s DRIFT', kind: 'driftSec', target: 8, bonus: 220, gift: null },
  { id: 't14', ar: '١٥ ثانية دريفت', en: '15s DRIFT', kind: 'driftSec', target: 15, bonus: 300, gift: 'paint:#39d98a' },
  { id: 't15', ar: '١٠٠ ج.م في اليوم', en: '100 EGP', kind: 'fare', target: 100, bonus: 180, gift: null },
  { id: 't16', ar: '١٨٠ ج.م في اليوم', en: '180 EGP', kind: 'fare', target: 180, bonus: 260, gift: null },
  { id: 't17', ar: 'دقيقة بدون خبطة', en: '1 MIN CLEAN', kind: 'noDmgSec', target: 60, bonus: 200, gift: null },
  { id: 't18', ar: 'دقيقتين بدون خبطة', en: '2 MIN CLEAN', kind: 'noDmgSec', target: 120, bonus: 280, gift: 'paint:#7ee0ff' },
  { id: 't19', ar: '٣ مشاوير بوقت أو بقشيش', en: '3 timed or tipped trips', kind: 'fastTrips', target: 3, bonus: 240, gift: null },
  { id: 't20', ar: 'مشوارين، كل واحد أكتر من ٩٠٠ متر', en: '2 trips over 900 m each', kind: 'longTrips', target: 2, bonus: 260, gift: null },
  { id: 't21', ar: 'مشوار بوقت أو بقشيش', en: '1 timed or tipped trip', kind: 'fastTrips', target: 1, bonus: 150, gift: null },
  { id: 't22', ar: '٢.٥ كم في المدينة', en: '2.5 KM', kind: 'meters', target: 2500, bonus: 240, gift: null },
  { id: 't23', ar: '١٠ مشاوير نظيفة', en: '10 CLEAN TRIPS', kind: 'cleanTrips', target: 10, bonus: 260, gift: null },
  { id: 't24', ar: '٤ مشاوير', en: '4 TRIPS', kind: 'trips', target: 4, bonus: 280, gift: 'coupon:10' },
  { id: 't25', ar: '١.٥ كم في المدينة', en: '1.5 KM', kind: 'meters', target: 1500, bonus: 200, gift: null },
  { id: 't26', ar: '٧ مشاوير نظيفة', en: '7 CLEAN TRIPS', kind: 'cleanTrips', target: 7, bonus: 320, gift: 'paint:#ff9f43' },
  { id: 't27', ar: 'سرعة ١٢٩ كم/س', en: 'Top speed 129 km/h', kind: 'speed', target: 129, bonus: 200, gift: null },
  { id: 't28', ar: '٢٥٠ ج.م في اليوم', en: '250 EGP', kind: 'fare', target: 250, bonus: 220, gift: 'coupon:15' },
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
  // الهدف لازم يبقى تحت السقف بـ2 على الأقل: العربية بتقف على السقف ناقص 0.2
  // (قِسنا 99.8 على سقف 100)، فهدف عند السقف بالحرف بيتحقق بالحظ مش بالسواقة.
  return CHALLENGES.filter((c) => c.kind !== 'speed' || c.target <= capKmh - 2);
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
  const capKmh = () => Math.max(60, Math.floor((taxi?.maxSpeed || 100 / 3.6) * 3.6 + 1e-6));
  const day = dayKey();
  let st = read(KEY, null);
  const kept = st?.day === day ? CHALLENGES.find(c => c.id === st.id) : null;
  // Keep a reachable same-day draw, and never pay a completed draw twice.
  const draw = () => CHALLENGES.find(c => c.id === pickForToday(capKmh()).id) || CHALLENGES[0];
  let ch = kept && (st.done || reachable(capKmh()).includes(kept)) ? kept : draw();
  if (!st || st.day !== day || st.id !== ch.id) {
    st = { day, id: ch.id, progress: 0, done: false, claimed: false, bonusDone: false, last: {} };
    write(KEY, st);
  }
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
  let driftActive = false;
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
    hudEl.style.cssText = 'position:fixed;top:52px;left:50%;transform:translateX(-50%);z-index:35;background:rgba(12,20,28,.86);border:1px solid #22303d;border-radius:12px;padding:6px 10px;color:#e9f0f6;font:700 11px Cairo,system-ui,Tahoma;direction:rtl;text-align:center;max-width:46vw;pointer-events:auto;cursor:pointer';
    hudEl.style.direction = getLang() === 'en' ? 'ltr' : 'rtl';
    // أي عنصر جوه زر ممنوع ياكل الضغطة: الأبناء الزخرفية كلها pointer-events:none
    const st0 = document.createElement('style'); st0.textContent = '#dailyChip,#dailyChip *{pointer-events:none}'; document.head.appendChild(st0);
    document.body.appendChild(hudEl);
    // b326: الشريحة كانت شكل زرار ومش بتعمل حاجة — بقت بتفتح شاشة التحديات (والبادج بيفتح شاشة واقفة)
    // ممنوع try/catch حول مستمع ضغط: لو ضغط اللاعب بيرمي، ده الباج نفسه
    hudEl.onclick = () => { if (ctx && ctx.onTap) ctx.onTap(); };
    renderHud();
  }
  function renderHud() {
    if (!hudEl) return;
    const tg = target();
    const v = Math.min(tg, st.progress);
    // الشيب ده عربي-هندي بالكامل في العربي (قرار b264): العنوان والعدّاد. باقي الـHUD لاتيني.
    const N = (x) => getLang() === 'en' ? String(x) : String(x).replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + (+d)));
    const label = ch.kind === 'meters' ? (N(Math.round(v)) + ' / ' + N(tg) + ' ' + tr('م')) : ch.kind === 'driftSec' ? `${N((Math.floor(v * 10) / 10).toFixed(1))} / ${N(tg)} ${getLang() === 'en' ? 's' : 'ث'}` : `${N(v)} / ${N(tg)}`;
    const dot = '<span style="display:inline-block;width:6px;height:6px;border-radius:99px;background:' + (st.done ? '#39d98a' : '#7ee0ff') + ';margin-left:5px;vertical-align:middle"></span>';
    // اسم التحدي: الرقم في النص هو الهدف المحسوب مش رقم الجدول الثابت
    // عنوان التحدي بلغة الواجهة: عربي-هندي في العربي، لاتيني في الإنجليزي (زي المنيو)
    const nm = getLang() === 'en' ? title() : title().replace(/[0-9]/g, (d) => String.fromCharCode(0x0660 + (+d)));
    hudEl.style.direction = getLang() === 'en' ? 'ltr' : 'rtl';
    const driftText = ch.kind === 'driftSec' && !st.done ? (getLang() === 'en' ? (driftActive ? 'Drifting' : 'Drift not counting') : (driftActive ? 'الدريفت بيتحسب' : 'الدريفت مش بيتحسب')) : '';
    hudEl.innerHTML = '<div style="opacity:.9;font-size:10px;margin-bottom:3px">' + dot + '<bdi dir="' + (getLang() === 'en' ? 'ltr' : 'rtl') + '">' + nm + '</bdi></div>' +
      '<div style="height:5px;background:#0c141c;border-radius:99px;overflow:hidden;border:1px solid #1d2a37"><i style="display:block;height:100%;width:' + progressPct() + '%;background:' + (st.done ? '#39d98a' : '#7ee0ff') + '"></i></div>' +
      '<div style="opacity:.8;font-size:10px;margin-top:3px"><span dir="ltr" style="unicode-bidi:isolate">' + label + '</span>' + (st.done ? ' · ' + tr('خلص') : '') + '</div>' + (driftText ? `<div style="color:${driftActive ? '#39d98a' : '#bdd5e6'}">${driftText}</div>` : '');
  }

  function grant(gift) {
    if (!gift) return '';
    if (gift === 'nitro') { if (turbo && turbo.set) turbo.set(1); return tr('نيتروس مليان'); }
    if (gift === 'coins') { if (jobs && jobs.addMoney) jobs.addMoney(200); return '+200 ' + tr('ج.م'); }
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
        if (hud && hud.toast) hud.toast(tr('بونص مضاعف + الهدية') + ' · +' + extra + ' ' + tr('ج.م') + (giftTxt ? ' · ' + giftTxt : ''), 5200, 'good');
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
    if (hud && hud.toast) hud.toast(tr('تحدي اليوم خلص') + ' · +' + bonus + ' ' + tr('ج.م') + (giftTxt ? ' · ' + giftTxt : ''), 5200, 'good');
    write(KEY, st);
    renderHud();
  }

  // التقدّم من أحداث اللعبة الحقيقية
  function tick(dt = 0.25, driftSeconds = 0) {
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
      if (ch.kind === 'fastTrips' && j.lastCompleted?.ok && ((j.lastCompleted.kind === 'timed' && j.lastCompleted.inTime) || j.lastCompleted.tip > 0)) st.progress += newTrips;
      if (ch.kind === 'longTrips' && j.lastCompleted?.ok && j.lastCompleted.meters > 900) st.progress += newTrips;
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
      driftActive = driftSeconds > 0;
      if (driftActive && !st.done) st.progress = Math.min(target(), st.progress + driftSeconds);
    }
    // ج.م
    if (ch.kind === 'fare') {
      const m = money();
      if (m > (last.fare || 0)) st.progress += (m - last.fare);
      last.fare = m;
    }
    // دقايق بدون خبطة
    if (ch.kind === 'noDmgSec') {
      if (dmgUp) st.progress = 0;
      else st.progress += dt;
    }
    last.dmg = dmgNow;
    if (st.progress + 1e-6 >= target() && !st.done) complete(1);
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

  const refresh = () => { try { ensureHud(); renderHud(); } catch (e) {} };
  return { tick, refresh, challenge: () => ch, state: () => st, target, label: title, adAvailable, watchAd, complete, grant, hud: () => hudEl, dayKey };
}
