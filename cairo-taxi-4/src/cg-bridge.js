// جسر CrazyGames: كل نداء للـSDK بيعدي من هنا.
// القاعدة: لو SDK مش موجود (موقعنا، أو المنصة مقفولة) كل دالة بتبقى no-op بصفر أخطاء —
// اللعبة لازم تشتغل عادي من غير أي SDK.
const CG = () => (typeof window !== 'undefined' ? window.CG : null);
let ready = false;

export const cgReady = () => ready;

export function initCg(hooks) {
  const cg = CG();
  if (!cg || typeof cg.init !== 'function') return Promise.resolve(false);
  let p;
  try { p = cg.init(); } catch (e) { return Promise.resolve(false); }
  return Promise.resolve(p)
    .then((ok) => {
      ready = !!ok;
      if (ready) {
        try { if (cg.attach) cg.attach(hooks || {}); } catch (e) {}
        try { if (cg.loadingStart) cg.loadingStart(); } catch (e) {}
      }
      return ready;
    })
    .catch(() => { ready = false; return false; });
}

export function cgLoadingStop() { try { if (ready && CG().loadingStop) CG().loadingStop(); } catch (e) {} }
export function cgGameplayStart() { try { if (ready && CG().gameplayStart) CG().gameplayStart(); } catch (e) {} }
export function cgGameplayStop() { try { if (ready && CG().gameplayStop) CG().gameplayStop(); } catch (e) {} }
// بعد كارت النتيجة بس — العدّاد والفاصل الزمني جوّه cg.js
export function cgMidgame(afterTrip) { try { if (ready && CG().maybeMidgame) CG().maybeMidgame(!!afterTrip); } catch (e) {} }

// إعلان مكافئ: onReward بتتنادى بس لو الإعلان خلص فعلًا. أي خطأ أو رفض = مفيش مكافأة.
export function cgRewarded(onReward, onNoAd) {
  const cg = CG();
  if (!ready || !cg || !cg.rewarded) { if (onNoAd) { try { onNoAd('no-sdk'); } catch (e) {} } return false; }
  try { cg.rewarded(onReward, onNoAd); return true; } catch (e) { if (onNoAd) { try { onNoAd('error'); } catch (err) {} } return false; }
}

export function cgHasAdblock() {
  const cg = CG();
  if (!ready || !cg || !cg.hasAdblock) return Promise.resolve(false);
  try { return Promise.resolve(cg.hasAdblock()).catch(() => false); } catch (e) { return Promise.resolve(false); }
}

// الحفظ: على المنصة SDK.data، وبراها localStorage — نفس مفاتيح ct4.*
export const cgStore = {
  get(k) {
    const cg = CG();
    try { if (ready && cg && cg.store) return cg.store.get(k); } catch (e) {}
    try { return localStorage.getItem(k); } catch (e) { return null; }
  },
  set(k, v) {
    const cg = CG();
    try { if (ready && cg && cg.store) { cg.store.set(k, v); return true; } } catch (e) {}
    try { localStorage.setItem(k, v); return true; } catch (e) { return false; }
  },
  remove(k) {
    const cg = CG();
    try { if (ready && cg && cg.store) { cg.store.remove(k); return true; } } catch (e) {}
    try { localStorage.removeItem(k); return true; } catch (e) { return false; }
  }
};
