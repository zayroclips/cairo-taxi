// بيانات التحديات + قراءة الميداليات — من غير Babylon خالص.
// b581: اتفصلت من challenges.js عشان شاشة الميتا تقرا التحديات والمداليات من غير ما
// تسحب Babylon في الباندل الأولي (قبل كده كانت meta → challenges → Babylon).
import { saveKey } from './qa-mode.js';
export const KEY = 'cairo-taxi4.chal.v1';
export const CHALLENGES = [
  /* b1223 (الإدارة): **كل مستوى ٣ دقايق.** كان: تحدي الكورنيش ٩٥ ث · وسط البلد ١٣٠ ث ·
     بدون خدش ٤٠٠ م · دريفت ٦٠ و٤٥ ث · لفّة المعادي ١٦٠ ث — يعنى المستويات من ٤٥ ثانية
     لدقيقتين و٤٠. بقوا كلهم نافذة **١٨٠ ثانية**: التحديات الزمنية `target: 180`،
     الدريفت `duration: 180` والسكور اتضرب ×٣ (٦٠ث=١٢٠٠ ⇒ ١٨٠ث=٣٦٠٠ · ٤٥ث=٩٠٠ ⇒ ٣٦٠٠)،
     وبدون خدش بقى **١٥٠٠ م** (≈ ٣ دقايق سواقة على ٣٠ كم/س). */
  { id: 'trial-corniche', kind: 'trial', name: 'تحدي الكورنيش', icon: '⏱', gates: 3, target: 180, prize: 60, desc: '٣ بوابات ورا بعض. ٣ دقايق على الساعة.' },
  { id: 'trial-downtown', kind: 'trial', name: 'وسط البلد في نص الليل', icon: '⏱', gates: 4, target: 180, prize: 90, desc: '٤ بوابات في شوارع وسط البلد. ٣ دقايق.' },
  { id: 'nodamage-zamalek', kind: 'nodamage', name: 'بدون خدش', icon: '🛡', target: 1500, prize: 80, desc: '٣ دقايق سواقة من غير ولا خبطة.' },
  { id: 'drift-night', kind: 'drift', night: true, name: 'دريفت الليل', icon: '↯', duration: 180, target: 3600, prize: 70, desc: '٣ دقايق اجمع فيها أعلى سكور دريفت.' },
  { id: 'drift-market', kind: 'drift', name: 'دريفت السوق', icon: '↯', duration: 180, target: 3600, prize: 80, desc: '٣ دقايق في الزحمة.' },
  { id: 'trial-long', kind: 'trial', name: 'لفّة المعادي', icon: '⏱', gates: 5, target: 180, prize: 110, desc: '٥ بوابات على أطول شارع. ٣ دقايق.' }
];

const readRec = () => { try { return JSON.parse(localStorage.getItem(saveKey(KEY)) || '{}') || {}; } catch (e) { return {}; } };
const MEDALS = KEY + '.medals';
const readMedals = () => { try { return JSON.parse(localStorage.getItem(saveKey(MEDALS)) || '{}') || {}; } catch (e) { return {}; } };
const TRIAL_TIERS = {
  'trial-corniche': { gold: 20, silver: 28, bronze: 38 },
  'trial-downtown': { gold: 26, silver: 36, bronze: 49 },
  'trial-long': { gold: 43, silver: 58, bronze: 79 }
};
function tiersFor(c) {
  if (c.kind === 'trial') return TRIAL_TIERS[c.id] || { bronze: c.target, silver: Math.round(c.target * 0.8), gold: Math.round(c.target * 0.6) };
  return { bronze: c.target, silver: Math.round(c.target * 1.25), gold: Math.round(c.target * 1.5) };
}
/* b390: قراءة حالة الميداليات من أي شاشة تانية (شاشة التحديات في الميتا) — نفس التخزين. */
export function medalStateOf(id) {
  const c = CHALLENGES.find((x) => x.id === id);
  if (!c) return null;
  const r = readRec()[id];
  const best = c.kind === 'trial'
    ? (Number.isFinite(r && r.seconds) && r.seconds > 0 ? r.seconds : null)
    : (Number.isFinite(r) && r > 0 ? r : null);
  return { medals: readMedals()[id] || {}, best, tiers: tiersFor(c), prize: c.prize, kind: c.kind };
}
