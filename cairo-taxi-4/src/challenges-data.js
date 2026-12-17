// بيانات التحديات + قراءة الميداليات — من غير Babylon خالص.
// b581: اتفصلت من challenges.js عشان شاشة الميتا تقرا التحديات والمداليات من غير ما
// تسحب Babylon في الباندل الأولي (قبل كده كانت meta → challenges → Babylon).
import { saveKey } from './qa-mode.js';
export const KEY = 'cairo-taxi4.chal.v1';
export const CHALLENGES = [
  { id: 'trial-corniche', kind: 'trial', name: 'تحدي الكورنيش', icon: '⏱', gates: 3, target: 95, prize: 60, desc: '3 بوابات ورا بعض. كل ثانية بتفرق.' },
  { id: 'trial-downtown', kind: 'trial', name: 'وسط البلد في نص الليل', icon: '⏱', gates: 4, target: 130, prize: 90, desc: '4 بوابات في شوارع وسط البلد.' },
  { id: 'nodamage-zamalek', kind: 'nodamage', name: 'بدون خدش', icon: '🛡', target: 400, prize: 80, desc: 'وصّل من غير ولا خبطة.' },
  { id: 'drift-night', kind: 'drift', night: true, name: 'دريفت الليل', icon: '↯', duration: 60, target: 1200, prize: 70, desc: 'دقيقة كاملة اجمع فيها أعلى سكور دريفت.' },
  { id: 'drift-market', kind: 'drift', name: 'دريفت السوق', icon: '↯', duration: 45, target: 900, prize: 80, desc: '45 ثانية في الزحمة.' },
  { id: 'trial-long', kind: 'trial', name: 'لفّة المعادي', icon: '⏱', gates: 5, target: 160, prize: 110, desc: '5 بوابات على أطول شارع.' }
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
