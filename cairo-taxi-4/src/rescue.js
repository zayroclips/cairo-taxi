// استعادة العربية: شبكة أمان لملاقط التقاطعات والمباني (من 3.1.0: UI.rescue)
// - تلقائي: سرعة أقل من 0.1 م/ث لمدة 6 ثواني متصلة واللاعب داس بنزين أو رجوع
// - يدوي: زرار «استعادة العربية» في قائمة الإيقاف
// - بتحطّ العربية على أسفلت فاضي (مفيش بلوك حواليه) — مش على نفس النقطة اللي هي واقفة فيها
import { STREETS, AREA } from './city.js';
import { Vector3, Quaternion } from '@babylonjs/core/Maths/math.vector';

export function createRescue(opts) {
  const { taxi, hud } = opts;
  const BLOCKS = opts.blocks || [];
  const STUCK_SPEED = 0.6;   // م/ث — 0.1 كانت صارمة: عربية محشورة والعجل بيلف بتترعش فوقها فما كانتش بتتحسب واقفة
  const NO_PROG_TIME = 10;   // ثواني من غير تقدّم حقيقي (المسافة من نقطة التثبيت)
  const NO_PROG_DIST = 2.5;  // "تقدّم" = ٢.٥ متر في نافذة ٥ ثواني (زحف ٠.٣ م/ث = ١.٥ م → محشور)
  const NO_PROG_WIN = 5;     // طول النافذة الزمنية بالثواني
  // كان ٦ ثواني — الاستعادة كانت بتتدخّل بعد ~١١ ثانية من التعليق وبتنقل اللاعب
  // من غير ما يطلب. اللاعب لازم يقدر يرجع بالمارش بنفسه؛ الاستعادة آخر حل.
  const STUCK_TIME = 15;     // ثواني محسوبة (بتتناقص بنص المعدل مش بتتصفّر)
  const STUCK_DIST = 1.5;    // لو مش بيتحرك 1.5 م في 3 ثواني مع الدوس يبقى مسدود
  const STUCK_WIN = 8;
  const CLEAR_R = 3.4;       // مساحة فاضية حوالين نقطة الاستعادة
  let missTries = 0;   // b379: محاولات استعادة فاشلة ورا بعض (مفيش مكان فاضي)
  const MIN_MOVE = 9;        // الاستعادة لازم تنقل العربية مش تسبها مكانها
  let stuck = 0, count = 0, last = null, log = [];
  /* b1127: نافذة تراكم الحشر — مجموع الثوانى البطيئة فى آخر ١٢ ث. */
  const STUCK_WINDOW = 12, STUCK_SUM_TRIGGER = 11;
  const slowHist = [];
  /* b439 (مينا): «You were stuck — back on the road» كان بيطلع من أول تحميل من غير أي
     لمس — العربية واقفة ٠ كم/س فعدّاد «عالق» يشتغل قبل ما اللاعب يبدأ. الإنقاذ التلقائي
     بقى ممنوع لحد ما اللاعب يتحرك فعلاً (٥ كم/س أو ٢٠ متر من نقطة البداية). */
  let everMoved = false, spawnAt = null;
  let anchor = null, noProgT = 0, sinceTry = 99, hist = [], histT = 0, nowT = 0;
  // إحساس «العربية واقفة على الحافة»: صوت عجل بيلف + رجّة خفيفة + سطر يظهر مرة كل ١٠ ثواني
  const KERB_TIME = 1.5, KERB_TOAST_GAP = 10000;
  let kerbT = 0, kerbToastAt = -1e9, kerbShake = 0, kerbToasts = 0;
  /* b1127 (الإدارة): «بتبص على حيطة» — إرشاد مش فيزيا: غاز مضغوط ٣ ث والسرعة صفر. */
  let wallT = 0, wallAt = -1e9, wallHits = 0, wallRef = null, revT = 0, revDisp = 0, revRef = null;
  let winT = 0, winD = 0, gasT = 0, lastPos = null, flipT = 0, offT = 0;
  let hardT = 0, dbg = {};   // خط الدفاع المطلق
  let creepT = 0, creepRef = null;   // b681: الزحف — عربية بتفرك في حيطة بـ٢ كم/س
  let idleT2 = 0;                    // b685: واقف في نص مشوار من غير أي إدخال
  let creepRef2 = null;              // b687: زحف مع إدخال — أقل من ٢م في ٨ ثواني
  let lastRescueAtMs = 0, rescueCount = 0;   // b686: حالة الإنقاذ للقراءة من برّه
  let lastRescueFrom = null, lastRescueTo = null, lastRefused = null;   // b687
  let lastRescueKind = null, sunkCount = 0;
  let tripRescues = 0, lastTripOn = false, cappedMoves = 0;   // b691: سقف ٣ إنقاذات في المشوار   // b689: سبب آخر نقلة حقيقية (مش من last اللي بيتكتب عليه)
  // آخر نقطة صالحة: جوه حدود المدينة وعلى أسفلت — بنرجع لها لو مفيش مكان أحسن
  let lastValid = null;
  const inside = (x, z) => x >= AREA.x0 + 6 && x <= AREA.x1 - 6 && z >= AREA.z0 + 6 && z <= AREA.z1 - 6;

  // أقرب نقطة على الأسفلت (وسط أي شارع) + اتجاه الشارع
  function nearestRoad(x, z) {
    let best = null;
    for (const s of STREETS) {
      const t = s.axis === 'z' ? Math.max(s.from, Math.min(s.to, z)) : Math.max(s.from, Math.min(s.to, x));
      const px = s.axis === 'z' ? s.c : t;
      const pz = s.axis === 'z' ? t : s.c;
      const d = Math.hypot(x - px, z - pz);
      if (!best || d < best.d) best = { x: px, z: pz, d, axis: s.axis, street: s.ar };
    }
    return best;
  }

  // بلوك (عمارة/سور) قريب من النقطة؟
  function blockAt(x, z, pad) {
    for (const b of BLOCKS) {
      if (x > b.x0 - pad && x < b.x1 + pad && z > b.z0 - pad && z < b.z1 + pad) return b;
    }
    return null;
  }

  // نقطة على الأسفلت: جوّه حدود الشارع ومفيش بلوك حوالينها
  function roadClear(x, z) {
    for (const s of STREETS) {
      const along = s.axis === 'z' ? z : x;
      const across = s.axis === 'z' ? x : z;
      if (along < s.from + 3 || along > s.to - 3) continue;
      if (Math.abs(across - s.c) > s.w / 2 - 1.4) continue;
      if (blockAt(x, z, CLEAR_R)) continue;
      return s;
    }
    return null;
  }

  // أقرب نقطة فاضية على أي شارع جوّه مسافة maxD (وبعيدة عن مكان العربية بـ minD)
  function clearSpot(px, pz, maxD, minD, goal) {
    /* b606 (المالك): مش كفاية نبعد عن مكان الزنقة — لازم نختار أنضف نقطة.
       بنقيّم كل نقطة على خط منتصف الشارع بعدد الكوليدرات حواليها (أقل = أنضف)،
       وبعدين بالأقرب للاعب. */
    /* b688 (المالك): اختيار النقطة بقى واعي بالهدف — مش بس أنضف وأقرب نقطة.
       كان بيرجّع العربية ورا نفسها (٤٥م من الهدف بقت ٦١م). دلوقتي: نقطة بعيدة
       عن مكان الحشر minD على الأقل، ومش بتقرّب من الهدف أكتر من ٢٠ متر (حماية
       من القفزة)، وبعد كده نفضّل اللي تقدّمها أحسن. */
    let best = null, bestScore = -1e9;
    /* b690 (المالك): الشوارع شبكة كاملة (كل شارع ns بيقطع كل شارع ew)، فمسار الطريق
       = |Δx| + |Δz| مش المسافة الهوائية. الاختيار بالهوائي كان بيوحّش المسار. */
    const roadDist = (ax, az, bx, bz) => Math.abs(ax - bx) + Math.abs(az - bz);
    const dNow = goal ? roadDist(px, pz, goal.x, goal.z) : 0;
    for (const s of STREETS) {
      const along = s.axis === 'z' ? pz : px;
      const lo = Math.max(s.from + 4, along - maxD), hi = Math.min(s.to - 4, along + maxD);
      for (let t = Math.round(lo / 3) * 3; t <= hi; t += 3) {
        const x = s.axis === 'z' ? s.c : t;
        const z = s.axis === 'z' ? t : s.c;
        const d = Math.hypot(x - px, z - pz);
        if (d > maxD || d < minD) continue;
        if (!inside(x, z) || !roadClear(x, z)) continue;
        const cl = (opts.clearance ? opts.clearance(x, z) : 0);
        const dSpot = goal ? roadDist(x, z, goal.x, goal.z) : 0;
        if (goal && dSpot < dNow - 20) continue;   // مفيش نقل بيقرّب أكتر من ٢٠م
        const score = goal ? (-cl * 1000 - (d * 0.6 + dSpot * 0.4)) : (-cl * 1000 - d);
        if (score > bestScore) { bestScore = score; best = { x, z, d, axis: s.axis, street: s.ar, cl, dSpot }; }
      }
    }
    return best;
  }

  const ROAD_Y = 0.79;   // b690 (المالك): ارتفاع سطح الطريق — 1.2 كان بيخلّي كاشف sunk يشتغل بعد كل إنقاذ
  /* b690 (المالك): تلميح «محشور؟ اضغط إنقاذ» — اللاعب بياخد قراره بنفسه، مفيش نقل غصب عنه. */
  let hintEl = null, hintShown = false;
  function ensureHint() {
    if (hintEl || typeof document === 'undefined' || !document.body) return hintEl;
    hintEl = document.createElement('button');
    hintEl.id = 'ct4RescueHint';
    hintEl.type = 'button';
    /* b1147: كان عربى فى الوضع الإنجليزى. */
    hintEl.textContent = (() => { try { return globalThis.CT4_LANG === 'en' ? 'Stuck? Tap rescue' : 'محشور؟ اضغط إنقاذ'; } catch (e) { return 'محشور؟ اضغط إنقاذ'; } })();
    /* b694 (مينا/المالك): كان ٣٥ بكسل وقاعد بين مجموعتَي التحكم (y=447 والأزرار ٤٥٠).
       بقى ٤٤+ واترفع فوق الأزرار. */
    hintEl.style.cssText = 'position:fixed;z-index:70;' +
      'display:none;padding:12px 18px;border-radius:999px;border:1px solid rgba(255,196,64,.85);' +
      'background:rgba(16,22,28,.94);color:#FFC440;font:800 14px/1.2 inherit;letter-spacing:.2px;' +
      'min-height:44px;box-sizing:border-box;' +
      'box-shadow:0 4px 14px rgba(0,0,0,.45);pointer-events:auto;cursor:pointer';
    placeHint();
    hintEl.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      hideHint();
      try { rescue('manual'); } catch (err) {}
    });
    document.body.appendChild(hintEl);
    return hintEl;
  }
  function placeHint() {
    if (!hintEl || typeof window === 'undefined') return;
    if (window.innerHeight <= 430) {          // أفقي: فوق شمال، بعيد عن الأزرار والبانر
      hintEl.style.left = '175px'; hintEl.style.top = '150px';   // b694: 44px كان بيركب على زرار توسيع الميني-ماب
      hintEl.style.transform = 'none'; hintEl.style.bottom = 'auto';
    } else {                                   // رأسي: في النص فوق الأزرار
      hintEl.style.left = '50%'; hintEl.style.top = 'auto';
      hintEl.style.transform = 'translateX(-50%)';
      hintEl.style.bottom = 'calc(250px + env(safe-area-inset-bottom))';
    }
  }
  try { if (typeof window !== 'undefined') window.addEventListener('resize', () => { try { placeHint(); } catch (e) {} }); } catch (e) {}
  function showHint() {
    /* b874 (مينا): زرار «محشور؟ اضغط إنقاذ» (استعادة) ما يظهرش جوّه السباق — الإنقاذ
       على خط المسار هو الطريق الوحيد هناك. */
    if (opts.isRace && opts.isRace()) return;
    if (!hintShown) { const el = ensureHint(); if (!el) return; hintShown = true; dbg.hint = 1; }
    placeHint();
    if (hintEl && hintEl.style.display !== 'block') hintEl.style.display = 'block';
  }
  function hideHint() {
    hintShown = false; dbg.hint = 0;
    if (hintEl && hintEl.style.display !== 'none') hintEl.style.display = 'none';
  }

  /* b692 (المالك): بعد السقف النقل بيروح **لورا** — أبعد نقطة أسفلت نضيفة عن الهدف
     على بعد MIN_MOVE على الأقل. القياس على b691: النقل كان بيطلع ٠ متر (نفس النقطة). */
  function clearSpotBack(px, pz, maxD, minD, goal) {
    let best = null, bestScore = -1e9;
    for (const s of STREETS) {
      const along = s.axis === 'z' ? pz : px;
      const lo = Math.max(s.from + 4, along - maxD), hi = Math.min(s.to - 4, along + maxD);
      for (let t = Math.round(lo / 3) * 3; t <= hi; t += 3) {
        const x = s.axis === 'z' ? s.c : t;
        const z = s.axis === 'z' ? t : s.c;
        const d = Math.hypot(x - px, z - pz);
        if (d > maxD || d < minD) continue;
        if (!inside(x, z) || !roadClear(x, z)) continue;
        const cl = (opts.clearance ? opts.clearance(x, z) : 0);
        const dSpot = goal ? Math.abs(x - goal.x) + Math.abs(z - goal.z) : 0;
        const score = -cl * 1000 + dSpot - d * 0.3;
        if (score > bestScore) { bestScore = score; best = { x, z, d, axis: s.axis, street: s.ar, cl, dSpot }; }
      }
    }
    return best;
  }

  function place(x, z, yaw, y) {
    const q = Quaternion.RotationAxis(new Vector3(0, 1, 0), yaw);
    const b = taxi.body;
    b.setTranslation({ x, y: (typeof y === 'number' ? y : ROAD_Y), z }, true);
    b.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true);
    b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    if (taxi.syncVisual) taxi.syncVisual();
    if (opts.snapCamera) opts.snapCamera();
    if (opts.onReset) { try { opts.onReset(reason); } catch (e) {} }
  }

  const goalPt = opts.goal;
  let sunkT = 0, rescueCool = 0, streak = 0, stopT = 0;
  let noAuto = false;   // للفحص بس: يمنع 'auto' عشان 'hard' يتقاس لوحده
  function rescue(reason) {
    if(reason==='auto'&&noAuto)return null;
    lastRescueAtMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()); rescueCount++;
    if(reason==='auto'&&opts.isPaused?.())return null;
    /* b358: الـrescue التلقائي كان بيشتغل في العد التنازلي ويرجّع العربية للطريق
       قبل السباق ما يبدأ ويطلّع توست «كنت واقف مكانك». السباق مش مشوار. */
    if(reason==='auto'&&opts.isCountdown?.())return null;
    const p = taxi.root.position;
    /* b832 (الإدارة): ده كان سبب «التنقّل» اللي كسر السباق — الإنقاذ بينقل العربية
       ١٥–٢٦ م (minAway=15 والبحث على شبكة ٣ م). جوه السباق مفيش نقل خالص:
       رجوع نص متر لورا وتصفير السرعة، والعربية تفضل في نفس البوابة. */
    if (opts.isRace && opts.isRace()) {
      let ry = 0;
      try { const r = taxi.body.rotation(); ry = 2 * Math.atan2(r.y, r.w); } catch (e) {}
      const nx = p.x - Math.sin(ry) * 0.5, nz = p.z - Math.cos(ry) * 0.5;
      try {
        taxi.body.setTranslation({ x: nx, y: (p.y || 1.2), z: nz }, true);
        taxi.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
        taxi.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
        if (taxi.syncVisual) taxi.syncVisual();
        if (opts.snapCamera) opts.snapCamera();
      } catch (e) {}
      /* b850 (مينا): التوست ده كان بيطلع مع كل إنقاذ جوّه السباق لدرجة إنه بقى ضوضاء.
         النزحة نفسها شغالة، والكلام بقى لمؤشر الاتجاه (البوابة · المسافة · يمين/شمال). */
      return { ok: true, inPlace: true, x: nx, z: nz, reason };
    }
    hideHint();
    const from = { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 };
    const fareOn = !!(opts.inFare && opts.inFare());
    const tripNow = !!(opts.inTrip ? opts.inTrip() : fareOn);   // b688: pickup + drop
    let gpt = null;
    try { gpt = (typeof goalPt === 'function') ? goalPt() : null; } catch (e) { gpt = null; }
    if (gpt && !(isFinite(gpt.x) && isFinite(gpt.z))) gpt = null;
    // وسط المشوار منبعدش اللاعب: أقصى مسافة 45 م. برّه المشوار 80 م.
    const maxD = fareOn ? 45 : (tripNow ? 60 : 80);
    // ما نرجعش لنفس المكان ولا لنقطة غير مضمونة على طرف الخريطة.
    // وسط المشوار: نرجّعه لآخر نقطة أسفلت كان عليها (أقرب لهدفه) مش نقطة عشوائية
    /* b1127 (الإدارة، فريق المدينة ٢): الإنقاذ = أقرب نقطة أسفلت صالحة لمكانك الحالى،
       مسافة ١٠ متر أو أقل، من غير أى شرط على المسافة للهدف. شيلنا lastValid وclearSpotBack
       وكل قواعد «مش هقرّبك» — كلها كانت بتعنى إن الإنقاذ بيحرّك العربية لورا وخلاص
       (٤ سحبات في مشوار واحد، ١١١م → ٢٣٨م). مفيش نقطة قريبة = منلمسش العربية. */
    const searchD = (reason === 'manual') ? 30 : 10;
    let spot = clearSpot(p.x, p.z, 10, 1.5, null);
    if (!spot && searchD > 10) spot = clearSpot(p.x, p.z, searchD, 1.5, null);
    if (!spot) {
      const nr0 = nearestRoad(p.x, p.z);
      if (nr0 && Math.hypot(nr0.x - p.x, nr0.z - p.z) <= searchD) spot = nr0;
    }
    if (!spot) {
      missTries++;
      lastRefused = { reason: 'no-road-nearby', at: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now())) };
      /* b1146: الرسالة للإنقاذ اليدوى بس. */
      if (reason === 'manual' && hud && hud.toast) hud.toast('مفيش طريق قريب — لف وارجع', 3000, 'warn', 'rescue');
      return null;
    }
    missTries = 0;
    let yaw = spot.axis === 'z' ? 0 : Math.PI / 2;
    /* b687: بعد الإنقاذ العربية بتتوجّه ناحية الهدف (لو فيه هدف) */
    try {
      const g = (typeof goalPt === 'function') ? goalPt(spot) : null;
      if (g && isFinite(g.x) && isFinite(g.z)) {
        const dx = g.x - spot.x, dz = g.z - spot.z;
        if (Math.hypot(dx, dz) > 1) yaw = Math.atan2(dx, dz);
      }
    } catch (e) {}
    place(spot.x, spot.z, yaw);
    count++; tripRescues++;
    stuck = 0; winT = 0; winD = 0; gasT = 0; lastPos = null; offT = 0; flipT = 0; anchor = null; noProgT = 0; hist = []; histT = 0; nowT = 0;
    idleT2 = 0; creepRef2 = null;   // b690: من غير كده التلميح كان بيرجع يظهر فورًا بعد الإنقاذ
    lastRescueKind = reason;
    lastRescueFrom = { x: from.x, z: from.z }; lastRescueTo = { x: Math.round(spot.x * 10) / 10, z: Math.round(spot.z * 10) / 10 };
    last = { from, to: { x: Math.round(spot.x * 10) / 10, z: Math.round(spot.z * 10) / 10 },
             moved: Math.round(Math.hypot(spot.x - from.x, spot.z - from.z)), street: spot.street, reason, fare: fareOn };
    log.push(last); if (log.length > 30) log.shift();
    if (!opts.isRace?.() && hud && hud.toast) {
      hud.toast(reason === 'manual' ? 'رجّعتك للطريق' : 'كنت واقف مكانك — رجّعتك للطريق', 3200, 'warn', 'rescue');
    }
    return last;
  }

  // لازم اللاعب يكون بيحاول يتحرك، عشان اللي واقف بنفسه ميتنقلش
  // العربية المقلوبة: الزاوية بين محورها العمودي والعمودي الحقيقي
  function tiltDeg() {
    const q = taxi.root.rotationQuaternion;
    if (!q) return 0;
    const uy = 1 - 2 * (q.x * q.x + q.z * q.z);
    return (Math.acos(Math.max(-1, Math.min(1, uy))) * 180) / Math.PI;
  }

  function update(dt, inp) {
    const tripNow0 = !!(opts.inTrip ? opts.inTrip() : (opts.inFare && opts.inFare()));
    if (tripNow0 && !lastTripOn) { tripRescues = 0; cappedMoves = 0; }
    lastTripOn = tripNow0;
    if(opts.isPaused?.())return;
    if(opts.isCountdown?.())return;   // b360: الإنقاذ التلقائي مقفول في العد التنازلي بس — في السباق شغال
    // شاشة/بانل مفتوح = اللاعب مش خامل: قراءة لستة الزباين مش وقوف على الطريق
    try {
      if ((hud && hud.paxOpen && hud.paxOpen()) || (typeof document !== 'undefined' && document.querySelector('.meta-root.on'))) {
        sinceTry = 0; noProgT = 0; offT = 0; stuck = 0; winT = 0; winD = 0; gasT = 0; kerbT = 0;
        return;
      }
    } catch (e) {}
    // تعريفات الإدخال لازم تسبق أي استخدام: كانت متعرّفة بعد الفحصين بتوع flipT/offT
    // فبتضرب TDZ (Cannot access 've' before initialization) وتوقف الإطار كله — الإنقاذ يموت.
    const sp = Math.abs(taxi.speed || 0);
    /* b1127 (الإدارة، فريق المدينة ٢): الإنقاذ التلقائي بيشتغل لما العربية تكون **واقفة**
       فعلًا (سرعة ≈ ٠) ٣ ثواني — مش لما تكون ماشية. واقفة ومركونة ومفيش إدخال = حد يساعد؛
       ماشية = سيبها. شرط «مفيش إدخال» بيحمى الواقف بإيده على الفرامل عند إشارة. */
    const anyInput = !!(inp && ((inp.throttle || 0) > 0.05 || (inp.brake || 0) > 0.05 || Math.abs(inp.steer || 0) > 0.2 || inp.handbrake));
    if (sp < 0.3 && anyInput) stopT += dt; else stopT = 0;
    try { dbg.stop = +stopT.toFixed(2); dbg.sp = +sp.toFixed(2); dbg.inp = anyInput; } catch (e) {}
    const trying = !!(inp && (inp.throttle > 0.05 || inp.brake > 0.05 || Math.abs(inp.steer || 0) > 0.2));
    const playerWorking = !!(inp && (inp.handbrake || Math.abs(inp.steer || 0) > 0.2));
    /* b691: `pressing` لازم يتعرّف هنا — كان معرّف تحت وقاعدة «مفيش تقدّم» بتستخدمه فوقه
       فبتضرب TDZ وتوقف الإطار كله (العربية ما بتتحركش خالص). */
    const pressing = !!(inp && (inp.throttle > 0.05 || inp.brake > 0.05));
    if (!everMoved) {
      try {
        if (!spawnAt) spawnAt = { x: taxi.root.position.x, z: taxi.root.position.z };
        if (sp > 5 || Math.hypot(taxi.root.position.x - spawnAt.x, taxi.root.position.z - spawnAt.z) > 20) everMoved = true;
      } catch (e) {}
    }
    /* b1001 (المالك): «التاكسى بتاعى فقط هو اللى متاح ليه يمشى فى اى مكان فى الخريطه».
       الإنقاذ التلقائي كان بيشتغل في اللعب الحر كمان: العربية تطلع على شجرة أو رصيف،
       بعد ٥ ثواني بيتنقل **لشارع تاني** من غير ما اللاعب يطلب. ده مش إنقاذ، ده سحب
       من تحت اللاعب. بقى الإنقاذ التلقائي للمشوار/السباق بس — في اللعب الحر العربية
       حرة تمامًا، والإنقاذ يدوي من الزرار. ?rescue=1 يرجّعه للسلوك القديم (فحص). */
    const autoAllowed = (() => {
      try {
        if (new URLSearchParams(location.search).get('rescue') === '1') return true;
        return !!(opts.inTrip && opts.inTrip()) || !!(opts.isRace && opts.isRace());
      } catch (e) { return false; }
    })();
    const autoOk = !playerWorking && everMoved && autoAllowed;
    /* b1133 (الإدارة): قاعدة «واقفة ٣ ثوانى = إنقاذ» اتشالت بالكامل. قياس الإدارة على
       b1131: العربية ٣٫٦ متر فى ٤٫٧ ثانية و٠٫٧٣ متر فى ٢٫٥ ثانية، وتوست «مفيش طريق قريب»
       بيطلع واللاعب لسه بيحاول يمشى — الإنقاذ نفسه كان بيفضّل السرعة صفر فبيضرب تانى
       كل ٣ ثوانى. رجعنا محفّزات b1128 (اللى العربية كانت بتمشى عليها ١٧ كم/س) وبنسيب
       الحمايات بس: مفيش رجوع لورا · أقرب نقطة ≤١٠ متر · «مفيش طريق قريب» بدل نقلة. */
    // القاعدة 0: مقلوبة أو مايلة أكتر من 55° لمدة 3 ث → استعادة
    if (tiltDeg() > 55) flipT += dt; else flipT = 0;
    if (flipT > 3 && autoOk) { flipT = 0; rescue('auto'); return; }
    // برّه الطريق وواقفة 5 ثواني = إنقاذ برضه، حتى لو اللاعب سايب الموبايل
    {
      const pp = taxi.root.position;
      const rr = nearestRoad(pp.x, pp.z);
      const far = rr && rr.d > 13;
      if (far && Math.abs(taxi.speed || 0) < 0.6) offT += dt; else offT = 0;
      if (offT > 5 && !trying && autoOk) { offT = 0; rescue('auto'); return; }
    }
    // القاعدة 1: المسافة الفعلية — لو مش بيتحرك 1.5 م في 3 ثواني وهو بيدوس يبقى مسدود
    const p = taxi.root.position;
    // نسجّل آخر نقطة صالحة جوه الحدود وعلى أسفلت عشان نرجع لها لو احتجنا
    if (inside(p.x, p.z)) {
      const rr0 = nearestRoad(p.x, p.z);
      if (rr0 && rr0.d < 8) lastValid = { x: p.x, z: p.z, axis: rr0.axis, street: rr0.street };
    }
    // نقلة كبيرة في فريم واحد (إنقاذ/سباون/QA) = تاريخ المواضع القديم بقى كدب: نافذة الـ٥ ثواني
    // كانت بتحسب المسافة من مكان قبل النقلة (٣٣٩م في القياس) فالعدّاد بيفتكر إن العربية بتتقدّم.
    if (lastPos && Math.hypot(p.x - lastPos.x, p.z - lastPos.z) > 20) { hist = []; histT = 0; noProgT = 0; hardT = 0; winT = 0; winD = 0; creepRef = null; creepT = 0; idleT2 = 0; }
    if (!lastPos) lastPos = { x: p.x, z: p.z };
    winT += dt; winD += Math.hypot(p.x - lastPos.x, p.z - lastPos.z);
    lastPos.x = p.x; lastPos.z = p.z;
    // آخر لحظة اللاعب حاول فيها يتحرك: العدّاد بيفضل شغال ٣ ث بعد آخر محاولة،
    // فاللي بيدوس ويسب كل ثانية ما بيصفّرش عدّاده (ده اللي كان بيخلي العربية عالقة للأبد).
    if (trying) { sinceTry = 0; idleT2 = 0; if (hintShown) hideHint(); } else sinceTry += dt;
    const blocked = sinceTry < 3;
    if (trying) gasT += dt;
    // القاعدة 3: تقدّم حقيقي مش سرعة لحظية — عربية بتترعش على حيطة مش بتتحرك،
    // وسرعتها اللحظية بتعدّي STUCK_SPEED فالعداد القديم ما كانش بيوصل.
    // نافذة زمنية مش تراكم: بنقارن مكان العربية دلوقتي بمكانها قبل ٥ ثواني.
    // التراكم من نقطة ثابتة كان بيتصفّر بأي زحف بطيء (٣ متر كل ١٠ ثواني) فالعربية
    // المحشورة اللي بتزحف كانت بتعدّي «بتتقدّم» والإنقاذ ما بيجيش خالص.
    nowT += dt;
    histT += dt;
    if (histT >= 0.25) { histT = 0; hist.push({ t: nowT, x: p.x, z: p.z }); while (hist.length && nowT - hist[0].t > NO_PROG_WIN) hist.shift(); }
    const ref = hist.length ? hist[0] : null;
    const winDisp = ref ? Math.hypot(p.x - ref.x, p.z - ref.z) : 0;
    /* b691 (المالك): النبض سواقة مش حشر. القاعدة بتتطلب بنزين مضغوط **متواصل**
       والعدّاد بيتصفّر أول ما البنزين يترفع. ده اللي كان بيضرب ٩ إنقاذات في ٧٠ ثانية. */
    if (!pressing) noProgT = 0;
    else if (winDisp > NO_PROG_DIST) noProgT = 0;
    else noProgT += dt;
    if (noProgT >= NO_PROG_TIME && autoOk) { noProgT = 0; rescue('auto'); return; }
    if (winT >= STUCK_WIN) {
      if (winD < STUCK_DIST && gasT > STUCK_WIN * 0.3 && autoOk) rescue('auto');
      winT = 0; winD = 0; gasT = 0;
    }
    // العربية واقفة تمامًا والبنزين مضغوط: اللاعب مش فاهم إنه محتاج يرجع لورا.
    // بنعرّفه بالإحساس: صوت عجل بيلف + رجّة خفيفة + سطر مرة كل ١٠ ثواني.
    const gasOn = !!(inp && inp.throttle > 0.05);
    if (gasOn && sp < 0.35) kerbT += dt; else kerbT = 0;
    /* b1127 (الإدارة): العربية بتبص على حيطة (نقطة التقاط جوه البلوك) — اللاعب بيدوس
       غاز والعربية مش بتتحرك. ده إرشاد: رسالة قصيرة + سهم ناحية الطريق المفتوح. */
    /* b1189 (الإدارة): الشرط القديم كان «السرعة اللحظية < ٠٫٣٥ م/ث» — عربية بتترعش
       على حيطة أو على تاكسى بترفع سرعتها اللحظية فوق الرقم ده فالتوست ماكانش بيطلع
       (مقيس على اللايف: ٠٫١ متر حركة فى ٥ ثوانى ومفيش توست). الشرط بقى **مسافة**:
       بنزين مضغوط ٣ ثوانى والعربية متحركتش أكتر من ٠٫٦ متر. */
    if (gasOn) {
      if (!wallRef) { wallRef = { x: p.x, z: p.z }; wallT = 0; }
      wallT += dt;
      /* b1192: النزحة التلقائية بترجّع العربية ٠٫٥م وترجع تدفعها — ٠٫٦م كانت بتصفّر العدّاد كل دورة. ١٫٥م. */
      if (Math.hypot(p.x - wallRef.x, p.z - wallRef.z) > 1.5) { wallRef = { x: p.x, z: p.z }; wallT = 0; wallHits = 0; }
    } else { wallRef = null; wallT = 0; }
    /* b1175 (الإدارة/مينا): «ارجع لورا» كانت بتتقال حتى لما الرجوع نفسه مش بيعمل حاجة —
       تعليمات غلط أسوأ من مفيش تعليمات. بنقيس الرجوع فعليًا: عدّاد بيتشغّل والعربية
       بترجع وواقفة، ولو مسافة الرجوع < ٠٫٦م يبقى الرجوع مش مخرج ⇒ رسالة الاستعادة. */
    const revOn = !!(inp && inp.brake > 0.05);
    if (revOn && sp < 0.6) {
      if (!revRef) revRef = { x: p.x, z: p.z };
      revT += dt; revDisp = Math.hypot(p.x - revRef.x, p.z - revRef.z);
    } else if (revT > 0) { revT = 0; revDisp = 0; revRef = null; }
    if (wallT >= 2) {
      const _now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (_now - wallAt > 8000) {
        wallAt = _now; wallT = 0;
        let wdir = null;
        try {
          const r = taxi.body.rotation();
          const ry = 2 * Math.atan2(r.y, r.w);
          const fx = Math.sin(ry), fz = Math.cos(ry);
          const b = blockAt(p.x + fx * 4, p.z + fz * 4, 1.2) || blockAt(p.x, p.z, 7);
          if (b) wdir = Math.atan2(p.x - (b.x0 + b.x1) / 2, p.z - (b.z0 + b.z1) / 2);
        } catch (e) {}
        /* b1175: أول مرة «ارجع لورا» (نصيحة لسه ما اتجربتش). تانى مرة — أو لو اللاعب
           جرّب الرجوع فعلًا ومتحركش — «محشور؟ استعادة العربية من القائمة». */
        const revDead = revT > 0.8 && revDisp < 0.6;
        const stuckMsg = revDead || wallHits >= 1;
        wallHits++;
        if (opts.onWallPress) { try { opts.onWallPress(wdir, stuckMsg); } catch (e) {} }
      }
    }
    try { window.__ct4Wall = () => ({ wallT: +wallT.toFixed(2), sp: +sp.toFixed(2), gasOn, hits: wallHits, ref: wallRef ? [+wallRef.x.toFixed(2), +wallRef.z.toFixed(2)] : null, p: [+p.x.toFixed(2), +p.z.toFixed(2)] }); } catch (e) {}
    const kerbNow = kerbT > KERB_TIME;
    kerbShake = kerbNow ? Math.min(0.09, 0.05 + kerbT * 0.01) : 0;
    if (opts.onKerbSpin) { try { opts.onKerbSpin(kerbNow); } catch (e) {} }
    if (kerbNow) {
      const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
      if (nowMs - kerbToastAt > KERB_TOAST_GAP) {
        kerbToastAt = nowMs;
        kerbToasts++;
        /* b912 (الإدارة): التلميح كان بيطلع مع كل لمسة كيرب فيبان كأنه ثابت على
           الشاشة. بقى **مرة واحدة في الجلسة** (مفتاح في التخزين) وبيختفي لوحده. */
        let once = false;
        try { once = localStorage.getItem('ct4.kerbhint') === '1'; } catch (e) {}
        /* b932: لو تلميح السواقة لسه على الشاشة، منطلعش التاني فوقه — بنستنى مرة تانية
           (ومنسجّلش إنه اتقال، فمش بيضيع). */
        let tipBusy = false;
        try { tipBusy = performance.now() < (window.__ct4DriveTipUntil || 0); } catch (e) {}
        if (!once && !tipBusy) {
          try { localStorage.setItem('ct4.kerbhint', '1'); } catch (e) {}
          if (hud && hud.toast) hud.toast('دوس ▼ للرجوع', 2800, 'warn', 'kerb');
        }
      }
    }
    // القاعدة 2 (احتياطية): سرعة شبه صفرية 6 ثواني متصلة مع الدوس
    // بالتناقص مش التصفير: اللاعب اللي بيدوس ويسب الدواسة كل ثانية كان العدّاد بيرجع صفر
    // وعمره ما بيوصل، وده اللي خلّى العربية تقعد عالقة ٩٠ ثانية من غير إنقاذ.
    // (أ) خط الدفاع المطلق: إدخال مضغوط ٥ ثواني **و** إزاحة ٠.٠٠ من الموضع (مش السرعة —
    // الاهتزاز في الـmesh بيكدب في sp). اللاعب الواقف باختياره مفيش إدخال فمش بيتمس.
    dbg = { pressing, winDisp: +winDisp.toFixed(3), hardT: +hardT.toFixed(2), sp: +sp.toFixed(2), trying };
    // الحركة من إزاحة الموضع في نافذة ثانية (d1) مش من winDisp: العربية الملزوقة جمعت ٠.٧٨م ارتعاش
    // في ٥ ثواني، فشرط «أقل من ٠.٣٠» ما اتحققش والعدّاد ما بدأش خالص في لعب حقيقي.
    const refMv = hist.length >= 4 ? hist[hist.length - 4] : null;
    const d1mv = refMv ? Math.hypot(p.x - refMv.x, p.z - refMv.z) : 0;
    const movingNow = d1mv >= 0.15 || sp >= 1.2;
    if (pressing && !movingNow) hardT += dt; else hardT = 0;
    /* b681 (المالك/مينا): كاشف التعليق كان بيشتغل على «سرعة صفر» بس، فعربية بتفرك في حيطة
       بـ١–٥ كم/س كانت بتفضل محشورة للأبد. القاعدة: البنزين مضغوط + السرعة أقل من ٥ كم/س
       (١٫٤ م/ث) + مفيش تقدّم حقيقي (أقل من ٦ م في ١٠ ثواني) → إنقاذ بعد ١٠ ثواني.
       الواقف في إشارة باختياره مابيتأثرش: لازم يكون بيدوس. */
    /* b682 (المالك): استثناء الهدف — الركن البطيء عند نقطة الركوب/النزول مش حشر.
       مفيش إنقاذ زحف جوّه ١٢ متر من الهدف الحالي. */
    let nearGoal = false;
    try {
      const g = opts.goal ? opts.goal() : null;
      if (g) nearGoal = Math.hypot(g.x - p.x, g.z - p.z) < 12;
    } catch (e) {}
    dbg.nearGoal = nearGoal;
    const creeping = pressing && sp < 1.4 && !nearGoal;
    if (creeping) {
      if (!creepRef) creepRef = { x: p.x, z: p.z, t: 0 };
      creepRef.t += dt;
      if (creepRef.t >= 10) {
        const moved = Math.hypot(p.x - creepRef.x, p.z - creepRef.z);
        creepRef = { x: p.x, z: p.z, t: 0 };
        if (moved < 6) { creepT = 0; if (autoOk) rescue('creep'); return; }
      }
    } else { creepRef = null; creepT = 0; }
    dbg.creep = creepRef ? +creepRef.t.toFixed(1) : 0;
    /* b685 (المالك/مينا): كل قواعد الإنقاذ كانت بتشترط إن اللاعب بيدوس (`pressing`) أو إنه
       برّه الطريق. عربية واقفة **جوّه الطريق** في نص مشوار من غير أي إدخال كانت بتقعد
       للأبد (٣٧٩ ثانية مقيسة عند مينا). القاعدة دي مالهاش شرط إدخال:
       مشوار شغّال + سرعة أقل من ١ كم/س + بعيد عن الهدف أكتر من ١٢ م → إنقاذ بعد ١٠ ثواني. */
    /* b687 (المالك): كاشف الزحف — فيه إدخال + تقدّم أقل من ٢ متر في ٨ ثواني + بعيد عن الهدف */
    const tripOn0 = !!(opts.inTrip ? opts.inTrip() : (opts.inFare && opts.inFare()));
    if (tripOn0 && !nearGoal && pressing) {
      if (!creepRef2) creepRef2 = { x: p.x, z: p.z, t: 0 };
      creepRef2.t += dt;
      if (creepRef2.t >= 8) {
        const mv = Math.hypot(p.x - creepRef2.x, p.z - creepRef2.z);
        creepRef2 = { x: p.x, z: p.z, t: 0 };
        if (mv < 2) { if (autoOk) rescue('auto'); return; }
      }
      dbg.creep8 = +creepRef2.t.toFixed(1);
    } else { creepRef2 = null; dbg.creep8 = 0; }
    const tripOn = tripOn0;
    if (tripOn && !nearGoal && !trying) {
      if (sp < 0.28) idleT2 += dt; else idleT2 = 0;
      dbg.idleTrip = +idleT2.toFixed(1);
      /* b690 (المالك): اللاعب الواقف باختياره (إشارة مرور) مايتنقلش غصب عنه.
         ١٠ ثواني → تلميح بيتضغط · ٣٠ ثانية → نقل تلقائي (سايب التليفون). */
      if (idleT2 >= 10) showHint();
      if (idleT2 >= 30) { idleT2 = 0; hideHint(); rescue('auto'); return; }
    } else { idleT2 = 0; dbg.idleTrip = 0; hideHint(); }
    /* b667 (المينا): في السباق ٥ ثواني حشر = خسر السباق. المهلة بقت ١.٨ ث في السباق بس،
       وبتتحسب من رصيد الإنقاذ التلقائي مش اليدوي عشان ماتستهلكش محاولات اللاعب. */
    const racingNow = !!(opts.isRace && opts.isRace());
    /* b690 (المالك): إدخال + صفر تقدّم ٦ ثواني → نقل فورًا (اللاعب بيدوس وعارف إنه محشور). */
    if (hardT >= (racingNow ? 1.8 : 6) && everMoved && autoAllowed) { hardT = 0; rescue(racingNow ? 'auto' : 'hard'); return; }
    // stuck = مدة بقاء الإزاحة الفعلية < ٠.٠٥م (نافذة ثانية واحدة من hist).
    // قبل كده كان مبني على sp، وطلع بيكدب في الاتجاهين: ٧.١ ثانية والعربية ماشية، و١.٣ والعربية محبوسة.
    const ref1 = hist.length >= 4 ? hist[hist.length - 4] : null;
    const d1 = ref1 ? Math.hypot(p.x - ref1.x, p.z - ref1.z) : 0;
    // b497 (مينا): العربية الواقفة من غير أي إدخال كانت بتتنطّ بعد ١٥ ثانية.
    // الإنقاذ التلقائي بقى بس لما البنزين مضغوط فعلاً والعربية مش بتتحرك.
    /* b1127 (الإدارة): كان «متواصل» — أى حركة ٥ سم بتصفّره، والعربية المحشورة بتتحرك
       ٥–١٠ سم كل محاولة، فالعدّاد عمره ما كان بيوصل. بقى **مجموع الثوانى اللى السرعة
       فيها < ٠٫٣٥ م/ث داخل نافذة ١٢ ث** — التراكم مش بيتصفّر بحركة صغيرة. */
    const _slowNow = !!(pressing && Math.abs(taxi.speed || 0) < 0.35);
    if (_slowNow) slowHist.push({ t: nowT, d: dt });
    while (slowHist.length && nowT - slowHist[0].t > STUCK_WINDOW) slowHist.shift();
    let _sum = 0;
    for (let _i = 0; _i < slowHist.length; _i++) _sum += slowHist[_i].d;
    stuck = _sum;
    /* b534 (المالك/مينا): العربية بتنزل تحت سطح الطريق (y = 0.3 والطريق 0.79) فبتتحشر
       للأبد — الإنقاذ العادي بيرفض ينقلها لأن النقل كان بيقرّبها من الهدف. القاعدة
       الجديدة: تحت الطريق + بتحاول تتسارع ٣ ثواني من غير حركة → نسحبها لأقرب نقطة
       على الأسفلت (مش للهدف)، من غير أي تدخل من اللاعب. */
    /* b535 (المالك): من غير أي شرط تاني — العربية تحت سطح الطريق نص ثانية = سحب فورًا.
       الشرط القديم كان بيطلب ضغط بنزين، والعربية اللي واقعة مش بتدوس. */
    /* الارتفاع من جسم الفيزيا مش من الـroot البصري: root.position.y بيفضل على قيمة قديمة
       في بعض الفريمات، والفحص بيه كان بيلف في حلقة نقل لا نهائية (قِسته: y بيترنح
       ٠٫٨٩ ↔ ١٫٢ كل فريم). */
    let bodyY = p.y;
    try { bodyY = taxi.body.translation().y; } catch (e) {}
    /* b536 (المالك/مينا): فرق مطلق مش نزول بس — العربية بتطلع الرصيف على y=1.2
       (الطريق 0.79) وبتقف. فوق أو تحت، الاتنين زنقة. */
    /* b1127 (الإدارة): كاشف الارتفاع كان بيسحب العربية وهي ماشية على رصيف عالي
       (٤ سحبات في مشوار واحد). طالما العربية بتتحرك، مش محشورة — الارتفاع لوحده مش زنقة.
       الشرط بقى: فرق ارتفاع + سرعة أقل من ١٫٥ م/ث. */
    const spSunk = Math.abs(taxi.speed || 0);
    /* b1146 (مينا): كان بيشتغل بمجرد إن العربية تبقى على رصيف وهى واقفة بإرادتها، فبيطلع
       «مفيش طريق قريب» على رصيف مسموح السواقة عليه. بقى: واقفة فعلاً (سرعة < 0.3) لثانية ونص. */
    if (autoAllowed && Math.abs(bodyY - 0.79) > 0.2 && spSunk < 0.3) sunkT += dt; else { sunkT = 0; streak = 0; }
    if (rescueCool > 0) rescueCool -= dt;
    if (sunkT >= 1.5 && rescueCool <= 0) {
      sunkT = 0;
      rescueCool = 3;
      streak++;
      /* b1127: نفس قاعدة الإنقاذ — أقرب نقطة أسفلت، ١٠ متر أو أقل، من غير شرط مسافة للهدف. */
      let nr = clearSpot(p.x, p.z, 10, 1.5, null);
      if (!nr) { const nr2 = nearestRoad(p.x, p.z); if (nr2 && Math.hypot(nr2.x - p.x, nr2.z - p.z) <= 10) nr = nr2; }
      /* b1145: العربية لما بتدخل جوّه بلوك بتفضل على y≈0.2 ومفيش نقطة فى ١٠ متر، فكانت
         بتقعد محشورة ٢٥ ثانية (مقيسة). بنوسّع البحث لـ٣٠ متر بشرط الهدف. */
      if (!nr) {
        const g2 = (typeof goalPt === 'function') ? goalPt() : null;
        const cand = clearSpot(p.x, p.z, 30, 1.5, g2);
        if (cand) {
          const dNow2 = g2 ? Math.hypot(p.x - g2.x, p.z - g2.z) : 0;
          const dCand2 = g2 ? Math.hypot(cand.x - g2.x, cand.z - g2.z) : 0;
          if (!g2 || dCand2 <= dNow2 + 10) nr = cand;
        }
      }
      /* b1130 (الإدارة): ولا نقطة قريبة تبعّد العربية عن الوجهة وهى شايلة راكب. */
      if (nr && tripNow && typeof goalPt === 'function') {
        try {
          const gs = goalPt();
          if (gs && isFinite(gs.x) && isFinite(gs.z)) {
            const dN = Math.hypot(p.x - gs.x, p.z - gs.z), dS2 = Math.hypot(nr.x - gs.x, nr.z - gs.z);
            if (dS2 > dN + 10) nr = null;
          }
        } catch (e) {}
      }
      if (nr) {
        place(nr.x, nr.z, nr.axis === 'z' ? 0 : Math.PI / 2);
        count++; sunkCount++; lastRescueKind = 'sunk';
        last = { from: { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 },
                 to: { x: Math.round(nr.x * 10) / 10, z: Math.round(nr.z * 10) / 10 },
                 moved: Math.round(Math.hypot(nr.x - p.x, nr.z - p.z)), street: nr.street, reason: 'sunk', fare: !!(opts.inFare && opts.inFare()) };
        log.push(last); if (log.length > 30) log.shift();
        /* التوست مرة واحدة في السلسلة: كل نداء بيرفع مؤقّت نفس النص في hud.toast،
           فالسحب المتكرر كان بيخلّي الرسالة على الشاشة للأبد (مينا: +٧٠ ثانية). */
        if (!racingNow && hud && hud.toast && streak === 1) hud.toast('رجّعتك للطريق', 2000, 'warn', 'rescue');
        return;
      }
    }
    if (stuck >= STUCK_SUM_TRIGGER && autoOk) rescue('auto');
  }

  return {
    update, rescue, nearestRoad, roadClear, clearSpot,
    count: () => count,
    last: () => last,
    lastValid: () => lastValid,
    log: () => log.slice(),
    setNoAuto: (v) => { noAuto = !!v; return noAuto; },
    tryNow: () => { const before = count; const r = rescue('manual'); return { moved: count !== before, last }; },
    stuckFor: () => Math.round(stuck * 10) / 10,
    debug: () => dbg,
    /* b686 (المالك/مينا): حالة الإنقاذ الحقيقية بدل تخمين من نص في الـDOM */
    state: () => ({
      armed: !noAuto,
      inTrip: !!(opts.inTrip ? opts.inTrip() : (opts.inFare && opts.inFare())),
      phase: (() => { try { return opts.phase ? opts.phase() : null; } catch (e) { return null; } })(),
      lastRescueReason: lastRescueKind,
      sunkCount,
      creep8: dbg.creep8 || 0,
      hintShown,
      tripRescues, rescueCap: 3, cappedMoves,
      bodyY: (() => { try { return +taxi.body.translation().y.toFixed(3); } catch (e) { return null; } })(),
      idleSeconds: +idleT2.toFixed(1),
      hardT: +hardT.toFixed(2),
      nearGoal: !!dbg.nearGoal,
      rescueCount,
      lastRescueAgoSec: lastRescueAtMs ? +((performance.now() - lastRescueAtMs) / 1000).toFixed(1) : null,
      lastRescueFrom, lastRescueTo,
      lastRescueMoved: (lastRescueFrom && lastRescueTo) ? Math.round(Math.hypot(lastRescueTo.x - lastRescueFrom.x, lastRescueTo.z - lastRescueFrom.z) * 10) / 10 : null,
      lastRefused,
      threshold: 10
    }),
    noProgFor: () => Math.round(noProgT * 10) / 10,
    winFor: () => ({ t: Math.round(winT * 10) / 10, d: Math.round(winD * 100) / 100, gas: Math.round(gasT * 10) / 10 }),
    flipFor: () => Math.round(flipT * 10) / 10,
    offFor: () => Math.round(offT * 10) / 10,
    kerbFor: () => Math.round(kerbT * 10) / 10,
    kerbToasts: () => kerbToasts,
    kerbShake: () => kerbShake
  };
}
