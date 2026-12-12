// cg.js — ربط CrazyGames SDK (v3) لـ Cairo Taxi
// مكتوب على دوال الدوكيومنتيشن الحالي: https://docs.crazygames.com/sdk/intro/ · /sdk/game/ · /sdk/video-ads/ · /sdk/data/
// الباني بيربطه: <script src="cg.js"></script> بعد index.html، وبينادي CG.attach({...}) بالخطافات بتاعته.
// الملف ده مش بيلمس كود اللعبة: كل حاجة بتعدي من الخطافات اللي بتتبعت له.

(function () {
  'use strict';

  var SDK = null;
  var ready = false;
  var hooks = {
    muteAudio: function () {},
    unmuteAudio: function () {},
    pauseGame: function () {},
    resumeGame: function () {}
  };

  // عدّاد المشاوير عشان الـmidgame يبقى بعد كارت النتيجة كل 2-3 مشاوير
  var tripsSinceAd = 0;
  var TRIPS_BEFORE_AD = 2;
  var lastMidgameAt = 0;
  var MIDGAME_MIN_GAP_MS = 3 * 60 * 1000; // المنصة بتحط السقف بنفسها كمان؛ ده حماية إضافية

  function log() {
    try { console.log.apply(console, ['[CG]'].concat([].slice.call(arguments))); } catch (e) {}
  }

  // ---------- التهيئة ----------
  function init() {
    return new Promise(function (resolve) {
      if (!window.CrazyGames || !window.CrazyGames.SDK) { log('SDK مش موجود — اللعبة بتكمل عادي'); return resolve(false); }
      SDK = window.CrazyGames.SDK;
      var p;
      try { p = SDK.init(); } catch (e) { log('init throw', e); return resolve(false); }
      Promise.resolve(p).then(function () {
        ready = true;
        log('جاهز');
        resolve(true);
      }).catch(function (e) { log('init فشل', e); resolve(false); });
    });
  }

  // ---------- أحداث اللعب ----------
  function gameplayStart() {
    if (!ready) return;
    try { SDK.game.gameplayStart(); } catch (e) { log('gameplayStart', e); }
  }

  function gameplayStop() {
    if (!ready) return;
    try { SDK.game.gameplayStop(); } catch (e) { log('gameplayStop', e); }
  }

  function loadingStart() {
    if (!ready) return;
    try { SDK.game.loadingStart(); } catch (e) {}
  }

  function loadingStop() {
    if (!ready) return;
    try { SDK.game.loadingStop(); } catch (e) {}
  }

  // ---------- إعلانات ----------
  // midgame: بينده بس بعد كارت نتيجة المشوار. القرار هنا مش في نص اللعب.
  function maybeMidgame(afterTrip) {
    if (!ready || !afterTrip) return;
    tripsSinceAd++;
    if (tripsSinceAd < TRIPS_BEFORE_AD) return;
    if (Date.now() - lastMidgameAt < MIDGAME_MIN_GAP_MS) return;
    tripsSinceAd = 0;
    lastMidgameAt = Date.now();
    playAd('midgame', null);
  }

  // rewarded: onReward بتتنادى بس لما الإعلان يخلص فعلًا. adError = مفيش مكافأة.
  function rewarded(onReward, onNoAd) {
    if (!ready) { if (onNoAd) onNoAd('no-sdk'); return; }
    playAd('rewarded', { onReward: onReward, onNoAd: onNoAd });
  }

  function playAd(type, opts) {
    var rewardedIt = type === 'rewarded';
    var done = false;
    var started = false;

    function finish(reward) {
      if (done) return;
      done = true;
      if (started) { hooks.unmuteAudio(); hooks.resumeGame(); }
      if (reward && opts && opts.onReward) opts.onReward();
      if (!reward && rewardedIt && opts && opts.onNoAd) opts.onNoAd('no-ad');
    }

    var callbacks = {
      adStarted: function () {
        started = true;
        // الكتم والإيقاف عند بداية الإعلان فعلًا، مش عند الطلب
        hooks.pauseGame();
        hooks.muteAudio();
      },
      adFinished: function () { finish(rewardedIt); },
      adError: function (error, errorData) {
        log('adError', error, errorData);
        finish(false); // مفيش مكافأة
      }
    };

    try {
      SDK.ad.requestAd(type, callbacks);
    } catch (e) {
      log('requestAd throw', e);
      finish(false);
    }
  }

  function hasAdblock() {
    if (!ready) return Promise.resolve(false);
    try { return Promise.resolve(SDK.ad.hasAdblock()).catch(function () { return false; }); }
    catch (e) { return Promise.resolve(false); }
  }

  // ---------- الحفظ ----------
  // على المنصة: SDK.data (نفس API الـlocalStorage، بيتزامن مع حساب CrazyGames).
  // بره المنصة: localStorage عادي. مفاتيحنا ct4.* زي ما هي.
  var store = {
    get: function (k) {
      try {
        if (ready && SDK.data) { var v = SDK.data.getItem(k); return v == null ? null : v; }
      } catch (e) { log('data.get', e); }
      try { return localStorage.getItem(k); } catch (e) { return null; }
    },
    set: function (k, v) {
      try {
        if (ready && SDK.data) { SDK.data.setItem(k, String(v)); return; }
      } catch (e) { log('data.set', e); }
      try { localStorage.setItem(k, String(v)); } catch (e) {}
    },
    remove: function (k) {
      try {
        if (ready && SDK.data) { SDK.data.removeItem(k); return; }
      } catch (e) {}
      try { localStorage.removeItem(k); } catch (e) {}
    }
  };

  // ---------- بيانات اللاعب (اختياري، لو حبينا نعرض الاسم/الصورة) ----------
  function getUser() {
    if (!ready) return Promise.resolve(null);
    try { return Promise.resolve(SDK.user.getUser()).catch(function () { return null; }); }
    catch (e) { return Promise.resolve(null); }
  }

  function systemInfo() {
    try { return (ready && SDK.user && SDK.user.systemInfo) || null; } catch (e) { return null; }
  }

  // ---------- الواجهة ----------
  window.CG = {
    init: init,
    attach: function (h) {
      for (var k in hooks) if (h && typeof h[k] === 'function') hooks[k] = h[k];
    },
    isReady: function () { return ready; },
    gameplayStart: gameplayStart,
    gameplayStop: gameplayStop,
    loadingStart: loadingStart,
    loadingStop: loadingStop,
    maybeMidgame: maybeMidgame,
    rewarded: rewarded,
    hasAdblock: hasAdblock,
    store: store,
    getUser: getUser,
    systemInfo: systemInfo
  };
})();

// ===== مثال الربط اللي الباني بيعمله (مش جوه الملف ده) =====
//
// CG.init().then(function (ok) {
//   if (!ok) return;                      // بره المنصة: اللعبة بتكمل عادي
//   CG.attach({
//     muteAudio:   function () { ... },   // كتم كل الأصوات
//     unmuteAudio: function () { ... },   // رجوع الصوت
//     pauseGame:   function () { ... },   // إيقاف المحاكاة
//     resumeGame:  function () { ... }    // تشغيل
//   });
//   CG.loadingStart();
// });
//
// CG.gameplayStart();            // بداية المشوار أو الرجوع من قائمة
// CG.gameplayStop();             // نهاية المشوار أو فتح قائمة
// CG.maybeMidgame(true);         // بعد كارت النتيجة
// CG.rewarded(onReward, onNoAd); // زرار «ضاعف الأجرة»
// CG.store.set('ct4.eco.v1', JSON.stringify(eco));   // الحفظ
